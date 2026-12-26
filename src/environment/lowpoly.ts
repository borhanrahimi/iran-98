import * as T from "three";
import { at, instances, merge, noise, random, tint, turned, type Place } from "./kit";

export type Point = [x: number, y: number, z: number];
type Paint = T.ColorRepresentation;

/** Collects flat, vertex-coloured faces. Corners run counter-clockwise seen from outside. */
export class Facets {
  private position: number[] = [];
  private normal: number[] = [];
  private color: number[] = [];

  tri(a: Point, b: Point, c: Point, paint: Paint, toward?: T.Vector3) {
    const n = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
      .cross(new T.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize();
    // Leaves borrow part of the crown's normal, so a tree shades as one volume
    if (toward) {
      if (n.dot(toward) < 0) n.negate();
      n.multiplyScalar(0.6).add(toward).normalize();
    }
    const { r, g, b: blue } = new T.Color(paint);
    this.position.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) {
      this.normal.push(n.x, n.y, n.z);
      this.color.push(r, g, blue);
    }
    return this;
  }

  quad(a: Point, b: Point, c: Point, d: Point, paint: Paint) {
    return this.tri(a, b, c, paint).tri(a, c, d, paint);
  }

  /** Two-faced leaf folded along its rib. `along` sets its length and `across` its half width. */
  leaf(base: T.Vector3, along: T.Vector3, across: T.Vector3, out: T.Vector3, paint: T.Color) {
    const middle = base.clone().addScaledVector(along, 0.45).addScaledVector(out, across.length() * 0.45);
    const [root, tip] = [base.toArray(), base.clone().add(along).toArray()] as Point[];
    const [left, right] = [middle.clone().sub(across).toArray(), middle.clone().add(across).toArray()] as Point[];
    this.tri(root, right, tip, paint, out);
    this.tri(root, tip, left, paint.clone().multiplyScalar(0.86), out);
  }

  /** Rounder leaf with two shoulders, for crowns seen from a few steps away. */
  broadLeaf(base: T.Vector3, along: T.Vector3, across: T.Vector3, out: T.Vector3, paint: T.Color) {
    const p = (t: number, side: number) => base.clone().addScaledVector(along, t).addScaledVector(across, side)
      .addScaledVector(out, across.length() * 0.35 * Math.abs(side)).toArray() as Point;
    const root = p(0, 0), rib = p(0.55, 0), tip = p(1, 0);
    for (const s of [1, -1]) {
      const tone = s > 0 ? paint : paint.clone().multiplyScalar(0.86), low = p(0.3, s), high = p(0.68, s * 0.82);
      this.tri(root, low, rib, tone, out).tri(low, high, rib, tone, out).tri(high, tip, rib, tone, out);
    }
  }

  build() {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(this.position, 3));
    geo.setAttribute("normal", new T.Float32BufferAttribute(this.normal, 3));
    geo.setAttribute("color", new T.Float32BufferAttribute(this.color, 3));
    geo.setAttribute("uv", new T.Float32BufferAttribute(new Float32Array((this.position.length / 3) * 2), 2));
    return geo;
  }
}

/** Gives any geometry one normal per face. */
export function faceted(geo: T.BufferGeometry) {
  const flat = geo.index ? geo.toNonIndexed() : geo;
  flat.computeVertexNormals();
  return flat;
}

/** Straight tapered branch between two points. */
export function limb(a: Point, b: Point, from: number, to: number, paint: Paint, sides = 6) {
  const start = new T.Vector3(...a), end = new T.Vector3(...b), span = end.clone().sub(start);
  const geo = new T.CylinderGeometry(to, from, span.length(), sides, 1).applyQuaternion(
    new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), span.normalize()));
  const middle = start.add(end).multiplyScalar(0.5);
  return tint(faceted(at(geo, middle.x, middle.y, middle.z)), paint);
}

type Lobe = [x: number, y: number, z: number, radius: number];
const fresh = [0x6fa21f, 0x83b52a, 0x5b8f1c, 0x97c433, 0x4b7d1a];
/** Plane trees and elms in autumn. */
const golden = [0xe0a21c, 0xeebb2e, 0xc9871a, 0xf3cc48, 0xb9a02c];
const deep = [0x3f7a24, 0x56912a, 0x336a20, 0x6aa232, 0x2c5c1c];

function direction(rnd: () => number) {
  const y = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - y * y);
  return new T.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
}

/**
 * Crown of overlapping leafy lobes. The dark opaque hearts are separate: they cast the shadow, which is far cheaper than drawing every leaf twice.
 * `far` stands in for the leaves across the street: fewer and larger ones that cover as much.
 */
function crown(lobes: Lobe[], density: number, size: number, palette: number[], seed: number, broad = false) {
  const rnd = random(seed), leaves = new Facets(), far = new Facets(), hearts: T.BufferGeometry[] = [];
  for (const [x, y, z, radius] of lobes) {
    const heart = new T.IcosahedronGeometry(radius * 0.84, 1).scale(1, 0.86, 1);
    hearts.push(tint(faceted(at(heart, x, y, z)), new T.Color(palette[2]).multiplyScalar(0.72)));
    for (let i = 0; i < density * radius * radius; i++) {
      const out = direction(rnd), length = size * (0.75 + rnd() * 0.6);
      const base = out.clone().multiplyScalar(radius * (0.76 + rnd() * 0.24)).multiply(new T.Vector3(1, 0.86, 1)).add(new T.Vector3(x, y, z));
      const along = direction(rnd).addScaledVector(out, 0.55);
      along.y -= 0.35;
      along.normalize().multiplyScalar(length);
      const across = new T.Vector3().crossVectors(along, out).normalize().multiplyScalar(length * (broad ? 0.4 : 0.36));
      const paint = new T.Color(palette[Math.floor(rnd() * palette.length)]).multiplyScalar(0.82 + 0.26 * (out.y * 0.5 + 0.5) + rnd() * 0.12);
      if (broad) {
        leaves.broadLeaf(base, along, across, out, paint);
        far.leaf(base, along, across.multiplyScalar(1.25), out, paint);
        continue;
      }
      leaves.leaf(base, along, across, out, paint);
      if (i % 2) far.leaf(base.addScaledVector(along, -0.19), along.multiplyScalar(1.38), across.multiplyScalar(1.38), out, paint);
    }
  }
  return { leaves: leaves.build(), far: far.build(), hearts };
}

const bark = 0x7a4a2c;

/**
 * Sunlight falls through the gaps between leaves. The solid hearts of a crown let it pass in small spots when the shadows are drawn,
 * which costs nothing compared with drawing every leaf again. The spots repeat every 128 texels, the step by which the shadows
 * follow the player, so they stand still on the ground. `from` is the height at which the crown begins.
 */
function dappled(from: number) {
  const material = new T.MeshDepthMaterial();
  material.customProgramCacheKey = () => `dappled-${from}`;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying float vHigh;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvHigh = position.y;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      varying float vHigh;
      float gap(vec2 p, float cells) {
        vec2 q = p / 128.0 * cells, cell = floor(q), f = fract(q);
        float open = 0.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 g = vec2(x, y), id = mod(cell + g, cells) + cells;
          vec2 off = g + vec2(rand(id), rand(id + 7.7)) - f;
          float a = rand(id + 3.1) * 6.283, size = 0.62 * rand(id + 5.3);
          off = vec2(cos(a) * off.x + sin(a) * off.y, cos(a) * off.y - sin(a) * off.x);
          open = max(open, size - length(off * vec2(1.0, 1.7)));
        }
        return open;
      }`).replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
      if (vHigh > ${from.toFixed(2)} && max(gap(gl_FragCoord.xy, 12.0), gap(gl_FragCoord.xy + 31.0, 7.0) - 0.1) > 0.0) discard;`);
  };
  return material;
}

/** Leaves of each tree a little lighter, greener or browner than its neighbour's. */
const own = (place: Place, spread = 1): Place => {
  const k = (n: number) => { const v = Math.sin(place.x * 12.7 * n + place.z * 7.3 + n * 31) * 9301; return v - Math.floor(v); };
  return { ...place, color: place.color ?? new T.Color(1 + (k(1) - 0.55) * 0.34 * spread, 1 + (k(2) - 0.6) * 0.2 * spread, 1 + (k(3) - 0.6) * 0.4 * spread) };
};

type Habit = { lobes: Lobe[]; density: number; leaf: number; trunk: number; bark: number; fork: number; broad?: boolean };
/** Shapes of street tree: elm, spreading plane (chenar) with pale bark, upright ash and a young mulberry. */
const HABITS: Habit[] = [
  { lobes: [[0, 3.35, 0, 1.25], [0.85, 2.95, 0.2, 0.85], [-0.8, 3.0, -0.25, 0.9], [0.1, 2.9, 0.8, 0.8], [0.1, 4.0, -0.1, 0.8]], density: 75, leaf: 0.34, trunk: 0.17, bark, fork: 1.7 },
  { lobes: [[0, 4.1, 0, 1.2], [1.35, 3.6, 0.3, 0.95], [-1.25, 3.75, -0.4, 1.0], [0.3, 3.5, 1.2, 0.9], [-0.2, 3.7, -1.2, 0.85], [0.35, 5.0, 0.1, 0.85]], density: 52, leaf: 0.42, trunk: 0.21, bark: 0xb3a58c, fork: 2.1, broad: true },
  { lobes: [[0, 2.9, 0, 0.85], [0.12, 3.75, 0.05, 0.95], [-0.1, 4.6, -0.05, 0.78], [0.05, 5.35, 0, 0.5], [0.4, 3.2, 0.35, 0.55], [-0.45, 3.4, -0.3, 0.55]], density: 85, leaf: 0.29, trunk: 0.14, bark: 0x6a5140, fork: 1.75 },
  { lobes: [[0.1, 2.75, 0, 0.95], [-0.5, 2.5, 0.35, 0.62], [0.65, 2.45, -0.3, 0.6], [0, 3.3, -0.2, 0.55]], density: 80, leaf: 0.38, trunk: 0.11, bark: 0x8a6240, fork: 1.5 },
];

/** Street trees 3.5 to 6 m tall. Four habits, each tree stretched, turned and coloured on its own. */
export function plantStreetTrees(parent: T.Object3D, leafy: T.Material, painted: T.Material, places: Place[], autumn = false) {
  // Keep trunks on their mapped centers while breaking up repeated silhouettes.
  const grown = places.map((place) => {
    const size = place.scale ?? 1, [x, y, z] = typeof size === "number" ? [size, size, size] : size;
    const variation = Math.sin(place.x * 13.1 + place.z * 2.7);
    return own({ ...place, scale: [x * (1 + variation * 0.09), y * (1 - variation * 0.11), z] });
  });
  HABITS.forEach(({ lobes, density, leaf, trunk, bark: wood, fork, broad }, k) => {
    const mine = grown.filter((_, i) => (i * 3 + (i >> 2)) % HABITS.length === k);
    if (!mine.length) return;
    const { leaves, far, hearts } = crown(lobes, density, leaf, autumn ? golden : k === 2 ? deep : fresh, 401 + k, broad);
    const lean = k * 0.04, top: Point = [0.05 + lean, fork, 0];
    instances(parent, merge([...hearts, limb([0, 0, 0], top, trunk, trunk * 0.7, wood),
      ...lobes.slice(1, 5).map(([x, y, z]) => limb([top[0], fork - 0.1, 0], [x * 0.85, y - 0.15, z * 0.85], trunk * 0.55, 0.05, wood)),
    ]), painted, mine).customDepthMaterial = dappled(fork + 0.15);
    instances(parent, leaves, leafy, mine, { cast: false, detail: true }).userData.far = far;
  });
}

/** Bitter-orange tree with a clipped crown hung with fruit, about 3.6 m tall. */
export function plantFruitTrees(parent: T.Object3D, leafy: T.Material, painted: T.Material, places: Place[]) {
  places = places.map((place) => own(place, 0.8));
  const rnd = random(98), solids = [
    limb([0, 0, 0], [0, 1.4, 0], 0.13, 0.09, bark), limb([0, 1.3, 0], [0.5, 2.2, 0.1], 0.08, 0.04, bark), limb([0, 1.3, 0], [-0.5, 2.2, -0.1], 0.08, 0.04, bark),
  ];
  const lobes: Lobe[] = [[0, 2.6, 0, 1.05], [0.5, 2.25, 0.25, 0.75], [-0.5, 2.25, 0.2, 0.75], [0, 2.3, -0.5, 0.75]];
  for (let i = 0; i < 44; i++) {
    const [x, y, z, r] = lobes[i % lobes.length], d = direction(rnd).multiplyScalar(r * 1.03);
    solids.push(tint(faceted(at(new T.OctahedronGeometry(0.105, 1), x + d.x, y + d.y * 0.86, z + d.z)), i % 4 ? 0xff9410 : 0xffae24));
  }
  const { leaves, far, hearts } = crown(lobes, 130, 0.27, deep, 402);
  instances(parent, merge([...solids, ...hearts]), painted, places).customDepthMaterial = dappled(1.55);
  instances(parent, leaves, leafy, places, { cast: false }).userData.far = far;
}

export function plantBushes(parent: T.Object3D, leafy: T.Material, painted: T.Material, places: Place[]) {
  places = places.map((place) => own(place, 0.8));
  const { leaves, far, hearts } = crown([[0, 0.42, 0, 0.45], [0.25, 0.3, 0.1, 0.32], [-0.25, 0.32, -0.08, 0.34]], 200, 0.21, deep, 403);
  instances(parent, merge(hearts), painted, places, { detail: true });
  instances(parent, leaves, leafy, places, { cast: false, detail: true, near: 45 }).userData.far = far;
}

/** Slender cypress, 8 m tall at scale 1, built from upswept shards around a dark spindle. */
export function plantSpires(parent: T.Object3D, leafy: T.Material, painted: T.Material, places: Place[]) {
  places = places.map((place) => own(place, 0.8));
  const rnd = random(71), height = 7.6, foot = 0.35;
  const radius = (t: number) => 0.95 * Math.pow(t + 0.03, 0.3) * Math.pow(1 - t, 0.72);
  const profile: [number, number][] = [];
  for (let i = 0; i <= 9; i++) profile.push([Math.max(0.01, radius(i / 9) * 0.86), foot + (i / 9) * height * 0.97]);
  const spindle = turned(profile, 9, (a, row) => 0.86 + 0.3 * noise(a * 2, row * 1.7, 64));
  const shards = new Facets(), greens = [0x414d20, 0x556322, 0x313e1a, 0x637128];
  for (let i = 0; i < 300; i++) {
    const t = Math.pow(rnd(), 0.9) * 0.95, a = rnd() * Math.PI * 2, out = new T.Vector3(Math.cos(a), 0, Math.sin(a));
    const length = (0.75 + rnd() * 0.55) * (1 - t * 0.35);
    const base = out.clone().multiplyScalar(radius(t) * 0.84).setY(foot + t * height);
    const along = new T.Vector3(0, 1, 0).addScaledVector(out, 0.2 - t * 0.24).normalize().multiplyScalar(length);
    const across = new T.Vector3(-out.z, 0, out.x).multiplyScalar(0.12 + rnd() * 0.07);
    shards.leaf(base, along, across, out.clone().setY(0.25), new T.Color(greens[i % 4]).multiplyScalar(0.85 + rnd() * 0.35));
  }
  instances(parent, merge([tint(faceted(spindle), 0x23481f), limb([0, 0, 0], [0, 0.6, 0], 0.14, 0.12, 0x5d4632)]), painted, places);
  instances(parent, shards.build(), leafy, places, { cast: false });
}

/** Cupped bloom of layered petals. Vertex shades multiply the colour of each instance. */
function bloom(radius: number, rings = [[0.42, 0.98, 4], [0.76, 0.8, 5], [1.05, 0.46, 6]]) {
  const petals = new Facets();
  rings.forEach(([reach, lift, count], layer) => {
    for (let i = 0; i < count; i++) {
      const a = ((i + layer * 0.5) / count) * Math.PI * 2, wide = (Math.PI / count) * 1.2;
      const p = (turn: number, r: number, y: number): Point => [Math.cos(a + turn) * r * radius, y * radius, Math.sin(a + turn) * r * radius];
      const out = new T.Vector3(Math.cos(a) * 0.5, 0.8, Math.sin(a) * 0.5), tone = new T.Color().setScalar([0.72, 0.9, 1.05][layer] + (i % 2) * 0.07);
      // Blunt petals that overlap their neighbours keep the outline round
      const base: Point = [0, -0.1 * radius, 0], [a0, a1, a2, a3] = [p(-wide, reach * 0.9, lift - 0.12), p(-wide * 0.45, reach, lift), p(wide * 0.45, reach, lift), p(wide, reach * 0.9, lift - 0.12)];
      petals.tri(base, a1, a0, tone.clone().multiplyScalar(0.94), out);
      petals.tri(base, a2, a1, tone, out);
      petals.tri(base, a3, a2, tone.clone().multiplyScalar(0.88), out);
    }
  });
  return petals.build();
}

/** Cupped rose: overlapping upright petals around a tight heart, on a short stem. */
function rose(radius: number) {
  const petals = new Facets();
  [[0.3, 0.95, 3], [0.62, 0.86, 5], [0.98, 0.6, 5]].forEach(([reach, lift, count], layer) => {
    for (let i = 0; i < count; i++) {
      const a = ((i + layer * 0.5) / count) * Math.PI * 2, wide = (Math.PI / count) * 1.25;
      const p = (turn: number, r: number, y: number): Point => [Math.cos(a + turn) * r * radius, y * radius, Math.sin(a + turn) * r * radius];
      const out = new T.Vector3(Math.cos(a) * 0.8, 0.6, Math.sin(a) * 0.8), tone = new T.Color().setScalar([0.7, 0.88, 1.05][layer] + (i % 2) * 0.08);
      const foot: Point = [0, -0.35 * radius, 0], [l, r] = [p(-wide, reach * 0.95, lift * 0.35), p(wide, reach * 0.95, lift * 0.35)];
      const [tl, tr, tip] = [p(-wide * 0.6, reach * 0.88, lift * 0.92), p(wide * 0.6, reach * 0.88, lift * 0.92), p(0, reach * 1.04, lift)];
      petals.tri(foot, r, l, tone.clone().multiplyScalar(0.8), out).tri(l, r, tr, tone, out).tri(l, tr, tl, tone, out);
      petals.tri(tl, tr, tip, tone.clone().multiplyScalar(1.1), out);
    }
  });
  return petals.build();
}

/** Rose bushes: one call for leaves, one for blooms. Kept on the detail layer. */
export function plantRoses(parent: T.Object3D, leafy: T.Material, petals: T.Material, places: Place[]) {
  const rnd = random(15), leaves = new Facets(), blooms: Place[] = [];
  for (let i = 0; i < 80; i++) {
    const out = direction(rnd);
    out.y = Math.abs(out.y);
    const base = out.clone().multiply(new T.Vector3(0.3, 0.36, 0.3)), length = 0.13 + rnd() * 0.08;
    const along = direction(rnd).addScaledVector(out, 0.8).normalize().multiplyScalar(length);
    leaves.leaf(base, along, new T.Vector3().crossVectors(along, out).normalize().multiplyScalar(length * 0.38), out,
      new T.Color(deep[i % 5]).multiplyScalar(0.8 + rnd() * 0.4));
  }
  const heart = tint(faceted(new T.IcosahedronGeometry(0.22, 1).scale(1, 1.3, 1)), 0x2f5f1e);
  instances(parent, merge([leaves.build(), heart]), leafy, places, { cast: false, detail: true, near: 30 });
  const pinks = [0xff94b8, 0xffa8c6, 0xfa7ea8, 0xffbccf];
  for (const { x, y = 0, z, scale = 1 } of places) {
    const k = scale as number;
    for (let i = 0; i < 4; i++) {
      const a = i * 2.1 + rnd(), r = (i ? 0.17 + rnd() * 0.14 : 0.04) * k;
      blooms.push({ x: x + Math.cos(a) * r, y: y + (0.62 - (r / k) * 0.75 + rnd() * 0.12) * k, z: z + Math.sin(a) * r,
        turn: rnd() * 6, scale: (0.8 + rnd() * 0.45) * k, color: pinks[Math.floor(rnd() * 4)] });
    }
  }
  const stem = blooms.map(({ color: _, ...p }) => p);
  instances(parent, limb([0, -0.3, -0.03], [0, -0.02, 0], 0.011, 0.008, 0x4c7a2a, 4), leafy, stem, { cast: false, detail: true, near: 9 });
  instances(parent, rose(0.105).rotateX(0.35), petals, blooms, { cast: false, detail: true, near: 30 });
}

/** Trailing bougainvillea: each place is a cluster about 60 cm across. */
export function plantBougainvillea(parent: T.Object3D, leafy: T.Material, petals: T.Material, places: Place[]) {
  const rnd = random(27), leaves = new Facets(), flowers: T.BufferGeometry[] = [], dots: T.BufferGeometry[] = [];
  for (let i = 0; i < 26; i++) {
    const out = direction(rnd), along = direction(rnd).addScaledVector(out, 0.6).normalize().multiplyScalar(0.17 + rnd() * 0.08);
    leaves.leaf(out.clone().multiplyScalar(0.24), along, new T.Vector3().crossVectors(along, out).normalize().multiplyScalar(0.06), out, new T.Color(fresh[i % 5]));
  }
  for (let i = 0; i < 17; i++) {
    const out = direction(rnd);
    if (out.y < -0.5) out.y *= -1;
    const head = bloom(0.075 + rnd() * 0.03, [[0.55, 0.9, 3], [1.05, 0.5, 5]]).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), out));
    flowers.push(at(head, out.x * 0.3, out.y * 0.26, out.z * 0.3));
    dots.push(tint(faceted(at(new T.OctahedronGeometry(0.085, 0).scale(1, 0.8, 1).rotateY(i), out.x * 0.31, out.y * 0.27, out.z * 0.31)), 0xf2f2f2));
  }
  instances(parent, leaves.build(), leafy, places.map(({ color: _, ...p }) => p), { cast: false, detail: true, near: 45 });
  const pinks = [0xff4fa6, 0xf2388f, 0xff6fb4, 0xe62c86];
  instances(parent, merge(flowers), petals, places.map((p) => ({ ...p, color: pinks[Math.floor(rnd() * 4)] })), { cast: false, detail: true, near: 45 }).userData.far = merge(dots);
}

/** Large framing tree whose limbs carry leaves over the pavement. Lobes are relative to its foot. */
export function plantCanopy(parent: T.Object3D, leafy: T.Material, painted: T.Material, foot: Point, lobes: Lobe[]) {
  const wood = 0x6d3f26, fork: Point = [0.05, 2.35, -0.1];
  const { leaves, hearts } = crown(lobes, 210, 0.25, fresh, 404, true);
  const place = [{ x: foot[0], y: foot[1], z: foot[2] }];
  instances(parent, merge([
    ...hearts, limb([0, 0, 0], fork, 0.21, 0.16, wood, 8),
    ...lobes.map(([x, y, z, r]) => limb(fork, [x * 0.92, y - r * 0.2, z * 0.92], 0.13, 0.04, wood)),
  ]), painted, place).customDepthMaterial = dappled(2.6);
  instances(parent, leaves, leafy, place, { cast: false, detail: true });
}

/** Tall palm of the boulevards, about 9 m: ringed trunk, a skirt of dry fronds and a fan of arching green ones. */
export function plantPalms(parent: T.Object3D, leafy: T.Material, painted: T.Material, places: Place[]) {
  places = places.map((place) => own(place, 0.8));
  const rnd = random(55), fronds = new Facets(), height = 7.2, wood: T.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) wood.push(tint(faceted(at(new T.CylinderGeometry(0.21 - i * 0.006, 0.17 - i * 0.006, height / 9, 7), 0, ((i + 0.5) * height) / 9, 0)), i % 2 ? 0x8b6a49 : 0x7a5b3d));
  wood.push(tint(faceted(at(new T.IcosahedronGeometry(0.42, 1).scale(1, 1.25, 1), 0, height, 0)), 0x5d4a2a));
  const frond = (turn: number, lift: number, length: number, paint: T.Color) => {
    const out = new T.Vector3(Math.cos(turn), 0, Math.sin(turn)), across = new T.Vector3(-out.z, 0, out.x), n = 7;
    const spine = (t: number) => out.clone().multiplyScalar(0.12 + t * length * Math.cos(lift * 0.7)).setY(height + 0.2 + Math.sin(lift) * length * t - t * t * length * 0.62);
    for (let i = 0; i < n; i++) {
      const a = spine(i / n), b = spine((i + 1) / n), t = (i + 0.5) / n, wide = 0.52 * Math.sin(Math.PI * Math.min(1, 0.18 + t * 0.86));
      // Leaflets sweep towards the tip and hang a little
      for (const s of [-1, 1]) {
        const tip = b.clone().lerp(a, -0.5).addScaledVector(across, s * wide).add(new T.Vector3(0, -wide * 0.35, 0));
        fronds.tri(a.toArray() as Point, tip.toArray() as Point, b.toArray() as Point, paint.clone().multiplyScalar(s > 0 ? 1 : 0.86), new T.Vector3(out.x * 0.3, 1, out.z * 0.3).normalize());
      }
    }
  };
  for (let i = 0; i < 26; i++) frond(i * 2.39996, 1.15 - (i / 26) * 1.25, 2.3 + rnd() * 0.5, new T.Color([0x6d9a35, 0x5a8a2c, 0x7dab42][i % 3]).multiplyScalar(0.88 + rnd() * 0.2));
  for (let i = 0; i < 9; i++) frond(i * 0.7 + 0.2, -0.75, 1.15, new T.Color(0xa98a55));
  instances(parent, merge(wood), painted, places);
  instances(parent, fronds.build(), leafy, places);
}
