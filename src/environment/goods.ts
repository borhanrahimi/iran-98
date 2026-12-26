import * as T from "three";
import { at, tint } from "./kit";
import { faceted } from "./lowpoly";
import { glowing } from "./night";

export type Trade = "clothes" | "bags" | "fruit" | "spices" | "toys" | "bread" | "grocer" | "books" | "flowers" | "sweets" | "gold"
  | "phones" | "medicine" | "barber" | "cleaner" | "appliances" | "tea" | "ices" | "grill" | "oil" | "repair" | "estate";

/** Depth of a shop behind its front, height of its ceiling, and how far goods may stand out on the pavement. */
export const RECESS = 0.95, CEILING = 2.6;
const OUT = 0.36;
/** Trades that keep their goods behind glass. The others are open to the street. */
const GLAZED: Trade[] = ["books", "sweets", "gold", "phones", "medicine", "barber", "cleaner", "appliances", "estate"];
export const isGlazed = (trade: Trade) => GLAZED.includes(trade);

const bright = [0xd8432f, 0x2f7fb8, 0xf0b429, 0x3f9a62, 0xc4467f, 0xf3ead6, 0x7b4fa0, 0xe2752b, 0x2b3a5c, 0x57b6b0];
const cloth = [0x8f2f3b, 0x2d4a73, 0xdcc8a6, 0x3c6e5d, 0xb8577d, 0x2f2f38, 0xc98a3a, 0xe9e4da, 0x6d5a8c, 0x4d8fa8, 0xb84a34];
const leather = [0x6b3a22, 0x2a2321, 0xa9672f, 0x8c2f34, 0xc9a06a, 0x36506b];
const wood = 0x8a5a35, dark = 0x3a3531, metal = 0xb4b8b8, white = 0xf1eee6;
const fruits = [0xe8871e, 0xc52f28, 0x8fae2e, 0xf0c22d, 0x6d2745, 0xd95b2a, 0x4f8a2f];
const powders = [0xb5341f, 0xe0a21a, 0x7c5a34, 0x5f7a33, 0xd9c18a, 0x4a2c22, 0x8c2348, 0xc8772a];

/** Goods of one shop, `w` wide and centred on x = 0, with its front on z = 0 facing +Z. */
export function stock(trade: Trade, w: number, rnd: () => number) {
  const parts: T.BufferGeometry[] = [];
  const pick = (list: number[]) => list[Math.floor(rnd() * list.length)];
  const put = (geo: T.BufferGeometry, paint: number, glow = 0.32) => { parts.push(glowing(tint(geo, new T.Color(paint).multiplyScalar(0.92 + rnd() * 0.16)), glow)); };
  const box = (bw: number, h: number, d: number, x: number, y: number, z: number, paint: number, glow?: number) => put(at(new T.BoxGeometry(bw, h, d), x, y + h / 2, z), paint, glow);
  /** Item seen only from the street: front, top and sides. */
  const face = (bw: number, h: number, d: number, x: number, y: number, z: number, paint: number, glow?: number) => {
    const geo = new T.BoxGeometry(bw, h, d), index = geo.index!;
    // Drops the bottom and the back
    geo.setIndex([...index.array].filter((_, i) => !(i >= 18 && i < 24) && i < 30));
    put(at(geo, x, y + h / 2, z), paint, glow);
  };
  const ball = (r: number, x: number, y: number, z: number, paint: number, fine = false) => put(faceted(at(fine ? new T.IcosahedronGeometry(r, 1) : new T.OctahedronGeometry(r, 0).rotateY(rnd() * 2).rotateX(rnd()), x, y, z)), paint);
  const drum = (r0: number, r1: number, h: number, x: number, y: number, z: number, paint: number, sides = 8) => put(faceted(at(new T.CylinderGeometry(r1, r0, h, sides), x, y + h / 2, z)), paint);
  /** `n` positions spread evenly over the shop's width. */
  const spread = (n: number, margin = 0.3) => Array.from({ length: n }, (_, i) => (n === 1 ? 0 : (i / (n - 1) - 0.5) * (w - margin * 2)));
  const shelves = (levels: number[], fill: (x: number, y: number, z: number) => number, board = wood) => {
    for (const y of levels) {
      face(w, 0.04, 0.34, 0, y, -RECESS + 0.2, board);
      for (let x = -w / 2 + 0.1; x < w / 2 - 0.12;) x += fill(x, y + 0.04, -RECESS + 0.22);
    }
  };
  const packets = (colours: number[], low = 0.1, high = 0.3) => (x: number, y: number, z: number) => {
    const bw = 0.1 + rnd() * 0.12;
    if (rnd() < 0.92) face(bw, low + rnd() * (high - low), 0.16, x + bw / 2, y, z, pick(colours));
    return bw + 0.025;
  };

  /** Shirt, manteau or dress on a hanger. */
  const garment = (x: number, y: number, z: number, long: boolean) => {
    const paint = pick(cloth), h = long ? 0.95 + rnd() * 0.2 : 0.56, bw = 0.4;
    const body = new T.CylinderGeometry(bw * 0.42, bw * (long ? 0.62 : 0.5), h, 4, 1).rotateY(Math.PI / 4).scale(1.2, 1, 0.3);
    put(faceted(at(body, x, y - h / 2, z)), paint);
    for (const s of [-1, 1]) put(at(new T.BoxGeometry(0.13, 0.42, 0.08).rotateZ(s * 0.38), x + s * 0.28, y - 0.22, z), paint);
    box(0.012, 0.13, 0.012, x, y, z, metal);
  };
  const dummy = (x: number, z: number) => {
    const paint = pick(cloth), lower = pick(cloth);
    drum(0.2, 0.13, 0.62, x, 0.28, z, lower, 7);
    drum(0.13, 0.2, 0.5, x, 0.9, z, paint, 7);
    drum(0.05, 0.05, 0.12, x, 1.38, z, 0xd8b190, 6);
    ball(0.115, x, 1.6, z, 0xd8b190, true);
    put(faceted(at(new T.SphereGeometry(0.15, 7, 4, 0, Math.PI * 2, 0, 1.75).rotateX(-0.35), x, 1.61, z - 0.02)), pick(cloth));
    drum(0.17, 0.15, 0.05, x, 0, z, dark);
    drum(0.02, 0.02, 0.25, x, 0.04, z, metal, 4);
  };
  const bag = (x: number, y: number, z: number, size = 1) => {
    const paint = pick(leather), bw = (0.26 + rnd() * 0.12) * size, h = (0.2 + rnd() * 0.12) * size;
    face(bw, h, 0.12, x, y, z, paint);
    face(bw * 0.96, h * 0.42, 0.03, x, y + h * 0.56, z + 0.07, new T.Color(paint).multiplyScalar(0.72).getHex());
    face(0.04, 0.035, 0.02, x, y + h * 0.52, z + 0.09, 0xe0bb55);
    for (const s of [-1, 1]) box(0.018, 0.2 * size, 0.018, x + s * bw * 0.26, y + h, z, paint);
    box(bw * 0.52, 0.018, 0.018, x, y + h + 0.2 * size, z, paint);
    return y + h + 0.2 * size;
  };
  /** Sloping crate heaped with fruit. */
  const crate = (x: number, y: number, z: number, cw: number, paint: number) => {
    box(cw, 0.2, 0.4, x, y, z, 0xb98a55);
    box(cw - 0.06, 0.04, 0.34, x, y + 0.18, z, new T.Color(paint).multiplyScalar(0.6).getHex());
    for (let i = 0; i < 13; i++) {
      const a = (i % 5) / 4 - 0.5, b = Math.floor(i / 5) / 2 - 0.5;
      ball(0.072, x + a * (cw - 0.16) + (rnd() - 0.5) * 0.03, y + 0.25 + (rnd() - 0.2) * 0.05, z + b * 0.24, paint);
    }
  };
  const sack = (x: number, y: number, z: number, r: number, paint: number) => {
    drum(r, r * 1.08, 0.42, x, y, z, 0xcdb48a);
    drum(r * 1.16, r * 1.16, 0.07, x, y + 0.38, z, 0xdac59c);
    drum(r * 1.02, 0.02, 0.18, x, y + 0.42, z, paint);
  };
  const counter = (paint: number, top: number, cw = w * 0.86) => {
    box(cw, 0.92, 0.42, 0, 0.06, -0.28, paint);
    box(cw + 0.08, 0.05, 0.5, 0, 0.98, -0.28, top);
  };
  const rail = (y: number, z: number, rw = w - 0.2) => put(at(new T.CylinderGeometry(0.015, 0.015, rw, 4).rotateZ(Math.PI / 2), 0, y, z), metal);
  const block = isGlazed(trade) ? -0.32 : 0;

  switch (trade) {
    case "clothes":
      shelves([0.5, 0.95, 1.4], (x, y, z) => { for (let k = 0; k < 3; k++) face(0.3, 0.06, 0.24, x + 0.15, y + k * 0.065, z, pick(cloth)); return 0.36; });
      rail(2.42, 0.2);
      spread(Math.round(w / 0.42)).forEach((x, i) => garment(x, 2.3, 0.2 + (i % 2) * 0.05, i % 3 !== 1));
      rail(2.05, -0.5);
      spread(Math.round(w / 0.36)).forEach((x) => garment(x, 1.94, -0.5, true));
      for (const s of [-1, 1]) dummy(s * (w / 2 - 0.28), OUT - 0.18);
      break;
    case "bags":
      shelves([0.35, 0.85, 1.35, 1.85], (x, y, z) => { bag(x + 0.2, y, z, 0.8); return 0.4; });
      rail(2.42, 0.22);
      spread(Math.round(w / 0.44)).forEach((x, i) => { const drop = i % 2 ? 0.55 : 0.95; box(0.012, drop - 0.3, 0.012, x, 2.72 - drop, 0.24, dark); bag(x, 2.0 - drop + 0.2, 0.24); });
      spread(3, 0.5).forEach((x) => { const paint = pick(bright), h = 0.55 + rnd() * 0.15; box(0.4, h, 0.22, x, 0.05, 0.1, paint); box(0.24, 0.03, 0.03, x, h + 0.18, 0.06, dark); for (const s of [-1, 1]) box(0.02, 0.16, 0.02, x + s * 0.1, h + 0.04, 0.06, dark); });
      break;
    case "fruit": {
      const n = Math.floor(w / 0.56), cw = w / n - 0.04;
      for (let r = 0; r < 3; r++) spread(n, cw / 2 + 0.02).forEach((x, i) => crate(x, 0.16 + r * 0.27, 0.12 - r * 0.38, cw, fruits[(i * 2 + r * 3) % 7]));
      box(w, 0.16, 0.42, 0, 0, 0.12, wood);
      box(w, 0.42, 0.4, 0, 0, -0.26, wood);
      box(w, 0.68, 0.4, 0, 0, -0.64, wood);
      rail(2.3, 0.1);
      // Bananas and strings of garlic
      spread(5, 0.5).forEach((x, i) => { for (let k = 0; k < 6; k++) i % 2 ? ball(0.055, x + (k % 2 - 0.5) * 0.07, 2.18 - k * 0.09, 0.1, 0xf1ead9) : put(at(new T.BoxGeometry(0.05, 0.2, 0.05).rotateZ((k - 2.5) * 0.16), x + (k - 2.5) * 0.045, 2.08, 0.1), 0xf2cc2f); });
      break;
    }
    case "spices":
      shelves([0.95, 1.4, 1.85], (x, y, z) => { drum(0.075, 0.075, 0.22, x + 0.09, y, z, pick(powders), 6); drum(0.08, 0.08, 0.04, x + 0.09, y + 0.22, z, 0xc79a3a, 6); return 0.2; });
      spread(Math.floor(w / 0.42), 0.25).forEach((x, i) => { sack(x, 0, 0.12, 0.18, powders[(i * 3) % 8]); sack(x, 0.2, -0.32, 0.18, powders[(i * 3 + 1) % 8]); });
      box(w, 0.2, 0.42, 0, 0, -0.32, wood);
      rail(2.35, 0.05);
      spread(9, 0.3).forEach((x, i) => { for (let k = 0; k < 4; k++) ball(0.05, x, 2.26 - k * 0.085, 0.05, i % 2 ? 0xa3271f : 0x6d7a3a); });
      break;
    case "toys":
      shelves([0.4, 0.9, 1.4], packets(bright, 0.16, 0.38), white);
      rail(2.42, 0.18);
      spread(8, 0.25).forEach((x, i) => { const y = 1.95 - (i % 3) * 0.24; box(0.01, 2.42 - y, 0.01, x, y, 0.2, dark); ball(0.14 + (i % 2) * 0.03, x, y, 0.2, bright[i % 10], true); });
      // A tricycle and a pedal car wait outside
      [-1, 1].forEach((s) => { const x = s * w * 0.27, paint = s > 0 ? 0xd8432f : 0x2f7fb8; box(0.5, 0.16, 0.24, x, 0.14, 0.12, paint); box(0.2, 0.18, 0.2, x - 0.06, 0.3, 0.12, paint); for (const e of [-1, 1]) for (const d of [0, 0.26]) put(faceted(at(new T.CylinderGeometry(0.09, 0.09, 0.05, 8).rotateX(Math.PI / 2), x + e * 0.17, 0.1, d)), dark); });
      break;
    case "bread":
      counter(0xb98a55, 0xe3d6bd);
      box(w * 0.5, 1.5, 0.12, -w * 0.2, 1.0, -RECESS + 0.08, 0x9a5a38);
      put(faceted(at(new T.SphereGeometry(0.36, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.9, 0.2).rotateX(0), -w * 0.2, 1.25, -RECESS + 0.14)), 0xf08a2c, 1.4);
      spread(6, 0.4).forEach((x, i) => put(at(new T.BoxGeometry(0.3, 0.85, 0.025).rotateZ((rnd() - 0.5) * 0.12), x, 1.95 - (i % 2) * 0.06, 0.02), 0xc98d4b));
      rail(2.4, 0.02);
      for (let i = 0; i < 9; i++) put(at(new T.BoxGeometry(0.62, 0.025, 0.3).rotateY(rnd() * 0.3), w * 0.2, 1.05 + i * 0.028, -0.28), 0xd09a57);
      break;
    case "grocer":
      shelves([0.35, 0.8, 1.25, 1.7], packets(bright, 0.14, 0.34), white);
      // A drinks fridge, crates of bottles and stacked water
      box(0.62, 1.75, 0.5, -w / 2 + 0.36, 0, -0.15, 0xc42a2f); box(0.5, 1.35, 0.03, -w / 2 + 0.36, 0.25, 0.11, 0xbfd6d8, 0.9);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) face(0.06, 0.2, 0.03, -w / 2 + 0.18 + c * 0.09, 0.32 + r * 0.32, 0.13, [0x2f8f3f, 0xd8432f, 0xf0a429, 0x51301f][r]);
      spread(3, 0.3).forEach((x, i) => { if (i) for (let k = 0; k < 2 + (i % 2); k++) { box(0.5, 0.25, 0.32, x, k * 0.27, 0.16, [0x2f7fb8, 0xd8432f, 0xf0b429][(k + i) % 3]); for (let c = 0; c < 4; c++) face(0.07, 0.06, 0.2, x - 0.17 + c * 0.115, k * 0.27 + 0.24, 0.16, 0xdbe8ea); } });
      rail(2.4, 0.12);
      spread(10, 0.25).forEach((x, i) => face(0.17, 0.26, 0.05, x, 2.1, 0.12, bright[(i * 3) % 10]));
      break;
    case "flowers":
      spread(Math.floor(w / 0.42), 0.24).forEach((x, i) => [0, 1].forEach((r) => {
        const y = r * 0.42, z = 0.14 - r * 0.42, paint = [0xd8324a, 0xf5c0d2, 0xf2d13a, 0xf5f0e8, 0x9a4fb0, 0xe8742c][(i * 2 + r) % 6];
        if (r) box(0.42, 0.42, 0.42, x, 0, z, wood);
        drum(0.11, 0.15, 0.3, x, y, z, 0x8fa3a6);
        for (let k = 0; k < 9; k++) { const a = k * 2.4, q = 0.05 + (k / 9) * 0.13; ball(0.062, x + Math.cos(a) * q, y + 0.56 - q * 0.6 + rnd() * 0.05, z + Math.sin(a) * q, paint); }
        put(faceted(at(new T.ConeGeometry(0.17, 0.3, 6).rotateX(Math.PI), x, y + 0.4, z)), 0x4c7a35);
      }));
      shelves([1.2, 1.65], (x, y, z) => { drum(0.07, 0.1, 0.16, x + 0.13, y, z, 0xb0603a, 6); ball(0.13, x + 0.13, y + 0.25, z, 0x4f8a3a, true); return 0.32; });
      break;
    case "books":
      shelves([0.35, 0.75, 1.15, 1.55, 1.95], (x, y, z) => { const bw = 0.05 + rnd() * 0.05; face(bw, 0.2 + rnd() * 0.12, 0.17, x + bw / 2, y, z, pick(rnd() < 0.5 ? cloth : bright)); return bw + 0.012; });
      box(w * 0.86, 0.5, 0.42, 0, 0.06, block, wood);
      spread(5, 0.5).forEach((x) => { for (let k = 0; k < 3; k++) put(at(new T.BoxGeometry(0.28, 0.05, 0.2).rotateY(rnd() * 0.4), x, 0.6 + k * 0.055, block), pick(cloth)); put(at(new T.BoxGeometry(0.2, 0.28, 0.03).rotateX(-0.2), x, 0.9, block), pick(bright)); });
      break;
    case "sweets":
      counter(0xf3d9e2, white);
      spread(7, 0.45).forEach((x, i) => { face(0.3, 0.03, 0.34, x, 1.04, -0.28, metal); for (let k = 0; k < 4; k++) drum(0.055, 0.05, 0.07, x + (k % 2 - 0.5) * 0.14, 1.07, -0.28 + (k > 1 ? 0.08 : -0.08), [0xe8b84a, 0x8a4a2c, 0xf4a9bd, 0x9cc26a][i % 4], 6); });
      shelves([1.5, 1.95], packets([0xc4467f, 0xf0d9a0, 0xb5341f, 0xe9c04f, white], 0.1, 0.24), white);
      spread(2, w * 0.32).forEach((x, i) => { drum(0.2, 0.2, 0.14, x, 1.12, -0.28, white, 10); drum(0.13, 0.13, 0.12, x, 1.26, -0.28, i ? 0xf4a9bd : 0x6b3a22, 10); ball(0.035, x, 1.42, -0.28, 0xc52f28); });
      break;
    case "gold":
      box(w - 0.1, 0.7, 0.55, 0, 0.06, -0.36, 0x5a1f2b);
      box(w - 0.1, 1.7, 0.03, 0, 0.76, -RECESS + 0.1, 0x6e2533, 0.9);
      // Necklaces on velvet busts, bangles and rows of rings
      spread(Math.floor(w / 0.5), 0.35).forEach((x) => { drum(0.13, 0.07, 0.32, x, 0.78, -0.4, 0x2b2320, 6); for (let k = 0; k < 7; k++) { const a = (k / 6) * Math.PI; ball(0.022, x + Math.cos(a) * 0.09, 1.02 - Math.sin(a) * 0.14, -0.28, 0xf3c64a); } });
      for (let r = 0; r < 3; r++) spread(Math.floor(w / 0.24), 0.25).forEach((x) => put(new T.TorusGeometry(0.055, 0.014, 4, 8).translate(x, 1.45 + r * 0.24, -RECESS + 0.14), 0xf3c64a, 0.6));
      break;
    case "phones":
      box(w - 0.1, 0.85, 0.5, 0, 0.06, -0.36, 0x1c3f8f);
      box(w - 0.1, 1.5, 0.03, 0, 0.95, -RECESS + 0.1, white, 0.9);
      for (let r = 0; r < 4; r++) spread(Math.floor(w / 0.2), 0.2).forEach((x) => face(0.12, 0.22, 0.02, x, 1.02 + r * 0.33, -RECESS + 0.13, pick(bright)));
      spread(Math.floor(w / 0.26), 0.25).forEach((x) => put(at(new T.BoxGeometry(0.08, 0.17, 0.012).rotateX(-0.45), x, 1.0, -0.26), dark));
      break;
    case "medicine":
      shelves([0.45, 0.85, 1.25, 1.65, 2.05], packets([white, 0xdfeef0, 0x4d9ac2, 0x57ad78, 0xe8c04a, 0xd8637a], 0.09, 0.24), white);
      counter(white, 0x57ad78);
      box(0.12, 0.42, 0.03, 0, 0.32, -0.05, 0x1d9a52, 1.2); box(0.42, 0.12, 0.03, 0, 0.47, -0.045, 0x1d9a52, 1.2);
      break;
    case "barber":
      box(w - 0.1, 0.05, 0.3, 0, 0.9, -RECESS + 0.25, white);
      spread(2, w * 0.26).forEach((x) => {
        box(0.8, 1.05, 0.04, x, 1.1, -RECESS + 0.12, 0x9fb7be, 0.9);
        box(0.5, 0.12, 0.44, x, 0.52, -0.3, 0x8c2f34); box(0.5, 0.6, 0.1, x, 0.62, -0.1, 0x8c2f34); drum(0.05, 0.05, 0.46, x, 0.06, -0.3, metal, 6); drum(0.24, 0.2, 0.06, x, 0.02, -0.3, metal);
        for (const s of [-1, 1]) box(0.06, 0.06, 0.4, x + s * 0.27, 0.8, -0.3, dark);
      });
      spread(8, 0.4).forEach((x) => drum(0.03, 0.025, 0.16, x, 0.95, -RECESS + 0.25, pick(bright), 5));
      break;
    case "cleaner":
      rail(2.2, -0.5);
      spread(Math.floor(w / 0.32), 0.3).forEach((x) => garment(x, 2.08, -0.5, true));
      counter(0x3d8fc4, white);
      box(0.6, 0.05, 0.28, w * 0.2, 1.03, -0.28, 0xd9d4c8); box(0.2, 0.1, 0.1, w * 0.2, 1.08, -0.28, 0x7c4fa0);
      break;
    case "appliances":
      spread(Math.floor(w / 0.72), 0.4).forEach((x, i) => {
        if (i % 3 === 0) { box(0.6, 1.62, 0.5, x, 0.06, -0.45, white); box(0.6, 0.02, 0.02, x, 1.15, -0.19, dark); box(0.03, 0.3, 0.04, x - 0.22, 0.75, -0.18, metal); }
        else if (i % 3 === 1) { box(0.6, 0.85, 0.5, x, 0.06, -0.45, white); put(at(new T.CylinderGeometry(0.2, 0.2, 0.03, 12).rotateX(Math.PI / 2), x, 0.48, -0.19), 0x51626b); box(0.7, 0.46, 0.05, x, 1.2, -0.5, 0x161a20); box(0.64, 0.4, 0.01, x, 1.23, -0.47, 0x3b7fb0, 1.1); }
        else { box(0.6, 0.86, 0.5, x, 0.06, -0.45, metal); for (const s of [-1, 1]) drum(0.09, 0.09, 0.03, x + s * 0.14, 0.92, -0.42, dark); drum(0.11, 0.14, 0.18, x - 0.14, 0.95, -0.42, 0xc23b34); }
      });
      shelves([1.85], packets([white, metal, 0xd8432f, 0xf0b429], 0.18, 0.34), white);
      break;
    case "oil":
    case "repair": {
      // Tyres in stacks, drums and cans of oil, and tools on the wall
      const tyre = (x: number, y: number, z: number, up = false) => put(faceted(at(up ? new T.TorusGeometry(0.24, 0.085, 6, 12) : new T.TorusGeometry(0.24, 0.085, 6, 12).rotateX(Math.PI / 2), x, y, z)), 0x26272a);
      for (let i = 0; i < 4; i++) tyre(-w / 2 + 0.42, 0.1 + i * 0.165, -0.3);
      for (const x of spread(trade === "repair" ? 3 : 2, 0.9)) tyre(x, 1.95, -RECESS + 0.16, true);
      drum(0.24, 0.24, 0.8, w / 2 - 0.36, 0, -0.34, pick([0x1f5fa8, 0xc23a2a]), 10);
      drum(0.245, 0.245, 0.05, w / 2 - 0.36, 0.38, -0.34, white, 10);
      shelves([0.75, 1.2], packets([0xf0c22d, 0xd8432f, 0x2f7fb8, 0x3f9a62, 0x26272a], 0.2, 0.3), metal);
      if (trade === "repair") {
        box(1.1, 0.1, 0.5, 0.1, 0.72, -0.42, metal);
        for (const x of [-0.4, 0.6]) box(0.07, 0.72, 0.4, x, 0, -0.42, 0xb3402f);
        box(0.34, 0.22, 0.24, 0.2, 0.82, -0.42, 0xb3402f);
      }
      break;
    }
    case "estate":
      // A desk with two chairs, and flats to let pinned up behind it
      box(1.3, 0.74, 0.5, 0.2, 0, -0.5, wood);
      box(0.34, 0.26, 0.05, 0.4, 0.8, -0.5, dark);
      for (const x of [-0.7, 1.05]) if (Math.abs(x) < w / 2 - 0.25) { box(0.42, 0.45, 0.42, x, 0, -0.4, 0x5a3a2a); box(0.42, 0.45, 0.06, x, 0.45, -0.6, 0x5a3a2a); }
      for (const y of [1.35, 1.8]) for (const x of spread(Math.floor(w / 0.42))) face(0.3, 0.34, 0.02, x, y, -RECESS + 0.05, pick([white, 0xf6e3a8, 0xcfe3ee, 0xf3c9b8]));
      break;
    case "tea":
      counter(0x5a3826, 0xc9a25a);
      shelves([1.35, 1.8], (x, y, z) => { drum(0.08, 0.08, 0.24, x + 0.1, y, z, pick([0x7c1f28, 0x1f5a4a, 0xc79a3a, 0x2b3a5c]), 6); return 0.21; });
      // Samovar with its teapot, and glasses
      drum(0.1, 0.17, 0.3, -w * 0.25, 1.03, -0.28, 0xd9ab45, 10); drum(0.17, 0.08, 0.16, -w * 0.25, 1.33, -0.28, 0xd9ab45, 10); drum(0.08, 0.06, 0.12, -w * 0.25, 1.49, -0.28, white);
      for (let i = 0; i < 8; i++) drum(0.03, 0.035, 0.09, -0.05 + i * 0.11, 1.03, -0.24, 0xa8431c, 6);
      spread(2, 0.6).forEach((x) => { box(0.62, 0.07, 0.3, x, 0.4, 0.16, 0x9c2f34); for (const s of [-1, 1]) box(0.06, 0.4, 0.26, x + s * 0.24, 0, 0.16, wood); });
      break;
    case "ices":
      counter(0xf3c6d3, white);
      spread(6, 0.5).forEach((x, i) => { drum(0.13, 0.13, 0.06, x, 1.02, -0.28, metal, 10); put(faceted(at(new T.SphereGeometry(0.12, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2), x, 1.07, -0.28)), [0xf2c230, 0xf7f1e4, 0xf191aa, 0x9cc26a, 0x7a4a30, 0xf5d9a0][i]); });
      // A giant cone beside the door
      put(faceted(at(new T.ConeGeometry(0.17, 0.62, 8).rotateX(Math.PI), w / 2 - 0.3, 0.62, 0.16)), 0xd99a4a);
      ball(0.2, w / 2 - 0.3, 1.02, 0.16, 0xf2c230, true); ball(0.17, w / 2 - 0.3, 1.26, 0.16, 0xf7f1e4, true);
      drum(0.14, 0.05, 0.34, w / 2 - 0.3, 0, 0.16, dark);
      shelves([1.4, 1.85], packets([0xf191aa, white, 0xf2c230, 0x57b6b0], 0.12, 0.26), white);
      break;
    case "grill":
      counter(metal, 0x8e9494);
      box(w * 0.46, 0.12, 0.3, -w * 0.16, 1.03, -0.24, dark); box(w * 0.42, 0.02, 0.2, -w * 0.16, 1.14, -0.24, 0xe8571c, 2);
      for (let i = 0; i < 8; i++) { const x = -w * 0.16 + (i - 3.5) * w * 0.052; box(0.05, 0.035, 0.32, x, 1.18, -0.2, i % 3 ? 0x7c3a22 : 0xc52f28); box(0.012, 0.012, 0.6, x, 1.19, -0.16, metal); }
      box(w * 0.52, 0.42, 0.5, -w * 0.16, 2.1, -0.4, metal);
      spread(2, 0.6).forEach((x) => { box(0.3, 0.05, 0.28, x, 0.42, 0.18, 0xd8432f); for (const s of [-1, 1]) box(0.03, 0.42, 0.24, x + s * 0.12, 0, 0.18, metal); });
      shelves([1.6], packets([0xf0b429, 0xd8432f, white], 0.12, 0.26), metal);
      break;
  }
  return parts;
}
