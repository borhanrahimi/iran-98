import * as T from "three";
import type { Block, City } from "../city";
import { at, merge, random, solid, worldUV, type Clock, type Place } from "../../environment/kit";
import { plantLamps } from "../../environment/lamps";
import { plantBushes, plantPalms, plantRoses, plantStreetTrees } from "../../environment/lowpoly";
import { Model } from "../../environment/model";
import { buildWater, jet } from "../../environment/water";
import { box, rect } from "./east";
import type { StreetMaterials } from "./neighborhood";
import { PARK as LAND } from "./plan";
import { groundShape, type XZ } from "./street";

// Azadi Park with its big wheel, which is seen from far across the city. Lawns between crossing paths, a round pool in the middle.
const { x0: west, x1: east, z0: north, z1: south } = LAND, X = (west + east) / 2, Z = 76, WHEEL = { x: X, z: 130, r: 16.5, high: 19.4, cabins: 16 };
const PATH = 3.4, SQUARE = 13, POOL = { x: X, z: Z, width: 9, length: 9 };
/** Lawns: from and to, west to east and north to south. */
const lawns: [number, number, number, number][] = [
  [west + 3, X - SQUARE, north + 2, Z - PATH], [X + SQUARE, east - 3, north + 2, Z - PATH], [X - SQUARE, X - PATH, north + 2, Z - SQUARE], [X + PATH, X + SQUARE, north + 2, Z - SQUARE],
  [west + 3, X - 22, Z + PATH, south - 3], [X + 22, east - 3, Z + PATH, south - 3], [X - 22 + PATH, X - PATH, Z + SQUARE + 1, 112], [X + PATH, X + 22 - PATH, Z + SQUARE + 1, 112],
];
const trees: XZ[] = [];
/** Benches along the main path, on its west side (-1) and east side (1), looking across it. */
export const benches: { x: number; z: number; side: number }[] = [];
{
  const rnd = random(1357);
  for (const [a, b, c, d] of lawns) for (let i = 0, n = ((b - a) * (d - c)) / 85; i < n; i++) {
    const spot: XZ = [a + 1.6 + rnd() * (b - a - 3.2), c + 1.6 + rnd() * (d - c - 3.2)];
    if (trees.every(([x, z]) => Math.hypot(x - spot[0], z - spot[1]) > 5)) trees.push(spot);
  }
  for (const s of [-1, 1]) for (const z of [36, 46, 56]) benches.push({ x: X + s * (PATH - 0.5), z, side: s });
}
const LAMPS: XZ[] = [-1, 1].flatMap((s) => [31, 51, 96, 108].map((z): XZ => [X + s * (PATH - 0.3), z])).concat([[X - 14, 118], [X + 14, 118], [X - 14, 146], [X + 14, 146], [X - 8, Z - 9], [X + 8, Z + 9]]);
const BOOTH: XZ = [X - 11, 141];

export const parkBlocks: Block[] = [
  ...trees.map(([x, z]) => ({ x, z, radius: 0.2 })), ...LAMPS.map(([x, z]) => ({ x, z, radius: 0.13 })),
  ...benches.map(({ x, z }) => box(x - 0.28, x + 0.28, z - 0.9, z + 0.9, 0.46)),
  { x: X, z: Z, radius: POOL.width / 2 + 0.5, top: 0.4 },
  // The feet of the wheel, and the platform below it
  ...[-1, 1].flatMap((s) => [-1, 1].map((k) => box(X + s * 8.6 - 0.7, X + s * 8.6 + 0.7, WHEEL.z + k * 3.4 - 0.7, WHEEL.z + k * 3.4 + 0.7))),
  box(X - 5.4, X + 5.4, WHEEL.z - 2.2, WHEEL.z + 2.2), box(BOOTH[0] - 1.3, BOOTH[0] + 1.3, BOOTH[1] - 1.1, BOOTH[1] + 1.1),
];
export const parkMap: City["map"] = [
  { kind: "garden", points: rect(west, east, north, south) }, ...lawns.map((lawn) => ({ kind: "park" as const, points: rect(...lawn) })),
  { kind: "water", points: Array.from({ length: 16 }, (_, i): XZ => [X + 4.7 * Math.cos((i * Math.PI) / 8), Z + 4.7 * Math.sin((i * Math.PI) / 8)]) },
  { kind: "landmark", points: rect(X - 5.4, X + 5.4, WHEEL.z - 2.2, WHEEL.z + 2.2) },
];
export const PARK = { foot: [X, 118] as XZ };

/** Builds the park and returns what turns the wheel. */
export function buildPark(parent: T.Object3D, m: StreetMaterials, clock: Clock) {
  const root = new T.Object3D(), k = new Model(), rnd = random(1358);
  root.name = "Azadi Park";
  parent.add(root);
  solid(root, groundShape(rect(west, east, north, south), 0.004, 5), m.paving, false);
  const lawn = m.lawn.clone();
  Object.assign(lawn, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  solid(root, merge(lawns.map((points) => groundShape(rect(...points), 0.03, 3))), lawn, false);
  const edging: T.BufferGeometry[] = [];
  for (const [a, b, c, d] of lawns) for (const [x0, x1, z0, z1] of [[a - 0.1, b + 0.1, c - 0.1, c + 0.08], [a - 0.1, b + 0.1, d - 0.08, d + 0.1], [a - 0.1, a + 0.08, c, d], [b - 0.08, b + 0.1, c, d]]) edging.push(new T.BoxGeometry(x1 - x0, 0.1, z1 - z0).translate((x0 + x1) / 2, 0.05, (z0 + z1) / 2));
  solid(root, worldUV(merge(edging), 2), m.stone, false);
  plantStreetTrees(root, m.leafy, m.painted, trees.filter((_, i) => i % 5).map(([x, z]) => ({ x, z, turn: rnd() * 6, scale: 0.95 + rnd() * 0.4 })));
  plantStreetTrees(root, m.leafy, m.painted, trees.filter((_, i) => i % 5 === 0).map(([x, z]) => ({ x, z, turn: rnd() * 6, scale: 0.95 + rnd() * 0.4 })), true);
  plantPalms(root, m.leafy, m.painted, [-1, 1].flatMap((s) => [-1, 1].map((q): Place => ({ x: X + s * (SQUARE + 1.5), z: Z + q * (PATH + 1.5), turn: rnd() * 6, scale: 0.9 }))));
  const roses: Place[] = [], bushes: Place[] = [];
  for (const s of [-1, 1]) for (let z = north + 3; z < Z - SQUARE - 1; z += 1.1) roses.push({ x: X + s * (PATH + 0.7), y: 0.04, z, turn: rnd() * 6, scale: 0.7 + rnd() * 0.3 });
  for (const [a, b, c, d] of lawns.slice(0, 2)) for (let x = a + 1; x < b; x += 2.6) for (const z of [c + 0.8, d - 0.8]) bushes.push({ x, y: 0.03, z, turn: rnd() * 6, scale: 0.8 + rnd() * 0.3 });
  plantRoses(root, m.leafy, m.petals, roses);
  plantBushes(root, m.leafy, m.painted, bushes);
  plantLamps(root, m.homes, LAMPS.map(([x, z]) => ({ x, z, turn: x < X ? 0 : Math.PI })));
  for (const { x, z, side } of benches) {
    k.box(x - 0.26, x + 0.26, z - 0.9, z + 0.9, 0.4, 0.07, 0x8a5a38).box(x + side * 0.24 - 0.03, x + side * 0.24 + 0.03, z - 0.9, z + 0.9, 0.55, 0.4, 0x8a5a38);
    for (const d of [-0.75, 0.75]) k.box(x - 0.24, x + 0.24, z + d - 0.04, z + d + 0.04, 0, 0.4, 0x2c3138);
  }

  // Round pool with a ring of jets
  const pool = POOL.width / 2, stone = new T.TorusGeometry(pool + 0.15, 0.26, 8, 36).rotateX(Math.PI / 2).translate(X, 0.2, Z);
  solid(root, worldUV(merge([stone, new T.CylinderGeometry(pool + 0.4, pool + 0.5, 0.2, 36).translate(X, 0.1, Z)]), 2), m.stone);
  buildWater(root, clock, 0.3, [{ x: X, z: Z, width: pool * 1.42, length: pool * 1.42 }]);
  k.add(at(new T.CylinderGeometry(pool, pool, 0.04, 36), X, 0.25, Z), 0x2f9fb0);
  solid(root, merge([jet(X, 0.28, Z, 3.2), ...Array.from({ length: 8 }, (_, i) => jet(X + Math.cos(i * 0.785) * 2.5, 0.28, Z + Math.sin(i * 0.785) * 2.5, 1.5))]), new T.MeshLambertMaterial({ color: 0xe3f6fb, transparent: true, opacity: 0.5, depthWrite: false, side: T.DoubleSide }), false);

  // The big wheel
  const { x: wx, z: wz, r, high, cabins } = WHEEL, white = 0xf1f1ee, red = 0xc8352f;
  const beam = (a: T.Vector3, b: T.Vector3, thick: number) => { const way = b.clone().sub(a), geo = new T.CylinderGeometry(thick, thick, way.length(), 7); geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(T.Object3D.DEFAULT_UP, way.clone().normalize())); return geo.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); };
  const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
  for (const s of [-1, 1]) for (const q of [-1, 1]) k.add(beam(v(wx + s * 8.6, 0, wz + q * 3.4), v(wx, high, wz + q * 1.7), 0.3), white).box(wx + s * 8.6 - 0.7, wx + s * 8.6 + 0.7, wz + q * 3.4 - 0.7, wz + q * 3.4 + 0.7, 0, 0.5, 0x9a9f9f);
  for (const q of [-1, 1]) k.add(beam(v(wx - 4.3, high / 2, wz + q * 2.55), v(wx + 4.3, high / 2, wz + q * 2.55), 0.16), white);
  k.add(beam(v(wx, high, wz - 2.1), v(wx, high, wz + 2.1), 0.42), red).box(wx - 5.4, wx + 5.4, wz - 2.2, wz + 2.2, 0, 0.8, 0x6d8a96).box(wx - 5.4, wx + 5.4, wz - 2.3, wz - 2.2, 0.8, 0.9, white).box(wx - 5.4, wx + 5.4, wz + 2.2, wz + 2.3, 0.8, 0.9, white);
  const [bx, bz] = BOOTH;
  k.box(bx - 1.3, bx + 1.3, bz - 1.1, bz + 1.1, 0, 2.4, 0xe9b63c).box(bx - 1.6, bx + 1.6, bz - 1.4, bz + 1.4, 2.4, 0.2, red).box(bx - 0.8, bx + 0.8, bz - 1.14, bz - 1.09, 1.1, 0.9, 0x35505c, 0.9);
  k.build(root, m.homes);

  const wheel = new T.Object3D(), frame = new Model(), spots: T.Vector3[] = [];
  for (let i = 0; i < cabins; i++) {
    const a = (i / cabins) * Math.PI * 2, b = ((i + 1) / cabins) * Math.PI * 2;
    spots.push(v(Math.cos(a) * r, Math.sin(a) * r, 0));
    for (const z of [-0.85, 0.85]) {
      frame.add(beam(v(Math.cos(a) * r, Math.sin(a) * r, z), v(Math.cos(b) * r, Math.sin(b) * r, z), 0.11), white).add(beam(v(0, 0, z * 1.8), v(Math.cos(a) * r, Math.sin(a) * r, z), 0.05), 0xd5d9da).add(beam(v(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, z), v(Math.cos(b) * r * 0.62, Math.sin(b) * r * 0.62, z), 0.06), white);
      frame.add(new T.SphereGeometry(0.16, 6, 5).translate(Math.cos((a + b) / 2) * r * 0.99, Math.sin((a + b) / 2) * r * 0.99, z * 1.05), [0xffd35a, 0xff7a5a, 0x7ad0ff][i % 3], 3);
    }
    frame.add(beam(v(Math.cos(a) * r, Math.sin(a) * r, -0.85), v(Math.cos(a) * r, Math.sin(a) * r, 0.85), 0.08), white);
  }
  frame.build(wheel, m.homes, false);
  wheel.position.set(wx, high, wz);
  wheel.userData.whole = true;
  root.add(wheel);
  const hanging = spots.map((spot, i) => {
    const cabin = new T.Object3D(), c = new Model(), color = [0xd8432f, 0xe9b63c, 0x2f8f9f, 0x4f9a4a, 0xe07b39, 0x7a4a9a, 0x2f5fa8, 0xd96a8a][i % 8];
    c.box(-0.75, 0.75, -0.7, 0.7, -2.1, 0.75, color).box(-0.85, 0.85, -0.78, 0.78, -0.5, 0.14, color).box(-0.7, 0.7, -0.66, 0.66, -1.35, 0.8, 0x9fc3cc, 0.5).box(-0.04, 0.04, -0.6, 0.6, -0.4, 0.44, 0xd5d9da);
    c.build(cabin, m.homes, false);
    cabin.position.copy(spot);
    wheel.add(cabin);
    return cabin;
  });
  let turn = 0;
  return (dt: number, eye: T.Vector3) => {
    turn = (turn + dt * 0.055) % (Math.PI * 2);
    wheel.visible = Math.hypot(eye.x - wx, eye.z - wz) < 380;
    if (!wheel.visible) return;
    wheel.rotation.z = turn;
    for (const cabin of hanging) cabin.rotation.z = -turn;
  };
}
