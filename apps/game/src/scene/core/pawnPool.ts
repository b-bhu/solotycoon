/**
 * Manages the four seats' pawns: creation, show/hide, name updates, and
 * routing tile-changes into the movePawn tween. Generalizes the source's
 * single hard-coded walking figure (design/board-greybox.html lines
 * 1828-1939, 1849-1896) into one entry per BoardView seat.
 */
import * as THREE from "three";

import { PLAYER_COLORS } from "./palette";
import { walkPawn, placePawn, playerFigure, type Pawn, type PawnWalk } from "./pawns";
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
  /** The walk currently in flight for this seat, if any. */
  walk: PawnWalk | null;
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
      entry = { pawn, name, moving: false, walk: null };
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
   * walks there tile-by-tile. Returns a promise that resolves when any
   * animation completes (or immediately if there was none).
   *
   * If the seat is already walking, the new tile EXTENDS that walk rather than
   * replacing it. Previously this branch called placePawn() — an instant
   * teleport — while the old walk was still running, which is what made the
   * game appear to fast-forward. The chain stays authoritative either way;
   * only the presentation changed.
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

    // Mid-walk: hand the newer destination to the walk in flight. It will
    // carry on from where the piece actually is to the newest known tile.
    if (entry.moving && entry.walk) {
      entry.walk.advanceTo(tile);
      return entry.walk.done;
    }

    if (entry.pawn.tile === tile) return Promise.resolve();

    if (!animate) {
      placePawn(entry.pawn, tile);
      return Promise.resolve();
    }

    // Walks forward to the target, matching the source's clockwise-only
    // semantics (no backward hops).
    const walk = walkPawn(entry.pawn, tile, this.boardLength);
    entry.moving = true;
    entry.walk = walk;
    return walk.done.finally(() => {
      // A newer walk may already have taken over; don't clear its state.
      if (entry.walk === walk) {
        entry.moving = false;
        entry.walk = null;
      }
    });
  }

  isAnyMoving(): boolean {
    return this.entries.some((e) => e?.moving);
  }

  /** Whether one seat's piece is mid-walk, so a new tile should extend it. */
  isMoving(seat: number): boolean {
    return this.entries[seat]?.moving ?? false;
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
      // Stop any walk before the meshes go away, so no hop frame runs against
      // a disposed pawn.
      entry.walk?.cancel();
      entry.walk = null;
      entry.moving = false;
      this.root.remove(entry.pawn.figure, entry.pawn.tag);
      (entry.pawn.tag.material as THREE.SpriteMaterial).map?.dispose();
      (entry.pawn.tag.material as THREE.SpriteMaterial).dispose();
    }
    this.entries = [];
  }
}
