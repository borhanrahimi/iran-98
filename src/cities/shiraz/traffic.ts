import { loop } from "../../vehicles/routes";
import type { Traffic, TrafficDriver } from "../../vehicles/traffic";
import { medians } from "./boulevard";
import { CROSS, EAST } from "./district";
import { LOOP } from "./east";
import { SITES } from "./plan";
import { alongAt, world, type XZ } from "./street";

/** Lanes of the main street, across from its axis. Traffic keeps right. */
const NORTHBOUND = -4.75, SOUTHBOUND = -10.75;

const lane = (across: number, from: number, to: number): XZ[] => {
  const n = Math.max(2, Math.ceil(Math.abs(to - from) / 1.5));
  return Array.from({ length: n + 1 }, (_, i) => world(across, from + ((to - from) * i) / n));
};
const line = (a: XZ, b: XZ): XZ[] => [a, b];
/** A lane that keeps `wide` meters further out near its two ends, to leave room for turning round. */
const swing = (across: number, wide: number, from: number, to: number): XZ[] => {
  const n = Math.ceil(Math.abs(to - from));
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = Math.max(0, 1 - Math.min(i, n - i) / 13);
    return world(across + wide * t * t * (3 - 2 * t), from + ((to - from) * i) / n);
  });
};

const [south, middle, north] = CROSS;
/** World z of the eastbound lane in a side street, and of the westbound one. */
const eastbound = ([, high]: number[]) => high - 1.75, westbound = ([low]: number[]) => low + 1.75;
const down = EAST[0] + 1.95;
const mainX = (z: number) => world(NORTHBOUND, alongAt(NORTHBOUND, z))[0];
/** Clockwise round one or two blocks: only right turns, so nobody crosses oncoming cars. */
const round = (corner: number[]) => {
  const out = eastbound(corner), home = westbound(south), r = 5;
  return loop([
    lane(NORTHBOUND, alongAt(NORTHBOUND, home - r - 0.5), alongAt(NORTHBOUND, out + r)),
    line([mainX(out) + r + 0.8, out], [down - r, out]),
    line([down, out + r], [down, home - r]),
    line([down - r, home], [mainX(home) + r + 1.2, home]),
  ]);
};
type Lane = [line: number, across: number];
const around = ([west, a]: Lane, [east, b]: Lane, [north, c]: Lane, [foot, d]: Lane, { ne = 4.4, se = 4.4, sw = 4.4 } = {}) => {
  const x0 = west + a, x1 = east - b, z0 = north + c, z1 = foot - d, r = 4.4;
  return loop([line([x0 + r, z0], [x1 - ne, z0]), line([x1, z0 + ne], [x1, z1 - se]), line([x1 - se, z1], [x0 + sw, z1]), line([x0, z1 - sw], [x0, z0 + r])]);
};
const air = (x: number, z: number) => SITES.airport.point([x, z]);
const top = medians[medians.length - 1][1] - 8.5, bottom = medians[0][0] + 1.2;
const routes = {
  /** Up and down the boulevard, turning at its two open ends. */
  avenue: loop([swing(NORTHBOUND, 1.8, bottom, top), swing(SOUTHBOUND, -1.3, top, bottom)]),
  /** Round the garden. */
  garden: round(middle),
  /** Round both blocks. */
  town: round(north),
  // Clockwise round the blocks of the wider city, by the lines of their streets: west, east, north and south, each with the lane across from it
  ring: around([-100, 1.9], [130, 1.9], [-115, 1.9], [170, 3.4]),
  eram: around([-340, 3.4], [-215, 1.9], [-200, 3.4], [-115, 1.9]),
  afifabad: around([-470, 1.9], [-340, 3.4], [-115, 1.9], [17.5, 1.25]),
  park: around([-215, 1.9], [-100, 1.9], [17.5, 1.25], [170, 3.4]),
  quran: around([-215, 1.9], [23.8, 1.25], [-310, 1.9], [-200, 3.4]),
  north: around([130, 1.9], [250, 2.9], [-200, 3.4], [17.5, 1.25]),
  saadi: around([370, 1.9], [480, 1.9], [-115, 1.9], [170, 3.4]),
  delgosha: around([250, 2.9], [370, 1.9], [17.5, 1.25], [330, 1.9]),
  shrine: around([-100, 1.9], [5.4, 1.9], [170, 3.4], [330, 1.9]),
  bazaar: around([5.4, 1.9], [130, 1.9], [170, 3.4], [330, 1.9]),
  zand: around([-470, 1.9], [-215, 1.9], [170, 3.4], [330, 1.9]),
  derak: around([-600, 1.9], [-470, 1.9], [17.5, 1.25], [430, 1.9]),
  south: around([-340, 3.4], [-100, 1.9], [330, 1.9], [430, 1.9]),
  modarres: around([-100, 1.9], [130, 1.9], [330, 1.9], [430, 1.9]),
  highway: around([-340, 3.4], [5.4, 1.9], [430, 1.9], [540, 2.9]),
  // The western neighbourhoods. Those that turn at Falakeh Gaz swing round its island
  gaz: around([-730, 1.9], [-600, 1.9], [-115, 1.9], [170, 3.4], { sw: 13 }),
  maaliabad: around([-860, 3.4], [-730, 1.9], [-200, 3.4], [170, 3.4], { se: 13 }),
  pasdaran: around([-860, 3.4], [-730, 1.9], [170, 3.4], [330, 1.9], { ne: 13 }),
  farhangshahr: around([-990, 1.9], [-860, 3.4], [-115, 1.9], [170, 3.4]),
  podonak: around([-1110, 1.9], [-990, 1.9], [170, 3.4], [430, 1.9]),
  /** Along Airport Road, once round the forecourt, and back. */
  airport: loop([
    line([5.4 + 1.9, 537.1 - 4.4], [5.4 + 1.9, 431.9 + 4.4]),
    line([5.4 + 1.9 + 4.4, 431.9], [247.1 - 4.4, 431.9]),
    // The only left turn, out of Fazilat Street
    line([247.1, 431.9 + 4.4], [247.1, 542.9 - 5.4]),
    line([247.1 + 5.4, 542.9], [air(LOOP.west - 2, 0)[0], 542.9]),
    line([air(LOOP.west + 3, 0)[0], 542.9 + 5], air(LOOP.west + 3, LOOP.south - 8.5)),
    line(air(LOOP.west + 8.5, LOOP.south - 3), air(LOOP.east - 8.5, LOOP.south - 3)),
    line(air(LOOP.east - 3, LOOP.south - 8.5), air(LOOP.east - 3, LOOP.north + 8.5)),
    line(air(LOOP.east - 8.5, LOOP.north + 3), air(LOOP.west + 8.5, LOOP.north + 3)),
    line(air(LOOP.west + 3, LOOP.north + 8.5), [air(LOOP.west + 3, 0)[0], 537.1 - 5]),
    line([air(LOOP.west - 2, 0)[0], 537.1], [5.4 + 1.9 + 4.4, 537.1]),
  ]),
};

/** Who drives where. No make appears twice, on the road or beside it. */
const drivers: TrafficDriver<keyof typeof routes>[] = [
  { kind: "taxi", paint: 0xffba19, route: "avenue", start: 0.2 },
  { kind: "tiba", paint: 0xb3282d, route: "town", start: 0.42 },
  { kind: "rider", paint: 0x1f3f8c, route: "avenue", start: 0.62 },
  { kind: "zamyad", route: "garden", start: 0.5 },
  { kind: "bus", route: "avenue", start: 0.85 },
  { kind: "xantia", paint: 0x2f5a4c, route: "ring", start: 0.18 },
  { kind: "courier", paint: 0x24262b, route: "garden", start: 0.93 },
  { kind: "van", route: "ring", start: 0.62 },
  { kind: "taxivan", route: "ring", start: 0.4 },
];

export const traffic: Traffic = { routes, drivers, firstPlate: 13 };
