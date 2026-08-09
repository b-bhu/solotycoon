/**
 * Two dice tumbled onto the board. Ported verbatim from
 * design/board-greybox.html (lines 2103-2229).
 *
 * The tumble is animated but the RESULT is not simulated: the chain decides
 * the roll (logic.rs::roll), so the dice snap to whatever face was already
 * rolled. Physics would fight the game, not serve it.
 */
import * as THREE from "three";

import { HALF, DEPTH } from "./layout";
import { BOX, MAT_DIE, MAT_PIP } from "./palette";

/**
 * Rotations that leave each value face-up. Index 0 = value 1.
 * Derived by rotating each face's normal onto +Y.
 */
const Q = Math.PI / 2;
const FACE_ROT: [number, number, number][] = [
  [0, 0, 0], // 1 up
  [-Q, 0, 0], // 2
  [0, 0, Q], // 3
  [0, 0, -Q], // 4
  [Q, 0, 0], // 5
  [0, 0, -Math.PI], // 6
];

/** Pip layout per face, in unit square coords. */
const PIPS: Record<number, [number, number][]> = {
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

export function makeDie(s: number): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(BOX, MAT_DIE);
  body.scale.set(s, s, s);
  body.position.y = -s / 2; // BOX pivots at its base; centre it
  body.castShadow = true;
  g.add(body);

  // Six faces, opposite sides summing to seven as on a real die.
  const half = s / 2 + 0.001,
    pr = s * 0.09;
  const faces: { v: number; n: [number, number, number] }[] = [
    { v: 1, n: [0, 1, 0] },
    { v: 6, n: [0, -1, 0] },
    { v: 2, n: [0, 0, 1] },
    { v: 5, n: [0, 0, -1] },
    { v: 3, n: [1, 0, 0] },
    { v: 4, n: [-1, 0, 0] },
  ];
  for (const { v, n } of faces) {
    for (const [a, b] of PIPS[v]) {
      const pip = new THREE.Mesh(BOX, MAT_PIP);
      pip.scale.set(pr, pr, pr);
      // Lay the pip on whichever face this is.
      if (n[1]) pip.position.set(a * s, n[1] * half - pr / 2, b * s);
      else if (n[2]) pip.position.set(a * s, b * s - pr / 2, n[2] * half);
      else pip.position.set(n[0] * half, b * s - pr / 2, a * s);
      g.add(pip);
    }
  }
  return g;
}

export const DIE_S = 0.34;

/**
 * Throws both dice to scattered spots inside the board's open centre, landing
 * on the given faces. Calls `onFrame` after each animation step so the
 * orchestrator can trigger a render (the scene renders on-demand otherwise).
 */
export async function throwDice(
  dice: [THREE.Group, THREE.Group],
  result: [number, number],
  onFrame?: () => void,
): Promise<[number, number]> {
  const vals = result;
  const inner = HALF - DEPTH - 0.7;

  // Two independent landing spots, kept apart so they never look placed.
  const spots: THREE.Vector3[] = [];
  for (let i = 0; i < 2; i++) {
    let p: THREE.Vector3;
    let tries = 0;
    do {
      p = new THREE.Vector3(
        (Math.random() * 2 - 1) * inner,
        DIE_S / 2,
        (Math.random() * 2 - 1) * inner,
      );
      tries++;
    } while (spots[0] && p.distanceTo(spots[0]) < 1.4 && tries < 30);
    spots.push(p);
  }

  const DUR = 900;
  await Promise.all(
    dice.map(
      (die, i) =>
        new Promise<void>((done) => {
          die.visible = true;
          const from = new THREE.Vector3(spots[i].x * 0.2, 3.4, spots[i].z * 0.2 + 1.2);
          const spin = new THREE.Vector3(
            6 + Math.random() * 6,
            5 + Math.random() * 6,
            6 + Math.random() * 6,
          );
          const land = FACE_ROT[vals[i] - 1];
          const t0 = performance.now();

          const frame = (now: number) => {
            const k = Math.min(1, (now - t0) / DUR);
            const ease = 1 - (1 - k) ** 2.2;
            die.position.lerpVectors(from, spots[i], ease);
            // Arc, then two decaying bounces on landing.
            const hop = Math.sin(Math.PI * Math.min(1, k * 1.05)) * 1.5 * (1 - k);
            const bounce =
              k > 0.72 ? Math.abs(Math.sin((k - 0.72) * 26)) * 0.22 * (1 - k) ** 2 : 0;
            die.position.y = spots[i].y + hop + bounce;

            // Tumble fast, then settle onto the face that was actually rolled.
            const settle = Math.max(0, (k - 0.68) / 0.32);
            const t = settle * settle;
            die.rotation.set(
              THREE.MathUtils.lerp(spin.x * k, land[0], t),
              THREE.MathUtils.lerp(spin.y * k, land[1], t),
              THREE.MathUtils.lerp(spin.z * k, land[2], t),
            );

            onFrame?.();

            if (k < 1) {
              requestAnimationFrame(frame);
            } else {
              die.position.copy(spots[i]);
              die.rotation.set(...land);
              onFrame?.();
              done();
            }
          };
          requestAnimationFrame(frame);
        }),
    ),
  );

  return vals;
}
