import { arteryBlocks, stations, ways, type Station } from "./arteries";
import { afifBlocks } from "./afifabad";
import { bridgeAt, carry, offSite, placed, RIVER, riverAt, rounds, SITES } from "./geography";
import { houses, streets } from "./growth";
import { quarter } from "./neighborhood";
import { paths } from "./sites";
import type { XZ } from "./street";
import { vakilBlocks } from "./vakil";

// Where people walk in the streets that no hand has drawn: a line on each pavement, the middle of alleys without cars, and
// crossings over the main roads. Places built by hand bring their own paths, which are joined to these lines.

/** How far from the kerb people walk: clear of lamps and trees, on side streets and on main roads, and between the parapets of a bridge. */
const SIDE = 1.7, MAIN = 2.15, BRIDGE = 1.5;
/** Meters between two crossings of a main road, and of a side street, which people cross where they like. */
const APART = 55, QUIET = 24;

const clear = ([x, z]: XZ) => placed.every((s) => offSite(s, x, z) > 1.5) && (riverAt(x, z) > RIVER.half + RIVER.bank + 1 || !!bridgeAt(x, z)) && rounds.every((r) => Math.hypot(r.x - x, r.z - z) > r.r + 1);
interface Wall { x: number; z: number; width: number; depth: number; turn: number; room: number }
/** Houses, what stands around Hafezieh, the parapets of bridges and the walls in the middle of highways, with the room to leave beside them. */
const solid: Wall[] = [...houses.map(({ x, z, width, depth, turn }) => ({ x, z, width, depth, turn, room: 0.7 })), ...arteryBlocks.flatMap(({ x, z, width = 0, depth = 1, turn = 0 }) => (width && depth < 0.6 ? [{ x, z, width, depth, turn, room: depth > 0.4 ? 1 : 0.45 }] : [])), ...[...quarter.blocks, ...carry(SITES.vakil).blocks(vakilBlocks), ...carry(SITES.afifabad).blocks(afifBlocks)].map(({ x, z, radius = 0, width = 2 * radius, depth = 2 * radius, turn = 0 }) => ({ x, z, width, depth, turn, room: 0.45 }))];
const GRID = 16, near = new Map<number, Wall[]>(), square = (x: number, z: number) => Math.floor(x / GRID) * 65536 + Math.floor(z / GRID);
for (const house of solid) {
  const reach = Math.hypot(house.width, house.depth) / 2 + 1;
  for (let i = Math.floor((house.x - reach) / GRID); i <= Math.floor((house.x + reach) / GRID); i++) for (let k = Math.floor((house.z - reach) / GRID); k <= Math.floor((house.z + reach) / GRID); k++) { const key = i * 65536 + k, list = near.get(key); if (list) list.push(house); else near.set(key, [house]); }
}
/** Whether a stretch leads through the corner of a house or through a wall. */
function walled([ax, az]: XZ, [bx, bz]: XZ) {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.6);
  for (let i = 0; i <= n; i++) {
    const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n;
    for (const h of near.get(square(x, z)) ?? []) { const dx = x - h.x, dz = z - h.z, c = Math.cos(h.turn), s = Math.sin(h.turn); if (Math.abs(dx * c - dz * s) < h.width / 2 + h.room && Math.abs(dx * s + dz * c) < h.depth / 2 + h.room) return true; }
  }
  return false;
}
/** Drops points that a straight line passes within a hand's breadth anyway. */
function plain(line: XZ[], within = 0.2): XZ[] {
  if (line.length < 3) return line;
  const [ax, az] = line[0], [bx, bz] = line[line.length - 1], l = Math.hypot(bx - ax, bz - az) || 1;
  let worst = 0, at = 0;
  line.forEach(([x, z], i) => { const d = Math.abs((x - ax) * (bz - az) - (z - az) * (bx - ax)) / l; if (d > worst) { worst = d; at = i; } });
  return worst < within ? [line[0], line[line.length - 1]] : [...plain(line.slice(0, at + 1), within).slice(0, -1), ...plain(line.slice(at), within)];
}
/** One line beside a road, in as many pieces as there are gaps. */
function along(at: Station[], off: (p: Station) => number) {
  const pieces: XZ[][] = [[]];
  for (const p of at) {
    const by = off(p), spot: XZ = [p.x + p.rx * by, p.z + p.rz * by];
    const piece = pieces[pieces.length - 1], before = piece[piece.length - 1];
    if (clear(spot) && before && walled(before, spot)) pieces.push([spot]);
    else if (clear(spot)) piece.push(spot);
    else if (pieces[pieces.length - 1].length) pieces.push([]);
  }
  return pieces.filter((list) => list.length > 1).map((line) => plain(line));
}

export const pavements: XZ[][] = [
  ...paths.map((line) => plain(line, 0.02)),
  // Both sides of Boostan Street, up to where the quarter by hand ends
  [[27.9, 13.2], [32, 12.92], [113, 12.92]], [[27.9, 21.8], [32, 22.08], [113, 22.08]], [[70, 12.92], [70, 22.08]],
  ...streets.flatMap(({ line, half }) => { const at = stations(line, 3); if (half < 2) return along(at, () => 0);
    const by = half + (half > 2.2 ? SIDE : 1.4), over = at.filter((p, i) => i && Math.floor(p.run / QUIET) !== Math.floor(at[i - 1].run / QUIET)).map((p) => [-by, by].map((s): XZ => [p.x + p.rx * s, p.z + p.rz * s])).filter(([a, b]) => clear(a) && clear(b) && !walled(a, b));
    return [...along(at, () => -by), ...along(at, () => by), ...over];
  }),
  ...ways.filter(({ paved }) => paved).flatMap(({ at, half, kind }) => {
    // Narrow from a few steps before the bridge, so that nobody walks into the end of a parapet
    const off = (s: number) => (p: Station) => s * (half + ([0, 3, -3, 6, -6].some((d) => bridgeAt(p.x + p.rz * d, p.z - p.rx * d, 4)) ? BRIDGE : MAIN));
    const over = at.filter((p, i) => i > 3 && i < at.length - 4 && Math.floor(p.run / APART) !== Math.floor(at[i - 1].run / APART) && !bridgeAt(p.x, p.z, 6)).map((p) => [-1, 1].map((s): XZ => [p.x + p.rx * off(s)(p), p.z + p.rz * off(s)(p)])).filter((ends) => kind !== "highway" && ends.every(clear) && !walled(ends[0], ends[1]));
    return [...along(at, off(-1)), ...along(at, off(1)), ...over];
  }),
];

/** The stretches by the squares they pass, with the number of their line. */
const lines = new Map<number, [XZ, XZ, number][]>();
const REACH = 8, FAR = 16, NEAR = 6;
function file(line: XZ[], own: number) {
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    for (let u = Math.floor((Math.min(a[0], b[0]) - 1) / GRID); u <= Math.floor((Math.max(a[0], b[0]) + 1) / GRID); u++) for (let v = Math.floor((Math.min(a[1], b[1]) - 1) / GRID); v <= Math.floor((Math.max(a[1], b[1]) + 1) / GRID); v++) { const key = u * 65536 + v, list = lines.get(key); if (list) list.push([a, b, own]); else lines.set(key, [[a, b, own]]); }
  }
}
pavements.forEach(file);
const onto = (x: number, z: number, [ax, az]: XZ, [bx, bz]: XZ): XZ => { const dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return [ax + dx * t, az + dz * t]; };
{
  // Streets that end just short of the next pavement are led up to it, round both of their corners
  const part = pavements.map((_, i) => i), root = (i: number) => { while (part[i] !== i) i = part[i] = part[part[i]]; return i; };
  const turn = (a: XZ, b: XZ, c: XZ) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), touch = ([x, z]: XZ, a: XZ, b: XZ) => { const [px, pz] = onto(x, z, a, b); return Math.hypot(px - x, pz - z) < 0.75; };
  for (const list of lines.values()) for (let i = 1; i < list.length; i++) for (let k = 0; k < i; k++) {
    const [a, b, one] = list[i], [c, d, two] = list[k];
    if (root(one) !== root(two) && (turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0 || touch(a, c, d) || touch(b, c, d) || touch(c, a, b) || touch(d, a, b))) part[root(one)] = root(two);
  }
  const ends = pavements.flatMap((line, own) => line.map((from) => ({ from, own }))), links: XZ[][] = [];
  pavements.forEach((line, own) => { if (own >= paths.length) for (const from of [line[0], line[line.length - 1]]) {
    const [x, z] = from;
    let best = NEAR, to: XZ | undefined, other = own, met = false;
    for (let u = Math.floor((x - NEAR) / GRID); u <= Math.floor((x + NEAR) / GRID); u++) for (let v = Math.floor((z - NEAR) / GRID); v <= Math.floor((z + NEAR) / GRID); v++) for (const [a, b, next] of lines.get(u * 65536 + v) ?? []) {
      if (next === own) continue;
      const at = onto(x, z, a, b), gap = Math.hypot(at[0] - x, at[1] - z);
      if (gap < 0.75) met = true;
      else if (gap < best && !walled(from, at)) { best = gap; to = at; other = next; }
    }
    if (met || !to || riverAt(...to) < RIVER.half + RIVER.bank) continue;
    part[root(own)] = root(other);
    links.push([from, to]);
  } });
  for (const { from, own } of ends) {
    // The paths of the places built by hand end at their border, further from the street
    const [x, z] = from, reach = own < paths.length ? FAR : REACH, found: { to: XZ; gap: number; other: number }[] = [];
    for (let u = Math.floor((x - reach) / GRID); u <= Math.floor((x + reach) / GRID); u++) for (let v = Math.floor((z - reach) / GRID); v <= Math.floor((z + reach) / GRID); v++) for (const [a, b, other] of lines.get(u * 65536 + v) ?? []) {
      if (root(other) === root(own)) continue;
      const to = onto(x, z, a, b), gap = Math.hypot(to[0] - x, to[1] - z);
      if (gap < reach) found.push({ to, gap, other });
    }
    for (const { to, other } of found.sort((p, q) => p.gap - q.gap)) {
      if (root(other) === root(own) || riverAt((x + to[0]) / 2, (z + to[1]) / 2) < RIVER.half + RIVER.bank || walled(from, to)) continue;
      part[root(own)] = root(other);
      links.push([from, to]);
    }
  }
  for (const link of links) { file(link, -1); pavements.push(link); }
}
/** Whether people walk within `room` metres of a point. Nothing may be put down there. */
export function trodden(x: number, z: number, room: number) {
  return (lines.get(square(x, z)) ?? []).some(([a, b]) => { const [px, pz] = onto(x, z, a, b); return Math.hypot(px - x, pz - z) < room; });
}
