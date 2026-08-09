/**
 * Special-tile 3D objects: jail bars, the railroad engine, the water tower,
 * and the utility pole line. Ported verbatim from design/board-greybox.html
 * (lines 1188-1343).
 */
import * as THREE from "three";

import { BOX, MAT_BAR, MAT_BRASS, MAT_STONE_DK, MAT_WATER } from "./palette";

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

/**
 * Jail (tile 10). Bars and nothing else — no walls, no roof, no figure.
 * The one corner that gets a 3D object rather than a painted marking:
 * a free-standing grille reads as "jail" instantly from any angle.
 * @returns group with pivot at base centre
 */
export function jailBlock(w: number, d: number, h: number): THREE.Group {
  const { g, add } = grouper();

  const barW = w * 0.045;
  const span = w * 0.9;
  const bars = 6;

  for (let i = 0; i < bars; i++) {
    const t = (i + 0.5) / bars;
    add(MAT_BAR, barW, h, barW, -span / 2 + t * span, 0, 0); // vertical bar
  }
  // Top and bottom rails tie them into a grille rather than loose posts.
  add(MAT_BAR, span + barW, barW, barW, 0, h - barW, 0); // top rail
  add(MAT_BAR, span + barW, barW, barW, 0, h * 0.08, 0); // bottom rail

  return g;
}

/**
 * Railroad (tiles 5, 15, 25, 35). A locomotive, side-on. No station, no track
 * bed — the train alone is the read. All four tiles use this: sameness is what
 * makes them register as a set.
 * @returns group with pivot at base centre
 */
export function trainEngine(w: number, d: number, h: number): THREE.Group {
  const { g, add } = grouper();

  // A locomotive reads as LONG and LOW: a slim barrel roughly 3× its own
  // height, a small cab at the back, a stack near the front. Proportion is
  // driven by LENGTH, not by the tile's height budget.
  const len = w * 1.25; // slight overhang along the edge is fine
  const H = Math.min(h, len * 0.34); // cap total height at ~1/3 the length
  const barrelD = d * 0.34; // slim keeps it train-shaped
  const wheelH = H * 0.16;
  const barrelH = H * 0.36;
  const barrelY = wheelH;

  // Barrel — long, low, front 70% of the engine.
  add(MAT_BAR, len * 0.66, barrelH, barrelD, -len * 0.15, barrelY, 0);
  // Smokebox front, slightly fatter.
  add(MAT_BAR, len * 0.07, barrelH * 1.12, barrelD * 1.12, -len * 0.45, barrelY, 0);

  // Cab at the back — the only tall part.
  const cabH = barrelH * 1.45;
  add(MAT_BAR, len * 0.26, cabH, barrelD * 1.25, len * 0.32, barrelY, 0);
  add(MAT_STONE_DK, len * 0.3, H * 0.06, barrelD * 1.45, len * 0.32, barrelY + cabH, 0); // roof

  // Stack near the front — the single silhouette cue that says "steam engine".
  const stackH = H * 0.34;
  add(MAT_BAR, len * 0.07, stackH, barrelD * 0.5, -len * 0.37, barrelY + barrelH, 0);
  add(MAT_BRASS, len * 0.1, H * 0.05, barrelD * 0.66, -len * 0.37, barrelY + barrelH + stackH, 0);
  // Steam dome, a smaller bump midway back.
  add(MAT_BRASS, len * 0.06, H * 0.07, barrelD * 0.5, -len * 0.08, barrelY + barrelH, 0);

  // Running board — the ledge the wheels hang below.
  add(MAT_STONE_DK, len * 0.94, H * 0.05, barrelD * 1.5, -len * 0.02, wheelH, 0);

  // Wheels: big drivers under the cab, small leading wheels at the front.
  for (const x of [0.12, 0.3]) {
    add(MAT_BRASS, len * 0.1, wheelH * 1.9, barrelD * 1.6, len * x, 0, 0);
  }
  for (const x of [-0.4, -0.26]) {
    add(MAT_BRASS, len * 0.06, wheelH * 1.2, barrelD * 1.6, len * x, 0, 0);
  }

  // Cowcatcher — stepped wedge off the nose.
  add(MAT_BAR, len * 0.05, wheelH * 1.5, barrelD * 1.2, -len * 0.5, 0, 0);
  add(MAT_BAR, len * 0.04, wheelH * 0.9, barrelD * 0.9, -len * 0.54, 0, 0);

  return g;
}

/**
 * Water Works (tile 28). A tank on legs — the water-tower silhouette everyone
 * knows. A recoloured power pole said nothing; the shape has to change.
 * @returns group with pivot at base centre
 */
export function waterTower(w: number, d: number, h: number): THREE.Group {
  const { g, add } = grouper();

  // Narrowed 25% — the tank was reading too wide and heavy for its tile.
  w *= 0.75;
  d *= 0.75;

  const legH = h * 0.46;
  const legW = w * 0.055;
  const legX = w * 0.24,
    legZ = d * 0.24;

  // Four splayed legs.
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      add(MAT_BAR, legW, legH, legW, sx * legX, 0, sz * legZ);
    }
  // Cross-bracing between the legs — reads as a trestle even when tiny.
  add(MAT_BAR, legX * 2, legW * 0.8, legW * 0.8, 0, legH * 0.45, legZ);
  add(MAT_BAR, legX * 2, legW * 0.8, legW * 0.8, 0, legH * 0.45, -legZ);

  // Tank: a wide drum, slightly tapered at the base.
  const tankH = h * 0.4;
  const tankW = w * 0.78;
  add(MAT_STONE_DK, tankW * 0.78, tankH * 0.14, tankW * 0.78, 0, legH, 0); // skirt
  add(MAT_WATER, tankW, tankH, tankW, 0, legH + tankH * 0.1, 0); // tank
  add(MAT_BRASS, tankW * 1.04, h * 0.022, tankW * 1.04, 0, legH + tankH * 0.42, 0); // band

  // Conical-ish roof, two stepped boxes, plus a finial.
  const roofY = legH + tankH * 1.1;
  add(MAT_STONE_DK, tankW * 0.92, h * 0.05, tankW * 0.92, 0, roofY, 0);
  add(MAT_STONE_DK, tankW * 0.55, h * 0.05, tankW * 0.55, 0, roofY + h * 0.05, 0);
  add(MAT_BRASS, legW, h * 0.05, legW, 0, roofY + h * 0.1, 0);

  return g;
}

/**
 * Electric Company (tile 12). Two poles carrying a wire — the silhouette
 * everyone reads as "power line".
 * @returns group with pivot at base centre
 */
export function utilityPole(w: number, d: number, h: number): THREE.Group {
  const { g, add } = grouper();
  const accent = MAT_BRASS;

  const poleW = w * 0.075;
  const poleX = w * 0.42; // pushed out toward the tile edges — the span is
  // what makes it read as a power line, not a pair
  // of posts standing next to each other
  const poleH = h * 0.88;

  for (const sx of [-1, 1]) {
    const x = sx * poleX;
    add(MAT_BAR, poleW, poleH, poleW, x, 0, 0); // pole
    // Cross-arm near the top, plus two small insulators sitting on it.
    add(accent, w * 0.34, h * 0.045, poleW * 0.9, x, poleH * 0.82, 0);
    add(accent, poleW * 0.8, h * 0.05, poleW * 0.8, x - w * 0.11, poleH * 0.86, 0);
    add(accent, poleW * 0.8, h * 0.05, poleW * 0.8, x + w * 0.11, poleH * 0.86, 0);
    add(MAT_BAR, poleW * 1.6, h * 0.03, poleW * 1.6, x, 0, 0); // footing
  }

  // The wire: a thin bar spanning the poles, with a slight droop suggested by
  // a second, lower segment in the middle.
  const wireY = poleH * 0.9;
  const wireT = h * 0.018;
  add(MAT_BAR, poleX * 0.9, wireT, wireT, -poleX * 0.55, wireY, 0);
  add(MAT_BAR, poleX * 0.9, wireT, wireT, poleX * 0.55, wireY, 0);
  add(MAT_BAR, poleX * 1.1, wireT, wireT, 0, wireY - h * 0.035, 0); // sag
  return g;
}
