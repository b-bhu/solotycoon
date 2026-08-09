/**
 * The drama. Money changing hands is the whole game, so it happens on the
 * board rather than only in the log:
 *
 *  - rent paid → the tile flashes and the amount floats up off it
 *  - the payer shakes
 *  - passing GO → the arrow pulses and the salary floats
 *  - a purchase → the tile snaps to the owner's colour
 *
 * Everything here is time-based and self-cleaning: each effect owns its
 * lifetime, and `tick` returns whether any are still running so the render
 * loop knows when it can go back to sleep.
 */
import * as THREE from "three";

import { finishTexture } from "./canvasTexture";
import { pawnSpot } from "./pawns";
import { PLAYER_COLORS } from "./palette";
import { tileTransform } from "./layout";

const FLOAT_MS = 1500;
const FLASH_MS = 700;
const SHAKE_MS = 420;

interface FloatingText {
  sprite: THREE.Sprite;
  born: number;
  from: THREE.Vector3;
}

interface Flash {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  born: number;
}

interface Shake {
  target: THREE.Object3D;
  base: THREE.Vector3;
  born: number;
}

/** Draws "+$200" / "−$50" onto a sprite. Green for money in, red for out. */
function moneyTexture(text: string, positive: boolean, anisotropy: number): THREE.CanvasTexture {
  const W = 256;
  const H = 128;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;

  g.font = "800 62px ui-sans-serif, system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  // Outline first so the number survives any tile colour underneath.
  g.lineWidth = 10;
  g.strokeStyle = "rgba(24,18,14,0.92)";
  g.strokeText(text, W / 2, H / 2);
  g.fillStyle = positive ? "#5ad07a" : "#ff6b5e";
  g.fillText(text, W / 2, H / 2);

  return finishTexture(c, anisotropy);
}

export class Effects {
  private floats: FloatingText[] = [];
  private flashes: Flash[] = [];
  private shakes: Shake[] = [];
  private flashGeo = new THREE.PlaneGeometry(1, 1);

  constructor(
    private root: THREE.Group,
    private anisotropy: number,
  ) {}

  /** A number rising off a tile. `amount` is signed: + received, − paid. */
  money(tile: number, amount: number): void {
    if (amount === 0) return;
    const positive = amount > 0;
    const label = `${positive ? "+" : "−"}$${Math.abs(amount)}`;
    const tex = moneyTexture(label, positive, this.anisotropy);
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }),
    );
    sprite.scale.set(1.5, 0.75, 1);
    const from = pawnSpot(tile).clone();
    from.y += 0.5;
    sprite.position.copy(from);
    // Render above the board so it never clips into a building.
    sprite.renderOrder = 999;
    this.root.add(sprite);
    this.floats.push({ sprite, born: performance.now(), from });
  }

  /** A coloured wash flaring over a tile and fading — rent, or a purchase. */
  flash(tile: number, seat: number | null): void {
    const T = tileTransform(tile);
    const mat = new THREE.MeshBasicMaterial({
      color: seat === null ? 0xffffff : PLAYER_COLORS[seat % 4],
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.flashGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.scale.set(T.w, T.d, 1);
    // Just above the face, below anything standing on it.
    mesh.position.set(T.x, 0.035, T.z);
    mesh.renderOrder = 5;
    this.root.add(mesh);
    this.flashes.push({ mesh, mat, born: performance.now() });
  }

  /** Rattles an object in place — the payer flinching. */
  shake(target: THREE.Object3D): void {
    // Re-shaking mid-shake would capture an already-displaced base position.
    if (this.shakes.some((s) => s.target === target)) return;
    this.shakes.push({ target, base: target.position.clone(), born: performance.now() });
  }

  /** Advances every effect. Returns true while any are still running. */
  tick(now: number): boolean {
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      const k = (now - f.born) / FLOAT_MS;
      if (k >= 1) {
        this.root.remove(f.sprite);
        f.sprite.material.map?.dispose();
        f.sprite.material.dispose();
        this.floats.splice(i, 1);
        continue;
      }
      f.sprite.position.y = f.from.y + k * 1.5;
      // Hold full opacity briefly, then fade — the number should be readable
      // before it starts disappearing.
      f.sprite.material.opacity = k < 0.45 ? 1 : 1 - (k - 0.45) / 0.55;
    }

    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const fl = this.flashes[i];
      const k = (now - fl.born) / FLASH_MS;
      if (k >= 1) {
        this.root.remove(fl.mesh);
        fl.mat.dispose();
        this.flashes.splice(i, 1);
        continue;
      }
      // Snap in, ease out.
      fl.mat.opacity = 0.6 * (1 - k) ** 2;
    }

    for (let i = this.shakes.length - 1; i >= 0; i--) {
      const s = this.shakes[i];
      const k = (now - s.born) / SHAKE_MS;
      if (k >= 1) {
        s.target.position.copy(s.base);
        this.shakes.splice(i, 1);
        continue;
      }
      const decay = 1 - k;
      s.target.position.x = s.base.x + Math.sin(k * Math.PI * 12) * 0.07 * decay;
      s.target.position.z = s.base.z + Math.cos(k * Math.PI * 9) * 0.05 * decay;
    }

    return this.floats.length > 0 || this.flashes.length > 0 || this.shakes.length > 0;
  }

  dispose(): void {
    this.floats.forEach((f) => {
      this.root.remove(f.sprite);
      f.sprite.material.map?.dispose();
      f.sprite.material.dispose();
    });
    this.flashes.forEach((f) => {
      this.root.remove(f.mesh);
      f.mat.dispose();
    });
    this.shakes.forEach((s) => s.target.position.copy(s.base));
    this.floats = [];
    this.flashes = [];
    this.shakes = [];
    this.flashGeo.dispose();
  }
}
