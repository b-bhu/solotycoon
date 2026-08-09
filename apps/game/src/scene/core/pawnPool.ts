/**
 * Manages the four seats' pawns: creation, show/hide, name updates, and
 * routing tile-changes into the movePawn tween. Generalizes the source's
 * single hard-coded walking figure (design/board-greybox.html lines
 * 1828-1939, 1849-1896) into one entry per BoardView seat.
 */
import * as THREE from "three";

import { PLAYER_COLORS } from "./palette";
import { movePawn, placePawn, playerFigure, type Pawn } from "./pawns";
import { nameTag } from "./textures";

const PAWN_S = 0.46; // ~30% of a corner tile, matches the source's PAWN_S

/** Resting height of a pawn on the board, matching pawnSpot(). */
const BASE_Y = 0.05;
/** How far the active seat's piece floats above the rest. */
const ACTIVE_LIFT = 0.32;

export interface SeatPawnEntry {
  pawn: Pawn;
  name: string;
  moving: boolean;
}

export class PawnPool {
  private entries: SeatPawnEntry[] = [];

  constructor(
    private root: THREE.Group,
    private anisotropy: number,
    private boardLength: number,
  ) {}

  /** Ensures a pawn exists for `seat`, building it lazily on first occupancy. */
  private ensure(seat: number, name: string, colorIndex: number, tile: number): SeatPawnEntry {
    let entry = this.entries[seat];
    if (!entry) {
      const figure = playerFigure(colorIndex, PAWN_S);
      const tag = nameTag(name, PLAYER_COLORS[colorIndex % 4], PAWN_S, this.anisotropy);
      this.root.add(figure, tag);
      const pawn: Pawn = { seat, figure, tag, tile, size: PAWN_S };
      entry = { pawn, name, moving: false };
      this.entries[seat] = entry;
      placePawn(pawn, tile);
    }
    return entry;
  }

  setVisible(seat: number, visible: boolean): void {
    const entry = this.entries[seat];
    if (!entry) return;
    entry.pawn.figure.visible = visible;
    entry.pawn.tag.visible = visible;
  }

  /** Renames a seat's tag in place (rebuilds the sprite texture). */
  private retag(entry: SeatPawnEntry, name: string, colorIndex: number): void {
    if (entry.name === name) return;
    const oldTag = entry.pawn.tag;
    this.root.remove(oldTag);
    (oldTag.material as THREE.SpriteMaterial).map?.dispose();
    (oldTag.material as THREE.SpriteMaterial).dispose();
    const tag = nameTag(name, PLAYER_COLORS[colorIndex % 4], PAWN_S, this.anisotropy);
    tag.position.copy(oldTag.position);
    tag.visible = oldTag.visible;
    this.root.add(tag);
    entry.pawn.tag = tag;
    entry.name = name;
  }

  /**
   * Reconciles one seat against its latest view. Snaps into place immediately
   * unless `animate` is true and the tile actually changed, in which case it
   * hops tile-by-tile. Returns a promise that resolves when any animation
   * completes (or immediately if there was none).
   */
  reconcile(
    seat: number,
    occupied: boolean,
    name: string,
    colorIndex: number,
    tile: number,
    animate: boolean,
  ): Promise<void> {
    if (!occupied) {
      this.setVisible(seat, false);
      return Promise.resolve();
    }

    const entry = this.ensure(seat, name, colorIndex, tile);
    this.setVisible(seat, true);
    this.retag(entry, name, colorIndex);

    if (entry.pawn.tile === tile) return Promise.resolve();

    if (!animate || entry.moving) {
      placePawn(entry.pawn, tile);
      return Promise.resolve();
    }

    // Steps forward from the current tile to the target, matching the
    // source's clockwise-only movePawn() semantics (no backward hops).
    const steps = (tile - entry.pawn.tile + this.boardLength) % this.boardLength;
    entry.moving = true;
    return movePawn(entry.pawn, steps, this.boardLength).finally(() => {
      entry.moving = false;
    });
  }

  isAnyMoving(): boolean {
    return this.entries.some((e) => e?.moving);
  }

  /** The figure for a seat, for effects that act on it (the payer's shake). */
  figure(seat: number): THREE.Group | null {
    return this.entries[seat]?.pawn.figure ?? null;
  }

  /**
   * Marks whose turn it is by lifting that piece clear of the board.
   *
   * The active player is otherwise indistinguishable from the rest — you have
   * to read the side panel to know who is up. Height reads instantly and,
   * unlike a colour change, doesn't collide with the seat colours already in
   * use. Skips a pawn mid-hop, whose Y is owned by the tween.
   */
  setActiveSeat(seat: number | null): void {
    this.entries.forEach((entry, i) => {
      if (!entry || entry.moving) return;
      const lift = i === seat ? ACTIVE_LIFT : 0;
      entry.pawn.figure.position.y = BASE_Y + lift;
      entry.pawn.tag.position.y = BASE_Y + lift + entry.pawn.size * 1.3;
    });
  }

  dispose(): void {
    for (const entry of this.entries) {
      if (!entry) continue;
      this.root.remove(entry.pawn.figure, entry.pawn.tag);
      (entry.pawn.tag.material as THREE.SpriteMaterial).map?.dispose();
      (entry.pawn.tag.material as THREE.SpriteMaterial).dispose();
    }
    this.entries = [];
  }
}
