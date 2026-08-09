/**
 * Canvas-drawn textures: the centre wordmark and player name tags. Ported
 * verbatim from design/board-greybox.html (lines 556-609, 1399-1428).
 * Corner/side tile markings live in tileMarks.ts (kept separate to stay under
 * the ~300-line file budget).
 */
import * as THREE from "three";

import { finishTexture } from "./canvasTexture";

export type CentreVariant = "plain" | "soft" | "bold";

/** Paints the centre panel: two diagonal bands, wordmark across them. */
export function centreTexture(variant: CentreVariant, anisotropy: number): THREE.CanvasTexture {
  const S = 1024;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;

  const CARD = "#e6dcc8";
  g.fillStyle = CARD;
  g.fillRect(0, 0, S, S);

  if (variant !== "plain") {
    // Two corner wedges on the leading diagonal, echoing a classic board.
    const wedge = variant === "bold" ? 0.62 : 0.45;
    g.fillStyle = variant === "bold" ? "#b03b34" : "#d9cdb4";
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(S * wedge, 0);
    g.lineTo(0, S * wedge);
    g.closePath();
    g.fill();
    g.fillStyle = variant === "bold" ? "#2f4a7a" : "#d9cdb4";
    g.beginPath();
    g.moveTo(S, S);
    g.lineTo(S - S * wedge, S);
    g.lineTo(S, S - S * wedge);
    g.closePath();
    g.fill();
  }

  // Wordmark on the diagonal. Sized to fit the run available along that
  // diagonal (S*√2) with margin, so it never bleeds past the panel edges.
  const WORD = "SOLOTYCOON";
  const runway = S * Math.SQRT2 * 0.62;
  g.save();
  g.translate(S / 2, S / 2);
  g.rotate(-Math.PI / 4);
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#2b2724";
  g.letterSpacing = `${Math.round(S * 0.012)}px`;

  // Shrink to fit rather than trusting a hand-picked size.
  let px = Math.round(S * 0.13);
  do {
    g.font = `700 ${px}px Georgia, "Times New Roman", serif`;
    if (g.measureText(WORD).width <= runway) break;
    px -= 4;
  } while (px > 12);

  g.fillText(WORD, 0, 0);
  const half = Math.min(g.measureText(WORD).width, runway) / 2;
  g.strokeStyle = "#2b2724";
  g.lineWidth = S * 0.005;
  g.beginPath();
  g.moveTo(-half, px * 0.72);
  g.lineTo(half, px * 0.72);
  g.stroke();
  g.restore();

  return finishTexture(c, anisotropy);
}

/**
 * Name plate that always faces the camera, so it stays readable while the
 * board is orbited. Drawn to a canvas and hung above the figure's head.
 */
export function nameTag(
  text: string,
  colorHex: number,
  s: number,
  anisotropy: number,
): THREE.Sprite {
  const W = 256,
    H = 80;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;

  // The plate takes the player's own colour rather than carrying a coloured
  // strip beside neutral text — one object, one colour, no bolted-on accent bar.
  const hex = "#" + colorHex.toString(16).padStart(6, "0");
  g.fillStyle = hex;
  g.beginPath();
  g.roundRect(6, 10, W - 12, H - 26, 13);
  g.fill();

  g.fillStyle = "#ffffff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  let px = 34;
  do {
    g.font = `700 ${px}px ui-sans-serif, system-ui, sans-serif`;
    if (g.measureText(text).width <= W - 40) break;
    px -= 2;
  } while (px > 12);
  g.fillText(text, W / 2, (H - 16) / 2 + 8);

  const tex = finishTexture(c, anisotropy);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  sp.scale.set(s * 1.9, s * 0.59, 1);
  return sp;
}
