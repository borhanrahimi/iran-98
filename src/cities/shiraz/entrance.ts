import * as T from "three";
import { block } from "../../environment/architecture";
import { at, instances, merge, random, solid, tint, worldUV, type Place } from "../../environment/kit";
import type { Materials } from "../../environment/materials";

export const entranceZ = 6;

function inscription() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 640;
  const c = canvas.getContext("2d")!;
  const blue = c.createLinearGradient(0, 0, 0, 640);
  blue.addColorStop(0, "#12648a");
  blue.addColorStop(1, "#052d56");
  c.fillStyle = blue;
  c.fillRect(0, 0, 1024, 640);
  c.strokeStyle = "#50c5cb";
  c.lineWidth = 14;
  c.strokeRect(12, 12, 1000, 616);
  c.strokeStyle = "#ffcb61";
  c.lineWidth = 9;
  c.strokeRect(32, 32, 960, 576);
  c.beginPath();
  c.moveTo(512, 50);
  for (const side of [1, -1]) {
    c.save();
    c.translate(512, 320);
    c.scale(side, side);
    c.bezierCurveTo(160, -160, 345, -245, 406, -123);
    c.quadraticCurveTo(474, 0, 406, 123);
    c.bezierCurveTo(345, 245, 160, 160, 0, 270);
    c.restore();
  }
  c.stroke();
  for (const x of [100, 924]) for (const y of [100, 540]) {
    c.save();
    c.translate(x, y);
    c.fillStyle = "#59dddd";
    for (let i = 0; i < 8; i++) {
      c.rotate(Math.PI / 4);
      c.beginPath();
      c.ellipse(30, 0, 19, 9, 0, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }
  c.direction = "rtl";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = "bold 244px Tahoma, sans-serif";
  c.fillStyle = "#fff7cf";
  c.fillText("\u062d\u0627\u0641\u0638\u06cc\u0647", 512, 305, 746);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return new T.MeshStandardMaterial({ map, roughness: 0.32 });
}

/** Open garden threshold with pierced brick screens and a tiled nameplate. */
export function buildEntrance(parent: T.Object3D, m: Materials, flowers: Place[]) {
  const z = entranceZ;
  const brick: T.BufferGeometry[] = [], stone: T.BufferGeometry[] = [];
  const green: Place[] = [], pink: Place[] = [], leaves: Place[] = [];
  const rnd = random(1398);
  for (const side of [-1, 1]) {
    const x = side * 3.08;
    brick.push(block(1.25, 3.62, 1.02, x, 0, z));
    for (const [y, w, h] of [[0, 1.48, 0.28], [0.28, 1.36, 0.11], [3.37, 1.36, 0.1],
      [3.57, 1.45, 0.14], [3.71, 1.57, 0.09], [3.8, 1.34, 0.08]]) {
      stone.push(block(w, h, w - 0.23, x, y, z));
    }
    const mid = side * 5.17;
    brick.push(block(3, 0.83, 0.46, mid, 0, z), block(3, 0.42, 0.46, mid, 2.17, z),
      block(0.6, 2.86, 0.68, side * 6.86, 0, z), block(5, 2.28, 0.4, side * 9.64, 0, z));
    stone.push(block(3, 0.11, 0.57, mid, 0.82, z), block(3, 0.14, 0.57, mid, 2.59, z),
      block(0.8, 0.14, 0.86, side * 6.86, 2.86, z), block(5, 0.13, 0.53, side * 9.64, 2.28, z));
    for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) {
      const cx = side * (3.91 + i * 0.414), cy = 1.135 + j * 0.414;
      for (const a of [-1, 1]) for (const b of [-1, 1]) {
        stone.push(at(new T.BoxGeometry(0.32, 0.07, 0.18).rotateZ(-a * b * Math.PI / 4),
          cx + a * 0.1035, cy + b * 0.1035, z));
      }
    }
    // Raised flower beds along the approach.
    for (const edge of [-1, 1]) {
      brick.push(block(0.14, 0.42, 5.8, x + edge * 0.52, 0, z + 3.4));
      stone.push(block(0.19, 0.07, 5.8, x + edge * 0.52, 0.42, z + 3.4));
    }
    brick.push(block(1.12, 0.42, 0.16, x, 0, z + 6.22));
    for (let i = 0; i < 30; i++) {
      flowers.push({ x: x + (i % 2 ? 0.21 : -0.21), y: 0.34, z: z + 0.78 + i * 0.18,
        turn: rnd() * 6, scale: 0.95 + rnd() * 0.56, color: i % 3 ? 0xff387d : 0xff9cb7 });
    }
    // Faceted bougainvillea crowns with trailing sprays over the approach.
    for (let i = 0; i < 60; i++) {
      const t = rnd(), px = side * (1.18 + t * 3.7), py = 3.63 + rnd() * 0.83 + (1 - t) * 0.44;
      const pz = z + 1.7 + rnd() * 2.1;
      green.push({ x: px, y: py, z: pz, scale: 0.4 + rnd() * 0.44, turn: rnd() * 6,
        color: [0x59851e, 0x86ac26, 0x427414, 0x99bd30][i % 4] });
      for (let j = 0; j < 9; j++) {
        leaves.push({ x: px + rnd() - 0.5, y: py - 0.28 - rnd() * 0.49, z: pz + rnd() - 0.5,
          turn: rnd() * 6, scale: 0.65 + rnd() * 0.75, color: [0x548418, 0x8eb023, 0x719720][j % 3] });
      }
      if (i % 2 === 0) for (let j = 0; j < 7; j++) {
        pink.push({ x: px + rnd() * 0.42, y: py - 0.46 - j * 0.085, z: pz + rnd() * 0.36,
          turn: rnd() * 6, scale: 0.7 + rnd() * 0.6, color: [0xdf135c, 0xff5497, 0xff95bc][j % 3] });
      }
    }
  }
  solid(parent, worldUV(merge(brick), 2.6), m.brick);
  solid(parent, worldUV(merge(stone), 2), m.stone);
  solid(parent, worldUV(block(1.38, 1, 0.12, 3.08, 1.53, z + 0.53)), m.stone);
  solid(parent, at(new T.PlaneGeometry(1.27, 0.8), 3.08, 2.03, z + 0.596), inscription(), false);
  const crown = new T.DodecahedronGeometry(1).scale(1, 0.73, 0.92);
  instances(parent, crown, m.petals, green);
  const leaf = new T.OctahedronGeometry(1).scale(0.115, 0.038, 0.205).rotateX(0.7);
  instances(parent, leaf, m.petals, leaves, { cast: false, detail: true });
  const bracts = [0, 1, 2].map(i => new T.OctahedronGeometry(1)
    .scale(0.082, 0.027, 0.105).rotateX(0.74).translate(0, 0, 0.061).rotateY(i * Math.PI * 2 / 3));
  bracts.push(new T.OctahedronGeometry(0.032).translate(0, -0.05, 0));
  instances(parent, merge(bracts), m.petals, pink, { cast: false, detail: true });
  const trunk = merge([
    new T.CylinderGeometry(0.11, 0.21, 3.98, 8),
    ...[-1, 1].map(s => at(new T.CylinderGeometry(0.06, 0.13, 1.92, 7).rotateZ(s * 0.77),
      -s * 0.62, 1.17, 0)),
  ]);
  instances(parent, tint(trunk, 0x61402b), m.painted, [-1, 1].map(s => ({ x: s * 3.13, y: 2, z: z + 3.27 })));
}
