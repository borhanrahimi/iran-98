import * as T from "three";
import type { Block, City } from "../city";
import { block } from "../../environment/architecture";
import { at, merge, random, solid, tint, worldUV, type Clock, type Place } from "../../environment/kit";
import { plantLamps } from "../../environment/lamps";
import { plantBushes, plantPalms, plantRoses, plantStreetTrees } from "../../environment/lowpoly";
import { Model } from "../../environment/model";
import { buildWater, jet } from "../../environment/water";
import { box, rect } from "./east";
import type { StreetMaterials } from "./neighborhood";
import { circle, CULTURE, MALL, ROUND } from "./plan";
import { signBoard } from "./signs";
import { groundShape, type XZ } from "./street";

// The landmarks of the western neighbourhoods: the flame of Falakeh Gaz, the Persian Gulf Complex on Maaliabad Boulevard
// and the park with the open book in Farhangshahr. They are simplified; the sizes and the exact spots are invented.

/** The complex: a long glass front towards the boulevard in the west, behind a paved forecourt. */
const HALL = { west: -840, east: MALL.x1, north: MALL.z0 + 0.1, south: MALL.z1 - 0.1, high: 15 }, MID = (HALL.north + HALL.south) / 2;
export const MALL_DOOR: XZ = [-846, 92];
const BEDS: [number, number, number, number][] = [[-848.4, -845.2, 60, 76], [-848.4, -845.2, 106, 124]];
const PALMS: XZ[] = [[-846.8, 63], [-846.8, 73], [-846.8, 109], [-846.8, 121]], MALL_LAMPS: XZ[] = [[-849.4, 80], [-849.4, 103]];

/** The park: two crossing paths round a round lawn with the book on it. */
const { x0: PW, x1: PE, z0: PN, z1: PS } = CULTURE;
export const CULTURE_HEART: XZ = [-960, 202];
const BOOK: XZ = [-960, 208], LAWNS: XZ[][] = [
  rect(-980, -940, PN + 2, 199.4), rect(-980, -940, 216.6, PS - 2),
  Array.from({ length: 20 }, (_, i): XZ => [BOOK[0] + 4.2 * Math.cos((i * Math.PI) / 10), BOOK[1] + 4.2 * Math.sin((i * Math.PI) / 10)]),
];
export const cultureBenches: { x: number; z: number; turn: number }[] = [-970, -950].flatMap((x) => [{ x, z: 200.2, turn: 0 }, { x, z: 215.8, turn: Math.PI }]);
const TREES: XZ[] = [];
{
  const rnd = random(2024);
  for (const [z0, z1] of [[PN + 3.4, 198], [218, PS - 3.4]]) for (let i = 0; i < 40; i++) { const spot: XZ = [-978.5 + rnd() * 37, z0 + rnd() * (z1 - z0)]; if (TREES.every(([x, z]) => Math.hypot(x - spot[0], z - spot[1]) > 4.8)) TREES.push(spot); }
}
const PARK_LAMPS: XZ[] = [[-978, 203], [-978, 211], [-942, 203], [-942, 211]];

export const westBlocks: Block[] = [
  { x: ROUND.x, z: ROUND.z, radius: ROUND.island, top: 0.16 }, { x: ROUND.x, z: ROUND.z, radius: 4.1, top: 0.62 }, { x: ROUND.x, z: ROUND.z, radius: 1.4 },
  box(HALL.west, HALL.east, HALL.north, HALL.south), ...BEDS.map((bed) => box(...bed, 0.45)), ...PALMS.map(([x, z]) => ({ x, z, radius: 0.26 })), ...MALL_LAMPS.map(([x, z]) => ({ x, z, radius: 0.13 })),
  { x: BOOK[0], z: BOOK[1], width: 4.6, depth: 1.8, turn: 0 }, box(PE - 0.3, PE, PN, PS), box(PW + 5, PE, PS - 0.3, PS),
  ...cultureBenches.map(({ x, z }) => box(x - 0.9, x + 0.9, z - 0.28, z + 0.28, 0.46)), ...TREES.map(([x, z]) => ({ x, z, radius: 0.2 })), ...PARK_LAMPS.map(([x, z]) => ({ x, z, radius: 0.13 })),
];
export const westMap: City["map"] = [
  { kind: "park", points: circle(ROUND.island, 24) }, { kind: "water", points: circle(3.8, 20) },
  { kind: "landmark", points: rect(HALL.west, HALL.east, HALL.north, HALL.south) }, ...BEDS.map((bed) => ({ kind: "park" as const, points: rect(...bed) })),
  { kind: "garden", points: rect(PW, PE, PN, PS) }, ...LAWNS.map((points) => ({ kind: "park" as const, points })), { kind: "landmark", points: rect(BOOK[0] - 2.3, BOOK[0] + 2.3, BOOK[1] - 0.9, BOOK[1] + 0.9) },
];

/** Builds all three and returns what keeps the flame moving. */
export function buildWest(parent: T.Object3D, m: StreetMaterials, clock: Clock) {
  const rnd = random(730), lawn = m.lawn.clone();
  Object.assign(lawn, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const spray = new T.MeshLambertMaterial({ color: 0xe3f6fb, transparent: true, opacity: 0.5, depthWrite: false });
  const place = (name: string) => { const root = new T.Object3D(); root.name = name; parent.add(root); return root; };
  const curl = () => rnd() * 6;

  // Falakeh Gaz: rose beds round a basin, and a steel torch with a flame of natural gas
  const gaz = place("Falakeh Gaz"), g = new Model(), { x: gx, z: gz, island } = ROUND;
  solid(gaz, worldUV(merge([new T.CylinderGeometry(island, island, 0.16, 40).translate(gx, 0.08, gz)]), 2), m.stone, false);
  solid(gaz, groundShape(circle(island - 0.25, 40), 0.175, 3), lawn, false);
  solid(gaz, worldUV(merge([new T.CylinderGeometry(4.1, 4.2, 0.34, 36, 1, true).translate(gx, 0.33, gz), new T.TorusGeometry(3.95, 0.18, 8, 40).rotateX(Math.PI / 2).translate(gx, 0.52, gz)]), 2), m.stone);
  g.add(new T.CylinderGeometry(3.9, 3.9, 0.04, 36).translate(gx, 0.34, gz), 0x2f9fb0);
  buildWater(gaz, clock, 0.44, [{ x: gx, z: gz, width: 5.4, length: 5.4 }]);
  solid(gaz, merge(Array.from({ length: 10 }, (_, i) => jet(gx + Math.cos(i * 0.628) * 2.9, 0.42, gz + Math.sin(i * 0.628) * 2.9, 1.5))), spray, false);
  g.post(gx, gz, 0.16, 1.1, 1.35, 1.1, 0xd9cdb6, 8).post(gx, gz, 1.26, 0.18, 1.25, 1.25, 0x2f7f98, 8);
  // Three steel blades that lean together, bound by rings, and the bowl
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2, blade = new T.BoxGeometry(0.16, 8.4, 0.62).translate(0, 4.2, 0).rotateZ(0.075).translate(0.92, 1.4, 0).rotateY(a);
    g.add(blade.translate(gx, 0, gz), 0xc3cad0);
  }
  for (const [y, r] of [[3.4, 0.86], [5.6, 0.68], [7.8, 0.52]]) g.add(new T.TorusGeometry(r, 0.07, 6, 24).rotateX(Math.PI / 2).translate(gx, y, gz), 0xe0a83a);
  g.post(gx, gz, 1.4, 8.2, 0.2, 0.16, 0x8f989f).post(gx, gz, 9.6, 0.75, 0.3, 1.05, 0xd8a03a, 16).add(new T.TorusGeometry(1.05, 0.09, 6, 24).rotateX(Math.PI / 2).translate(gx, 10.35, gz), 0xf0c25a);
  g.build(gaz, m.homes);
  const flame = new T.Object3D(), tongues = ([[0x2f8cff, 0.8, 1.5], [0xff8a1f, 0.62, 2.6], [0xffe07a, 0.36, 1.9]] as const).map(([color, r, h]) => {
    const tongue = new T.Mesh(new T.ConeGeometry(r, h, 9, 4).translate(0, h / 2, 0), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.78, depthWrite: false }));
    flame.add(tongue);
    return tongue;
  });
  flame.position.set(gx, 10.3, gz);
  flame.userData.whole = true;
  gaz.add(flame);
  plantRoses(gaz, m.leafy, m.petals, Array.from({ length: 34 }, (_, i): Place => ({ x: gx + Math.cos(i * 0.1848) * 5.1, y: 0.18, z: gz + Math.sin(i * 0.1848) * 5.1, turn: curl(), scale: 0.65 + rnd() * 0.3 })));
  plantBushes(gaz, m.leafy, m.painted, Array.from({ length: 20 }, (_, i): Place => ({ x: gx + Math.cos(i * 0.314) * 6.5, y: 0.16, z: gz + Math.sin(i * 0.314) * 6.5, turn: curl(), scale: 0.55 + rnd() * 0.2 })));

  // The Persian Gulf Complex: a curved glass front between two stone towers, with the shops shining behind it
  const mall = place("Persian Gulf Complex"), k = new Model(), { west, east, north, south, high } = HALL, stone = 0xe9e1d2, dark = 0x2b3742;
  solid(mall, groundShape(rect(MALL.x0 + 3.2, west, MALL.z0, MALL.z1), 0.005, 5), m.paving, false);
  k.box(west + 1.4, east, north, south, 0, high - 1.4, stone).box(west + 1.2, east, north, south, high - 1.4, 1.4, 0xd3c7b2).box(west + 8, east - 6, north + 8, south - 8, high, 3.4, 0x9fb6bf);
  for (const [a, b] of [[north, north + 9], [south - 9, south]]) {
    k.box(west, west + 6, a, b, 0, high + 3, stone).box(west - 0.12, west + 6.1, a - 0.02, b + 0.02, high + 3, 0.5, 0xb48a4a);
    for (let y = 3; y < high + 1; y += 3) k.box(west - 0.06, west, a + 1.2, b - 1.2, y, 1.7, 0x2f8fa8, 0.35);
  }
  // The glass bows out over the entrance
  const bow = (z: number) => 1.9 * Math.cos(((z - MID) / (MID - north - 9)) * Math.PI * 0.5) ** 0.8, panes = 26, span = south - north - 18;
  for (let i = 0; i < panes; i++) {
    const z0 = north + 9 + (i / panes) * span, z1 = z0 + span / panes, x = west + 1.4 - Math.max(0, bow((z0 + z1) / 2)), door = Math.abs((z0 + z1) / 2 - MALL_DOOR[1]) < 3.6;
    for (let f = 0; f < 4; f++) {
      const y = 0.25 + f * 3.45;
      // The displays of the shops, a different one behind every pane
      k.box(x, x + 0.12, z0, z1, y, 3.2, door && !f ? 0x1c2a33 : [0x3d93ab, 0x4da3b8, 0x2f8099, 0x62b2c2][(i * 3 + f * 5) % 4], 0.4);
      if (!door || f) k.box(x - 0.03, x, z0 + 0.35, z1 - 0.35, y + 0.25, 0.9 + ((i * 7 + f * 3) % 4) * 0.28, [0xe7b04a, 0xd9604a, 0xf0e6d2, 0x6fae7a, 0xb77ab0, 0xe8895a][(i + f * 2) % 6], 0.7);
    }
    k.box(x - 0.09, x, z0 - 0.05, z0 + 0.05, 0, high - 1.2, 0xdfe5e8);
  }
  for (let f = 0; f < 5; f++) for (let i = 0; i < panes; i++) { const z0 = north + 9 + (i / panes) * span, z1 = z0 + span / panes, x = west + 1.4 - Math.max(0, bow((z0 + z1) / 2)); k.box(x - 0.16, x + 0.3, z0, z1, f * 3.45, 0.25, f === 4 ? 0xb48a4a : 0xf3efe6); }
  // Entrance: glass doors below a broad canopy on two columns
  const [dx, dz] = [west - 0.6, MALL_DOOR[1]];
  k.box(dx - 3.6, dx + 1, dz - 6, dz + 6, 3.7, 0.4, 0xb48a4a).box(dx - 3.4, dx + 1, dz - 5.8, dz + 5.8, 3.62, 0.08, 0xfff0c8, 0.9);
  for (const s of [-1, 1]) k.post(dx - 3, dz + s * 5.2, 0, 3.7, 0.22, 0.22, 0xdfe5e8);
  for (let i = 0; i < 4; i++) k.box(dx - 0.05, dx + 0.02, dz - 3.3 + i * 1.7, dz - 3.3 + i * 1.7 + 1.55, 0.05, 2.7, 0xbfe3ea, 0.6);
  k.build(mall, m.homes);
  const board = new T.Mesh(new T.PlaneGeometry(20, 3.4).rotateY(-Math.PI / 2).translate(west - 0.75, high + 1.6, MID), signBoard("مجتمع خلیج فارس", "PERSIAN GULF COMPLEX", "#0f4c5c", "#ffd98a"));
  mall.add(board);
  solid(mall, merge([block(0.3, 3.8, 20.4, west - 0.55, high - 0.3, MID)]), m.stone);
  solid(mall, worldUV(merge(BEDS.map(([x0, x1, z0, z1]) => block(x1 - x0, 0.45, z1 - z0, (x0 + x1) / 2, 0, (z0 + z1) / 2))), 2), m.stone);
  solid(mall, merge(BEDS.map(([x0, x1, z0, z1]) => groundShape(rect(x0 + 0.2, x1 - 0.2, z0 + 0.2, z1 - 0.2), 0.47, 3))), lawn, false);
  plantPalms(mall, m.leafy, m.painted, PALMS.map(([x, z]): Place => ({ x, y: 0.4, z, turn: curl(), scale: 0.9 + rnd() * 0.15 })));
  plantRoses(mall, m.leafy, m.petals, BEDS.flatMap(([x0, x1, z0, z1]) => Array.from({ length: Math.floor((z1 - z0) / 0.9) }, (_, i): Place => ({ x: i % 2 ? x0 + 0.7 : x1 - 0.7, y: 0.46, z: z0 + 0.6 + i * 0.9, turn: curl(), scale: 0.6 + rnd() * 0.3 }))));
  plantLamps(mall, m.homes, MALL_LAMPS.map(([x, z]) => ({ x, z, turn: 0 })));

  // Farhangshahr Park: the open book of the town of culture
  const park = place("Farhangshahr Park"), b = new Model(), [bx, bz] = BOOK;
  solid(park, groundShape(rect(PW + 3.2, PE, PN, PS), 0.004, 5), m.paving, false);
  solid(park, merge(LAWNS.map((points) => groundShape(points, 0.03, 3))), lawn, false);
  b.box(bx - 2.3, bx + 2.3, bz - 0.9, bz + 0.9, 0, 0.7, 0xd9cdb6).box(bx - 2.1, bx + 2.1, bz - 0.95, bz + 0.95, 0.7, 0.1, 0x2f7f98);
  for (const s of [-1, 1]) {
    // Pages curl from the spine; lines of verse run across them
    const page = (out: number, paint: number, y: number, h: number, w: number) => { const geo = new T.PlaneGeometry(w, h, 12, 1), p = geo.getAttribute("position"); for (let i = 0; i < p.count; i++) { const u = (p.getX(i) + w / 2) / w; p.setXYZ(i, s * u * w * 0.94, p.getY(i), out + 0.55 * Math.sin(u * Math.PI * 0.75) - 0.1 * u); } if (s < 0) { const index = geo.index!; for (let i = 0; i < index.count; i += 3) { const v = index.getX(i); index.setX(i, index.getX(i + 1)); index.setX(i + 1, v); } } geo.computeVertexNormals(); b.add(at(geo, bx, y + h / 2, bz), paint); };
    page(0.02, 0xfaf4e2, 0.8, 3.1, 2.3);
    for (let l = 0; l < 6; l++) page(0.035, l ? 0x4a5a6a : 0xc8452f, 3.35 - l * 0.42, 0.09, 1.5 + ((l * 5) % 3) * 0.25);
    const back = new T.BoxGeometry(2.4, 3.3, 0.14).translate(s * 1.2, 2.4, 0).rotateY(s * -0.12);
    b.add(at(back, bx, 0, bz - 0.12), 0x1f5f7a);
  }
  b.box(bx - 0.07, bx + 0.07, bz - 0.2, bz + 0.02, 0.75, 3.35, 0xe0a83a);
  for (const { x, z, turn } of cultureBenches) { const s = Math.cos(turn); b.box(x - 0.9, x + 0.9, z - 0.26, z + 0.26, 0.4, 0.07, 0x8a5a38).box(x - 0.9, x + 0.9, z - s * 0.24 - 0.03, z - s * 0.24 + 0.03, 0.55, 0.4, 0x8a5a38); for (const d of [-0.75, 0.75]) b.box(x + d - 0.04, x + d + 0.04, z - 0.24, z + 0.24, 0, 0.4, 0x2c3138); }
  b.build(park, m.homes);
  solid(park, tint(worldUV(merge([block(0.3, 2.2, PS - PN, PE - 0.15, 0, (PN + PS) / 2), block(PE - PW - 5, 2.2, 0.3, (PE + PW + 5) / 2, 0, PS - 0.15)]), 2), 0xffffff), m.brick);
  plantStreetTrees(park, m.leafy, m.painted, TREES.filter((_, i) => i % 4).map(([x, z]) => ({ x, z, turn: curl(), scale: 0.85 + rnd() * 0.35 })));
  plantStreetTrees(park, m.leafy, m.painted, TREES.filter((_, i) => i % 4 === 0).map(([x, z]) => ({ x, z, turn: curl(), scale: 0.85 + rnd() * 0.3 })), true);
  plantRoses(park, m.leafy, m.petals, Array.from({ length: 24 }, (_, i): Place => ({ x: bx + Math.cos(i * 0.2618) * 3.7, y: 0.04, z: bz + Math.sin(i * 0.2618) * 3.7, turn: curl(), scale: 0.6 + rnd() * 0.3 })));
  plantLamps(park, m.homes, PARK_LAMPS.map(([x, z]) => ({ x, z, turn: x < bx ? 0 : Math.PI })));

  let time = 0;
  return (dt: number, eye: T.Vector3) => {
    time += dt;
    flame.visible = Math.hypot(eye.x - gx, eye.z - gz) < 340;
    if (!flame.visible) return;
    tongues.forEach((tongue, i) => {
      const t = time * (7 + i * 2.3) + i * 2;
      tongue.scale.set(1 + 0.1 * Math.sin(t * 1.3), 1 + 0.16 * Math.sin(t) + 0.08 * Math.sin(t * 2.7), 1 + 0.1 * Math.cos(t * 1.1));
      tongue.rotation.set(0.09 * Math.sin(t * 0.6), t * 0.3, 0.09 * Math.cos(t * 0.5));
    });
  };
}
