import { streets } from "./growth";
import * as T from "three";
import type { Block, City } from "../city";
import { at, tint, type Clock } from "../../environment/kit";
import { waterMaterial } from "../../environment/water";
import type { Bump } from "../../vehicles/road";
import { bed, bridgeAt, bridges, mains, noise, rounds, runway, siteAt, SITES, soil, trickle, type Bridge, type RoadKind } from "./geography";
import type { StreetMaterials } from "./neighborhood";
import { kerbLine } from "./road";
import { STREET, strip, world, type XZ } from "./street";

// The main roads, roundabouts, bridges and the river, laid over the land of `geography.ts`. What is drawn, what is solid,
// what wheels feel and what the map shows all come from the same stations along each road.

/** Width of the pavement beside a town road, of the kerb, and half the strip between the two directions. */
const PAVEMENT = 2.4, KERB = 0.26, HIGH = 0.13;
const MIDDLE: Record<RoadKind, number> = { boulevard: 1, highway: 0.32, avenue: 0, mountain: 0, rural: 0 };
const paved = (kind: RoadKind) => kind === "boulevard" || kind === "avenue";
/** Meters between two stations. */
const STEP = 2.5;
export interface Station { x: number; z: number; /** Unit vector to the right of the road. */ rx: number; rz: number; run: number }

/** Even steps along a line, each with the way to its right. */
export function stations(line: XZ[], step = STEP): Station[] {
  const runs = [0];
  for (let i = 1; i < line.length; i++) runs.push(runs[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const long = runs[runs.length - 1], n = Math.max(1, Math.round(long / step)), out: Station[] = [];
  for (let s = 0, i = 0; s <= n; s++) {
    const run = (s / n) * long;
    while (i < line.length - 2 && runs[i + 1] < run) i++;
    const t = (run - runs[i]) / (runs[i + 1] - runs[i] || 1), [ax, az] = line[i], [bx, bz] = line[i + 1];
    out.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, rx: 0, rz: 0, run });
  }
  out.forEach((p, i) => { const a = out[Math.max(0, i - 1)], b = out[Math.min(n, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; p.rx = -(b.z - a.z) / l; p.rz = (b.x - a.x) / l; });
  return out;
}
export const ways = mains.map((way) => ({ ...way, middle: MIDDLE[way.kind], paved: paved(way.kind), at: stations(way.line) }));
type Lane = (typeof ways)[number];

/** Height of whatever carries a road: the ground, or the deck of a bridge. */
export function carriage(x: number, z: number) {
  const ground = soil(x, z), over = bridgeAt(x, z, 0.8);
  return over ? Math.max(ground, over.deck) : ground;
}

// Junctions: what of a kerb, a median or a painted line lies on the asphalt of another road
const BLOCK = 24, WIDEST = 16;
const beside = new Map<number, { road: number; ax: number; az: number; dx: number; dz: number; half: number }[]>(), key = (i: number, k: number) => i * 4096 + k;
[...ways, ...streets].forEach(({ line, half }, road) => {
  for (let s = 0; s < line.length - 1; s++) {
    const [ax, az] = line[s], [bx, bz] = line[s + 1], room = half + WIDEST;
    for (let i = Math.floor((Math.min(ax, bx) - room) / BLOCK); i <= Math.floor((Math.max(ax, bx) + room) / BLOCK); i++) for (let k = Math.floor((Math.min(az, bz) - room) / BLOCK); k <= Math.floor((Math.max(az, bz) + room) / BLOCK); k++) {
      const list = beside.get(key(i, k)) ?? [];
      if (!list.length) beside.set(key(i, k), list);
      list.push({ road, ax, az, dx: bx - ax, dz: bz - az, half });
    }
  }
});
/** Whether a point lies on another main road or in a roundabout, or less than `room` from one. */
export function crossed(x: number, z: number, own: number, room = 0) {
  for (const { x: cx, z: cz, r } of rounds) if (Math.hypot(x - cx, z - cz) < r + room) return true;
  for (const { road, ax, az, dx, dz, half } of beside.get(key(Math.floor(x / BLOCK), Math.floor(z / BLOCK))) ?? []) {
    if (road === own) continue;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(x - ax - dx * t, z - az - dz * t) < half + room) return true;
  }
  return false;
}
/** Whether one of the old streets by hand is in charge here. */
const inCore = (x: number, z: number) => siteAt(x, z)?.name === SITES.core.name;
const shift = ({ x, z, rx, rz }: Station, side: number): XZ => [x + rx * side, z + rz * side];

/** Kerb stones: which side of which road, and between which stations. */
const stones: { from: XZ; to: XZ; side: number; low: number; green: boolean }[] = [];
/** Pieces of the strip between the two directions. */
const strips: { way: Lane; a: Station; b: Station; i: number }[] = [];
ways.forEach((way, r) => {
  const { half, middle, at: all } = way;
  for (let i = 0; i < all.length - 1; i++) {
    const a = all[i], b = all[i + 1];
    if (way.paved) for (const side of [-half, half]) {
      const from = shift(a, side), to = shift(b, side), mx = (from[0] + to[0]) / 2, mz = (from[1] + to[1]) / 2;
      if (!crossed(mx, mz, r, 0.2) && !inCore(mx, mz)) stones.push({ from, to, side: Math.sign(side), low: r, green: i % 2 === 0 });
    }
    if (middle && !crossed((a.x + b.x) / 2, (a.z + b.z) / 2, r, 5)) strips.push({ way, a, b, i });
  }
});

/** The pieces of each bridge between two of its posts, for the parapets, and its piers. */
const SPAN = 9.5;
function structure({ line, run, deck, half }: Bridge) {
  const long = run[run.length - 1], n = Math.max(3, Math.round(long / SPAN)), level = (s: number) => { let i = 0; while (i < run.length - 2 && run[i + 1] < s) i++; return deck[i] + ((deck[i + 1] - deck[i]) * (s - run[i])) / (run[i + 1] - run[i]); };
  return { at: stations(line, 1), half, long, n, bay: long / n, level };
}
const PARAPET = 0.95;
export const spans = bridges.map((bridge) => {
  const span = structure(bridge), heart = span.at[Math.floor(span.at.length / 2)];
  let own = 0, best = Infinity;
  ways.forEach(({ at }, r) => { for (const p of at) { const d = Math.hypot(p.x - heart.x, p.z - heart.z); if (d < best) { best = d; own = r; } } });
  /** Whether another road joins on this side between a station and the next, where the parapet leaves a gap. */
  const gap = (i: number, side: number) => [i, i + 1].some((k) => { const p = span.at[k]; return !p || crossed(...shift(p, side * (span.half - 0.15)), own, 1.2); });
  return { ...span, name: bridge.name, gap };
});

export const arteryBlocks: Block[] = [
  // Falakeh Gaz brings its own island
  ...rounds.filter(({ name }) => name !== "Falakeh Gaz").map(({ x, z, island }): Block => ({ x, z, radius: island, top: 0.16 })),
  ...strips.filter(({ way }) => way.kind === "highway").map(({ a, b }): Block => ({ ...strip([a.x, a.z], [b.x, b.z], 0.5), top: 0.85 })),
  ...spans.flatMap(({ at: all, half, level, n, bay, gap }) => [
    ...[-1, 1].flatMap((side) => {
      const walls: Block[] = [];
      for (let i = 0, k = 0; i < all.length - 1; i = k) {
        for (k = i; k < all.length - 1 && k < i + 4 && !gap(k, side);) k++;
        if (k === i) { k++; continue; }
        const a = all[i], b = all[k], y = level((a.run + b.run) / 2);
        walls.push({ ...strip(shift(a, side * (half - 0.15)), shift(b, side * (half - 0.15)), 0.3), span: [y - 1, y + PARAPET] });
      }
      return walls;
    }),
    ...Array.from({ length: n - 1 }, (_, i): Block => {
      const p = all[Math.min(all.length - 1, Math.round(((i + 1) * bay) / (all[1].run - all[0].run)))];
      return { ...strip(shift(p, -half + 0.4), shift(p, half - 0.4), 1.3), span: [soil(p.x, p.z) - 3, level(p.run) - 1.2] };
    }),
  ]),
];
const long = (list: typeof stones): Bump[] => list.map(({ from, to }) => kerbLine([from, to]));
export const arteryKerbs: Bump[] = [
  ...long(stones),
  ...strips.filter(({ way }) => way.kind === "boulevard").flatMap(({ way: { middle }, a, b }) => [-middle, middle].map((side) => kerbLine([shift(a, side), shift(b, side)]))),
];

/** Outline of a road between two of its stations. */
const ribbon = (list: Station[], half: number): XZ[] => [...list.map((p) => shift(p, half)), ...[...list].reverse().map((p) => shift(p, -half))];
const pieces = (list: Station[], n: number) => Array.from({ length: Math.ceil((list.length - 1) / n) }, (_, i) => list.slice(i * n, i * n + n + 1));
const circle = (x: number, z: number, r: number, n = 28): XZ[] => Array.from({ length: n }, (_, i) => [x + r * Math.cos((i / n) * Math.PI * 2), z + r * Math.sin((i / n) * Math.PI * 2)]);
const course = stations(trickle, 8), WATER = 1.35;
const wideness = (run: number) => WATER * (1 + 0.35 * noise(run, 0, 60, 71));
const straits = runway.lines.map((line) => stations(line, 20));
const lanes = streets.map(({ line, half, kind }) => ({ half, foot: kind === "alley" && half < 2, at: stations(line, 3) }));
// Overlap both ends of the short join between the hand-built kerbs and the
// first curved segment. Use the same asphalt ribbon for the map and terrain.
const lotf = mains.find(w => w.name === "Hafez Street")!;
const approach = world((STREET.eastKerb + STREET.westKerb) / 2, STREET.from - 3);
lanes.push({ foot: false, half: lotf.half, at: stations([approach, ...lotf.line.slice(0, 2)]) });
// Leave vehicle crossings open at intersections, including where an alley
// branches directly from an arterial. Both driving GPS and tyres use these strips.
export const pedestrian: Block[] = lanes.flatMap(({ foot, at, half }, index) => {
  if (!foot) return [];
  const blocks: Block[] = [];
  for (let i = 1; i < at.length; i++) {
    const a = at[i - 1], b = at[i];
    const segment = strip([a.x, a.z], [b.x, b.z], half * 2);
    if (!crossed(segment.x, segment.z, ways.length + index, half + 1.6)) blocks.push(segment);
  }
  return blocks;
});
/** The parts of a road outside the quarter around Hafezieh, which draws its own streets. */
function outside(all: Station[]) {
  const runs: Station[][] = [[]];
  for (const p of all) if (!inCore(p.x, p.z)) runs[runs.length - 1].push(p); else if (runs[runs.length - 1].length) runs.push([]);
  return runs.filter((run) => run.length > 1);
}
export const arteryMap: City["map"] = [
  ...pieces(course, 5).map((list) => ({ kind: "water" as const, points: [...list.map(p => shift(p, wideness(p.run))), ...list.slice().reverse().map(p => shift(p, -wideness(p.run)))] })),
  ...ways.filter((way) => way.paved).flatMap(({ at: all, half }) => outside(all).flatMap((run) => pieces(run, 14)).map((list) => ({ kind: "paved" as const, points: ribbon(list, half + PAVEMENT) }))),
  ...rounds.map(({ x, z, r }) => ({ kind: "paved" as const, points: circle(x, z, r + PAVEMENT) })),
  ...straits.map((strait) => ({ kind: "paved" as const, points: ribbon(strait, runway.half) })),
  ...lanes.flatMap(({ at, half, foot }) => pieces(at, 6).map(list => ({ kind: foot ? "paved" as const : "road" as const, points: ribbon(list, half) }))),
  ...ways.flatMap(({ at: all, half }) => outside(all).flatMap((run) => pieces(run, 14)).map((list) => ({ kind: "road" as const, points: ribbon(list, half) }))),
  ...rounds.map(({ x, z, r }) => ({ kind: "road" as const, points: circle(x, z, r) })),
  ...rounds.map(({ x, z, island }) => ({ kind: "park" as const, points: circle(x, z, island, 20) })),
];

/** Triangles of one material in one tile of the land. */
class Sheet {
  position: number[] = [];
  normal: number[] = [];
  uv: number[] = [];
  color: number[] = [];
  /** Four corners in the order of a loop seen from its front. */
  quad(a: number[], b: number[], c: number[], d: number[], size: number, paint?: T.Color) {
    // From the diagonals, which still work where two corners coincide, as in the middle of a roundabout
    const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1, flat = Math.abs(ny) > l * 0.5;
    nx /= l; ny /= l; nz /= l;
    for (const p of [a, b, c, a, c, d]) {
      this.position.push(...p);
      this.normal.push(nx, ny, nz);
      this.uv.push(...(flat ? [p[0] / size, p[2] / size] : [(Math.abs(nx) > Math.abs(nz) ? p[2] : p[0]) / size, p[1] / size]));
      if (paint) this.color.push(paint.r, paint.g, paint.b);
    }
  }
  build(material: T.Material) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(this.position, 3));
    geometry.setAttribute("normal", new T.Float32BufferAttribute(this.normal, 3));
    geometry.setAttribute("uv", new T.Float32BufferAttribute(this.uv, 2));
    if (this.color.length) geometry.setAttribute("color", new T.Float32BufferAttribute(this.color, 3));
    const mesh = new T.Mesh(geometry, material);
    mesh.receiveShadow = true;
    return mesh;
  }
}

const shade = (hex: number) => new T.Color(hex);
const GREEN = shade(0x2f8f3f), PALE = shade(0xf3efe4), STONE = shade(0xc9c1b2), GRASS = shade(0x7f9c4a), WHITE = shade(0xf4f1ea), YELLOW = shade(0xe3b33a), CONCRETE = shade(0xbdb8ae);

/** Draws it all. Pieces belong to tiles of the land; the returned function shows or hides those of one tile. */
export function buildArteries(parent: T.Object3D, m: StreetMaterials, clock: Clock, tileAt: (x: number, z: number) => number) {
  const root = new T.Object3D();
  root.name = "Main roads";
  root.userData.whole = true;
  parent.add(root);
  // Laid over the ground: these win where two surfaces lie as good as level
  const over = <M extends T.Material>(source: M, amount: number) => { const copy = source.clone() as M; copy.onBeforeCompile = source.onBeforeCompile; copy.customProgramCacheKey = source.customProgramCacheKey; Object.assign(copy, { polygonOffset: true, polygonOffsetFactor: -amount, polygonOffsetUnits: -amount * 3 }); return copy; };
  const materials = { pavement: over(m.sidewalk, 0.4), asphalt: over(m.asphalt, 1), paint: over(m.markings, 2), stone: m.painted };
  type Kind = keyof typeof materials;
  const tiles = new Map<number, Partial<Record<Kind, Sheet>>>();
  const sheet = (x: number, z: number, kind: Kind) => { const t = tileAt(x, z), list = tiles.get(t) ?? {}; tiles.set(t, list); return (list[kind] ??= new Sheet()); };
  const spot = ([x, z]: XZ, up = 0) => [x, carriage(x, z) + up, z];
  /** A flat strip between two distances from the middle of a road, following the ground across as well. */
  const lay = (a: Station, b: Station, from: number, to: number, kind: Kind, size: number, up = 0, paint?: T.Color) => {
    const n = Math.max(1, Math.round((to - from) / 4)), out = sheet((a.x + b.x) / 2, (a.z + b.z) / 2, kind);
    for (let i = 0; i < n; i++) {
      const p = from + ((to - from) * i) / n, q = from + ((to - from) * (i + 1)) / n;
      out.quad(spot(shift(a, p), up), spot(shift(a, q), up), spot(shift(b, q), up), spot(shift(b, p), up), size, paint);
    }
  };
  /** A low wall along two points, `wide` across, standing on the ground. */
  const ledge = (a: Station, b: Station, side: number, wide: number, tall: number, paint: T.Color, top = paint) => {
    const out = sheet((a.x + b.x) / 2, (a.z + b.z) / 2, "stone"), l = side - wide / 2, r = side + wide / 2;
    const [al, ar, bl, br] = [spot(shift(a, l), -0.1), spot(shift(a, r), -0.1), spot(shift(b, l), -0.1), spot(shift(b, r), -0.1)], up = (p: number[]) => [p[0], p[1] + tall + 0.1, p[2]];
    out.quad(up(al), up(ar), up(br), up(bl), 2, top);
    out.quad(ar, br, up(br), up(ar), 2, paint);
    out.quad(bl, al, up(al), up(bl), 2, paint);
  };

  for (const { at, half, foot } of lanes) {
    for (let i = 1; i < at.length; i++) lay(at[i - 1], at[i], -half, half, foot ? "pavement" : "asphalt", 4, -0.01);
  }
  ways.forEach((way, r) => {
    const { at: all, half, middle, kind } = way;
    for (let i = 0; i < all.length - 1; i++) {
      const a = all[i], b = all[i + 1];
      // The quarter around Hafezieh draws its own streets
      if (inCore((a.x + b.x) / 2, (a.z + b.z) / 2)) continue;
      lay(a, b, -half, half, "asphalt", 5);
      if (way.paved) { lay(a, b, -half - PAVEMENT, -half, "pavement", 3.2, -0.02); lay(a, b, half, half + PAVEMENT, "pavement", 3.2, -0.02); }
      const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
      if (crossed(mx, mz, r, 1.5)) continue;
      // Dashes between lanes; solid lines at the edge of roads without a kerb
      const between = kind === "highway" ? [half / 2 + middle / 2] : middle ? [(half + middle) / 2] : [];
      if (i % 3 === 0) for (const line of between) for (const side of [-line, line]) lay(a, b, side - 0.075, side + 0.075, "paint", 1, 0.006, WHITE);
      if (!middle && (kind === "mountain" || i % 3 < (kind === "rural" ? 2 : 1))) lay(a, b, -0.075, 0.075, "paint", 1, 0.006, kind === "mountain" ? YELLOW : WHITE);
      if (!way.paved) for (const side of [-half + 0.25, half - 0.25]) lay(a, b, side - 0.07, side + 0.07, "paint", 1, 0.006, WHITE);
    }
  });
  for (const { from, to, low, green } of stones) {
    const l = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1, rx = -(to[1] - from[1]) / l, rz = (to[0] - from[0]) / l, a = { x: from[0], z: from[1], rx, rz, run: 0 }, b = { ...a, x: to[0], z: to[1] };
    ledge(a, b, 0, KERB, HIGH, ways[low].kind === "avenue" && !green ? PALE : green ? GREEN : PALE);
  }
  for (const { way: { kind, middle }, a, b, i } of strips) {
    if (kind === "highway") ledge(a, b, 0, 0.5, 0.85, CONCRETE);
    else {
      for (const side of [-middle + KERB / 2, middle - KERB / 2]) ledge(a, b, side, KERB, HIGH, i % 2 ? PALE : YELLOW);
      lay(a, b, -middle + KERB, middle - KERB, "stone", 2, 0.1, GRASS);
    }
  }

  // Roundabouts: a ring of asphalt round a green island with a rim of stone
  for (const { name, x, z, island, r } of rounds) {
    const n = 40, ring = (from: number, to: number, kind: Kind, size: number, up: number, paint?: T.Color) => {
      for (let i = 0; i < n; i++) for (let k = 0, m = Math.max(1, Math.round((to - from) / 4)); k < m; k++) {
        const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2], p = from + ((to - from) * k) / m, q = from + ((to - from) * (k + 1)) / m, on = (t: number, d: number) => spot([x + Math.cos(t) * d, z + Math.sin(t) * d], up);
        sheet(x, z, kind).quad(on(a, p), on(b, p), on(b, q), on(a, q), size, paint);
      }
    };
    ring(r - 0.1, r + PAVEMENT, "pavement", 3.2, -0.02);
    ring(0, r, "asphalt", 5, 0);
    const kerb = (d: number, wide: number, tall: number, paint: (i: number) => T.Color, open: boolean) => {
      for (let i = 0; i < n; i++) {
        const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2], p = (t: number): Station => ({ x: x + Math.cos(t) * d, z: z + Math.sin(t) * d, rx: Math.cos(t), rz: Math.sin(t), run: 0 }), m = p((a + b) / 2);
        if (open && ways.some(({ at: all, half }) => all.some((q) => Math.abs(q.x - m.x) < half + 1 && Math.hypot(q.x - m.x, q.z - m.z) < half + 0.6))) continue;
        ledge(p(b), p(a), 0, wide, tall, paint(i));
      }
    };
    kerb(r + KERB / 2, KERB, HIGH, (i) => (i % 2 ? GREEN : PALE), true);
    if (name === "Falakeh Gaz") continue;
    kerb(island - 0.2, 0.4, 0.17, (i) => (i % 2 ? PALE : STONE), false);
    ring(0, island - 0.3, "stone", 2, 0.12, GRASS);
  }

  // The runways, with the piano keys at both ends
  for (const strait of straits) strait.slice(0, -1).forEach((a, i) => {
    const b = strait[i + 1], far = (t: number): Station => ({ ...a, x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    for (let k = 0; k < 4; k++) lay(far(k / 4), far((k + 1) / 4), -runway.half + 4, runway.half - 4, "asphalt", 5);
    lay(far(0.1), far(0.6), -0.4, 0.4, "paint", 1, 0.006, WHITE);
    for (const side of [-runway.half + 5, runway.half - 5]) for (let k = 0; k < 4; k++) lay(far(k / 4), far((k + 1) / 4), side - 0.25, side + 0.25, "paint", 1, 0.006, WHITE);
    if (i === 0 || i === strait.length - 2) for (let k = -3; k < 4; k++) if (k) lay(far(0.2), far(0.9), k * 2.6 - 0.8, k * 2.6 + 0.8, "paint", 1, 0.008, WHITE);
  });

  const groups = new Map([...tiles].map(([tile, sheets]) => {
    const group = new T.Object3D();
    group.name = "Road tile";
    group.visible = false;
    for (const [kind, sheet] of Object.entries(sheets) as [Kind, Sheet][]) { const mesh = sheet.build(materials[kind]); mesh.userData.low = true; group.add(mesh); }
    root.add(group);
    return [tile, group];
  }));

  for (const span of spans) buildBridge(root, span, m);
  buildRiver(root, clock);
  return (tile: number, near: boolean) => { const group = groups.get(tile); if (group) group.visible = near; };
}

/** A bridge of brick or concrete on arches, with parapets and lanterns on the posts. */
function buildBridge(root: T.Object3D, { name, at: all, half, n, bay, level, gap }: (typeof spans)[number], m: StreetMaterials) {
  const old = /Karim|Hafez|Delgosha/.test(name), wall = shade(old ? 0xc99f6c : 0xcac4b8), dark = shade(old ? 0xa9804f : 0xa8a297), cap = shade(old ? 0xe6d3ae : 0xe4dfd4), out = new Sheet();
  /** Lower edge of the bridge: a flat arch between two piers. */
  const under = (run: number) => { const t = ((run / bay) % 1) * 2 - 1; return level(run) - 0.85 - 2.7 * (1 - Math.sqrt(Math.max(0, 1 - t * t * 0.985))); };
  const p = (s: Station, side: number, y: number) => { const [x, z] = shift(s, side); return [x, y, z]; };
  for (let i = 0; i < all.length - 1; i++) {
    const a = all[i], b = all[i + 1], [ha, hb, ua, ub] = [level(a.run), level(b.run), under(a.run), under(b.run)];
    for (const s of [-1, 1]) {
      if (gap(i, s)) continue;
      const e = s * half, inner = s * (half - 0.3), face = (x: number[], y: number[], z: number[], w: number[], paint: T.Color) => (s > 0 ? out.quad(x, y, z, w, 2, paint) : out.quad(y, x, w, z, 2, paint));
      face(p(a, e, ua), p(b, e, ub), p(b, e, hb + PARAPET - 0.12), p(a, e, ha + PARAPET - 0.12), wall);
      face(p(b, inner, hb - 0.1), p(a, inner, ha - 0.1), p(a, inner, ha + PARAPET - 0.12), p(b, inner, hb + PARAPET - 0.12), wall);
      const [l, r] = [Math.min(e, inner) - 0.06, Math.max(e, inner) + 0.06];
      out.quad(p(a, l, ha + PARAPET), p(a, r, ha + PARAPET), p(b, r, hb + PARAPET), p(b, l, hb + PARAPET), 2, cap);
      for (const q of [l, r]) (q === r ? out.quad(p(a, q, ha + PARAPET - 0.12), p(b, q, hb + PARAPET - 0.12), p(b, q, hb + PARAPET), p(a, q, ha + PARAPET), 2, cap) : out.quad(p(b, q, hb + PARAPET - 0.12), p(a, q, ha + PARAPET - 0.12), p(a, q, ha + PARAPET), p(b, q, hb + PARAPET), 2, cap));
      // A string course along the deck
      face(p(a, e + s * 0.05, ha - 0.35), p(b, e + s * 0.05, hb - 0.35), p(b, e + s * 0.05, hb - 0.1), p(a, e + s * 0.05, ha - 0.1), cap);
    }
    out.quad(p(b, -half, ub), p(b, half, ub), p(a, half, ua), p(a, -half, ua), 2, dark);
  }
  const mesh = out.build(m.painted);
  mesh.name = name;
  mesh.castShadow = true;
  root.add(mesh);
  // Piers with a pointed breakwater upstream and downstream
  const parts: T.BufferGeometry[] = [];
  for (let i = 1; i < n; i++) {
    const s = all[Math.min(all.length - 1, Math.round((i * bay) / (all[1].run - all[0].run)))], top = level(s.run) - 0.85, foot = soil(s.x, s.z) - 2.5, shape = new T.Shape();
    for (const [u, v] of [[-half - 1.1, 0], [-half - 0.1, -0.75], [half + 0.1, -0.75], [half + 1.1, 0], [half + 0.1, 0.75], [-half - 0.1, 0.75]]) shape.lineTo(u, v);
    parts.push(at(new T.ExtrudeGeometry(shape, { depth: top - 1.6 - foot, bevelEnabled: false }).rotateX(-Math.PI / 2), 0, 0, 0, -Math.atan2(s.rz, s.rx)).translate(s.x, foot, s.z));
    parts.push(at(new T.BoxGeometry(half * 2 - 0.05, 2.2, 1.2), 0, 0, 0, -Math.atan2(s.rz, s.rx)).translate(s.x, top - 1.1, s.z));
  }
  for (const part of parts) {
    const pier = new T.Mesh(tint(part, wall), m.painted);
    pier.castShadow = pier.receiveShadow = true;
    root.add(pier);
  }
}

/** What water is left in summer, winding over the gravel and swallowed by it here and there. */
function buildRiver(root: T.Object3D, clock: Clock) {
  const position: number[] = [], inner: number[] = [], extent: number[] = [], index: number[] = [], n = course.length - 1;
  course.forEach((p, i) => {
    const wide = wideness(p.run), y = bed[Math.round((i / n) * (bed.length - 1))] + 0.12;
    [-1, 0, 1].forEach((s) => { const [x, z] = shift(p, s * wide); position.push(x, y, z); inner.push(s * wide, 0); extent.push(wide, 1e4); });
    if (i < n) for (const s of [0, 1]) { const o = i * 3 + s; index.push(o, o + 1, o + 3, o + 1, o + 4, o + 3); }
  });
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute("inner", new T.Float32BufferAttribute(inner, 2));
  geometry.setAttribute("extent", new T.Float32BufferAttribute(extent, 2));
  geometry.setIndex(index);
  const water = new T.Mesh(geometry, waterMaterial(clock).clone());
  // The clone shares the clock and the light of all other water
  Object.assign(water.material.uniforms, { ...waterMaterial(clock).uniforms });
  water.material.side = T.DoubleSide;
  water.name = "Khoshk River";
  water.userData.low = true;
  root.add(water);
}
