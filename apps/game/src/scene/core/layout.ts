/**
 * Board data. Mirrors programs/solotycoon/src/constants.rs BOARD[40] exactly —
 * same order, same prices, same groups. Names are client-side only (the chain
 * never sees them), which is what makes US/JP/IN pure re-skins.
 *
 * Ported verbatim from design/board-greybox.html (lines 341-455).
 */

export const GO = "go";
export const PROP = "prop";
export const RAIL = "rail";
export const UTIL = "util";
export const CHANCE = "chance";
export const CHEST = "chest";
export const TAX = "tax";
export const JAIL = "jail";
export const PARK = "park";
export const GOTO = "goto";

export type TileKind =
  | typeof GO
  | typeof PROP
  | typeof RAIL
  | typeof UTIL
  | typeof CHANCE
  | typeof CHEST
  | typeof TAX
  | typeof JAIL
  | typeof PARK
  | typeof GOTO;

export type BoardTile = [kind: TileKind, name: string, price: number, group: number];

// Base rents, straight from constants.rs. Rent rules per logic.rs::rent_for:
//   property  — base, DOUBLED if one player owns the whole colour group
//   railroad  — 25 x 2^(owned-1)  →  25 / 50 / 100 / 200
//   utility   — dice total x4 (one owned) or x10 (both)
// Houses are not implemented on-chain yet: `level` exists in state but rent
// never reads it, so the card must not promise a house ladder.
export const RENT: Record<number, number> = {
  1: 2, 3: 4, 6: 6, 8: 6, 9: 8, 11: 10, 13: 10, 14: 12, 16: 14, 18: 14,
  19: 16, 21: 18, 23: 18, 24: 20, 26: 22, 27: 22, 29: 24, 31: 26, 32: 26,
  34: 28, 37: 35, 39: 50,
};

export const BOARD: BoardTile[] = [
  [GO, "GO", 0, -1],
  [PROP, "Mediterranean Ave", 60, 0],
  [CHEST, "Community Chest", 0, -1],
  [PROP, "Baltic Ave", 60, 0],
  [TAX, "Income Tax", 200, -1],
  [RAIL, "Reading RR", 200, 8],
  [PROP, "Oriental Ave", 100, 1],
  [CHANCE, "Chance", 0, -1],
  [PROP, "Vermont Ave", 100, 1],
  [PROP, "Connecticut Ave", 120, 1],
  [JAIL, "Jail", 0, -1],
  [PROP, "St. Charles Place", 140, 2],
  [UTIL, "Electric Company", 150, 9],
  [PROP, "States Ave", 140, 2],
  [PROP, "Virginia Ave", 160, 2],
  [RAIL, "Pennsylvania RR", 200, 8],
  [PROP, "St. James Place", 180, 3],
  [CHEST, "Community Chest", 0, -1],
  [PROP, "Tennessee Ave", 180, 3],
  [PROP, "New York Ave", 200, 3],
  [PARK, "Free Parking", 0, -1],
  [PROP, "Kentucky Ave", 220, 4],
  [CHANCE, "Chance", 0, -1],
  [PROP, "Indiana Ave", 220, 4],
  [PROP, "Illinois Ave", 240, 4],
  [RAIL, "B&O RR", 200, 8],
  [PROP, "Atlantic Ave", 260, 5],
  [PROP, "Ventnor Ave", 260, 5],
  [UTIL, "Water Works", 150, 9],
  [PROP, "Marvin Gardens", 280, 5],
  [GOTO, "Go To Jail", 0, -1],
  [PROP, "Pacific Ave", 300, 6],
  [PROP, "North Carolina Ave", 300, 6],
  [CHEST, "Community Chest", 0, -1],
  [PROP, "Pennsylvania Ave", 320, 6],
  [RAIL, "Short Line RR", 200, 8],
  [CHANCE, "Chance", 0, -1],
  [PROP, "Park Place", 350, 7],
  [TAX, "Luxury Tax", 100, -1],
  [PROP, "Boardwalk", 400, 7],
];

// --- Layout ------------------------------------------------------------
// Classic board: corners are square, the 9 tiles between them are narrower.
export const TILE = 1.0; // side-tile width
export const DEPTH = 1.55; // how far a tile reaches inward from the edge
export const CORNER = DEPTH; // corners are DEPTH x DEPTH
export const SIDE_SPAN = 9 * TILE;
export const HALF = CORNER + SIDE_SPAN / 2; // centre -> outer edge

export interface TileTransform {
  x: number;
  z: number;
  /** Footprint width (already swapped for rotated side tiles). */
  w: number;
  /** Footprint depth (already swapped for rotated side tiles). */
  d: number;
  isCorner: boolean;
  /** 0 bottom, 1 left, 2 top, 3 right. */
  side: number;
  /** Unit vector (x component) pointing from board centre outward. */
  outX: number;
  /** Unit vector (z component) pointing from board centre outward. */
  outZ: number;
}

/** Position + facing for tile `i`, walking clockwise from GO at the near-right corner. */
export function tileTransform(i: number): TileTransform {
  const isCorner = i % 10 === 0;
  const side = Math.floor(i / 10); // 0 bottom, 1 left, 2 top, 3 right
  const k = i % 10; // 0 = the corner that starts this side

  // Distance along the side from the outer rim to this tile's centre. Side
  // tiles start where the corner ends, so the run begins at a full CORNER.
  const t = CORNER + (k - 0.5) * TILE;
  const w = isCorner ? CORNER : TILE;
  const d = isCorner ? CORNER : DEPTH;
  const outer = HALF;

  let x: number, z: number, rot: number;
  if (side === 0) {
    // bottom edge, moving -X (GO is bottom-right)
    x = isCorner ? outer - CORNER / 2 : outer - t;
    z = outer - d / 2;
    rot = 0;
  } else if (side === 1) {
    // left edge, moving -Z
    x = -(outer - d / 2);
    z = isCorner ? outer - CORNER / 2 : outer - t;
    rot = Math.PI / 2;
  } else if (side === 2) {
    // top edge, moving +X
    x = isCorner ? -(outer - CORNER / 2) : -(outer - t);
    z = -(outer - d / 2);
    rot = 0;
  } else {
    // right edge, moving +Z
    x = outer - d / 2;
    z = isCorner ? -(outer - CORNER / 2) : -(outer - t);
    rot = Math.PI / 2;
  }

  // `rot` swaps the tile's footprint on the left/right edges. `outX`/`outZ` are
  // the unit vector pointing from the board centre outward for this side, so
  // callers never have to re-derive which axis reaches inward.
  const outX = side === 1 ? -1 : side === 3 ? 1 : 0;
  const outZ = side === 0 ? 1 : side === 2 ? -1 : 0;
  return { x, z, w: rot ? d : w, d: rot ? w : d, isCorner, side, outX, outZ };
}

/**
 * Building height straight from price, so the board's economy is visible as a
 * skyline: cheap browns are low blocks, Boardwalk towers. This is the main
 * thing the grey box is here to test.
 */
export function heightFor(kind: TileKind, price: number): number {
  if (kind === PROP) return 0.34 + (price / 400) * 2.0;
  if (kind === RAIL) return 0.78;
  if (kind === UTIL) return 0.92; // poles read as tall and thin
  if (kind === JAIL || kind === GOTO) return 0.72; // both jail corners get the bars
  return 0; // remaining corners + card/tax tiles stay flat for now
}
