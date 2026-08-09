/**
 * Manages ownership markers across all 40 tiles: builds one on first
 * ownership, recolors on a change of owning seat, removes on
 * unownership. Generalizes the source's hard-coded demo `OWNERS` map
 * (design/board-greybox.html lines 1947, 2057-2101) into a diff against
 * BoardView.owners.
 */
import * as THREE from "three";

import {
  buildOwnershipMarker,
  disposeOwnershipMarker,
  recolorOwnershipMarker,
  type OwnershipMarker,
} from "./ownership";

export class OwnershipPool {
  private markers = new Map<number, OwnershipMarker>();

  constructor(private root: THREE.Group) {}

  /** Applies a full owners array (index = tile, value = seat or null). */
  apply(owners: (number | null)[]): void {
    for (let tile = 0; tile < owners.length; tile++) {
      const seat = owners[tile];
      const existing = this.markers.get(tile);

      if (seat === null) {
        if (existing) {
          this.root.remove(existing.group);
          disposeOwnershipMarker(existing);
          this.markers.delete(tile);
        }
        continue;
      }

      if (!existing) {
        const marker = buildOwnershipMarker(tile, seat);
        this.root.add(marker.group);
        this.markers.set(tile, marker);
      } else {
        recolorOwnershipMarker(existing, seat);
      }
    }
  }

  dispose(): void {
    for (const marker of this.markers.values()) {
      this.root.remove(marker.group);
      disposeOwnershipMarker(marker);
    }
    this.markers.clear();
  }
}
