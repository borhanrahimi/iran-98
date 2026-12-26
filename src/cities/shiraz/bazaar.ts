import * as T from "three";
import type { Block, City } from "../city";
import { block } from "../../environment/architecture";
import { shopSign } from "./district";
import type { Clock } from "../../environment/kit";
import { archWall, at, instances, merge, random, solid, tint, turned, worldUV, type Place } from "../../environment/kit";
import { faceted, limb, plantBushes, plantFruitTrees } from "../../environment/lowpoly";
import type { StreetMaterials } from "./neighborhood";
import { groundShape, TURN, world, type XZ } from "./street";
import { floodlit } from "../../environment/night";
import { plantLamps } from "../../environment/lamps";
import * as tex from "../../environment/textures";
import { buildWater } from "../../environment/water";

// Vakil Bazaar in miniature: a portal on the south square, a vaulted lane of shops, the domed
// crossroads (chahar-suq), more shops, then an open caravanserai court. Everything is laid out in
// local meters with +Z running south along the lane, then turned to stand square to the main street.
const AXIS = 6, START = 48;
const HALF = 2.3, BAY = 4, NORTH_BAYS = 6, SOUTH_BAYS = 3, APOTHEM = 5.6;
const CROSS_FROM = NORTH_BAYS * BAY, CROSS = CROSS_FROM + APOTHEM, CROSS_TO = CROSS + APOTHEM;
const COURT_FROM = CROSS_TO + SOUTH_BAYS * BAY, COURT_TO = COURT_FROM + 18, COURT_HALF = 11;
const SPRING = 3.6, RISE = 2.55, CROWN = SPRING + RISE;
const FRONT_WEST = -24, FRONT_EAST = 16, DOOR = 2.1;

/** World position of a point in the bazaar: `x` meters across the lane (+X east), `z` meters in from the portal. */
export const inBazaar = (x: number, z: number): XZ => world(AXIS + x, START + z);
/** Places other modules need. */
export const BAZAAR = { gate: inBazaar(0, -3), crossroads: inBazaar(0, CROSS), court: inBazaar(0, COURT_FROM + 9), merchant: { x: 2.1, z: CROSS + 2.3 } };

const bays = [
  ...Array.from({ length: NORTH_BAYS }, (_, i) => (i + 0.5) * BAY),
  ...Array.from({ length: SOUTH_BAYS }, (_, i) => CROSS_TO + (i + 0.5) * BAY),
];
/** The six closed sides of the crossroads: turn of each, looking in. */
const sides = [1, 2, 3, 5, 6, 7].map((i) => (i * Math.PI) / 4);
const SIDE = 2 * APOTHEM * Math.tan(Math.PI / 8);
const courtTrees: XZ[] = [[-7.6, 4], [7.6, 4], [-7.6, 14], [7.6, 14]].map(([x, z]) => [x, COURT_FROM + z]);
const benches: XZ[] = [[-5, 9], [5, 9]].map(([x, z]) => [x, COURT_FROM + z]);
/** Orange trees that shade the square in front of the portal. */
const squareTrees: XZ[] = [[-5, -11], [-5, -18], [-5, -25], [5.2, -11], [5.2, -18]];
const bollards: XZ[] = [-1.05, 0, 1.05].map((x) => [x, -1.2]);

/** The court's flat roof, reached by a stair along its west wall. */
const ROOF = 5.2, STAIR = { from: COURT_FROM + 5.5, inner: -9.5, steps: 26, run: 0.3 };
const LAMPS: XZ[] = [[-5, -14.5], [5.2, -14.5]];

const box = (x0: number, x1: number, z0: number, z1: number, top?: number): Block => {
  const [x, z] = inBazaar((x0 + x1) / 2, (z0 + z1) / 2);
  return { x, z, width: x1 - x0, depth: z1 - z0, turn: TURN, ...(top !== undefined && { top }) };
};
/** Low walls around the outer edge of the roof: x from and to, z from and to. */
const parapets = [
  [-COURT_HALF - 1.9, -COURT_HALF - 1.5, COURT_FROM, COURT_TO + 1.9], [COURT_HALF + 1.5, COURT_HALF + 1.9, COURT_FROM, COURT_TO + 1.9],
  [-COURT_HALF - 1.9, COURT_HALF + 1.9, COURT_TO + 1.5, COURT_TO + 1.9],
  [-COURT_HALF - 1.9, -COURT_HALF + 0.4, COURT_FROM, COURT_FROM + 0.4], [COURT_HALF - 0.4, COURT_HALF + 1.9, COURT_FROM, COURT_FROM + 0.4],
];
const round = ([lx, lz]: XZ, radius: number, top?: number): Block => {
  const [x, z] = inBazaar(lx, lz);
  return { x, z, radius, ...(top !== undefined && { top }) };
};
export const bazaarBlocks: Block[] = [
  // Portal wall, and the corners that close the square
  box(FRONT_WEST, -DOOR, -0.8, 0.6), box(DOOR, FRONT_EAST, -0.8, 0.6), box(7, FRONT_EAST, -2.4, 0), box(-23.9, -23.1, -9, 0),
  // Shops on both sides of the lane
  ...[[0, CROSS_FROM], [CROSS_TO, COURT_FROM]].flatMap(([a, b]) => [box(-5.4, -HALF + 0.12, a, b), box(HALF - 0.12, 5.4, a, b)]),
  ...sides.map((turn): Block => {
    const [x, z] = inBazaar(-Math.sin(turn) * (APOTHEM + 0.55), CROSS - Math.cos(turn) * (APOTHEM + 0.55));
    return { x, z, width: SIDE + 0.8, depth: 1.4, turn: TURN + turn };
  }),
  // Courtyard walls
  box(-COURT_HALF - 1.5, -HALF, COURT_FROM - 0.2, COURT_FROM + 0.5), box(HALF, COURT_HALF + 1.5, COURT_FROM - 0.2, COURT_FROM + 0.5),
  box(-COURT_HALF - 1.5, COURT_HALF + 1.5, COURT_TO - 0.4, COURT_TO + 1.5, ROOF),
  box(-COURT_HALF - 1.5, -COURT_HALF + 0.4, COURT_FROM, COURT_TO, ROOF), box(COURT_HALF - 0.4, COURT_HALF + 1.5, COURT_FROM, COURT_TO, ROOF),
  // Stair, then the parapets around the roof
  ...Array.from({ length: STAIR.steps }, (_, i) => box(-COURT_HALF, STAIR.inner, STAIR.from + i * STAIR.run, STAIR.from + (i + 1) * STAIR.run, ((i + 1) * ROOF) / STAIR.steps)),
  ...parapets.map(([x0, x1, z0, z1]) => box(x0, x1, z0, z1)), ...LAMPS.map((p) => round(p, 0.13)),
  round([0, CROSS], 1.2), { ...box(-2.35, 2.35, COURT_FROM + 5.95, COURT_FROM + 12.05, 0.4), basin: { rim: 0.32, floor: 0 } },
  ...courtTrees.map((p) => round(p, 0.4)), ...squareTrees.map((p) => round(p, 0.5)), ...bollards.map((p) => round(p, 0.12, 0.81)),
  ...benches.map(([x, z]) => box(x - 0.8, x + 0.8, z - 1.1, z + 1.1, 0.47)),
];

const outline = (...points: XZ[]) => points.map(([x, z]) => inBazaar(x, z));
export const bazaarMap: City["map"] = [
  { kind: "paved", points: outline([-23.1, 0], [-23.1, -2], [FRONT_EAST - 9, -2], [FRONT_EAST - 9, 0]) },
  { kind: "building", points: outline([-23.1, 0], [FRONT_EAST - 6, 0], [FRONT_EAST - 6, 2], [5.4, 2], [5.4, COURT_FROM - 2], [COURT_HALF + 2, COURT_FROM - 2], [COURT_HALF + 2, COURT_TO + 2], [-COURT_HALF - 2, COURT_TO + 2], [-COURT_HALF - 2, COURT_FROM - 2], [-5.4, COURT_FROM - 2], [-5.4, 2], [-23.1, 2]) },
  { kind: "bazaar", points: outline([-HALF, -1], [HALF, -1], [HALF, COURT_FROM], [-HALF, COURT_FROM]) },
  { kind: "bazaar", points: Array.from({ length: 8 }, (_, i) => { const a = ((i + 0.5) * Math.PI) / 4, r = APOTHEM / Math.cos(Math.PI / 8); return inBazaar(Math.sin(a) * r, CROSS + Math.cos(a) * r); }) },
  { kind: "paved", points: outline([-COURT_HALF, COURT_FROM], [COURT_HALF, COURT_FROM], [COURT_HALF, COURT_TO], [-COURT_HALF, COURT_TO]) },
  { kind: "water", points: outline([-2, COURT_FROM + 6.4], [2, COURT_FROM + 6.4], [2, COURT_FROM + 11.6], [-2, COURT_FROM + 11.6]) },
  ...courtTrees.map(([x, z]) => ({ kind: "park" as const, points: outline([x - 1, z - 1], [x + 1, z - 1], [x + 1, z + 1], [x - 1, z + 1]) })),
];

type Paint = T.ColorRepresentation;
const piece = (w: number, h: number, d: number, x: number, y: number, z: number, paint: Paint): T.BufferGeometry => tint(block(w, h, d, x, y, z), paint);
const drum = (top: number, bottom: number, h: number, x: number, y: number, z: number, paint: Paint, n = 9): T.BufferGeometry =>
  tint(faceted(at(new T.CylinderGeometry(top, bottom, h, n), x, y + h / 2, z)), paint);

/** Thin moulding that follows a pointed opening. */
function archTrim(width: number, spring: number, rise: number, band: number, depth: number) {
  const run = (path: T.Path, w: number, r: number, back: boolean) => {
    const h = w / 2, top = spring + r;
    if (back) {
      path.moveTo(h, 0);
      path.lineTo(h, spring);
      path.bezierCurveTo(h, spring + r * 0.55, h / 2, spring + r * 0.8, 0, top);
      path.bezierCurveTo(-h / 2, spring + r * 0.8, -h, spring + r * 0.55, -h, spring);
      path.lineTo(-h, 0);
    } else {
      path.lineTo(-h, spring);
      path.bezierCurveTo(-h, spring + r * 0.55, -h / 2, spring + r * 0.8, 0, top);
      path.bezierCurveTo(h / 2, spring + r * 0.8, h, spring + r * 0.55, h, spring);
      path.lineTo(h, 0);
    }
  };
  const shape = new T.Shape();
  shape.moveTo(-width / 2, 0);
  run(shape, width, rise, false);
  shape.lineTo(width / 2 + band, 0);
  const outer = new T.Path();
  run(outer, width + band * 2, rise + band, true);
  for (const p of outer.getPoints(10).slice(1)) shape.lineTo(p.x, p.y);
  shape.closePath();
  return new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 });
}

/** One bay of pointed barrel vault with a round light well at the crown, seen from below. */
function vaultBay() {
  const position: number[] = [], uv: number[] = [], along = 12, across = 10;
  const p = (s: number, j: number) => {
    // The same curve as the arches: half a side per unit of s
    const t = 1 - Math.abs(s), k = Math.sign(s) || 1, q = 1 - t;
    const x = q ** 3 * HALF + 3 * q * q * t * HALF + 3 * q * t * t * (HALF / 2);
    const y = q ** 3 * SPRING + 3 * q * q * t * (SPRING + RISE * 0.55) + 3 * q * t * t * (SPRING + RISE * 0.8) + t ** 3 * CROWN;
    return [x * k, y, (j / along - 0.5) * BAY];
  };
  for (let i = -across; i < across; i++) for (let j = 0; j < along; j++) {
    const quad = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => ({ at: p(a / across, b), uv: [b / along * 2, a / across * 2.2] }));
    const x = (quad[0].at[0] + quad[2].at[0]) / 2, z = (quad[0].at[2] + quad[2].at[2]) / 2;
    if (Math.hypot(x, z) < 0.66) continue;
    for (const k of [0, 1, 2, 0, 2, 3]) {
      position.push(...quad[k].at);
      uv.push(...quad[k].uv);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

type Goods = { parts: (rnd: () => number) => T.BufferGeometry[] };
const wood = 0x6e4a30, darkWood = 0x4a3223, copper = 0xc8743c, brass = 0xd9a441;
const shelves = (rows: number) => Array.from({ length: rows }, (_, i) => piece(2.7, 0.05, 0.34, 0, 0.95 + i * 0.52, -1.9, wood));
/** Stock of each trade, laid out in a shop whose front stands on z = 0 and opens towards +Z. */
const trades: Goods[] = [
  {
    parts: (rnd) => {
      const spice = [0xd9921e, 0xb5341d, 0xe0b429, 0x7a8a34, 0x8a4a23, 0xc9572b, 0x6b2f2a, 0xe3cf8a], out = shelves(3);
      for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) {
        const x = -1.15 + i * 0.46, z = 0.02 - r * 0.46, y = 0.3 + r * 0.22;
        out.push(piece(0.44, y, 0.44, x, 0, z, wood), drum(0.2, 0.17, 0.26, x, y, z, 0xcbb084), tint(faceted(at(new T.ConeGeometry(0.18, 0.2, 9), x, y + 0.34, z)), spice[(i * 3 + r) % 8]));
      }
      for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) out.push(drum(0.1, 0.1, 0.26 + rnd() * 0.08, -1.2 + i * 0.3, 1 + r * 0.52, -1.9, spice[(i + r * 2) % 8], 7));
      return out;
    },
  },
  {
    parts: () => {
      const wool = [0x9b2d2a, 0x263a5e, 0xc08a4a, 0x7a2438, 0x2f5a52], out: T.BufferGeometry[] = [];
      for (let i = 0; i < 6; i++) out.push(piece(1.15, 0.07, 0.75, -0.75, 0.3 + i * 0.075, -0.45, wool[i % 5]), piece(1.17, 0.02, 0.77, -0.75, 0.365 + i * 0.075, -0.45, 0xe6d6b4));
      for (let i = 0; i < 5; i++) out.push(drum(0.14, 0.14, 1.75 + (i % 2) * 0.25, 0.3 + i * 0.29, 0.3, -1.6 + (i % 2) * 0.24, wool[(i + 1) % 5]), drum(0.05, 0.05, 1.78 + (i % 2) * 0.25, 0.3 + i * 0.29, 0.3, -1.6 + (i % 2) * 0.24, 0xe6d6b4));
      return out;
    },
  },
  {
    parts: () => {
      const silk = [0xc23b5a, 0x2b8a8a, 0xe0a83a, 0x6a4a9a, 0x3f7a4a, 0xd56a3a, 0x2f4f8f, 0xe8c7cf], out = shelves(3);
      for (let r = 0; r < 3; r++) for (let i = 0; i < 8; i++) out.push(piece(0.28, 0.34, 0.3, -1.2 + i * 0.34, 1 + r * 0.52, -1.88, silk[(i * 3 + r * 5) % 8]));
      out.push(piece(2.7, 0.62, 0.55, 0, 0.3, -0.3, wood), piece(2.8, 0.05, 0.62, 0, 0.92, -0.3, darkWood));
      for (let i = 0; i < 4; i++) out.push(piece(0.5, 0.12, 0.42, -0.95 + i * 0.63, 0.97, -0.3, silk[(i * 3 + 1) % 8]));
      for (let i = 0; i < 5; i++) out.push(piece(0.24, 0.95, 0.03, -1.1 + i * 0.55, 1.62, -0.52, silk[(i * 2 + 4) % 8]));
      return out;
    },
  },
  {
    parts: () => {
      const out = shelves(2);
      const pot = (r: number, x: number, y: number, z: number, paint: Paint) => tint(at(faceted(turned([[r * 0.6, 0], [r, r * 0.5], [r * 0.92, r], [r * 0.5, r * 1.35], [r * 0.62, r * 1.55]], 10)), x, y, z), paint);
      out.push(piece(2.7, 0.35, 0.8, 0, 0.3, -0.35, wood));
      for (let i = 0; i < 5; i++) out.push(pot([0.2, 0.15, 0.24, 0.16, 0.2][i], -1.05 + i * 0.52, 0.65, -0.25 - (i % 2) * 0.25, i % 2 ? brass : copper));
      for (let r = 0; r < 2; r++) for (let i = 0; i < 7; i++) out.push(pot(0.12, -1.15 + i * 0.38, 1 + r * 0.52, -1.9, (i + r) % 3 ? copper : brass));
      // Trays hang from the front of the shop
      for (const [x, y, r] of [[-1.1, 2.0, 0.26], [1.1, 2.0, 0.26], [0, 2.42, 0.2]]) out.push(tint(faceted(at(new T.CylinderGeometry(r, r * 0.9, 0.04, 14).rotateX(Math.PI / 2), x, y, -0.5)), copper), tint(faceted(at(new T.CylinderGeometry(r * 0.55, r * 0.55, 0.05, 12).rotateX(Math.PI / 2), x, y, -0.49)), brass));
      return out;
    },
  },
  {
    parts: () => {
      const glaze = [0x1f8fa3, 0x2456a0, 0xeee9dc, 0x37a59a, 0x1b3f7a], out = [...shelves(3), piece(2.7, 0.3, 0.8, 0, 0.3, -0.35, wood)];
      for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) out.push(tint(faceted(at(new T.CylinderGeometry(0.17, 0.13, 0.03, 12).rotateX(Math.PI / 2 - 0.2), -1.1 + i * 0.44, 1.18 + r * 0.52, -1.86)), glaze[(i + r * 2) % 5]), tint(faceted(at(new T.CylinderGeometry(0.08, 0.08, 0.035, 10).rotateX(Math.PI / 2 - 0.2), -1.1 + i * 0.44, 1.18 + r * 0.52, -1.855)), glaze[(i + r * 2 + 2) % 5]));
      for (let i = 0; i < 6; i++) out.push(tint(faceted(at(turned([[0.07, 0], [0.15, 0.1], [0.17, 0.2], [0.1, 0.32], [0.07, 0.4], [0.1, 0.45]], 9), -1.1 + i * 0.44, 0.6, -0.2 - (i % 2) * 0.3)), glaze[(i * 2) % 5]));
      return out;
    },
  },
  {
    parts: (rnd) => {
      const nuts = [0xb9874c, 0xd8b27a, 0x8fa04a, 0x7a4a2c, 0xe9d9b0, 0xe39a5f], out = [piece(2.8, 0.42, 1.0, 0, 0.3, -0.35, wood), ...shelves(2)];
      for (let r = 0; r < 2; r++) for (let i = 0; i < 5; i++) out.push(piece(0.5, 0.08, 0.44, -1.1 + i * 0.55, 0.72, -0.12 - r * 0.47, darkWood), tint(faceted(at(new T.ConeGeometry(0.24, 0.16, 8), -1.1 + i * 0.55, 0.87, -0.12 - r * 0.47)), nuts[(i + r * 2) % 6]));
      for (let r = 0; r < 2; r++) for (let i = 0; i < 8; i++) out.push(piece(0.24, 0.2 + rnd() * 0.12, 0.22, -1.2 + i * 0.34, 1 + r * 0.52, -1.9, [0xc94f6d, 0xf0e2c4, 0x3b8f86, 0xe0a83a][(i + r) % 4]));
      return out;
    },
  },
];

/** Names over the three stalls of each trade, in the order of `trades`. */
const stalls: [name: string, color: string][][] = [
  [["ادویه و عطاری", "#8c4a24"], ["زعفران قائنات", "#a83a1f"], ["گیاهان کوهستان", "#4a5f2a"]],
  [["فرش شیراز", "#7a2f2d"], ["گلیم و گبه", "#2f3f6b"], ["قالی قشقایی", "#8a5a1f"]],
  [["پارچه‌فروشی", "#23627a"], ["حریر و ترمه", "#6a3a6f"], ["پارچه عروس", "#a8506a"]],
  [["مس و خاتم", "#6b4a1f"], ["مسگری پدربزرگ", "#8a3f1f"], ["قلم‌زنی نقش", "#3a3f4a"]],
  [["کاشی و سفال", "#0b6b7d"], ["سفال لالجین", "#1f4f8a"], ["کاشی هفت‌رنگ", "#1f7a5a"]],
  [["آجیل و مسقطی", "#3f6b3a"], ["مسقطی لاری", "#8a2f4f"], ["خشکبار انجیر", "#5f3a5a"]],
];
/** Makes the stock of each stall its own: other dyes, and gaps where something was sold. */
function assorted(parts: T.BufferGeometry[], variant: number, rnd: () => number) {
  const paint = new T.Color(), hsl = { h: 0, s: 0, l: 0 }, size = new T.Vector3(), middle = new T.Vector3();
  return parts.filter((geo) => {
    geo.computeBoundingBox();
    geo.boundingBox!.getSize(size);
    geo.boundingBox!.getCenter(middle);
    if (middle.z < -1.7 && Math.max(size.x, size.y, size.z) < 0.4 && rnd() < 0.14) return false;
    const color = geo.getAttribute("color");
    paint.fromBufferAttribute(color as T.BufferAttribute, 0).getHSL(hsl);
    if (hsl.s < 0.45 || size.x > 2) return true;
    paint.setHSL((hsl.h + variant * 0.09 + (rnd() - 0.5) * 0.05 + 1) % 1, hsl.s * (0.8 + rnd() * 0.2), hsl.l * (0.85 + rnd() * 0.3));
    for (let i = 0; i < color.count; i++) color.setXYZ(i, paint.r, paint.g, paint.b);
    return true;
  });
}

/** Shiraz style carpet: a lozenge medallion in a framed field. White wool takes the instance colour. */
function carpetTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 384;
  const c = canvas.getContext("2d")!, rnd = random(1343);
  const frame = (inset: number, paint: string) => { c.fillStyle = paint; c.fillRect(inset, inset, 256 - inset * 2, 384 - inset * 2); };
  frame(0, "#e9dcc0"); frame(8, "#3a3f5c"); frame(14, "#e6cf9a"); frame(18, "#ffffff"); frame(44, "#e6cf9a"); frame(48, "#e8e2da");
  const lozenge = (x: number, y: number, r: number, paint: string) => {
    c.fillStyle = paint;
    c.beginPath();
    for (let i = 0; i <= 8; i++) { const t = i / 8; c.lineTo(x + Math.round((t * r) / 5) * 5, y - Math.round(((1 - t) * r * 1.4) / 5) * 5); }
    for (let i = 0; i <= 8; i++) { const t = i / 8; c.lineTo(x + Math.round(((1 - t) * r) / 5) * 5, y + Math.round((t * r * 1.4) / 5) * 5); }
    for (let i = 0; i <= 8; i++) { const t = i / 8; c.lineTo(x - Math.round((t * r) / 5) * 5, y + Math.round(((1 - t) * r * 1.4) / 5) * 5); }
    for (let i = 0; i <= 8; i++) { const t = i / 8; c.lineTo(x - Math.round(((1 - t) * r) / 5) * 5, y - Math.round((t * r * 1.4) / 5) * 5); }
    c.fill();
  };
  for (const y of [112, 192, 272]) { lozenge(128, y, 44, "#33405f"); lozenge(128, y, 34, "#e6cf9a"); lozenge(128, y, 26, "#a83a2f"); lozenge(128, y, 12, "#f3e7cb"); }
  for (let i = 0; i < 26; i++) lozenge(i % 2 ? 31 : 225, 30 + i * 13, 6, ["#33405f", "#a83a2f"][(i >> 1) % 2]);
  for (let i = 0; i < 15; i++) for (const y of [31, 353]) lozenge(44 + i * 12, y, 5, i % 2 ? "#33405f" : "#a83a2f");
  for (let i = 0; i < 60; i++) lozenge(62 + rnd() * 132, 62 + rnd() * 260, 3 + rnd() * 2, ["#33405f", "#e6cf9a", "#7d2b2a"][i % 3]);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

function portalSign() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#0b5f7d"; c.fillRect(0, 0, 1024, 256);
  c.strokeStyle = "#e9c987"; c.lineWidth = 12; c.strokeRect(14, 14, 996, 228);
  c.lineWidth = 3; c.strokeRect(34, 34, 956, 188);
  c.fillStyle = "#fffaf0"; c.textAlign = "center"; c.textBaseline = "middle"; c.direction = "rtl";
  c.font = "bold 170px 'Noto Naskh Arabic', 'Sakkal Majalla', 'Traditional Arabic', Tahoma, serif";
  c.fillText("بازار وکیل", 512, 124, 900);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return floodlit(new T.MeshStandardMaterial({ map, roughness: 0.45 }));
}

export function buildBazaar(scene: T.Object3D, m: StreetMaterials, clock: Clock) {
  const root = new T.Object3D(), rnd = random(1343);
  root.name = "Vakil Bazaar";
  const [ox, oz] = inBazaar(0, 0);
  root.position.set(ox, 0, oz);
  root.rotation.y = TURN;
  scene.add(root);
  const brick = m.buff.clone(), floor = m.paving.clone();
  brick.side = T.DoubleSide;
  // Indoor surfaces see less of the sky than the street does
  brick.envMapIntensity = floor.envMapIntensity = 0.5;
  brick.color.set(0xf2dcc0);
  floor.color.set(0xe2d2c0);
  const plain = m.buff, painted = m.painted;
  const tile = new T.MeshStandardMaterial({ map: tex.floralTexture(), roughness: 0.4 });
  const glow = new T.MeshStandardMaterial({ vertexColors: true, emissive: 0xffc777, emissiveIntensity: 1.5, roughness: 0.6 });
  const both = [Math.PI / 2, -Math.PI / 2];

  // Ground
  solid(root, merge([groundShape([[-23, 2], [-23, -2], [FRONT_EAST - 3, -2], [FRONT_EAST - 3, 2]], 0, 4)]), m.paving, false);
  solid(root, merge([
    groundShape([[-HALF, 0], [HALF, 0], [HALF, CROSS_FROM + 1], [-HALF, CROSS_FROM + 1]].map(([x, z]): XZ => [x, z]), 0.012, 3),
    groundShape([[-7, CROSS_FROM - 1], [7, CROSS_FROM - 1], [7, CROSS_TO + 1], [-7, CROSS_TO + 1]], 0.008, 3),
    groundShape([[-HALF, CROSS_TO], [HALF, CROSS_TO], [HALF, COURT_FROM + 0.6], [-HALF, COURT_FROM + 0.6]], 0.012, 3),
  ]), floor, false);
  solid(root, groundShape([[-COURT_HALF - 1, COURT_FROM], [COURT_HALF + 1, COURT_FROM], [COURT_HALF + 1, COURT_TO + 1], [-COURT_HALF - 1, COURT_TO + 1]], 0.006, 4), m.paving, false);

  // Front: blind arches either side of a tall tiled portal
  const portal = { width: 4.2, spring: 3.7, rise: 2.2 }, blind = { width: 2.7, spring: 2.5, rise: 1.2 };
  const fronts: number[] = [];
  for (let x = -5.6; x > FRONT_WEST + 1; x -= 3.6) fronts.push(x);
  for (let x = 5.6; x < FRONT_EAST - 1; x += 3.6) fronts.push(x);
  instances(root, worldUV(merge([at(archWall(3.6, 5.4, 0.5, blind), 0, 0, -0.5).rotateY(Math.PI), at(block(3.6, 5.4, 0.3), 0, 0, 0.5)]), 2), plain, fronts.map((x) => ({ x, z: 0 })));
  instances(root, merge([
    tint(at(archTrim(blind.width, blind.spring, blind.rise, 0.1, 0.06), 0, 0, 0).rotateY(Math.PI).translate(0, 0, -0.0), 0x1f8fa3),
    piece(3.6, 0.18, 0.8, 0, 5.4, 0.15, 0xf0dfc0), piece(3.6, 0.5, 0.62, 0, 0, 0.2, 0xd8c4a6),
  ]), painted, fronts.map((x) => ({ x, z: 0 })));
  solid(root, worldUV(merge([
    at(archWall(7.6, 8.8, 1.3, portal).rotateY(Math.PI), 0, 0, 0.6), block(0.7, 9.4, 1.7, -3.75, 0, -0.1), block(0.7, 9.4, 1.7, 3.75, 0, -0.1),
    block(1.6, 3.1, 8.2, -23.9, 0, -5), block(1, 3.1, 2.4, 7.5, 0, -1.2),
  ]), 2), plain);
  const spandrel = archWall(6.6, 6.7, 0.05, { width: portal.width + 0.5, spring: portal.spring, rise: portal.rise + 0.25 });
  solid(root, worldUV(at(spandrel.rotateY(Math.PI), 0, 0.02, -0.72), 1.7), tile, false);
  solid(root, merge([
    at(tint(archTrim(portal.width, portal.spring, portal.rise, 0.2, 0.12), 0x1f8fa3).rotateY(Math.PI), 0, 0, -0.7),
    piece(8.4, 0.25, 1.9, 0, 9.4, -0.1, 0xf0dfc0), piece(6.9, 0.14, 0.14, 0, 6.75, -0.76, 0xe9c987), piece(6.9, 0.14, 0.14, 0, 8.5, -0.76, 0xe9c987),
  ]), painted);
  solid(root, at(new T.PlaneGeometry(6.4, 1.6).rotateY(Math.PI), 0, 7.68, -0.74), portalSign(), false);

  // Vaults on transverse ribs
  instances(root, vaultBay(), brick, bays.map((z) => ({ x: 0, z })));
  const rib = { width: 4.15, spring: 3.45, rise: 2.4 };
  const ribs = [0.25, ...Array.from({ length: NORTH_BAYS }, (_, i) => (i + 1) * BAY), ...Array.from({ length: SOUTH_BAYS + 1 }, (_, i) => CROSS_TO + i * BAY)];
  instances(root, worldUV(archWall(5.6, 6.6, 0.44, rib).translate(0, 0, -0.22), 2), brick, ribs.map((z) => ({ x: 0, z })));
  instances(root, tint(turned([[0.98, CROWN - 0.5], [0.62, CROWN - 0.14], [0.62, CROWN + 0.5]], 14), 0xf0dfc0), painted, bays.map((z) => ({ x: 0, z })));

  // Shop fronts, with their back rooms
  const opening = { width: 3, spring: 1.95, rise: 0.85 };
  const shopPlaces = bays.flatMap((z, i) => both.map((turn, side) => ({ x: side ? HALF : -HALF, z, turn, trade: (i * 2 + side * 3 + (i > 2 ? 1 : 0)) % trades.length })));
  instances(root, worldUV(at(archWall(BAY, 3.75, 0.42, opening), 0, 0, -0.42), 2), brick, shopPlaces);
  const room = 0xc9a27a;
  instances(root, merge([
    tint(archTrim(opening.width, opening.spring, opening.rise, 0.09, 0.05), 0x1f8fa3), piece(3.5, 0.3, 2.3, 0, 0, -1.2, 0xb39272),
    piece(3.5, 3.3, 0.1, 0, 0, -2.2, room), piece(0.1, 3.3, 2, -1.7, 0, -1.2, room), piece(0.1, 3.3, 2, 1.7, 0, -1.2, room), piece(3.6, 0.1, 2.3, 0, 3.1, -1.2, darkWood),
  ]), painted, shopPlaces);
  trades.forEach(({ parts }, i) => {
    const places = shopPlaces.filter((p) => p.trade === i);
    if (!places.length) return;
    places.forEach(({ x, z, turn }, k) => {
      const place = (geo: T.BufferGeometry) => at(geo, x, 0, z, turn), [name, color] = stalls[i][k];
      solid(root, place(merge(assorted(parts(rnd), k, rnd))), painted);
      solid(root, place(at(new T.PlaneGeometry(2.1, 0.46), 0, 3.22, 0.05)), shopSign(name, color), false);
    });
  });

  // Crossroads: eight sides under one dome
  const niche = { width: 3.7, spring: 2.9, rise: 1.5 }, drumTop = 6;
  const sidePlaces = sides.map((turn) => ({ x: -Math.sin(turn) * APOTHEM, z: CROSS - Math.cos(turn) * APOTHEM, turn }));
  instances(root, worldUV(at(archWall(SIDE + 0.1, drumTop, 0.4, niche), 0, 0, -0.4), 2), brick, sidePlaces);
  instances(root, merge([
    tint(archTrim(niche.width, niche.spring, niche.rise, 0.13, 0.06), 0x1f8fa3), piece(SIDE + 0.4, 5, 0.1, 0, 0, -1.25, room), piece(3.9, 0.3, 1, 0, 0, -0.7, 0xb39272),
    piece(0.1, 5, 1, -1.95, 0, -0.75, room), piece(0.1, 5, 1, 1.95, 0, -0.75, room), piece(4, 0.1, 1, 0, 4.6, -0.75, darkWood),
  ]), painted, sidePlaces);
  // Above the two lanes the drum closes down to the vaults
  solid(root, worldUV(merge([CROSS_FROM, CROSS_TO].map((z) => at(archWall(SIDE + 0.5, drumTop, 0.4, rib), 0, 0, z - 0.2))), 2), brick);
  const dome: [number, number][] = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    return [6.1 * Math.cos(t * 1.42) ** 0.85, drumTop + 3.7 * Math.sin(t * 1.42)];
  });
  const cap = turned(dome, 24), uv = cap.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 16, uv.getY(i) * 3.4);
  solid(root, at(cap, 0, 0, CROSS), brick);
  solid(root, merge([
    tint(at(turned([[5.95, drumTop - 0.45], [5.95, drumTop + 0.1]], 8).rotateY(Math.PI / 8), 0, 0, CROSS), 0x1f8fa3),
    tint(at(turned([[5.9, drumTop - 0.55], [5.9, drumTop - 0.45]], 8).rotateY(Math.PI / 8), 0, 0, CROSS), 0xe9c987),
    tint(at(turned([[5.9, drumTop + 0.1], [5.7, drumTop + 0.24]], 8).rotateY(Math.PI / 8), 0, 0, CROSS), 0xe9c987),
  ]), Object.assign(painted.clone(), { side: T.DoubleSide }), false);
  // Octagonal basin with a small jet
  const ringOf = (profile: [number, number][], paint: Paint) => tint(at(faceted(turned(profile, 8)).rotateY(Math.PI / 8), 0, 0, CROSS), paint);
  solid(root, merge([
    ringOf([[1.2, 0], [1.2, 0.48], [1.24, 0.5], [1.24, 0.6], [0.98, 0.6], [0.98, 0.3]], 0xe6d7bd), ringOf([[0.99, 0.49], [0.001, 0.49]], 0x3aa3b0),
    ringOf([[0.16, 0.45], [0.12, 0.95], [0.4, 1.05], [0.42, 1.12], [0.001, 1.08]], 0xe6d7bd),
  ]), painted);

  // Carpets on the walls of the crossroads and folded over the court benches
  const carpets = new T.MeshStandardMaterial({ map: carpetTexture(), roughness: 0.95, side: T.DoubleSide });
  const wool = [0xb8463a, 0x5a6f9a, 0xc98a4a, 0x8f3a52, 0x4f8078, 0xb86a3a];
  instances(root, at(new T.PlaneGeometry(1.7, 2.6), 0, 2.15, -1.17), carpets, sidePlaces.flatMap((p, i) => [-0.9, 0.9].map((k, j) => ({ ...p, x: p.x + Math.cos(p.turn) * k, z: p.z - Math.sin(p.turn) * k, color: wool[(i * 2 + j) % 6] }))), { cast: false });
  instances(root, at(new T.PlaneGeometry(1.1, 1.65), 0, 1.95, -2.12), carpets, shopPlaces.filter((p) => p.trade === 1).map((p, i) => ({ ...p, color: wool[i % 6] })), { cast: false });

  // Brass lamps under every rib, brighter ones around the crossroads
  const lamp = (y: number) => [drum(0.008, 0.008, 6 - y, 0, y + 0.3, 0, 0x3a2c20, 5), drum(0.03, 0.15, 0.12, 0, y + 0.26, 0, brass, 8), drum(0.13, 0.06, 0.05, 0, y - 0.05, 0, brass, 8)];
  const lamps: Place[] = ribs.filter((z) => z > 1).map((z) => ({ x: 0, z })), around = sidePlaces.map(({ x, z }) => ({ x: x * 0.62, z: CROSS + (z - CROSS) * 0.62 }));
  instances(root, merge(lamp(3.55)), painted, [...lamps, ...around], { cast: false });
  instances(root, drum(0.14, 0.11, 0.26, 0, 3.55, 0, 0xffe6b0, 8), glow, [...lamps, ...around], { cast: false });
  // Daylight falling through the crown of each vault
  const shaft = new T.MeshBasicMaterial({ color: 0xffe9c4, transparent: true, opacity: 0.018, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false });
  const pool = new T.MeshBasicMaterial({ color: 0xffe2b0, transparent: true, opacity: 0.13, blending: T.AdditiveBlending, depthWrite: false });
  instances(root, at(new T.CylinderGeometry(0.6, 1.15, CROWN - 0.1, 14, 1, true), 0, (CROWN - 0.1) / 2, 0), shaft, [...bays.map((z) => ({ x: 0, z })), { x: 0, z: CROSS, scale: [1.8, 1.55, 1.8] }], { cast: false, receive: false, detail: true });
  instances(root, at(new T.CircleGeometry(1.1, 20).rotateX(-Math.PI / 2), 0, 0.03, 0), pool, bays.map((z) => ({ x: 0, z })), { cast: false, receive: false, detail: true });

  // Caravanserai court
  const cell = { width: 2.5, spring: 2.1, rise: 1.1 }, court: Place[] = [];
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) court.push({ x: s * COURT_HALF, z: COURT_FROM + 1.8 + i * 3.6, turn: (-s * Math.PI) / 2 });
  for (let i = 0; i < 6; i++) court.push({ x: -9.1 + i * 3.64, z: COURT_TO, turn: Math.PI });
  for (const x of [-9.1, -5.46, 5.46, 9.1]) court.push({ x, z: COURT_FROM + 0.3, turn: 0 });
  instances(root, worldUV(merge([at(archWall(3.66, 5, 0.4, cell), 0, 0, -0.4)]), 2), plain, court);
  instances(root, merge([
    tint(archTrim(cell.width, cell.spring, cell.rise, 0.1, 0.05), 0x1f8fa3), piece(3.66, 5, 0.1, 0, 0, -1.3, 0xd9b48a), piece(3.7, 0.16, 1.6, 0, 5, -0.6, 0xf0dfc0),
    piece(1.1, 2.1, 0.06, 0, 0, -1.22, 0x2f6d6a), piece(3.66, 0.35, 0.1, 0, 0, 0.02, 0xe6d7bd),
  ]), painted, court);
  instances(root, at(new T.PlaneGeometry(3.66, 0.75), 0, 4.3, 0.012), tile, court, { cast: false });
  solid(root, worldUV(merge([-1, 1].flatMap((s) => [
    block(1.6, 5, 0.6, s * 3.1, 0, COURT_FROM + 0.1), block(0.7, 5.16, 0.7, s * (COURT_HALF + 0.2), 0, COURT_FROM + 0.1), block(0.7, 5.16, 0.7, s * (COURT_HALF + 0.2), 0, COURT_TO + 0.2),
  ])), 2), plain);
  const px = 2.2, pz = 2.9, mid = COURT_FROM + 9;
  solid(root, merge([
    piece(px * 2, 0.4, 0.3, 0, 0, mid - pz, 0xe6d7bd), piece(px * 2, 0.4, 0.3, 0, 0, mid + pz, 0xe6d7bd), piece(0.3, 0.4, pz * 2 + 0.3, -px, 0, mid, 0xe6d7bd), piece(0.3, 0.4, pz * 2 + 0.3, px, 0, mid, 0xe6d7bd),
    // Wooden day beds with cushions
    ...benches.flatMap(([x, z]) => [piece(1.5, 0.08, 2.1, x, 0.38, z, wood), piece(0.06, 0.4, 2.1, x + Math.sign(x) * 0.74, 0.44, z, wood),
      ...[-1, 1].flatMap((a) => [-1, 1].map((b) => piece(0.09, 0.4, 0.09, x + a * 0.66, 0, z + b * 0.95, darkWood))),
      piece(0.2, 0.3, 0.7, x + Math.sign(x) * 0.58, 0.48, z - 0.5, 0xa83a2f), piece(0.2, 0.3, 0.7, x + Math.sign(x) * 0.58, 0.48, z + 0.5, 0x33405f)]),
    ...courtTrees.flatMap(([x, z]) => [piece(1.3, 0.28, 1.3, x, 0, z, 0xe6d7bd), piece(1.1, 0.04, 1.1, x, 0.28, z, 0x7a5a3e)]),
    ...squareTrees.flatMap(([x, z]) => [piece(1, 0.3, 1, x, 0, z, 0xe6d7bd), piece(0.84, 0.04, 0.84, x, 0.3, z, 0x7a5a3e)]),
    ...bollards.flatMap(([x, z]) => [drum(0.09, 0.11, 0.75, x, 0, z, 0x3a3d42), drum(0.1, 0.1, 0.06, x, 0.75, z, brass)]),
  ]), painted);
  buildWater(root, clock, 0.28, [{ x: 0, z: mid, width: px * 2 - 0.3, length: pz * 2 - 0.3 }]);
  // Stair and roof terrace
  const flight = Array.from({ length: STAIR.steps }, (_, i) => ({ height: ((i + 1) * ROOF) / STAIR.steps, z: STAIR.from + (i + 0.5) * STAIR.run }));
  const wide = COURT_HALF + STAIR.inner, centre = (STAIR.inner - COURT_HALF) / 2, deep = 1.9;
  solid(root, worldUV(merge([
    ...flight.map(({ height, z }) => block(wide, height - 0.05, STAIR.run, centre, 0, z)),
    ...parapets.map(([x0, x1, z0, z1]) => block(x1 - x0, 0.8, z1 - z0, (x0 + x1) / 2, ROOF, (z0 + z1) / 2)),
  ]), 2), plain);
  solid(root, merge([
    ...flight.map(({ height, z }) => piece(wide + 0.06, 0.05, STAIR.run + 0.03, centre, height - 0.05, z, 0xf0dfc0)),
    ...[-1, 1].map((s) => piece(deep, 0.16, COURT_TO - COURT_FROM, s * (COURT_HALF + 0.55), ROOF - 0.16, (COURT_FROM + COURT_TO) / 2, 0xe2cba8)),
    piece(2 * COURT_HALF + 3, 0.16, deep, 0, ROOF - 0.16, COURT_TO + 0.55, 0xe2cba8),
    ...parapets.map(([x0, x1, z0, z1]) => piece(x1 - x0 + 0.12, 0.08, z1 - z0 + 0.12, (x0 + x1) / 2, ROOF + 0.8, (z0 + z1) / 2, 0xf0dfc0)),
  ]), painted);
  plantLamps(root, m.homes, LAMPS.map(([x, z]) => ({ x, z, turn: x < 0 ? 0 : Math.PI })));
  instances(root, new T.PlaneGeometry(1.4, 2).rotateX(-Math.PI / 2), carpets, benches.map(([x, z], i) => ({ x, y: 0.47, z, color: wool[i * 2] })), { cast: false });
  plantFruitTrees(root, m.leafy, painted, [...courtTrees, ...squareTrees].map(([x, z], i) => ({ x, y: 0.25, z, turn: i * 1.7, scale: 0.92 + (i % 3) * 0.06 })));
  // Pots of green along the front
  const pots = [-3.2, 3.2, -9.2, -12.8, 5.6].map((x) => ({ x, z: -1.35 }));
  instances(root, merge([drum(0.36, 0.26, 0.5, 0, 0, 0, 0xb5673f)]), painted, pots);
  plantBushes(root, m.leafy, painted, pots.map((p, i) => ({ ...p, y: 0.32, scale: 0.75, turn: i })));

  // The road ends at the square behind a painted kerb
  const kerbs = merge([piece(1.19, 0.13, 0.26, -0.6, 0, 0, 0x2f8f3f), piece(1.19, 0.13, 0.26, 0.6, 0, 0, 0xf3efe4)]);
  instances(root, kerbs, painted, Array.from({ length: 3 }, (_, i) => ({ x: -12.6 + i * 2.4, z: -2 })));
  // Festoon of lights above the entrance
  const string = Array.from({ length: 13 }, (_, i) => ({ x: -3 + i * 0.5, y: 6.35 - 0.5 * Math.sin((i / 12) * Math.PI), z: -0.95 }));
  solid(root, merge(string.slice(1).map((b, i) => limb([string[i].x, string[i].y, -0.95], [b.x, b.y, -0.95], 0.01, 0.01, 0x3a2c20, 4))), painted, false);
  instances(root, tint(new T.IcosahedronGeometry(0.055, 0), 0xffe6b0), glow, string.map((p) => ({ ...p, y: p.y - 0.06 })), { cast: false });
}
