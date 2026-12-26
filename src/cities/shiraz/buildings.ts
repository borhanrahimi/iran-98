import * as T from "three";
import { block } from "../../environment/architecture";
import { at, random, tint } from "../../environment/kit";
import { faceted } from "../../environment/lowpoly";
import { glowing } from "../../environment/night";
import { hanging } from "../../environment/wind";
import type { Built } from "./houses";
import type { LotKind } from "./plan";

/** Everything between the houses of the wider city that is not one: villas behind garden walls, schools, small mosques and building sites. */
type Plot = { width: number; depth: number; floors: number; style: number };
export const special = (kind: LotKind): kind is keyof typeof BUILDERS => kind in BUILDERS;
/** Height of the plain box that stands in for one of them from far away. */
export const specialHeight = (kind: keyof typeof BUILDERS, floors: number) => ({ villa: 7.2, school: 7.4, mosque: 5.6, site: floors * 3.1 })[kind];

function kit(seed: number) {
  const rnd = random(seed * 53 + 11), wall: T.BufferGeometry[] = [], detail: T.BufferGeometry[] = [];
  const put = (geo: T.BufferGeometry, paint: number, glow = 0) => { detail.push(glowing(tint(geo, paint), glow)); };
  const slab = (w: number, h: number, d: number, x: number, y: number, z: number, paint: number, glow = 0) => put(block(w, h, d, x, y, z), paint, glow);
  const pick = <V>(list: V[]) => list[Math.floor(rnd() * list.length)];
  const window = (x: number, y: number, w: number, h: number, z: number, frame: number) => {
    slab(w + 0.14, h + 0.14, 0.08, x, y - 0.07, z + 0.02, frame);
    for (const s of [-1, 1]) slab(w / 2 - 0.05, h - 0.06, 0.05, x + (s * w) / 4, y + 0.03, z + 0.055, pick([0x4f6468, 0x5c757a, 0x465a62]), rnd() < 0.4 ? 0.8 : 0);
  };
  const leaves = (x: number, y: number, z: number, r: number, paint = pick([0x4f8a3a, 0x6fa33a, 0x3f7a34, 0x5d8f2f])) => put(faceted(at(new T.IcosahedronGeometry(r, 0).scale(1, 0.8 + rnd() * 0.5, 1), x, y, z, rnd() * 6)), paint);
  const done = (paint: number, brick: boolean): Built => ({ wall: wall.map((geo) => tint(geo, paint)), brick, detail, boards: [], wear: [], glazing: [], goods: [] });
  return { rnd, wall, put, slab, pick, window, leaves, done };
}

/** A garden wall with a gate, trees looking over it, and the house behind. */
function villa({ width, depth, style }: Plot) {
  const { rnd, wall, slab, pick, window, leaves, done } = kit(style), side = style % 2 ? 1 : -1, tall = 2.3 + rnd() * 0.5, trim = pick([0xf3efe4, 0xb98d62, 0x7f9a94, 0x8b5e3c, 0x4a4f52]), gate = side * width * 0.22, wide = 3.1;
  for (const [a, b] of [[-width / 2, gate - wide / 2], [gate + wide / 2, width / 2]]) if (b - a > 0.2) {
    wall.push(block(b - a, tall, 0.3, (a + b) / 2, 0, -0.15));
    slab(b - a + 0.06, 0.1, 0.44, (a + b) / 2, tall, -0.15, trim);
    slab(b - a, 0.5, 0.05, (a + b) / 2, 0, 0.02, trim);
    // Panels, railings or ivy: every owner did something else
    const n = Math.max(1, Math.round((b - a) / 1.7)), way = style % 4;
    for (let i = 0; i < n; i++) {
      const x = a + ((i + 0.5) * (b - a)) / n;
      if (way === 0) slab(0.24, tall, 0.12, x, 0, 0.03, trim);
      else if (way === 1) for (let k = 0; k < 4; k++) slab(0.9, 0.05, 0.05, x, tall * 0.4 + k * 0.28, 0.02, trim);
      else if (way === 2) { leaves(x, tall - 0.2, 0, 0.55); leaves(x + 0.6, tall - 0.6, 0.04, 0.36); }
      else slab(1.1, 0.9, 0.05, x, tall * 0.42, 0.01, 0x2f8f8a);
    }
  }
  const paint = pick([0x2f3a40, 0x6b3f26, 0x3f5f57, 0x7a7f82, 0x8a2f2f]);
  for (const s of [-1, 1]) { slab(0.4, tall + 0.5, 0.5, gate + s * (wide / 2 + 0.1), 0, -0.1, trim); slab(0.26, 0.26, 0.26, gate + s * (wide / 2 + 0.1), tall + 0.5, -0.1, 0xfff0c8, 2); }
  for (let i = 0; i < 8; i++) slab(wide / 8 - 0.03, tall, 0.07, gate + ((i + 0.5) / 8 - 0.5) * wide, 0.06, -0.12 + (i % 2) * 0.02, paint);
  // The garden
  slab(width, 0.04, depth * 0.5, 0, 0, -depth * 0.26, 0x7d9a4a);
  for (let i = 0, n = Math.round(width / 2.6); i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * width + (rnd() - 0.5), z = -1.2 - rnd() * 1.6, h = 2.6 + rnd() * 1.6;
    slab(0.16, h, 0.16, x, 0, z, 0x6b4a30);
    if (rnd() < 0.3) for (let k = 0; k < 4; k++) leaves(x, 1.4 + k * 1.3, z, 0.75 - k * 0.14, 0x3a5a2a);
    else for (let k = 0; k < 4; k++) leaves(x + (rnd() - 0.5) * 1.3, h + (rnd() - 0.3) * 0.9, z + (rnd() - 0.5) * 0.8, 0.62 + rnd() * 0.3, style % 5 === 0 ? pick([0xd99a2b, 0xc9782b, 0xe0b23a]) : undefined);
  }
  // The house: two boxes that slide past each other, with a wide terrace
  const front = -depth * 0.52, back = depth + front, w = width * 0.86, low = 3.1, up = width * (0.5 + rnd() * 0.2), ux = -side * (w - up) / 2;
  wall.push(block(w, low, back, 0, 0, front - back / 2), block(up, 3.2, back + 0.5, ux, low + 0.12, front - back / 2 + 0.25));
  slab(w + 0.5, 0.16, back + 1.1, 0, low, front - back / 2 + 0.4, trim);
  slab(up + 0.5, 0.18, back + 1, ux, low + 3.3, front - back / 2 + 0.3, trim);
  for (let i = 0, n = Math.round(w / 2.8); i < n; i++) window(((i + 0.5) / n - 0.5) * w, 0.4, 2, 2.3, front, trim);
  for (let i = 0, n = Math.max(1, Math.round(up / 2.7)); i < n; i++) window(ux + ((i + 0.5) / n - 0.5) * up, low + 0.7, 1.9, 1.9, front + 0.5, trim);
  for (let i = 0; i < 9; i++) slab(0.03, 0.85, 0.03, side * (w / 2 - (i / 8) * (w - up)), low + 0.16, front + 0.35, 0x34373a);
  if (style % 3 === 0) slab(1.7, 0.08, 1.1, ux, low + 3.9, front - 1.6, 0x25364f);
  return done(pick([0xf6f1e6, 0xe3cfae, 0xdcd8d0, 0xc98868, 0xf0dcb8, 0xbfc4c0]), style % 3 === 1);
}

/** A primary school: painted wall, a yard gate with the flag, and two rows of classrooms. */
function school({ width, depth, style }: Plot) {
  const { rnd, wall, put, slab, pick, window, done } = kit(style), tone = pick([0x2f7fb8, 0x3f9a62, 0xd9782b, 0x8a4f9a]), front = -depth * 0.42, back = depth + front;
  // Children painted the wall
  for (const [a, b] of [[-width / 2, -1.4], [1.4, width / 2]]) {
    wall.push(block(b - a, 2.1, 0.26, (a + b) / 2, 0, -0.13));
    slab(b - a, 0.1, 0.34, (a + b) / 2, 2.1, -0.13, tone);
    slab(b - a, 0.5, 0.03, (a + b) / 2, 0, 0.005, 0x6fa33a);
    for (let x = a + 0.7; x < b - 0.4; x += 0.95) {
      const what = rnd(), paint = pick([0xe2502f, 0xf0b429, 0x2f8fc4, 0xc4467f, 0x57b6b0, 0x7b4fa0]);
      if (what < 0.4) { slab(0.05, 0.6, 0.03, x, 0.4, 0.015, 0x3f7a34); for (let k = 0; k < 5; k++) put(at(new T.BoxGeometry(0.17, 0.17, 0.02), x + Math.cos(k * 1.257) * 0.17, 1.12 + Math.sin(k * 1.257) * 0.17, 0.02), paint); put(at(new T.BoxGeometry(0.13, 0.13, 0.03), x, 1.12, 0.025), 0xf6e27a); }
      else if (what < 0.7) { slab(0.34, 0.42, 0.02, x, 0.5, 0.015, paint); put(at(new T.CylinderGeometry(0.15, 0.15, 0.02, 9).rotateX(Math.PI / 2), x, 1.09, 0.02), 0xe0a87c); for (const s of [-1, 1]) slab(0.3, 0.07, 0.02, x + s * 0.3, 0.8 + rnd() * 0.1, 0.015, paint); }
      else if (what < 0.85) for (let k = 0; k < 4; k++) put(at(new T.TorusGeometry(0.42 - k * 0.07, 0.034, 3, 12, Math.PI), x, 0.75, 0.01), [0xd8432f, 0xf0b429, 0x3f9a62, 0x2f7fb8][k]);
    }
  }
  for (const s of [-1, 1]) slab(0.36, 2.9, 0.42, s * 1.5, 0, -0.1, tone);
  slab(3.4, 0.5, 0.3, 0, 2.7, -0.1, 0xf3efe4, 0.6);
  for (let i = 0; i < 14; i++) slab(0.05, 2.3, 0.05, (i / 13 - 0.5) * 2.6, 0.05, -0.1, 0x34373a);
  slab(width, 0.02, -front, 0, 0, front / 2, 0xa9a49b);
  // Flag on a mast
  slab(0.07, 6.6, 0.07, 2.5, 0, -1.2, 0xd6d8da);
  ([0x239f40, 0xffffff, 0xda0000] as const).forEach((paint, i) => { const cloth = at(new T.BoxGeometry(1.2, 0.27, 0.02, 3, 1, 1), 3.13, 6.35 - i * 0.27, -1.2); put(cloth, paint); });
  wall.push(block(width * 0.94, 6.6, back, 0, 0, front - back / 2));
  slab(width * 0.94 + 0.3, 0.2, back + 0.3, 0, 6.6, front - back / 2, tone);
  for (let f = 0; f < 2; f++) for (let i = 0, n = Math.round(width / 2.7); i < n; i++) if (f || Math.abs(((i + 0.5) / n - 0.5) * width) > 1.3) window(((i + 0.5) / n - 0.5) * width * 0.92, 0.9 + f * 3.2, 1.8, 1.6, front, tone);
  slab(2, 2.5, 0.1, 0, 0, front + 0.02, tone);
  return done(pick([0xf4e6c4, 0xf6f1e6, 0xe9d2b0]), style % 2 === 0);
}

/** A neighbourhood mosque: tiled porch, turquoise dome and a minaret. */
function mosque({ width, depth, style }: Plot) {
  const { wall, put, slab, pick, done } = kit(style), tile = pick([0x2aa3a6, 0x2f6fb0, 0x1f8a94]), light = 0xf0dcb0, side = style % 2 ? 1 : -1, high = 4.6, porch = 6.4, w = 4.4;
  wall.push(block(width, high, depth, 0, 0, -depth / 2 - 0.2));
  slab(width + 0.1, 0.3, 0.3, 0, high - 0.4, -0.12, tile);
  slab(width + 0.2, 0.14, depth + 0.2, 0, high, -depth / 2 - 0.2, light);
  // Porch: a tiled frame round a dark arch
  slab(w, porch, 0.5, 0, 0, 0, tile);
  slab(w - 0.4, porch - 0.4, 0.06, 0, 0.1, 0.26, light);
  slab(w - 0.8, porch - 1.4, 0.06, 0, 0.1, 0.29, tile);
  for (let i = 0; i < 9; i++) put(at(new T.BoxGeometry(0.24, 0.24, 0.03).rotateZ(Math.PI / 4), (i / 8 - 0.5) * (w - 1), porch - 0.75, 0.31), i % 2 ? 0xf6e7b8 : 0x1b3f7a);
  slab(2.3, 3.2, 0.06, 0, 0.1, 0.32, 0x4a2f22);
  put(at(new T.CylinderGeometry(1.15, 1.15, 0.06, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(-Math.PI / 2), 0, 3.3, 0.32), 0x4a2f22);
  for (const s of [-1, 1]) slab(0.95, 2.7, 0.05, s * 0.5, 0.1, 0.36, 0x7d4a2b);
  // Arched windows to both sides
  for (let i = 0, n = Math.floor((width - w) / 2 / 1.9); i < n; i++) for (const s of [-1, 1]) {
    const x = s * (w / 2 + 1 + i * 1.9);
    slab(1.1, 1.9, 0.06, x, 1.1, -0.17, light);
    slab(0.86, 1.7, 0.06, x, 1.2, -0.14, pick([0xc0452f, 0x2f7fb8, 0xe0a82c, 0x3f9a62]), 0.9);
    put(at(new T.CylinderGeometry(0.43, 0.43, 0.06, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(-Math.PI / 2), x, 2.9, -0.14), tile);
  }
  const r = Math.min(2.6, depth * 0.36), points = [[1, 0], [1.08, 0.3], [1.02, 0.7], [0.78, 1.1], [0.42, 1.4], [0.02, 1.62]].map(([a, b]) => new T.Vector2(a * r, b * r));
  put(at(new T.CylinderGeometry(r, r, 1, 16), 0, high + 0.6, -depth / 2), light);
  put(at(new T.LatheGeometry(points, 16), 0, high + 1.05, -depth / 2), tile);
  put(at(new T.CylinderGeometry(0.03, 0.05, 0.9, 5), 0, high + 1.4 + r * 1.6, -depth / 2), 0xe0b84a);
  const mx = side * (width / 2 - 0.9);
  put(at(new T.CylinderGeometry(0.6, 0.7, 10, 10), mx, 5, -1), light);
  for (let i = 0; i < 4; i++) put(at(new T.CylinderGeometry(0.67, 0.69, 0.4, 10), mx, 3.4 + i * 1.9, -1), tile);
  put(at(new T.CylinderGeometry(1.05, 0.7, 0.5, 10), mx, 10.1, -1), tile);
  put(at(new T.CylinderGeometry(0.44, 0.5, 1.8, 8), mx, 11.2, -1), light, 0.5);
  put(at(new T.SphereGeometry(0.62, 10, 7).scale(1, 1.3, 1), mx, 12.4, -1), tile);
  return done(pick([0xe8cf9f, 0xf0dcb8, 0xdcb98a]), true);
}

/** A house that is still being built: a concrete frame, brick infill as far as the money went, and a painted fence. */
function site({ width, depth, floors, style }: Plot) {
  const { rnd, wall, put, slab, pick, done } = kit(style), columns = Math.max(2, Math.round(width / 3.6)), concrete = 0xb4afa6;
  for (let i = 0; i < 9; i++) slab(width / 9 - 0.03, 2, 0.05, ((i + 0.5) / 9 - 0.5) * width, 0, 0, i % 2 ? 0x2f7fb8 : 0xe9e4da);
  slab(width, 0.08, 0.08, 0, 2, 0, 0x34373a);
  const front = -0.9, deep = depth + front;
  for (let f = 0; f <= floors - 1; f++) {
    const y = f * 3.1;
    slab(width - 0.4, 0.24, deep, 0, y + 2.86, front - deep / 2, concrete);
    for (let i = 0; i <= columns; i++) for (const z of [front - 0.2, front - deep + 0.2]) slab(0.32, 2.86, 0.32, (i / columns - 0.5) * (width - 0.8), y, z, 0xa8a39a);
    for (let i = 0; i < columns; i++) {
      const x = ((i + 0.5) / columns - 0.5) * (width - 0.8), w = (width - 0.8) / columns - 0.32;
      wall.push(block(w, 2.86, 0.2, x, y, front - deep + 0.2));
      const up = f < floors - 2 ? rnd() : 0;
      if (up > 0.35) wall.push(block(w, 2.86 * Math.min(1, up + 0.1), 0.2, x, y, front - 0.2));
      else if (rnd() < 0.5) slab(0.07, 2.86, 0.07, x + (rnd() - 0.5) * w * 0.6, y, front - 1, 0x9a6b3c);
    }
  }
  const top = floors * 3.1;
  // Bare steel waits for another floor
  for (let i = 0; i <= columns; i++) for (const s of [-0.1, 0.1]) slab(0.025, 0.9, 0.025, (i / columns - 0.5) * (width - 0.8) + s, top - 0.1, front - 0.2, 0x7a4a34);
  const x = (style % 2 ? 1 : -1) * width * 0.3;
  slab(0.1, 1.9, 0.1, x, top, front - 0.4, 0xe0a81c);
  slab(0.1, 0.1, 1.9, x, top + 1.8, front + 0.4, 0xe0a81c);
  put(at(new T.CylinderGeometry(0.02, 0.02, top - 1), x, top / 2 + 1.3, front + 1.3), 0x34373a);
  put(at(new T.CylinderGeometry(0.24, 0.18, 0.4, 8), x, 2.1 + rnd() * 3, front + 1.3), 0x2b2d33);
  const green = pick([0x3f8f5a, 0x2f6fb0]), net = hanging(glowing(tint(at(new T.BoxGeometry(width * 0.4, 2.6, 0.02, 3, 3, 1), -x * 0.7, top - 1.8, front + 0.05), green), 0), top - 0.5);
  put(at(new T.BoxGeometry(width * 0.4 + 0.1, 0.05, 0.05), -x * 0.7, top - 0.5, front + 0.05), 0x34373a);
  const built = done(pick([0xc9774b, 0xb9684a, 0xd08a5e]), true);
  built.detail.push(net);
  return built;
}

const BUILDERS = { villa, school, mosque, site };
export const buildSpecial = (kind: keyof typeof BUILDERS, plot: Plot) => BUILDERS[kind](plot);

export type Extra = "bench" | "planter" | "bin" | "cabinet" | "kiosk" | "bikes" | "stop";
/** Things on the pavement. They face +Z, away from the houses. */
export function buildExtra(what: Extra, style: number) {
  const { slab, put, pick, leaves, rnd, done } = kit(style + 9000);
  if (what === "bench") {
    const paint = pick([0x8a5a35, 0x2f6f57, 0x7a2f2f, 0x3f5f8a]);
    for (let i = 0; i < 4; i++) slab(1.7, 0.04, 0.1, 0, 0.42, -0.17 + i * 0.115, paint);
    for (let i = 0; i < 2; i++) slab(1.7, 0.1, 0.04, 0, 0.6 + i * 0.16, -0.24, paint);
    for (const s of [-0.7, 0.7]) { slab(0.06, 0.42, 0.42, s, 0, 0, 0x2c3138); slab(0.05, 0.45, 0.05, s, 0.42, -0.25, 0x2c3138); }
  } else if (what === "planter") {
    slab(1.3, 0.46, 0.6, 0, 0, 0, pick([0xd9d2c0, 0xb4623c, 0x8a8f90, 0x3f6f6a]));
    for (let i = 0; i < 6; i++) leaves(-0.5 + i * 0.2, 0.62 + rnd() * 0.12, (rnd() - 0.5) * 0.3, 0.2 + rnd() * 0.1, i % 2 ? pick([0xc8467a, 0xe2752b, 0xf0c22d, 0x8a4f9a]) : undefined);
  } else if (what === "bin") {
    const paint = pick([0x2f7a4a, 0x2f5f9a, 0xe0a81c]);
    put(at(new T.CylinderGeometry(0.25, 0.2, 0.6, 9), 0, 0.5, 0), paint);
    put(at(new T.CylinderGeometry(0.28, 0.28, 0.06, 9), 0, 0.82, 0), 0x34373a);
    slab(0.06, 0.3, 0.06, 0, 0, 0, 0x34373a);
  } else if (what === "cabinet") {
    slab(0.85, 1.25, 0.42, 0, 0.08, 0, pick([0xb9bfc0, 0x9fae9a, 0xcfc9b8]));
    slab(0.03, 1.1, 0.02, 0, 0.14, 0.215, 0x6b7072);
    slab(0.18, 0.16, 0.02, 0.22, 0.85, 0.215, 0xf0c22d);
  } else if (what === "stop") {
    // Bus shelter: glass behind, a bench, a poster at one end and a sign on the roof
    const steel = 0x3a4147, accent = pick([0x1f6fae, 0x2f8a5a, 0xd0782a]);
    for (const x of [-1.55, 1.55]) for (const z of [-0.48, 0.4]) slab(0.07, 2.4, 0.07, x, 0, z, steel);
    slab(3.4, 0.09, 1.3, 0, 2.4, 0, 0xdfe3e4);
    slab(3.42, 0.2, 0.05, 0, 2.36, 0.64, accent);
    for (const x of [-0.78, 0.78]) slab(1.46, 1.55, 0.025, x, 0.5, -0.48, 0x9fbcc4);
    for (const y of [0.46, 2.06]) slab(3.1, 0.05, 0.05, 0, y, -0.48, steel);
    slab(1.9, 0.06, 0.4, -0.45, 0.45, -0.2, 0x9a6b3c);
    for (const x of [-1.25, 0.35]) slab(0.06, 0.45, 0.32, x, 0, -0.2, steel);
    slab(0.09, 1.65, 0.86, 1.55, 0.4, -0.04, steel);
    slab(0.1, 1.45, 0.72, 1.55, 0.5, -0.04, pick([0xf0b429, 0xc4467f, 0x2f8fc4, 0xe2752b]), 0.7);
    slab(0.11, 0.3, 0.5, 1.55, 1.35, -0.04, 0xfaf6ea, 0.7);
    // The bus on its sign
    slab(0.62, 0.4, 0.04, -1.2, 2.5, 0.5, 0x1553a5, 0.5);
    slab(0.42, 0.2, 0.05, -1.2, 2.6, 0.5, 0xffffff, 0.5);
    for (const x of [-1.33, -1.07]) slab(0.09, 0.06, 0.05, x, 2.55, 0.5, 0xffffff, 0.5);
  } else if (what === "bikes") {
    for (let i = 0; i < 2; i++) {
      const x = -0.5 + i * 0.95, paint = pick([0xb3282d, 0x1f3f8c, 0x2b2d33, 0x2f8f5a]);
      for (const z of [-0.55, 0.55]) put(at(new T.TorusGeometry(0.27, 0.05, 5, 12).rotateY(Math.PI / 2), x, 0.32, z), 0x1d1f22);
      slab(0.16, 0.2, 0.75, x, 0.4, 0, 0x5b5f63);
      put(faceted(at(new T.BoxGeometry(0.24, 0.24, 0.5), x, 0.78, 0.14)), paint);
      slab(0.22, 0.1, 0.55, x, 0.74, -0.36, 0x26272b);
      slab(0.56, 0.05, 0.05, x, 0.98, 0.42, 0x34373a);
      slab(0.13, 0.13, 0.08, x, 0.82, 0.52, 0xf6eecb, 0.4);
    }
  } else {
    // Newspapers and cold drinks
    const paint = pick([0x2f7fb8, 0x3f8f5a, 0xb3402f, 0xd9a02f]);
    slab(1.9, 2.3, 1.0, 0, 0, 0, paint);
    slab(1.5, 1.0, 0.04, 0, 1.05, 0.5, 0x2b2320, 0.9);
    slab(2.2, 0.1, 1.6, 0, 2.3, 0.18, 0xf1eee6);
    slab(1.8, 0.06, 0.34, 0, 0.98, 0.62, 0xd9d2c0);
    for (let i = 0; i < 14; i++) slab(0.2, 0.28, 0.02, -0.75 + (i % 7) * 0.25, 0.3 + Math.floor(i / 7) * 0.32, 0.515, pick([0xf1eee6, 0xd8432f, 0x2f7fb8, 0xf0b429, 0xc4467f, 0xe9e4da]));
  }
  return done(0xffffff, false).detail;
}
