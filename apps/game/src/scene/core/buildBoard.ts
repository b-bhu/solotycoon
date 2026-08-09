/**
 * One-time board construction: the 40 tile faces (with their painted marks),
 * colour bands, hero buildings (towers/massing/specials), and development
 * lane holders. Ported verbatim from design/board-greybox.html
 * (lines 1497-1637), factored out of the per-tile loop that used to live
 * inline in the page's module scope.
 */
import * as THREE from "three";

import {
  BOARD,
  CORNER,
  DEPTH,
  GO,
  GOTO,
  JAIL,
  PARK,
  PROP,
  RAIL,
  TAX,
  UTIL,
  CHANCE,
  CHEST,
  heightFor,
  tileTransform,
  type TileKind,
} from "./layout";
import { jailBlock, trainEngine, utilityPole, waterTower } from "./specials";
import { BOX, MAT, bandMats } from "./palette";
import { decoTower, TOWER_GROUPS } from "./towers";
import { cornerMarkTexture, tileMarkTexture, type CornerMarkKind, type TileMarkKind } from "./tileMarks";
import type { DevSlot } from "./development";

export interface TileFace extends THREE.Mesh {
  userData: { tile: number };
}

export interface BuiltBoard {
  tileFaces: TileFace[];
  /** Property tiles only, keyed by tile index — where houses/motel mount. */
  devSlots: Map<number, DevSlot>;
}

/** Builds every tile face, colour band, hero building and dev-lane holder onto `root`. */
export function buildBoard(root: THREE.Group, anisotropy: number): BuiltBoard {
  const tileFaces: TileFace[] = [];
  const devSlots = new Map<number, DevSlot>();

  for (let i = 0; i < BOARD.length; i++) {
    const [kind, name, price, group] = BOARD[i];
    const T = tileTransform(i);
    const horiz = T.side % 2 === 0; // bottom/top edges run along X

    // All four corners are painted onto the tile itself — flat markings, not
    // objects. `spin` turns each marking a quarter turn per side, which is
    // what keeps all four reading upright together.
    const markKind: CornerMarkKind | null =
      kind === GO ? "go" : kind === PARK ? "parking" : kind === JAIL ? "jail" : kind === GOTO ? "gotojail" : null;
    // Card and tax tiles are painted too, but they sit on narrow side tiles and
    // read from the outer edge rather than the board diagonal.
    const tileKind: TileMarkKind | null =
      kind === CHANCE
        ? "chance"
        : kind === CHEST
          ? "chest"
          : kind === TAX
            ? i === 4
              ? "incometax"
              : "luxurytax"
            : kind === RAIL
              ? "rail"
              : kind === UTIL
                ? i === 28
                  ? "water"
                  : "electric"
                : kind === PROP
                  ? "property"
                  : null;

    let mat: THREE.Material;
    if (markKind) {
      mat = new THREE.MeshStandardMaterial({
        map: cornerMarkTexture(markKind, (T.side * Math.PI) / 2, anisotropy),
        roughness: 0.94,
      });
    } else if (tileKind) {
      // The tile face isn't rotated, so the texture carries the rotation: a
      // quarter turn per side keeps every symbol upright from its own edge.
      const shown = kind === CHANCE || kind === CHEST ? 0 : price;
      mat = new THREE.MeshStandardMaterial({
        map: tileMarkTexture(tileKind, (T.side * Math.PI) / 2, name, shown, anisotropy),
        roughness: 0.94,
      });
    } else {
      mat = T.isCorner ? MAT.corner : kind === PROP ? MAT.tile : MAT.special;
    }
    const pad = 0.04;
    const face = new THREE.Mesh(BOX, mat) as unknown as TileFace;
    face.scale.set(T.w - pad, 0.05, T.d - pad);
    face.position.set(T.x, 0, T.z);
    face.receiveShadow = true;
    face.userData = { tile: i }; // makes the tile pickable
    root.add(face);
    tileFaces.push(face);

    // Colour band on the inner edge of the tile, facing the middle of the
    // board. Group colour lives here and nowhere else.
    if (kind === PROP && group >= 0) {
      const bandDepth = DEPTH * 0.2;
      const band = new THREE.Mesh(BOX, bandMats[group]);
      const bw = horiz ? T.w - pad : bandDepth;
      const bd = horiz ? bandDepth : T.d - pad;
      band.scale.set(bw, 0.062, bd);
      const inOff = (DEPTH - bandDepth) / 2;
      band.position.set(T.x - T.outX * inOff, 0.002, T.z - T.outZ * inOff);
      band.receiveShadow = true;
      root.add(band);

      // Development lane holder: an empty group between the colour band
      // (innermost, near the board centre) and the building footprint
      // (outward, near the rim) — the source declared `devSlots` but left it
      // unpopulated, so this placement is new: the tile's own centre sits in
      // exactly that gap for every property, corner or side.
      const holder = new THREE.Group();
      holder.position.set(T.x, 0.05, T.z);
      root.add(holder);
      devSlots.set(i, { tile: i, holder, span: horiz ? T.w : T.d });
    }

    const h = heightFor(kind, price);
    if (h <= 0) continue;

    // Side tiles: footprint hugs the outer rim, leaving an inner lane for
    // tokens. Corners are square and get a centred, larger footprint.
    let fw: number, fd: number, off: number;
    if (T.isCorner) {
      fw = fd = CORNER * 0.6;
      off = 0;
    } else {
      const along = (horiz ? T.w : T.d) * 0.62;
      const into = DEPTH * 0.4;
      off = (DEPTH - into) / 2 - 0.14;
      // Tiles carrying BOTH a name and an object pull the object INWARD,
      // away from the rim, so the name has clear space along the outer edge.
      if (kind === RAIL || kind === UTIL || kind === PROP) off -= DEPTH * 0.3;
      fw = horiz ? along : into;
      fd = horiz ? into : along;
    }

    // Trains and pole-lines are directional — they must run ALONG the edge,
    // not across it. The water tower is a tank on legs, square to the tile.
    const directional = kind === RAIL || (kind === UTIL && i !== 28);
    // Every property gets the SAME decoTower shape; TOWER_GROUPS[group] is
    // what varies the setback count/trim/roof per colour rank (source: the
    // per-tile loop always calls decoTower(...), never the massBrown..massGreen
    // set — those exist in massing.ts but are unused dead code in the source
    // too, kept here only because towers.ts/massing.ts export them verbatim).
    const towerOpts = kind === PROP ? TOWER_GROUPS[group] : undefined;
    const builder =
      kind === PROP
        ? towerOpts
          ? (bw2: number, bd2: number, bh2: number) => decoTower(bw2, bd2, bh2, towerOpts)
          : null
        : kind === JAIL || kind === GOTO
          ? jailBlock
          : kind === RAIL
            ? trainEngine
            : kind === UTIL
              ? i === 28
                ? waterTower
                : utilityPole
              : null;
    if (!builder) continue; // empty tile — name only, no placeholder box

    // Directional pieces are always built length-on-X; the rotation below
    // aligns them with the edge they sit on.
    const bw = directional ? (horiz ? fw : fd) : fw;
    const bd = directional ? (horiz ? fd : fw) : fd;
    const b = builder(bw, bd, h);

    b.position.set(T.x + T.outX * off, 0.05, T.z + T.outZ * off);
    // Corners have two outward faces. Turn them to face the board's
    // diagonal so their front points at the default camera.
    if (T.isCorner) {
      b.rotation.y = Math.atan2(T.x, T.z);
    } else if (directional) {
      // Align with the edge, then flip the two far sides a half-turn.
      // side: 0 bottom, 1 left, 2 top, 3 right.
      const QUARTER = Math.PI / 2;
      b.rotation.y = horiz ? (T.side === 2 ? Math.PI : 0) : T.side === 3 ? -QUARTER : QUARTER;
    }
    root.add(b);
  }

  return { tileFaces, devSlots };
}

export type { TileKind };
