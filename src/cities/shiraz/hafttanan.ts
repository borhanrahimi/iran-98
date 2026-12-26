import * as T from "three";
import type { Block, City } from "../city";
import { block } from "../../environment/architecture";
import { at, merge, random, solid, tint, worldUV, type Place } from "../../environment/kit";
import { plantFruitTrees, plantRoses, plantSpires } from "../../environment/lowpoly";
import type { StreetMaterials } from "./neighborhood";
import { groundShape, type XZ } from "./street";

// Haft Tanan, the garden of the seven unnamed graves, on the hillside just east of Hafezieh as in the real city. Its walk
// leaves the east street where the crossing opens. The planting and the small terrace are invented.
const G = { west: 38, east: 84, north: -61, south: -12, walk: -36.5 }, WALL = 2.2;
const rect = (x0: number, x1: number, z0: number, z1: number): XZ[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const box = (x0: number, x1: number, z0: number, z1: number, top: number): Block => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, width: x1 - x0, depth: z1 - z0, turn: 0, top });
const WALLS = [
  box(G.west, G.east, G.north - 0.2, G.north + 0.2, WALL), box(G.west, G.east, G.south - 0.2, G.south + 0.2, WALL), box(G.east - 0.2, G.east + 0.2, G.north, G.south, WALL),
  box(G.west - 0.2, G.west + 0.2, G.north, G.walk - 2.4, WALL), box(G.west - 0.2, G.west + 0.2, G.walk + 2.4, G.south, WALL),
];
/** Seven slabs in a row across the end of the walk. */
const GRAVES = Array.from({ length: 7 }, (_, i) => box(71.4, 73.6, G.walk - 9.5 + i * 3 - 0.45 + 0.5, G.walk - 9.5 + i * 3 + 0.45 + 0.5, 0.36));
const TERRACE = rect(68, 78, G.walk - 12, G.walk + 12), LAWNS = [rect(40, 66, G.north + 2, G.walk - 2.6), rect(40, 66, G.walk + 2.6, G.south - 2)];
const ORANGES: XZ[] = [], SPIRES: XZ[] = [];
for (let x = 44; x < 66; x += 6.5) for (const z of [-56, -49.5, -23.5, -17]) ORANGES.push([x, z]);
for (let x = 42; x < 67; x += 4.6) for (const s of [-1, 1]) SPIRES.push([x, G.walk + s * 3.8]);
for (let z = G.north + 4; z < G.south - 2; z += 5) SPIRES.push([81.4, z]);

export const haftTananBlocks: Block[] = [...WALLS, ...GRAVES, ...[...ORANGES, ...SPIRES].map(([x, z]) => ({ x, z, radius: 0.2 }))];
export const haftTananMap: City["map"] = [
  { kind: "garden", points: rect(G.west, G.east, G.north, G.south) }, ...LAWNS.map((points) => ({ kind: "park" as const, points })),
  { kind: "paved", points: rect(26.8, 70, G.walk - 2.2, G.walk + 2.2) }, { kind: "paved", points: TERRACE },
];
export const HAFT_TANAN = { terrace: [69.6, G.walk] as XZ };

export function buildHaftTanan(parent: T.Object3D, m: StreetMaterials) {
  const rnd = random(777), own = (list: XZ[], low: number, high: number): Place[] => list.map(([x, z]) => ({ x, z, turn: rnd() * 6, scale: low + rnd() * (high - low) }));
  const layer = (material: T.Material, step: number) => Object.assign(material.clone(), { onBeforeCompile: material.onBeforeCompile, customProgramCacheKey: material.customProgramCacheKey, polygonOffset: true, polygonOffsetFactor: -step, polygonOffsetUnits: -3 * step });
  solid(parent, groundShape(rect(G.west, G.east, G.north, G.south), 0.006, 5), layer(m.earth, 1), false);
  solid(parent, merge(LAWNS.map((points) => groundShape(points, 0.03, 4))), layer(m.lawn, 2), false);
  solid(parent, merge([groundShape(rect(28, 70, G.walk - 2.2, G.walk + 2.2), 0.02, 4), groundShape(TERRACE, 0.03, 4)]), layer(m.paving, 3), false);
  solid(parent, worldUV(merge(WALLS.flatMap(({ x, z, width = 0, depth = 0 }) => [at(block(width, WALL - 0.12, depth), x, 0, z), at(block(width + 0.16, 0.12, depth + 0.16), x, WALL - 0.12, z)])), 2), m.buff);
  solid(parent, worldUV(merge(GRAVES.flatMap(({ x, z, width = 0, depth = 0 }) => [at(block(width + 0.3, 0.1, depth + 0.3), x, 0.02, z), at(block(width, 0.26, depth), x, 0.1, z)])), 2), m.stone);
  // Two gate piers with turquoise caps
  for (const s of [-1, 1]) {
    solid(parent, worldUV(at(block(0.8, 3.1, 0.8), G.west, 0, G.walk + s * 2.5), 2), m.buff);
    solid(parent, tint(at(block(0.96, 0.18, 0.96), G.west, 3.1, G.walk + s * 2.5), 0x2f8fa0), m.painted);
  }
  plantFruitTrees(parent, m.leafy, m.painted, own(ORANGES, 0.95, 1.2));
  plantSpires(parent, m.leafy, m.painted, own(SPIRES, 0.85, 1.25));
  plantRoses(parent, m.leafy, m.petals, Array.from({ length: 60 }, (_, i) => ({ x: 41 + (i >> 1) * 0.84, y: 0.03, z: G.walk + (i % 2 ? 2.9 : -2.9), scale: 0.85 + rnd() * 0.3, turn: rnd() * 6 })));
}
