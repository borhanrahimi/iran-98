import * as T from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

/** Small ground cover lives on this layer so the water reflection pass can skip it. */
export const DETAIL_LAYER = 1;

/** Draw order for large surfaces mostly hidden by the garden: later means fewer wasted pixels. */
export const BEHIND = { ground: 1, mountains: 2, sky: 3 };

/** Seconds, advanced by the game loop and shared by every animated material. */
export type Clock = { value: number };

/** Deterministic generator: scenery looks the same on every load. */
export function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Value noise in [0, 1] that tiles every `period` cells. */
export function noise(x: number, y: number, period = 256) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const cell = (cx: number, cy: number) => {
    const a = ((cx % period) + period) % period, b = ((cy % period) + period) % period;
    let h = Math.imul(a, 374761393) + Math.imul(b, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return T.MathUtils.lerp(
    T.MathUtils.lerp(cell(ix, iy), cell(ix + 1, iy), u),
    T.MathUtils.lerp(cell(ix, iy + 1), cell(ix + 1, iy + 1), u),
    v,
  );
}

export function fbm(x: number, y: number, octaves = 4, period = 256) {
  let sum = 0, amplitude = 0.5;
  for (let i = 0; i < octaves; i++, amplitude /= 2)
    sum += amplitude * noise(x * 2 ** i, y * 2 ** i, period * 2 ** i);
  return sum / (1 - 0.5 ** octaves);
}

/** Merges parts into one indexed geometry holding position, normal, uv and optional color. */
export function merge(parts: T.BufferGeometry[]) {
  const colored = parts.some((part) => part.hasAttribute("color"));
  const flat = parts.map((part) => {
    const geo = part.index ? part.toNonIndexed() : part.clone();
    for (const name of Object.keys(geo.attributes))
      if (!["position", "normal", "uv", "color"].includes(name)) geo.deleteAttribute(name);
    geo.clearGroups();
    return colored && !geo.hasAttribute("color") ? tint(geo, 0xffffff) : geo;
  });
  return mergeVertices(mergeGeometries(flat)!);
}

/** Moves a geometry in place and returns it, for use inside merge(). */
export function at<G extends T.BufferGeometry>(geo: G, x: number, y: number, z: number, turn = 0) {
  if (turn) geo.rotateY(turn);
  geo.translate(x, y, z);
  return geo;
}

export function tint<G extends T.BufferGeometry>(geo: G, color: T.ColorRepresentation) {
  const { r, g, b } = new T.Color(color);
  const count = geo.getAttribute("position").count;
  const data = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) data.set([r, g, b], i * 3);
  geo.setAttribute("color", new T.BufferAttribute(data, 3));
  return geo;
}

/** Projects UVs along the dominant axis of each face, so one unit of texture spans `size` meters. */
export function worldUV(source: T.BufferGeometry, size = 1) {
  const geo = source.index ? source.toNonIndexed() : source;
  const pos = geo.getAttribute("position");
  const uv = new Float32Array(pos.count * 2);
  const [a, b, c] = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  for (let i = 0; i < pos.count; i += 3) {
    const tri = [a, b, c].map((v, k) => v.fromBufferAttribute(pos, i + k).clone());
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    const [nx, ny, nz] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
    tri.forEach((p, k) => {
      const [u, v] = ny >= nx && ny >= nz ? [p.x, p.z] : nx > nz ? [p.z, p.y] : [p.x, p.y];
      uv.set([u / size, v / size], (i + k) * 2);
    });
  }
  geo.setAttribute("uv", new T.BufferAttribute(uv, 2));
  return geo;
}

/** Closed tube-like surface. `point` receives turn and height in [0, 1]; turn is counted from +X to +Z. */
export function surface(
  around: number,
  along: number,
  point: (u: number, v: number, out: T.Vector3) => void,
  color?: (u: number, v: number, p: T.Vector3) => T.Color,
) {
  const position: number[] = [], uv: number[] = [], colors: number[] = [], index: number[] = [];
  const p = new T.Vector3();
  for (let j = 0; j <= along; j++)
    for (let i = 0; i <= around; i++) {
      point((i % around) / around, j / along, p);
      position.push(p.x, p.y, p.z);
      uv.push(i / around, j / along);
      if (color) color((i % around) / around, j / along, p).toArray(colors, colors.length);
      if (i < around && j < along) {
        const k = j * (around + 1) + i, up = k + around + 1;
        index.push(k, up, k + 1, k + 1, up, up + 1);
      }
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  if (color) geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  // Average normals across the UV seam
  const normal = geo.getAttribute("normal"), q = new T.Vector3();
  for (let j = 0; j <= along; j++) {
    const first = j * (around + 1), last = first + around;
    p.fromBufferAttribute(normal, first).add(q.fromBufferAttribute(normal, last)).normalize();
    normal.setXYZ(first, p.x, p.y, p.z);
    normal.setXYZ(last, p.x, p.y, p.z);
  }
  return geo;
}

/** Turned profile given as [radius, height] pairs, with optional radius modulation. */
export function turned(
  profile: [number, number][],
  sides: number,
  shape: (angle: number, row: number) => number = () => 1,
) {
  return surface(sides, profile.length - 1, (u, v, out) => {
    const row = Math.round(v * (profile.length - 1)), angle = u * Math.PI * 2;
    const r = profile[row][0] * shape(angle, row);
    out.set(Math.cos(angle) * r, profile[row][1], Math.sin(angle) * r);
  });
}

/** Upright slab with a pointed four-centred Persian arch cut out of it. */
export function archWall(
  width: number, height: number, depth: number,
  arch: { width: number; spring: number; rise: number },
) {
  const { width: w, spring, rise } = arch;
  const shape = new T.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(-w / 2, 0);
  shape.lineTo(-w / 2, spring);
  shape.bezierCurveTo(-w / 2, spring + rise * 0.55, -w / 4, spring + rise * 0.8, 0, spring + rise);
  shape.bezierCurveTo(w / 4, spring + rise * 0.8, w / 2, spring + rise * 0.55, w / 2, spring);
  shape.lineTo(w / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(width / 2, height);
  shape.lineTo(-width / 2, height);
  shape.closePath();
  return new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 });
}

export type Place = { x: number; y?: number; z: number; turn?: number; scale?: number | [number, number, number]; color?: T.ColorRepresentation };

/** One draw call for any number of copies. */
export function instances(
  parent: T.Object3D,
  geo: T.BufferGeometry,
  material: T.Material,
  places: Place[],
  { cast = true, receive = true, detail = false, near = 0 } = {},
) {
  const mesh = new T.InstancedMesh(geo, material, places.length);
  const dummy = new T.Object3D(), color = new T.Color();
  places.forEach(({ x, y = 0, z, turn = 0, scale = 1, color: c }, i) => {
    dummy.position.set(x, y, z);
    dummy.rotation.y = turn;
    if (typeof scale === "number") dummy.scale.setScalar(scale);
    else dummy.scale.set(...scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (c !== undefined) mesh.setColorAt(i, color.set(c));
  });
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  mesh.matrixAutoUpdate = false;
  if (detail) mesh.layers.set(DETAIL_LAYER);
  if (near) mesh.userData.near = near;
  parent.add(mesh);
  return mesh;
}

/** A single static mesh. */
export function solid(parent: T.Object3D, geo: T.BufferGeometry, material: T.Material, cast = true) {
  const mesh = new T.Mesh(geo, material);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
