import React, { useLayoutEffect, useRef } from "react";
import { useThree } from "@react-three/fiber";
import type { PerspectiveCamera as PerspectiveCameraImpl } from "three";

/**
 * A camera orbiting the board's centre. Every input is a plain number driven
 * by the caller from `useCurrentFrame()` — no internal animation, per the
 * "no useFrame, only useCurrentFrame" rule for Remotion + R3F.
 *
 * @remotion/three@4.0.507 doesn't export a PerspectiveCamera helper (drei is
 * not installed either), so this sets the camera directly. `set({ camera })`
 * is only called ONCE, on mount — calling it every render creates a
 * setState-in-render loop ("Maximum update depth exceeded") because R3F's
 * `set` triggers a store update that re-renders this component.
 */
export const OrbitCamera: React.FC<{
  tiltDeg: number;
  spinDeg: number;
  distance: number;
  lookAtY?: number;
  fov?: number;
}> = ({ tiltDeg, spinDeg, distance, lookAtY = 0.4, fov = 28 }) => {
  const ref = useRef<PerspectiveCameraImpl>(null);
  const { set, size } = useThree();

  const tilt = (tiltDeg * Math.PI) / 180;
  const yaw = (spinDeg * Math.PI) / 180;
  const ground = Math.cos(tilt) * distance;
  const x = Math.sin(yaw) * ground;
  const y = Math.sin(tilt) * distance;
  const z = Math.cos(yaw) * ground;

  // Runs on every render (position/fov change every frame), but never calls
  // `set()` again after mount — only direct mutation of the camera object.
  useLayoutEffect(() => {
    if (!ref.current) return;
    ref.current.position.set(x, y, z);
    ref.current.lookAt(0, lookAtY, 0);
    ref.current.aspect = size.width / size.height;
    ref.current.fov = fov;
    ref.current.updateProjectionMatrix();
  });

  // Register as the active camera exactly once.
  useLayoutEffect(() => {
    if (ref.current) set({ camera: ref.current });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <perspectiveCamera ref={ref} fov={fov} near={0.1} far={200} />;
};
