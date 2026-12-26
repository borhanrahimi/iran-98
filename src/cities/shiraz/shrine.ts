import * as T from "three";
import type { Block, City } from "../city";
import { archWall, at, merge, solid, turned, worldUV, type Clock, type Place } from "../../environment/kit";
import { plantLamps } from "../../environment/lamps";
import { plantFruitTrees, plantPalms } from "../../environment/lowpoly";
import { Model } from "../../environment/model";
import * as tex from "../../environment/textures";
import { buildWater } from "../../environment/water";
import { box, rect } from "./east";
import type { StreetMaterials } from "./neighborhood";
import { SHRINE as LAND } from "./plan";
import { groundShape, type XZ } from "./street";

// Shah Cheragh, the shrine in the middle of the old town: a wide court between tiled arcades, with a bulbous dome and two
// short minarets over a porch of slender columns. After photographs, simplified. The court is open, the shrine itself is not entered.
const { x0: west, x1: east, z0: north, z1: south } = LAND, MID = -47, GATE = 2.4, THICK = 2.6, HIGH = 6.2;
const HOUSE = { x0: MID - 17, x1: MID + 17, z0: 271, z1: 290, high: 8.6 }, PORCH = { z: 295.4, half: 12 }, DOME = { z: 280, r: 6.2 };
const COLUMNS: XZ[] = Array.from({ length: 10 }, (_, i): XZ => [MID + (i - 4.5) * 2.55, PORCH.z]);
const POOL = { x: MID, z: 307.5, width: 13, length: 6 };
const PALMS: XZ[] = [[-79, 303], [-15, 303], [-79, 276], [-15, 276]], ORANGES: XZ[] = [-1, 1].flatMap((s) => [16, 21, 26].map((d): XZ => [MID + s * d, 307.5]));
const LAMPS: XZ[] = [[-60, 314], [-34, 314], [-70, 297], [-24, 297]];

export const shrineBlocks: Block[] = [
  box(west, west + THICK, north, south), box(east - THICK, east, north, south),
  ...[[north, north + THICK], [south - THICK, south]].flatMap(([a, b]) => [box(west, MID - GATE, a, b), box(MID + GATE, east, a, b)]),
  box(HOUSE.x0, HOUSE.x1, HOUSE.z0, HOUSE.z1), ...COLUMNS.map(([x, z]) => ({ x, z, radius: 0.28 })),
  { ...box(POOL.x - POOL.width / 2 - 0.35, POOL.x + POOL.width / 2 + 0.35, POOL.z - POOL.length / 2 - 0.35, POOL.z + POOL.length / 2 + 0.35, 0.36), basin: { rim: 0.33, floor: -0.06 } },
  ...[...PALMS, ...ORANGES].map(([x, z]) => ({ x, z, radius: 0.24 })), ...LAMPS.map(([x, z]) => ({ x, z, radius: 0.13 })),
];
export const shrineMap: City["map"] = [
  { kind: "landmark", points: rect(west, east, north, south) }, { kind: "garden", points: rect(west + THICK, east - THICK, north + THICK, south - THICK) },
  ...[[north - 0.1, north + THICK + 0.1], [south - THICK - 0.1, south + 0.1]].map(([a, b]) => ({ kind: "garden" as const, points: rect(MID - GATE, MID + GATE, a, b) })),
  { kind: "landmark", points: rect(HOUSE.x0, HOUSE.x1, HOUSE.z0, HOUSE.z1) }, { kind: "water", points: rect(POOL.x - POOL.width / 2, POOL.x + POOL.width / 2, POOL.z - POOL.length / 2, POOL.z + POOL.length / 2) },
];
export const SHRINE = { court: [MID + 9.5, 303] as XZ };

export function buildShrine(parent: T.Object3D, m: StreetMaterials, clock: Clock) {
  const root = new T.Object3D(), k = new Model(), brick: T.BufferGeometry[] = [], tiled: T.BufferGeometry[] = [];
  root.name = "Shah Cheragh";
  parent.add(root);
  const cream = 0xf2e6cc, blue = 0x215f94, turquoise = 0x2fa0a8, gold = 0xd8a63c, silver = 0xcfe2dc;
  const slab = (x0: number, x1: number, z0: number, z1: number, y: number, h: number) => new T.BoxGeometry(x1 - x0, h, z1 - z0).translate((x0 + x1) / 2, y + h / 2, (z0 + z1) / 2);
  solid(root, groundShape(rect(west, east, north, south), 0.004, 5), m.paving, false);

  /** A row of tiled arches along a wall, `turn` being the way it faces. */
  const arcade = (ax: number, az: number, bx: number, bz: number, turn: number, high: number) => {
    const long = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(long / 4.4)), step = long / n;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      tiled.push(at(worldUV(archWall(step - 0.2, high - 0.7, 0.16, { width: step - 1.3, spring: high * 0.44, rise: step * 0.32 }), 1.8), x, 0.4, z, turn));
      k.add(at(new T.BoxGeometry(step - 1.2, high * 0.7, 0.04).translate(0, high * 0.35 + 0.3, 0.02), x, 0, z, turn), i % 2 ? 0x8a5f49 : 0x9c6d52).add(at(new T.BoxGeometry(0.9, 2, 0.06).translate(0, 1.2, 0.04), x, 0, z, turn), 0x5a3524);
      k.add(at(new T.BoxGeometry(step, 0.4, 0.26).translate(0, 0.2, 0.1), x, 0, z, turn), cream).add(at(new T.BoxGeometry(step, 0.16, 0.34).translate(0, high - 0.24, 0.1), x, 0, z, turn), turquoise);
    }
  };
  // Enclosure, tiled towards the court and the streets
  brick.push(slab(west, west + THICK, north, south, 0, HIGH), slab(east - THICK, east, north, south, 0, HIGH));
  k.box(west - 0.1, west + THICK + 0.1, north, south, HIGH, 0.2, cream).box(east - THICK - 0.1, east + 0.1, north, south, HIGH, 0.2, cream);
  arcade(west + THICK, north + THICK, west + THICK, south - THICK, Math.PI / 2, HIGH);
  arcade(east - THICK, north + THICK, east - THICK, south - THICK, -Math.PI / 2, HIGH);
  arcade(west, north, west, south, -Math.PI / 2, HIGH);
  arcade(east, north, east, south, Math.PI / 2, HIGH);
  for (const [a, out] of [[north, Math.PI], [south - THICK, 0]] as const) {
    const [front, back] = out ? [a, a + THICK] : [a + THICK, a];
    for (const [x0, x1] of [[west, MID - 5], [MID + 5, east]]) {
      brick.push(slab(x0, x1, a, a + THICK, 0, HIGH));
      k.box(x0, x1, a - 0.1, a + THICK + 0.1, HIGH, 0.2, cream);
      arcade(x0 + (x0 === west ? 0.2 : 0), front, x1, front, out, HIGH);
      arcade(x0 + (x0 === west ? THICK : 0), back, x1 - (x1 === east ? THICK : 0), back, out + Math.PI, HIGH);
    }
    // Gate with a tall arch, tiled on both faces
    brick.push(at(archWall(10, 10.4, THICK, { width: GATE * 2, spring: 4.6, rise: 2.4 }), MID, 0, a));
    for (const [z, turn] of [[front, out], [back, out + Math.PI]]) {
      tiled.push(at(worldUV(archWall(9, 9.4, 0.12, { width: GATE * 2 + 0.7, spring: 4.65, rise: 2.6 }), 2), MID, 0.4, z, turn));
      k.add(at(new T.BoxGeometry(8, 1, 0.1).translate(0, 8.9, 0.14), MID, 0, z, turn), blue);
      for (let i = 0; i < 18; i++) k.add(at(new T.BoxGeometry(0.2 + (i % 3) * 0.06, 0.2 + (i % 4) * 0.1, 0.05).translate((i - 8.5) * 0.41, 8.86 + ((i * 7) % 5) * 0.05, 0.22), MID, 0, z, turn), 0xf6efdc, 0.7);
    }
    k.box(MID - 5.2, MID + 5.2, a - 0.2, a + THICK + 0.2, 10.4, 0.3, cream);
  }

  // The shrine: tiled walls, mirrored porch, dome on a tall drum
  const { x0, x1, z0, z1, high } = HOUSE;
  brick.push(slab(x0, x1, z0, z1, 0, high));
  k.box(x0 - 0.2, x1 + 0.2, z0 - 0.2, z1 + 0.2, high, 0.35, cream);
  arcade(x1, z0, x0, z0, Math.PI, high);
  arcade(x0, z0, x0, z1, -Math.PI / 2, high);
  arcade(x1, z1, x1, z0, Math.PI / 2, high);
  arcade(x0, z1, MID - PORCH.half, z1, 0, high);
  arcade(MID + PORCH.half, z1, x1, z1, 0, high);
  // Back wall of the porch glitters with cut mirrors
  for (let i = 0; i < 30; i++) for (let j = 0; j < 8; j++) k.add(at(new T.BoxGeometry(0.56, 0.56, 0.04).rotateZ(Math.PI / 4), MID + (i - 14.5) * 0.8, 3.7 + j * 0.62 - (i % 2) * 0.31, z1 + 0.04), [silver, 0xa9cfc6, 0xe6f0ea, 0x8fbcb4][(i * 3 + j * 5) % 4], 0.35);
  for (const s of [-1, 0, 1]) {
    k.box(MID + s * 7 - 1.5, MID + s * 7 + 1.5, z1, z1 + 0.16, 0, 3.4, gold).box(MID + s * 7 - 1.25, MID + s * 7 + 1.25, z1 + 0.1, z1 + 0.22, 0, 3.15, 0x6d4327);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) k.box(MID + s * 7 - 1.1 + i * 0.57, MID + s * 7 - 0.66 + i * 0.57, z1 + 0.2, z1 + 0.26, 0.2 + j * 0.58, 0.46, (i + j) % 2 ? 0xe2b557 : 0xc79435, 0.4);
  }
  for (const [x, z] of COLUMNS) k.post(x, z, 0, 0.5, 0.36, 0.3, 0xb7c9bd, 8).post(x, z, 0.5, 6.4, 0.2, 0.15, 0x4d8f7e, 8).post(x, z, 6.9, 0.75, 0.16, 0.5, silver, 8);
  k.box(MID - PORCH.half - 0.4, MID + PORCH.half + 0.4, z1, PORCH.z + 0.8, 7.65, 0.5, 0xd9cba6).box(MID - PORCH.half - 0.7, MID + PORCH.half + 0.7, z1, PORCH.z + 1.1, 8.15, 0.8, cream).box(MID - PORCH.half - 0.72, MID + PORCH.half + 0.72, PORCH.z + 1.02, PORCH.z + 1.14, 8.3, 0.5, blue);
  for (let i = 0; i < 40; i++) k.box(MID - 11.7 + i * 0.59, MID - 11.5 + i * 0.59 + (i % 3) * 0.07, PORCH.z + 1.14, PORCH.z + 1.18, 8.36 + ((i * 7) % 5) * 0.03, 0.14 + (i % 4) * 0.07, 0xf6efdc, 0.7);
  for (let i = 0; i < 6; i++) k.add(at(new T.SphereGeometry(0.2, 8, 6), MID + (i - 2.5) * 4, 6.9, 293), 0xfff0c8, 2.2).post(MID + (i - 2.5) * 4, 293, 7, 0.7, 0.015, 0.015, gold, 4);
  for (const [w, y] of [[13.2, 0], [12.6, 0.02]]) k.box(MID - w, MID + w, z1, PORCH.z + w - 11.4, y, 0.02, y ? 0xd7cfbf : 0xbfb39f);
  const drum = high + 0.35, { z: dz, r } = DOME;
  k.post(MID, dz, drum, 4.6, r - 0.7, r - 0.7, turquoise, 28).post(MID, dz, drum, 0.6, r - 0.3, r - 0.3, cream, 28).post(MID, dz, drum + 3.1, 1.1, r - 0.62, r - 0.62, blue, 28).post(MID, dz, drum + 4.5, 0.35, r - 0.4, r - 0.3, cream, 28);
  for (let i = 0; i < 24; i++) { const t = (i / 24) * Math.PI * 2; k.add(at(new T.BoxGeometry(0.62, 1.7, 0.1).rotateY(-t + Math.PI / 2), MID + Math.cos(t) * (r - 0.68), drum + 1.8, dz + Math.sin(t) * (r - 0.68)), i % 2 ? 0x24343c : 0xf2e2b8, i % 2 ? 1.1 : 0.2); }
  // The onion swells over its drum before it closes
  const shell = turned([[5.7, 0], [6.35, 1.2], [6.6, 2.6], [6.45, 4], [5.7, 5.6], [4.4, 7.1], [2.8, 8.3], [1.3, 9.1], [0.35, 9.8], [0.02, 10.4]], 40), spots = shell.getAttribute("position"), colors = new Float32Array(spots.count * 3), c = new T.Color();
  for (let i = 0; i < spots.count; i++) {
    const row = Math.floor(i / 41), around = i % 41;
    c.set([0x2f9aa6, 0x3fb0b2, 0x2f7fa6, 0x3fb0b2][(around + row) % 4]);
    if ((around + row * 2) % 8 === 0) c.set(0xe7d7a4);
    if (row === 0) c.set(blue);
    c.toArray(colors, i * 3);
  }
  shell.translate(MID, drum + 4.8, dz);
  k.add(shell, turquoise).post(MID, dz, drum + 15, 1.6, 0.14, 0.03, gold, 8).add(at(new T.SphereGeometry(0.32, 10, 8), MID, drum + 15.3, dz), gold);
  shell.setAttribute("color", new T.BufferAttribute(colors, 3));
  for (const s of [-1, 1]) {
    const x = MID + s * (PORCH.half + 2.2);
    k.post(x, 291.6, high, 4.6, 1.15, 1.0, turquoise, 14).post(x, 291.6, high + 4.6, 0.4, 1.1, 1.5, cream, 14).post(x, 291.6, high + 5.9, 0.3, 1.5, 1.4, cream, 14).post(x, 291.6, high + 5, 0.9, 0.62, 0.62, 0x6d4327, 10).dome(x, 291.6, high + 6.2, 1.15, 1.5, gold, 16).post(x, 291.6, high + 7.8, 0.8, 0.06, 0.02, gold, 6);
    for (let i = 0; i < 8; i++) { const t = (i / 8) * Math.PI * 2; k.post(x + Math.cos(t) * 1.28, 291.6 + Math.sin(t) * 1.28, high + 5, 0.9, 0.05, 0.05, cream, 5); }
    for (const y of [1.2, 2.6]) k.post(x, 291.6, high + y, 0.35, 1.16, 1.14, blue, 14);
    brick.push(slab(x - 1.4, x + 1.4, 290, 293, 0, high));
  }

  // Court
  for (const s of [-1, 1]) brick.push(slab(POOL.x - POOL.width / 2 - 0.35, POOL.x + POOL.width / 2 + 0.35, POOL.z + s * (POOL.length / 2 + 0.175) - 0.175, POOL.z + s * (POOL.length / 2 + 0.175) + 0.175, 0, 0.36), slab(POOL.x + s * (POOL.width / 2 + 0.175) - 0.175, POOL.x + s * (POOL.width / 2 + 0.175) + 0.175, POOL.z - POOL.length / 2, POOL.z + POOL.length / 2, 0, 0.36));
  buildWater(root, clock, 0.26, [POOL]);
  k.post(MID, POOL.z, 0, 0.9, 0.3, 0.2, 0xd9cfbd, 10).post(MID, POOL.z, 0.9, 0.18, 0.3, 1.1, 0xd9cfbd, 14);
  const beds = [...PALMS, ...ORANGES];
  for (const [x, z] of beds) k.box(x - 0.9, x + 0.9, z - 0.9, z + 0.9, 0.004, 0.05, 0x6b4b36).box(x - 1, x + 1, z - 1, z + 1, 0.002, 0.03, turquoise);
  plantPalms(root, m.leafy, m.painted, PALMS.map(([x, z], i): Place => ({ x, z, turn: i * 1.3, scale: 0.95 + i * 0.05 })));
  plantFruitTrees(root, m.leafy, m.painted, ORANGES.map(([x, z], i): Place => ({ x, z, turn: i, scale: 0.95 + (i % 3) * 0.08 })));
  plantLamps(root, m.homes, LAMPS.map(([x, z]) => ({ x, z, turn: x < MID ? 0 : Math.PI })));
  solid(root, worldUV(merge(brick), 2), m.buff);
  const floral = tex.floralTexture();
  solid(root, merge(tiled), new T.MeshStandardMaterial({ map: floral, color: 0xcfe6ee, roughness: 0.4, emissive: 0xffffff, emissiveMap: floral, emissiveIntensity: 0.08 }));
  k.build(root, m.homes);
}
