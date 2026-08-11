/**
 * Player figures, name tags, tile placement, and the tile-to-tile hop tween.
 * Ported verbatim from design/board-greybox.html (lines 1359-1428, 1864-1939),
 * generalized from a single hard-coded walking pawn (seat 0) to N seats driven
 * by BoardView, and fixed so every seat's name tag re-anchors to its pawn on
 * every frame of the move (the source only did this for seat 0).
 */
import * as THREE from "three";

import { audio } from "../../lib/audio";
import { DEPTH, tileTransform } from "./layout";
import { BOX, MAT_PLAYER, MAT_PLAYER_DK, MAT_SKIN } from "./palette";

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
 * One player figure. Pivot at the feet, so it sits directly on a tile.
 * @param seat 0-3, picks the colour
 * @param s overall height
 */
export function playerFigure(seat: number, s: number): THREE.Group {
  const { g, add } = grouper();
  const body = MAT_PLAYER[seat % 4];
  const dark = MAT_PLAYER_DK[seat % 4];

  const legH = s * 0.3;
  const torsoH = s * 0.36;
  const headR = s * 0.17;

  // Legs — two blocks, slightly apart, in the darker shade.
  add(dark, s * 0.13, legH, s * 0.15, -s * 0.09, 0, 0);
  add(dark, s * 0.13, legH, s * 0.15, s * 0.09, 0, 0);

  // Torso, tapering slightly at the shoulders.
  add(body, s * 0.34, torsoH * 0.62, s * 0.2, 0, legH, 0);
  add(body, s * 0.4, torsoH * 0.42, s * 0.22, 0, legH + torsoH * 0.6, 0);

  // Arms, held close so the silhouette stays compact.
  add(body, s * 0.08, torsoH * 0.68, s * 0.1, -s * 0.23, legH + torsoH * 0.16, 0);
  add(body, s * 0.08, torsoH * 0.68, s * 0.1, s * 0.23, legH + torsoH * 0.16, 0);

  // Head + a small hat brim, which reads as "person" faster than a bare ball.
  const headY = legH + torsoH;
  add(MAT_SKIN, headR * 1.1, headR, headR * 1.1, 0, headY, 0);
  add(dark, headR * 1.5, s * 0.03, headR * 1.5, 0, headY + headR, 0);
  add(dark, headR * 0.9, s * 0.06, headR * 0.9, 0, headY + headR + s * 0.03, 0);

  return g;
}

/**
 * Where a figure stands on tile `i`. Figures walk the OUTER strip — the lane
 * in front of each tile's printed name — so they parade past the labels and
 * the buildings rather than cutting through the middle of the board.
 */
export function pawnSpot(i: number): THREE.Vector3 {
  const T = tileTransform(i);
  const outOff = T.isCorner ? 0 : DEPTH * 0.34;
  return new THREE.Vector3(T.x + T.outX * outOff, 0.05, T.z + T.outZ * outOff);
}

/** One seat's pawn: the walking figure plus its always-anchored name tag. */
export interface Pawn {
  seat: number;
  figure: THREE.Group;
  tag: THREE.Sprite;
  tile: number;
  size: number;
}

/** Snaps a pawn (figure + tag) onto tile `i`, no animation. */
export function placePawn(pawn: Pawn, i: number): void {
  const p = pawnSpot(i);
  pawn.figure.position.copy(p);
  pawn.tag.position.set(p.x, p.y + pawn.size * 1.3, p.z);
  pawn.tile = i;
}

/**
 * Hops a pawn forward one tile, with a squash-and-stretch arc. Resolves when
 * the hop lands. The name tag is re-anchored every frame so it never drifts
 * from the figure mid-hop (fixes the source's tag-tracking bug).
 */
function hopOneTile(
  pawn: Pawn,
  toTile: number,
  boardLength: number,
  speedScale = 1,
): Promise<void> {
  return new Promise((resolve) => {
    const from = pawnSpot(pawn.tile);
    const to = pawnSpot(toTile);

    // Face the direction of travel.
    pawn.figure.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);

    const DUR = 340 * speedScale;
    const t0 = performance.now();
    const frame = (now: number) => {
      const k = Math.min(1, (now - t0) / DUR);
      const ease = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      const arc = Math.sin(Math.PI * k) * pawn.size * 0.55; // the hop
      // Squash on take-off and landing, stretch at the apex.
      const sq = 1 + Math.sin(Math.PI * k) * 0.12 - (k < 0.12 || k > 0.88 ? 0.1 : 0);

      pawn.figure.position.lerpVectors(from, to, ease);
      pawn.figure.position.y = 0.05 + arc;
      pawn.figure.scale.set(2 - sq, sq, 2 - sq);
      pawn.tag.position.set(
        pawn.figure.position.x,
        pawn.figure.position.y + pawn.size * 1.3,
        pawn.figure.position.z,
      );

      if (k < 1) {
        requestAnimationFrame(frame);
      } else {
        pawn.figure.scale.set(1, 1, 1);
        placePawn(pawn, toTile % boardLength);
        resolve();
      }
    };
    requestAnimationFrame(frame);
  });
}

const HOP_BEAT_MS = 90;

/**
 * Beyond this many tiles still owed, the walk stops being a performance and
 * starts being a wait. Happens when the tab was backgrounded or a long bot
 * sequence settled at once: the chain is many rolls ahead and playing every
 * hop at full speed would leave the board minutes behind the truth.
 */
const CATCHUP_TILES = 14;
/** Hard ceiling — past this we stop walking and snap, then resume normally. */
const SNAP_TILES = 30;
/** Per-hop speed-up applied while catching up (still a walk, just brisk). */
const CATCHUP_SCALE = 0.34;

/**
 * A pawn's walk in progress. The destination can be advanced mid-flight, which
 * is the whole point: chain updates land faster than a multi-tile walk plays,
 * so a newer tile extends the current walk instead of replacing it.
 */
export interface PawnWalk {
  /** Extends the walk to a newer destination. Safe to call at any time. */
  advanceTo(tile: number): void;
  /** Resolves when the pawn has actually arrived at the latest destination. */
  done: Promise<void>;
  /** Abandons the walk at the next hop boundary (teardown only). */
  cancel(): void;
}

/**
 * Walks a pawn to `target`, one tile at a time, and keeps walking if the
 * target moves while it is in flight.
 *
 * This replaces the old fire-and-forget movePawn(): the previous contract
 * ("callers must not overlap moves") could not be honoured, because chain
 * updates genuinely do overlap a walk. Rather than dropping the in-flight
 * animation and snapping — which is what read on screen as the game
 * fast-forwarding — the walk absorbs the new destination and carries on.
 *
 * Coalescing is deliberate: three updates stacking up do NOT replay three
 * separate walks, they extend one continuous walk to the newest tile.
 */
export function walkPawn(pawn: Pawn, target: number, boardLength: number): PawnWalk {
  let dest = target;
  let cancelled = false;
  /** Tiles walked so far, for the audio ramp across the whole journey. */
  let walked = 0;

  const remaining = (): number => (dest - pawn.tile + boardLength) % boardLength;

  const run = async (): Promise<void> => {
    while (!cancelled) {
      let left = remaining();
      if (left === 0) return;

      // Too far behind to walk it honestly — close most of the gap at once,
      // then walk the tail so the arrival still reads as an arrival.
      if (left > SNAP_TILES) {
        placePawn(pawn, (pawn.tile + left - CATCHUP_TILES + boardLength) % boardLength);
        left = remaining();
      }

      // Compress the beat when a backlog has built up, so the board converges
      // on the chain instead of falling further behind with every update.
      const rush = left > CATCHUP_TILES;
      const next = (pawn.tile + 1) % boardLength;
      audio.hop(walked, walked + left);
      await hopOneTile(pawn, next, boardLength, rush ? CATCHUP_SCALE : 1);
      walked++;
      if (cancelled) return;
      // Re-read: the destination may have advanced during that hop.
      if (remaining() > 0) {
        await new Promise((r) => setTimeout(r, rush ? HOP_BEAT_MS * CATCHUP_SCALE : HOP_BEAT_MS));
      }
    }
  };

  return {
    advanceTo(tile: number): void {
      dest = tile;
    },
    done: run(),
    cancel(): void {
      cancelled = true;
    },
  };
}
