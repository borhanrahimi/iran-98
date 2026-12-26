import { random } from "../../environment/kit";
import type { XZ } from "./street";
import { DELGOSHA as delgosha, areaAt, curve, EXTENT, mains, noise, placed as sites, RIVER, riverAt, rounds, runway, soil as height, type Area, type Quarter } from "./geography";

const rivers = [RIVER];
export { delgosha };
const slope = (x: number, z: number): XZ => [(height(x + 8, z) - height(x - 8, z)) / 16, (height(x, z + 8) - height(x, z - 8)) / 16];
const steep = (x: number, z: number) => Math.hypot(...slope(x, z));

export type RoadKind = "highway" | "boulevard" | "avenue" | "rural" | "mountain" | "street" | "alley";
export interface Way { name: string; persian: string; kind: RoadKind; half: number; line: XZ[]; /** The towns it leads to beyond the first and the last point. */ exits?: [string | undefined, string | undefined]; dead?: boolean }
/** old: winding lanes and dead ends. modern: straight blocks. leafy: villas and trees. hill: streets along the slope. worker: small plots. village: a few lanes among fields. garden: walled orchards with a house here and there. */

interface Habit { /** Distance between streets one way and the other. */ gap: [number, number]; half: number; lot: [number, number]; deep: number; /** How crooked, how often a street ends at the next one, and how long it may grow. */ bend: number; stop: number; long: number; full: number }
export const habits: Record<Quarter, Habit> = {
  old: { gap: [31, 40], half: 1.5, lot: [8, 12], deep: 11, bend: 0.62, stop: 0.62, long: 130, full: 0.97 },
  modern: { gap: [43, 92], half: 3.5, lot: [12, 17], deep: 14, bend: 0.05, stop: 0.1, long: 520, full: 0.94 },
  leafy: { gap: [46, 84], half: 3.5, lot: [14, 20], deep: 13, bend: 0.2, stop: 0.3, long: 300, full: 0.84 },
  hill: { gap: [36, 62], half: 2.5, lot: [9, 13], deep: 10, bend: 0.3, stop: 0.42, long: 220, full: 0.88 },
  worker: { gap: [35, 66], half: 2.6, lot: [8, 12], deep: 11, bend: 0.16, stop: 0.3, long: 260, full: 0.93 },
  village: { gap: [40, 48], half: 2, lot: [10, 16], deep: 11, bend: 0.55, stop: 0.5, long: 110, full: 0.6 },
  garden: { gap: [84, 120], half: 2, lot: [26, 44], deep: 26, bend: 0.5, stop: 0.5, long: 260, full: 0.42 },
};

const CELL = 2, GW = Math.ceil((EXTENT.x1 - EXTENT.x0) / CELL), GH = Math.ceil((EXTENT.z1 - EXTENT.z0) / CELL);
/** What stands on each square of two metres: 0 nothing, 1 road with pavement, 2 river, 3 a place of its own, 4 a building. */
const taken = new Uint8Array(GW * GH);
const square = (x: number, z: number) => { const i = Math.floor((x - EXTENT.x0) / CELL), k = Math.floor((z - EXTENT.z0) / CELL); return i < 0 || k < 0 || i >= GW || k >= GH ? -1 : k * GW + i; };
export const useOf = (x: number, z: number) => { const at = square(x, z); return at < 0 ? 3 : taken[at]; };
function disc(x: number, z: number, r: number, what: number) { for (let dz = -r; dz <= r; dz += 1.4) for (let dx = -r; dx <= r; dx += 1.4) if (dx * dx + dz * dz <= r * r) { const at = square(x + dx, z + dz); if (at >= 0 && (what === 1 || !taken[at])) taken[at] = what; } }
const turned = (x: number, z: number, turn: number, u: number, v: number): XZ => [x + u * Math.cos(turn) + v * Math.sin(turn), z - u * Math.sin(turn) + v * Math.cos(turn)];
export const outline = ({ x, z, width, depth, turn }: { x: number; z: number; width: number; depth: number; turn: number }): XZ[] => ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([s, t]) => turned(x, z, turn, (s * width) / 2, (t * depth) / 2));
function over(rect: { x: number; z: number; width: number; depth: number; turn: number }, visit: (at: number, x: number, z: number) => boolean | void) {
  const { x, z, width, depth, turn } = rect, n = Math.ceil(width / 1.9), m = Math.ceil(depth / 1.9);
  for (let i = 0; i <= n; i++) for (let k = 0; k <= m; k++) { const [px, pz] = turned(x, z, turn, (i / n - 0.5) * width, (k / m - 0.5) * depth); if (visit(square(px, pz), px, pz)) return true; }
  return false;
}
const PAVE = (half: number) => (half > 3 ? 3 : half > 2.2 ? 1.6 : 0.4);
for (const { line, half } of rivers) for (const [x, z] of line) disc(x, z, half + 7, 2);
for (const { line, half } of mains) for (const [x, z] of line) disc(x, z, half + PAVE(half), 1);
for (const { x, z, r } of rounds) disc(x, z, r + 3, 1);
for (const s of [...sites, delgosha]) over({ ...s, width: s.width + 11, depth: s.depth + 11 }, (at) => void (at >= 0 && !taken[at] && (taken[at] = 3)));
for (const line of runway.lines) for (const [x, z] of curve(line, 8)) disc(x, z, runway.half + 30, 3);

// Streets grow like branches. Each main road sends out side streets on both sides, and these send out more. A street follows
// the grain of its neighbourhood and of the slope, and ends where it meets another one, leaves the neighbourhood or simply stops.
interface Track { x: number; z: number; dx: number; dz: number; way: number; half: number }
const HASH = 24, tracks = new Map<number, Track[]>(), keyOf = (x: number, z: number) => Math.floor((x - EXTENT.x0) / HASH) * 4096 + Math.floor((z - EXTENT.z0) / HASH);
const record = (line: XZ[], id: number, half: number) => line.forEach(([x, z], i) => {
  const [ax, az] = line[Math.max(0, i - 1)], [bx, bz] = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az) || 1, key = keyOf(x, z), track = { x, z, dx: (bx - ax) / l, dz: (bz - az) / l, way: id, half };
  const list = tracks.get(key);
  if (list) list.push(track); else tracks.set(key, [track]);
});
function* around(x: number, z: number, r: number) {
  for (let i = -Math.ceil(r / HASH); i <= Math.ceil(r / HASH); i++) for (let k = -Math.ceil(r / HASH); k <= Math.ceil(r / HASH); k++) for (const t of tracks.get(keyOf(x + i * HASH, z + k * HASH)) ?? []) if (Math.hypot(t.x - x, t.z - z) < r) yield t;
}
/** Direction of the streets at a place, one of four at right angles, given how it was going. */
function grain(x: number, z: number, going: number, { kind, turn }: Area) {
  const { bend } = habits[kind];
  let own = turn;
  if (kind === "hill" || kind === "village") { const [sx, sz] = slope(x, z); if (Math.hypot(sx, sz) > 0.015) own = Math.atan2(-sx, sz); }
  else if (kind === "old") own = 0.5 + 1.3 * noise(x, z, 170, 11);
  let c = Math.cos(4 * own), s = Math.sin(4 * own);
  // Next to a main road the streets square up to it
  let close: Track | undefined, d = 70;
  for (const t of around(x, z, 70)) if (t.way < mains.length && Math.hypot(t.x - x, t.z - z) < d) { d = Math.hypot(t.x - x, t.z - z); close = t; }
  if (close) { const a = Math.atan2(close.dz, close.dx), w = 1.6 * (1 - d / 70); c += w * Math.cos(4 * a); s += w * Math.sin(4 * a); }
  const angle = Math.atan2(s, c) / 4 + bend * noise(x, z, 38, 12);
  return angle + Math.round((going - angle) / (Math.PI / 2)) * (Math.PI / 2);
}
const fits = (x: number, z: number) => { const at = useOf(x, z), slopeHere = steep(x, z); return riverAt(x, z) > RIVER.half + RIVER.bank + 5 && at !== 2 && at !== 3 && slopeHere < 0.3; };
export const streets: Way[] = [];
{
  const rnd = random(1398), STEP = 5, queue: { way: Way; id: number; depth: number }[] = mains.filter(({ kind }) => kind !== "mountain" && kind !== "highway" && kind !== "rural").map((w) => ({ way: w, id: mains.indexOf(w), depth: 0 }));
  mains.forEach((w, i) => record(w.line, i, w.half));
  const grow = (x: number, z: number, going: number, from: number, home: Area, depth: number) => {
    const habit = habits[home.kind], line: XZ[] = [[x, z]], long = habit.long * (0.45 + rnd() * 0.75), alley = home.kind === "old" ? (depth < 1 && rnd() < 0.4 ? 2.4 : habit.half) : depth > 2 && rnd() < 0.3 ? Math.min(habit.half, 2) : habit.half;
    let dead = true, last = from, crossed = 0;
    for (let run = 0; run < long; run += STEP) {
      going = grain(x, z, going, home);
      const nx = x + Math.cos(going) * STEP, nz = z + Math.sin(going) * STEP, here = areaAt(nx, nz);
      if (!here || !fits(nx, nz)) break;
      let hit: Track | undefined, tight = false;
      for (const t of around(nx, nz, habit.gap[0] * 0.72)) {
        const d = Math.hypot(t.x - nx, t.z - nz), along = Math.abs(t.dx * Math.cos(going) + t.dz * Math.sin(going));
        if (t.way !== last && d < Math.max(STEP * 0.75, t.half) && along < 0.75 && (!hit || d < Math.hypot(hit.x - nx, hit.z - nz))) hit = t;
        else if (t.way !== from && along > 0.8 && d > STEP && run > 0) tight = true;
      }
      if (hit) { last = hit.way; line.push([hit.x, hit.z]); x = hit.x; z = hit.z; crossed = line.length; if (hit.way < mains.length || rnd() < habit.stop) { dead = false; break; } continue; }
      if (tight) break;
      line.push([nx, nz]);
      x = nx; z = nz;
    }
    // Outside the old lanes few streets run on past the last crossing
    if (dead && crossed > 1 && home.kind !== "old" && home.kind !== "village" && rnd() < 0.85) { line.length = crossed; dead = false; }
    if ((line.length - 1) * STEP < (dead ? 24 : 12)) return;
    const kind = alley < 2.2 ? "alley" : "street", grown: Way = { name: "", persian: "", kind, half: alley, line, dead }, id = mains.length + streets.length;
    streets.push(grown);
    record(line, id, alley);
    for (let i = 0; i < line.length - 1; i++) for (const t of [0, 0.25, 0.5, 0.75, 1]) disc(line[i][0] + (line[i + 1][0] - line[i][0]) * t, line[i][1] + (line[i + 1][1] - line[i][1]) * t, alley + PAVE(alley), 1);
    queue.push({ way: grown, id, depth: depth + 1 });
  };
  for (let q = 0; q < queue.length; q++) {
    const { way: { line, half }, id, depth } = queue[q];
    const next = [0, 0].map(() => 14 + rnd() * 30);
    let run = 0;
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1], [x, z] = line[i], step = Math.hypot(x - ax, z - az), dir = Math.atan2(z - az, x - ax), here = areaAt(x, z);
      run += step;
      if (!here || here.deep < 0.04) { next[0] = next[1] = run + 12; continue; }
      const habit = habits[here.area.kind], across = depth % 2 ? habit.gap[0] : depth ? habit.gap[1] : habit.gap[0] * 1.15;
      for (const s of [0, 1]) {
        if (run < next[s]) continue;
        const going = dir + (s ? 1 : -1) * (Math.PI / 2), px = x + Math.cos(going) * (half + 9), pz = z + Math.sin(going) * (half + 9);
        // Leave room to streets that run the same way
        let clear = fits(px, pz) && !!areaAt(px, pz);
        for (const t of around(px, pz, habit.gap[0] * 0.8)) if (t.way !== id && Math.abs(t.dx * Math.cos(going) + t.dz * Math.sin(going)) > 0.75) { clear = false; break; }
        if (!clear) { next[s] = run + 6; continue; }
        next[s] = run + across * (0.85 + rnd() * (here.area.kind === "modern" ? 0.15 : 0.6));
        grow(x, z, going, id, here.area, depth);
      }
    }
  }
}

// 5. The buildings -------------------------------------------------------------------------------------------------------

export interface House { front: number; street: Way; x: number; z: number; width: number; depth: number; turn: number; kind: Quarter; /** 0 on a side street, 1 on a main road, where shops belong. */ main: boolean }
// Check the whole oriented footprint against buffered road samples. The extra
// clearance covers half a station interval even at the narrowest alley.
function clearParcel(h: House) {
  const { x, z, width, depth, turn } = h, c = Math.cos(turn), s = Math.sin(turn);
  if (outline(h).some(([px, pz]) => areaAt(px, pz)?.area.kind !== h.kind)) return false;
  for (const t of around(x, z, Math.hypot(width, depth) / 2 + 14)) {
    const dx = t.x - x, dz = t.z - z;
    const a = Math.max(0, Math.abs(dx * c - dz * s) - width / 2);
    const b = Math.max(0, Math.abs(dx * s + dz * c) - depth / 2);
    if (Math.hypot(a, b) < t.half + 2) return false;
  }
  return true;
}
export const houses: House[] = [];
export const courts: XZ[][] = [];

/** Cut back the rear of larger lots, leaving a clipped garden behind the house. */
function settle(plot: House) {
  const { x, z, width, depth, front, turn, kind } = plot;
  if ((kind === "garden" || kind === "leafy" || kind === "old") && depth > 9) {
    const yard = depth * (kind === "garden" ? 0.55 : 0.3);
    const corner = (u: number, v: number) => turned(x, z, turn, u * width, front * (v * yard - depth / 2));
    courts.push([corner(-0.5, 1), corner(-0.5, 0.2), corner(-0.26, 0), corner(0.42, 0), corner(0.5, 1)]);
    const [cx, cz] = turned(x, z, turn, 0, front * yard / 2);
    houses.push({ ...plot, x: cx, z: cz, depth: depth - yard });
  } else houses.push(plot);
}
/** Farmland outside the neighbourhoods. */
export interface Field { x: number; z: number; width: number; depth: number; turn: number; kind: "orchard" | "wheat" | "fallow" | "greens" }
export const fields: Field[] = [];
{
  const rnd = random(1357);
  const build = (street: Way, main: boolean) => {
    const { line, half, kind: road } = street;
    if (road === "mountain" || road === "rural") return;
    for (const s of [-1, 1]) {
      let i = 0, along = 0;
      const place = (): [number, number, number] | undefined => { while (i < line.length - 1) { const l = Math.hypot(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]); if (along <= l) { const t = along / (l || 1); return [line[i][0] + (line[i + 1][0] - line[i][0]) * t, line[i][1] + (line[i + 1][1] - line[i][1]) * t, Math.atan2(line[i + 1][1] - line[i][1], line[i + 1][0] - line[i][0])]; } along -= l; i++; } };
      for (;;) {
        const spot = place();
        if (!spot) break;
        const [x, z, dir] = spot, here = areaAt(x + s * -Math.sin(dir) * (half + 10), z + s * Math.cos(dir) * (half + 10));
        if (!here) { along += 8; continue; }
        const { kind } = here.area, habit = habits[kind], big = main && kind !== "garden" && kind !== "village" ? 1.25 : 1, width = (habit.lot[0] + rnd() * (habit.lot[1] - habit.lot[0])) * big;
        // Towards the edge of town the houses thin out
        if (rnd() > habit.full * Math.min(1, 0.3 + here.deep * 4.5)) { along += width; continue; }
        let done = false;
        for (const deep of [habit.deep * big * (0.9 + rnd() * 0.25), habit.deep * 0.68]) {
          const out = half + PAVE(half) + 2 + deep / 2, house: House = { street, front: -s, x: x + Math.cos(dir) * (width / 2) - s * Math.sin(dir) * out, z: z + Math.sin(dir) * (width / 2) + s * Math.cos(dir) * out, width: width - 0.6, depth: deep, turn: -dir, kind, main };
          if (!clearParcel(house) || over(house, (at) => at >= 0 && taken[at] > 0) || over({ ...house, width: house.width - 2.6, depth: deep - 2.2 }, (at, px, pz) => at < 0 || taken[at] !== 0 || steep(px, pz) > 0.32)) continue;
          over(house, (at) => void (taken[at] = 4));
          settle(house);
          done = true;
          break;
        }
        along += done ? width : 2;
      }
    }
  };
  mains.filter(({ kind }) => kind !== "highway").forEach((w) => build(w, true));
  streets.forEach((w) => build(w, false));

  // Fields and orchards on flat open land, in rows that follow the nearest river, thinning out into the steppe
  const banks = rivers.flatMap(({ line }) => line.filter((_, i) => i % 8 === 0).map((p, i, all): [XZ, number] => { const q = all[Math.min(all.length - 1, i + 1)], o = all[Math.max(0, i - 1)]; return [p, Math.atan2(q[1] - o[1], q[0] - o[0])]; }));
  fields.push({ ...delgosha, kind: "orchard" });
  for (const pass of [0, 1, 2]) for (let v = EXTENT.z0; v < EXTENT.z1; v += 26) for (let u = EXTENT.x0; u < EXTENT.x1; u += 26) {
    const x = u + rnd() * 24, z = v + rnd() * 24;
    if (Math.min(x - EXTENT.x0, EXTENT.x1 - x) < 125 + 42 * noise(x, z, 100, 109) || taken[square(x, z)] || steep(x, z) > 0.09 || height(x, z) > 34) continue;
    const [bank, dir] = banks.reduce((a, b) => (Math.hypot(b[0][0] - x, b[0][1] - z) < Math.hypot(a[0][0] - x, a[0][1] - z) ? b : a)), wet = Math.hypot(bank[0] - x, bank[1] - z), here = areaAt(x, z), green = here?.area.kind === "garden", town = Math.hypot(x + 150, z - 250) < 620 || (here && here.deep > 0.12 && here.area.kind !== "village");
    if ((town && !green) || rnd() > (green ? 1 : 1.1 - wet / 380 + 0.25 * noise(x, z, 240, 22))) continue;
    for (const size of [[1.15, 0.8, 0.55], [0.75, 0.5], [0.45, 0.3]][pass]) {
      const field = { x, z, width: (38 + rnd() * 34) * size, depth: (30 + rnd() * 26) * size, turn: -dir + noise(x, z, 420, 21) * 0.4, kind: (green || rnd() < 0.36 ? "orchard" : (["wheat", "greens", "fallow", "wheat"] as const)[Math.floor(rnd() * 4)]) as Field["kind"] };
      if (over(field, (at) => at < 0 || taken[at] !== 0)) continue;
      over({ ...field, width: field.width + 1, depth: field.depth + 1 }, (at) => void (at >= 0 && !taken[at] && (taken[at] = 5)));
      fields.push(field);
      break;
    }
  }
}
