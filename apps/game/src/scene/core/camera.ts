/**
 * Cameras. Ported from design/board-greybox.html (lines 1686-1761), which had
 * two modes (ortho "flat" / persp "tilted") driven by dev-HUD sliders. Those
 * sliders don't exist in the app, so `tilt`/`spin` are fixed defaults — the
 * same numbers the source's HUD started at: 40° / 45°.
 *
 * A third CameraMode, "ambient", is added for the contract: it ports the
 * source's `?embed=1` idea (board alone, no dev chrome) into a slow auto-orbit
 * for landing/spectate use, since embed mode had no live user input to react
 * to either — this gives it motion instead of a static frame.
 *
 * OrbitControls comes from the "three" package's own examples/jsm tree (same
 * npm package as "three" itself — no new dependency), matching the source's
 * `three/addons/controls/OrbitControls.js` import.
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

import { HALF } from "./layout";

export type CameraKind = "ortho" | "persp";
export type Camera = THREE.OrthographicCamera | THREE.PerspectiveCamera;

// Frame the board's *diagonal*, not its edge — once the camera swings round to
// a three-quarter angle the corners are what reach widest, so framing the edge
// crops them off.
export const FRAME = HALF * 2 * Math.SQRT2 * 1.16;

export const DEFAULT_TILT = 40; // degrees above the table
export const DEFAULT_SPIN = 45; // degrees of yaw around the board
/** Degrees of yaw per second while camera mode is "ambient". */
export const AMBIENT_SPIN_SPEED = 3;

/** Builds a camera of the given kind, matching the source's buildCamera(). */
export function buildCamera(kind: CameraKind, aspect: number): Camera {
  if (kind === "ortho") {
    const h = FRAME / 2,
      w = h * aspect;
    return new THREE.OrthographicCamera(-w, w, h, -h, 0.1, 200);
  }
  return new THREE.PerspectiveCamera(28, aspect, 0.1, 200);
}

export function buildControls(cam: Camera, domElement: HTMLElement): OrbitControls {
  const controls = new OrbitControls(cam, domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.target.set(0, 0, 0);
  return controls;
}

/**
 * Places the camera on an orbit around the board. `tilt` is the angle above the
 * table (90 = straight down); `spin` swings around it, so the default sits
 * three-quarter on and you read two sides of every building instead of one.
 * Ported verbatim from the source's applyTilt().
 */
export function applyOrbit(
  cam: Camera,
  tiltDeg: number,
  spinDeg: number,
  viewportAspect: number,
): void {
  const rad = THREE.MathUtils.degToRad(tiltDeg);
  const yaw = THREE.MathUtils.degToRad(spinDeg);
  // A perspective frustum is defined by its vertical FOV, so on a portrait
  // window the horizontal edge runs out first — pull back to compensate.
  const need = FRAME * Math.max(1, 1 / viewportAspect);
  const isOrtho = (cam as THREE.OrthographicCamera).isOrthographicCamera === true;
  const dist = isOrtho ? 30 : need / (2 * Math.tan(THREE.MathUtils.degToRad(14)));
  const ground = Math.cos(rad) * dist;
  cam.position.set(Math.sin(yaw) * ground, Math.sin(rad) * dist, Math.cos(yaw) * ground);
  cam.lookAt(0, 0, 0);
}

/** Resizes the camera's frustum for a new viewport, matching the source's resize(). */
export function resizeCamera(cam: Camera, width: number, height: number): void {
  const a = width / height;
  if ((cam as THREE.OrthographicCamera).isOrthographicCamera) {
    const orthoCam = cam as THREE.OrthographicCamera;
    // Same portrait correction as the perspective path: widen the box when the
    // window is taller than it is wide, so the board never crops.
    const hh = (FRAME / 2) * Math.max(1, 1 / a);
    orthoCam.left = -hh * a;
    orthoCam.right = hh * a;
    orthoCam.top = hh;
    orthoCam.bottom = -hh;
  } else {
    (cam as THREE.PerspectiveCamera).aspect = a;
  }
  cam.updateProjectionMatrix();
}
