import * as T from "three";
import { block } from "../../environment/architecture";
import { isGolden } from "./clutter";
import { Row } from "./houses";
import { at, instances, merge, random, solid, tint, worldUV, type Place } from "../../environment/kit";
import { plantStreetTrees } from "../../environment/lowpoly";
import { shopBoards, shopsAcross, STREET_SHOPS } from "./signs";
import type { Block } from "../city";
import type { StreetMaterials } from "./neighborhood";

export type XZ = [x: number, z: number];

/** Across-street layout in meters. The street runs along local -Z; +X is the garden side. */
export const STREET = { west: -17.1, westKerb: -14.4, medianWest: -8.9, medianEast: -6.9, eastKerb: -0.88, from: 46, to: -106 };

/** Water channel along the far pavement, between the kerb and the trees. */
export const JUB = { x: STREET.westKerb - 0.6, width: 0.42, deep: 0.13 };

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

/** Tree positions in street coordinates, shared with the collision footprints. */
export const streetTrees: XZ[] = [
  ...Array.from({ length: 14 }, (_, i): XZ => [STREET.westKerb - 0.6, 34.8 - i * 9.8]),
  // The first two stand behind the garden wall and lean over it
  [1.5, -27], [1.5, -38], [STREET.eastKerb + 0.5, -66], [STREET.eastKerb + 0.5, -80],
];

/** Where the kerb stones of the main street begin, 2.4 m apart. The east kerb opens at every side street. */
export const mainKerbs = (isJunction: (z: number) => boolean) => [STREET.westKerb, STREET.eastKerb].flatMap((x) =>
  Array.from({ length: Math.ceil((STREET.from - STREET.to) / 2.4) }, (_, i) => ({ x, along: STREET.to + i * 2.4 })).filter(({ along }) => along < STREET.from && (x === STREET.westKerb || !isJunction(world(x, along + 1.2)[1]))));

/** Shops and flats along the far side, and the row that closes the view behind the spawn point. */
const ROWS = [{ x: STREET.west, turn: Math.PI / 2, start: 40, end: -90, seed: 0 }, { x: 13, turn: -Math.PI / 2, start: 46, end: 20, seed: 3 }];
function widthsAlong(start: number, end: number, seed: number) {
  const list: { z: number; width: number }[] = [];
  for (let z = start, i = 0; z > end + 6; i++) {
    const width = Math.min([12.4, 9.6, 14.2, 11, 13][(i + seed) % 5], z - end);
    list.push({ z: z - width / 2, width });
    z -= width;
  }
  return list;
}
export const streetHouseMap = ROWS.flatMap(({ x, turn, start, end, seed }) => widthsAlong(start, end, seed).map(({ z, width }) => {
  const back = x - Math.sign(turn) * 9, a = z + width / 2 - 0.1, b = z - width / 2 + 0.1;
  return { kind: "house" as const, points: [world(x, a), world(x, b), world(back, b), world(back, a)] };
}));

/** Road, kerbs, pavements, houses and street trees around the garden corner. */
export function buildStreet(street: T.Object3D, m: StreetMaterials, isJunction: (z: number) => boolean) {
  const rnd = random(710), { west, westKerb, medianWest, medianEast, eastKerb, from, to } = STREET;
  const length = from - to, middle = (from + to) / 2;
  const ground = (x0: number, x1: number, z0: number, z1: number, y: number, size: number) =>
    worldUV(at(new T.PlaneGeometry(x1 - x0, z1 - z0, 1, Math.ceil((z1 - z0) / 2)).rotateX(-Math.PI / 2), (x0 + x1) / 2, y, (z0 + z1) / 2), size);
  solid(street, ground(westKerb, eastKerb, to, from, -0.02, 5), m.asphalt, false);
  solid(street, merge([
    ground(eastKerb, 34, -6, from, 0, 4),
  ]), m.paving, false);
  // The far pavement parts for the water channel
  solid(street, merge([ground(eastKerb, 0.6, to, -6, 0, 3.2), ground(west - 14, JUB.x - JUB.width / 2, to, from, 0, 3.2), ground(JUB.x + JUB.width / 2, westKerb, to, from, 0, 3.2)]), m.sidewalk, false);

  // Painted kerbs alternate green and white, as on most Iranian streets
  const kerb = (z: number, x: number, paint: number) => tint(block(0.26, 0.13, 1.19, x, 0, z), paint);
  // A shallow concrete gutter runs along the foot of each kerb, cast in pieces
  const gutter = (z: number, x: number, paint: number) => tint(block(0.36, 0.035, 1.17, x + (x === westKerb ? 0.31 : -0.31), -0.04, z), paint);
  for (const x of [westKerb, eastKerb]) {
    const kerbs: Place[] = mainKerbs(isJunction).filter((kerb) => kerb.x === x).map(({ along }) => ({ x: 0, z: along, color: new T.Color().setScalar(0.76 + rnd() * 0.28) }));
    instances(street, merge([kerb(0.6, x, 0x2f8f3f), kerb(1.8, x, 0xf3efe4), gutter(0.6, x, 0xa9a49b), gutter(1.8, x, 0x9c978f)]), m.kerb, kerbs);
  }
  const dashes: T.BufferGeometry[] = [];
  for (const x of [(westKerb + medianWest) / 2, (medianEast + eastKerb) / 2]) for (let z = to; z < from; z += 6) dashes.push(at(new T.PlaneGeometry(0.15, 2.8).rotateX(-Math.PI / 2), x, -0.008, z));
  solid(street, tint(merge(dashes), 0xf4f1ea), m.markings, false);

  // Houses: shops and flats line the far side; a second row closes the view behind the spawn point
  const trees: Place[] = [], turned: Place[] = [], boards = shopBoards();
  let nextShop = STREET_SHOPS;
  const row = ({ x, turn, start, end, seed }: (typeof ROWS)[number], shops: (i: number) => boolean) => {
    const houses = new Row(), floors = [4, 3, 4, 5, 3, 4, 3];
    widthsAlong(start, end, seed).forEach(({ z, width }, i) => {
      const old = shops(i) && i % 4 === 3, shop = shops(i) ? nextShop : undefined;
      if (shop !== undefined) nextShop += shopsAcross(width - 0.15);
      houses.add({ width: width - 0.15, depth: 10, floors: old ? 2 : floors[(i + seed) % 7], style: i + seed * 4, old, shop }, x - Math.sign(turn) * [0, 0.35, 0.15][i % 3], z, turn);
    });
    houses.build(street, m, boards);
  };
  row(ROWS[0], (i) => i % 3 !== 1);
  row(ROWS[1], () => false);

  streetTrees.forEach(([x, z], i) => (isGolden(i) ? turned : trees).push({ x, z, turn: rnd() * 6, scale: x < STREET.westKerb ? 1.05 + rnd() * 0.3 : 0.72 + rnd() * 0.2 }));
  plantStreetTrees(street, m.leafy, m.painted, trees);
  plantStreetTrees(street, m.leafy, m.painted, turned, true);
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

