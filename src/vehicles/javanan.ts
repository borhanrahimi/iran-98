import * as T from "three";
import { badge, interior, kit, materialSet, paykanShape, script, type Kit, type Shape, type Surface as Paint } from "./classics";
import { GARAGE } from "./garage";
import { LOOK } from "./look";
import type { Point } from "../environment/lowpoly";
import { bead, cushion, dot, facing, frame, moulding, opening, pad, panel, raised, rounded, spread, turned, type Surface } from "./smooth";

const { lerp, clamp, smoothstep } = T.MathUtils;
const SPEC = GARAGE.javanan, SHAPE = paykanShape(SPEC), { nose: NOSE, tail: TAIL, arch: ARCH } = SHAPE;
/** Rounding where the flanks meet the ends, where they meet the bonnet, and where the cabin meets the roof. */
const CORNER = 0.045, ROLL = 0.03, EAVE = 0.055, BELT = 0.912, PILLAR = 0.1;
const WHITE = 0xffffff, quarter = (r: number, d: number) => (d < r ? r - Math.sqrt(Math.max(0, r * r - (r - d) ** 2)) : 0);
/** How far a point is from the nearer end, never less than nothing. */
const toEnd = (z: number) => Math.max(0, z > 0 ? NOSE - z : z - TAIL);

/** The ends bow outwards in plan and tuck in below the bumpers. Everything mounted there bends the same way. */
function bend([x, y, z]: Point): Point {
  const low = 1.1 * Math.max(0, 0.5 - y) ** 2, bow = 0.032 * (1 - Math.min(1, (x / 0.76) ** 2));
  if (z > 1.2) return [x, y, z + ((z - 1.2) / (NOSE - 1.2)) ** 2 * (bow - low)];
  if (z < -1.2) return [x, y, z - ((z + 1.2) / (TAIL + 1.2)) ** 2 * (bow - low + (y - 0.7) * 0.16)];
  return [x, y, z];
}
/** Half width of the body, a soft barrel from sill to belt. */
const half = (z: number, y: number) => 0.776 - 0.034 * (Math.max(0, Math.abs(z) - 1.1) / 0.9) ** 2 - quarter(CORNER, toEnd(z)) - (y > 0.62 ? 0.02 * (y - 0.62) + 0.4 * (y - 0.62) ** 2 : 0.26 * (0.62 - y) ** 2);
const shoulder = (z: number) => 0.92 - (z > 0.7 ? 0.075 * ((z - 0.7) / 1.28) ** 1.5 : z < -1 ? 0.03 * ((-1 - z) / 1.04) ** 1.5 : 0) - quarter(ROLL, toEnd(z));
/** Lower edge of the flank: the sill, or the arch above a wheel. */
function edge(z: number) {
  const sill = SHAPE.sill + 0.05 * smoothstep(Math.abs(z), 1.5, 1.95);
  for (const axle of SPEC.axles) { const d = Math.abs(z - axle); if (d < ARCH) return Math.max(sill, SPEC.wheelRadius + Math.sqrt(ARCH ** 2 - d * d)); }
  return sill;
}
/** Flank of the car's left. From 1 to 2, `v` rolls over into the bonnet. */
const flank: Surface = (z, v) => {
  const top = shoulder(z) - ROLL, a = (Math.max(0, v - 1) * Math.PI) / 2;
  return bend(v <= 1 ? [half(z, lerp(edge(z), top, v)), lerp(edge(z), top, v), z] : [half(z, top) - ROLL * (1 - Math.cos(a)), top + ROLL * Math.sin(a), z]);
};
/** The same flank by height. */
const wall: Surface = (z, y) => bend([half(z, y), y, z]);
/** Rise of the bonnet and the boot towards the middle, with the pressed step along the bonnet. */
const crown = (s: number, z: number) => 0.03 * (1 - s * s) ** 2 + (z > 0 ? 0.008 * smoothstep(0.62 - Math.abs(s), 0, 0.05) * smoothstep(z, 0.85, 1.05) : 0);
/** Bonnet and boot: `s` runs from side to side, -1 to 1. */
const deck: Surface = (s, z) => bend([s * (half(z, shoulder(z) - ROLL) - ROLL), shoulder(z) + crown(s, z), z]);
/** Flat end at the nose or the tail; from 1 to 2, `v` rolls over into the deck. */
const end = (z: number): Surface => (s, v) => {
  const top = shoulder(z) - ROLL, a = (Math.max(0, v - 1) * Math.PI) / 2;
  return bend(v <= 1 ? [s * half(z, lerp(edge(z), top, v)), lerp(edge(z), top, v), z] : [s * (half(z, top) - ROLL * (1 - Math.cos(a))), top + (ROLL + crown(s, z)) * Math.sin(a), z]);
};

/** Cabin by height: from 0 to 1 the windows, from 1 to 2 the turn into the roof. */
function rim(t: number) {
  const top = SHAPE.roof - EAVE, k = clamp(t, 0, 1), q = Math.max(0, t - 1), turn = (a: number, c: number, e: number) => (1 - q) ** 2 * a + 2 * q * (1 - q) * c + q * q * e;
  const wide = lerp(0.682, 0.588, k) + 0.012 * Math.sin(k * Math.PI), front = lerp(0.7, 0.335, k), back = lerp(-1.13, -0.845, k);
  if (t <= 1) return { y: lerp(BELT, top, t), wide, front, back };
  return { y: turn(top, SHAPE.roof, SHAPE.roof), wide: turn(wide, wide - 0.02, wide - 0.075), front: turn(front, front - 0.047, front - 0.12), back: turn(back, back + 0.037, back + 0.12) };
}
const side: Surface = (z, t) => { const { wide, y } = rim(t); return [wide, y, z]; };
const screen = (way: 1 | -1): Surface => (s, t) => {
  const { wide, y, front, back } = rim(t);
  return [s * (wide - PILLAR), y, (way > 0 ? front : back) + way * 0.05 * (1 - s * s) ** 2];
};
const pillar = (way: 1 | -1): Surface => (a, t) => {
  const { wide, y, front, back } = rim(t);
  return [wide - PILLAR + PILLAR * Math.cos(a), y, way > 0 ? front - PILLAR + PILLAR * Math.sin(a) : back + PILLAR - PILLAR * Math.sin(a)];
};
/** Upright lines along the cabin side: rear pillar, rear window, middle pillar, front window, front pillar. */
const line = (belt: number, roof: number) => (t: number) => lerp(belt, roof, t);
const LINES = [(t: number) => rim(t).back + PILLAR, line(-0.95, -0.735), line(-0.255, -0.24), line(-0.165, -0.165), line(0.585, 0.222), (t: number) => rim(t).front - PILLAR];

const mirrored = (p: Point, s: number): Point => [p[0] * s, p[1], p[2]];
const both = (at: Surface, s: number): Surface => (u, v) => mirrored(at(u, v), s);

/** Curved shell with its glass, seals and chrome. */
function shell(k: Kit) {
  const paint = (at: Surface, us: number[], vs: number[], out: Point, name: Paint = "Pearl", color = WHITE) => k.lay(name, panel(at, us, vs, out), color);
  const round = spread(0, Math.PI / 2, 6).map((a) => CORNER * (1 - Math.cos(a)));
  const zs = [...spread(TAIL + 0.06, NOSE - 0.06, 26), ...round.map((d) => TAIL + d), ...round.map((d) => NOSE - d)].filter((z) => SPEC.axles.every((axle) => Math.abs(z - axle) > ARCH + 0.01));
  for (const axle of SPEC.axles) for (let i = 0; i <= 16; i++) zs.push(axle - Math.cos((i / 16) * Math.PI) * ARCH * 0.9995);
  zs.sort((a, b) => a - b);
  const across = [0, 0.15, 0.3, 0.45, 0.555, 0.58, 0.605, 0.63, 0.72, 0.82, 0.92, 1], whole = [...across.slice(1).map((s) => -s).reverse(), ...across];
  const up = [...spread(0, 1, 7), 1.2, 1.4, 1.6, 1.8, 2];
  for (const s of [1, -1]) {
    paint(both(flank, s), zs, up, [s, 0.2, 0]);
    // Shelf beside the cabin
    paint((z, v) => { const p = flank(z, 2); return [s * lerp(p[0], 0.62, v), p[1], z]; }, spread(-1.09, 0.66, 8), [0, 1], [0, 1, 0]);
    const cabin = both(side, s), strip = (a: (t: number) => number, b: (t: number) => number): Surface => (u, t) => cabin(lerp(a(t), b(t), u), t);
    const tall = spread(0, 1, 6);
    for (const i of [0, 2, 4]) paint(strip(LINES[i], LINES[i + 1]), [0, 1], tall, [s, 0, 0]);
    paint(strip(LINES[0], LINES[5]), spread(0, 1, 8), spread(1, 2, 6), [s, 1, 0]);
    for (const way of [1, -1] as const) paint(both(pillar(way), s), spread(0, Math.PI / 2, 6), [...tall, ...spread(1, 2, 6).slice(1)], [s, 0.4, way]);
    for (const i of [1, 3]) for (const vs of [[0, 0.055], [0.95, 1]]) paint(strip(LINES[i], LINES[i + 1]), [0, 1], vs, [s, 0, 0]);
    for (const i of [1, 3]) opening(k, strip(LINES[i], LINES[i + 1]), [0, 1, 0.055, 0.95], [i === 1 ? 0.6 : 0.56, 0.4], [s, 0, 0], tall, 0.045);
    // Rain gutter: up the front pillar, along the roof and down behind the rear window
    const post = (t: number) => lerp(LINES[4](t), LINES[5](t), 0.72), gutter: [number, number][] = [...spread(0.03, 0.9, 6).map((t): [number, number] => [post(t), t]), [post(0.96) - 0.012, 0.97], [post(1) - 0.05, 1.0], ...spread(0.1, -0.7, 8).map((z): [number, number] => [z, 1.0]), [-0.765, 0.985], ...spread(0.93, 0.72, 2).map((t): [number, number] => [LINES[1](t) - 0.045, t])];
    k.lay("Alloy", moulding(gutter.map(([z, t]) => cabin(z, t)), gutter.map(([z, t]) => facing(cabin, z, t, [s, 0, 0])), bead(0.013, 0.012)));
  }
  paint(deck, whole, [0.66, 0.8, 0.95, 1.1, 1.3, 1.5, 1.7, 1.85, ...round.map((d) => NOSE - d).reverse()], [0, 1, 0.3]);
  paint(deck, whole, [...round.map((d) => TAIL + d), ...spread(TAIL + 0.07, -1.08, 7)], [0, 1, -0.3]);
  for (const [z, way] of [[NOSE, 1], [TAIL, -1]] as const) {
    paint(end(z), whole, up, [0, 0, way]);
    const cabin = screen(way);
    for (const vs of [[0, 0.06], [0.95, 1], spread(1, 2, 6)]) paint(cabin, spread(-1, 1, 14), vs, [0, 0.4, way]);
    opening(k, cabin, [-1, 1, 0.06, 0.95], [1.1, way > 0 ? 0.52 : 0.46], [0, 0.4, way], spread(-1, 1, 14), 0.06);
  }
  // Roof, from its rim to the middle
  const loop: Point[] = [], turn = spread(0, Math.PI / 2, 6), { front, back } = rim(2);
  for (const z of spread(back + PILLAR, front - PILLAR, 8)) loop.push(side(z, 2));
  for (const a of turn.slice(1)) loop.push(pillar(1)(a, 2));
  for (const s of spread(1, -1, 14).slice(1)) loop.push(screen(1)(s, 2));
  for (const a of [...turn].reverse().slice(1)) loop.push(mirrored(pillar(1)(a, 2), -1));
  for (const z of spread(front - PILLAR, back + PILLAR, 8).slice(1)) loop.push(mirrored(side(z, 2), -1));
  for (const a of turn.slice(1)) loop.push(mirrored(pillar(-1)(a, 2), -1));
  for (const s of spread(-1, 1, 14).slice(1)) loop.push(screen(-1)(s, 2));
  for (const a of [...turn].reverse().slice(1, -1)) loop.push(pillar(-1)(a, 2));
  loop.push(loop[0]);
  const middle = (front + back) / 2, dome: Surface = (i, q) => { const n = Math.min(loop.length - 2, Math.floor(i)), f = i - n, a = loop[n], b = loop[n + 1]; return [lerp(a[0], b[0], f) * q, SHAPE.roof + 0.034 * (1 - q * q) ** 1.6, middle + (lerp(a[2], b[2], f) - middle) * q]; };
  paint(dome, loop.map((_, i) => i), [1, 0.9, 0.75, 0.55, 0.35, 0.15, 0.002], [0, 1, 0]);
  // Under the floor, behind the wheels and in the engine bay it is dark
  k.box("Graphite", 1.04, 0.16, NOSE - TAIL - 0.36, 0, SHAPE.sill + 0.12, (NOSE + TAIL) / 2, 0x55555a);
  for (const [from, to] of [[0.72, NOSE - 0.14], [TAIL + 0.14, -1.12]]) k.box("Graphite", 1.0, 0.3, to - from, 0, 0.55, (from + to) / 2, 0x55555a);
  for (const s of [1, -1]) for (const axle of SPEC.axles)
    paint((a, deep) => [s * lerp(0.745, 0.5, deep), SPEC.wheelRadius + Math.sin(a) * ARCH, axle + Math.cos(a) * ARCH], spread(-0.1, Math.PI + 0.1, 14), [0, 1], [0, -1, 0], "Graphite", 0x3a3a3e);
}

/** Everything bolted to the shell. */
function trim(k: Kit) {
  /** Puts something made to face +Z on the nose (1) or the tail (-1), and bends it with the bodywork. */
  const mount = (name: Paint, geo: T.BufferGeometry, way: 1 | -1, x: number, y: number, z = 0, color: T.ColorRepresentation = WHITE) => {
    if (way < 0) geo.rotateY(Math.PI);
    geo.translate(x, y, way > 0 ? NOSE + z : TAIL - z);
    const p = geo.getAttribute("position");
    for (let i = 0; i < p.count; i++) p.setXYZ(i, ...bend([p.getX(i), p.getY(i), p.getZ(i)]));
    k.lay(name, geo, color);
  };
  const bar = (w: number, h: number, d: number) => new T.BoxGeometry(w, h, d, Math.ceil(w / 0.1));

  // Nose: one chrome frame round both lamps and a fine black grille
  const y = 0.694;
  mount("Graphite", pad(1.4, 0.226, 0.03, 0.006), 1, 0, y, 0, 0x4a4a4f);
  mount("Alloy", frame(1.41, 0.236, 0.034, 0.02, 0.022), 1, 0, y, 0.002);
  mount("Alloy", frame(0.8, 0.158, 0.022, 0.013, 0.014), 1, 0, y, 0.008);
  for (let i = 0; i < 7; i++) mount("Graphite", bar(0.785, 0.005, 0.012), 1, 0, y - 0.06 + i * 0.02, 0.012, 0xf4f4f8);
  for (let i = 0; i < 27; i++) mount("Graphite", new T.BoxGeometry(0.004, 0.142, 0.01), 1, -0.377 + i * 0.029, y, 0.011, 0xd8d8dc);
  mount("Alloy", pad(0.036, 0.086, 0.01, 0.022), 1, 0, y, 0.004);
  mount("Tail", pad(0.018, 0.056, 0.006, 0.026), 1, 0, y, 0.004);
  for (const x of [0.555, -0.555]) {
    mount("Alloy", pad(0.25, 0.178, 0.04, 0.01), 1, x, y, 0.004, 0x9a9da3);
    mount("Lens", pad(0.232, 0.16, 0.034, 0.014, 0.016), 1, x, y, 0.004);
    mount("Alloy", frame(0.238, 0.166, 0.036, 0.014, 0.02), 1, x, y, 0.008);
    // Flutes pressed into the glass
    for (let i = -4; i <= 4; i++) mount("Lens", new T.BoxGeometry(0.0035, 0.13, 0.004), 1, x + i * 0.022, y, 0.018 + 0.014 * (1 - (i / 5) ** 2), 0xb9c4cc);
    // Lights under the bumper: amber outside, clear inside
    const s = Math.sign(x);
    mount("Alloy", pad(0.19, 0.066, 0.016, 0.03), 1, s * 0.525, 0.368, 0.03);
    mount("Amber", pad(0.108, 0.054, 0.012, 0.036, 0.008), 1, s * 0.56, 0.368, 0.03);
    mount("Lens", pad(0.058, 0.054, 0.012, 0.036, 0.008), 1, s * 0.472, 0.368, 0.03);
  }
  // Tail: satin panel between long low lamps, with the filler cap on it
  const q = 0.718;
  mount("Alloy", pad(1.35, 0.15, 0.02, 0.006), -1, 0, q, 0, 0xcfc9ba);
  mount("Alloy", frame(1.36, 0.158, 0.022, 0.016, 0.018), -1, 0, q, 0.002);
  mount("Graphite", pad(1.32, 0.034, 0.01, 0.005), -1, 0, 0.608, 0, 0x77777c);
  mount("Alloy", bar(1.32, 0.007, 0.01), -1, 0, 0.63, 0.003);
  for (const x of [0.55, -0.55]) {
    mount("Graphite", pad(0.222, 0.13, 0.016, 0.008), -1, x, q, 0.004);
    mount("Tail", pad(0.206, 0.114, 0.012, 0.018, 0.01), -1, x, q, 0.004);
    for (const h of [-0.028, 0, 0.028]) mount("Tail", new T.BoxGeometry(0.19, 0.003, 0.004), -1, x, q + h, 0.028, 0xa08888);
    mount("Alloy", new T.BoxGeometry(0.004, 0.112, 0.004), -1, x - Math.sign(x) * 0.035, q, 0.029, 0xcfcfd4);
    mount("Alloy", frame(0.216, 0.124, 0.015, 0.009, 0.014), -1, x, q, 0.008);
  }
  for (const [r, deep, color] of [[0.05, 0.02, 0xffffff], [0.04, 0.024, 0x9b9ca0], [0.034, 0.028, 0xffffff], [0.022, 0.031, 0xa8a9ae], [0.016, 0.034, 0xffffff]]) mount("Alloy", dot(r, deep), -1, -0.3, q, 0.004, color);
  mount("Alloy", dot(0.017, 0.012), -1, 0, q + 0.005, 0.004);
  mount("Graphite", dot(0.009, 0.015), -1, 0, q + 0.005, 0.004);

  // Bumpers: one pressed blade that wraps round each end, with rubber faced overriders
  const blade: [number, number][] = [[-0.037, -0.004], [-0.036, 0.008], [-0.026, 0.013], [-0.004, 0.018], [0.004, 0.018], [0.026, 0.013], [0.036, 0.008], [0.037, -0.004], [0.028, -0.012], [-0.028, -0.012]];
  for (const way of [1, -1] as const) {
    const h = way > 0 ? 0.452 : 0.47, z0 = way > 0 ? NOSE + 0.066 : -TAIL + 0.066, from = way > 0 ? 1.62 : 1.56, r = 0.075, wide = 0.803, quarterTurn = spread(0, Math.PI / 2, 7);
    const right: Point[] = [[wide - 0.022, h, from], [wide - 0.012, h, from + 0.06], [wide - 0.004, h, from + 0.16], [wide, h, from + 0.28], ...quarterTurn.map((a): Point => [wide - r + r * Math.cos(a), h, z0 - r + r * Math.sin(a)]), ...[0.62, 0.5, 0.38, 0.25, 0.12].map((x): Point => [x, h, z0 + 0.032 * (1 - (x / 0.728) ** 2)])];
    const path = [...right, [0, h, z0 + 0.032] as Point, ...[...right].reverse().map((p) => mirrored(p, -1))].map(([x, up, z]): Point => [x, up, z * way]);
    const normals = path.map((_, i): Point => { const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], n = new T.Vector3(b[2] - a[2], 0, a[0] - b[0]).normalize(); if (n.x * path[i][0] + n.z * path[i][2] < 0) n.negate(); return [n.x, 0, n.z]; });
    // Seen from outside, the crease of the blade is above its middle
    k.lay("Alloy", moulding(path, normals, blade, { closed: true }));
    for (const s of [1, -1]) {
      const x = s * (way > 0 ? 0.35 : 0.47), post = cushion(rounded(0.06, 0.2, 0.026), [[0.96, -0.03], [1, 0.012], [0.95, 0.03], [0.7, 0.04], [0.01, 0.043]]), face = cushion(rounded(0.032, 0.15, 0.014), [[1, 0.03], [1, 0.045], [0.8, 0.05], [0.01, 0.052]]);
      for (const [name, geo] of [["Alloy", post], ["Graphite", face]] as const) {
        if (way < 0) geo.rotateY(Math.PI);
        k.lay(name, geo.translate(x, h, way * (z0 + 0.05)));
      }
      // Irons that carry it, and the bracket of the plate
      k.box("Graphite", 0.04, 0.03, 0.12, x, h, way * (z0 - 0.05));
    }
    k.box("Graphite", 0.36, 0.05, 0.05, 0, 0.35, way > 0 ? 2.025 : -2.05);
  }

  for (const s of [1, -1]) {
    const at = both(wall, s), out: Point = [s, 0, 0], along = (points: [number, number][], profile: [number, number][], name: Paint = "Alloy", color = WHITE) =>
      k.lay(name, moulding(points.map(([z, h]) => at(z, h)), points.map(([z, h]) => facing(at, z, h, out)), profile), color);
    // Bright line from lamp to lamp
    along(spread(TAIL + 0.03, NOSE - 0.03, 34).map((z) => [z, 0.768 + 0.012 * smoothstep(-z, 0.4, 2)]), bead(0.013, 0.008));
    // Polished sill between the wheels, with a fold along its top
    const [from, to] = [SPEC.axles[0] + ARCH + 0.02, SPEC.axles[1] - ARCH - 0.02];
    k.lay("Alloy", panel(raised(at, out, 0.007), spread(from, to, 8), spread(0.243, 0.358, 3), out), 0xe2dfd8);
    along(spread(from, to, 8).map((z) => [z, 0.358]), bead(0.012, 0.014));
    along(spread(from, to, 8).map((z) => [z, 0.262]), bead(0.007, 0.012), "Alloy", 0xc9c7c2);
    for (const axle of SPEC.axles) along(spread(-0.1, Math.PI + 0.1, 26).map((a) => [axle + Math.cos(a) * (ARCH + 0.005), SPEC.wheelRadius + Math.sin(a) * (ARCH + 0.005)]), bead(0.016, 0.011));
    // Gaps of the doors, up to the glass
    const skin = raised(both(flank, s), [s, 0.3, 0], 0.003);
    for (const z of [-0.86, SPEC.door.back, SPEC.door.front]) k.lay("Seam", panel((u, v) => skin(z + u, v), [-0.0035, 0.0035], [...spread(z < -0.8 ? 0.02 : 0.05, 1, 8), 1.25, 1.5, 1.75, 2], [s, 0.3, 0]), 0x777777);
    // Handles: a bowed grip over a small plate, with the lock beside it
    for (const z of [-0.86, SPEC.door.back]) {
      const grip = spread(0, 1, 8).map((t): [number, number, number] => [z + 0.05 + t * 0.135, 0.836, 0.007 + 0.021 * Math.sin(t * Math.PI) ** 0.5]);
      k.lay("Alloy", moulding(grip.map(([a, b, lift]) => raised(at, out, lift)(a, b)), grip.map(([a, b]) => facing(at, a, b, out)), [[-0.009, -0.003], [-0.008, 0.005], [0, 0.008], [0.008, 0.005], [0.009, -0.003]], { closed: true }));
      const [x, h, q] = raised(at, out, 0.001)(z + 0.118, 0.836), [lx, lh, lz] = raised(at, out, 0.001)(z + 0.075, 0.803);
      k.lay("Alloy", pad(0.15, 0.024, 0.01, 0.004).rotateY((s * Math.PI) / 2).translate(x, h, q), 0xa9abb0);
      k.lay("Alloy", dot(0.009, 0.005).rotateY((s * Math.PI) / 2).translate(lx, lh, lz));
    }
    // Repeater on the wing
    const [x, h, z] = at(1.74, 0.715);
    k.lay("Alloy", pad(0.098, 0.04, 0.012, 0.006).rotateY((s * Math.PI) / 2).translate(x, h, z));
    k.lay("Amber", pad(0.086, 0.028, 0.01, 0.012, 0.005).rotateY((s * Math.PI) / 2).translate(x, h, z));
    // Vent panes: an upright bar in each window
    for (const [low, high] of [[0.4, 0.24], [-0.7, -0.62]]) {
      const bars = spread(0.06, 0.945, 5);
      k.lay("Alloy", moulding(bars.map((t) => mirrored(side(lerp(low, high, t), t), s)), bars.map((t) => facing(both(side, s), lerp(low, high, t), t, out)), bead(0.013, 0.008)));
    }
    // Round chrome mirror on a bent stalk
    const [mx, my, mz] = [s * 0.845, 1.015, 0.6], stalk = new T.CatmullRomCurve3([new T.Vector3(s * 0.715, 0.915, 0.63), new T.Vector3(s * 0.765, 0.955, 0.625), new T.Vector3(mx - s * 0.02, my - 0.035, mz + 0.012)]);
    k.lay("Alloy", new T.TubeGeometry(stalk, 8, 0.0075, 7));
    k.lay("Alloy", new T.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(0.068, 0.068, 0.045).translate(mx, my, mz));
    k.lay("Alloy", dot(0.068, 0.006).rotateY(Math.PI).translate(mx, my, mz));
    k.lay("Graphite", dot(0.058, 0.009).rotateY(Math.PI).translate(mx, my, mz), 0xffffff);
    // Shut lines of the bonnet and the boot
    const top = raised(deck, [0, 1, 0], 0.003);
    for (const [share, a, b] of [[0.87, 0.87, 1.945], [0.85, -2.01, -1.24]]) k.lay("Seam", panel((u, v) => top(s * share + u, v), [-0.0045, 0.0045], spread(a, b, 12), [0, 1, 0]), 0x777777);
    // Washer jets
    k.lay("Alloy", dot(0.009, 0.01, 0.004, 3).rotateX(-Math.PI / 2).translate(...deck(s * 0.3, 0.9)));
  }
  const top = raised(deck, [0, 1, 0], 0.003);
  k.lay("Seam", panel((u, v) => top(u, v + 0.87), spread(-0.87, 0.87, 18), [-0.003, 0.003], [0, 1, 0]), 0x777777);
  // Air intake in front of the windscreen
  for (let i = -9; i <= 9; i++) k.lay("Graphite", panel((u, v) => top(i * 0.055 + u, v), [-0.017, 0.017], [0.822, 0.838], [0, 1, 0]));
  // Aerial on the wing
  k.lay("Alloy", new T.CylinderGeometry(0.0018, 0.003, 0.62, 5).translate(0, 0.31, 0).rotateX(-0.42).translate(...deck(-0.93, 1.02)));
  k.lay("Graphite", dot(0.014, 0.014, 0.006, 3).rotateX(-Math.PI / 2).translate(...deck(-0.93, 1.02)));
  // Slats behind the rear window, held by two bands
  const blind = raised(screen(-1), [0, 0.4, -1], -0.002);
  for (let i = 0; i < 11; i++) k.lay("Roof", panel(blind, spread(-0.93, 0.93, 12), [0.115 + i * 0.073, 0.115 + i * 0.073 + 0.047], [0, 0.4, -1]), i % 2 ? 0xf2f2f2 : WHITE);
  const bands = raised(screen(-1), [0, 0.4, -1], 0.0005);
  for (const s of [-0.42, 0.42]) k.lay("Roof", panel((u, t) => bands(s * (1.12 - 0.2 * t) + u, t), [-0.018, 0.018], spread(0.1, 0.91, 4), [0, 0.4, -1]));
  // Two chrome tailpipes
  const { x, y: low, z } = SPEC.exhaust;
  k.lay("Graphite", new T.CylinderGeometry(0.024, 0.024, 0.5, 10).rotateX(Math.PI / 2).translate(x, low + 0.01, z + 0.36), 0x9a9a9e);
  for (const s of [1, -1]) {
    k.lay("Alloy", new T.CylinderGeometry(0.024, 0.021, 0.17, 14, 1, true).rotateX(-Math.PI / 2).translate(x + s * 0.028, low, z + 0.075));
    k.lay("Graphite", new T.CircleGeometry(0.022, 12).rotateY(Math.PI).translate(x + s * 0.028, low, z + 0.01), 0x202022);
  }
}

/** Whitewall tyres with soft shoulders, and chrome covers with fine fins round a domed cap. */
function finnedWheels(root: T.Object3D, materials: ReturnType<typeof materialSet>) {
  const { axles, wheelRadius: r } = SPEC, h = 0.086, sides = 36;
  for (const [end, z] of [["R", axles[0]], ["F", axles[1]]] as const) for (const [name, s] of [["L", 1], ["R", -1]] as const) {
    const k = kit(), node = new T.Object3D(), turn = (name: Paint, profile: [number, number][], color = WHITE) => k.lay(name, turned(profile.map(([a, out]) => [a * r, out]), sides, s), color);
    turn("Rubber", [[0.66, -h], [0.9, -h], [0.965, -h * 0.86], [0.995, -h * 0.6], [1, 0], [0.995, h * 0.6], [0.965, h * 0.86], [0.92, h], [0.875, h + 0.003]]);
    turn("Roof", [[0.878, h + 0.002], [0.872, h + 0.005], [0.835, h + 0.005], [0.829, h + 0.002]]);
    turn("Rubber", [[0.832, h + 0.003], [0.76, h + 0.002], [0.66, h - 0.006]]);
    turn("Alloy", [[0.7, h - 0.004], [0.69, h + 0.007], [0.655, h + 0.01], [0.62, h + 0.006], [0.6, h - 0.006]]);
    turn("Graphite", [[0.61, h - 0.006], [0.4, h - 0.003], [0.2, h]], 0xd0d0d4);
    for (let i = 0; i < 30; i++) k.lay("Alloy", new T.CylinderGeometry(r * 0.028, r * 0.013, r * 0.37, 4, 1, true).translate(0, r * 0.42, 0).rotateX((i / 30) * Math.PI * 2).translate(s * (h + 0.0005), 0, 0));
    turn("Alloy", [[0.255, h - 0.002], [0.25, h + 0.01], [0.225, h + 0.013], [0.205, h + 0.01]]);
    turn("Alloy", [[0.2, h + 0.008], [0.185, h + 0.02], [0.13, h + 0.031], [0.06, h + 0.036], [0, h + 0.037]]);
    k.build(materials, node);
    node.name = "Wheel" + end + name;
    node.position.set(s * (0.762 - h), r, z);
    root.add(node);
  }
}

/** Paykan Javanan, the sporting one of the family, after the photographs in docs/references. Rare by now and well looked after. */
export function buildJavanan(color: T.ColorRepresentation) {
  const root = new T.Object3D(), k = kit(), materials = materialSet(color);
  materials.Pearl.roughness = 0.34;
  materials.Alloy.roughness = 0.2;
  materials.Alloy.color.set(0xa9afb7);
  materials.Lens.color.set(0xc3cdd4);
  // Cream for the slats of the blind and the walls of the tyres
  materials.Roof.color.set(0xe2dac6);
  shell(k);
  trim(k);
  interior(k, SHAPE, 0x3e434b, 0x6b717a, false);
  woodenCabin(k, SHAPE);
  finnedWheels(root, materials);
  k.build(materials, root);
  const ink = new T.Color(color).getHSL({ h: 0, s: 0, l: 0 }).l < 0.4 ? LOOK.paleInk : LOOK.ink, name = script("جوانان", ink), small = script("JAVANAN GT", ink, "italic 700 40px Georgia, serif");
  badge(root, name, 0.17, 0.064, -0.52, 0.832, bend([-0.52, 0.868, TAIL])[2] - 0.003, Math.PI);
  for (const s of [1, -1]) {
    badge(root, name, 0.19, 0.071, s * (half(0.86, 0.83) + 0.006), 0.832, 0.86, (s * Math.PI) / 2);
    badge(root, small, 0.115, 0.043, s * (rim(0.16).wide + 0.004), 0.985, -1.002, (s * Math.PI) / 2);
  }
  return root;
}

const WOOD = 0x8f4a20, VINYL = 0x3d454f;
/** What the Javanan has inside, after a photograph: a padded dashboard with two hooded dials, a radio panel, wood on the tunnel and the doors, and squares stitched into the seats. */
function woodenCabin(k: Kit, s: Shape) {
  const { seat, wheel } = s.spec, front = s.posts[s.posts.length - 1][0], back = s.posts[0][0], floor = s.sill + 0.17, half = s.cabin[0] - 0.05, face = front - 0.27;
  const vinyl = (w: number, h: number, d: number, x: number, y: number, z: number, color = VINYL, tilt = 0) => k.box("Upholstery", w, h, d, x, y, z, color, tilt);
  // Pad that rolls over the edge of the dashboard
  vinyl(2 * half - 0.04, 0.07, 0.22, 0, wheel.y + 0.035, front - 0.2, 0x4a5561, 0.06);
  vinyl(2 * half, 0.05, 0.05, 0, wheel.y + 0.02, face - 0.02, 0x556170, 0.7);
  vinyl(2 * half, 0.17, 0.06, 0, wheel.y - 0.09, face + 0.02);
  // Dials deep in round hoods, seen through the steering wheel
  for (const x of [-0.078, 0.078]) {
    const y = wheel.y + 0.035, z = face - 0.045;
    k.add("Upholstery", new T.CylinderGeometry(0.07, 0.066, 0.12, 18, 1, true).rotateX(Math.PI / 2).translate(seat.x + x, y, z + 0.01), 0x4a5561);
    k.disc("Upholstery", 0.066, 0.01, seat.x + x, y, z + 0.03, 0x0e0f11, "z", 18);
    for (let i = 0; i < 9; i++) { const a = -2.1 + i * 0.525; k.add("Upholstery", new T.BoxGeometry(0.004, 0.012, 0.004).translate(0, 0.05, 0).rotateZ(a).translate(seat.x + x, y, z + 0.024), 0xf1eee2); }
    k.add("Upholstery", new T.BoxGeometry(0.005, 0.045, 0.004).translate(0, 0.02, 0).rotateZ(x > 0 ? 1.5 : 0.7).translate(seat.x + x, y, z + 0.022), 0xf0762a);
  }
  // Satin panel in the middle: small gauges, a tray and the radio
  const px = 0.02, py = wheel.y - 0.075, pz = face - 0.02;
  k.box("Alloy", 0.27, 0.2, 0.02, px, py, pz);
  vinyl(0.245, 0.175, 0.02, px, py, pz - 0.005, 0x3a2a20);
  vinyl(0.09, 0.09, 0.01, px + 0.065, py + 0.035, pz - 0.014, 0x111214);
  for (const [dx, dy] of [[0.045, 0.055], [0.085, 0.055], [0.045, 0.017], [0.085, 0.017]]) k.disc("Upholstery", 0.013, 0.006, px + dx, py + dy, pz - 0.02, 0xc98a3a, "z", 10);
  vinyl(0.1, 0.07, 0.01, px - 0.055, py + 0.04, pz - 0.014, 0x17181b);
  k.box("Alloy", 0.2, 0.052, 0.016, px, py - 0.05, pz - 0.014);
  vinyl(0.11, 0.024, 0.01, px, py - 0.044, pz - 0.02, 0x9fc3cf);
  for (const dx of [-0.08, 0.08]) k.disc("Upholstery", 0.014, 0.022, px + dx, py - 0.05, pz - 0.026, 0x1a1b1e, "z", 12);
  // Glovebox with its lock, and the vent at the far end
  vinyl(0.36, 0.13, 0.012, -0.33, wheel.y - 0.08, face - 0.014, 0x343b44);
  k.disc("Alloy", 0.018, 0.014, -0.33, wheel.y - 0.05, face - 0.022, 0xffffff, "z", 12);
  k.box("Alloy", 0.09, 0.09, 0.01, -0.57, wheel.y - 0.08, face - 0.014, 0xc9ccd0);
  for (let i = 0; i < 6; i++) vinyl(0.076, 0.007, 0.008, -0.57, wheel.y - 0.113 + i * 0.013, face - 0.02, 0x101113);
  // Wooden tunnel with the gear lever in its rubber boot, and a small knob behind it
  const top = floor + 0.14;
  vinyl(0.2, 0.13, 0.95, 0, floor + 0.06, 0.02, 0x30353c);
  k.box("Upholstery", 0.15, 0.02, 0.3, 0, top, 0.24, WOOD);
  k.box("Upholstery", 0.13, 0.02, 0.32, 0, top, -0.09, 0x9a5426);
  k.add("Upholstery", new T.CylinderGeometry(0.026, 0.055, 0.05, 12).translate(0, top + 0.035, 0.18), 0x151619);
  const lever = (geo: T.BufferGeometry) => geo.rotateX(-0.42).translate(0, top + 0.05, 0.18);
  k.add("Alloy", lever(new T.CylinderGeometry(0.008, 0.008, 0.2, 8).translate(0, 0.1, 0)));
  k.add("Upholstery", lever(new T.CylinderGeometry(0.021, 0.014, 0.065, 10).translate(0, 0.22, 0)), 0xd0352c);
  k.disc("Alloy", 0.018, 0.02, 0, top + 0.018, -0.12, 0xe8e8e8, "y", 12);
  // Wood along the top of the doors. Only its inner side is drawn, so it does not hang in the air when a door opens
  for (const side of [1, -1]) {
    const x = side * (s.cabin[0] - 0.02), a = back + 0.04, b = front - 0.28, low = s.belt - 0.13, high = s.belt - 0.03;
    const strip = (y0: number, y1: number, z0: number, z1: number, color: number, inset = 0) => {
      const q = [[x - side * inset, y0, z1], [x - side * inset, y0, z0], [x - side * inset, y1, z0], [x - side * inset, y1, z1]] as [Point, Point, Point, Point];
      k.on("Cabin").quad(...(side > 0 ? q : [q[3], q[2], q[1], q[0]]) as typeof q, color);
    };
    strip(low, high, a, b, WOOD);
    for (let i = 0; i < 4; i++) strip(floor + 0.05 + i * 0.09, floor + 0.056 + i * 0.09, a, b, 0x4a4d53, 0.002);
  }
  // Squares stitched into the cushions
  for (const x of [seat.x, -seat.x]) for (let i = 0; i < 3; i++) {
    k.box("Upholstery", 0.3, 0.008, 0.008, x, seat.hip - 0.092 + i * 0.009, seat.z - 0.02 + i * 0.11, 0x6b717a, -0.08);
    k.box("Upholstery", 0.008, 0.008, 0.36, x + (i - 1) * 0.13, seat.hip - 0.094, seat.z + 0.07, 0x6b717a, -0.08);
  }
}
