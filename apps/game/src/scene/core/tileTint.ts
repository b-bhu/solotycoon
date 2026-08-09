/**
 * Ownership readable at a glance: an owned tile's face takes a wash of the
 * owner's colour.
 *
 * The chip and flag mark ownership precisely, but you have to look for them.
 * Tinting the face itself means one glance reads the whole board — who holds
 * what, and where the blocks are.
 *
 * The wash is deliberately light. These faces carry printed names and prices,
 * and a strong tint would swamp them; the point is a readable board, not a
 * colourful one.
 */
import * as THREE from "three";

import { PLAYER_COLORS } from "./palette";
import type { TileFace } from "./buildBoard";

/** How far an owned face moves toward the owner's colour. */
const TINT_STRENGTH = 0.3;
/** Extra tint once the owner holds the whole colour group — a complete set
 *  is the thing worth spotting, so it reads stronger. */
const TINT_STRENGTH_SET = 0.46;

export class TileTint {
  /** Faces we have given a private material, so it can be restored. */
  private originals = new Map<number, THREE.Material>();
  private tinted = new Map<number, THREE.MeshStandardMaterial>();
  /** Last applied state per tile, to skip redundant work. */
  private applied = new Map<number, string>();

  constructor(private faces: TileFace[]) {}

  /**
   * @param owners     seat index per tile, or null
   * @param completed  tiles whose owner holds the full colour group
   */
  apply(owners: (number | null)[], completed: Set<number>): void {
    for (let tile = 0; tile < owners.length; tile++) {
      const seat = owners[tile];
      const key = seat === null ? "none" : `${seat}:${completed.has(tile) ? "set" : "part"}`;
      if (this.applied.get(tile) === key) continue;
      this.applied.set(tile, key);

      const face = this.faces[tile];
      if (!face) continue;

      if (seat === null) {
        this.restore(tile, face);
        continue;
      }

      const strength = completed.has(tile) ? TINT_STRENGTH_SET : TINT_STRENGTH;
      this.tint(tile, face, seat, strength);
    }
  }

  private tint(tile: number, face: TileFace, seat: number, strength: number): void {
    let mat = this.tinted.get(tile);
    if (!mat) {
      // Clone before touching colour: property faces share one material, so
      // mutating it in place would tint all forty tiles at once.
      const original = face.material as THREE.Material;
      this.originals.set(tile, original);
      mat = (original as THREE.MeshStandardMaterial).clone();
      this.tinted.set(tile, mat);
      face.material = mat;
    }

    // Start from the untinted colour each time, so re-tinting for a new owner
    // doesn't compound onto the previous wash.
    const base = (this.originals.get(tile) as THREE.MeshStandardMaterial).color;
    mat.color.copy(base).lerp(new THREE.Color(PLAYER_COLORS[seat % 4]), strength);
  }

  private restore(tile: number, face: TileFace): void {
    const original = this.originals.get(tile);
    if (!original) return;
    face.material = original;
    this.tinted.get(tile)?.dispose();
    this.tinted.delete(tile);
    this.originals.delete(tile);
  }

  dispose(): void {
    for (const [tile, mat] of this.tinted) {
      const face = this.faces[tile];
      const original = this.originals.get(tile);
      if (face && original) face.material = original;
      mat.dispose();
    }
    this.tinted.clear();
    this.originals.clear();
    this.applied.clear();
  }
}
