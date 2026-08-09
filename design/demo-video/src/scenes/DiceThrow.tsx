import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { Die } from "../board/Dice";

const FACE_ROT: Record<number, [number, number, number]> = {
  1: [0, 0, 0],
  2: [-Math.PI / 2, 0, 0],
  3: [0, 0, Math.PI / 2],
  4: [0, 0, -Math.PI / 2],
  5: [Math.PI / 2, 0, 0],
  6: [0, 0, -Math.PI],
};

/**
 * Two dice tumbling in and settling on given values, keyed entirely off
 * `startFrame`-relative local time — no internal clock, no useFrame. Mirrors
 * the throwDice() animation in design/board-greybox.html but computed
 * deterministically per-frame for correct still-frame rendering.
 */
export const DiceThrow: React.FC<{
  values: [number, number];
  durationInFrames: number;
}> = ({ values, durationInFrames }) => {
  const frame = useCurrentFrame();
  const spots: [number, number][] = [
    [-0.55, 0.35],
    [0.5, -0.3],
  ];

  return (
    <group>
      {values.map((v, i) => {
        const k = Math.min(1, frame / durationInFrames);
        const ease = 1 - (1 - k) ** 2.2;
        const from: [number, number, number] = [spots[i][0] * 0.2, 3.0, spots[i][1] * 0.2 + 0.9];
        const to: [number, number, number] = [spots[i][0], 0.17, spots[i][1]];
        const x = interpolate(ease, [0, 1], [from[0], to[0]]);
        const z = interpolate(ease, [0, 1], [from[2], to[2]]);
        const hop = Math.sin(Math.PI * Math.min(1, k * 1.05)) * 1.3 * (1 - k);
        const bounce =
          k > 0.72 ? Math.abs(Math.sin((k - 0.72) * 26)) * 0.2 * (1 - k) ** 2 : 0;
        const y = to[1] + hop + bounce;

        const settle = Math.max(0, (k - 0.68) / 0.32);
        const t2 = settle * settle;
        const spin = [6 + i * 2, 5 + i, 6 - i] as const;
        const land = FACE_ROT[v];
        const rx = interpolate(t2, [0, 1], [spin[0] * k, land[0]]);
        const ry = interpolate(t2, [0, 1], [spin[1] * k, land[1]]);
        const rz = interpolate(t2, [0, 1], [spin[2] * k, land[2]]);

        return (
          <group key={i} position={[x, y, z]} rotation={[rx, ry, rz]}>
            <Die size={0.34} />
          </group>
        );
      })}
    </group>
  );
};
