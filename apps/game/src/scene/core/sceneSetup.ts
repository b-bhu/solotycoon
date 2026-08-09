/**
 * Renderer, lights, board slab, and centre panel. Ported verbatim from
 * design/board-greybox.html (lines 457-548, 610-624).
 */
import * as THREE from "three";

import { BOX, DECO, MAT } from "./palette";
import { HALF, DEPTH } from "./layout";
import { centreTexture } from "./textures";

export interface SceneRig {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  root: THREE.Group;
  centreMat: THREE.MeshStandardMaterial;
}

/** Builds the renderer, scene, lights, slab and centre panel. Call once. */
export function buildSceneRig(el: HTMLElement): SceneRig {
  const scene = new THREE.Scene();
  // The room, not the country. A 1930s hotel lobby: dark walnut under a lamp.
  // Board is the brightest thing on screen; everything else recedes.
  scene.background = new THREE.Color("#241a14");

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  el.appendChild(renderer.domElement);

  // One warm key like a lamp hung over a table, plus a cool sky fill so the
  // shadow sides go blue-grey rather than muddy black.
  const key = new THREE.DirectionalLight(0xfff0d8, 2.35);
  key.position.set(7, 13, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 3;
  const S = 12;
  Object.assign(key.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 0.5, far: 46 });
  scene.add(key);
  scene.add(new THREE.HemisphereLight(0xbcd2e8, 0x8a7f6d, 0.9));

  // Filmic tonemapping keeps the brass and reds from blowing out to flat white.
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const root = new THREE.Group();
  scene.add(root);

  // Board slab — dark rim, so the cream tiles read as printed card sitting in a box.
  const slabSize = HALF * 2;
  const slab = new THREE.Mesh(BOX, MAT.slab);
  slab.scale.set(slabSize, 0.12, slabSize);
  slab.position.y = -0.12;
  slab.receiveShadow = true;
  root.add(slab);

  // --- Centre ---
  // The banker's stage. Drawn to a canvas texture so we can iterate on the
  // diagonal wordmark without touching geometry.
  const inner = HALF - DEPTH;
  const centreMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
  const centre = new THREE.Mesh(BOX, centreMat);
  centre.scale.set(inner * 2, 0.02, inner * 2);
  centre.position.y = -0.004;
  centre.receiveShadow = true;
  root.add(centre);

  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  centreMat.map = centreTexture("plain", anisotropy);
  centreMat.needsUpdate = true;

  return { scene, renderer, root, centreMat };
}

export { DECO };
