// Builds public/models/characters/shiraz-player-lowpoly.glb. Run: node scripts/build-player.mjs
// Bone names and rest positions match the contract used by src/shirazModel.ts. Meters, facing +Z.
import { writeFileSync } from "node:fs";
import { Color, IcosahedronGeometry, Matrix4, Quaternion, Vector3 } from "three";

const bones = [
  ["Chest", -1, 0, 0, 0], ["Head", 0, 0, 1.497, 0],
  ["ArmR", 0, -0.203, 1.388, 0], ["ForearmR", 2, -0.034, -0.311, 0], ["ThighR", 0, -0.106, 0.9, 0], ["ShinR", 4, 0, -0.43, 0],
  ["ArmL", 0, 0.203, 1.388, 0], ["ForearmL", 6, 0.034, -0.311, 0], ["ThighL", 0, 0.106, 0.9, 0], ["ShinL", 8, 0, -0.43, 0],
  ["FootR", 5, 0, -0.38, 0], ["FootL", 9, 0, -0.38, 0],
];
const id = (name) => bones.findIndex(([n]) => n === name);
const SKIN = 0xdf9d6b, HAIR = 0x241c1a, TEE = 0x262326, DENIM = 0x506c91, SHOE = 0xf3efe8;

let seed = 71;
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const out = { position: [], normal: [], color: [], joints: [], weights: [] };

/** One flat face. `skin(p)` returns [boneA, boneB, share of B]; `vary` shifts the tone of each face. */
function tri(a, b, c, paint, skin, vary = 0.05) {
  if (skin === head) [a, b, c] = [a, b, c].map(enlarge);
  const n = b.clone().sub(a).cross(c.clone().sub(a));
  if (n.lengthSq() < 1e-14) return;
  n.normalize();
  const tone = new Color(paint).multiplyScalar(1 + (rnd() - 0.5) * 2 * vary);
  for (const p of [a, b, c]) {
    const [one, two, share] = skin(p), second = Math.round(share * 255);
    out.position.push(p.x, p.y, p.z);
    out.normal.push(n.x, n.y, n.z);
    out.color.push(...[tone.r, tone.g, tone.b].map((v) => Math.round(Math.min(1, v) * 65535)), 65535);
    out.joints.push(one, two, 0, 0);
    out.weights.push(255 - second, second, 0, 0);
  }
}
// The head is drawn at life size, then enlarged and set low on the neck for the stylised proportions
const enlarge = ({ x, y, z }) => new Vector3(x * 1.17, 1.497 + (y - 1.54) * 1.13, z * 1.15);
/** Pulls arm points in, so the arms hang close to the body once the gait swings them outward. */
const tuck = (x, y) => Math.sign(x) * (Math.abs(x) - 0.02 - Math.max(0, 1.388 - y) * 0.06);
const rigid = (name) => () => [id(name), 0, 0];
/** Blends between two bones across a joint: fully `lower` below `from`, fully `upper` above `to`. */
const blend = (lower, upper, from, to) => ({ y }) => [id(lower), id(upper), Math.min(1, Math.max(0, (y - from) / (to - from)))];

/** Faceted sleeve through rings [y, halfWidth, halfDepth, centreX, centreZ], listed bottom to top. */
function loft(rings, sides, paint, skin, { square = 2.4, rough = 0, vary = 0.05, caps = true, turn = 0.5, shape } = {}) {
  const rows = rings.map(([y, w, d, cx = 0, cz = 0]) => Array.from({ length: sides }, (_, i) => {
    const a = ((i + turn) / sides) * Math.PI * 2, bend = (v) => Math.sign(v) * Math.abs(v) ** (2 / square);
    const k = 1 + (rnd() - 0.5) * 2 * rough;
    const p = new Vector3(cx + bend(Math.cos(a)) * w * k, y + (rnd() - 0.5) * rough * 0.12, cz + bend(Math.sin(a)) * d * k);
    shape?.(p, a, y);
    return p;
  }));
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < sides; i++) {
    const n = (i + 1) % sides, [a, b, c, d] = [rows[j][i], rows[j][n], rows[j + 1][n], rows[j + 1][i]];
    if ((i + j) % 2) { tri(a, d, b, paint, skin, vary); tri(b, d, c, paint, skin, vary); }
    else { tri(a, d, c, paint, skin, vary); tri(a, c, b, paint, skin, vary); }
  }
  if (!caps) return;
  for (const [row, flip] of [[rows[0], false], [rows.at(-1), true]]) {
    const middle = row.reduce((s, p) => s.add(p), new Vector3()).divideScalar(sides);
    row.forEach((p, i) => { const q = row[(i + 1) % sides]; flip ? tri(middle, q, p, paint, skin, vary) : tri(middle, p, q, paint, skin, vary); });
  }
}

/** Solid lump: a jittered icosahedron, stretched and turned to face along `toward`. */
function lump(x, y, z, size, paint, skin, { toward, jitter = 0, vary = 0.05 } = {}) {
  const source = new IcosahedronGeometry(1, 0).getAttribute("position"), moved = new Map();
  const turn = toward ? new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), toward.clone().normalize()) : new Quaternion();
  const point = (i) => {
    const p = new Vector3().fromBufferAttribute(source, i), key = p.toArray().map((v) => v.toFixed(3)).join();
    if (!moved.has(key)) moved.set(key, p.multiplyScalar(1 + (rnd() - 0.5) * 2 * jitter).multiply(new Vector3(...size)).applyQuaternion(turn).add(new Vector3(x, y, z)));
    return moved.get(key);
  };
  for (let i = 0; i < source.count; i += 3) tri(point(i), point(i + 1), point(i + 2), paint, skin, vary);
}

// Oversized T-shirt, neck and the seat of the jeans
const chest = rigid("Chest"), head = rigid("Head");
loft([[0.835, 0.212, 0.166], [0.95, 0.204, 0.153], [1.1, 0.195, 0.141], [1.25, 0.2, 0.14], [1.36, 0.202, 0.128, 0, -0.004], [1.425, 0.155, 0.105, 0, -0.008], [1.475, 0.08, 0.078, 0, -0.004]],
  16, TEE, chest, { rough: 0.013, vary: 0.14, shape(p, a, y) {
    const loose = Math.max(0, (1.35 - y) / 0.52);
    p.z += loose * (0.023 * Math.cos(5 * a + 6 * y) + 0.009 * Math.sin(8 * a));
    p.y += loose * (0.014 * Math.sin(3 * a + 1) + 0.011 * Math.sin(a));
  } });
loft([[1.462, 0.088, 0.084, 0, -0.002], [1.492, 0.077, 0.075, 0, 0]], 10, 0x232327, chest, { square: 2 });
loft([[1.4, 0.058, 0.06], [1.585, 0.054, 0.06, 0, 0.006]], 8, SKIN, blend("Chest", "Head", 1.48, 1.57), { square: 2 });
loft([[0.79, 0.15, 0.1], [0.84, 0.176, 0.126], [0.98, 0.17, 0.12]], 12, DENIM, chest);

// Head: broad and simple, with the features cut as planes
loft([[1.548, 0.042, 0.045, 0, 0.042], [1.567, 0.069, 0.08, 0, 0.026], [1.612, 0.09, 0.104, 0, 0.012], [1.675, 0.099, 0.113, 0, 0.005], [1.735, 0.099, 0.113], [1.785, 0.084, 0.098, 0, -0.005], [1.812, 0.045, 0.055, 0, -0.01]],
  10, SKIN, head, { square: 2.3, vary: 0.025, turn: 0 });
const flat = (points, paint) => {
  const p = points.map((q) => new Vector3(...q));
  for (let i = 1; i + 1 < p.length; i++) tri(p[0], p[i], p[i + 1], paint, head, 0);
};
// Nose: bridge, two sides and base
const [top, tip, left, right] = [[0, 1.695, 0.116], [0, 1.645, 0.15], [0.02, 1.637, 0.114], [-0.02, 1.637, 0.114]];
flat([top, tip, left], 0xd08b59); flat([top, right, tip], 0xdc9966); flat([tip, right, left], 0xb87648);
for (const s of [1, -1]) {
  lump(s * 0.101, 1.665, -0.004, [0.014, 0.03, 0.02], SKIN, head);
  lump(s * 0.04, 1.688, 0.103, [0.019, 0.0115, 0.012], 0xf6f1e8, head, { vary: 0 });
  lump(s * 0.039, 1.688, 0.111, [0.009, 0.0105, 0.008], 0x2a1a12, head, { vary: 0 });
  lump(s * 0.041, 1.713, 0.107, [0.026, 0.0062, 0.01], HAIR, head, { vary: 0 });
}
lump(0, 1.604, 0.112, [0.025, 0.0058, 0.008], 0xa85f48, head, { vary: 0 });

// Hair: thick chunks over a solid cap, high on top and cropped at the nape and ears
loft([[1.635, 0.082, 0.05, 0, -0.068], [1.68, 0.103, 0.072, 0, -0.052], [1.735, 0.112, 0.102, 0, -0.022], [1.79, 0.108, 0.112, 0, -0.008], [1.835, 0.065, 0.075, 0, -0.008]], 10, HAIR, head, { rough: 0.05, vary: 0.18 });
const chunks = [];
for (let i = 0; i < 40; i++) {
  const y = 1 - (i + 0.5) / 40 * 1.28, r = Math.sqrt(1 - y * y), a = i * 2.39996;
  const d = new Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
  // Leave the face and the ears clear
  if (d.z > 0.35 && d.y < 0.4) continue;
  if (Math.abs(d.x) > 0.72 && d.y < 0.12 && d.z > -0.35) continue;
  chunks.push(d);
}
for (const d of chunks) {
  const big = d.y > 0.1 ? 1 : 0.8, reach = d.y > 0.1 ? 1.06 : 0.93;
  lump(d.x * 0.108 * reach + d.y * 0.018, 1.732 + d.y * 0.105, -0.012 + d.z * 0.112 * reach,
    [0.049 * big, 0.045 * big, 0.074 * big], HAIR, head,
    { toward: d.clone().add(new Vector3(0.75, 0.28, -0.48)), jitter: 0.14, vary: 0.28 });
}
// Taper the nape into the crown, leaving the ears exposed.
loft([[1.595, 0.062, 0.029, 0, -0.064], [1.63, 0.088, 0.05, 0, -0.061],
  [1.7, 0.105, 0.069, 0, -0.055]], 12, HAIR, head, { rough: 0.035 });

for (const [s, side] of [[-1, "R"], [1, "L"]]) {
  const arm = blend(`Forearm${side}`, `Arm${side}`, 1.04, 1.115);
  // Wide sleeve that reaches almost to the elbow; its top stays with the shirt
  const cuff = blend("Chest", `Arm${side}`, 0, 1);
  loft([[1.095, 0.086, 0.098, tuck(s * 0.27, 1.095)], [1.19, 0.084, 0.096, tuck(s * 0.258, 1.19)], [1.3, 0.08, 0.092, tuck(s * 0.236, 1.3)], [1.385, 0.07, 0.082, tuck(s * 0.205, 1.385), -0.004], [1.432, 0.042, 0.056, tuck(s * 0.165, 1.432), -0.006]],
    8, TEE, (p) => { const k = Math.min(1, Math.max(0, (1.44 - p.y) / 0.06)); return [id("Chest"), cuff(p)[1], k]; }, { rough: 0.03, vary: 0.28 });
  loft([[0.862, 0.035, 0.041, tuck(s * 0.289, 0.862), 0.004], [0.97, 0.052, 0.055, tuck(s * 0.284, 0.97)], [1.06, 0.053, 0.055, tuck(s * 0.276, 1.06)], [1.15, 0.053, 0.056, tuck(s * 0.264, 1.15)]], 7, SKIN, arm, { square: 2, vary: 0.05 });
  // Mitten hand with a separate thumb
  const hand = rigid(`Forearm${side}`);
  loft([[0.715, 0.02, 0.034, tuck(s * 0.278, 0.715), 0.012], [0.755, 0.031, 0.05, tuck(s * 0.284, 0.755), 0.012], [0.815, 0.036, 0.054, tuck(s * 0.289, 0.815), 0.008], [0.868, 0.034, 0.04, tuck(s * 0.289, 0.868), 0.004]], 7, SKIN, hand, { vary: 0.05 });
  lump(tuck(s * 0.272, 0.812), 0.812, 0.058, [0.017, 0.037, 0.018], SKIN, hand);

  // Baggy jeans that crumple over the shoe
  const knee = blend(`Shin${side}`, `Thigh${side}`, 0.415, 0.53), hip = blend(`Thigh${side}`, "Chest", 0.72, 0.9);
  // The top of each leg stays with the seat, so a long stride cannot push it through the shirt
  const leg = (p) => (p.y > 0.6 ? hip(p) : knee(p)), x = s * 0.106;
  loft([[0.075, 0.094, 0.118, x, 0.004], [0.125, 0.099, 0.122, x, 0.002], [0.165, 0.089, 0.108, x, -0.004], [0.23, 0.095, 0.112, x, -0.006], [0.35, 0.09, 0.106, x, -0.006], [0.47, 0.091, 0.109, x, 0.002], [0.6, 0.093, 0.113, x], [0.74, 0.097, 0.122, x], [0.86, 0.092, 0.122, s * 0.1], [0.94, 0.07, 0.1, s * 0.09]],
    10, DENIM, leg, { rough: 0.028, vary: 0.09, shape(p, a, y) {
      // Alternate diagonal breaks at the cuff and knee.
      if (y < 0.24 || y === 0.47) {
        p.y += 0.019 * Math.sin(a + s * 18 * y);
        p.z += 0.012 * Math.cos(2 * a + 26 * y);
      }
      if (y < 0.14) p.y += 0.024;
      if (y < 0.8) {
        p.x += (p.x - x) * 0.08;
        p.z += 0.012 * Math.sin(3 * a + y * 10);
      }
    } });
  const foot = rigid(`Foot${side}`);
  loft([[0.001, 0.063, 0.149, x, 0.042], [0.012, 0.068, 0.155, x, 0.042]], 12, 0x998779, foot, { square: 3 });
  loft([[0.012, 0.068, 0.155, x, 0.042], [0.038, 0.067, 0.153, x, 0.042]], 12, 0xeee5d8, foot, { square: 3, vary: 0.02 });
  loft([[0.038, 0.057, 0.037, x, -0.071], [0.103, 0.049, 0.03, x, -0.071]], 10, 0xdfd5c8, foot);
  for (let j = 0; j < 3; j++)
    lump(x, 0.078 + j * 0.012, 0.137 - j * 0.019, [0.045, 0.006, 0.009], 0xfffaf1, foot);
  loft([[0.034, 0.061, 0.144, x, 0.04], [0.068, 0.06, 0.134, x, 0.034], [0.1, 0.053, 0.098, x, 0.008], [0.145, 0.047, 0.062, x, -0.02]], 10, SHOE, foot, { square: 2.6, vary: 0.03 });
}

// --- GLB container -----------------------------------------------------------
const world = [];
for (const [, parent, x, y, z] of bones) world.push(new Vector3(x, y, z).add(world[parent] ?? new Vector3()));
const count = out.position.length / 3, axis = (k) => out.position.filter((_, i) => i % 3 === k);
const extent = (pick) => [0, 1, 2].map((k) => axis(k).reduce((a, b) => pick(a, b)));
const FLOAT = 5126, BYTE = 5121, SHORT = 5123;
const arrays = [
  [new Float32Array(out.position), "VEC3", FLOAT, count, { min: extent(Math.min), max: extent(Math.max) }], [new Float32Array(out.normal), "VEC3", FLOAT, count],
  [new Uint16Array(out.color), "VEC4", SHORT, count, { normalized: true }], [new Uint8Array(out.joints), "VEC4", BYTE, count],
  [new Uint8Array(out.weights), "VEC4", BYTE, count, { normalized: true }],
  [new Float32Array(world.flatMap((p) => new Matrix4().makeTranslation(-p.x, -p.y, -p.z).toArray())), "MAT4", FLOAT, bones.length],
];
const views = [], accessors = [], chunksOut = [];
let offset = 0;
arrays.forEach(([data, type, componentType, n, extra = {}], i) => {
  const bytes = Buffer.from(data.buffer);
  views.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, ...(i < 5 && { target: 34962 }) });
  accessors.push({ bufferView: i, componentType, count: n, type, ...extra });
  accessors[i].min = accessors[i].min?.map(Math.fround);
  accessors[i].max = accessors[i].max?.map(Math.fround);
  chunksOut.push(bytes);
  offset += bytes.length;
});
const nodes = bones.map(([name, , x, y, z], i) => {
  const children = bones.flatMap(([, parent], k) => (parent === i ? [k] : []));
  return { name, translation: [x, y, z], ...(children.length && { children }) };
});
nodes.push({ name: "Shiraz_player", mesh: 0, skin: 0 }, { name: "PlayerRig", children: [0, bones.length] });
const json = JSON.stringify({
  asset: { version: "2.0", generator: "IRAN 98 scripts/build-player.mjs" }, scene: 0, scenes: [{ nodes: [bones.length + 1] }], nodes,
  meshes: [{ name: "Streetwear", primitives: [{ attributes: { POSITION: 0, NORMAL: 1, COLOR_0: 2, JOINTS_0: 3, WEIGHTS_0: 4 }, material: 0 }] }],
  materials: [{ name: "Low-poly cloth", pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.86 } }],
  skins: [{ joints: bones.map((_, i) => i), inverseBindMatrices: 5, skeleton: 0 }], buffers: [{ byteLength: offset }], bufferViews: views, accessors,
});
const text = Buffer.from(json + " ".repeat((4 - (Buffer.byteLength(json) % 4)) % 4)), bin = Buffer.concat(chunksOut);
const u32 = (...v) => Buffer.from(new Uint32Array(v).buffer);
const file = new URL("../public/models/characters/shiraz-player-lowpoly.glb", import.meta.url);
writeFileSync(file, Buffer.concat([u32(0x46546c67, 2, 28 + text.length + bin.length), u32(text.length, 0x4e4f534a), text, u32(bin.length, 0x004e4942), bin]));
console.log(`${count / 3} triangles, ${28 + text.length + bin.length} bytes`);
