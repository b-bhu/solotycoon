/**
 * Ownership markers: an inner-edge colour chip plus a flag on a pole beside
 * the building. Ported verbatim from design/board-greybox.html (lines 2051-2101),
 * generalized from a hard-coded demo OWNERS map into a per-tile builder the
 * orchestrator can call for whichever tiles BoardView.owners marks as owned,
 * and recolour when ownership changes seat.
 */
import * as THREE from "three";

import { DEPTH, tileTransform } from "./layout";
import { BOX, MAT_BAR, MAT_PLAYER } from "./palette";

export interface OwnershipMarker {
  tile: number;
  chip: THREE.Mesh;
  flagCloth: THREE.Mesh;
  group: THREE.Group;
}

/**
 * Builds the two ownership cues for tile `i`, coloured for `seat`. Returns a
 * group (chip + flag) the caller adds to the scene, plus handles to recolour
 * later without rebuilding geometry.
 */
export function buildOwnershipMarker(i: number, seat: number): OwnershipMarker {
  const T = tileTransform(i);
  const horiz = T.side % 2 === 0;
  const bandDepth = DEPTH * 0.2;
  const group = new THREE.Group();

  // (a) inner-edge chip, sitting just inboard of the group band.
  const chipMat = MAT_PLAYER[seat % 4].clone();
  const chip = new THREE.Mesh(BOX, chipMat);
  const long = (horiz ? T.w : T.d) - 0.04;
  const thick = DEPTH * 0.07;
  chip.scale.set(horiz ? long : thick, 0.07, horiz ? thick : long);
  const inOff = (DEPTH - bandDepth) / 2 - bandDepth * 0.62;
  chip.position.set(T.x - T.outX * inOff, 0.003, T.z - T.outZ * inOff);
  chip.receiveShadow = true;
  group.add(chip);

  // (c) flag on a pole, offset to one side of the building.
  const flag = new THREE.Group();
  const poleH = 0.46,
    poleW = 0.028;
  const pole = new THREE.Mesh(BOX, MAT_BAR);
  pole.scale.set(poleW, poleH, poleW);
  pole.castShadow = true;
  flag.add(pole);
  const clothMat = MAT_PLAYER[seat % 4].clone();
  const cloth = new THREE.Mesh(BOX, clothMat);
  cloth.scale.set(0.2, 0.13, 0.02);
  cloth.position.set(0.1 + poleW / 2, poleH * 0.78, 0);
  cloth.castShadow = true;
  flag.add(cloth);

  // Stand it beside the building, toward the tile's outer rim but offset along
  // the edge so it never sits on top of the structure.
  const sideShift = (horiz ? T.w : T.d) * 0.3;
  const rimOff = DEPTH * 0.1;
  flag.position.set(
    T.x + T.outX * rimOff + (horiz ? sideShift : 0),
    0.05,
    T.z + T.outZ * rimOff + (horiz ? 0 : sideShift),
  );
  // Turn the flag so the cloth's BROAD FACE points outward, off the board's
  // edge — otherwise it flies edge-on and reads as a thin line from the
  // player's seat.
  flag.rotation.y = Math.atan2(T.outX, T.outZ);
  group.add(flag);

  return { tile: i, chip, flagCloth: cloth, group };
}

/** Recolours an existing marker in place for a new owning seat. */
export function recolorOwnershipMarker(marker: OwnershipMarker, seat: number): void {
  const mat = MAT_PLAYER[seat % 4];
  (marker.chip.material as THREE.MeshStandardMaterial).color.copy(mat.color);
  (marker.flagCloth.material as THREE.MeshStandardMaterial).color.copy(mat.color);
}

/** Disposes a marker's cloned materials (chip + flag geometry is shared BOX). */
export function disposeOwnershipMarker(marker: OwnershipMarker): void {
  (marker.chip.material as THREE.Material).dispose();
  (marker.flagCloth.material as THREE.Material).dispose();
}
