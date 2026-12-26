import type { Block, City, Land } from "../city";
import { DISTRICTS, LANDMARKS, project, type LandmarkId } from "./atlas";
import type { XZ } from "./street";
import survey from "./survey.json";

// The land and the plan of Shiraz, on real geography at one metre for every seven. Roads, river, runways and heights come from
// `survey.json`, which scripts/import-geography.mjs writes from OpenStreetMap and elevation data, and landmarks and districts
// from `atlas.ts`. What had to give way at this scale is moved here, and only here. Everything else is derived from this
// file, in the order in which a city comes about: the land, the main roads, the river cut into it, the bridges, the districts.

/** The ground that exists, and the part of it that can be reached. */
export const EXTENT = { x0: -2048, x1: 1024, z0: -2304, z1: 1664 };
export const REACH = { minX: EXTENT.x0 + 60, maxX: EXTENT.x1 - 60, minZ: EXTENT.z0 + 60, maxZ: EXTENT.z1 - 60 };

const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
const smooth = (v: number, from: number, to: number) => { const t = clamp((v - from) / (to - from), 0, 1); return t * t * (3 - 2 * t); };
/** Smooth curve through all points, with a point every few metres. */
export function curve(points: XZ[], step = 5): XZ[] {
  const out: XZ[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const b = points[i], c = points[i + 1], a = points[i - 1] ?? [2 * b[0] - c[0], 2 * b[1] - c[1]], d = points[i + 2] ?? [2 * c[0] - b[0], 2 * c[1] - b[1]], long = Math.hypot(c[0] - b[0], c[1] - b[1]), n = Math.max(1, Math.round(long / step));
    // Slopes measured over the distance between the points, so short pieces next to long ones do not overshoot
    const la = Math.hypot(b[0] - a[0], b[1] - a[1]) || long, lc = Math.hypot(d[0] - c[0], d[1] - c[1]) || long;
    const slope = (q: 0 | 1): [number, number] => [(((c[q] - b[q]) / long) * la + ((b[q] - a[q]) / la) * long) / (la + long) * long, (((d[q] - c[q]) / lc) * long + ((c[q] - b[q]) / long) * lc) / (lc + long) * long];
    const sx = slope(0), sz = slope(1);
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t, f = (p: number, m: number, q: number, w: number) => (2 * t3 - 3 * t2 + 1) * p + (t3 - 2 * t2 + t) * m + (3 * t2 - 2 * t3) * q + (t3 - t2) * w;
      out.push([f(b[0], sx[0], c[0], sx[1]), f(b[1], sz[0], c[1], sz[1])]);
    }
  }
  return [...out, points[points.length - 1]];
}
/** Smooth random values between -1 and 1. */
const lattice = (i: number, k: number, seed: number) => { let h = Math.imul(i, 374761393) ^ Math.imul(k, 668265263) ^ Math.imul(seed, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };
export function noise(x: number, z: number, size: number, seed: number) {
  const u = x / size, v = z / size, i = Math.floor(u), k = Math.floor(v), s = (t: number) => t * t * (3 - 2 * t), a = s(u - i), b = s(v - k);
  return (lattice(i, k, seed) * (1 - a) + lattice(i + 1, k, seed) * a) * (1 - b) + (lattice(i, k + 1, seed) * (1 - a) + lattice(i + 1, k + 1, seed) * a) * b;
}
/** Distance from a point to a line. */
export function away(points: XZ[], x: number, z: number) {
  let best = Infinity;
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i], dx = points[i + 1][0] - ax, dz = points[i + 1][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), px = x - ax - dx * t, pz = z - az - dz * t;
    best = Math.min(best, px * px + pz * pz);
  }
  return Math.sqrt(best);
}
/** The point of a line nearest to another point. */
const closest = (line: XZ[], [x, z]: XZ) => line.reduce((a, b) => (Math.hypot(b[0] - x, b[1] - z) < Math.hypot(a[0] - x, a[1] - z) ? b : a));

// What lies where -----------------------------------------------------------------------------------------------------------

/** The dry river: half the width of its gravel bed, and the banks beside it. At a true scale it would be a ditch of some four metres. */
export const RIVER = { half: 7, bank: 7, deep: 3.2, line: curve((survey.river as XZ[]).filter(([x, z]) => x > EXTENT.x0 - 150 && x < EXTENT.x1 + 150 && z > EXTENT.z0 && z < EXTENT.z1 + 150), 6) };
/** From the middle of the river to the crest of its banks. */
const SHORE = RIVER.half + RIVER.bank;

export type RoadKind = "highway" | "boulevard" | "avenue" | "mountain" | "rural";
export interface Way { name: string; persian: string; kind: RoadKind; half: number; line: XZ[]; /** The towns it leads to beyond its first and its last point. */ exits: [string | undefined, string | undefined] }
export const HALF: Record<RoadKind, number> = { highway: 8.5, boulevard: 7.5, avenue: 5, mountain: 3.4, rural: 3.2 };
/** Steepest climb. */
const GRADE: Record<RoadKind, number> = { highway: 0.06, boulevard: 0.06, avenue: 0.075, mountain: 0.105, rural: 0.09 };
const way = (name: string, persian: string, kind: RoadKind, line: XZ[], end?: string, start?: string): Way => ({ name, persian, kind, half: HALF[kind], line: curve(line), exits: [start, end] });
/** Interchanges leave short hooks in the imported lines, where one ramp was followed to its end and back. */
function straighten(line: XZ[]) {
  const out = [...line];
  for (let i = 1; i < out.length - 1; i++) {
    const [a, b, c] = [out[i - 1], out[i], out[i + 1]], u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]], long = [Math.hypot(...u as XZ), Math.hypot(...v as XZ)];
    if ((u[0] * v[0] + u[1] * v[1]) / (long[0] * long[1] || 1) < -0.2 || (Math.min(...long) < 9 && out.length > 3)) { out.splice(i, 1); i = Math.max(0, i - 2); }
  }
  if (out.length > 3 && Math.hypot(out[0][0] - out[1][0], out[0][1] - out[1][1]) < 6) out.splice(1, 1);
  return out;
}
const EXITS: Record<string, [string | undefined, string | undefined]> = { "Quran Gate Road": [undefined, "Isfahan"], "Hesabi Boulevard": [undefined, "Sepidan"], "Shiraz Ring": [undefined, "Kazerun"] };
export const mains: Way[] = (survey.roads as { name: string; persian: string; kind: RoadKind; line: XZ[] }[]).map(({ name, persian, kind, line }) => way(name, persian, kind, straighten(line), EXITS[name]?.[1], EXITS[name]?.[0]));
const named = (name: string) => mains.find((road) => road.name === name)!.line;
/** Ground that belongs to a landmark too wide for its real plot. Roads and the river make way for it, to both sides or only towards local +X or -X. */
const RESERVED = {
  /** The streets round Hafezieh, laid out by hand. */
  core: { x: 13, z: -22, width: 204, depth: 178, turn: 0, side: 0 },
  park: { x: -197, z: -52, width: 103, depth: 139, turn: -1.863, side: 0 },
  /** South of Zand Boulevard. Lotf Ali Khan Zand Street, which really cuts through the bazaar, runs behind it. */
  bazaar: { x: -181, z: 199, width: 84, depth: 104, turn: -2.142, side: 1 },
};
{
  // Beside the river and round Hafezieh roads keep their distance. Where one crosses the river it is left alone.
  const push = ([x, z]: XZ, half: number, ease: number): XZ => {
    let px = 0, pz = 0;
    const room = (SHORE + half + 4) * ease;
    let best = Infinity, bx = 0, bz = 0;
    for (const [rx, rz] of RIVER.line) { const d = Math.hypot(x - rx, z - rz); if (d < best) { best = d; bx = x - rx; bz = z - rz; } }
    if (ease && best < room) { px += (bx / (best || 1)) * (room - best); pz += (bz / (best || 1)) * (room - best); }
    for (const [name, { x: cx, z: cz, width, depth, turn, side }] of Object.entries(RESERVED)) {
      const cos = Math.cos(turn), sin = Math.sin(turn), u = (x - cx) * cos - (z - cz) * sin, v = (x - cx) * sin + (z - cz) * cos, w = width / 2 + half + 4 - (side ? u * side : Math.abs(u)), h = depth / 2 + half + 4 - Math.abs(v);
      if (w <= 0 || h <= 0 || (side && u * side < -width / 2)) continue;
      if (w < h || name !== "core") { const by = (side || Math.sign(u)) * w * Math.min(1, h / 12); px += by * cos; pz -= by * sin; }
      else { const by = Math.sign(v) * h; px += by * sin; pz += by * cos; }
    }
    return [px, pz];
  };
  const sides = (a: XZ, b: XZ, c: XZ) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  /** Moves a line until nothing is in its way. Neighbours come along, so it bends instead of breaking. */
  const settle = (line: XZ[], half: number, over: number[]) => {
    for (let round = 0; round < 80; round++) {
      const moves = line.map((p, i) => push(p, half, over[i]));
      if (moves.every(([x, z]) => Math.hypot(x, z) < 0.3)) break;
      line.splice(0, line.length, ...line.map(([x, z], i): XZ => { let mx = 0, mz = 0, n = 0; for (let k = -4; k <= 4; k++) { const m = moves[i + k]; if (!m) continue; const w = 5 - Math.abs(k); mx += m[0] * w; mz += m[1] * w; n += w; } return [x + mx / n, z + mz / n]; }));
    }
  };
  settle(RIVER.line, SHORE, RIVER.line.map(() => 0));
  // Chamran Boulevard keeps to the north-east bank. At this scale the imported line would lie in the river
  const chamran = mains.find(({ name }) => name === "Chamran Boulevard")!, mirza = named("Mirzaye Shirazi Boulevard"), student = named("Daneshjoo Boulevard"), wet = (line: XZ[]) => line.reduce((a, p, i) => (away(RIVER.line, ...p) < away(RIVER.line, ...line[a]) ? i : a), 0);
  {
    const first = RIVER.line.indexOf(closest(RIVER.line, mirza[wet(mirza)])), last = RIVER.line.indexOf(closest(RIVER.line, student[wet(student)])), bank: XZ[] = [];
    for (let i = first + 7; i < last - 5; i += 3) {
      const [ax, az] = RIVER.line[i - 5], [bx, bz] = RIVER.line[i + 5], l = Math.hypot(bx - ax, bz - az), [x, z] = RIVER.line[i], off = SHORE + chamran.half + 7;
      bank.push([x + ((bz - az) / l) * off, z - ((bx - ax) / l) * off]);
    }
    const shore = (line: XZ[], up: number) => { let i = wet(line); while (i > 0 && i < line.length - 1 && away(RIVER.line, ...line[i]) < SHORE + 13) i += up; return line[i]; };
    // The mean of five takes out kinks where the river turns sharply
    const soft = bank.map((_, i): XZ => { const near = bank.slice(Math.max(0, i - 2), i + 3); return [near.reduce((n, [x]) => n + x, 0) / near.length, near.reduce((n, [, z]) => n + z, 0) / near.length]; });
    chamran.line = curve([shore(mirza, 1), ...soft.filter((_, i) => i % 2 === 0), shore(student, 1)]);
    for (const name of ["Shahed Street", "Vokala Boulevard", "Motahari Boulevard"]) { const road = mains.find((way) => way.name === name)!; while (road.line.length > 5 && away(RIVER.line, ...road.line[road.line.length - 1]) < 26) road.line.pop(); const end = road.line[road.line.length - 1]; road.line = curve([...road.line.filter((_, i) => i % 3 === 0 && i < road.line.length - 4), end, closest(chamran.line, end)]); }
    const far = named("Sardaran Highway"), podonak = mains.find(({ name }) => name === "Sardaran Highway")!, modarres = named("Modarres Boulevard");
    podonak.line = curve([...far.filter((_, i) => i % 4 === 0 && i < far.length - 14), [462, 545], [440, 590], [395, 625], closest(modarres, [330, 660])]);
    named("Rahmat Boulevard").splice(-7);
    // Today's road passes east of the gate, which is left to walkers
    const quran = mains.find(({ name }) => name === "Quran Gate Road")!;
    quran.line = curve([quran.line[0], [52, -155], [58, -167], [60, -187], [61, -210], [66, -238], ...quran.line.filter(([, z], i) => z < -262 && i % 5 === 0), quran.line[quran.line.length - 1]]);
  }
  // Lotf Ali Khan Zand Street starts from Zand Boulevard, west of the bazaar
  const lotf = mains.find(({ name }) => name === "Lotf Ali Khan Zand Street")!, zand = named("Zand Boulevard");
  lotf.line = curve([closest(zand, [-285, 60]), [-262, 147], ...lotf.line.filter((_, i) => i % 8 === 0 && i > 7 && i < lotf.line.length - 5), lotf.line[lotf.line.length - 1]]);
  const before = mains.map(({ line }) => line.slice());
  mains.forEach((road) => {
    const { line, half } = road, over = line.map(() => 1);
    for (let i = 1; i < line.length; i++) for (let k = 1; k < RIVER.line.length; k++) {
      const [a, b, c, d] = [line[i - 1], line[i], RIVER.line[k - 1], RIVER.line[k]];
      if (Math.abs(a[0] - c[0]) > 14 || Math.abs(a[1] - c[1]) > 14 || sides(a, b, c) * sides(a, b, d) > 0 || sides(c, d, a) * sides(c, d, b) > 0) continue;
      line.forEach((_, j) => { over[j] = Math.min(over[j], smooth(Math.abs(j - i), 5, 13)); });
    }
    settle(line, half, over);
  });
  // Ends follow the road they were tied to
  const tied = new Set<string>();
  mains.forEach(({ line }, r) => [0, before[r].length - 1].forEach((end) => {
    const from = before[r][end];
    for (let o = 0; o < mains.length; o++) {
      if (o === r || tied.has(`${o}/${r}`)) continue;
      const i = before[o].findIndex((p) => Math.hypot(p[0] - from[0], p[1] - from[1]) < 1);
      if (i < 0) continue;
      const to = mains[o].line[i], dx = to[0] - line[end][0], dz = to[1] - line[end][1];
      line.forEach(([x, z], k) => { const w = 1 - smooth(Math.abs(k - end), 0, 9); if (w) line[k] = [x + dx * w, z + dz * w]; });
      tied.add(`${r}/${o}`);
      break;
    }
  }));
  // Streets that lead out of the rectangle to the city around it
  const haftTanan = named("Haft Tanan Boulevard"), jomhuri = named("Jomhuri Eslami Boulevard"), azadi = named("Azadi Boulevard");
  mains.push(
    way("Boostan Street", "خیابان بوستان", "avenue", [[26.6, 17.5], [62, 17.5], [90, 17.5], [114, 17.5], [130, 21], [150, 40], haftTanan[haftTanan.length - 1]]),
    way("Hafez Street", "خیابان حافظ", "avenue", [[5.32, 57.95], [3.8, 79.8], [-6, 98], [-22, 119], [-38, 140], [-56, 165], closest(named("Zand Boulevard"), [-68, 200])]),
    way("Golshan Street", "خیابان گلشن", "avenue", [[-55.1, -82.5], [-59.7, -102.6], [-57, -124], closest(jomhuri, [-54, -165])]),
    way("Mosalla Street", "خیابان مصلی", "avenue", [[23.75, -72.2], [23.75, -93], [25, -112], [34, -130], jomhuri[jomhuri.length - 1]]),
    way("Atlasi Street", "خیابان اطلسی", "avenue", [azadi[azadi.length - 1], [-101, -88], [-92, -114], [-57, -124]]),
    way("Hejrat Bridge Street", "پل هجرت", "avenue", [named("Hejrat Boulevard").at(-1)!, [-127, 0], [-117, -28], [-106, -56], azadi[azadi.length - 1]]),
    // Not on the map of the survey: roads up the mountains, drawn by hand
    way("Derak Mountain Road", "جاده کوه دراک", "mountain", [closest(named("Shiraz Ring"), [-1500, -760]), [-1560, -770], [-1620, -745], [-1690, -775], [-1650, -825], [-1720, -850], [-1790, -815], [-1765, -890], [-1840, -925]]),
    way("Baba Kuhi Road", "جاده باباکوهی", "mountain", [closest(jomhuri, [-105, -180]), [-112, -205], [-150, -232], [-100, -262], [-155, -296], [-112, -330]]),
  );
  // Where two roads cross, both get a point in the same spot, so they share its height
  for (let a = 0; a < mains.length; a++) for (let b = a + 1; b < mains.length; b++) for (let i = 1; i < mains[a].line.length; i++) for (let k = 1; k < mains[b].line.length; k++) {
    const p = mains[a].line, q = mains[b].line, [p0, p1, q0, q1] = [p[i - 1], p[i], q[k - 1], q[k]];
    if (Math.abs(p0[0] - q0[0]) > 12 || Math.abs(p0[1] - q0[1]) > 12) continue;
    const s0 = sides(q0, q1, p0), s1 = sides(q0, q1, p1);
    if (s0 * s1 >= 0 || sides(p0, p1, q0) * sides(p0, p1, q1) >= 0) continue;
    const t = s0 / (s0 - s1), at: XZ = [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t];
    for (const [line, n] of [[p, i], [q, k]] as [XZ[], number][]) { const near = Math.hypot(line[n][0] - at[0], line[n][1] - at[1]) < Math.hypot(line[n - 1][0] - at[0], line[n - 1][1] - at[1]) ? n : n - 1; if (near > 0 && near < line.length - 1) line[near] = at; else line.splice(n, 0, at); }
  }
}
/** Roundabouts: the middle, which moves to the nearest end of a road, the radius of the island and of the whole circle in metres. */
export const rounds = ([["Falakeh Gaz", -272, -118, 7.5, 21], ["Namazi Square", -531, -104, 8, 20], ["Valiasr Square", 16.7, 256.5, 8, 20], ["Moallem Square", -1306.5, -227.7, 9, 21], ["Shahrdari Square", -200, 118, 6, 15], ["Golestan Square", 143.7, 150.2, 7, 17], ["Haft Tanan Square", 176.8, 64.7, 7, 17], ["Airport Square", 463, 1230, 9, 21], ["Sattar Khan Square", -901, -135, 6, 15], ["Eram Square", -455, -214.5, 7, 17], ["Golestan Town Square", -1768, -2025, 9, 21]] as const)
  .map(([name, u, v, island, r]) => { const [x, z] = closest(mains.flatMap(({ line }) => [line[0], line[line.length - 1], ...(name === "Falakeh Gaz" || name === "Shahrdari Square" ? line : [])]), [u, v]); return { name, x, z, island, r }; });

/** Something built by hand. `from` is the middle of the place in its own coordinates and `x`, `z` where that point stands here, turned by `turn`. */
export interface Site { name: string; from: XZ; x: number; z: number; width: number; depth: number; turn: number; /** Height of its ground; without it, that of the land around. */ level?: number; /** Angle of its rectangle in its own coordinates. */ face?: number }
const site = (name: string, from: XZ, [x, z]: XZ, width: number, depth: number, turn = 0, level?: number): Site => ({ name, from, x, z, width, depth, turn, level });
/** Where a landmark really is, and how far it had to move because the model is wider than its plot at this scale. */
const real = (id: LandmarkId, dx = 0, dz = 0): XZ => { const { lat, lon } = LANDMARKS[id], [x, z] = project(lat, lon); return [x + dx, z + dz]; };
export const SITES = {
  core: site("Hafezieh", [13, -22], [13, -22], 204, 178, 0, 0),
  bazaar: site("Vakil Bazaar", [24, 85], [RESERVED.bazaar.x, RESERVED.bazaar.z], 84, 104, RESERVED.bazaar.turn),
  /** `from` and `face` match `ARG`; valley.ts checks it. */
  arg: { ...site("Arg of Karim Khan", [-61.12, -82.79], real("arg", 30, -11), 40, 42, -2.584), face: 0.49655 } as Site,
  hotel: site("Chamran Grand Hotel", [60, -37], real("hotel", 32, -41), 56, 60, 0.855),
  quran: site("Quran Gate", [23.8, -357], real("quran", -18, -16), 24, 46, 0, 2.2),
  eram: site("Eram Garden", [-278, -160], real("eram", 1, 20), 46, 66, -2.342),
  park: site("Azadi Park", [-157.5, 92.5], [RESERVED.park.x, RESERVED.park.z], 103, 139, RESERVED.park.turn),
  shrine: site("Shah Cheragh", [-47.5, 290], real("shrine", -29, 52), 95, 70, 2.556),
  mosque: site("Nasir al-Mulk", [62, 311], real("mosque", 3, 24), 30, 28, -2.614),
  vakil: site("Vakil Mosque", [0, 0], real("vakilMosque", -57, -28), 30, 36, RESERVED.bazaar.turn),
  afifabad: site("Afif Abad Garden", [0, 0], real("afifabad"), 58, 52, 2.37),
  saadi: site("Tomb of Saadi", [521.5, 17.5], real("saadi", 24, 0), 72, 82, 0.24),
  mall: site("Persian Gulf Complex", [-827, 92], real("mall"), 56, 74, 0.821),
  culture: site("Farhangshahr Park", [-960, 210], [-1454, -672], 54, 58, -3.054),
  airport: site("Airport", [445, 538], real("airport", -56, -63), 156, 100, 2.695),
};
export const DELGOSHA = { x: real("delgosha")[0] - 3, z: real("delgosha")[1] - 40, width: 62, depth: 41, turn: -0.36 };
/** The two runways, side by side. */
export const runway = { half: 14, lines: (survey.runways as XZ[][]).map((line) => (line[0][0] < line[line.length - 1][0] ? line : [...line].reverse())) };
const offRunway = (x: number, z: number) => Math.min(...runway.lines.map((line) => away(line, x, z)));

/** Moves something laid out in the coordinates of its own site to where the site stands. */
export function carry({ from, x, z, turn }: Site) {
  const cos = Math.cos(turn), sin = Math.sin(turn), point = ([px, pz]: XZ): XZ => { const dx = px - from[0], dz = pz - from[1]; return [x + dx * cos + dz * sin, z - dx * sin + dz * cos]; };
  return {
    point, turn,
    blocks: (list: Block[]) => list.map((block): Block => { const [px, pz] = point([block.x, block.z]); return { ...block, x: px, z: pz, ...(block.width && { turn: (block.turn ?? 0) + turn }) }; }),
    map: (list: City["map"]): City["map"] => list.map(({ kind, points }) => ({ kind, points: points.map(point) })),
  };
}

// 1. The land ----------------------------------------------------------------------------------------------------------------

const COARSE = 16, CW = (EXTENT.x1 - EXTENT.x0) / COARSE + 1, CH = (EXTENT.z1 - EXTENT.z0) / COARSE + 1;
/** Height of the untouched land, and how far each place lies inside the valley (negative) or in the mountains. */
const wild = new Float32Array(CW * CH), outside = new Float32Array(CW * CH);
{
  const { relief } = survey, bytes = atob(relief.heights), measured = new Float32Array(relief.columns * relief.rows);
  for (let o = 0; o < measured.length; o++) measured[o] = (((bytes.charCodeAt(o * 2) | (bytes.charCodeAt(o * 2 + 1) << 8)) << 16) >> 16) / 10;
  const real = (x: number, z: number) => {
    const u = clamp((x - relief.x) / relief.cell, 0, relief.columns - 1.001), v = clamp((z - relief.z) / relief.cell, 0, relief.rows - 1.001), i = Math.floor(u), k = Math.floor(v), a = u - i, b = v - k, o = k * relief.columns + i;
    return (measured[o] * (1 - a) + measured[o + 1] * a) * (1 - b) + (measured[o + relief.columns] * (1 - a) + measured[o + relief.columns + 1] * a) * b;
  };
  // The mountains begin where a stretch of 64 m climbs by more than an eighth
  const rock = new Uint8Array(CW * CH), at = (o: number): XZ => [EXTENT.x0 + (o % CW) * COARSE, EXTENT.z0 + Math.floor(o / CW) * COARSE];
  for (let o = 0; o < rock.length; o++) { const [x, z] = at(o); rock[o] = Math.hypot(real(x + 32, z) - real(x - 32, z), real(x, z + 32) - real(x, z - 32)) / 64 > 0.125 ? 1 : 0; }
  // Lone cells go with the majority around them
  const calm = rock.map((_, o) => { const i = o % CW, k = Math.floor(o / CW); let n = 0, all = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (i + a >= 0 && k + b >= 0 && i + a < CW && k + b < CH) { all++; n += rock[(k + b) * CW + i + a]; } return n > all / 2 ? 1 : 0; });
  /** Distance to the nearest cell of the other kind, by one sweep down and one up. */
  const sweep = (kind: number) => {
    const d = Float32Array.from(calm, (c) => (c === kind ? 0 : 1e4)), reach = (o: number, i: number, k: number, a: number, b: number) => { if (i + a >= 0 && i + a < CW && k + b >= 0 && k + b < CH) d[o] = Math.min(d[o], d[o + b * CW + a] + COARSE * Math.hypot(a, b)); };
    for (let k = 0; k < CH; k++) for (let i = 0; i < CW; i++) for (const [a, b] of [[-1, 0], [0, -1], [-1, -1], [1, -1]]) reach(k * CW + i, i, k, a, b);
    for (let k = CH - 1; k >= 0; k--) for (let i = CW - 1; i >= 0; i--) for (const [a, b] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) reach(k * CW + i, i, k, a, b);
    return d;
  };
  const toRock = sweep(1), toLevel = sweep(0);
  const climbs = mains.map(({ line }) => line.filter((_, i) => i % 6 === 0)).flat();
  /** Crests and ravines too small for the measured heights: sharp where the noise changes its sign. */
  const crest = (x: number, z: number, size: number, seed: number) => 1 - Math.abs(noise(x + 60 * noise(x, z, 210, seed + 9), z + 60 * noise(x, z, 210, seed + 8), size, seed)) * 1.9;
  for (let o = 0; o < wild.length; o++) {
    const [x, z] = at(o), d = calm[o] ? toLevel[o] : -toRock[o];
    outside[o] = d;
    let h = real(x, z);
    if (d > 0) { let gorge = 90; for (const [a, b] of climbs) if (Math.abs(a - x) < 90 && Math.abs(b - z) < 90) gorge = Math.min(gorge, Math.hypot(a - x, b - z)); h += (13 * crest(x, z, 170, 2) + 7 * crest(x, z, 70, 3) - 4) * smooth(d, 0, 70) * smooth(gorge, 14, 90); }
    wild[o] = h;
  }
}
const mix = (grid: Float32Array, width: number, height: number, cell: number, x: number, z: number) => {
  const u = clamp((x - EXTENT.x0) / cell, 0, width - 1.001), v = clamp((z - EXTENT.z0) / cell, 0, height - 1.001), i = Math.floor(u), k = Math.floor(v), a = u - i, b = v - k, o = k * width + i;
  return (grid[o] * (1 - a) + grid[o + 1] * a) * (1 - b) + (grid[o + width] * (1 - a) + grid[o + width + 1] * a) * b;
};
const wildAt = (x: number, z: number) => mix(wild, CW, CH, COARSE, x, z);
/** Metres into the mountains, negative in the valley. */
export const beyond = (x: number, z: number) => mix(outside, CW, CH, COARSE, x, z);

/** Places stand level with the street before them, cut into the hill where there is one. */
const paved = mains.filter(({ kind }) => kind !== "mountain").flatMap(({ line }) => line);
export const placed = Object.values(SITES).map((s) => {
  const { x, z } = s, turn = s.turn + (s.face ?? 0);
  return { ...s, turn, level: s.level ?? wildAt(...closest(paved, [x, z])), cos: Math.cos(turn), sin: Math.sin(turn) };
});
/** How far outside a site a point lies; negative inside. */
export const offSite = (s: (typeof placed)[number], x: number, z: number) => { const dx = x - s.x, dz = z - s.z; return Math.max(Math.abs(dx * s.cos - dz * s.sin) - s.width / 2, Math.abs(dx * s.sin + dz * s.cos) - s.depth / 2); };
export const levelOf = (name: string) => placed.find((s) => s.name === name)!.level;
/** The site a point belongs to, if any. */
export const siteAt = (x: number, z: number) => placed.find((s) => offSite(s, x, z) <= 0);
/** The land with every site levelled. */
function terraced(x: number, z: number) {
  let h = wildAt(x, z);
  for (const s of placed) { const d = offSite(s, x, z); if (d < 46) h += (s.level - h) * (1 - smooth(d, 5, 46)); }
  const d = offRunway(x, z);
  if (d < 150) h += (levelOf("Airport") - h) * (1 - smooth(d, runway.half + 16, 150));
  return h;
}

// 2. The main roads: each follows the land, but never climbs faster than its traffic can ---------------------------------------

const profiles = mains.map(({ line, kind }) => {
  const raw = line.map(([x, z]) => terraced(x, z)), n = line.length, wide = kind === "mountain" ? 4 : 9;
  const p = raw.map((_, i) => { let sum = 0, count = 0; for (let k = Math.max(0, i - wide); k <= Math.min(n - 1, i + wide); k++) { sum += raw[k]; count++; } return sum / count; });
  p[0] = raw[0]; p[n - 1] = raw[n - 1];
  // Through a gate the road is as level as the ground of the gate
  line.forEach(([x, z], i) => { const under = placed.find((s) => offSite(s, x, z) < 7); if (under) p[i] = under.level; });
  const gap = (i: number) => Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]) * GRADE[kind];
  for (let i = 1; i < n; i++) p[i] = Math.min(p[i], p[i - 1] + gap(i));
  for (let i = n - 2; i >= 0; i--) p[i] = Math.min(p[i], p[i + 1] + gap(i + 1));
  return p;
});
// Where roads meet they share a height
{
  const meet = new Map<string, [number, number][]>();
  mains.forEach(({ line }, r) => line.forEach(([x, z], i) => { const key = `${Math.round(x)},${Math.round(z)}`; meet.set(key, [...(meet.get(key) ?? []), [r, i]]); }));
  for (const list of meet.values()) {
    if (list.length < 2) continue;
    const level = list.reduce((sum, [r, i]) => sum + profiles[r][i], 0) / list.length;
    for (const [r, i] of list) { const change = level - profiles[r][i], own = [...profiles[r]]; for (let k = Math.max(0, i - 14); k <= Math.min(own.length - 1, i + 14); k++) profiles[r][k] = own[k] + change * (1 - smooth(Math.abs(k - i), 0, 14)); }
  }
}

/** Broken rock on the mountains: sharp spurs with ravines between them, and beds of limestone that end in ledges. */
function crag(x: number, z: number) {
  const deep = smooth(beyond(x, z), 14, 85);
  if (!deep) return 0;
  const u = x + 16 * noise(x, z, 75, 41), v = z + 16 * noise(x, z, 75, 42), spur = 1 - 2 * Math.abs(noise(u, v, 46, 43)), chip = 1 - 2 * Math.abs(noise(u, v, 19, 44));
  const bed = (wildAt(x, z) + 0.2 * x - 0.09 * z + 9 * noise(x, z, 160, 45)) / 11, step = bed - Math.floor(bed);
  return deep * (6 * spur + 2.2 * chip - 2 + 5 * (smooth(step, 0.6, 0.95) - step));
}

/** The finished ground, a height every four metres. Between them it is flat triangles, exactly as it is drawn. */
export const CELL = 4;
export const GW = (EXTENT.x1 - EXTENT.x0) / CELL + 1, GH = (EXTENT.z1 - EXTENT.z0) / CELL + 1;
export const grid = new Float32Array(GW * GH);
{
  const sum = new Float32Array(GW * GH), total = new Float32Array(GW * GH), hold = new Float32Array(GW * GH);
  for (let k = 0; k < GH; k++) for (let i = 0; i < GW; i++) {
    const x = EXTENT.x0 + i * CELL, z = EXTENT.z0 + k * CELL;
    grid[k * GW + i] = wildAt(x, z) + crag(x, z);
  }
  /** Visits every corner of the grid within `r` of a point. */
  const splat = (x: number, z: number, r: number, visit: (o: number, d: number) => void) => {
    for (let k = Math.max(0, Math.ceil((z - r - EXTENT.z0) / CELL)); k <= Math.min(GH - 1, Math.floor((z + r - EXTENT.z0) / CELL)); k++) for (let i = Math.max(0, Math.ceil((x - r - EXTENT.x0) / CELL)); i <= Math.min(GW - 1, Math.floor((x + r - EXTENT.x0) / CELL)); i++) {
      const d = Math.hypot(EXTENT.x0 + i * CELL - x, EXTENT.z0 + k * CELL - z);
      if (d < r) visit(k * GW + i, d);
    }
  };
  mains.forEach(({ line, half }, r) => line.forEach(([x, z], i) => {
    const h = profiles[r][i], flat = half + 8.5, reach = flat + 16 + Math.min(46, Math.abs(wildAt(x, z) - h) * 1.9);
    splat(x, z, reach, (o, d) => { const w = 1 / (1 + (d / 5) ** 4); sum[o] += w * h; total[o] += w; hold[o] = Math.max(hold[o], 1 - smooth(d, flat, reach)); });
  }));
  for (let o = 0; o < grid.length; o++) if (hold[o]) grid[o] += (sum[o] / total[o] - grid[o]) * hold[o];
  for (let k = 0; k < GH; k++) for (let i = 0; i < GW; i++) {
    const x = EXTENT.x0 + i * CELL, z = EXTENT.z0 + k * CELL, o = k * GW + i;
    for (const s of placed) { const d = offSite(s, x, z); if (d < 40) grid[o] += (s.level - grid[o]) * (1 - smooth(d, 5, 40)) * (d > 5 ? 1 - hold[o] : 1); }
    const d = offRunway(x, z);
    if (d < 130) grid[o] += (levelOf("Airport") - grid[o]) * (1 - smooth(d, runway.half + 16, 130)) * (1 - hold[o]);
  }
}

// 3. The river, cut into the finished land, and the bridges over it --------------------------------------------------------------

/** Distance to the middle of the river for every corner of the grid, as far as its banks reach. */
const stream = new Float32Array(GW * GH).fill(99);
/** Height of the gravel along the river. */
export const bed: number[] = [];
{
  const raw = RIVER.line.map(([x, z]) => wildAt(x, z) - RIVER.deep), n = raw.length;
  for (let i = 0; i < n; i++) { let sum = 0, count = 0; for (let k = Math.max(0, i - 30); k <= Math.min(n - 1, i + 30); k++) { sum += raw[k]; count++; } bed.push(Math.min(sum / count, bed[i - 1] ?? Infinity)); }
  const floor = new Float32Array(GW * GH), reach = RIVER.half + RIVER.bank;
  RIVER.line.forEach(([x, z], s) => {
    for (let k = Math.max(0, Math.ceil((z - 34 - EXTENT.z0) / CELL)); k <= Math.min(GH - 1, (z + 34 - EXTENT.z0) / CELL); k++) for (let i = Math.max(0, Math.ceil((x - 34 - EXTENT.x0) / CELL)); i <= Math.min(GW - 1, (x + 34 - EXTENT.x0) / CELL); i++) {
      const o = k * GW + i;
      // Compress the gravel flats between bends without moving the bank crest.
      const distance = Math.hypot(EXTENT.x0 + i * CELL - x, EXTENT.z0 + k * CELL - z);
      const d = distance + 4 * 0.4 * noise(x, z, 110, 93) * Math.max(0, 1 - Math.abs(distance - RIVER.half) / RIVER.bank);
      if (d < stream[o]) { stream[o] = d; floor[o] = bed[s]; }
    }
  });
  for (let o = 0; o < grid.length; o++) if (stream[o] < reach) {
    const x = EXTENT.x0 + (o % GW) * CELL, z = EXTENT.z0 + Math.floor(o / GW) * CELL, gravel = floor[o] + noise(x, z, 17, 6) * 0.35 + 0.5 * smooth(stream[o], 5, RIVER.half);
    grid[o] = Math.min(grid[o], gravel + (grid[o] - gravel) * smooth(stream[o], RIVER.half, reach));
  }
}
/** Metres from the middle of the river, as far as its banks reach. */
export const riverAt = (x: number, z: number) => mix(stream, GW, GH, CELL, x, z);

/** The ground without bridges. */
export function soil(x: number, z: number) {
  const u = clamp((x - EXTENT.x0) / CELL, 0, GW - 1.001), v = clamp((z - EXTENT.z0) / CELL, 0, GH - 1.001), i = Math.floor(u), k = Math.floor(v), a = u - i, b = v - k, o = k * GW + i;
  return a + b < 1 ? grid[o] + (grid[o + 1] - grid[o]) * a + (grid[o + GW] - grid[o]) * b : grid[o + GW + 1] + (grid[o + GW] - grid[o + GW + 1]) * (1 - a) + (grid[o + 1] - grid[o + GW + 1]) * (1 - b);
}

/** A bridge: the piece of road that crosses the river, with the height of the deck along it. `run` counts metres from its first point. */
export interface Bridge { name: string; line: XZ[]; run: number[]; deck: number[]; half: number; x0: number; x1: number; z0: number; z1: number }
export const bridges: Bridge[] = mains.flatMap(({ name: road, line, half }) => {
  // A road may cross more than once
  const over = line.map(([x, z]) => away(RIVER.line, x, z) < SHORE + 1), runs: [number, number][] = [];
  over.forEach((wet, i) => { if (wet && !over[i - 1]) runs.push([i, i]); else if (wet) runs[runs.length - 1][1] = i; });
  return runs.flatMap(([from, to]) => {
  if (from < 1 || to > line.length - 2 || to - from > 30) return [];
  const piece = line.slice(from - 1, to + 2), run = [0];
  for (let i = 1; i < piece.length; i++) run.push(run[i - 1] + Math.hypot(piece[i][0] - piece[i - 1][0], piece[i][1] - piece[i - 1][1]));
  const long = run[run.length - 1], [a, b] = [soil(...piece[0]), soil(...piece[piece.length - 1])], wide = half + 2.4;
  const xs = piece.map(([x]) => x), zs = piece.map(([, z]) => z);
  // A slight arch
  return [{ name: `${road.replace(/ (Boulevard|Street|Highway|Road)$/, "")} Bridge`, line: piece, run, half: wide, deck: run.map((s) => a + ((b - a) * s) / long + Math.sin((s / long) * Math.PI) * 0.55), x0: Math.min(...xs) - wide, x1: Math.max(...xs) + wide, z0: Math.min(...zs) - wide, z1: Math.max(...zs) + wide }];
  });
});
const crossing = { at: undefined as Bridge | undefined, deck: 0, side: 0 };
/** The bridge above a point, the height of its deck there, and how far from its middle the point is. */
export function bridgeAt(x: number, z: number, room = 0) {
  crossing.at = undefined;
  for (const bridge of bridges) {
    if (x < bridge.x0 - room || x > bridge.x1 + room || z < bridge.z0 - room || z > bridge.z1 + room) continue;
    const { line, deck, half } = bridge;
    for (let i = 0; i < line.length - 1; i++) {
      const [ax, az] = line[i], dx = line[i + 1][0] - ax, dz = line[i + 1][1] - az, t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz);
      if (t < -0.08 || t > 1.08) continue;
      const side = Math.abs((x - ax) * dz - (z - az) * dx) / Math.hypot(dx, dz);
      if (side > half + room || (crossing.at && side > crossing.side)) continue;
      crossing.at = bridge; crossing.side = side; crossing.deck = deck[i] + (deck[i + 1] - deck[i]) * clamp(t, 0, 1);
    }
  }
  return crossing.at ? crossing : undefined;
}

export const land: Land = {
  height(x, z, y = Infinity) {
    const ground = soil(x, z), over = bridgeAt(x, z);
    // Whoever is well below the deck walks in the river bed
    return over && y > over.deck - 1.6 ? Math.max(ground, over.deck) : ground;
  },
  barrier(x, z) {
    if (bridgeAt(x, z)) return false;
    const d = riverAt(x, z);
    if (d < RIVER.half + RIVER.bank - 2) return true;
    if (beyond(x, z) < -40) return false;
    return Math.hypot(soil(x + 3, z) - soil(x - 3, z), soil(x, z + 3) - soil(x, z - 3)) > 6 * 0.62;
  },
};
/** Water left in the river, winding from side to side over the gravel. */
export const trickle: XZ[] = RIVER.line.map(([x, z], i, all) => {
  const [ax, az] = all[Math.max(0, i - 1)], [bx, bz] = all[Math.min(all.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az), side = 3.2 * Math.sin(i * 0.19) * (0.7 + 0.3 * Math.sin(i * 0.071));
  return [x - ((bz - az) / l) * side, z + ((bx - ax) / l) * side];
});

// 4. The districts: the pieces of the valley between main roads, river and mountains ----------------------------------------------

/** old: winding lanes and dead ends. modern: straight blocks. leafy: villas and trees. hill: streets along the slope. worker: small plots. village: a few lanes among fields. garden: orchards with a house here and there. */
export type Quarter = "old" | "modern" | "leafy" | "hill" | "worker" | "village" | "garden";
export interface Area { name: string; persian: string; kind: Quarter; x: number; z: number; /** Degrees by which straight streets are turned. */ turn: number }
const area = (name: string, persian: string, x: number, z: number, kind: Quarter, turn = 0): Area => ({ name, persian, kind, x, z, turn: (turn * Math.PI) / 180 });
const known = (id: keyof typeof DISTRICTS, kind: Quarter, turn: number) => { const { name, persian, lat, lon } = DISTRICTS[id]; return area(name, persian, ...project(lat, lon), kind, turn); };
/** Places after the points of OpenStreetMap, already in game metres except for those that `atlas.ts` keeps. The kind is a judgement, as are the borders between them. */
export const areas: Area[] = [
  known("goldasht", "modern", -18),
  known("maaliabad", "modern", -22),
  known("tachara", "modern", 30),
  known("farhangshahr", "leafy", 6),
  known("ghasrodasht", "garden", 40),
  known("afifabad", "leafy", 10),
  known("zargari", "leafy", 35),
  known("mollasadra", "modern", 35),
  known("eram", "leafy", 40),
  known("zand", "modern", 30),
  known("saadi", "hill", 0),
  known("hafezieh", "modern", 0),
  known("haftTanan", "hill", 0),
  known("delgosha", "worker", 40),
  known("derak", "village", 0),
  known("golestan", "modern", 20),
  known("pasdaran", "leafy", 42),
  area("Shahrak Esteghlal", "شهرک استقلال", -1895, -1890, "worker", 20),
  area("Shahrak Hafez", "شهرک حافظ", -1790, -1702, "modern", 24),
  area("Shahrak Beheshti", "شهرک بهشتی", -1718, -1560, "worker", 24),
  area("Sanaye", "صنایع", -1602, -1232, "worker", 28),
  area("Shahrak Anjireh", "شهرک انجیره", -1409, -1735, "village", 0),
  area("Hosein Abad", "حسین‌آباد", -1366, -1375, "worker", 24),
  area("Shahrak Arian", "شهرک آرین", -1282, -1468, "worker", 24),
  area("Shahrak Bahonar", "شهرک باهنر", -1369, -1104, "modern", 30),
  area("Kuye Vahdat", "کوی وحدت", -1440, -938, "modern", -18),
  area("Baharan", "بهاران", -1384, -750, "modern", 6),
  area("Dustan", "دوستان", -1234, -749, "modern", 10),
  area("Shahid Rajaei", "شهید رجایی", -1276, -504, "leafy", 8),
  area("Manba-e Ab", "منبع آب", -1165, -567, "modern", 30),
  area("Mansur Abad", "منصورآباد", -1030, -1096, "hill", 0),
  area("Mahdi Abad", "مهدی‌آباد", -992, -283, "garden", 42),
  area("Iman", "ایمان", -1400, -250, "worker", 4),
  area("Hemmat", "همت", -1310, -130, "leafy", 42),
  area("Ghoddusi", "قدوسی", -1150, -195, "modern", 42),
  area("Sattar Khan", "ستارخان", -964, -40, "modern", 42),
  area("Jamaran", "جماران", -1540, 20, "worker", 0),
  area("Amir Kabir", "امیرکبیر", -1387, 70, "worker", 0),
  area("Mabas", "مبعث", -1146, 39, "worker", 42),
  area("Kolahduz", "کلاهدوز", -1026, 112, "worker", 15),
  area("Sajjadieh", "سجادیه", -1645, 240, "village", 0),
  area("Valfajr", "والفجر", -1380, 268, "worker", 10),
  area("Rishmak", "ریشمک", -970, 251, "worker", 15),
  area("Ahmad Abad", "احمدآباد", -1416, 456, "village", 0),
  area("Pashm Shisheh", "پشم شیشه", -1204, 398, "worker", 20),
  area("Pasargad", "پاسارگاد", -1066, 457, "worker", 20),
  area("Safir", "سفیر", -860, 410, "worker", 15),
  area("Shahrak Farhangian", "شهرک فرهنگیان", -1213, 596, "worker", 30),
  area("Rezvan", "رضوان", -1003, 710, "worker", 35),
  area("Fergaz", "فرگاز", -805, 635, "worker", 12),
  area("Adel Abad", "عادل‌آباد", -655, 699, "worker", 12),
  area("Mianrud", "میانرود", -908, 945, "village", 0),
  area("Sahebolamr", "صاحب‌الامر", -735, 293, "worker", 15),
  area("Abyari", "آبیاری", -657, 165, "modern", 15),
  area("Sepah", "سپاه", -588, 455, "worker", 12),
  area("Rahmat Abad", "رحمت‌آباد", -614, 8, "modern", 40),
  area("Abiverdi", "ابیوردی", -565, -226, "hill", 0),
  area("Chogia", "چوگیا", -706, -285, "hill", 0),
  area("Nader", "نادر", -537, 177, "modern", 15),
  area("Cinema Saadi", "سینما سعدی", -480, 40, "modern", 30),
  area("Tahvili", "تحویلی", -460, 264, "worker", 15),
  area("Neshat", "نشاط", -418, -52, "modern", 30),
  area("Television Hill", "تپه تلویزیون", -396, -306, "hill", 0),
  area("Kuhsar Mahdi", "کوهسار مهدی", -283, -268, "hill", 0),
  area("Jomhuri", "جمهوری", -240, -210, "modern", 10),
  area("Bagh-e Takht", "باغ تخت", -170, -105, "modern", 10),
  area("Rabbani", "ربانی", -35, -124, "modern", 0),
  area("Darvazeh Kazerun", "دروازه کازرون", -354, 249, "old", 0),
  area("Sang-e Siah", "سنگ سیاه", -280, 206, "old", 0),
  area("Sar-e Dozak", "سردزک", -177, 279, "old", 0),
  area("Vakil", "وکیل", -170, 190, "old", 0),
  area("Gud Araban", "گود عربان", -119, 213, "old", 0),
  area("Lab-e Ab", "لب آب", -202, 335, "old", 0),
  area("Astaneh", "آستانه", -96, 341, "old", 0),
  area("Ferdowsi", "فردوسی", -269, 31, "modern", 30),
  area("Darvazeh Esfahan", "دروازه اصفهان", -92, 98, "modern", 40),
  area("Ahmadi", "احمدی", -363, 400, "worker", 15),
  area("Navab", "نواب صفوی", -303, 690, "worker", 10),
  area("Kuzehgari", "کوزه‌گری", -100, 560, "worker", 0),
  area("Erfan", "عرفان", -338, 843, "worker", 10),
  area("Rahnamaei", "راهنمایی", 3, 215, "modern", 30),
  area("Razi", "رازی", 9, 470, "worker", 28),
  area("Kaveh", "کاوه", 125, 330, "worker", 40),
  area("Golestan", "گلستان", 148, 110, "worker", 30),
  area("Fazilat", "فضیلت", 151, 413, "worker", 40),
  area("Kuye Zahra", "کوی زهرا", 139, 519, "worker", 28),
  area("Dehpialeh", "دهپیاله", 11, 894, "village", 0),
  area("Hormozgan", "هرمزگان", 161, 745, "worker", 28),
  area("Falahat", "فلاحت", 267, 183, "leafy", 40),
  area("Neyestan", "نیستان", 284, 53, "worker", 10),
  area("Kuye Tollab", "کوی طلاب", 339, 362, "worker", 40),
  area("Kian Shahr", "کیان‌شهر", 308, 560, "modern", 30),
  area("Shahrak Parvaz", "شهرک پرواز", 386, 630, "worker", 30),
  area("Shahrak Shohada", "شهرک شهدا", 417, 742, "worker", 30),
  area("Dasht-e Chenar", "دشت چنار", 203, 932, "village", 0),
  area("Shahid Douran", "شهید دوران", 384, 1028, "leafy", 30),
  area("Saadieh", "سعدیه", 448, 14, "hill", 0),
  area("Emam Hossein", "شهرک امام حسین", 543, -120, "hill", 0),
  area("Sardaran", "سرداران", 450, 458, "worker", 20),
  area("Podonak", "پودنک", 607, 769, "worker", 20),
  area("Seda va Sima", "صدا و سیما", 579, 606, "worker", 20),
  area("Douran", "دوران", 550, 964, "worker", 30),
  area("Minoo", "مینو", 611, 1064, "worker", 30),
  area("Nasr", "نصر", 650, 538, "village", 0),
  area("Sharif Abad", "شریف‌آباد", 708, 834, "village", 0),
  area("Gol-e Sorkh", "گل سرخ", 710, 1242, "village", 0),
];
const PATCH = 8, PW = (EXTENT.x1 - EXTENT.x0) / PATCH, PH = (EXTENT.z1 - EXTENT.z0) / PATCH;
/** The district of each square of eight metres, or -1 in the mountains and in the river. */
const parts = new Int16Array(PW * PH).fill(-1);
{
  // 0 free, 1 main road, 2 mountains and river
  const use = new Uint8Array(PW * PH), centre = (o: number): XZ => [EXTENT.x0 + ((o % PW) + 0.5) * PATCH, EXTENT.z0 + (Math.floor(o / PW) + 0.5) * PATCH];
  for (let o = 0; o < use.length; o++) { const [x, z] = centre(o); if (beyond(x, z) > -8 || riverAt(x, z) < SHORE) use[o] = 2; }
  for (const { line, half } of mains) for (const [x, z] of line) for (let dz = -half - 2; dz <= half + 2; dz += 4) for (let dx = -half - 2; dx <= half + 2; dx += 4) {
    const i = Math.floor((x + dx - EXTENT.x0) / PATCH), k = Math.floor((z + dz - EXTENT.z0) / PATCH);
    if (Math.hypot(dx, dz) <= half + 3 && i >= 0 && k >= 0 && i < PW && k < PH && !use[k * PW + i]) use[k * PW + i] = 1;
  }
  const seen = new Uint8Array(PW * PH), home = areas.map(({ x, z }) => Math.floor((z - EXTENT.z0) / PATCH) * PW + Math.floor((x - EXTENT.x0) / PATCH));
  const beside = (o: number) => [o % PW ? o - 1 : -1, o % PW < PW - 1 ? o + 1 : -1, o - PW, o + PW < use.length ? o + PW : -1];
  for (let first = 0; first < use.length; first++) {
    if (use[first] || seen[first]) continue;
    const cells = [first];
    seen[first] = 1;
    for (let i = 0; i < cells.length; i++) for (const o of beside(cells[i])) if (o >= 0 && !use[o] && !seen[o]) { seen[o] = 1; cells.push(o); }
    let mx = 0, mz = 0;
    for (const o of cells) { const [x, z] = centre(o); mx += x / cells.length; mz += z / cells.length; }
    // A block belongs to the districts named in it, or to the nearest one; a large open one is shared out along a ragged border
    const inBlock = new Set(cells), named = home.flatMap((o, i) => (inBlock.has(o) ? [i] : [])), order = areas.map((_, i) => i).sort((a, b) => Math.hypot(areas[a].x - mx, areas[a].z - mz) - Math.hypot(areas[b].x - mx, areas[b].z - mz)), choice = named.length ? named : order.slice(0, 1);
    for (const o of cells) {
      const [x, z] = centre(o), wx = x + 34 * noise(x, z, 90, 41), wz = z + 34 * noise(x, z, 90, 42);
      parts[o] = choice.reduce((a, b) => (Math.hypot(areas[b].x - wx, areas[b].z - wz) < Math.hypot(areas[a].x - wx, areas[a].z - wz) ? b : a));
    }
  }
  // The roads themselves go to whoever lives beside them
  for (let round = 0; round < 4; round++) { const next = parts.slice(); for (let o = 0; o < use.length; o++) if (use[o] === 1 && parts[o] < 0) for (const p of beside(o)) if (p >= 0 && parts[p] >= 0) { next[o] = parts[p]; break; } parts.set(next); }
}
/** The district of a place and how deep in the city it lies: 0 at the foot of the mountains, 1 far from them. */
export function areaAt(x: number, z: number) {
  const i = Math.floor((x - EXTENT.x0) / PATCH), k = Math.floor((z - EXTENT.z0) / PATCH), part = i < 0 || k < 0 || i >= PW || k >= PH ? -1 : parts[k * PW + i];
  // The town ends in villages before the land does
  const end = Math.min(x - REACH.minX, REACH.maxX - x, z - REACH.minZ, REACH.maxZ - z) - 60 + 40 * noise(x, z, 130, 103);
  return part < 0 || end <= 0 ? undefined : { area: areas[part], deep: clamp(Math.min(end, -beyond(x, z)) / 170, 0, 1) };
}
/** Middle and reach of each district, for its name on the map and on the way in. */
export const quarters: NonNullable<City["quarters"]> = areas.map(({ name, persian }, a) => {
  let n = 0, mx = 0, mz = 0;
  for (let o = 0; o < parts.length; o++) if (parts[o] === a) { n++; mx += EXTENT.x0 + ((o % PW) + 0.5) * PATCH; mz += EXTENT.z0 + (Math.floor(o / PW) + 0.5) * PATCH; }
  return { name, persian, x: n ? mx / n : areas[a].x, z: n ? mz / n : areas[a].z, radius: Math.sqrt((n * PATCH * PATCH) / Math.PI) * 0.75 };
}).filter(({ radius }) => radius > 0);
export const nameAt = (x: number, z: number) => areaAt(x, z)?.area;
