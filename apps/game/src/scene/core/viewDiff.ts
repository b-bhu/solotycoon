/**
 * BoardView equality helpers, factored out of boardScene.ts so the
 * orchestrator can stay a straight read: `update()` no-ops on an identical
 * view exactly as the contract in types.ts promises.
 */
import type { BoardView } from "../types";

function seatsEqual(a: BoardView["seats"], b: BoardView["seats"]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const s1 = a[i],
      s2 = b[i];
    if (
      s1.occupied !== s2.occupied ||
      s1.name !== s2.name ||
      s1.colorIndex !== s2.colorIndex ||
      s1.tile !== s2.tile
    )
      return false;
  }
  return true;
}

export function viewsEqual(a: BoardView, b: BoardView): boolean {
  return (
    seatsEqual(a.seats, b.seats) &&
    a.owners.length === b.owners.length &&
    a.owners.every((v, i) => v === b.owners[i]) &&
    a.levels.length === b.levels.length &&
    a.levels.every((v, i) => v === b.levels[i]) &&
    a.status === b.status &&
    a.phase === b.phase &&
    a.turn === b.turn &&
    a.round === b.round &&
    a.winner === b.winner &&
    a.themeId === b.themeId &&
    JSON.stringify(a.lastRoll) === JSON.stringify(b.lastRoll)
  );
}
