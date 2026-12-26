import * as T from "three";
import type { Block, City } from "../city";
import { archWall, at, merge, random, solid, worldUV, type Clock, type Place } from "../../environment/kit";
import { plantFruitTrees, plantRoses, plantSpires } from "../../environment/lowpoly";
import { Model } from "../../environment/model";
import { buildWater } from "../../environment/water";
import { box, rect } from "./east";
import type { StreetMaterials } from "./neighborhood";
import { groundShape, type XZ } from "./street";

// Afif Abad Garden, after photographs: a Qajar mansion of two storeys whose columned porch looks over a pool and down a walk
// between cypresses. The real garden is about 127,000 square meters, far larger than its plot at this scale. Laid out around
// its own middle, with the gate on the +z side.
const X = 28.5, Z = 25.5, WALL = 2.6, GATE = 2.4;
const HOUSE = { x: 13, back: -21.5, front: -11.5, porch: -8.2, low: 4.2, high: 4 };
const POOL = { x: 0, z: -2.2, width: 13, length: 5.4 }, CHANNEL = { x: 0, z: 12.4, width: 1.3, length: 19 };
/** Round columns of the porch. The middle stays open for the steps. */
const COLUMNS = [-12.2, -9.4, -6.6, -3.4, 3.4, 6.6, 9.4, 12.2];
const LAWNS = [-1, 1].flatMap((s) => [rect(s * 6.2, s * 26, 2.8, 23), rect(s * 16, s * 26, -20, 0)]);
const SPIRES: XZ[] = [], FRUIT: XZ[] = [];
for (const s of [-1, 1]) {
  for (let z = 4; z < 23; z += 3.7) SPIRES.push([s * 7.4, z]);
  for (let z = -20; z < 24; z += 5.5) SPIRES.push([s * 26.6, z]);
  for (const x of [12, 17, 22]) for (const z of [7, 13, 19]) FRUIT.push([s * x, z]);
  for (const z of [-16, -10, -4]) FRUIT.push([s * 21, z]);
}

/** The way in and along the channel to the pool, for visitors. */
const WALK: XZ[] = [[0, 27.4], [0, 23.4], [3.6, 22.4], [3.6, 1.8], [0, 1.6]];
export const AFIF = { walk: WALK, width: 58, depth: 52, terrace: [0, 3] as XZ, door: [0, 27.4] as XZ };
export const afifBlocks: Block[] = [
  box(-X - 0.2, X + 0.2, -Z - 0.2, -Z + 0.2), ...[-1, 1].flatMap((s) => [box(s * (X - 0.2), s * (X + 0.2), -Z, Z), box(s * GATE, s * X, Z - 0.3, Z + 0.3)]),
  box(-HOUSE.x, HOUSE.x, HOUSE.back, HOUSE.front), ...COLUMNS.map((x) => ({ x, z: HOUSE.porch, radius: 0.3 })),
  { ...box(-HOUSE.x - 0.3, HOUSE.x + 0.3, HOUSE.front, HOUSE.porch + 0.6, 0.4) },
  ...[POOL, CHANNEL].map(({ x, z, width, length }) => ({ ...box(x - width / 2 - 0.3, x + width / 2 + 0.3, z - length / 2 - 0.3, z + length / 2 + 0.3, 0.28), basin: { rim: 0.3, floor: -0.05 } })),
  ...[...SPIRES, ...FRUIT].map(([x, z]) => ({ x, z, radius: 0.22 })),
];
export const afifMap: City["map"] = [
  { kind: "garden", points: rect(-X, X, -Z, Z) }, ...LAWNS.map((points) => ({ kind: "park" as const, points })),
  ...[POOL, CHANNEL].map(({ x, z, width, length }) => ({ kind: "water" as const, points: rect(x - width / 2, x + width / 2, z - length / 2, z + length / 2) })),
  { kind: "landmark", points: rect(-HOUSE.x, HOUSE.x, HOUSE.back, HOUSE.front) },
];

export function buildAfifabad(parent: T.Object3D, m: StreetMaterials, clock: Clock) {
  const rnd = random(1863), k = new Model(), brick: T.BufferGeometry[] = [], stone: T.BufferGeometry[] = [];
  const cream = 0xf3e8d2, blue = 0x2c74a8, turquoise = 0x3aa3ad, dark = 0x33404a, wood = 0x7a4a2c, { x: half, back, front, porch, low, high } = HOUSE, eaves = low + high;
  const slab = (x0: number, x1: number, z0: number, z1: number, y: number, h: number) => new T.BoxGeometry(Math.abs(x1 - x0), h, Math.abs(z1 - z0)).translate((x0 + x1) / 2, y + h / 2, (z0 + z1) / 2);

  // Garden wall with blind arches, and the gate
  const run = (x0: number, x1: number, z0: number, z1: number) => { brick.push(slab(x0, x1, z0, z1, 0, WALL)); k.box(Math.min(x0, x1) - 0.12, Math.max(x0, x1) + 0.12, z0 - 0.12, z1 + 0.12, WALL, 0.16, cream); };
  run(-X - 0.2, X + 0.2, -Z - 0.2, -Z + 0.2);
  for (const s of [-1, 1]) {
    run(s > 0 ? X - 0.2 : -X - 0.2, s > 0 ? X + 0.2 : -X + 0.2, -Z, Z);
    run(s > 0 ? GATE + 1 : -X, s > 0 ? X : -GATE - 1, Z - 0.25, Z + 0.25);
    for (let i = 0; i < 7; i++) brick.push(at(archWall(2.9, 2.3, 0.12, { width: 1.8, spring: 1.1, rise: 0.7 }), s * (5.4 + i * 3.3), 0, Z + 0.24));
    k.add(at(new T.BoxGeometry(0.1, 3, 1.9), s * (GATE - 0.08), 1.5, Z - 1.2), wood).dome(s * 3.6, Z, 6.2, 0.5, 1.4, turquoise, 12);
  }
  brick.push(at(archWall(8.2, 5.9, 1, { width: GATE * 2, spring: 2.5, rise: 1.7 }), 0, 0, Z - 0.5));
  k.box(-4.3, 4.3, Z - 0.7, Z + 0.7, 5.9, 0.3, cream).box(-3.4, 3.4, Z + 0.5, Z + 0.62, 4.75, 0.7, blue);

  // Ground: paving, lawns with a stone edge
  stone.push(worldUV(slab(-29, 29, -26, 26, -0.38, 0.4), 3));
  const lawn = m.lawn.clone();
  Object.assign(lawn, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  solid(parent, merge(LAWNS.map((points) => groundShape(points[0][0] < points[1][0] ? points : [...points].reverse(), 0.05, 3))), lawn, false);
  for (const points of LAWNS) { const xs = points.map(([x]) => x), zs = points.map(([, z]) => z), [a, b, c, d] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]; for (const [x0, x1, z0, z1] of [[a, b, c - 0.1, c + 0.1], [a, b, d - 0.1, d + 0.1], [a - 0.1, a + 0.1, c, d], [b - 0.1, b + 0.1, c, d]]) k.box(x0, x1, z0, z1, 0, 0.14, 0xe5d3b4); }
  for (const { x, z, width, length } of [POOL, CHANNEL]) {
    const rx = width / 2 + 0.15, rz = length / 2 + 0.15;
    for (const s of [-1, 1]) stone.push(slab(x + s * rx - 0.15, x + s * rx + 0.15, z - rz - 0.15, z + rz + 0.15, 0, 0.28), slab(x - width / 2, x + width / 2, z + s * rz - 0.15, z + s * rz + 0.15, 0, 0.28));
  }
  buildWater(parent, clock, 0.18, [POOL, CHANNEL]);

  // The mansion: brick between bands of pale stone, arched windows with coloured fanlights
  brick.push(slab(-half, half, back, front, 0, eaves));
  k.box(-half - 0.1, half + 0.1, back - 0.1, front + 0.1, 0, 0.7, 0xcdbb9d).box(-half - 0.12, half + 0.12, back - 0.12, front + 0.1, low - 0.15, 0.32, cream);
  const windowed = (x: number, z: number, turn: number, wide: number, y: number, tall: number) => {
    const put = (geo: T.BufferGeometry) => at(geo, x, y, z, turn), arch = { width: wide, spring: tall - wide * 0.6, rise: wide * 0.5 };
    k.add(put(archWall(wide + 0.7, tall + 0.35, 0.16, arch)), cream).add(put(new T.PlaneGeometry(wide, tall).translate(0, tall / 2, 0.03)), dark, rnd() < 0.6 ? 0.7 : 0.15);
    for (const d of [-wide / 2 + 0.05, 0, wide / 2 - 0.05]) k.add(put(new T.BoxGeometry(0.09, tall - 0.5, 0.06).translate(d, tall / 2 - 0.2, 0.07)), 0xf7f1e4);
    [0xd8323a, 0xf0b32a, 0x2f7fc4, 0x2f9e58].forEach((paint, i) => k.add(put(new T.CircleGeometry(wide * 0.32, 5, (i * Math.PI) / 4, Math.PI / 4).translate(0, arch.spring, 0.06)), paint, 0.8));
  };
  for (const [y, tall] of [[0.75, 2.8], [low + 0.35, 2.9]]) {
    for (const x of [-10.8, -8, -5.2, 5.2, 8, 10.8]) windowed(x, front, 0, 1.6, y, tall);
    for (let i = 0; i < 6; i++) windowed(-11 + i * 4.4, back, Math.PI, 1.5, y, tall);
    for (const s of [-1, 1]) for (const z of [-19, -16.5, -14]) windowed(s * half, z, (s * Math.PI) / 2, 1.4, y, tall);
  }
  windowed(0, front, 0, 2.6, 0.45, 3.2);
  windowed(0, front, 0, 3.4, low + 0.35, 3.1);

  // The porch: a deck on each floor, tall columns with flower capitals, railings, and a carved gable in the middle
  stone.push(slab(-half - 0.3, half + 0.3, front, porch + 0.6, 0, 0.4), slab(-3, 3, porch + 0.6, porch + 1.1, 0, 0.27), slab(-3.2, 3.2, porch + 1.1, porch + 1.6, 0, 0.14));
  k.box(-half - 0.2, half + 0.2, front, porch + 0.45, low - 0.05, 0.3, cream).box(-half - 0.4, half + 0.4, front - 0.1, porch + 0.7, eaves - 0.1, 0.5, cream);
  for (const x of COLUMNS) for (const [y, tall] of [[0.4, low - 0.45], [low + 0.25, high - 0.35]]) {
    k.box(x - 0.32, x + 0.32, porch - 0.32, porch + 0.32, y, 0.35, cream).post(x, porch, y + 0.35, tall - 0.85, 0.2, 0.17, 0xf6f0e2, 14);
    for (let i = 0; i < 3; i++) k.post(x, porch, y + tall - 0.55 + i * 0.18, 0.19, 0.19 + i * 0.07, 0.25 + i * 0.08, i % 2 ? turquoise : cream, 10);
  }
  for (let i = 0; i < COLUMNS.length - 1; i++) {
    const a = COLUMNS[i] + 0.2, b = COLUMNS[i + 1] - 0.2;
    k.box(a, b, porch - 0.05, porch + 0.05, low + 1.15, 0.08, cream);
    for (let x = a + 0.15; x < b; x += 0.32) k.post(x, porch, low + 0.25, 0.9, 0.06, 0.05, cream, 6);
  }
  const gable = new T.Shape();
  gable.moveTo(-4.6, 0); gable.quadraticCurveTo(-2.9, 0.3, -2.4, 1.6); gable.quadraticCurveTo(-1.5, 3.1, 0, 3.2); gable.quadraticCurveTo(1.5, 3.1, 2.4, 1.6); gable.quadraticCurveTo(2.9, 0.3, 4.6, 0); gable.closePath();
  k.add(at(new T.ExtrudeGeometry(gable, { depth: 0.5, bevelEnabled: false, curveSegments: 10 }), 0, eaves + 0.4, porch), cream);
  k.add(at(new T.ShapeGeometry(gable, 10).scale(0.78, 0.76, 1), 0, eaves + 0.56, porch + 0.52), blue);
  for (let i = 0; i < 9; i++) { const a = (i / 8) * Math.PI; k.add(at(new T.OctahedronGeometry(0.22).scale(1, 1.4, 0.3), Math.cos(a) * 1.35, eaves + 1.15 + Math.sin(a) * 1.05, porch + 0.56), i % 2 ? 0xe9c468 : 0xd9567f, 0.3); }
  k.box(-half - 0.3, half + 0.3, back - 0.3, front, eaves, 0.35, cream).box(-half + 0.2, half - 0.2, back + 0.2, front, eaves + 0.35, 0.1, 0xb9a88c);
  for (const s of [-1, 1]) for (const x of [half - 0.4, half - 5]) k.post(s * x, porch, eaves + 0.4, 0.8, 0.16, 0.12, cream, 8).dome(s * x, porch, eaves + 1.2, 0.26, 1.3, turquoise, 10);

  const place = (list: XZ[], small: number, large: number): Place[] => list.map(([x, z]) => ({ x, z, turn: rnd() * 6, scale: small + rnd() * (large - small) }));
  plantSpires(parent, m.leafy, m.painted, place(SPIRES, 0.95, 1.3));
  plantFruitTrees(parent, m.leafy, m.painted, place(FRUIT, 0.9, 1.15));
  const roses: Place[] = [];
  for (const s of [-1, 1]) for (let z = 3.4; z < 22.4; z += 0.95) roses.push({ x: s * 5.6, y: 0.02, z, turn: rnd() * 6, scale: 0.65 + rnd() * 0.25 });
  plantRoses(parent, m.leafy, m.petals, roses);
  solid(parent, worldUV(merge(brick), 2), m.buff);
  solid(parent, worldUV(merge(stone), 3), m.stone);
  k.build(parent, m.homes);
}
