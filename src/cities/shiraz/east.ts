import * as T from "three";
import type { Block, City } from "../city";
import { block } from "../../environment/architecture";
import { at, merge, solid, worldUV } from "../../environment/kit";
import type { StreetMaterials } from "./neighborhood";
import { SITES } from "./plan";
import { roadSign, type Way } from "./signs";
import { groundShape, type XZ } from "./street";

// The ground before the airport: the last piece of Airport Road, and a one-way loop round an island. Like the other places
// along the roads it has coordinates of its own, in meters; `plan.ts` says where each of them stands in the city.
export const box = (x0: number, x1: number, z0: number, z1: number, top?: number): Block => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, width: Math.abs(x1 - x0), depth: Math.abs(z1 - z0), turn: 0, ...(top !== undefined && { top }) });
export const rect = (x0: number, x1: number, z0: number, z1: number): XZ[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

/** The one-way loop before the terminal: its outer edge and the island in it. */
export const LOOP = { west: 160, east: 186, north: -10, south: 45, wide: 6 };
export const ISLAND = { west: LOOP.west + LOOP.wide, east: LOOP.east - LOOP.wide, north: LOOP.north + LOOP.wide, south: LOOP.south - LOOP.wide };
/** The road a place stands at, and the plots of the places. */
export const ROAD = { from: 140, north: 14.5, south: 20.5 };
export const PLOTS = { mosque: { west: 48, east: 76, north: -11, south: 12 }, eram: { west: 97, east: 137, north: 24, south: 86 }, gate: 147 };
export const EAST_SIDE = { park: { from: 140, north: -30, south: 62 } };

const { place, point, blocks, map } = SITES.airport, { park } = EAST_SIDE, WALL = 2.6;
/** The way in from the city is a little wider than the road before the loop. */
const NECK: XZ[] = [[161, 12.5], [161, 22.5], [140, 22.5], [140, 12.5]];
const inLoop = (x: number, z: number) => x > LOOP.west && x < LOOP.east && z > LOOP.north && z < LOOP.south && !(x > ISLAND.west && x < ISLAND.east && z > ISLAND.north && z < ISLAND.south);
export const onForecourt = (x: number, z: number) => { const [ox, oz] = point([0, 0]); return inLoop(x - ox, z - oz) || (x - ox > park.from && x - ox <= LOOP.west && z - oz > 12.5 && z - oz < 22.5); };

const walls: [XZ, XZ][] = [[[park.from, 9], [park.from, park.north]], [[park.from, park.north], [196, park.north]], [[park.from, 26], [park.from, park.south]], [[park.from, park.south], [196, park.south]]];
const wall = ([ax, az]: XZ, [bx, bz]: XZ, thick: number): Block => box(Math.min(ax, bx) - thick / 2, Math.max(ax, bx) + thick / 2, Math.min(az, bz) - thick / 2, Math.max(az, bz) + thick / 2);
const SIGN = { x: 146, z: 27, ways: [{ persian: "فرودگاه بین‌المللی", english: "International Airport", arrow: "ahead" }, { persian: "پارکینگ", english: "Drop-off", arrow: "right" }] satisfies Way[] };

export const eastBlocks = blocks([...walls.map(([a, b]) => wall(a, b, 0.4)), ...[-1.2, 1.2].map((d) => ({ x: SIGN.x, z: SIGN.z + d, radius: 0.08 }))]);
export const eastMap = map([{ kind: "paved", points: rect(park.from - 0.4, 222, park.north - 0.3, park.south + 0.3) }]);
export const eastRoadMap: City["map"] = map([{ kind: "road", points: NECK }, { kind: "road", points: rect(LOOP.west, LOOP.east, LOOP.north, LOOP.south) }]);
/** Kerbs of the loop, each with the road on the left of the way from the first end to the second. */
export const eastKerbs: [XZ, XZ][] = ([
  ...[LOOP, ISLAND].flatMap(({ west, east, north, south }, i): [XZ, XZ][] => {
    const round: [XZ, XZ][] = [[[east, north], [west, north]], [[west, south], [east, south]], [[east, south], [east, north]], ...(i ? [[[west, north], [west, south]]] as [XZ, XZ][] : [[[west, north], [west, 12.5]], [[west, 22.5], [west, south]]] as [XZ, XZ][])];
    return i ? round.map(([a, b]) => [b, a]) : round;
  }),
  [[park.from, 12.5], [LOOP.west, 12.5]], [[LOOP.west, 22.5], [park.from, 22.5]],
] as [XZ, XZ][]).map(([a, b]) => [point(a), point(b)]);

export function buildEast(parent: T.Object3D, m: StreetMaterials) {
  const root = place(new T.Object3D());
  parent.add(root);
  solid(root, groundShape(rect(park.from - 0.4, 232, park.north - 1, park.south + 1), -0.01, 3.2), m.sidewalk, false);
  const asphalt = m.asphalt.clone();
  Object.assign(asphalt, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  solid(root, merge([groundShape([[140, 12.5], [160, 12.5], [160, 22.5], [140, 22.5]], 0.008, 5), groundShape(rect(LOOP.west, LOOP.east, LOOP.north, LOOP.south), 0.008, 5)]), asphalt, false);
  solid(root, worldUV(merge(walls.flatMap(([a, b]) => [[WALL, 0.4, 0], [0.14, 0.62, WALL]].map(([h, thick, y]) => { const { x, z, width = 0, depth = 0 } = wall(a, b, thick); return at(block(width, h, depth), x, y, z); }))), 2), m.buff);
  const sign = new T.Object3D();
  sign.position.set(SIGN.x, 0, SIGN.z);
  sign.rotation.y = -Math.PI / 2;
  root.add(sign);
  solid(sign, at(new T.PlaneGeometry(3.6, 1.8), 0, 3.5, 0.07), roadSign(SIGN.ways), false);
  solid(sign, merge([block(3.7, 1.9, 0.06, 0, 2.55, 0), ...[-1.2, 1.2].map((d) => block(0.1, 2.6, 0.1, d, 0, 0))]), m.stone);
}
