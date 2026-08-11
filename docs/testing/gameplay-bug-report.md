# SoloTycoon — Gameplay Bug Report

**Source:** `docs/testing/gameplay.mov` — 4m12s, 2880×1378 @ 60fps. Reviewed as 168 frames sampled at 1.5s intervals.
**Method:** three independent reviewers over the full timeline — two manual QA (dice/movement; HUD/accounting) and one product/UX. Findings below are merged and deduped. Frame references are timestamps into the video.

> ### ⚠️ READ THIS FIRST — corrections after code review and owner review
>
> This report was written from **video frames only**. Two of its biggest claims turned out to be wrong. See `dev-response.md` for the code-level verdicts. Corrections that override the text below:
>
> 1. **There is no phantom player.** C1/C2 are NOT a roster-indexing bug. There were only ever 2 seats. `narrate()` in `apps/game/src/hooks/useGame.ts:61` calls `seatLabel(i, isBot)` and omits the third argument `isYou`, so the human's own seat is narrated using `SEAT_NAMES[0]` = "Top Hat" while the HUD correctly says "You". **"Top Hat" IS the human player.** Every downstream observation in C1/C2 (cash draining on "Top Hat" purchases, position mirroring, the token moving, the bail prompt, the missing scoreboard row) is explained by this one label bug and is otherwise correct behaviour. Client-only fix.
> 2. **H5 (camera) is NOT a bug — WONTFIX.** The board motion in the recording is the **owner dragging the camera by hand**. Free orbit is intentional; the absence of clamps in `camera.ts` is by design, not an oversight. Do not add polar/zoom/pan clamps. *Open sub-question only:* whether the board-clipping and board-over-ticker overlap at 1:27 / 1:51 are genuine z-order/layout defects or simply where the camera happened to be dragged. Treat as low priority.
> 3. **H7 (`?` and emoji in HUD)** — these are intentional design choices for un-named tile types, not fallback-on-missing-data bugs. Not a defect.
> 4. **C3 (money from nothing)** — the Anchor `pay()` in `programs/solotycoon/src/logic.rs:93-118` is a single atomic debit+credit; no double-credit path exists. Almost certainly two legitimate log lines (payer "paid" + owner "received") from one rent transfer. Needs one check against raw feed data, not video.
>
> Everything else in this report stands. Sections marked ⚠️ inline have been superseded.

**Headline:** two root causes explain nearly everything the player felt.

1. **A phantom third player.** "Top Hat" plays the whole match but has no token, no HUD card, and no scoreboard row. Its state is written onto the human's slot — so the human's money, properties, position, and jail status are driven by a bot.
2. **No motion, no feedback.** Tokens teleport, dice are cosmetic and unreadable, and the headline ticker goes stale for 9–13s at a time. The chain is fast; the presentation is what feels laggy.

Neither requires touching the Anchor program.

---

## CRITICAL

### C1. Phantom player "Top Hat" — its state is applied to the human player
Confirmed independently by both QA reviewers; this is the single most important bug.

Only two HUD cards ever render (`You`, `Vanderbilt`) and only two tokens exist on the board — verified at close-up camera angles (3:36, 3:37) where individual pieces are large and unambiguous. Yet the event log narrates three actors all game.

Every Top Hat action lands on the human:

| Time | Log event | "You" cash | Delta |
|---|---|---|---|
| 0:13→0:15 | Top Hat bought Virginia Avenue for $160 | $1110 → $950 | −$160 |
| 0:25→0:27 | Top Hat bought B&O Railroad for $200 | $950 → $750 | −$200 |
| 0:34→0:39 | Top Hat received $200 | $800 → $1000 | +$200 |
| 1:06→1:09 | Top Hat bought Indiana Avenue for $220 | $940 → $720 | −$220 |
| 1:51→1:51 | Top Hat bought Kentucky Avenue for $220 | $478 → $258 | −$220 |
| 2:09→2:12 | Top Hat paid $14 | $258 → $244 | −$14 |

Position field mirrors Top Hat's destination exactly: log "Top Hat rolled 6+6 → Virginia Avenue" → `You` card reads `$1110 · VIRGINI` (0:12). Same at 0:39 (BALTIC), 0:54 (STATES), 1:01 (INDIANA), 1:12 (NORTH).

Property chips move too — at 0:13→0:15 the human's pink chip goes 1/3 → 2/3 for a property the log says Top Hat bought.

The red token physically walks the board during Top Hat announcements while the header still reads "You's turn" and the human has not rolled (0:19 → 0:24, four squares).

Final standings (3:51) lists **two** players: Vanderbilt $2,662, You $2,338. Top Hat played 30 rounds and bought ~8 properties and does not appear.

**Suspected cause:** roster indexing — a 3-player match rendered into a 2-player array, with the missing bot's writes collapsing onto index 0. Start at whatever maps the on-chain player array to the client token/card list.

### C2. Human is jailed for the bot's offense, and is asked to pay the bail
Direct consequence of C1, called out separately because it blocks play.

At 2:00 the log reads "Top Hat rolled 5+4 → Jail / Just Visiting" then "🚔 **Top Hat** went to jail" — and the HUD header becomes `You (you) · in jail`, red token parked on JAIL. Repeats at 3:45. At 3:49 the human is shown a **"Pay $50 bail"** button for a sentence they did not earn. The game ends (3:51) with the human still flagged in jail.

### C3. Money created from nothing — both players credited on one rent event
At 2:55→2:57 the log shows "Top Hat received $8" **and** "Vanderbilt received $192" in the same block. Both balances rise: Vanderbilt $226 → $418 (+$192), You $264 → $272 (+$8). Nobody pays. Net in-game currency supply up $200.

Compare the correctly-shaped event three seconds later (3:00): "Top Hat received $8 / Vanderbilt paid $8" → Vanderbilt $418 → $410. The $192 has no counterparty.

Likely the same root cause as C1 (the payer is the unrendered seat), but verify separately — this one mints currency.

### C4. Player's turn with no button on screen
At 2:00–2:04 (~4.5s) the header says "You's turn · 45s", the HUD says "in jail", and the action bar is **empty**. The jail UI exists — it appears at 3:49 with "Pay $50 bail" / "Roll dice" — it simply wasn't offered here.

This is the exact moment a player concludes the game is frozen. Every state where `currentPlayer === you` must render something, even a disabled button labeled "Resolving…".

Related: the human's own jailing at 1:39 (`$478 · JAIL`) surfaced **no** announcement at all, while bots get a "🚔 went to jail" line.

---

## HIGH

### H1. Token movement is a teleport
Every move in the clip is instantaneous — 0:04→0:06, 0:19→0:21 (~4 squares in one frame), 1:03→1:04. No interpolation anywhere.

This is the largest single contributor to the "laggy" feeling. A teleport reads as *the screen glitched*, not *I moved 7 spaces*, and it removes the core Monopoly tension of counting squares toward someone's hotel.

### H2. Dice faces don't match the logged roll; sometimes a die is missing
The 3D dice are decorative and unlinked from the actual values.

- **3:40** — close-up, both faces clearly readable: **5 and 5**. Log says "Vanderbilt rolled **2+4** → Electric Company". Neither die matches, and 5+5 would be doubles while 2+4 is not.
- **0:54** — log "rolled 3+6", both dice show 1-pip faces.
- **2:45–2:46** — log "rolled 6+1", **only one die on the board**.

Drive the die mesh from the logged values rather than letting physics settle on a random face.

### H3. Dice vanish from the board for ~6s
0:27 → 0:33 there are no dice anywhere while play continues and the round advances 7 → 8. They pop back at 0:34. Also absent at 0:31 while the "Roll dice" button is active. Player has no visual anchor for what was rolled.

### H4. Headline ticker goes stale for 9–13 seconds
All three reviewers measured this independently. Worst cases:

| Time range | Duration | Frozen on |
|---|---|---|
| 0:54 – 1:07 | ~13s | "Vanderbilt rolled 3+6 → St. James Place" |
| 3:27 – 3:39 | ~12s | "Vanderbilt rolled 5+6 → Oriental Avenue" |
| 2:31 – 2:40 | ~9s | "Vanderbilt rolled 6+2 → Chance" |
| 3:16 – 3:25 | ~9s | "Vanderbilt rolled 6+5 → Short Line" |
| 0:18 – 0:25 | ~7.5s | "Top Hat rolled 5+6 → B&O Railroad" — *while the player's own token moves twice and a Buy prompt appears* |

During the 3:27–3:39 stall the `You` card is pinned at `$508 · CONNECT` across 8 consecutive frames while the camera swings and both tokens relocate. The HUD and ticker update on a slower cadence than the 3D scene. Worse than showing nothing — it actively misinforms about whose move it was.

### H5. Camera is unconstrained and reaches unplayable states
- **3:16–3:25 (~9s)** — near-zero elevation, board collapses to a flat ~100px sliver. No squares, no dice, no token positions readable. The game shows "Roll dice" in this state.
- **3:36–3:39** — zoomed inside the board; board runs off all four edges, 3D name tags balloon to ~150px and render **on top of** the right-hand player panel.
- **1:10, 3:18** — same near-horizon problem, less extreme.
- **0:43, 1:27, 1:31, 2:57, 3:06** — board clipped off the top or bottom of the viewport.
- **1:27, 1:51** — board geometry renders over the headline ticker, obscuring the text. At 0:24 a Free Parking tile renders on top of the "Pass" button.

No reset-view control visible anywhere. The player can trivially put themselves in a state where they cannot play.

### H6. Half the board's text is upside-down at any given time
Board text is painted flat on the surface and never billboards. The center "SOLOTYCOON" wordmark renders mirrored at 0:00, 0:16, 1:00, 1:48, 2:42, 3:40 — roughly half of sampled frames. Property names on the two far edges are always inverted: at 1:12 the bottom row (Marvin Gardens, Water Works, Ventnor, Atlantic) is crisp while the top row is illegible.

The game's own name upside-down is the first thing in frame at 0:00.

### H7. HUD position field renders `?` and raw emoji
- Literal `?` — 0:46, 2:13, 2:31, 3:10–3:16 (`You (you) $258 · ?`)
- Bare emoji with no name — 0:18 (`· 🚔`), 3:04 (`· 🚔`), 3:40 (`· ⚡`)
- Hard truncation with no ellipsis — ILLINOI, VIRGINI, PENNSYL, BOARDWA, ATLANTI, TENNESS, CONNECT, ORIENTA. There is visible empty space to the right inside the panel, so the cut is tighter than the layout needs.

Un-named tile types (Chance, Railroad, Electric Co., Free Parking) appear to be leaking their icon into a text field. A `?` reads as broken data.

### H8. Property chip shows a bare "4" with no denominator
From 0:27 to end of game, the human's railroad chip renders as just **"4"** instead of "1/4". Vanderbilt's reads "1/4" correctly in the same frame. Final chip strip at 2:42 reads `2/2 1/3 2/3 2/3 1/3 4 1/2` — one chip permanently missing its owned-count.

### H9. Portfolio chips are undecodable
A row of tiny colored swatches with fractions, no legend, no group names, no hover state. A player cannot answer "am I close to a monopoly?" — the central strategic question. At 2:42 the human's card gains an entire extra row of chips with no highlight or animation. At 2:49 the player already holds a complete group (`2/2`) and nothing marks it.

---

## MEDIUM

### M1. Turn timer runs backwards and never expires
The countdown increments across frames: 0:03 44s → 0:04 42s → 0:06 **45s**. Again 1:09 44s → 1:12 **46s**, then 1:15 43s → 1:18 40s → 1:21 **43s**. The value 46s exceeds the apparent 45s cap.

It never counts below ~34s and never triggers anything, so it appears to reset on some tick rather than actually running. Separately: a 45s clock for a one-button decision is far too generous to create tension, and it sits in the top-right corner far from the action button.

### M2. Turn indicator says "You's turn" during bot turns
0:00–0:25 reads "You's turn · 45s" continuously while the log narrates Vanderbilt and Top Hat rolling, buying, and paying. It does flip correctly to "Vanderbilt's turn" at 1:51, 2:06, 2:42, 3:39 — so the field works, it just isn't updated for Top Hat's turns. Consistent with C1: Top Hat has no seat, so its turn is attributed to "You".

### M3. Vanderbilt's cash flickers to a wrong value and reverts
1:51 shows **$212**; three seconds later, with byte-identical log text and no intervening money event, it shows **$462**. A $250 phantom swing that undoes itself. Looks like an optimistic local update being rolled back by authoritative state — *needs confirmation against the code path.*

### M4. Money floaters clip off-screen and overlap
Floaters render at board world-coordinates with no viewport clamping, so tokens near the left rail push labels off-canvas: 2:15 shows `−$32` truncated to `−$3?` and two floats stacked hard against each other; 2:33 shows `+$20…` cut mid-number; 0:27 shows `−$200` half-faded into the board surface.

The HUD balance itself snaps with no transition — 1:10→1:12 "$720" simply appears.

### M5. Bot turns are visually identical to a stuck game
During "Vanderbilt's turn" (1:51, 2:42, 3:39) the screen differs from the player's turn only by header text and which card has an orange border. No deliberation, no camera focus, no highlight. Bot turns are ~2/3 of the video, so this is a large share of the perceived lag.

### M6. Buy button loses its label mid-transaction
At 1:33 and 2:30 the primary button shows only a spinner — no "Buying…", no retained price — while the context line still reads "Mediterranean Avenue · $60". No confirmation of what was committed to.

### M7. Buy prompt gives no decision information
`Virginia Avenue · $160 | Pass | Buy — $160` (0:13) shows no rent, no color group, no "you'd own 2 of 3", no current cash. The player must decode the chip row and do the math in 45 seconds; most will click Buy reflexively, flattening the game's only real decision.

### M8. Player panel grows a second chip row and breaks alignment
Past 5 property groups the chip strip wraps and the panel silently grows ~17px taller (human from 1:21, Vanderbilt from 1:39). The two panels then have different heights and the gap shifts. At 3:42 Vanderbilt reaches 8 chips and starts colliding with the panel's fixed height.

### M9. On-chain feed is truthful but unpersuasive
8 rows of `⚡ Bot turn 52f6Eqth…` in small low-contrast grey — no timestamps, no latency, no links. The "EPHEMERAL ROLLUP" badge is ~11px. For a blockchain-game audience this is the differentiator and it's styled like a debug log; truncated base58 with no confirmation time proves nothing.

The strongest moment in the video is the ending — 4:06→4:09, "Settle to Solana" flips to "Settled ✓", the badge changes to "SOLANA DEVNET", and a settlement tx appears. That genuine ER→L1 story lasts ~3 seconds with no fanfare.

---

## OWNER-REPORTED (added after review — not found by the QA pass)

These came from the project owner watching the same session. Neither was caught by the three reviewers; both are considered valid and in scope.

### O1. Money floater shows the amount but not what was bought — **High**
When a property is purchased the floater reads just `−$160`. It never names the property. To learn *what* you bought you have to look up at the headline ticker — which is the element that is stale (H4) and, before the label fix, was also naming the wrong player (C1). So the single moment with good visual feedback is the moment that conveys the least information.

**Wanted:** name the asset on the floater itself — `−$160 · Virginia Avenue`. Red for money out, green for money in.

Note this partially overlaps M4 (floaters clip and overlap) and the UX recommendation to anchor floaters to the player's HUD card in screen-space rather than board world-space. Fix them together.

**Open design question:** on a *rent* event the same transfer is a debit for one player and a credit for the other, so red/green is ambiguous unless the floater has a defined point of view. Decide one: either all floaters render from the local player's perspective, or each player's floater renders anchored to their own HUD card. The latter is cleaner and matches the existing UX recommendation.

### O2. No ownership marking on the board tiles themselves — **High**
Property ownership is currently only legible in the HUD chip row, which is itself undecodable (H9). The board — the thing the player is actually looking at — carries no indication of who owns what.

**Wanted:** a persistent owner mark on each owned tile in that player's colour, plus a transient buy indicator on the tile at the moment of purchase (green/red amount on the tile).

This is the more valuable half of the owner's feedback: it answers "who owns this / am I close to a monopoly" on the board at a glance, and reduces dependence on the chip row entirely. Consider it a partial substitute for the H9 chip redesign rather than an addition to it.

- **On-chain feed ordering** — 2:18–2:28 shows six of eight rows as "Bot turn" with no "Roll dice" interleaved, while the log shows Vanderbilt landing on two properties. Two consecutive "Bot turn" entries with no roll between them at 2:15. Cannot tell from frames whether transactions are missing or merely rendered out of order — *verify against actual tx history.*
- **Flat balances across property landings** — 2:18–2:28, both balances unchanged ~10s while Vanderbilt lands on Pennsylvania then Boardwalk. Landing without buying is legitimately free, so this may be correct; flagged only because it coincides with the sparse tx window above.
- **Camera never frames the acting player** — at 2:22 the header announces Vanderbilt's move while Vanderbilt's token sits at the bottom edge, partially cut off.

---

## VERIFIED CORRECT (no bug)

- **Doubles grant another turn** — confirmed on four independent occasions: Top Hat 5+5 (1:01) → rolls again (1:12); Top Hat 3+3 (1:24) → rolls again (1:30); Vanderbilt 2+2 (2:13) → rolls again (2:15); Vanderbilt 1+1 (3:03) → rolls again (3:10).
- **Round counter** — monotonic 5 → 30 across the whole match, no backward jumps, no skips.
- **Chain speed** — only 3 frames in the entire clip show a pending spinner (1:33, 1:58, 2:30), each resolving within 1.5s. The rollup is fast. The lag is presentational.
- **Match completes** — 30 rounds in 4m12s, ~60 turns at ~4.2s per turn, no crash, no permanently stuck state, clean end screen, working ER→L1 settlement.

## NOT TESTABLE YET

- **Dice sum vs. squares actually moved** — the camera never holds still long enough across a single roll to count squares, and C1 makes "whose token moved" ambiguous. Becomes testable once C1 and H5 are fixed.
- **Three doubles → jail** — no player rolled three consecutive doubles in this match.

## NOT A BUG

- **macOS Control Center overlay** at 0:28–0:30 covers the top-right HUD. Recording artifact. If this clip is the demo submission, re-record.

---

## Suggested fix order

1. **C1 / C2 / C3 — the roster bug.** Everything else is noise until the player↔token mapping is correct. One fix likely resolves all three, plus M2 and M3.
2. **C4 — never leave the player with no button.** Audit every turn state for an empty action bar. Two hours; removes the worst "is it broken?" moment.
3. **H5 — constrain the camera.** Clamp polar angle to ~35°–65°, clamp zoom so the board holds 60–90% of the viewport, clamp pan to keep the board in the safe area, add a reset-view control and auto-return to default at the start of the player's turn. Kills the pancake, the extreme close-up, the clipping, and the ticker overlap in one change.
4. **H1 — animate the token hop.** ~250ms per square, ease-out, small vertical arc, squash on landing; cap total travel ~2.5s. Then sequence it: land the token → show the money floater → show the buy prompt. This converts most of the perceived lag into perceived pacing, because the player now watches something during seconds they currently spend staring at a frozen board.
5. **H2 / H3 — drive dice from logged values** and keep them on the table. Then make it a moment: cut to a dice-cam, scale the dice up 3–4×, ~900ms tumble, punch-scale on settle with a large screen-space `6 + 5 = 11` readout, distinct treatment for doubles.
6. **H4 — split the ticker.** Large center-screen "your event" that appears on the player's action and auto-clears after ~2.5s, plus a demoted opponent log in a side rail. Clear the headline the instant the player clicks Roll so it can never show a stale bot event during their turn.
7. **H6 — billboard the labels.** Render property names and the center wordmark as camera-facing sprites instead of painting them flat.
8. **H7 / H8 / H9 — HUD data hygiene.** Never render `?` or a bare emoji; fall back to the square name. Fix the missing chip denominator. Rebuild chips into per-group rows with filled pips and a flare when a group completes.
9. **M9 — make the on-chain feed the punchline.** Show per-tx latency (`⚡ Roll dice · 47ms · confirmed`), a running match counter, clickable explorer links, and promote the ER→L1 settlement at 4:06 into a real moment.
10. **M1 / M4 / M5 / M6 / M7 — polish.** Fix the backwards timer and cut it to ~15s next to the action button; move money floaters to screen-space anchored on the HUD card and count the balance up; give bot turns a visible "thinking" beat; label the buy button mid-flight; enrich the buy prompt with rent, group, and resulting cash.

**Bottom line:** the engineering is further along than the presentation. Items 1–6 are roughly two days of client work, touch no on-chain code, and would take this from "feels broken" to "feels fast."
