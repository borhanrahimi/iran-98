import * as T from "three";
import { createFacades, TILE, type PartName } from "../../environment/facade";
import { merge, random } from "../../environment/kit";
import { soil } from "./geography";
import { fields, houses, type House } from "./growth";
import { boardsFrom, OUTER, shopBoard } from "./signs";

// Every house beyond the hand-made streets. A district offers a few kinds of building, and a number drawn for each plot
// settles kind, height, stone and what stands on the roof. Obstacles and the map use the same plots from growth.ts.

type Rows = (floor: number, bay: number, bays: number) => PartName;
interface Kind {
  /** Where it is built and how often: the share within its district. */
  floors: [number, number]; walls: number[]; front: Rows; rear?: PartName;
  /** Colour of posts and roof edge, when they differ from the wall. */
  trim?: number;
  /** Share of windows lit at night. */
  home: number;
}
const TRAVERTINE = [0xe9dcc3, 0xe2d2b4, 0xf0e6d3, 0xd8c6a6], BRICK = [0xcfa684, 0xc2967a, 0xd9b694, 0xc9a28a], PLASTER = [0xe3cda6, 0xd9bd90, 0xead8b8, 0xcfae80], STONE = [0xdcd0bb, 0xcfc2aa, 0xe6ddcb, 0xc7bba6];
/** Ground floor of a house: garage, door, then windows. */
const ground = (bay: number, bays: number, upper: PartName = "window"): PartName => (bay === 0 ? "garage" : bay === 1 ? "entry" : bay === bays - 1 && bays > 4 ? "garage" : upper);
export const KINDS = {
  /** Mid-rise of cream travertine with glass balconies, as along Maali Abad. */
  terraces: { floors: [4, 7], walls: TRAVERTINE, front: (f, b, n) => (f ? (b % 2 ? "terrace" : "window") : b === 0 ? "ramp" : ground(b, n)), home: 0.5 },
  /** Shops below, flats with iron balconies above. */
  arcade: { floors: [3, 6], walls: TRAVERTINE, front: (f, b, n) => (f ? (b === n >> 1 || b === 0 ? "balcony" : "window") : "shop"), home: 0.5 },
  offices: { floors: [4, 8], walls: [0xcfd2cf, 0xb9b3a8, 0xe5ded0], front: (f) => (f ? "ribbon" : "shop"), rear: "ribbon", trim: 0x53585b, home: 0.22 },
  /** Dark frames and full terraces over a cafe. */
  glasshouse: { floors: [5, 8], walls: [0xf0e9dc, 0xdccbb0], front: (f, b, n) => (f ? (b === 0 || b === n - 1 ? "ribbon" : "terrace") : "shop"), trim: 0x4a4f52, home: 0.5 },
  brickflats: { floors: [2, 4], walls: BRICK, front: (f, b, n) => (f ? (b % 3 === 1 ? "balcony" : "window") : ground(b, n)), trim: 0xe0cfae, home: 0.5 },
  stoneflats: { floors: [2, 5], walls: STONE, front: (f, b, n) => (f ? (b === n - 1 ? "terrace" : "window") : ground(b, n)), home: 0.5 },
  hillside: { floors: [1, 3], walls: [...BRICK, ...PLASTER], front: (f, b) => (f ? (b % 2 ? "balcony" : "small") : b === 0 ? "metalDoor" : "small"), rear: "small", home: 0.55 },
  /** Small brick house with a painted sheet-metal door. */
  terraced: { floors: [1, 3], walls: [...BRICK, 0xd9c7a4], front: (f, b) => (f ? "window" : b === 0 ? "metalDoor" : "small"), rear: "small", home: 0.55 },
  /** A grocer or a mechanic under two flats. */
  corner: { floors: [2, 3], walls: [...BRICK, ...STONE], front: (f, b) => (f ? (b % 2 ? "window" : "balcony") : "shop"), home: 0.5 },
  /** Blank wall towards the lane, a carved door, rooms round a court with a tree. */
  courtyard: { floors: [1, 1], walls: PLASTER, front: (_, b, n) => (b === n >> 1 ? "oldDoor" : "niche"), rear: "blank", home: 0 },
  /** Two old floors with coloured panes above. */
  orosi: { floors: [2, 2], walls: [0xd8b483, 0xcfa06d, 0xe3cda6], front: (f, b, n) => (f ? "orosi" : b === n >> 1 ? "oldDoor" : "niche"), rear: "small", trim: 0xb98a58, home: 0.4 },
  bazaar: { floors: [1, 2], walls: [0xd0a673, 0xc4935f], front: (f) => (f ? "orosi" : "bazaarShop"), rear: "blank", trim: 0xb07f4e, home: 0.3 },
  /** House behind a garden wall and an iron gate. */
  villa: { floors: [2, 2], walls: [...STONE, 0xf1e9da], front: (f, b) => (f ? (b % 2 ? "terrace" : "window") : "window"), home: 0.45 },
  workshop: { floors: [1, 1], walls: [0xc4b69d, 0xb5a78f], front: (_, b, n) => (b === n - 1 ? "small" : "garage"), rear: "blank", home: 0.1 },
  /** Bare floors of concrete, still being built. */
  skeleton: { floors: [3, 5], walls: [0xa8a49b], front: () => "blank", home: 0 },
} satisfies Record<string, Kind>;
type KindName = keyof typeof KINDS;

export const choose = ({ kind, main, x, z, width, depth }: House, r: number): KindName => {
  const from = (list: KindName[]) => list[Math.floor(r * 0.999 * list.length)];
  if (kind === "worker" && x > 320 && z > 520) return "workshop";
  if (kind !== "old" && kind !== "garden" && kind !== "village" && (r * 977) % 1 < 0.018) return "skeleton";
  if (kind === "old") return main ? "bazaar" : from(["courtyard", "courtyard", "orosi"]);
  if (kind === "garden" || kind === "village") return width > 11 && depth > 9 ? "villa" : "hillside";
  if (kind === "leafy") return main ? from(["arcade", "stoneflats", "arcade"]) : from(["villa", "stoneflats", "brickflats"]);
  if (kind === "hill") return main ? "corner" : from(["hillside", "terraced", "brickflats"]);
  if (kind === "worker") return main ? "corner" : from(["terraced", "terraced", "brickflats", "stoneflats"]);
  return main ? from(["arcade", "glasshouse", "offices", "arcade"]) : from(["terraces", "stoneflats", "terraces", "brickflats"]);
};
const GREENS = [0x66803a, 0x55702f, 0x7b8f45, 0x4e6a33], CYPRESS = 0x3f5a2c, DOORS = [0x3f6f7a, 0x7a3f35, 0x4c6a45, 0x6b6f72, 0x35507a];
/** Boards come in sheets of 32 names. Far more shops than names: the same sheet returns only in distant parts of the city. */
const SHEET = 32, SHEETS = 8, SQUARE = 128;

export function buildFrontages(parent: T.Object3D) {
  const root = new T.Object3D(), kit = createFacades(), signs = new Map<string, { sheet: number; boards: T.BufferGeometry[] }>();
  root.name = "Houses";
  root.userData.whole = true;
  parent.add(root);
  houses.forEach((house, number) => {
    const rnd = random(713 + number * 31), name = choose(house, rnd()), kind: Kind = KINDS[name], { x, z, width: wide, depth: deep, turn, front: ahead } = house;
    const pick = <I>(list: I[]) => list[Math.floor(rnd() * list.length)], y = soil(x, z), wall = pick(kind.walls), trim = kind.trim ?? wall, cos = Math.cos(turn), sin = Math.sin(turn);
    /** From the middle of the plot: along the front, up, and towards the street. */
    const on = (u: number, v: number): [number, number] => [x + cos * u * ahead + sin * v * ahead, z - sin * u * ahead + cos * v * ahead], facing = turn + (ahead < 0 ? Math.PI : 0);
    const put = (part: PartName, u: number, up: number, v: number, scale: [number, number, number] | number = 1, color = wall, spin = 0, mood: [number, number] = [rnd() < kind.home ? 1 : 0, rnd()]) => { const [px, pz] = on(u, v); kit.part(part, px, y + up, pz, facing + spin, typeof scale === "number" ? [scale, scale, scale] : scale, color, mood); };
    /** One building on part of the plot: its middle `v0` towards the street, its size and its fronts. */
    const raise = (w: number, d: number, v0: number, floors: number, front: Rows, rear: PartName | undefined, roof = true) => {
      const high = floors * TILE.height, bays = Math.max(2, Math.round(w / TILE.width)), sx = (w - 0.5) / bays / TILE.width, [cx, cz] = on(0, v0);
      kit.core(cx, y, cz, facing, [w - 0.04, high, d - 2 * TILE.deep], wall, [bays, TILE.height, number % 997, rear === "blank" ? 0 : Math.max(0.02, kind.home)]);
      for (const s of [-1, 1]) {
        for (const e of [-1, 1]) put("block", e * (w / 2 - 0.15), -1.5, v0 + s * (d / 2 - 0.19), [0.3, high + 1.5, 0.38], trim);
        put("concrete", 0, -1.5, v0 + s * (d / 2 - 0.18), [w, 1.52, 0.36]);
        for (let f = 0; f < floors; f++) for (let b = 0; b < bays; b++) {
          const part = s > 0 ? front(f, b, bays) : rear ?? "window", u = (b + 0.5) * ((w - 0.5) / bays) - (w - 0.5) / 2;
          put(part, u, f * TILE.height, v0 + s * d / 2, [sx, 1, 1], part === "metalDoor" ? DOORS[number % DOORS.length] : wall, s > 0 ? 0 : Math.PI);
          if ((part === "window" || part === "small") && rnd() < 0.16) put("unit", u, f * TILE.height, v0 + s * d / 2, 1, wall, s > 0 ? 0 : Math.PI);
          if (part === "shop" && s > 0) {
            if (rnd() < 0.4) put("awning", u, 0, v0 + d / 2, [sx, 1, 1], pick([0xa5382c, 0x2f6b4a, 0x2f5a86, 0xc58a2c, 0x6d3558]));
            const key = `${Math.floor(x / SQUARE)}/${Math.floor(z / SQUARE)}`, set = signs.get(key) ?? { sheet: signs.size % SHEETS, boards: [] };
            signs.set(key, set);
            const [px, pz] = on(u, v0 + d / 2 + 0.05), board = shopBoard(OUTER + set.sheet * SHEET + (set.boards.length * 5) % SHEET, 2.72 * sx, 0, 0, 0);
            set.boards.push(board.rotateY(facing).translate(px, y + 2.71, pz));
          }
        }
        // A thin course of stone between the floors
        for (let f = 1; f <= floors; f++) if (f === floors || floors > 2 && f === 1) put("slab", 0, f * TILE.height - 0.1, v0 + s * (d / 2 - 0.08), [w + 0.1, 0.16, 0.36]);
      }
      if (!roof) return;
      put("slab", 0, high - 0.02, v0, [w - 0.1, 0.12, d - 0.1]);
      put("rim", 0, high, v0, [w, 0.85, d], trim);
      const spot = () => [(rnd() - 0.5) * (w - 3), v0 + (rnd() - 0.5) * (d - 3)] as const;
      if (floors > 1 && w > 7 && d > 6) put("hut", -w / 2 + 2.2, high, v0 - d / 2 + 2.1, 1, wall);
      for (const [part, chance] of [["cooler", 0.85], ["cooler", 0.4], ["tank", 0.6], ["dish", 0.55], ["dish", 0.25]] as [PartName, number][]) if (rnd() < chance) { const [u, v] = spot(); put(part, u, high + 0.08, v, 1, wall, rnd() * 6); }
    };
    const levels = kind.floors[0] + Math.floor(rnd() * (kind.floors[1] - kind.floors[0] + 1));
    /** Walls round the whole plot with something in the middle of the front, and `open` ground behind. */
    const enclose = (high: number, front: Rows) => {
      const n = Math.max(2, Math.round(wide / TILE.width)), sx = (wide - 0.4) / n / TILE.width;
      for (let b = 0; b < n; b++) put(front(0, b, n), (b + 0.5) * ((wide - 0.4) / n) - (wide - 0.4) / 2, 0, deep / 2, [sx, high / TILE.height, 1], wall);
      put("block", 0, -1.5, -deep / 2 + 0.17, [wide, high + 1.5, 0.34], wall);
      for (const e of [-1, 1]) put("block", e * (wide / 2 - 0.17), -1.5, 0, [0.34, high + 1.5, deep], wall);
      put("concrete", 0, -1.5, deep / 2 - 0.18, [wide, 1.51, 0.34]);
    };
    if (name === "villa") {
      const back = Math.max(6, deep * 0.55), w = wide - 1.6;
      enclose(2.7, (_, b, n) => (b === n >> 1 ? "gate" : "blank"));
      // The backs of the wall tiles are open; the wall itself stands behind them on both sides of the gate
      const n = Math.max(2, Math.round(wide / TILE.width)), each = (wide - 0.4) / n, gate = n >> 1;
      for (const [a, b] of [[0, gate], [gate + 1, n]]) if (b > a) put("block", ((a + b) / 2) * each - (wide - 0.4) / 2, -1.5, deep / 2 - 0.2, [(b - a) * each, 4.2, 0.36], wall);
      raise(w, back - 0.6, -deep / 2 + back / 2 + 0.4, Math.min(levels, 2), kind.front, kind.rear);
      for (const e of [-1, 1]) put("tree", e * (wide / 2 - 1.8), 0, deep / 2 - 1.9, 1.05 + rnd() * 0.5, pick(GREENS), rnd() * 6);
      if (rnd() < 0.6) put("cypress", (rnd() - 0.5) * 3, 0, deep / 2 - 2.6, 0.8 + rnd() * 0.4, CYPRESS);
    } else if (name === "courtyard" && deep > 7 && wide > 7) {
      // Rooms on two sides of an open court
      const [cx, cz] = on(0, deep / 2 - 0.35 - deep * 0.16), [bx, bz] = on(0, -deep / 2 + deep * 0.17 + 0.1), high = 3.4;
      enclose(high, kind.front);
      kit.core(cx, y, cz, facing, [wide - 0.4, high, deep * 0.32], wall, [3, TILE.height, 0, 0]);
      kit.core(bx, y, bz, facing, [wide - 0.4, high - 0.02, deep * 0.34], wall, [Math.max(2, Math.round(wide / 3.2)), TILE.height, number % 997, 0.5]);
      put("rim", 0, high, deep / 2 - 0.35 - deep * 0.16, [wide, 0.5, deep * 0.32 + 0.6], wall);
      put("rim", 0, high, -deep / 2 + deep * 0.17, [wide, 0.5, deep * 0.34], wall);
      put("tree", 0, 0, -0.3, 0.95 + rnd() * 0.4, pick(GREENS), rnd() * 6);
      if (rnd() < 0.7) put("cooler", wide / 4, high, -deep / 2 + deep * 0.17, 1, wall);
    } else if (name === "workshop") {
      raise(wide, deep, 0, 1, kind.front, kind.rear, false);
      put("gable", 0, TILE.height, 0, [wide + 0.3, 1.5, deep + 0.3], wall);
    } else if (name === "skeleton") {
      const nu = Math.max(2, Math.round(wide / 4)), nv = Math.max(2, Math.round(deep / 4));
      for (let f = 0; f <= levels; f++) put("concrete", 0, f * TILE.height - 0.2, 0, [wide, 0.24, deep]);
      for (let i = 0; i <= nu; i++) for (let k = 0; k <= nv; k++) if (!i || !k || i === nu || k === nv) put("concrete", (i / nu - 0.5) * (wide - 0.6), -1.5, (k / nv - 0.5) * (deep - 0.6), [0.38, levels * TILE.height + 1.5 + (rnd() < 0.4 ? 0.9 : 0), 0.38]);
      if (levels > 3) put("crane", wide / 2 - 1.4, 0, 0, 1, wall, rnd() * 6);
      // The lower floors already have some of their brick
      for (let f = 0; f < levels - 1; f++) if (rnd() < 0.6) put("block", 0, f * TILE.height, -deep / 2 + 0.4, [wide - 1, 2.9, 0.2], 0xb8693f);
    } else raise(wide, deep, 0, levels, kind.front, kind.rear);
  });

  for (const { kind, x, z, width, depth, turn } of fields) if (kind === "orchard") {
    const rnd = random(Math.round(x * 7 + z));
    for (let u = 3; u < width - 2; u += 6.5) for (let v = 3; v < depth - 2; v += 6.5) {
      const a = u - width / 2 + rnd() * 1.4, b = v - depth / 2 + rnd() * 1.4, px = x + a * Math.cos(turn) + b * Math.sin(turn), pz = z - a * Math.sin(turn) + b * Math.cos(turn), s = 0.85 + rnd() * 0.6;
      kit.part("tree", px, soil(px, pz), pz, rnd() * 6, [s, s * (0.9 + rnd() * 0.3), s], GREENS[Math.floor(rnd() * GREENS.length)]);
    }
  }
  const sheets = Array.from({ length: SHEETS }, () => undefined as T.Material | undefined);
  for (const [key, { sheet, boards }] of signs) {
    const mesh = new T.Mesh(merge(boards), (sheets[sheet] ??= boardsFrom(OUTER + sheet * SHEET, SHEET)));
    mesh.name = "Shop signs";
    const [i, k] = key.split("/").map(Number);
    kit.add((i + 0.5) * SQUARE, (k + 0.5) * SQUARE, 120, mesh);
  }
  return kit.build(root);
}
