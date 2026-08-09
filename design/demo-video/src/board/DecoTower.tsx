import React from "react";
import { DECO } from "./palette";

/**
 * A stepped Art Deco tower, ported from the setback-tower logic in
 * design/board-greybox.html's `decoTower()`. Rebuilt as static JSX (no
 * imperative THREE.Mesh construction) so it composes normally in R3F.
 *
 * Purely presentational — takes no frame input itself. Parent components
 * animate it (spin, reveal, scale) via `useCurrentFrame()`.
 */
export const DecoTower: React.FC<{
  width?: number;
  depth?: number;
  height?: number;
  steps?: 2 | 3 | 4;
  spire?: boolean;
  stoneColor?: string;
  stoneDkColor?: string;
  trimColor?: string;
}> = ({
  width = 1,
  depth = 1,
  height = 4,
  steps = 4,
  spire = true,
  stoneColor = DECO.limestone,
  stoneDkColor = DECO.limestoneDk,
  trimColor = DECO.brass,
}) => {
  const shape = [
    { s: 1.0, f: 0.42 },
    { s: 0.78, f: 0.26 },
    { s: 0.58, f: 0.17 },
    { s: 0.4, f: 0.1 },
  ].slice(0, steps);
  const span = shape.reduce((a, t) => a + t.f, 0);

  let y = 0;
  const tiers: React.ReactNode[] = [];
  shape.forEach((tier, i) => {
    const th = height * (tier.f / span) * 0.86;
    const sc = tier.s;
    const cx = width * sc;
    const cz = depth * sc;

    tiers.push(
      <group key={i} position={[0, y + th / 2, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[cx, th, cz]} />
          <meshStandardMaterial color={stoneColor} roughness={0.92} />
        </mesh>
        {/* Recessed bay striping on the long faces. */}
        <mesh position={[0, th * -0.5 + th * 0.09 + th * 0.41, cz / 2 + 0.006]}>
          <boxGeometry args={[cx * 0.62, th * 0.82, 0.02]} />
          <meshStandardMaterial color={stoneDkColor} roughness={0.92} />
        </mesh>
      </group>,
    );
    // Cornice cap for this tier.
    tiers.push(
      <mesh key={`cap-${i}`} position={[0, y + th, 0]} castShadow>
        <boxGeometry args={[cx * 1.06, height * 0.012, cz * 1.06]} />
        <meshStandardMaterial color={trimColor} roughness={0.4} metalness={0.6} />
      </mesh>,
    );
    y += th;
  });

  const topScale = shape[shape.length - 1].s;
  const crownW = width * topScale * 0.65;
  const crownD = depth * topScale * 0.65;

  return (
    <group>
      {tiers}
      <mesh position={[0, y + height * 0.025, 0]} castShadow>
        <boxGeometry args={[crownW, height * 0.05, crownD]} />
        <meshStandardMaterial color={trimColor} roughness={0.4} metalness={0.6} />
      </mesh>
      {spire && (
        <mesh position={[0, y + height * 0.05 + height * 0.045, 0]} castShadow>
          <boxGeometry
            args={[width * topScale * 0.18, height * 0.09, depth * topScale * 0.18]}
          />
          <meshStandardMaterial color={trimColor} roughness={0.4} metalness={0.6} />
        </mesh>
      )}
    </group>
  );
};
