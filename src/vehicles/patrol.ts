import * as T from "three";
import { materialSet, type Surface as Finish } from "./classics";
import { GARAGE } from "./garage";
import { merge, tint } from "../environment/kit";
import type { Point } from "../environment/lowpoly";
import { bead, cushion, facing, letters, moulding, opening, panel, raised, rounded, spread, turned, type Surface } from "./smooth";

const { lerp, clamp, smoothstep } = T.MathUtils;
const SPEC = GARAGE.patrol, NOSE = 2.1, TAIL = -2.27, SILL = 0.47, BELT = 1.13, ROOF = 1.72;
/** Wheel arches are wide with nearly straight legs: half their width, their height above the hub, and how square they are. */
const ARCH = 0.475, TALL = 0.455, SQUARE = 2.7;
/** Rounding of the corners, of the edge round the bonnet, of the eaves and of the cabin's pillars. */
const CORNER = 0.065, ROLL = 0.05, EAVE = 0.085, PILLAR = 0.1;
/** Where the paint changes to silver. */
const WAIST = 0.9;

/**
 * Every material of the car. `game` is the name the game knows a surface by, see `door.ts` and `vehicle.ts`; the rest describes it in the GLB.
 * Only `Paint` and `Badge` differ from car to car.
 */
export const TONES = {
  Paint: { game: "Pearl", color: 0x1b2a4e, rough: 0.32, metal: 0.15 }, LowerBody: { game: "Pearl", color: 0xa9adb0, rough: 0.42, metal: 0.2 },
  Chrome: { game: "Alloy", color: 0xb9bec5, rough: 0.24, metal: 0.55 }, WheelSilver: { game: "Alloy", color: 0xb0b5bc, rough: 0.34, metal: 0.5 }, MirrorGlass: { game: "Alloy", color: 0x59636f, rough: 0.1, metal: 0.6 },
  BlackTrim: { game: "Graphite", color: 0x2c2d32, rough: 0.72, metal: 0 }, Underbody: { game: "Graphite", color: 0x141416, rough: 0.92, metal: 0 }, Seam: { game: "Seam", color: 0x191a1e, rough: 0.9, metal: 0 },
  Rubber: { game: "Rubber", color: 0x44423e, rough: 0.92, metal: 0 }, RubberGroove: { game: "Rubber", color: 0x1e1e20, rough: 0.95, metal: 0 },
  Glass: { game: "Smoke", color: 0x465260, rough: 0.12, metal: 0 }, Headlight: { game: "Lens", color: 0xdde6ea, rough: 0.12, metal: 0 }, BrakeLight: { game: "Tail", color: 0xb81c18, rough: 0.3, metal: 0 },
  Indicator: { game: "Amber", color: 0xf5851f, rough: 0.35, metal: 0 }, ClearLens: { game: "Roof", color: 0xdadfe2, rough: 0.2, metal: 0 }, Lettering: { game: "Roof", color: 0xd6d6d0, rough: 0.7, metal: 0 }, Badge: { game: "Graphite", color: 0xe6e8ea, rough: 0.4, metal: 0 },
  // The cabin. Whatever swings with a door needs a surface that `door.ts` cuts, so the door cards count as trim
  Seats: { game: "Upholstery", color: 0x837e7f, rough: 0.98, metal: 0 }, SeatTrim: { game: "Upholstery", color: 0x4b4a4f, rough: 0.85, metal: 0 }, Dashboard: { game: "Upholstery", color: 0x3a3b40, rough: 0.82, metal: 0 }, DashDark: { game: "Upholstery", color: 0x17181b, rough: 0.7, metal: 0 },
  Dials: { game: "Upholstery", color: 0xe9e6dc, rough: 0.6, metal: 0 }, Needles: { game: "Upholstery", color: 0xe2502a, rough: 0.5, metal: 0 }, Cold: { game: "Upholstery", color: 0x2f62b8, rough: 0.5, metal: 0 }, Carpet: { game: "Upholstery", color: 0x232326, rough: 0.98, metal: 0 }, Headliner: { game: "Upholstery", color: 0x8d857c, rough: 0.98, metal: 0 },
  CabinWalls: { game: "Cabin", color: 0x3b3a3e, rough: 0.95, metal: 0 }, DoorCard: { game: "Graphite", color: 0x6a6566, rough: 0.95, metal: 0 }, PaintInside: { game: "Graphite", color: 0x1b2a4e, rough: 0.4, metal: 0.1 }, Steering: { game: "Steering", color: 0x2b2c30, rough: 0.7, metal: 0 },
} satisfies Record<string, { game: Finish | "Steering"; color: number; rough: number; metal: number }>;
export type Tone = keyof typeof TONES;
/** The colours it is offered in. The lower half stays silver. */
export const PATROL_PAINTS = { navy: 0x1b2a4e, white: 0xefeeea, green: 0x1d4030 } as const;
/** Where the number plates sit, on the bumpers. */
export const PATROL_PLATES: Record<"front" | "back", Point> = { front: [0, 0.556, 2.258], back: [0, 0.535, -2.423] };
/** Colour of a surface on a car painted `paint`. */
export const toneColor = (tone: Tone, paint: T.ColorRepresentation) => (tone === "Paint" || tone === "PaintInside" ? paint : tone === "Badge" ? badgeOn(paint) : TONES[tone].color);
/** Dark letters on pale paint. */
const badgeOn = (paint: T.ColorRepresentation) => (new T.Color(paint).getHSL({ h: 0, s: 0, l: 0 }).l < 0.4 ? TONES.Badge.color : 0x2b2d33);

type Lay = (tone: Tone, geo: T.BufferGeometry) => void;
/** Geometry of one part, by material. */
function bin() {
  const parts = new Map<Tone, T.BufferGeometry[]>();
  const lay: Lay = (tone, geo) => { if (!parts.has(tone)) parts.set(tone, []); parts.get(tone)!.push(geo.index ? geo.toNonIndexed() : geo); };
  return { parts, lay };
}
/** Plain block with soft corners, facing +Z. Cheaper than `pad`. */
const slab = (w: number, h: number, r: number, deep: number, dome = 0) => cushion(rounded(w, h, r, 2, 0.5), [[1, -0.004], [1, deep * 0.75], [0.93, deep], [0.01, deep + dome]]);
const button = (r: number, deep: number, dome = 0, steps = 3) => cushion(rounded(2 * r, 2 * r, r * 0.999, steps, 9), [[1, -0.004], [1, deep], [0.6, deep + dome * 0.7], [0.01, deep + dome]]);

/** Block with cut corners and crisp edges, facing +Z. The cheapest of the three, for the cabin. */
function chip(w: number, h: number, deep: number, cut = 0.012, slope = 0.008) {
  const geo = cushion(rounded(w, h, cut, 1, 9), [[1, 0], [1, 0]]), p = geo.getAttribute("position"), n = p.count / 2;
  for (let i = 0; i < n; i++) p.setXYZ(n + i, p.getX(i) * (1 - (2 * slope) / w), p.getY(i) * (1 - (2 * slope) / h), deep);
  const index = [...geo.index!.array];
  for (let i = 1; i + 1 < n; i++) index.push(n, n + i, n + i + 1);
  geo.setIndex(index);
  const flat = geo.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

const quarter = (r: number, d: number) => (d < r ? r - Math.sqrt(Math.max(0, r * r - (r - d) ** 2)) : 0);
const toEnd = (z: number) => Math.max(0, z > 0 ? NOSE - z : z - TAIL);

/** Nose and tail bow a little in plan. Everything mounted there bends the same way. */
function bend([x, y, z]: Point): Point {
  const bow = 0.022 * (1 - Math.min(1, (x / 0.78) ** 2));
  if (z > 1.4) return [x, y, z + ((z - 1.4) / (NOSE - 1.4)) ** 2 * bow];
  if (z < -1.6) return [x, y, z - ((z + 1.6) / (TAIL + 1.6)) ** 2 * bow];
  return [x, y, z];
}
/** Upright flanks that lean in above the waist. */
const half = (z: number, y: number) => 0.802 - 0.028 * (Math.max(0, Math.abs(z) - 1.3) / 0.8) ** 2 - quarter(CORNER, toEnd(z)) - (y > WAIST ? 0.05 * (y - WAIST) + 0.5 * (y - WAIST) ** 2 : 0.12 * (WAIST - y) ** 2);
const shoulder = (z: number) => 1.14 - (z > 0.8 ? 0.05 * ((z - 0.8) / 1.3) ** 1.5 : 0) - quarter(ROLL, toEnd(z));
const archTop = (d: number) => TALL * (1 - Math.min(1, d / ARCH) ** SQUARE) ** (1 / SQUARE);
function edge(z: number) {
  for (const axle of SPEC.axles) { const d = Math.abs(z - axle); if (d < ARCH) return Math.max(SILL, SPEC.wheelRadius + archTop(d)); }
  return SILL;
}
/** Point on an arch by angle, `grow` meters outside its edge: [z, y] from the hub. */
function onArch(a: number, grow = 0): [z: number, y: number] {
  const c = Math.cos(a), n = 2 / SQUARE;
  return [Math.sign(c) * (ARCH + grow) * Math.abs(c) ** n, (TALL + grow) * Math.sin(a) ** n];
}
/** Height and inset at `v`: up to 1 the silver part, up to 2 the paint, up to 3 the roll into the bonnet. */
function level(z: number, v: number) {
  const top = shoulder(z) - ROLL, a = (clamp(v - 2, 0, 1) * Math.PI) / 2;
  return { y: v <= 1 ? lerp(edge(z), WAIST, v) : lerp(WAIST, top, Math.min(1, v - 1)) + ROLL * Math.sin(a), inset: ROLL * (1 - Math.cos(a)), side: v <= 1 ? lerp(edge(z), WAIST, v) : lerp(WAIST, top, Math.min(1, v - 1)), turn: Math.sin(a) };
}
/** Flank of the car's left. */
const flank: Surface = (z, v) => { const { y, inset, side } = level(z, v); return bend([half(z, side) - inset, y, z]); };
const wall: Surface = (z, y) => bend([half(z, y), y, z]);
/** The bonnet is raised along its middle. */
const crown = (s: number, z: number) => 0.016 * (1 - s * s) ** 2 + (z > 0 ? 0.016 * smoothstep(0.56 - Math.abs(s), 0, 0.09) * smoothstep(z, 0.95, 1.2) * smoothstep(NOSE - z, 0.02, 0.3) : 0);
const deck: Surface = (s, z) => bend([s * (half(z, shoulder(z) - ROLL) - ROLL), shoulder(z) + crown(s, z), z]);
const end = (z: number): Surface => (s, v) => { const { y, inset, side, turn } = level(z, v); return bend([s * (half(z, side) - inset), y + crown(s, z) * turn, z]); };

/** Cabin by height: from 0 to 1 the windows, from 1 to 2 the turn into the roof. */
function rim(t: number) {
  const top = ROOF - EAVE, k = clamp(t, 0, 1), q = Math.max(0, t - 1), turn = (a: number, c: number, e: number) => (1 - q) ** 2 * a + 2 * q * (1 - q) * c + q * q * e;
  const wide = lerp(0.744, 0.672, k) + 0.008 * Math.sin(k * Math.PI), front = lerp(0.84, 0.5, k), back = lerp(-2.24, -2.08, k);
  if (t <= 1) return { y: lerp(BELT, top, t), wide, front, back };
  return { y: turn(top, ROOF, ROOF), wide: turn(wide, wide - 0.012, wide - 0.1), front: turn(front, front - 0.054, front - 0.15), back: turn(back, back + 0.026, back + 0.12) };
}
const side: Surface = (z, t) => { const { wide, y } = rim(t); return [wide, y, z]; };
const screen = (way: 1 | -1): Surface => (s, t) => {
  const { wide, y, front, back } = rim(t);
  return [s * (wide - PILLAR), y, (way > 0 ? front : back) + way * (way > 0 ? 0.04 : 0.015) * (1 - s * s) ** 2];
};
const pillar = (way: 1 | -1): Surface => (a, t) => {
  const { wide, y, front, back } = rim(t);
  return [wide - PILLAR + PILLAR * Math.cos(a), y, way > 0 ? front - PILLAR + PILLAR * Math.sin(a) : back + PILLAR - PILLAR * Math.sin(a)];
};
const line = (belt: number, roof: number) => (t: number) => lerp(belt, roof, t);
/** Upright lines along the cabin: post, long rear window, post, window, post, window, post. */
const LINES = [(t: number) => rim(t).back + PILLAR, line(-1.99, -1.93), line(-1.07, -1.07), line(-0.94, -0.94), line(-0.18, -0.18), line(-0.06, -0.06), line(0.7, 0.385), (t: number) => rim(t).front - PILLAR];
const mirrored = (p: Point, s: number): Point => [p[0] * s, p[1], p[2]];
const both = (at: Surface, s: number): Surface => (u, v) => mirrored(at(u, v), s);

/** Where the two back doors end, as a share of the body's and of the cabin's half width. */
const DOOR_LOW = 0.8, DOOR_HIGH = 0.87;

/** Curved shell in two colours, with its glass in black rubber. The back doors are parts of their own. */
function shell(lay: Lay, back: Record<"L" | "R", Lay>) {
  const on = (at: Surface, us: number[], vs: number[], out: Point, tone: Tone = "Paint", to = lay) => to(tone, panel(at, us, vs, out));
  /** Lets `opening` lay its glass, corners and rubber here. */
  const glazier = (to: Lay) => ({ lay: (name: Finish, geo: T.BufferGeometry) => to(name === "Smoke" ? "Glass" : name === "Pearl" ? "Paint" : "BlackTrim", geo) });
  const round = spread(0, Math.PI / 2, 4).map((a) => CORNER * (1 - Math.cos(a)));
  const zs = [...spread(TAIL + 0.07, NOSE - 0.07, 16), ...round.map((d) => TAIL + d), ...round.map((d) => NOSE - d)].filter((z) => SPEC.axles.every((axle) => Math.abs(z - axle) > ARCH + 0.02));
  for (const axle of SPEC.axles) for (let i = 0; i <= 14; i++) zs.push(axle + onArch((i / 14) * Math.PI)[0] * 0.9995);
  zs.sort((a, b) => a - b);
  const low = [0, 0.5, 1], high = [1, 1.5, 2, 2.25, 2.5, 2.75, 3], tall = [0, 0.5, 1], eaves = spread(1, 2, 5), across = [0, 0.25, 0.46, 0.51, 0.56, 0.72, 0.88, 1], whole = [...across.slice(1).map((s) => -s).reverse(), ...across];
  for (const s of [1, -1]) {
    on(both(flank, s), zs, low, [s, 0, 0], "LowerBody");
    on(both(flank, s), zs, high, [s, 0.2, 0]);
    on((z, v) => { const p = flank(z, 3); return [s * lerp(p[0], 0.69, v), p[1], z]; }, spread(TAIL + CORNER, 0.8, 5), [0, 1], [0, 1, 0]);
    const cabin = both(side, s), strip = (a: (t: number) => number, b: (t: number) => number): Surface => (u, t) => cabin(lerp(a(t), b(t), u), t);
    for (const i of [0, 2, 4, 6]) on(strip(LINES[i], LINES[i + 1]), [0, 1], tall, [s, 0, 0]);
    on(strip(LINES[0], LINES[7]), spread(0, 1, 4), eaves, [s, 1, 0]);
    for (const way of [1, -1] as const) on(both(pillar(way), s), spread(0, Math.PI / 2, 5), [...tall, ...eaves.slice(1)], [s, 0.3, way]);
    for (const i of [1, 3, 5]) for (const vs of [[0, 0.07], [0.93, 1]]) on(strip(LINES[i], LINES[i + 1]), [0, 1], vs, [s, 0, 0]);
    for (const [i, w] of [[1, 0.89], [3, 0.76], [5, 0.6]]) opening(glazier(lay), strip(LINES[i], LINES[i + 1]), [0, 1, 0.07, 0.93], [w, 0.46], [s, 0, 0], tall, 0.05, { chrome: false, steps: 3, piece: 0.5, plain: true });
    // Rain gutter along the roof
    const post = (t: number) => lerp(LINES[6](t), LINES[7](t), 0.75), gutter: [number, number][] = [[post(0.04), 0.04], [post(0.5), 0.5], [post(0.92), 0.92], [post(1) - 0.02, 1.04], ...spread(0.3, -1.95, 4).map((z): [number, number] => [z, 1.06])];
    lay("Paint", moulding(gutter.map(([z, t]) => cabin(z, t)), gutter.map(([z, t]) => facing(cabin, z, t, [s, 0, 0])), bead(0.02, 0.016)));
  }
  on(deck, whole, [0.78, 0.95, 1.1, 1.25, 1.5, 1.8, 1.95, ...round.map((d) => NOSE - d).reverse()], [0, 1, 0.3]);
  on(end(NOSE), whole, low, [0, 0, 1], "LowerBody");
  on(end(NOSE), whole, high, [0, 0, 1]);
  for (const vs of [[0, 0.07], [0.93, 1], eaves]) on(screen(1), spread(-1, 1, 10), vs, [0, 0.4, 1]);
  opening(glazier(lay), screen(1), [-1, 1, 0.07, 0.93], [1.28, 0.54], [0, 0.4, 1], spread(-1, 1, 10), 0.055, { chrome: false, steps: 3, piece: 0.2, plain: true });
  // The tail: corners and edges belong to the body, everything between them to the doors
  on(screen(-1), spread(-1, 1, 8), eaves, [0, 0.4, -1]);
  const sills = round.map((d) => TAIL + d), tail = raised(end(TAIL), [0, 0, -1], 0.004), glass = raised(screen(-1), [0, 0.2, -1], 0.004);
  on(end(TAIL), spread(-DOOR_LOW, DOOR_LOW, 4), [0, 0.1], [0, 0, -1], "LowerBody");
  for (const s of [1, -1]) {
    const to = back[s > 0 ? "L" : "R"], order = (a: number, b: number, n: number) => (s > 0 ? spread(a, b, n) : spread(-b, -a, n)), edges = order(DOOR_LOW, 1, 3), leaf = order(0, DOOR_LOW, 4);
    on(end(TAIL), edges, low, [0, 0, -1], "LowerBody");
    on(end(TAIL), edges, high, [0, 0, -1]);
    on(deck, edges, [...sills, TAIL + 0.09], [0, 1, -0.3]);
    on(screen(-1), order(DOOR_HIGH, 1, 1), tall, [0, 0.2, -1]);
    // A door: painted panel, its top edge and the frame round the window
    on(end(TAIL), leaf, [0.1, 0.55, 1, 1.5, 2, 2.25, 2.5, 2.75, 3], [0, 0, -1], "Paint", to);
    on(deck, leaf, [...sills, TAIL + 0.06], [0, 1, -0.3], "Paint", to);
    for (const range of [[0, 0.06], [0.82, DOOR_HIGH]]) on(screen(-1), order(range[0], range[1], 1), tall, [0, 0.2, -1], "Paint", to);
    for (const vs of [[0, 0.07], [0.93, 1]]) on(screen(-1), order(0.06, 0.82, 3), vs, [0, 0.2, -1], "Paint", to);
    const [a, b] = s > 0 ? [0.06, 0.82] : [-0.82, -0.06];
    opening(glazier(to), screen(-1), [a, b, 0.07, 0.93], [0.47, 0.47], [0, 0.2, -1], [a, (a + b) / 2, b], 0.045, { chrome: false, steps: 3, piece: 0.5, plain: true });
    // Lining, and the gap all round
    on((u, v) => { const p = end(TAIL)(u, v); return [p[0], p[1], p[2] + 0.035]; }, leaf, [0.14, 2.4], [0, 0, 1], "DoorCard", to);
    for (const v of [0.5, 0.8, 1.1, 1.4]) on((u, t) => { const p = end(TAIL)(u, v + t); return [p[0], p[1], p[2] + 0.038]; }, order(0.14, 0.66, 1), [-0.012, 0.012], [0, 0, 1], "SeatTrim", to);
    to("Seam", panel((u, v) => tail(s * DOOR_LOW + u, v), [-0.0045, 0.0045], [0.1, 1, 2, 2.5, 3], [0, 0, -1]));
    to("Seam", panel((u, v) => glass(s * DOOR_HIGH + u, v), [-0.005, 0.005], [0, 1], [0, 0.2, -1]));
    if (s > 0) { to("Seam", panel(tail, [-0.004, 0.004], [0.1, 1, 2, 2.5, 3], [0, 0, -1])); to("Seam", panel(glass, [-0.005, 0.005], [0, 1], [0, 0.2, -1])); }
  }
  // Roof, from its rim to the middle
  const loop: Point[] = [], turn = spread(0, Math.PI / 2, 5), { front, back: rear } = rim(2);
  for (const z of spread(rear + PILLAR, front - PILLAR, 4)) loop.push(side(z, 2));
  for (const a of turn.slice(1)) loop.push(pillar(1)(a, 2));
  for (const s of spread(1, -1, 10).slice(1)) loop.push(screen(1)(s, 2));
  for (const a of [...turn].reverse().slice(1)) loop.push(mirrored(pillar(1)(a, 2), -1));
  for (const z of spread(front - PILLAR, rear + PILLAR, 4).slice(1)) loop.push(mirrored(side(z, 2), -1));
  for (const a of turn.slice(1)) loop.push(mirrored(pillar(-1)(a, 2), -1));
  for (const s of spread(-1, 1, 8).slice(1)) loop.push(screen(-1)(s, 2));
  for (const a of [...turn].reverse().slice(1, -1)) loop.push(pillar(-1)(a, 2));
  loop.push(loop[0]);
  const middle = (front + rear) / 2, dome: Surface = (i, q) => { const n = Math.min(loop.length - 2, Math.floor(i)), f = i - n, a = loop[n], b = loop[n + 1]; return [lerp(a[0], b[0], f) * q, ROOF + 0.034 * (1 - q * q) ** 1.6, middle + (lerp(a[2], b[2], f) - middle) * q]; };
  on(dome, loop.map((_, i) => i), [1, 0.85, 0.6, 0.3, 0.002], [0, 1, 0]);
  // Frame, axles and the dark behind the wheels
  const box = (w: number, h: number, d: number, x: number, y: number, z: number) => lay("Underbody", new T.BoxGeometry(w, h, d).translate(x, y, z));
  box(1.1, 0.16, NOSE - TAIL - 0.3, 0, SILL + 0.08, (NOSE + TAIL) / 2);
  box(1.0, 0.36, NOSE - 0.98, 0, 0.74, (0.86 + NOSE - 0.12) / 2);
  box(1.0, 0.16, 1.2, 0, 0.6, TAIL + 0.72);
  for (const axle of SPEC.axles) {
    lay("Underbody", new T.CylinderGeometry(0.045, 0.045, 1.2, 6).rotateZ(Math.PI / 2).translate(0, SPEC.wheelRadius, axle));
    lay("Underbody", new T.SphereGeometry(0.12, 8, 6).translate(-0.2, SPEC.wheelRadius, axle));
    for (const s of [1, -1]) on((a, deep) => { const [z, y] = onArch(a); return [s * lerp(0.77, 0.5, deep), SPEC.wheelRadius + y, axle + z]; }, spread(0.02, Math.PI - 0.02, 12), [0, 1], [0, -1, 0], "Underbody");
  }
}

/** Half the width of a tyre, and where its tread begins to turn into the wall. */
const WIDE = 0.12, SHOULDER = 0.086, TURN = 0.034;
/** Outside of the tyre by the way `t` across its tread, turning over the shoulders. `lift` raises a point off it. */
function tread(t: number, a: number, lift: number): Point {
  const over = Math.max(0, Math.abs(t) - SHOULDER) / TURN, flat = Math.min(Math.abs(t), SHOULDER);
  const x = Math.sign(t) * (flat + (TURN + lift) * Math.sin(over)), q = SPEC.wheelRadius - 0.013 - 0.4 * flat * flat - TURN * (1 - Math.cos(over)) + lift * Math.cos(over);
  return [x, Math.cos(a) * q, Math.sin(a) * q];
}
/** Raised block of rubber; `edges` lists [across, start, end], the last two as angles. */
function block(edges: [t: number, from: number, to: number][]) {
  const top = (t: number, a: number) => tread(t, a, 0.013), foot = (t: number, a: number) => tread(t, a, -0.001), position: number[] = [], normal: number[] = [];
  const v = new T.Vector3(), w = new T.Vector3(), add = (corners: Point[], shade?: Point[]) => {
    const [a, b, c] = corners;
    v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(w.set(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize();
    for (const i of [0, 1, 2, 0, 2, 3]) { position.push(...corners[i]); normal.push(...(shade ? shade[i] : v.toArray())); }
  };
  const up = (t: number, a: number): Point => { const p = tread(t, a, 1), q = tread(t, a, 0); return [p[0] - q[0], p[1] - q[1], p[2] - q[2]]; };
  for (let i = 0; i + 1 < edges.length; i++) {
    const [t0, a0, b0] = edges[i], [t1, a1, b1] = edges[i + 1];
    add([top(t0, a0), top(t0, b0), top(t1, b1), top(t1, a1)], [up(t0, a0), up(t0, b0), up(t1, b1), up(t1, a1)]);
    add([foot(t0, a0), top(t0, a0), top(t1, a1), foot(t1, a1)]);
    add([top(t0, b0), foot(t0, b0), foot(t1, b1), top(t1, b1)]);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  geo.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
  return geo;
}
/** Height at `at` on a profile of [radius, out], both as in `turned`, its radii falling. */
function out(profile: [number, number][], at: number) {
  for (let i = 0; i + 1 < profile.length; i++) { const [a, x] = profile[i], [b, y] = profile[i + 1]; if (at <= a && at >= b) return lerp(y, x, (at - b) / (a - b)); }
  return profile[at > profile[0][0] ? 0 : profile.length - 1][1];
}
/** Wall of the tyre, and the pressed steel disc of the wheel, as [share of the radius, out]. */
const WALL: [number, number][] = [[0.93, WIDE - 0.006], [0.85, WIDE + 0.003], [0.7, WIDE + 0.003], [0.58, WIDE - 0.014]];
const DISC: [number, number][] = [[0.455, WIDE - 0.071], [0.42, WIDE - 0.056], [0.33, WIDE - 0.04], [0.2, WIDE - 0.029], [0, WIDE - 0.029]];

/** All-terrain tyre with white letters on a silver steel wheel, about the x axis. */
function wheel(lay: Lay, s: number) {
  const r = SPEC.wheelRadius, turn = (tone: Tone, profile: [number, number][], sides = 24) => lay(tone, turned(profile.map(([a, x]) => [a * r, x]), sides, s));
  // The carcass, dark between the blocks
  turn("RubberGroove", [-0.128, -0.09, 0.09, 0.128].map((t) => { const [x, q] = tread(t, 0, 0); return [q / r, x]; }), 20);
  turn("Rubber", WALL);
  turn("Rubber", [[0.55, -WIDE + 0.02], [0.8, -WIDE - 0.002], [0.93, -WIDE + 0.006]], 20);
  // Four rows of blocks that reach into each other
  const count = 20, pitch = (Math.PI * 2) / count;
  for (let i = 0; i < count; i++) {
    const at = (t: number, from: number, to: number): [number, number, number] => [t, (i + from) * pitch, (i + to) * pitch], long = i % 2 ? 0.127 : 0.117;
    for (const edges of [
      [at(0.004, 0.42, 1.16), at(0.05, 0.62, 1.36)], [at(-0.05, 0.02, 0.76), at(-0.004, 0.2, 0.94)],
      [at(0.058, 0.14, 0.88), at(0.094, 0.04, 0.8), at(long, 0.1, 0.74)], [at(-long, 0.6, 1.24), at(-0.094, 0.54, 1.3), at(-0.058, 0.64, 1.38)],
    ]) lay("Rubber", block(edges));
  }
  for (const [text, from] of [["BRIDGESTONE", 0], ["DUELER A/T", Math.PI]] as const) for (const geo of letters(text, (x, y) => { const a = from + x * 0.215, q = 0.69 + 0.13 * y; return [s * (out(WALL, q) + 0.003), Math.cos(a) * q * r, -s * Math.sin(a) * q * r]; }, [s, 0, 0])) lay("Lettering", geo);
  // Rim with a rolled lip, and the disc set deep inside
  turn("WheelSilver", [[0.603, WIDE - 0.012], [0.592, WIDE + 0.003], [0.565, WIDE - 0.006], [0.505, WIDE - 0.04], [0.45, WIDE - 0.071]]);
  turn("WheelSilver", DISC);
  // Eight slots with a pressed edge
  const slot = rounded(0.056, 0.034, 0.013, 1, 9);
  const onDisc = ([z, y]: [number, number], lift: number): Point => { const q = 0.365 * r + y; return [s * (out(DISC, Math.hypot(q, z) / r) + lift), q, z]; };
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2, ring = (share: number, lift: number) => slot.map(([z, y]) => onDisc([z * share, y * share], lift));
    lay("WheelSilver", panel((u, v) => ring(1.28 - 0.28 * v, 0.004 * Math.sin(v * Math.PI * 0.8))[Math.round(u) % slot.length], [...slot.map((_, n) => n), slot.length], [0, 1], [s, 0, 0]).rotateX(a));
    lay("Underbody", panel((u, v) => ring(v, 0.0025)[Math.round(u) % slot.length], [...slot.map((_, n) => n), slot.length], [1, 0.02], [s, 0, 0]).rotateX(a));
  }
  // Locking hub in its collar, and the nuts
  turn("WheelSilver", [[0.165, WIDE - 0.03], [0.16, WIDE - 0.008], [0.13, WIDE - 0.006]], 12);
  turn("BlackTrim", [[0.135, WIDE - 0.01], [0.128, WIDE + 0.014], [0.1, WIDE + 0.022], [0, WIDE + 0.024]], 12);
  for (let i = 0; i < 6; i++) lay("Chrome", new T.CylinderGeometry(0.008, 0.008, 0.016, 5, 1).rotateZ(Math.PI / 2).translate(s * (WIDE - 0.022), r * 0.21, 0).rotateX(((i + 0.5) / 6) * Math.PI * 2));
}

/** Everything bolted to the shell. Lamps go to parts of their own, so they can be lit. */
function trim(lay: Lay, back: Record<"L" | "R", Lay>, lamp: (name: string) => Lay) {
  const mount = (tone: Tone, geo: T.BufferGeometry, way: 1 | -1, x: number, y: number, z = 0, to = lay) => {
    if (way < 0) geo.rotateY(Math.PI);
    geo.translate(x, y, way > 0 ? NOSE + z : TAIL - z);
    const p = geo.getAttribute("position");
    for (let i = 0; i < p.count; i++) p.setXYZ(i, ...bend([p.getX(i), p.getY(i), p.getZ(i)]));
    to(tone, geo);
  };
  const tube = (points: Point[], r: number, tone: Tone = "Chrome", steps = 4, sides = 8, to = lay) => to(tone, new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)), false, "centripetal"), (points.length - 1) * steps, r, sides));
  const flat = (points: Point[]) => [...points, ...[...points].reverse().map((p) => mirrored(p, -1)).slice(points[points.length - 1][0] === 0 ? 1 : 0)];

  // Nose: a black panel with slats between two round lamps, and the name in silver
  const y = 0.892;
  mount("BlackTrim", cushion(rounded(1.39, 0.258, 0.04, 2, 0.2), [[1, -0.004], [1, 0.01], [0.97, 0.012], [0.01, 0.012]]), 1, 0, y);
  for (let i = 0; i < 6; i++) mount("BlackTrim", new T.BoxGeometry(i === 0 || i === 5 ? 1.0 : 0.86, 0.017, 0.022, 5).rotateX(0.25), 1, 0, y - 0.1 + i * 0.04, 0.02);
  for (const x of [-0.435, -0.22, 0.22, 0.435]) mount("BlackTrim", new T.BoxGeometry(0.014, 0.225, 0.02), 1, x, y, 0.016);
  for (const geo of letters("NISSAN", (x, up) => [x * 0.09, y - 0.042 + up * 0.084, NOSE + 0.022 + 0.036], [0, 0, 1])) lay("Lettering", geo);
  for (const s of [1, -1]) {
    const x = s * 0.562, name = s > 0 ? "L" : "R";
    mount("Chrome", button(0.112, 0.022, 0, 5), 1, x, y, 0.008);
    mount("Headlight", button(0.095, 0.026, 0.026, 5), 1, x, y, 0.008, lamp("Headlight" + name));
    // Indicators under the lamps, amber outside and clear inside
    mount("BlackTrim", slab(0.23, 0.07, 0.012, 0.008), 1, s * 0.56, 0.708);
    mount("Indicator", slab(0.14, 0.054, 0.01, 0.018, 0.006), 1, s * 0.598, 0.708);
    mount("ClearLens", slab(0.066, 0.054, 0.01, 0.018, 0.006), 1, s * 0.488, 0.708);
  }
  for (const x of [-0.3, -0.1, 0.1, 0.3]) for (const h of [-0.014, 0.014]) mount("Underbody", chip(0.17, 0.016, 0.004, 0.004, 0.001), 1, x, 0.708 + h);

  // Bumpers: pressed steel between black caps, in front and behind
  const beam = (tall: number, deep: number): [number, number][] => [[-tall / 2, -deep], [-tall / 2, -0.008], [-tall / 2 + 0.014, 0.01], [-tall * 0.18, 0.016], [0, 0.011], [tall * 0.18, 0.016], [tall / 2 - 0.014, 0.01], [tall / 2, -0.008], [tall / 2, -deep]];
  const bar = (tone: Tone, points: Point[], tall: number, deep: number) => {
    const normals = points.map((p, i): Point => { const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], n = new T.Vector3(b[2] - a[2], 0, a[0] - b[0]).normalize(); if (n.x * p[0] + n.z * p[2] < 0) n.negate(); return [n.x, 0, n.z]; });
    lay(tone, moulding(points, normals, beam(tall, deep), { closed: true }));
  };
  const around = (way: number, h: number, wide: number, from: number, z0: number, r: number, to: number): Point[] => [[wide - 0.012, h, way * from], [wide, h, way * (from + 0.06)], ...spread(0, Math.PI / 2, 5).map((a): Point => [wide - r + r * Math.cos(a), h, way * (z0 - r + r * Math.sin(a))]), [to, h, way * z0]];
  for (const [way, h, z0, from] of [[1, 0.556, NOSE + 0.135, 1.985], [-1, 0.535, -TAIL + 0.13, 2.0]] as const) {
    bar("Chrome", flat([[0.6, h, way * z0], [0, h, way * z0]]), 0.142, 0.05);
    for (const s of [1, -1]) {
      bar("BlackTrim", around(way, h, 0.835, from, z0 + 0.004, 0.09, 0.59).map((p) => mirrored(p, s)), 0.154, 0.055);
      lay("Underbody", new T.BoxGeometry(0.07, 0.07, 0.14).translate(s * 0.42, h - 0.01, way * (z0 - 0.09)));
    }
  }
  // Bull bar: a wide hoop with a rail across, standing in front of the bumper
  const ahead = NOSE + 0.235, hoop: Point[] = [[0.4, 0.4, ahead - 0.16], [0.445, 0.43, ahead - 0.05], [0.47, 0.5, ahead], [0.475, 0.75, ahead], [0.475, 0.96, ahead - 0.01], [0.455, 1.03, ahead - 0.015], [0.39, 1.075, ahead - 0.018], [0, 1.083, ahead - 0.02]];
  tube(flat(hoop), 0.027, "Chrome", 2, 8);
  tube([[-0.47, 0.74, ahead], [0.47, 0.74, ahead]], 0.021, "Chrome", 1);
  // Two small marker lamps on the right wing
  for (const [x, z] of [[-0.6, 1.97], [-0.68, 1.86]]) {
    const [, h] = deck(x / 0.7, z);
    lay("Chrome", new T.CylinderGeometry(0.006, 0.008, 0.035, 5).translate(x, h + 0.015, z));
    lay("Chrome", new T.SphereGeometry(0.022, 8, 5).translate(x, h + 0.048, z));
  }

  // Tail lamps on the corners: amber over red over clear
  for (const s of [1, -1]) {
    mount("BlackTrim", slab(0.126, 0.4, 0.02, 0.008), -1, s * 0.636, 0.832);
    for (const [tone, h, tall] of [["Indicator", 0.955, 0.13], ["BrakeLight", 0.815, 0.135], ["ClearLens", 0.685, 0.095]] as const) {
      const to = tone === "BrakeLight" ? lamp("BrakeLight" + (s > 0 ? "L" : "R")) : lay, at = raised(both(wall, s), [s, 0, 0], 0.003);
      mount(tone, slab(0.112, tall, 0.012, 0.022, 0.005), -1, s * 0.636, h, 0, to);
      to(tone, panel((z, up) => at(z, up), [TAIL + 0.012, TAIL + 0.03, TAIL + CORNER, TAIL + 0.13], [h - tall / 2, h + tall / 2], [s, 0, 0]));
    }
  }
  // On the back doors: hinges, a handle, and the spare wheel on the right one
  for (const s of [1, -1]) for (const h of [1.05, 0.66]) mount("Chrome", slab(0.05, 0.07, 0.008, 0.016), -1, s * 0.555, h, 0, back[s > 0 ? "L" : "R"]);
  mount("Chrome", slab(0.13, 0.03, 0.01, 0.022), -1, 0.14, 0.96, 0, back.L);
  const spare: Point = [-0.31, 0.985, TAIL - 0.17];
  back.R("Underbody", new T.CylinderGeometry(0.09, 0.12, 0.1, 10).rotateX(Math.PI / 2).translate(spare[0], spare[1], TAIL - 0.06));
  wheel((tone, geo) => back.R(tone, geo.rotateY(Math.PI / 2).translate(...spare)), 1);

  for (const s of [1, -1]) {
    const at = both(wall, s), out: Point = [s, 0, 0], along = (points: [number, number][], profile: [number, number][], tone: Tone) =>
      lay(tone, moulding(points.map(([z, h]) => at(z, h)), points.map(([z, h]) => facing(at, z, h, out)), profile));
    const face = (geo: T.BufferGeometry, z: number, h: number, tone: Tone) => lay(tone, geo.rotateY((s * Math.PI) / 2).translate(...at(z, h)));
    // Thin bright line where the colours meet, and a crease low on the doors
    along(spread(TAIL + 0.14, NOSE - 0.04, 14).map((z) => [z, WAIST]), [[-0.006, 0], [0, 0.006], [0.006, 0]], "Badge");
    along(spread(SPEC.axles[0] + ARCH + 0.05, SPEC.axles[1] - ARCH - 0.05, 4).map((z) => [z, 0.6]), [[-0.008, 0], [0, 0.008], [0.008, 0]], "Chrome");
    // Flared arches
    for (const axle of SPEC.axles) along(spread(0.012, Math.PI - 0.012, 18).map((a) => { const [z, h] = onArch(a, 0.02); return [axle + z, SPEC.wheelRadius + h]; }), [[-0.044, -0.01], [-0.036, 0.042], [0.028, 0.052], [0.044, -0.01]], "Chrome");
    // Side step: one bent tube
    const from = SPEC.axles[0] + ARCH + 0.03, to = SPEC.axles[1] - ARCH - 0.03;
    tube([[s * 0.7, 0.44, from - 0.02], [s * 0.8, 0.425, from + 0.03], [s * 0.835, 0.42, from + 0.12], [s * 0.835, 0.42, to - 0.12], [s * 0.8, 0.425, to - 0.03], [s * 0.7, 0.44, to + 0.02]], 0.027, "Chrome", 3);
    for (const z of [-0.45, 0.55]) lay("Underbody", new T.BoxGeometry(0.3, 0.03, 0.04).translate(s * 0.68, 0.43, z));
    // Mud flaps
    lay("BlackTrim", slab(0.21, 0.25, 0.02, 0.012).rotateY(Math.PI).rotateX(0.08).translate(s * 0.735, 0.33, SPEC.axles[0] - ARCH - 0.02));
    // Gaps of the doors
    const skin = raised(both(flank, s), [s, 0.2, 0], 0.003);
    for (const z of [-0.98, SPEC.door.back, SPEC.door.front]) lay("Seam", panel((u, v) => skin(z + u, v), [-0.004, 0.004], [0.03, 0.5, 1, 1.5, 2, 2.33, 2.66, 3], [s, 0.2, 0]));
    for (const z of [-0.98, SPEC.door.back]) {
      face(slab(0.15, 0.044, 0.012, 0.005), z + 0.13, 0.985, "BlackTrim");
      face(slab(0.13, 0.024, 0.01, 0.024), z + 0.13, 0.99, "Chrome");
      face(button(0.009, 0.006, 0, 2), z + 0.07, 0.945, "Chrome");
    }
    face(slab(0.1, 0.045, 0.01, 0.016, 0.004), 1.955, 0.975, "Indicator");
    // The name on the wing
    const wing = raised(at, out, 0.004);
    for (const geo of letters("PATROL", (x, up) => wing(1.02 - s * x * 0.058, 0.93 + up * 0.044), out)) lay("Badge", geo);
    // Air outlets beside the long window
    const cabin = both(side, s), vent = raised(cabin, out, 0.004);
    lay("Underbody", panel(vent, [-2.13, -2.035], [0.02, 0.26], out));
    for (let i = 0; i < 5; i++) lay("BlackTrim", moulding([-2.125, -2.04].map((z) => vent(z, 0.05 + i * 0.045)), [out, out], [[-0.007, 0], [0, 0.008], [0.007, 0]]));
    // Bar that divides the window of the back door
    lay("BlackTrim", moulding([0.07, 0.5, 0.93].map((t) => cabin(-0.71, t)), [out, out, out], [[-0.013, 0], [-0.008, 0.007], [0.008, 0.007], [0.013, 0]]));
    // Tall mirrors on short arms
    const mx = s * 0.93, my = 1.27, mz = 0.72;
    for (const h of [1.18, 1.32]) tube([[s * 0.72, h, 0.68], [mx, h, mz + 0.03]], 0.011, "BlackTrim", 1, 5);
    lay("BlackTrim", cushion(rounded(0.15, 0.22, 0.03, 2, 9), [[0.99, 0], [1, 0.02], [0.9, 0.05], [0.01, 0.062]]).translate(mx, my, mz));
    lay("BlackTrim", slab(0.15, 0.22, 0.03, 0.008).rotateY(Math.PI).translate(mx, my, mz));
    lay("MirrorGlass", slab(0.122, 0.19, 0.022, 0.011).rotateY(Math.PI).translate(mx, my, mz));
    lay("Seam", panel((u, v) => raised(deck, [0, 1, 0], 0.003)(s * 0.9 + u, v), [-0.0045, 0.0045], [0.95, 1.2, 1.5, 1.8, NOSE - 0.045], [0, 1, 0]));
  }
  const top = raised(deck, [0, 1, 0], 0.003);
  lay("Seam", panel((u, v) => top(u, v + 0.95), spread(-0.9, 0.9, 12), [-0.003, 0.003], [0, 1, 0]));
  for (const s of [1, -1]) lay("Underbody", panel((u, v) => top(s * 0.27 + u, v), spread(-0.2, 0.2, 3), [0.9, 0.916], [0, 1, 0]));
  const { x, y: low, z } = SPEC.exhaust;
  lay("Underbody", new T.CylinderGeometry(0.026, 0.026, 0.6, 8, 1, true).rotateX(Math.PI / 2).translate(x, low, z + 0.3));
}

/** Cabin after docs/references/nissan-patrol-interior.png: ribbed cloth seats, a square dashboard, two levers in bellows and cards on the doors. */
function cabin(lay: Lay, steering: Lay) {
  const { seat, door, wheel: { y, z: wz, tilt, radius } } = SPEC, floor = SILL + 0.17, back = -2.18, front = 0.78, hip = seat.hip - 0.12;
  const box = (tone: Tone, w: number, h: number, d: number, x: number, up: number, z: number, lean = 0) => lay(tone, new T.BoxGeometry(w, h, d).rotateX(lean).translate(x, up, z));
  // Walls face inwards, so the near side never hides the seats. Between the doors there are none: their cards close the cabin
  const walls = (from: number, to: number, first: number, count: number) => {
    const geo = new T.BoxGeometry(1.46, BELT - floor, to - from).translate(0, (BELT + floor) / 2, (from + to) / 2);
    geo.setIndex([...geo.index!.array].slice(first, first + count));
    lay("CabinWalls", geo);
  };
  walls(back, front, 18, 12);
  walls(back, -0.98, 0, 12);
  walls(0.68, front + 0.04, 0, 12);

  // Seats: a dark shell with a ribbed cloth front
  const soft = (w: number, h: number, deep: number, ribs: number, x: number, up: number, z: number, lean: number, behind = true) => {
    const place = (geo: T.BufferGeometry) => geo.rotateX(lean).translate(x, up, z);
    const half = () => cushion(rounded(w, h, 0.05, 2, 9), [[1, -0.002], [1, deep * 0.3], [0.9, deep / 2], [0.01, deep / 2 + 0.004]]);
    lay("SeatTrim", place(half()));
    if (behind) lay("SeatTrim", place(half().rotateY(Math.PI)));
    const across = spread(-1, 1, ribs * 2);
    if (!ribs) return;
    const cloth = panel((u, v) => { const rib = Math.round((u + 1) * ribs) % 2, rim = Math.abs(u) > 0.999 || Math.abs(v) > 0.999; return [u * w * 0.42, v * h * 0.44, deep / 2 + (rim ? -0.006 : 0.012 + 0.011 * rib)]; }, across, [-1, -0.88, 0.88, 1], [0, 0, 1]);
    cloth.computeVertexNormals();
    lay("Seats", place(cloth));
  };
  const place = (x: number, z: number, w: number, ribs: number) => {
    // Lying down, its front faces up
    soft(w, 0.48, 0.15, ribs, x, hip - 0.04, z + 0.1, -Math.PI / 2 - 0.08, false);
    soft(w, 0.54, 0.13, ribs, x, hip + 0.28, z - 0.2, -0.16);
  };
  for (const x of [seat.x, -seat.x]) {
    const z = seat.z - 0.03;
    place(x, z, 0.5, 6);
    for (const s of [0.05, -0.05]) lay("DashDark", new T.CylinderGeometry(0.007, 0.007, 0.1, 4, 1, true).translate(x + s, BELT + 0.25, z - 0.285));
    soft(0.26, 0.16, 0.1, 0, x, BELT + 0.335, z - 0.295, -0.12);
    // Buckle beside the tunnel
    const inner = x - Math.sign(x) * 0.27;
    box("DashDark", 0.022, 0.1, 0.04, inner, hip + 0.07, z - 0.06, 0.3);
    box("Needles", 0.024, 0.02, 0.03, inner, hip + 0.12, z - 0.045, 0.3);
  }
  const bench = seat.z - 0.93;
  place(0, bench, 1.26, 14);
  for (const x of [0.12, -0.12]) { box("DashDark", 0.045, 0.03, 0.08, x, hip + 0.075, bench - 0.06, -0.2); box("Needles", 0.03, 0.032, 0.022, x, hip + 0.078, bench - 0.03, -0.2); }

  // Dashboard: one long moulding, with a hood for the dials in front of the driver
  const face = 0.505, section: [z: number, y: number][] = [[0.84, 1.165], [0.62, 1.212], [0.535, 1.2], [face, 1.165], [face, 1.055], [face + 0.03, 1.045], [face + 0.035, 0.9], [0.66, 0.875]];
  const dashboard = panel((u, v) => { const n = Math.min(section.length - 2, Math.floor(v)), t = v - n; return [u, lerp(section[n][1], section[n + 1][1], t), lerp(section[n][0], section[n + 1][0], t)]; }, [-0.675, 0.675], section.map((_, i) => i), [0, 0.3, -1]).toNonIndexed();
  dashboard.computeVertexNormals();
  lay("Dashboard", dashboard);
  /** Lays a piece on the dashboard, facing the seats. */
  const on = (tone: Tone, geo: T.BufferGeometry, x: number, up: number, z = face) => lay(tone, geo.rotateY(Math.PI).translate(x, up, z));
  const flat = (w: number, h: number) => new T.PlaneGeometry(w, h);
  for (const s of [1, -1]) on("Dashboard", new T.PlaneGeometry(0.2, 0.28).rotateY(s * -1.57), s * 0.675, 1.03, 0.6);
  const hood = 0.452, [dx, dy] = [seat.x - 0.005, 1.215];
  on("Dashboard", chip(0.4, 0.172, 0.075, 0.02, 0.006), dx, dy, 0.525);
  on("DashDark", flat(0.35, 0.122), dx, dy, hood - 0.002);
  // Speed on the left, then warning lamps, fuel and temperature
  for (const [x, r, ticks, needle] of [[0.098, 0.05, 11, 2.0], [-0.052, 0.034, 6, 0.9], [-0.128, 0.034, 6, 1.1]]) {
    on("Dials", new T.RingGeometry(r * 0.96, r * 1.02, 16, 1), dx + x, dy, hood - 0.004);
    for (let i = 0; i < ticks; i++) on("Dials", flat(0.0035, r * 0.22).translate(0, r * 0.8, 0).rotateZ(2.1 - (4.2 * i) / (ticks - 1)), dx + x, dy, hood - 0.004);
    on("Needles", flat(0.005, r * 0.85).translate(0, r * 0.3, 0).rotateZ(needle), dx + x, dy, hood - 0.006);
  }
  for (const [i, tone] of (["Needles", "Dials", "Cold"] as const).entries()) on(tone, flat(0.014, 0.009), dx + 0.022, dy + 0.03 - i * 0.03, hood - 0.004);
  const vent = (x: number, w: number) => {
    on("DashDark", chip(w, 0.08, 0.008, 0.01, 0.004), x, 1.115);
    for (let i = 0; i < 4; i++) on("SeatTrim", new T.PlaneGeometry(w - 0.024, 0.01).rotateX(-0.5), x, 1.088 + i * 0.018, face - 0.011);
    on("Dashboard", chip(0.012, 0.022, 0.007, 0.003, 0.001), x, 1.115, face - 0.009);
  };
  for (const [x, w] of [[0.622, 0.085], [0.09, 0.128], [-0.052, 0.128], [-0.622, 0.085]]) vent(x, w);
  // Grab handle and glove box before the passenger
  lay("DashDark", new T.TubeGeometry(new T.CatmullRomCurve3([[-0.2, 1.125, face + 0.01], [-0.215, 1.13, face - 0.035], [-0.51, 1.13, face - 0.035], [-0.525, 1.125, face + 0.01]].map((p) => new T.Vector3(...p)), false, "centripetal"), 9, 0.011, 6));
  const low = face + 0.032;
  on("SeatTrim", flat(0.424, 0.128), -0.37, 0.975, low - 0.001);
  on("Dashboard", chip(0.416, 0.12, 0.014, 0.012, 0.005), -0.37, 0.975, low);
  on("Chrome", new T.CircleGeometry(0.011, 10), -0.37, 1.012, low - 0.0155);
  // Radio and heater in the middle, switches beside them
  on("DashDark", chip(0.23, 0.056, 0.01, 0.006, 0.003), 0.0, 1.01, low);
  on("Dials", flat(0.1, 0.014), 0.0, 1.021, low - 0.0112);
  on("Needles", flat(0.003, 0.014), 0.02, 1.021, low - 0.012);
  for (let i = 0; i < 5; i++) on("SeatTrim", flat(0.017, 0.009), (i - 2) * 0.021, 0.996, low - 0.0112);
  const knob = (x: number, up: number, r: number, z: number) => lay("SeatTrim", new T.CylinderGeometry(r * 0.85, r, 0.02, 8).rotateX(-Math.PI / 2).translate(x, up, z));
  for (const s of [1, -1]) knob(s * 0.086, 1.01, 0.015, low - 0.018);
  on("DashDark", chip(0.23, 0.05, 0.01, 0.006, 0.003), 0.0, 0.94, low);
  on("Cold", flat(0.06, 0.005), 0.035, 0.932, low - 0.0112);
  on("Needles", flat(0.06, 0.005), -0.03, 0.932, low - 0.0112);
  for (const [x, up] of [[0.03, 0.951], [-0.035, 0.951], [0.01, 0.932]]) on("SeatTrim", chip(0.012, 0.012, 0.01, 0.003, 0.001), x, up, low - 0.01);
  for (const up of [1.01, 0.94]) on("DashDark", chip(0.034, 0.045, 0.008, 0.005, 0.003), 0.143, up, low);
  knob(-0.14, 0.94, 0.014, low - 0.008);

  // Steering column with its two stalks, and the pedals
  const column = (geo: T.BufferGeometry) => geo.rotateX(-tilt).translate(seat.x, y, wz);
  lay("Dashboard", column(new T.CylinderGeometry(0.036, 0.045, 0.16, 8, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.1)));
  for (const s of [1, -1]) lay("DashDark", column(new T.BoxGeometry(0.11, 0.014, 0.014).rotateZ(s * 0.12).translate(s * 0.09, 0.012, 0.05)));
  for (const [x, w, h] of [[0.47, 0.06, 0.055], [0.37, 0.06, 0.055], [0.26, 0.045, 0.11]]) {
    box("SeatTrim", w, h, 0.012, x, 0.735, 0.6, 0.6);
    box("DashDark", 0.012, 0.18, 0.012, x, 0.83, 0.64, 0.15);
  }
  // The wheel turns about its own axis: a rim, a broad pad with the name and two arms
  steering("Steering", column(new T.TorusGeometry(radius, 0.0135, 6, 24)));
  const wheelward = (geo: T.BufferGeometry, x: number, up: number, z: number) => column(geo.rotateY(Math.PI).translate(x, up, z));
  steering("Steering", wheelward(chip(0.16, 0.078, 0.03, 0.018, 0.01), 0, 0.004, -0.004));
  for (const s of [1, -1]) steering("Steering", column(new T.BoxGeometry(0.125, 0.04, 0.012).rotateZ(s * 0.24).translate(s * 0.125, -0.022, -0.004)));
  for (const geo of letters("NISSAN", (x, up) => [-x * 0.016, 0.0 + up * 0.012, -0.0355], [0, 0, -1])) steering("Dials", column(geo));

  // Sills under the doors
  for (const s of [1, -1]) box("SeatTrim", 0.07, 0.2, 1.72, s * 0.695, SILL + 0.095, 0.08);

  // Tunnel with the gears, four wheel drive and the hand brake
  box("Carpet", 0.3, 0.1, 1.0, 0, floor + 0.05, 0.25);
  for (const [x, z, tall, size] of [[0.045, 0.25, 0.2, 0.075], [-0.075, 0.19, 0.13, 0.055]]) {
    const foot = floor + 0.1, rings: T.Vector2[] = [];
    for (let i = 0; i < 4; i++) { const r = size * (1 - i * 0.2) * 1.3; rings.push(new T.Vector2(r, i * 0.02), new T.Vector2(r * 0.96, i * 0.02 + 0.015)); }
    const boot = new T.LatheGeometry(rings, 4).rotateY(Math.PI / 4).toNonIndexed();
    boot.computeVertexNormals();
    lay("DashDark", boot.translate(x, foot, z));
    lay("Chrome", new T.CylinderGeometry(0.007, 0.007, tall, 5, 1, true).translate(x, foot + 0.06 + tall / 2, z));
    lay("DashDark", new T.SphereGeometry(0.024, 8, 6).scale(1, 1.3, 1).translate(x, foot + 0.07 + tall, z));
    lay("Dials", new T.CircleGeometry(0.011, 8).rotateX(-1.2).translate(x, foot + 0.07 + tall + 0.029, z - 0.012));
  }
  box("SeatTrim", 0.026, 0.026, 0.2, 0.115, floor + 0.15, 0.08, -0.25);

  // Ribbed rubber mats and the boot between its wheel boxes
  for (const s of [1, -1]) {
    box("DashDark", 0.42, 0.012, 0.4, s * 0.4, floor + 0.008, 0.45);
    for (let i = 0; i < 7; i++) lay("SeatTrim", new T.PlaneGeometry(0.008, 0.36).rotateX(-Math.PI / 2).translate(s * 0.4 + (i - 3) * 0.052, floor + 0.0155, 0.45));
    lay("SeatTrim", chip(0.62, 0.2, 0.2, 0.04, 0.03).rotateX(-Math.PI / 2).rotateY(Math.PI / 2).translate(s * 0.63, floor, SPEC.axles[0] - 0.12));
    for (const up of [0.88, 0.97, 1.06]) lay("SeatTrim", new T.PlaneGeometry(0.95, 0.008).rotateY(-s * Math.PI / 2).translate(s * 0.726, up, -1.62));
    lay("Chrome", new T.TorusGeometry(0.02, 0.004, 3, 8).rotateX(-1.2).translate(s * 0.46, floor + 0.015, -2.08));
  }
  for (let i = 0; i < 13; i++) lay("SeatTrim", new T.PlaneGeometry(0.02, 0.92).rotateX(-Math.PI / 2).translate((i - 6) * 0.076, floor + 0.004, -1.68));

  // Roof lining with a lamp, visors, the mirror, and trim on the posts
  lay("Headliner", panel((x, z) => [x, ROOF - 0.045 + 0.02 * (1 - (x / 0.6) ** 2), z], [-0.6, -0.3, 0, 0.3, 0.6], [-1.98, 0.36], [0, -1, 0]));
  lay("Dials", chip(0.12, 0.06, 0.014, 0.01, 0.006).rotateX(Math.PI / 2).translate(0, ROOF - 0.026, -0.75));
  for (const s of [1, -1]) {
    box("Headliner", 0.42, 0.13, 0.014, s * 0.33, ROOF - 0.07, 0.35, 1.25);
    const post = both(side, s);
    for (const i of [2, 4]) lay("SeatTrim", panel((u, t) => { const p = post(lerp(LINES[i](t), LINES[i + 1](t), u), t); return [p[0] - s * 0.03, p[1], p[2]]; }, [0, 1], [0.02, 0.98], [-s, 0, 0]));
  }
  box("DashDark", 0.012, 0.08, 0.012, 0, ROOF - 0.075, 0.43);
  on("DashDark", chip(0.22, 0.066, 0.016, 0.016, 0.006), 0, ROOF - 0.12, 0.425);
  on("MirrorGlass", flat(0.196, 0.044), 0, ROOF - 0.12, 0.408);

  // Cards on the four doors. They stay outside the plane that `door.ts` cuts along, so they swing with their door
  for (const s of [1, -1]) for (const [z0, z1, first] of [[door.back + 0.03, door.front - 0.05, true], [-0.81, door.back - 0.03, false]] as const) {
    const at = (z: number, up: number, lift = 0): Point => [s * (half(0, up) - 0.042 - lift), up, z], inward: Point = [-s, 0, 0];
    const sheet = (tone: Tone, a: number, b: number, from: number, to: number, lift = 0) => lay(tone, panel((z, up) => at(z, up, lift), [a, b], [from, to], inward));
    const fit = (tone: Tone, geo: T.BufferGeometry, z: number, up: number, lift = 0.002, turn = 0) => lay(tone, geo.rotateZ(turn).rotateY((-s * Math.PI) / 2).translate(...at(z, up, lift)));
    const long = z1 - z0, mid = (z0 + z1) / 2;
    sheet("PaintInside", z0 - 0.02, z1 + 0.03, 1.075, 1.135, 0.003);
    for (const [a, b] of [[0.56, 0.78], [0.78, 1.075]]) sheet("DoorCard", z0, z1, a, b);
    for (const up of [0.78, 0.885, 1.0]) sheet("BlackTrim", z0 + 0.02, z1 - 0.02, up, up + 0.006, 0.0015);
    // Handle in its frame, window crank, armrest and, in front, a pocket
    const ahead = z1 - long * 0.36;
    fit("BlackTrim", chip(0.095, 0.066, 0.01, 0.012, 0.006), ahead, 1.025);
    fit("Underbody", flat(0.066, 0.038), ahead, 1.025, 0.0125);
    fit("BlackTrim", chip(0.03, 0.034, 0.008, 0.004, 0.002), ahead - 0.014, 1.025, 0.0125);
    fit("BlackTrim", chip(0.028, 0.12, 0.014, 0.012, 0.004), z1 - long * 0.17, 0.905, 0.008, s * 0.45);
    for (const e of [1, -1]) fit("BlackTrim", chip(0.034, 0.034, 0.024, 0.012, 0.004), z1 - long * 0.17 - e * 0.022, 0.905 + e * 0.048, 0.004);
    fit("BlackTrim", chip(long * 0.36, 0.062, 0.042, 0.018, 0.008), mid - long * 0.14, 0.93);
    if (first) { fit("BlackTrim", chip(long * 0.46, 0.13, 0.014, 0.02, 0.006), mid + long * 0.1, 0.66); fit("Underbody", flat(long * 0.4, 0.02), mid + long * 0.1, 0.71, 0.017); }
  }
}

/** Turns a surface inside out. */
function inverted(geo: T.BufferGeometry) {
  for (const [name, by] of [["position", 1], ["normal", -1]] as const) {
    const { array } = geo.getAttribute(name);
    for (let i = 0; i < array.length; i += 9) for (let k = 0; k < 3; k++) { const a = array[i + k]; array[i + k] = by * array[i + 3 + k]; array[i + 3 + k] = by * a; array[i + 6 + k] *= by; }
  }
  return geo;
}
/** Hinges of the back doors: half their distance, and how far back they are. */
const HINGE = 0.56;
/** Arms and blades of the wipers. The game brings its own, so only the GLB shows these. */
function wipers(node: (name: string, at: Point) => Lay) {
  const glass = raised(screen(1), [0, 0.4, 1], 0.012);
  for (const [name, from] of [["WiperL", 0.62], ["WiperR", -0.12]] as const) {
    const at = glass(from, 0.0), lay = node(name, at), arm = glass(from - 0.36, 0.1);
    lay("BlackTrim", new T.TubeGeometry(new T.LineCurve3(new T.Vector3(...at), new T.Vector3(...arm)), 1, 0.006, 4));
    lay("BlackTrim", new T.CylinderGeometry(0.014, 0.016, 0.02, 6).translate(...at));
    lay("Rubber", moulding([[from - 0.62, 0.105], [from - 0.36, 0.09], [from - 0.12, 0.075]].map(([u, t]) => glass(u, t)), [0, 1, 2].map(() => [0, 0.4, 1] as Point), [[-0.006, -0.006], [0, 0.008], [0.006, -0.006]]));
  }
}
/**
 * Nissan Patrol station wagon as driven in Iran, after the sheet in docs/references: `Body`, the wheels, two back doors and the lamps as nodes that turn about their own hinges and hubs. The side doors are cut out later, by the script or by the game.
 * scripts/build-patrol.mjs makes public/models/vehicles/nissan-patrol.glb from it; the game builds this one only when that file cannot be loaded.
 */
export function buildPatrol(paint: T.ColorRepresentation) {
  const root = new T.Object3D(), bins = new Map<string, { at: Point; lean: number; parts: ReturnType<typeof bin> }>(), materials = new Map<Tone, T.MeshStandardMaterial>();
  const node = (name: string, at: Point = [0, 0, 0], lean = 0) => { if (!bins.has(name)) bins.set(name, { at, lean, parts: bin() }); return bins.get(name)!.parts.lay; };
  const body = node("Body"), back = { L: node("BackDoorL", [HINGE, 0, TAIL]), R: node("BackDoorR", [-HINGE, 0, TAIL]) };
  shell(body, back);
  trim(body, back, (name) => { const s = name.endsWith("L") ? 1 : -1; return node(name, name.startsWith("Head") ? [s * 0.562, 0.892, NOSE] : [s * 0.636, 0.815, TAIL]); });
  cabin(node("Interior"), node("SteeringWheel", [SPEC.seat.x, SPEC.wheel.y, SPEC.wheel.z], -SPEC.wheel.tilt));
  wipers(node);
  for (const [end, z] of [["R", SPEC.axles[0]], ["F", SPEC.axles[1]]] as const) for (const [name, s] of [["L", 1], ["R", -1]] as const) {
    const at: Point = [s * 0.695, SPEC.wheelRadius, z], lay = node("Wheel" + end + name, at);
    wheel((tone, geo) => lay(tone, geo.translate(...at)), s);
  }
  for (const [name, { at, lean, parts }] of bins) {
    const holder = new T.Object3D();
    holder.name = name;
    holder.position.set(...at);
    holder.rotation.x = lean;
    for (const [tone, list] of parts.parts) {
      const { rough, metal } = TONES[tone];
      if (!materials.has(tone)) materials.set(tone, new T.MeshStandardMaterial({ name: tone, color: toneColor(tone, paint), roughness: rough, metalness: metal, side: tone === "CabinWalls" ? T.FrontSide : T.DoubleSide, ...(tone === "Glass" && { transparent: true, opacity: 0.48, depthWrite: false }) }));
      const mesh = new T.Mesh((tone === "CabinWalls" ? inverted(merge(list)) : merge(list)).translate(-at[0], -at[1], -at[2]).rotateX(-lean), materials.get(tone));
      mesh.name = `${name}_${tone}`;
      holder.add(mesh);
    }
    root.add(holder);
  }
  return root;
}

/**
 * A Patrol for `parkClassic`, out of the GLB or `buildPatrol`: one mesh for each surface the game knows, and the wheels.
 * The game cuts and hangs the side doors itself, so theirs are closed and joined to the body again.
 */
export function patrolForGarage(source: T.Object3D, paint: T.ColorRepresentation) {
  const root = new T.Object3D(), groups = new Map<string, { at: T.Object3D | undefined; game: Finish | "Steering"; list: T.BufferGeometry[] }>(), base = materialSet(0xffffff), matrix = new T.Matrix4();
  const materials = { ...base, Steering: base.Graphite.clone() };
  materials.Steering.name = "Steering";
  // Clear enough to see the seats and the dashboard
  materials.Smoke.opacity = 0.55;
  Object.assign(materials.Pearl, { roughness: 0.34 });
  Object.assign(materials.Alloy, { roughness: 0.25 });
  // The colours are on the corners
  for (const [name, material] of Object.entries(materials)) if (name !== "Smoke") material.color.set(0xffffff);
  source.updateMatrixWorld(true);
  const home = source.matrixWorld.clone().invert();
  source.traverse((node) => {
    if (!(node instanceof T.Mesh)) return;
    const material = node.material as T.MeshStandardMaterial, tone = material.name as Tone, known = TONES[tone];
    // Number plates and wipers are the game's own
    if (!known || node.parent!.name.startsWith("Wiper")) return;
    let wheel: T.Object3D | undefined;
    for (let up: T.Object3D | null = node; up && up !== source; up = up.parent) if (/^Wheel[FR][LR]$/.test(up.name)) wheel = up;
    // The game hides this wheel, with its letters, while its own turns
    const game = node.parent!.name === "SteeringWheel" ? "Steering" : known.game;
    const geo = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone(), plain = new T.BufferGeometry(), count = geo.getAttribute("position").count;
    for (const name of ["position", "normal"]) plain.setAttribute(name, geo.getAttribute(name));
    plain.setAttribute("uv", new T.BufferAttribute(new Float32Array(count * 2), 2));
    plain.applyMatrix4(matrix.copy(wheel ? wheel.matrixWorld.clone().invert() : home).multiply(node.matrixWorld));
    if (tone === "CabinWalls") inverted(plain);
    tint(plain, known.game === "Smoke" ? 0xffffff : toneColor(tone, paint));
    const key = `${wheel?.name ?? ""} ${game}`;
    if (!groups.has(key)) groups.set(key, { at: wheel, game, list: [] });
    groups.get(key)!.list.push(plain);
  });
  for (const { at, game, list } of groups.values()) {
    const mesh = new T.Mesh(merge(list), materials[game]);
    mesh.castShadow = mesh.receiveShadow = game !== "Smoke";
    let parent = root;
    if (at) {
      parent = root.getObjectByName(at.name) ?? new T.Object3D();
      parent.name = at.name;
      at.getWorldPosition(parent.position).applyMatrix4(home);
    }
    parent.add(mesh);
    if (at) root.add(parent);
  }
  return root;
}
