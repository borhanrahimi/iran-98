import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { at } from "../environment/kit";
import { faceted, type Point } from "../environment/lowpoly";

/** What a painted part does at night or on the road. */
const LAMP = { none: 0, head: 1, tail: 2, left: 3, right: 4, board: 5 } as const;
export type Lamp = keyof typeof LAMP;
/** `loose` marks a wiper or steering wheel, which a car being driven replaces with one that moves. */
export type Style = { gloss?: number; lamp?: Lamp; loose?: "wiper" | "steering" };
/** Centre of the wheel a part turns with. Front wheels steer too. */
export type Hub = { x: number; y: number; z: number; front: boolean };
export const chrome = 0xcfd3d8, black = 0x1b1c20;
const { lerp, clamp } = T.MathUtils;

/** Curved skin of a body. `x` is its half width, `front` and `back` where it ends, by height; `round` is how far the corners sweep back. */
export interface Form {
  x(z: number, y: number): number;
  front(y: number): number;
  back(y: number): number;
  round: number;
}
export const span = (from: number, to: number, n: number) => Array.from({ length: n + 1 }, (_, i) => lerp(from, to, i / n));
/** Straight lines through points given as [at, value], in rising order. */
export const through = (points: [number, number][]) => (q: number) => {
  let i = 1;
  while (i < points.length - 1 && q > points[i][0]) i++;
  const [[a, u], [b, v]] = [points[i - 1], points[i]];
  return lerp(u, v, clamp((q - a) / (b - a || 1), 0, 1));
};

/** Everything solid on a vehicle in one mesh, and its windows in another. Wheels turn and lamps change in the shader. */
export class Parts {
  private list: T.BufferGeometry[] = [];
  private panes: T.BufferGeometry[] = [];
  add(geo: T.BufferGeometry, paint: T.ColorRepresentation | undefined, { gloss = 0.6, lamp = "none", loose }: Style = {}, hub?: Hub) {
    const flat = geo.index ? geo.toNonIndexed() : geo, count = flat.getAttribute("position").count;
    if (paint !== undefined || !flat.hasAttribute("color")) {
      const { r, g, b } = new T.Color(paint ?? 0xffffff);
      flat.setAttribute("color", new T.Float32BufferAttribute(Array.from({ length: count }, () => [r, g, b]).flat(), 3));
    }
    flat.setAttribute("uv", new T.Float32BufferAttribute(Array.from({ length: count }, () => [gloss, LAMP[lamp]]).flat(), 2));
    const kind = hub ? (hub.front ? 2 : 1) : loose ? (loose === "wiper" ? 3 : 4) : 0;
    flat.setAttribute("hub", new T.Float32BufferAttribute(Array.from({ length: count }, () => [hub?.x ?? 0, hub?.y ?? 0, hub?.z ?? 0, kind]).flat(), 4));
    for (const name of Object.keys(flat.attributes)) if (!["position", "normal", "uv", "color", "hub"].includes(name)) flat.deleteAttribute(name);
    this.list.push(flat);
    return this;
  }
  /** See-through glass, or a painted panel when a colour is given. */
  private lay(geo: T.BufferGeometry, paint: number | undefined, style?: Style) {
    if (paint !== undefined) return this.add(geo, paint, style);
    const flat = geo.index ? geo.toNonIndexed() : geo;
    for (const name of Object.keys(flat.attributes)) if (!["position", "normal"].includes(name)) flat.deleteAttribute(name);
    this.panes.push(flat);
    return this;
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, paint: number, style?: Style, tilt = 0) {
    return this.add(faceted(at(new T.BoxGeometry(w, h, d).rotateX(tilt), x, y, z)), paint, style);
  }
  /** Smooth sheet through rows of points, shaded on the side `out` points to. */
  sheet(rows: Point[][], out: T.Vector3, paint?: number, style?: Style) {
    const geo = new T.BufferGeometry(), n = rows[0].length, index: number[] = [];
    for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i + 1 < n; i++) { const a = j * n + i; index.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
    geo.setAttribute("position", new T.Float32BufferAttribute(rows.flat(2), 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    const normal = geo.getAttribute("normal"), v = new T.Vector3(), sum = new T.Vector3();
    for (let i = 0; i < normal.count; i++) sum.add(v.fromBufferAttribute(normal, i));
    if (sum.dot(out) < 0) {
      for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
      geo.setIndex(index);
      geo.computeVertexNormals();
    }
    return this.lay(geo, paint, style);
  }
  /** Panel on the flanks, following the form. `ys` gives its heights at each station along the car. */
  side(form: Form, zs: number[], ys: (z: number) => number[], paint?: number, style?: Style, { sides = [1, -1], lift = 0 } = {}) {
    for (const s of sides) this.sheet(zs.map((z) => ys(z).map((y): Point => {
      const q = clamp(z, form.back(y) + form.round, form.front(y) - form.round);
      return [s * (form.x(q, y) + lift), y, q];
    })), new T.Vector3(s, 0, 0), paint, style);
    return this;
  }
  /** Panel across the front (`end` 1) or back (-1), between two shares of the half width. */
  cap(form: Form, end: 1 | -1, ys: number[], paint?: number, style?: Style, { from = -1, to = 1, steps = 8, lift = 0 } = {}) {
    const rows = ys.map((y) => span(from, to, steps).map((u): Point => {
      const z = end > 0 ? form.front(y) : form.back(y), w = form.x(z - end * form.round, y) + lift * 0.6;
      return [u * w, y, z - end * form.round * Math.abs(u) ** 3.4 + end * lift];
    }));
    return this.sheet(rows, new T.Vector3(0, 0.2, end), paint, style);
  }
  /** Bonnet, boot or roof: rolls over from the flanks and rises to `crown` in the middle. */
  lid(form: Form, zs: number[], top: (z: number) => number, crown: number, paint: number, style?: Style, { lift = 0, wide = 1, edge = 0.035 } = {}) {
    const across = [-1, -0.965, -0.88, -0.6, -0.3, 0, 0.3, 0.6, 0.88, 0.965, 1];
    const rows = zs.map((z) => across.map((v): Point => {
      const u = v * wide, y = top(z), w = form.x(z, y - edge), sweep = form.round * Math.abs(u) ** 3.4;
      return [u * w, y + lift - edge * Math.max(0, (Math.abs(u) - 0.86) / 0.14) ** 2 + crown * (1 - u * u), clamp(z, form.back(y) + sweep, form.front(y) - sweep)];
    }));
    // Both ends turn down to meet the panels below them
    if (!lift) for (const [row, z, out] of [[rows[0], zs[0], -1], [rows[rows.length - 1], zs[zs.length - 1], 1]] as const)
      this.sheet([row, row.map(([x, , q]): Point => [x, top(z) - edge - 0.025, q])], new T.Vector3(0, 0.2, out), paint, style);
    return this.sheet(rows, new T.Vector3(0, 1, 0), paint, style);
  }
  /** Turned shape about the x axis at a wheel, smooth to the light. */
  private turned(profile: [out: number, radius: number][], sides: number, s: number, hub: Hub, paint: number, style: Style) {
    const rows = profile.map(([out, r]) => span(0, Math.PI * 2, sides).map((a): Point => [hub.x + s * out, hub.y + Math.cos(a) * r, hub.z + Math.sin(a) * r]));
    const geo = new T.BufferGeometry(), n = sides + 1, index: number[] = [];
    for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < sides; i++) { const a = j * n + i; index.push(...(s > 0 ? [a, a + 1, a + n, a + 1, a + n + 1, a + n] : [a, a + n, a + 1, a + 1, a + n, a + n + 1])); }
    geo.setAttribute("position", new T.Float32BufferAttribute(rows.flat(2), 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    return this.add(geo, paint, style, hub);
  }
  /** Tyres with rounded shoulders over dished rims. Without `spokes` they wear plain covers. */
  wheels(axles: number[], radius: number, track: number, wide: number, rim: number, { spokes = 0, sides = [1, -1], twin = false, frontAxle = axles.length - 1 } = {}) {
    for (const [i, z] of axles.entries()) for (const s of sides) {
      const hub: Hub = { x: s * track, y: radius, z, front: i === frontAxle }, h = wide / 2, r = radius * 0.64;
      this.turned([[-h, r], [-h, radius * 0.9], [-h * 0.72, radius], [h * 0.72, radius], [h, radius * 0.93], [h + 0.006, radius * 0.78], [h - 0.006, r]], 18, s, hub, 0x232226, { gloss: 0.92 });
      this.turned([[h - 0.004, r], [h + 0.008, r * 0.95], [h - 0.02, r * 0.86], [h - (spokes ? 0.05 : 0.004), r * 0.5], [h - (spokes ? 0.03 : -0.002), r * 0.28], [h + 0.012, r * 0.2], [h + 0.014, 0]], 14, s, hub, rim, { gloss: 0.3 });
      if (twin) this.turned([[-h - 0.1, r], [-h - 0.1, radius], [-h - 0.02, radius]], 14, s, hub, 0x1d1c20, { gloss: 0.95 });
      if (!spokes) continue;
      for (let k = 0; k < spokes; k++) {
        const a = (k / spokes) * Math.PI * 2, length = r * 0.66, mid = r * 0.56;
        const bar = new T.BoxGeometry(0.022, length, r * 0.2).translate(0, mid, 0).rotateX(a);
        this.add(faceted(at(bar, hub.x + s * (h - 0.016), radius, z)), rim, { gloss: 0.3 }, hub);
        this.add(faceted(at(new T.BoxGeometry(0.02, r * 0.3, r * 0.24).translate(0, r * 0.66, 0).rotateX(a + Math.PI / spokes), hub.x + s * (h - 0.045), radius, z)), 0x26272b, { gloss: 0.9 }, hub);
      }
    }
    return this;
  }
  /** Dark hollow above a wheel, and the pressed lip round its arch. */
  arches(form: Form, axles: number[], radius: number, height: number, paint: number, sill: number) {
    const reach = Math.asin(clamp((height - sill) / radius, 0, 1)), turns = span(-reach, Math.PI + reach, 12);
    for (const z of axles) for (const s of [1, -1]) {
      const p = (a: number, r: number, x: number): Point => [x, height + Math.sin(a) * r, z + Math.cos(a) * r];
      const skin = (a: number, r: number) => { const [, y, q] = p(a, r, 0); return form.x(q, y); };
      this.sheet([0, 0.34].map((deep) => turns.map((a) => p(a, radius, s * (skin(a, radius) - deep)))), new T.Vector3(0, -1, 0), 0x141417, { gloss: 1 });
      this.sheet([[0, 0.004], [0.012, 0.02], [0.03, 0.018], [0.045, 0]].map(([r, lift]) => turns.map((a) => p(a, radius + r, s * (skin(a, radius + r) + lift)))), new T.Vector3(s, 0, 0), paint, { gloss: 0.35 });
    }
    return this;
  }
  /** Smooth rod between two points. */
  rod(a: Point, b: Point, from: number, paint: number, to = from, style: Style = { gloss: 0.3 }, sides = 7) {
    const start = new T.Vector3(...a), whole = new T.Vector3(...b).sub(start), geo = new T.CylinderGeometry(to, from, whole.length(), sides, 1);
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), whole.clone().normalize()));
    start.addScaledVector(whole, 0.5);
    return this.add(at(geo, start.x, start.y, start.z), paint, style);
  }
  /** Bent tube through several points. */
  pipe(points: Point[], radius: number, paint: number, style: Style = { gloss: 0.2 }, sides = 7) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    return this.add(new T.TubeGeometry(curve, points.length * 4, radius, sides), paint, style);
  }
  ball(rx: number, ry: number, rz: number, x: number, y: number, z: number, paint: number, style?: Style, cut = Math.PI, tilt = 0) {
    return this.add(at(new T.SphereGeometry(1, 11, 8, 0, Math.PI * 2, 0, cut).scale(rx, ry, rz).rotateX(tilt), x, y, z), paint, style);
  }
  disc(r: number, deep: number, x: number, y: number, z: number, paint: number, style?: Style, sides = 14) {
    return this.add(faceted(at(new T.CylinderGeometry(r, r, deep, sides).rotateX(Math.PI / 2), x, y, z)), paint, style);
  }
  /** Rings of [height, half width, half depth, shift forward] joined into a soft body. */
  body(rings: [y: number, rx: number, rz: number, z: number][], x: number, y: number, z: number, paint: number, style?: Style, lean = 0) {
    const rows = rings.map(([up, rx, rz, dz]) => span(0, Math.PI * 2, 10).map((a): Point => {
      const q = dz + Math.sin(a) * rz;
      return [x + Math.cos(a) * rx, y + up * Math.cos(lean) - q * Math.sin(lean), z + q * Math.cos(lean) + up * Math.sin(lean)];
    }));
    const geo = new T.BufferGeometry(), index: number[] = [], n = 11;
    for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < 10; i++) { const a = j * n + i; index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
    geo.setAttribute("position", new T.Float32BufferAttribute(rows.flat(2), 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    return this.add(geo, paint, style);
  }
  /** Takes over a finished car made of several meshes. */
  absorb(root: T.Object3D) {
    root.updateMatrixWorld(true);
    const home = root.matrixWorld.clone().invert(), matrix = new T.Matrix4();
    root.traverse((node) => {
      if (!(node instanceof T.Mesh) || node instanceof T.InstancedMesh) return;
      const material = node.material as T.MeshStandardMaterial, geo = node.geometry.clone().applyMatrix4(matrix.multiplyMatrices(home, node.matrixWorld));
      if (material.name === "Smoke") { this.lay(geo, undefined); return; }
      if (material.map) return;
      const flat = geo.index ? geo.toNonIndexed() : geo, color = flat.getAttribute("color");
      if (color) for (let i = 0; i < color.count; i++) color.setXYZ(i, color.getX(i) * material.color.r, color.getY(i) * material.color.g, color.getZ(i) * material.color.b);
      const wheel = node.parent!.name.match(/^Wheel([RF])/), hub = wheel ? { ...node.parent!.position, front: wheel[1] === "F" } : undefined;
      const lamp: Lamp = material.name === "Lens" ? "head" : material.name === "Tail" ? "tail" : "none";
      this.add(flat, color ? undefined : material.color, { gloss: material.roughness, lamp }, hub && { x: hub.x, y: hub.y, z: hub.z, front: hub.front });
    });
    return this;
  }
  /** A piece finished elsewhere, colours and all. */
  absorbed(geo: T.BufferGeometry) { this.list.push(geo); return this; }
  build() { return { body: mergeGeometries(this.list)!, glass: this.panes.length ? mergeGeometries(this.panes)! : undefined }; }
}

/** Who sits in a car, on a bus or on a motorbike. */
export interface Look {
  skin: number; shirt: number; hair: number;
  /** What covers the head: hair, a scarf, a cap, or a helmet with or without a chin. */
  head?: "short" | "side" | "bald" | "scarf" | "cap" | "helmet" | "full";
  beard?: boolean; moustache?: boolean; glasses?: boolean;
  /** Colour of the scarf, cap or helmet. */
  wear?: number;
}

/** Bends an arm or leg of two equal parts: where its joint goes, pushed towards `pole`. */
function joint(a: Point, b: Point, length: number, pole: Point): Point {
  const p = new T.Vector3(...a), q = new T.Vector3(...b), way = q.clone().sub(p), far = Math.min(way.length(), length * 1.98);
  const out = new T.Vector3(...pole).addScaledVector(way.clone().normalize(), -new T.Vector3(...pole).dot(way.clone().normalize())).normalize();
  return p.addScaledVector(way, 0.5).addScaledVector(out, Math.sqrt(Math.max(0, length * length - (far * far) / 4))).toArray() as Point;
}

/** A person with a face, clothes and hands. The hips are at the given point; `lean` tips the back forward. */
export function person(k: Parts, look: Look, [x, y, z]: Point, { lean = -0.1, hands, feet, trousers = 0x34425c, turn = 0, sleeves = true }: { lean?: number; hands?: [left: Point, right: Point]; feet?: [left: Point, right: Point]; trousers?: number; turn?: number; sleeves?: boolean } = {}) {
  const { skin, shirt, hair, head = "short", wear = 0x2b2b2b } = look, cloth = { gloss: 0.9 }, flesh = { gloss: 0.7 };
  const up = (h: number, out = 0, side = 0): Point => [x + side, y + h * Math.cos(lean) - out * Math.sin(lean), z + h * Math.sin(lean) + out * Math.cos(lean)];
  const shade = (paint: number, by: number) => new T.Color(paint).multiplyScalar(by).getHex();
  k.body([[-0.06, 0.1, 0.09, 0], [-0.02, 0.165, 0.12, 0], [0.1, 0.155, 0.115, 0.01], [0.24, 0.165, 0.115, 0.012], [0.36, 0.19, 0.118, 0.005], [0.44, 0.185, 0.1, 0], [0.495, 0.12, 0.075, 0], [0.525, 0.06, 0.055, 0.005]], x, y, z, shirt, cloth, lean);
  // Collar, placket and belt
  const [cx, cy, cz] = up(0.505, 0.01);
  k.add(at(new T.CylinderGeometry(0.066, 0.082, 0.045, 10, 1, true), cx, cy, cz), shade(shirt, 1.18), cloth);
  for (let i = 0; i < 4; i++) { const p = up(0.12 + i * 0.1, 0.124 + (i === 3 ? -0.012 : 0)); k.box(0.012, 0.012, 0.008, p[0], p[1], p[2], shade(shirt, 0.6)); }
  const throat = up(0.575, 0.014), crown = up(0.662, 0.03);
  k.rod(up(0.48, 0.0), throat, 0.052, skin, 0.05, flesh);
  // Head: skull and jaw, turned a little on the neck
  const parts = new Parts(), hx = 0, hy = 0;
  parts.body([[-0.125, 0.028, 0.03, 0.045], [-0.1, 0.056, 0.062, 0.028], [-0.05, 0.078, 0.086, 0.008], [0.0, 0.088, 0.098, 0], [0.05, 0.088, 0.1, -0.002], [0.095, 0.072, 0.084, -0.004], [0.122, 0.04, 0.048, -0.005], [0.13, 0.002, 0.002, -0.005]], hx, hy, 0, skin, flesh);
  parts.add(at(new T.ConeGeometry(0.018, 0.05, 5).rotateX(-0.28), 0, -0.018, 0.103), shade(skin, 0.96), flesh);
  parts.box(0.045, 0.008, 0.008, 0, -0.064, 0.09, shade(skin, 0.62));
  for (const s of [1, -1]) {
    parts.ball(0.012, 0.024, 0.017, s * 0.09, -0.005, -0.004, shade(skin, 0.92), flesh);
    parts.box(0.026, 0.012, 0.006, s * 0.034, 0.016, 0.092, 0xf4efe8).box(0.012, 0.013, 0.007, s * 0.033, 0.016, 0.0935, 0x2a1c16).box(0.036, 0.008, 0.01, s * 0.035, 0.036, 0.092, shade(hair, 0.8));
    if (look.glasses) parts.box(0.05, 0.036, 0.004, s * 0.034, 0.014, 0.106, 0x1b1c20, { gloss: 0.1 }).box(0.004, 0.006, 0.1, s * 0.09, 0.02, 0.055, 0x1b1c20);
  }
  if (look.moustache || look.beard) parts.box(0.06, 0.014, 0.014, 0, -0.05, 0.092, hair);
  if (look.beard) parts.body([[-0.135, 0.03, 0.034, 0.045], [-0.105, 0.062, 0.067, 0.027], [-0.06, 0.082, 0.089, 0.006], [-0.045, 0.082, 0.05, -0.02]], 0, 0, 0, hair, cloth);
  if (head === "scarf") {
    // Drawn round the face and falling over the shoulders
    parts.add(at(new T.SphereGeometry(1, 12, 9, Math.PI * 0.5 + 0.86, Math.PI * 2 - 1.72, 0, 2.5).scale(0.106, 0.142, 0.118), 0, 0.004, -0.008), wear, cloth);
    parts.body([[-0.24, 0.17, 0.12, -0.012], [-0.17, 0.11, 0.095, -0.004], [-0.115, 0.078, 0.08, 0.012]], 0, 0, 0, wear, cloth);
    parts.ball(0.09, 0.05, 0.05, 0, 0.082, 0.062, hair, cloth, 1.5);
  } else if (head === "helmet" || head === "full") {
    const shine = { gloss: 0.22 }, full = head === "full";
    parts.ball(0.128, 0.142, 0.146, 0, 0.034, -0.01, wear, shine, full ? 1.72 : 1.62);
    parts.add(at(new T.SphereGeometry(1, 12, 5, Math.PI * 0.5 + 0.78, Math.PI * 2 - 1.56, 1.55, 0.75).scale(0.127, 0.15, 0.144), 0, 0.034, -0.01), wear, shine);
    if (full) {
      parts.add(at(new T.SphereGeometry(1, 10, 4, Math.PI * 0.5 - 0.85, 1.7, 2.0, 0.55).scale(0.13, 0.15, 0.158), 0, 0.034, -0.006), wear, shine);
      parts.add(at(new T.SphereGeometry(1, 10, 4, Math.PI * 0.5 - 0.84, 1.68, 1.35, 0.42).scale(0.132, 0.146, 0.152), 0, 0.034, -0.006), 0x23282f, { gloss: 0.08 });
    } else {
      parts.add(faceted(at(new T.CylinderGeometry(0.115, 0.13, 0.012, 12, 1, false, -0.9, 1.8).rotateX(0.16).scale(1, 1, 1.4), 0, 0.055, 0.0)), shade(wear, 0.5), shine);
      for (const s of [1, -1]) parts.rod([s * 0.09, -0.02, 0.0], [s * 0.03, -0.128, 0.05], 0.006, 0x1b1c20);
    }
    parts.add(at(new T.TorusGeometry(0.131, 0.006, 4, 16).rotateX(Math.PI / 2).scale(1, 1, 1.12), 0, 0.03, -0.01), 0x1b1c20, shine);
  } else if (head !== "bald") {
    // Hair stops at the brow and grows down to the nape
    parts.ball(0.097, 0.088, 0.106, 0, 0.056, -0.012, hair, cloth, 1.5);
    parts.add(at(new T.SphereGeometry(1, 11, 5, Math.PI * 0.5 + 1.12, Math.PI * 2 - 2.24, 1.4, 0.85).scale(0.0965, 0.115, 0.107), 0, 0.044, -0.011), hair, cloth);
    if (head === "side") parts.ball(0.082, 0.034, 0.05, 0.014, 0.103, 0.056, shade(hair, 1.25), cloth);
    if (head === "cap") {
      parts.ball(0.104, 0.09, 0.112, 0, 0.06, -0.008, wear, cloth, 1.5);
      parts.add(faceted(at(new T.CylinderGeometry(0.09, 0.09, 0.01, 10, 1, false, -1.3, 2.6).scale(1, 1, 1.1).rotateX(0.12), 0, 0.058, 0.07)), shade(wear, 0.8), cloth);
    }
  }
  const skull = parts.build().body.rotateX(Math.max(0, lean) * -0.4).rotateY(turn);
  k.absorbed(at(skull, crown[0], crown[1], crown[2]));
  if (hands) hands.forEach((hand, i) => {
    const s = i ? -1 : 1, shoulder = up(0.425, 0, s * 0.172), elbow = joint(shoulder, hand, 0.28, [s * 0.55, -1, -0.25]);
    k.ball(0.06, 0.056, 0.058, ...shoulder, shirt, cloth).rod(shoulder, elbow, 0.058, shirt, 0.047, cloth).ball(0.047, 0.047, 0.047, ...elbow, sleeves ? shirt : skin, cloth);
    k.rod(elbow, hand, 0.045, sleeves ? shirt : skin, 0.033, cloth).ball(0.038, 0.034, 0.05, hand[0], hand[1], hand[2], skin, flesh);
    for (let f = 0; f < 4; f++) k.ball(0.011, 0.012, 0.03, hand[0] + (f - 1.5) * 0.019, hand[1] + 0.012, hand[2] + 0.036, skin, flesh, Math.PI, 0.7);
  });
  if (feet) feet.forEach((foot, i) => {
    const s = i ? -1 : 1, hip: Point = [x + s * 0.085, y - 0.01, z + 0.02], ankle: Point = [foot[0], foot[1] + 0.09, foot[2] - 0.05], knee = joint(hip, ankle, 0.43, [s * 0.35, 0.8, 1]);
    k.ball(0.092, 0.09, 0.1, ...hip, trousers, cloth).rod(hip, knee, 0.088, trousers, 0.066, cloth, 9).ball(0.066, 0.066, 0.066, ...knee, trousers, cloth).rod(knee, ankle, 0.064, trousers, 0.05, cloth, 9);
    k.ball(0.046, 0.05, 0.125, foot[0], foot[1] + 0.045, foot[2] + 0.03, 0x2b2320, { gloss: 0.5 }).box(0.09, 0.022, 0.25, foot[0], foot[1] + 0.011, foot[2] + 0.03, 0x151413);
  });
  return k;
}
