/**
 * Staged mid-game BoardView for the landing backdrop — no chain involved.
 * Mirrors the greybox's default demo scene: four players mid-match, a
 * spread of ownership, some development. Pure display data.
 */
import type { BoardView } from "../scene/types";

const seat = (name: string, colorIndex: number, tile: number, balance: number) => ({
  occupied: true,
  isBot: false,
  name,
  colorIndex,
  tile,
  balance,
  inJail: false,
  bankrupt: false,
});

const owners: (number | null)[] = Array(40).fill(null);
const levels: number[] = Array(40).fill(0);

// A believable mid-game spread: each player holds a partial set or two.
Object.entries({
  1: 0, 3: 0,                 // brown — Bibhu
  6: 1, 8: 1, 9: 1,           // light blue — Ada
  11: 2, 13: 2,               // pink — Kenji
  16: 3, 18: 3, 19: 3,        // orange — Priya
  21: 0, 24: 0,               // red — Bibhu
  26: 1, 29: 1,               // yellow — Ada
  31: 2, 34: 2,               // green — Kenji
  37: 3, 39: 3,               // dark blue — Priya
  5: 0, 15: 1, 25: 2, 35: 3,  // one railroad each
  12: 0, 28: 3,               // utilities
}).forEach(([tile, owner]) => {
  owners[Number(tile)] = owner as number;
});

// Development on the completed sets keeps the skyline interesting.
levels[6] = 3; levels[8] = 3; levels[9] = 2;   // Ada's light blues
levels[16] = 4; levels[18] = 4; levels[19] = 5; // Priya's oranges, one hotel

export const demoBoardView: BoardView = {
  seats: [
    seat("Bibhu", 0, 24, 620),
    seat("Ada", 1, 9, 1140),
    seat("Kenji", 2, 31, 480),
    seat("Priya", 3, 16, 875),
  ],
  owners,
  levels,
  status: "active",
  phase: "awaitingRoll",
  turn: 0,
  lastRoll: [6, 3],
  winner: null,
  deadlineTs: 0,
  round: 12,
  themeId: 0,
};
