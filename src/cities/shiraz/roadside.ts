import * as T from "three";
import type { Block, City } from "../city";
import { createFacades, type PartName } from "../../environment/facade";
import { random } from "../../environment/kit";
import { lightPool } from "../../environment/night";
import { crossed, stations, ways, type Station } from "./arteries";
import { areaAt, bridgeAt, EXTENT, offSite, placed, RIVER, riverAt, rounds, soil, type Quarter } from "./geography";
import { outline, streets, useOf } from "./growth";
import type { StreetMaterials } from "./neighborhood";
import { trodden } from "./pavements";
import type { XZ } from "./street";

// What stands beside the roads of the wider city: lamps, trees, poles with wires, bins, benches, bus stops and fuel
// stations. Everything is placed once, here; the scenery, the obstacles and the map are all made from the same list.

interface Thing { part: PartName; x: number; z: number; turn: number; scale: number; color: number; /** Radius of what is solid. */ solid: number }
export const things: Thing[] = [], pools: { x: number; z: number; r: number }[] = [], wires: [XZ, XZ][] = [];
export interface Fuel { x: number; z: number; turn: number; width: number; depth: number }
export const fuel: Fuel[] = [];
const GREENS = [0x66803a, 0x55702f, 0x7b8f45, 0x4e6a33];
/** Puts something down, unless it would stand in the way of people. Tells whether it did. */
const set = (part: PartName, [x, z]: XZ, turn: number, solid: number, scale = 1, color = 0xffffff) => !(solid && trodden(x, z, solid + 0.94)) && things.push({ part, x, z, turn, scale, color, solid }) > 0;
/** Hand-made places bring their own furniture, and nothing may stand before their gates. */
const free = (x: number, z: number, room: number) => placed.every((s) => offSite(s, x, z) > room) && !bridgeAt(x, z, 2) && riverAt(x, z) > RIVER.half + RIVER.bank && useOf(x, z) !== 4 && useOf(x, z) !== 3;
const beside = ({ x, z, rx, rz }: Station, side: number): XZ => [x + rx * side, z + rz * side];
const inward = ({ rx, rz }: Station, side: number) => Math.atan2(-side * rx, -side * rz);

const rnd = random(9041);
ways.forEach((way, r) => {
  const { at, half, kind, middle } = way, town = way.paved;
  if (kind === "mountain" || kind === "rural") return;
  // Fuel stations first, on open level ground beside the larger roads
  let last = -500;
  for (const p of at) {
    if (p.run - last < 620 || fuel.length > 11) continue;
    for (const side of [-1, 1]) {
      const width = 28, depth = 18, [x, z] = beside(p, side * (half + 2.8 + depth / 2)), turn = inward(p, side), plot = { x, z, turn, width, depth };
      let low = Infinity, high = -Infinity, clear = true;
      for (let u = -14; u <= 14 && clear; u += 2) for (let v = -9; v <= 9; v += 2) {
        const px = x + Math.cos(turn) * u + Math.sin(turn) * v, pz = z - Math.sin(turn) * u + Math.cos(turn) * v, h = soil(px, pz), use = useOf(px, pz);
        low = Math.min(low, h); high = Math.max(high, h);
        if ((use !== 0 && !(use === 1 && v > 6)) || crossed(px, pz, r, 1) || placed.some((s) => offSite(s, px, pz) < 3)) { clear = false; break; }
      }
      if (!clear || high - low > 1.1 || fuel.some((f) => Math.hypot(f.x - x, f.z - z) < 380)) continue;
      fuel.push(plot);
      last = p.run;
      break;
    }
  }
  const open = (x: number, z: number) => fuel.every((f) => Math.hypot(f.x - x, f.z - z) > 19);
  const step = kind === "highway" ? 13 : 10, plane = rnd() < 0.55;
  for (let i = 3; i < at.length - 2; i++) {
    const p = at[i];
    if (i % step === 0 && !crossed(p.x, p.z, r, 6)) {
      if (middle && !bridgeAt(p.x, p.z, 1) && placed.every((s) => offSite(s, p.x, p.z) > 0)) {
        // One mast in the middle serves both directions; the wall of a highway is its foot
        set("twins", [p.x, p.z], Math.atan2(p.rx, p.rz), kind === "highway" ? 0 : 0.2);
        for (const s of [-1, 1]) { const [x, z] = beside(p, s * 2.4); pools.push({ x, z, r: 8.5 }); }
      }
      if (town && !middle) for (const s of [i % (2 * step) ? -1 : 1]) {
        const at = beside(p, s * (half + 0.62));
        if (!free(...at, 1)) continue;
        set("lamp", at, inward(p, s), 0.2);
        const [x, z] = beside(p, s * (half - 1.6));
        pools.push({ x, z, r: 8 });
      }
    }
    // Shrubs and small trees along the green strip
    if (kind === "boulevard" && i % step !== 0 && i % 2 === 0 && !crossed(p.x, p.z, r, 9) && placed.every((s) => offSite(s, p.x, p.z) > 0) && !bridgeAt(p.x, p.z, 2)) {
      if (i % 6 === 0) set(plane ? "cypress" : "tree", [p.x, p.z], rnd() * 6, 0.2, plane ? 0.6 + rnd() * 0.25 : 0.75 + rnd() * 0.2, plane ? 0x3f5a2c : GREENS[Math.floor(rnd() * 4)]);
      else set("shrub", [p.x, p.z], rnd() * 6, 0, 0.7 + rnd() * 0.3, GREENS[Math.floor(rnd() * 4)]);
    }
    for (const s of [-1, 1]) {
      if (kind === "highway") {
        // Loose rows of pine and tamarisk beyond the shoulder
        const spot = beside(p, s * (half + 5 + rnd() * 7));
        if (rnd() < 0.24 && useOf(...spot) === 0 && !crossed(...spot, r, 3) && free(...spot, 4) && open(...spot)) set(rnd() < 0.7 ? "tree" : "shrub", spot, rnd() * 6, 0.25, 0.8 + rnd() * 0.7, GREENS[Math.floor(rnd() * 4)]);
        continue;
      }
      const at = beside(p, s * (half + 0.8));
      if (i % step === 0 || crossed(...at, r, 4.5) || !free(...at, 5) || !open(...at)) continue;
      const slot = (i + (s > 0 ? 2 : 0)) % 10, turn = inward(p, s);
      if (slot % 5 === 3 && rnd() < 0.8) { if (set("tree", at, rnd() * 6, 0.22, 0.85 + rnd() * 0.35, GREENS[Math.floor(rnd() * 4)])) set("pit", at, turn, 0); }
      else if (slot === 5 && rnd() < 0.4) set("bin", at, turn, 0.4);
      else if (slot === 6 && rnd() < 0.25) set("cabinet", at, turn, 0.45);
      else if (slot === 1 && rnd() < 0.22) set("bench", at, turn, 0.6);
      else if (i % 90 === (s > 0 ? 47 : 2)) {
        // On the kerb side of a bend a long shelter could reach into the way of walkers
        const foot = beside(p, s * (half + 1.05)), at = [-1.95, -1, 0, 1, 1.95].map((u): XZ => [foot[0] + Math.cos(turn) * u - Math.sin(turn) * 0.45, foot[1] - Math.sin(turn) * u - Math.cos(turn) * 0.45]);
        if (!at.some(([x, z]) => trodden(x, z, 0.75))) set("shelter", foot, turn, 0);
      }
    }
  }
});

streets.forEach((way, i) => {
  const { line, half } = way, at = stations(line, 3), side = i % 2 ? 1 : -1;
  let before: { at: XZ; run: number } | undefined;
  for (const p of at) {
    if (before ? p.run - before.run < 27 : p.run < 9) continue;
    const spot = beside(p, side * (half + 0.45));
    if (crossed(...spot, ways.length + i, 1.2) || !free(...spot, 2)) continue;
    set("pole", spot, inward(p, side), 0.18);
    const [x, z] = beside(p, side * (half - 0.8));
    pools.push({ x, z, r: 6 });
    if (before && p.run - before.run < 48) wires.push([before.at, spot]);
    before = { at: spot, run: p.run };
    // A tree on the other side, where the street has room for one
    const over = beside(p, -side * (half + 0.55)), kind = areaAt(p.x, p.z)?.area.kind;
    if ((kind === "leafy" || kind === "modern" || rnd() < 0.2) && half > 2 && !crossed(...over, ways.length + i, 2) && free(...over, 3)) { if (set("tree", over, rnd() * 6, 0.2, 0.7 + rnd() * 0.35, GREENS[Math.floor(rnd() * 4)])) set("pit", over, inward(p, side), 0); }
  }
});

// Roundabouts: a tall tree in the middle and bushes around it. The gas flame stands on an island of its own
for (const { name, x, z, island } of rounds) {
  if (name === "Falakeh Gaz") continue;
  things.push({ part: "cypress", x, z, turn: rnd() * 6, scale: 1.1, color: 0x3f5a2c, solid: 0 });
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, r = island * (i % 3 ? 0.62 : 0.4); things.push({ part: i % 3 ? "shrub" : "cypress", x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, turn: rnd() * 6, scale: i % 3 ? 0.8 : 0.65, color: i % 3 ? GREENS[i % 4] : 0x3f5a2c, solid: 0 }); }
}

// Trees and bushes in yards and on empty plots, more of them where the city is green
const YARD: Partial<Record<Quarter, number>> = { leafy: 0.34, garden: 0.4, modern: 0.16, old: 0.12, hill: 0.12, worker: 0.1, village: 0.14 };
for (let v = EXTENT.z0 + 60; v < EXTENT.z1 - 60; v += 9) for (let u = EXTENT.x0 + 60; u < EXTENT.x1 - 60; u += 9) {
  const x = u + rnd() * 7, z = v + rnd() * 7, roll = rnd(), kind = areaAt(x, z)?.area.kind;
  if (!kind || roll > YARD[kind]! || [[0, 0], [2.4, 0], [-2.4, 0], [0, 2.4], [0, -2.4]].some(([a, b]) => useOf(x + a, z + b) !== 0) || !free(x, z, 5) || fuel.some((f) => Math.hypot(f.x - x, f.z - z) < 19)) continue;
  const small = rnd() < 0.3, tall = rnd() < 0.16;
  set(small ? "shrub" : tall ? "cypress" : "tree", [x, z], rnd() * 6, small ? 0 : 0.25, 0.75 + rnd() * 0.6, tall && !small ? 0x3f5a2c : GREENS[Math.floor(rnd() * 4)]);
}

const inYard = ({ x, z, turn }: Fuel, u: number, v: number): XZ => [x + Math.cos(turn) * u + Math.sin(turn) * v, z - Math.sin(turn) * u + Math.cos(turn) * v];
export const roadsideBlocks: Block[] = [
  ...things.flatMap(({ part, x, z, turn, solid }): Block[] => part === "shelter" ? [{ x: x - Math.sin(turn) * 0.45, z: z - Math.cos(turn) * 0.45, width: 3.9, depth: 0.5, turn }] : solid ? [{ x, z, radius: solid }] : []),
  ...fuel.flatMap((f): Block[] => {
    const put = (u: number, v: number, width: number, depth: number): Block => { const [x, z] = inYard(f, u, v); return { x, z, width, depth, turn: f.turn }; };
    return [put(-4.5, 1.5, 3, 1), put(4.5, 1.5, 3, 1), put(0, -6.6, 12, 4)];
  }),
];
export const roadsideMap: City["map"] = fuel.map((f) => ({ kind: "house" as const, points: outline({ x: inYard(f, 0, -6.6)[0], z: inYard(f, 0, -6.6)[1], width: 12, depth: 4, turn: f.turn }) }));

export function buildRoadside(parent: T.Object3D, m: StreetMaterials) {
  const root = new T.Object3D(), kit = createFacades();
  root.name = "Roadside";
  root.userData.whole = true;
  parent.add(root);
  for (const { part, x, z, turn, scale, color } of things) kit.part(part, x, soil(x, z), z, turn, [scale, scale, scale], color, [1, 0.5]);
  for (const f of fuel) {
    const { x, z, turn, width, depth } = f, y = soil(x, z), put = (part: PartName, u: number, v: number, spin = 0, scale: [number, number, number] = [1, 1, 1], up = 0) => { const [px, pz] = inYard(f, u, v); kit.part(part, px, y + up, pz, turn + spin, scale, 0xe9e0cf, [1, 0.6]); };
    put("roof", 0, 1.5);
    put("pump", -4.5, 1.5); put("pump", 4.5, 1.5);
    // The shop behind the pumps
    put("block", 0, -6.8, 0, [12, 4.6, 3.6], -1.2);
    put("slab", 0, -6.6, 0, [12.4, 0.25, 4.4], 3.3);
    for (const u of [-3.2, 0]) put("shop", u, -4.6);
    put("window", 3.2, -4.6);
    for (const u of [-5.4, 5.4]) put("block", u, -4.8, 0, [1.2, 4.5, 0.4], -1.2);
    for (const u of [-3, 3]) { const [px, pz] = inYard(f, u, 1.5); pools.push({ x: px, z: pz, r: 9 }); }
    // The yard follows the ground up to the road
    const yard = new T.PlaneGeometry(width, depth + 1.6, 14, 9).rotateX(-Math.PI / 2).translate(0, 0, 0.8), at = yard.getAttribute("position"), uv = yard.getAttribute("uv");
    for (let i = 0; i < at.count; i++) { const u = at.getX(i), v = at.getZ(i), [px, pz] = inYard(f, u, v); at.setXYZ(i, px, soil(px, pz) + 0.03, pz); uv.setXY(i, u / 5, v / 5); }
    yard.computeVertexNormals();
    const material = m.asphalt.clone();
    Object.assign(material, { onBeforeCompile: m.asphalt.onBeforeCompile, customProgramCacheKey: m.asphalt.customProgramCacheKey, polygonOffset: true, polygonOffsetFactor: -0.7, polygonOffsetUnits: -2 });
    const mesh = new T.Mesh(yard, material);
    mesh.name = "Fuel station yard";
    mesh.receiveShadow = true;
    kit.add(x, z, 300, mesh);
  }

  // Light on the ground, tilted with it, and wires between the poles, both by squares of the city
  const CELL = 128, square = (x: number, z: number) => `${Math.floor(x / CELL)}/${Math.floor(z / CELL)}`, group = <I>(list: I[], where: (item: I) => XZ) => { const map = new Map<string, I[]>(); for (const item of list) { const key = square(...where(item)), held = map.get(key); if (held) held.push(item); else map.set(key, [item]); } return map.values(); };
  const disc = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), light = lightPool(3.6), matrix = new T.Matrix4(), tilt = new T.Quaternion(), up = new T.Vector3(0, 1, 0), normal = new T.Vector3();
  for (const list of group(pools, ({ x, z }) => [x, z])) {
    const mesh = new T.InstancedMesh(disc, light, list.length);
    list.forEach(({ x, z, r }, i) => {
      normal.set(soil(x - 4, z) - soil(x + 4, z), 8, soil(x, z - 4) - soil(x, z + 4)).normalize();
      mesh.setMatrixAt(i, matrix.compose(new T.Vector3(x, soil(x, z) + 0.05, z), tilt.setFromUnitVectors(up, normal), new T.Vector3(r, 1, r)));
    });
    mesh.name = "Light of the street lamps";
    kit.add(list[0].x, list[0].z, 300, mesh);
  }
  const line = new T.LineBasicMaterial({ color: 0x23282b, transparent: true, opacity: 0.75 });
  for (const list of group(wires, ([a]) => a)) {
    const points: number[] = [];
    for (const [a, b] of list) {
      const ya = soil(...a) + 6.98, yb = soil(...b) + 6.98, on = (t: number, up: number) => [a[0] + (b[0] - a[0]) * t, ya + (yb - ya) * t - 2.8 * t * (1 - t) + up * 0.09, a[1] + (b[1] - a[1]) * t];
      for (const up of [0, 1, 2]) for (let k = 0; k < 6; k++) points.push(...on(k / 6, up), ...on((k + 1) / 6, up));
    }
    const mesh = new T.LineSegments(new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(points, 3)), line);
    mesh.name = "Wires";
    kit.add(...list[0][0], 80, mesh);
  }
  root.userData.low = true;
  return kit.build(root);
}
