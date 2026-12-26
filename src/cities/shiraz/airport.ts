import * as T from "three";
import type { Block, City } from "../city";
import { flightsFrom } from "../../travel";
import { buildAirliner } from "../../environment/aircraft";
import { at, DETAIL_LAYER, instances, merge, random, solid, tint, worldUV, type Clock, type Place } from "../../environment/kit";
import { plantLamps } from "../../environment/lamps";
import { plantBushes, plantPalms, plantRoses } from "../../environment/lowpoly";
import { Model } from "../../environment/model";
import { lamplit } from "../../environment/night";
import { buildWater, jet } from "../../environment/water";
import { flyFlags } from "../../environment/wind";
import { box, EAST_SIDE, ISLAND, rect } from "./east";
import type { StreetMaterials } from "./neighborhood";
import { SITES } from "./plan";
import { airportSign, departureBoard } from "./signs";
import { groundShape, type XZ } from "./street";

// Shahid Dastghaib International Airport. The forecourt and the hall can be walked into; the apron behind the tall
// windows is scenery. The building is invented: a long glass front under a roof that rises towards the road.
const MID = 17.5, TERM = { front: 196, back: 219, north: -16, south: 51 }, HALL = { north: 0.5, south: 34.5, high: 8.2 }, DOOR = 2;
const DESKS = { x: 210.6, from: 6.5, to: 28.5 }, CANOPY = { from: 188.4, to: 197, half: 24, high: 5.4 };
const COLUMNS: XZ[] = [5, 12.4, 22.6, 30].map((z): XZ => [203.4, z]), POSTS: XZ[] = [-5, 4, 13, 22, 31, 40].map((z): XZ => [189.8, z]);
const BENCHES: XZ[] = [[200.4, 4.2], [200.4, 9.2], [200.4, 25.8], [200.4, 30.8]];
const POOL = { x: (ISLAND.west + ISLAND.east) / 2, z: MID, width: 6.4, length: 13 };
const PALMS: XZ[] = [[169, 2], [177, 2], [169, 33], [177, 33], [173, -1.4], [173, 36.4]], LAMPS: XZ[] = [[167, 8], [179, 8], [167, 27], [179, 27], [187.4, -4], [187.4, 39]];
const FLAGS: XZ[] = [[167.6, 14], [167.6, 17.5], [167.6, 21]], TOWER = { x: 236, z: -46 };
/** Parked aircraft: place, and the way the nose points. */
const STANDS = [{ x: 240, z: 17.5, turn: -Math.PI / 2 }, { x: 240, z: 58, turn: -Math.PI / 2 + 0.12, stripe: "#a3352c", tail: "#c9952b", name: "پارسه  ·  PARSEH" }];
/** Kept free of the houses on the skyline. */
export const AIRFIELD: Block = SITES.airport.blocks([box(200, 420, -150, 190)])[0];

const localBlocks: Block[] = [
  box(TERM.front, TERM.back, TERM.north, HALL.north), box(TERM.front, TERM.back, HALL.south, TERM.south), box(TERM.back - 0.5, TERM.back + 4, HALL.north, HALL.south),
  box(TERM.front, TERM.front + 0.4, HALL.north, MID - DOOR), box(TERM.front, TERM.front + 0.4, MID + DOOR, HALL.south),
  // The fence of the airfield, and behind it nothing
  box(TERM.front + 6, TERM.front + 6.4, EAST_SIDE.park.north, TERM.north), box(TERM.front + 6, TERM.front + 6.4, TERM.south, EAST_SIDE.park.south),
  box(195.8, 203, EAST_SIDE.park.north - 0.2, EAST_SIDE.park.north + 0.2), box(195.8, 203, EAST_SIDE.park.south - 0.2, EAST_SIDE.park.south + 0.2),
  box(DESKS.x - 0.5, DESKS.x + 0.5, DESKS.from, DESKS.to, 1.14),
  ...COLUMNS.map(([x, z]) => ({ x, z, radius: 0.42 })), ...POSTS.map(([x, z]) => ({ x, z, radius: 0.24 })),
  ...BENCHES.map(([x, z]) => box(x - 0.4, x + 0.4, z - 1.5, z + 1.5, 0.46)),
  { ...box(POOL.x - POOL.width / 2 - 0.35, POOL.x + POOL.width / 2 + 0.35, POOL.z - POOL.length / 2 - 0.35, POOL.z + POOL.length / 2 + 0.35, 0.36), basin: { rim: 0.33, floor: -0.06 } },
  ...PALMS.map(([x, z]) => ({ x, z, radius: 0.2 })), ...LAMPS.map(([x, z]) => ({ x, z, radius: 0.13 })), ...FLAGS.map(([x, z]) => ({ x, z, radius: 0.08 })),
];
export const airportBlocks = SITES.airport.blocks(localBlocks);
const localMap: City["map"] = [
  { kind: "park", points: rect(ISLAND.west, ISLAND.east, ISLAND.north, ISLAND.south) },
  { kind: "water", points: rect(POOL.x - POOL.width / 2, POOL.x + POOL.width / 2, POOL.z - POOL.length / 2, POOL.z + POOL.length / 2) },
  { kind: "landmark", points: rect(TERM.front, 223, TERM.north, TERM.south) }, { kind: "bazaar", points: rect(TERM.front, TERM.back - 0.5, HALL.north, HALL.south) },
];
export const airportMap = SITES.airport.map(localMap);
export const AIRPORT = {
  desk: SITES.airport.point([DESKS.x - 1.35, MID]), arrival: SITES.airport.point([193, MID + 5]), agent: SITES.airport.point([DESKS.x + 1.05, MID]), pilot: SITES.airport.point([205.6, 25.2]), door: SITES.airport.point([194.4, MID]),
};

/** Lit from within by day as well, like the lobby of the hotel. */
function indoors(material: T.MeshStandardMaterial) {
  lamplit(material);
  const night = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    night.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace("* vGlow * night;", "* vGlow * (0.3 + 0.25 * night) + diffuseColor.rgb * vec3(0.96, 0.97, 1.0) * (0.15 + 0.35 * night);");
  };
  material.customProgramCacheKey = () => "airport-hall";
  return material;
}

/** Builds it all and returns what moves the aircraft that comes and goes. */
export function buildAirport(parent: T.Object3D, m: StreetMaterials, clock: Clock) {
  const root = new T.Object3D(), rnd = random(98), k = new Model(), inside = new Model(), panes: T.BufferGeometry[] = [];
  root.name = "Shahid Dastghaib Airport";
  parent.add(SITES.airport.place(root));
  const white = 0xf1f1ec, pale = 0xd9dcd8, steel = 0x8f9aa0, dark = 0x2a343b, teal = 0x1f7f8c, sand = 0xe2cfa8, warm = 0xfff1d0;

  // Island: lawn, a long pool with jets, palms and roses
  const lawn = m.lawn.clone();
  Object.assign(lawn, { polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 });
  const { x: px, z: pz, width, length } = POOL, [pw, pe, pn, ps] = [px - width / 2 - 0.2, px + width / 2 + 0.2, pz - length / 2 - 0.2, pz + length / 2 + 0.2];
  // The lawn leaves the pool open
  solid(root, merge([rect(ISLAND.west, ISLAND.east, ISLAND.north, pn), rect(ISLAND.west, ISLAND.east, ps, ISLAND.south), rect(ISLAND.west, pw, pn, ps), rect(pe, ISLAND.east, pn, ps)].map((points) => groundShape(points, 0.05, 3))), lawn, false);
  const stone: T.BufferGeometry[] = [];
  const slab = (x0: number, x1: number, z0: number, z1: number, y: number, h: number) => new T.BoxGeometry(x1 - x0, h, z1 - z0).translate((x0 + x1) / 2, y + h / 2, (z0 + z1) / 2);
  for (const s of [-1, 1]) stone.push(slab(px + s * (width / 2 + 0.175) - 0.175, px + s * (width / 2 + 0.175) + 0.175, pz - length / 2 - 0.35, pz + length / 2 + 0.35, 0, 0.36), slab(px - width / 2, px + width / 2, pz + s * (length / 2 + 0.175) - 0.175, pz + s * (length / 2 + 0.175) + 0.175, 0, 0.36));
  buildWater(root, clock, 0.26, [POOL]);
  const spray: T.BufferGeometry[] = [];
  for (let i = -4; i <= 4; i++) spray.push(jet(px, 0.24, pz + i * 1.3, 2.6 - Math.abs(i) * 0.35));
  solid(root, merge(spray), new T.MeshLambertMaterial({ color: 0xe3f6fb, transparent: true, opacity: 0.5, depthWrite: false, side: T.DoubleSide }), false);
  plantPalms(root, m.leafy, m.painted, PALMS.map(([x, z], i): Place => ({ x, z, turn: i * 1.4, scale: 0.86 + rnd() * 0.24 })));
  const roses: Place[] = [], bushes: Place[] = [];
  for (const s of [-1, 1]) for (let x = ISLAND.west + 2; x < ISLAND.east - 1; x += 1) roses.push({ x, y: 0.05, z: MID + s * 10.6, turn: rnd() * 6, scale: 0.7 + rnd() * 0.2 });
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) bushes.push({ x: px + s * (1.5 + i * 0.9), y: 0.05, z: MID + s * 19.6, turn: rnd() * 6, scale: 0.8 + rnd() * 0.3 });
  plantRoses(root, m.leafy, m.petals, roses);
  plantBushes(root, m.leafy, m.painted, bushes);
  plantLamps(root, m.homes, LAMPS.map(([x, z]) => ({ x, z, turn: x < 173 ? Math.PI : 0 })));
  for (const [x, z] of FLAGS) k.post(x, z, 0, 9.2, 0.07, 0.05, 0xc9ced2, 8).add(at(new T.SphereGeometry(0.1, 8, 6), x, 9.25, z), 0xd8a441);
  flyFlags(root, [[0x239f40, 0xf4f4f0, 0xda2a2a], [0x1f7f8c, 0xf4f4f0, 0x1f7f8c], [0xe9b63c, 0xf4f4f0, 0xe9b63c]].map((bands, i) => ({ x: FLAGS[i][0], y: 9.1, z: FLAGS[i][1], bands: bands as [number, number, number] })), 2.4, 1.4);

  // Terminal: two closed wings, a tall glazed hall between them, and one roof that sweeps over everything
  const { front, back, north, south } = TERM;
  for (const [a, b] of [[north, HALL.north], [HALL.south, south]]) {
    k.box(front + 0.3, back, a, b, 0, 7.6, pale).box(front, front + 0.35, a, b, 0, 1, sand);
    const n = Math.round((b - a) / 2.7), step = (b - a) / n;
    for (let i = 0; i < n; i++) {
      const z = a + (i + 0.5) * step;
      for (const [y, h] of [[1.15, 2.7], [4.2, 2.9]]) k.box(front + 0.1, front + 0.32, z - step / 2 + 0.14, z + step / 2 - 0.14, y, h, [0x47707c, 0x537f88, 0x3e6672][(i + Math.round(y)) % 3], rnd() < 0.6 ? 0.8 : 0.25);
      k.box(front - 0.06, front + 0.35, z - step / 2 - 0.1, z - step / 2 + 0.1, 0, 7.6, white);
      for (const [y, h] of [[1.2, 2.4], [4.3, 2.6]]) k.box(back - 0.02, back + 0.1, z - step / 2 + 0.2, z + step / 2 - 0.2, y, h, 0x47707c, 0.5);
    }
    k.box(front - 0.12, front + 0.35, a, b, 3.9, 0.28, white).box(front - 0.12, back + 0.1, a - 0.1, b + 0.1, 7.6, 0.3, white);
  }
  // Glass front and back of the hall
  for (const x of [front + 0.2, back - 0.3]) {
    const n = 14, step = (HALL.south - HALL.north) / n;
    for (let i = 0; i <= n; i++) { const z = HALL.north + i * step; if (x > front + 1 || Math.abs(z - MID) > DOOR) k.box(x - 0.1, x + 0.1, z - 0.06, z + 0.06, 0, 8.6, white); }
    for (const y of [2.95, 5.6]) k.box(x - 0.08, x + 0.08, HALL.north, HALL.south, y, 0.12, white);
    if (x > front + 1) panes.push(at(new T.PlaneGeometry(HALL.south - HALL.north, 8.6).rotateY(Math.PI / 2), x, 4.3, (HALL.north + HALL.south) / 2));
    else {
      const w = HALL.south - MID - DOOR;
      for (const s of [-1, 1]) {
        panes.push(at(new T.PlaneGeometry(w, 3).rotateY(Math.PI / 2), x, 1.5, MID + s * (DOOR + w / 2)));
        // Sliding doors stand open
        panes.push(at(new T.PlaneGeometry(1.8, 2.8).rotateY(Math.PI / 2), x + 0.16, 1.4, MID + s * (DOOR + 0.9)));
        k.box(x - 0.16, x + 0.2, MID + s * DOOR - 0.07, MID + s * DOOR + 0.07, 0, 3, teal);
      }
      k.box(x - 0.16, x + 0.2, MID - DOOR, MID + DOOR, 2.95, 0.3, teal);
      panes.push(at(new T.PlaneGeometry(HALL.south - HALL.north, 5.6).rotateY(Math.PI / 2), x, 5.8, (HALL.north + HALL.south) / 2));
    }
  }
  // Roof: a wave in cross-section, thin at its edges
  const wave = (t: number) => 8.6 + 3.4 * Math.pow(Math.sin(Math.PI * (0.12 + 0.62 * (1 - t))), 2) - 0.7 * t, rows = 16, faces: number[] = [];
  const roofPoint = (i: number, z: number, under: number): [number, number, number] => { const t = i / rows; return [front - 7 + t * (back - front + 10), wave(t) - under * (0.5 * Math.sin(Math.PI * t) + 0.12), z]; };
  const quad = (a: number[], b: number[], c: number[], d: number[]) => faces.push(...a, ...b, ...c, ...a, ...c, ...d);
  const [zn, zs] = [north - 2.4, south + 2.4];
  for (let i = 0; i < rows; i++) {
    quad(roofPoint(i, zs, 0), roofPoint(i + 1, zs, 0), roofPoint(i + 1, zn, 0), roofPoint(i, zn, 0));
    quad(roofPoint(i, zn, 1), roofPoint(i + 1, zn, 1), roofPoint(i + 1, zs, 1), roofPoint(i, zs, 1));
    quad(roofPoint(i, zs, 1), roofPoint(i + 1, zs, 1), roofPoint(i + 1, zs, 0), roofPoint(i, zs, 0));
    quad(roofPoint(i, zn, 0), roofPoint(i + 1, zn, 0), roofPoint(i + 1, zn, 1), roofPoint(i, zn, 1));
  }
  quad(roofPoint(0, zn, 1), roofPoint(0, zs, 1), roofPoint(0, zs, 0), roofPoint(0, zn, 0));
  quad(roofPoint(rows, zn, 0), roofPoint(rows, zs, 0), roofPoint(rows, zs, 1), roofPoint(rows, zn, 1));
  const roof = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(faces, 3));
  roof.setAttribute("uv", new T.Float32BufferAttribute(new Float32Array(faces.length / 3 * 2), 2));
  roof.computeVertexNormals();
  k.add(roof, white);
  // Slanting struts carry it over the pavement
  for (const [x, z] of POSTS) {
    k.post(x, z, 0, 5.2, 0.2, 0.16, white, 10).post(x, z, 0, 0.5, 0.3, 0.26, dark, 10);
    for (const s of [-1, 1]) k.add(at(new T.CylinderGeometry(0.07, 0.09, 5.4, 8).rotateZ(s * 0.32 - 0.18).rotateX(s * 0.3), x + 0.8 - s * 0.75, 7.6, z + s * 0.75), white);
  }
  for (const z of POSTS.slice(1).map(([, z]) => z - 4.5)) k.box(CANOPY.from + 1.6, CANOPY.to - 2.6, z - 0.14, z + 0.14, CANOPY.high + 2.7, 0.06, warm, 2.2);
  const name = solid(root, at(new T.PlaneGeometry(26, 3.25).rotateY(-Math.PI / 2), front - 6.9, 11.55, MID), airportSign(), false);
  name.receiveShadow = false;
  k.box(front - 6.8, front - 6.55, MID - 13.2, MID + 13.2, 9.8, 3.5, 0x14505c);
  for (let i = -2; i <= 2; i++) k.box(front - 6.65, front - 6.2, MID + i * 5.6 - 0.1, MID + i * 5.6 + 0.1, 8.9, 1.2, steel);

  // Hall: polished floor, check-in desks below a long board, benches and signs
  const add = inside.box.bind(inside);
  for (let i = 0; i < 9; i++) for (let j = 0; j < 14; j++) add(front + 0.3 + i * 2.47, front + 0.3 + (i + 1) * 2.47, HALL.north + j * 2.4286, HALL.north + (j + 1) * 2.4286, -0.05, 0.065, (i + j) % 2 ? 0xc9c4b6 : 0xb3ab99);
  add(front + 0.3, DESKS.x - 2.2, MID - 0.5, MID + 0.5, 0.016, 0.006, teal);
  add(front + 0.3, back - 0.4, HALL.north, HALL.north + 0.08, 0, 8.6, 0xe8dcc4).box(front + 0.3, back - 0.4, HALL.south - 0.08, HALL.south, 0, 8.6, 0xe8dcc4);
  // A frieze of Shirazi stars on both side walls
  for (const [z, s] of [[HALL.north + 0.1, 1], [HALL.south - 0.1, -1]]) for (let i = 0; i < 16; i++) for (const turn of [0, Math.PI / 4]) inside.add(at(new T.BoxGeometry(0.72, 0.72, 0.03).rotateZ(turn), front + 1.6 + i * 1.32, 5.6, z + s * (turn ? 0.02 : 0)), turn ? 0xc99a3a : i % 2 ? teal : 0x2c5fa0);
  add(DESKS.x - 0.5, DESKS.x + 0.5, DESKS.from, DESKS.to, 0, 1.06, 0xf4f3ee).box(DESKS.x - 0.6, DESKS.x + 0.55, DESKS.from - 0.05, DESKS.to + 0.05, 1.06, 0.08, 0x3a4650).box(DESKS.x - 0.53, DESKS.x - 0.49, DESKS.from, DESKS.to, 0.12, 0.34, teal, 0.5);
  const count = 6, share = (DESKS.to - DESKS.from) / count;
  for (let i = 0; i < count; i++) {
    const z = DESKS.from + (i + 0.5) * share;
    add(DESKS.x + 0.1, DESKS.x + 0.14, z + 0.45, z + 1.0, 1.24, 0.38, 0x15181b).box(DESKS.x + 0.08, DESKS.x + 0.16, z + 0.68, z + 0.77, 1.14, 0.12, 0x15181b);
    // Baggage scale and belt beside each desk, and a lit number above
    add(DESKS.x - 0.1, DESKS.x + 2.4, z - 1.35, z - 0.6, 1.145, 0.05, 0x2d3237).box(DESKS.x - 0.75, DESKS.x - 0.7, z - 0.55, z + 0.55, 3.1, 0.5, i === 3 || i === 2 ? 0x2f9e58 : 0x274b8a);
    for (const s of [-1, 1]) inside.post(DESKS.x - 0.72, z + s * 0.5, 3.55, 1.6, 0.012, 0.012, steel, 5);
  }
  add(DESKS.x + 3.2, DESKS.x + 3.3, DESKS.from, DESKS.to, 0, 3, 0xd6cdb9).box(DESKS.x + 3.1, DESKS.x + 3.4, DESKS.from, DESKS.to, 3, 0.1, teal);
  add(DESKS.x - 0.98, DESKS.x - 0.7, MID - 5.3, MID + 5.3, 4.05, 2.9, 0x15191d);
  for (const s of [-1, 1]) inside.post(DESKS.x - 0.84, MID + s * 4.4, 6.9, 3.6, 0.03, 0.03, steel, 6);
  solid(root, at(new T.PlaneGeometry(10.2, 2.55).rotateY(-Math.PI / 2), DESKS.x - 1.0, 5.5, MID), departureBoard(flightsFrom({ name: "Shiraz" })), false).receiveShadow = false;
  for (const [x, z] of COLUMNS) inside.post(x, z, 0, 10.4, 0.36, 0.3, 0xf4f3ee, 16).post(x, z, 0, 0.35, 0.44, 0.44, steel, 16).post(x, z, 2.6, 0.1, 0.38, 0.38, teal, 16);
  for (const [x, z] of BENCHES) {
    add(x - 0.4, x + 0.4, z - 1.5, z + 1.5, 0.36, 0.1, 0x2f4a5c).box(x - 0.06, x + 0.06, z - 1.5, z + 1.5, 0.46, 0.5, 0x2f4a5c);
    for (const s of [-1.2, 1.2]) add(x - 0.35, x + 0.35, z + s - 0.05, z + s + 0.05, 0, 0.36, steel);
  }
  // Ropes that keep the queue, luggage and trolleys
  for (const [x, z] of [[206.4, 14.6], [206.4, 20.4], [208.4, 14.6], [208.4, 20.4]]) inside.post(x, z, 0, 0.95, 0.03, 0.03, 0xc9a24a, 8).post(x, z, 0, 0.05, 0.16, 0.16, 0xc9a24a, 12);
  for (const z of [14.6, 20.4]) add(206.4, 208.4, z - 0.02, z + 0.02, 0.8, 0.07, 0x8f2430);
  for (const [x, z, h, paint] of [[201.4, 5.4, 0.62, 0xb8323a], [201.5, 4.7, 0.5, 0x27405f], [201.4, 26.9, 0.66, 0x3a6b5a], [199.4, 31.6, 0.55, 0xc98a2f], [205.2, 26, 0.58, 0x23272c]] as const) add(x - 0.2, x + 0.2, z - 0.14, z + 0.14, 0.06, h, paint).box(x - 0.13, x - 0.1, z - 0.02, z + 0.02, h, 0.34, steel).box(x + 0.1, x + 0.13, z - 0.02, z + 0.02, h, 0.34, steel).box(x - 0.13, x + 0.13, z - 0.02, z + 0.02, h + 0.34, 0.03, 0x1b1d20);
  for (let i = 0; i < 5; i++) { const z = 2.2, x = 205.5 + i * 0.5; add(x - 0.02, x + 0.02, z - 0.3, z + 0.3, 0.15, 0.9, steel).box(x - 0.4, x + 0.1, z - 0.28, z + 0.28, 0.14, 0.05, steel); }
  for (const x of [201, 206.5]) for (const z of [6, 13.5, 21.5, 29]) add(x - 0.9, x + 0.9, z - 0.12, z + 0.12, 8.1, 0.07, warm, 2);

  // Apron and airfield, seen through the glass and over the fence
  const fence: Place[] = [];
  for (const [a, b] of [[EAST_SIDE.park.north, TERM.north], [TERM.south, EAST_SIDE.park.south]]) for (let z = a; z < b; z += 2) fence.push({ x: front + 6.2, z: z + 1, turn: Math.PI / 2 });
  instances(root, merge([tint(new T.BoxGeometry(0.07, 2.5, 0.07).translate(-1, 1.25, 0), steel), ...[0.3, 1.3, 2.3].map((y) => tint(new T.BoxGeometry(2, 0.05, 0.03).translate(0, y, 0), steel)), ...Array.from({ length: 9 }, (_, i) => tint(new T.BoxGeometry(0.02, 2.1, 0.02).translate(-0.9 + i * 0.22, 1.25, 0), 0xa9b2b6))]), m.painted, fence);
  solid(root, worldUV(new T.PlaneGeometry(118, 330).rotateX(-Math.PI / 2).translate(278, -0.03, 20), 5), m.asphalt, false);
  const paint: T.BufferGeometry[] = [], mark = (w: number, d: number, x: number, z: number, color = 0xf2c230) => paint.push(tint(at(new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), x, 0.0, z), color));
  for (const { z } of STANDS) { mark(34, 0.3, 240, z); mark(0.3, 26, 262, z); }
  mark(0.35, 300, 268, 20);
  for (let z = -130; z < 180; z += 14) mark(0.9, 8, 308, z, 0xf4f4f0);
  for (const x of [293, 323]) mark(0.7, 310, x, 20, 0xf4f4f0);
  const lines = m.markings.clone();
  Object.assign(lines, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  solid(root, merge(paint), lines, false);
  // Jet bridge, steps, carts and fuel truck
  k.box(219, 232, 8.4, 11.2, 3.4, 2.6, pale).box(219, 232, 8.36, 11.24, 4.4, 0.9, 0x47707c, 0.8).box(230.6, 233.4, 7.8, 12.8, 3.2, 3, white).post(230.5, 9.8, 0, 3.4, 0.35, 0.35, steel, 10);
  for (let i = 0; i < 4; i++) { const x = 247 + i * 2.5, z = 25; k.box(x - 1, x + 1, z - 0.7, z + 0.7, 0.35, 0.16, 0x394048).box(x - 0.85, x + 0.85, z - 0.6, z + 0.6, 0.5, 0.5 + rnd() * 0.5, [0x7a4a34, 0x35506b, 0x6b2f38, 0x4b5a3c][i]); for (const dx of [-0.65, 0.65]) k.add(at(new T.CylinderGeometry(0.2, 0.2, 1.45, 10).rotateX(Math.PI / 2), x + dx, 0.2, z), 0x1b1c1e); }
  k.box(243, 245.4, 24.2, 25.8, 0.35, 0.8, 0xe0a51f).box(243, 244, 24.2, 25.8, 1.15, 0.7, 0x35505c);
  k.box(228, 234.5, 34, 36.3, 0.7, 2.2, 0xd8dcdd).box(226, 228, 34, 36.3, 0.6, 1.9, 0xb8323a).box(225.95, 226.6, 34.2, 36.1, 1.5, 0.8, 0x2b3a44);
  for (const x of [227, 230.5, 233.4]) for (const z of [34.2, 36.1]) k.add(at(new T.CylinderGeometry(0.45, 0.45, 0.3, 12).rotateX(Math.PI / 2), x, 0.45, z), 0x1b1c1e);
  // Hangar and control tower
  const vault = new T.CylinderGeometry(14, 14, 34, 20, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).scale(1, 0.72, 1);
  k.add(at(vault, 252, 2, -72), 0xc3ccd0).box(238, 266, -89, -55, 0, 2.2, 0xaab4b9).box(240, 264, -55.2, -54.9, 0, 8.4, 0x5f707a);
  const { x: tx, z: tz } = TOWER;
  k.post(tx, tz, 0, 25, 2.6, 2.0, white, 16).post(tx, tz, 25, 1.6, 2.1, 4.2, white, 16).post(tx, tz, 26.6, 2.6, 3.7, 4.4, 0x3f6874, 12, 0.9).post(tx, tz, 29.2, 0.6, 4.7, 4.5, white, 16).post(tx, tz, 29.8, 1.3, 1.4, 1.1, teal, 12).post(tx, tz, 31.1, 5, 0.1, 0.04, 0xd23b2c, 6).add(at(new T.SphereGeometry(0.22, 8, 6), tx, 36.1, tz), 0xe03a2c, 4);
  for (let i = 0; i < 5; i++) k.box(tx - 2.75, tx - 2.1, tz - 0.5, tz + 0.5, 3 + i * 4.4, 1.8, 0x47707c, 0.8);
  // Runway lamps
  for (let z = -130; z < 180; z += 12) for (const x of [292, 324]) k.box(x - 0.12, x + 0.12, z - 0.12, z + 0.12, 0, 0.3, 0xffe9b8, 3);

  solid(root, worldUV(merge(stone), 2), m.stone);
  k.build(root, m.homes);
  inside.build(root, indoors(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 })));
  solid(root, merge(panes), new T.MeshStandardMaterial({ color: 0xa9d0d8, transparent: true, opacity: 0.2, roughness: 0.08, depthWrite: false, side: T.DoubleSide }), false).layers.set(DETAIL_LAYER);

  for (const { x, z, turn, ...look } of STANDS) {
    const plane = buildAirliner(m.homes, look);
    plane.position.set(x, 0, z);
    plane.rotation.y = turn;
    root.add(plane);
  }
  const flying = buildAirliner(m.homes, { stripe: "#1c6b46", tail: "#1c6b46", name: "ایران ۹۸  ·  IRAN 98" });
  flying.traverse((node) => { node.castShadow = false; });
  root.add(flying);
  let time = 8;
  /** Rolls down the runway, takes off to the north and is back for the next flight a minute later. */
  const fly = (dt: number) => {
    time = (time + dt) % 75;
    const t = Math.max(0, time - 6), roll = Math.min(t, 14), speed = roll * 5.2, z = 150 - (roll * roll * 2.6 + Math.max(0, t - 14) * 72.8), up = Math.max(0, t - 12.5);
    flying.visible = z > -900;
    flying.position.set(308, Math.min(320, up * up * 0.75 + (up > 0 ? speed * 0.004 : 0)), z);
    flying.rotation.set(-Math.min(0.24, up * 0.09), Math.PI, 0, "YXZ");
  };
  // In its place from the first picture on
  fly(0);
  return fly;
}
