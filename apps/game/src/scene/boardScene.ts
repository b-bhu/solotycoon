/**
 * The orchestrator: implements mountBoardScene() from types.ts. Builds the
 * scene once, keeps a lastView, and diffs each update() against it — pawn
 * moves animate, a lastRoll change throws the dice, ownership/development
 * changes restyle tiles, turn/status changes repaint the centre panel.
 *
 * Render-on-demand: the RAF loop only runs continuously while a tween (pawn
 * hop, dice throw) or the ambient camera orbit is active. Everything else
 * renders once per update/camera/resize call.
 */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

import { audio } from "../lib/audio";
import { BOARD, RENT, PROP, RAIL, UTIL, TAX, CHANCE, CHEST, JAIL, PARK, GOTO, GO } from "./core/layout";
import { buildBoard, type TileFace } from "./core/buildBoard";
import {
  buildCamera,
  buildControls,
  applyAmbientOrbit,
  applyOrbit,
  resizeCamera,
  DEFAULT_TILT,
  DEFAULT_SPIN,
  AMBIENT_SPIN_SPEED,
  type Camera,
} from "./core/camera";
import { setDevelopment } from "./core/development";
import { DIE_S, makeDie, throwDice } from "./core/dice";
import { Effects } from "./core/effects";
import { TileTint } from "./core/tileTint";
import { OwnershipPool } from "./core/ownershipPool";
import { PawnPool } from "./core/pawnPool";
import { buildSceneRig } from "./core/sceneSetup";
import { centreTexture } from "./core/textures";
import { viewsEqual } from "./core/viewDiff";
import type { BoardSceneApi, BoardView, CameraMode, MountOptions } from "./types";

const BOARD_LENGTH = BOARD.length;

/** Tiles per colour group, for spotting a completed set. */
const GROUP_TILES = (() => {
  const groups = new Map<number, number[]>();
  BOARD.forEach(([, , , group], tile) => {
    if (group < 0) return;
    const list = groups.get(group) ?? [];
    list.push(tile);
    groups.set(group, list);
  });
  return groups;
})();

/** Tiles whose owner holds every tile in their colour group — the sets worth
 *  spotting, since they double the rent. */
function completedGroups(owners: (number | null)[]): Set<number> {
  const complete = new Set<number>();
  for (const tiles of GROUP_TILES.values()) {
    const owner = owners[tiles[0]];
    if (owner === null || owner === undefined) continue;
    if (tiles.every((t) => owners[t] === owner)) tiles.forEach((t) => complete.add(t));
  }
  return complete;
}

/** How long the dice tumble before they read as settled (see core/dice.ts). */
const DICE_SETTLE_MS = 900;
/** A held beat after the dice land, so the number registers before the
 *  piece leaves its tile. */
const MOVE_BEAT_MS = 260;
/** Pause after the piece lands before the money flies — rent should read as
 *  a consequence of arriving, not as part of the move. */
const MONEY_BEAT_MS = 420;

export function mountBoardScene(el: HTMLElement, opts: MountOptions = {}): BoardSceneApi {
  const { scene, renderer, root, centreMat } = buildSceneRig(el);
  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  const { tileFaces, devSlots } = buildBoard(root, anisotropy);

  const pawnPool = new PawnPool(root, anisotropy, BOARD_LENGTH);
  const ownershipPool = new OwnershipPool(root);
  const tileTint = new TileTint(tileFaces);
  const effects = new Effects(root, anisotropy);

  const dice: [THREE.Group, THREE.Group] = [makeDie(DIE_S), makeDie(DIE_S)];
  dice.forEach((d) => {
    d.visible = false;
    root.add(d);
  });

  // --- Camera -------------------------------------------------------------
  let cameraMode: CameraMode = opts.cameraMode ?? "tilted";
  let interactive = opts.interactive ?? true;
  let cam: Camera = buildCamera(cameraMode === "flat" ? "ortho" : "persp", el.clientWidth / Math.max(1, el.clientHeight));
  let controls: OrbitControls = buildControls(cam, renderer.domElement);
  controls.enabled = interactive && cameraMode !== "ambient";
  let spin = DEFAULT_SPIN;
  const tilt = DEFAULT_TILT;

  function currentAspect(): number {
    const w = renderer.domElement.clientWidth || el.clientWidth || 1;
    const h = renderer.domElement.clientHeight || el.clientHeight || 1;
    return w / Math.max(1, h);
  }

  function placeCamera(): void {
    applyOrbit(cam, tilt, spin, currentAspect());
    controls.target.set(0, 0, 0);
    controls.update();
  }

  function rebuildCamera(): void {
    const kind = cameraMode === "flat" ? "ortho" : "persp";
    cam = buildCamera(kind, currentAspect());
    unbindControlEvents(controls);
    controls.dispose();
    controls = buildControls(cam, renderer.domElement);
    bindControlEvents(controls);
    controls.enabled = interactive && cameraMode !== "ambient";
    resizeCamera(cam, renderer.domElement.clientWidth || 1, renderer.domElement.clientHeight || 1);
    placeCamera();
  }

  // --- Render-on-demand loop ------------------------------------------------
  let rafId: number | null = null;
  let disposed = false;
  /** Moves waiting on the dice to settle, keyed by seat, so a newer update
   *  can cancel one that hasn't started. */
  const pendingMoves = new Map<number, number>();

  /** Pawn moves in flight — queued or animating. The UI holds arrival-
   *  dependent prompts (the buy decision) while this is above zero. */
  let movesInFlight = 0;
  function beginMove(): void {
    if (movesInFlight++ === 0) opts.onMovingChange?.(true);
  }
  function endMove(): void {
    // Guard against going negative if a move is cancelled twice.
    if (movesInFlight > 0 && --movesInFlight === 0) opts.onMovingChange?.(false);
  }

  function renderOnce(): void {
    if (disposed) return;
    controls.update();
    renderer.render(scene, cam);
  }

  function loop(now: number): void {
    if (disposed) return;
    if (cameraMode === "ambient") {
      spin += ((AMBIENT_SPIN_SPEED * lastFrameDelta(now)) / 1000);
      applyAmbientOrbit(cam, spin);
    } else {
      controls.update();
    }
    const effectsRunning = effects.tick(now);
    renderer.render(scene, cam);
    // Keep the loop alive while the user is dragging/zooming, otherwise the
    // board visibly freezes under their cursor mid-gesture. `settling`
    // covers OrbitControls' inertia after they let go.
    if (
      cameraMode === "ambient" ||
      pawnPool.isAnyMoving() ||
      diceThrowing ||
      effectsRunning ||
      interacting ||
      settleFrames > 0
    ) {
      if (
        !interacting &&
        !pawnPool.isAnyMoving() &&
        !diceThrowing &&
        !effectsRunning &&
        cameraMode !== "ambient"
      ) {
        settleFrames -= 1;
      }
      rafId = requestAnimationFrame(loop);
    } else {
      rafId = null;
    }
  }

  // Damping keeps moving the camera for a moment after release; render that
  // tail so the motion doesn't stop dead.
  const SETTLE_FRAMES = 90;
  let settleFrames = 0;
  let interacting = false;

  let lastNow = performance.now();
  function lastFrameDelta(now: number): number {
    const d = now - lastNow;
    lastNow = now;
    return Math.min(d, 100);
  }

  function ensureLoopRunning(): void {
    if (rafId === null && !disposed) {
      lastNow = performance.now();
      rafId = requestAnimationFrame(loop);
    }
  }

  let diceThrowing = false;

  // --- Resize ---------------------------------------------------------------
  // Resizing must NOT reposition the camera: the user's own orbit is state
  // we don't own. Only the projection changes; where they've dragged to
  // stays exactly where they left it.
  function resize(): void {
    const w = el.clientWidth || 1;
    const h = el.clientHeight || 1;
    renderer.setSize(w, h);
    resizeCamera(cam, w, h);
    if (cameraMode === "ambient") placeCamera();
    renderOnce();
  }

  const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => resize()) : null;
  resizeObserver?.observe(el);
  window.addEventListener("resize", resize);

  // --- Tap to inspect ---------------------------------------------------------
  const ray = new THREE.Raycaster();
  let downAt: [number, number] | null = null;

  function onPointerDown(e: PointerEvent): void {
    downAt = [e.clientX, e.clientY];
  }
  function onPointerUp(e: PointerEvent): void {
    if (!downAt || !interactive) {
      downAt = null;
      return;
    }
    const moved = Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]);
    downAt = null;
    if (moved > 5) return; // that was a drag, not a tap

    const r = renderer.domElement.getBoundingClientRect();
    const pt = new THREE.Vector2(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      -((e.clientY - r.top) / r.height) * 2 + 1,
    );
    ray.setFromCamera(pt, cam);
    const hit = ray.intersectObjects(tileFaces as unknown as THREE.Object3D[], false)[0];
    if (hit) {
      const tile = (hit.object as unknown as TileFace).userData.tile;
      opts.onTileTap?.(tile);
    }
  }
  renderer.domElement.addEventListener("pointerdown", onPointerDown);
  renderer.domElement.addEventListener("pointerup", onPointerUp);

  const onControlsStart = (): void => {
    interacting = true;
    ensureLoopRunning();
  };
  const onControlsEnd = (): void => {
    interacting = false;
    settleFrames = SETTLE_FRAMES;
    ensureLoopRunning();
  };
  const onControlsChange = (): void => {
    // Covers wheel-zoom, which fires change without start/end.
    settleFrames = SETTLE_FRAMES;
    ensureLoopRunning();
  };
  function bindControlEvents(c: OrbitControls): void {
    c.addEventListener("start", onControlsStart);
    c.addEventListener("end", onControlsEnd);
    c.addEventListener("change", onControlsChange);
  }
  function unbindControlEvents(c: OrbitControls): void {
    c.removeEventListener("start", onControlsStart);
    c.removeEventListener("end", onControlsEnd);
    c.removeEventListener("change", onControlsChange);
  }
  bindControlEvents(controls);

  // --- Initial placement ------------------------------------------------------
  rebuildCamera();
  resize();

  // --- Diffing state ------------------------------------------------------
  let lastView: BoardView | null = null;
  let lastCentreVariant: "plain" | "soft" | "bold" | null = null;

  function setCentre(variant: "plain" | "soft" | "bold"): void {
    if (lastCentreVariant === variant) return;
    lastCentreVariant = variant;
    centreMat.map?.dispose();
    centreMat.map = centreTexture(variant, anisotropy);
    centreMat.needsUpdate = true;
  }

  /**
   * Serialises dice throws. Two overlapping throwDice() calls drive the same
   * two meshes from two RAF loops, so they fight frame by frame — the faces
   * end up reading whichever loop finished last, and a die can appear to
   * vanish when a fresh landing spot is chosen mid-flight. A newer roll waits
   * for the current throw to finish instead of trampling it.
   */
  let diceChain: Promise<void> = Promise.resolve();
  let pendingThrows = 0;

  function runDiceThrow(roll: [number, number]): Promise<void> {
    pendingThrows++;
    diceThrowing = true;
    diceChain = diceChain
      .then(async () => {
        if (disposed) return;
        audio.dice();
        ensureLoopRunning();
        await throwDice(dice, roll);
      })
      .catch(() => undefined)
      .finally(() => {
        // The last throw to drain the queue puts the dice back to sleep.
        if (--pendingThrows === 0) diceThrowing = false;
      });
    return diceChain;
  }

  function update(view: BoardView): void {
    if (lastView && viewsEqual(lastView, view)) return;
    const prev = lastView;
    lastView = view;

    // Development levels — restyle any tile whose level changed.
    if (!prev || !prev.levels.every((v, i) => v === view.levels[i])) {
      for (const [tile, slot] of devSlots) {
        const level = view.levels[tile] ?? 0;
        if (!prev || prev.levels[tile] !== level) setDevelopment(slot, level);
      }
    }

    // Ownership — markers, plus a wash of the owner's colour on the face so
    // the board is readable in one glance.
    if (!prev || !prev.owners.every((v, i) => v === view.owners[i])) {
      ownershipPool.apply(view.owners);
      tileTint.apply(view.owners, completedGroups(view.owners));

      // A newly bought tile snaps to its owner's colour.
      if (prev) {
        view.owners.forEach((seat, tile) => {
          if (seat !== null && prev.owners[tile] !== seat) {
            effects.flash(tile, seat);
            audio.buy();
            ensureLoopRunning();
          }
        });
      }
    }

    // Money moving is the game — put it on the board, not just in the log.
    // Collected here but played after the pawns settle (see below): a number
    // floating off the destination tile before the piece has arrived reads as
    // happening to the wrong square.
    const moneyEvents: { seat: number; tile: number; delta: number }[] = [];
    if (prev) {
      view.seats.forEach((s, seat) => {
        const before = prev.seats[seat];
        if (!before || !s.occupied) return;
        const delta = s.balance - before.balance;
        if (delta !== 0) moneyEvents.push({ seat, tile: s.tile, delta });
      });
    }

    // Centre panel stays plain. The design's "soft" and "bold" variants paint
    // corner wedges across the panel; at this camera angle they read as bands
    // striping the board rather than as a state change, and the wordmark is
    // what the centre is for. The ending is announced by the winner screen
    // instead, where it can actually be read.
    setCentre("plain");

    // Dice: a new lastRoll (by value, not reference) throws them.
    const prevRoll = prev?.lastRoll ?? null;
    const rollChanged =
      view.lastRoll !== null &&
      (!prevRoll || prevRoll[0] !== view.lastRoll[0] || prevRoll[1] !== view.lastRoll[1]);
    if (rollChanged && view.lastRoll) {
      void runDiceThrow(view.lastRoll);
    }

    // The dice belong to the turn that threw them. Clear them when the turn
    // passes so the board has a rest state, instead of leaving a stale roll
    // sitting there through the next player's decision.
    if (prev && prev.turn !== view.turn && !rollChanged) {
      dice.forEach((d) => (d.visible = false));
    }

    // Pawns: occupied seats show/hide, tile changes animate.
    //
    // A move that follows a roll waits for the dice to settle first. Chain
    // state arrives in a single update, so without this the dice tumble and
    // the pawn hops at the same instant — you never see what you rolled
    // before the piece has already moved. The delay is presentation only:
    // the chain is authoritative and already has the final position.
    const animate = !!prev; // never animate the very first paint
    let anyMoved = false;
    const moveDelay = rollChanged ? DICE_SETTLE_MS + MOVE_BEAT_MS : 0;
    /** Every walk started by this update, so the money beats can wait on the
     *  pieces actually arriving rather than on a fixed timer. */
    const arrivals: Promise<void>[] = [];

    for (let seat = 0; seat < view.seats.length; seat++) {
      const s = view.seats[seat];
      const prevSeat = prev?.seats[seat];
      const tileChanged = !prevSeat || prevSeat.tile !== s.tile;
      const shouldAnimate = animate && tileChanged;
      if (tileChanged) anyMoved = true;

      // A newer update replaces a move that hasn't started yet. Dropping the
      // old destination is safe here and only here: the queued move has not
      // put a single frame on screen, and the walk that eventually runs starts
      // from where the piece actually stands, so it still walks the whole
      // distance rather than skipping it.
      const queued = pendingMoves.get(seat);
      if (queued !== undefined) {
        window.clearTimeout(queued);
        pendingMoves.delete(seat);
        // The superseded move never runs, so release the count it took.
        endMove();
      }

      const args = [seat, s.occupied, s.name, s.colorIndex, s.tile] as const;
      const startWalk = (): Promise<void> => pawnPool.reconcile(...args, true);

      if (!shouldAnimate) {
        void pawnPool.reconcile(...args, false);
        continue;
      }

      beginMove();
      // A piece already walking takes the new destination immediately rather
      // than after the dice beat: waiting would strand it at its old target
      // while the chain has moved on, and the beat exists to let you read the
      // dice before the piece leaves — which has clearly already happened.
      if (moveDelay > 0 && !pawnPool.isMoving(seat)) {
        const arrival = new Promise<void>((resolve) => {
          const timer = window.setTimeout(() => {
            pendingMoves.delete(seat);
            if (disposed) return resolve();
            startWalk().finally(resolve);
            ensureLoopRunning();
          }, moveDelay);
          pendingMoves.set(seat, timer);
        }).finally(endMove);
        arrivals.push(arrival);
      } else {
        arrivals.push(startWalk().finally(endMove));
      }
    }
    if (anyMoved) ensureLoopRunning();

    // Play the money beats once the pieces have landed, so the number rises
    // off the tile the player is actually standing on.
    if (moneyEvents.length > 0) {
      const playMoney = () => {
        if (disposed) return;
        for (const { seat, tile, delta } of moneyEvents) {
          effects.money(tile, delta);
          if (delta < 0) {
            // Paying stings: flash the tile and rattle the payer.
            effects.flash(tile, null);
            const fig = pawnPool.figure(seat);
            if (fig) effects.shake(fig);
            audio.pay();
          } else {
            // Landing on GO is its own moment, not just money arriving.
            if (tile === 0) audio.passGo();
            else audio.receive();
          }
        }
        ensureLoopRunning();
      };
      // Wait for the pieces themselves, not a fixed timer: a walk that got
      // extended mid-flight takes longer than moveDelay predicted, and the
      // number must rise off the tile the piece has actually reached.
      if (arrivals.length > 0) {
        void Promise.all(arrivals).then(() => {
          if (disposed) return;
          window.setTimeout(() => !disposed && playMoney(), MONEY_BEAT_MS);
        });
      } else if (moveDelay > 0) {
        window.setTimeout(playMoney, moveDelay + MONEY_BEAT_MS);
      } else {
        playMoney();
      }
    }

    // Going to jail gets its own sound, after the piece has been carried
    // there — the clang should land with the arrival.
    if (prev) {
      const jailed = view.seats.some(
        (s, i) => s.occupied && s.inJail && !prev.seats[i]?.inJail,
      );
      if (jailed) {
        const clang = () => !disposed && audio.jail();
        if (arrivals.length > 0) void Promise.all(arrivals).then(clang);
        else window.setTimeout(clang, moveDelay);
      }
    }

    // Lift whoever is up, so the board itself says whose turn it is. Only
    // during play — in the lobby or after a win, nobody is "active".
    pawnPool.setActiveSeat(view.status === "active" ? view.turn : null);

    renderOnce();
  }

  // --- Public API ---------------------------------------------------------
  function setCameraMode(mode: CameraMode): void {
    if (cameraMode === mode) return;
    cameraMode = mode;
    rebuildCamera();
    if (mode === "ambient") ensureLoopRunning();
    renderOnce();
  }

  function setInteractive(on: boolean): void {
    interactive = on;
    controls.enabled = on && cameraMode !== "ambient";
  }

  function dispose(): void {
    disposed = true;
    pendingMoves.forEach((timer) => window.clearTimeout(timer));
    pendingMoves.clear();
    movesInFlight = 0;
    pendingThrows = 0;
    diceThrowing = false;
    if (rafId !== null) cancelAnimationFrame(rafId);
    window.removeEventListener("resize", resize);
    resizeObserver?.disconnect();
    renderer.domElement.removeEventListener("pointerdown", onPointerDown);
    renderer.domElement.removeEventListener("pointerup", onPointerUp);
    controls.dispose();
    pawnPool.dispose();
    ownershipPool.dispose();
    tileTint.dispose();
    effects.dispose();
    centreMat.map?.dispose();
    renderer.dispose();
    if (renderer.domElement.parentElement === el) el.removeChild(renderer.domElement);
  }

  if (cameraMode === "ambient") ensureLoopRunning();

  return { update, setCameraMode, setInteractive, dispose };
}

// Re-exported so callers of the scene (e.g. a tile inspector card built in
// app-land) can look up rent/kind info without re-deriving BOARD themselves.
export { BOARD, RENT, PROP, RAIL, UTIL, TAX, CHANCE, CHEST, JAIL, PARK, GOTO, GO };
