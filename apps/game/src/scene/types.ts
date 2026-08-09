/**
 * THE contract between on-chain state and the 3D board scene.
 *
 * `useGame` produces a `BoardView`; the scene consumes it and nothing else.
 * The scene never imports app modules; the app never reaches into scene
 * internals. If you need more data on the board, extend BoardView here first.
 */

export type CameraMode = "tilted" | "flat" | "ambient";

export interface SeatView {
  occupied: boolean;
  isBot: boolean;
  /** Display name ("You", "Bot 2", wallet short-form, etc.). */
  name: string;
  /** Stable seat color index 0-3 (maps to the scene's PLAYER_COLORS). */
  colorIndex: number;
  /** Tile index 0-39 the pawn stands on. */
  tile: number;
  balance: number;
  inJail: boolean;
  bankrupt: boolean;
}

export interface BoardView {
  /** Always length 4; unoccupied seats have occupied=false. */
  seats: SeatView[];
  /** Length 40: owning seat index or null. */
  owners: (number | null)[];
  /** Length 40: development level 0-4 houses, 5 hotel. */
  levels: number[];
  status: "lobby" | "active" | "ended";
  phase: "awaitingRoll" | "awaitingBuyDecision";
  /** Seat index whose turn it is. */
  turn: number;
  /** Dice faces of the last roll, or null before the first roll. */
  lastRoll: [number, number] | null;
  /** Seat index of the winner once status === "ended". */
  winner: number | null;
  /** Unix seconds after which force-skip is legal. */
  deadlineTs: number;
  round: number;
  /** Country theme id (0 US · 1 Japan · 2 India) — names only for now. */
  themeId: number;
}

export interface BoardSceneApi {
  /**
   * Reconcile the scene with a new view. The scene diffs against the last
   * view internally: pawn moves animate tile-to-tile, a lastRoll change
   * throws the dice, ownership/development changes restyle tiles. Calling
   * with an identical view is a no-op — safe on every React render.
   */
  update(view: BoardView): void;
  setCameraMode(mode: CameraMode): void;
  /** Free-orbit camera controls enabled state (disable for ambient/landing). */
  setInteractive(on: boolean): void;
  dispose(): void;
}

export interface MountOptions {
  cameraMode?: CameraMode;
  interactive?: boolean;
  /** Called when the user taps a tile (inspector); index 0-39. */
  onTileTap?: (tileIndex: number) => void;
  /**
   * True while any pawn is mid-move — waiting on the dice to settle, or
   * hopping. Lets the UI hold back decisions that only make sense once the
   * piece has actually arrived, like the buy prompt.
   */
  onMovingChange?: (moving: boolean) => void;
}

export type MountBoardScene = (el: HTMLElement, opts?: MountOptions) => BoardSceneApi;
