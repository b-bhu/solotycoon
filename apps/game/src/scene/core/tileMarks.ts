/**
 * Painted tile markings: the four corner symbols (GO / Free Parking / Jail /
 * Go To Jail) and the eight card/tax/side-tile labels. Ported verbatim from
 * design/board-greybox.html (lines 981-1186). Split out of textures.ts to
 * keep files under the ~300-line budget.
 */
import * as THREE from "three";

import { finishTexture } from "./canvasTexture";

export type CornerMarkKind = "go" | "parking" | "jail" | "gotojail";

/**
 * Flat corner markings, painted ONTO the tile. All four corners share one
 * treatment: a bold symbol with its label beneath, rotated so every one reads
 * upright from the default camera.
 */
export function cornerMarkTexture(
  kind: CornerMarkKind,
  spin: number,
  anisotropy: number,
): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;

  g.fillStyle = "#e0d4bd"; // matches MAT.corner
  g.fillRect(0, 0, S, S);

  g.save();
  g.translate(S / 2, S / 2);
  g.rotate(-Math.PI / 4 + spin);

  // The marking is drawn rotated 45°, so the usable width at any distance from
  // centre is the *inscribed* diamond, not the full square. Shrink the label
  // until it fits that, otherwise long words like FREE PARKING run off the tile.
  const label = (text: string, size = 0.115) => {
    const y = S * 0.26;
    const available = (S * Math.SQRT2 - Math.abs(y) * 2) * 0.78;
    g.fillStyle = "#2b2724";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.letterSpacing = `${Math.round(S * 0.018)}px`;

    let px = Math.round(S * size);
    do {
      g.font = `700 ${px}px Georgia, serif`;
      if (g.measureText(text).width <= available) break;
      px -= 3;
    } while (px > 14);

    g.fillText(text, 0, y);
  };

  if (kind === "go") {
    // Arrow points along the direction of travel. Movement runs clockwise,
    // which on the bottom edge is toward -X — i.e. LEFT on screen.
    g.fillStyle = "#b03b34";
    const aw = S * 0.62,
      ah = S * 0.3;
    g.beginPath();
    g.moveTo(aw / 2, -ah * 0.3);
    g.lineTo(-aw * 0.14, -ah * 0.3);
    g.lineTo(-aw * 0.14, -ah * 0.8);
    g.lineTo(-aw / 2, 0);
    g.lineTo(-aw * 0.14, ah * 0.8);
    g.lineTo(-aw * 0.14, ah * 0.3);
    g.lineTo(aw / 2, ah * 0.3);
    g.closePath();
    g.fill();
    label("GO", 0.17);
  } else if (kind === "parking") {
    // Plan-view car, large enough to read at board scale.
    const bw = S * 0.6,
      bh = S * 0.3;
    g.fillStyle = "#2e2a26";
    for (const sx of [-1, 1])
      for (const sy of [-1, 1]) {
        g.fillRect(sx * bw * 0.28 - S * 0.045, sy * bh * 0.58 - S * 0.038, S * 0.09, S * 0.076);
      }
    g.fillStyle = "#2f6d4f";
    g.beginPath();
    g.roundRect(-bw / 2, -bh / 2, bw, bh, S * 0.045);
    g.fill();
    g.fillStyle = "#dce8e2";
    g.beginPath();
    g.roundRect(-bw * 0.14, -bh * 0.3, bw * 0.4, bh * 0.6, S * 0.022);
    g.fill();
    label("FREE PARKING");
  } else {
    // Both jail corners carry the same 3D bars object, so the tile itself needs
    // only the label — anything drawn here would sit under the bars as clutter.
    label(kind === "gotojail" ? "GO TO JAIL" : "JAIL", 0.115);
  }
  g.restore();

  return finishTexture(c, anisotropy);
}

export type TileMarkKind =
  | "chance"
  | "chest"
  | "property"
  | "rail"
  | "electric"
  | "water"
  | "incometax"
  | "luxurytax";

/**
 * Flat markings for the eight card and tax tiles (plus properties, railroads
 * and utilities, which get name-only labels). These sit on narrow side tiles
 * and must not compete with the skyline, so they stay painted.
 */
export function tileMarkTexture(
  kind: TileMarkKind,
  spin: number,
  text: string,
  price: number,
  anisotropy: number,
): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;

  // Property tiles are a shade lighter than the card/tax tiles, so the painted
  // background has to match whichever kind this is or the tile reads as a patch.
  g.fillStyle = kind === "property" ? "#f2ece0" : "#e9e0cf";
  g.fillRect(0, 0, S, S);

  g.save();
  g.translate(S / 2, S / 2);
  g.rotate(spin);

  // Every side tile puts its name in the same place — the card tiles set the
  // pattern and the object tiles follow it, so the whole edge reads as one row.
  const label = (labelText: string, size: number, y = S * 0.3) => {
    g.fillStyle = "#2b2724";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.letterSpacing = `${Math.round(S * 0.012)}px`;
    let px = Math.round(S * size);
    do {
      g.font = `700 ${px}px Georgia, serif`;
      if (g.measureText(labelText).width <= S * 0.9) break;
      px -= 2;
    } while (px > 8);
    g.fillText(labelText, 0, y);

    // Price sits centred just below the name, at ~60% of its size. Values come
    // from BOARD, which mirrors constants.rs — the board can never disagree
    // with what the program actually charges.
    if (price) {
      g.fillStyle = "#4a443c";
      g.letterSpacing = `${Math.round(S * 0.008)}px`;
      g.font = `700 ${Math.max(13, Math.round(px * 0.8))}px Georgia, serif`;
      g.fillText(`$${price}`, 0, y + px * 1.0);
    }
  };

  if (kind === "chance") {
    // Big question mark — the single most readable symbol on the board.
    g.fillStyle = "#b03b34";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `700 ${Math.round(S * 0.62)}px Georgia, serif`;
    g.fillText("?", 0, -S * 0.06);
    label("CHANCE", 0.12);
  } else if (kind === "chest") {
    // A closed chest: body, lid, brass clasp.
    const bw = S * 0.56,
      bh = S * 0.3;
    g.fillStyle = "#2f6d4f";
    g.beginPath();
    g.roundRect(-bw / 2, -bh * 0.35, bw, bh * 0.85, S * 0.03);
    g.fill();
    g.fillStyle = "#3d8a64";
    g.beginPath();
    g.roundRect(-bw / 2, -bh * 0.72, bw, bh * 0.42, S * 0.03);
    g.fill();
    g.fillStyle = "#c9a227";
    g.fillRect(-S * 0.035, -bh * 0.55, S * 0.07, bh * 0.5); // clasp
    label("CHEST", 0.12);
  } else if (kind === "property") {
    // Name only. The object that goes above it is still being designed.
    label(text, 0.1);
  } else if (kind === "rail" || kind === "electric" || kind === "water") {
    // These tiles already carry a 3D object — the train, the poles, the tower.
    // The tile only needs the name, set toward the outer edge so the object
    // stands clear of it.
    label(
      kind === "rail" ? "RAILROAD" : kind === "electric" ? "ELECTRIC CO." : "WATER WORKS",
      0.1,
    );
  } else {
    // Tax: a coin stack for income, a gem for luxury.
    if (kind === "incometax") {
      g.fillStyle = "#c9a227";
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        g.ellipse(0, -S * 0.02 - i * S * 0.055, S * 0.19, S * 0.055, 0, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = "#9e7d1c";
        g.lineWidth = S * 0.008;
        g.stroke();
      }
      label("INCOME TAX", 0.1);
    } else {
      g.fillStyle = "#8fb6c9";
      g.beginPath();
      g.moveTo(0, -S * 0.24);
      g.lineTo(S * 0.2, -S * 0.06);
      g.lineTo(0, S * 0.18);
      g.lineTo(-S * 0.2, -S * 0.06);
      g.closePath();
      g.fill();
      g.strokeStyle = "#5d8ba1";
      g.lineWidth = S * 0.012;
      g.stroke();
      label("LUXURY TAX", 0.1);
    }
  }
  g.restore();

  return finishTexture(c, anisotropy);
}
