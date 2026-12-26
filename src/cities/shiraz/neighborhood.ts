import { buildCoreFurniture, coreFurniture } from "./furniture";
import * as T from "three";
import type { Block, City } from "../city";
import type { Assets } from "../../assets";
import { block, buildPavilion } from "../../environment/architecture";
import { argBlocks, argMap, buildArg } from "./arg";
import { boulevardBlocks, boulevardMap, buildBoulevard } from "./boulevard";
import { benchBlocks, buildBenches, buildCart, cartBlocks } from "./clutter";
import { plates } from "./plates";
import { carBlocks, GARAGE } from "../../vehicles/garage";
import { parkCar, parkClassic } from "../../vehicles/hatchback";
import { specFor, type VehicleKind } from "../../vehicles/fleet";
import { parkBays } from "../../vehicles/parked";
import { buildPaykan } from "../../vehicles/classics";
import { buildJavanan } from "../../vehicles/javanan";
import { PATROL_PAINTS } from "../../vehicles/patrol";
import { patrolMaker } from "../../vehicles/patrolModel";
import { hideDistant, splitIntoCells } from "../../environment/cells";
import { at, instances, merge, random, solid, tint, worldUV, type Clock, type Place } from "../../environment/kit";
import { plantBougainvillea, plantCanopy, plantFruitTrees, plantRoses, plantSpires } from "../../environment/lowpoly";
import { foliage } from "../../environment/materials";
import { daylit, floodlit, lamplit } from "../../environment/night";
import { placeLanterns, plantLamps } from "../../environment/lamps";
import { buildClouds } from "../../environment/clouds";
import { aged } from "../../environment/ground";
import { buildSky, SKY } from "../../environment/sky";
import { buildDistrict, districtBlocks, districtCars, districtMap, isJunction, LAMPS } from "./district";
import { buildHumps } from "./road";
import { buildHaftTanan, haftTananBlocks, haftTananMap } from "./hafttanan";
import { buildHotel, hotelBlocks, hotelCars, hotelMap } from "./hotel";
import { bend, buildStreet, followBend, groundShape, ORIGIN, pier, starScreen, STREET, streetHouseMap, streetTrees, strip, TURN, world, type XZ } from "./street";
import * as tex from "../../environment/textures";
import { buildWater, MONUMENT } from "../../environment/water";
import { wearMaterial } from "../../environment/wear";

function createMaterials(clock: Clock) {
  const lit = (options: T.MeshStandardMaterialParameters) => new T.MeshStandardMaterial({ roughness: 0.88, ...options });
  const relief = (k: number) => ({ normalScale: new T.Vector2(k, k) });
  const stone = lit({ map: tex.stoneTexture(), roughness: 0.8 });
  const facade = tex.facadeTextures(), buff = tex.buffBrickTextures(), brick = tex.buffBrickTextures(0xe4d0ab, "#c9b590");
  return {
    stone,
    paving: aged(lit({ ...tex.pavingTextures(), ...relief(0.35) }), "paving"),
    ashlar: lit({ ...tex.ashlarTextures(), ...relief(0.3) }),
    // The house fronts face away from the sun; a little self-light stands in for the bright street
    facade: daylit(lit({ ...facade, ...relief(0.3), vertexColors: true, emissive: 0xfff0dc, emissiveMap: facade.map, emissiveIntensity: 0.17 })),
    // The pale yellow brick of newer houses
    brick: daylit(lit({ ...brick, ...relief(0.4), vertexColors: true, emissive: 0xfff0dc, emissiveMap: brick.map, emissiveIntensity: 0.15 })),
    buff: lit({ ...buff, ...relief(0.4) }),
    sidewalk: aged(lit({ ...tex.sidewalkTextures(), ...relief(0.3) }), "paving"),
    asphalt: aged(lit({ map: tex.asphaltTexture(), roughness: 0.95 }), "asphalt"),
    markings: aged(lit({ vertexColors: true, roughness: 0.9 }), "markings"),
    lawn: lit({ map: tex.lawnTexture(), color: 0xd6f09a, roughness: 1 }),
    earth: lit({ color: 0xc9a77c, roughness: 1 }),
    sign: floodlit(lit({ color: 0xdce8f0, map: tex.signTexture("آرامگاه حافظ"), roughness: 0.35 })),
    lintel: floodlit(lit({ map: tex.lintelTexture("حافظیه"), roughness: 0.28 })),
    starTile: lit({ map: tex.starTileTexture(), alphaTest: 0.5, roughness: 0.28 }),
    painted: lit({ vertexColors: true, roughness: 0.8 }),
    kerb: aged(lit({ vertexColors: true, roughness: 0.85 }), "kerb"),
    /** Painted parts of houses and lamps. Those marked as glowing light up at night. */
    homes: lamplit(lit({ vertexColors: true, roughness: 0.8 })),
    petals: daylit(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, emissive: 0x7a2c48 })),
    wear: wearMaterial(),
    /** Plaster in the shade of a niche. */
    recess: lit({ color: 0xb98f63 }),
    /** Shop windows: a faint sheen over the goods. */
    glazing: new T.MeshStandardMaterial({ color: 0xbfd8dc, transparent: true, opacity: 0.17, roughness: 0.12, depthWrite: false }),
    leafy: foliage(null, clock, 0.005, 0.16),
    // The pavilion keeps its mosaic ceiling; outside it is plain stone under green copper
    frieze: stone,
    copper: lit({ color: 0xb4c8c2, map: tex.patinaTexture(), roughness: 0.75 }),
    gold: lit({ color: 0x7fb39f, roughness: 0.6 }),
    girih: stone,
    ceiling: lit({ map: tex.ceilingTexture(), roughness: 0.3 }),
    tomb: lit({ map: tex.tombTexture(), roughness: 0.5 }),
  };
}
export type StreetMaterials = ReturnType<typeof createMaterials>;

const WALL_X = 0.95, WALL_FROM = -7.15, BAYS = 9, BAY = 4.2;
const GATE: XZ = [3.58, 5.28], GATE_TURN = -0.35, GATE_LENGTH = 12.5;
const gate = (x: number, z: number): XZ => [
  GATE[0] + x * Math.cos(GATE_TURN) + z * Math.sin(GATE_TURN), GATE[1] - x * Math.sin(GATE_TURN) + z * Math.cos(GATE_TURN),
];
const PAVILION_TALL = 1.08;
const PAVILION = { x: 7.9, z: -16, scale: 0.96 };
const POOL = { x: 4.95, z: -3.7, width: 3.6, length: 8.6 };
/** The drivable car, parked with its nose angled slightly towards the kerb. */
export const CAR = { x: -2.08, z: -3.45, turn: Math.PI - 0.1 };
/** Further down the kerb, south of the first corner. */
const PAYKAN = { x: -2.05, z: 14.2, turn: Math.PI };
/** Three Paykan Javanans in the colours they are remembered by, with the numbers of their plates. */
const JAVANANS = [
  { name: "green", paint: 0x0a3d2c, number: 1, at: { x: STREET.westKerb + 1.05, z: -5, turn: 0 } },
  { name: "navy", paint: 0x1b2b54, number: 24, at: { x: STREET.westKerb + 1.05, z: -25.5, turn: 0 } },
  { name: "yellow", paint: 0xf0dc8c, number: 25, at: { x: STREET.westKerb + 1.05, z: -48.7, turn: 0 } },
].map((car) => ({ ...car, spec: { ...GARAGE.javanan, object: `Parked Javanan ${car.name}` } }));
/** Nissan Patrols, all silver below the waist. The white one stands on the eastern street, so its place is in world coordinates. */
const PATROLS = [
  { name: "green", paint: PATROL_PAINTS.green, number: 2, east: false, at: { x: -2.12, z: 22.6, turn: Math.PI } },
  { name: "navy", paint: PATROL_PAINTS.navy, number: 26, east: false, at: { x: STREET.westKerb + 1.1, z: 18.5, turn: 0 } },
  { name: "white", paint: PATROL_PAINTS.white, number: 27, east: true, at: { x: 25.75, z: -19, turn: Math.PI } },
].map((car) => ({ ...car, spec: { ...GARAGE.patrol, object: `Parked Patrol ${car.name}` } }));
/** Cars parked along the main street, in street coordinates. */
const STREET_CARS = ([
  { z: -17, kind: "pars", paint: 0xf4f4f1 }, { z: -34, kind: "samand", paint: 0x6d727b }, { z: -39.5, kind: "renault", paint: 0xe0662a }, { z: 12, kind: "pride", paint: 0xefe8e6 }, { z: 25, kind: "tondar", paint: 0xf1f0ea }, { z: -58, kind: "jian", paint: 0x7d9a6a },
] satisfies { z: number; kind: VehicleKind; paint: number }[]).map((car) => ({ ...car, x: STREET.westKerb + 1.05, turn: 0 }));
/** Everything parked at a kerb. */
export function parkedCars() { return [...STREET_CARS, ...districtCars, ...hotelCars]; }
/** Every parked car that can be driven, next to those made in parts. */
export const garage = [GARAGE.hatchback, GARAGE.paykan, ...PATROLS.map(({ spec }) => spec), ...JAVANANS.map(({ spec }) => spec), ...parkedCars().map(({ kind }) => specFor(kind))];
/** Parking bays to avoid when planning a walk, including the curved kerb. */
const streetParking = [
  ...carBlocks(GARAGE.hatchback, ...world(CAR.x, CAR.z), CAR.turn + TURN),
  ...carBlocks(GARAGE.paykan, ...world(PAYKAN.x, PAYKAN.z), PAYKAN.turn + TURN),
  ...[...PATROLS.filter(p => !p.east), ...JAVANANS]
    .flatMap(({ at, spec }) => carBlocks(spec, ...world(at.x, at.z), at.turn + TURN)),
  ...STREET_CARS.flatMap(({ x, z, turn, kind }) => carBlocks(specFor(kind), ...world(x, z), turn + TURN + Math.atan(bend(z).slope))),
  ...districtCars.flatMap(({ x, z, turn, kind }) => carBlocks(specFor(kind), x, z, turn)),
  ...PATROLS.filter(p => p.east).flatMap(({ at }) => carBlocks(GARAGE.patrol, at.x, at.z, at.turn)),
];
export const hotelParking = hotelCars.flatMap(({ x, z, turn, kind }) => carBlocks(specFor(kind), x, z, turn));
export const parking = [...streetParking, ...hotelParking];
/** The big shade tree, in world coordinates. It stands on the wide pavement, clear of the road and the way to the gate. */
const TREE: XZ = [6.2, 10.4];
const TUBS: XZ[] = [[2.55, 1.3], [6.95, 1.9], [3.35, -8.6], [9.9, -8.6]];
const FRUIT: XZ[] = [[1.5, -11.2], [-2.6, -7.5], [-4.2, -12.5], [-1.4, -16.5], [11.6, -7.6], [12.6, -2.6], [13.4, -12.8], [12.4, 3.2], [-0.4, -21], [-2.9, -4.6], [-6.4, -15.6]];
// The wall swings out from the gate pier towards the kerb, turning its pierced screens to the visitor
const wallX = (i: number) => WALL_X - 0.65 * Math.min(1, i);
const wallLine = Array.from({ length: BAYS + 1 }, (_, i) => world(wallX(i), WALL_FROM - i * BAY));
const wallEnd = wallLine[BAYS], gateEnd = gate(GATE_LENGTH, 0);
const EAST = 18.5, NORTH = wallEnd[1];

/** The pavilion's round steps, columns and tomb, which nobody climbs on. Matches buildPavilion. */
const pavilionBlocks: Block[] = [
  ...Array.from({ length: 5 }, (_, i): Block => ({ x: PAVILION.x, z: PAVILION.z, radius: (5.75 - i * 0.33) * PAVILION.scale, top: (i + 1) * 0.17 * PAVILION_TALL })),
  ...Array.from({ length: 8 }, (_, i): Block => {
    const a = ((i + 0.5) * Math.PI) / 4;
    return { x: PAVILION.x + 3.75 * PAVILION.scale * Math.cos(a), z: PAVILION.z + 3.75 * PAVILION.scale * Math.sin(a), radius: 0.33 };
  }),
  { x: PAVILION.x, z: PAVILION.z, width: 1.5, depth: 2.65, turn: 0 },
];
const onStreet = (x: number, z: number, width: number, depth: number): Block => {
  const [wx, wz] = world(x, z);
  return { x: wx, z: wz, width, depth, turn: TURN + Math.atan(bend(z).slope) };
};
const round = ([x, z]: XZ, radius: number, top?: number): Block => ({ x, z, radius, ...(top !== undefined && { top }) });
/** Gives the top of a wall or box, which makes it something to climb on. */
const topped = (block: Block, top: number): Block => ({ ...block, top });
/** Tops of the garden walls, their piers and the raised rose bed, as built below. */
const WALLS = { street: 2.54, pier: 2.91, gate: 6.2, far: 2.74, name: 3.29, corner: 6.2, bed: 0.72, tub: 0.55 };

const CORNER = strip([25.6, 23.9], [30.2, 23.3], 0.5);
/** Solid footprints the player walks around. They follow the constants that place the scenery. */
const ownBlocks: Block[] = [
  ...wallLine.slice(1).map((end, i) => topped(strip(wallLine[i], end, 0.6), WALLS.street)), ...wallLine.slice(1).map(([x, z]): Block => ({ x, z, width: 0.56, depth: 0.7, turn: TURN, top: WALLS.pier })),
  topped(strip(gate(0, 0), gateEnd, 0.85), WALLS.name), topped(strip(gate(0, 0), gate(0.86, 0), 0.9), WALLS.corner), topped(strip(gate(0.95, 0.95), gate(GATE_LENGTH, 0.95), 1.3), WALLS.bed),
  topped(strip(gateEnd, [EAST, NORTH], 0.6), WALLS.far), topped(strip(wallEnd, [EAST, NORTH], 0.6), WALLS.far), topped(onStreet(WALL_X, WALL_FROM, 1, 1), WALLS.gate),
  round(TREE, 0.5), ...benchBlocks, ...cartBlocks, ...boulevardBlocks,
  ...Array.from({ length: 14 }, (_, i) => onStreet(STREET.west - 3, 45 - i * 10, 7, 12)), onStreet(17.4, 33.2, 9.4, 27.4),
  ...streetTrees.map(([x, z]) => round(world(x, z), 0.2)), ...districtBlocks,
  // Garden wall between the corner houses of the square
  CORNER,
  { x: POOL.x, z: POOL.z, width: POOL.width + 0.7, depth: POOL.length + 0.7, turn: 0, top: 0.2, basin: { rim: 0.33, floor: -0.1 } },
  ...pavilionBlocks,
  ...LAMPS.map(({ x, z }) => round([x, z], 0.13)),
  ...coreFurniture,
  ...TUBS.map((p) => round(p, 0.5, WALLS.tub)), ...FRUIT.map((p) => round(p, 0.2)),
];
export const blocks: Block[] = [...ownBlocks, ...argBlocks, ...hotelBlocks];

const lawns: XZ[][] = [
  [[-2.3, -2.4], [-1.3, -2.6], [1.1, -9.2], [1.1, -27], [-11.4, -27], [-5.6, -11.5]],
  [[11, 6.2], [15.1, 6.8], [17.5, -27], [12.4, -27], [12.4, -17], [11, -9]],
];

/** Outline of a strip along the main street, following its bend. */
const alongStreet = (x0: number, x1: number, from: number, to: number): XZ[] => {
  const zs = [from, ...[-6, -9, -14, -19, -24, -29].filter((z) => z < from && z > to), to];
  return [...zs.map((z) => world(x0, z)), ...zs.reverse().map((z) => world(x1, z))];
};
/** Everything on the map is drawn from the constants that place the scenery, so it cannot drift from the game world. The walkable ground first, then what stands on it. */
export const streetMap: City["map"] = [
  { kind: "paved", points: [...[46, -9, -14, -19, -24, -29, -101].map((z) => world(STREET.west, z)), [28.8, -86], [28.8, 21.7], [25.8, 23.7], world(13, 20), world(13, 46)] },
  { kind: "road", points: alongStreet(STREET.westKerb, STREET.eastKerb, STREET.from, STREET.to) },
  { kind: "building", points: alongStreet(STREET.west - 9, STREET.west, 40, -90) },
  { kind: "building", points: alongStreet(13, 22, 46, 20) }, ...streetHouseMap,
  ...districtMap,
];
const ownMap: City["map"] = [
  ...boulevardMap,
  { kind: "garden", points: [GATE, gateEnd, [EAST, NORTH], ...[...wallLine].reverse()] },
  ...lawns.map((points) => ({ kind: "park" as const, points })),
  { kind: "water", points: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]): XZ => [POOL.x + (x * POOL.width) / 2, POOL.z + (z * POOL.length) / 2]) },
  { kind: "landmark", points: Array.from({ length: 16 }, (_, i): XZ => [PAVILION.x + 5 * Math.cos((i * Math.PI) / 8), PAVILION.z + 5 * Math.sin((i * Math.PI) / 8)]) },
];
export const gardenMap: City["map"] = [...hotelMap, ...argMap, ...ownMap];
/** The streets around Hafezieh by themselves, with the garden of Haft Tanan where the earlier city has its hotel. */
export const quarter = { blocks: [...ownBlocks, ...haftTananBlocks], map: [...haftTananMap, ...ownMap], parking: streetParking };

/** The guests' cars on the forecourt of the hotel. */
export const parkHotelCars = (parent: T.Object3D) => parkBays(parent, hotelCars, 22, plates);

/** Builds the city around the hand-made streets. May return a function that moves it. */
export type Surroundings = (parent: T.Object3D, m: StreetMaterials, clock: Clock, scene: T.Scene) => ((dt: number, eye: T.Vector3) => void) | void;

/** Middle of the gateway between the garden wall and the name wall, and how wide it stands open. */
const PORTAL = (() => { const [ax, az] = world(WALL_X, WALL_FROM), [bx, bz] = gate(0.43, 0); return { x: (ax + bx) / 2, z: (az + bz) / 2, turn: -Math.atan2(bz - az, bx - ax), wide: Math.hypot(bx - ax, bz - az) }; })();

/** The gate of the garden: two tall stone posts and a lintel with the name in tiles, grown over with bougainvillea. */
function buildPortal(parent: T.Object3D, m: StreetMaterials) {
  const root = new T.Object3D(), { wide } = PORTAL, spring = 4.45, high = 1.42, deep = 0.86, rnd = random(792);
  root.name = "Garden gate";
  root.position.set(PORTAL.x, 0, PORTAL.z);
  root.rotation.y = PORTAL.turn;
  parent.add(root);
  const stone: T.BufferGeometry[] = [], trim: T.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const x = (s * wide) / 2;
    stone.push(block(1.02, spring + 0.02, 0.98, x, 0, 0));
    trim.push(block(1.16, 0.62, 1.12, x, 0, 0), block(1.1, 0.1, 1.06, x, 0.62, 0), block(1.12, 0.14, 1.08, x, spring - 0.16, 0));
    // A bracket cuts the corner under the lintel
    const bracket = new T.Shape();
    for (const [u, v] of [[0, 0], [0.72, 0], [0, -0.62]]) bracket.lineTo(-s * u, v);
    trim.push(at(new T.ExtrudeGeometry(bracket, { depth: 0.7, bevelEnabled: false }), x - s * 0.5, spring, -0.35));
    for (const z of [-0.5, 0.5]) {
      // Blind niche with a pointed arch, and a star of tiles below it
      const niche = new T.Shape();
      for (const [u, v] of [[-0.24, 0], [0.24, 0], [0.24, 0.62], [0.15, 0.82], [0, 0.97], [-0.15, 0.82], [-0.24, 0.62]]) niche.lineTo(u, v);
      const face = z > 0 ? 0 : Math.PI;
      solid(root, at(new T.ShapeGeometry(niche), 0, 0, 0, face).translate(x, 3.02, z * 0.985), m.recess, false);
      solid(root, at(new T.PlaneGeometry(0.66, 0.66), 0, 0, 0, face).translate(x, 2.34, z * 1.0), m.starTile, false);
    }
  }
  stone.push(block(wide + 1.02, high, deep, 0, spring, 0));
  trim.push(block(wide + 1.3, 0.16, deep + 0.28, 0, spring + high, 0), block(wide + 1.16, 0.1, deep + 0.14, 0, spring + high + 0.16, 0));
  solid(root, worldUV(merge(stone), 3), m.ashlar);
  solid(root, worldUV(merge(trim), 3), m.stone);
  for (const face of [0, Math.PI]) solid(root, at(new T.PlaneGeometry(wide - 0.12, (wide - 0.12) * (448 / 2048)), 0, 0, 0, face).translate(0, spring + high / 2 + 0.01, (face ? -1 : 1) * (deep / 2 + 0.012)), m.lintel, false);
  // Bougainvillea climbs one post, runs along the top and hangs over the edge
  const blossom: Place[] = [], spray = (x: number, y: number, z: number, scale: number) => blossom.push({ x, y, z, scale, turn: rnd() * 6 });
  for (let i = 0; i < 40; i++) {
    const t = rnd(), x = -wide / 2 - 0.75 + t * (wide + 1.6);
    spray(x, spring + high + 0.2 + rnd() * 0.42 * (1.3 - t), (rnd() - 0.35) * 0.9, 0.95 + rnd() * 0.65);
  }
  for (let i = 0; i < 26; i++) { const t = rnd() ** 1.5; spray(-wide / 2 - 0.62 + rnd() * 0.42 * (1 - t), spring + high + 0.1 - t * 2.9, 0.3 + rnd() * 0.4 * (1 - t * 0.6), 0.95 - 0.45 * t + rnd() * 0.3); }
  for (let i = 0; i < 10; i++) { const t = rnd(); spray(wide / 2 + 0.5 + rnd() * 0.3, spring + high + 0.1 - t * 1.3, 0.3 + rnd() * 0.3, 0.85 - 0.4 * t + rnd() * 0.25); }
  plantBougainvillea(root, m.leafy, m.petals, blossom);
}

/**
 * A Shiraz street corner opening into a fictional garden inspired by Hafezieh, with the rest of the city `around` it.
 * `alone` leaves out the Arg and the hotel, which `around` then builds where they belong.
 */
export async function buildNeighborhood(scene: T.Scene, { clock, loadGLB }: Assets, around: Surroundings, alone = false) {
  const m = createMaterials(clock), rnd = random(1998);
  // Plain Object3Ds: the characters stay the only groups at the top of the scene
  const garden = new T.Object3D(), street = new T.Object3D(), gateway = new T.Object3D();
  street.name = "Street ";
  street.position.set(ORIGIN[0], 0, ORIGIN[1]);
  street.rotation.y = TURN;
  gateway.position.set(GATE[0], 0, GATE[1]);
  gateway.rotation.y = GATE_TURN;
  scene.add(garden, street, gateway);
  buildSky(scene, clock);
  const drift = buildClouds(scene, SKY.sun);
  buildStreet(street, m, isJunction);
  buildBoulevard(street, m);
  buildDistrict(garden, m);
  buildHumps(garden, m.painted);
  if (alone) buildHaftTanan(garden, m);
  else buildArg(garden, m);
  buildBenches(garden, m);
  buildCoreFurniture(garden, m);
  buildCart(garden, m);
  const live = around(garden, m, clock, scene);
  solid(garden, worldUV(at(block(CORNER.width!, 2.8, 0.5), CORNER.x, 0, CORNER.z, CORNER.turn), 2), m.buff);

  // Ground
  solid(garden, groundShape([GATE, gateEnd, [EAST, NORTH], ...[...wallLine].reverse()], 0.004, 6), m.paving, false);
  // Closes the corner between the pavement, the gate pier and the garden's paving
  solid(garden, groundShape([world(0.5, -5.8), world(2.7, -5.8), world(1.1, -7.4), world(0.5, -8.2)], -0.004, 4), m.paving, false);
  solid(garden, merge(lawns.map((points) => groundShape(points, 0.05, 3))), m.lawn, false);
  const edging: T.BufferGeometry[] = [];
  for (const points of lawns) points.forEach((a, i) => {
    const { x, z, width = 0, turn = 0 } = strip(a, points[(i + 1) % points.length], 0.16);
    edging.push(at(block(width + 0.16, 0.1, 0.16), x, 0, z, turn));
  });

  // Street wall: ashlar base, pierced screens between piers, and a tall gate pier
  const stoneWall: T.BufferGeometry[] = [
    block(0.5, 0.68, BAY, 0, 0, -BAY / 2), block(0.62, 0.1, BAY, 0, 0.68, -BAY / 2),
    block(0.46, 0.3, BAY, 0, 2.1, -BAY / 2), block(0.66, 0.14, BAY, 0, 2.4, -BAY / 2), block(0.46, 1.36, 0.4, 0, 0.76, -BAY / 2 - 0.2), ...pier(0.62, 2.85, 0, -BAY),
  ];
  const run: Place[] = Array.from({ length: BAYS }, (_, i) => ({ x: wallX(i), z: WALL_FROM - i * BAY, turn: Math.atan((wallX(i) - wallX(i + 1)) / BAY) }));
  instances(street, worldUV(merge(stoneWall), 3), m.ashlar, run);
  instances(street, worldUV(merge([-1.12, -2.98].map((z) => at(starScreen(1.62, 1.34, 0.07), 0, 0.78, z, Math.PI / 2))), 2), m.stone, run);
  
  buildPortal(garden, m);

  // Name wall facing the street, with its raised rose bed
  const long = GATE_LENGTH;
  solid(gateway, worldUV(merge([block(long, 3.05, 0.5, long / 2, 0, -0.02)]), 2), m.buff);
  solid(gateway, worldUV(merge([
    block(long, 0.14, 0.72, long / 2, 3.05, -0.02), block(long, 0.1, 0.6, long / 2, 3.19, -0.02),     block(long - 1, 0.62, 0.16, long / 2 + 0.5, 0, 1.52), block(0.16, 0.62, 1.3, 1.03, 0, 0.93),
    block(long - 0.94, 0.1, 0.24, long / 2 + 0.47, 0.62, 1.52), block(0.24, 0.1, 1.3, 1.03, 0.62, 0.93),
    block(1.74, 1.6, 0.08, 1.87, 1.46, 0.26),
  ]), 3), m.stone);
  solid(gateway, tint(block(long - 1.2, 0.55, 1.2, long / 2 + 0.5, 0, 0.9), 0x5b3f2b), m.painted, false);
  solid(gateway, at(new T.PlaneGeometry(1.6, 1.45), 1.87, 2.26, 0.305), m.sign, false);
  const roses: Place[] = [], blossom: Place[] = [];
  for (let x = 1.4; x < long; x += 0.42) for (const z of [0.5, 0.74, 0.96])
    roses.push({ x: x + rnd() * 0.16, y: 0.6, z: z + rnd() * 0.08, scale: 1.0 + rnd() * 0.3, turn: rnd() * 6 });
  plantRoses(gateway, m.leafy, m.petals, roses);
  for (let x = 1.75; x < long; x += 0.26) for (let k = 0; k < 3; k++)
    blossom.push({ x: x + rnd() * 0.3, y: 3.28 + rnd() * 0.55 * Math.min(1, x - 1.2), z: 0.05 + rnd() * 0.42, scale: 0.75 + rnd() * 0.45, turn: rnd() * 6 });
  for (let i = 0; i < 16; i++) blossom.push({ x: 0.55 + rnd() * 1.25 + (i > 7 ? 2 + rnd() * 5 : 0), y: 3.4 - rnd() * 0.25, z: 0.48, scale: 0.55 + rnd() * 0.35, turn: rnd() * 6 });
  plantBougainvillea(gateway, m.leafy, m.petals, blossom);

  // Open iron leaves folded back against each pier
  const leaf = [block(0.07, 3.5, 0.07, 0, 0.05, 0), block(0.07, 3.5, 0.07, 0, 0.05, -1.7)];
  for (const y of [0.1, 0.9, 1.7, 2.6, 3.45]) leaf.push(block(0.04, 0.05, 1.7, 0, y, -0.85));
  for (let i = 1; i < 12; i++) leaf.push(block(0.03, 3.4, 0.03, 0, 0.1, (-i * 1.7) / 12));
  const ironwork = tint(merge(leaf), 0x1f4a3c);
  solid(gateway, at(ironwork.clone(), -0.06, 0, -0.45), m.painted);
  solid(street, at(ironwork, WALL_X + 0.55, 0, WALL_FROM - 0.5), m.painted);

  // Plain garden walls on the two far sides
  const far = [strip(gateEnd, [EAST, NORTH], 0.5), strip(wallEnd, [EAST, NORTH], 0.5)].flatMap(({ x, z, width = 0, turn = 0 }) =>
    [at(block(width, 2.6, 0.5), x, 0, z, turn), at(block(width, 0.14, 0.7), x, 2.6, z, turn)]);
  solid(garden, worldUV(merge(far), 2), m.buff);

  // Pavilion and pool
  const shrine = new T.Object3D();
  shrine.position.set(PAVILION.x, 0, PAVILION.z);
  shrine.scale.set(PAVILION.scale, PAVILION_TALL, PAVILION.scale);
  garden.add(shrine);
  buildPavilion(shrine, m, 0, 0);
  MONUMENT.value.set(PAVILION.x, PAVILION.z, PAVILION.scale, PAVILION_TALL);
  for (const s of [-1, 1]) {
    edging.push(block(0.36, 0.2, POOL.length + 0.72, POOL.x + s * (POOL.width / 2 + 0.18), 0, POOL.z));
    edging.push(block(POOL.width, 0.2, 0.36, POOL.x, 0, POOL.z + s * (POOL.length / 2 + 0.18)));
  }
  for (const [x, z] of TUBS) edging.push(block(0.78, 0.5, 0.78, x, 0, z), block(0.9, 0.09, 0.9, x, 0.46, z));
  const sillAcross = strip(world(WALL_X, WALL_FROM), GATE, 0.7);
  edging.push(at(block(sillAcross.width!, 0.02, 0.7), sillAcross.x, 0, sillAcross.z, sillAcross.turn));
  solid(garden, worldUV(merge(edging), 2), m.stone);
  buildWater(garden, clock, 0.12, [POOL]);
  const cornerX = POOL.width / 2 + 0.18, cornerZ = POOL.length / 2 + 0.18;
  placeLanterns(garden, m.homes, [-1, 1].flatMap((a) => [-1, 0, 1].map((b) => ({ x: POOL.x + a * cornerX, y: 0.2, z: POOL.z + b * cornerZ }))));
  plantLamps(garden, m.homes, LAMPS);

  // Planting
  const spires: Place[] = [], beds: Place[] = [];
  const spire = (x: number, z: number, low = 0.85, high = 1.25) => spires.push({ x, z, turn: rnd() * 6, scale: [1.12 + rnd() * 0.42, low + rnd() * (high - low), 1.12 + rnd() * 0.42] });
  for (let x = -8; x < 18; x += 1.75) spire(x + rnd() * 0.5, -24.5 - rnd() * 3, 0.8, 1.18);
  for (const [x, z] of [[-0.2, -13.6], [-1.6, -14.8], [0.2, -18.5], [13.2, -16.2], [14.6, -9.5], [14.8, -5.2], [15.6, -14.5], [15.4, 0.5], [16.4, -19]]) spire(x, z, 1.1, 1.45);
  for (let z = -33; z > -42; z -= 3.2) { const [x, q] = world(WALL_X + 1.6, z); spire(x, q); }
  plantSpires(garden, m.leafy, m.painted, spires);
  plantFruitTrees(garden, m.leafy, m.painted, FRUIT.map(([x, z]) => ({ x, z, turn: rnd() * 6, scale: 0.95 + rnd() * 0.2 })));
  for (const [x, z] of TUBS) for (let i = 0; i < 4; i++)
    beds.push({ x: x + Math.cos(i * 1.57 + 0.8) * 0.2, y: 0.5, z: z + Math.sin(i * 1.57 + 0.8) * 0.2, scale: 1, turn: rnd() * 6 });
  for (const [[x0, z0], [x1, z1]] of [[[-1.1, -3.0], [0.8, -9.2]], [[0.75, -9.5], [0.75, -26]], [[11.4, 5.6], [11.4, -8.8]]])
    for (let i = 0, n = Math.hypot(x1 - x0, z1 - z0) / 0.55; i < n; i++)
      beds.push({ x: x0 + ((x1 - x0) * i) / n + (rnd() - 0.5) * 0.15, y: 0.03, z: z0 + ((z1 - z0) * i) / n, scale: 0.8 + rnd() * 0.35, turn: rnd() * 6 });
  plantRoses(garden, m.leafy, m.petals, beds);

  // The shade tree in its stone ring, with bougainvillea grown through one side
  const [tx, tz] = TREE;
  solid(garden, worldUV(merge([block(0.98, 0.16, 0.98, tx, 0, tz)]), 2), m.stone);
  plantCanopy(garden, m.leafy, m.painted, [tx, 0.1, tz], [
    [-0.1, 4.4, 1.2, 1.1], [-1.4, 3.55, -0.3, 1.15], [-0.3, 3.65, -1.0, 0.95], [0.9, 4.1, -1.2, 0.85], [-2.4, 3.75, -1.4, 0.95], [-1.3, 4.35, -1.9, 0.9], [-1.6, 4.2, 1.7, 1],
  ]);
  const sprays: Place[] = [];
  for (let i = 0; i < 34; i++) {
    const t = rnd();
    sprays.push({ x: tx - 0.4 - t * 2.4, y: 3.45 + rnd() * 0.75 - t * 0.12, z: tz - 1.5 - rnd() * 0.7, scale: 0.5 + rnd() * 0.4, turn: rnd() * 6 });
  }
  plantBougainvillea(garden, m.leafy, m.petals, sprays);
  followBend(street);
  const bays = STREET_CARS.map((p) => ({ ...p, y: -0.02, x: p.x + bend(p.z).x, turn: p.turn + Math.atan(bend(p.z).slope) }));
  await parkCar(street, m.painted, { ...CAR, y: -0.02, color: 0xe9e8ec }, loadGLB, plates);
  parkBays(street, bays, 3, plates);
  parkBays(garden, districtCars, 9, plates);
  if (!alone) { parkHotelCars(garden); buildHotel(garden, m, clock); }
  parkClassic(street, buildPaykan(), "paykan", GARAGE.paykan, { ...PAYKAN, y: -0.02 }, plates, 30);
  const makePatrol = await patrolMaker(loadGLB);
  for (const { spec, paint, at, number, east } of PATROLS) parkClassic(east ? garden : street, makePatrol(paint), "patrol", spec, { ...at, y: east ? 0.01 : -0.02 }, plates, number);
  for (const { spec, paint, at, number } of JAVANANS) parkClassic(street, buildJavanan(paint), "javanan", spec, { ...at, y: -0.02 }, plates, number);
  splitIntoCells(scene);
  const hide = hideDistant(scene);
  return (dt: number, eye: T.Vector3) => {
    drift(dt);
    hide(eye);
    live?.(dt, eye);
  };
}
