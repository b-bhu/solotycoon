/** Shared canvas-texture finishing step, factored out of the source's several
 * inline copies of the same three lines (colorSpace + anisotropy + wrap). */
import * as THREE from "three";

export function finishTexture(c: HTMLCanvasElement, anisotropy: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
