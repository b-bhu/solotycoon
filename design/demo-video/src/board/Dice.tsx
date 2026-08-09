import React from "react";

const PIP_LAYOUT: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [
    [-0.28, -0.28],
    [0.28, 0.28],
  ],
  3: [
    [-0.28, -0.28],
    [0, 0],
    [0.28, 0.28],
  ],
  4: [
    [-0.28, -0.28],
    [0.28, -0.28],
    [-0.28, 0.28],
    [0.28, 0.28],
  ],
  5: [
    [-0.28, -0.28],
    [0.28, -0.28],
    [0, 0],
    [-0.28, 0.28],
    [0.28, 0.28],
  ],
  6: [
    [-0.28, -0.3],
    [0.28, -0.3],
    [-0.28, 0],
    [0.28, 0],
    [-0.28, 0.3],
    [0.28, 0.3],
  ],
};

const FACES: { v: number; n: [number, number, number] }[] = [
  { v: 1, n: [0, 1, 0] },
  { v: 6, n: [0, -1, 0] },
  { v: 2, n: [0, 0, 1] },
  { v: 5, n: [0, 0, -1] },
  { v: 3, n: [1, 0, 0] },
  { v: 4, n: [-1, 0, 0] },
];

/** A single die, static geometry — position/rotation are driven by the parent. */
export const Die: React.FC<{ size?: number }> = ({ size = 0.34 }) => {
  const half = size / 2 + 0.001;
  const pr = size * 0.1;

  return (
    <group>
      <mesh castShadow>
        <boxGeometry args={[size, size, size]} />
        <meshStandardMaterial color="#f4efe4" roughness={0.45} />
      </mesh>
      {FACES.map(({ v, n }) =>
        PIP_LAYOUT[v].map(([a, b], j) => {
          let pos: [number, number, number];
          if (n[1]) pos = [a * size, n[1] * half, b * size];
          else if (n[2]) pos = [a * size, b * size, n[2] * half];
          else pos = [n[0] * half, b * size, a * size];
          return (
            <mesh key={`${v}-${j}`} position={pos}>
              <boxGeometry args={[pr, pr, pr]} />
              <meshStandardMaterial color="#2b2724" roughness={0.5} />
            </mesh>
          );
        }),
      )}
    </group>
  );
};
