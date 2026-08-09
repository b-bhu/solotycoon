# PRD — 3D Board Client

**Date:** Aug 9, 2026 (submission day) · **Owners:** Bibhu (design authority) · Claude (integration)
**Design source of truth:** [design/board-greybox.html](../design/board-greybox.html) (v37) + [design/us-board.md](../design/us-board.md). When this PRD and the greybox disagree, the greybox wins; when the greybox and the chain disagree, the chain wins.

## 1. What we're building

Replace the 2D DOM board in `apps/game` with the v37 three.js Art Deco board, **driven live by on-chain state**, and reskin the app chrome (lobby + panels) to the greybox's paper-and-ink language. Nothing about the program, wallets, subscriptions, or transaction flow changes — this is a new renderer on the existing engine.

One sentence of intent: *the demo should look like a crafted heirloom set that happens to be alive on Solana.*

## 2. Design decisions — locked

These came out of the v37 review and are requirements, not suggestions:

| # | Decision |
|---|----------|
| D1 | Development **changes the tower** (girth / string-course bands / lit-window rows) — never objects beside it. Group roofline stays untouched so rank identity survives development. |
| D2 | **Hotel = one universal marker** (gold crown/cap, identical across all groups). |
| D3 | Cheap tiers stay plain. Verify light-blue parapet vs brown block reads at default camera; fix with *height*, not detail. |
| D4 | **Tokens:** animal mascots, flat seat colors, silhouette-first, no texture. Height ≈ pink/orange tower tier (~1.0–1.3 units) — never taller than yellow tier. |
| D5 | **Ownership** must read in 3D. Direction: owner-colored element at the tower/tile base (banner or plinth band) — final treatment is Bibhu's call, prototyped in the greybox before integration. |
| D6 | Fix **name-flag anchoring** — flags must visually attach to their tokens at every camera angle. |
| D7 | **Center panel = the banker.** Dice result, whose turn + countdown, and the narrated event feed ("Priya paid Bibhu $24 rent") live there. No side-panel duplication of what the center says. |
| D8 | Camera: default **tilted 40° / rotated 45°**, free orbit + zoom. **Flat** view is the spectator/replay framing. |
| D9 | App chrome (lobby, panels, buttons) adopts the greybox lobby's paper language: ivory cards, ink serif headings, brick-red primary action, muted seat colors. The neon-dark theme is retired. |

## 3. Architecture (approach only — no surprises)

- The greybox's scene code moves into the app **nearly as-is** (it is deliberately dependency-light: three.js + code-authored geometry). No react-three-fiber, no rewrite: a plain module with a `mount(el)` / `update(gameState)` / `dispose()` surface, mounted in the game screen via a ref. `three` becomes a normal dependency (no CDN importmap in the app).
- **State drives the scene.** The existing `useGame` hook already produces decoded `GameState` + a diffed event stream. The scene consumes: seat positions (token placement + glide animation), `board[].owner` (D5 treatment), `board[].level` (D1/D2), `lastRoll`/turn/deadline (center banker), status (lobby/active/ended framing).
- The 2D board component is **kept in the tree behind a flag** until Phase 2 passes, then deleted. It is the fallback if integration bricks near the deadline.

## 4. Phases, in shipping order

Each phase is independently demoable; a phase that slips gets cut from the bottom, never the top.

**P1 — The board is alive** *(core, non-negotiable)*
Scene mounted in `GameScreen`, replacing the DOM grid. Tokens stand on correct tiles and move when state changes. Ownership (D5) and development (D1/D2) render from state. Status/turn shown in center (D7, static text is fine here).
*Accept:* watch a bot-vs-bot game play itself on the 3D board via the ER, tokens tracking every roll.

**P2 — You can play it** *(core, non-negotiable)*
Action UI in paper language (D9): roll / buy / pass / bail buttons, player cards, error surfaces. Buy prompt names the tile the token is standing on. Spectator mode = no controls + flat camera default (D8).
*Accept:* full human game start-to-settle on the 3D board, two browsers.

**P3 — It feels like a game** *(high value, cut only under duress)*
Token glide tile-to-tile (not teleport), dice roll moment in the center, money-change ticks in the banker feed, turn spotlight on the active token. Flag anchoring fixed (D6).
*Accept:* a 60-second screen recording needs no narration to be understood.

**P4 — The chrome matches** *(polish)*
Lobby reskin to the greybox "Table" design: seat rows, add-bot affordance, config chips (values remain program constants — display only), open lobbies + live-games watch lists in paper cards.
*Accept:* no screen in the app still shows the neon-dark theme.

**P5 — Stretch, only if P1–P4 are green:** Japan/India object reskins (names already ship), houses gameplay instruction wired to D1 visuals, VRF dice.

## 5. Non-goals (today)

Mobile layout polish · native builds · trading/auction/mortgage UI · sound · the 3D center hosting anything but the banker · re-theming the greybox itself (design iterations continue in `design/`, integration consumes them).

## 6. Risks

| Risk | Mitigation |
|---|---|
| three.js + Metro/Expo web friction | `three` is plain ESM, widely used in Metro; if the bundler fights, the scene loads in an iframe as a worst case — same module surface. |
| Time (submission tonight) | Phase order above; 2D fallback stays until P2; demo video records whatever the highest green phase is. |
| Scene perf with 40 label sprites + towers | v37 already renders it; we add per-frame updates only on state change, no continuous animation loop beyond tweens. |
| Design/integration stepping on each other | Bibhu iterates only in `design/`; integration pulls snapshots. The greybox file is never edited by integration. |

## 7. Submission checklist (tonight, owns its own hours)

README (architecture + run instructions) · demo video (the P3 acceptance recording + lobby → delegation badge flip → settle on-chain) · devnet program verified live · repo public + submitted before the deadline.
