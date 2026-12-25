import * as T from "three";
import { BEHIND, fbm, solid } from "./kit";
import { HAZE, SKY } from "./sky";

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

/** Long bare ranges behind the roofs of Shiraz on every side: a low front ridge and a higher one paling into the haze. */
export function buildHills(parent: T.Object3D) {
  const around = 420, position: number[] = [], color: number[] = [], far: number[] = [], index: number[] = [];
  const low = new T.Color(0x75604f), high = new T.Color(0x92785f), scrub = new T.Color(0x68693f), c = new T.Color();
  const { smoothstep } = T.MathUtils;
  /** Ridged noise whose crests wander, so no two summits match. */
  const crests = (x: number, y: number) => {
    const wx = x + 1.4 * fbm(x * 0.7 + 11, y * 0.7 + 5, 2), wy = y + 1.4 * fbm(x * 0.7 + 47, y * 0.7 + 19, 2);
    let sum = 0;
    // Rounded shoulders first, then finer gullies
    for (let i = 0, a = 0.62, f = 0.6; i < 5; i++, a *= 0.4, f *= 2.05) { const n = Math.abs(fbm(wx * f + i * 13, wy * f + 31, 2) * 2 - 1); sum += a * (1 - Math.sqrt(n * n + 0.02)); }
    return sum;
  };
  for (const [near, end, rows, peak, seed, haze] of [[150, 235, 16, 26, 3, 0.3], [225, 335, 18, 62, 71, 0.52]]) {
    const first = position.length / 3;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= around; i++) {
      const t = j / rows, a = ((i % around) / around) * Math.PI * 2, r = near + (end - near) * t;
      // Measured along the range, features are longer than they are deep. The circle closes on itself.
      const x = Math.sin(a) * 4.2 + seed, z = -Math.cos(a) * 4.2 + seed * 0.7, bearing = Math.atan2(Math.sin(a), Math.cos(a)) + 0.36;
      const shape = crests(x * (1 + t * 0.22) + 20, z * (1 + t * 0.22) + 20), swell = 0.45 + 0.75 * fbm(x * 0.55 + 60, z * 0.55 + 80, 2) + 0.3 * Math.exp(-bearing * bearing * 5);
      // Rise to a crest, then fall away behind it
      const rise = smoothstep(t, 0, 0.72) * (1 - 0.35 * smoothstep(t, 0.78, 1));
      const y = -5 + peak * rise * swell * (0.42 + 0.95 * shape);
      position.push(Math.sin(a) * r, y, -Math.cos(a) * r);
      c.copy(low).lerp(high, smoothstep(y / peak, 0.2, 1)).lerp(scrub, 0.4 * (1 - smoothstep(y / peak, 0.05, 0.35)));
      // Pale and dark beds of rock follow the slope
      c.multiplyScalar(0.8 + 0.4 * fbm(y * 0.22 + x * 2, z * 2 + 9, 3)).toArray(color, color.length);
      far.push(haze);
      if (i < around && j < rows) { const k = first + j * (around + 1) + i, up = k + around + 1; index.push(k, k + 1, up, k + 1, up + 1, up); }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(color, 3));
  geo.setAttribute("far", new T.Float32BufferAttribute(far, 1));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const material = new T.MeshLambertMaterial({ vertexColors: true, fog: false });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { haze: { value: HAZE }, blue: { value: SKY.middle } });
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float far;\nvarying vec2 vAir;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvAir = vec2(far, position.y);");
    // Air thickens with distance and towards the plain
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 haze, blue;\nvarying vec2 vAir;")
      .replace("#include <opaque_fragment>", "outgoingLight = mix(outgoingLight, mix(haze, blue, 0.45) * 0.92, clamp(vAir.x + 0.42 * exp(-max(vAir.y, 0.0) * 0.06), 0.0, 0.92));\n#include <opaque_fragment>");
  };
  const mesh = solid(parent, geo, material, false);
  mesh.receiveShadow = false;
  mesh.renderOrder = BEHIND.mountains;
}
