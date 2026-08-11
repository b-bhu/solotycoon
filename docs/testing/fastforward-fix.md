# Fast-forward fix — pawn walks and dice throws were being abandoned mid-flight

## What the defect actually was

The owner's phrasing was exactly right: **"it doesn't lag, it fast-forwards."** The animations
were never missing and were never too slow. They were being *abandoned* partway through, and the
piece was teleported to the newest tile the chain had reported.

The precise mechanism, in `pawnPool.reconcile()`:

```ts
if (!animate || entry.moving) {
  placePawn(entry.pawn, tile);   // ← instant teleport
  return Promise.resolve();
}
```

When a new view arrived for a seat that was already walking, `entry.moving` was `true`, so
reconcile took the `placePawn` branch — a snap. Worse, the *previous* `movePawn` loop was still
running, and each of its hops re-reads `pawnSpot(pawn.tile)` fresh, so after the snap the leftover
walk simply carried on from wherever the teleport had dumped the piece. One update produced a jump
plus a stray partial walk from the wrong square.

`pawns.ts` had documented a contract that the orchestrator could not possibly honour:

> "Rejects re-entrant calls for the SAME pawn ... callers are responsible for not overlapping
> moves for a single seat."

Callers *cannot* avoid overlapping. A roll of 8 takes ~3.4s to play (`DUR` 340ms + `HOP_BEAT_MS`
90ms per tile) while ER updates land far faster. Overlap is the normal case, not the exception.

The comment at `boardScene.ts` — "the chain is authoritative and already has the final position" —
was right about **state** and wrong about **playback**. Final position was preserved at the cost of
the player ever seeing the journey.

## H1 and H2 — both confirmed as this same bug

- **H1 (token teleport)** — confirmed, not a missing animation. The hop tween in `pawns.ts` is
  well written and was always there. It was being discarded. Same root cause.
- **H2 (dice faces not matching the log, a die vanishing)** — confirmed as the same *family* of
  bug, not a separate dice bug. `dice.ts` drives orientation from the real rolled values
  (`FACE_ROT[vals[i] - 1]`), and that indexing is correct. The problem was that `runDiceThrow` had
  no re-entrancy guard: two overlapping `throwDice()` calls drive **the same two mesh objects**
  from two independent RAF loops. They fight frame by frame, the faces end up showing whichever
  loop happened to finish last, and a die appears to vanish when the newer call picks a fresh
  random landing spot while the older loop is still lerping toward the old one.

## What changed

**`apps/game/src/scene/core/pawns.ts`**
- Replaced fire-and-forget `movePawn()` with `walkPawn()`, which returns a `PawnWalk` handle
  (`advanceTo` / `done` / `cancel`). The destination can be advanced while the walk is in flight;
  the loop re-reads `remaining()` after every hop, so a newer tile extends the current walk
  instead of replacing it.
- Coalescing is deliberate: three stacked updates produce **one continuous walk** to the newest
  tile, not three replayed walks.
- Bounded the backlog. `CATCHUP_TILES = 14` — past that, per-hop timing compresses to
  `CATCHUP_SCALE = 0.34`. `SNAP_TILES = 30` — past that it snaps once to close the excess, then
  walks the final 14 tiles so the arrival still reads as an arrival. The visual can never fall
  unboundedly behind the chain.
- `hopOneTile` gained an optional `speedScale` for the catch-up case.

**`apps/game/src/scene/core/pawnPool.ts`**
- The teleport branch is gone. A seat that is mid-walk now calls `walk.advanceTo(tile)` and
  returns the existing walk's promise.
- `SeatPawnEntry` tracks the live `walk` handle, not just a `moving` boolean.
- Added `isMoving(seat)` so the orchestrator can tell a mid-walk seat from an idle one.
- `dispose()` cancels any in-flight walk before the meshes are removed.
- The `finally` that clears `moving`/`walk` checks `entry.walk === walk` first, so a newer walk
  that has already taken over is not clobbered.

**`apps/game/src/scene/boardScene.ts`**
- `runDiceThrow` now serialises through a `diceChain` promise with a `pendingThrows` counter, so a
  new roll waits for the current throw rather than trampling it. Only the last throw to drain the
  queue clears `diceThrowing`.
- A seat that is already walking takes its new destination **immediately** rather than after
  `DICE_SETTLE_MS + MOVE_BEAT_MS`. Waiting would strand the piece at its old target while the chain
  had moved on — and the dice beat exists to let you read the dice before the piece leaves, which
  has obviously already happened.
- Money floats and the jail clang now wait on an `arrivals` promise array — the pieces actually
  landing — instead of a fixed `moveDelay` timer. A walk that got extended mid-flight takes longer
  than `moveDelay` predicted, and the number must rise off the tile the piece truly reached.
- Collapsed the three near-identical `shouldAnimate` branches into one.
- `dispose()` also resets `pendingThrows` / `diceThrowing`.

State handling is untouched. The chain remains the single source of truth; only presentation changed.

## How it was verified

**1. Isolated logic harness** (scratchpad, not committed) — replayed the control flow with RAF and
timers stubbed, recording every tile the pawn actually occupied.
- Roll of 5, then `advanceTo(9)` at 500ms and `advanceTo(13)` at 900ms (both mid-walk):
  visited `1 2 3 4 5 6 7 8 9 10 11 12 13` — every tile, in order, no skips.
- Far-behind case (0 → 35): `SNAP->21` then walked `22…35`. Backlog bounded as designed.

**2. Live devnet match in the browser** (`game-web`, port 8081, spectating a real 4-player table).
A temporary probe in `placePawn` recorded any jump greater than one tile.

This is the load-bearing result — an A/B against the identical scripted race
(tile 4 → 9, then → 13 mid-walk, then → 18 mid-walk):

| build | probe output |
|---|---|
| **old behaviour** (snap branch restored on purpose) | `[{from:4,to:13,jump:9}, {from:13,to:18,jump:5}]` — **14 tiles skipped across two teleports** |
| **fixed** | `[]` — zero teleports; walked all 14 tiles continuously |

Restoring the old branch and watching it fail the same test is what proves the repro is real
rather than a test that passes vacuously.

Also confirmed live: the far-behind bound produced exactly one intentional snap (4→25, closing the
21-tile excess) and then walked the final 14. Both dice threw and settled visibly with no vanishing
die. Screenshots mid-walk show the piece genuinely in transit between tiles.

**3.** `cd apps/game && npx tsc --noEmit` passes clean (exit 0).

**4.** Browser console shows no scene/THREE/animation errors. The only errors present are
pre-existing CORS failures from `devnet-router.magicblock.app` on localhost, unrelated to this work
and present before the change.

Both temporary probes were removed; `BoardCanvas.tsx` is back to a zero diff.

## Deliberately left alone

- `programs/` — untouched. No program change was needed; this was entirely client-side playback.
- `camera.ts` — untouched. Free orbit is intentional; no clamps added.
- The rest of the QA backlog (ticker split, tile ownership marks, buy prompt) — out of scope.
- The dice-settle beat before a move starts (`DICE_SETTLE_MS + MOVE_BEAT_MS`) is kept for a seat
  that is *idle*; it is correct there and only skipped for a seat already walking.
- No git writes of any kind. Everything is uncommitted working-tree changes.

## Still uncertain

- **The catch-up thresholds (14 / 30 tiles, 0.34 speed) are judgement calls, not measured.** They
  behave well in the cases I drove, but the right feel under a genuinely long bot sequence on a
  busy table is worth an eyeball from the owner. They are three constants at the top of `pawns.ts`
  and are trivial to retune.
- **I could not verify against organic multi-turn play.** Every live table I opened was idle
  (round 22, "0s", no one cranking bot turns), so the pawn-movement verification came from
  scripted `api.update()` calls that reproduce the exact race — plus the old-vs-new A/B above.
  That is strong evidence, but it is not the same as watching a busy table play itself for
  several minutes.
- The `audio.hop(walked, walked + left)` ramp now spans the whole extended journey rather than a
  single roll. It sounds reasonable but I have not listened to it with sound on.
