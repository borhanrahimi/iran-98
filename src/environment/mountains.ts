import * as T from "three";
import { BEHIND, fbm, noise, random, solid } from "./kit";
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

/** A mountain that stands out of the range: its bearing clockwise from north in radians, its height, and how far it falls away before and after the summit. */
export interface Summit { at: number; height: number; before: number; after: number }

/** One range: from where to where it lies, its height, how much air lies before it, and how finely it is cut. */
interface Range { near: number; end: number; rows: number; peak: number; seed: number; air: number }
const RANGES: Range[] = [
  { near: 138, end: 196, rows: 9, peak: 17, seed: 5, air: 0.04 },
  { near: 164, end: 268, rows: 20, peak: 43, seed: 37, air: 0.1 },
  { near: 214, end: 352, rows: 28, peak: 80, seed: 71, air: 0.22 },
];
/** Bends of the roads that climb them: the range, and points given by their bearing and how far up they lie. */
const ROADS: { range: number; bends: [number, number][] }[] = [
  { range: 1, bends: [[-0.46, 0.06], [-0.36, 0.2], [-0.22, 0.27], [-0.09, 0.3], [-0.06, 0.38], [-0.17, 0.44], [-0.31, 0.47], [-0.35, 0.55], [-0.24, 0.61], [-0.1, 0.64], [0.02, 0.7]] },
  { range: 2, bends: [[0.28, 0.2], [0.17, 0.3], [0.04, 0.33], [0, 0.4], [0.1, 0.46], [0.22, 0.48], [0.26, 0.55], [0.16, 0.6], [0.07, 0.66]] },
  { range: 1, bends: [[-1.9, 0.08], [-1.75, 0.22], [-1.55, 0.3], [-1.5, 0.4], [-1.64, 0.46], [-1.8, 0.52], [-1.72, 0.62], [-1.55, 0.7]] },
];
/** A summit of its own: where it stands, how high and wide, and how many spurs run down from it. */
interface Mountain { at: number; away: number; tall: number; wide: number; stretch: number; spurs: number; phase: number }
const AROUND = 432, CELLS = 48;

/** Bare, eroded ranges of sandstone and limestone behind the roofs on every side, one behind the other in thickening air, with the summits people know by name. */
export function buildHills(parent: T.Object3D, scale = 1, summits: Summit[] = []) {
  const { smoothstep, lerp } = T.MathUtils, rnd = random(1766);
  const position: number[] = [], normal: number[] = [], color: number[] = [], far: number[] = [];
  /**
   * Spurs that run down from the crest with ravines between them: sharp ridges, and finer ones only along the coarse ones,
   * as water cuts them. Measured in cells round the circle, which closes on itself, and in meters down the slope.
   */
  function spurs(u: number, v: number, seed: number) {
    let sum = 0, weight = 1, amount = 0.56, size = 1;
    // Spurs lean and wander on their way down
    const wu = u + 1.5 * (noise(u * 0.5 + 0.5, v * 0.024 + seed, CELLS / 2) - 0.5) * 2, wv = v / 40 + seed * 1.7;
    for (let i = 0; i < 4; i++) {
      let n = 1 - Math.abs(noise(wu * size, wv * size + i * 19, CELLS * size) * 2 - 1);
      n = n * n * weight;
      weight = Math.min(1, n * 2.4);
      sum += n * amount;
      amount *= 0.5;
      size *= 2;
    }
    return sum;
  }
  const grids = RANGES.map(({ near, end, rows, peak, seed }, r) => {
    const high = new Float32Array((rows + 1) * (AROUND + 1)), cut = new Float32Array(high.length);
    // Each range is a crowd of mountains side by side, none like its neighbour
    const middle = near + (end - near) * 0.72, count = [30, 27, 19][r], mountains = Array.from({ length: count }, (_, i): Mountain => {
      const tall = peak * (0.5 + 0.62 * rnd());
      return { at: ((i + 0.8 * (rnd() - 0.5)) / count) * Math.PI * 2, away: middle + (rnd() - 0.6) * (end - near) * 0.3, tall, wide: tall * (1.25 + 0.7 * rnd()), stretch: 1 + rnd() * 0.8, spurs: 5 + Math.floor(rnd() * 3), phase: rnd() };
    });
    if (r === RANGES.length - 1) for (const { at, height, before, after } of summits) {
      mountains.push({ at, away: middle, tall: height, wide: height * 1.12, stretch: 1.35, spurs: 7, phase: rnd() });
      // Its long shoulders, falling away on both sides
      for (const [side, reach] of [[-1, before], [1, after]]) for (const [step, share] of [[0.34, 0.8], [0.66, 0.6], [0.95, 0.44]])
        mountains.push({ at: at + side * reach * step * (0.9 + 0.2 * rnd()), away: middle - 8 + 16 * rnd(), tall: height * share * (0.92 + 0.16 * rnd()), wide: height * share * 1.35, stretch: 1.25, spurs: 6, phase: rnd() });
    }
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= AROUND; i++) {
      const t = j / rows, turn = (i % AROUND) / AROUND, a = turn * Math.PI * 2, away = near + (end - near) * t, fine = spurs(turn * CELLS, away - near, seed);
      let y = 0, edge = 0.4;
      for (const m of mountains) {
        const off = Math.atan2(Math.sin(a - m.at), Math.cos(a - m.at)) * away / m.stretch, deep = away - m.away, d = Math.hypot(off, deep);
        if (d > m.wide * 1.35) continue;
        // Spurs run out from the summit like the folds of a tent and wander on their way down
        const fold = Math.atan2(deep, off) / (Math.PI * 2) * m.spurs + m.phase + 0.5 * Math.sin(d * 0.055 + m.phase * 9) + 0.5 * (fine - 0.4), ridge = 1 - 2 * Math.abs(fold - Math.floor(fold) - 0.5);
        const h = m.tall * Math.max(0, 1 - (d / m.wide) * (1.32 - 0.6 * ridge)) ** 1.08;
        if (h > y) [y, edge] = [h, ridge];
      }
      const o = j * (AROUND + 1) + i, low = smoothstep(t, 0, 0.3);
      high[o] = -5 + low * (y + peak * 0.12 + peak * 0.3 * (fine - 0.38) * (0.45 + 0.55 * Math.min(1, y / peak)));
      cut[o] = 0.62 * edge + 0.5 * fine;
    }
    return { high, cut };
  });

  const [a, b, c] = [new T.Vector3(), new T.Vector3(), new T.Vector3()], [ab, ac] = [new T.Vector3(), new T.Vector3()];
  /** A flat facet. Slopes count for more than they are steep, because the sun stands behind most eyes and would iron them flat. */
  const facet = (paint: T.Color, air: number, sharp = 0.36) => {
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    ab.cross(ac);
    ab.y *= sharp;
    ab.normalize();
    // Flanks turned to the west lie a tone darker at every hour, so the folds read even in flat light
    const flank = sharp < 1 ? 1 + 0.42 * ((ab.x * -a.z + ab.z * a.x) / Math.hypot(a.x, a.z)) : 1;
    for (const p of [a, b, c]) { position.push(p.x, p.y, p.z); normal.push(ab.x, ab.y, ab.z); color.push(paint.r * flank, paint.g * flank, paint.b * flank); far.push(air); }
  };
  const put = (out: T.Vector3, r: number, i: number, j: number) => {
    const { near, end, rows } = RANGES[r], k = i % AROUND, turn = ((i + (j ? 1.1 * (noise(k * 0.83 + 9, j * 0.77 + r * 40) - 0.5) : 0)) / AROUND) * Math.PI * 2, away = near + ((end - near) * j) / rows + 3.4 * (noise(k * 0.9, j * 0.9 + r * 50) - 0.5);
    return out.set(Math.sin(turn) * away, grids[r].high[j * (AROUND + 1) + (i % AROUND)], -Math.cos(turn) * away);
  };
  const sand = new T.Color(0xae8a68), pale = new T.Color(0xcfb18c), brown = new T.Color(0x7a5b44), red = new T.Color(0x9c6f52), scrub = new T.Color(0x6d6c42), paint = new T.Color();
  RANGES.forEach(({ rows, peak, air }, r) => {
    const { cut } = grids[r], wide = AROUND + 1;
    for (let j = 0; j < rows; j++) for (let i = 0; i < AROUND; i++) {
      // Alternating diagonals keep the facets from lining up
      const flip = (i + j) % 2 === 0, corners = flip ? [[0, 0, 1, 0, 0, 1], [1, 0, 1, 1, 0, 1]] : [[0, 0, 1, 0, 1, 1], [0, 0, 1, 1, 0, 1]];
      for (const [i0, j0, i1, j1, i2, j2] of corners) {
        put(a, r, i + i0, j + j0); put(b, r, i + i1, j + j1); put(c, r, i + i2, j + j2);
        const y = (a.y + b.y + c.y) / 3, spur = (cut[(j + j0) * wide + i + i0] + cut[(j + j1) * wide + i + i1] + cut[(j + j2) * wide + i + i2]) / 3;
        // Beds of rock lie tilted through the whole range; crests are bleached, ravines hold shade and loose dark stone
        const bed = Math.sin(y * 0.62 + i * 0.045 + 2.4 * noise(i * 0.06, y * 0.05 + r * 9)), grain = noise(i * 0.8 + 3, j * 0.9 + r * 31);
        paint.copy(sand).lerp(red, 0.5 * smoothstep(noise(i * 0.05 + 7, j * 0.09 + r * 5), 0.45, 0.8)).lerp(pale, 0.6 * smoothstep(spur, 0.42, 0.85)).lerp(brown, 0.75 * (1 - smoothstep(spur, 0.16, 0.5)));
        paint.multiplyScalar(0.93 + 0.08 * bed + 0.16 * (grain - 0.5));
        paint.lerp(scrub, (r ? 0.5 : 0.62) * (1 - smoothstep(y / peak, 0.02, r ? 0.34 : 0.9)) * smoothstep(grain, 0.25, 0.7));
        facet(paint, air);
      }
    }
  });
  /** A point on the facets of a range. */
  const spot = (r: number, bearing: number, t: number, out: T.Vector3) => {
    const { rows } = RANGES[r], u = (((bearing / (Math.PI * 2)) % 1) + 1) % 1 * AROUND, v = t * rows, i = Math.floor(u), j = Math.min(rows - 1, Math.floor(v)), p = u - i, q = v - j;
    put(a, r, i, j); put(b, r, i + 1, j); put(c, r, i, j + 1); put(ab, r, i + 1, j + 1);
    return out.copy(a).multiplyScalar((1 - p) * (1 - q)).addScaledVector(b, p * (1 - q)).addScaledVector(c, (1 - p) * q).addScaledVector(ab, p * q);
  };

  // Roads that wind up the slopes: a pale ledge with asphalt on it, set forward far enough to lie clear of the facets
  const asphalt = new T.Color(0x77757a), ledge = new T.Color(0xead6b4), line: T.Vector3[] = [];
  for (const { range, bends } of ROADS) {
    const curve = new T.CatmullRomCurve3(bends.map(([bearing, t]) => new T.Vector3(bearing, t, 0))), n = bends.length * 14;
    line.length = 0;
    for (let i = 0; i <= n; i++) { const p = curve.getPoint(i / n), q = spot(range, p.x, p.y, new T.Vector3()), l = Math.hypot(q.x, q.z); line.push(q.set(q.x * (1 - 1.5 / l), q.y + 0.9, q.z * (1 - 1.5 / l))); }
    // Heights along it settle, as an engineer would have it
    for (let round = 0; round < 6; round++) for (let i = 1; i < n; i++) line[i].y = Math.max(line[i].y * 0.6, (line[i - 1].y + line[i].y + line[i + 1].y) / 3);
    for (const [paint, inner, outer, lift] of [[ledge, -1.7, 2.2, 0], [asphalt, -1.15, 1.15, 0.16]] as const) for (let i = 0; i < n; i++) {
      const p = line[i], q = line[i + 1], corner = (out: T.Vector3, from: T.Vector3, side: number) => { const l = Math.hypot(from.x, from.z); return out.set(from.x * (1 - side / l), from.y + lift - side * 0.34, from.z * (1 - side / l)); };
      for (const [k, l, m] of [[0, 1, 2], [0, 2, 3]]) {
        [a, b, c].forEach((out, at) => { const w = [k, l, m][at]; corner(out, w === 0 || w === 3 ? p : q, w < 2 ? outer : inner); });
        ab.subVectors(b, a).cross(ac.subVectors(c, a));
        if (ab.y < 0) { ab.copy(b); b.copy(c); c.copy(ab); }
        facet(paint, RANGES[range].air, 1);
      }
    }
  }
  // Thorn bushes and wild pistachio on the lower slopes, and the last houses of the city climbing up to them
  const bush = new T.Color(), foot = new T.Vector3();
  for (let i = 0; i < 1500; i++) {
    const r = i % 3 ? 0 : 1, t = r ? 0.08 + rnd() ** 1.6 * 0.42 : 0.1 + rnd() * 0.75, tall = 0.7 + rnd() * 1.3, wide = 0.45 + rnd() * 0.6;
    spot(r, rnd() * Math.PI * 2, t, foot);
    bush.setHSL(0.17 + rnd() * 0.07, 0.26 + rnd() * 0.12, 0.2 + rnd() * 0.12);
    for (let k = 0; k < 4; k++) {
      const [p, q] = [(k / 4) * Math.PI * 2, ((k + 1) / 4) * Math.PI * 2];
      a.set(foot.x + Math.cos(q) * wide, foot.y - 0.3, foot.z + Math.sin(q) * wide); b.set(foot.x + Math.cos(p) * wide, foot.y - 0.3, foot.z + Math.sin(p) * wide); c.set(foot.x, foot.y + tall, foot.z);
      facet(bush, RANGES[r].air, 1);
    }
  }
  const wall = new T.Color();
  for (let i = 0; i < 420; i++) {
    const bearing = (Math.floor(rnd() * 13) / 13) * Math.PI * 2 + (rnd() + rnd() - 1) * 0.2, wide = 0.8 + rnd() * 0.9, high = 0.9 + Math.floor(rnd() * 3) * 0.7;
    spot(0, bearing, 0.08 + rnd() * 0.5, foot);
    wall.setHSL(0.08 + rnd() * 0.035, 0.28 + rnd() * 0.2, 0.5 + rnd() * 0.16);
    const cos = Math.cos(bearing), sin = Math.sin(bearing), at = (out: T.Vector3, x: number, y: number, z: number) => out.set(foot.x + x * cos - z * sin, foot.y + y, foot.z + x * sin + z * cos);
    for (const [x0, z0, x1, z1] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]) for (const [p, q, s] of [[0, 1, 2], [0, 2, 3]]) {
      [a, b, c].forEach((out, n) => { const w = [p, q, s][n], end = w === 1 || w === 2; at(out, (end ? x1 : x0) * wide, w > 1 ? high : -2, (end ? z1 : z0) * wide * 0.8); });
      facet(wall, RANGES[0].air, 1);
    }
    for (const [p, q, s] of [[[-1, 1], [1, 1], [1, -1]], [[-1, 1], [1, -1], [-1, -1]]]) { at(a, p[0] * wide, high, p[1] * wide * 0.8); at(b, q[0] * wide, high, q[1] * wide * 0.8); at(c, s[0] * wide, high, s[1] * wide * 0.8); facet(wall, RANGES[0].air, 1); }
  }

  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  geo.setAttribute("normal", new T.Int8BufferAttribute(normal.map((v) => Math.round(lerp(0, 127, v))), 3, true));
  geo.setAttribute("color", new T.Uint8BufferAttribute(color.map((v) => Math.round(Math.min(1, v) * 255)), 3, true));
  geo.setAttribute("far", new T.Uint8BufferAttribute(far.map((v) => Math.round(v * 255)), 1, true));
  const material = new T.MeshLambertMaterial({ vertexColors: true, fog: false });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { haze: { value: HAZE }, blue: { value: SKY.middle } });
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float far;\nvarying vec2 vAir;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvAir = vec2(far, position.y);")
      // Behind every house, however far that is, but before the sky
      .replace("#include <project_vertex>", "#include <project_vertex>\ngl_Position.z = gl_Position.w - (gl_Position.w - gl_Position.z) * 0.2;");
    // Air thickens with distance and towards the plain
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 haze, blue;\nvarying vec2 vAir;")
      .replace("#include <opaque_fragment>", "outgoingLight = mix(outgoingLight, mix(haze, blue, 0.4) * 0.92, clamp(vAir.x + 0.24 * exp(-max(vAir.y, 0.0) * 0.07), 0.0, 0.92));\n#include <opaque_fragment>");
  };
  const mesh = solid(parent, geo, material, false);
  mesh.scale.setScalar(scale);
  mesh.receiveShadow = false;
  mesh.renderOrder = BEHIND.mountains;
  // The city keeps it around the eye
  mesh.frustumCulled = false;
  return mesh;
}
