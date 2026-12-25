import * as T from "three";
import { BEHIND, fbm, solid } from "./kit";

/** Bare limestone ranges in one mesh: low foothills rising to a ridge, faded by the scene fog. */
export function buildMountains(parent: T.Object3D) {
  const around = 260, along = 44, near = 85, far = 300, span = Math.PI * 1.15;
  const position: number[] = [], color: number[] = [], index: number[] = [];
  const ridge = (x: number, z: number) => {
    let sum = 0, a = 0.55, f = 1 / 62;
    for (let i = 0; i < 6; i++, a *= 0.53, f *= 2.05) {
      const n = 1 - Math.abs(fbm(x * f + 40 + i * 7, z * f + 90, 2) * 2 - 1);
      sum += a * n * n;
    }
    return sum;
  };
  for (let j = 0; j <= along; j++)
    for (let i = 0; i <= around; i++) {
      const t = j / along, r = near + (far - near) * t, a = (i / around - 0.5) * span;
      const x = Math.sin(a) * r, z = -Math.cos(a) * r;
      const envelope = 7 * T.MathUtils.smoothstep(t, 0, 0.18) + 46 * T.MathUtils.smoothstep(t, 0.12, 0.75);
      position.push(x, -0.5 + envelope * (0.1 + ridge(x, z)), z);
    }
  for (let j = 0; j < along; j++)
    for (let i = 0; i < around; i++) {
      const k = j * (around + 1) + i, next = k + around + 1;
      index.push(k, k + 1, next, k + 1, next + 1, next);
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const normal = geo.getAttribute("normal");
  const rock = new T.Color(0x8a6a4e), scree = new T.Color(0xb5946c), scrub = new T.Color(0x7a7048), c = new T.Color();
  for (let i = 0; i < normal.count; i++) {
    const [x, y, z] = position.slice(i * 3, i * 3 + 3);
    // Tilted strata show on steep faces, thin scrub settles on gentle low ground
    const strata = 0.55 + 0.9 * fbm(y * 0.6 + x * 0.07, x * 0.03 + z * 0.03, 3);
    c.copy(rock).lerp(scree, T.MathUtils.smoothstep(normal.getY(i), 0.55, 0.9)).multiplyScalar(strata);
    c.lerp(scrub, 0.6 * T.MathUtils.smoothstep(normal.getY(i), 0.7, 0.95) * (1 - T.MathUtils.smoothstep(y, 3, 16)));
    c.toArray(color, i * 3);
  }
  geo.setAttribute("color", new T.Float32BufferAttribute(color, 3));
  const mesh = solid(parent, geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), false);
  mesh.receiveShadow = false;
  mesh.renderOrder = BEHIND.mountains;
}

/** Bare, rugged grey-brown limestone ranges that stand close behind the roofs of Shiraz on every side. */
export function buildHills(parent: T.Object3D) {
  const around = 260, along = 22, near = 150, far = 330;
  const points: T.Vector3[] = [];
  for (let j = 0; j <= along; j++)
    for (let i = 0; i <= around; i++) {
      const t = j / along, r = near + (far - near) * t, a = ((i % around) / around) * Math.PI * 2;
      const x = Math.sin(a) * r, z = -Math.cos(a) * r;
      const bearing = Math.atan2(x, -z) + 0.36;
      const swell = fbm(x / 110 + 40, z / 110 + 90, 2);
      // Sharp crests with steep gullies running down from them
      const crest = 1 - Math.abs(fbm(x / 70 + 7, z / 70 + 12, 2) * 2 - 1), gully = 1 - Math.abs(fbm(x / 26 + 3, z / 26 + 31, 2) * 2 - 1);
      points.push(new T.Vector3(x, -4 + T.MathUtils.smoothstep(t, 0, 0.8) * 1.45 * (14 + 20 * Math.exp(-bearing * bearing * 9) + 34 * swell * swell + 30 * crest * crest + 13 * gully * t), z));
    }
  const position: number[] = [], color: number[] = [];
  const low = new T.Color(0xa58c72), high = new T.Color(0xc4a98c), c = new T.Color();
  for (let j = 0; j < along; j++)
    for (let i = 0; i < around; i++) {
      const k = j * (around + 1) + i, up = k + around + 1;
      for (const face of [[k, k + 1, up], [k + 1, up + 1, up]]) {
        const height = face.reduce((sum, n) => sum + points[n].y, 0) / 3;
        c.copy(low).lerp(high, T.MathUtils.smoothstep(height, 10, 85)).multiplyScalar(0.74 + 0.4 * fbm(height * 0.28 + i * 0.05, j * 0.2, 2));
        for (const n of face) {
          points[n].toArray(position, position.length);
          c.toArray(color, color.length);
        }
      }
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(color, 3));
  geo.computeVertexNormals();
  const mesh = solid(parent, geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, fog: false }), false);
  mesh.receiveShadow = false;
  mesh.renderOrder = BEHIND.mountains;
}
