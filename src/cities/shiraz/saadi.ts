import * as T from "three";
import type { Block, City } from "../city";
import { archWall, at, merge, random, solid, tint, worldUV, type Clock, type Place } from "../../environment/kit";
import { faceted, plantFruitTrees, plantRoses, plantSpires } from "../../environment/lowpoly";
import { Model } from "../../environment/model";
import { buildWater, jet } from "../../environment/water";
import { box, rect } from "./east";
import type { StreetMaterials } from "./neighborhood";
import { SAADI } from "./plan";
import { groundShape, type XZ } from "./street";

// The tomb of Saadi, after photographs: a high porch on slender brown columns before a cube with a turquoise dome, a low
// arcade beside it, and a garden with a pool at the foot of a hill. Smaller than the real one. It faces west.
const { x0: west, x1: east, z0: north, z1: south } = SAADI, MID = 17.5, WALL = 2.9, GATE = 3.2;
const HALL = { x0: 532, x1: 545, z0: MID - 6.5, z1: MID + 6.5, high: 9.4 }, PORCH = { x: 524.5, half: 11, high: 9.8 }, DOOR = 1.7;
const COLUMNS: XZ[] = Array.from({ length: 8 }, (_, i): XZ => [PORCH.x + 0.9, MID + (i - 3.5) * 2.9]);
const ARCADE = { x0: 528, x1: 534, z0: north + 4, z1: HALL.z0 - 0.2 }, POOL = { x: 506, z: MID, width: 17, length: 4.4 };
const SPIRES: XZ[] = [494, 499, 504, 509, 514].flatMap((x) => [-1, 1].map((s): XZ => [x, MID + s * 7.2]));
const ORANGES: XZ[] = [-1, 1].flatMap((s) => [494.5, 502, 509.5, 517].flatMap((x) => [15, 23, 31].map((d): XZ => [x, MID + s * d])));

export const saadiBlocks: Block[] = [
  box(west, west + 0.6, north, MID - GATE), box(west, west + 0.6, MID + GATE, south), box(west, east, north, north + 0.6), box(west, east, south - 0.6, south),
  // The hill
  box(548, east + 6, north, south),
  box(HALL.x0, HALL.x0 + 0.7, HALL.z0, MID - DOOR), box(HALL.x0, HALL.x0 + 0.7, MID + DOOR, HALL.z1), box(HALL.x0, HALL.x1, HALL.z0, HALL.z0 + 0.7), box(HALL.x0, HALL.x1, HALL.z1 - 0.7, HALL.z1), box(HALL.x1 - 0.7, 549, HALL.z0, HALL.z1),
  box(538, 540, MID - 0.8, MID + 0.8, 1.05), box(ARCADE.x0, 549, ARCADE.z0, ARCADE.z1), box(HALL.x0, 549, HALL.z1, south),
  ...COLUMNS.map(([x, z]) => ({ x, z, radius: 0.5 })), ...[...SPIRES, ...ORANGES].map(([x, z]) => ({ x, z, radius: 0.22 })),
  { ...box(POOL.x - POOL.width / 2 - 0.35, POOL.x + POOL.width / 2 + 0.35, POOL.z - POOL.length / 2 - 0.35, POOL.z + POOL.length / 2 + 0.35, 0.3), basin: { rim: 0.33, floor: -0.06 } },
];
const lawns = [-1, 1].map((s) => rect(491, 520.5, Math.min(MID + s * 9, MID + s * 35), Math.max(MID + s * 9, MID + s * 35)));
export const saadiMap: City["map"] = [
  { kind: "landmark", points: rect(west, 556, north, south) }, { kind: "garden", points: rect(west + 0.6, ARCADE.x0, north + 0.6, south - 0.6) }, { kind: "garden", points: rect(west - 0.2, west + 1, MID - GATE, MID + GATE) },
  { kind: "garden", points: rect(ARCADE.x0 - 1, HALL.x0 + 0.7, HALL.z0, south - 0.6) }, { kind: "landmark", points: rect(HALL.x0, 556, HALL.z0, south) }, { kind: "bazaar", points: rect(HALL.x0 + 0.7, HALL.x1 - 0.7, HALL.z0 + 0.7, HALL.z1 - 0.7) }, { kind: "bazaar", points: rect(HALL.x0 - 0.2, HALL.x0 + 0.8, MID - DOOR, MID + DOOR) },
  ...lawns.map((points) => ({ kind: "park" as const, points })), { kind: "water", points: rect(POOL.x - POOL.width / 2, POOL.x + POOL.width / 2, POOL.z - POOL.length / 2, POOL.z + POOL.length / 2) },
];
export const TOMB = { heart: [521, MID + 4] as XZ };

export function buildSaadi(parent: T.Object3D, m: StreetMaterials, clock: Clock) {
  const root = new T.Object3D(), k = new Model(), rnd = random(691), pale: T.BufferGeometry[] = [], brick: T.BufferGeometry[] = [];
  root.name = "Tomb of Saadi";
  parent.add(root);
  const marble = 0xe6d8c6, brown = 0x8c5a49, tile = 0x2f93a6, deep = 0x1f5f8a, cream = 0xf3ead8;
  const slab = (x0: number, x1: number, z0: number, z1: number, y: number, h: number) => new T.BoxGeometry(x1 - x0, h, z1 - z0).translate((x0 + x1) / 2, y + h / 2, (z0 + z1) / 2);
  solid(root, groundShape(rect(west, 552, north, south), 0.004, 5), m.paving, false);
  const lawn = m.lawn.clone();
  Object.assign(lawn, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  solid(root, merge(lawns.map((points) => groundShape(points, 0.03, 3))), lawn, false);

  // Walls and the way in
  for (const [a, b] of [[north, MID - GATE], [MID + GATE, south]]) { brick.push(slab(west, west + 0.6, a, b, 0, WALL)); k.box(west - 0.1, west + 0.7, a, b, WALL, 0.16, cream); }
  for (const z of [north, south - 0.6]) { brick.push(slab(west, 552, z, z + 0.6, 0, WALL)); k.box(west, 552, z - 0.1, z + 0.7, WALL, 0.16, cream); }
  for (const s of [-1, 1]) {
    pale.push(slab(west - 0.3, west + 0.9, MID + s * (GATE + 0.6) - 0.6, MID + s * (GATE + 0.6) + 0.6, 0, 4.6));
    k.box(west - 0.42, west + 1.02, MID + s * (GATE + 0.6) - 0.72, MID + s * (GATE + 0.6) + 0.72, 4.6, 0.2, cream).box(west - 0.34, west - 0.28, MID + s * (GATE + 0.6) - 0.36, MID + s * (GATE + 0.6) + 0.36, 1.4, 2.4, tile);
  }
  k.box(west - 0.1, west + 0.7, MID - GATE, MID + GATE, 4.1, 0.6, marble);

  // The porch
  for (const [x, z] of COLUMNS) {
    k.add(at(new T.BoxGeometry(0.72, PORCH.high - 1.2, 0.72).rotateY(0), x, (PORCH.high - 1.2) / 2 + 0.5, z), brown).box(x - 0.52, x + 0.52, z - 0.52, z + 0.52, 0, 0.5, marble);
    // Capitals open towards the roof
    k.add(at(new T.CylinderGeometry(0.86, 0.5, 0.8, 4, 1).rotateY(Math.PI / 4), x, PORCH.high - 0.4, z), brown);
  }
  pale.push(slab(PORCH.x - 0.6, HALL.x0 + 1, MID - PORCH.half - 0.4, MID + PORCH.half + 0.4, PORCH.high, 1.5));
  k.box(PORCH.x - 0.85, HALL.x0 + 1, MID - PORCH.half - 0.65, MID + PORCH.half + 0.65, PORCH.high + 1.5, 0.26, cream).box(PORCH.x - 0.66, PORCH.x - 0.58, MID - PORCH.half, MID + PORCH.half, PORCH.high + 0.3, 0.8, deep);
  for (let i = 0; i < 36; i++) k.box(PORCH.x - 0.7, PORCH.x - 0.64, MID - 10.4 + i * 0.58, MID - 10.4 + i * 0.58 + 0.2 + (i % 3) * 0.08, PORCH.high + 0.42 + ((i * 7) % 5) * 0.05, 0.2 + (i % 4) * 0.1, 0xf4efe2, 0.6);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 7; j++) k.box(PORCH.x + 0.4 + i * 2.4, PORCH.x + 2.4 + i * 2.4, MID - 10.2 + j * 2.95, MID - 7.7 + j * 2.95, PORCH.high - 0.03, 0.05, j % 2 === i % 2 ? 0xc8a77c : tile);
  for (let i = 0; i < 3; i++) k.box(PORCH.x - 0.2 - i * 0.4, HALL.x0, MID - PORCH.half - i * 0.4, MID + PORCH.half + i * 0.4, 0, 0.02 + (2 - i) * 0.012, marble);

  // The hall: marble walls, tiled inside, with eight arched niches round the grave
  const { x0, x1, z0, z1, high } = HALL, cx = (x0 + x1) / 2;
  for (const [a, b, c, d] of [[x0, x0 + 0.7, z0, MID - DOOR], [x0, x0 + 0.7, MID + DOOR, z1], [x0, x1, z0, z0 + 0.7], [x0, x1, z1 - 0.7, z1], [x1 - 0.7, x1, z0, z1]]) pale.push(slab(a, b, c, d, 0, high));
  pale.push(slab(x0, x0 + 0.7, MID - DOOR, MID + DOOR, 4.4, high - 4.4), slab(x0, x1, z0, z1, high, 0.5));
  k.box(x0 - 0.12, x0, MID - DOOR - 0.35, MID - DOOR, 0, 4.7, tile).box(x0 - 0.12, x0, MID + DOOR, MID + DOOR + 0.35, 0, 4.7, tile).box(x0 - 0.12, x0, MID - DOOR - 0.35, MID + DOOR + 0.35, 4.4, 0.35, tile);
  k.box(x0 + 0.7, x1 - 0.7, z0 + 0.7, z1 - 0.7, 0.006, 0.012, 0xcbbda8).box(x0 - 0.2, x1 + 0.2, z0 - 0.2, z1 + 0.2, high + 0.5, 0.3, cream);
  for (const [turn, x, z] of [[0, cx, z0 + 0.72], [Math.PI, cx, z1 - 0.72], [-Math.PI / 2, x1 - 0.72, MID]] as const) for (const s of [-1, 0, 1]) {
    const move = (geo: T.BufferGeometry) => at(geo.translate(s * 3.4, 0, 0), x, 0, z, turn);
    k.add(move(archWall(3, 6.6, 0.16, { width: 1.9, spring: 3.4, rise: 1.3 })), s ? tile : deep).add(move(new T.BoxGeometry(2.1, 4.8, 0.04).translate(0, 2.4, 0.02)), s ? 0xf0e4cc : 0xe5cf9e).add(move(new T.BoxGeometry(1.3, 1.5, 0.05).translate(0, 2.6, 0.05)), 0x2f7f93);
  }
  k.box(537.4, 540.6, MID - 1.4, MID + 1.4, 0, 0.24, 0xb98f7a).box(538, 540, MID - 0.8, MID + 0.8, 0.24, 0.8, 0xc99a86).box(538.1, 539.9, MID - 0.7, MID + 0.7, 1.04, 0.04, 0xdcb6a2);
  for (let i = 0; i < 5; i++) k.box(538.3, 539.7, MID - 0.5 + i * 0.22, MID - 0.42 + i * 0.22, 1.08, 0.012, 0x7a5546);
  k.post(cx, MID, 6.4, 3, 0.02, 0.02, 0xc9a24a, 5).add(at(new T.TorusGeometry(1.1, 0.05, 6, 20).rotateX(Math.PI / 2), cx, 6.4, MID), 0xc9a24a);
  for (let i = 0; i < 8; i++) k.add(at(new T.SphereGeometry(0.13, 8, 6), cx + Math.cos(i * 0.785) * 1.1, 6.5, MID + Math.sin(i * 0.785) * 1.1), 0xfff0c8, 2.2);
  k.post(cx, MID, high + 0.8, 1.7, 5.3, 5.3, marble, 24).post(cx, MID, high + 1.5, 0.6, 5.38, 5.38, deep, 24).dome(cx, MID, high + 2.5, 5.2, 0.95, 0x3aa3ad, 28).post(cx, MID, high + 7.3, 1.3, 0.09, 0.03, 0xd8a441, 6);
  for (let i = 0; i < 28; i++) { const t = (i / 28) * Math.PI * 2; k.add(at(new T.BoxGeometry(0.5, 0.7, 0.1).rotateY(-t + Math.PI / 2), cx + Math.cos(t) * 5.34, high + 1.3, MID + Math.sin(t) * 5.34), i % 2 ? 0xe9c468 : 0x2f7f93); }

  // Arcade on the left
  const long = ARCADE.z1 - ARCADE.z0, bays = 7, bay = long / bays;
  for (let i = 0; i < bays; i++) {
    const z = ARCADE.z0 + (i + 0.5) * bay;
    pale.push(at(archWall(bay, 5, 0.6, { width: bay - 1.1, spring: 2.4, rise: 1.3 }), ARCADE.x0 + 0.6, 0, z, -Math.PI / 2));
    k.box(ARCADE.x0 + 1.6, ARCADE.x0 + 1.7, z - bay / 2, z + bay / 2, 0, 5, 0xb98f73).box(ARCADE.x0 + 1.5, ARCADE.x0 + 1.6, z - 0.8, z + 0.8, 0.9, 1.9, tile);
  }
  pale.push(slab(ARCADE.x0, 549, ARCADE.z0, ARCADE.z1, 5, 0.7), slab(ARCADE.x0 + 1.7, 549, ARCADE.z0, ARCADE.z1, 0, 5), slab(HALL.x0, 549, HALL.z1, south - 0.6, 0, 5));
  k.box(ARCADE.x0 - 0.15, 549, ARCADE.z0 - 0.15, ARCADE.z1, 5.7, 0.18, cream).box(HALL.x0 - 0.15, 549, HALL.z1, south - 0.6, 5, 0.18, cream);
  for (let i = 0; i < 5; i++) k.box(HALL.x0 - 0.06, HALL.x0, HALL.z1 + 2.5 + i * 5.6, HALL.z1 + 5.5 + i * 5.6, 0.8, 2.8, 0x47707c, i % 2 ? 0.8 : 0.3);

  // Pool, planting, and the bare hill behind
  const { x: px, z: pz, width, length } = POOL;
  for (const s of [-1, 1]) pale.push(slab(px - width / 2 - 0.35, px + width / 2 + 0.35, pz + s * (length / 2 + 0.175) - 0.175, pz + s * (length / 2 + 0.175) + 0.175, 0, 0.3), slab(px + s * (width / 2 + 0.175) - 0.175, px + s * (width / 2 + 0.175) + 0.175, pz - length / 2, pz + length / 2, 0, 0.3));
  buildWater(root, clock, 0.2, [POOL]);
  solid(root, merge([-6, -3, 0, 3, 6].map((d) => jet(px + d, 0.2, pz, 1.3))), new T.MeshLambertMaterial({ color: 0xe3f6fb, transparent: true, opacity: 0.5, depthWrite: false, side: T.DoubleSide }), false);
  plantSpires(root, m.leafy, m.painted, SPIRES.map(([x, z]): Place => ({ x, z, turn: rnd() * 6, scale: [1.2, 1.25 + rnd() * 0.3, 1.2] })));
  plantFruitTrees(root, m.leafy, m.painted, ORANGES.map(([x, z]) => ({ x, z, turn: rnd() * 6, scale: 0.95 + rnd() * 0.2 })));
  const roses: Place[] = [];
  for (const s of [-1, 1]) for (let x = 491.4; x < 520; x += 0.95) roses.push({ x, y: 0.03, z: MID + s * 9.5, turn: rnd() * 6, scale: 0.75 + rnd() * 0.3 });
  plantRoses(root, m.leafy, m.petals, roses);
  const hill: T.BufferGeometry[] = [];
  for (let i = 0; i < 46; i++) {
    const x = 556 + rnd() * 30, z = north - 14 + rnd() * (south - north + 28), size = 5 + (x - 552) * 0.42 + rnd() * 3;
    hill.push(tint(faceted(at(new T.IcosahedronGeometry(size, 1).scale(1, 0.62 + rnd() * 0.3, 1), Math.max(x, 550 + size), -0.5, z, rnd() * 6)), [0xb79f7f, 0xc2ab88, 0xa89072][i % 3]));
  }
  solid(root, merge(hill), m.painted);
  solid(root, worldUV(merge(pale), 3), m.stone);
  solid(root, worldUV(merge(brick), 2), m.buff);
  k.build(root, m.homes);
}
