// Colour language carried over from design/board-greybox.html — near-monochrome
// stone with brass trim, group colour living only on the band, dark walnut room.
export const DECO = {
  card: "#f2ece0",
  slab: "#22201d",
  limestone: "#e8dcc6",
  limestoneDk: "#d6c8ac",
  brass: "#c9a227",
  room: "#241a14",
} as const;

// Cheapest -> dearest, matches GROUP_COLOR in the board file.
export const GROUP_COLOR = [
  "#6b4630", // brown
  "#8fb6c9", // light blue
  "#b4557f", // pink
  "#d4802f", // orange
  "#b03b34", // red
  "#e3c04a", // yellow
  "#2f6d4f", // green
  "#2f4a7a", // dark blue
] as const;

export const PLAYER_COLORS = ["#c4453a", "#2f6d9e", "#d9a12c", "#3f8a5c"] as const;
