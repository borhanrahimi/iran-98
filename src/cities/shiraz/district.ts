import * as T from "three";
import type { Block, City } from "../city";
import { block } from "../../environment/architecture";
import { aged } from "../../environment/ground";
import { buildClutter, planClutter } from "./clutter";
import { at, instances, merge, random, solid, tint, worldUV, type Place } from "../../environment/kit";
import type { Bay } from "../../vehicles/parked";
import { Row as Houses } from "./houses";
import { shopBoards, shopsAcross } from "./signs";
import { plantBushes, plantStreetTrees } from "../../environment/lowpoly";
import type { StreetMaterials } from "./neighborhood";
import { floodlit } from "../../environment/night";
import { eastKerbs, onForecourt } from "./east";
import { footprint, onPlanRoad } from "./plan";
import { alongAt, groundShape, strip, STREET, world, type XZ } from "./street";

// Two blocks share the bent main street: the garden, and a residential block north of it.
// Three cross streets and one east street close a loop around each. World coordinates in meters.
type Span = [low: number, high: number];
export const EAST: Span = [20.8, 26.8];
const SOUTH: Span = [14.5, 20.5], MIDDLE: Span = [-39.5, -33.5], NORTH: Span = [-73, -67];
/** The three side streets, as spans of world z. */
export const CROSS = [SOUTH, MIDDLE, NORTH];

/** World x of a line running `across` meters from the axis of the main street, at world z. */
const mainX = (across: number, z: number) => world(across, alongAt(across, z))[0];
const kerbX = (z: number) => mainX(STREET.eastKerb, z);

/** True where a cross street opens the main street's east kerb. */
export const isJunction = (z: number) => CROSS.some(([low, high]) => z > low - 0.3 && z < high + 0.3);

/** Gap in the eastern houses, where the way to the hotel leaves the crossing. */
export const DRIVEWAY = { south: -27, north: -46, middle: -36.5 };

type Row = { from: XZ; to: XZ; turn: number; homes?: boolean };
const rows: Row[] = [
  { from: [mainX(1.7, -41.6), -41.6], to: [18.4, -41.6], turn: 0 },
  { from: [mainX(1.7, -55.6), -64.6], to: [18.4, -64.6], turn: Math.PI },
  { from: [mainX(1.7, -75), -75], to: [18.4, -75], turn: 0 },
  { from: [28.8, 12], to: [28.8, DRIVEWAY.south], turn: -Math.PI / 2 },
  { from: [28.8, DRIVEWAY.north], to: [28.8, -75], turn: -Math.PI / 2 },
  // Along Boostan Street, homes only
  { from: [38.2, 12], to: [112.6, 12], turn: 0, homes: true },
  { from: [30, 23.2], to: [112.6, 23.2], turn: Math.PI, homes: true },
];
const HOUSE_DEPTH = 9;
/** The houses of a row: middle of the front, width, and how far the front stands back. */
const homesOf = ({ from, to, turn }: Row, r: number) => {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]), n = Math.round(length / 11);
  const share = Array.from({ length: n }, (_, i) => [9.6, 12.4, 10.4, 11.4][(i + r) % 4]), sum = share.reduce((a, b) => a + b);
  let done = 0;
  return share.map((part, i) => {
    const width = (part / sum) * length, t = (done + width / 2) / length, back = [0, 0.5, 0.15, 0.7][(i + r) % 4];
    done += width;
    return { width, back, x: from[0] + (to[0] - from[0]) * t - Math.sin(turn) * back, z: from[1] + (to[1] - from[1]) * t - Math.cos(turn) * back };
  });
};
/** Garden walls that close the yards between the two inner rows. */
const yardWalls: [XZ, XZ][] = [[[rows[0].from[0] + 0.3, -50.4], [rows[1].from[0] + 0.3, -55.8]], [[18.1, -50.4], [18.1, -55.8]]];

/** Zebra crossings: centre, and whether the road they cross runs along x. */
const crossings: { x: number; z: number; alongX: boolean }[] = [
  ...CROSS.flatMap(([low, high]) => {
    const z = (low + high) / 2;
    return [{ x: Math.max(kerbX(low), kerbX(high)) + 2.6, z, alongX: true }, { x: 19.2, z, alongX: true }];
  }),
  ...[29.6, 76].map((x) => ({ x, z: (SOUTH[0] + SOUTH[1]) / 2, alongX: true })),
  ...[12.6, -31.7, -41.3, -65.2].map((z) => ({ x: (EAST[0] + EAST[1]) / 2, z, alongX: false })),
];
const nearCrossing = (x: number, z: number, room: number) => crossings.some((c) =>
  c.alongX ? Math.abs(x - c.x) < room && Math.abs(z - c.z) < 4.6 : Math.abs(z - c.z) < room && Math.abs(x - c.x) < 4.6);

const treeLine = (from: XZ, to: XZ): XZ[] => {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]), n = Math.floor(length / 9);
  return Array.from({ length: n + 1 }, (_, i): XZ => [from[0] + ((to[0] - from[0]) * i) / n, from[1] + ((to[1] - from[1]) * i) / n])
    .filter(([x, z]) => !nearCrossing(x, z, 2.4) && !(x > EAST[1] && Math.abs(z - DRIVEWAY.middle) < 4.6));
};
const X: XZ = [1, 0], Z: XZ = [0, -1];
const treeRows: { trees: XZ[]; road: XZ; side: XZ; golden: (i: number) => boolean }[] = [
  { trees: treeLine([20.2, 9], [20.2, -29]), road: Z, side: [1, 0], golden: (i) => i === 2 }, { trees: treeLine([20.2, -44], [20.2, -62]), road: Z, side: [1, 0], golden: () => false },
  { trees: treeLine([27.4, 12.6], [27.4, -70]), road: Z, side: [-1, 0], golden: (i) => i % 3 === 1 },
  { trees: treeLine([rows[0].from[0] + 2, -40.1], [16, -40.1]), road: X, side: [0, 1], golden: (i) => i % 2 === 0 }, { trees: treeLine([rows[1].from[0] + 2, -66.4], [16, -66.4]), road: X, side: [0, -1], golden: (i) => i === 1 },
  { trees: treeLine([rows[2].from[0] + 3, -73.6], [17.4, -73.6]), road: X, side: [0, 1], golden: (i) => i % 3 === 0 },
  { trees: treeLine([33.4, 13.5], [111, 13.5]), road: X, side: [0, 1], golden: (i) => i % 4 === 2 },
  { trees: treeLine([36, 21.5], [111, 21.5]), road: X, side: [0, -1], golden: (i) => i % 5 === 3 },
];
const trees = treeRows.flatMap((row) => row.trees);
/** Lamps of the side streets, in world coordinates. Those on the main street belong to `boulevard.ts`. */
export const LAMPS = [
  ...[[20.3, 4.6], [20.3, -14], [20.3, -57.6]].map(([x, z]) => ({ x, z, turn: 0 })),
  ...[[27.4, -4.4], [27.4, -30.6], [27.4, -47.9]].map(([x, z]) => ({ x, z, turn: Math.PI })),
  ...[46.6, 81.6, 104.4].map((x) => ({ x, z: 21.6, turn: Math.PI / 2 })),
  { x: 8.2, z: -40.3, turn: -Math.PI / 2 }, { x: 6.4, z: -66.2, turn: Math.PI / 2 },
];

/** Cars parked along the new streets. */
export const districtCars: Bay[] = [
  { x: 25.75, z: -8, y: 0.01, turn: Math.PI, kind: "corolla", paint: 0x9a5a2c }, { x: 25.75, z: -53, y: 0.01, turn: Math.PI, kind: "vanet", paint: 0xe4dcc4 },
  { x: 2, z: -38.45, y: 0.01, turn: -Math.PI / 2, kind: "benz", paint: 0x24344f }, { x: -12, z: -71.9, y: 0.01, turn: -Math.PI / 2, kind: "minibus" },
  // A red Parvaz on its stand before the garden
  { x: 13.1, z: 11.4, turn: 1.3, kind: "rider", paint: 0xd8262c },
];

const setting = {
  rows: treeRows, lamps: LAMPS.map(({ x, z }): XZ => [x, z]), cars: districtCars.map(({ x, z }): XZ => [x, z]), doors: [],
  corners: [
    { at: [kerbX(-39.8) + 1.0, -39.8] as XZ, ways: [{ persian: "ارگ کریم‌خان", english: "Arg of Karim Khan", arrow: "ahead" as const }, { persian: "خیابان حافظ", english: "Hafez Street", arrow: "right" as const }, { persian: "هتل چمران", english: "Chamran Grand Hotel", arrow: "right" as const }] },
    { at: [kerbX(14.1) + 0.8, 14.1] as XZ, ways: [{ persian: "حافظیه", english: "Hafezieh", arrow: "ahead" as const }, { persian: "ارگ کریم‌خان", english: "Arg of Karim Khan", arrow: "ahead" as const }] },
  ],
};

export const districtBlocks: Block[] = [
  ...planClutter(setting).blocks,
  ...rows.map(({ from, to, turn }) => {
    const { x, z, width } = strip(from, to, 1), back = HOUSE_DEPTH / 2 - 0.1;
    return { x: x - Math.sin(turn) * back, z: z - Math.cos(turn) * back, width, depth: HOUSE_DEPTH + 0.2, turn };
  }),
  ...yardWalls.map(([a, b]) => ({ ...strip(a, b, 0.5), top: 2.74 })),
  ...trees.map(([x, z]) => ({ x, z, radius: 0.2 })),
];

const crossRoad = ([low, high]: Span): XZ[] => [[kerbX(low), low], [kerbX(high), high], [EAST[1], high], [EAST[1], low]];
const eastRoad = (from: number, to: number): XZ[] => [[EAST[0], from], [EAST[0], to], [EAST[1], to], [EAST[1], from]];
const roads: XZ[][] = [...CROSS.map(crossRoad), eastRoad(MIDDLE[1], SOUTH[0]), eastRoad(NORTH[1], MIDDLE[0])];

/** Kerb stones of the side streets, 2.4 m each and dropped at the crossings. */
export const districtKerbs: { x: number; z: number; turn: number }[] = [];
{
  /** `flip` when the road lies on the other side of the line. */
  const kerb = (a: XZ, b: XZ, flip = false) => {
    const { width = 0, turn } = strip(a, b, 0), n = Math.floor(width / 2.4);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
      if (!nearCrossing(x, z, 2)) districtKerbs.push({ x, z, turn: (turn ?? 0) + (flip ? Math.PI : 0) });
    }
  };
  kerb([kerbX(SOUTH[0]), SOUTH[0]], [EAST[0], SOUTH[0]]);
  kerb([kerbX(SOUTH[1]), SOUTH[1]], [EAST[1], SOUTH[1]], true);
  for (const [low, high] of [MIDDLE, NORTH]) {
    kerb([kerbX(high), high], [EAST[0], high], true);
    kerb([kerbX(low), low], [EAST[0], low]);
  }
  kerb([EAST[0], SOUTH[0]], [EAST[0], MIDDLE[1]]);
  kerb([EAST[0], MIDDLE[0]], [EAST[0], NORTH[1]]);
  kerb([EAST[1], SOUTH[0]], [EAST[1], MIDDLE[1]], true);
  // The loop before the airport
  for (const [a, b] of eastKerbs) kerb(b, a);
  kerb([EAST[1], MIDDLE[0]], [EAST[1], NORTH[0]], true);
  kerb([EAST[1], MIDDLE[0]], [38.6, MIDDLE[0]]);
  kerb([EAST[1], MIDDLE[1]], [38.6, MIDDLE[1]], true);
}
/** Whether a point is on the asphalt of a side street. */
export const onSideStreet = (x: number, z: number) =>
  onForecourt(x, z) || onPlanRoad(x, z) || (CROSS.some(([low, high]) => z > low && z < high) && x > kerbX(z) && x < EAST[1]) || (x > EAST[0] && x < EAST[1] && z < SOUTH[1] && z > NORTH[0]);

export const districtMap: City["map"] = [
  // Boostan Street
  { kind: "paved", points: [[EAST[1], 11.9], [113, 11.9], [113, 23.2], [EAST[1], 23.2]] },
  ...rows.map(({ from, to, turn }): City["map"][number] => {
    const [dx, dz] = [-Math.sin(turn) * HOUSE_DEPTH, -Math.cos(turn) * HOUSE_DEPTH];
    return { kind: "building", points: [from, to, [to[0] + dx, to[1] + dz], [from[0] + dx, from[1] + dz]] as XZ[] };
  }),
  ...rows.flatMap((row, r) => homesOf(row, r).map(({ x, z, width, back }) => ({ kind: "house" as const, points: footprint(x, z, row.turn, width - 0.12, HOUSE_DEPTH - back) }))),
  ...roads.map((points) => ({ kind: "road" as const, points })),
];

export function shopSign(text: string, color: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 112;
  const c = canvas.getContext("2d")!;
  c.fillStyle = color;
  c.fillRect(0, 0, 512, 112);
  c.strokeStyle = "#f3dca6";
  c.lineWidth = 6;
  c.strokeRect(8, 8, 496, 96);
  c.fillStyle = "#fffaf0";
  c.direction = "rtl";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = "bold 64px 'Noto Naskh Arabic', 'Sakkal Majalla', Tahoma, serif";
  c.fillText(text, 256, 56, 460);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return floodlit(new T.MeshStandardMaterial({ map, roughness: 0.6 }));
}

/** Cross streets, pavements, houses, shops and street trees that close both walking loops. */
export function buildDistrict(parent: T.Object3D, m: StreetMaterials) {
  const rnd = random(206);
  // Paving lies just under the older pavements; roads and markings are layered with depth offsets
  const edge = Array.from({ length: 19 }, (_, i) => world(0.3, -8 - i * 5));
  solid(parent, groundShape([...edge, [92, -92], [92, 36]], -0.01, 3.2), m.sidewalk, false);
  // Boostan Street runs on to the east
  solid(parent, groundShape([[EAST[1], 11.7], [113, 11.7], [113, 23.6], [EAST[1], 23.6]], -0.014, 3.2), m.sidewalk, false);
  const asphalt = aged(m.asphalt.clone(), "asphalt"), marking = aged(m.markings.clone(), "markings");
  Object.assign(asphalt, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  Object.assign(marking, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  solid(parent, merge(roads.map((points) => groundShape(points, 0.008, 5))), asphalt, false);

  const marks: T.BufferGeometry[] = [];
  const paint = (w: number, d: number, x: number, z: number) => marks.push(at(new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), x, 0.014, z));
  for (const { x, z, alongX } of crossings)
    for (let i = -2.5; i <= 2.5; i++) alongX ? paint(2.4, 0.5, x, z + i) : paint(0.5, 2.4, x + i, z);
  for (const [low, high] of CROSS)
    for (let x = kerbX(low) + 6; x < 16; x += 6) paint(2.8, 0.15, x, (low + high) / 2);
  for (const [from, to] of [[9, -28], [-46, -61]]) for (let z = from; z > to; z -= 6) paint(0.15, 2.8, (EAST[0] + EAST[1]) / 2, z);
  solid(parent, tint(merge(marks), 0xf4f1ea), marking, false);

  // Green and white kerbs
  const piece = (x: number, color: number) => tint(block(1.19, 0.13, 0.26, x, 0, 0), color), kerbs: Place[] = [];
  for (const place of districtKerbs) kerbs.push({ ...place, color: new T.Color().setScalar(0.76 + rnd() * 0.28) });
  const gutter = (x: number, paint: number) => tint(block(1.17, 0.03, 0.36, x, -0.008, 0.31), paint);
  instances(parent, merge([piece(-0.6, 0x2f8f3f), piece(0.6, 0xf3efe4), gutter(-0.6, 0xa9a49b), gutter(0.6, 0x9c978f)]), m.kerb, kerbs);

  // One mesh per row keeps culling and camera probes cheap
  const bushes: Place[] = [], pots: T.BufferGeometry[] = [], boards = shopBoards();
  let nextShop = 0, count = 14;
  rows.forEach((row, r) => {
    const { turn, homes } = row, houses = new Houses();
    homesOf(row, r).forEach(({ x, z, width, back }, i) => {
      const style = count++;
      // The row north of the garden is the shopping street; elsewhere there is a shop now and then
      const shop = !homes && (r === 0 ? i < 3 : i % 4 === 1), old = r === 0 && i === 0 || r === 2 && i === 1;
      houses.add({ width: width - 0.12, depth: HOUSE_DEPTH - back, floors: old ? 2 : [3, 4, 3, 2, 4][(i + r * 2) % 5], style, old, shop: shop ? nextShop : undefined }, x, z, turn);
      if (shop) nextShop += shopsAcross(width - 0.12);
      if (!shop && back > 0.4) {
        pots.push(at(block(1.5, 0.45, 0.5, -style % 2 ? width * 0.05 : -width * 0.05, 0, 0.3), x, 0, z, turn));
        for (const e of [-0.4, 0.4]) {
          const p = new T.Vector3((-style % 2 ? width * 0.05 : -width * 0.05) + e, 0, 0.3).applyAxisAngle(T.Object3D.DEFAULT_UP, turn);
          bushes.push({ x: x + p.x, y: 0.38, z: z + p.z, scale: 0.6 + rnd() * 0.15, turn: rnd() * 6 });
        }
      }
    });
    houses.build(parent, m, boards);
  });
  solid(parent, worldUV(merge(pots), 2), m.stone);
  plantBushes(parent, m.leafy, m.painted, bushes);
  const yard = yardWalls.flatMap(([a, b]) => {
    const { x, z, width = 0, turn = 0 } = strip(a, b, 0.4);
    return [at(block(width, 2.6, 0.4), x, 0, z, turn), at(block(width, 0.14, 0.6), x, 2.6, z, turn)];
  });
  solid(parent, worldUV(merge(yard), 2), m.buff);
  for (const autumn of [false, true])
    plantStreetTrees(parent, m.leafy, m.painted, treeRows.flatMap((row) => row.trees.filter((_, i) => row.golden(i) === autumn)).map(([x, z]) => ({ x, z, turn: rnd() * 6, scale: 0.72 + rnd() * 0.18 })), autumn);
  buildClutter(parent, m, setting);
}
