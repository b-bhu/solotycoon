# SoloTycoon — 60s demo video

Target: ~60s. Judges first, social second. Every shot proves something works.

**One VO track**, generated once as a single MP3. Not the per-event banker
system — that's a game feature, wrong artifact for a video.

---

## The VO script

**v1 explained the product.** Wrong instinct for an ad — it read like a spec
sheet with pauses inserted. A trailer doesn't inform, it escalates. Short
punches, not sentences. Below is the rewrite.

Paste this whole block into the xAI TTS call as one `text`.

```
<build-intensity>You know this game.</build-intensity>

[pause] Buy it. [pause] Own it. [pause] Bankrupt everyone at the table.

<build-intensity>Now put it on chain.</build-intensity>

[pause] No server holding your money. [pause] No house running the odds.

<build-intensity>Just the board. [pause] The dice. [pause] And whoever's left standing.</build-intensity>

[inhale] Your move lands the second you make it.

[pause] Four players. [pause] Forty tiles. [pause] One tycoon.

<soft>Everyone else just visits.</soft>

[pause] <build-intensity>Become the SoloTycoon.</build-intensity>
```

**Runtime:** roughly 30–35s spoken — shorter and punchier than v1 on purpose.
A trailer that's too long stops being a trailer.

**Voice:** if `altair` came back flat, try a voice with more inherent grit or
swagger — you want it to sound like it's daring you, not describing the
product to you. The `<build-intensity>` tags are doing real work here; if the
voice doesn't react much to them, the escalation won't land regardless of the
words. Worth testing 2-3 voices on just the first line before committing.

---

## Shot list

Timings are approximate — cut to the VO, not to the clock. v2 is ~32s of VO,
so cuts come faster than v1 — this is closer to a trailer's rhythm than a demo's.

| # | Time | On screen | VO lands on |
|---|------|-----------|-------------|
| 1 | 0–3s | **Board alone**, full frame, close and slow — almost static. Let the first line breathe. | "You know this game." |
| 2 | 3–7s | Three quick cuts, one per beat: dice mid-air → pawn landing → tile card snapping open. | "Buy it. Own it. Bankrupt everyone." |
| 3 | 7–10s | **Pull back hard** to the full board, wide, board now visibly rotating fast. | "Now put it on chain." |
| 4 | 10–14s | **Lobby fade** — glass clearing to reveal the board underneath. This IS the "no server" beat, don't explain it, just show the reveal. | "No server holding your money. No house running the odds." |
| 5 | 14–19s | **Orbit the skyline** — browns to spired towers — cut faster than v1, more like a sizzle. | "Just the board. The dice. Whoever's left standing." |
| 6 | 19–22s | **Dice throw**, fast cut in, land, cut out before they fully settle. | "Your move lands the second you make it." |
| 7 | 22–27s | **Rapid montage**, under 2s each: four players on board → flags on owned tiles → pawn hop → tile card. | "Four players. Forty tiles. One tycoon." |
| 8 | 27–30s | **One player figure alone**, others implied gone / off-frame. | "Everyone else just visits." |
| 9 | 30–33s | **Wordmark**, hard cut to black first, then the logo. Hold. | "Become the SoloTycoon." |

**Editing implication of the rewrite:** v1 was long dwelling shots explaining
one thing at a time. v2 wants FAST cuts — most shots under 3 seconds, several
under 1. That's a harder edit in Remotion than v1's slow holds, but it's what
actually sells "ad," not "demo."

---

## Capture list

Record these from `board-greybox.html`. Each one a separate clip — easier to
cut than one long take.

1. **Landing page**, ~10s, untouched (it orbits on its own) — `landing.html`
2. **Board orbit**, ~15s. Drag slowly through 90°, or let it sit and use the
   auto-orbit from the landing frame
3. **Dice**, ~6s. Hit *Roll & move*, capture the throw and settle
4. **Pawn move**, ~8s. Hit *+3* or *+7*
5. **Tile tap**, ~6s. Click Boardwalk, let the card open, hold
6. **Flags**, ~8s. Orbit past the owned tiles on the left edge
7. **Lobby**, ~10s. Open lobby, click *Add bot*, then *Start game* — the fade
   is the shot
8. **Wordmark**, ~4s. Zoom into the centre panel, or a still with the logo

**Capture settings:** 1920×1080, 60fps if the recorder allows, no cursor if it
can be hidden. Full-screen the browser first.

---

## Edit notes

- **No hard cuts on black.** Cut on motion — the board is always moving, so a
  straight cut between two orbiting shots reads smooth.
- **Slow everything.** Instinct is fast cuts; a 3D board reads better held. Ten
  shots in sixty seconds is already brisk.
- **Music:** one bed, low. Something upright — brass, a walking bass. It should
  sit well under the VO, not compete.
- **Sound effects:** only three worth adding — the dice, the purchase register,
  and one soft chime on the final wordmark. Anything more fights the VO.
- **Text on screen:** only the last card. Everything else is spoken.
- **Ducking:** music drops ~8dB whenever the VO is talking.

---

## If time runs out

Cut in this order:
1. Shot 7 (flags) — nice, not essential
2. Shot 8 (lobby) — the bots line can play over board footage instead
3. Shot 6 (tile tap) — the card is hard to read at speed anyway

The irreducible version is shots 1, 3, 4, 5, 10: board, orbit, dice, move,
wordmark. Thirty seconds, still proves the thing works.
