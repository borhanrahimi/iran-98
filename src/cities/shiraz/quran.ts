import * as T from "three";
import type { Block, City } from "../city";
import { archWall, at, merge, solid, worldUV } from "../../environment/kit";
import { Model } from "../../environment/model";
import * as tex from "../../environment/textures";
import { box, PLOTS, rect, ROAD as STREET } from "./east";
import type { StreetMaterials } from "./neighborhood";
import { SITES } from "./plan";
import type { XZ } from "./street";

// The Quran Gate, under which travellers leave the city: a high arch over the road between two lower ones for walkers,
// with a small room on top. The real one stands at the northern end of the city, in a gorge.
const X = PLOTS.gate, MID = (STREET.north + STREET.south) / 2, DEEP = 3.2, HALF = DEEP / 2;
/** Half the width of the road arch, the piers beside it, the walkers' arches and the outer piers. */
const ROAD = 4.1, PIER = 1.9, WALK = 2.5, OUTER = 1.5, HIGH = 9.6, LOW = 6.2;
const reach = ROAD + PIER + WALK + OUTER;
const piers: [from: number, to: number][] = [[ROAD, ROAD + PIER], [reach - OUTER, reach]];

const localBlocks: Block[] = [-1, 1].flatMap((s) => piers.map(([a, b]) => box(X - HALF, X + HALF, MID + s * a, MID + s * b)));
export const quranBlocks = SITES.quran.blocks(localBlocks);
const localMap: City["map"] = [-1, 1].flatMap((s) => piers.map(([a, b]) => ({ kind: "landmark" as const, points: rect(X - HALF, X + HALF, MID + s * a, MID + s * b) })));
export const quranMap = SITES.quran.map(localMap);
export const QURAN = { foot: SITES.quran.point([X, MID + ROAD + PIER + WALK / 2]) };

export function buildQuranGate(parent: T.Object3D, m: StreetMaterials) {
  const root = new T.Object3D(), k = new Model(), brick: T.BufferGeometry[] = [], tiled: T.BufferGeometry[] = [];
  root.name = "Quran Gate";
  // Local z runs along the road
  root.position.set(X, 0, MID);
  root.rotation.y = Math.PI / 2;
  const place = new T.Object3D();
  place.add(root);
  parent.add(SITES.quran.place(place));
  const cream = 0xf2e4c8, blue = 0x2b6f9c, turquoise = 0x3aa3ad;
  const road = { width: ROAD * 2, spring: 4.2, rise: 3.1 }, side = { width: WALK, spring: 2.6, rise: 1.3 };
  brick.push(at(archWall((ROAD + PIER) * 2, HIGH, DEEP, road), 0, 0, -HALF));
  for (const s of [-1, 1]) brick.push(at(archWall(WALK + 0.8, LOW, DEEP, side), s * (ROAD + PIER + WALK / 2), 0, -HALF), new T.BoxGeometry(OUTER, LOW, DEEP).translate(s * (reach - OUTER / 2), LOW / 2, 0));
  // Tile over the arches on both faces, turquoise lines, and a pale cornice
  for (const face of [0, Math.PI]) {
    const front = (geo: T.BufferGeometry) => at(geo, 0, 0, 0, face);
    tiled.push(worldUV(front(archWall(ROAD * 2 + 2.2, HIGH - 0.9, 0.1, { width: road.width + 0.5, spring: 4.25, rise: 3.25 }).translate(0, 0, HALF)), 1.9));
    for (const s of [-1, 1]) {
      const x = s * (ROAD + PIER + WALK / 2);
      tiled.push(worldUV(front(archWall(WALK + 1.1, LOW - 0.8, 0.09, { width: side.width + 0.3, spring: 2.65, rise: 1.4 }).translate(x, 0, HALF)), 1.9));
      k.add(front(new T.BoxGeometry(0.16, HIGH - 0.4, 0.14).translate(s * (ROAD + 1.25), (HIGH - 0.4) / 2, HALF + 0.05)), turquoise);
      k.add(front(new T.BoxGeometry(0.9, 1.7, 0.1).translate(s * (ROAD + PIER - 0.3), 7, HALF + 0.03)), blue).add(front(new T.OctahedronGeometry(0.42).scale(1, 1.5, 0.2).translate(s * (ROAD + PIER - 0.3), 7, HALF + 0.09)), 0xe9c468);
    }
    k.add(front(new T.BoxGeometry(ROAD * 2 + 3.4, 0.9, 0.12).translate(0, HIGH - 0.55, HALF + 0.06)), blue);
    // A line of gilded script, only hinted at
    for (let i = 0; i < 26; i++) k.add(front(new T.BoxGeometry(0.2 + (i % 3) * 0.06, 0.14 + (i % 4) * 0.1, 0.05).translate((i - 12.5) * 0.42, HIGH - 0.6 + ((i * 7) % 5) * 0.05, HALF + 0.14)), 0xf0d48a, 0.7);
  }
  k.box(-(ROAD + PIER) - 0.25, ROAD + PIER + 0.25, -HALF - 0.25, HALF + 0.25, HIGH, 0.34, cream);
  for (const s of [-1, 1]) {
    const a = s * (ROAD + PIER), b = s * (reach + 0.2);
    k.box(Math.min(a, b), Math.max(a, b), -HALF - 0.2, HALF + 0.2, LOW, 0.3, cream);
    // Domed lanterns at the four corners of the high part
    for (const z of [-HALF + 0.4, HALF - 0.4]) {
      for (let i = 0; i < 6; i++) { const t = (i / 6) * Math.PI * 2; k.post(s * (ROAD + PIER - 0.55) + Math.cos(t) * 0.42, z + Math.sin(t) * 0.42, HIGH + 0.34, 1.15, 0.055, 0.055, cream, 6); }
      k.post(s * (ROAD + PIER - 0.55), z, HIGH + 1.45, 0.14, 0.62, 0.62, cream, 12).dome(s * (ROAD + PIER - 0.55), z, HIGH + 1.58, 0.52, 1.3, turquoise, 12);
    }
    k.dome(s * (reach - 0.75), 0, LOW + 0.3, 0.75, 1.1, turquoise, 14);
  }
  // The room in which the book was kept
  brick.push(new T.BoxGeometry(5.4, 2.6, 2.4).translate(0, HIGH + 0.34 + 1.3, 0));
  for (const z of [-1.22, 1.22]) for (let i = -2; i <= 2; i++) k.add(at(new T.BoxGeometry(0.62, 1.6, 0.05), i * 1.02, HIGH + 1.6, z), i % 2 ? 0x2a3a44 : 0x35505c, 1.1).add(at(new T.CylinderGeometry(0.31, 0.31, 0.06, 12, 1, false).rotateX(Math.PI / 2), i * 1.02, HIGH + 2.4, z), 0xd9a441, 0.9);
  k.box(-2.95, 2.95, -1.45, 1.45, HIGH + 2.94, 0.24, cream).dome(0, 0, HIGH + 3.18, 1.15, 1.05, turquoise, 20).post(0, 0, HIGH + 4.3, 0.7, 0.04, 0.02, 0xd8a441, 6);
  solid(root, worldUV(merge(brick), 2), m.buff);
  const floral = tex.floralTexture();
  solid(root, merge(tiled), new T.MeshStandardMaterial({ map: floral, roughness: 0.4, emissive: 0xffffff, emissiveMap: floral, emissiveIntensity: 0.1 }));
  k.build(root, m.homes);
}
