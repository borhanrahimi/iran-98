import * as T from "three";
import { DETAIL } from "../graphics";
import { NIGHT } from "./night";

// House fronts out of repeated parts. A front is a grid of tiles, one for each room and floor, standing 35 cm before a plain
// core. Openings are real holes with the glass at the back of them. All parts share one material: `own` says how much
// a vertex takes the colour of its house and whether it is glass, a curtain or a lamp. From afar only the cores are drawn,
// and their shader paints the same grid of windows, so nothing changes shape at a distance and lights stay on at night.

/** Size that tiles are modelled at, in meters, and how far the glass and the core lie behind the front. */
export const TILE = { width: 3.2, height: 3.1, deep: 0.35 };
/** What a surface is made of: 0 painted, 1 glass, 2 curtain, 3 always lit after dark. */
type Stuff = 0 | 1 | 2 | 3;
interface Paint { color: number; wall?: number; stuff?: Stuff }
type V = [number, number, number];

class Form {
  position: number[] = []; normal: number[] = []; color: number[] = []; own: number[] = [];
  private tone = new T.Color();
  /** Corners against the clock, seen from the front. */
  quad(a: V, b: V, c: V, d: V, { color, wall = 0, stuff = 0 }: Paint) {
    const u = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = u.cross(new T.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize();
    this.tone.setHex(color);
    for (const p of [a, b, c, a, c, d]) { this.position.push(...p); this.normal.push(n.x, n.y, n.z); this.color.push(this.tone.r, this.tone.g, this.tone.b); this.own.push(wall, stuff); }
    return this;
  }
  /** A box; its back is left out unless asked for. */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, paint: Paint, back = false) {
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], paint).quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], paint)
      .quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], paint).quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], paint).quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], paint);
    return back ? this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], paint) : this;
  }
  /** The wall of a whole tile round one opening, with the sides of the hole. */
  wall(x0: number, x1: number, y0: number, y1: number, paint: Paint = WALL, deep = 0.3) {
    const w = TILE.width / 2, h = TILE.height, shade = { ...paint, color: mix(paint.color, 0x000000, 0.22) };
    if (y0 > 0) this.quad([-w, 0, 0], [w, 0, 0], [w, y0, 0], [-w, y0, 0], paint);
    if (y1 < h) this.quad([-w, y1, 0], [w, y1, 0], [w, h, 0], [-w, h, 0], paint);
    this.quad([-w, y0, 0], [x0, y0, 0], [x0, y1, 0], [-w, y1, 0], paint).quad([x1, y0, 0], [w, y0, 0], [w, y1, 0], [x1, y1, 0], paint);
    return this.quad([x0, y0, 0], [x0, y0, -deep], [x0, y1, -deep], [x0, y1, 0], shade).quad([x1, y0, -deep], [x1, y0, 0], [x1, y1, 0], [x1, y1, -deep], shade)
      .quad([x0, y1, -deep], [x1, y1, -deep], [x1, y1, 0], [x0, y1, 0], shade).quad([x0, y0, 0], [x1, y0, 0], [x1, y0, -deep], [x0, y0, -deep], paint);
  }
  /** Glass in a frame with `n` leaves, and a pair of curtains behind. */
  pane(x0: number, x1: number, y0: number, y1: number, n: number, frame = FRAME, curtains = true) {
    const z = -0.28, f = 0.07, side = (x1 - x0) * 0.2;
    if (curtains) this.quad([x0 + side, y0, z], [x1 - side, y0, z], [x1 - side, y1, z], [x0 + side, y1, z], GLASS).quad([x0, y0, z], [x0 + side, y0, z], [x0 + side, y1, z], [x0, y1, z], CURTAIN).quad([x1 - side, y0, z], [x1, y0, z], [x1, y1, z], [x1 - side, y1, z], CURTAIN);
    else this.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], GLASS);
    this.box(x0, x1, y0, y0 + f, z, z + 0.09, frame).box(x0, x1, y1 - f, y1, z, z + 0.09, frame);
    for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0 - f) * i) / n; this.box(x, x + f, y0, y1, z, z + 0.09, frame); }
    return this;
  }
  build() {
    const geometry = new T.BufferGeometry();
    for (const [name, list, size] of [["position", this.position, 3], ["normal", this.normal, 3], ["color", this.color, 3], ["own", this.own, 2]] as const) geometry.setAttribute(name, new T.Float32BufferAttribute(list, size));
    return geometry;
  }
}
const mix = (a: number, b: number, t: number) => new T.Color(a).lerp(new T.Color(b), t).getHex();
const WALL: Paint = { color: 0xffffff, wall: 1 }, FRAME: Paint = { color: 0x35383b }, PALE: Paint = { color: 0xe9e2d4 }, STONE: Paint = { color: 0xd9ccb4 }, IRON: Paint = { color: 0x2b3134 }, WOOD: Paint = { color: 0x6b4327 };
const GLASS: Paint = { color: 0x43606c, stuff: 1 }, CURTAIN: Paint = { color: 0xffffff, stuff: 2 }, STEEL: Paint = { color: 0x9aa2a4 }, TURQUOISE: Paint = { color: 0x2f98a3 }, LAMP: Paint = { color: 0xfff0cc, stuff: 3 };
const W = TILE.width / 2, H = TILE.height, F = () => new Form();
const railing = (form: Form, x0: number, x1: number, y: number, z0: number, z1: number, paint: Paint) => {
  form.box(x0, x1, y + 0.92, y + 0.98, z1 - 0.05, z1, paint, true).box(x0, x0 + 0.05, y + 0.92, y + 0.98, z0, z1, paint).box(x1 - 0.05, x1, y + 0.92, y + 0.98, z0, z1, paint);
  for (let i = 0; i <= 8; i++) { const x = x0 + ((x1 - x0 - 0.035) * i) / 8; form.box(x, x + 0.035, y, y + 0.92, z1 - 0.04, z1, paint); }
  return form;
};
/** Outline of a pointed Persian arch, from its left foot to its right one. */
const arch = (half: number, spring: number, top: number): [number, number][] => [[-half, 0], [-half, spring], [-half * 0.93, spring + (top - spring) * 0.42], [-half * 0.68, spring + (top - spring) * 0.72], [0, top], [half * 0.68, spring + (top - spring) * 0.72], [half * 0.93, spring + (top - spring) * 0.42], [half, spring], [half, 0]];
/** A tile with an arched opening that starts at `foot`. */
function arched(half: number, foot: number, spring: number, top: number, fill: Paint, rim: Paint) {
  const form = F(), line = arch(half, spring, top), shade = { ...WALL, color: 0xbfb6a8 };
  if (foot) form.quad([-W, 0, 0], [W, 0, 0], [W, foot, 0], [-W, foot, 0], WALL);
  form.quad([-W, foot, 0], [-half, foot, 0], [-half, H, 0], [-W, H, 0], WALL).quad([half, foot, 0], [W, foot, 0], [W, H, 0], [half, H, 0], WALL);
  for (let i = 1; i < line.length - 2; i++) { const [ax, ay] = line[i], [bx, by] = line[i + 1]; form.quad([ax, foot + ay, 0], [bx, foot + by, 0], [bx, H, 0], [ax, H, 0], WALL).quad([ax, 0 + foot, -0.27], [bx, 0 + foot, -0.27], [bx, foot + by, -0.27], [ax, foot + ay, -0.27], fill); }
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, ay] = line[i], [bx, by] = line[i + 1], out = 1.1;
    form.quad([ax, foot + ay, -0.3], [bx, foot + by, -0.3], [bx, foot + by, 0.02], [ax, foot + ay, 0.02], shade).quad([bx, foot + by, -0.3], [ax, foot + ay, -0.3], [ax, foot + ay, 0.02], [bx, foot + by, 0.02], shade);
    form.quad([ax, foot + ay, 0.03], [bx, foot + by, 0.03], [bx * out, foot + by * 1.05, 0.03], [ax * out, foot + ay * 1.05, 0.03], rim);
  }
  return form;
}

const makers = {
  /** Two leaves in a deep reveal, with a stone sill. */
  window: () => F().wall(-0.95, 0.95, 0.95, 2.5).pane(-0.95, 0.95, 0.95, 2.5, 2).box(-1.05, 1.05, 0.86, 0.95, -0.3, 0.09, STONE),
  small: () => F().wall(-0.55, 0.55, 1.35, 2.35).pane(-0.55, 0.55, 1.35, 2.35, 1, PALE).box(-0.62, 0.62, 1.27, 1.35, -0.3, 0.07, STONE),
  /** Window from wall to wall between dark fins. */
  ribbon: () => F().wall(-1.5, 1.5, 0.8, 2.65).pane(-1.5, 1.5, 0.8, 2.65, 3, FRAME, false).box(-1.6, -1.48, 0, H, -0.02, 0.16, FRAME).box(1.48, 1.6, 0, H, -0.02, 0.16, FRAME),
  blank: () => F().quad([-W, 0, 0], [W, 0, 0], [W, H, 0], [-W, H, 0], WALL),
  /** A door onto a balcony with an iron railing, and a pot of green. */
  balcony: () => railing(F().wall(-1.15, 1.15, 0.05, 2.45).pane(-1.15, 1.15, 0.05, 2.45, 3).box(-1.5, 1.5, -0.13, 0.03, -0.05, 1.15, PALE, true), -1.48, 1.48, 0.03, 0, 1.13, IRON).box(0.85, 1.25, 0.03, 0.32, 0.72, 1.02, { color: 0xa9603d }).box(0.8, 1.3, 0.32, 0.72, 0.68, 1.06, { color: 0x5c7f36 }),
  /** A wide balcony of the newer houses, behind glass. */
  terrace: () => F().wall(-1.45, 1.45, 0.05, 2.6).pane(-1.45, 1.45, 0.05, 2.6, 4).box(-1.6, 1.6, -0.2, 0.03, -0.05, 1.35, STONE, true).box(-1.58, 1.58, 0.05, 0.92, 1.28, 1.31, { color: 0x86a9b0 }, true).box(-1.6, 1.6, 0.92, 0.98, 1.25, 1.34, STEEL, true).box(-1.6, -1.5, 0.03, 2.9, 0, 1.35, WALL).box(1.5, 1.6, 0.03, 2.9, 0, 1.35, WALL),
  /** House door with its number, bells, a lamp, the gas and electricity meters. */
  entry: () => F().wall(-0.7, 0.75, 0.02, 2.45).box(-0.7, 0.75, 0.02, 2.45, -0.3, -0.24, { color: 0x4b3a30 }).box(-0.66, -0.02, 0.1, 2.0, -0.24, -0.2, { color: 0x3d2f27 }).box(0.06, 0.7, 0.1, 2.0, -0.24, -0.2, { color: 0x3d2f27 })
    .quad([-0.66, 2.08, -0.2], [0.7, 2.08, -0.2], [0.7, 2.4, -0.2], [-0.66, 2.4, -0.2], LAMP).box(-0.9, 0.95, 2.52, 2.62, -0.1, 0.62, STONE, true).box(0.86, 1.2, 1.72, 1.95, 0, 0.03, { color: 0x1f55a0 }).box(0.89, 1.17, 1.8, 1.87, 0.03, 0.035, { color: 0xf5f3ea })
    .box(0.92, 1.08, 1.32, 1.56, 0, 0.04, STEEL).box(-1.42, -0.98, 1.0, 1.55, 0, 0.17, { color: 0xb9bcb6 }).box(-1.36, -1.04, 1.24, 1.46, 0.17, 0.18, { color: 0x2f3a3f }).box(-1.3, -1.1, 0.5, 0.86, 0, 0.16, { color: 0xd4a637 }).box(-1.22, -1.18, 0, 0.5, 0.05, 0.09, { color: 0xd4a637 }),
  /** Ribbed metal door of a garage under a lamp. */
  garage: () => { const form = F().wall(-1.4, 1.4, 0.0, 2.45); for (let i = 0; i < 7; i++) form.box(-1.4, 1.4, i * 0.35, i * 0.35 + 0.31, -0.3, i % 2 ? -0.22 : -0.24, { color: i === 4 ? 0x6f7d80 : 0x7d8b8e }); return form.box(-0.16, 0.16, 2.62, 2.74, 0, 0.2, LAMP); },
  /** Ramp down to parking below the house. */
  ramp: () => F().wall(-1.5, 1.5, 0, 2.5).quad([-1.5, 0, -0.29], [1.5, 0, -0.29], [1.5, 2.5, -0.29], [-1.5, 2.5, -0.29], { color: 0x15181a }).box(-1.5, 1.5, 2.2, 2.5, -0.26, -0.1, { color: 0xe2b43c }).box(-0.9, 0.9, 2.27, 2.43, -0.1, -0.09, { color: 0x24282b }).quad([-1.5, 0.02, 0.02], [1.5, 0.02, 0.02], [1.5, 0.75, -0.28], [-1.5, 0.75, -0.28], { color: 0x57595b }),
  /** Shop: goods behind glass, a door, an awning and the wall for the sign. */
  shop: () => { const form = F().wall(-1.5, 1.5, 0.02, 2.35).quad([-1.5, 0.35, -0.29], [1.5, 0.35, -0.29], [1.5, 2.35, -0.29], [-1.5, 2.35, -0.29], { color: 0xd9b98a, stuff: 3 }).box(-1.5, 1.5, 0.02, 0.38, -0.3, -0.16, { color: 0x6d655c });
    [0xb5452f, 0x3f7d62, 0xd9a441, 0x3b6fa0, 0xc9c2b2, 0x8a4c79, 0xd07a35].forEach((color, i) => form.box(-1.42 + i * 0.29, -1.2 + i * 0.29, 0.38, 0.62 + ((i * 7) % 4) * 0.2, -0.29, -0.2, { color }).box(-1.42 + i * 0.29, -1.2 + i * 0.29, 1.32, 1.5 + ((i * 5) % 3) * 0.13, -0.29, -0.22, { color }));
    return form.box(-1.45, 0.6, 1.26, 1.3, -0.29, -0.18, FRAME).box(0.62, 0.7, 0.02, 2.35, -0.3, -0.08, FRAME).box(0.7, 1.45, 0.02, 0.3, -0.3, -0.1, FRAME).box(1.42, 1.5, 0.02, 2.35, -0.3, -0.08, FRAME).box(-1.5, -1.42, 0.02, 2.35, -0.3, -0.08, FRAME).box(-1.5, 1.5, 2.28, 2.35, -0.3, -0.05, FRAME); },
  awning: () => { const form = F(); for (let i = 0; i < 8; i++) { const x = -1.52 + i * 0.38, paint = i % 2 ? PALE : WALL; form.quad([x, 2.02, 0.95], [x + 0.38, 2.02, 0.95], [x + 0.38, 2.38, 0], [x, 2.38, 0], paint).quad([x + 0.38, 2.02, 0.95], [x, 2.02, 0.95], [x, 2.38, 0], [x + 0.38, 2.38, 0], paint).quad([x, 1.84, 0.95], [x + 0.38, 1.84, 0.95], [x + 0.38, 2.02, 0.95], [x, 2.02, 0.95], paint); } return form; },
  /** Wooden double door under a pointed arch with a band of tiles. */
  oldDoor: () => arched(0.95, 0, 1.75, 2.6, WOOD, TURQUOISE).box(-0.03, 0.03, 0, 1.95, -0.27, -0.22, { color: 0x3a2415 }).box(-0.8, -0.12, 0.2, 1.7, -0.27, -0.24, { color: 0x7d5232 }).box(0.12, 0.8, 0.2, 1.7, -0.27, -0.24, { color: 0x7d5232 }).box(-0.14, -0.07, 1.0, 1.16, -0.24, -0.17, { color: 0xc8963e }).box(0.07, 0.14, 1.0, 1.16, -0.24, -0.17, { color: 0xc8963e }).box(-1.5, -1.0, 0, 0.45, 0, 0.38, STONE).box(1.0, 1.5, 0, 0.45, 0, 0.38, STONE),
  /** Upper room with an arched window of small coloured panes. */
  orosi: () => { const form = arched(0.9, 0.7, 1.15, 1.95, { color: 0x4e6a70, stuff: 1 }, { color: 0xd8c39a }); for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) form.box(-0.76 + i * 0.4, -0.44 + i * 0.4, 1.62 + k * 0.3, 1.86 + k * 0.3, -0.27, -0.25, { color: [0xb8432f, 0x2f6f9f, 0xd9a93a, 0x3f8a5a][(i + k * 2) % 4], stuff: 3 }); return form.box(-0.9, 0.9, 1.48, 1.56, -0.27, -0.2, WOOD).box(-0.04, 0.04, 0.7, 2.4, -0.27, -0.2, WOOD); },
  /** Shallow blind arch in a garden wall of brick. */
  niche: () => arched(0.95, 0.35, 1.25, 2.0, { ...WALL, color: 0xd6cbb8 }, { ...WALL, color: 0xe6dccb }),
  bazaarShop: () => arched(1.3, 0, 1.65, 2.65, { color: 0xcf9f63, stuff: 3 }, TURQUOISE).box(-1.2, 1.2, 0, 0.7, -0.27, 0.35, WOOD).box(-1.1, -0.45, 0.7, 0.98, -0.2, 0.28, { color: 0xc4502e }).box(-0.35, 0.3, 0.7, 0.92, -0.2, 0.28, { color: 0xd9a736 }).box(0.4, 1.1, 0.7, 1.02, -0.2, 0.28, { color: 0x5b7a3a }).box(-1.1, 1.1, 1.5, 1.95, -0.27, -0.2, { color: 0x8d3345 }),
  /** Sheet-metal double door of a small house. */
  metalDoor: () => F().wall(-1.0, 1.0, 0, 2.3).box(-1.0, -0.02, 0, 2.3, -0.3, -0.22, WALL).box(0.02, 1.0, 0, 2.3, -0.3, -0.22, WALL).box(-0.85, -0.15, 0.3, 1.0, -0.22, -0.18, STEEL).box(0.15, 0.85, 0.3, 1.0, -0.22, -0.18, STEEL).box(-0.85, -0.15, 1.2, 2.05, -0.22, -0.18, STEEL).box(0.15, 0.85, 1.2, 2.05, -0.22, -0.18, STEEL).box(1.12, 1.4, 1.7, 1.9, 0, 0.03, { color: 0x1f55a0 }),
  /** Tall iron gate of a garden, with spikes and stone posts. */
  gate: () => { const form = F().box(-1.6, -1.25, 0, 2.9, -0.3, 0.08, STONE, true).box(1.25, 1.6, 0, 2.9, -0.3, 0.08, STONE, true).box(-1.62, -1.2, 2.9, 3.02, -0.33, 0.12, PALE, true).box(1.2, 1.62, 2.9, 3.02, -0.33, 0.12, PALE, true).box(-1.25, 1.25, 0.05, 1.3, -0.14, -0.08, WALL, true); for (let i = 0; i < 13; i++) { const x = -1.2 + i * 0.195; form.box(x, x + 0.04, 1.3, 2.35 + 0.3 * Math.sin((i / 12) * Math.PI), -0.13, -0.09, IRON, true); } return form.box(-1.25, 1.25, 2.1, 2.16, -0.14, -0.08, IRON, true).box(-1.5, -1.34, 3.02, 3.3, -0.2, -0.04, LAMP, true).box(1.34, 1.5, 3.02, 3.3, -0.2, -0.04, LAMP, true); },
  /** Outdoor half of an air conditioner under a window. */
  unit: () => F().box(-0.42, 0.42, 0.18, 0.72, 0.04, 0.36, PALE).box(-0.3, 0.12, 0.25, 0.65, 0.36, 0.37, { color: 0x4a5053 }).box(-0.36, -0.3, 0.06, 0.18, 0, 0.34, STEEL).box(0.3, 0.36, 0.06, 0.18, 0, 0.34, STEEL),
  // On the roof; these stand on y = 0
  cooler: () => F().box(-0.55, 0.55, 0.45, 1.5, -0.55, 0.55, { color: 0xb9c0bd }, true).box(-0.45, 0.45, 0.6, 1.35, 0.55, 0.57, { color: 0x7f8986 }).box(0.55, 0.57, 0.6, 1.35, -0.45, 0.45, { color: 0x7f8986 }).box(-0.5, -0.42, 0, 0.45, -0.5, -0.42, STEEL, true).box(0.42, 0.5, 0, 0.45, -0.5, -0.42, STEEL, true).box(-0.5, -0.42, 0, 0.45, 0.42, 0.5, STEEL, true).box(0.42, 0.5, 0, 0.45, 0.42, 0.5, STEEL, true).box(-0.3, 0.3, 0, 0.62, -1.0, -0.5, STEEL, true),
  tank: () => { const form = F(), n = 10, r = 0.55; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, p = (t: number, y: number, k = r): V => [Math.sin(t) * k, y, Math.cos(t) * k]; form.quad(p(a, 0.35), p(b, 0.35), p(b, 1.55), p(a, 1.55), { color: 0x3f78a8 }).quad(p(a, 1.55), p(b, 1.55), p(b, 1.7, 0.2), p(a, 1.7, 0.2), { color: 0x4a86b8 }); } return form.box(-0.6, 0.6, 0.25, 0.35, -0.6, 0.6, STEEL, true).box(-0.55, -0.47, 0, 0.25, -0.5, 0.5, STEEL, true).box(0.47, 0.55, 0, 0.25, -0.5, 0.5, STEEL, true); },
  dish: () => { const form = F().box(-0.03, 0.03, 0, 0.75, -0.03, 0.03, STEEL, true), n = 9, p = (i: number, r: number): V => { const a = (i / n) * Math.PI * 2, x = Math.cos(a) * r, y = Math.sin(a) * r; return [x, 0.95 + y * 0.82, 0.1 + r * r * 0.5 - y * 0.5]; }; for (let i = 0; i < n; i++) { form.quad(p(i, 0.02), p(i, 0.5), p(i + 1, 0.5), p(i + 1, 0.02), PALE).quad(p(i + 1, 0.02), p(i + 1, 0.5), p(i, 0.5), p(i, 0.02), STEEL); } return form; },
  /** Stair up to the roof. */
  hut: () => F().box(-1.5, 1.5, 0, 2.35, -1.3, 1.3, WALL, true).box(-1.62, 1.62, 2.35, 2.5, -1.42, 1.42, PALE, true).box(-0.45, 0.45, 0, 1.95, 1.3, 1.33, { color: 0x5f6f73 }),
  // One metre each way and scaled to fit
  block: () => F().box(-0.5, 0.5, 0, 1, -0.5, 0.5, WALL, true),
  slab: () => F().box(-0.5, 0.5, 0, 1, -0.5, 0.5, { color: 0xe6dcc6 }, true),
  concrete: () => F().box(-0.5, 0.5, 0, 1, -0.5, 0.5, { color: 0xa8a49b }, true),
  /** Low wall round the edge of a roof. */
  rim: () => { const t = 0.022; return F().box(-0.5, 0.5, 0, 1, 0.5 - t, 0.5, WALL, true).box(-0.5, 0.5, 0, 1, -0.5, -0.5 + t, WALL, true).box(-0.5, -0.5 + t, 0, 1, -0.5, 0.5, WALL, true).box(0.5 - t, 0.5, 0, 1, -0.5, 0.5, WALL, true); },
  /** Shallow metal roof of a workshop. */
  gable: () => { const roof = { color: 0x7f8d92 }, end: Paint = { ...WALL, color: 0xe8e0d2 }; return F().quad([-0.5, 0, 0.52], [0.5, 0, 0.52], [0.5, 1, 0], [-0.5, 1, 0], roof).quad([0.5, 0, -0.52], [-0.5, 0, -0.52], [-0.5, 1, 0], [0.5, 1, 0], roof).quad([0.49, 0, 0.5], [0.49, 0, -0.5], [0.49, 1, 0], [0.49, 1, 0], end).quad([-0.49, 0, -0.5], [-0.49, 0, 0.5], [-0.49, 1, 0], [-0.49, 1, 0], end); },
  tree: () => {
    const form = F().box(-0.12, 0.12, 0, 2.2, -0.12, 0.12, { color: 0x6a4d35 }, true);
    for (const [x, y, z, r, shade] of [[0, 3.1, 0, 1.25, 0xffffff], [0.75, 2.6, 0.35, 0.85, 0xdfe6cf], [-0.7, 2.7, -0.25, 0.9, 0xe9eedb], [0.1, 2.5, -0.8, 0.75, 0xcfd8bd]]) {
      const ball = new T.IcosahedronGeometry(r, r > 1 ? 1 : 0), at = ball.getAttribute("position"), v = (i: number): V => { const k = 0.9 + 0.2 * Math.abs(Math.sin(at.getX(i) * 9 + at.getY(i) * 7 + at.getZ(i) * 5)); return [x + at.getX(i) * k, y + at.getY(i) * k * 0.88, z + at.getZ(i) * k]; };
      for (let i = 0; i < at.count; i += 3) { const [a, b, c] = [v(i), v(i + 1), v(i + 2)]; form.quad(a, b, c, c, { color: mix(shade, 0x8a9a70, i % 9 ? 0 : 0.35), wall: 1 }); }
    }
    return form;
  },
  cypress: () => { const form = F().box(-0.1, 0.1, 0, 0.7, -0.1, 0.1, { color: 0x6a4d35 }, true), n = 7, rows: [number, number][] = [[0.4, 0.45], [1.4, 0.8], [3.2, 0.72], [5.2, 0.42], [6.9, 0.02]]; for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) { const p = (j: number, [y, r]: [number, number]): V => { const a = ((j + k * 0.5) / n) * Math.PI * 2; return [Math.sin(a) * r, y, Math.cos(a) * r]; }; form.quad(p(i, rows[k]), p(i + 1, rows[k]), p(i + 1, rows[k + 1]), p(i, rows[k + 1]), { color: i % 2 ? 0xffffff : 0xd5dcc6, wall: 1 }); } return form; },
  // Beside the road; the road lies towards +Z
  /** Mast with an arm over the road, or two of them back to back for the strip in the middle. */
  lamp: () => mast(F(), [1]),
  twins: () => mast(F(), [1, -1]),
  /** Concrete pole that carries the wires of a side street and a lamp. */
  pole: () => F().box(-0.13, 0.13, 0, 7.4, -0.11, 0.11, { color: 0xa9a59b }, true).box(-0.75, 0.75, 6.75, 6.85, -0.05, 0.05, IRON, true).box(-0.7, -0.62, 6.85, 7.0, -0.04, 0.04, PALE, true).box(0.62, 0.7, 6.85, 7.0, -0.04, 0.04, PALE, true).box(-0.03, 0.03, 5.3, 5.36, 0.1, 1.2, STEEL, true).box(-0.12, 0.12, 5.2, 5.32, 0.85, 1.35, STEEL, true).box(-0.1, 0.1, 5.16, 5.2, 0.88, 1.32, LAMP, true),
  bin: () => F().box(-0.32, 0.32, 0.12, 0.95, -0.28, 0.28, { color: 0x2f6e4c }, true).box(-0.35, 0.35, 0.95, 1.05, -0.31, 0.31, { color: 0x24563b }, true).box(-0.2, 0.2, 0.5, 0.72, 0.28, 0.285, PALE),
  cabinet: () => F().box(-0.45, 0.45, 0, 0.12, -0.24, 0.24, STONE, true).box(-0.42, 0.42, 0.12, 1.3, -0.2, 0.2, { color: 0x9aa39a }, true).box(-0.02, 0.02, 0.2, 1.22, 0.2, 0.21, IRON).box(-0.33, -0.12, 0.8, 1.0, 0.2, 0.21, { color: 0xe0b53a }),
  bench: () => { const form = F(); for (const z of [-0.18, 0, 0.18]) form.box(-0.8, 0.8, 0.42, 0.47, z - 0.07, z + 0.07, WOOD, true); return form.box(-0.8, 0.8, 0.62, 0.86, -0.3, -0.25, WOOD, true).box(-0.7, -0.6, 0, 0.86, -0.29, 0.24, IRON, true).box(0.6, 0.7, 0, 0.42, -0.29, 0.24, IRON, true); },
  shelter: () => F().box(-2, 2, 2.35, 2.47, -0.7, 0.75, { color: 0x3a6f9c }, true).box(-1.95, -1.87, 0, 2.35, -0.65, -0.57, STEEL, true).box(1.87, 1.95, 0, 2.35, -0.65, -0.57, STEEL, true).box(-1.87, 1.87, 0.35, 2.2, -0.63, -0.6, { color: 0x8fb0b8 }, true).box(-1.2, 1.2, 0.42, 0.5, -0.5, -0.1, WOOD, true).box(-1.1, -1.02, 0, 0.42, -0.45, -0.15, STEEL, true).box(1.02, 1.1, 0, 0.42, -0.45, -0.15, STEEL, true).box(1.35, 1.87, 0.5, 2.1, -0.6, -0.55, { color: 0xe9dcae, stuff: 3 }),
  /** Kerb round the soil of a street tree. */
  pit: () => F().box(-0.55, 0.55, -0.3, 0.06, -0.55, 0.55, { color: 0x6b5138 }).box(-0.62, 0.62, -0.3, 0.1, 0.55, 0.63, PALE, true).box(-0.62, 0.62, -0.3, 0.1, -0.63, -0.55, PALE, true).box(-0.63, -0.55, -0.3, 0.1, -0.55, 0.55, PALE, true).box(0.55, 0.63, -0.3, 0.1, -0.55, 0.55, PALE, true),
  shrub: () => { const form = F(), ball = new T.IcosahedronGeometry(0.6, 1), at = ball.getAttribute("position"), v = (i: number): V => [at.getX(i) * 1.15, 0.35 + at.getY(i) * 0.75, at.getZ(i)]; for (let i = 0; i < at.count; i += 3) form.quad(v(i), v(i + 1), v(i + 2), v(i + 2), { color: i % 2 ? 0xffffff : 0xd8dfc4, wall: 1 }); return form; },
  // Fuel station
  roof: () => F().box(-7, 7, 4.6, 5.3, -4, 4, PALE, true).box(-7.02, 7.02, 4.75, 5.0, -4.02, 4.02, { color: 0xc23b2e }, true).quad([-5, 4.59, -2.6], [-5, 4.59, -1.4], [5, 4.59, -1.4], [5, 4.59, -2.6], LAMP).quad([5, 4.59, -2.6], [5, 4.59, -1.4], [-5, 4.59, -1.4], [-5, 4.59, -2.6], LAMP).quad([5, 4.59, 1.4], [5, 4.59, 2.6], [-5, 4.59, 2.6], [-5, 4.59, 1.4], LAMP).box(-4.7, -4.3, 0, 4.6, -0.2, 0.2, STEEL, true).box(4.3, 4.7, 0, 4.6, -0.2, 0.2, STEEL, true),
  pump: () => F().box(-1.5, 1.5, 0, 0.16, -0.5, 0.5, { color: 0xd8c34a }, true).box(-0.45, 0.45, 0.16, 1.8, -0.28, 0.28, PALE, true).box(-0.45, 0.45, 1.45, 1.8, -0.285, 0.285, { color: 0xc23b2e }, true).box(-0.3, 0.3, 1.05, 1.36, -0.29, 0.29, { color: 0x26363b, stuff: 0 }, true).box(0.45, 0.55, 0.7, 1.2, -0.08, 0.08, IRON, true).box(-0.55, -0.45, 0.7, 1.2, -0.08, 0.08, IRON, true),
  /** Tower crane beside unfinished floors. */
  crane: () => { const yellow = { color: 0xd9a227 }, form = F(); for (const x of [-0.6, 0.5]) for (const z of [-0.6, 0.5]) form.box(x, x + 0.1, 0, 27, z, z + 0.1, yellow, true); for (let y = 1; y < 27; y += 2) form.box(-0.6, 0.6, y, y + 0.08, 0.5, 0.58, yellow, true).box(-0.6, 0.6, y, y + 0.08, -0.6, -0.52, yellow, true).box(0.52, 0.6, y + 1, y + 1.08, -0.6, 0.6, yellow, true).box(-0.6, -0.52, y + 1, y + 1.08, -0.6, 0.6, yellow, true); return form.box(-0.5, 0.5, 27, 28.6, -0.5, 0.7, { color: 0xe8e2d0 }, true).box(-0.45, -0.33, 28.4, 28.55, -8, 21, yellow, true).box(0.33, 0.45, 28.4, 28.55, -8, 21, yellow, true).box(-0.08, 0.08, 29.4, 29.5, -6, 19, yellow, true).box(-0.8, 0.8, 27.2, 28.5, -8, -6, { color: 0x8d8a82 }, true).box(-0.02, 0.02, 16, 28.4, 14, 14.04, IRON, true).box(-0.09, 0.09, 29.5, 29.7, -0.1, 0.1, { color: 0xff5a3c, stuff: 3 }, true); },
};
/** Lamp mast with an arm for each side given. */
function mast(form: Form, sides: number[]) {
  form.box(-0.16, 0.16, 0, 0.8, -0.16, 0.16, STEEL, true).box(-0.07, 0.07, 0.8, 7.6, -0.07, 0.07, STEEL, true);
  for (const s of sides) { const [a, b] = [0.05 * s, 2.0 * s].sort((p, q) => p - q), [c, d] = [1.6 * s, 2.5 * s].sort((p, q) => p - q); form.box(-0.045, 0.045, 7.5, 7.59, a, b, STEEL, true).box(-0.15, 0.15, 7.44, 7.58, c, d, STEEL, true).box(-0.13, 0.13, 7.38, 7.44, c + 0.05, d - 0.05, LAMP, true); }
  return form;
}
export type PartName = keyof typeof makers;

/** Shared by all parts. By day curtains differ from flat to flat; at night `mood` decides who is at home. */
function partMaterial() {
  const material = new T.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.night = NIGHT;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 own;\nattribute vec2 mood;\nvarying vec3 vGlow;")
      .replace("#include <color_vertex>", /* glsl */ `#include <color_vertex>
        vColor.rgb = color * mix(vec3(1.0), instanceColor.rgb, own.x);
        float glass = step(0.5, own.y) * step(own.y, 1.5), cloth = step(1.5, own.y) * step(own.y, 2.5), lamp = step(2.5, own.y);
        vec3 fabric = mod(mood.y * 7.0, 1.0) < 0.6 ? mix(vec3(0.74, 0.66, 0.54), vec3(0.9, 0.86, 0.78), mood.y) : mix(vec3(0.42, 0.2, 0.17), vec3(0.2, 0.32, 0.33), mood.y);
        vColor.rgb = mix(vColor.rgb, fabric, cloth);
        vec3 bulb = mix(vec3(1.0, 0.58, 0.25), vec3(1.0, 0.8, 0.55), mood.y);
        vGlow = bulb * mood.x * (glass * 0.85 + cloth * 0.5) + vec3(1.0, 0.76, 0.46) * color * lamp * step(0.12, mood.y);`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float night;\nvarying vec3 vGlow;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow * night;");
  };
  material.customProgramCacheKey = () => "facade part";
  return material;
}
/** The body of a house. `grid` holds rooms across, height of a floor, a number of its own, and the share of windows (0 for none). */
function coreMaterial() {
  const material = new T.MeshLambertMaterial();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.night = NIGHT;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 grid;\nvarying vec4 vGrid;\nvarying vec3 vSpot;")
      .replace("#include <begin_vertex>", /* glsl */ `#include <begin_vertex>
        vGrid = grid;
        vSpot = vec3((position.x + 0.5) * grid.x, (position.y * length(instanceMatrix[1].xyz) - ${FOOT.toFixed(1)}) / grid.y, abs(normal.z));`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float night;\nvarying vec4 vGrid;\nvarying vec3 vSpot;\nfloat dice(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }")
      .replace("#include <emissivemap_fragment>", /* glsl */ `#include <emissivemap_fragment>
        {
          vec2 cell = floor(vSpot.xy), at = fract(vSpot.xy), soft = max(fwidth(vSpot.xy), vec2(0.002)) * 0.75;
          vec2 edge = smoothstep(vec2(0.2, 0.3) - soft, vec2(0.2, 0.3) + soft, at) * (1.0 - smoothstep(vec2(0.8, 0.8) - soft, vec2(0.8, 0.8) + soft, at));
          float pane = edge.x * edge.y * step(0.5, vSpot.z) * step(0.0, vSpot.y) * step(0.01, vGrid.w);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.1, 0.13), pane * 0.86);
          float mood = dice(vec3(cell + 3.0, vGrid.z));
          totalEmissiveRadiance += mix(vec3(1.0, 0.56, 0.24), vec3(1.0, 0.8, 0.55), dice(vec3(cell.yx + 9.0, vGrid.z))) * pane * step(mood, vGrid.w) * night * 0.8;
        }`);
  };
  material.customProgramCacheKey = () => "facade core";
  return material;
}

/** How far foundations reach below the ground, for houses on a slope. */
export const FOOT = 1.5;
/** Side of a square of the city that is drawn or hidden as one, and of the larger squares that the plain bodies come in. */
const CELL = 128, WIDE = 256;
/** How far off fronts are drawn in full, and what else disappears where. Bodies, sheds and cranes are always there. */
const NEAR = 80, REACH: Partial<Record<PartName, number>> = { block: 300, slab: 300, rim: 300, hut: 300, concrete: 620, tree: 620, cypress: 620, lamp: 620, twins: 620, roof: 620, gable: Infinity, crane: Infinity };
interface Item { matrix: T.Matrix4; color: number; mood: [number, number] }

/** Scenery that never moves again: its place in the world is worked out once instead of in every frame. */
export function hold(root: T.Object3D) {
  root.updateWorldMatrix(true, true);
  root.updateMatrixWorld = () => {};
}

/** Collects parts for a whole city, then builds one mesh for each kind of part in each square. */
export function createFacades() {
  const parts = new Map<string, Item[]>(), cores = new Map<string, { matrix: T.Matrix4; color: number; grid: [number, number, number, number] }[]>();
  const square = (x: number, z: number) => `${Math.floor(x / CELL)}/${Math.floor(z / CELL)}`, extras: [x: number, z: number, near: number, object: T.Object3D][] = [], file = <I>(map: Map<string, I[]>, key: string, item: I) => { const list = map.get(key); if (list) list.push(item); else map.set(key, [item]); };
  const pose = (x: number, y: number, z: number, turn: number, w: number, h: number, d: number) => new T.Matrix4().makeRotationY(turn).scale(new T.Vector3(w, h, d)).setPosition(x, y, z);
  return {
    part(name: PartName, x: number, y: number, z: number, turn: number, scale: [number, number, number], color = 0xffffff, mood: [number, number] = [0, 0.5]) { file(parts, `${name}/${square(x, z)}`, { matrix: pose(x, y, z, turn, ...scale), color, mood }); },
    /** The plain body of a house, `y` being the ground. It stands on a foundation. */
    core(x: number, y: number, z: number, turn: number, [w, h, d]: [number, number, number], color: number, grid: [number, number, number, number]) { file(cores, `${Math.floor(x / WIDE)}/${Math.floor(z / WIDE)}`, { matrix: pose(x, y - FOOT, z, turn, w, h + FOOT, d), color, grid }); },
    /** Something else that belongs to a square and disappears with it. */
    add(x: number, z: number, near: number, object: T.Object3D) { extras.push([x, z, near, object]); },
    /** Builds everything under `root`, which must not move, and returns what shows and hides it. */
    build(root: T.Object3D) {
      const groups = new Map<string, { group: T.Object3D; x: number; z: number; near: number }>();
      /** One switch for everything in a square that is seen from equally far. */
      const under = (at: string, near: number) => {
        const key = `${at}/${near}`, held = groups.get(key), [i, k] = at.split("/").map(Number);
        if (held) return held.group;
        const group = new T.Object3D();
        root.add(group);
        groups.set(key, { group, x: (i + 0.5) * CELL, z: (k + 0.5) * CELL, near });
        return group;
      };
      const material = partMaterial(), solid = coreMaterial(), shapes = new Map<PartName, T.BufferGeometry>(), cube = new T.BoxGeometry().translate(0, 0.5, 0), color = new T.Color();
      const shape = (name: PartName) => { let made = shapes.get(name); if (!made) shapes.set(name, (made = makers[name]().build())); return made; };
      /** Copies share the points of a part but have numbers of their own. */
      const own = (from: T.BufferGeometry, name: string, values: Float32Array, size: number) => { const copy = new T.BufferGeometry(); for (const [key, attribute] of Object.entries(from.attributes)) copy.setAttribute(key, attribute); if (from.index) copy.setIndex(from.index); copy.setAttribute(name, new T.InstancedBufferAttribute(values, size)); return copy; };
      const lay = (geometry: T.BufferGeometry, paint: T.Material, items: { matrix: T.Matrix4; color: number }[], cast: boolean, to: T.Object3D) => {
        const mesh = new T.InstancedMesh(geometry, paint, items.length);
        items.forEach((item, i) => { mesh.setMatrixAt(i, item.matrix); mesh.setColorAt(i, color.setHex(item.color)); });
        mesh.castShadow = cast;
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        to.add(mesh);
        return mesh;
      };
      for (const [key, items] of parts) {
        const [name, ...at] = key.split("/") as [PartName, string, string], near = REACH[name] ?? NEAR;
        lay(own(shape(name), "mood", new Float32Array(items.flatMap(({ mood }) => mood)), 2), material, items, near > NEAR && name !== "rim", under(at.join("/"), near)).name = `Front ${name}`;
      }
      for (const items of cores.values()) lay(own(cube, "grid", new Float32Array(items.flatMap(({ grid }) => grid)), 4), solid, items, true, root).name = "House bodies";
      for (const [x, z, near, object] of extras) under(square(x, z), near).add(object);
      hold(root);
      return (eye: T.Vector3) => {
        for (const { group, x, z, near } of groups.values()) group.visible = Math.hypot(Math.max(0, Math.abs(eye.x - x) - CELL / 2), Math.max(0, Math.abs(eye.z - z) - CELL / 2)) < near * DETAIL.reach;
      };
    },
  };
}
export type Facades = ReturnType<typeof createFacades>;
