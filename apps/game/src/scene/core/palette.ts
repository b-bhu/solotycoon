/**
 * Palette + shared materials. Ported verbatim from
 * design/board-greybox.html (lines 487-534, 646-722, 986-987, 1353-1357, 2111-2112).
 *
 * 1930s Atlantic City into Art Deco New York. Colours that existed: limestone
 * cream, brick, terracotta, deep park green, brass, and black lacquer. No
 * gradients, no glow — this should read as painted plastic on a table.
 */
import * as THREE from "three";

export const DECO = {
  card: 0xf2ece0, // printed board stock
  cardWarm: 0xe9e0cf,
  corner: 0xe0d4bd,
  slab: 0x22201d, // dark rim, like a boxed board
  // The centre is the banker's stage — a logo sits here, and later spoken
  // callouts. It has to hold type, so it stays close to the card colour
  // rather than competing with the tiles.
  felt: 0xe6dcc8,
  limestone: 0xe8dcc6,
  brick: 0x9e4a35,
  terra: 0xc2703f,
  green: 0x2f5d50,
  brass: 0xc9a227,
  lacquer: 0x2b2724,
  steel: 0x8a8f93,
};

/** Group bands, cheap → expensive. Deco-shifted, not primary-colour Monopoly. */
export const GROUP_COLOR = [
  0x6b4630, // 0 brown    — walnut
  0x8fb6c9, // 1 lt blue  — powder
  0xb4557f, // 2 pink     — dusty rose
  0xd4802f, // 3 orange   — amber
  0xb03b34, // 4 red      — lacquer red
  0xe3c04a, // 5 yellow   — brass yellow
  0x2f6d4f, // 6 green    — bottle green
  0x2f4a7a, // 7 dk blue  — midnight
];

export const std = (
  color: THREE.ColorRepresentation,
  roughness = 0.9,
  metalness = 0,
) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

export const MAT = {
  slab: std(DECO.slab, 0.75),
  felt: std(DECO.felt, 0.98),
  tile: std(DECO.card, 0.94),
  special: std(DECO.cardWarm, 0.94),
  corner: std(DECO.corner, 0.94),
  rail: std(DECO.lacquer, 0.55, 0.35),
  util: std(DECO.brass, 0.45, 0.55),
};

export const bandMats = GROUP_COLOR.map((c) => std(c, 0.82));

export const BOX = new THREE.BoxGeometry(1, 1, 1);
BOX.translate(0, 0.5, 0); // pivot at the base, so scale.y == height

// Shared building palette. Deliberately small — every distinct material is a
// shader compile at load, and on Android that cost is not hidden by the
// parallel-compile extension. Eight materials for the whole board.
export const MAT_STONE = std(DECO.limestone, 0.92);
export const MAT_STONE_DK = std(0xd6c8ac, 0.92); // recessed window bays
export const MAT_BRASS = std(DECO.brass, 0.4, 0.6);

// Faintly green-cast stone for the green group. Deliberately close to the
// limestone — enough to identify the set at a glance, nowhere near the
// saturated green that made the houses look like a children's toy.
export const MAT_STONE_GREEN = std(0xd6dccb, 0.92);
export const MAT_STONE_GREEN_DK = std(0xc2cab4, 0.92);

// Same idea for the yellow group — a warm sandstone cast, barely off limestone.
export const MAT_STONE_YELLOW = std(0xe4dcc0, 0.92);
export const MAT_STONE_YELLOW_DK = std(0xd2c7a4, 0.92);

// Red group. A red-tinted stone slides into pink or terracotta very quickly —
// the "too direct, childish" failure — so the stone stays a warm brick-grey and
// the red arrives as the CORNICE colour instead of brass. Accent, not paint.
export const MAT_STONE_RED = std(0xdcc9c0, 0.92);
export const MAT_STONE_RED_DK = std(0xc7ada3, 0.92);
export const MAT_TRIM_RED = std(0x9e4034, 0.6, 0.15);

// Orange group. Warm ochre stone, and a stepped-pyramid roof rather than a
// flat cap — red and yellow were both flat-topped, so orange needed a shape
// change, not a third tint.
export const MAT_STONE_ORANGE = std(0xe6d3b6, 0.92);
export const MAT_STONE_ORANGE_DK = std(0xd0b891, 0.92);
export const MAT_TRIM_ORANGE = std(0xb87333, 0.5, 0.35); // copper

// Pink group. Pale rose-grey stone with a slate roof — the first PITCHED
// roofline on the board, which is what marks this rank as older, lower-rise
// stock rather than another flat-topped block in a new colour.
export const MAT_STONE_PINK = std(0xe0d0cf, 0.92);
export const MAT_STONE_PINK_DK = std(0xc9b4b6, 0.92);
export const MAT_TRIM_PINK = std(0x7d6870, 0.7); // slate

// The bottom two ranks. These lose the setback entirely and become single
// low blocks — light blue keeps a thin parapet, brown has no trim at all.
// Bottoming the ladder out matters: the cheap tiles should look plain, not
// like a shorter version of an expensive one.
export const MAT_STONE_LTBLUE = std(0xd8dfe4, 0.92);
export const MAT_STONE_LTBLUE_DK = std(0xbcc7cf, 0.92);
export const MAT_TRIM_LTBLUE = std(0x8b9aa5, 0.75); // zinc

export const MAT_STONE_BROWN = std(0xd8cdbd, 0.93);
export const MAT_STONE_BROWN_DK = std(0xbfb09b, 0.93);

// Special-tile materials.
export const MAT_BAR = std(0x2e2a26, 0.5, 0.4); // dark iron
export const MAT_WATER = std(0x3f7f96, 0.6); // water blue

// Player + dice materials.
export const PLAYER_COLORS = [0xc4453a, 0x2f6d9e, 0xd9a12c, 0x3f8a5c]; // red, blue, gold, green
export const MAT_PLAYER = PLAYER_COLORS.map((c) => std(c, 0.72));
export const MAT_PLAYER_DK = PLAYER_COLORS.map((c) =>
  std(new THREE.Color(c).multiplyScalar(0.72).getHex(), 0.72),
);
export const MAT_SKIN = std(0xe8c9a8, 0.8);

export const MAT_PIP = std(0x2b2724, 0.5);
export const MAT_DIE = std(0xf4efe4, 0.45);

/** Tower footprint scale. Settled at 0.75 — thinner reads as a spike, wider
 *  loses the Deco proportion. Baked in rather than exposed as a control. */
export const TOWER_GIRTH = 0.75;
