import * as T from "three";
import type { Block } from "../city";
import { block } from "../../environment/architecture";
import { at, instances, merge, random, solid, tint } from "../../environment/kit";
import { faceted, limb, type Point } from "../../environment/lowpoly";
import type { StreetMaterials } from "./neighborhood";
import { roadSign, type Way } from "./signs";
import { bend, STREET, streetTrees, TURN, world, type XZ } from "./street";
import { onGround, type Mark } from "../../environment/wear";

/** Everything small that stands or lies in the streets. World coordinates in meters. */
type Setting = {
  /** Rows of trees along the pavements of the side streets, the direction of the road beside them and the side it lies on. */
  rows: { trees: XZ[]; road: XZ; side: XZ; golden: (i: number) => boolean }[];
  lamps: XZ[];
  /** Corners where an orange sign points the way. */
  corners: { at: XZ; ways: Way[] }[];
  cars: XZ[];
  /** Entrances that no pole or bin may block. */
  doors: XZ[];
};
const POLE = 7.4;

/** Works out what stands where, once, for the obstacles and the scenery alike. */
export function planClutter({ rows, lamps, corners, doors }: Setting) {
  const clear = ([x, z]: XZ) => lamps.every(([a, b]) => Math.hypot(a - x, b - z) > 1.6) && doors.every(([a, b]) => Math.hypot(a - x, b - z) > 3.4);
  const lines = rows.map(({ trees, road, side }) => {
    const gaps = trees.slice(1).flatMap(([x, z], i): XZ[] => {
      const [a, b] = trees[i];
      return Math.hypot(x - a, z - b) < 12 ? [[(x + a) / 2, (z + b) / 2]] : [];
    }).filter(clear);
    return { road, poles: gaps.filter((_, i) => i % 2 === 0), bins: gaps.filter((_, i) => i % 4 === 1).map(([x, z]): XZ => [x + side[0] * 0.24, z + side[1] * 0.24]) };
  });
  const blocks: Block[] = [
    ...lines.flatMap(({ poles }) => poles.map(([x, z]) => ({ x, z, radius: 0.14 }))),
    ...lines.flatMap(({ bins, road }) => bins.map(([x, z]) => ({ x, z, width: 1.15, depth: 0.62, turn: Math.atan2(-road[1], road[0]), top: 1.12 }))),
    ...corners.map(({ at: [x, z] }) => ({ x, z, radius: 0.07 })),
  ];
  return { lines, blocks };
}

export function buildClutter(parent: T.Object3D, m: StreetMaterials, setting: Setting) {
  const { lines } = planClutter(setting), rnd = random(4071), parts: T.BufferGeometry[] = [], marks: T.BufferGeometry[] = [];
  const mark = (name: Mark, size: number, x: number, z: number, turn = rnd() * 6, y = 0.016, long = size) => marks.push(onGround(name, size, long, x, z, turn, y));

  for (const { poles, bins, road } of lines) {
    const turn = Math.atan2(-road[1], road[0]);
    poles.forEach(([x, z], i) => {
      parts.push(limb([x, 0, z], [x, POLE, z], 0.13, 0.085, 0x6f5a48, 7));
      const arm = (y: number, w: number) => parts.push(tint(at(new T.BoxGeometry(0.08, 0.1, w), x, y, z, turn), 0x5b4a3c));
      arm(POLE - 0.35, 1.3);
      arm(POLE - 1.0, 0.8);
      const across = (d: number): [number, number] => [x + Math.sin(turn) * d, z + Math.cos(turn) * d];
      for (const d of [-0.55, 0, 0.55]) { const [a, b] = across(d); parts.push(tint(faceted(at(new T.CylinderGeometry(0.03, 0.045, 0.13, 6), a, POLE - 0.24, b)), 0xe8e4da)); }
      // Litter bin strapped to the pole, facing the walkers
      if (i % 2 === 0) {
        const [a, b] = across(-0.25);
        parts.push(tint(faceted(at(new T.CylinderGeometry(0.19, 0.15, 0.46, 8), a, 0.82, b)), 0x2f8a4a), tint(at(new T.TorusGeometry(0.19, 0.02, 4, 8).rotateX(Math.PI / 2), a, 1.05, b), 0xe8e4da));
      }
      const next = poles[i + 1];
      if (!next || Math.hypot(next[0] - x, next[1] - z) > 30) return;
      const n = 7, sag = Math.hypot(next[0] - x, next[1] - z) * 0.035;
      for (const [d, y, k] of [[-0.55, POLE - 0.18, 1], [0, POLE - 0.18, 1.15], [0.55, POLE - 0.18, 0.9], [0.3, POLE - 0.95, 1.7]]) {
        const [a, b] = across(d), dx = next[0] - x, dz = next[1] - z;
        const point = (t: number): Point => [a + dx * t, y - 4 * sag * k * t * (1 - t), b + dz * t];
        for (let j = 0; j < n; j++) parts.push(limb(point(j / n), point((j + 1) / n), 0.012, 0.012, 0x2a2b2e, 3));
      }
    });
    // Wheeled municipal bin with a rounded lid
    for (const [x, z] of bins) {
      const box = (w: number, h: number, d: number, px: number, y: number, pz: number, paint: number) => tint(block(w, h, d, px, y, pz), paint), green = 0x33684c;
      const bin = [box(1.05, 0.72, 0.56, 0, 0.16, 0, green), box(1.13, 0.09, 0.62, 0, 0.86, 0, 0x274f3b), tint(faceted(at(new T.CylinderGeometry(0.3, 0.3, 1.08, 8, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 0.6, 1), 0, 0.94, 0)), green), box(0.5, 0.26, 0.02, 0, 0.42, 0.29, 0xe9e4d4)];
      for (const sx of [-1, 1]) { bin.push(box(0.07, 0.06, 0.2, sx * 0.58, 0.72, 0, 0x1f3f30)); for (const sz of [-1, 1]) bin.push(box(0.05, 0.16, 0.1, sx * 0.42, 0, sz * 0.2, 0x26282a)); }
      parts.push(...bin.map((geo) => at(geo, x, 0, z, turn)));
      mark("oil", 1.5, x, z + 0.3);
    }
  }

  // Orange signs to the sights, on yellow posts
  for (const { at: [x, z], ways } of setting.corners) {
    parts.push(limb([x, 0, z], [x, 3.7, z], 0.05, 0.045, 0xe9b92c, 8), tint(at(new T.BoxGeometry(1.86, 0.96, 0.04), x + 0.55, 3.1, z + 0.06), 0x9a9da0));
    solid(parent, at(new T.PlaneGeometry(1.8, 0.9), x + 0.55, 3.1, z + 0.085), roadSign(ways, "#e2701a"), false);
  }
  solid(parent, merge(parts), m.painted);

  // Leaves under the turning trees, cracks in the paving, covers and patches in the road
  for (const { trees, road, golden } of setting.rows) trees.forEach(([x, z], i) => {
    if (golden(i)) { mark("leaves", 2.6, x, z); mark("scatter", 3.6, x + road[0] * 1.6, z + road[1] * 1.6); }
    else if (i % 2) mark("scatter", 2.4, x, z);
    if (i % 3 === 0) mark("split", 1.8, x + road[0] * 3, z + road[1] * 3);
  });
  const street = (name: Mark, size: number, across: number, along: number, y: number, long = size, turn = 0) => {
    const [x, z] = world(across, along);
    mark(name, size, x, z, TURN + Math.atan(bend(along).slope) + turn, y, long);
  };
  streetTrees.forEach(([x, z], i) => { if (isGolden(i)) { street("leaves", 2.8, x, z, 0.012, 2.8, rnd() * 6); street("scatter", 3.4, x + 1.4, z - 1.5, -0.004, 3.4, rnd() * 6); } });
  const { westKerb, eastKerb } = STREET, wear = roadWear();
  for (let z = 38, i = 0; z > -96; z -= 11, i++) {
    street("drain", 0.95, i % 2 ? eastKerb - 0.42 : westKerb + 0.42, z, -0.004, 0.6, Math.PI / 2);
    const { name, size, across, along, turn } = wear[i];
    street(name, size, across, along, -0.004, undefined, turn);
    street("split", 1.7, i % 2 ? westKerb - 1.8 : -0.1, z - 7, 0.012, 1.7, rnd() * 6);
  }
  for (const { trees, road, side } of setting.rows) for (let i = 1; i < trees.length; i += 2) {
    const [x, z] = trees[i];
    mark((["manhole", "patch", "split"] as const)[((i - 1) / 2) % 3], [0.95, 1.6, 2.8][((i - 1) / 2) % 3], x + side[0] * 2.9 + road[0], z + side[1] * 2.9 + road[1], 0.1 * i);
    mark("drain", 0.9, x + side[0] * 1.05 + road[0] * 2, z + side[1] * 1.05 + road[1] * 2, Math.atan2(-road[1], road[0]), 0.016, 0.55);
  }
  for (const [x, z] of setting.cars) mark("oil", 1.7, x, z);
  solid(parent, merge(marks), m.wear, false).userData.near = 45;
}

/** Manholes, cracks, patches and oil along the main street, in street coordinates. Tyres feel them, see `road.ts`. */
export const roadWear = () => Array.from({ length: 13 }, (_, i) => ({
  name: (["manhole", "split", "patch", "split", "oil"] as const)[i % 5], size: [0.95, 3.2, 1.7, 2.6, 1.8][i % 5], turn: i % 5 === 0 ? 0 : 0.1 * (i % 3),
  across: i % 2 ? (STREET.medianEast + STREET.eastKerb) / 2 - 1.1 : (STREET.westKerb + STREET.medianWest) / 2 + 1.0, along: 34 - i * 11,
}));

/** Benches in and before the garden: where they stand and the way they face. People sit on them, see `people.ts`. */
export const BENCHES: { x: number; z: number; turn: number }[] = [{ x: 10.5, z: -1.2, turn: -Math.PI / 2 }, { x: 10.5, z: 1.9, turn: -Math.PI / 2 }, { x: 8.4, z: 9.35, turn: -0.35 }];
export const BENCH_TOP = 0.45;
export const benchBlocks: Block[] = BENCHES.map(({ x, z, turn }) => ({ x, z, turn, width: 1.7, depth: 0.5, top: BENCH_TOP }));
/** A spot on a bench, `aside` meters to the sitter's left. */
export const onBench = (i: number, aside: number): XZ => [BENCHES[i].x + Math.cos(BENCHES[i].turn) * aside, BENCHES[i].z - Math.sin(BENCHES[i].turn) * aside];

export function buildBenches(parent: T.Object3D, m: StreetMaterials) {
  const slat = (y: number, z: number, lean: number, paint: number) => tint(at(new T.BoxGeometry(1.7, 0.035, 0.095).rotateX(lean), 0, y, z), paint);
  const parts = [0, 1, 2, 3].map((i) => slat(BENCH_TOP - 0.018, 0.17 - i * 0.115, 0, i % 2 ? 0x8a5a35 : 0x7d4f2d));
  for (let i = 0; i < 3; i++) parts.push(slat(0.6 + i * 0.12, -0.24 - i * 0.022, Math.PI / 2 - 0.18, i % 2 ? 0x8a5a35 : 0x7d4f2d));
  for (const x of [-0.7, 0.7]) parts.push(tint(block(0.05, 0.42, 0.05, x, 0, 0.16), 0x26302c), tint(block(0.05, 0.42, 0.05, x, 0, -0.18), 0x26302c), tint(block(0.05, 0.05, 0.42, x, 0.38, 0), 0x26302c), tint(at(new T.BoxGeometry(0.05, 0.5, 0.04).rotateX(-0.18), x, 0.66, -0.27), 0x26302c));
  instances(parent, merge(parts), m.painted, BENCHES);
}

/** Faloodeh cart on the square before the garden. The vendor stands on its south side. */
export const CART = { x: 10.3, z: 12.35 };
export const cartBlocks: Block[] = [{ x: CART.x, z: CART.z, width: 1.7, depth: 0.8 }];
export function buildCart(parent: T.Object3D, m: StreetMaterials) {
  const { x, z } = CART, box = (w: number, h: number, d: number, dx: number, y: number, dz: number, paint: number) => tint(block(w, h, d, x + dx, y, z + dz), paint);
  const parts = [
    box(1.6, 0.52, 0.7, 0, 0.4, 0, 0xe9e2d0), box(1.62, 0.1, 0.72, 0, 0.46, 0, 0xc23f35), box(1.62, 0.06, 0.72, 0, 0.8, 0, 0x2f8a7c), box(1.7, 0.045, 0.8, 0, 0.92, 0, 0xd9dcdc),
    // Steel tubs: faloodeh, saffron, pistachio, mulberry
    ...[0xf6f2e8, 0xf4c13c, 0x9bbd5c, 0xb5485e].flatMap((paint, i) => { const u = x - 0.54 + i * 0.36; return [
      tint(at(new T.CylinderGeometry(0.135, 0.13, 0.13, 10), u, 1.0, z), 0xb9c1c4), tint(at(new T.SphereGeometry(0.12, 8, 5).scale(1, 0.5, 1), u, 1.06, z), paint)]; }),
    // Cones in a stack, lime bottles
    ...[0, 1, 2].map((i) => tint(at(new T.CylinderGeometry(0.035, 0.01, 0.12, 7).rotateX(Math.PI), x + 0.72, 1.0 + i * 0.05, z - 0.24), 0xc98a45)),
    ...[0, 1].map((i) => tint(at(new T.CylinderGeometry(0.025, 0.03, 0.2, 6), x - 0.72 + i * 0.08, 1.04, z - 0.25), i ? 0x7fae3c : 0xe05a3a)),
    // Two big wheels and a leg
    ...[-1, 1].flatMap((s) => [tint(at(new T.TorusGeometry(0.29, 0.03, 5, 14), x + 0.45, 0.32, z + s * 0.39), 0x2a2b30), tint(at(new T.CylinderGeometry(0.05, 0.05, 0.05, 8).rotateX(Math.PI / 2), x + 0.45, 0.32, z + s * 0.39), 0xc23f35),
      ...[0, 1, 2].map((k) => tint(at(new T.BoxGeometry(0.025, 0.56, 0.02).rotateZ((k * Math.PI) / 3), x + 0.45, 0.32, z + s * 0.39), 0xc9cdcf))]),
    box(0.06, 0.4, 0.5, -0.6, 0, 0, 0x4b4d52),
    ...[[-0.78, -0.33], [0.78, -0.33], [-0.78, 0.33], [0.78, 0.33]].map(([dx, dz]) => box(0.03, 1.12, 0.03, dx, 0.96, dz, 0xe6e2d6)),
  ];
  // Striped awning with a scalloped edge
  for (let i = 0; i < 9; i++) {
    const u = x - 0.88 + i * 0.22, paint = i % 2 ? 0xfaf5e8 : 0xc9382f;
    for (const s of [-1, 1]) parts.push(tint(at(new T.BoxGeometry(0.22, 0.02, 0.58).rotateX(s * 0.36), u, 2.18, z + s * 0.27), paint), tint(at(new T.BoxGeometry(0.2, 0.13, 0.015), u, 2.02, z + s * 0.545), paint));
  }
  solid(parent, merge(parts), m.painted);
}

/** Which trees of the main street have turned yellow. */
export const isGolden = (i: number) => i % 4 === 1;
