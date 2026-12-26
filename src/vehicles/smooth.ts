import * as T from "three";
import type { Point } from "../environment/lowpoly";
import type { Surface as Finish } from "./classics";

/** Curved bodywork: panels shaded from the surface they follow, so no edges show between their triangles. See docs/CARS.md. */
export type Surface = (u: number, v: number) => Point;
export const spread = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
const { clamp, lerp } = T.MathUtils;

function finish(rows: Point[][], normals?: Point[][], ring = false) {
  const n = rows[0].length, index: number[] = [], geo = new T.BufferGeometry();
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < (ring ? n : n - 1); i++) {
    const a = j * n + i, b = j * n + ((i + 1) % n);
    index.push(a, b, a + n, b, b + n, a + n);
  }
  geo.setAttribute("position", new T.Float32BufferAttribute(rows.flat(2), 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(new Float32Array(rows.length * n * 2), 2));
  geo.setIndex(index);
  if (normals) geo.setAttribute("normal", new T.Float32BufferAttribute(normals.flat(2), 3));
  else geo.computeVertexNormals();
  return geo;
}
/** Turns all triangles round. */
function flip(geo: T.BufferGeometry) {
  const index = geo.index!;
  for (let i = 0; i < index.count; i += 3) { const a = index.getX(i); index.setX(i, index.getX(i + 1)); index.setX(i + 1, a); }
  return geo;
}

/** Which way a surface faces at one point, on the side `out` points to. */
export function facing(at: Surface, u: number, v: number, out: Point, [u0, u1, v0, v1] = [-9, 9, -9, 9]): Point {
  const e = 1e-4, way = (a: Point, b: Point) => new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const a = way(at(clamp(u - e, u0, u1), v), at(clamp(u + e, u0, u1), v)).normalize(), b = way(at(u, clamp(v - e, v0, v1)), at(u, clamp(v + e, v0, v1))).normalize(), n = a.cross(b);
  // Where a roll ends, both directions run the same way and say nothing
  if (!(n.length() > 0.01)) return new T.Vector3(...out).normalize().toArray();
  n.normalize();
  if (n.x * out[0] + n.y * out[1] + n.z * out[2] < 0) n.negate();
  return [n.x, n.y, n.z];
}
/** The same surface, moved outwards. */
export const raised = (at: Surface, out: Point, lift: number): Surface => (u, v) => {
  const p = at(u, v), n = facing(at, u, v, out);
  return [p[0] + n[0] * lift, p[1] + n[1] * lift, p[2] + n[2] * lift];
};

/** Panel over a surface, sampled at `us` and `vs`. */
export function panel(at: Surface, us: number[], vs: number[], out: Point) {
  const range: [number, number, number, number] = [us[0], us[us.length - 1], vs[0], vs[vs.length - 1]];
  const geo = finish(vs.map((v) => us.map((u) => at(u, v))), vs.map((v) => us.map((u) => facing(at, u, v, out, range))));
  // Triangles and shading have to agree about the outside
  const p = geo.getAttribute("position"), n = geo.getAttribute("normal"), index = geo.index!, [a, b, c, way] = [0, 1, 2, 3].map(() => new T.Vector3());
  let sum = 0;
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(p, index.getX(i)); b.fromBufferAttribute(p, index.getX(i + 1)); c.fromBufferAttribute(p, index.getX(i + 2));
    sum += b.sub(a).cross(c.sub(a)).dot(way.fromBufferAttribute(n, index.getX(i)));
  }
  return sum < 0 ? flip(geo) : geo;
}

/** Moulding drawn along a path. The profile lists [across, out] in meters; `normals` say where out is. */
export function moulding(path: Point[], normals: Point[], profile: [across: number, out: number][], { loop = false, closed = false } = {}) {
  const n = path.length, [tangent, out, across, v] = [0, 1, 2, 3].map(() => new T.Vector3());
  const ring = (i: number, size: number) => {
    const p = path[(i + n) % n], a = path[loop ? (i - 1 + n) % n : Math.max(0, i - 1)], b = path[loop ? (i + 1) % n : Math.min(n - 1, i + 1)];
    tangent.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    out.set(...normals[i % n]).addScaledVector(tangent, -out.dot(tangent)).normalize();
    across.crossVectors(tangent, out);
    return profile.map(([x, y]) => v.set(...p).addScaledVector(across, x * size).addScaledVector(out, y * size).toArray() as Point);
  };
  const rows = path.map((_, i) => ring(i, 1));
  if (loop) rows.push(rows[0].map((p) => [...p] as Point));
  else { rows.unshift(ring(0, 0.02)); rows.push(ring(n - 1, 0.02)); }
  const geo = finish(rows, undefined, closed), p = geo.getAttribute("position"), normal = geo.getAttribute("normal");
  // Faces away from the middle of its own profile
  let sum = 0;
  const k = profile.length;
  for (let j = 0; j < rows.length; j++) {
    const middle = rows[j].reduce((m, q) => m.add(v.set(...q)), new T.Vector3()).divideScalar(k);
    for (let i = 0; i < k; i++) { const at = j * k + i; sum += (p.getX(at) - middle.x) * normal.getX(at) + (p.getY(at) - middle.y) * normal.getY(at) + (p.getZ(at) - middle.z) * normal.getZ(at); }
  }
  if (loop) for (let i = 0; i < k; i++) {
    const last = (rows.length - 1) * k + i;
    v.fromBufferAttribute(normal, i).add(tangent.fromBufferAttribute(normal, last)).normalize();
    for (const at of [i, last]) normal.setXYZ(at, v.x, v.y, v.z);
  }
  if (sum < 0) { flip(geo); for (let i = 0; i < normal.count; i++) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i)); }
  return geo;
}
/** Half round strip, `w` wide and `h` high. */
export const bead = (w: number, h: number): [number, number][] => [[-w / 2, 0], [-w * 0.36, h * 0.7], [0, h], [w * 0.36, h * 0.7], [w / 2, 0]];

/** Outline of a rectangle with round corners, about its middle. Long edges are divided so they can bend. */
export function rounded(w: number, h: number, r: number, steps = 4, piece = 0.12): [x: number, y: number][] {
  const points: [number, number][] = [], corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  corners.forEach(([sx, sy], c) => {
    for (let i = 0; i <= steps; i++) { const a = ((c + i / steps) * Math.PI) / 2; points.push([sx * (w / 2 - r) + Math.cos(a) * r, sy * (h / 2 - r) + Math.sin(a) * r]); }
    const [nx, ny] = corners[(c + 1) % 4], a = points[points.length - 1], end = ((c + 1) * Math.PI) / 2;
    const b = [nx * (w / 2 - r) + Math.cos(end) * r, ny * (h / 2 - r) + Math.sin(end) * r], cuts = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / piece);
    for (let i = 1; i < cuts; i++) points.push([a[0] + ((b[0] - a[0]) * i) / cuts, a[1] + ((b[1] - a[1]) * i) / cuts]);
  });
  return points;
}
/** Cushion facing +Z: `rings` list [share of the outline, height], from the edge to the middle. */
export function cushion(outline: [number, number][], rings: [share: number, z: number][]) {
  const geo = finish(rings.map(([s, z]) => outline.map(([x, y]): Point => [x * s, y * s, z])), undefined, true);
  const normal = geo.getAttribute("normal");
  let sum = 0;
  for (let i = 0; i < normal.count; i++) sum += normal.getZ(i);
  if (sum < 0) flip(geo).computeVertexNormals();
  return geo;
}
/** Turned shape about the x axis; `profile` lists [radius, out]. */
export function turned(profile: [r: number, out: number][], sides: number, side: number) {
  return new T.LatheGeometry(profile.map(([r, out]) => new T.Vector2(Math.max(r, 1e-4), out)), sides).rotateZ((-side * Math.PI) / 2);
}
/** Raised frame, all round a rectangle with round corners. Like the two below it faces +Z. */
export const frame = (w: number, h: number, r: number, wide: number, high: number) => { const o = rounded(w, h, r); return moulding(o.map(([x, y]) => [x, y, 0]), o.map(() => [0, 0, 1]), bead(wide, high), { loop: true }); };
/** Block with round corners and a soft edge; `dome` swells its middle. */
export const pad = (w: number, h: number, r: number, deep: number, dome = 0) => cushion(rounded(w, h, r), [[1, -0.004], [1, deep * 0.7], [0.96, deep], [0.7, deep + dome * 0.55], [0.35, deep + dome * 0.9], [0.01, deep + dome]]);
/** Round button. */
export const dot = (r: number, deep: number, dome = 0, sides = 5) => cushion(rounded(2 * r, 2 * r, r * 0.999, sides), [[1, -0.004], [1, deep * 0.7], [0.92, deep], [0.5, deep + dome * 0.75], [0.01, deep + dome]]);

/** Takes finished geometry by the surface it belongs to. */
export interface Layer { lay(name: Finish, geo: T.BufferGeometry, color?: T.ColorRepresentation): void }
/** Window with round corners, its glass a little way in, a rubber seal and, if wanted, a chrome frame. `size` is roughly its width and height in meters. */
export function opening(k: Layer, at: Surface, [u0, u1, v0, v1]: number[], [w, h]: number[], out: Point, us: number[], radius: number, { paint = 0xffffff as T.ColorRepresentation, chrome = true, steps = 5, piece = 0.12, plain = false } = {}) {
  const inner = us.length > 8 ? us : [0, 0.5, 1], place = ([x, y]: [number, number]): [number, number] => [lerp(u0, u1, x / w + 0.5), lerp(v0, v1, y / h + 0.5)];
  k.lay("Smoke", panel(raised(at, out, -0.007), inner, spread(v0, v1, Math.min(5, steps)), out));
  const outline = rounded(w, h, radius, steps, piece).map(place), points = outline.map(([u, v]) => at(u, v)), normals = outline.map(([u, v]) => facing(at, u, v, out));
  // Paint between the square corner and the round one
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i], b = outline[(i + 1) % outline.length];
    if (Math.abs(a[0] - b[0]) < 1e-6 || Math.abs(a[1] - b[1]) < 1e-6) continue;
    const corner: [number, number] = [a[0] + b[0] > u0 + u1 ? u1 : u0, a[1] + b[1] > v0 + v1 ? v1 : v0];
    k.lay("Pearl", panel((x, y) => at(lerp(corner[0], lerp(a[0], b[0], x), y), lerp(corner[1], lerp(a[1], b[1], x), y)), [0, 1], [0.001, 1], out), paint);
  }
  k.lay("Graphite", moulding(points, normals, plain ? [[-0.024, -0.006], [-0.014, 0.0055], [0.014, 0.0055], [0.024, -0.006]] : [[-0.024, -0.006], [-0.02, 0.002], [-0.01, 0.0055], [0.01, 0.0055], [0.02, 0.002], [0.024, -0.006]], { loop: true }));
  if (chrome) k.lay("Alloy", moulding(points, normals, bead(0.015, 0.011), { loop: true }));
}

/** Strokes of the capitals used on tyres and bumpers, on a field two wide and four high. */
const STROKES: Record<string, number[][]> = {
  D: [[0, 0, 0, 4], [0, 4, 1.4, 4], [1.4, 4, 2, 3], [2, 3, 2, 1], [2, 1, 1.4, 0], [1.4, 0, 0, 0]], E: [[0, 0, 0, 4], [0, 4, 2, 4], [0, 2, 1.6, 2], [0, 0, 2, 0]],
  S: [[2, 4, 0, 4], [0, 4, 0, 2], [0, 2, 2, 2], [2, 2, 2, 0], [2, 0, 0, 0]], R: [[0, 0, 0, 4], [0, 4, 2, 4], [2, 4, 2, 2], [2, 2, 0, 2], [0.8, 2, 2, 0]], T: [[1, 0, 1, 4], [0, 4, 2, 4]],
  B: [[0, 0, 0, 4], [0, 4, 1.5, 4], [1.5, 4, 1.9, 3.1], [1.9, 3.1, 1.4, 2.1], [0, 2.1, 1.4, 2.1], [1.4, 2.1, 2, 1.2], [2, 1.2, 1.5, 0], [1.5, 0, 0, 0]], I: [[1, 0, 1, 4]], " ": [],
  G: [[2, 3.2, 1.4, 4], [1.4, 4, 0.5, 4], [0.5, 4, 0, 3.2], [0, 3.2, 0, 0.8], [0, 0.8, 0.5, 0], [0.5, 0, 2, 0], [2, 0, 2, 1.8], [2, 1.8, 1.1, 1.8]], N: [[0, 0, 0, 4], [0, 4, 2, 0], [2, 0, 2, 4]],
  O: [[0.5, 0, 0, 0.8], [0, 0.8, 0, 3.2], [0, 3.2, 0.5, 4], [0.5, 4, 1.5, 4], [1.5, 4, 2, 3.2], [2, 3.2, 2, 0.8], [2, 0.8, 1.5, 0], [1.5, 0, 0.5, 0]], U: [[0, 4, 0, 0.7], [0, 0.7, 0.5, 0], [0.5, 0, 1.5, 0], [1.5, 0, 2, 0.7], [2, 0.7, 2, 4]], L: [[0, 4, 0, 0], [0, 0, 2, 0]],
  A: [[0, 0, 1, 4], [1, 4, 2, 0], [0.4, 1.3, 1.6, 1.3]], P: [[0, 0, 0, 4], [0, 4, 2, 4], [2, 4, 2, 1.8], [2, 1.8, 0, 1.8]], "/": [[0.4, 0, 1.6, 4]],
  4: [[1.5, 0, 1.5, 4], [1.5, 4, 0, 1.3], [0, 1.3, 2, 1.3]], W: [[0, 4, 0.5, 0], [0.5, 0, 1, 2.6], [1, 2.6, 1.5, 0], [1.5, 0, 2, 4]],
};
/** Raised letters. `place` puts a point of the text on the car: x from its middle and y from its foot, both in letter heights. */
export function letters(text: string, place: Surface, out: Point) {
  const long = text.length * 2.9 - 0.9;
  return [...text].flatMap((c, i) => STROKES[c].map(([x0, y0, x1, y1]) => {
    const far = Math.hypot(x1 - x0, y1 - y0), dx = (x1 - x0) / far, dy = (y1 - y0) / far;
    return panel((u, v) => place((i * 2.9 - long / 2 + lerp(x0 - dx * 0.25, x1 + dx * 0.25, u) - dy * v) / 4, (lerp(y0 - dy * 0.25, y1 + dy * 0.25, u) + dx * v) / 4), [0, 1], [-0.38, 0.38], out);
  }));
}
