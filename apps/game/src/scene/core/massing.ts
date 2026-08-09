/**
 * The seven-rung massing set (colour groups 0-6; group 7 uses decoTower
 * directly). Ported verbatim from design/board-greybox.html (lines 833-980).
 * Split out of towers.ts to keep files under the ~300-line budget.
 *
 * Near-monochrome stone; brass appears only from rung 3 and only as a thin
 * band. The progression IS the design — each rung changes exactly one thing:
 *   0 brown    lowest, sloped cap
 *   1 lt blue  broader, sloped cap
 *   2 pink     roofs go FLAT
 *   3 orange   first brass — a thin cornice line
 *   4 red      heavier base, deeper cornice
 *   5 yellow   first SETBACK
 *   6 green    two setbacks, flat cap
 *   7 dk blue  four setbacks, crown, spire — the landmark (decoTower)
 */
import * as THREE from "three";

import { BOX, MAT_BRASS, MAT_STONE, MAT_STONE_DK } from "./palette";
import { decoTower } from "./towers";

/** Shared box-adder. Pivot at base, shadows on. */
function grouper() {
  const g = new THREE.Group();
  const add = (
    mat: THREE.Material,
    sx: number,
    sy: number,
    sz: number,
    x: number,
    y: number,
    z: number,
  ) => {
    const m = new THREE.Mesh(BOX, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  return { g, add };
}

/** Rung 0 — brown. The quiet floor of the set. Stone only. */
export function massBrown(w: number, d: number, h: number): THREE.Group {
  const { g, add } = grouper();
  const baseH = h * 0.7,
    capH = h - baseH;
  add(MAT_STONE, w, baseH, d, 0, 0, 0); // base mass
  add(MAT_STONE, w * 0.72, capH * 0.55, d * 0.72, 0, baseH, 0); // cap step
  add(MAT_STONE, w * 0.4, capH * 0.5, d * 0.4, 0, baseH + capH * 0.5, 0); // cap crest
  return g;
}

/** Rung 1 — light blue. Same idea, broader, a hint of plinth. Stone only. */
export function massLightBlue(w: number, d: number, h: number): THREE.Group {
  const { g, add } = grouper();
  const plinthH = h * 0.05,
    baseH = h * 0.62;
  add(MAT_STONE_DK, w * 0.98, plinthH, d * 0.98, 0, 0, 0); // plinth
  add(MAT_STONE, w, baseH, d, 0, plinthH, 0); // base mass

  const cap1H = h * 0.2,
    cap1Y = plinthH + baseH;
  add(MAT_STONE, w * 0.82, cap1H, d * 0.82, 0, cap1Y, 0); // cap step
  const cap2Y = cap1Y + cap1H,
    cap2H = h - cap2Y - h * 0.06;
  add(MAT_STONE, w * 0.56, cap2H, d * 0.56, 0, cap2Y, 0); // cap step
  add(MAT_STONE, w * 0.34, h - (cap2Y + cap2H), d * 0.34, 0, cap2Y + cap2H, 0); // crest
  return g;
}

/** Rung 2 — pink. The pivot: roofs go flat. First vertical rhythm. */
export function massPink(w: number, d: number, h: number): THREE.Group {
  const { g, add } = grouper();
  const bw = w * 0.72,
    bd = d * 0.72;
  add(MAT_STONE, bw, h, bd, 0, 0, 0); // flat volume

  const gi = 0.012;
  for (const gx of [-bw * 0.22, 0, bw * 0.22])
    add(MAT_STONE_DK, bw * 0.05, h * 0.86, gi, gx, h * 0.07, bd / 2 - gi / 2); // groove
  return g;
}

/** Rung 3 — orange. First metal on the board: a thin brass cornice line. */
export function massOrange(w: number, d: number, h: number): THREE.Group {
  const { g, add } = grouper();
  const bodyH = h * 0.9,
    gd = d * 0.03;
  add(MAT_STONE, w, bodyH, d, 0, 0, 0); // flat volume

  for (const gx of [-w * 0.26, 0, w * 0.26])
    add(MAT_STONE_DK, w * 0.08, bodyH * 0.86, gd, gx, bodyH * 0.07, d * 0.5 - gd * 0.5); // groove

  const cH = h * 0.02;
  add(MAT_BRASS, w * 1.06, cH, d * 1.06, 0, bodyH - cH, 0); // brass cornice
  return g;
}

/** Rung 4 — red. Heavier base, deeper cornice. Last unbroken volume. */
export function massRed(w: number, d: number, h: number): THREE.Group {
  const { g, add } = grouper();
  const plinthH = h * 0.16,
    cornice = h * 0.035;
  const shaftH = h - plinthH - cornice;

  add(MAT_STONE, w * 1.1, plinthH, d * 1.1, 0, 0, 0); // plinth
  add(MAT_STONE, w, shaftH, d, 0, plinthH, 0); // shaft

  for (let i = 0; i < 3; i++) {
    const t = (i + 1) / 4 - 0.5;
    add(
      MAT_STONE_DK,
      w * 0.05,
      shaftH * 0.94,
      d * 0.02,
      w * t,
      plinthH + shaftH * 0.03,
      d * 0.51,
    ); // groove
  }
  add(MAT_BRASS, w * 1.06, cornice, d * 1.06, 0, plinthH + shaftH, 0); // brass cornice
  return g;
}

/** Rung 5 — yellow. The first setback. */
export function massYellow(w: number, d: number, h: number): THREE.Group {
  const { g, add } = grouper();
  const baseH = h * 0.65,
    upperH = h - baseH;
  const uw = w * 0.65,
    ud = d * 0.65;

  add(MAT_STONE, w, baseH, d, 0, 0, 0); // base mass

  const gi = d * 0.02;
  for (let i = 0; i < 3; i++) {
    const x = -w / 2 + ((i + 1) / 4) * w;
    add(MAT_STONE_DK, w * 0.05, baseH * 0.94, gi, x, baseH * 0.03, d / 2 - gi / 2); // groove
  }

  const bandH = h * 0.03;
  add(MAT_BRASS, w * 1.06, bandH, d * 1.06, 0, baseH - bandH, 0); // setback band
  add(MAT_STONE, uw, upperH, ud, 0, baseH, 0); // setback mass
  const capH = h * 0.025;
  add(MAT_BRASS, uw * 0.9, capH, ud * 0.9, 0, baseH + upperH - capH, 0); // brass cap
  return g;
}

/** Rung 6 — green. Two setbacks, flat cap. No crown: stays below the landmark. */
export function massGreen(w: number, d: number, h: number): THREE.Group {
  const { g, add } = grouper();
  const hBase = h * 0.46,
    hMid = h * 0.34,
    hTop = h * 0.2;
  const wMid = w * 0.72,
    dMid = d * 0.72;
  const wTop = w * 0.5,
    dTop = d * 0.5;
  const yMid = hBase,
    yTop = hBase + hMid;

  add(MAT_STONE, w, hBase, d, 0, 0, 0); // base mass
  const gw = w * 0.03;
  for (let i = 0; i < 5; i++) {
    const gx = -w / 2 + ((i + 1) / 6) * w;
    add(MAT_STONE_DK, gw, hBase * 0.94, gw, gx, hBase * 0.03, d * 0.5); // groove
  }
  add(MAT_BRASS, w * 1.02, hBase * 0.045, d * 1.02, 0, yMid - hBase * 0.045, 0); // band

  add(MAT_STONE, wMid, hMid, dMid, 0, yMid, 0); // middle mass
  for (let i = 0; i < 3; i++) {
    const gx = -wMid / 2 + ((i + 1) / 4) * wMid;
    add(MAT_STONE_DK, wMid * 0.03, hMid * 0.9, gw, gx, yMid + hMid * 0.05, dMid * 0.5); // groove
  }
  add(MAT_BRASS, wMid * 1.03, hMid * 0.05, dMid * 1.03, 0, yTop - hMid * 0.05, 0); // band

  add(MAT_STONE, wTop, hTop, dTop, 0, yTop, 0); // top mass
  add(MAT_BRASS, wTop * 1.05, hTop * 0.08, dTop * 1.05, 0, yTop + hTop, 0); // flat cap
  return g;
}

export type MassBuilder = (w: number, d: number, h: number) => THREE.Group;

/** Colour group → builder. Index matches `group` in BOARD. */
export const GROUP_BUILDER: MassBuilder[] = [
  massBrown, // 0 brown
  massLightBlue, // 1 light blue
  massPink, // 2 pink
  massOrange, // 3 orange
  massRed, // 4 red
  massYellow, // 5 yellow
  massGreen, // 6 green
  decoTower, // 7 dark blue — the landmark
];
