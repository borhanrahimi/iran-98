import type * as T from "three";
import type { Block, City } from "../city";
import { random } from "../../environment/kit";
import type { Extra } from "./buildings";
import { shopsAcross } from "./signs";
import type { XZ } from "./street";

// The city beyond the old streets around Hafezieh, after the real one: north is -z. The Quran Gate lies north of Hafezieh,
// Eram Garden and the dry river north-west, Saadi east, Zand Boulevard, the shrine and the old town south, and the airport
// far to the south-east. In the west Zand Boulevard passes Falakeh Gaz on the way to Maaliabad and Farhangshahr. Distances are shortened to about a sixth. Everything is data: roads, blocks, houses and trees are
// worked out here once, and the map, the obstacles, the directions, the traffic and the scenery all follow it.

/** A straight road along x or z: the line it follows, half its width, and where it runs. */
export interface Road { name: string; at: number; half: number; from: number; to: number }
/** Roads that run north and south, by x. */
export const DOWN: Road[] = [
  { name: "Niayesh", at: -1110, half: 4, from: -119, to: 434 }, { name: "Farhangshahr", at: -990, half: 4, from: -206, to: 434 }, { name: "Maaliabad", at: -860, half: 6, from: -206, to: 434 }, { name: "Qasrodasht", at: -730, half: 4, from: -206, to: 434 },
  { name: "Derak", at: -600, half: 4, from: -206, to: 434 }, { name: "Afif Abad", at: -470, half: 4, from: -206, to: 434 }, { name: "Eram", at: -340, half: 6, from: -206, to: 545 },
  { name: "Sattar Khan", at: -215, half: 4, from: -314, to: 434 }, { name: "Karim Khan", at: -100, half: 4, from: -206, to: 434 }, { name: "Lotf Ali Khan", at: 5.4, half: 4, from: 62, to: 545 },
  { name: "Quran Gate", at: 23.8, half: 3, from: -400, to: -73 }, { name: "Haft Tanan", at: 130, half: 4, from: -206, to: 434 }, { name: "Fazilat", at: 250, half: 5, from: -206, to: 545 },
  { name: "Delgosha", at: 370, half: 4, from: -119, to: 334 }, { name: "Saadi", at: 480, half: 4, from: -119, to: 334 },
];
/** Roads that run east and west, by z. */
export const ACROSS: Road[] = [
  { name: "Golestan", at: -310, half: 4, from: -219, to: 255 }, { name: "Chamran", at: -200, half: 6, from: -994, to: 255 }, { name: "Hafez", at: -115, half: 4, from: -1114, to: 484 },
  { name: "Azadi", at: 17.5, half: 3, from: -866, to: -96 }, { name: "Boostan", at: 17.5, half: 3, from: 26.8, to: 484 }, { name: "Zand", at: 170, half: 6, from: -1114, to: 484 },
  { name: "Shariati", at: 250, half: 4, from: -994, to: -726 }, { name: "Ahmadi", at: 250, half: 4, from: -474, to: 374 }, { name: "Dastghaib", at: 330, half: 4, from: -1114, to: 484 }, { name: "Modarres", at: 430, half: 4, from: -1114, to: 255 },
  { name: "Airport", at: 540, half: 5, from: -346, to: 370 },
];
/** Edges of the built-up city, and of the ground anybody can reach. */
const LIMIT = { west: -1150, east: 520, north: -424, south: 582 };
/** Falakeh Gaz: the big roundabout where Zand Boulevard meets Qasrodasht Street. Radius of the island and of the whole circle. */
export const ROUND = { x: -730, z: 170, island: 7.5, r: 15.5 };
const atRound = (down: Road, across: Road) => down.at === ROUND.x && across.at === ROUND.z;
export const PAVEMENT = 3.2;
const DEEP = 9;

/** Rectangle on the ground. */
export interface Rect { x0: number; x1: number; z0: number; z1: number }
/** A piece of building land, and on which sides it has a street. A quay faces the river, where nobody walks. */
export interface Plot extends Rect { n?: Side; s?: Side; w?: Side; e?: Side }
type Side = "street" | "quay";
const rect = (x0: number, x1: number, z0: number, z1: number): Rect => ({ x0, x1, z0, z1 });
export const corners = ({ x0, x1, z0, z1 }: Rect): XZ[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const inside = ({ x0, x1, z0, z1 }: Rect, x: number, z: number, room = 0) => x > x0 - room && x < x1 + room && z > z0 - room && z < z1 + room;
const asBlock = ({ x0, x1, z0, z1 }: Rect, top?: number): Block => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, width: x1 - x0, depth: z1 - z0, turn: 0, ...(top !== undefined && { top }) });

/** Moves something laid out at a place of its own to where it stands in the city, after turning it by quarters. */
export function site(dx: number, dz: number, quarters = 0) {
  const cos = [1, 0, -1, 0][quarters & 3], sin = [0, 1, 0, -1][quarters & 3], turn = (quarters * Math.PI) / 2;
  const point = ([x, z]: XZ): XZ => [x * cos + z * sin + dx, z * cos - x * sin + dz];
  return {
    point,
    blocks: (list: Block[]) => list.map((block): Block => { const [x, z] = point([block.x, block.z]); return { ...block, x, z, ...(block.width && { turn: (block.turn ?? 0) + turn }) }; }),
    map: (list: City["map"]): City["map"] => list.map(({ kind, points }) => ({ kind, points: points.map(point) })),
    place(root: T.Object3D) { root.position.set(dx, 0, dz); root.rotation.y = turn; return root; },
  };
}
/** Where the places along the roads stand. Each module lays its own out in the coordinates of `east.ts`. */
export const SITES = { mosque: site(0, 310.8), eram: site(-395, -214.8), quran: site(6.3, -208, 1), airport: site(230, 522.5) };

/** Around Hafezieh, laid out by hand in the other files. */
const CORE: Rect[] = [rect(-83, 12.6, -98, 62), rect(12.6, 20.8, -83, 62), rect(20.8, 38, -75, 62), rect(38, 113, -98, 62), rect(-83, -14, 62, 151), rect(12.6, 113, 62, 118), rect(20.4, 113, 118, 122), rect(26, 113, 122, 151)];
export const RIVER = { ...rect(-1170, 530, -226, -209.2), bridges: DOWN.filter(({ from }) => from < -226) };
export const PARK = rect(-207.8, -107.2, 23.7, 160.8), SHRINE = rect(-92.8, -1.8, 257.2, 322.8), SAADI = rect(487.2, 556, -22, 57);
/** The shopping centre on Maaliabad Boulevard with its forecourt, and the park of Farhangshahr. */
export const MALL = rect(-854, -800, 56, 128), CULTURE = rect(-986, -934, 182, 238);
const AIRPORT_SITE = rect(369.6, 460, 492, 585), GORGE = rect(-40, 88, -424, -338), PASS = rect(13.5, 34, -402, -338);
/** Land that no houses stand on. */
const TAKEN: Rect[] = [...CORE, { ...RIVER }, SAADI, AIRPORT_SITE, GORGE, rect(47.4, 76.2, 299, 326), rect(-298.4, -257.6, -194, -128.4), MALL, CULTURE, rect(ROUND.x - 21, ROUND.x + 21, ROUND.z - 21, ROUND.z + 21)];
/** Whole blocks without houses, but with trees along the streets. */
const OPEN = [PARK, SHRINE];

function cut(plots: Plot[], hole: Rect): Plot[] {
  return plots.flatMap((plot) => {
    const { x0, x1, z0, z1 } = plot, a = Math.max(x0, hole.x0), b = Math.min(x1, hole.x1), c = Math.max(z0, hole.z0), d = Math.min(z1, hole.z1);
    if (a >= b || c >= d) return [plot];
    const parts: Plot[] = [
      { ...plot, z1: c, s: c === z1 ? plot.s : undefined }, { ...plot, z0: d, n: undefined },
      { ...plot, z0: c, z1: d, x1: a, e: undefined, n: c === z0 ? plot.n : undefined, s: d === z1 ? plot.s : undefined }, { ...plot, z0: c, z1: d, x0: b, w: undefined, n: c === z0 ? plot.n : undefined, s: d === z1 ? plot.s : undefined },
    ];
    return parts.filter((part) => part.x1 - part.x0 > 0.5 && part.z1 - part.z0 > 0.5);
  });
}

/** The blocks between the roads. */
const cells: Plot[] = [];
{
  const rows = [LIMIT.north, ...new Set(ACROSS.map(({ at }) => at)), LIMIT.south];
  for (let r = 0; r + 1 < rows.length; r++) {
    const [north, south] = [rows[r], rows[r + 1]], mid = (north + south) / 2;
    const beside = (z: number, x: number) => ACROSS.find((road) => road.at === z && x > road.from && x < road.to);
    // Roads between the blocks of this row, and the ends of the roads above and below it
    const cuts = [
      { left: LIMIT.west, right: LIMIT.west, road: false }, { left: LIMIT.east, right: LIMIT.east, road: false },
      ...DOWN.filter(({ from, to }) => from < Math.min(mid, south - 12) && to > Math.max(mid, north + 12)).map(({ at, half }) => ({ left: at - half, right: at + half, road: true })),
    ];
    for (const road of ACROSS) if (road.at === north || road.at === south) for (const x of [road.from, road.to]) if (!cuts.some(({ left, right }) => x > left - 9 && x < right + 9)) cuts.push({ left: x, right: x, road: false });
    cuts.sort((a, b) => a.left - b.left);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const x0 = cuts[i].right, x1 = cuts[i + 1].left, x = (x0 + x1) / 2, above = beside(north, x), below = beside(south, x);
      cells.push({ x0, x1, z0: north + (above?.half ?? 0), z1: south - (below?.half ?? 0), n: above && "street", s: below && "street", w: cuts[i].road ? "street" : undefined, e: cuts[i + 1].road ? "street" : undefined });
    }
  }
}
// The road to the Quran Gate runs through the block north of Hafezieh
{
  const i = cells.findIndex(({ x0, x1, z0, z1 }) => x0 < 23 && x1 > 24 && z0 > -115 && z0 < -98 && z1 > 0), [left, right] = cells.splice(i, 2), end = -73;
  cells.push(
    { ...left, x1: 20.8, z1: end, e: "street", s: undefined }, { ...left, z0: end, n: undefined },
    { ...right, z1: end, w: "street", s: undefined }, { ...right, z0: end, n: undefined },
  );
}
/** All the ground beside the roads, which is paved. */
export const paved: Rect[] = [...CORE, AIRPORT_SITE, { ...RIVER }].reduce(cut, cells);
const isOpen = (plot: Rect) => OPEN.some(({ x0, x1, z0, z1 }) => inside(plot, (x0 + x1) / 2, (z0 + z1) / 2));
/** Building land. Houses on the far bank look at the river. */
export const plots: Plot[] = TAKEN.reduce(cut, cells.filter((cell) => !isOpen(cell))).map((plot) => (plot.z0 === LIMIT.north || plot.z1 !== RIVER.z0 ? plot : { ...plot, s: "quay" as const }));

/** The ground that houses cover: a plot without its pavements. */
export const built = (plot: Plot): Rect => ({
  x0: plot.x0 + (plot.w ? PAVEMENT : 0), x1: plot.x1 - (plot.e ? PAVEMENT : 0), z0: plot.z0 + (plot.n ? PAVEMENT : 0), z1: plot.z1 - (plot.s ? PAVEMENT : 0),
});
const solid = plots.map(built).filter(({ x0, x1, z0, z1 }) => x1 - x0 > 0.3 && z1 - z0 > 0.3);

/** What stands on a lot. The first three are houses, see `houses.ts`; for the others see `buildings.ts`. */
export type LotKind = "plain" | "old" | "modern" | "villa" | "school" | "mosque" | "site";
/** One house of a row. `shop` is the number of its first shop, if it has any. */
export interface Lot { x: number; z: number; turn: number; width: number; depth: number; floors: number; style: number; kind: LotKind; shop?: number }
/** Every part of the city was built in its own time, so its streets differ in width, height, use and trees. */
interface Quarter { wide: number; floors: [low: number, high: number]; mix: [kind: LotKind, share: number][]; shops: number; species: number[] }
const QUARTERS = {
  // Around the shrine: low brick houses with wooden balconies
  old: { wide: 8.6, floors: [2, 3], mix: [["old", 0.62], ["plain", 1]], shops: 0.2, species: [1, 0] },
  // The avenues of the centre live from their shops
  trade: { wide: 10, floors: [2, 5], mix: [["old", 0.16], ["modern", 0.4], ["plain", 1]], shops: 0.72, species: [0, 4] },
  // New flats in the west
  modern: { wide: 15, floors: [4, 7], mix: [["modern", 0.78], ["plain", 1]], shops: 0.12, species: [0, 2] },
  // Garden walls under the hills
  garden: { wide: 17, floors: [2, 3], mix: [["villa", 0.74], ["modern", 0.86], ["plain", 1]], shops: 0.04, species: [2, 4] },
  // Maaliabad: tall new blocks over cafes and boutiques
  uptown: { wide: 14, floors: [5, 7], mix: [["modern", 0.88], ["plain", 1]], shops: 0.6, species: [3, 0] },
  // Farhangshahr: quiet streets of teachers and professors, with trees and a few villas
  leafy: { wide: 13, floors: [3, 4], mix: [["villa", 0.24], ["modern", 0.62], ["plain", 1]], shops: 0.09, species: [4, 0, 2] },
  plain: { wide: 11.6, floors: [2, 5], mix: [["old", 0.12], ["modern", 0.26], ["plain", 1]], shops: 0.16, species: [0, 1, 3, 4] },
} satisfies Record<string, Quarter>;
const TRADING = ["Zand", "Karim Khan", "Lotf Ali Khan", "Sattar Khan"];
/** The street a row of houses looks at, and the quarter it belongs to. */
function quarterOf(x: number, z: number, turn: number): { quarter: Quarter; road: number } {
  const along = Math.abs(Math.cos(turn)) > 0.5, list = along ? ACROSS : DOWN, gap = ({ at }: Road) => Math.abs(at - (along ? z : x));
  const near = list.reduce((best, road) => (gap(road) < gap(best) ? road : best)), road = list.indexOf(near) + (along ? 20 : 0);
  if (TRADING.includes(near.name)) return { quarter: QUARTERS.trade, road };
  if (near.name === "Maaliabad") return { quarter: QUARTERS.uptown, road };
  if (x < -925) return { quarter: z > 250 ? QUARTERS.plain : QUARTERS.leafy, road };
  if (x < -620 && z > 176) return { quarter: QUARTERS.modern, road };
  if (z < -200 || x < -480) return { quarter: QUARTERS.garden, road };
  if (x > -100 && x < 250 && z > 176 && z < 434) return { quarter: QUARTERS.old, road };
  return { quarter: x < -215 ? QUARTERS.modern : QUARTERS.plain, road };
}
/** A stretch of street, built when somebody comes near: houses, trees and lamps. */
export interface Stretch { x: number; z: number; reach: number; lots: Lot[]; species: number; trees: XZ[]; golden: XZ[]; extras: { x: number; z: number; turn: number; what: Extra; style: number }[]; lamps: { x: number; z: number; turn: number }[] }
export const stretches: Stretch[] = [];
export const crossings = DOWN.flatMap((down) => ACROSS.filter(({ at, from, to }) => down.at > from && down.at < to && at > down.from && at < down.to).map((across) => ({ down, across })));
/** Entrances that trees and lamps leave free. */
const DOORS: XZ[] = [[66, 324], [-278, -192.5], [482, 17.5], [-157.5, 22], [-157.5, 162.5], [-47, 324.5], [-47, 255.5], [-209.5, 92], [-105.5, 92], [-851.6, 86], [-851.6, 98], [-983.6, 210], [-983.6, 204]];
{
  const rnd = random(711);
  let style = 1000, shop = 0;
  /** Lines one side of a street, from left to right as seen from it. `turn` is the way the houses face. */
  const line = (a: XZ, b: XZ, turn: number, side: Side, depth: number, houses: boolean) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (long < 4) return;
    const { quarter, road } = quarterOf(a[0], a[1], turn);
    const [ux, uz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long], [nx, nz] = [Math.sin(turn), Math.cos(turn)], parts = Math.max(1, Math.round(long / 48));
    for (let p = 0; p < parts; p++) {
      const from = (long * p) / parts, to = (long * (p + 1)) / parts, middle = (from + to) / 2;
      const spot = (along: number, out: number): XZ => [a[0] + ux * along + nx * out, a[1] + uz * along + nz * out];
      const [x, z] = spot(middle, 0), piece: Stretch = { x, z, reach: (to - from) / 2 + 4, lots: [], species: quarter.species[road % quarter.species.length], trees: [], golden: [], extras: [], lamps: [] };
      if (houses && depth > 4) {
        const n = Math.max(1, Math.round((to - from) / quarter.wide)), share = Array.from({ length: n }, () => 0.7 + rnd() * 0.6);
        // Now and then something other than a house
        const odd = n > 2 && rnd() < 0.2 ? Math.floor(rnd() * n) : -1;
        if (odd >= 0) share[odd] *= 1.7;
        const sum = share.reduce((s, v) => s + v, 0);
        let done = from;
        for (const [i, part] of share.entries()) {
          const width = (part / sum) * (to - from), dice = rnd(), kind: LotKind = i === odd && width > 9 && depth > 7 ? (["site", "school", "mosque", "site"] as const)[style % 4] : quarter.mix.find(([kind, share]) => dice < share && (kind !== "villa" || depth > 7))![0];
          const house = kind === "plain" || kind === "old" || kind === "modern", trading = house && side === "street" && width > 5 && rnd() < quarter.shops;
          const back = !trading && house && rnd() < 0.4 ? 0.2 + rnd() * 0.5 : 0, [hx, hz] = spot(done + width / 2, -back);
          piece.lots.push({ x: hx, z: hz, turn, width: width - 0.12, depth: depth - back, floors: kind === "old" ? 2 : quarter.floors[0] + Math.floor(rnd() * (quarter.floors[1] - quarter.floors[0] + 1)), style: style++, kind, ...(trading && { shop }) });
          if (trading) shop += shopsAcross(width - 0.12);
          done += width;
        }
      }
      if (side === "street") {
        const kerb = PAVEMENT - 0.95, n = Math.floor((to - from) / 9.5);
        for (let i = 0; i < n; i++) {
          const [tx, tz] = spot(from + ((i + 0.5) * (to - from)) / n, kerb);
          if (DOORS.some(([dx, dz]) => Math.hypot(dx - tx, dz - tz) < 6) || crossings.some(({ down, across }) => Math.abs(tx - down.at) < down.half + 6.5 && Math.abs(tz - across.at) < across.half + 6.5) || Math.hypot(tx - ROUND.x, tz - ROUND.z) < 25) continue;
          const what = rnd();
          if (i % 3 !== 1 && what < 0.3) piece.extras.push({ x: tx, z: tz, turn, what: what < 0.11 ? "bench" : what < 0.17 ? "planter" : what < 0.21 ? "bin" : what < 0.24 ? "cabinet" : what < 0.275 ? "bikes" : "kiosk", style: Math.floor(rnd() * 1e4) });
          else if (i % 3 === 1) piece.lamps.push({ x: tx, z: tz, turn: turn - Math.PI / 2 });
          else (rnd() < 0.24 ? piece.golden : piece.trees).push([tx, tz]);
        }
      }
      stretches.push(piece);
    }
  };
  for (const plot of [...plots, ...cells.filter(isOpen)]) {
    const { x0, x1, z0, z1 } = built(plot), houses = !isOpen(plot), wide = x1 - x0, tall = z1 - z0;
    const dz = Math.min(DEEP, plot.n && plot.s ? tall / 2 : tall), dx = Math.min(DEEP, plot.w && plot.e ? wide / 2 : wide);
    if (wide < 0.3 || tall < 0.3) continue;
    if (plot.n) line([x1, z0], [x0, z0], Math.PI, plot.n, dz, houses);
    if (plot.s) line([x0, z1], [x1, z1], 0, plot.s, dz, houses);
    const top = z0 + (plot.n && houses ? dz : 0), foot = z1 - (plot.s && houses ? dz : 0);
    if (foot - top < 6) continue;
    if (plot.w) line([x0, top], [x0, foot], -Math.PI / 2, plot.w, dx, houses);
    if (plot.e) line([x1, foot], [x1, top], Math.PI / 2, plot.e, dx, houses);
  }
}

// Bus stops along the wide roads take the place of a cabinet, a bin or a planter. Chosen afterwards, so nothing else moves
{
  const stops: XZ[] = [];
  for (const { extras } of stretches) for (const extra of extras) {
    const { x, z, turn, what } = extra, across = Math.abs(Math.cos(turn)) > 0.5;
    const wide = (across ? ACROSS : DOWN).some(({ at, half }) => half >= 5 && Math.abs(Math.abs((across ? z : x) - at) - half) < PAVEMENT);
    if (!wide || what === "bench" || what === "kiosk" || stops.some(([a, b]) => Math.hypot(a - x, b - z) < 90)) continue;
    extra.what = "stop";
    stops.push([x, z]);
  }
}

/** Plain houses inside the blocks, seen only over the roofs and from high up. */
export const yards: { plot: Rect; houses: { x: number; z: number; width: number; depth: number; floors: number; tone: number }[] }[] = plots.map((plot, i) => {
  const rnd = random(4000 + i), { x0, x1, z0, z1 } = built(plot), houses = [];
  const [a, b, c, d] = [x0 + (plot.w ? 12 : 2), x1 - (plot.e ? 12 : 2), z0 + (plot.n ? 12 : 2), z1 - (plot.s ? 12 : 2)];
  const nx = Math.floor((b - a) / 14), nz = Math.floor((d - c) / 14);
  for (let j = 0; j < nz; j++) for (let k = 0; k < nx; k++) if (rnd() < 0.8) houses.push({ x: a + ((k + 0.5) * (b - a)) / nx, z: c + ((j + 0.5) * (d - c)) / nz, width: 9 + rnd() * 3.4, depth: 9 + rnd() * 3.4, floors: rnd() < 0.05 ? 7 + Math.floor(rnd() * 5) : 2 + Math.floor(rnd() * 3.4), tone: Math.floor(rnd() * 7) });
  return { plot, houses };
}).filter(({ houses }) => houses.length);

/** Planted strips in the middle of the boulevards. They open at every crossing. */
export const medians: Rect[] = [];
{
  const strips = (road: Road, crosses: Road[], along: boolean) => {
    const stops = crosses.filter((other) => crossings.some(({ down, across }) => (along ? across === road && down === other : down === road && across === other))).sort((a, b) => a.at - b.at);
    for (let i = 0; i + 1 < stops.length; i++) {
      // Further back from the roundabout
      const room = (other: Road) => ((along ? atRound(other, road) : atRound(road, other)) ? 24 : other.half + 9);
      const from = stops[i].at + room(stops[i]), to = stops[i + 1].at - room(stops[i + 1]);
      if (to - from > 12) medians.push(along ? rect(from, to, road.at - 0.8, road.at + 0.8) : rect(road.at - 0.8, road.at + 0.8, from, to));
    }
  };
  for (const road of ACROSS) if (road.half >= 6) strips(road, DOWN, true);
  for (const road of DOWN) if (road.half >= 6) strips(road, ACROSS, false);
}
export const MEDIAN_TOP = 0.16;
/** What grows and shines on those strips. */
export const strip = { palms: [] as XZ[], oranges: [] as XZ[], lamps: [] as { x: number; z: number; turn: number }[] };
for (const { x0, x1, z0, z1 } of medians) {
  const along = x1 - x0 > z1 - z0, long = along ? x1 - x0 : z1 - z0, n = Math.max(1, Math.round(long / 24)), step = long / n;
  const spot = (t: number): XZ => (along ? [x0 + t, (z0 + z1) / 2] : [(x0 + x1) / 2, z0 + t]);
  for (let i = 0; i < n; i++) {
    const [x, z] = spot((i + 0.5) * step);
    strip.lamps.push({ x, z, turn: along ? Math.PI / 2 : 0 });
    strip.palms.push(spot((i + 0.12) * step));
    strip.oranges.push(spot((i + 0.3) * step), spot((i + 0.74) * step));
  }
}

const roadRect = (road: Road, down: boolean) => (down ? rect(road.at - road.half, road.at + road.half, road.from, road.to) : rect(road.from, road.to, road.at - road.half, road.at + road.half));
export const roads: Rect[] = [...DOWN.map((road) => roadRect(road, true)), ...ACROSS.map((road) => roadRect(road, false))];
/** The end of the main street, which narrows into Lotf Ali Khan Street. */
export const MOUTH: XZ[] = [[-1.1, 58.3], [11.9, 54.4], [9.4, 64], [1.4, 64]];
/** The circle, as a polygon. */
export const circle = (r: number, n = 40): XZ[] => Array.from({ length: n }, (_, i): XZ => [ROUND.x + r * Math.cos((i / n) * Math.PI * 2), ROUND.z + r * Math.sin((i / n) * Math.PI * 2)]);
export const onPlanRoad = (x: number, z: number) => Math.hypot(x - ROUND.x, z - ROUND.z) < ROUND.r || roads.some((road) => inside(road, x, z)) || (x > 0 && x < 10.5 && z > 56 && z < 64);
/** Zebra crossings: middle, and whether the road below runs along x. */
export const zebras = crossings.flatMap(({ down, across }) => {
  const list: { x: number; z: number; alongX: boolean; half: number }[] = [];
  for (const s of [-1, 1]) {
    const wide = atRound(down, across), x = down.at + s * (wide ? 18.2 : down.half + 2.4), z = across.at + s * (wide ? 18.2 : across.half + 2.4);
    if (x > across.from && x < across.to) list.push({ x, z: across.at, alongX: true, half: across.half });
    if (z > down.from && z < down.to) list.push({ x: down.at, z, alongX: false, half: down.half });
  }
  return list;
});
/** Edges of the roads where a kerb runs: both ends, with the road on the left of the way from the first to the second. */
export const kerbs: [XZ, XZ][] = [];
{
  const sides = (road: Road, others: Road[], down: boolean) => {
    for (const s of [-1, 1]) {
      const edge = road.at + s * road.half;
      // Openings where another road leaves on this side
      const gaps = others.filter(({ at, half, from, to }) => at + half > road.from && at - half < road.to && (s < 0 ? from < edge - 1 && to > edge - 1 : to > edge + 1 && from < edge + 1)).map((other) => { const { at, half } = other, open = (down ? atRound(road, other) : atRound(other, road)) ? Math.sqrt(ROUND.r ** 2 - road.half ** 2) : half; return [at - open, at + open]; }).sort((a, b) => a[0] - b[0]);
      let from = road.from;
      const push = (to: number) => { if (to - from > 1) { const [p, q]: XZ[] = down ? [[edge, from], [edge, to]] : [[from, edge], [to, edge]]; kerbs.push(s > 0 === down ? [q, p] : [p, q]); } };
      for (const [a, b] of gaps) { push(a); from = Math.max(from, b); }
      push(road.to);
    }
  };
  // Those of the old streets are laid by `district.ts`
  for (const road of DOWN) sides(road, ACROSS, true);
  for (const road of ACROSS) sides(road, DOWN, false);
  // Round Falakeh Gaz, between the four streets, and round its island
  const point = (r: number, a: number): XZ => [ROUND.x + r * Math.cos(a), ROUND.z + r * Math.sin(a)], p = Math.asin(6 / ROUND.r), q = Math.asin(4 / ROUND.r);
  for (let k = 0; k < 4; k++) {
    const from = (k * Math.PI) / 2 + (k % 2 ? q : p), to = ((k + 1) * Math.PI) / 2 - (k % 2 ? p : q);
    for (let i = 0; i < 6; i++) kerbs.push([point(ROUND.r, from + ((to - from) * i) / 6), point(ROUND.r, from + ((to - from) * (i + 1)) / 6)]);
  }
  for (let i = 0; i < 24; i++) kerbs.push([point(ROUND.island, (-i * Math.PI) / 12), point(ROUND.island, (-(i + 1) * Math.PI) / 12)]);
}

/** Low walls along the river, open at the bridges. */
export const parapets: Rect[] = [RIVER.z0, RIVER.z1].flatMap((z) => {
  const list: Rect[] = [];
  let from = LIMIT.west;
  for (const { at, half } of [...RIVER.bridges, { at: LIMIT.east, half: 0 }]) { list.push(rect(from, at - half, z - 0.2, z + 0.2)); from = at + half; }
  return list;
}).concat(RIVER.bridges.flatMap(({ at, half }) => [-1, 1].map((s) => rect(at + s * half - 0.2 + s * 0.2, at + s * half + 0.2 + s * 0.2, RIVER.z0, RIVER.z1))))
  // The end of the quay
  .concat(rect(LIMIT.east - 0.4, LIMIT.east, RIVER.z0 - PAVEMENT, RIVER.z0));

/** The rocks on both sides of the road to the Quran Gate, and where it ends. */
export const rocks: Rect[] = [rect(GORGE.x0, PASS.x0, GORGE.z0, GORGE.z1), rect(PASS.x1, GORGE.x1, GORGE.z0, GORGE.z1), rect(PASS.x0, PASS.x1, GORGE.z0, -397)];
/** The back of the bazaar along Lotf Ali Khan Street. */
export const BACK = rect(12.6, 13, 55.6, 118);
/** Room taken by the things on the pavement: along the street, across it, and the height of a seat. */
export const EXTRA_SIZE: Record<Extra, [width: number, depth: number, top?: number]> = { bench: [1.7, 0.5, 0.45], planter: [1.3, 0.6, 0.5], bin: [0.5, 0.5], cabinet: [0.85, 0.42], kiosk: [1.9, 1], stop: [3.3, 1.15], bikes: [1.5, 1.5] };
export const planBlocks: Block[] = [
  ...stretches.flatMap(({ extras }) => extras.map(({ x, z, turn, what }): Block => { const [width, depth, top] = EXTRA_SIZE[what]; return { x, z, turn, width, depth, ...(top && { top }) }; })),
  ...solid.map((plot) => asBlock(plot)), asBlock(BACK),
  ...parapets.map((wall) => asBlock(wall)), ...medians.map((strip) => asBlock(strip, MEDIAN_TOP)),
  ...rocks.map((rock) => asBlock(rock)),
  ...stretches.flatMap(({ trees, golden, lamps }) => [...[...trees, ...golden].map(([x, z]) => ({ x, z, radius: 0.2 })), ...lamps.map(({ x, z }) => ({ x, z, radius: 0.13 }))]),
  ...strip.palms.map(([x, z]) => ({ x, z, radius: 0.26 })), ...[...strip.oranges, ...strip.lamps.map(({ x, z }): XZ => [x, z])].map(([x, z]) => ({ x, z, radius: 0.18 })),
];
/** Outline of a house from the middle of its front. */
export const footprint = (x: number, z: number, turn: number, width: number, depth: number): XZ[] => [[-0.5, 0], [0.5, 0], [0.5, -1], [-0.5, -1]].map(([a, b]) => [x + Math.cos(turn) * a * width + Math.sin(turn) * b * depth, z - Math.sin(turn) * a * width + Math.cos(turn) * b * depth]);
export const planMap: City["map"] = [
  // Beside the tower of the Arg, and where the main street narrows
  { kind: "paved", points: [[-48, -85], [-40, -85], [-40, -76], [-48, -76]] }, { kind: "paved", points: [[-3, 53], [12.8, 53], [12.8, 62.2], [-3, 62.2]] },
  ...paved.map((plot) => ({ kind: "paved" as const, points: corners(plot) })), ...solid.map((plot) => ({ kind: "building" as const, points: corners(plot) })), ...rocks.map((rock) => ({ kind: "building" as const, points: corners(rock) })),
  ...yards.flatMap(({ houses }) => houses.map(({ x, z, width, depth }) => ({ kind: "house" as const, points: footprint(x, z + depth / 2, 0, width, depth) }))),
  ...stretches.flatMap(({ lots }) => lots.map(({ x, z, turn, width, depth, kind }) => ({ kind: kind === "school" || kind === "mosque" ? "landmark" as const : "house" as const, points: footprint(x, z, turn, width, depth) }))),
  { kind: "water", points: corners(RIVER) },
];
export const planRoadMap: City["map"] = [
  ...roads.map((road) => ({ kind: "road" as const, points: corners(road) })), { kind: "road", points: MOUTH }, { kind: "road", points: circle(ROUND.r) },
  ...medians.map((strip) => ({ kind: "park" as const, points: corners(strip) })),
];

/** The neighbourhoods by name, about where they lie in the real city: middle and radius. */
export const quarters: NonNullable<City["quarters"]> = [
  { name: "Maaliabad", persian: "معالی‌آباد", x: -860, z: -30, radius: 105 }, { name: "Farhangshahr", persian: "فرهنگ‌شهر", x: -1010, z: 60, radius: 110 }, { name: "Qasrodasht", persian: "قصردشت", x: -690, z: -50, radius: 95 },
  { name: "Pasdaran", persian: "پاسداران", x: -800, z: 255, radius: 90 }, { name: "Podonak", persian: "پودنک", x: -1050, z: 320, radius: 110 }, { name: "Derak", persian: "دراک", x: -610, z: 350, radius: 110 },
  { name: "Afif Abad", persian: "عفیف‌آباد", x: -480, z: -40, radius: 100 }, { name: "Mollasadra", persian: "ملاصدرا", x: -290, z: 40, radius: 85 }, { name: "Eram", persian: "ارم", x: -360, z: -160, radius: 80 }, { name: "Zargari", persian: "زرگری", x: -400, z: 220, radius: 95 },
  { name: "Golestan", persian: "گلستان", x: -110, z: -300, radius: 90 }, { name: "Haft Tanan", persian: "هفت‌تنان", x: 160, z: -165, radius: 80 }, { name: "Delgosha", persian: "دلگشا", x: 320, z: 90, radius: 100 }, { name: "Saadi", persian: "سعدی", x: 440, z: -60, radius: 85 },
  { name: "Sang-e Siah", persian: "سنگ سیاه", x: -155, z: 270, radius: 75 }, { name: "Lab-e Ab", persian: "لب آب", x: 80, z: 235, radius: 75 }, { name: "Abivardi", persian: "ابیوردی", x: 300, z: 290, radius: 90 }, { name: "Kazerun Gate", persian: "دروازه کازرون", x: -200, z: 390, radius: 90 }, { name: "Modarres", persian: "مدرس", x: 130, z: 400, radius: 95 },
];
