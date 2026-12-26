import * as T from "three";
import type { Block, City } from "../city";
import { block } from "../../environment/architecture";
import { DRIVEWAY, EAST } from "./district";
import { aged } from "../../environment/ground";
import { at, DETAIL_LAYER, instances, merge, random, solid, tint, worldUV, type Clock, type Place } from "../../environment/kit";
import { plantLamps } from "../../environment/lamps";
import { faceted, plantBushes, plantPalms, plantRoses, plantSpires, plantStreetTrees } from "../../environment/lowpoly";
import type { StreetMaterials } from "./neighborhood";
import { glowing, lamplit } from "../../environment/night";
import { bayBlocks, type Bay } from "../../vehicles/parked";
import { hotelSign } from "./signs";
import type { XZ } from "./street";
import { buildWater } from "../../environment/water";
import { flyFlags } from "../../environment/wind";

// Chamran Grand Hotel, after photographs of the real tower: two white slabs with sloping peaks on either side of a
// glass lift shaft, green ribbon windows and a base of orange stone. The forecourt, the lobby and the place are invented.
const SITE = { west: 37.8, east: 84, south: -12, north: -62 }, MID = DRIVEWAY.middle;
/** Podium: its front, back and ends, and the walkable lobby inside it. */
const PODIUM = { front: 58, back: 82, south: -17, north: -56, high: 10.4 };
const LOBBY = { back: 73.5, south: MID + 11.5, north: MID - 11.5, high: 5.2 }, DOOR = 1.9;
/** The oval drive in front: centre, outer and inner half axes. */
const RING = { x: 47.2, out: [8.6, 12], inner: [4.5, 7.6] };
const POOL = { x: RING.x, z: MID, width: 3.6, length: 8.2 };
const CANOPY = { from: 50.4, to: 58.3, half: 7.2, high: 4.5 };
/** The tower: how far each half reaches from the middle, and the rooms below its peaks. */
const TOWER = { front: 64.5, back: 79.5, inner: 2.5, outer: 14.6, floors: 21, floor: 3.1 };
const EAVES = PODIUM.high + 1 + TOWER.floors * TOWER.floor;

const box = (x0: number, x1: number, z0: number, z1: number, top?: number): Block => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, width: Math.abs(x1 - x0), depth: Math.abs(z1 - z0), turn: 0, ...(top !== undefined && { top }) });
const rect = (x0: number, x1: number, z0: number, z1: number): XZ[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const oval = ([a, b]: number[], n = 28): XZ[] => Array.from({ length: n }, (_, i): XZ => [RING.x + a * Math.cos((i / n) * Math.PI * 2), MID + b * Math.sin((i / n) * Math.PI * 2)]);

const DESK = { x: 70.6, z: MID, long: 6 }, BAR = { x: 66.5, z: LOBBY.north + 2.6, long: 6.4 };
const COLUMNS: XZ[] = [[62.4, MID - 6], [62.4, MID + 6], [68, MID - 6], [68, MID + 6]];
/** Sofas face each other over low tables: centre, and whether they run along x. */
const SOFAS: XZ[] = [[61.6, LOBBY.south - 2.6], [66.6, LOBBY.south - 2.6]];
const CARS: Bay[] = [
  { x: 43.4, z: -22, y: 0.01, turn: -Math.PI / 2, kind: "p405", paint: 0xc9b48c }, { x: 50.6, z: -21.9, y: 0.01, turn: Math.PI / 2, kind: "megane", paint: 0x202329 },
];
const PARKING = rect(39.6, 56, -24.9, -19.6);
const LAWNS = [rect(40, 56, -18.9, -13.4), rect(40, 56, -60.6, -50)];
const LAMPS = [{ x: 39.2, z: MID + 7.9, turn: 0 }, { x: 39.2, z: MID - 7.9, turn: 0 }, { x: 56.6, z: MID + 10.6, turn: Math.PI }, { x: 56.6, z: MID - 10.6, turn: Math.PI }];
const PALMS: XZ[] = [[RING.x, MID - 5.8], [RING.x, MID + 5.8], [56.6, MID - 18], [56.6, MID + 18]];
const TREES: XZ[] = [[43, -15.6], [49.5, -16.6], [44.5, -53.6], [51.5, -56.4]];
const POSTS: XZ[] = [[56.7, MID - 5.6], [56.7, MID + 5.6]], FLAGS: XZ[] = [[54.6, -14.6], [54.6, -16.1], [54.6, -17.6]];

export const hotelBlocks: Block[] = [
  // Site walls, then the podium round its lobby
  box(SITE.west - 0.3, SITE.east, SITE.south - 0.2, SITE.south + 0.2, 1.5), box(SITE.west - 0.3, SITE.east, SITE.north - 0.2, SITE.north + 0.2, 1.5), box(SITE.east - 0.2, SITE.east + 0.2, SITE.north, SITE.south),
  box(PODIUM.front, PODIUM.back, PODIUM.north, LOBBY.north), box(PODIUM.front, PODIUM.back, LOBBY.south, PODIUM.south), box(LOBBY.back, PODIUM.back, LOBBY.north, LOBBY.south),
  box(PODIUM.front, PODIUM.front + 0.4, LOBBY.north, MID - DOOR), box(PODIUM.front, PODIUM.front + 0.4, MID + DOOR, LOBBY.south),
  box(DESK.x - 0.45, DESK.x + 0.45, DESK.z - DESK.long / 2, DESK.z + DESK.long / 2, 1.12), box(BAR.x - BAR.long / 2, BAR.x + BAR.long / 2, BAR.z - 0.4, BAR.z + 0.4, 1.12),
  ...COLUMNS.map(([x, z]) => ({ x, z, radius: 0.42 })), ...POSTS.map(([x, z]) => ({ x, z, radius: 0.4 })),
  ...SOFAS.flatMap(([x, z]) => [box(x - 0.95, x + 0.95, z + 0.85, z + 1.75, 0.46), box(x - 0.95, x + 0.95, z - 1.75, z - 0.85, 0.46), box(x - 0.5, x + 0.5, z - 0.3, z + 0.3, 0.42)]),
  { ...box(POOL.x - POOL.width / 2 - 0.35, POOL.x + POOL.width / 2 + 0.35, POOL.z - POOL.length / 2 - 0.35, POOL.z + POOL.length / 2 + 0.35, 0.42), basin: { rim: 0.33, floor: -0.05 } },
  ...LAMPS.map(({ x, z }) => ({ x, z, radius: 0.13 })), ...[...PALMS, ...TREES].map(([x, z]) => ({ x, z, radius: 0.2 })), ...FLAGS.map(([x, z]) => ({ x, z, radius: 0.08 })),
  ...CARS.flatMap(bayBlocks),
];

export const hotelMap: City["map"] = [
  { kind: "paved", points: [[EAST[1], DRIVEWAY.north], [SITE.west - 0.5, DRIVEWAY.north], [SITE.west - 0.5, SITE.north], [SITE.east, SITE.north], [SITE.east, SITE.south], [SITE.west - 0.5, SITE.south], [SITE.west - 0.5, DRIVEWAY.south], [EAST[1], DRIVEWAY.south]] },
  { kind: "road", points: rect(EAST[1], 40, MID - 3, MID + 3) }, { kind: "road", points: oval(RING.out) }, { kind: "road", points: PARKING },
  { kind: "park", points: oval(RING.inner) }, ...LAWNS.map((points) => ({ kind: "park" as const, points })),
  { kind: "water", points: rect(POOL.x - POOL.width / 2, POOL.x + POOL.width / 2, POOL.z - POOL.length / 2, POOL.z + POOL.length / 2) },
  { kind: "landmark", points: rect(PODIUM.front, PODIUM.back, PODIUM.north, PODIUM.south) },
  { kind: "bazaar", points: rect(PODIUM.front, LOBBY.back, LOBBY.north, LOBBY.south) },
];
export const HOTEL = { site: box(SITE.west, SITE.east, SITE.north, SITE.south), door: [55.2, MID] as XZ, desk: [DESK.x + 1.15, MID + 0.6] as XZ, guest: [DESK.x - 1.35, MID + 0.6] as XZ, porter: [57.0, MID + 2.9] as XZ, sofa: [SOFAS[0][0] + 0.3, SOFAS[0][1] + 1.28] as XZ, sofaHigh: 0.46 };
export const hotelCars = CARS;

const cream = 0xf1e6d2, stone = 0xe2d2b6, brass = 0xc99a45, teal = 0x1f7f86, green = [0x2f7d74, 0x3c8f83, 0x276a66, 0x4a9a96, 0x2a5f6a], warm = 0xffe3ac;

/** Like `lamplit`, but for rooms: every surface is lit from within, by day as well. */
function indoors(material: T.MeshStandardMaterial) {
  lamplit(material);
  const night = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    night.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace("* vGlow * night;", "* vGlow * (0.12 + 0.2 * night) + diffuseColor.rgb * vec3(1.0, 0.84, 0.62) * (0.24 + 0.34 * night);");
  };
  material.customProgramCacheKey = () => "indoors";
  return material;
}

export function buildHotel(parent: T.Object3D, m: StreetMaterials, clock: Clock) {
  const rnd = random(2011), detail: T.BufferGeometry[] = [], walls: T.BufferGeometry[] = [], panes: T.BufferGeometry[] = [], inside: T.BufferGeometry[] = [];
  const put = (geo: T.BufferGeometry, paint: number, glow = 0, list = detail) => list.push(glowing(tint(geo, paint), glow));
  const slab = (x0: number, x1: number, y: number, h: number, z0: number, z1: number, paint: number, glow = 0, list = detail) => put(block(x1 - x0, h, Math.abs(z1 - z0), (x0 + x1) / 2, y, (z0 + z1) / 2), paint, glow, list);
  const ground = (points: XZ[], y: number, size: number) => worldUV(at(new T.ShapeGeometry(new T.Shape(points.map(([x, z]) => new T.Vector2(x, -z)))).rotateX(-Math.PI / 2), 0, y, 0), size);

  // Forecourt: paving, the oval drive and its island
  solid(parent, merge([ground(rect(EAST[1] + 2, PODIUM.back + 2, SITE.north, SITE.south), 0.004, 4)]), m.paving, false);
  const layer = (material: T.Material, step: number) => Object.assign(material, { polygonOffset: true, polygonOffsetFactor: -2 * step, polygonOffsetUnits: -4 * step });
  solid(parent, merge([ground(rect(EAST[1], 40, MID - 3, MID + 3), 0.01, 5), ground(oval(RING.out), 0.01, 5), ground(PARKING, 0.01, 5)]), layer(aged(m.asphalt.clone(), "asphalt"), 1), false);
  solid(parent, merge([...LAWNS.map((points) => ground(points, 0.03, 4)), ground(oval(RING.inner), 0.06, 4)]), layer(m.lawn.clone(), 2), false);
  const edge: Place[] = [], hem = (points: XZ[]) => points.forEach(([ax, az], i) => {
    const [bx, bz] = points[(i + 1) % points.length], long = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(long / 1.2));
    for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; edge.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, turn: -Math.atan2(bz - az, bx - ax), scale: [long / n / 1.2, 1, 1], color: new T.Color().setScalar(0.86 + rnd() * 0.16) }); }
  });
  hem(oval(RING.inner, 24));
  LAWNS.forEach(hem);
  instances(parent, tint(block(1.19, 0.13, 0.22), cream), m.painted, edge);
  // White bays for the parked cars
  const lines: T.BufferGeometry[] = [];
  for (const x of [40.2, 46.9, 47.9, 54.6]) lines.push(at(new T.PlaneGeometry(0.1, 3.4).rotateX(-Math.PI / 2), x, 0.02, -21.9));
  solid(parent, tint(merge(lines), 0xf4f1ea), layer(aged(m.markings.clone(), "markings"), 3), false);

  // Pool with a tiled rim and jets
  const rimX = POOL.width / 2 + 0.17, rimZ = POOL.length / 2 + 0.17;
  solid(parent, worldUV(merge([...[-1, 1].map((s) => block(0.35, 0.42, POOL.length + 0.7, POOL.x + s * rimX, 0, POOL.z)), ...[-1, 1].map((s) => block(POOL.width, 0.42, 0.35, POOL.x, 0, POOL.z + s * rimZ))]), 2), m.stone);
  for (const s of [-1, 1]) { slab(POOL.x + s * (rimX + 0.18) - 0.01, POOL.x + s * (rimX + 0.18) + 0.01, 0.08, 0.22, POOL.z - rimZ, POOL.z + rimZ, teal); slab(POOL.x - rimX, POOL.x + rimX, 0.08, 0.22, POOL.z + s * (rimZ + 0.18) - 0.01, POOL.z + s * (rimZ + 0.18) + 0.01, teal); }
  buildWater(parent, clock, 0.3, [POOL]);
  const spray: T.BufferGeometry[] = [];
  for (let i = -3; i <= 3; i++) {
    const high = 2.5 - Math.abs(i) * 0.42;
    put(faceted(at(new T.CylinderGeometry(0.05, 0.08, 0.16, 8), POOL.x, 0.36, POOL.z + i * 1.05)), brass);
    spray.push(at(new T.CylinderGeometry(0.02, 0.05, high, 6), POOL.x, 0.4 + high / 2, POOL.z + i * 1.05), at(new T.ConeGeometry(0.24, high * 0.34, 9, 1, true), POOL.x, 0.4 + high * 0.86, POOL.z + i * 1.05));
  }
  solid(parent, merge(spray), new T.MeshLambertMaterial({ color: 0xe3f6fb, transparent: true, opacity: 0.5, depthWrite: false, side: T.DoubleSide }), false);

  // Podium: a blank band of orange stone over dark glass, with the lobby in the middle
  const { front, back, high } = PODIUM, BAND = 5.3;
  for (const [a, b] of [[PODIUM.north, LOBBY.north], [LOBBY.south, PODIUM.south]]) {
    walls.push(block(back - front, high, b - a, (front + back) / 2, 0, (a + b) / 2));
    slab(front - 0.06, front + 0.02, 0.35, 4.4, a + 0.3, b - 0.3, 0x24333a, 0.25);
    for (let i = 0; i < 3; i++) {
      const z = a + ((i + 0.5) * (b - a)) / 3, w = (b - a) / 3 - 0.5;
      slab(front - 0.09, front, 0.5, 2.6, z - w / 2, z + w / 2, [0xc9a56a, 0x6f8f95, 0xb8786a][i], 0.7);
      slab(front - 0.12, front, 3.3, 1.2, z - w / 2, z + w / 2, green[i], 0.5);
      slab(front - 0.2, front + 0.02, 0.3, 4.6, z - w / 2 - 0.2, z - w / 2, 0x3a3f42);
    }
  }
  walls.push(block(back - LOBBY.back, high, LOBBY.south - LOBBY.north, (back + LOBBY.back) / 2, 0, MID), block(back - front, high - LOBBY.high, LOBBY.south - LOBBY.north, (front + back) / 2, LOBBY.high, MID));
  // Courses of travertine, each slab a shade of its own
  const rows = 9, tall = (high - BAND) / rows;
  const clad = (from: number, to: number, place: (a: number, b: number, y: number, paint: number) => void) => {
    for (let r = 0; r < rows; r++) for (let at = from - rnd() * 2.4; at < to; ) {
      const next = at + 2 + rnd() * 2.2, tone = new T.Color(0xe0a468).offsetHSL((rnd() - 0.5) * 0.012, 0, (rnd() - 0.5) * 0.05);
      place(Math.max(from, at), Math.min(to, next) - 0.02, BAND + r * tall, tone.getHex());
      at = next;
    }
  };
  slab(front - 0.72, back + 0.3, BAND - 0.02, high - BAND, PODIUM.north - 0.3, PODIUM.south + 0.3, 0xb07a4c);
  clad(PODIUM.north - 0.3, PODIUM.south + 0.3, (a, b, y, paint) => slab(front - 0.76, front - 0.7, y, tall - 0.03, a, b, paint));
  for (const s of [-1, 1]) { const z = s > 0 ? PODIUM.south + 0.3 : PODIUM.north - 0.3; clad(front - 0.72, back + 0.3, (a, b, y, paint) => slab(a, b, y, tall - 0.03, z - 0.04, z + 0.04, paint)); }
  slab(front - 0.8, back + 0.36, high, 0.16, PODIUM.north - 0.36, PODIUM.south + 0.36, 0xcb9058);
  // White lattice railing round the terrace
  for (let z = PODIUM.north; z < PODIUM.south - 0.5; z += 1.5) for (const lean of [-1, 1]) put(at(new T.BoxGeometry(0.05, 1.7, 0.05).rotateX(lean * 0.98), front - 0.5, high + 0.6, z + 0.75), 0xeceeee);
  for (const y of [0.16, 1.08]) slab(front - 0.54, front - 0.46, high + y, 0.07, PODIUM.north, PODIUM.south, 0xeceeee);
  // Lobby front: piers, transoms, tall panes and two open sliding leaves
  for (let i = 0; i <= 8; i++) { const z = LOBBY.north + (i / 8) * (LOBBY.south - LOBBY.north); if (i !== 4) slab(front - 0.06, front + 0.4, 0, LOBBY.high, z - 0.14, z + 0.14, stone); }
  for (const s of [-1, 1]) {
    const far = MID + s * (LOBBY.south - MID), near = MID + s * DOOR, low = Math.min(far, near), long = Math.abs(far - near);
    panes.push(at(new T.PlaneGeometry(long, LOBBY.high - 0.2).rotateY(-Math.PI / 2), front + 0.12, LOBBY.high / 2, low + long / 2));
    slab(front + 0.02, front + 0.2, 0, 0.16, low, low + long, brass);
    slab(front + 0.02, front + 0.2, 3.1, 0.1, low, low + long, brass);
    slab(front - 0.05, front + 0.35, 0, 3.2, near - 0.09, near + 0.09, brass);
    panes.push(at(new T.PlaneGeometry(1.7, 2.9).rotateY(-Math.PI / 2), front + 0.3, 1.5, near + s * 0.95));
    slab(front + 0.28, front + 0.33, 0.05, 2.95, near + s * 1.8 - 0.03, near + s * 1.8 + 0.03, brass);
  }
  slab(front - 0.05, front + 0.35, 3.1, 0.22, MID - DOOR, MID + DOOR, brass);
  panes.push(at(new T.PlaneGeometry(DOOR * 2, LOBBY.high - 3.4).rotateY(-Math.PI / 2), front + 0.12, (LOBBY.high + 3.3) / 2, MID));

  // Canopy over the drive: a bowed slab with a lit ceiling on two stone posts
  const bow = (grow: number) => { const s = new T.Shape(); s.moveTo(-CANOPY.to, -CANOPY.half - grow); s.quadraticCurveTo(-CANOPY.from + 0.8 + grow, -CANOPY.half - grow, -CANOPY.from + grow, 0); s.quadraticCurveTo(-CANOPY.from + 0.8 + grow, CANOPY.half + grow, -CANOPY.to, CANOPY.half + grow); s.closePath(); return s; };
  const roof = (grow: number, deep: number, y: number) => at(new T.ExtrudeGeometry(bow(grow), { depth: deep, bevelEnabled: false, curveSegments: 10 }).rotateX(Math.PI / 2).scale(-1, 1, 1), 0, y + deep, MID);
  // Scaling by -1 turns the faces inside out
  const right = (geo: T.BufferGeometry) => { const flat = geo.index ? geo.toNonIndexed() : geo; for (const name of ["position", "normal", "uv"]) { const a = flat.getAttribute(name); for (let i = 0; i < a.count; i += 3) for (let k = 0; k < a.itemSize; k++) { const v = a.getComponent(i, k); a.setComponent(i, k, a.getComponent(i + 1, k)); a.setComponent(i + 1, k, v); } } flat.computeVertexNormals(); return flat; };
  put(right(roof(0, 0.42, CANOPY.high)), cream);
  put(right(roof(0.12, 0.09, CANOPY.high + 0.4)), brass);
  put(right(roof(-0.6, 0.03, CANOPY.high - 0.03)), 0xfff3d8, 1.1);
  for (const [x, z] of POSTS) { put(at(new T.CylinderGeometry(0.3, 0.34, CANOPY.high, 14), x, CANOPY.high / 2, z), stone); put(at(new T.CylinderGeometry(0.42, 0.42, 0.24, 14), x, 0.12, z), 0x6b5a48); put(at(new T.CylinderGeometry(0.38, 0.3, 0.3, 14), x, CANOPY.high - 0.15, z), brass); }
  solid(parent, at(new T.PlaneGeometry(9.6, 3.6).rotateY(-Math.PI / 2), front - 0.79, BAND + 2.75, MID + 10.4), hotelSign(), false);
  slab(RING.x + RING.out[0] + 0.15, front + 4.5, 0.012, 0.012, MID - 1.3, MID + 1.3, 0x8a2f38);

  // Tower. `rise` is the height of the peak over the eaves; the southern half is the taller one and stands a little forward
  const { floors, floor, inner, outer } = TOWER, white = 0xf3f3f1, shadeWhite = 0xdcdedf, dark = 0x23292d;
  for (const [s, rise, step] of [[1, 14.2, -0.5], [-1, 11.6, 0]] as const) {
    const x0 = TOWER.front + step, x1 = TOWER.back + step, near = MID + s * inner, far = MID + s * outer, lo = Math.min(near, far), hi = Math.max(near, far), wide = hi - lo;
    const roofAt = (z: number) => EAVES + 3.4 + rise * (1 - Math.abs(z - near) / wide);
    /** Distance from the shaft at which the roof comes down to a height. */
    const reach = (y: number) => T.MathUtils.clamp((1 - (y - EAVES - 3.4) / rise) * wide, 0, wide);
    const gable = new T.Shape([[lo, high], [hi, high], [hi, roofAt(hi)], [lo, roofAt(lo)]].map(([z, y]) => new T.Vector2(-z, y)));
    put(at(new T.ExtrudeGeometry(gable, { depth: x1 - x0 - 0.7, bevelEnabled: false }).rotateY(Math.PI / 2), x0 + 0.35, 0, 0), dark);
    for (const [face, out] of [[x0, -1], [x1, 1]] as const) {
      const flat = (y: number, h: number, a: number, b: number, paint: number, deep = 0.35, glow = 0) => slab(Math.min(face, face - out * deep), Math.max(face, face - out * deep), y, h, Math.min(a, b), Math.max(a, b), paint, glow);
      // White frame: a pier at each side and a band under every row of windows
      flat(high, EAVES + 3.4 - high, far, far - s * 0.85, white, 0.7);
      flat(high, roofAt(near) - high - 0.3, near, near + s * 0.75, white, 0.7);
      flat(high, 1, lo, hi, white, 0.5);
      for (let f = 0; f < floors; f++) {
        const y = high + 1 + f * floor;
        flat(y + 2.05, floor - 2.05, lo, hi, white, 0.5);
        flat(y + 2.0, 0.06, lo, hi, shadeWhite, 0.42);
        const panes = 8, from = near + s * 0.75, w = (wide - 1.6) / panes, suite = rnd() < 0.36 ? 0.5 + rnd() * 0.6 : 0;
        for (let i = 0; i < panes; i++) {
          const a = from + s * i * w, lit = suite && rnd() < 0.8 ? suite : rnd() < 0.12 ? 0.7 : 0, paint = green[(i * 3 + f * 2 + Math.floor(rnd() * 2)) % green.length];
          flat(y, 2.02, a + s * 0.04, a + s * (w - 0.04), paint, 0.2, lit);
          // Pale curtains drawn part of the way
          if (rnd() < 0.42) flat(y, 2.0, a + s * 0.06, a + s * (w * (0.25 + rnd() * 0.4)), 0xa9c9bd, 0.25, lit * 0.6);
        }
      }
      // Grille of upright slots, then louvred floors that shrink under the slope
      flat(EAVES, 0.5, lo, hi, white, 0.5);
      flat(EAVES + 2.9, 0.5, lo, hi, white, 0.5);
      for (let i = 0; i <= 13; i++) { const a = near + s * (0.7 + i * ((wide - 1.7) / 13)); flat(EAVES + 0.5, 2.4, a, a + s * 0.42, white, 0.45); }
      for (let y = EAVES + 5.2; reach(y + 0.7) > 1.2; y += 2.2) flat(y, 0.65, near, near + s * reach(y + 0.7), white, 0.5);
      for (let y = EAVES + 3.4; reach(y + 1.8) > 2; y += 2.2) for (let i = 0; i < 4; i++) flat(y + 0.1, 1.6, near + s * (0.9 + i * 1.6), near + s * Math.min(reach(y + 1.8), 2.3 + i * 1.6), 0x3a5a58, 0.25, i * 1.6 + 1 < reach(y + 1.8) ? 0.9 : 0);
    }
    // Sloping roof with a row of skylights
    const long = Math.hypot(wide, rise), slope = -s * Math.atan2(rise, wide), middle: [number, number] = [(lo + hi) / 2, EAVES + 3.4 + rise / 2];
    const onRoof = (w: number, h: number, d: number, dx: number, along: number, up: number, paint: number, glow = 0) => {
      const geo = new T.BoxGeometry(w, h, d).translate(dx, up, along).rotateX(-slope);
      put(at(geo, (x0 + x1) / 2, middle[1], middle[0]), paint, glow);
    };
    onRoof(x1 - x0 + 0.1, 0.8, long + 0.5, 0, 0, 0, white);
    for (let i = 0; i < 6; i++) for (const dx of [-3.6, 3.6]) onRoof(4.6, 0.1, long / 6 - 0.8, dx, (i - 2.5) * (long / 6), 0.42, 0x33464f, 0.5);
    // Narrow end: smooth stone with two tall strips of green glass and small windows between them
    slab(x0 + 0.02, x1 - 0.02, high, EAVES + 3.2 - high, far - (s > 0 ? 0.4 : 0.05), far + (s > 0 ? 0.05 : 0.4), 0xe4e5e6);
    const side = (xa: number, xb: number, y: number, h: number, paint: number, deep: number, glow = 0) => slab(xa, xb, y, h, far + (s > 0 ? 0 : -deep), far + (s > 0 ? deep : 0), paint, glow);
    for (const x of [x0 + 2.6, x1 - 4.2]) {
      for (let f = 0; f < floors; f++) side(x, x + 1.6, high + 1 + f * floor, floor - 0.12, [0x2f8a86, 0x3a98a4, 0x2b7a80][(f + (x > 70 ? 1 : 0)) % 3], 0.09, rnd() < 0.3 ? 0.8 : 0);
      for (const o of [-0.14, 0.74, 1.6]) side(x + o, x + o + 0.12, high + 1, floors * floor, white, 0.16);
    }
    for (let f = 0; f < floors; f++) side((x0 + x1) / 2 - 0.4, (x0 + x1) / 2 + 0.4, high + 1.7 + f * floor, 1.2, dark, 0.08, rnd() < 0.2 ? 0.7 : 0);
    for (const x of [x0 + 5.6, x1 - 5.7]) side(x, x + 0.1, high, EAVES - high, 0xc4c7c9, 0.07);
    for (let i = 0; i < 16; i++) side(x0 + 0.5 + i * 0.9, x0 + 0.85 + i * 0.9, EAVES + 0.5, 2.3, dark, 0.09);
  }
  // Glass lift shaft in the slot, with a lit car on its way up, and a plain white pier at the back
  const shaft = EAVES + 11.5, sx = TOWER.front;
  slab(sx + 1.2, TOWER.back - 1, high, shaft - high, MID - inner, MID + inner, 0x50585c);
  slab(TOWER.back - 1, TOWER.back + 0.6, high, shaft + 1 - high, MID - 2, MID + 2, white);
  slab(sx - 0.55, sx + 1.4, high, shaft - high, MID - 1.55, MID + 1.55, 0x8fb0a6, 0.3);
  for (let y = high + 1.55; y < shaft; y += 1.55) slab(sx - 0.62, sx + 1.4, y, 0.09, MID - 1.62, MID + 1.62, 0xc9d6d1);
  for (const z of [-1.6, -0.55, 0.55, 1.6]) slab(sx - 0.64, sx - 0.5, high, shaft - high, MID + z - 0.05, MID + z + 0.05, 0xd6dfdb);
  slab(sx - 0.7, sx + 1.4, high + 38, 2.5, MID - 1.3, MID + 1.3, 0xffe9b8, 1.6);
  slab(sx - 0.7, TOWER.back + 0.6, shaft, 0.7, MID - inner + 0.2, MID + inner - 0.2, white);
  put(at(new T.CylinderGeometry(0.05, 0.12, 6, 8), sx + 6, shaft + 3.6, MID), 0xd9dcdc);
  put(at(new T.SphereGeometry(0.28, 8, 6), sx + 6, shaft + 6.7, MID), 0xe03a2c, 3);

  // Lobby: chequered floor, panelled back wall, desk, lifts, cafe bar, sofas and a chandelier
  const add = (x0: number, x1: number, y: number, h: number, z0: number, z1: number, paint: number, glow = 0) => slab(x0, x1, y, h, z0, z1, paint, glow, inside);
  const day = 0.12;
  for (let i = 0; i < 10; i++) for (let j = 0; j < 15; j++) add(front + 0.05 + i * 1.545, front + 0.05 + (i + 1) * 1.545, -0.03, 0.05, LOBBY.north + j * 1.533, LOBBY.north + (j + 1) * 1.533, (i + j) % 2 ? 0xeee4d0 : i % 4 === 1 && j % 4 === 2 ? 0x2f7f86 : 0xd9c6a4, day);
  add(front + 0.3, LOBBY.back, LOBBY.high - 0.06, 0.06, LOBBY.north, LOBBY.south, 0xfaf4e6, 0.5);
  for (const [x, z] of [[62.4, MID], [68, MID]]) for (const [r, paint, glow] of [[2.2, brass, 0.5], [2.0, 0xfff1cf, 1.6]] as const) put(at(new T.CylinderGeometry(r, r, 0.05, 24), x, LOBBY.high - 0.08 - (glow > 1 ? 0.03 : 0), z), paint, glow, inside);
  add(LOBBY.back - 0.06, LOBBY.back, 0, LOBBY.high, LOBBY.north, LOBBY.south, 0xc9ab7e, 0.4);
  for (const [a, b, paint] of [[LOBBY.north, LOBBY.north + 0.05, 0xe7d6b8], [LOBBY.south - 0.05, LOBBY.south, 0xe7d6b8]]) add(front + 0.4, LOBBY.back, 0, LOBBY.high, a, b, paint, 0.4);
  // Tiled panel of stars behind the desk
  add(LOBBY.back - 0.12, LOBBY.back - 0.05, 1.3, 3.1, MID - 3, MID + 3, 0x15616b, 0.5);
  for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) for (const turn of [0, Math.PI / 4]) put(at(new T.BoxGeometry(0.03, 0.4, 0.4).rotateX(turn), LOBBY.back - 0.13 - (turn ? 0.01 : 0), 1.72 + j * 0.76, MID + (i - 3) * 0.82), turn ? 0xf0dcae : (i + j) % 2 ? brass : 0x3fa9a5, 0.5, inside);
  add(DESK.x - 0.45, DESK.x + 0.45, 0, 1.04, MID - DESK.long / 2, MID + DESK.long / 2, 0x6d452b, 0.3);
  add(DESK.x - 0.55, DESK.x + 0.5, 1.04, 0.08, MID - DESK.long / 2 - 0.1, MID + DESK.long / 2 + 0.1, 0xf3ead8, 0.3);
  for (let i = 0; i < 11; i++) add(DESK.x - 0.48, DESK.x - 0.44, 0.1, 0.84, MID - 2.8 + i * 0.56 - 0.04, MID - 2.8 + i * 0.56 + 0.04, brass, 0.3);
  for (const [z, screen] of [[MID - 1.7, true], [MID + 1.5, true], [MID, false]] as const) {
    if (screen) { add(DESK.x + 0.1, DESK.x + 0.14, 1.2, 0.32, z - 0.24, z + 0.24, 0x1b1d21); add(DESK.x + 0.1, DESK.x + 0.16, 1.12, 0.1, z - 0.04, z + 0.04, 0x1b1d21); }
    else { put(at(new T.CylinderGeometry(0.07, 0.09, 0.05, 10), DESK.x - 0.3, 1.15, z), brass, 0.3, inside); put(at(new T.SphereGeometry(0.06, 10, 5, 0, 7, 0, 1.6), DESK.x - 0.3, 1.17, z), brass, 0.3, inside); }
  }
  // Lifts at either side of the desk
  for (const s of [-1, 1]) for (const o of [4.9, 7.4]) {
    const z = MID + s * o;
    add(LOBBY.back - 0.16, LOBBY.back - 0.05, 0, 2.7, z - 0.95, z + 0.95, 0x5a4634, 0.2);
    for (const q of [-0.38, 0.38]) add(LOBBY.back - 0.2, LOBBY.back - 0.12, 0.05, 2.4, z + q - 0.36, z + q + 0.36, 0xc9b071, 0.35);
    add(LOBBY.back - 0.2, LOBBY.back - 0.14, 2.5, 0.14, z - 0.2, z + 0.2, 0xffb648, 1.4);
    put(at(new T.SphereGeometry(0.05, 8, 6), LOBBY.back - 0.2, 1.2, z + 1.15), 0xffd27a, 2, inside);
  }
  for (const [x, z] of COLUMNS) { put(at(new T.CylinderGeometry(0.34, 0.34, LOBBY.high, 16), x, LOBBY.high / 2, z), 0xf4ead6, 0.3, inside); for (const [y, r, h] of [[0.16, 0.42, 0.32], [LOBBY.high - 0.2, 0.44, 0.3], [2.6, 0.36, 0.06]]) put(at(new T.CylinderGeometry(r, r, h, 16), x, y, z), brass, 0.3, inside); }
  // Cafe: bar, stools, coffee machine, shelves of cups and cakes
  add(BAR.x - BAR.long / 2, BAR.x + BAR.long / 2, 0, 1.04, BAR.z - 0.4, BAR.z + 0.4, 0x2f5a5c, 0.25);
  add(BAR.x - BAR.long / 2 - 0.1, BAR.x + BAR.long / 2 + 0.1, 1.04, 0.07, BAR.z - 0.5, BAR.z + 0.5, 0x4a2f22, 0.25);
  add(BAR.x - 1.4, BAR.x - 0.5, 1.12, 0.5, BAR.z - 0.3, BAR.z + 0.15, 0xb9bdc2, 0.2);
  for (let i = 0; i < 5; i++) { const x = BAR.x - 2.4 + i * 1.2, z = BAR.z + 1.05; put(at(new T.CylinderGeometry(0.2, 0.18, 0.09, 12), x, 0.74, z), 0x9a4a35, 0.2, inside); put(at(new T.CylinderGeometry(0.03, 0.03, 0.7, 6), x, 0.36, z), brass, 0.2, inside); put(at(new T.CylinderGeometry(0.2, 0.22, 0.04, 12), x, 0.03, z), brass, 0.2, inside); }
  for (let i = 0; i < 4; i++) { put(at(new T.SphereGeometry(0.16, 10, 6, 0, 7, 0, 1.6), BAR.x + 0.4 + i * 0.6, 1.14, BAR.z), [0xd98a5a, 0xe9c9a0, 0x7a3f2a, 0xe58fa5][i], 0.3, inside); }
  for (let r = 0; r < 3; r++) { add(BAR.x - 2.8, BAR.x + 2.8, 1.5 + r * 0.55, 0.05, LOBBY.north + 0.05, LOBBY.north + 0.35, 0x5a3a26, 0.3); for (let i = 0; i < 16; i++) if (rnd() < 0.85) put(at(new T.CylinderGeometry(0.06, 0.045, 0.1 + rnd() * 0.16, 8), BAR.x - 2.6 + i * 0.345, 1.63 + r * 0.55, LOBBY.north + 0.2), [0xf4efe2, 0x2f7f86, 0xc98a3a, 0x8a3f3f, 0x5a7a4a][Math.floor(rnd() * 5)], 0.3, inside); }
  for (let i = 0; i < 4; i++) { const x = BAR.x - 2.1 + i * 1.4; put(at(new T.CylinderGeometry(0.008, 0.008, 2.2, 4), x, 4.1, BAR.z), 0x2a2622, 0, inside); put(at(new T.CylinderGeometry(0.05, 0.2, 0.24, 12, 1, true), x, 2.95, BAR.z), 0x2f5a5c, 0.2, inside); put(at(new T.SphereGeometry(0.08, 8, 6), x, 2.86, BAR.z), warm, 2.2, inside); }
  // Sitting corners on rugs
  SOFAS.forEach(([x, z], k) => {
    const cloth = [0x8a3f45, 0x3f6f78][k], dark = new T.Color(cloth).multiplyScalar(0.8).getHex();
    add(x - 1.6, x + 1.6, 0.02, 0.012, z - 2.0, z + 2.0, [0x7a2f38, 0x2f4a6b][k], 0.15); add(x - 1.4, x + 1.4, 0.03, 0.01, z - 1.8, z + 1.8, [0xd9b27a, 0xe0cfa8][k], 0.15); add(x - 1.2, x + 1.2, 0.038, 0.01, z - 1.6, z + 1.6, [0x5a2430, 0x35608a][k], 0.15);
    for (const s of [-1, 1]) {
      add(x - 0.95, x + 0.95, 0.1, 0.36, z + s * 1.3 - 0.45, z + s * 1.3 + 0.45, cloth, 0.2);
      add(x - 0.95, x + 0.95, 0.4, 0.5, z + s * 1.66 - 0.1, z + s * 1.66 + 0.1, dark, 0.2);
      for (const e of [-1, 1]) add(x + e * 0.95 - 0.1, x + e * 0.95 + 0.1, 0.1, 0.56, z + s * 1.3 - 0.45, z + s * 1.3 + 0.45, dark, 0.2);
      if (s < 0 || k) put(at(new T.BoxGeometry(0.4, 0.34, 0.12).rotateX(-s * 0.3), x - 0.55, 0.62, z + s * 1.46), [0xe8c98a, 0xd98a5a][k], 0.2, inside);
    }
    add(x - 0.5, x + 0.5, 0.36, 0.06, z - 0.3, z + 0.3, 0x6d452b, 0.2);
    for (const s of [-1, 1]) add(x + s * 0.4 - 0.03, x + s * 0.4 + 0.03, 0, 0.36, z - 0.2, z + 0.2, brass, 0.2);
    put(at(new T.CylinderGeometry(0.1, 0.07, 0.16, 8), x, 0.5, z), 0xf4efe2, 0.2, inside);
    put(faceted(at(new T.IcosahedronGeometry(0.16, 1), x, 0.68, z)), [0xe58fa5, 0xf0c04a][k], 0.2, inside);
  });
  // Pictures by the sofas: Persepolis columns, the tomb in its garden, mountains at sunset
  for (const [k, x] of [60.9, 64.4, 67.9].entries()) {
    const z = LOBBY.south - 0.08, pic = (dx: number, w: number, y: number, h: number, paint: number, step: number) => add(x + dx - w / 2, x + dx + w / 2, y, h, z - 0.02 - step * 0.012, z - step * 0.012, paint, 0.3);
    pic(0, 2.5, 1.75, 1.75, brass, 0);
    pic(0, 2.3, 1.85, 1.55, [0x9cc9d8, 0xf3d9a8, 0xe98a5a][k], 1);
    pic(0, 2.3, 1.85, 0.42, [0xc9a06a, 0x5a8a4a, 0x4a3a5a][k], 2);
    if (k === 0) for (let i = 0; i < 5; i++) { pic(-0.84 + i * 0.42, 0.1, 2.2, 0.72 - (i % 3) * 0.14, 0xe6d2a8, 3); pic(-0.84 + i * 0.42, 0.18, 2.88 - (i % 3) * 0.14, 0.07, 0xb58a52, 4); }
    else if (k === 1) { for (const dx of [-0.42, -0.14, 0.14, 0.42]) pic(dx, 0.06, 2.2, 0.42, 0xfaf0dc, 3); pic(0, 1.1, 2.6, 0.08, 0xfaf0dc, 4); put(at(new T.CircleGeometry(0.4, 14, 0, Math.PI).rotateY(Math.PI), x, 2.68, z - 0.07), 0x2f8f86, 0.3, inside); for (const dx of [-0.9, 0.9]) pic(dx, 0.16, 2.15, 0.85, 0x2f5a35, 3); }
    else { put(at(new T.CircleGeometry(0.22, 16).rotateY(Math.PI), x + 0.5, 3.0, z - 0.05), 0xffe0a0, 0.6, inside); for (const [dx, r] of [[-0.55, 0.55], [0.3, 0.42]]) put(at(new T.CircleGeometry(r, 3, Math.PI / 2).rotateY(Math.PI), x + dx, 2.3 + r * 0.2, z - 0.06), 0x6a4a6a, 0.3, inside); }
  }
  // Chandelier of glass drops
  for (const [r, y, n] of [[1.1, 3.9, 18], [0.72, 3.5, 12], [0.36, 3.15, 7]]) {
    put(at(new T.TorusGeometry(r, 0.025, 5, 28).rotateX(Math.PI / 2), 65.2, y + 0.18, MID), brass, 0.6, inside);
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; put(faceted(at(new T.OctahedronGeometry(0.07).scale(1, 2.2, 1), 65.2 + Math.cos(a) * r, y, MID + Math.sin(a) * r)), i % 3 ? 0xfff6df : 0xffd98a, 1.7, inside); }
  }
  put(at(new T.CylinderGeometry(0.02, 0.02, 1.4, 6), 65.2, 4.5, MID), brass, 0, inside);
  // Potted palms and a luggage trolley
  for (const [x, z] of [[59.4, MID - 9.8], [59.4, MID + 3.4], [72.6, MID + 10.6], [72.6, MID - 10.6]]) {
    put(at(new T.CylinderGeometry(0.3, 0.22, 0.5, 12), x, 0.25, z), teal, 0.2, inside);
    for (let i = 0; i < 11; i++) { const a = i * 2.4, lift = 0.5 + (i % 4) * 0.22; put(faceted(at(new T.ConeGeometry(0.1, 1.2, 4).scale(1, 1, 0.25).translate(0, 0.6, 0).rotateX(lift).rotateY(a), x, 0.5, z)), i % 2 ? 0x3f7f3a : 0x5a9a45, 0.15, inside); }
  }

  solid(parent, worldUV(merge(walls), 3), m.facade);
  // The camera only feels for the plain walls, not for every ornament
  solid(parent, merge(detail), m.homes).layers.set(DETAIL_LAYER);
  // The lamps in here burn all day
  const room = solid(parent, merge(inside), indoors(m.homes.clone()), false);
  room.userData.near = 70;
  room.layers.set(DETAIL_LAYER);
  solid(parent, merge(panes), m.glazing, false).userData.near = 60;

  // Site walls, flags, planting and lamps
  const fence: T.BufferGeometry[] = [];
  for (const z of [SITE.south, SITE.north]) fence.push(block(SITE.east - SITE.west, 1.4, 0.35, (SITE.east + SITE.west) / 2, 0, z), block(SITE.east - SITE.west, 0.12, 0.5, (SITE.east + SITE.west) / 2, 1.4, z));
  fence.push(block(0.35, 2.6, SITE.south - SITE.north, SITE.east, 0, (SITE.south + SITE.north) / 2));
  solid(parent, worldUV(merge(fence), 2), m.buff);
  const poles: T.BufferGeometry[] = [];
  FLAGS.forEach(([x, z]) => {
    poles.push(tint(at(new T.CylinderGeometry(0.035, 0.05, 6.4, 8), x, 3.2, z), 0xe6e8e8), tint(at(new T.SphereGeometry(0.07, 8, 6), x, 6.45, z), brass));
  });
  solid(parent, merge(poles), m.painted);
  const bands: [number, number, number][] = [[teal, cream, brass], [0x2f9a4f, 0xf4f4f0, 0xd2332c], [cream, teal, cream]];
  flyFlags(parent, FLAGS.map(([x, z], i) => ({ x: x + 0.04, y: 6.32, z, bands: bands[i] })), 1.9, 1.15);
  plantLamps(parent, m.homes, LAMPS);
  plantPalms(parent, m.leafy, m.painted, PALMS.map(([x, z], i) => ({ x, z, turn: i * 1.9, scale: 0.94 + i * 0.07 })));
  plantStreetTrees(parent, m.leafy, m.painted, TREES.map(([x, z], i) => ({ x, z, turn: i * 2.1, scale: 0.95 + rnd() * 0.25 })));
  const spires: Place[] = [], bushes: Place[] = [], roses: Place[] = [];
  for (const z of [SITE.south - 1, SITE.north + 1]) for (let x = 58.5; x < 83; x += 2.7) spires.push({ x: x + rnd() * 0.7, z, turn: rnd() * 6, scale: [1.1 + rnd() * 0.4, 0.75 + rnd() * 0.5, 1.1 + rnd() * 0.4] });
  for (const z of [SITE.south - 0.75, SITE.north + 0.75]) for (let x = 40.7; x < 56; x += 0.95) bushes.push({ x, z, turn: rnd() * 6, scale: 0.8 + rnd() * 0.35 });
  for (let i = 0; i < 30; i++) { const a = (i / 30) * Math.PI * 2; roses.push({ x: RING.x + Math.cos(a) * 3.55, y: 0.05, z: MID + Math.sin(a) * 6.75, turn: rnd() * 6, scale: 0.75 + rnd() * 0.4 }); }
  plantSpires(parent, m.leafy, m.painted, spires);
  plantBushes(parent, m.leafy, m.painted, bushes);
  plantRoses(parent, m.leafy, m.petals, roses);
}
