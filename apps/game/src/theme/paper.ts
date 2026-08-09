/**
 * "Paper and ink" design tokens — single source of truth for color,
 * spacing, radii, and type used across Landing / Lobby / Game screens.
 * Derived from design/landing.html (dark hero) and design/board-greybox.html
 * (ivory "Table" cards). No component should use a raw hex literal —
 * import from here instead.
 */

export const color = {
  // Dark hero surface (landing backdrop), from landing.html body/#stage.
  heroBg: "#241a14",
  heroInk: "#f2ece0",
  heroMuted: "#cbbfad",
  heroFaint: "#8d8172",
  heroBorder: "#4a3c30",
  heroChip: "rgba(242,236,224,0.1)",
  /** Darkened backing for text floating over the 3D board. */
  scrim: "rgba(36,26,20,0.72)",

  // Ivory paper surface (lobby / table cards), from board-greybox.html.
  paperBg: "#efe9dc",
  paperCard: "#e9e0cf",
  paperCardAlt: "#f6e9d8",
  paperPanel: "#f2ece0",
  ink: "#2a2724",
  inkSoft: "#4a443c",
  muted: "#8a8177",
  mutedSoft: "#6d675e",
  hairline: "#ddd3c0",
  hairlineStrong: "#c9c4bb",

  // Accents.
  gold: "#d9a12c",
  primary: "#b03b34",
  primaryText: "#ffffff",

  // Status.
  danger: "#b03b34",
  error: "#8c2e28",
} as const;

/** Player seat colors, board order — from board-greybox.html seat language. */
export const SEAT_COLORS = ["#c4453a", "#2f6d9e", "#d9a12c", "#3f8a5c"] as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 5,
  md: 7,
  lg: 10,
  xl: 14,
  pill: 20,
} as const;

export const font = {
  serif: "Georgia, 'Times New Roman', serif",
  sans: "-apple-system, 'Segoe UI', system-ui, sans-serif",
} as const;

export const type = {
  display: 56,
  h1: 26,
  h2: 20,
  title: 17,
  body: 15,
  label: 13,
  small: 12,
  micro: 10,
} as const;

export const shadow = {
  card: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.09,
    shadowRadius: 10,
    elevation: 2,
  },
  panel: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 28,
    elevation: 8,
  },
} as const;
