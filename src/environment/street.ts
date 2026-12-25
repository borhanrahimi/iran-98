import * as T from "three";
import { block } from "./architecture";
import { at, instances, merge, random, solid, tint, worldUV, type Place } from "./kit";
import { plantBushes, plantStreetTrees } from "./lowpoly";
import type { Block } from "../city";
import type { StreetMaterials } from "./neighborhood";

export type XZ = [x: number, z: number];

/** Across-street layout in meters. The street runs along local -Z; +X is the garden side. */
export const STREET = { west: -9.9, westKerb: -7.7, eastKerb: -0.88, from: 46, to: -100 };

// Beyond the gateway the road eases left, so its far end closes behind the garden wall
const BEND = { from: -6, length: 16, slope: 0.22 };
/** Sideways offset of the street at `z`, and its rate of change. */
export function bend(z: number) {
  const t = Math.max(0, BEND.from - z), { length, slope } = BEND;
  return t < length ? { x: (-slope * t * t) / (2 * length), slope: (slope * t) / length } : { x: -slope * (t - length / 2), slope };
}

// The street passes the spawn point and bears left, so the garden wall stays in view beside it
export const TURN = 0.28, ORIGIN: XZ = [0, 10];
/** Street coordinates (across, along) to world, following the bend. */
export const world = (across: number, z: number): XZ => {
  const x = across + bend(z).x;
  return [ORIGIN[0] + x * Math.cos(TURN) + z * Math.sin(TURN), ORIGIN[1] - x * Math.sin(TURN) + z * Math.cos(TURN)];
};
/** Position along the street at which a line parallel to it reaches world `z`. */
export function alongAt(across: number, z: number) {
  let low = -130, high = 70;
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    if (world(across, middle)[1] < z) low = middle;
    else high = middle;
  }
  return low;
}

/** Straight footprint between two world points. */
export const strip = ([x0, z0]: XZ, [x1, z1]: XZ, depth: number): Block => ({
  x: (x0 + x1) / 2, z: (z0 + z1) / 2, width: Math.hypot(x1 - x0, z1 - z0), depth, turn: -Math.atan2(z1 - z0, x1 - x0),
});

/** Shifts everything laid out along a straight street onto the bend. */
export function followBend(street: T.Object3D) {
  const matrix = new T.Matrix4(), turn = new T.Matrix4(), p = new T.Vector3();
  for (const child of street.children) {
    if (child instanceof T.InstancedMesh) {
      for (let i = 0; i < child.count; i++) {
        child.getMatrixAt(i, matrix);
        p.setFromMatrixPosition(matrix);
        const b = bend(p.z);
        matrix.setPosition(0, 0, 0).premultiply(turn.makeRotationY(Math.atan(b.slope))).setPosition(p.x + b.x, p.y, p.z);
        child.setMatrixAt(i, matrix);
      }
    } else if (child instanceof T.Mesh) {
      const { position, normal } = child.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        const b = bend(position.getZ(i));
        position.setX(i, position.getX(i) + b.x);
        p.set(normal.getX(i), normal.getY(i), normal.getZ(i) - b.slope * normal.getX(i)).normalize();
        normal.setXYZ(i, p.x, p.y, p.z);
      }
    }
  }
}

const glass = 0x3d5068, frame = 0x24282f, stoneTrim = 0xfaf1e0;

type House = { width: number; depth: number; floors: number; bays: number; balcony?: boolean; style: number };
/** Render colours and door colours, repeated out of step with the house widths. */
const renders = [0xffffff, 0xf4e6d0, 0xfffaf0, 0xeadfce, 0xfff1dc], doors = [0x3a4658, 0x6a4a35, 0x2f5a58];

/** Flat-roofed Shirazi town house. The facade lies on z = 0 facing +Z, centred on x = 0. */
export function house({ width, depth, floors, bays, balcony, style }: House) {
  const height = floors * 3.15 + 0.55, wall = [block(width, height, depth, 0, 0, -depth / 2)];
  // Stair head on the flat roof; some houses add a projecting upper room
  const side = style % 2 ? 1 : -1, tall = style % 3 === 1;
  wall.push(block(2.6, 2.1, 3, side * (width / 2 - 1.8), height, -depth / 2));
  if (!balcony) wall.push(block(width * 0.4, height - 3.3, 0.5, side * width * 0.3, 3.3, 0.2));
  const detail: T.BufferGeometry[] = [];
  const slab = (w: number, h: number, d: number, x: number, y: number, z: number, paint: number) => detail.push(tint(block(w, h, d, x, y, z), paint));
  slab(width + 0.24, 0.16, depth + 0.24, 0, height, -depth / 2, stoneTrim);
  slab(width + 0.1, 0.12, 0.12, 0, 3.15, 0.03, stoneTrim);
  slab(width + 0.06, 0.55, 0.06, 0, 0, 0.02, 0xd8c4a6);
  slab(2.8, 0.12, 3.2, side * (width / 2 - 1.8), height + 2.1, -depth / 2, stoneTrim);
  const step = width / bays;
  for (let f = 0; f < floors; f++) for (let b = 0; b < bays; b++) {
    const x = (b + 0.5) * step - width / 2, y = f * 3.15, door = f === 0 && b === Math.floor(bays / 2);
    const w = door ? 1.25 : (b + style) % 2 ? 0.95 : 1.45, h = door ? 2.4 : tall && f ? 2.15 : 1.65, low = door ? 0.02 : y + (tall && f ? 0.6 : 0.95);
    // Windows on the projecting room sit on its face
    const out = !balcony && f > 0 && Math.abs(x - side * width * 0.3) < width * 0.2 ? 0.45 : 0;
    slab(w + 0.18, h + 0.12, 0.07, x, low - (door ? 0 : 0.06), 0.02 + out, frame);
    if (door) {
      for (const s of [-1, 1]) slab(w / 2 - 0.05, h - 0.12, 0.05, x + (s * w) / 4, low + 0.02, 0.06, doors[style % 3]);
      slab(w + 0.8, 0.12, 0.7, x, h + 0.2, 0.3, stoneTrim);
      // Wall lantern
      slab(0.13, 0.22, 0.13, x + 1.05, 1.95, 0.14, frame);
      slab(0.08, 0.14, 0.15, x + 1.05, 1.99, 0.14, 0xffe2a0);
    } else {
      slab(w / 2 - 0.03, h - 0.06, 0.05, x - w / 4, low, 0.05 + out, glass);
      slab(w / 2 - 0.03, h - 0.06, 0.05, x + w / 4, low, 0.05 + out, 0x4d6480);
      slab(w + 0.34, 0.08, 0.2, x, low - 0.14, 0.08 + out, stoneTrim);
      if (f === 0) for (let i = 0; i < 7; i++) slab(0.025, h, 0.025, x + (i / 6 - 0.5) * w, low, 0.12, frame);
    }
  }
  if (balcony) {
    const w = Math.min(4.2, width * 0.55);
    slab(w, 0.16, 1.05, -width / 4, 3.12, 0.5, stoneTrim);
    for (let i = 0; i <= 20; i++) slab(0.025, 0.85, 0.025, -width / 4 + (i / 20 - 0.5) * (w - 0.08), 3.28, 0.97, frame);
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) slab(0.025, 0.85, 0.025, -width / 4 + s * (w / 2 - 0.04), 3.28, 0.16 + i * 0.2, frame);
    slab(w, 0.05, 0.05, -width / 4, 4.12, 0.97, frame);
  }
  return { wall: wall.map((geo) => tint(geo, renders[style % 5])), detail };
}

/** Tree positions in street coordinates, shared with the collision footprints. */
export const streetTrees: XZ[] = [
  ...Array.from({ length: 14 }, (_, i): XZ => [STREET.westKerb - 0.7, 34.8 - i * 9.8]),
  // The first two stand behind the garden wall and lean over it
  [1.5, -27], [1.5, -38], [STREET.eastKerb + 0.5, -66], [STREET.eastKerb + 0.5, -80],
];

/** Road, kerbs, pavements, houses and street trees around the garden corner. */
export function buildStreet(street: T.Object3D, m: StreetMaterials, isJunction: (z: number) => boolean) {
  const rnd = random(710), { west, westKerb, eastKerb, from, to } = STREET;
  const length = from - to, middle = (from + to) / 2;
  const ground = (x0: number, x1: number, z0: number, z1: number, y: number, size: number) =>
    worldUV(at(new T.PlaneGeometry(x1 - x0, z1 - z0, 1, Math.ceil((z1 - z0) / 2)).rotateX(-Math.PI / 2), (x0 + x1) / 2, y, (z0 + z1) / 2), size);
  solid(street, ground(westKerb, eastKerb, to, from, -0.02, 5), m.asphalt, false);
  solid(street, merge([
    ground(west - 14, westKerb, to, from, 0, 6), ground(eastKerb, 0.6, to, -6, 0, 4), ground(eastKerb, 34, -6, from, 0, 4),
  ]), m.paving, false);

  // Painted kerbs alternate green and white, as on most Iranian streets
  const kerb = (z: number, x: number, paint: number) => tint(block(0.26, 0.13, 1.19, x, 0, z), paint);
  for (const x of [westKerb, eastKerb]) {
    const kerbs: Place[] = [];
    for (let z = to; z < from; z += 2.4) if (x === westKerb || !isJunction(world(x, z + 1.2)[1])) kerbs.push({ x: 0, z });
    instances(street, merge([kerb(0.6, x, 0x2f8f3f), kerb(1.8, x, 0xf3efe4)]), m.painted, kerbs);
  }
  const dashes: T.BufferGeometry[] = [];
  for (let z = to; z < from; z += 6) dashes.push(at(new T.PlaneGeometry(0.15, 2.8).rotateX(-Math.PI / 2), (westKerb + eastKerb) / 2, -0.008, z));
  solid(street, tint(merge(dashes), 0xf4f1ea), m.painted, false);

  // Houses: the west row faces the road; a second row closes the view behind the spawn point
  const walls: T.BufferGeometry[] = [], details: T.BufferGeometry[] = [];
  const bushes: Place[] = [], tubs: T.BufferGeometry[] = [], trees: Place[] = [];
  const row = (x: number, turn: number, start: number, end: number) => {
    const s = Math.sign(turn);
    for (let z = start, i = 0; z > end; i++) {
      const width = [8.4, 10.2, 7.6, 9.4][i % 4], setback = [0, 0.9, 0.3, 1.3][i % 4];
      const { wall, detail } = house({ width: width - 0.15, depth: 9, floors: [2, 2, 3, 2, 2][i % 5], bays: width > 9 ? 4 : 3, balcony: i % 2 === 0, style: i });
      const cx = x - s * setback, cz = z - width / 2;
      walls.push(...wall.map((geo) => at(geo, cx, 0, cz, turn)));
      details.push(...detail.map((geo) => at(geo, cx, 0, cz, turn)));
      for (const k of [-0.3, 0.32]) {
        tubs.push(block(0.7, 0.5, 1.5, x + s * 0.45, 0, cz + k * width));
        for (const e of [-0.38, 0.38]) bushes.push({ x: x + s * 0.45, y: 0.42, z: cz + k * width + e, scale: 0.85 + rnd() * 0.3, turn: rnd() * 6 });
      }
      z -= width;
    }
  };
  row(west, Math.PI / 2, 40, to + 4);
  row(13, -Math.PI / 2, 46, 20);
  // A last pair of houses closes the view at the far end of the road
  for (const [i, cx] of [-9, 0].entries()) {
    const { wall, detail } = house({ width: 8.9, depth: 8, floors: 2, bays: 3, balcony: i === 0, style: i + 2 });
    walls.push(...wall.map((geo) => at(geo, cx, 0, to + 1)));
    details.push(...detail.map((geo) => at(geo, cx, 0, to + 1)));
  }
  solid(street, worldUV(merge(walls), 3), m.facade);
  solid(street, merge(details), m.painted);
  solid(street, worldUV(merge(tubs), 2), m.stone);
  plantBushes(street, m.leafy, m.painted, bushes);

  for (const [x, z] of streetTrees) trees.push({ x, z, turn: rnd() * 6, scale: 0.68 + rnd() * 0.24 });
  plantStreetTrees(street, m.leafy, m.painted, trees);
}

/** Pierced screen cut with eight-pointed stars, centred on x and standing on y = 0. */
export function starScreen(width: number, height: number, depth: number) {
  const shape = new T.Shape([[-width / 2, 0], [width / 2, 0], [width / 2, height], [-width / 2, height]].map(([x, y]) => new T.Vector2(x, y)));
  const columns = Math.round(width / 0.54), rows = Math.round(height / 0.54), cw = width / columns, ch = height / rows, r = Math.min(cw, ch) / 2;
  const hole = (x: number, y: number, radius: number, inner: number, points: number, turn: number) => {
    const list: T.Vector2[] = [];
    for (let i = 0; i < points * 2; i++) {
      const a = turn - (i * Math.PI) / points, q = i % 2 ? inner : radius;
      list.push(new T.Vector2(x + Math.cos(a) * q, y + Math.sin(a) * q));
    }
    shape.holes.push(new T.Path(list));
  };
  for (let i = 0; i < columns; i++) for (let j = 0; j < rows; j++) {
    hole((i + 0.5) * cw - width / 2, (j + 0.5) * ch, r * 0.86, r * 0.62, 8, 0);
    if (i && j) hole(i * cw - width / 2, j * ch, r * 0.4, r * 0.22, 4, 0);
  }
  return new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
}

/** Square stone pier with a stepped cap. */
export function pier(size: number, height: number, x: number, z: number) {
  return [
    block(size + 0.1, 0.32, size + 0.1, x, 0, z), block(size, height - 0.5, size, x, 0.3, z),
    block(size + 0.12, 0.1, size + 0.12, x, height - 0.3, z), block(size + 0.26, 0.16, size + 0.26, x, height - 0.2, z),
    block(size + 0.08, 0.1, size + 0.08, x, height - 0.04, z),
  ];
}

/** Flat ground outline filled at one height. */
export function groundShape(points: [x: number, z: number][], y: number, size: number) {
  const shape = new T.Shape(points.map(([x, z]) => new T.Vector2(x, -z)));
  return worldUV(at(new T.ShapeGeometry(shape).rotateX(-Math.PI / 2), 0, y, 0), size);
}

