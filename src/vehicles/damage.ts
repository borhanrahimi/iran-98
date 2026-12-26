import * as T from "three";

const { clamp, smoothstep } = T.MathUtils;
/** Scrapes drawn on a car at once; the oldest makes room. */
export const SCARS = 6;
/** Farthest any point of the body moves, in meters, however often it is hit. */
const DEEPEST = 0.36;
/** Seats and steering wheel keep their shape, and so do the cabin walls behind them. */
const INSIDE = new Set(["Upholstery", "Steering", "Cabin"]);

/** A blow in car coordinates: where it lands, the way it pushes, how deep and how wide in meters. */
export interface Dent { at: T.Vector3; way: T.Vector3; deep: number; wide: number }
/** What the shaders need to know: places with bare metal or cracked glass, and how far each reaches. */
export interface Scars { scars: { value: T.Vector4[] }; scarred: { value: number } }
export const createScars = (): Scars => ({ scars: { value: Array.from({ length: SCARS }, () => new T.Vector4()) }, scarred: { value: 0 } });
/** For fragment shaders: `scrapeAt` is 0 on whole paint and 1 where it is gone, `crackAt` draws broken glass. */
export const SCAR_SHADER = /* glsl */ `
  uniform vec4 scars[${SCARS}];
  uniform float scarred;
  float scrapeAt(vec3 p) {
    float worst = 0.0;
    float streaks = 0.5 + 0.3 * sin(p.y * 71.0 + sin(p.z * 5.0 + p.x * 4.0) * 2.0) + 0.2 * sin(p.y * 167.0 + p.z * 9.0);
    for (int i = 0; i < ${SCARS}; i++) if (scars[i].w > 0.0) worst = max(worst, 1.0 - length((p - scars[i].xyz) * vec3(1.0, 1.35, 1.0)) / scars[i].w);
    return smoothstep(0.42, 0.62, worst * 0.75 + streaks * 0.42 * step(0.02, worst));
  }
  float crackAt(vec3 p) {
    float lines = 0.0;
    for (int i = 0; i < ${SCARS}; i++) if (scars[i].w > 0.55) {
      vec3 q = p - vec3(scars[i].x * 0.8, 1.15, scars[i].z * 0.72);
      float d = length(q), a = atan(q.y, abs(q.x) + abs(q.z) > 0.0 ? q.x + q.z : 1.0), near = 1.0 - smoothstep(0.35, 0.95 * scars[i].w, d);
      float spoke = abs(fract(a * 2.1 + sin(d * 9.0) * 0.12) - 0.5) * d, ring = abs(fract(d * 5.5 + sin(a * 7.0) * 0.22) - 0.5);
      lines = max(lines, near * max(1.0 - smoothstep(0.004, 0.02, spoke), 0.7 * (1.0 - smoothstep(0.02, 0.06, ring))));
    }
    return lines;
  }`;

/** Which car a shape belongs to. Cars of one make may be built from the same shapes, and only one of them was hit. */
const owners = new WeakMap<T.BufferGeometry, T.Object3D>();

interface Shell { geometry: T.BufferGeometry; toCar: T.Matrix4; whole?: { position: Float32Array; normal: Float32Array } }

/** Dents the bodywork itself. Neighbouring panels get the same push at the same place, so no seams open. */
export function createDamage(root: T.Object3D, look: Scars) {
  const dents: Dent[] = [], shells = new Map<T.BufferGeometry, Shell>();
  const at = new T.Vector3(), way = new T.Vector3(), p = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), back = new T.Matrix4();

  root.traverse((node) => {
    if (!(node instanceof T.Mesh) || node instanceof T.InstancedMesh || node.layers.isEnabled(1)) return;
    if ((owners.get(node.geometry) ?? root) !== root) node.geometry = node.geometry.clone();
    owners.set(node.geometry, root);
  });

  /** Finds the bodywork below `node`. Call while the doors are shut and nobody is inside. */
  function gather(node: T.Object3D) {
    root.updateMatrixWorld(true);
    const home = root.matrixWorld.clone().invert(), found: Shell[] = [];
    const visit = (child: T.Object3D) => {
      if (/^(Wheel|Wiper)/.test(child.name)) return;
      if (child instanceof T.Mesh && !(child instanceof T.InstancedMesh) && !child.layers.isEnabled(1) && !INSIDE.has((child.material as T.Material).name)) {
        const toCar = home.clone().multiply(child.matrixWorld);
        for (const geometry of new Set<T.BufferGeometry>([child.geometry, child.userData.whole ?? child.geometry])) {
          const { position, normal } = geometry.attributes;
          if (shells.has(geometry) || !(position instanceof T.BufferAttribute) || !(normal instanceof T.BufferAttribute) || !(position.array instanceof Float32Array) || !(normal.array instanceof Float32Array)) continue;
          const shell = { geometry, toCar };
          shells.set(geometry, shell);
          found.push(shell);
        }
      }
      child.children.forEach(visit);
    };
    visit(node);
    return found;
  }

  function press({ geometry, toCar, ...shell }: Shell, dent: Dent, entry: Shell) {
    const position = geometry.getAttribute("position") as T.BufferAttribute, normal = geometry.getAttribute("normal") as T.BufferAttribute, points = position.array as Float32Array, normals = normal.array as Float32Array;
    back.copy(toCar).invert();
    at.copy(dent.at).applyMatrix4(back);
    way.copy(dent.way).transformDirection(back);
    const hub = geometry.getAttribute("hub"), reach = dent.wide, moved = new Set<number>();
    let whole = shell.whole;
    for (let i = 0; i < points.length; i += 3) {
      const x = points[i], y = points[i + 1], z = points[i + 2];
      if (Math.abs(x - at.x) > reach || Math.abs(z - at.z) > reach) continue;
      // Wheels turn in the shader and stay round
      if (hub && hub.getW(i / 3) > 0.5) continue;
      const far = Math.hypot(x - at.x, (y - at.y) * 0.8, z - at.z) / reach;
      if (far >= 1) continue;
      whole ??= entry.whole = { position: points.slice(), normal: normals.slice() };
      // Sheet metal folds: some places give way more than others
      p.set(x, y, z).applyMatrix4(toCar);
      const fold = 0.72 + 0.28 * Math.sin(p.x * 11 + p.y * 7) * Math.sin(p.z * 9 - p.y * 13), push = dent.deep * smoothstep(1 - far, 0, 0.85) * fold;
      const ox = x + way.x * push - whole.position[i], oy = y + way.y * push - 0.12 * push - whole.position[i + 1], oz = z + way.z * push - whole.position[i + 2];
      const total = Math.hypot(ox, oy, oz), keep = total > DEEPEST ? DEEPEST / total : 1;
      points[i] = whole.position[i] + ox * keep;
      points[i + 1] = whole.position[i + 1] + oy * keep;
      points[i + 2] = whole.position[i + 2] + oz * keep;
      moved.add(i / 3);
    }
    if (!moved.size || !whole) return;
    // Each corner turns with the triangles that meet there
    const { index } = geometry, base = whole, turned = new Map<number, number[]>(), n = (index ?? position).count;
    const face = (from: Float32Array, i: number, j: number, k: number, out: T.Vector3) => {
      a.set(from[j * 3] - from[i * 3], from[j * 3 + 1] - from[i * 3 + 1], from[j * 3 + 2] - from[i * 3 + 2]);
      b.set(from[k * 3] - from[i * 3], from[k * 3 + 1] - from[i * 3 + 1], from[k * 3 + 2] - from[i * 3 + 2]);
      return out.crossVectors(a, b).normalize();
    };
    for (let f = 0; f < n; f += 3) {
      const [i, j, k] = index ? [index.getX(f), index.getX(f + 1), index.getX(f + 2)] : [f, f + 1, f + 2];
      if (!moved.has(i) && !moved.has(j) && !moved.has(k)) continue;
      face(points, i, j, k, p);
      const nx = p.x, ny = p.y, nz = p.z;
      face(base.position, i, j, k, p);
      // Some triangles face away from their shading
      const flip = p.x * base.normal[i * 3] + p.y * base.normal[i * 3 + 1] + p.z * base.normal[i * 3 + 2] < 0 ? -1 : 1;
      for (const corner of [i, j, k]) {
        const sum = turned.get(corner) ?? [0, 0, 0, 0];
        sum[0] += (nx - p.x) * flip; sum[1] += (ny - p.y) * flip; sum[2] += (nz - p.z) * flip; sum[3]++;
        turned.set(corner, sum);
      }
    }
    for (const [corner, [x, y, z, count]] of turned) {
      p.set(base.normal[corner * 3] + x / count, base.normal[corner * 3 + 1] + y / count, base.normal[corner * 3 + 2] + z / count).normalize();
      normals.set([p.x, p.y, p.z], corner * 3);
    }
    position.needsUpdate = normal.needsUpdate = true;
  }

  function restore() {
    for (const shell of shells.values()) if (shell.whole) {
      const { position, normal } = shell.geometry.attributes;
      (position.array as Float32Array).set(shell.whole.position);
      (normal.array as Float32Array).set(shell.whole.normal);
      position.needsUpdate = normal.needsUpdate = true;
      shell.whole = undefined;
    }
  }
  const replay = () => { for (const shell of shells.values()) for (const dent of dents) press(shell, dent, shell); };

  return {
    dents,
    /** Adds bodywork that exists only now, and dents it like the rest. */
    adopt(node: T.Object3D) { for (const shell of gather(node)) for (const dent of dents) press(shell, dent, shell); },
    /** Runs `work` on the unhurt car, for example to cut its doors. */
    whole<R>(work: () => R) { restore(); const result = work(); replay(); return result; },
    hit(dent: Dent) {
      const { at: { x, y, z }, deep, wide } = dent;
      look.scars.value[look.scarred.value++ % SCARS].set(x, y, z, clamp(wide * (0.55 + deep), 0.2, 0.95));
      // Many small knocks add up to one state; there is no need to keep them all
      if (dents.length < 40) dents.push(dent);
      for (const shell of shells.values()) press(shell, dent, shell);
    },
    repair() {
      restore();
      dents.length = 0;
      look.scarred.value = 0;
      for (const scar of look.scars.value) scar.set(0, 0, 0, 0);
    },
  };
}
export type Damage = ReturnType<typeof createDamage>;

/** How badly a change of speed of `blow` m/s hurts, from 0 for a nudge to about 1 for a crash at full speed. */
export const severity = (blow: number) => clamp((blow - 1.1) / 9, 0, 1.3);
export const dentFrom = (at: T.Vector3, way: T.Vector3, hurt: number): Dent => ({ at: at.clone(), way: way.clone(), deep: 0.045 + 0.27 * hurt, wide: 0.5 + 0.62 * hurt });
