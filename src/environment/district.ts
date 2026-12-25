import * as T from "three";
import type { Block, City } from "../city";
import { block } from "./architecture";
import { at, instances, merge, random, solid, tint, worldUV, type Place } from "./kit";
import { plantBushes, plantStreetTrees } from "./lowpoly";
import type { StreetMaterials } from "./neighborhood";
import { alongAt, groundShape, house, strip, STREET, world, type XZ } from "./street";

// Two blocks share the bent main street: the garden, and a residential block north of it.
// Three cross streets and one east street close a loop around each. World coordinates in meters.
type Span = [low: number, high: number];
const SOUTH: Span = [14.5, 20.5], MIDDLE: Span = [-39.5, -33.5], NORTH: Span = [-73, -67], EAST: Span = [20.8, 26.8];
const CROSS = [SOUTH, MIDDLE, NORTH];

/** World x of a line running `across` meters from the axis of the main street, at world z. */
const mainX = (across: number, z: number) => world(across, alongAt(across, z))[0];
const kerbX = (z: number) => mainX(STREET.eastKerb, z);

/** True where a cross street opens the main street's east kerb. */
export const isJunction = (z: number) => CROSS.some(([low, high]) => z > low - 0.3 && z < high + 0.3);

type Row = { from: XZ; to: XZ; turn: number };
const rows: Row[] = [
  { from: [mainX(1.7, -41.6), -41.6], to: [18.4, -41.6], turn: 0 },
  { from: [mainX(1.7, -55.6), -64.6], to: [18.4, -64.6], turn: Math.PI },
  { from: [mainX(1.7, -75), -75], to: [28.6, -75], turn: 0 },
  { from: [28.8, 21], to: [28.8, -75], turn: -Math.PI / 2 },
];
const HOUSE_DEPTH = 9;
/** Garden walls that close the yards between the two inner rows. */
const yardWalls: [XZ, XZ][] = [[[rows[0].from[0] + 0.3, -50.4], [rows[1].from[0] + 0.3, -55.8]], [[18.1, -50.4], [18.1, -55.8]]];

/** Zebra crossings: centre, and whether the road they cross runs along x. */
const crossings: { x: number; z: number; alongX: boolean }[] = [
  ...CROSS.flatMap(([low, high]) => {
    const z = (low + high) / 2;
    return [{ x: Math.max(kerbX(low), kerbX(high)) + 2.6, z, alongX: true }, { x: 19.2, z, alongX: true }];
  }),
  ...[12.6, -31.7, -41.3, -65.2].map((z) => ({ x: (EAST[0] + EAST[1]) / 2, z, alongX: false })),
];
const nearCrossing = (x: number, z: number, room: number) => crossings.some((c) =>
  c.alongX ? Math.abs(x - c.x) < room && Math.abs(z - c.z) < 4.6 : Math.abs(z - c.z) < room && Math.abs(x - c.x) < 4.6);

const treeLine = (from: XZ, to: XZ): XZ[] => {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]), n = Math.floor(length / 9);
  return Array.from({ length: n + 1 }, (_, i): XZ => [from[0] + ((to[0] - from[0]) * i) / n, from[1] + ((to[1] - from[1]) * i) / n])
    .filter(([x, z]) => !nearCrossing(x, z, 2.4));
};
const trees: XZ[] = [
  ...treeLine([20.2, 9], [20.2, -29]), ...treeLine([20.2, -44], [20.2, -62]), ...treeLine([27.4, 17], [27.4, -70]),
  ...treeLine([rows[0].from[0] + 2, -40.1], [16, -40.1]), ...treeLine([rows[1].from[0] + 2, -66.4], [16, -66.4]),
  ...treeLine([rows[2].from[0] + 3, -73.6], [24, -73.6]),
];

/** Cars parked along the new streets. */
export const districtCars: (Place & { turn: number })[] = [
  { x: 25.75, z: -8, turn: Math.PI, color: 0x7f8a92 }, { x: 25.75, z: -53, turn: Math.PI, color: 0xf0ede4 },
  { x: 2, z: -38.45, turn: -Math.PI / 2, color: 0x35506b }, { x: -12, z: -71.95, turn: -Math.PI / 2, color: 0x8a3430 },
].map((p) => ({ ...p, y: 0.01 }));

export const districtBlocks: Block[] = [
  ...rows.map(({ from, to, turn }) => {
    const { x, z, width } = strip(from, to, 1), back = HOUSE_DEPTH / 2 - 0.1;
    return { x: x - Math.sin(turn) * back, z: z - Math.cos(turn) * back, width, depth: HOUSE_DEPTH + 0.2, turn };
  }),
  ...yardWalls.map(([a, b]) => strip(a, b, 0.5)),
  ...trees.map(([x, z]) => ({ x, z, radius: 0.2 })),
  ...districtCars.map(({ x, z, turn }) => ({ x, z, width: 1.7, depth: 3.8, turn })),
];

const crossRoad = ([low, high]: Span): XZ[] => [[kerbX(low), low], [kerbX(high), high], [EAST[1], high], [EAST[1], low]];
const eastRoad = (from: number, to: number): XZ[] => [[EAST[0], from], [EAST[0], to], [EAST[1], to], [EAST[1], from]];
const roads: XZ[][] = [...CROSS.map(crossRoad), eastRoad(MIDDLE[1], SOUTH[0]), eastRoad(NORTH[1], MIDDLE[0])];

export const districtMap: City["map"] = [
  ...rows.map(({ from, to, turn }): City["map"][number] => {
    const [dx, dz] = [-Math.sin(turn) * HOUSE_DEPTH, -Math.cos(turn) * HOUSE_DEPTH];
    return { kind: "building", points: [from, to, [to[0] + dx, to[1] + dz], [from[0] + dx, from[1] + dz]] as XZ[] };
  }),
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
  return new T.MeshStandardMaterial({ map, roughness: 0.6 });
}

/** Cross streets, pavements, houses, shops and street trees that close both walking loops. */
export function buildDistrict(parent: T.Object3D, m: StreetMaterials) {
  const rnd = random(206);
  // Paving lies just under the older pavements; roads and markings are layered with depth offsets
  const edge = Array.from({ length: 19 }, (_, i) => world(0.3, -8 - i * 5));
  solid(parent, groundShape([...edge, [44, -92], [44, 36]], -0.01, 4), m.paving, false);
  const asphalt = m.asphalt.clone(), marking = m.painted.clone();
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

  // Green and white kerbs, dropped at the crossings
  const piece = (x: number, color: number) => tint(block(1.19, 0.13, 0.26, x, 0, 0), color), kerbs: Place[] = [];
  const kerb = (a: XZ, b: XZ) => {
    const { width = 0, turn } = strip(a, b, 0), n = Math.floor(width / 2.4);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
      if (!nearCrossing(x, z, 2)) kerbs.push({ x, z, turn });
    }
  };
  kerb([kerbX(SOUTH[0]), SOUTH[0]], [EAST[0], SOUTH[0]]);
  kerb([kerbX(SOUTH[1]), SOUTH[1]], [EAST[1], SOUTH[1]]);
  for (const [low, high] of [MIDDLE, NORTH]) {
    kerb([kerbX(high), high], [EAST[0], high]);
    kerb([kerbX(low), low], [low === NORTH[0] ? EAST[1] : EAST[0], low]);
  }
  kerb([EAST[0], SOUTH[0]], [EAST[0], MIDDLE[1]]);
  kerb([EAST[0], MIDDLE[0]], [EAST[0], NORTH[1]]);
  kerb([EAST[1], SOUTH[1]], [EAST[1], NORTH[0]]);
  instances(parent, merge([piece(-0.6, 0x2f8f3f), piece(0.6, 0xf3efe4)]), m.painted, kerbs);

  // One mesh per row keeps culling and camera probes cheap
  const shops = [["نانوایی", "#8c4a24"], ["کتاب‌فروشی حافظ", "#0b6b7d"], ["فالوده شیرازی", "#7a2f4d"], ["عطاری", "#3f6b3a"]];
  const bushes: Place[] = [], pots: T.BufferGeometry[] = [];
  rows.forEach(({ from, to, turn }, r) => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]), n = Math.round(length / 9.2);
    const share = Array.from({ length: n }, (_, i) => [8.4, 10.2, 7.6, 9.4][(i + r) % 4]), sum = share.reduce((a, b) => a + b);
    const walls: T.BufferGeometry[] = [], details: T.BufferGeometry[] = [];
    let done = 0;
    share.forEach((part, i) => {
      const width = (part / sum) * length, t = (done + width / 2) / length, back = [0, 0.5, 0.15, 0.7][(i + r) % 4];
      const x = from[0] + (to[0] - from[0]) * t - Math.sin(turn) * back, z = from[1] + (to[1] - from[1]) * t - Math.cos(turn) * back;
      const put = (geo: T.BufferGeometry) => at(geo, x, 0, z, turn);
      const { wall, detail } = house({ width: width - 0.12, depth: HOUSE_DEPTH - back, floors: [2, 3, 2, 2, 3][(i + r * 2) % 5], bays: width > 9 ? 4 : 3, balcony: (i + r) % 2 === 0, style: i + r * 3 });
      walls.push(...wall.map(put));
      details.push(...detail.map(put));
      if (i === 1) {
        // A shop awning and sign over the ground floor
        details.push(put(tint(at(new T.BoxGeometry(width * 0.7, 0.06, 1).rotateX(0.32), 0, 2.72, 0.5), [0xb5472f, 0x1f7f86, 0xc26a8c, 0x5f8a45][r])));
        const sign = new T.Mesh(at(new T.PlaneGeometry(2.9, 0.63), 0, 3.12, 0.26), shopSign(shops[r][0], shops[r][1]));
        sign.position.set(x, 0, z);
        sign.rotation.y = turn;
        parent.add(sign);
        details.push(put(tint(block(3.0, 0.72, 0.16, 0, 2.76, 0.17), 0x2a2d33)));
      } else if (back > 0.4) {
        pots.push(put(block(1.5, 0.45, 0.5, -width * 0.3, 0, 0.3)));
        for (const e of [-0.4, 0.4]) {
          const p = new T.Vector3(-width * 0.3 + e, 0, 0.3).applyAxisAngle(T.Object3D.DEFAULT_UP, turn);
          bushes.push({ x: x + p.x, y: 0.38, z: z + p.z, scale: 0.6 + rnd() * 0.15, turn: rnd() * 6 });
        }
      }
      done += width;
    });
    solid(parent, worldUV(merge(walls), 3), m.facade);
    solid(parent, merge(details), m.painted);
  });
  solid(parent, worldUV(merge(pots), 2), m.stone);
  plantBushes(parent, m.leafy, m.painted, bushes);
  const yard = yardWalls.flatMap(([a, b]) => {
    const { x, z, width = 0, turn = 0 } = strip(a, b, 0.4);
    return [at(block(width, 2.6, 0.4), x, 0, z, turn), at(block(width, 0.14, 0.6), x, 2.6, z, turn)];
  });
  solid(parent, worldUV(merge(yard), 2), m.buff);
  plantStreetTrees(parent, m.leafy, m.painted, trees.map(([x, z]) => ({ x, z, turn: rnd() * 6, scale: 0.72 + rnd() * 0.18 })));
}
