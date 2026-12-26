import * as T from "three";
import type { Block, City } from "../city";
import { archWall, at, merge, solid, worldUV, type Clock } from "../../environment/kit";
import { Model } from "../../environment/model";
import * as tex from "../../environment/textures";
import { buildWater } from "../../environment/water";
import { box, rect } from "./east";
import type { StreetMaterials } from "./neighborhood";
import type { XZ } from "./street";

// Vakil Mosque beside the bazaar, after photographs: a tall tiled portal, a court with a long pool between two great arches,
// and a winter hall on twisted columns, each cut from one stone. There are 48 columns in the real hall and 18 here. Laid out
// around its own middle, with the portal on the +z side.
const X = 14.5, FRONT = 17.5, COURT = { x: 10.5, from: -4, to: 15.7 }, HIGH = 5.4;
const DOOR = 2.1, IWAN = 2.2, SIDE = [5.75, 9.25, 12.75], OPEN = 1.15;
const POOL = { x: 0, z: 6.4, width: 3.4, length: 11 };
const COLUMNS: XZ[] = [-10.5, -6.3, -2.1, 2.1, 6.3, 10.5].flatMap((x) => [-14.4, -10.8, -7.2].map((z): XZ => [x, z]));
/** The stretches of wall between the openings of the hall, on one side of the great arch. */
const PIERS: [number, number][] = [[IWAN, SIDE[0] - OPEN], [SIDE[0] + OPEN, SIDE[1] - OPEN], [SIDE[1] + OPEN, SIDE[2] - OPEN], [SIDE[2] + OPEN, X]];

/** The way in, round the pool and under the great arch, for visitors. */
const WALK: XZ[] = [[0, 19.4], [0, 14], [3.4, 13], [3.4, -1], [0, -2.4], [0, -9]];
export const VAKIL = { walk: WALK, width: 30, depth: 36, court: [3.4, 1] as XZ, hall: [0, -9] as XZ, door: [0, 19.5] as XZ };
export const vakilBlocks: Block[] = [
  box(-X, X, -FRONT, -FRONT + 0.6), ...[-1, 1].flatMap((s) => [
    box(s * COURT.x, s * X, COURT.from, FRONT), box(s * (X - 0.5), s * X, -FRONT, COURT.from), box(s * DOOR, s * COURT.x, COURT.to, FRONT),
    ...PIERS.map(([a, b]) => box(s * a, s * b, COURT.from - 0.5, COURT.from + 0.4)),
  ]),
  ...COLUMNS.map(([x, z]) => ({ x, z, radius: 0.36 })),
  { ...box(-POOL.width / 2 - 0.35, POOL.width / 2 + 0.35, POOL.z - POOL.length / 2 - 0.35, POOL.z + POOL.length / 2 + 0.35, 0.3), basin: { rim: 0.33, floor: -0.05 } },
];
export const vakilMap: City["map"] = [
  { kind: "landmark", points: rect(-X, X, -FRONT, FRONT) }, { kind: "bazaar", points: rect(-X + 0.5, X - 0.5, -FRONT + 0.6, COURT.from) },
  { kind: "garden", points: rect(-COURT.x, COURT.x, COURT.from, COURT.to) }, { kind: "garden", points: rect(-DOOR, DOOR, COURT.to, FRONT) },
  { kind: "water", points: rect(-POOL.width / 2, POOL.width / 2, POOL.z - POOL.length / 2, POOL.z + POOL.length / 2) },
];

export function buildVakil(parent: T.Object3D, m: StreetMaterials, clock: Clock) {
  const k = new Model(), brick: T.BufferGeometry[] = [], tiled: T.BufferGeometry[] = [], stone: T.BufferGeometry[] = [];
  const cream = 0xf0e2cc, teal = 0x2b7f9a, blue = 0x1f5f8a, rose = 0xd98a92, wood = 0x6b4128;
  const slab = (x0: number, x1: number, z0: number, z1: number, y: number, h: number) => new T.BoxGeometry(Math.abs(x1 - x0), h, Math.abs(z1 - z0)).translate((x0 + x1) / 2, y + h / 2, (z0 + z1) / 2);
  /** Blind arches with tiled spandrels along a wall that faces `turn`. */
  const arcade = (x: number, z: number, turn: number, n: number, step: number, high = HIGH) => {
    for (let i = 0; i < n; i++) {
      const along = (i - (n - 1) / 2) * step, px = x + Math.cos(turn) * along, pz = z - Math.sin(turn) * along;
      tiled.push(at(worldUV(archWall(step - 0.14, high - 0.5, 0.18, { width: step - 1, spring: high * 0.48, rise: step * 0.3 }), 1.8), px, 0.35, pz, turn));
      k.add(at(new T.PlaneGeometry(step - 0.8, high - 0.9).translate(0, high / 2 + 0.1, 0.03), px, 0, pz, turn), 0xb58a68);
      k.add(at(new T.BoxGeometry(1.05, 2.2, 0.08).translate(0, 1.45, 0.06), px, 0, pz, turn), wood);
      k.add(at(new T.BoxGeometry(step, 0.14, 0.32).translate(0, high - 0.1, 0.12), px, 0, pz, turn), teal);
    }
  };
  /** A great arch with stalactites under its point and a slim turret at each shoulder, facing `turn`. */
  const iwan = (z: number, turn: number, wide: number, high: number, mouth: number, deep: number) => {
    const spin = new T.Matrix4().makeRotationY(turn).setPosition(0, 0, z), put = (geo: T.BufferGeometry) => geo.applyMatrix4(spin), arch = { width: mouth * 2, spring: high * 0.48, rise: high * 0.24 };
    tiled.push(worldUV(put(archWall(wide, high, deep, arch).translate(0, 0, -deep)), 2.1));
    k.add(put(archWall(mouth * 2 + 1, high * 0.8, 0.14, { width: mouth * 2 + 0.05, spring: high * 0.48, rise: high * 0.24 })), teal);
    k.add(put(new T.BoxGeometry(wide - 1.2, 0.85, 0.16).translate(0, high - 0.85, 0.06)), blue);
    for (let i = 0; i < 18; i++) k.add(put(new T.BoxGeometry(0.16 + (i % 3) * 0.06, 0.16 + (i % 4) * 0.09, 0.05).translate((i - 8.5) * ((wide - 1.8) / 18), high - 0.86 + ((i * 7) % 5) * 0.05, 0.16)), 0xf4e6bd, 0.5);
    k.add(put(new T.BoxGeometry(wide + 0.4, 0.3, deep + 0.4).translate(0, high + 0.15, -deep / 2)), cream);
    for (let r = 0; r < 4; r++) for (let i = -3 + r; i <= 3 - r; i++) k.add(put(new T.ConeGeometry(0.34, 0.6, 4).rotateX(Math.PI).rotateY(Math.PI / 4).translate(i * mouth * 0.27, high * 0.5 + r * 0.52, -deep * 0.7)), (i + r) % 2 ? rose : 0xf6e6d3);
    for (const s of [-1, 1]) {
      k.add(put(new T.CylinderGeometry(0.36, 0.42, 2.2, 10).translate(s * (wide / 2 - 0.45), high + 1.4, -deep / 2)), teal);
      k.add(put(new T.SphereGeometry(0.5, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.6, 1).translate(s * (wide / 2 - 0.45), high + 2.5, -deep / 2)), 0x3aa0b0);
    }
  };

  // Rooms on both sides of the court, and the wall to the street
  brick.push(slab(-X, X, -FRONT, -FRONT + 0.6, 0, HIGH));
  for (const s of [-1, 1]) {
    brick.push(slab(s * COURT.x, s * X, COURT.from, FRONT - 0.2, 0, HIGH), slab(s * (X - 0.5), s * X, -FRONT, COURT.from, 0, HIGH), slab(s * 3.8, s * COURT.x, COURT.to + 0.2, FRONT - 0.2, 0, HIGH));
    k.box(s * (COURT.x - 0.1), s * (X + 0.15), COURT.from, FRONT, HIGH, 0.22, cream).box(s * 3.8, s * COURT.x, COURT.to, FRONT, HIGH, 0.22, cream);
    arcade(s * COURT.x, 6, (-s * Math.PI) / 2, 5, 3.8);
    arcade(s * 9.1, FRONT - 0.2, 0, 3, 3.5);
    arcade(s * 7.1, COURT.to + 0.2, Math.PI, 2, 3.3);
    // Leaves of the door, folded back and studded
    k.box(s * (DOOR + 0.1), s * (DOOR + 0.22), FRONT - 1.7, FRONT - 0.2, 0, 3.6, wood);
    for (let i = 0; i < 5; i++) k.add(at(new T.SphereGeometry(0.06, 6, 5), s * (DOOR + 0.08), 0.6 + i * 0.6, FRONT - 0.95), 0xd8a441);
  }
  iwan(FRONT, 0, 8.4, 9.2, DOOR, 1.6);
  iwan(COURT.from + 0.4, 0, 8, 9.6, IWAN, 0.9);
  iwan(COURT.to, Math.PI, 7.6, 7.6, DOOR, 0.5);

  // The open front of the hall, and its columns
  for (const s of [-1, 1]) for (const x of SIDE) {
    tiled.push(worldUV(at(archWall(3.5, HIGH, 0.8, { width: OPEN * 2, spring: 2.6, rise: 1.2 }), s * x, 0, COURT.from - 0.4), 1.8));
    k.box(s * (x - 1.75), s * (x + 1.75), COURT.from + 0.38, COURT.from + 0.5, HIGH - 0.3, 0.3, teal);
  }
  for (const [x, z] of COLUMNS) {
    const shaft = new T.CylinderGeometry(0.27, 0.3, 2.9, 12, 12), p = shaft.getAttribute("position");
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), r = Math.hypot(p.getX(i), p.getZ(i)), fold = r * (1 + 0.15 * Math.sin(a * 6 + p.getY(i) * 5)); p.setX(i, Math.cos(a) * fold); p.setZ(i, Math.sin(a) * fold); }
    shaft.computeVertexNormals();
    k.add(at(shaft, x, 1.75, z), 0xe6d6c0).box(x - 0.38, x + 0.38, z - 0.38, z + 0.38, 0, 0.3, 0xd3c0a6);
    // The vault opens out of the head of each column
    for (let r = 0; r < 4; r++) k.box(x - 0.34 - r * 0.24, x + 0.34 + r * 0.24, z - 0.34 - r * 0.22, z + 0.34 + r * 0.22, 3.2 + r * 0.45, 0.47, r % 2 ? 0xc98b62 : 0xecd3b0);
  }
  k.box(-X, X, -FRONT, COURT.from - 0.4, HIGH - 0.35, 0.06, 0xe9cfae, 0.25).box(-X - 0.15, X + 0.15, -FRONT - 0.15, COURT.from, HIGH, 0.3, cream);
  for (const x of [-8.4, -4.2, 0, 4.2, 8.4]) for (const z of [-12.6, -9]) k.dome(x, z, HIGH + 0.28, 1.5, 0.45, 0xcdb591, 14);
  // The prayer niche and the pulpit of green marble with its fourteen steps
  k.add(at(archWall(3.2, 4.4, 0.2, { width: 1.7, spring: 2.1, rise: 1 }), 0, 0, -FRONT + 0.6), teal).box(-0.85, 0.85, -FRONT + 0.6, -FRONT + 0.66, 0, 3, 0xd8c39c);
  for (let i = 0; i < 14; i++) k.box(3.1, 4.1, -FRONT + 0.75 + (13 - i) * 0.2, -FRONT + 0.95 + (13 - i) * 0.2, 0, 0.17 * (i + 1), 0x8fae93);
  for (const z of [-12.6, -9]) for (const x of [-8.4, 0, 8.4]) k.post(x, z, 3.6, 1.5, 0.015, 0.015, 0xb08a3c, 5).add(at(new T.TorusGeometry(0.5, 0.04, 6, 16).rotateX(Math.PI / 2), x, 3.6, z), 0xd8a441).add(at(new T.SphereGeometry(0.2, 10, 8), x, 3.45, z), 0xfff0cc, 2.4);
  for (let i = -3; i <= 3; i++) for (const z of [-15.9, -12.6, -9]) k.box(i * 4 - 1.8, i * 4 + 1.8, z - 1.4, z + 1.4, 0.05, 0.012, 0xe0c08e).box(i * 4 - 1.62, i * 4 + 1.62, z - 1.22, z + 1.22, 0.06, 0.01, [0x8f2430, 0x243f74, 0x7a2236][(i + 3) % 3]).add(at(new T.CylinderGeometry(0.62, 0.62, 0.01, 8).scale(1.3, 1, 1), i * 4, 0.075, z), 0xe9c98d);

  stone.push(worldUV(slab(-15, 15, -18, 18, -0.36, 0.4), 3));
  const rx = POOL.width / 2 + 0.17, rz = POOL.length / 2 + 0.17;
  for (const s of [-1, 1]) stone.push(worldUV(slab(s * rx - 0.17, s * rx + 0.17, POOL.z - rz - 0.17, POOL.z + rz + 0.17, 0, 0.3), 2), worldUV(slab(-POOL.width / 2, POOL.width / 2, POOL.z + s * rz - 0.17, POOL.z + s * rz + 0.17, 0, 0.3), 2));
  buildWater(parent, clock, 0.21, [POOL]);

  solid(parent, worldUV(merge(brick), 2), m.buff);
  solid(parent, merge(stone), m.stone);
  const floral = tex.floralTexture();
  solid(parent, merge(tiled), new T.MeshStandardMaterial({ map: floral, roughness: 0.42, emissive: 0xffffff, emissiveMap: floral, emissiveIntensity: 0.1 }));
  k.build(parent, m.homes);
}
