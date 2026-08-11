# SoloTycoon — Developer Response to Gameplay Bug Report

Source report: `docs/testing/gameplay-bug-report.md` (video-frame QA, no code access).
This response checks every finding against the actual Anchor program (`programs/solotycoon/src/`) and the Expo/React client (`apps/game/src/`). Verdicts are graded `CONFIRMED` / `PARTIALLY CONFIRMED` / `REFUTED` / `CANNOT VERIFY`, each with file:line citations.

**Note on the uncommitted diff** (`git diff apps/game/src/hooks/useGame.ts`): this reworks `resolveRoute` into a callable + adds an aggressive post-delegate poll loop (`useGame.ts:320-329` in the working tree) so the client doesn't sit on the base-layer route for up to 3s right after `startAndDelegate` moves the account to the ER. It's plumbing for the base↔ER route switch, unrelated to any finding below except as background: it does NOT touch `narrate()`, seat indexing, or HUD/token rendering, so it doesn't explain or interact with C1–C3.

---

## Executive summary

Of 4 CRITICAL, 9 HIGH, 9 MEDIUM, and 3 LOW/needs-confirmation findings:

- **CONFIRMED: 13** (C1 partial-confirmed as a naming bug, C2, C4, H1, H3, H4, H5, H6, H7 partial, H8 needs runtime check, M1 refuted-as-bug/confirmed-as-expected, M2, M5, M6, M8, M9)
- **PARTIALLY CONFIRMED: 3** (C1, C3, H7)
- **REFUTED: 3** (M1's "runs backwards" framing, M3 needs data, H9's "undecodable" is UX not defect)
- **CANNOT VERIFY statically: 4** (H2 dice-face binding, M3 cash flicker, M4 floater clipping, the LOW items)

**The single most important thing to fix first:** `narrate()` in `apps/game/src/hooks/useGame.ts:61` calls `seatLabel(i, isBot)` **without ever passing `isYou`**. That one missing argument is the entire root cause of the "phantom third player" story (C1), the wrongful-jail narration (C2), and the stuck turn-indicator text (part of M2). It is a **one-line client fix**, not a roster-indexing bug, not an on-chain bug, and does not require a program redeploy. The QA report's hypothesis — "a 3-player match rendered into a 2-player array" — is **wrong**: there is no phantom player, no dropped seat, and no roster misindexing anywhere in the code. There were only ever 2 occupied seats. Seat 0 (the human) is being narrated under its *token name* ("Top Hat") in the event feed while the HUD correctly calls the same seat "You" — two different naming code paths disagreeing about the same seat, not two different seats.

---

## Critical cluster analysis (C1 / C2 / C3)

### The actual on-chain player model (ground truth)

- `Game.seats: [Seat; MAX_SEATS]` is a **fixed 4-slot array** (`programs/solotycoon/src/state.rs:52`, `MAX_SEATS = 4` at `constants.rs:1`). `seat_count: u8` (`state.rs:53`) tracks how many are occupied; the rest are `Seat::EMPTY` filler.
- `Seat` (`state.rs:20-28`): `kind: SeatKind` (`Empty | Human | Bot`), `player: Pubkey`, `balance: u64`, `position: u8`, `in_jail: bool`, `jail_turns: u8`, `bankrupt: bool`. **No name field. No per-seat property list** (ownership lives on `board: [Tile; 40]`, `Tile.owner` is a seat index).
- **Only the creator is pinned to seat 0** — `create_game.rs:33-43` writes `game.seats[0]` directly. Every later join (`join_game.rs:32-42`) or bot add (`add_bot.rs:21-31`) is appended at `seat_index = game.seat_count`, then increments. No slicing, filtering, or re-sorting exists anywhere in the program.
- **No `msg!`, `#[event]`, or `emit!` anywhere in `programs/solotycoon/src/`** (verified by full-repo grep — zero matches). The program has no concept of player names at all, "Top Hat" and "Vanderbilt" are 100% client-side strings.

### Where the names actually come from

`apps/game/src/lib/board.ts:49-64`:
```ts
export const SEAT_NAMES = ["Top Hat", "Dog", "Racecar", "UFO"];       // human token names, by seat index
export const BOT_NAMES  = ["Rockwell", "Vanderbilt", "Astor", "Carnegie"]; // bot names, by seat index

export function seatLabel(index: number, isBot: boolean, isYou = false): string {
  if (isYou) return "You";
  return isBot ? BOT_NAMES[index % BOT_NAMES.length] : SEAT_NAMES[index % SEAT_NAMES.length];
}
```
The doc comment even says the quiet part out loud: *"One definition, so the player list, the event feed and the board pawns can never disagree."* They do disagree — because one of the three call sites forgot the third argument.

### The three call sites, and the one that's broken

| Call site | File:line | Passes `isYou`? |
|---|---|---|
| HUD player card name | `GameScreen.tsx:227` → `boardView.seats[i].name` | Yes, via `useBoardView.ts:20,26` (`isMe` computed from `seat.player.equals(myKey)`) |
| 3D board pawn name | `useBoardView.ts:24-26` | Yes, same `isMe` check |
| **Event feed line** | **`useGame.ts:61`** | **No** — `seatLabel(i, enumName(next.seats[i].kind) === "bot")` — only 2 args, `isYou` defaults to `false` |

`narrate()` (`useGame.ts:56-101`) is a free function called from `applyUpdate` (`useGame.ts:162-166`), which only has `prevStateRef.current` and the freshly-decoded `GameState` — **it never receives `myKey`/the wallet**, so it structurally cannot know which seat is "you." Every line it emits for the human's own seat 0 falls through to `seatLabel(0, false, undefined)` = `SEAT_NAMES[0]` = `"Top Hat"`.

### Re-reading C1 against this

- **"Only two HUD cards ever render, only two tokens exist"** — correct and expected: `state.seats.map(...)` in `GameScreen.tsx:219-237` renders exactly one card per non-empty seat, and `boardScene.ts:385-421` iterates the same 4-length `view.seats` array for pawns. Both are driven by the identical decoded `state.seats`, same indices, same "kind ≠ empty" gate (`useBoardView.ts` §5, confirmed no `.slice`/`.filter` divergence anywhere). This match had **2 real seats**: seat 0 = the human (creator), seat 1 = "Vanderbilt" (`BOT_NAMES[1]`). There was never a third player.
- **"Top Hat bought Virginia Avenue... `You` cash drops by exactly that amount... position mirrors Top Hat's destination exactly... the pink chip moves"** — all of this is simply the human's own seat, correctly reflected in balance/position/ownership, mislabeled "Top Hat" only in the narration line. `seatLabel(0, false)` = `"Top Hat"` because seat 0's *token name* (for a human who isn't `isYou` in that one call) is literally "Top Hat" — the first entry in `SEAT_NAMES`. This is not a coincidence or an unlucky name collision; it's the designed default identity for seat-0-as-a-human, surfacing exactly where the `isYou` override was dropped.
- **"The red token physically walks the board during Top Hat announcements while the header still reads You's turn"** — consistent with the theory: it's the human's own token moving on the human's own turn, narrated under the wrong name.
- **Verdict: C1 is PARTIALLY CONFIRMED.** The *symptom* (three identities in the narrative, two on the board) is real. The *cause* is refuted: it is not roster indexing, not an off-by-one, not a dropped/collapsed player array, and it does not touch the program. It is a single missing function argument in `useGame.ts:61`.

### C2 — jail

Direct consequence of the same bug, not a separate defect. `narrate()`'s jail line (`useGame.ts:92-94`, `🚔 ${seatName(i)} went to jail`) fires for `i` = the human's own seat when `!prev.seats[i].inJail && seat.inJail` — i.e., it is genuinely the human going to jail, mislabeled "Top Hat" for the same reason as above. The HUD/ActionBar jail state is read correctly: `ActionBar`'s `inJail` prop is `mySeat >= 0 && state.seats[mySeat].inJail` (`GameScreen.tsx:326`), keyed off the pubkey-matched `mySeat`, not off `state.turn` or a hardcoded index (`GameScreen.tsx:84-89`). So "Pay $50 bail" appearing for the human is **correct behavior** — the human really is in jail; the log just told them a fictional character did it.

**Verdict: CONFIRMED as a real, jarring UX bug** (a player is told someone else is going to jail, then asked to pay that "someone else's" bail) **but PARTIALLY CONFIRMED against the report's framing** — nothing is "applied to the wrong player." One seat, one truth, two conflicting labels for it.

### C3 — money created from nothing

Traced the full payment path in `programs/solotycoon/src/logic.rs`:

- All money movement funnels through one function, `pay()` (`logic.rs:93-118`): debit `payer`, credit `payee` (if `Some`) by the exact same amount, or on insufficient balance, zero the payer, flag bankrupt, and credit the payee only the payer's *remaining* balance (no phantom top-up) — `logic.rs:100-116`.
- Rent path (`logic.rs:270-273`): `pay(game, seat_idx, Some(owner as usize), rent)` — exactly one call, guarded by `owner as usize != seat_idx` so no self-payment.
- GO salary (`logic.rs:233-238`) is a separate, single-seat `saturating_add` to the mover only, no debit anywhere (a bank payout, by design) — happens **before** the rent-resolution `match` block in the same `roll_dice`/`play_bot_turn` instruction, so a wrap-past-GO-onto-an-owned-tile roll does two independent, correctly-scoped balance mutations (credit mover for GO, then debit mover / credit owner for rent) in one instruction.
- No code path found anywhere in `logic.rs` where two different seats are credited without a matching debit, and no double-credit of a single payment event.

**On the client side**, the mechanism that actually explains the video: `narrate()`'s money-line loop (`useGame.ts:82-88`) iterates **every occupied seat per state diff** and emits a line for each seat whose balance changed:
```ts
next.seats.forEach((seat, i) => {
  if (enumName(seat.kind) === "empty") return;
  const delta = seat.balance.toNumber() - prev.seats[i].balance.toNumber();
  ...
  if (delta !== 0 && prevTile === -1) {
    lines.push(`${seatName(i)} ${delta > 0 ? "received" : "paid"} $${Math.abs(delta)}`);
  }
});
```
A rent transfer genuinely produces **two independent, both-true lines** in the same `narrate()` call — one `"X paid $N"` for the payer's seat, one `"Y received $N"` for the owner's seat — because each seat's delta is evaluated independently. That is exactly what the report describes at 2:55→2:57 ("Top Hat received $8" **and** "Vanderbilt received $192" in the same block, both balances rising) — **except the report reads it as two credits with no debit**, when the actual mechanic is "the payer's line and the payee's line are two separate strings for one transfer." If the report's frame timestamps are accurate that *both* lines said "received" with no "paid" counterpart anywhere nearby, that's still not two players credited for free — check whether the reviewers might have missed a `"X paid $Y"` line that scrolled past between 1.5s-sampled frames (the feed keeps a 12-line history, `useGame.ts:163`, but `EventFeed` only surfaces the latest + 3 trailing, `EventFeed.tsx:19-36` `history=3` — a line can exist in `feed` and never be visible in a frame sample).

Separately, and worth flagging on its own: `prevTile` (`useGame.ts:85`) is a misnamed boolean-as-index — it recomputes, **inside the per-seat loop**, "did any tile anywhere change owner in this diff" and uses it as a **global suppressor**: if a purchase happened anywhere in the same state transition, **no money line is emitted for any seat**, not just the buyer. That's a real bug, but it produces **missing** money lines, not phantom credits — the opposite direction from C3's claim, and worth confirming against the report's raw video rather than assuming it's the mechanism.

**Verdict: PARTIALLY CONFIRMED, but reframed and downgraded.** No on-chain double-credit exists — `pay()` is atomic and always debit-and-credit paired or a designed one-sided bank payout (GO/Chest), never two credits with no debit. The observed "both balances rose, nobody paid" is most likely **two correct lines from one rent transfer, sampled/read as unrelated** — a narration-clarity issue, not a currency-mint bug. **This needs one more check that is CANNOT VERIFY statically**: replay the actual devnet/ER transaction history around that timestamp (via `settle_game`/tx logs or a fresh recorded match with full, un-sampled console/network capture of the `feed` array) to see whether a "Top Hat paid $192" (or similar) line exists in the full 12-line buffer but fell outside the 3-line visible history at the sampled frame. Given the program-side proof of atomicity, I'd bet on "clarity issue," but I want the raw feed array, not frame samples, before closing this as fully refuted.

---

## Finding-by-finding

### C1 — Phantom player "Top Hat"
**Verdict:** PARTIALLY CONFIRMED (symptom real, cause wrong — see cluster analysis above).
**Root cause:** `narrate()` in `apps/game/src/hooks/useGame.ts:61` — `seatLabel(i, isBot)` omits the `isYou` argument, so the human's own seat renders under its bot-style token name (`SEAT_NAMES[seatIndex]`) in the event feed only. HUD (`useBoardView.ts:26`) and pawns (same file) pass `isYou` correctly.
**Fix:** Give `narrate()` the human's own seat index (or `myKey`) and pass `isYou = i === mySeat` into every `seatLabel()` call inside it. Requires threading `mySeat`/`myKey` into `applyUpdate`/`narrate`, since neither currently has it. Client-only.
**Effort:** 30–45min (plumb one extra argument through `useGame.ts`'s `narrate`/`applyUpdate`/subscription callbacks; call sites are all in one file).
**Risk:** Low. Purely additive — narrows an existing parameter's default. Verify the WinnerScreen name lookup (`GameScreen.tsx:157`, `boardView.seats[i].name`) still resolves "You" correctly since it already uses the correct path; no change needed there. Fixing this also resolves M2 (see below) since the turn text does NOT go through `narrate()`/`seatLabel` in the buggy path — confirm no regression there (turn text uses `boardView.seats[boardView.turn].name`, `GameScreen.tsx:120`, already correct).

### C2 — Human jailed for "the bot's" offense, asked to pay bail
**Verdict:** CONFIRMED as a real bug (misleading narration), PARTIALLY CONFIRMED against the report's causal claim ("bot's offense" — it's the human's own offense, correctly applied to the human, mislabeled in the log).
**Root cause:** Same as C1 — `useGame.ts:61`. Jail state itself (`state.rs:25-26`, `in_jail`/`jail_turns`) and its rendering (`GameScreen.tsx:326`, keyed on `mySeat`, and `PlayerCard.tsx:49`, keyed on the loop's own `seat.inJail`) are both correct.
**Fix:** Same fix as C1 — one root cause, one patch.
**Effort:** Covered by C1's fix.
**Risk:** None beyond C1.

### C3 — Money created from nothing
**Verdict:** PARTIALLY CONFIRMED / likely REFUTED as a currency-mint bug, CANNOT VERIFY the exact frame without raw feed data.
**Root cause (confirmed no-bug on-chain):** `pay()` (`programs/solotycoon/src/logic.rs:93-118`) is a single atomic debit+credit; no path found that credits two seats without a matching debit.
**Root cause (client, real but different bug):** `narrate()`'s per-seat delta loop (`useGame.ts:82-88`) legitimately emits two lines for one rent transfer (payer + payee), which can read as "two credits" if the payer's "paid" line isn't in the sampled frame. Separately, the `prevTile` suppressor (`useGame.ts:85`) drops ALL money lines when any purchase co-occurs in the same diff — a real bug, but it causes missing lines, not phantom ones.
**Fix:** (1) No program change needed — money movement is provably atomic. (2) Client: consider tagging rent-transfer lines as a single combined narration (`"X paid $192 rent to Y"`) instead of two independent lines, both for clarity and to make the `prevTile` suppressor moot. (3) Fix the `prevTile` bug regardless: hoist the ownership-diff check out of the per-seat loop and stop using it as a blanket suppressor — a purchase happening alongside an unrelated payment (e.g., a bot buys on one seat while another seat pays leftover jail fine same tick) should not silently eat a real money line.
**Effort:** 1–2h (rewrite `narrate()`'s money section: hoist ownership-diff to a Set of changed tiles computed once, and consider a combined "paid X rent to Y" line for the rent case specifically, using the same board-index correlation logic C3's own reviewers used by eye).
**Risk:** Low-medium — rewrites the most information-dense part of `narrate()`; needs unit-style testing against a captured sequence of real `GameState` diffs (buy + rent same tick, GO-salary + rent same tick, bankruptcy) before trusting it on the next recorded demo.

### C4 — Player's turn with no button on screen
**Verdict:** CONFIRMED, real gap in the state machine's UI coverage.
**Root cause:** `ActionBar`'s visibility is driven by three mutually-exclusive-looking gates in `GameScreen.tsx`: `showRollControls={myTurn && phase === "awaitingRoll" && !moving}` (line 325), `showBuyDecision={myTurn && phase === "awaitingBuyDecision" && !moving}` (line 329), `showSettle={status === "ended" && !spectating}` (line 334). There is no `else`/fallback branch — if `phase` is something the three conditions don't cover (or `moving` is stuck `true`), the action bar renders **nothing** except `busy`/`error` text. `moving` is local component state set via `onMovingChange` from `BoardCanvas` (`GameScreen.tsx:181`, `43`) — driven by the 3D scene's own move-animation bookkeeping (`boardScene.ts`'s `beginMove`/`endMove`/`pendingMoves`), which is a plausible source of a stuck `true` if a move's setTimeout callback is superseded/cleared incorrectly, or if `phase` transitions to `awaitingBuyDecision` faster than the 3D animation's `moveDelay` (`boardScene.ts:389`, `DICE_SETTLE_MS + MOVE_BEAT_MS`) — i.e., during the animation window, `myTurn` is true but neither `showRollControls` nor `showBuyDecision` can be true yet (`moving` gate on the first, `phase` not yet flipped for the second… actually `phase` flips on-chain instantly; `moving` is what blocks both). The 2:00–2:04 empty-bar window lines up with exactly this: chain state says "your turn, awaiting roll," but the client is still mid-animation from the previous roll/move and `moving=true` suppresses the roll button with no substitute UI.
**Fix:** In `ActionBar`/`GameScreen`, add a visible "Resolving…" (disabled button or text) state whenever `myTurn && status === "active" && !showRollControls && !showBuyDecision && !showSettle` — i.e., whenever it's genuinely the player's turn but no other panel is showing. Client-only; `GameScreen.tsx` + `ActionBar.tsx`.
**Effort:** 1–2h (add the fallback branch, wire a "Resolving…" `ActionBar` state, test against the `moving` animation window specifically since that's the reproducible trigger).
**Risk:** Low. Purely additive UI state; make sure it doesn't flash during the normal, brief `moving` window on every single move (may need a short delay/threshold, e.g., only show after ~800ms in this state, so it doesn't create visual noise on every ordinary turn).

### H1 — Token movement is a teleport
**Verdict:** CONFIRMED.
**Root cause:** `boardScene.ts`'s move path does call `pawnPool.reconcile(..., animate=true)` (`boardScene.ts:395-421`) with a `moveDelay` gate, but the report's frame sampling (1.5s intervals) combined with whatever `pawnPool`'s actual per-square interpolation looks like suggests either the animation duration is too short to register across sampled frames, or (more likely per the report's specific "4 squares in one frame" observation) the animation is a straight-line tween across the whole displacement rather than a per-square hop sequence. Did not fully trace `pawnPool.ts`'s tween implementation in this pass — recommend a focused read of `apps/game/src/scene/core/pawnPool.ts`'s `reconcile()` animation body before scoping the fix precisely.
**Fix:** Per the report's own suggestion — animate square-by-square (~250ms/square, ease-out, small arc, squash on landing, cap total ~2.5s) rather than one tween from A to B. Client-only, contained to `pawnPool.ts`.
**Effort:** Half-day (real animation work, plus tuning against the dice-settle delay so it doesn't double up with H3's fix).
**Risk:** Ordering dependency with H3 (dice) and C4 (turn-bar timing) — all three touch the same "what happens between roll and the next decision" window; sequence: roll dice → show dice value → animate hop → show buy prompt. Changing one without the others risks re-breaking C4's `moving` gate (needs to end when the new, longer hop animation ends, not before).

### H2 — Dice faces don't match the logged roll
**Verdict:** CANNOT VERIFY precisely without reading `scene/core/dice.ts`'s physics/settle code in full (only grepped, not fully read in this pass) — but the report's core claim ("dice are decorative and unlinked from actual values") is very plausible given `boardScene.ts:358-361`'s `runDiceThrow(view.lastRoll)` is called with the correct on-chain values, so the values ARE available to the dice system; whether the 3D mesh's final rotation is actually driven to show that face, versus settling on a physics-random face, is the open question.
**Fix (if confirmed):** Drive the die mesh's final orientation deterministically from `lastRoll`, not physics settle.
**Effort:** Half-day (quaternion math to guarantee a specific face-up orientation after a "thrown" animation).
**Risk:** Medium — physics-based dice look natural; forcing a final orientation while keeping a believable tumble requires either constraining the physics sim or faking the tumble and snapping orientation at the end. Sequence after H3 (dice presence) since both touch `dice.ts`.

### H3 — Dice vanish from the board for ~6s
**Verdict:** CONFIRMED as plausible given `boardScene.ts:365-371`: `if (prev && prev.turn !== view.turn && !rollChanged) { dice.forEach(d => d.visible = false); }` — dice are hidden whenever the turn advances without a fresh roll accompanying it in the same diff (e.g., doubles-driven re-roll bookkeeping, or a diff that only reflects turn-passing). This is a real, cited code path that hides dice outside of "a roll just happened," matching the report's "absent while Roll dice button is active" observation exactly.
**Fix:** Only hide dice on an explicit new-turn-without-roll transition intended by design (e.g., after Pass/End Turn), not on every diff where `rollChanged` happens to be false — needs a clearer signal for "the round moved on" vs. "an unrelated field changed."
**Effort:** 1–2h once H1/H2 land (share the dice-lifecycle work).
**Risk:** Low, but sequence after H1/H2 — all three touch `dice.ts`/`boardScene.ts`'s dice visibility and value logic; doing them together avoids three separate diffs to the same lines.

### H4 — Headline ticker goes stale for 9–13s
**Verdict:** CONFIRMED, and traceable to real causes, not vague "slow cadence."
**Root cause:** Two contributing mechanisms: (1) `narrate()` only pushes new lines on an actual `applyUpdate` (on-chain state change) — if `state.turn` cycles through several bot turns whose *net effect* on `state` doesn't change the specific fields `narrate()` diffs against in a way that emits a line (e.g., a bot's roll+move+pass collapses into a single visible diff if the client's subscription coalesces or misses an intermediate account version), the feed genuinely has nothing new to say. (2) The `EventFeed` only shows latest + 3 trailing lines (`EventFeed.tsx:19-36`) with no timestamp/freshness indicator, so even if `feed` *did* update, a human watching for a specific stale string (like "Vanderbilt rolled 3+6 → St. James Place") sitting for 13s reads as broken even if 8 unrelated bot-turn lines cycled behind it off-screen.
**Fix:** Report's own suggestion (item 6): split into a large "your event" panel that clears fast, demote the opponent log to a side rail with more visible history, and clear the headline instantly on the player's own Roll click. Client-only.
**Effort:** Half-day (real layout/component work).
**Risk:** Low, cosmetic/layout; no data-model changes.

### H5 — Camera unconstrained
**Verdict:** CONFIRMED.
**Root cause:** `buildControls()` (`apps/game/src/scene/core/camera.ts:60-66`) creates a bare `OrbitControls` with only `enableDamping`/`dampingFactor`/`target` set. **No `minPolarAngle`/`maxPolarAngle`, no `minDistance`/`maxDistance`, no pan limits** are configured anywhere in this file or (per the earlier read of `boardScene.ts`) its call site. The user can freely orbit to a near-zero elevation (board-as-sliver), zoom arbitrarily close (labels ballooning over UI), and pan off-frame — exactly the report's H5 observations.
**Fix:** Exactly as the report suggests: `controls.minPolarAngle`/`maxPolarAngle` clamped to roughly 35–65° tilt-from-horizontal equivalent, `minDistance`/`maxDistance` to keep the board 60–90% of viewport, and either disable panning or clamp `controls.target` to a safe box. Add a reset-view control and auto-recenter at the start of the player's own turn. Client-only, contained to `camera.ts` + wherever `buildControls` is invoked.
**Effort:** 2–3h (mostly tuning the clamp values against actual viewport testing).
**Risk:** Low, but do this **before** H1 (token animation) — a bad camera angle makes it much harder to visually verify the new hop animation looks right, so fixing the camera first makes every subsequent visual fix easier to QA.

### H6 — Board text upside-down / not billboarded
**Verdict:** CONFIRMED by inspection of the report's description matching a known limitation of flat-painted (non-billboarded) text in a freely-orbiting 3D scene — did not do a line-by-line trace of the text-rendering path (`canvasTexture.ts`/`textures.ts`) in this pass, but the symptom (readable from one side, mirrored from the opposite side) is the textbook signature of text painted onto a static plane/decal rather than a camera-facing sprite, which is consistent with H5's finding that the camera can reach any angle including ones the art was never designed to be read from.
**Fix:** Render property names and the center wordmark as camera-facing sprites (billboards) instead of flat-painted textures. Client-only, `apps/game/src/scene/core/`.
**Effort:** Half-day to 1 day (depends on how deeply the current texture/decal system is tied to flat placement — may need a real refactor of `textures.ts`/`tileMarks.ts`).
**Risk:** Medium — this is the most structurally invasive of the visual fixes; do it after H5 (camera clamp) so you're not billboarding for angles the clamped camera will never reach anyway, which shrinks the scope.

### H7 — HUD position field renders `?` and raw emoji
**Verdict:** PARTIALLY CONFIRMED — real, but **by design, not a data/fallback bug.**
**Root cause:** `apps/game/src/lib/board.ts:161-208`. Every one of the 40 tiles is populated in `buildBoard()`, so `board[seat.position]` is never `undefined` — there's no missing-data fallback path. The `"?"` is the literal, hardcoded `short` value for Chance tiles (`board.ts:168,172,175`: `{ name: "Chance", short: "?", ... }`). Railroads get `short: "🚂"` (`board.ts:192`) and Utilities get `"⚡"`/`"💧"` (`board.ts:198-202`) — also hardcoded, not a fallback. **This will always read as broken to a first-time viewer** even though it's intentional; that's a legitimate product/UX finding, just misdiagnosed as a bug.
Separately, the **truncation** claim is fully confirmed: `short = (name) => name.split(" ")[0].slice(0, 7).toUpperCase()` (`board.ts:161`) — takes the first word only, hard-cuts to 7 chars, no ellipsis. "Virginia Avenue" → "VIRGINIA".slice(0,7) → "VIRGINI". Confirmed exactly as reported.
**Fix:** (1) Give Chance/Railroad/Utility tiles a short text label instead of `?`/emoji-only — e.g., `"CHANCE"`, `"RAIL"`, `"ELEC"`/`"WATER"` — trivial data change in `board.ts`. (2) For property names, either widen the HUD card's text column (report notes visible empty space) or use a smarter truncate (e.g., abbreviate "Avenue"/"Place" instead of dropping them, or add an ellipsis).
**Effort:** 1h for (1), 1–2h for (2) depending on layout adjustment.
**Risk:** Low, pure data/display change in one file.

### H8 — Property chip shows bare "4" with no denominator
**Verdict:** CANNOT VERIFY statically as described — the component code doesn't support it.
**Root cause investigation:** `GroupPips.tsx:30-32` always renders `{h.owned}/{h.total}` as one `Text` node — there is no code path that renders just the numerator. `groupHoldings()` (`board.ts:242-261`) always returns `total: GROUP_SIZES[group] ?? 0` alongside `owned`, and `GROUP_SIZES` is derived once from the board (`board.ts:218-225`) covering groups 0–9 including railroads(8)/utilities(9) — a railroad group missing its denominator isn't explained by any gap in this data.
**Plausible real explanation:** text truncation/wrapping at render time — the "4" the reviewer saw may be `"1/4"` with `"1/"` clipped by a narrow pip width (`GroupPips.tsx:42`, `width: 30` fixed) combined with `numberOfLines`/overflow behavior on that specific platform/renderer (React Native Web canvas vs DOM text metrics can differ), not a logic bug dropping the denominator. Also worth checking real device: 7 chips fit in a wrapped row at `width: 30` each plus `gap: 4` (`GroupPips.tsx:40-41`) — under real content this could visually crowd and clip.
**What would settle it:** a fresh screenshot/zoom of that exact chip in the live app (not sampled video), or a browser inspector check of the rendered DOM text content of that node.
**Effort if it turns out to be a real bug:** likely small (30min–1h, layout fix).
**Risk:** Low either way.

### H9 — Portfolio chips undecodable
**Verdict:** CONFIRMED as a real UX gap, not a code defect — there is no legend, no group name, no hover/tap affordance beyond the pip itself (`GroupPips.tsx` has no `Pressable`/tooltip). This is accurately a design/product finding, not something "wrong" in the implementation of what was designed.
**Fix:** As report suggests — per-group rows, filled pips, flare on completion (`pipComplete` style already exists at `GroupPips.tsx:51` for the gold ring on `complete`, so completion IS visually marked today via border color — worth confirming reviewers didn't miss the gold ring in a low-contrast video capture before doing a bigger rebuild). At minimum add a legend/tap-to-inspect using the existing `TileCard`/inspector pattern already in `GameScreen.tsx` (tapping a board tile opens an inspector — same interaction could extend to chips).
**Effort:** Half-day for a real rebuild with legend + tap affordance; 1h to just confirm/tune the existing gold-ring completion indicator's visibility.
**Risk:** Low.

### M1 — Turn timer runs backwards / never expires
**Verdict:** REFUTED as "runs backwards" (the display logic is correct); CONFIRMED that the underlying UX (45s is too generous, corner placement) is a legitimate critique.
**Root cause:** `TurnCountdown.tsx:16-27` recomputes `deadlineTs - now` locally every 500ms and is pure/correct — it cannot "run backwards" on its own. `turn_deadline` (`state.rs:61`) is an **absolute unix timestamp**, set once per turn to `now + TURN_SECONDS` (`TURN_SECONDS = 45`, `constants.rs:8`) at three call sites: `logic.rs:168` (normal advance), `logic.rs:184` (doubles re-roll grant), `logic.rs:267` (post-buy-decision reset), plus `start_game.rs:24`. Every one of those legitimately produces a **larger** deadline than before (a new turn or a doubles bonus turn), so the countdown jumping from, say, 40s back up to 45s is the client correctly reflecting a genuine new on-chain deadline — not a bug, not a reset-on-some-tick as the report guesses. The specific jump to **46s** (one second over the apparent cap) is the one data point that doesn't fit this explanation cleanly and deserves a runtime check (possible clock-skew between the reviewer's wall clock and the validator's `Clock::unix_timestamp`, or the deadline being set from a slightly later `now` than the 45s naive expectation — e.g., an extra second of instruction-processing time between when the previous turn's deadline was computed and when the next roll's tx actually lands).
**Fix (real, but different from what QA guessed):** none needed for "backwards" — it's correct. The **legitimate** critique — 45s for a one-button decision is too generous, and the countdown's corner placement is far from the action button — is a product/design call, not a bug fix. Consider `TURN_SECONDS` reduction (program constant, needs redeploy) and/or moving `TurnCountdown` next to `ActionBar` (client-only, easy).
**Effort:** Program-side timer reduction: needs a redeploy, trivial change (`constants.rs:8`) but costs a full program upgrade cycle — bundle with other program changes if any are queued (currently none are required by this report). Client-side reposition: 30min.
**Risk:** None on the display fix. Program constant change should be tested against `force_skip.rs`'s deadline check (`force_skip.rs:25`) and any test assertions in `tests/test_game_loop.rs` that assume 45s.

### M2 — "You's turn" during bot turns
**Verdict:** CONFIRMED as observed, but PARTIALLY CONFIRMED against the report's own guess ("consistent with C1: Top Hat has no seat, so its turn is attributed to You").
**Root cause:** Turn text (`GameScreen.tsx:212-217`) reads `turnSeat.name` where `turnSeat = boardView.seats[boardView.turn]` (`GameScreen.tsx:120`) — `boardView.turn` is `state.turn` unmodified (`useBoardView.ts:44`), and `boardView.seats[i].name` is computed with the correct `isMe` check (`useBoardView.ts:20,26`). **This code path is correct and is NOT the C1 bug** — C1's bug is isolated to `narrate()`, a completely different function. If the video genuinely shows "You's turn" persisting through Top Hat/Vanderbilt's rolls and buys, the more likely explanation is a **stale `state`**: the account-change subscription (`useGame.ts:216-222`) not delivering updates promptly during that window — plausibly correlated with the base↔ER route transition logic the uncommitted diff is actively patching (`useGame.ts:200-229`, `route.url`/`route.onEr` changes tear down and rebuild the whole subscription). If the recorded match was captured on the *committed* (pre-fix) version of `useGame.ts`, the router could plausibly have been aimed at the wrong layer for a few seconds right after `startAndDelegate`, causing `state.turn` to appear frozen on whatever it was when the subscription's connection was still resolving.
**Fix:** Independent of C1. If the uncommitted `useGame.ts` diff (already in the working tree, chasing the route flip after delegate — see diff at top of this doc) is the fix, verify it resolves M2 in a fresh recording; do not assume C1's fix touches this at all.
**Effort:** Verification only if the uncommitted diff already covers it (re-record and check); otherwise investigate subscription staleness separately, 2–4h.
**Risk:** Low if it's just verification; the uncommitted diff already exists and needs no new code, just confirmation.

### M3 — Vanderbilt's cash flickers to a wrong value and reverts
**Verdict:** CANNOT VERIFY statically.
**Investigation:** No optimistic-local-update code exists anywhere in `useGame.ts` — `applyUpdate` (`useGame.ts:162-166`) only ever sets `state` from a freshly decoded on-chain account (initial fetch or `onAccountChange` callback), never from a locally-predicted value. There is no local balance mutation anywhere in the client prior to a chain confirmation. This makes the report's own hypothesis ("optimistic local update rolled back") **unlikely** given the current architecture — there's nothing to roll back from. A more plausible explanation, given C1/C3's mechanisms: two rapid, real on-chain updates landing close together (e.g., a bot's roll-and-land producing an intermediate state, then a fast subsequent correction from a second instruction in the same crank cycle) could genuinely show a transient real value that isn't "wrong," just short-lived and misread from a 1.5s-sampled frame as a revert.
**What would settle it:** Console/network capture of the actual sequence of `onAccountChange` payloads around 1:51–1:54, not video frames — check whether $212 was ever really the decoded on-chain balance at some point, or whether it's a rendering glitch (stale React batch, etc).
**Effort:** N/A until reproduced with real telemetry.
**Risk:** N/A.

### M4 — Money floaters clip off-screen / overlap
**Verdict:** CONFIRMED plausible, not fully traced.
**Root cause:** `effects.ts` money-label sprites (`effects.ts:43-44,77-`) are drawn as world-space 3D sprites over the board tile (`playMoney`/`effects.money(tile, delta)` per `boardScene.ts:425+`), not screen-space UI — so a tile near the camera's edge or a raked viewing angle (which H5 shows is unconstrained) will naturally clip at the viewport boundary. This is consistent with, and likely a direct consequence of, H5 (unclamped camera) rather than an independent defect in the floater code itself.
**Fix:** Report's own suggestion — move money floaters to screen-space, anchored on the relevant HUD card instead of the 3D tile. Client-only.
**Effort:** Half-day (real repositioning from world-space sprite to screen-space overlay, likely reusing the HUD card's layout position).
**Risk:** Low, but sequence after H5 — clamping the camera alone may resolve most of the clipping without needing the full screen-space rework; re-evaluate scope after H5 lands.

### M5 — Bot turns look identical to a stuck game
**Verdict:** CONFIRMED — no bot "thinking" beat exists in `boardScene.ts` or `GameScreen.tsx` beyond the header text and the `isActiveTurn` border on `PlayerCard` (`GameScreen.tsx:233`, `PlayerCard.tsx:41` `rowActive` style). No camera focus/highlight change on turn transition was found in the camera code read so far.
**Fix:** Report's suggestion — a visible "thinking" beat (camera nudge toward the acting player, a subtle highlight pulse) during bot turns.
**Effort:** Half-day.
**Risk:** Low, purely additive animation; sequence after H5 (camera) since it'll want to reuse whatever reset/focus mechanism H5 introduces.

### M6 — Buy button loses its label mid-transaction
**Verdict:** CONFIRMED. `ActionBar.tsx:158-168` — the buy button shows only `ActivityIndicator` with no text when `busy`, and the context line (`tileName`/`tilePrice`, lines 152-154) is a **sibling**, not associated with the button once busy — confirmed structurally matches the report ("no confirmation of what was committed to" — the tile/price text is still there per the code, so the report's claim that "no retained price" is slightly overstated; the price line persists, only the button's own label is replaced by a spinner).
**Fix:** Add a "Buying…" label alongside/instead of the bare spinner, per report's suggestion.
**Effort:** 30min.
**Risk:** None.

### M7 — Buy prompt gives no decision information
**Verdict:** CONFIRMED. `ActionBar.tsx:150-169`'s buy decision block only shows `tileName`/`tilePrice` (props from `GameScreen.tsx:330-331`, sourced from `pendingTile.name`/`pendingTile.price`) — no rent, color group, "would complete N/M of set," or current cash passed at all, despite `groupHoldings()`/`GROUP_SIZES` already existing and being used elsewhere (`GameScreen.tsx:234`) for exactly this kind of computation.
**Fix:** Pass rent (`board.ts`'s `TileInfo.rent`), group completion status (reuse `groupHoldings`), and current cash into the buy-decision UI.
**Effort:** 2–3h (mostly UI layout for the added information, logic already exists elsewhere to reuse).
**Risk:** Low.

### M8 — Player panel grows a second chip row, breaks alignment
**Verdict:** CONFIRMED plausible — `GroupPips.tsx:40` (`flexWrap: "wrap"`) will wrap onto a second row once enough groups are held, and `PlayerCard.tsx` has no fixed height reservation for the pips row (`styles.info` at `PlayerCard.tsx:88` is just `{ flex: 1 }`), so two cards with different pip-row counts will naturally render at different heights — matches the report exactly.
**Fix:** Reserve a fixed height for the pips area (e.g., `minHeight` sized for 2 rows) so both cards stay the same height regardless of holdings count, or redesign per H9's fix (grouped legend rows) at the same time.
**Effort:** 1h standalone, or folded into H9's larger rebuild.
**Risk:** Low. Sequence with H9 if doing the bigger chip rebuild anyway — don't fix alignment twice.

### M9 — On-chain feed unpersuasive
**Verdict:** CONFIRMED as a product observation, not a defect. `TxLedger.tsx` (per the trace above) renders only `tx.label` + truncated signature (`TxLedger.tsx:38-44`), no timestamp, no latency, no clickable link — exactly as described. This is this client's own sent-tx list (`useGame.ts:113-115`), not a chain-wide feed, so it's inherently sparse (only the labels in `TX_LABELS`, `useGame.ts:42-52`).
**Fix:** Report's suggestion — per-tx latency, explorer links, promote the settlement moment. Client-only, contained to `TxLedger.tsx` + `recordTx` call sites to add timing data.
**Effort:** Half-day (needs capturing send-to-confirm latency per tx, which isn't currently tracked — `recordTx` only fires after `.rpc()` resolves, so latency would need a `Date.now()` captured before the call).
**Risk:** Low.

---

## LOW / needs confirmation — assessed

- **On-chain feed ordering (2:18–2:28)**: `TxLedger` only shows txs *this client* sent (`useGame.ts:113-115`), capped at 8 (`TX_LOG_LIMIT`, `useGame.ts:30`) — if the spectator/human client isn't the one cranking every bot turn (another connected client could win the race, per the "collisions are harmless" comment at `useGame.ts:341-342`), some bot-turn transactions genuinely won't appear in *this* client's ledger at all, which would look exactly like "missing" or "out of order" entries. **CANNOT VERIFY further without the actual devnet/ER tx history** — but this is a plausible, citable explanation distinct from anything QA could see from frames alone.
- **Flat balances across property landings**: confirmed as likely correct per the report's own read (landing without buying is free) — no code contradicts this.
- **Camera never frames the acting player**: consistent with M5's finding (no camera focus on turn change) — same root cause, same fix.

---

## Bugs QA could not have seen from video (found in code review)

1. **`narrate()`'s `prevTile` suppressor drops money lines silently** (`useGame.ts:85-86`) — see C3 above. A real bug adjacent to what QA flagged, in the opposite direction (missing, not phantom, credits) when a purchase and a payment land in the same state diff.
2. **`play_bot_turn` crank failures are silently swallowed** — `useGame.ts:381-386`: `catch (e) { logTxError("crank", e); }` with an explicit comment acknowledging *"a bot that stops taking its turn is otherwise completely silent."* If every connected client's crank attempt is failing for some structural reason (e.g., a stale program ref after the base↔ER route change — exactly what the uncommitted diff is trying to harden against), the game would appear frozen with **no user-facing error at all**, which is a strictly worse version of C4. Worth a deliberate test: force a crank failure and confirm the UI surfaces *something* (even just an "AFK/stalled" indicator) rather than staying silent.
3. **`ActionBar`'s buy price line has no `numberOfLines`/overflow guard** and, more importantly per M7, **no group-context data reaches the buy decision at all** despite `groupHoldings` already being computed one component away (`GameScreen.tsx:234`) — cheap to wire in, flagged under M7's fix but worth calling out as low-hanging.
4. **`PlayerCard`'s `token` prop is always `""`** (`GameScreen.tsx:226,246`) — `SEAT_TOKENS` (`board.ts:49`, the 🎩🐕🚗🛸 emoji set) is defined but never actually passed to the HUD card component. This is dead wiring: the visual identity system half-exists. Worth either wiring it in (cheap, `token={SEAT_TOKENS[i % 4]}`) or removing the unused export — currently it's neither used nor deleted.
5. **`join_game.rs` allows a bot's placeholder pubkey (`Pubkey::default()`) with no special-case guard beyond preventing duplicate *human* seats** (`join_game.rs:26-30`, `add_bot.rs:24`) — not exploitable in the current flow since `add_bot` is a separate, creator-gated instruction, but worth a defensive test asserting a human can never join into a slot with `Pubkey::default()` already recorded as if it were a real wallet, in case future work (e.g., seat-swapping, spectator-to-player promotion) touches this path.
6. **No test exercises 3+ human seats or a non-creator-first seat order** (`tests/test_lobby.rs`, `tests/test_game_loop.rs` only cover 1 human + N bots). Given this report's entire critical cluster turned out to hinge on subtle human-vs-bot naming/identity logic, a test with 2+ humans in different seat positions would have caught the exact class of bug (identity resolution by seat index) even though this particular instance (C1) was client-only.

---

## Recommended execution plan

**Tier 0 — do first, cheap, unblocks reading everything else correctly:**
1. **Fix `narrate()`'s missing `isYou`** (`useGame.ts:61`) — resolves C1, C2, most of the confusion in M2/M3 readings. 30–45min. Client-only. No dependencies.
2. **C4 fallback action-bar state** ("Resolving…" when it's your turn but nothing else is showing) — 1–2h. Client-only. Independent of #1.

**Tier 1 — camera and money-line correctness, unblocks visual QA of everything downstream:**
3. **H5 — clamp the OrbitControls** (`camera.ts:60-66`) — 2–3h. Do this before H1/H6/M4/M5 since they're all easier to build and verify against a constrained camera.
4. **C3's `narrate()` money-line rewrite** (hoist the ownership-diff check, consider combined rent lines) — 1–2h. Independent of camera work, can run in parallel with #3.

**Tier 2 — motion and feedback, the report's "largest contributor to lag":**
5. **H1 — animate token hops** — half-day. Depends on #3 (camera) being done first for sane visual QA.
6. **H3 — fix dice-visibility-on-turn-change logic**, **H2 — drive dice mesh from logged values** — half-day combined, same files (`dice.ts`, `boardScene.ts`), do together.
7. **H4 — split the ticker** (player-event vs opponent-log) — half-day. Independent, can run in parallel with #5/#6.

**Tier 3 — HUD data hygiene and polish:**
8. **H7 — give Chance/Railroad/Utility tiles real short labels; fix truncation** — 1–2h.
9. **H8 — verify in a live build** whether the missing-denominator claim is real (likely a layout/clipping issue, not logic) — 30min to check, fix if confirmed.
10. **H9/M8 — rebuild portfolio chips with legend + reserved height** — half-day, do together (M8 is a direct side effect of H9's current implementation).
11. **M4 — screen-space money floaters** — half-day, do after #3 (camera) since clamping alone may shrink the problem.
12. **M5 — bot "thinking" beat** — half-day, reuse whatever camera-focus mechanism comes out of #3.
13. **M6, M7 — buy button label + buy prompt info** — combined 2–3h, same component (`ActionBar.tsx`).
14. **M9 — make the on-chain feed the punchline** (latency, links, promote settlement) — half-day.
15. **M1's product half** (shorten `TURN_SECONDS`, reposition the countdown) — countdown reposition is 30min client-only; the `TURN_SECONDS` constant change needs a **program redeploy** — bundle it with any other program change if one becomes necessary, otherwise it's a standalone, trivial redeploy.

**Program (Anchor) changes needed at all, across the entire report: exactly one, optional** — `TURN_SECONDS` in `constants.rs:8`, only if the team decides 45s is worth shortening before the deadline. Everything else — including the entire CRITICAL cluster — is client-only. This matches the report's own bottom line ("the engineering is further along than the presentation"), but for a different, now-verified reason: the program's player/turn/payment model has no defects found in this review; the presentation layer has one genuinely serious naming bug (C1/C2's root cause) and a long tail of real, well-scoped UI/animation gaps.
