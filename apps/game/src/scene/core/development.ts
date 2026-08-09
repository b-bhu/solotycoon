/**
 * Houses and hotels. Ported verbatim from design/board-greybox.html
 * (lines 1436-1484 for the tokens; 1643-1665 for the per-tile application,
 * which the source left unwired — `devSlots` was declared but never
 * populated because "houses were invisible next to the old boxes". The
 * boardScene orchestrator wires a `holder` Group per property tile so
 * `BoardView.levels[i]` actually renders.
 */
import * as THREE from "three";

import { BOX, MAT_BRASS, MAT_STONE, MAT_STONE_DK } from "./palette";

function grouper() {
  const g = new THREE.Group();
  const add = (
    mat: THREE.Material,
    sx: number,
    sy: number,
    sz: number,
    x: number,
    y: number,
    z: number,
  ) => {
    const m = new THREE.Mesh(BOX, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  return { g, add };
}

/**
 * One house — a small stone block with a stepped cap. Same material family as
 * the buildings; it reads as development because there are several of them in
 * a row, not because it's a different colour.
 * @returns group with pivot at base centre
 */
export function houseToken(s: number): THREE.Group {
  const { g, add } = grouper();
  const bodyH = s * 0.62;
  add(MAT_STONE, s * 0.82, bodyH, s * 0.82, 0, 0, 0); // body
  add(MAT_BRASS, s * 0.92, s * 0.07, s * 0.92, 0, bodyH, 0); // cornice
  add(MAT_STONE, s * 0.5, s * 0.16, s * 0.5, 0, bodyH + s * 0.07, 0); // cap
  return g;
}

/**
 * The hotel — a long, low roadside block. It reads as "one big building
 * replaced four small ones", which is the whole job.
 * @param w width available along the tile
 * @param d depth available
 * @param h height
 * @returns group with pivot at base centre
 */
export function motelToken(w: number, d: number, h: number): THREE.Group {
  const { g, add } = grouper();

  const plinthH = h * 0.12;
  const bodyH = h * 0.62;
  const bw = w * 0.9,
    bd = d * 0.66;

  add(MAT_STONE_DK, bw * 1.04, plinthH, bd * 1.1, 0, 0, 0); // plinth
  add(MAT_STONE, bw, bodyH, bd, 0, plinthH, 0); // main mass

  // Shallow vertical grooves, echoing the buildings' rhythm.
  const gd = bd * 0.03;
  for (let i = 0; i < 5; i++) {
    const x = -bw / 2 + ((i + 1) / 6) * bw;
    add(MAT_STONE_DK, bw * 0.035, bodyH * 0.8, gd, x, plinthH + bodyH * 0.1, bd / 2 - gd / 2);
  }

  // Brass roofline — the one piece of metal, same jewellery logic as the towers.
  add(MAT_BRASS, bw * 1.05, h * 0.05, bd * 1.05, 0, plinthH + bodyH, 0);
  // Low set-back penthouse so the silhouette isn't a plain slab.
  add(MAT_STONE, bw * 0.44, h * 0.18, bd * 0.7, 0, plinthH + bodyH + h * 0.05, 0);

  return g;
}

export interface DevSlot {
  /** Tile index 0-39. */
  tile: number;
  /** Empty group positioned in the tile's development lane; houses/motel mount here. */
  holder: THREE.Group;
  /** Lane span used to size the tokens. */
  span: number;
}

/**
 * Fills a property's development lane for `level`: 0-4 houses, 5 = motel.
 * Mirrors `Tile.level` in state.rs.
 */
export function setDevelopment(slot: DevSlot, level: number): void {
  for (const child of [...slot.holder.children]) {
    slot.holder.remove(child);
  }
  if (level <= 0) return;

  if (level >= 5) {
    const w = slot.span * 0.8;
    slot.holder.add(motelToken(w, w * 0.62, w * 0.3));
    return;
  }

  // Houses in a row, sized so four still fit the tile.
  const s = slot.span * 0.17;
  const gap = s * 1.25;
  const start = -((level - 1) * gap) / 2;
  for (let i = 0; i < level; i++) {
    const house = houseToken(s);
    house.position.x = start + i * gap;
    slot.holder.add(house);
  }
}
