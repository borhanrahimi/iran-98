import * as T from "three";
import type { Block, City } from "../city";
import { archWall, at, merge, random, solid, tint, worldUV, type Clock, type Place } from "../../environment/kit";
import { plantFruitTrees, plantPalms, plantRoses, plantSpires } from "../../environment/lowpoly";
import { Model } from "../../environment/model";
import * as tex from "../../environment/textures";
import { buildWater, jet } from "../../environment/water";
import { box, PLOTS, rect } from "./east";
import type { StreetMaterials } from "./neighborhood";
import { SITES } from "./plan";
import { groundShape, type XZ } from "./street";

// Eram Garden: a water channel between cypresses leads to the Qajar mansion and the wide pool that mirrors it.
// After photographs of the real garden, which is many times larger.
const { west, east, north, south } = PLOTS.eram, MID = (west + east) / 2, GATE = 2.6;
const CHANNEL = { x: MID, z: 41.5, width: 1.8, length: 23 }, POOL = { x: MID, z: 60.5, width: 17, length: 8 };
/** The mansion looks north, over the pool. */
const HOUSE = { half: 13, front: 69.5, back: 79, floors: [4.6, 4.3], hall: 3.1 };
const rim = ({ x, z, width, length }: typeof POOL, top: number): Block => ({ ...box(x - width / 2 - 0.35, x + width / 2 + 0.35, z - length / 2 - 0.35, z + length / 2 + 0.35, top), basin: { rim: 0.33, floor: -0.08 } });
const side = (list: XZ[]): XZ[] => list.flatMap(([x, z]): XZ[] => [[MID + x, z], [MID - x, z]]);
const SPIRES = side([28.5, 33, 37.5, 42, 46.5, 51].map((z): XZ => [5.2, z]).concat([[15.8, 68], [17.6, 74.5]]));
const FRUIT = side([[10, 31], [13.6, 36], [10, 41], [13.6, 46], [10, 51], [16.6, 41]]);
const PALMS = side([[11.6, 57], [11.6, 64]]), COLUMNS = side([[1.05, HOUSE.front + 0.5]]);
const LAWNS = [-1, 1].flatMap((s) => [rect(MID + s * 6.4, MID + s * 18.6, 27, 39), rect(MID + s * 6.4, MID + s * 18.6, 41, 53)]);
const H = HOUSE;

const localBlocks: Block[] = [
  box(west, west + 0.5, north, south), box(east - 0.5, east, north, south), box(west, east, south - 0.5, south),
  box(west, MID - GATE, north - 0.35, north + 0.35), box(MID + GATE, east, north - 0.35, north + 0.35),
  rim(CHANNEL, 0.22), rim(POOL, 0.34),
  // The open hall in the middle can be walked into, over three low steps
  ...[0, 1, 2].map((i) => box(MID - H.hall - 0.9, MID + H.hall + 0.9, H.front - 1.2 + i * 0.4, H.front + 4.4, 0.2 * (i + 1))),
  box(MID - H.half, MID - H.hall, H.front, H.back), box(MID + H.hall, MID + H.half, H.front, H.back), box(MID - H.hall, MID + H.hall, H.front + 4.4, H.back),
  ...[...SPIRES, ...FRUIT, ...PALMS].map(([x, z]) => ({ x, z, radius: 0.2 })), ...COLUMNS.map(([x, z]) => ({ x, z, radius: 0.24 })),
];
export const eramBlocks = SITES.eram.blocks(localBlocks);
const localMap: City["map"] = [
  { kind: "garden", points: rect(west, east, north - 0.4, south) }, ...LAWNS.map((points) => ({ kind: "park" as const, points })),
  ...[CHANNEL, POOL].map(({ x, z, width, length }) => ({ kind: "water" as const, points: rect(x - width / 2, x + width / 2, z - length / 2, z + length / 2) })),
  { kind: "landmark", points: rect(MID - H.half, MID + H.half, H.front, H.back) }, { kind: "garden", points: rect(MID - H.hall, MID + H.hall, H.front - 0.2, H.front + 4.4) },
];
export const eramMap = SITES.eram.map(localMap);
export const ERAM = { heart: SITES.eram.point([MID + 4.2, 55]), gardener: SITES.eram.point([MID - 3.4, 30.5]) };

export function buildEram(parent: T.Object3D, m: StreetMaterials, clock: Clock) {
  const root = new T.Object3D(), rnd = random(1282), k = new Model(), brick: T.BufferGeometry[] = [], tiled: T.BufferGeometry[] = [], stone: T.BufferGeometry[] = [];
  root.name = "Eram Garden";
  parent.add(SITES.eram.place(root));
  const cream = 0xf3e8d2, blue = 0x2c74a8, turquoise = 0x3aa3ad, dark = 0x33404a, wood = 0x7a4a2c;
  const slab = (x0: number, x1: number, z0: number, z1: number, y: number, h: number) => new T.BoxGeometry(x1 - x0, h, z1 - z0).translate((x0 + x1) / 2, y + h / 2, (z0 + z1) / 2);

  // Walls, and an arched gate on the road
  for (const [x0, x1, z0, z1] of [[west, west + 0.5, north, south], [east - 0.5, east, north, south], [west, east, south - 0.5, south], [west, MID - GATE - 1.6, north - 0.3, north + 0.3], [MID + GATE + 1.6, east, north - 0.3, north + 0.3]]) {
    brick.push(slab(x0, x1, z0, z1, 0, 2.7));
    k.box(x0 - 0.12, x1 + 0.12, z0 - 0.12, z1 + 0.12, 2.7, 0.16, cream);
  }
  brick.push(worldUV(at(archWall(8.6, 6.4, 1.1, { width: GATE * 2, spring: 2.7, rise: 1.9 }), MID, 0, north - 0.55), 1));
  tiled.push(worldUV(at(archWall(7.4, 5.6, 0.1, { width: GATE * 2 + 0.3, spring: 2.8, rise: 2.0 }).rotateY(Math.PI), MID, 0.2, north - 0.52), 1.8));
  k.box(MID - 4.5, MID + 4.5, north - 0.75, north + 0.75, 6.4, 0.3, cream);
  for (const s of [-1, 1]) k.dome(MID + s * 3.8, north, 6.7, 0.55, 1.4, turquoise, 12).add(at(new T.BoxGeometry(0.1, 3.1, 1.9), MID + s * (GATE - 0.1), 1.55, north + 1.3), wood);

  // Paths, lawns and hedged beds
  solid(root, groundShape(rect(west, east, north, south), 0.004, 4), m.paving, false);
  const lawn = m.lawn.clone();
  Object.assign(lawn, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  solid(root, merge(LAWNS.map((points) => groundShape(points, 0.03, 3))), lawn, false);
  for (const points of LAWNS) { const xs = points.map(([x]) => x), zs = points.map(([, z]) => z), [a, b, c, d] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]; for (const [x0, x1, z0, z1] of [[a, b, c - 0.1, c + 0.1], [a, b, d - 0.1, d + 0.1], [a - 0.1, a + 0.1, c, d], [b - 0.1, b + 0.1, c, d]]) k.box(x0, x1, z0, z1, 0, 0.14, 0xe5d3b4); }

  // Tiled channel and pool with jets
  for (const [{ x, z, width, length }, top] of [[CHANNEL, 0.22], [POOL, 0.34]] as const) {
    const rx = width / 2 + 0.175, rz = length / 2 + 0.175;
    for (const s of [-1, 1]) {
      stone.push(slab(x + s * rx - 0.175, x + s * rx + 0.175, z - rz - 0.175, z + rz + 0.175, 0, top), slab(x - width / 2, x + width / 2, z + s * rz - 0.175, z + s * rz + 0.175, 0, top));
      k.box(x + s * width / 2 - 0.02, x + s * width / 2 + 0.02, z - length / 2, z + length / 2, -0.1, top + 0.08, turquoise).box(x - width / 2, x + width / 2, z + s * length / 2 - 0.02, z + s * length / 2 + 0.02, -0.1, top + 0.08, turquoise);
    }
  }
  buildWater(root, clock, 0.12, [CHANNEL]);
  buildWater(root, clock, 0.24, [POOL]);
  const spray: T.BufferGeometry[] = [], spurt = (x: number, z: number, h: number, y: number) => {
    k.post(x, z, y - 0.1, 0.16, 0.07, 0.05, 0xc99a45, 8);
    spray.push(jet(x, y, z, h));
  };
  for (let z = 32; z < 52; z += 2.4) spurt(MID, z, 0.75, 0.14);
  for (const [x, z] of side([[2, 60.5], [5, 60.5]])) spurt(x, z, 1.7, 0.26);
  solid(root, merge(spray), new T.MeshLambertMaterial({ color: 0xe3f6fb, transparent: true, opacity: 0.5, depthWrite: false, side: T.DoubleSide }), false);

  // The mansion: two storeys of arched windows either side of a high columned porch, under three painted gables
  const f = H.front, [low, high] = H.floors, eaves = low + high, wingFrom = H.hall, wing = H.half - H.hall;
  for (const s of [-1, 1]) {
    const x0 = Math.min(MID + s * wingFrom, MID + s * H.half), x1 = Math.max(MID + s * wingFrom, MID + s * H.half);
    brick.push(slab(x0, x1, f, H.back, 0, eaves));
    k.box(x0 - 0.05, x1 + 0.05, f - 0.12, f, 0, 0.75, 0xcdbb9d).box(x0 - 0.05, x1 + 0.05, f - 0.16, f, low - 0.18, 0.34, cream).box(x0 - 0.12, x1 + 0.12, f - 0.3, f + 0.2, eaves, 0.36, cream);
    const n = 4, step = wing / n;
    for (let i = 0; i < n; i++) for (const [y, h] of [[0.75, low - 1.1], [low + 0.16, high - 0.5]]) {
      const x = x0 + (i + 0.5) * step, w = step - 0.86, arch = { width: w, spring: h - w * 0.62, rise: w * 0.5 };
      // Tile round every window, sashes of coloured glass in the fanlight
      tiled.push(worldUV(at(archWall(step - 0.14, h, 0.14, arch).rotateY(Math.PI), x, y, f), 1.5));
      k.add(at(new T.PlaneGeometry(w, h).rotateY(Math.PI), x, y + h / 2, f - 0.02), dark, rnd() < 0.5 ? 0.7 : 0.2);
      for (const d of [-w / 2 + 0.05, 0, w / 2 - 0.05]) k.box(x + d - 0.05, x + d + 0.05, f - 0.09, f - 0.02, y, h - 0.4, cream);
      k.box(x - w / 2, x + w / 2, f - 0.09, f - 0.02, y + arch.spring - 0.1, 0.1, cream).box(x - w / 2, x + w / 2, f - 0.09, f - 0.02, y + h * 0.3, 0.06, cream);
      [0xd8323a, 0xf0b32a, 0x2f7fc4, 0x2f9e58].forEach((paint, j) => k.add(at(new T.CircleGeometry(w * 0.3, 5, (j * Math.PI) / 4, Math.PI / 4).rotateY(Math.PI), x, y + arch.spring + 0.02, f - 0.05), paint, 0.8));
    }
    // Round tower-like ends, as on the real house
    k.post(MID + s * H.half, f + 0.35, 0, eaves + 0.3, 0.5, 0.5, 0xe2cba6, 14).dome(MID + s * H.half, f + 0.35, eaves + 0.3, 0.62, 1.1, turquoise, 14);
    for (let i = 0; i < 4; i++) k.post(MID + s * H.half, f + 0.35, 1.2 + i * 2, 0.24, 0.54, 0.54, i % 2 ? blue : turquoise, 14);
  }
  // Porch: steps, two tall columns, and a hall of mirrors behind them
  const deep = f + 4.4;
  for (const i of [0, 1, 2]) stone.push(slab(MID - H.hall - 0.9, MID + H.hall + 0.9, f - 1.2 + i * 0.4, i === 2 ? deep : f - 0.8 + i * 0.4, 0, 0.2 * (i + 1)));
  brick.push(slab(MID - H.hall, MID + H.hall, deep, H.back, 0, eaves));
  for (const [x, z] of COLUMNS) {
    k.post(x, z, 0.6, 0.35, 0.34, 0.26, cream, 12).post(x, z, 0.95, eaves - 2.1, 0.2, 0.16, 0xf6f0e2, 14);
    for (let i = 0; i < 3; i++) k.post(x, z, eaves - 1.15 + i * 0.28, 0.28, 0.18 + i * 0.1, 0.26 + i * 0.1, i % 2 ? turquoise : cream, 10);
  }
  k.box(MID - H.hall, MID + H.hall, f, deep, eaves - 0.3, 0.3, cream).box(MID - H.hall - 0.1, MID + H.hall + 0.1, f - 0.3, f + 0.3, eaves - 0.3, 0.7, cream);
  tiled.push(worldUV(slab(MID - H.hall, MID + H.hall, deep - 0.06, deep, 0.6, 2.0), 1.7));
  for (let i = 0; i < 11; i++) for (let j = 0; j < 9; j++) k.add(at(new T.OctahedronGeometry(0.3).scale(1, 1, 0.22), MID + (i - 5) * 0.56, 3.1 + j * 0.56, deep - 0.06), [0xdfeaf0, 0xb9d3df, 0xf4f1e4][(i + j * 2) % 3], 0.5);
  k.add(at(new T.TorusGeometry(0.7, 0.05, 6, 18).rotateX(Math.PI / 2), MID, 5.6, f + 2.3), 0xd8a441).post(MID, f + 2.3, 5.6, 3, 0.02, 0.02, 0xb08a3c, 5).add(at(new T.SphereGeometry(0.3, 10, 8), MID, 5.45, f + 2.3), 0xfff0cc, 2.4);
  // Three curved gables with scenes in tile
  const gable = (x: number, half: number, up: number) => {
    const s = new T.Shape();
    s.moveTo(-half, 0); s.quadraticCurveTo(-half * 0.62, up * 0.12, -half * 0.5, up * 0.5); s.quadraticCurveTo(-half * 0.3, up, 0, up); s.quadraticCurveTo(half * 0.3, up, half * 0.5, up * 0.5); s.quadraticCurveTo(half * 0.62, up * 0.12, half, 0); s.closePath();
    k.add(at(new T.ExtrudeGeometry(s, { depth: 0.4, bevelEnabled: false, curveSegments: 10 }), x, eaves + 0.36, f - 0.2), cream);
    const inner = new T.ShapeGeometry(s, 10).scale(-0.82, 0.8, 1).translate(0, 0.16, 0).rotateY(Math.PI);
    // Scaling by -1 and turning cancel out, so the picture faces the garden
    tiled.push(worldUV(at(inner, x, eaves + 0.36, f - 0.24), 2.2));
  };
  gable(MID, H.hall + 1.4, 4.1);
  for (const s of [-1, 1]) gable(MID + s * (H.hall + wing * 0.62), 3.1, 2.5);
  k.box(MID - H.half - 0.2, MID + H.half + 0.2, f, H.back + 0.2, eaves + 0.3, 0.12, 0xb9a88c);

  plantSpires(root, m.leafy, m.painted, SPIRES.map(([x, z], i): Place => ({ x, z, turn: i * 1.9, scale: 0.86 + rnd() * 0.25 })));
  plantFruitTrees(root, m.leafy, m.painted, FRUIT.map(([x, z], i): Place => ({ x, z, turn: i * 2.3, scale: 0.9 + rnd() * 0.2 })));
  plantPalms(root, m.leafy, m.painted, PALMS.map(([x, z], i): Place => ({ x, z, turn: i * 1.3, scale: 0.85 + rnd() * 0.15 })));
  const roses: Place[] = [];
  for (const s of [-1, 1]) for (let z = 27.6; z < 53; z += 0.95) if (Math.abs(z - 40) > 1.2) roses.push({ x: MID + s * 6.95, y: 0.02, z, turn: rnd() * 6, scale: 0.62 + rnd() * 0.24 });
  plantRoses(root, m.leafy, m.petals, roses);

  solid(root, tint(worldUV(merge(brick), 2), 0xffffff), m.brick);
  const floral = tex.floralTexture();
  solid(root, merge(tiled), new T.MeshStandardMaterial({ map: floral, roughness: 0.4, emissive: 0xffffff, emissiveMap: floral, emissiveIntensity: 0.12, side: T.DoubleSide }));
  solid(root, worldUV(merge(stone), 2), m.stone);
  k.build(root, m.homes);
}
