import * as T from "three";
import { block } from "../../environment/architecture";
import { at, merge, random, solid, tint, worldUV } from "../../environment/kit";
import { faceted } from "../../environment/lowpoly";
import type { StreetMaterials } from "./neighborhood";
import { glowing } from "../../environment/night";
import { contactShade, contactStrip } from "../../environment/ground";
import { CEILING, isGlazed, RECESS, stock } from "../../environment/goods";
import { shopBoard, shopsAcross, tradeOf } from "./signs";
import { onWall } from "../../environment/wear";
import { hanging } from "../../environment/wind";

export type House = {
  width: number; depth: number; floors: number;
  /** Chooses the finish, the windows and everything on the roof. */
  style: number;
  /** Number of the first shop board, for houses with shops on the ground floor. */
  shop?: number;
  /** An old brick house with a long wooden balcony under tiled eaves. */
  old?: boolean;
  /** Flats of the last ten years: stone and glass, or a screen of brick. */
  modern?: boolean;
};
export interface Built { wall: T.BufferGeometry[]; brick: boolean; detail: T.BufferGeometry[]; boards: T.BufferGeometry[]; wear: T.BufferGeometry[]; glazing: T.BufferGeometry[]; goods: T.BufferGeometry[] }
const GROUND = 3.5, FLOOR = 3.1, PARAPET = 0.8;
export const houseHeight = (floors: number) => GROUND + (floors - 1) * FLOOR + PARAPET;

/** The yellow brick and pale stone of Shiraz: wall colour over the texture, and the trim. */
const finishes = [
  { brick: true, wall: 0xfffaf0, trim: 0xefe6d6 }, { brick: false, wall: 0xf6ead6, trim: 0xc9b392 }, { brick: true, wall: 0xf4dcc0, trim: 0xf0e6d2 },
  { brick: false, wall: 0xdcd6cc, trim: 0xb98d62 }, { brick: true, wall: 0xffeed0, trim: 0xb7aa98 }, { brick: false, wall: 0xf3dfbe, trim: 0x9c6f4a },
  { brick: true, wall: 0xd99a74, trim: 0xf2e8d8 }, { brick: false, wall: 0xc9cfcb, trim: 0x6f7a78 }, { brick: true, wall: 0xe8c79a, trim: 0x8b5e3c },
  { brick: false, wall: 0xfdf8ec, trim: 0x7f9a94 }, { brick: true, wall: 0xc98868, trim: 0xd9cbb4 }, { brick: false, wall: 0xe5c7a4, trim: 0xf4ead9 },
  { brick: true, wall: 0xf8e6b8, trim: 0x6b5a4a }, { brick: false, wall: 0xd8c3ae, trim: 0x5f4a3d },
];
/** Colour of the walls of a house that is not an old one. */
const recent = [{ brick: false, wall: 0xfbf8f1, trim: 0x4a4f52 }, { brick: true, wall: 0xb9684a, trim: 0xe9e4da }, { brick: false, wall: 0xc4c6c4, trim: 0x8b5e3c }, { brick: true, wall: 0x8f8a84, trim: 0xf1eee6 }, { brick: false, wall: 0xe6d6bd, trim: 0x34373a }, { brick: false, wall: 0x8c9aa0, trim: 0xf1eee6 }, { brick: true, wall: 0xf4ead6, trim: 0x6b4a34 }];
export const houseTone = (style: number, modern = false) => (modern ? recent[style % 7] : finishes[(style * 5) % 14]).wall;
const frames = [0x2c2e31, 0x4a3426, 0x3a3c3e, 0xd9d5cb, 0x2f3b38], doors = [0x5b4334, 0x4c6b62, 0x8a8f90, 0x7a3b2e, 0x4a5d78, 0x2f5a78, 0x9a6b3c, 0x3d4a3a, 0x6b2f3a];
/** Tiles of the glazed panels, and curtains seen through the windows. */
const tiles = [0x1f8a94, 0x2a5fa8, 0x3f9a7a, 0xc98a2e, 0x8a3b4a], curtains = [0xf3ecdc, 0xe3d3b4, 0xc98f7a, 0x9fb3ae, 0xd8c7d6, 0xb7a27e, 0x8f4f4a, 0xf0dfa8];
const cloths = [0xe9e4da, 0x4d8fa8, 0xb84a34, 0xf0d9a0, 0x6d5a8c, 0x7fae8d, 0x2f3f5c, 0xd9798a];
const glass = [0x4f6468, 0x5c757a, 0x465a62], steel = 0x23262a, gas = 0xe3ab23;

/** Flat-roofed Shirazi apartment house. The facade lies on z = 0 facing +Z, centred on x = 0. */
export function house({ width, depth, floors, style, shop, old, modern }: House): Built {
  const rnd = random(style * 97 + 5), finish = old ? [{ brick: true, wall: 0xe2b088, trim: 0xcdb391 }, { brick: false, wall: 0xf0dcb8, trim: 0xb98d62 }, { brick: true, wall: 0xcf9470, trim: 0xe3d0b0 }][style % 3] : modern ? recent[style % 7] : finishes[(style * 5) % 14], { trim } = finish, frame = frames[(style + Math.floor(style / 5)) % 5];
  const pick = <T>(list: T[]) => list[Math.floor(rnd() * list.length)];
  const height = houseHeight(floors), top = height - PARAPET, side = style % 2 ? 1 : -1, kind = old ? 3 : modern ? 6 + (Math.floor(style / 7) % 2) : [0, 1, 4, 2, 5][style % 5];
  // Behind the shop fronts the ground floor stands back, which leaves room for the goods
  const wall = shop === undefined ? [block(width, height, depth, 0, 0, -depth / 2)]
    : [block(width, height - CEILING, depth, 0, CEILING, -depth / 2), block(width, CEILING, depth - RECESS, 0, 0, -(depth + RECESS) / 2)];
  const detail: T.BufferGeometry[] = [], boards: T.BufferGeometry[] = [], wear: T.BufferGeometry[] = [], glazing: T.BufferGeometry[] = [], goods: T.BufferGeometry[] = [];
  /** `glow` is how brightly it shines at night. */
  const put = (geo: T.BufferGeometry, paint: number, glow = 0) => detail.push(glowing(tint(geo, paint), glow));
  const slab = (w: number, h: number, d: number, x: number, y: number, z: number, paint: number, glow = 0) => put(block(w, h, d, x, y, z), paint, glow);
  /** Cloth that hangs from `top` and moves in the wind. */
  const hang = (w: number, drop: number, x: number, top: number, z: number, paint: number) => detail.push(hanging(glowing(tint(at(new T.BoxGeometry(w, drop, 0.02, 1, 2, 1), x, top - drop / 2, z), paint), 0), top));
  const lamp = () => (rnd() < 0.42 ? 0.7 + rnd() * 0.5 : 0);
  /** Window with aluminium mullions on a wall that stands `out` from the facade. */
  const pane = (x: number, y: number, w: number, h: number, out = 0, panes = Math.max(2, Math.round(w / 0.95))) => {
    slab(w + 0.12, h + 0.12, 0.08, x, y - 0.06, 0.02 + out, frame);
    const home = lamp(), each = w / panes;
    for (let i = 0; i < panes; i++) slab(each - 0.07, h - 0.06, 0.05, x + (i + 0.5) * each - w / 2, y + 0.03, 0.055 + out, glass[(i + style) % 3], home);
    // Curtains drawn to one side or both, a net over the whole window, or a half-lowered blind
    const way = rnd(), cloth = pick(curtains), z = 0.068 + out;
    if (way < 0.55) for (const s of [-1, 1]) {
      if (way < 0.2 && s > 0) continue;
      const wide = w * (0.16 + rnd() * 0.2), folds = Math.max(2, Math.round(wide / 0.16));
      for (let i = 0; i < folds; i++) slab(wide / folds, h - 0.1, 0.03, x + s * (w / 2 - 0.05 - ((i + 0.5) * wide) / folds), y + 0.05, z + (i % 2) * 0.006, i % 2 ? cloth : new T.Color(cloth).multiplyScalar(0.84).getHex(), home * 0.55);
    } else if (way < 0.72) {
      const drop = h * (0.3 + rnd() * 0.45), slats = Math.max(3, Math.round(drop / 0.12));
      for (let i = 0; i < slats; i++) slab(w - 0.1, drop / slats - 0.015, 0.03, x, y + h - 0.04 - ((i + 1) * drop) / slats, z, cloth, home * 0.5);
    }
  };
  /** What people keep on a balcony, `w` wide, whose rail stands `out` from the wall. */
  const keep = (x: number, y: number, w: number, out: number) => {
    const spots = [-0.36, -0.12, 0.14, 0.37].map((q) => x + q * w), z = out - 0.38;
    for (const spot of spots) {
      const what = rnd();
      if (what < 0.26) {
        put(faceted(at(new T.CylinderGeometry(0.15, 0.1, 0.24, 7), spot, y + 0.3, z)), pick([0xb4623c, 0x8f4a30, 0xe2dccb]));
        put(faceted(at(new T.IcosahedronGeometry(0.24, 0).scale(1, 1.2 + rnd() * 0.8, 1), spot, y + 0.72, z)), pick([0x4f8a3a, 0x6fa33a, 0x3f7a34, 0xc8467a]));
      } else if (what < 0.38) {
        // Folding chair
        slab(0.4, 0.05, 0.38, spot, y + 0.5, z, 0x3f7a8a);
        slab(0.4, 0.42, 0.04, spot, y + 0.56, z - 0.18, 0x3f7a8a);
        for (const s of [-1, 1]) slab(0.04, 0.34, 0.34, spot + s * 0.17, y + 0.16, z, steel);
      } else if (what < 0.5) slab(0.46, 0.4 + rnd() * 0.3, 0.36, spot, y + 0.16, z, pick([0xb98a55, 0x9a7a5a, 0x3f6f9a, 0xd9d2c0]));
      else if (what < 0.62) {
        // A rug aired over the rail
        const paint = pick([0x8f2f33, 0x2f3f6b, 0x7a4a2c]);
        slab(0.72, 0.84, 0.03, spot, y + 0.24, out + 0.03, paint);
        slab(0.5, 0.6, 0.02, spot, y + 0.36, out + 0.05, 0xe0c48a);
        slab(0.26, 0.32, 0.02, spot, y + 0.5, out + 0.06, paint);
      }
    }
    if (rnd() < 0.5) {
      slab(w * 0.8, 0.015, 0.015, x, y + 2.05, z, steel);
      for (let i = 0, n = Math.floor(w * 1.5); i < n; i++) if (rnd() < 0.8) { const drop = 0.4 + rnd() * 0.45; hang(0.3 + rnd() * 0.12, drop, x + ((i + 0.5) / n - 0.5) * w * 0.76, y + 2.05, z, pick(cloths)); }
    }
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
      keep(x, y, w - 0.3, 1.02);
    }
    slab(w + 0.1, 0.16, 1.2, x, top - 0.2, 0.58, trim);
  } else if (kind === 4) {
    // Tall fins between the windows, with glazed tiles under each sill
    const n = Math.max(3, Math.round(width / 2.5)), each = (width - 0.5) / n, panel = tiles[Math.floor(style / 5) % 5], tall = top - GROUND;
    for (let i = 0; i <= n; i++) slab(0.2, tall + 0.35, 0.34, (i - n / 2) * each, GROUND, 0.17, trim);
    for (let f = 0; f < floors - 1; f++) for (let i = 0; i < n; i++) {
      const x = (i + 0.5 - n / 2) * each, y = first + f * FLOOR, w = each - 0.5;
      pane(x, y + 0.1, w, 1.6, 0, 2);
      slab(w + 0.1, 0.62, 0.05, x, y - 0.66, 0.03, panel);
      // Diamonds in the glaze
      for (let k = 0, count = Math.floor(w / 0.42); k < count; k++) put(at(new T.BoxGeometry(0.2, 0.2, 0.02).rotateZ(Math.PI / 4), x + (k - (count - 1) / 2) * 0.42, y - 0.35, 0.062), k % 2 ? 0xf4e7c4 : 0x1b3f63);
      slab(w + 0.14, 0.07, 0.2, x, y, 0.09, trim);
      if (rnd() < 0.3) cooler(x, y - 0.64, 0.04);
    }
    slab(width, 0.3, 0.42, 0, top + 0.2, 0.2, trim);
  } else if (kind === 5) {
    // Arched windows with raised brick surrounds, some behind shallow iron balconies
    const n = Math.max(2, Math.round(width / 2.9)), each = width / n, paint = new T.Color(finish.wall).multiplyScalar(0.8).getHex();
    for (let f = 0; f < floors - 1; f++) {
      const y = GROUND + f * FLOOR;
      slab(width + 0.04, 0.1, 0.12, 0, y + FLOOR - 0.12, 0.05, trim);
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5 - n / 2) * each, r = Math.min(0.68, each / 2 - 0.4), full = (i + f + style) % 2 === 0, sill = full ? 0.2 : 0.85, spring = 1.85;
        const half = (radius: number, deep: number, z: number) => at(new T.CylinderGeometry(radius, radius, deep, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(-Math.PI / 2), x, y + spring, z);
        put(faceted(half(r + 0.2, 0.1, 0.03)), paint);
        slab(0.2, spring - sill, 0.1, x - r - 0.1, y + sill, 0.03, paint);
        slab(0.2, spring - sill, 0.1, x + r + 0.1, y + sill, 0.03, paint);
        put(faceted(half(r, 0.06, 0.066)), glass[(i + f) % 3], lamp());
        for (const a of [-0.7, 0, 0.7]) put(at(at(new T.BoxGeometry(0.04, r, 0.03), 0, r / 2, 0).rotateZ(a), x, y + spring, 0.105), frame);
        slab(r * 2, 0.07, 0.07, x, y + spring - 0.03, 0.09, frame);
        pane(x, y + sill, r * 2 - 0.12, spring - sill - 0.04, 0.02, 2);
        slab(0.2, 0.3, 0.16, x, y + spring + r + 0.02, 0.06, trim);
        if (full) {
          slab(r * 2 + 0.7, 0.12, 0.62, x, y + 0.04, 0.31, trim);
          for (let k = 0; k <= 10; k++) slab(0.025, 0.8, 0.025, x + (k / 10 - 0.5) * (r * 2 + 0.6), y + 0.16, 0.58, steel);
          for (const s of [-1, 1]) slab(0.03, 0.8, 0.5, x + s * (r + 0.3), y + 0.16, 0.33, steel);
          slab(r * 2 + 0.64, 0.05, 0.06, x, y + 0.96, 0.58, steel);
          if (rnd() < 0.6) keep(x, y, r * 2 + 0.3, 0.58);
        } else {
          slab(r * 2 + 0.5, 0.1, 0.22, x, y + sill - 0.1, 0.09, trim);
          if (rnd() < 0.4) cooler(x, y + 0.12);
        }
      }
    }
  } else if (kind === 6) {
    // Tall panes from floor to ceiling that change sides on every floor, behind glass rails
    const timber = [0x9a6b3c, 0x34373a, 0x7a4a2c][style % 3];
    for (let f = 0; f < floors - 1; f++) {
      const y = GROUND + f * FLOOR, way = f % 2 ? 1 : -1, w = width * (0.5 + 0.08 * (style % 3)), x = way * (width - w) * 0.42, rest = width - w - 0.9, deep = 1 + (style % 3) * 0.15;
      slab(width, 0.2, 0.3, 0, y - 0.1, 0.13, trim);
      pane(x, y + 0.24, w, 2.4, 0, Math.round(w / 1.3));
      if ((f + style) % 3) {
        slab(w + 0.2, 0.16, deep, x, y + 0.02, deep / 2, trim);
        slab(w + 0.16, 0.9, 0.04, x, y + 0.2, deep - 0.05, 0x9fc0c4);
        slab(w + 0.2, 0.05, 0.08, x, y + 1.08, deep - 0.05, steel);
        keep(x, y, w - 0.4, deep);
      }
      // Slats of wood beside the glass
      if (rest > 0.8) for (let i = 0, n = Math.floor(rest / 0.24); i < n; i++) slab(0.1, 2.5, 0.09, -way * (width / 2 - 0.4 - i * 0.24), y + 0.24, 0.05, timber);
    }
    slab(width + 0.2, 0.5, 0.5, 0, top + 0.35, 0.16, trim);
    slab(0.5, top - GROUND + 0.7, 0.5, -side * (width / 2 - 0.25), GROUND, 0.16, trim);
  } else if (kind === 7) {
    // Deep loggias with plants between panels of openwork brick
    const n = Math.max(2, Math.round(width / 3.4)), each = width / n, paint = new T.Color(finish.wall).multiplyScalar(0.86).getHex();
    for (let f = 0; f < floors - 1; f++) for (let i = 0; i < n; i++) {
      const x = (i + 0.5 - n / 2) * each, y = GROUND + f * FLOOR, w = each - 0.3;
      slab(each, 0.16, 0.34, x, y - 0.06, 0.15, trim);
      if ((i + f + style) % 2) {
        pane(x, y + 0.3, w * 0.8, 2.2, -0.0);
        for (let r = 0; r < 9; r++) for (let k = r % 2; k < Math.floor(w / 0.24); k += 2) slab(0.2, 0.2, 0.1, x - w / 2 + 0.12 + k * 0.24, y + 0.2 + r * 0.29, 0.24, paint);
      } else {
        pane(x, y + 0.2, w, 2.35);
        slab(w + 0.1, 0.42, 0.3, x, y + 0.1, 0.3, trim);
        for (let k = 0; k < 5; k++) { const q = x + (k / 4 - 0.5) * w * 0.85; put(faceted(at(new T.IcosahedronGeometry(0.2 + rnd() * 0.12, 0), q, y + 0.62, 0.32)), pick([0x4f8a3a, 0x6fa33a, 0x3f7a34])); if (rnd() < 0.6) put(faceted(at(new T.ConeGeometry(0.12, 0.7, 5).rotateX(Math.PI), q, y + 0.18, 0.47)), pick([0x5d8f2f, 0x4f8a3a])); }
      }
    }
    slab(width + 0.1, 0.24, 0.42, 0, top + 0.3, 0.18, trim);
  } else if (kind === 3) {
    // Long wooden balcony on posts, tall shuttered windows and an apron of old roof tiles
    const out = 1.15, timber = [0x7d4a2b, 0x8a5533, 0x6b3f26], posts = Math.round(width / 2), shutter = [0x5d7f78, 0x7d4a2b, 0x4f6a86, 0x8a5a4a, 0x6f7f4a][style % 5];
    for (let f = 0; f < floors - 1; f++) {
      const y = GROUND + f * FLOOR;
      slab(width, 0.13, out, 0, y - 0.02, out / 2, timber[2]);
      slab(width + 0.06, 0.2, 0.08, 0, y - 0.09, out, timber[1]);
      for (let i = 0; i <= posts * 2; i++) slab(0.1, 0.14, out, (i / posts / 2 - 0.5) * (width - 0.12), y - 0.16, out / 2, timber[i % 3]);
      for (const h of [0.2, 0.92]) slab(width, 0.07, 0.06, 0, y + h, out - 0.05, timber[1]);
      for (let i = 0, n = Math.round(width / 0.19); i <= n; i++) if (rnd() > 0.05) slab(0.035, 0.7, 0.035, (i / n - 0.5) * (width - 0.1), y + 0.24, out - 0.05, timber[i % 3]);
      for (let i = 0; i <= posts; i++) {
        const x = (i / posts - 0.5) * (width - 0.14);
        slab(0.12, FLOOR - 0.28, 0.12, x, y + 0.1, out - 0.05, timber[i % 3]);
        for (const s of [-1, 1]) if (Math.abs(x + s * 0.2) < width / 2) put(at(new T.BoxGeometry(0.4, 0.07, 0.07).rotateZ(s * 0.8), x + s * 0.15, y + FLOOR - 0.4, out - 0.05), timber[1]);
      }
      slab(width, 0.14, 0.14, 0, y + FLOOR - 0.24, out - 0.05, timber[0]);
      const n = Math.round(width / 2.3);
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5) / n - 0.5) * width, open = rnd() < 0.6;
        slab(1.2, 2.35, 0.07, x, y + 0.12, 0.02, timber[1]);
        const home = lamp();
        for (const s of [-1, 1]) {
          if (open) {
            for (let k = 0; k < 3; k++) slab(0.46, 0.62, 0.05, x + s * 0.26, y + 0.3 + k * 0.68, 0.05, glass[(k + i) % 3], home);
            slab(0.5, 2.1, 0.05, x + s * 0.84, y + 0.24, 0.06, shutter);
          } else for (let k = 0; k < 8; k++) slab(0.5, 0.22, 0.05, x + s * 0.26, y + 0.26 + k * 0.26, 0.05 + (k % 2) * 0.012, shutter);
        }
      }
      // Washing on a line, pots on the rail and a big metal cooler at one end
      const from = -side * width * 0.1;
      slab(3.2, 0.015, 0.015, from + side * 1.4, y + 1.95, out - 0.3, steel);
      for (let i = 0; i < 6; i++) hang(0.34 + rnd() * 0.14, 0.5 + rnd() * 0.3, from + side * (0.15 + i * 0.5), y + 1.95, out - 0.3, pick(cloths));
      for (let i = 0; i < 4; i++) {
        const x = -side * (width * 0.5 - 0.6 - i * 0.55);
        put(faceted(at(new T.CylinderGeometry(0.13, 0.09, 0.2, 7), x, y + 1.09, out - 0.05)), 0xb4623c);
        put(faceted(at(new T.IcosahedronGeometry(0.19, 0), x, y + 1.32, out - 0.05)), [0x4f8a3a, 0x6fa33a, 0xc8467a, 0x3f7a34][i]);
      }
      const box = side * (width / 2 - 0.65);
      slab(0.9, 0.85, 0.7, box, y + 0.35, 0.55, 0xc9c4b2);
      for (let k = 0; k < 4; k++) slab(0.92, 0.05, 0.72, box, y + 0.48 + k * 0.18, 0.55, 0x99927f);
    }
    const slope = 0.42, reach = 2.0, tiles = Math.round(width / 0.23);
    put(at(new T.BoxGeometry(width + 0.3, 0.07, reach).rotateX(slope), 0, top + 0.14, out / 2 + 0.05), timber[2]);
    for (let i = 0; i < tiles; i++) {
      const long = reach - rnd() * 0.22, x = ((i + 0.5) / tiles - 0.5) * (width + 0.26);
      put(at(at(new T.BoxGeometry(0.18, 0.09, long), 0, 0, -(reach - long) / 2).rotateX(slope + (rnd() - 0.5) * 0.03), x, top + 0.2 + rnd() * 0.02, out / 2 + 0.05), [0xb0653f, 0x9c5636, 0xc07a4e, 0x8a4c33, 0xa86a48][Math.floor(rnd() * 5)]);
    }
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
    const n = shopsAcross(width), each = width / n;
    slab(width, 0.72, 0.16, 0, GROUND - 0.86, 0.1, 0x3a3835);
    for (let i = 0; i <= n; i++) slab(0.34, CEILING + 0.1, RECESS + 0.2, Math.max(-width / 2 + 0.17, Math.min(width / 2 - 0.17, i * each - width / 2)), 0, 0.09 - RECESS / 2, trim);
    slab(width - 0.1, 0.04, RECESS, 0, 0, -RECESS / 2, 0xb9ad9c);
    slab(width - 0.1, 0.05, RECESS, 0, CEILING - 0.02, -RECESS / 2, 0xe8e2d4, 0.5);
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * each - width / 2, w = each - 0.36, trade = tradeOf(shop + i), shut = (style + i) % 7 === 0;
      if (shut) {
        // Rolled-down shutter
        for (let k = 0; k < 9; k++) slab(w, 0.27, 0.06, x, k * 0.29, 0.03 + (k % 2) * 0.015, k % 2 ? 0x9fa3a2 : 0xaeb2b0);
        wear.push(onWall("plumber", 1.5, 1.5, x - w * 0.16, 0.7, 0.085), onWall("notes", 0.8, 0.8, x + w * 0.3, 1.1, 0.085));
      } else {
        slab(w, CEILING, 0.04, x, 0, 0.03 - RECESS, [0xe9dcc2, 0xdcd9cf, 0xe6cfae][(style + i) % 3], 0.75);
        slab(w * 0.7, 0.05, 0.12, x, CEILING - 0.08, -0.5, 0xfff6dc, 2.4);
        goods.push(...stock(trade, w - 0.04, rnd).map((geo) => at(geo, x, 0, 0)));
        if (isGlazed(trade)) {
          slab(w, 0.4, 0.1, x, 0, 0.04, trim);
          for (const q of [-0.5, 0.12, 0.5]) slab(0.06, CEILING - 0.4, 0.08, x + q * (w - 0.06), 0.4, 0.05, frame);
          slab(w, 0.07, 0.1, x, 0.4, 0.05, frame);
          glazing.push(at(new T.PlaneGeometry(w, CEILING - 0.45), x, (CEILING + 0.4) / 2, 0.04));
        }
        slab(w, 0.24, 0.12, x, 2.46, 0.05, steel);
        if (!old && (style + i) % 2 === 0) {
          // Striped awning
          const stripes = Math.round(w / 0.3), paint = [0xb5472f, 0x1f7f86, 0x3f7d46, 0xd9a02f, 0x2f4f8a, 0x7a2f4a, 0x5a5f63][(style * 2 + i) % 7];
          for (let k = 0; k < stripes; k++) {
            const q = x + ((k + 0.5) / stripes - 0.5) * w;
            put(at(new T.BoxGeometry(w / stripes, 0.04, 1.15).rotateX(0.34), q, 2.43, 0.62), k % 2 ? 0xf3ecdc : paint);
            hang(w / stripes, 0.16, q, 2.24, 1.15, k % 2 ? 0xf3ecdc : paint);
          }
        }
      }
      boards.push(shopBoard(shop + i, Math.min(2.72, each - 0.2), x, GROUND - 0.5, 0.19));
    }
  } else {
    // Stone base with the front door, a steel garage door and the yellow gas pipe
    const x = side * width * 0.08, garage = -side * (width / 2 - 1.85), room = side * (width / 2 - 1.5);
    slab(width + 0.04, 1.05, 0.08, 0, 0, 0.02, trim);
    slab(1.5, 2.6, 0.1, x, 0, 0.03, trim);
    const paint = doors[(style * 4) % 9], darker = new T.Color(paint).multiplyScalar(0.72).getHex();
    slab(1.16, 2.35, 0.06, x, 0.03, 0.07, paint);
    slab(0.03, 2.3, 0.03, x, 0.05, 0.095, darker);
    for (const s of [-1, 1]) {
      const leaf = x + s * 0.29;
      if (style % 4 === 0) {
        // Old timber leaves with studs, a ring and a knocker
        for (let k = 0; k < 4; k++) { slab(0.5, 0.05, 0.03, leaf, 0.3 + k * 0.55, 0.11, darker); for (const q of [-0.17, 0, 0.17]) slab(0.05, 0.05, 0.03, leaf + q, 0.3 + k * 0.55, 0.13, 0x2a2623); }
        put(at(new T.TorusGeometry(0.06, 0.016, 4, 8), x + s * 0.12, 1.22, 0.13), 0x2a2623);
      } else if (style % 4 === 1) {
        // Steel leaves with lit frosted glass behind a grille
        slab(0.42, 1.15, 0.03, leaf, 1.05, 0.1, 0xa9bfc0, 0.6);
        for (let k = 0; k < 5; k++) slab(0.42, 0.02, 0.03, leaf, 1.12 + k * 0.24, 0.12, darker);
        for (const q of [-0.1, 0.1]) slab(0.02, 1.15, 0.03, leaf + q, 1.05, 0.12, darker);
        slab(0.42, 0.7, 0.03, leaf, 0.2, 0.09, darker);
      } else if (style % 4 === 2) for (let k = 0; k < 6; k++) slab(0.42, 0.24, 0.03, leaf, 0.2 + k * 0.35, 0.1, k % 2 ? darker : 0xc9ae7a);
      else for (const [low, h] of [[0.18, 0.75], [1.05, 1.15]]) slab(0.4, h, 0.03, leaf, low, 0.1, darker);
    }
    slab(0.04, 0.16, 0.05, x + 0.1, 1.05, 0.13, 0xd9b45a);
    // Intercom, house number, step and letter slot
    slab(0.13, 0.22, 0.04, x + 0.95, 1.35, 0.09, 0xb9bcbc);
    slab(0.24, 0.16, 0.03, x - 0.95, 1.95, 0.09, 0x1d5aa8);
    slab(1.4, 0.1, 0.34, x, 0, 0.17, trim);
    slab(1.9, 0.12, 0.75, x, 2.72, 0.35, trim);
    slab(0.3, 0.13, 0.2, x, 2.58, 0.3, 0xffe2a0, 2.2);
    slab(3.1, 2.55, 0.1, garage, 0, 0.03, steel);
    for (let i = 0; i < 6; i++) slab(0.43, 2.3, 0.05, garage + (i - 2.5) * 0.48, 0.08, 0.08 + (i % 2) * 0.015, doors[(style * 4 + 2 + (style % 3)) % 9]);
    if (width > 7) {
      pane(room, 1.35, 1.5, 1.25);
      for (let i = 0; i < 7; i++) slab(0.03, 1.35, 0.03, room + (i / 6 - 0.5) * 1.5, 1.3, 0.15, steel);
    }
    const pipe = garage + side * 1.75;
    slab(0.05, GROUND + 0.1, 0.05, pipe, 0.6, 0.12, gas);
    slab(Math.abs(room - pipe), 0.05, 0.05, (room + pipe) / 2, GROUND + 0.18, 0.12, gas);
    slab(0.34, 0.42, 0.2, pipe, 0.75, 0.14, 0xd9d6cc);
  }

  // Weather and time: rain streaks under the cornice, damp at the foot, fallen plaster and paper
  const face = kind === 2 ? 0.612 : 0.012, mid = kind === 2 ? side * width * 0.18 : 0;
  if (!old) for (let i = 0; i < 2 + (style % 2); i++) wear.push(onWall("drips", 1.6 + rnd() * 1.6, 1.2 + rnd() * 1.4, mid + (rnd() - 0.5) * width * (kind === 2 ? 0.34 : 0.75), top + (kind === 2 ? 0.3 : 0.8) - 2.4, face));
  if (kind === 0 && style % 4 < 2) wear.push(onWall("crack", 1.0, 1.9, -side * width * 0.47, GROUND + 0.5, face));
  if (kind === 1 || old) wear.push(onWall("plaster", 1.3, 1.1, (rnd() - 0.5) * width * 0.5, top + (old ? 0.75 : -0.6), 0.012));
  if (shop === undefined) {
    const x = side * width * 0.08, garage = -side * (width / 2 - 1.85);
    for (let i = 0; i < 3; i++) wear.push(onWall("damp", width / 3, 1.0, (i - 1) * (width / 3), 0, 0.064));
    if (style % 2) wear.push(onWall("parking", 1.7, 1.7, garage, 0.55, 0.128));
    else wear.push(onWall("notes", 0.7, 0.7, garage + side * 0.6, 1.2, 0.128));
    wear.push(onWall((["concert", "rent", "plumber", "plaster"] as const)[style % 4], 0.85, 0.85, x + side * 1.35, 1.35, 0.014));
  }
  // Black cables sag along the front, with a loop where the next flat was added
  for (const [y, drop] of old ? [[GROUND - 0.18, 0.06], [GROUND - 0.12, 0.12]] : [[GROUND + 0.34, 0.1], [GROUND + 0.42, 0.2]]) {
    const n = 8, z = kind === 2 ? 0.66 : kind === 4 ? 0.37 : old ? 1.24 : kind === 1 ? 0.13 : 0.12;
    for (let i = 0; i < n; i++) {
      const level = (t: number) => y - drop * Math.sin(t * Math.PI * 2) ** 2, a = i / n, b = (i + 1) / n, rise = level(b) - level(a), run = width / n;
      put(at(new T.BoxGeometry(Math.hypot(run, rise) + 0.01, 0.022, 0.022).rotateZ(Math.atan2(rise, run)), ((a + b) / 2 - 0.5) * width, (level(a) + level(b)) / 2, z), 0x24262a);
    }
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
  // More of what gathers on roofs: aerials, a second tank, a washing line, pigeons' boxes and pots
  const aerial = side * width * (0.1 + rnd() * 0.3), mast = 1.6 + rnd() * 1.4;
  slab(0.04, mast, 0.04, aerial, height, -1.2, steel);
  for (let i = 0; i < 6; i++) slab(0.7 - i * 0.08, 0.02, 0.02, aerial, height + mast - 0.1 - i * 0.12, -1.2, 0x9a9fa0);
  if (rnd() < 0.5) {
    const x = -side * width * (0.05 + rnd() * 0.1), z = -depth * 0.62;
    put(faceted(at(new T.CylinderGeometry(0.62, 0.66, 1.5, 12), x, height + 0.9, z)), pick([0xe8e6df, 0x3a3f42, 0x5a86a8]));
    put(faceted(at(new T.CylinderGeometry(0.2, 0.6, 0.2, 12), x, height + 1.74, z)), 0xb9bfc0);
  }
  if (rnd() < 0.55) {
    const x = -side * width * 0.2, z = -1.1;
    for (const s of [-1, 1]) slab(0.05, 1.7, 0.05, x + s * 1.5, height, z, steel);
    slab(3, 0.015, 0.015, x, height + 1.62, z, steel);
    for (let i = 0; i < 7; i++) if (rnd() < 0.8) { const drop = 0.4 + rnd() * 0.6; hang(0.36, drop, x - 1.25 + i * 0.42, height + 1.62, z, pick(cloths)); }
  }
  if (rnd() < 0.4) for (let i = 0; i < 3; i++) slab(0.5, 0.45, 0.45, side * (width * 0.12 + i * 0.54), height + 0.1, -depth * 0.8, i % 2 ? 0x8a6a48 : 0x9c7a55);
  if (rnd() < 0.6) for (let i = 0; i < 5; i++) put(faceted(at(new T.IcosahedronGeometry(0.24 + rnd() * 0.1, 0), (i / 4 - 0.5) * width * 0.7, height + 0.32, -0.32)), pick([0x4f8a3a, 0x6fa33a, 0x3f7a34]));
  return { wall: wall.map((geo) => tint(geo, finish.wall)), brick: finish.brick, detail, boards, wear, glazing, goods };
}

/** Collects houses by material, so a whole row draws in a few calls. */
export class Row {
  readonly brick: T.BufferGeometry[] = [];
  readonly stone: T.BufferGeometry[] = [];
  readonly detail: T.BufferGeometry[] = [];
  readonly boards: T.BufferGeometry[] = [];
  readonly wear: T.BufferGeometry[] = [];
  readonly glazing: T.BufferGeometry[] = [];
  readonly goods: T.BufferGeometry[] = [];
  readonly feet: T.BufferGeometry[] = [];
  add(options: House, x: number, z: number, turn: number) { this.put(house(options), options, x, z, turn); }
  put({ wall, brick, detail, boards, wear, glazing, goods }: Built, options: Pick<House, "width" | "shop">, x: number, z: number, turn: number) {
    const move = (geo: T.BufferGeometry) => at(geo, x, 0, z, turn);
    (brick ? this.brick : this.stone).push(...wall.map(move));
    this.detail.push(...detail.map(move));
    this.boards.push(...boards.map(move));
    this.wear.push(...wear.map(move));
    this.glazing.push(...glazing.map(move));
    this.goods.push(...goods.map(move));
    this.feet.push(move(contactStrip(options.width, options.shop === undefined ? 0.9 : 1.3, 0, options.shop === undefined ? 0.02 : -0.15)));
  }
  /** Puts the finished row into the scene, one mesh for each material. */
  build(parent: T.Object3D, m: StreetMaterials, boards: T.Material) { for (const step of this.steps(parent, m, boards)) step(); }
  /** The same in small steps, one for each mesh, so that a street can be built without a pause. */
  steps(parent: T.Object3D, m: StreetMaterials, boards: T.Material) {
    const steps: (() => void)[] = [];
    if (this.brick.length) steps.push(() => solid(parent, worldUV(merge(this.brick), 2), m.brick));
    if (this.stone.length) steps.push(() => solid(parent, worldUV(merge(this.stone), 3), m.facade));
    if (this.detail.length) steps.push(() => solid(parent, merge(this.detail), m.homes));
    if (this.boards.length) steps.push(() => solid(parent, merge(this.boards), boards, false));
    // Too small to matter from the far end of the street
    const near = (list: T.BufferGeometry[], material: T.Material, reach: number) => { if (list.length) steps.push(() => { solid(parent, merge(list), material, false).userData.near = reach; }); };
    near(this.goods, m.homes, 42);
    near(this.wear, m.wear, 60);
    near(this.glazing, m.glazing, 30);
    near(this.feet, contactShade, 70);
    return steps;
  }
}
