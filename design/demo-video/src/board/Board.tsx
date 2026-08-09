import React, { useMemo } from "react";
import { DecoTower } from "./DecoTower";
import { DECO, GROUP_COLOR } from "./palette";

const TILE = 1.0;
const DEPTH = 1.55;
const CORNER = DEPTH;
const SIDE_SPAN = 9 * TILE;
const HALF = CORNER + SIDE_SPAN / 2;

/** Position + which board edge tile `i` sits on. Mirrors tileTransform() in
 *  design/board-greybox.html so the two boards agree on layout. */
function tileTransform(i: number) {
  const isCorner = i % 10 === 0;
  const side = Math.floor(i / 10);
  const k = i % 10;
  const t = CORNER + (k - 0.5) * TILE;
  const w = isCorner ? CORNER : TILE;
  const d = isCorner ? CORNER : DEPTH;
  const outer = HALF;

  let x = 0;
  let z = 0;
  if (side === 0) {
    x = isCorner ? outer - CORNER / 2 : outer - t;
    z = outer - d / 2;
  } else if (side === 1) {
    x = -(outer - d / 2);
    z = isCorner ? outer - CORNER / 2 : outer - t;
  } else if (side === 2) {
    x = isCorner ? -(outer - CORNER / 2) : -(outer - t);
    z = -(outer - d / 2);
  } else {
    x = outer - d / 2;
    z = isCorner ? -(outer - CORNER / 2) : -(outer - t);
  }
  const horiz = side % 2 === 0;
  return { x, z, w, d, isCorner, side, horiz };
}

// Simplified rank table (subset of TOWER_GROUPS from the real board) — enough
// variety for a skyline without porting all eight full configs.
const RANKS: {
  steps: 2 | 3 | 4;
  spire: boolean;
  stone: string;
  stoneDk: string;
  trim: string;
}[] = [
  { steps: 2, spire: false, stone: "#d8cdbd", stoneDk: "#bfb09b", trim: DECO.brass },
  { steps: 2, spire: false, stone: "#d8dfe4", stoneDk: "#bcc7cf", trim: "#8b9aa5" },
  { steps: 2, spire: false, stone: "#e0d0cf", stoneDk: "#c9b4b6", trim: "#7d6870" },
  { steps: 2, spire: false, stone: "#e6d3b6", stoneDk: "#d0b891", trim: "#b87333" },
  { steps: 2, spire: false, stone: "#dcc9c0", stoneDk: "#c7ada3", trim: "#9e4034" },
  { steps: 2, spire: false, stone: "#e4dcc0", stoneDk: "#d2c7a4", trim: DECO.brass },
  { steps: 3, spire: true, stone: "#d6dccb", stoneDk: "#c2cab4", trim: DECO.brass },
  { steps: 4, spire: true, stone: DECO.limestone, stoneDk: DECO.limestoneDk, trim: DECO.brass },
];

// 22 property tiles (indices), each mapped to a colour group 0-7, cheap -> dear.
const PROPERTIES: { tile: number; group: number; price: number }[] = [
  { tile: 1, group: 0, price: 60 },
  { tile: 3, group: 0, price: 60 },
  { tile: 6, group: 1, price: 100 },
  { tile: 8, group: 1, price: 100 },
  { tile: 9, group: 1, price: 120 },
  { tile: 11, group: 2, price: 140 },
  { tile: 13, group: 2, price: 140 },
  { tile: 14, group: 2, price: 160 },
  { tile: 16, group: 3, price: 180 },
  { tile: 18, group: 3, price: 180 },
  { tile: 19, group: 3, price: 200 },
  { tile: 21, group: 4, price: 220 },
  { tile: 23, group: 4, price: 220 },
  { tile: 24, group: 4, price: 240 },
  { tile: 26, group: 5, price: 260 },
  { tile: 27, group: 5, price: 260 },
  { tile: 29, group: 5, price: 280 },
  { tile: 31, group: 6, price: 300 },
  { tile: 32, group: 6, price: 300 },
  { tile: 34, group: 6, price: 320 },
  { tile: 37, group: 7, price: 350 },
  { tile: 39, group: 7, price: 400 },
];

/** Building height climbs with price, same formula as heightFor() on the real board. */
function heightFor(price: number) {
  return 0.34 + (price / 400) * 2.0;
}

/**
 * The board: dark rim, cream tiles, colour bands, and towers ranked by price.
 * `reveal` (0-1) drives a staggered rise-in of the towers — the only motion
 * owned by this component; everything else (camera, cuts) lives in the scenes.
 */
export const Board: React.FC<{ reveal?: number }> = ({ reveal = 1 }) => {
  const slabSize = HALF * 2;

  const towers = useMemo(
    () =>
      PROPERTIES.map((p, idx) => {
        const T = tileTransform(p.tile);
        const along = (T.horiz ? T.w : T.d) * 0.62;
        const into = DEPTH * 0.4;
        const off = (DEPTH - into) / 2 - 0.14 - DEPTH * 0.3;
        const fw = T.horiz ? along : into;
        const fd = T.horiz ? into : along;
        const outX = T.side === 1 ? -1 : T.side === 3 ? 1 : 0;
        const outZ = T.side === 0 ? 1 : T.side === 2 ? -1 : 0;
        const h = heightFor(p.price);
        const rank = RANKS[p.group];
        // Stagger so towers rise in price order, cheap tiles first.
        const delay = idx * 0.025;
        const local = Math.max(0, Math.min(1, (reveal - delay) / 0.35));
        const eased = local * local * (3 - 2 * local);

        return {
          key: p.tile,
          x: T.x + outX * off,
          z: T.z + outZ * off,
          fw,
          fd,
          h,
          rank,
          scaleY: Math.max(0.001, eased),
        };
      }),
    [reveal],
  );

  return (
    <group>
      {/* Rim */}
      <mesh position={[0, -0.06, 0]} receiveShadow>
        <boxGeometry args={[slabSize, 0.12, slabSize]} />
        <meshStandardMaterial color={DECO.slab} roughness={0.75} />
      </mesh>
      {/* Card-stock centre */}
      <mesh position={[0, 0, 0]} receiveShadow>
        <boxGeometry args={[HALF * 2 - DEPTH * 2, 0.02, HALF * 2 - DEPTH * 2]} />
        <meshStandardMaterial color={DECO.card} roughness={0.95} />
      </mesh>

      {/* Ring of 40 tile faces, corners a touch darker. */}
      {Array.from({ length: 40 }, (_, i) => {
        const T = tileTransform(i);
        return (
          <mesh key={i} position={[T.x, 0.001, T.z]} receiveShadow>
            <boxGeometry args={[T.w - 0.04, 0.03, T.d - 0.04]} />
            <meshStandardMaterial
              color={T.isCorner ? "#cdc8bf" : DECO.card}
              roughness={0.94}
            />
          </mesh>
        );
      })}

      {/* Colour bands, one per owned-property tile. */}
      {PROPERTIES.map((p) => {
        const T = tileTransform(p.tile);
        const bandDepth = DEPTH * 0.2;
        const bw = T.horiz ? T.w - 0.04 : bandDepth;
        const bd = T.horiz ? bandDepth : T.d - 0.04;
        const inOff = (DEPTH - bandDepth) / 2;
        const outX = T.side === 1 ? -1 : T.side === 3 ? 1 : 0;
        const outZ = T.side === 0 ? 1 : T.side === 2 ? -1 : 0;
        return (
          <mesh
            key={p.tile}
            position={[T.x - outX * inOff, 0.003, T.z - outZ * inOff]}
            receiveShadow
          >
            <boxGeometry args={[bw, 0.03, bd]} />
            <meshStandardMaterial color={GROUP_COLOR[p.group]} roughness={0.82} />
          </mesh>
        );
      })}

      {/* Towers, ranked cheap -> dear, rising in on `reveal`. */}
      {towers.map((t) => (
        <group key={t.key} position={[t.x, 0.05, t.z]} scale={[1, t.scaleY, 1]}>
          <DecoTower
            width={t.fw}
            depth={t.fd}
            height={t.h}
            steps={t.rank.steps}
            spire={t.rank.spire}
            stoneColor={t.rank.stone}
            stoneDkColor={t.rank.stoneDk}
            trimColor={t.rank.trim}
          />
        </group>
      ))}
    </group>
  );
};
