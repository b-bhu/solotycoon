/**
 * Client-side display data for the 40 board tiles. Tile ORDER and economics
 * must match programs/solotycoon/src/constants.rs — the chain stores only
 * prices/rents/owners; names, colors, and themes live here.
 *
 * A game's country theme is encoded by the creator in the top byte of
 * game_id, so every player derives the same board from on-chain state.
 */
import type { BN } from "@coral-xyz/anchor";

export type TileKind =
  | "go"
  | "property"
  | "railroad"
  | "utility"
  | "chance"
  | "chest"
  | "tax"
  | "jailVisit"
  | "freeParking"
  | "goToJail";

export interface TileInfo {
  name: string;
  short: string;
  kind: TileKind;
  price: number;
  /** Color-group hex for property bands; undefined for specials. */
  color?: string;
  /** Base rent, before the full-set doubling. Ownable tiles only. */
  rent?: number;
  /** Color-group index, for working out whether a set is complete.
   *  8 = railroads, 9 = utilities, matching the program. */
  group?: number;
}

export const GROUP_COLORS = [
  "#955436", // brown
  "#aae0fa", // light blue
  "#d93a96", // pink
  "#f7941d", // orange
  "#ed1b24", // red
  "#fef200", // yellow
  "#1fb25a", // green
  "#0072bb", // dark blue
];

/** Classic character tokens, one per seat. */
export const SEAT_TOKENS = ["🎩", "🐕", "🚗", "🛸"];
export const SEAT_COLORS = ["#00e5ff", "#ff5c8a", "#ffd166", "#7cff6b"];
export const SEAT_NAMES = ["Top Hat", "Dog", "Racecar", "UFO"];

/** Names for computer players — Gilded Age tycoons, matching the board's
 *  Art Deco period. Indexed by seat, so every client shows the same name
 *  for the same seat without storing it on chain. */
export const BOT_NAMES = ["Rockwell", "Vanderbilt", "Astor", "Carnegie"];

/** Display name for a seat: the tycoon name for bots, "You" for the local
 *  player, the token name otherwise. One definition, so the player list,
 *  the event feed and the board pawns can never disagree. */
export function seatLabel(index: number, isBot: boolean, isYou = false): string {
  if (isYou) return "You";
  return isBot ? BOT_NAMES[index % BOT_NAMES.length] : SEAT_NAMES[index % SEAT_NAMES.length];
}

interface ThemeSpec {
  id: number;
  name: string;
  flag: string;
  /** 22 street names, board order (brown → dark blue). */
  streets: string[];
  /** 4 railroad names, board order. */
  railroads: string[];
  /** 2 utility names: [electric, water]. */
  utilities: string[];
}

const THEME_SPECS: ThemeSpec[] = [
  {
    id: 0,
    name: "United States",
    flag: "🇺🇸",
    streets: [
      "Mediterranean Avenue", "Baltic Avenue",
      "Oriental Avenue", "Vermont Avenue", "Connecticut Avenue",
      "St. Charles Place", "States Avenue", "Virginia Avenue",
      "St. James Place", "Tennessee Avenue", "New York Avenue",
      "Kentucky Avenue", "Indiana Avenue", "Illinois Avenue",
      "Atlantic Avenue", "Ventnor Avenue", "Marvin Gardens",
      "Pacific Avenue", "North Carolina Avenue", "Pennsylvania Avenue",
      "Park Place", "Boardwalk",
    ],
    railroads: ["Reading Railroad", "Pennsylvania Railroad", "B&O Railroad", "Short Line"],
    utilities: ["Electric Company", "Water Works"],
  },
  {
    id: 1,
    name: "Japan",
    flag: "🇯🇵",
    streets: [
      "Asakusa", "Ueno",
      "Ikebukuro", "Akihabara", "Shinagawa",
      "Roppongi", "Odaiba", "Harajuku",
      "Ebisu", "Shinjuku", "Shibuya",
      "Nihonbashi", "Marunouchi", "Ginza",
      "Omotesando", "Daikanyama", "Nakameguro",
      "Meguro", "Azabu", "Akasaka",
      "Roppongi Hills", "Ginza Crossing",
    ],
    railroads: ["Yamanote Line", "Chuo Line", "Tokaido Shinkansen", "Narita Express"],
    utilities: ["TEPCO Electric", "Tokyo Waterworks"],
  },
  {
    id: 2,
    name: "India",
    flag: "🇮🇳",
    streets: [
      "Dharavi", "Chandni Chowk",
      "Karol Bagh", "Lajpat Nagar", "Hauz Khas",
      "Andheri", "Powai", "Juhu",
      "Fort", "Colaba", "Bandra",
      "Khan Market", "Connaught Place", "Lutyens' Delhi",
      "Worli", "Nariman Point", "Marine Drive",
      "Cyber City", "Golf Links", "Vasant Vihar",
      "Altamount Road", "Malabar Hill",
    ],
    railroads: ["Mumbai Local", "Rajdhani Express", "Shatabdi Express", "Vande Bharat"],
    utilities: ["Tata Power", "City Waterworks"],
  },
];

export const THEMES = THEME_SPECS.map(({ id, name, flag }) => ({ id, name, flag }));

/** Economics per tile index — must mirror the on-chain constants. */
const PRICES = {
  streets: [60, 60, 100, 100, 120, 140, 140, 160, 180, 180, 200, 220, 220, 240, 260, 260, 280, 300, 300, 320, 350, 400],
  railroad: 200,
  utility: 150,
};
/** Base rent per street, same order as PRICES.streets. Mirrors BOARD in
 *  programs/solotycoon/src/constants.rs — the program is authoritative; this
 *  copy exists only so the tile inspector can explain the rules. */
const STREET_RENTS = [2, 4, 6, 6, 8, 10, 10, 12, 14, 14, 16, 18, 18, 20, 22, 22, 24, 26, 26, 28, 35, 50];

/** Rules the inspector quotes, mirroring the program's constants. */
export const RULES = {
  goSalary: 200,
  jailFine: 50,
  maxJailTurns: 3,
  railroadRentPer: 25,
  utilityMultOne: 4,
  utilityMultBoth: 10,
  chanceFee: 50,
  chestPayout: 50,
} as const;
const STREET_POSITIONS = [1, 3, 6, 8, 9, 11, 13, 14, 16, 18, 19, 21, 23, 24, 26, 27, 29, 31, 32, 34, 37, 39];
const STREET_GROUPS = [0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 7, 7];
const RAILROAD_POSITIONS = [5, 15, 25, 35];
const UTILITY_POSITIONS = [12, 28];

const short = (name: string) => name.split(" ")[0].slice(0, 7).toUpperCase();

function buildBoard(spec: ThemeSpec): TileInfo[] {
  const tiles: TileInfo[] = Array(40);
  tiles[0] = { name: "GO", short: "GO", kind: "go", price: 0 };
  tiles[2] = { name: "Community Chest", short: "CHEST", kind: "chest", price: 0 };
  tiles[4] = { name: "Income Tax", short: "TAX", kind: "tax", price: 200 };
  tiles[7] = { name: "Chance", short: "?", kind: "chance", price: 0 };
  tiles[10] = { name: "Jail / Just Visiting", short: "JAIL", kind: "jailVisit", price: 0 };
  tiles[17] = { name: "Community Chest", short: "CHEST", kind: "chest", price: 0 };
  tiles[20] = { name: "Free Parking", short: "FREE", kind: "freeParking", price: 0 };
  tiles[22] = { name: "Chance", short: "?", kind: "chance", price: 0 };
  tiles[30] = { name: "Go To Jail", short: "GO→JAIL", kind: "goToJail", price: 0 };
  tiles[33] = { name: "Community Chest", short: "CHEST", kind: "chest", price: 0 };
  tiles[36] = { name: "Chance", short: "?", kind: "chance", price: 0 };
  tiles[38] = { name: "Luxury Tax", short: "TAX", kind: "tax", price: 100 };

  STREET_POSITIONS.forEach((pos, i) => {
    tiles[pos] = {
      name: spec.streets[i],
      short: short(spec.streets[i]),
      kind: "property",
      price: PRICES.streets[i],
      color: GROUP_COLORS[STREET_GROUPS[i]],
      rent: STREET_RENTS[i],
      group: STREET_GROUPS[i],
    };
  });
  RAILROAD_POSITIONS.forEach((pos, i) => {
    tiles[pos] = {
      name: spec.railroads[i],
      short: "🚂",
      kind: "railroad",
      price: PRICES.railroad,
      group: 8,
    };
  });
  UTILITY_POSITIONS.forEach((pos, i) => {
    tiles[pos] = {
      name: spec.utilities[i],
      short: i === 0 ? "⚡" : "💧",
      kind: "utility",
      price: PRICES.utility,
      group: 9,
    };
  });
  return tiles;
}

const BOARDS: TileInfo[][] = THEME_SPECS.map(buildBoard);

export function boardForTheme(themeId: number): TileInfo[] {
  return BOARDS[themeId] ?? BOARDS[0];
}

/** How many tiles each colour group has. Index = group, 8 = railroads,
 *  9 = utilities. Derived once from the board rather than hand-listed. */
export const GROUP_SIZES: number[] = (() => {
  const sizes: number[] = [];
  BOARDS[0].forEach((t) => {
    if (t.group === undefined) return;
    sizes[t.group] = (sizes[t.group] ?? 0) + 1;
  });
  return sizes;
})();

export interface GroupHolding {
  group: number;
  /** Swatch colour; railroads and utilities have no board colour. */
  color: string;
  owned: number;
  total: number;
  complete: boolean;
}

/**
 * What each seat holds, by colour group — the "they're one off the orange
 * set" read, without having to tap anything.
 *
 * `owners[tile]` is the seat index or null, matching BoardView.owners.
 */
export function groupHoldings(owners: (number | null)[], seat: number): GroupHolding[] {
  const board = BOARDS[0];
  const owned: number[] = [];
  owners.forEach((o, tile) => {
    if (o !== seat) return;
    const g = board[tile]?.group;
    if (g === undefined) return;
    owned[g] = (owned[g] ?? 0) + 1;
  });

  return owned
    .map((count, group) => ({
      group,
      color: GROUP_COLORS[group] ?? (group === 8 ? "#3d3a36" : "#7fb2c9"),
      owned: count,
      total: GROUP_SIZES[group] ?? 0,
      complete: count === GROUP_SIZES[group],
    }))
    .filter((h) => h.owned > 0);
}

/** Theme rides in the top byte of game_id (client-chosen, chain-agnostic). */
export function encodeGameId(themeId: number, now: number): bigint {
  return BigInt(now) | (BigInt(themeId & 0xff) << 56n);
}

export function themeFromGameId(gameId: BN): number {
  const id = Number((BigInt(gameId.toString()) >> 56n) & 0xffn);
  return id < THEME_SPECS.length ? id : 0;
}

/** Creation time, from the `Date.now()` encoded in the low 56 bits. */
export function createdAtFromGameId(gameId: BN): number {
  return Number(BigInt(gameId.toString()) & ((1n << 56n) - 1n));
}
