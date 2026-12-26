import * as T from "three";
import type { Block, City } from "../city";
import { block } from "../../environment/architecture";
import { CROSS } from "./district";
import { at, instances, merge, random, solid, tint, worldUV, type Place } from "../../environment/kit";
import { plantBoulevardLamps } from "../../environment/lamps";
import { faceted, limb, plantFruitTrees, plantPalms, plantRoses } from "../../environment/lowpoly";
import type { StreetMaterials } from "./neighborhood";
import { glowing } from "../../environment/night";
import { roadSign, type Way } from "./signs";
import { alongAt, bend, JUB, STREET, TURN, world, type XZ } from "./street";

// The main street is laid out like Zand Boulevard: two carriageways either side of a planted
// strip with bitter oranges, palms and tall two-armed lamps. Street coordinates throughout.
const { medianWest, medianEast } = STREET, MIDDLE = (medianWest + medianEast) / 2, WIDE = medianEast - medianWest;
export const KERB_TOP = 0.16;

/** Stretches of the planted strip, from south to north. It opens at every side street so cars can turn. */
export const medians: [from: number, to: number][] = [];
{
  // North of the last side street the road opens into the square before the Arg
  let from = 37;
  for (const [low, high] of CROSS) {
    medians.push([from, alongAt(MIDDLE, high) + 2.6]);
    from = alongAt(MIDDLE, low) - 2.6;
  }
}

// Lamps stand 17 m apart; trees fill the gaps between them, a palm after every orange tree
const lamps: XZ[] = [], palms: XZ[] = [], oranges: XZ[] = [];
for (const [from, to] of medians) {
  const length = from - to;
  const n = Math.max(1, Math.round((length - 3) / 17)), step = (length - 3) / n;
  for (let i = 0; i <= n; i++) lamps.push([MIDDLE, from - 1.5 - i * step]);
  for (let i = 0; i < n; i++) for (const [k, list] of [[0.24, oranges], [0.5, palms], [0.76, oranges]] as const) list.push([MIDDLE, from - 1.5 - (i + k) * step]);
}
const signs: { z: number; turn: number; ways: Way[] }[] = [
  { z: medians[1][0] - 0.7, turn: 0, ways: [{ persian: "ارگ کریم‌خان", english: "Arg of Karim Khan", arrow: "ahead" }, { persian: "حافظیه", english: "Hafezieh", arrow: "right" }] },
  { z: medians[0][1] + 0.7, turn: Math.PI, ways: [{ persian: "بازار وکیل", english: "Vakil Bazaar", arrow: "ahead" }] },
];

const at2 = (x: number, z: number, width: number, depth: number): Block => {
  const [wx, wz] = world(x, z);
  return { x: wx, z: wz, width, depth, turn: TURN + Math.atan(bend(z).slope) };
};
const pieces = medians.flatMap(([from, to]) => {
  const n = Math.ceil((from - to) / 5), length = (from - to) / n;
  return Array.from({ length: n }, (_, i) => ({ z: from - (i + 0.5) * length, length }));
});
export const boulevardBlocks: Block[] = [
  // Low enough to step onto, but the car stops at the kerb
  ...pieces.map(({ z, length }) => ({ ...at2(MIDDLE, z, WIDE, length + 0.1), top: KERB_TOP })),
  ...[...lamps, ...oranges].map(([x, z]) => ({ x: world(x, z)[0], z: world(x, z)[1], radius: 0.18 })),
  ...palms.map(([x, z]) => ({ x: world(x, z)[0], z: world(x, z)[1], radius: 0.26 })),
];
export const boulevardMap: City["map"] = medians.map(([from, to]) => {
  const zs = Array.from({ length: 9 }, (_, i) => from + ((to - from) * i) / 8);
  return { kind: "park", points: [...zs.map((z) => world(medianWest, z)), ...zs.reverse().map((z) => world(medianEast, z))] };
});

/** Planted strip, lamps with strings of bulbs, road signs, and the open water channel (jub) along the far pavement. */
export function buildBoulevard(street: T.Object3D, m: StreetMaterials) {
  const rnd = random(98071), kerbs: Place[] = [], beds: Place[] = [], stone: T.BufferGeometry[] = [], grass: T.BufferGeometry[] = [], hedge: T.BufferGeometry[] = [];
  for (const { z, length } of pieces) {
    grass.push(at(new T.PlaneGeometry(WIDE - 0.4, length + 0.02, 1, 2).rotateX(-Math.PI / 2), MIDDLE, KERB_TOP - 0.02, z));
    for (const x of [medianWest + 0.12, medianEast - 0.12]) kerbs.push({ x, z, scale: [1, 1, length / 5] });
  }
  for (const [from, to] of medians) {
    for (const z of [from - 0.12, to + 0.12]) stone.push(block(WIDE, KERB_TOP, 0.24, MIDDLE, 0, z));
    // Clipped hedge down both sides, broken around the lamps
    for (let z = from - 0.9; z > to + 0.9; z -= 1.3) {
      if (lamps.some(([, q]) => Math.abs(q - z) < 1.1)) {
        for (const s of [-1, 1]) for (const e of [-0.35, 0.35]) beds.push({ x: MIDDLE + s * 0.5, y: KERB_TOP - 0.02, z: z + e, scale: 0.85 + rnd() * 0.3, turn: rnd() * 6 });
        continue;
      }
      const h = 0.36 + rnd() * 0.05, green = [0x4f7d2a, 0x5b8b30, 0x46722a][Math.floor(rnd() * 3)];
      for (const s of [-1, 1]) hedge.push(tint(block(0.34, h, 1.32, MIDDLE + s * (WIDE / 2 - 0.5), KERB_TOP - 0.04, z - 0.2), green));
    }
  }
  instances(street, merge(Array.from({ length: 4 }, (_, i) => tint(block(0.24, KERB_TOP, 1.25, 0, 0, i * 1.25 - 1.875), i % 2 ? 0x2b2d30 : 0xf0c437))), m.painted, kerbs);
  solid(street, worldUV(merge(stone), 2), m.stone);
  solid(street, worldUV(merge(grass), 3), m.lawn, false);
  solid(street, merge(hedge), m.painted);
  plantRoses(street, m.leafy, m.petals, beds);
  plantFruitTrees(street, m.leafy, m.painted, oranges.map(([x, z]) => ({ x, y: KERB_TOP - 0.02, z, turn: rnd() * 6, scale: 0.92 + rnd() * 0.12 })));
  plantPalms(street, m.leafy, m.painted, palms.map(([x, z]) => ({ x, y: KERB_TOP - 0.02, z, turn: rnd() * 6, scale: 0.92 + rnd() * 0.24 })));
  plantBoulevardLamps(street, m.homes, lamps.map(([x, z]) => ({ x, z })));

  // Strings of coloured bulbs hang from lamp to lamp
  const strings: T.BufferGeometry[] = [], colours = [0xffe6a8, 0xff8c6a, 0x9fe0b0, 0xffd257];
  lamps.forEach(([x, z], i) => {
    const next = lamps[i + 1];
    if (!next || z - next[1] > 24) return;
    const n = 14, sag = (t: number) => 6.1 - 4 * 1.1 * t * (1 - t), point = (k: number) => [x, sag(k / n), z + ((next[1] - z) * k) / n] as [number, number, number];
    for (let k = 0; k < n; k++) {
      strings.push(glowing(limb(point(k), point(k + 1), 0.012, 0.012, 0x33363a, 3), 0));
      if (k) strings.push(glowing(tint(faceted(at(new T.OctahedronGeometry(0.075), x, sag(k / n) - 0.08, point(k)[2])), colours[k % 4]), 1.8));
    }
  });
  solid(street, merge(strings), m.homes, false);

  for (const { z, turn, ways } of signs) {
    const frame = [-0.95, 0.95].map((x) => block(0.08, 3.5, 0.08, x, KERB_TOP, 0));
    solid(street, tint(at(merge([...frame, block(2.5, 1.26, 0.05, 0, 2.38, 0.06)]), MIDDLE, 0, z, turn), 0x8d9396), m.painted);
    solid(street, at(at(new T.PlaneGeometry(2.4, 1.2), 0, 3.01, 0.095), MIDDLE, 0, z, turn), roadSign(ways), false);
  }

  // The channel carries water from the mountains past the trees; slabs bridge it at the doors
  const { westKerb, from, to } = STREET, jub: T.BufferGeometry[] = [], length = from - to, half = JUB.width / 2;
  const run = (w: number, h: number, x: number, y: number, paint: number) =>
    jub.push(tint(at(new T.BoxGeometry(w, h, length, 1, 1, Math.ceil(length / 2)), x, y, (from + to) / 2), paint));
  run(JUB.width, 0.02, JUB.x, -JUB.deep + 0.01, 0x4d9aa3);
  for (const s of [-1, 1]) run(0.07, JUB.deep + 0.01, JUB.x + s * (half + 0.035), -JUB.deep / 2 + 0.005, 0xb9b1a2);
  for (let z = from - 3; z > to; z -= 9.8) jub.push(tint(block(JUB.width + 0.3, 0.05, 1.7, JUB.x, -0.03, z), 0xd2c8b6));
  // Yellow guide tiles for blind walkers
  for (const x of [westKerb - 2.0]) jub.push(tint(at(new T.PlaneGeometry(0.34, length, 1, Math.ceil(length / 2)).rotateX(-Math.PI / 2), x, 0.007, (from + to) / 2), 0xe2b43c));
  solid(street, merge(jub), m.painted, false);
}
