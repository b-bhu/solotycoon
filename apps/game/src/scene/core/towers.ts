/**
 * Art Deco setback tower — the hero building for the top colour group (dark
 * blue), and the shape every other group's massing rung (massing.ts) derives
 * its config from. Ported verbatim from design/board-greybox.html
 * (lines 629-831, 692-722 for TOWER_GROUPS).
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
