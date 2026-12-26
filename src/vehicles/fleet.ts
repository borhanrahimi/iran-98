import * as T from "three";
import type { Block } from "../cities/city";
import { type CarSpec, GARAGE } from "./garage";
import { createScars, SCAR_SHADER } from "./damage";
import { buildPaykan } from "./classics";
import { black, chrome, type Form, type Lamp, type Look, Parts, person, span, type Style, through } from "./coachwork";
import { at } from "../environment/kit";
import { drawBlades, drawLion, drawRhombus, lettering, type Lettering } from "./badges";
import { frameWindows, LOOK, mirror, tinted, windows } from "./look";
import { faceted, type Point } from "../environment/lowpoly";
import { SKY } from "../environment/sky";
import { NIGHT } from "../environment/night";

const { lerp } = T.MathUtils;
const PAINT: Style = { gloss: 0.3 }, TRIM: Style = { gloss: 0.75 }, BRIGHT: Style = { gloss: 0.22 };
const darker = (paint: number, by: number) => new T.Color(paint).multiplyScalar(by).getHex();

/** Lamp with a bright bowl, a clear lens and a thin rim. */
function roundLamp(k: Parts, x: number, y: number, z: number, r: number, color = 0xeef3f5, lamp: Lamp = "head") {
  k.disc(r * 1.16, 0.035, x, y, z - 0.012, chrome, BRIGHT, 16).disc(r * 1.02, 0.01, x, y, z + 0.008, 0x8f979e, BRIGHT, 16);
  k.add(at(new T.SphereGeometry(r, 14, 4, 0, Math.PI * 2, 0, 0.9).rotateX(Math.PI / 2).scale(1.2, 1.2, 0.5), x, y, z - 0.014), color, { lamp, gloss: 0.08 });
}
/** Front seats, back bench, dashboard and steering wheel. */
function interior(k: Parts, { half, hip, seat, rear, dash, belt, cloth, bench = true }: { half: number; hip: number; seat: number; rear: number; dash: number; belt: number; cloth: number; bench?: boolean }) {
  const soft: Style = { gloss: 0.95 }, trim = 0x2a2b30, off = half * 0.46;
  k.box(half * 1.86, 0.03, dash - rear + 0.5, 0, hip - 0.24, (dash + rear) / 2, 0x26272b, soft);
  for (const s of [1, -1]) {
    k.box(0.46, 0.13, 0.48, s * off, hip - 0.13, seat + 0.08, cloth, soft).box(0.44, 0.56, 0.12, s * off, hip + 0.17, seat - 0.2, cloth, soft, -0.16).box(0.24, 0.13, 0.08, s * off, hip + 0.53, seat - 0.26, cloth, soft, -0.1);
    k.box(0.03, belt - hip, dash - rear - 0.1, s * (half - 0.05), (hip + belt) / 2 - 0.03, (dash + rear) / 2, darker(cloth, 0.75), soft);
  }
  if (bench) k.box(half * 1.6, 0.14, 0.44, 0, hip - 0.13, rear + 0.26, cloth, soft).box(half * 1.6, 0.52, 0.13, 0, hip + 0.15, rear + 0.02, cloth, soft, -0.2);
  k.box(half * 1.8, 0.17, 0.34, 0, belt - 0.05, dash, trim, soft).box(0.36, 0.07, 0.12, off, belt + 0.055, dash - 0.08, trim, soft);
  const wheel: Point = [off, hip + 0.33, seat + 0.45];
  k.add(at(new T.TorusGeometry(0.175, 0.014, 5, 16).rotateX(0.45), ...wheel), 0x17181b, { gloss: 0.6, loose: "steering" }).rod(wheel, [off, belt - 0.08, dash - 0.05], 0.03, trim);
  k.add(faceted(at(new T.BoxGeometry(0.34, 0.03, 0.02).rotateX(0.45), ...wheel)), 0x17181b, { loose: "steering" }).add(faceted(at(new T.CylinderGeometry(0.05, 0.05, 0.03, 8).rotateX(Math.PI / 2 + 0.45), ...wheel)), 0x202126, { loose: "steering" });
  return { place: [off, hip, seat] as Point, hands: [[wheel[0] + 0.165, wheel[1] + 0.02, wheel[2] - 0.02], [wheel[0] - 0.165, wheel[1] + 0.03, wheel[2] - 0.02]] as [Point, Point] };
}

type Nose = "round" | "square" | "slim" | "twin" | "big";
/** Measurements of a car in side view, in meters. `cabin` runs from the foot of the rear window over the roof to the foot of the windscreen. */
interface Saloon {
  half: number; back: number; front: number; belt: number; bonnet: number; boot: number; tail: number; nose: number; roof: number;
  cabin: [number, number, number, number];
  axles: number[]; wheel: number; rim: number; lamps: Nose; trim: "chrome" | "black" | "paint";
  /** Rear edge of each side window, from the back; the last one is the windscreen pillar. */
  doors: number[];
  narrow?: number; quarter?: number; top?: number; plate?: number;
}
const CARS = {
  /** Peugeot Pars, with a blue line along its bumpers. */
  pars: { half: 0.86, back: -2.24, front: 2.14, belt: 0.94, bonnet: 0.88, boot: 1.0, tail: 0.95, nose: 0.7, roof: 1.41, cabin: [-1.68, -1.0, 0.16, 1.06], axles: [-1.32, 1.36], wheel: 0.31, rim: 0xc3c7cc, lamps: "big", trim: "black", doors: [-0.98, -0.1] },
  /** Peugeot 405, the older sister of the Pars. */
  p405: { half: 0.85, back: -2.2, front: 2.12, belt: 0.95, bonnet: 0.9, boot: 0.98, tail: 0.92, nose: 0.68, roof: 1.42, cabin: [-1.62, -1.08, 0.12, 1.02], axles: [-1.32, 1.34], wheel: 0.3, rim: 0x8f959b, lamps: "slim", trim: "black", doors: [-0.96, -0.08], quarter: 0.18 },
  /** Hatchback with a steep tail, often in black before a hotel. */
  megane: { half: 0.87, back: -1.94, front: 1.86, belt: 0.99, bonnet: 0.93, boot: 1.02, tail: 1.0, nose: 0.72, roof: 1.48, cabin: [-1.86, -1.3, 0.12, 1.12], axles: [-1.24, 1.22], wheel: 0.32, rim: 0xb9bfc6, lamps: "big", trim: "paint", doors: [-0.94, 0.0], quarter: 0.34 },
  /** The Pride saloon, once every third car in the country: narrow and rounded, with deep dark bumpers and plain wheel covers. */
  pride: { half: 0.79, back: -1.95, front: 1.9, belt: 0.93, bonnet: 0.9, boot: 1.0, tail: 0.95, nose: 0.73, roof: 1.43, cabin: [-1.46, -0.98, 0.18, 0.98], axles: [-1.14, 1.19], wheel: 0.285, rim: 0x97939a, lamps: "big", trim: "black", doors: [-0.9, -0.1], quarter: 0.27, plate: 0.42 },
  samand: { half: 0.86, back: -2.22, front: 2.16, belt: 0.96, bonnet: 0.92, boot: 1.02, tail: 1.0, nose: 0.74, roof: 1.46, cabin: [-1.72, -1.02, 0.14, 1.08], axles: [-1.32, 1.36], wheel: 0.31, rim: 0xd3d6da, lamps: "big", trim: "paint", doors: [-1.02, -0.12] },
  renault: { half: 0.76, back: -1.72, front: 1.7, belt: 0.88, bonnet: 0.86, boot: 0.88, tail: 0.86, nose: 0.66, roof: 1.42, cabin: [-1.68, -1.26, 0.1, 0.72], axles: [-1.2, 1.12], wheel: 0.27, rim: 0xd9dbd8, lamps: "square", trim: "black", doors: [-0.55], quarter: 0.3 },
  tondar: { half: 0.86, back: -2.12, front: 2.06, belt: 0.99, bonnet: 0.95, boot: 1.06, tail: 1.02, nose: 0.76, roof: 1.55, cabin: [-1.66, -1.06, 0.3, 1.1], axles: [-1.3, 1.3], wheel: 0.31, rim: 0x9da2a8, lamps: "square", trim: "black", doors: [-0.98, 0.0] },
  jian: { half: 0.72, back: -1.9, front: 1.86, belt: 0.86, bonnet: 0.86, boot: 0.86, tail: 0.74, nose: 0.62, roof: 1.52, cabin: [-1.74, -0.98, 0.24, 0.66], axles: [-1.22, 1.2], wheel: 0.29, rim: 0xe6e2d4, lamps: "round", trim: "chrome", doors: [-1.0, -0.22], narrow: 0.36 },
  benz: { half: 0.88, back: -2.32, front: 2.28, belt: 0.95, bonnet: 0.93, boot: 0.98, tail: 0.94, nose: 0.82, roof: 1.42, cabin: [-1.56, -1.04, 0.2, 0.92], axles: [-1.38, 1.44], wheel: 0.32, rim: 0xd6d8da, lamps: "twin", trim: "chrome", doors: [-0.98, -0.08] },
  corolla: { half: 0.78, back: -2.02, front: 1.98, belt: 0.88, bonnet: 0.86, boot: 0.92, tail: 0.86, nose: 0.76, roof: 1.36, cabin: [-1.42, -0.8, 0.12, 0.74], axles: [-1.18, 1.24], wheel: 0.29, rim: 0xc9ccd0, lamps: "twin", trim: "chrome", doors: [-0.78, -0.04], top: 0x2a1f1a },
  tiba: { half: 0.8, back: -1.98, front: 1.9, belt: 0.95, bonnet: 0.92, boot: 1.03, tail: 1.0, nose: 0.7, roof: 1.46, cabin: [-1.56, -0.98, 0.2, 1.1], axles: [-1.18, 1.22], wheel: 0.28, rim: 0xb0b5bb, lamps: "slim", trim: "paint", doors: [-0.9, -0.04] },
  xantia: { half: 0.86, back: -2.12, front: 2.2, belt: 0.92, bonnet: 0.84, boot: 1.04, tail: 1.0, nose: 0.62, roof: 1.4, cabin: [-1.98, -0.94, 0.2, 1.16], axles: [-1.34, 1.4], wheel: 0.31, rim: 0xa9aeb5, lamps: "slim", trim: "paint", doors: [-1.02, -0.1] },
  vanet: { half: 0.8, back: -2.2, front: 1.98, belt: 0.88, bonnet: 0.86, boot: 0.62, tail: 0.6, nose: 0.78, roof: 1.42, cabin: [-0.34, -0.22, 0.24, 0.78], axles: [-1.32, 1.26], wheel: 0.3, rim: 0xdcd8cc, lamps: "square", trim: "chrome", doors: [] },
} satisfies Record<string, Saloon>;
type CarName = keyof typeof CARS;

/** The body of a car up to its roof: curved flanks, wheel arches, bonnet, boot, pillars, glass and seats. Shared by the saloons and the pickups. */
function bodywork(k: Parts, c: Saloon, paint: number, { sill = 0.27, cloth = 0x5c564e, driver }: { sill?: number; cloth?: number; driver?: Look }) {
  const { half, back, front, belt, roof, cabin: [rear, rearTop, frontTop, screen] } = c, arch = c.wheel + 0.05, hub = c.wheel;
  const shell: Form = {
    round: 0.09,
    front: (y) => front + 0.012 - 0.55 * (y - 0.5) ** 2, back: (y) => back - 0.02 + 0.35 * (y - 0.6) ** 2,
    x(z, y) {
      const nose = Math.max(0, (z - front + 0.75) / 0.75), tail = Math.max(0, (back + 0.6 - z) / 0.6);
      return half * (1 - 0.09 * nose * nose - 0.055 * tail * tail) * (1 - (y < 0.62 ? 0.3 : 0.24) * (y - 0.62) ** 2 - 0.05 * Math.max(0, y - 0.62));
    },
  };
  const top = through([[back, c.tail], [back + 0.12, c.tail + 0.012], [rear, c.boot], [rear + 0.001, belt], [screen - 0.001, belt], [screen, c.bonnet], [lerp(screen, front, 0.55), lerp(c.bonnet, c.nose, 0.34)], [lerp(screen, front, 0.88), lerp(c.bonnet, c.nose, 0.76)], [front, c.nose]]);
  const low = (z: number) => Math.max(sill, ...c.axles.map((axle) => { const d = Math.abs(z - axle); return d < arch ? hub + Math.sqrt(arch * arch - d * d) : sill; }));
  const stations = [...new Set([...span(back, front, 14), rear, screen, screen + 0.001, rear + 0.001, ...c.axles.flatMap((axle) => span(-1, 1, 10).map((t) => axle + Math.sin((t * Math.PI) / 2) * arch))])].sort((a, b) => a - b);
  // Two panels meet in a crease below the windows
  const crease = (z: number) => Math.max(low(z) + 0.012, Math.min(belt * 0.79, top(z) - 0.1));
  k.side(shell, stations, (z) => { const a = low(z), b = crease(z); return [a, lerp(a, b, 0.35), lerp(a, b, 0.75), b]; }, paint, PAINT);
  k.side(shell, stations, (z) => { const a = crease(z), b = Math.max(a + 0.01, top(z) - 0.035); return [a, lerp(a, b, 0.4), b]; }, paint, PAINT);
  k.arches(shell, c.axles, arch, hub, paint, sill);
  k.lid(shell, stations.filter((z) => z >= screen), top, 0.028, paint, PAINT).lid(shell, stations.filter((z) => z <= rear), top, 0.018, paint, PAINT);
  k.cap(shell, 1, [...span(0.3, c.nose - 0.035, 5), c.nose - 0.012], paint, PAINT).cap(shell, -1, [...span(0.3, c.tail - 0.035, 5), c.tail - 0.012], paint, PAINT);
  k.box(half * 1.7, 0.05, front - back - 0.3, 0, sill + 0.02, (front + back) / 2, 0x17181b, { gloss: 1 });

  // Cabin
  const cab = shell.x((rear + screen) / 2, belt) - 0.035, lean = c.narrow ?? 0.27, share = (y: number) => (y - belt) / (roof - 0.05 - belt);
  const house: Form = {
    round: 0.075,
    front: (y) => lerp(screen, frontTop, share(y)) + 0.01, back: (y) => lerp(rear, rearTop, share(y)) - 0.01,
    x: (_, y) => cab * (1 - lean * 0.8 * (y - belt) - lean * 0.5 * (y - belt) ** 2),
  };
  const eave = roof - 0.045, glassUp = [belt - 0.01, lerp(belt, eave, 0.33), lerp(belt, eave, 0.67), eave - 0.03], long = span(rear, screen, 8);
  const ledge = stations.filter((z) => z > rear && z < screen);
  for (const s of [1, -1]) k.sheet([0, 1].map((inner) => ledge.map((z): Point => [s * (inner ? cab - 0.05 : shell.x(z, belt - 0.035)), belt - (inner ? -0.004 : 0.035), z])), new T.Vector3(0, 1, 0), paint, PAINT);
  k.side(house, long, () => glassUp).cap(house, 1, glassUp, undefined, undefined, { from: -0.93, to: 0.93 }).cap(house, -1, glassUp, undefined, undefined, { from: -0.9, to: 0.9 });
  // Pillars, with a black seal along the glass
  const pillar = (a: (y: number) => number, w: number, color: number, lift: number) => { for (const s of [1, -1]) k.sheet([0, 1].map((e) => glassUp.map((y): Point => [s * (house.x(0, y) + lift), y, a(y) + e * w])), new T.Vector3(s, 0, 0), color, PAINT); };
  pillar((y) => house.front(y) - 0.15, 0.085, paint, 0.008);
  pillar((y) => house.back(y) + 0.06, c.quarter ?? 0.13, paint, 0.008);
  for (const z of c.doors) { pillar((y) => lerp(z, lerp(z, frontTop, 0.06), share(y)), 0.06, black, 0.006); }
  for (const [from, to] of [[0.9, 1], [-1, -0.9]]) k.cap(house, 1, glassUp, paint, PAINT, { from, to, steps: 3, lift: 0.006 }).cap(house, -1, glassUp, paint, PAINT, { from, to, steps: 3, lift: 0.006 });
  k.cap(house, 1, [belt - 0.012, belt + 0.03], black, TRIM, { lift: 0.008 }).cap(house, -1, [belt - 0.012, belt + 0.025], black, TRIM, { lift: 0.008 });
  k.side(house, long, () => [belt - 0.012, belt + 0.014], c.trim === "chrome" ? chrome : black, { gloss: 0.4 }, { lift: 0.01 });
  frameWindows(k, house, belt - 0.01, eave - 0.03, (y) => house.back(y) + 0.06 + (c.quarter ?? 0.13), (y) => house.front(y) - 0.15);
  k.side(house, span(rearTop - 0.12, frontTop + 0.1, 5), () => [eave - 0.045, eave - 0.012, eave + 0.012], c.top ?? paint, PAINT, { lift: 0.007 });
  k.cap(house, 1, [eave - 0.045, eave - 0.01], c.top ?? paint, PAINT, { lift: 0.006 }).cap(house, -1, [eave - 0.045, eave - 0.01], c.top ?? paint, PAINT, { lift: 0.006 });
  const middle = (rearTop + frontTop) / 2, reach = (frontTop - rearTop) / 2 + 0.03;
  k.lid({ ...house, round: 0.06 }, span(rearTop - 0.03, frontTop + 0.03, 6), (z) => eave + 0.03 - 0.03 * Math.abs((z - middle) / reach) ** 3, 0.026, c.top ?? paint, c.top ? { gloss: 0.9 } : PAINT, { edge: 0.03 });

  const seated = interior(k, { half: cab, hip: Math.min(belt - 0.36, roof - 0.93), seat: frontTop - 0.2, rear: rear + 0.32, dash: screen - 0.2, belt, cloth, bench: rearTop < frontTop - 0.8 });
  if (driver) person(k, driver, seated.place, { hands: seated.hands, lean: -0.13 });

  // Shut lines, handles and mirrors on stalks
  const line = darker(paint, 0.35), cut = (z: number) => k.side(shell, [z, z + 0.011], (q) => [Math.max(low(q), sill + 0.05), belt * 0.6, crease(q), belt - 0.045], line, TRIM, { lift: 0.003 });
  for (const z of [...c.doors, screen - 0.13]) cut(z);
  if (c.doors.length > 1) cut(rear + 0.42);
  for (const z of c.doors.length ? c.doors : [rear + 0.1]) for (const s of [1, -1]) k.box(0.026, 0.038, 0.14, s * (shell.x(z, belt - 0.13) + 0.008), belt - 0.13, z + 0.15, c.trim === "chrome" ? chrome : LOOK.frame, c.trim === "chrome" ? BRIGHT : TRIM);
  k.lid(shell, [screen + 0.05, screen + 0.062], top, 0.028, line, TRIM, { lift: 0.004, wide: 0.86 });
  for (const s of [1, -1]) {
    k.sheet([0.84, 0.853].map((u) => stations.filter((z) => z > screen + 0.05 && z < front - 0.12).map((z): Point => [s * u * shell.x(z, top(z) - 0.035), top(z) + 0.028 * (1 - u * u) + 0.004, z])), new T.Vector3(0, 1, 0), line, TRIM);
    const mz = screen - 0.24, mx = house.x(0, belt + 0.06);
    mirror(k, s, mx, belt + 0.06, mz);
    // Wipers lie along the foot of the windscreen
    k.rod([s * 0.42 - 0.2, belt + 0.045, screen + 0.025], [s * 0.42 + 0.17, belt + 0.075, screen + 0.0], 0.007, black, 0.007, { gloss: 0.6, loose: "wiper" });
  }
  return { shell, house, low, top, cab, crease };
}

/** A car worked out from its side view, so each make has its own outline, windows, lamps and trim. */
function saloon(name: CarName, paint: number, driver?: Look) {
  const c: Saloon = CARS[name], k = new Parts(), { half, back, front, belt, roof, cabin: [rear, rearTop, , screen] } = c, open = name === "vanet";
  const pride = name === "pride", { shell, house } = bodywork(k, c, paint, { driver, cloth: [0x5c564e, 0x3d4350, 0x6b5a48, 0x8a7d6a][name.length % 4] });
  const edge = c.trim === "chrome" ? chrome : c.trim === "black" ? LOOK.rubber : paint, shine: Style = { gloss: c.trim === "black" ? 0.7 : 0.25 }, [aft, fore] = c.axles, clear = c.wheel + 0.1;
  k.side(shell, span(aft + clear, fore - clear, 5), () => [0.5, 0.54, 0.58], c.trim === "chrome" ? edge : LOOK.rubber, c.trim === "chrome" ? shine : TRIM, { lift: 0.013 });
  k.side(shell, span(aft + clear, fore - clear, 5), () => [0.27, 0.33], pride ? darker(paint, 0.85) : 0x26272b, pride ? PAINT : TRIM, { lift: 0.004 });
  /** Closes the corner between a panel across an end, standing out by `lift`, and the one along the flank. */
  const corner = (end: 1 | -1, ys: number[], lift: number, flank: number, color: number, style: Style, sides = [1, -1]) => {
    for (const s of sides) k.sheet(ys.map((y) => {
      const z = (end > 0 ? shell.front(y) : shell.back(y)) - end * shell.round, w = shell.x(z, y);
      return [[s * (w + flank), y, z], [s * (w + lift * 0.6), y, z + end * lift]] as Point[];
    }), new T.Vector3(s, 0, 0), color, style);
  };
  // Bumpers wrap round to the wheels
  const bar = c.trim === "chrome" ? [0.385, 0.4, 0.45, 0.465] : pride ? [0.25, 0.29, 0.45, 0.545] : [0.31, 0.34, 0.44, 0.5];
  for (const [end, z] of [[1, front], [-1, back]] as const) {
    k.cap(shell, end, bar, edge, shine, { lift: 0.055, steps: 10 }).cap(shell, end, [bar[3] - 0.001, bar[3]], edge, shine, { lift: 0.055 });
    k.side(shell, end > 0 ? span(fore + clear, front, 3) : span(back, aft - clear, 3), () => bar, edge, shine, { lift: 0.033 });
    corner(end, bar, 0.055, 0.033, edge, shine);
    k.sheet([0, 1].map((inner) => span(-1, 1, 10).map((u): Point => { const w = shell.x(z - end * 0.09, bar[3]) + 0.033; return [u * w, bar[3], z + end * ((inner ? -0.03 : 0.065) - 0.09 * Math.abs(u) ** 3.4)]; })), new T.Vector3(0, 1, 0), edge, shine);
    k.box(0.56, 0.15, 0.03, 0, end > 0 ? 0.42 : c.plate ?? 0.62, z + end * (end > 0 ? 0.075 : 0.015), black);
  }
  const high = c.nose - 0.1, wide = c.lamps === "slim" || c.lamps === "big" ? 0.62 : c.lamps === "twin" ? 0.72 : 0.8;
  if (pride) {
    // Painted surround, two slats in the colour of the car and the red badge
    k.box(0.68, 0.135, 0.05, 0, high, front - 0.02, paint, PAINT).box(0.56, 0.088, 0.05, 0, high, front - 0.008, 0x101114, TRIM);
    for (const y of [-0.018, 0.018]) k.box(0.55, 0.014, 0.05, 0, high + y, front + 0.0, darker(paint, 0.92), PAINT);
    k.add(at(new T.SphereGeometry(0.042, 14, 8).scale(1.45, 1, 0.5), 0, high, front + 0.024), chrome, BRIGHT).add(at(new T.SphereGeometry(0.036, 14, 8).scale(1.45, 1, 0.6), 0, high, front + 0.029), 0xc9181c, BRIGHT);
  } else k.box(wide, 0.12, 0.05, 0, high, front - 0.012, 0x121316, TRIM);
  for (let i = 0; i < (pride ? 0 : 4); i++) k.box(wide - 0.02, 0.01, 0.05, 0, high - 0.042 + i * 0.028, front + 0.0, c.trim === "black" ? 0x55585e : chrome, BRIGHT);
  if (!pride) for (const y of [-0.062, 0.062]) k.box(wide + 0.02, 0.012, 0.056, 0, high + y, front, c.trim === "black" ? 0x3a3c41 : chrome, BRIGHT);
  if (name === "benz") {
    k.box(0.4, 0.24, 0.05, 0, c.nose - 0.08, front + 0.0, 0x1d1f23).box(0.44, 0.03, 0.07, 0, c.nose + 0.05, front + 0.0, chrome, BRIGHT);
    for (let i = 0; i < 9; i++) k.box(0.01, 0.2, 0.06, -0.176 + i * 0.044, c.nose - 0.08, front + 0.004, chrome, BRIGHT);
    k.add(at(new T.TorusGeometry(0.035, 0.005, 5, 14), 0, c.nose + 0.115, front - 0.02), chrome, BRIGHT);
    for (let i = 0; i < 3; i++) { const a = (i * Math.PI * 2) / 3; k.rod([0, c.nose + 0.115, front - 0.02], [Math.sin(a) * 0.034, c.nose + 0.115 + Math.cos(a) * 0.034, front - 0.02], 0.004, chrome); }
  }
  for (const s of [1, -1]) {
    const side: Lamp = s > 0 ? "left" : "right", w = shell.x(front - 0.09, high), skew = (geo: T.BufferGeometry) => geo.rotateY(s * 0.16);
    const lens = (bw: number, bh: number, x: number, y: number, z: number, color: number, lamp: Lamp, gloss = 0.12) => k.add(faceted(at(skew(new T.BoxGeometry(bw, bh, 0.05)), s * x, y, z)), color, { lamp, gloss });
    if (c.lamps === "round") roundLamp(k, s * (w - 0.17), c.nose + 0.05, front + 0.0, 0.095);
    else if (c.lamps === "twin") { for (const o of [0.14, 0.3]) roundLamp(k, s * (w - o), high, front - 0.0 - (o < 0.2 ? 0.012 : 0), 0.066); }
    else {
      // Bowl, clear lens and an amber corner
      const bw = c.lamps === "square" ? 0.26 : c.lamps === "big" ? 0.34 : 0.33, bh = c.lamps === "square" ? 0.15 : c.lamps === "big" ? 0.135 : 0.095, x = w - bw / 2 - 0.03;
      lens(bw + 0.02, bh + 0.02, x, high + 0.01, front - 0.026, pride ? darker(paint, 0.9) : 0x2a2c30, "none", 0.5);
      lens(bw, bh, x, high + 0.01, front - 0.018, 0xdfe7ec, "head");
      for (const o of c.lamps === "square" ? [0] : [-0.07, 0.07]) k.disc(bh * 0.38, 0.012, s * (x + o), high + 0.01, front + 0.013 - o * 0.3, 0x9aa5ad, BRIGHT).disc(bh * 0.2, 0.014, s * (x + o), high + 0.01, front + 0.018 - o * 0.3, 0xffffff, { lamp: "head", gloss: 0.05 });
      k.side(shell, [front - 0.2, front - 0.1], () => [high + 0.01 - bh / 2, high + 0.01 + bh / 2], pride ? 0xe6ddd2 : 0xf0962a, { lamp: side, gloss: 0.15 }, { sides: [s], lift: 0.008 });
      if (pride) k.disc(0.026, 0.02, s * (w - 0.055), high + 0.012, front - 0.0, 0xf07a1a, { lamp: side, gloss: 0.15 });
    }
    if (!pride) k.box(0.12, 0.05, 0.03, s * (w - 0.12), c.lamps === "twin" || c.lamps === "square" ? high - 0.12 : 0.36, front + (c.lamps === "twin" || c.lamps === "square" ? 0.0 : 0.045), 0xf09a2a, { lamp: side, gloss: 0.2 });
    k.side(shell, [screen + 0.05, screen + 0.11], () => [belt * 0.76, belt * 0.76 + 0.03], 0xf07a1a, { lamp: side, gloss: 0.2 }, { sides: [s], lift: 0.012 });
    // Tail lamps: upright on the hatchbacks, long on the big cars; red, amber and a clear one for reversing
    const tall = name === "renault" || name === "jian" || name === "xantia" || name === "megane", y = c.tail - (tall ? 0.16 : 0.13), tw = tall ? 0.12 : name === "pars" ? 0.44 : 0.32, th = tall ? 0.24 : 0.15, edgeX = shell.x(back + 0.09, y);
    const tailLamp = (from: number, to: number, y0: number, y1: number, color: number, lamp: Lamp) => k.cap(shell, -1, [y0, (y0 + y1) / 2, y1], color, { lamp, gloss: 0.14 }, { from: (s * from) / edgeX, to: (s * to) / edgeX, steps: 4, lift: 0.014 });
    if (pride) {
      // Broad block on the bumper: two reds side by side, and amber below the outer one
      const y0 = 0.565, y1 = 0.775, split = 0.632, a = edgeX - 0.33;
      tailLamp(a - 0.006, edgeX, y0 - 0.006, y1 + 0.006, 0x6e1519, "none");
      for (const [from, to, low, up, color, lamp] of [[a + 0.17, edgeX - 0.004, y0, split, LOOK.amber, side], [a + 0.17, edgeX - 0.004, split, y1, LOOK.red, "tail"], [a, a + 0.166, y0, y1, LOOK.deepRed, "tail"]] as const)
        k.cap(shell, -1, [low, (low + up) / 2, up], color, { lamp, gloss: 0.12 }, { from: (s * from) / edgeX, to: (s * to) / edgeX, steps: 3, lift: 0.02 });
      k.side(shell, [back + 0.09, back + 0.17], () => [split, y1], LOOK.red, { gloss: 0.12 }, { sides: [s], lift: 0.01 }).side(shell, [back + 0.09, back + 0.17], () => [y0, split], LOOK.amber, { gloss: 0.12 }, { sides: [s], lift: 0.01 });
      corner(-1, [split, y1], 0.02, 0.01, LOOK.red, { gloss: 0.12 }, [s]);
      corner(-1, [y0, split], 0.02, 0.01, LOOK.amber, { gloss: 0.12 }, [s]);
      // Mud flaps
      for (const [axle, far] of [[aft, 0.4], [fore, 0.38]]) k.box(0.17, 0.24, 0.012, s * (half - 0.1), 0.26, axle - far, 0x1b1c1f, { gloss: 1 });
    }
    if (!pride) tailLamp(edgeX - tw - 0.012, edgeX, y - th / 2 - 0.012, y + th / 2 + 0.012, 0x26272b, "none");
    if (!pride && tall) for (const [a, b, color, lamp] of [[-0.12, -0.05, 0xe9ecec, "none"], [-0.045, 0.02, LOOK.amber, side], [0.025, 0.12, LOOK.red, "tail"]] as const) k.cap(shell, -1, [y + a, y + b], color, { lamp, gloss: 0.12 }, { from: (s * (edgeX - tw)) / edgeX, to: (s * (edgeX - 0.01)) / edgeX, steps: 3, lift: 0.02 });
    else if (!pride) for (const [a, b, color, lamp] of [[0, 0.26, LOOK.amber, side], [0.28, 0.76, LOOK.red, "tail"], [0.78, 1, 0xe9ecec, "none"]] as const) k.cap(shell, -1, [y - th / 2, y, y + th / 2], color, { lamp, gloss: 0.12 }, { from: (s * (edgeX - tw * b)) / edgeX, to: (s * (edgeX - tw * a - 0.006)) / edgeX, steps: 3, lift: 0.02 });
  }
  k.pipe([[-half * 0.55, 0.27, back + 0.3], [-half * 0.55, 0.26, back + 0.05], [-half * 0.55, 0.25, back - 0.06]], 0.026, 0x55565c, TRIM);
  if (["tondar", "tiba"].includes(name)) k.rod([half * 0.55, roof - 0.02, rearTop + 0.1], [half * 0.55, roof + 0.32, rearTop - 0.12], 0.005, black);
  // Badges and what else tells one make from the next
  if (name === "pars") for (const end of [1, -1] as const) k.cap(shell, end, [0.505, 0.525], 0x2f9fd6, BRIGHT, { lift: 0.06 });
  if (name === "pars") k.box(0.1, 0.12, 0.05, 0, high + 0.01, front + 0.012, chrome, BRIGHT);
  if (name === "samand") { k.box(0.05, 0.14, 0.07, 0, high, front - 0.002, paint, PAINT); for (const s of [1, -1]) k.disc(0.04, 0.03, s * (half - 0.22), 0.38, front + 0.062, 0xeef3f5, { gloss: 0.1 }); }
  if (name === "jian") {
    // Canvas roof, bonnet ribs and wings that stand clear of the body
    for (let i = 0; i < 6; i++) k.add(at(new T.CylinderGeometry(0.014, 0.014, half * 1.2, 6).rotateZ(Math.PI / 2), 0, roof + 0.012, -0.85 + i * 0.19), 0x3b3a36, { gloss: 0.95 });
    for (let i = -2; i <= 2; i++) k.rod([i * 0.14, belt + 0.03, screen + 0.1], [i * 0.12, c.nose + 0.07, front - 0.16], 0.012, darker(paint, 0.86));
    for (const s of [1, -1]) k.sheet([[0.0, 0.03], [0.05, 0.075], [0.12, 0.06], [0.17, 0]].map(([inset, up]) => span(-0.25, Math.PI * 0.86, 10).map((a): Point => [s * (half + 0.05 - inset), c.wheel + Math.sin(a) * (0.37 + up), fore + Math.cos(a) * (0.4 + up)])), new T.Vector3(s, 1, 0), paint, PAINT);
  }
  if (name === "benz") {
    for (const s of [1, -1]) k.rod([s * 0.5, roof + 0.07, -1.05], [s * 0.5, roof + 0.07, 0.25], 0.013, chrome);
    for (let i = 0; i < 5; i++) k.rod([-0.52, roof + 0.085, -1.0 + i * 0.3], [0.52, roof + 0.085, -1.0 + i * 0.3], 0.011, chrome);
  }
  if (open) {
    // Flat bed with drop sides and gas bottles
    k.box(half * 1.84, 0.05, 1.8, 0, 0.68, -1.28, 0x54483c, { gloss: 1 });
    for (const s of [1, -1]) { k.box(0.045, 0.32, 1.82, s * (half - 0.035), 0.82, -1.28, paint, PAINT); for (let i = 0; i < 4; i++) k.box(0.02, 0.3, 0.05, s * (half - 0.008), 0.82, -2.08 + i * 0.52, darker(paint, 0.88), PAINT); k.rod([s * (half - 0.035), 0.985, -2.18], [s * (half - 0.035), 0.985, -0.38], 0.018, chrome); }
    k.box(half * 1.86, 0.32, 0.045, 0, 0.82, back + 0.03, paint, PAINT);
    for (let i = 0; i < 6; i++) {
      const x = -0.42 + (i % 3) * 0.42, z = -1.75 + Math.floor(i / 3) * 0.5, color = [0x3f7fb5, 0xc9b23a, 0x9aa0a3][i % 3];
      k.body([[0, 0.14, 0.14, 0], [0.03, 0.155, 0.155, 0], [0.46, 0.155, 0.155, 0], [0.56, 0.1, 0.1, 0], [0.59, 0.03, 0.03, 0]], x, 0.7, z, color, { gloss: 0.5 }).add(at(new T.CylinderGeometry(0.085, 0.085, 0.09, 10, 1, true), x, 1.31, z), darker(color, 0.7), TRIM);
    }
  }
  return k.wheels(c.axles, c.wheel, half - 0.09, 0.2, LOOK.cover).build();
}

const ZAMYAD: Saloon = { half: 0.82, back: -0.42, front: 2.22, belt: 1.1, bonnet: 1.08, boot: 1.1, tail: 1.1, nose: 0.98, roof: 1.8, cabin: [-0.38, -0.3, 0.8, 1.34], axles: [1.45], wheel: 0.36, rim: 0, lamps: "round", trim: "chrome", doors: [], narrow: 0.17, quarter: 0.06 };
/** The blue Zamyad pickup that carries everything in Iran, with crates of oranges in the back. */
function zamyad(driver?: Look) {
  const k = new Parts(), blue = 0x2f86d6, deep = 0x2468ad;
  bodywork(k, ZAMYAD, blue, { sill: 0.42, cloth: 0x6b5038, driver });
  k.box(0.8, 0.12, 4.3, 0, 0.5, -0.15, 0x1f2024, TRIM).box(1.64, 0.06, 1.94, 0, 0.76, -1.38, deep, PAINT);
  for (const s of [1, -1]) {
    const side: Lamp = s > 0 ? "left" : "right";
    // Pressed steel sides with ribs and a rolled rail
    k.box(0.045, 0.36, 1.94, s * 0.82, 0.96, -1.38, blue, PAINT).rod([s * 0.82, 1.15, -2.35], [s * 0.82, 1.15, -0.41], 0.028, deep);
    for (let i = 0; i < 6; i++) k.box(0.03, 0.33, 0.05, s * 0.85, 0.96, -2.26 + i * 0.36, deep, PAINT);
    k.sheet([0, 0.28].map((d) => span(0, Math.PI, 9).map((a): Point => [s * (0.86 - d), 0.4 + Math.sin(a) * 0.42, -1.4 + Math.cos(a) * 0.44])), new T.Vector3(0, 1, 0), 0x202126, TRIM);
    k.box(0.2, 0.1, 0.03, s * 0.62, 0.62, -2.37, 0xd02a20, { lamp: "tail", gloss: 0.2 }).box(0.09, 0.1, 0.035, s * 0.78, 0.62, -2.37, 0xf09a2a, { lamp: side, gloss: 0.2 });
    // Two round lamps, one above the other, in a silver frame
    k.box(0.27, 0.44, 0.05, s * 0.62, 0.79, 2.19, 0xc9cdd1, BRIGHT);
    for (const y of [0.89, 0.69]) roundLamp(k, s * 0.63, y, 2.23, 0.082);
    k.box(0.12, 0.08, 0.05, s * 0.41, 0.76, 2.21, 0xf07a1a, { lamp: side, gloss: 0.15 });
    // Ladder frame behind the cab
    k.rod([s * 0.62, 0.8, -0.46], [s * 0.62, 1.86, -0.46], 0.026, blue);
    k.box(0.02, 0.3, 0.26, s * 0.78, 0.42, -1.92, 0x1b1c20, { gloss: 1 });
  }
  for (const y of [1.5, 1.86]) k.rod([-0.64, y, -0.46], [0.64, y, -0.46], 0.024, blue);
  k.box(1.64, 0.36, 0.045, 0, 0.96, -2.34, blue, PAINT).box(0.96, 0.3, 0.03, 0, 0.79, 2.2, black).box(1.68, 0.16, 0.1, 0, 0.46, 2.27, 0xe4e6e6, { gloss: 0.35 }).box(1.72, 0.03, 0.13, 0, 0.55, 2.26, 0xf2f3f3, { gloss: 0.3 }).box(1.5, 0.1, 0.1, 0, 0.48, -2.38, chrome, BRIGHT);
  for (let i = 0; i < 5; i++) k.box(0.96, 0.014, 0.045, 0, 0.66 + i * 0.065, 2.21, 0xc9cdd1, BRIGHT);
  for (let i = 0; i < 11; i++) k.box(0.014, 0.28, 0.045, -0.475 + i * 0.095, 0.79, 2.211, 0xc9cdd1, BRIGHT);
  k.box(0.5, 0.11, 0.02, 0, 0.62, -2.375, 0x6fa8dc);
  for (let i = 0; i < 6; i++) {
    const x = i % 2 ? 0.38 : -0.38, z = -2.02 + Math.floor(i / 2) * 0.62, fruit = [0xf08a1c, 0xc2362b, 0x7fae35][Math.floor(i / 2)];
    for (const s of [1, -1]) for (const y of [0.85, 0.94, 1.03]) k.box(0.7, 0.07, 0.02, x, y, z + s * 0.27, y > 0.9 ? 0xb98a54 : 0xa87a48, TRIM).box(0.02, 0.07, 0.54, x + s * 0.34, y, z, 0xa87a48, TRIM);
    for (let j = 0; j < 9; j++) k.add(at(new T.IcosahedronGeometry(0.105, 1), x - 0.21 + (j % 3) * 0.21, 1.05 + (j % 2) * 0.03, z - 0.17 + Math.floor(j / 3) * 0.17), darker(fruit, 0.9 + (j % 4) * 0.06), { gloss: 0.6 });
  }
  return k.wheels([-1.4, 1.45], 0.36, 0.72, 0.2, LOOK.cover).build();
}

interface Coach {
  half: number; sill: number; belt: number; eave: number; roof: number; axles: number[]; wheel: number;
  /** Outline of the nose and tail as [height, distance], from the bottom up. */
  nose: [number, number][]; tail: [number, number][];
  round: number; low: number; high: number;
  /** Side windows, from and to along the coach. `doors` replace the wall down to the step on the right side. */
  windows: [number, number][]; doors?: [number, number][]; blind?: [number, number][];
  screen: [low: number, high: number]; rearScreen?: [low: number, high: number]; taper?: number;
}
/** A tall one-box body: vans, minibuses and buses. The windows are real openings with rounded frames. */
function coach(k: Parts, c: Coach) {
  const nose = through(c.nose), tail = through(c.tail), taper = c.taper ?? 0.05, arch = c.wheel + 0.06, back = Math.min(...c.tail.map(([, z]) => z)), front = Math.max(...c.nose.map(([, z]) => z));
  const form: Form = { round: c.round, front: nose, back: tail, x: (z, y) => c.half * (1 - 0.05 * Math.max(0, (z - front + 0.6) / 0.6) ** 2 - 0.03 * Math.max(0, (back + 0.4 - z) / 0.4) ** 2) * (1 - 0.06 * (y < c.belt ? (c.belt - y) ** 2 : 0) - taper * Math.max(0, y - c.belt)) };
  const low = (z: number) => Math.max(c.sill, ...c.axles.map((axle) => { const d = Math.abs(z - axle); return d < arch ? c.wheel + Math.sqrt(arch * arch - d * d) : c.sill; }));
  const doors = c.doors ?? [], stations = [...new Set([...span(back, front, 20), ...doors.flat(), ...c.axles.flatMap((axle) => span(-1, 1, 10).map((t) => axle + Math.sin((t * Math.PI) / 2) * arch))])].sort((a, b) => a - b);
  const wall = (z: number) => { const a = low(z); return [a, lerp(a, c.belt, 0.3), lerp(a, c.belt, 0.65), c.belt]; };
  k.side(form, stations, wall, c.low, PAINT, { sides: [1] });
  let from = back;
  for (const [a, b] of [...doors, [front, front]]) { const part = stations.filter((z) => z >= from - 1e-6 && z <= a + 1e-6); if (part.length > 1) k.side(form, part, wall, c.low, PAINT, { sides: [-1] }); from = b; }
  k.arches(form, c.axles, arch, c.wheel, c.low, c.sill);
  // Pillars fill whatever the windows leave
  const rows = span(c.belt, c.eave, 3), frame = 0x202227;
  for (const s of [1, -1]) {
    const gaps = [...c.windows, ...(s < 0 ? doors : [])].filter(([a, b], i, all) => s > 0 || i >= c.windows.length || !doors.some(([p, q]) => a < q - 0.05 && b > p + 0.05) || all.length < 0).sort((p, q) => p[0] - q[0]);
    let z = back;
    for (const [a, b] of [...gaps, [front, front]]) { if (a - z > 0.004) k.side(form, span(z, a, a - z > 0.5 ? 4 : 1), () => rows, c.high, PAINT, { sides: [s] }); z = b; }
    for (const [a, b] of gaps) {
      const door = s < 0 && doors.some(([p]) => p === a), foot = door ? c.sill + 0.06 : c.belt + 0.05, head = c.eave - 0.05;
      k.side(form, span(a, b, 3), () => span(foot, head, 3), undefined, undefined, { sides: [s], lift: -0.012 });
      for (const [p, q] of [[foot - 0.05, foot], [head, head + 0.05]]) k.side(form, span(a, b, 3), () => [p, q], door ? frame : c.high, PAINT, { sides: [s] });
      for (const [p, q] of [[a, a + 0.03], [b - 0.03, b]]) k.side(form, [p, q], () => span(foot, head, 3), frame, TRIM, { sides: [s], lift: 0.002 });
      for (const [p, q] of [[foot, foot + 0.025], [head - 0.025, head]]) k.side(form, span(a, b, 2), () => [p, q], frame, TRIM, { sides: [s], lift: 0.002 });
      if (door) { const mid = (a + b) / 2; k.side(form, [mid - 0.03, mid + 0.03], () => span(foot, head, 4), frame, TRIM, { sides: [s], lift: 0.006 }); for (const o of [-0.09, 0.09]) k.rod([s * (form.x(mid, 1.1) - 0.05), 0.9, mid + o], [s * (form.x(mid, 1.5) - 0.05), 1.5, mid + o], 0.013, 0xe8c12e); }
    }
  }
  const lip = span(c.eave, c.roof - 0.06, 2);
  k.side(form, span(back, front, 10), () => lip, c.high, PAINT);
  const middle = (tail(c.roof) + nose(c.roof)) / 2, reach = (nose(c.roof) - tail(c.roof)) / 2;
  k.lid({ ...form, round: c.round * 0.8 }, span(tail(c.roof), nose(c.roof), 8), (z) => c.roof - 0.012 * Math.abs((z - middle) / reach) ** 3, 0.045, c.high, PAINT, { edge: 0.06 });
  // Nose and tail, with their glass
  for (const [end, screen] of [[1, c.screen], [-1, c.rearScreen]] as const) {
    const at0 = screen?.[0] ?? c.belt;
    k.cap(form, end, [...span(c.sill, Math.min(c.belt, at0), 5)], c.low, PAINT);
    if (at0 > c.belt) k.cap(form, end, [c.belt, at0], c.high, PAINT);
    if (!screen) { k.cap(form, end, span(c.belt, c.roof - 0.055, 5), c.high, PAINT); continue; }
    k.cap(form, end, span(screen[0], screen[1], 4), undefined, undefined, { from: -0.93, to: 0.93 }).cap(form, end, span(screen[1], c.roof - 0.055, 2), c.high, PAINT);
    for (const [a, b] of [[0.9, 1], [-1, -0.9]]) k.cap(form, end, span(screen[0], screen[1], 4), c.high, PAINT, { from: a, to: b, steps: 3, lift: 0.004 });
    for (const [a, b] of [[screen[0], screen[0] + 0.03], [screen[1] - 0.03, screen[1]]]) k.cap(form, end, [a, b], frame, TRIM, { from: -0.92, to: 0.92, lift: 0.004 });
  }
  k.box(c.half * 1.7, 0.06, front - back - 0.5, 0, c.sill + 0.05, (front + back) / 2, 0x17181b, { gloss: 1 });
  return { form, front, back, low };
}

const FOLK: Look[] = [
  { skin: 0xc89468, shirt: 0x35566b, hair: 0x2a201c, moustache: true }, { skin: 0xd9a67c, shirt: 0x7a3f52, hair: 0x3a2a22, head: "scarf", wear: 0x2f3a55 }, { skin: 0xb07b54, shirt: 0xc8b48a, hair: 0x8f8a84, glasses: true, head: "bald" },
  { skin: 0xc9966c, shirt: 0x54603a, hair: 0x1d1917, beard: true }, { skin: 0xe0b08a, shirt: 0x2c2b36, hair: 0x4a3326, head: "scarf", wear: 0xb5626b }, { skin: 0xa8734c, shirt: 0xd0c9bb, hair: 0x201a18, head: "cap", wear: 0x7a2f2d },
  { skin: 0xcf9c74, shirt: 0x8c4a3a, hair: 0x2b2320, head: "side" }, { skin: 0xd6a37a, shirt: 0x3f7d6a, hair: 0x5a3b28, head: "scarf", wear: 0xe6dcc6, glasses: true }, { skin: 0xb7835c, shirt: 0x5a4a78, hair: 0x17130f, head: "side", beard: true, moustache: true },
];

/** City bus in yellow with a green band, gas bottles under a white hump on the roof. */
function bus(empty: boolean) {
  const k = new Parts(), half = 1.12, yellow = 0xf2c41d, seats = 0x2f6f8f;
  const windows = Array.from({ length: 6 }, (_, i): [number, number] => [-3.42 + i * 1.12, -3.42 + i * 1.12 + 1.02]), doors: [number, number][] = [[-1.18, -0.16], [2.16 + 0.62, 3.42]];
  const { form } = coach(k, {
    half, sill: 0.36, belt: 1.34, eave: 2.42, roof: 2.8, axles: [-2.1, 2.1], wheel: 0.44, round: 0.16, low: yellow, high: yellow, taper: 0.035,
    nose: [[0.36, 3.62], [0.7, 3.68], [1.2, 3.68], [2.4, 3.56], [2.8, 3.42]], tail: [[0.36, -3.66], [1.3, -3.7], [2.8, -3.6]], windows, doors, screen: [1.16, 2.36], rearScreen: [1.5, 2.3],
  });
  const long = span(-3.5, 2.7, 8);
  k.side(form, long, () => [0.98, 1.08, 1.18], 0x3f9f5a, { gloss: 0.4 }, { lift: 0.006 }).side(form, span(-3.5, 3.4, 8), () => [1.27, 1.3], 0xb98f12, PAINT, { lift: 0.007 });
  k.cap(form, 1, [0.98, 1.1], 0x3f9f5a, { gloss: 0.4 }, { lift: 0.005 });
  for (const z of [-3.0, -1.35, 0.1, 1.2]) k.side(form, [z, z + 0.012], () => [0.4, 0.9, 1.3], 0xa8820f, TRIM, { sides: [1], lift: 0.004 });
  // Floor, seats in pairs, yellow poles, then the people
  k.box(2.1, 0.05, 6.9, 0, 0.72, -0.08, 0x5a5e63, { gloss: 0.9 }).box(2.0, 0.04, 6.6, 0, 2.66, -0.1, 0xe8e4d8, { gloss: 0.9 });
  const rows = [-3.0, -2.2, 0.35, 1.15];
  rows.forEach((z, r) => [0.78, 0.36, -0.36, -0.78].forEach((x, i) => {
    k.box(0.4, 0.06, 0.4, x, 1.14, z, seats, TRIM).box(0.4, 0.52, 0.05, x, 1.42, z - 0.2, seats, TRIM, -0.1).rod([x, 0.74, z], [x, 1.12, z], 0.022, 0x9aa0a5);
    const n = r * 4 + i;
    if (!empty && (n % 5 === 1 || n % 7 === 0 || n === 13)) person(k, FOLK[(n * 2 + r) % FOLK.length], [x, 1.19, z - 0.02], { lean: -0.08, turn: x > 0 ? 0.5 - r * 0.2 : -0.35 });
  }));
  for (const [x, z] of [[0.18, -2.6], [-0.18, -0.2], [0.18, 0.75], [-0.2, 1.7]]) k.rod([x, 0.74, z], [x, 2.62, z], 0.017, 0xe8c12e);
  for (const x of [0.3, -0.3]) k.rod([x, 2.34, -3.2], [x, 2.34, 2.2], 0.015, 0xe8c12e);
  // Someone stands by the middle door, holding on
  if (!empty) person(k, { skin: 0xc48f66, shirt: 0x9a6a3a, hair: 0x241c18, head: "side" }, [0.02, 1.62, -0.5], { lean: 0.02, trousers: 0x34384a, hands: [[0.26, 2.3, -0.3], [-0.2, 1.45, -0.32]], feet: [[0.12, 0.74, -0.46], [-0.1, 0.74, -0.52]] });
  // Driver at a flat, wide wheel
  k.box(0.5, 0.1, 0.5, 0.55, 1.16, 2.55, 0x3a3c42, TRIM).box(0.48, 0.7, 0.1, 0.55, 1.5, 2.3, 0x3a3c42, TRIM, -0.1).box(1.9, 0.24, 0.34, 0, 1.06, 3.36, 0x2b2d33, TRIM);
  k.add(at(new T.TorusGeometry(0.24, 0.017, 6, 20).rotateX(1.1), 0.55, 1.48, 3.02), 0x17181b, { gloss: 0.6, loose: "steering" }).rod([0.55, 1.46, 3.03], [0.55, 1.1, 3.2], 0.03, 0x24262a);
  if (!empty) person(k, { skin: 0xb7835c, shirt: 0x6fa0c4, hair: 0x6f6a66, moustache: true, glasses: true }, [0.55, 1.22, 2.56], { lean: 0.02, hands: [[0.77, 1.5, 2.98], [0.33, 1.5, 2.98]] });
  // Face of the bus: lit board, wipers, badge, lamps, bumper, big mirrors on arms
  k.box(1.62, 0.24, 0.05, 0, 2.53, 3.54, 0x17191c).box(1.5, 0.17, 0.05, 0, 2.53, 3.55, 0xffb648, { lamp: "board", gloss: 0.5 });
  for (const s of [1, -1]) {
    const side: Lamp = s > 0 ? "left" : "right";
    k.rod([s * 0.2, 1.2, 3.72], [s * 0.62, 1.72, 3.66], 0.012, black, 0.012, { gloss: 0.6, loose: "wiper" }).rod([s * 0.62, 1.42, 3.7], [s * 0.62, 2.0, 3.64], 0.012, black, 0.012, { gloss: 0.6, loose: "wiper" });
    k.box(0.56, 0.2, 0.05, s * 0.72, 0.72, 3.67, 0x26282c, TRIM);
    for (const o of [0.58, 0.82]) roundLamp(k, s * o, 0.72, 3.71, 0.078);
    k.cap(form, 1, [0.64, 0.8], 0xf09a2a, { lamp: side, gloss: 0.15 }, { from: s * 0.9, to: s * 0.985, steps: 3, lift: 0.014 });
    k.cap(form, -1, [0.72, 0.92], 0xd02a20, { lamp: "tail", gloss: 0.15 }, { from: s * 0.76, to: s * 0.92, steps: 3, lift: 0.014 }).cap(form, -1, [0.95, 1.06], 0xf09a2a, { lamp: side, gloss: 0.15 }, { from: s * 0.76, to: s * 0.92, steps: 3, lift: 0.014 });
    k.pipe([[s * 1.0, 2.62, 3.4], [s * 1.2, 2.6, 3.62], [s * 1.26, 2.42, 3.66]], 0.016, black).ball(0.05, 0.19, 0.1, s * 1.26, 2.2, 3.66, black, { gloss: 0.4 }).box(0.13, 0.3, 0.012, s * 1.26, 2.2, 3.6, 0xb9cbd6, { gloss: 0.05 });
  }
  k.disc(0.1, 0.02, 0, 0.9, 3.69, chrome, BRIGHT).disc(0.075, 0.03, 0, 0.9, 3.69, 0x24262a);
  for (const [end, z] of [[1, 3.7], [-1, -3.72]] as const) k.cap(form, end, [0.34, 0.4, 0.5, 0.56], 0x26282c, TRIM, { lift: 0.06 }).box(0.56, 0.15, 0.02, 0, 0.46, z + end * 0.03, black);
  for (let i = 0; i < 6; i++) k.box(1.1, 0.02, 0.03, 0, 0.62 + i * 0.05, -3.7, 0x2c2f33);
  // Gas bottles under their cover, a hatch, and marker lamps
  k.body([[0, 0.86, 1.95, 0], [0.12, 0.85, 1.93, 0], [0.2, 0.74, 1.78, 0], [0.24, 0.4, 1.3, 0], [0.245, 0.01, 0.02, 0]], 0, 2.8, -1.1, 0xf1f1ec, { gloss: 0.5 });
  for (let i = 0; i < 6; i++) k.box(1.3, 0.02, 0.04, 0, 3.03, -2.2 + i * 0.42, 0xcfcfc8);
  k.box(0.7, 0.08, 0.7, 0, 2.87, 1.7, 0xe4e2da, { gloss: 0.5 });
  for (const x of [-0.7, 0, 0.7]) k.box(0.1, 0.04, 0.05, x, 2.83, 3.36, 0xf09a2a, { lamp: "board", gloss: 0.3 });
  return k.wheels([-2.1, 2.1], 0.44, 0.96, 0.27, LOOK.cover).build();
}

/** Small white van of a neighbourhood grocer. */
function van(driver?: Look) {
  const k = new Parts(), half = 0.82, white = 0xf1f0ea;
  const { form } = coach(k, {
    half, sill: 0.32, belt: 1.08, eave: 1.72, roof: 1.92, axles: [-1.25, 1.35], wheel: 0.3, round: 0.09, low: white, high: white, taper: 0.09,
    nose: [[0.32, 2.04], [0.55, 2.1], [0.9, 2.04], [1.02, 1.9], [1.14, 1.46], [1.74, 1.02], [1.92, 0.84]], tail: [[0.32, -2.02], [0.7, -2.06], [1.92, -1.95]], windows: [[0.42, 1.3]], screen: [1.14, 1.72], rearScreen: [1.16, 1.66],
  });
  const seated = interior(k, { half: 0.76, hip: 0.86, seat: 0.62, rear: 0.4, dash: 1.36, belt: 1.12, cloth: 0x4a4f58, bench: false });
  if (driver) person(k, driver, seated.place, { hands: seated.hands });
  k.box(1.5, 1.2, 0.04, 0, 1.1, 0.24, 0xd9d6cc).box(1.5, 0.1, 0.03, 0, 0.72, 2.07, black);
  // Green band and a painted basket on each side
  k.side(form, span(-1.95, 1.9, 8), () => [0.78, 0.84, 0.9], 0x2e8a4e, { gloss: 0.4 }, { lift: 0.006 });
  for (const s of [1, -1]) {
    const side: Lamp = s > 0 ? "left" : "right", on = (list: [number, number][], color: number, lift: number) => k.sheet([list.map(([z, y]): Point => [s * (form.x(z, y) + lift), y, z]), list.map((): Point => { const z = list.reduce((sum, p) => sum + p[0], 0) / list.length, y = list.reduce((sum, p) => sum + p[1], 0) / list.length; return [s * (form.x(z, y) + lift), y, z]; })], new T.Vector3(s, 0, 0), color, { gloss: 0.6 });
    on([[-1.5, 1.08], [-0.2, 1.08], [-0.1, 1.42], [-1.6, 1.42], [-1.5, 1.08]], 0x2e8a4e, 0.007);
    for (const [z, color] of [[-1.3, 0xd8432f], [-1.0, 0xf3a321], [-0.7, 0x86b83a], [-0.4, 0xc2362b]] as const) on(span(0, Math.PI * 2, 12).map((a): [number, number] => [z + Math.cos(a) * 0.15, 1.46 + Math.sin(a) * 0.13]), color, 0.012);
    for (const z of [0.34, 1.36]) k.side(form, [z, z + 0.01], () => [0.4, 0.8, 1.08], 0x6f6f6a, TRIM, { sides: [s], lift: 0.004 });
    k.box(0.02, 0.026, 0.14, s * (form.x(0.5, 1) + 0.012), 1.0, 0.5, black, BRIGHT);
    roundLamp(k, s * 0.58, 0.74, 2.07, 0.085);
    k.cap(form, 1, [0.68, 0.8], 0xf09a2a, { lamp: side, gloss: 0.15 }, { from: s * 0.87, to: s * 0.98, steps: 3, lift: 0.012 }).cap(form, -1, [0.8, 1.0, 1.12], 0xd02a20, { lamp: "tail", gloss: 0.15 }, { from: s * 0.84, to: s * 0.97, steps: 3, lift: 0.012 });
    k.rod([s * 0.78, 1.16, 1.3], [s * 0.9, 1.2, 1.34], 0.012, black).ball(0.06, 0.1, 0.05, s * 0.96, 1.24, 1.34, black, { gloss: 0.4 });
    k.rod([s * 0.35 - 0.15, 1.17, 1.47], [s * 0.35 + 0.17, 1.24, 1.42], 0.007, black, 0.007, { gloss: 0.6, loose: "wiper" });
  }
  k.side(form, [-1.99, -1.98], () => [0.4, 1.6], 0x55554f, TRIM, { lift: 0.004 }).cap(form, -1, span(0.4, 1.8, 6), 0x55554f, TRIM, { from: -0.006, to: 0.006, steps: 1, lift: 0.004 });
  for (const end of [1, -1] as const) k.cap(form, end, [0.33, 0.37, 0.47, 0.51], 0x3c3e44, TRIM, { lift: 0.055 });
  return k.wheels([-1.25, 1.35], 0.3, 0.72, 0.17, LOOK.cover).build();
}

/** Boxy one-box van: a school minibus, or the green and yellow taxi van. */
function minibus(taxi: boolean, driver?: Look) {
  const k = new Parts(), half = taxi ? 0.82 : 0.92, back = taxi ? -2.1 : -2.6, front = taxi ? 2.05 : 2.45, roof = taxi ? 1.88 : 2.3, belt = taxi ? 1.08 : 1.24, high = taxi ? 0xf3c22e : 0xf1ead8, axles = taxi ? [-1.3, 1.3] : [-1.6, 1.5], wheel = taxi ? 0.3 : 0.35, n = taxi ? 3 : 5, from = back + 0.18, step = (front - 1.05 - from) / n;
  const { form } = coach(k, {
    half, sill: 0.34, belt, eave: roof - 0.2, roof, axles, wheel, round: 0.12, low: taxi ? 0x2f9a57 : 0x2f6db0, high, taper: 0.08,
    nose: [[0.34, front], [0.62, front + 0.05], [belt, front - 0.02], [roof - 0.16, front - 0.38], [roof, front - 0.56]], tail: [[0.34, back], [belt, back - 0.02], [roof, back + 0.08]],
    windows: [...Array.from({ length: n }, (_, i): [number, number] => [from + i * step, from + (i + 1) * step - 0.08]), [front - 1.02, front - 0.3]], screen: [belt + 0.04, roof - 0.18], rearScreen: [belt + 0.08, roof - 0.24],
  });
  const seated = interior(k, { half: half - 0.08, hip: belt - 0.24, seat: front - 0.98, rear: front - 1.3, dash: front - 0.28, belt, cloth: 0x4d5560, bench: false });
  for (let i = 0; i < n - 1; i++) for (const x of [0.42, -0.42]) {
    const z = back + 0.55 + i * 0.78;
    k.box(0.62, 0.1, 0.42, x, belt - 0.32, z, taxi ? 0x7a4a3a : 0x3f5f7f, TRIM).box(0.62, 0.62, 0.09, x, belt + 0.0, z - 0.22, taxi ? 0x7a4a3a : 0x3f5f7f, TRIM, -0.12);
    if (driver && (i + (x > 0 ? 0 : 1)) % 2 === 0) person(k, FOLK[(i * 3 + (x > 0 ? 1 : 4) + (taxi ? 3 : 0)) % FOLK.length], [x, belt - 0.25, z], { turn: x > 0 ? 0.6 : -0.4 });
  }
  if (driver) person(k, driver, seated.place, { hands: seated.hands });
  k.side(form, span(back + 0.1, front - 0.2, 8), () => [belt - 0.03, belt + 0.004], taxi ? 0xf4efe0 : chrome, BRIGHT, { lift: 0.008 });
  for (const z of taxi ? [-0.35, 0.7] : [-0.2, 0.75]) k.side(form, [z, z + 0.012], () => [0.44, 0.8, belt], 0x24262a, TRIM, { sides: [-1], lift: 0.004 });
  for (const s of [1, -1]) {
    const side: Lamp = s > 0 ? "left" : "right";
    roundLamp(k, s * (half - 0.22), 0.8, front + 0.05, 0.1);
    k.box(0.14, 0.06, 0.04, s * (half - 0.2), 0.62, front + 0.045, 0xf09a2a, { lamp: side, gloss: 0.15 });
    k.cap(form, -1, [0.72, 0.86, 1.0], 0xc9231c, { lamp: "tail", gloss: 0.15 }, { from: s * 0.82, to: s * 0.94, steps: 3, lift: 0.013 }).cap(form, -1, [1.01, 1.08], 0xf09a2a, { lamp: side, gloss: 0.15 }, { from: s * 0.82, to: s * 0.94, steps: 3, lift: 0.013 });
    k.pipe([[s * (half - 0.03), belt + 0.34, front - 0.3], [s * (half + 0.08), belt + 0.36, front - 0.18], [s * (half + 0.14), belt + 0.3, front - 0.17]], 0.012, chrome).ball(0.045, 0.14, 0.07, s * (half + 0.15), belt + 0.2, front - 0.17, black, { gloss: 0.4 });
    k.rod([s * 0.4 - 0.18, belt + 0.07, front - 0.01], [s * 0.4 + 0.17, belt + 0.18, front - 0.06], 0.008, black, 0.008, { gloss: 0.6, loose: "wiper" });
  }
  k.box(half * 1.05, 0.13, 0.03, 0, 0.8, front + 0.04, black);
  for (let i = 0; i < 4; i++) k.box(half * 1.05, 0.012, 0.045, 0, 0.755 + i * 0.03, front + 0.04, chrome, BRIGHT);
  for (const end of [1, -1] as const) k.cap(form, end, [0.36, 0.39, 0.48, 0.52], 0xc9ccd0, { gloss: 0.3 }, { lift: 0.06 });
  if (taxi) k.box(0.66, 0.15, 0.2, 0, roof + 0.11, front - 1.0, 0xf7f4ea, { lamp: "board", gloss: 0.5 }).box(0.7, 0.03, 0.24, 0, roof + 0.03, front - 1.0, black);
  else {
    for (const s of [1, -1]) k.rod([s * 0.6, roof + 0.12, -2.4], [s * 0.6, roof + 0.12, 1.0], 0.016, chrome);
    for (let i = 0; i < 6; i++) k.rod([-0.62, roof + 0.12, -2.3 + i * 0.64], [0.62, roof + 0.12, -2.3 + i * 0.64], 0.014, chrome);
    k.box(0.9, 0.3, 0.7, 0.05, roof + 0.29, -1.6, 0x8a5a35).box(0.92, 0.03, 0.05, 0.05, roof + 0.3, -1.8, 0x3a2a1c).box(0.92, 0.03, 0.05, 0.05, roof + 0.3, -1.4, 0x3a2a1c).box(0.7, 0.24, 0.5, -0.12, roof + 0.26, -0.6, 0x7d3f46).box(0.2, 0.03, 0.06, -0.12, roof + 0.4, -0.6, black);
  }
  return k.wheels(axles, wheel, half - 0.1, 0.19, LOOK.cover).build();
}

/** A Honda-pattern 125, after the red Parvaz: striped tank, long black seat, chrome everywhere. Ridden, or on its stand with a helmet on the mirror. */
function motorbike(paint: number, courier: boolean, empty: boolean) {
  const k = new Parts(), steel = 0xa9aeb4, frame = 0x232428, rough: Style = { gloss: 0.95 };
  const hoop = (r: number, tube: number, z: number, arc = Math.PI * 2, turn = 0, wide = 1, sides = 7) => at(new T.TorusGeometry(r, tube, sides, 26, arc).rotateZ(turn).rotateY(-Math.PI / 2).scale(wide, 1, 1), 0, 0.31, z);
  for (const [z, front] of [[-0.63, false], [0.66, true]] as const) {
    const hub = { x: 0, y: 0.31, z, front };
    k.add(hoop(0.268, 0.042, z, undefined, 0, front ? 0.85 : 1.1), 0x1d1c20, rough, hub).add(hoop(0.23, 0.013, z, undefined, 0, 2.1), chrome, { gloss: 0.15 }, hub);
    // Tread blocks
    for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; k.add(faceted(at(new T.BoxGeometry(0.05, 0.008, 0.03).translate(((i % 2) - 0.5) * 0.024, 0.31, 0).rotateX(a), 0, 0.31, z)), 0x2a292d, rough, hub); }
    k.add(at(new T.CylinderGeometry(0.075, 0.075, 0.1, 14).rotateZ(Math.PI / 2), 0, 0.31, z), 0xb9bec4, BRIGHT, hub).add(at(new T.CylinderGeometry(0.02, 0.02, 0.19, 8).rotateZ(Math.PI / 2), 0, 0.31, z), steel, BRIGHT);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2, b = a + (i % 4 < 2 ? 0.3 : -0.3), rod = new T.CylinderGeometry(0.0028, 0.0028, 0.19, 3), p = new T.Vector3(((i % 2) - 0.5) * 0.08, Math.cos(a) * 0.07, Math.sin(a) * 0.07), q = new T.Vector3(0, Math.cos(b) * 0.226, Math.sin(b) * 0.226);
      rod.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), q.clone().sub(p).normalize())).translate((p.x + q.x) / 2, 0.31 + (p.y + q.y) / 2, z + (p.z + q.z) / 2);
      k.add(rod, chrome, BRIGHT, hub);
    }
  }
  // Mudguards and their stays
  k.add(hoop(0.33, 0.019, 0.66, 2.05, 0.35, 2.7), chrome, { gloss: 0.15 }).add(hoop(0.335, 0.021, -0.63, 1.9, 0.9, 3.1), courier ? 0x24252a : chrome, BRIGHT);
  for (const s of [1, -1]) {
    const side: Lamp = s > 0 ? "left" : "right";
    // Fork: slider, bellows and stanchion; twin shocks with springs
    k.rod([s * 0.078, 0.31, 0.66], [s * 0.086, 0.62, 0.555], 0.025, steel).rod([s * 0.088, 0.78, 0.5], [s * 0.092, 1.0, 0.425], 0.017, chrome);
    for (let i = 0; i < 6; i++) { const t = i / 5; k.add(at(new T.TorusGeometry(0.024, 0.008, 5, 10).rotateX(Math.PI / 2 - 0.33), s * lerp(0.086, 0.088, t), lerp(0.63, 0.78, t), lerp(0.552, 0.5, t)), 0x1b1c20, rough); }
    k.rod([s * 0.102, 0.33, -0.62], [s * 0.112, 0.73, -0.5], 0.013, steel);
    for (let i = 0; i < 9; i++) { const t = i / 8; k.add(at(new T.TorusGeometry(0.027, 0.0055, 4, 10).rotateX(Math.PI / 2 + 0.29), s * lerp(0.104, 0.111, t), lerp(0.42, 0.66, t), lerp(-0.593, -0.521, t)), chrome, BRIGHT); }
    k.rod([s * 0.062, 0.31, -0.63], [s * 0.07, 0.37, 0.0], 0.017, frame);
    // Handlebar, rubber grip, lever, mirror and indicators
    k.pipe([[0, 1.0, 0.405], [s * 0.08, 1.0, 0.405], [s * 0.2, 1.07, 0.37], [s * 0.42, 1.06, 0.27]], 0.0115, chrome).rod([s * 0.32, 1.065, 0.315], [s * 0.43, 1.06, 0.265], 0.018, black, 0.018, rough).rod([s * 0.31, 1.06, 0.345], [s * 0.42, 1.05, 0.325], 0.006, steel);
    k.pipe([[s * 0.27, 1.07, 0.34], [s * 0.3, 1.16, 0.36], [s * 0.33, 1.23, 0.35]], 0.006, chrome).ball(0.075, 0.045, 0.02, s * 0.35, 1.26, 0.35, 0x1d1f23, BRIGHT).ball(0.066, 0.038, 0.012, s * 0.35, 1.26, 0.34, 0xb9cbd6, { gloss: 0.05 });
    for (const [x, y, z] of [[0.19, 0.86, 0.5], [0.17, 0.72, -0.84]]) k.rod([s * 0.08, y, z], [s * x, y, z], 0.007, chrome).ball(0.036, 0.034, 0.03, s * x, y, z, 0xf09a2a, { lamp: side, gloss: 0.12 });
    // Side cover with a badge, silver and blue flash on the tank, knee pad, grab rail, footpeg
    k.ball(0.03, 0.095, 0.15, s * 0.105, 0.62, -0.18, paint, { gloss: 0.18 }).box(0.006, 0.022, 0.12, s * 0.135, 0.63, -0.18, 0xe9ecee, BRIGHT);
    k.pipe([[s * 0.09, 0.73, -0.45], [s * 0.135, 0.76, -0.6], [s * 0.13, 0.79, -0.84], [s * 0.05, 0.8, -0.93]], 0.009, chrome).rod([s * 0.07, 0.33, 0.06], [s * 0.24, 0.33, 0.06], 0.014, black, 0.014, rough);
  }
  // Exhaust sweeps down from the cylinder and back
  k.pipe([[-0.05, 0.62, 0.22], [-0.09, 0.56, 0.32], [-0.12, 0.38, 0.31], [-0.14, 0.27, 0.15], [-0.155, 0.27, -0.15]], 0.019, chrome).rod([-0.155, 0.27, -0.15], [-0.17, 0.33, -0.55], 0.03, chrome, 0.044, BRIGHT, 10).rod([-0.17, 0.33, -0.55], [-0.175, 0.37, -0.88], 0.044, chrome, 0.042, BRIGHT, 10).disc(0.02, 0.02, -0.175, 0.372, -0.89, 0x111214);
  // Tank: a smooth teardrop with a cap
  k.sheet(span(-0.12, 0.4, 9).map((z) => { const t = (z + 0.12) / 0.52, w = 0.03 + 0.105 * Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.72)) ** 0.7, h = 0.05 + 0.115 * Math.sin(Math.PI * Math.min(1, 0.3 + t * 0.62)); return span(-2.3, 2.3, 12).map((a): Point => [Math.sin(a) * w, 0.8 + t * 0.05 + (Math.cos(a) > 0 ? Math.cos(a) * h : Math.cos(a) * 0.09), z]); }), new T.Vector3(0, 1, 0), paint, { gloss: 0.12 });
  k.ball(0.055, 0.09, 0.03, 0, 0.84, 0.395, paint, { gloss: 0.12 });
  for (const s of [1, -1]) k.sheet([0, 1].map((e) => span(-0.02, 0.36, 7).map((z): Point => { const t = (z + 0.12) / 0.52, a = 1.32 - e * 0.3 - t * 0.25, w = 0.033 + 0.105 * Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.72)) ** 0.7, h = 0.053 + 0.115 * Math.sin(Math.PI * Math.min(1, 0.3 + t * 0.62)); return [s * Math.sin(a) * w, 0.8 + t * 0.05 + Math.cos(a) * h, z]; })), new T.Vector3(s, 0.4, 0), courier ? 0xe9e4d4 : 0x2f49a8, { gloss: 0.15 });
  k.add(at(new T.CylinderGeometry(0.03, 0.033, 0.02, 12), 0, 0.985, 0.17), chrome, BRIGHT);
  // Long seat with a step and white piping
  k.sheet(span(-0.82, -0.02, 9).map((z) => { const step = T.MathUtils.smoothstep(-z, 0.34, 0.46), y = 0.835 + 0.045 * step, w = 0.12 + 0.02 * Math.sin(-z * 3); return span(-1.5, 1.5, 10).map((a): Point => [Math.sin(a) * w, y - 0.065 + Math.cos(a) * 0.075 * (z < -0.78 || z > -0.05 ? 0.4 : 1), z]); }), new T.Vector3(0, 1, 0), 0x1f1e22, { gloss: 0.7 });
  for (const s of [1, -1]) k.pipe([[s * 0.118, 0.8, -0.04], [s * 0.138, 0.8, -0.35], [s * 0.128, 0.835, -0.5], [s * 0.115, 0.835, -0.8]], 0.005, 0xe9e6dd);
  k.box(0.2, 0.03, 0.78, 0, 0.765, -0.42, 0x18191c);
  // Engine: crankcase, round covers, finned barrel and head, carburettor, kick start, chain case
  k.ball(0.105, 0.11, 0.19, 0, 0.4, 0.03, 0xa7abb0, { gloss: 0.35 }).add(at(new T.CylinderGeometry(0.09, 0.098, 0.25, 16).rotateZ(Math.PI / 2), 0, 0.38, 0.06), 0xc9ccd0, BRIGHT).add(at(new T.CylinderGeometry(0.06, 0.066, 0.24, 14).rotateZ(Math.PI / 2), 0, 0.41, -0.1), 0xb4b8bd, BRIGHT).box(0.12, 0.16, 0.2, 0, 0.42, -0.08, 0x8b8f95);
  for (let i = 0; i < 9; i++) k.box(i > 6 ? 0.13 : 0.17, 0.008, i > 6 ? 0.14 : 0.17, 0, 0.5 + i * 0.021, 0.12 + i * 0.006, i % 2 ? 0x8b8f95 : 0xb9bdc2, { gloss: 0.35 }, 0.25);
  k.box(0.1, 0.19, 0.11, 0, 0.58, 0.145, 0x74787d, TRIM, 0.25).box(0.09, 0.05, 0.1, 0, 0.7, 0.175, 0xc4c8cc, BRIGHT, 0.25).ball(0.04, 0.045, 0.05, 0, 0.6, -0.02, 0x9aa0a5, BRIGHT);
  k.box(0.03, 0.075, 0.6, 0.095, 0.345, -0.33, 0x24262b, { gloss: 0.4 }, 0.06).pipe([[-0.1, 0.4, -0.12], [-0.16, 0.48, -0.17], [-0.2, 0.55, -0.16]], 0.009, chrome);
  // Cradle frame
  k.pipe([[0, 0.93, 0.385], [0, 0.6, 0.31], [0, 0.32, 0.22], [0, 0.27, 0.02], [0, 0.33, -0.16]], 0.019, frame).pipe([[0, 0.88, 0.36], [0, 0.77, 0.1], [0, 0.735, -0.3], [0, 0.72, -0.8]], 0.018, frame).rod([0, 0.33, -0.16], [0, 0.73, -0.3], 0.018, frame);
  // Head lamp in its bowl, two clocks, tail lamp, plate and rack
  k.ball(0.1, 0.1, 0.11, 0, 0.93, 0.5, courier ? 0x23252a : paint, { gloss: 0.18 });
  roundLamp(k, 0, 0.93, 0.592, 0.086);
  for (const s of [1, -1]) k.add(at(new T.CylinderGeometry(0.038, 0.032, 0.05, 12).rotateX(0.6), s * 0.047, 1.045, 0.45), 0x1d1f23).add(at(new T.CylinderGeometry(0.031, 0.031, 0.006, 12).rotateX(0.6), s * 0.047, 1.069, 0.434), 0xeceae2, { lamp: "board", gloss: 0.2 });
  k.ball(0.065, 0.045, 0.04, 0, 0.75, -0.93, 0xd02a20, { lamp: "tail", gloss: 0.12 }).box(0.2, 0.14, 0.01, 0, 0.58, -0.985, 0xf4f4f0, {}, 0.25);
  k.pipe([[0.07, 1.0, 0.5], [0.14, 0.9, 0.52], [0.09, 0.72, 0.42], [0.04, 0.64, 0.2]], 0.005, black).pipe([[-0.06, 1.02, 0.44], [-0.15, 0.94, 0.5], [-0.1, 0.55, 0.6], [-0.06, 0.34, 0.65]], 0.005, black);
  for (let i = 0; i < 4; i++) k.rod([-0.11, 0.905, -0.6 - i * 0.09], [0.11, 0.905, -0.6 - i * 0.09], 0.006, chrome);
  // Clear screen above the lamp
  if (!courier) k.sheet(span(0, 1, 4).map((t) => span(-1, 1, 6).map((u): Point => [u * (0.2 - 0.05 * t), 1.03 + t * 0.42 - 0.05 * u * u * t, 0.53 - t * 0.16 - 0.1 * u * u])), new T.Vector3(0, 0, 1)).rod([0.15, 1.03, 0.43], [0.13, 1.16, 0.43], 0.005, chrome).rod([-0.15, 1.03, 0.43], [-0.13, 1.16, 0.43], 0.005, chrome);
  // The stand folds away as soon as somebody uses it
  if (empty) k.rod([-0.1, 0.32, 0.0], [-0.27, 0.02, -0.06], 0.012, black, 0.012, { loose: "wiper" }).box(0.06, 0.01, 0.06, -0.28, 0.015, -0.06, black, { loose: "wiper" });
  if (empty && !courier) {
    k.ball(0.128, 0.142, 0.15, 0.27, 1.05, 0.16, 0xf0c51e, { gloss: 0.2 }, 1.95).add(at(new T.TorusGeometry(0.122, 0.008, 5, 18).rotateX(Math.PI / 2).scale(1, 1, 1.16), 0.27, 1.0, 0.16), black).add(at(new T.SphereGeometry(1, 10, 4, Math.PI * 0.5 - 0.8, 1.6, 1.25, 0.5).scale(0.132, 0.146, 0.156), 0.27, 1.05, 0.165), 0x23282f, { gloss: 0.08 });
    k.box(0.28, 0.07, 0.3, 0, 0.93, -0.66, 0x9a4a55, { gloss: 1 }).box(0.3, 0.012, 0.03, 0, 0.968, -0.66, 0x2a1c20);
  }
  if (!empty) person(k, courier ? { skin: 0xc48f66, shirt: 0x2f6e4a, hair: 0x201a18, head: "full", wear: 0xd9d6cc } : { skin: 0xb7835c, shirt: 0xb9a67c, hair: 0x2a211d, head: "helmet", wear: 0xf0c51e, moustache: true }, [0, 0.94, -0.22], {
    lean: 0.16, trousers: courier ? 0x2f3138 : 0x34425c, hands: [[0.37, 1.085, 0.27], [-0.37, 1.085, 0.27]], feet: [[0.17, 0.335, 0.1], [-0.17, 0.335, 0.1]],
  });
  if (courier) {
    // Insulated box with a lid, straps and reflective tape; reflective stripes on the jacket
    k.box(0.44, 0.38, 0.4, 0, 1.12, -0.73, 0xd8432f, { gloss: 0.6 }).box(0.46, 0.05, 0.42, 0, 1.33, -0.73, 0x8f2a20, { gloss: 0.5 }).box(0.26, 0.18, 0.01, 0, 1.12, -0.935, 0xf6ead0).box(0.445, 0.03, 0.405, 0, 0.98, -0.73, 0xe9e6b8, { gloss: 0.2 });
    for (const s of [1, -1]) k.box(0.03, 0.4, 0.41, s * 0.14, 1.12, -0.73, 0x5f1a14);
    if (!empty) k.body([[0.2, 0.17, 0.12, 0.014], [0.235, 0.172, 0.122, 0.014]], 0, 0.94, -0.22, 0xe6e8b0, { gloss: 0.2 }, 0.16);
  }
  return k.build();
}

export type VehicleKind = "taxi" | "zamyad" | "bus" | "van" | "courier" | "rider" | "minibus" | "taxivan" | CarName;
/** Size in meters, pace in m/s, and the pitch of the engine, where 1 is an ordinary car. */
export const KINDS: Record<VehicleKind, { half: number; length: number; pace: number; pull: number; pitch: number; lean: number; wheel: number }> = {
  taxi: { half: 0.8, length: 4.1, pace: 7.6, pull: 2.2, pitch: 0.95, lean: 0, wheel: 0.292 },
  ...(Object.fromEntries(Object.entries(CARS).map(([name, { half, front, back, wheel }]) => [name, { half, length: front - back + 0.1, pace: 7.2, pull: 2.1, pitch: 1, lean: 0, wheel }])) as Record<CarName, { half: number; length: number; pace: number; pull: number; pitch: number; lean: number; wheel: number }>),
  minibus: { half: 0.95, length: 5.2, pace: 6, pull: 1.4, pitch: 0.7, lean: 0, wheel: 0.35 },
  taxivan: { half: 0.85, length: 4.3, pace: 7, pull: 1.8, pitch: 0.85, lean: 0, wheel: 0.3 },
  zamyad: { half: 0.86, length: 4.7, pace: 6.4, pull: 1.6, pitch: 0.75, lean: 0, wheel: 0.34 },
  van: { half: 0.82, length: 4.2, pace: 6.6, pull: 1.8, pitch: 0.95, lean: 0, wheel: 0.3 },
  bus: { half: 1.15, length: 7.5, pace: 5.6, pull: 1.0, pitch: 0.5, lean: 0, wheel: 0.42 },
  courier: { half: 0.36, length: 1.9, pace: 8.6, pull: 3, pitch: 1.9, lean: 0.85, wheel: 0.31 },
  rider: { half: 0.36, length: 1.9, pace: 7.8, pull: 2.8, pitch: 1.7, lean: 0.85, wheel: 0.31 },
};


const DRIVERS_SEEN: Look[] = [
  { skin: 0xb7835c, shirt: 0x6f4740, hair: 0x231b17, moustache: true }, { skin: 0xc89468, shirt: 0x4a5b6a, hair: 0x15110f, head: "side", glasses: true }, { skin: 0xa8734c, shirt: 0x7f7a52, hair: 0x9a9690, moustache: true },
  { skin: 0xd6a37a, shirt: 0xc7a35a, hair: 0x4a2f20, head: "scarf", wear: 0x3f5a86 }, { skin: 0xbd8a60, shirt: 0x8d9aa2, hair: 0x1b1512, beard: true, moustache: true }, { skin: 0xcb986e, shirt: 0xd9d2c0, hair: 0x5b554f, head: "cap", wear: 0x3a4a3a, moustache: true },
];
/** Who drives what. Nobody is at two wheels at once. */
const AT_WHEEL: Partial<Record<VehicleKind, number>> = { taxi: 0, tiba: 1, zamyad: 2, xantia: 3, van: 5, taxivan: 4 };

/** The paint of a whole vehicle, wheels and lamps included, and the few numbers that animate it. All vehicles share one shader. */
export function roadPaint(parked: boolean, axles: [number, number] = [-1.2, 1.2]) {
  const state = { spin: { value: 0 }, steer: { value: 0 }, brake: { value: 0 }, left: { value: 0 }, right: { value: 0 },
    night: parked ? { value: 0 } : NIGHT, grime: { value: 0 }, ...createScars(), toCar: { value: new T.Matrix4() }, axles: { value: new T.Vector2(...axles) } };
  const material = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, envMapIntensity: 0.8 });
  material.customProgramCacheKey = () => "traffic";
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, state, { dusk: NIGHT, skyTone: { value: SKY.middle } });
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
        uniform float spin, steer;
        uniform mat4 toCar;
        varying vec3 vCar;
        attribute vec4 hub;
        varying vec2 vPart;
        vec3 roll(vec3 p) {
          float c = cos(spin), s = sin(spin);
          p = vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
          if (hub.w < 1.5) return p;
          c = cos(steer); s = sin(steer);
          return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x);
        }`)
      .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nif (hub.w > 0.5 && hub.w < 2.5) objectNormal = roll(objectNormal);")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPart = uv;\nvCar = (toCar * modelMatrix * vec4(position, 1.0)).xyz;\nif (hub.w > 0.5 && hub.w < 2.5) transformed = roll(transformed - hub.xyz) + hub.xyz;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\nuniform float night, dusk, brake, left, right, grime;\nuniform vec2 axles;\nvarying vec3 vCar;\nuniform vec3 skyTone;\nvarying vec2 vPart;\n${SCAR_SHADER}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float dust = 0.0, scrape = 0.0;
        if (scarred > 0.0 && vPart.x < 0.9) {
          scrape = scrapeAt(vCar);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.2, 0.21), scrape * 0.85);
        }
        if (grime > 0.0 && vPart.x < 0.9) {
          // Thick along the sills and behind the wheels, as in grime.ts
          float patchy = 0.5 + 0.2 * sin(vCar.z * 3.1 + vCar.x * 2.0) + 0.12 * sin(vCar.z * 8.3 + 1.0) + 0.08 * sin(vCar.z * 19.0 + vCar.y * 3.0), height = vCar.y - 0.16 * patchy;
          float splash = max(smoothstep(0.62, 0.0, length(vec2(vCar.z - axles.x + 0.32, height - 0.3))), smoothstep(0.62, 0.0, length(vec2(vCar.z - axles.y + 0.32, height - 0.3))));
          dust = grime * clamp(smoothstep(0.78, 0.22, height) * 0.8 + splash * 0.5 + 0.07 * patchy, 0.0, 0.86) * (vPart.x > 0.5 ? 0.3 : 1.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.41, 0.31, 0.20), dust);
        }`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(mix(vPart.x, 0.95, dust), 0.6, scrape);")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        float lamp = floor(vPart.y + 0.5);
        if (lamp == 1.0) totalEmissiveRadiance += vec3(1.0, 0.9, 0.7) * 1.5 * night;
        else if (lamp == 2.0) totalEmissiveRadiance += vec3(1.0, 0.05, 0.02) * (0.5 * night + 1.7 * brake);
        else if (lamp == 3.0) totalEmissiveRadiance += vec3(1.0, 0.42, 0.04) * 1.6 * left;
        else if (lamp == 4.0) totalEmissiveRadiance += vec3(1.0, 0.42, 0.04) * 1.6 * right;
        else if (lamp == 5.0) totalEmissiveRadiance += vec3(1.0, 0.6, 0.15) * (0.25 + night);
        // Paint and glass pick up the sky at a slant
        float slant = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0) * smoothstep(0.5, 0.1, vPart.x) * (1.0 - dust);
        totalEmissiveRadiance += skyTone * slant * 0.4 * (1.0 - 0.8 * dusk);`);
  };
  return { material, state };
}

/** What is written across the back of each car. */
const NAMES: Partial<Record<VehicleKind, Lettering>> = {
  pride: { left: "SAIPA", right: "Pride", mark: drawBlades }, tiba: { left: "SAIPA", right: "Tiba", mark: drawBlades },
  pars: { left: "", right: "Pars", mark: drawLion }, p405: { left: "PEUGEOT", right: "405", mark: drawLion },
  samand: { left: "IKCO", right: "Samand" }, corolla: { left: "TOYOTA", right: "Corolla" }, benz: { left: "", right: "280 E" }, xantia: { left: "", right: "Xantia" },
  renault: { left: "", right: "5", mark: drawRhombus }, megane: { left: "", right: "Megane", mark: drawRhombus }, tondar: { left: "", right: "Tondar 90", mark: drawRhombus },
};
/** The lettering of a car between its tail lamps, or nothing. */
export function badgesFor(kind: VehicleKind, paint = 0xffffff) {
  const name = NAMES[kind];
  if (!name) return;
  const { half, back, tail, plate } = (CARS as Record<string, Saloon>)[kind], low = plate !== undefined, y = low ? 0.862 : Math.max(0.755, tail - 0.115);
  // The same curve as the skin in `bodywork`. With the plate on the bumper the lettering may run over the lamps
  return lettering(name, low ? 1.12 : half * 2 - (kind === "pars" ? 1.06 : 0.86), y, back - 0.028 + 0.35 * (y - 0.6) ** 2, paint);
}

/** What each car is called and how it drives; the rest follows from its measurements. */
const TEMPER: Record<CarName | "zamyad", Pick<CarSpec, "name" | "persian"> & Partial<CarSpec>> = {
  pride: { name: "Pride", persian: "پراید", speed: 14, engine: 3.7, growl: 1.08, lean: 0.0062, dust: 0.3 },
  pars: { name: "Peugeot Pars", persian: "پژو پارس", speed: 15.5, engine: 4.1, growl: 0.92, dust: 0.12 },
  p405: { name: "Peugeot 405", persian: "پژو ۴۰۵", speed: 15, engine: 3.9, growl: 0.9, dust: 0.26 },
  megane: { name: "Renault Megane", persian: "رنو مگان", speed: 16, engine: 4.6, growl: 0.96, lean: 0.0042, grip: 8.6, dust: 0.05 },
  samand: { name: "Samand", persian: "سمند", speed: 15, engine: 3.8, growl: 0.88, dust: 0.3 },
  renault: { name: "Renault 5", persian: "رنو ۵", speed: 12.5, engine: 3.2, growl: 1.16, lean: 0.0082, grip: 6.8, dust: 0.34 },
  tondar: { name: "Tondar 90", persian: "تندر ۹۰", speed: 15, engine: 3.9, growl: 0.94, dust: 0.2 },
  jian: { name: "Jian", persian: "ژیان", speed: 10, engine: 2.3, growl: 1.3, lean: 0.0105, grip: 5.8, brakes: 6.4, dust: 0.45 },
  benz: { drive: [1, 0], mass: 1450, name: "Mercedes-Benz", persian: "مرسدس بنز", speed: 15.5, engine: 4.2, growl: 0.74, lean: 0.0056, dust: 0.1 },
  corolla: { name: "Toyota Corolla", persian: "تویوتا کرولا", speed: 13.5, engine: 3.5, growl: 0.98, dust: 0.36 },
  vanet: { drive: [1, 0], name: "pickup", persian: "وانت", speed: 12, engine: 3.1, growl: 0.8, lean: 0.0078, grip: 6.4, brakes: 7.2, dust: 0.6 },
  tiba: { name: "Tiba", persian: "تیبا", speed: 14.5, engine: 3.9, growl: 1.04, dust: 0.16 },
  xantia: { name: "Citroën Xantia", persian: "سیتروئن زانتیا", speed: 16, engine: 4.4, growl: 0.9, lean: 0.005, grip: 8.2, springs: { rate: 1.1, damping: 0.4 }, dust: 0.08 },
  zamyad: { drive: [1, 0], mass: 1750, name: "Zamyad", persian: "زامیاد", speed: 12, engine: 3, growl: 0.72, lean: 0.0085, grip: 6, brakes: 6.6, dust: 0.6,
    boxes: [{ z: -0.05, width: 1.68, depth: 4.6, top: 1.12 }, { z: 0.25, width: 1.3, depth: 1.5, top: 1.8 }], nose: 2.3, probes: [1.4, 0, -1.45], axles: [-1.4, 1.45], rear: undefined, exhaust: { x: -0.4, y: 0.34, z: -2.42, smoke: 1 } },
};
/** Vans and buses: the driver sits right in the nose, behind an upright windscreen. `sill` is the foot of the door, above the arch of the front wheel. */
interface Cab { half: number; back: number; front: number; belt: number; roof: number; axles: [number, number]; wheel: number; taper: number; seat: CarSpec["seat"]; door: [back: number, front: number, sill: number] }
function cabSpec(kind: VehicleKind, { half, back, front, belt, roof, axles, wheel, taper, seat, door: [latch, hinge, low] }: Cab, temper: Pick<CarSpec, "name" | "persian"> & Partial<CarSpec>): CarSpec {
  const high = roof - 0.27, inner = half - 0.11, tilt = (half * taper * (high - belt)) / (high - low), n = Math.max(3, Math.round((front - back) / 1.5)), end = half * 0.95;
  return {
    object: `Parked ${kind}`, axles, wheelRadius: wheel, speed: 12, engine: 3, brakes: 7, lock: 0.62, lean: 0.008, grip: 6.2, springs: { rate: 1.25, damping: 0.32 }, growl: 0.8,
    probes: Array.from({ length: n }, (_, i) => T.MathUtils.lerp(front - end, back + end, i / (n - 1))), room: half + 0.05,
    boxes: [{ z: (front + back) / 2, width: half * 2, depth: front - back + 0.12, top: roof }, { z: (front + back) / 2 - 0.1, width: half * 2 - 0.3, depth: front - back - 0.6, top: roof }],
    seat, wheel: { y: seat.hip + 0.33, z: seat.z + 0.45, tilt: -0.45, radius: 0.175 }, floor: seat.hip - 0.24,
    door: { front: hinge, back: latch, low, belt, high, slope: 0.25, inner: inner + tilt * 0.5, upper: inner - tilt * 0.5, hinge: half - 0.02 },
    exhaust: { x: -half * 0.5, y: 0.26, z: back - 0.05, smoke: 0.6 }, track: half - 0.1, wiper: { pivots: [seat.x + 0.14, -0.08], low: 0, length: 0.42 }, dust: 0.3, step: { x: half + 0.41, z: latch + 0.1 }, nose: front, ...temper,
  };
}
const BIKE: Omit<CarSpec, "object" | "name" | "persian"> = {
  bike: true, mass: 230, drive: [1, 0], axles: [-0.63, 0.66], wheelRadius: 0.31, speed: 16, engine: 4.4, brakes: 7.4, lock: 0.55, lean: -1 / 9.81, grip: 7.4, springs: { rate: 1.7, damping: 0.75 }, growl: 1.75,
  probes: [0.56, -0.56], room: 0.42, boxes: [{ z: 0, width: 0.62, depth: 1.95, top: 0.86 }, { z: -0.4, width: 0.24, depth: 0.7, top: 0.87 }],
  seat: { x: 0, hip: 0.96, z: -0.22 }, wheel: { y: 1.085, z: 0.27, tilt: 0, radius: 0.37 }, floor: 0.3,
  // Only what boarding asks for: where to stand
  door: { front: 0.2, back: -0.3, low: 0.3, belt: 2, high: 2.2, slope: 0, inner: 0.3, upper: 0.3, hinge: 0.3 }, step: { x: 0.52, z: -0.2 }, nose: 0.75,
  exhaust: { x: -0.175, y: 0.37, z: -0.9, smoke: 0.7 }, track: 0.02, wiper: { pivots: [0, 0], low: 0, length: 0 }, dust: 0.2,
};
/** Those that are not ordinary cars. */
const SPECIAL: Record<Exclude<VehicleKind, keyof typeof TEMPER>, () => CarSpec> = {
  taxi: () => ({ ...GARAGE.paykan, object: "Parked taxi", name: "Paykan taxi", persian: "تاکسی پیکان", dust: 0.3 }),
  van: () => cabSpec("van", { half: 0.82, back: -2.06, front: 2.1, belt: 1.08, roof: 1.92, axles: [-1.25, 1.35], wheel: 0.3, taper: 0.09, seat: { x: 0.35, hip: 0.86, z: 0.62 }, door: [0.38, 1.24, 0.7] }, { name: "van", persian: "ون", speed: 13, engine: 3.3 }),
  taxivan: () => cabSpec("taxivan", { half: 0.82, back: -2.12, front: 2.1, belt: 1.08, roof: 1.88, axles: [-1.3, 1.3], wheel: 0.3, taper: 0.08, seat: { x: 0.34, hip: 0.84, z: 1.07 }, door: [0.99, 1.79, 0.7] }, { name: "taxi van", persian: "ون تاکسی", speed: 12.5, engine: 3.1 }),
  minibus: () => cabSpec("minibus", { half: 0.92, back: -2.62, front: 2.5, belt: 1.24, roof: 2.3, axles: [-1.6, 1.5], wheel: 0.35, taper: 0.08, seat: { x: 0.386, hip: 1, z: 1.47 }, door: [1.39, 2.19, 0.8] }, { name: "minibus", persian: "مینی‌بوس", mass: 2900, drive: [1, 0], speed: 11.5, engine: 2.5, growl: 0.6, lean: 0.009, brakes: 6.4, lock: 0.66 }),
  bus: () => cabSpec("bus", { half: 1.12, back: -3.7, front: 3.68, belt: 1.34, roof: 2.8, axles: [-2.1, 2.1], wheel: 0.44, taper: 0.035, seat: { x: 0.55, hip: 1.22, z: 2.63 }, door: [2.15, 3.23, 0.98] }, {
    name: "city bus", persian: "اتوبوس شهری", mass: 8200, drive: [1, 0], speed: 11, engine: 2.1, growl: 0.42, lean: 0.009, brakes: 6, grip: 5.6, lock: 0.74, springs: { rate: 0.95, damping: 0.34 }, sole: true,
    wheel: { y: 1.5, z: 2.99, tilt: -0.9, radius: 0.21 }, floor: 0.75, wiper: { pivots: [0.72, -0.12], low: -0.27, length: 0.72 }, exhaust: { x: -0.6, y: 0.4, z: -3.74, smoke: 1 },
  }),
  rider: () => ({ ...BIKE, object: "Parked rider", name: "motorbike", persian: "موتورسیکلت" }),
  courier: () => ({ ...BIKE, object: "Parked courier", name: "delivery motorbike", persian: "موتور پیک", speed: 15 }),
};
const specs = new Map<VehicleKind, CarSpec>();
const isSpecial = (kind: VehicleKind): kind is keyof typeof SPECIAL => kind in SPECIAL;
/** Everything needed to drive a vehicle of this kind. */
export function specFor(kind: VehicleKind): CarSpec {
  const known = specs.get(kind) ?? (isSpecial(kind) ? SPECIAL[kind]() : undefined);
  if (known) { specs.set(kind, known); return known; }
  const temper = TEMPER[kind as keyof typeof TEMPER], c = kind === "zamyad" ? ZAMYAD : (CARS as Record<string, Saloon>)[kind], { half, back, front, belt, roof, cabin: [rear, rearTop, frontTop, screen] } = c;
  // The same lines as in `bodywork`
  const cab = half * (1 - 0.24 * (belt - 0.62) ** 2 - 0.05 * (belt - 0.62)) - 0.035, up = roof - 0.05 - belt, lean = c.narrow ?? 0.27;
  const eave = cab * (1 - lean * 0.8 * up - lean * 0.5 * up * up), hip = Math.min(belt - 0.36, roof - 0.93), low = 0.3, high = roof - 0.07;
  const tilt = (cab - 0.1 - (eave - 0.055)) / (high - belt), inner = cab - 0.1 + tilt * (belt - low), latch = c.doors.at(-1) ?? rear + 0.1, far = c.axles.length - 1;
  const spec: CarSpec = {
    object: `Parked ${kind}`, axles: [c.axles[0], c.axles[far]], wheelRadius: c.wheel, speed: 14.5, engine: 3.8, brakes: 8.6, lock: 0.58, lean: 0.0058, grip: 7.5,
    springs: { rate: 1.45, damping: 0.34 }, growl: 1, probes: [front - 0.84, 0, back + 0.84], room: half + 0.05,
    boxes: [{ z: (front + back) / 2 + 0.025, width: half * 2, depth: front - back + 0.15, top: belt }, { z: (rearTop + frontTop) / 2, width: half * 2 - 0.36, depth: frontTop - rearTop + 0.4, top: roof }],
    seat: { x: cab * 0.46, hip, z: frontTop - 0.2 }, wheel: { y: hip + 0.33, z: frontTop + 0.25, tilt: -0.45, radius: 0.175 },
    door: { front: screen - 0.13, back: latch, low, belt, high, slope: (screen - frontTop) / up, inner, upper: inner - tilt * (high - low), hinge: half - 0.02 },
    rear: c.doors.length > 1 ? rear + 0.42 : undefined, exhaust: { x: -half * 0.55, y: 0.25, z: back - 0.06, smoke: 0.5 }, track: half - 0.09,
    wiper: { pivots: [0.52, -0.06], low: belt + 0.045 - hip - 0.33, length: 0.42 }, dust: 0.25, step: { x: half + 0.41, z: latch + 0.1 }, nose: front, ...temper,
  };
  specs.set(kind, spec);
  return spec;
}

/** One vehicle ready for the road, facing +Z, and the few numbers that animate it. A `parked` one is empty and dark. */
export function buildTraffic(kind: VehicleKind, paint = 0xffffff, parked = false, look?: Look) {
  const root = new T.Object3D(), driver = parked ? undefined : look ?? DRIVERS_SEEN[AT_WHEEL[kind] ?? 0];
  let made: ReturnType<Parts["build"]>;
  if (kind === "taxi") {
    const k = new Parts().absorb(buildPaykan(paint, true)), { seat, wheel } = GARAGE.paykan, grip = (s: number): Point => [seat.x + s * wheel.radius, wheel.y + 0.02, wheel.z - 0.03];
    k.add(at(new T.TorusGeometry(wheel.radius, 0.014, 6, 18).rotateX(-wheel.tilt), seat.x, wheel.y, wheel.z), 0x17181b, { loose: "steering" }).box(wheel.radius * 1.9, 0.02, 0.02, seat.x, wheel.y, wheel.z, 0x17181b, { loose: "steering" });
    if (driver) {
      person(k, driver, [seat.x, seat.hip - 0.05, seat.z], { hands: [grip(1), grip(-1)] });
      // A fare in the back
      person(k, { skin: 0xd9a67c, shirt: 0x54406a, hair: 0x3a2a22, head: "scarf", wear: 0x8a3f4a }, [-seat.x * 0.95, seat.hip - 0.03, seat.z - 0.78], { turn: -0.5 });
    }
    made = k.build();
  } else made = kind === "zamyad" ? zamyad(driver) : kind === "bus" ? bus(parked) : kind === "van" ? van(driver) : kind === "minibus" || kind === "taxivan" ? minibus(kind === "taxivan", driver)
    : kind === "courier" || kind === "rider" ? motorbike(paint, kind === "courier", parked) : saloon(kind, paint, driver);
  const { body, glass } = made;
  const panes = glass && new T.Mesh(glass, parked ? tinted : windows);
  if (panes) root.add(panes);
  const { material, state } = roadPaint(parked, specFor(kind).axles);
  const shell = new T.Mesh(body, material);
  shell.castShadow = shell.receiveShadow = true;
  root.add(shell);
  root.userData.moving = !parked;
  root.userData.whole = true;
  return { root, state, shell, panes };
}
