# US board — built state

Working file: [board-greybox.html](board-greybox.html). Open it directly in a
browser; the version badge in the panel tells you which build you're looking at.

Theme: **1930s Art Deco.** All geometry is code-authored stacked boxes — no
downloaded models, no textures on the buildings. Palette is near-monochrome
stone with one accent metal per group.

Tile indices and prices mirror `programs/solotycoon/src/constants.rs`. The chain
never sees names, so everything here is client-side and can't break the game.

---

## The rule that governs everything

**One object + its name per tile.**

Every readable tile follows it: jail bars, a locomotive, a water tower, a
question mark. A tile that has an object nobody can name is a failed tile.

Two rules underneath it:

- **Detail below ~2% of an object's height is invisible** at board scale.
  Windows, doors, porches and signage were all built once and all wasted.
  Silhouette and one colour do the work.
- **Groups are sets.** A colour group's members are bought together, so they
  share a design and differ only in height. Eight *different* building designs
  was the first attempt and it read as noise.

---

## 1. Properties — 22 tiles, 8 groups ✅ built

One tower design, ranked by **roofline** and **trim metal**. Rank reads as
shape, not only as height — from across the table you can tell a top-tier tile
from a bottom-tier one without comparing heights.

| # | Group | Tiles | Price | Roofline | Trim | Height |
|---|-------|-------|-------|----------|------|--------|
| 7 | Dk Blue | 37, 39 | $350–400 | 4 setbacks + crown + **spire** | brass | 2.09–2.34 |
| 6 | Green | 31, 32, 34 | $300–320 | 3 setbacks + spire | brass | 1.84–1.94 |
| 5 | Yellow | 26, 27, 29 | $260–280 | 2 setbacks, flat cap | brass | 1.49–1.58 |
| 4 | Red | 21, 23, 24 | $220–240 | 2 setbacks, flat | **red** | 1.31–1.40 |
| 3 | Orange | 16, 18, 19 | $180–200 | **ziggurat** stepped pyramid | copper | 1.29–1.39 |
| 2 | Pink | 11, 13, 14 | $140–160 | **gable** — first pitched roof | slate | 1.04–1.14 |
| 1 | Lt Blue | 6, 8, 9 | $100–120 | flat + thin parapet | zinc | 0.74–0.83 |
| 0 | Brown | 1, 3 | $60 | plain block | **none** | 0.55 |

Each group is a few lines in `TOWER_GROUPS`; `decoTower(w, d, h, opts)` takes
`steps`, `spire`, `ziggurat`, `gable`, `parapet`, `stone`, `stoneDk`, `trim`.

- Stone tints are deliberately *barely* off limestone. Saturated colour is what
  made an earlier pass look like a children's game.
- `trim: null` on brown means no metal anywhere — the plainness is the rank.
- Tower footprint is fixed at `TOWER_GIRTH = 0.75`.

## 2. Railroads — 4 tiles (5, 15, 25, 35) ✅ built

A **locomotive**, side-on, no station. Long and low — roughly 3:1
length-to-height. An earlier version filled the tile depth, came out cube-shaped
and read as nothing; the proportion is the whole design.

Nose points left. All four identical — sameness is what makes them a set.

## 3. Utilities — 2 tiles ✅ built

| Tile | Name | Object |
|------|------|--------|
| 12 | Electric Company | Two poles carrying a wire, spanning the tile width |
| 28 | Water Works | Tank on four braced legs — the water-tower silhouette |

Water Works was a recoloured power pole at first. Blue cross-arms say nothing;
the shape had to change.

## 4. Corners — 4 tiles ✅ built

| Tile | Treatment |
|------|-----------|
| 0 GO | Painted red arrow + "GO". Arrow points **left** — movement is clockwise, i.e. toward −X on the bottom edge |
| 10 Jail | **3D bars object** + "JAIL" |
| 20 Free Parking | Painted plan-view car + "FREE PARKING" |
| 30 Go To Jail | **Same 3D bars object** + "GO TO JAIL" |

Both jail corners share one object — that pairing is the point.

## 5. Card & tax tiles — 8 tiles ✅ built

Painted flat, no geometry, so they never compete with the skyline.

| Tiles | Symbol |
|-------|--------|
| 7, 22, 36 Chance | Red question mark |
| 2, 17, 33 Community Chest | Green chest with brass clasp |
| 4 Income Tax | Stack of gold coins · $200 |
| 38 Luxury Tax | Blue gem · $100 |

## 6. Tile labels ✅ built

Every tile carries its **name**, and every purchasable tile its **price**,
drawn from `BOARD` so the board can never disagree with what the program
charges. Name and price sit at the same height on every tile; tiles with an
object pull it inward so the label keeps the outer edge clear.

---

## Board & camera ✅ built

- 40 tiles, corners square, dark rim, plain centre panel with a diagonal
  SOLOTYCOON wordmark. Centre is reserved for the banker's callouts later.
- Colour band on each property's inner edge — the group colour lives there and
  nowhere else, so eight bright colours never fight the buildings.
- Default view: **tilted, 40° above, rotated 45°**, framed on the board's
  diagonal so nothing crops. Free orbit and zoom.
- Background is dark walnut — the board is the brightest thing on screen.
- Lighting: one warm key, cool sky fill, ACES tonemapping.

---

## Still to do

1. **Houses & hotels** — built once and pulled. They were invisible next to the
   old property boxes. Now that properties have real towers, development
   probably changes the tower (taller, extra band) rather than adding small
   objects beside it. Program stores `level` 0–4 = houses, 5 = hotel.
2. **Player tokens** — 4. Decision so far: animal mascots, no human characters,
   deliberately oversized so they read on a phone.
3. **Japan and India re-skins** — the whole point of the client-side naming.
   Same 40 tiles, same economics, different names and objects.

## Open questions

- Does development change the tower, or sit beside it?
- Do the cheap tiers need more presence, or is plainness correct?
- Token scale: realistic tokens vanish at board scale; how oversized is too
  oversized?
