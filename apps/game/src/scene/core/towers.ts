/**
 * Art Deco setback towers + the eight-rung massing set (one per colour group).
 * Ported verbatim from design/board-greybox.html (lines 629-980).
 */
import * as THREE from "three";

import {
  BOX,
  MAT_BRASS,
  MAT_STONE,
  MAT_STONE_DK,
  MAT_STONE_GREEN,
  MAT_STONE_GREEN_DK,
  MAT_STONE_YELLOW,
  MAT_STONE_YELLOW_DK,
  MAT_STONE_RED,
  MAT_STONE_RED_DK,
  MAT_TRIM_RED,
  MAT_STONE_ORANGE,
  MAT_STONE_ORANGE_DK,
  MAT_TRIM_ORANGE,
  MAT_STONE_PINK,
  MAT_STONE_PINK_DK,
  MAT_TRIM_PINK,
  MAT_STONE_LTBLUE,
  MAT_STONE_LTBLUE_DK,
  MAT_TRIM_LTBLUE,
  MAT_STONE_BROWN,
  MAT_STONE_BROWN_DK,
  TOWER_GIRTH,
} from "./palette";

export interface TowerOpts {
  steps?: number;
  stone?: THREE.Material;
  stoneDk?: THREE.Material;
  /** `trim: null` means NO metal — meaningful, not "use default". */
  trim?: THREE.Material | null;
  spire?: boolean;
  parapet?: boolean;
  gable?: boolean;
  ziggurat?: boolean;
}

/**
 * Per-colour-group tower config. Groups get the SAME tower, ranked by setback
 * count and a stone tint — never a different design. A colour group is a set:
 * its members are bought together and should look like siblings.
 *   7 dark blue — 4 steps, spire, plain limestone (the landmarks)
 *   6 green     — 3 steps, spire, faint green cast
 *   5 yellow    — 2 steps, NO spire, warm sandstone cast
 *   4 red       — 2 steps, NO spire, brick-grey stone, RED cornices
 *   3 orange    — 2 steps, ZIGGURAT roof, ochre stone, copper trim
 *   2 pink      — 1 step, GABLE roof, rose-grey stone, slate trim
 *   1 lt blue   — 1 step, flat + thin parapet, pale blue-grey stone, zinc
 *   0 brown     — 1 step, NO trim at all, plain warm stone (the bottom)
 */
export const TOWER_GROUPS: Record<number, TowerOpts> = {
  7: {},
  6: { steps: 3, stone: MAT_STONE_GREEN, stoneDk: MAT_STONE_GREEN_DK },
  5: { steps: 2, spire: false, stone: MAT_STONE_YELLOW, stoneDk: MAT_STONE_YELLOW_DK },
  4: {
    steps: 2,
    spire: false,
    stone: MAT_STONE_RED,
    stoneDk: MAT_STONE_RED_DK,
    trim: MAT_TRIM_RED,
  },
  3: {
    steps: 2,
    ziggurat: true,
    stone: MAT_STONE_ORANGE,
    stoneDk: MAT_STONE_ORANGE_DK,
    trim: MAT_TRIM_ORANGE,
  },
  2: {
    steps: 1,
    gable: true,
    stone: MAT_STONE_PINK,
    stoneDk: MAT_STONE_PINK_DK,
    trim: MAT_TRIM_PINK,
  },
  1: {
    steps: 1,
    parapet: true,
    stone: MAT_STONE_LTBLUE,
    stoneDk: MAT_STONE_LTBLUE_DK,
    trim: MAT_TRIM_LTBLUE,
  },
  0: {
    steps: 1,
    parapet: false,
    trim: null,
    stone: MAT_STONE_BROWN,
    stoneDk: MAT_STONE_BROWN_DK,
  },
};

/**
 * @param w footprint width
 * @param d footprint depth
 * @param h total height, base to spire tip
 * @returns tower with its pivot at the base centre
 */
export function decoTower(w: number, d: number, h: number, opts: TowerOpts = {}): THREE.Group {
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

  // Setbacks, each narrower and shorter than the one below. `steps` is the tier
  // count: four for the dark blues, three for the greens, and so on down — one
  // fewer step per rank is what separates the groups without a new design.
  const gr = TOWER_GIRTH;
  const steps = opts.steps ?? 4;
  const stone = opts.stone ?? MAT_STONE;
  const stoneDk = opts.stoneDk ?? MAT_STONE_DK;
  // Cornice/crown metal. Swapping this is a stronger group cue than tinting the
  // stone, and it keeps the tint subtle enough to stay out of toy territory.
  // `trim: null` is meaningful — it means NO metal, which is how the cheapest
  // rank reads as the bottom. So only fall back to brass when trim is absent.
  const trim = "trim" in opts ? opts.trim : MAT_BRASS;

  const SHAPE = [
    { s: 1.0, f: 0.42 },
    { s: 0.78, f: 0.26 },
    { s: 0.58, f: 0.17 },
    { s: 0.4, f: 0.1 },
  ];
  const tiers = SHAPE.slice(0, steps);
  // Re-normalise so a three-step tower still reaches its full height.
  const span = tiers.reduce((a, t) => a + t.f, 0);

  let y = 0;
  for (const { s, f } of tiers) {
    const th = h * (f / span) * 0.86; // leave headroom for crown + spire
    const sc = s * gr;
    add(stone, w * sc, th, d * sc, 0, y, 0);

    // Recessed window bays: a slightly darker slab inset on each long face,
    // which is what gives the stone its vertical striping at a glance.
    const bay = th * 0.82;
    add(stoneDk, w * sc * 0.62, bay, d * sc + 0.012, 0, y + th * 0.09, 0);
    add(stoneDk, w * sc + 0.012, bay, d * sc * 0.62, 0, y + th * 0.09, 0);

    // Cornice capping each setback. The cheapest rank passes trim:null and
    // gets none — no metal anywhere is what makes it read as the bottom.
    if (trim) add(trim, w * sc * 1.06, h * 0.012, d * sc * 1.06, 0, y + th, 0);
    y += th;
  }

  // Crown, sized off the topmost tier so a shorter tower gets a crown that
  // fits it rather than one built for a four-step silhouette. The spire is
  // what marks the top ranks — lower groups get a flat cap instead, so the
  // price ladder reads as SHAPE and not only as height.
  const topS = tiers[tiers.length - 1].s * gr;
  if (opts.parapet !== undefined) {
    // Bottom ranks: no crown at all. A thin parapet lip, or on the very
    // cheapest tile nothing — the plainness IS the rank.
    if (opts.parapet && trim) {
      add(trim, w * topS * 1.05, h * 0.02, d * topS * 1.05, 0, y, 0);
    }
  } else if (opts.gable) {
    // Pitched roof, stepped from four narrowing slabs so it reads as a slope
    // at board scale. The first sloped roofline on the board — everything
    // above this rank is flat, stepped, or spired, so a peak reads as older
    // and lower-rise without needing height to say it.
    const slabH = h * 0.035;
    const spans = [1.02, 0.8, 0.55, 0.28];
    spans.forEach((s, i) => {
      add(stone, w * topS * s, slabH, d * topS * 1.02, 0, y + slabH * i, 0);
    });
    if (trim) add(trim, w * topS * 1.06, h * 0.014, d * topS * 1.06, 0, y, 0); // eave line
  } else if (opts.ziggurat) {
    // Stepped pyramid roof: three quick stone steps instead of a metal cap.
    // A different SILHOUETTE, not another tint — two groups that differ only
    // by colour read as the same building twice.
    const capH = h * 0.055;
    for (const [scale, i] of [
      [0.82, 0],
      [0.58, 1],
      [0.34, 2],
    ]) {
      add(stone, w * topS * scale, capH, d * topS * scale, 0, y + capH * i, 0);
    }
    if (trim) add(trim, w * topS * 0.34 * 1.1, h * 0.014, d * topS * 0.34 * 1.1, 0, y + capH * 3, 0);
  } else {
    if (trim) add(trim, w * topS * 0.65, h * 0.05, d * topS * 0.65, 0, y, 0);
    if (opts.spire ?? true) {
      y += h * 0.05;
      if (trim) add(trim, w * topS * 0.18, h * 0.09, d * topS * 0.18, 0, y, 0);
    }
  }

  return g;
}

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
    add(MAT_STONE_DK, w * 0.05, shaftH * 0.94, d * 0.02, w * t, plinthH + shaftH * 0.03, d * 0.51); // groove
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
