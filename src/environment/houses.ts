import * as T from "three";
import { block } from "./architecture";
import { at, random, tint } from "./kit";
import { faceted } from "./lowpoly";
import { glowing } from "./night";
import { shopBoard } from "./signs";

export type House = {
  width: number; depth: number; floors: number;
  /** Chooses the finish, the windows and everything on the roof. */
  style: number;
  /** Number of the first shop board, for houses with shops on the ground floor. */
  shop?: number;
};
const GROUND = 3.5, FLOOR = 3.1, PARAPET = 0.8;
export const houseHeight = (floors: number) => GROUND + (floors - 1) * FLOOR + PARAPET;

/** The yellow brick and pale stone of Shiraz: wall colour over the texture, and the trim. */
const finishes = [
  { brick: true, wall: 0xfffaf0, trim: 0xefe6d6 }, { brick: false, wall: 0xf6ead6, trim: 0xc9b392 }, { brick: true, wall: 0xf4dcc0, trim: 0xf0e6d2 },
  { brick: false, wall: 0xdcd6cc, trim: 0xb98d62 }, { brick: true, wall: 0xffeed0, trim: 0xb7aa98 }, { brick: false, wall: 0xf3dfbe, trim: 0x9c6f4a },
];
const frames = [0xf1eee6, 0x7a5c44, 0x4b4a49], doors = [0x5b4334, 0x4c6b62, 0x8a8f90, 0x7a3b2e, 0x4a5d78];
const glass = [0x4f6468, 0x5c757a, 0x465a62], steel = 0x34373a, gas = 0xe3ab23;

/** Flat-roofed Shirazi apartment house. The facade lies on z = 0 facing +Z, centred on x = 0. */
export function house({ width, depth, floors, style, shop }: House) {
  const rnd = random(style * 97 + 5), finish = finishes[style % 6], { trim } = finish, frame = frames[(style * 2) % 3];
  const height = houseHeight(floors), top = height - PARAPET, side = style % 2 ? 1 : -1, kind = style % 3;
  const wall = [block(width, height, depth, 0, 0, -depth / 2)];
  const detail: T.BufferGeometry[] = [], boards: T.BufferGeometry[] = [];
  /** `glow` is how brightly it shines at night. */
  const put = (geo: T.BufferGeometry, paint: number, glow = 0) => detail.push(glowing(tint(geo, paint), glow));
  const slab = (w: number, h: number, d: number, x: number, y: number, z: number, paint: number, glow = 0) => put(block(w, h, d, x, y, z), paint, glow);
  const lamp = () => (rnd() < 0.42 ? 0.7 + rnd() * 0.5 : 0);
  /** Window with aluminium mullions on a wall that stands `out` from the facade. */
  const pane = (x: number, y: number, w: number, h: number, out = 0, panes = Math.max(2, Math.round(w / 0.95))) => {
    slab(w + 0.12, h + 0.12, 0.08, x, y - 0.06, 0.02 + out, frame);
    const home = lamp(), each = w / panes;
    for (let i = 0; i < panes; i++) slab(each - 0.07, h - 0.06, 0.05, x + (i + 0.5) * each - w / 2, y + 0.03, 0.055 + out, glass[(i + style) % 3], home);
  };
  /** Outdoor half of a split air conditioner. */
  const cooler = (x: number, y: number, out = 0) => {
    slab(0.82, 0.56, 0.3, x, y, 0.2 + out, 0xe9e8e2);
    slab(0.44, 0.44, 0.02, x - 0.12, y + 0.06, 0.36 + out, 0x777b7c);
  };

  slab(width + 0.16, 0.14, depth + 0.16, 0, height, -depth / 2, trim);
  slab(width + 0.06, 0.16, 0.14, 0, GROUND - 0.08, 0.05, trim);

  // Upper floors
  const first = GROUND + 0.95;
  if (kind === 0) {
    // Ribbon windows between stone bands
    const w = width * 0.86;
    for (let f = 0; f < floors - 1; f++) {
      const y = first + f * FLOOR;
      pane(0, y, w, 1.4);
      slab(w + 0.5, 0.2, 0.2, 0, y - 0.24, 0.07, trim);
      slab(w + 0.5, 0.14, 0.26, 0, y + 1.46, 0.1, trim);
      if (rnd() < 0.7) cooler((rnd() - 0.5) * w * 0.7, y - 0.86);
    }
  } else if (kind === 1) {
    // A stack of balconies beside plain windows
    const w = Math.min(3.8, width * 0.42), x = side * (width / 2 - w / 2 - 0.25), rest = width - w - 0.6, n = Math.max(1, Math.round(rest / 2.6));
    for (let f = 0; f < floors - 1; f++) {
      const y = GROUND + f * FLOOR;
      slab(w, 0.18, 1.1, x, y - 0.02, 0.55, trim);
      if (style % 4 < 2) slab(w, 0.86, 0.09, x, y + 0.16, 1.05, trim);
      else for (let i = 0; i <= 14; i++) slab(0.03, 0.86, 0.03, x + (i / 14 - 0.5) * (w - 0.06), y + 0.16, 1.05, steel);
      slab(w, 0.06, 0.12, x, y + 1.02, 1.05, steel);
      for (const s of [-1, 1]) slab(0.06, 0.86, 1.0, x + s * (w / 2 - 0.03), y + 0.16, 0.55, trim);
      pane(x, y + 0.18, w * 0.62, 2.2);
      for (let i = 0; i < n; i++) {
        const q = -side * (width / 2 - 0.3 - ((i + 0.5) * rest) / n);
        pane(q, y + 0.95, Math.min(1.9, rest / n - 0.6), 1.5);
        slab(Math.min(2.2, rest / n - 0.3), 0.1, 0.2, q, y + 0.8, 0.09, trim);
      }
      if (rnd() < 0.6) cooler(x + w * 0.2, y + 0.18, 0.25);
    }
    slab(w + 0.1, 0.16, 1.2, x, top - 0.2, 0.58, trim);
  } else {
    // Upper storeys that jut over the pavement, and a tall window on the stairs
    const w = width * 0.6, x = side * (width / 2 - w / 2 - 0.2), out = 0.6, stair = -side * (width / 2 - width * 0.17);
    wall.push(block(w, top - GROUND + 0.3, out, x, GROUND, out / 2));
    slab(w + 0.12, 0.16, out + 0.1, x, GROUND - 0.1, out / 2 + 0.03, trim);
    slab(w + 0.12, 0.14, out + 0.1, x, top + 0.3, out / 2 + 0.03, trim);
    for (let f = 0; f < floors - 1; f++) {
      const y = first + f * FLOOR;
      pane(x, y, w * 0.8, 1.55, out);
      slab(w * 0.86, 0.12, 0.2, x, y - 0.2, out + 0.08, trim);
      if (rnd() < 0.6) cooler(x + (rnd() - 0.5) * w * 0.6, y - 0.84, out);
    }
    const tall = top - GROUND - 0.7;
    slab(1.35, tall + 0.3, 0.1, stair, GROUND + 0.25, 0.03, trim);
    const steps = (floors - 1) * 3, home = lamp();
    for (let i = 0; i < steps; i++) slab(1.0, tall / steps - 0.07, 0.05, stair, GROUND + 0.4 + (i * tall) / steps, 0.09, glass[i % 3], home);
  }

  // Ground floor
  if (shop !== undefined) {
    const n = Math.max(2, Math.round(width / 4)), each = width / n;
    slab(width, 0.72, 0.16, 0, GROUND - 0.86, 0.1, 0x3a3835);
    for (let i = 0; i <= n; i++) slab(0.34, GROUND - 0.8, 0.2, Math.max(-width / 2 + 0.17, Math.min(width / 2 - 0.17, i * each - width / 2)), 0, 0.08, trim);
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * each - width / 2, w = each - 0.44, shut = (style + i) % 5 === 3;
      if (shut) {
        // Rolled-down shutter
        for (let k = 0; k < 9; k++) slab(w, 0.25, 0.06, x, k * 0.285, 0.03 + (k % 2) * 0.015, k % 2 ? 0x9fa3a2 : 0xaeb2b0);
      } else {
        slab(w, 0.4, 0.1, x, 0, 0.04, trim);
        slab(w, 2.1, 0.05, x, 0.42, 0.02, 0x7e958f, 1.25);
        for (const q of [-0.5, 0.12, 0.5]) slab(0.06, 2.2, 0.1, x + q * (w - 0.06), 0.4, 0.05, frame);
        // Goods in the window
        for (let k = 0; k < 5; k++) slab(w * 0.13, 0.35 + rnd() * 0.5, 0.04, x + (k / 4 - 0.5) * w * 0.8, 0.46, 0.05, [0xd9862f, 0xb63b34, 0xe6d9b0, 0x4d8f79, 0x8a4f7d][(k + style + i) % 5], 0.35);
        slab(w, 0.24, 0.12, x, 2.46, 0.05, steel);
        if ((style + i) % 3 === 0) put(at(new T.BoxGeometry(w, 0.05, 1.15).rotateX(0.34), x, 2.5, 0.6), [0xb5472f, 0x1f7f86, 0x3f7d46, 0xd9a02f][(style + i) % 4]);
      }
      boards.push(shopBoard(shop + i, Math.min(2.72, each - 0.2), x, GROUND - 0.5, 0.19));
    }
  } else {
    // Stone base with the front door, a steel garage door and the yellow gas pipe
    const x = side * width * 0.08, garage = -side * (width / 2 - 1.85), room = side * (width / 2 - 1.5);
    slab(width + 0.04, 1.05, 0.08, 0, 0, 0.02, trim);
    slab(1.5, 2.6, 0.1, x, 0, 0.03, trim);
    slab(1.16, 2.35, 0.06, x, 0.03, 0.07, doors[style % 5]);
    slab(0.05, 2.2, 0.03, x, 0.1, 0.11, steel);
    slab(1.9, 0.12, 0.75, x, 2.72, 0.35, trim);
    slab(0.3, 0.13, 0.2, x, 2.58, 0.3, 0xffe2a0, 2.2);
    slab(3.1, 2.55, 0.1, garage, 0, 0.03, steel);
    for (let i = 0; i < 6; i++) slab(0.43, 2.3, 0.05, garage + (i - 2.5) * 0.48, 0.08, 0.08 + (i % 2) * 0.015, doors[(style + 2) % 5]);
    if (width > 7) {
      pane(room, 1.35, 1.5, 1.25);
      for (let i = 0; i < 7; i++) slab(0.03, 1.35, 0.03, room + (i / 6 - 0.5) * 1.5, 1.3, 0.15, steel);
    }
    const pipe = garage + side * 1.75;
    slab(0.05, GROUND + 0.1, 0.05, pipe, 0.6, 0.12, gas);
    slab(Math.abs(room - pipe), 0.05, 0.05, (room + pipe) / 2, GROUND + 0.18, 0.12, gas);
    slab(0.34, 0.42, 0.2, pipe, 0.75, 0.14, 0xd9d6cc);
  }

  // Roof: stair head, evaporative cooler, water tank and dish
  const back = -depth * 0.45;
  wall.push(block(2.8, 2.3, 3.2, side * (width / 2 - 2), height - 0.1, back));
  slab(3.0, 0.12, 3.4, side * (width / 2 - 2), height + 2.2, back, trim);
  const cx = -side * width * 0.24;
  slab(1.05, 1.0, 1.05, cx, height + 0.35, -1.9, 0xd9d2bf);
  for (let i = 0; i < 4; i++) slab(1.09, 0.06, 1.09, cx, height + 0.5 + i * 0.2, -1.9, 0xa89f8b);
  for (const s of [-1, 1]) slab(0.07, 0.5, 1.0, cx + s * 0.45, height - 0.1, -1.9, steel);
  if (style % 4 !== 1) {
    const tank = side * width * 0.02, blue = style % 4 === 2;
    put(faceted(at(blue ? new T.CylinderGeometry(0.55, 0.6, 1.35, 10) : new T.CylinderGeometry(0.5, 0.5, 1.7, 10).rotateZ(Math.PI / 2), tank, height + (blue ? 0.95 : 1.05), -3.4)), blue ? 0x3f7fb5 : 0xb9bfc0);
    slab(1.2, 0.5, 0.8, tank, height - 0.1, -3.4, 0x8d8576);
  }
  if (style % 3) {
    const dish = -side * width * 0.4;
    slab(0.05, 0.8, 0.05, dish, height, -0.9, steel);
    put(faceted(at(new T.CylinderGeometry(0.5, 0.12, 0.16, 10).rotateX(1.0), dish, height + 0.95, -0.8)), 0xdcdcd6);
  }
  return { wall: wall.map((geo) => tint(geo, finish.wall)), brick: finish.brick, detail, boards };
}

/** Collects houses by material, so a whole row draws in a few calls. */
export class Row {
  readonly brick: T.BufferGeometry[] = [];
  readonly stone: T.BufferGeometry[] = [];
  readonly detail: T.BufferGeometry[] = [];
  readonly boards: T.BufferGeometry[] = [];
  add(options: House, x: number, z: number, turn: number) {
    const { wall, brick, detail, boards } = house(options), move = (geo: T.BufferGeometry) => at(geo, x, 0, z, turn);
    (brick ? this.brick : this.stone).push(...wall.map(move));
    this.detail.push(...detail.map(move));
    this.boards.push(...boards.map(move));
  }
}
