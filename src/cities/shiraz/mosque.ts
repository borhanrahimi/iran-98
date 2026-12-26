import * as T from "three";
import type { Block, City } from "../city";
import { archWall, at, merge, solid, worldUV, type Clock, type Place } from "../../environment/kit";
import { plantFruitTrees, plantRoses } from "../../environment/lowpoly";
import { Model } from "../../environment/model";
import { NIGHT } from "../../environment/night";
import { buildWater } from "../../environment/water";
import { box, PLOTS, rect } from "./east";
import type { StreetMaterials } from "./neighborhood";
import { SITES } from "./plan";
import type { XZ } from "./street";

// Nasir al-Mulk, the pink mosque, after photographs: a tiled portal on the street, a court with a long pool, and a
// winter hall whose coloured panes throw their light on the carpets. Simplified and smaller than the real one.
const { west, east, north, south } = PLOTS.mosque, HALL = { east: west + 9, high: 5.4 }, TALL = 5.8;
/** The way in from the street, and the pool in the court. */
const PORTAL = { x: 66, wide: 3.2 }, POOL = { x: 66.5, z: -0.2, width: 3.2, length: 9.6 };
/** Seven glazed bays between the hall and the court. The middle one stands open. */
const BAYS = 7, BAY = 2.9, FIRST = north + 1.35, bayAt = (i: number) => FIRST + (i + 0.5) * BAY;
const COLUMNS: XZ[] = [1, 2, 4, 5].map((i) => [west + 4.6, bayAt(i)]);
const TREES: XZ[] = [[60.4, -6.6], [60.4, 6.4], [73, -6.6], [73, 6.4]];
const DOOR = bayAt(3);

const localBlocks: Block[] = [
  box(west - 0.5, west, north, south), box(west, east, north - 0.5, north + 0.6), box(east - 1.4, east, north, south),
  box(west - 0.5, PORTAL.x - PORTAL.wide / 2, south - 1.2, south), box(PORTAL.x + PORTAL.wide / 2, east, south - 1.2, south),
  box(HALL.east - 0.25, HALL.east + 0.25, north, DOOR - 1.05), box(HALL.east - 0.25, HALL.east + 0.25, DOOR + 1.05, south),
  ...COLUMNS.map(([x, z]) => ({ x, z, radius: 0.34 })), ...TREES.map(([x, z]) => ({ x, z, radius: 0.2 })),
  { ...box(POOL.x - POOL.width / 2 - 0.35, POOL.x + POOL.width / 2 + 0.35, POOL.z - POOL.length / 2 - 0.35, POOL.z + POOL.length / 2 + 0.35, 0.3), basin: { rim: 0.33, floor: -0.05 } },
];
export const mosqueBlocks = SITES.mosque.blocks(localBlocks);
const localMap: City["map"] = [
  { kind: "landmark", points: rect(west - 0.5, east, north - 0.5, south) }, { kind: "bazaar", points: rect(west, HALL.east, north + 0.6, south - 1.2) },
  { kind: "garden", points: rect(HALL.east + 0.25, east - 1.4, north + 0.6, south - 1.2) }, { kind: "garden", points: rect(PORTAL.x - PORTAL.wide / 2, PORTAL.x + PORTAL.wide / 2, south - 1.3, south + 0.1) },
  { kind: "water", points: rect(POOL.x - POOL.width / 2, POOL.x + POOL.width / 2, POOL.z - POOL.length / 2, POOL.z + POOL.length / 2) },
];
export const mosqueMap = SITES.mosque.map(localMap);
export const MOSQUE = { door: SITES.mosque.point([PORTAL.x, south - 3]), keeper: SITES.mosque.point([62.6, 8.6]) };

/** Seven-colour tiles: pink roses in blue and yellow frames, the mark of this mosque. */
function roseTiles() {
  const canvas = document.createElement("canvas"), c = canvas.getContext("2d")!, S = 512;
  canvas.width = canvas.height = S;
  c.fillStyle = "#f6e7de";
  c.fillRect(0, 0, S, S);
  const rose = (x: number, y: number, r: number) => {
    for (const [k, paint] of [[1, "#d9567f"], [0.72, "#ee8fab"], [0.42, "#f9c6d2"]] as const) {
      c.fillStyle = paint;
      for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + k; c.beginPath(); c.arc(x + Math.cos(a) * r * k * 0.55, y + Math.sin(a) * r * k * 0.55, r * k * 0.5, 0, 7); c.fill(); }
    }
  };
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const x = i * 256 + 128, y = j * 256 + 128;
    c.strokeStyle = "#2f6fae";
    c.lineWidth = 14;
    c.strokeRect(x - 120, y - 120, 240, 240);
    c.strokeStyle = "#e9b63c";
    c.lineWidth = 5;
    c.strokeRect(x - 106, y - 106, 212, 212);
    c.strokeStyle = "#4d8f62";
    c.lineWidth = 6;
    for (let a = 0; a < 4; a++) { c.beginPath(); c.arc(x, y, 74, a * 1.571 + 0.35, a * 1.571 + 1.2); c.stroke(); }
    rose(x, y, 50);
    for (const [dx, dy] of [[-74, -74], [74, -74], [-74, 74], [74, 74]]) rose(x + dx, y + dy, 24);
  }
  for (let i = 0; i <= 8; i++) { c.fillStyle = "#c9a99c55"; c.fillRect(i * 64 - 1, 0, 2, S); c.fillRect(0, i * 64 - 1, S, 2); }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 8;
  return new T.MeshStandardMaterial({ map, roughness: 0.42, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.12 });
}

const GLASS = ["#d8323a", "#f0a51e", "#2766c4", "#2f9e58", "#e9628f", "#7a3fb0", "#f3d13a"];
/** One pane of stained glass: a pointed window of small coloured diamonds in a dark lattice. */
function stainedGlass(background: string) {
  const canvas = document.createElement("canvas"), c = canvas.getContext("2d")!;
  canvas.width = 256;
  canvas.height = 512;
  c.fillStyle = background;
  c.fillRect(0, 0, 256, 512);
  for (let j = 0; j < 17; j++) for (let i = 0; i < 9; i++) {
    const x = i * 32 + (j % 2) * 16, y = j * 32;
    c.fillStyle = GLASS[(i * 3 + j * 2 + (j % 3)) % GLASS.length];
    c.beginPath();
    c.moveTo(x, y - 27); c.lineTo(x + 13, y); c.lineTo(x, y + 27); c.lineTo(x - 13, y);
    c.fill();
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

export function buildMosque(parent: T.Object3D, m: StreetMaterials, clock: Clock) {
  const root = new T.Object3D(), tiles = roseTiles(), k = new Model(), brick: T.BufferGeometry[] = [], tiled: T.BufferGeometry[] = [], stone: T.BufferGeometry[] = [];
  root.name = "Nasir al-Mulk Mosque";
  parent.add(SITES.mosque.place(root));
  const teal = 0x2b7f9a, cream = 0xf0e2cc, pink = 0xdc7f97, wood = 0x6b4128;
  const slab = (x0: number, x1: number, z0: number, z1: number, y: number, h: number) => new T.BoxGeometry(x1 - x0, h, z1 - z0).translate((x0 + x1) / 2, y + h / 2, (z0 + z1) / 2);
  /** A row of tiled blind arches along a wall, facing `turn`. */
  const arcade = (x: number, z: number, turn: number, n: number, step: number, high: number) => {
    for (let i = 0; i < n; i++) {
      const along = (i - (n - 1) / 2) * step, px = x + Math.cos(turn) * along, pz = z - Math.sin(turn) * along;
      tiled.push(at(worldUV(archWall(step - 0.16, high - 0.5, 0.18, { width: step - 1.1, spring: high * 0.5, rise: step * 0.32 }), 1.7), px, 0.35, pz, turn));
      k.add(at(new T.PlaneGeometry(step - 0.9, high - 0.9).translate(0, high / 2 + 0.1, 0.03), px, 0, pz, turn), 0x9c6b50);
      stone.push(at(worldUV(new T.BoxGeometry(step, 0.36, 0.26).translate(0, 0.18, 0.12), 2), px, 0, pz, turn));
      k.add(at(new T.BoxGeometry(step, 0.12, 0.3).translate(0, high - 0.1, 0.12), px, 0, pz, turn), teal);
    }
  };

  // Outer walls
  brick.push(slab(west - 0.5, west, north - 0.5, south, 0, TALL), slab(west, east, north - 0.5, north, 0, TALL), slab(east - 0.4, east, north, south, 0, TALL));
  for (const [a, b] of [[west - 0.5, PORTAL.x - 3.2], [PORTAL.x + 3.2, east]]) brick.push(slab(a, b, south - 0.6, south, 0, TALL));
  k.box(west - 0.6, east + 0.1, north - 0.6, north + 0.1, TALL, 0.18, cream).box(west - 0.6, west + 0.1, north, south, TALL, 0.18, cream).box(east - 0.5, east + 0.1, north, south, TALL, 0.18, cream);
  k.box(west - 0.6, PORTAL.x - 3.2, south - 0.7, south + 0.1, TALL, 0.18, cream).box(PORTAL.x + 3.2, east + 0.1, south - 0.7, south + 0.1, TALL, 0.18, cream);
  arcade((west + PORTAL.x - 3.4) / 2, south, 0, 4, 3.6, 4.6);
  arcade((east + PORTAL.x + 3.4) / 2, south, 0, 2, 3.1, 4.6);

  // The portal: a deep pointed arch full of roses, between two slender turrets
  const mouth = { width: PORTAL.wide + 1, spring: 4.2, rise: 2.2 };
  tiled.push(worldUV(at(archWall(6.6, 8.6, 1.5, mouth), PORTAL.x, 0, south - 1.3), 2.2));
  k.add(at(archWall(5.0, 7.1, 0.16, { width: PORTAL.wide + 0.7, spring: 4.1, rise: 2.0 }), PORTAL.x, 0, south + 0.2), teal);
  k.box(PORTAL.x - 3.4, PORTAL.x + 3.4, south - 1.4, south + 0.36, 8.6, 0.3, cream).box(PORTAL.x - 2.6, PORTAL.x + 2.6, south + 0.2, south + 0.42, 7.3, 0.95, 0x1f5f8a);
  // Stalactite vault over the door, before a closed field
  k.box(PORTAL.x - 2.2, PORTAL.x + 2.2, south - 1.1, south - 1.0, 4.2, 2.4, 0xd99aa6);
  for (let r = 0; r < 4; r++) for (let i = -3 + r; i <= 3 - r; i++) k.add(at(new T.ConeGeometry(0.3, 0.55, 4).rotateX(Math.PI).rotateY(Math.PI / 4), PORTAL.x + i * 0.52, 4.55 + r * 0.46, south - 0.75), (i + r) % 2 ? pink : 0xf3ddc8);
  for (const s of [-1, 1]) {
    k.post(PORTAL.x + s * 3.05, south - 0.3, 8.8, 2.3, 0.42, 0.36, teal, 10).dome(PORTAL.x + s * 3.05, south - 0.3, 11.1, 0.5, 1.5, 0x3aa0b0, 12).post(PORTAL.x + s * 3.05, south - 0.3, 11.8, 0.5, 0.03, 0.02, 0xd8a441, 6);
    // Wooden leaves folded back
    k.add(at(new T.BoxGeometry(0.1, 3.5, 1.5), PORTAL.x + s * (PORTAL.wide / 2 + 0.05), 1.75, south - 1.9), wood);
    for (let i = 0; i < 5; i++) k.add(at(new T.SphereGeometry(0.05, 6, 5), PORTAL.x + s * (PORTAL.wide / 2 - 0.02), 0.6 + i * 0.6, south - 1.9), 0xd8a441);
  }

  // Around the court: the great northern arch and tiled arcades
  const mid = (HALL.east + east) / 2;
  tiled.push(worldUV(at(archWall(7.4, 8.4, 0.9, { width: 4.4, spring: 3.7, rise: 2.4 }), mid, 0, north), 2.2));
  k.box(mid - 2.4, mid + 2.4, north, north + 0.05, 0, 6.6, 0xc58f77).box(mid - 3.9, mid + 3.9, north - 0.1, north + 1.05, 8.4, 0.3, cream);
  for (let r = 0; r < 5; r++) for (let i = -4 + r; i <= 4 - r; i++) k.add(at(new T.ConeGeometry(0.27, 0.6, 4).rotateX(Math.PI).rotateY(Math.PI / 4), mid + i * 0.48, 4.1 + r * 0.44, north + 0.34), (i + r) % 2 ? pink : 0xf7e4d6);
  for (const s of [-1, 1]) {
    k.post(mid + s * 3.4, north + 0.4, 8.7, 2.5, 0.46, 0.4, pink, 10).dome(mid + s * 3.4, north + 0.4, 11.2, 0.55, 1.5, 0x3aa0b0, 12);
    arcade(mid + s * 6.1, north, 0, 1, 4.2, TALL - 0.2);
  }
  arcade(east - 0.4, (north + south) / 2 - 0.4, -Math.PI / 2, 6, 3.4, TALL - 0.2);
  arcade((HALL.east + PORTAL.x - PORTAL.wide / 2) / 2, south - 0.6, Math.PI, 2, 3.2, TALL - 0.2);
  arcade((east + PORTAL.x + PORTAL.wide / 2) / 2 - 0.4, south - 0.6, Math.PI, 2, 3.4, TALL - 0.2);

  // Winter hall: seven pointed bays of coloured glass between twisted columns
  const lattice = { width: BAY - 0.7, spring: 2.5, rise: 1.1 }, panes: T.BufferGeometry[] = [], light: T.BufferGeometry[] = [];
  brick.push(slab(HALL.east - 0.2, HALL.east + 0.2, north, FIRST, 0, HALL.high), slab(HALL.east - 0.2, HALL.east + 0.2, bayAt(BAYS - 1) + BAY / 2, south - 0.6, 0, HALL.high));
  for (let i = 0; i < BAYS; i++) {
    const z = bayAt(i);
    tiled.push(worldUV(at(archWall(BAY, HALL.high, 0.36, lattice), HALL.east - 0.18, 0, z, Math.PI / 2), 1.7));
    if (i !== 3) {
      const pane = new T.PlaneGeometry(BAY - 0.66, 3.7).rotateY(Math.PI / 2).translate(HALL.east, 1.86, z);
      panes.push(pane);
      for (const dz of [-0.74, 0, 0.74]) k.box(HALL.east - 0.06, HALL.east + 0.06, z + dz - 0.035, z + dz + 0.035, 0, 3.6, wood);
      k.box(HALL.east - 0.07, HALL.east + 0.07, z - BAY / 2 + 0.3, z + BAY / 2 - 0.3, 0, 0.5, wood).box(HALL.east - 0.06, HALL.east + 0.06, z - BAY / 2 + 0.3, z + BAY / 2 - 0.3, 2.0, 0.08, wood);
      // The same window laid over the carpet, stretched by the low sun
      const patch = new T.PlaneGeometry(BAY - 0.7, 4.4).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2 - 0.001).translate(HALL.east - 3.0, 0.045, z);
      light.push(patch);
    }
  }
  k.box(west, HALL.east + 0.5, north, south - 0.6, HALL.high, 0.4, cream);
  k.box(west, HALL.east - 0.3, north + 0.62, south - 0.7, 0, 0.025, 0x9a2f35);
  // Carpets edge to edge, each with a border and a medallion
  for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) {
    const x = west + 2.3 + j * 4.3, z = north + 2.4 + i * 3.35, paint = [0x8f2430, 0x243f74, 0x7a2236, 0x2c5a53][(i + j) % 4];
    k.box(x - 2, x + 2, z - 1.55, z + 1.55, 0.025, 0.006, 0xe3c896).box(x - 1.85, x + 1.85, z - 1.4, z + 1.4, 0.03, 0.006, paint).add(at(new T.CylinderGeometry(0.75, 0.75, 0.006, 8), x, 0.041, z), 0xe9c98d).add(at(new T.CylinderGeometry(0.5, 0.5, 0.006, 8), x, 0.044, z), 0x2f6f73);
  }
  // Twisted stone columns carry the vault, and the far wall is all tiles
  tiled.push(worldUV(slab(west, west + 0.08, north + 0.6, south - 0.7, 1.2, 4.2), 2.2));
  stone.push(worldUV(slab(west, west + 0.12, north + 0.6, south - 0.7, 0, 1.2), 2));
  for (const [x, z] of COLUMNS) {
    const shaft = new T.CylinderGeometry(0.24, 0.27, 3.3, 10, 14), p = shaft.getAttribute("position");
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), r = Math.hypot(p.getX(i), p.getZ(i)), t = p.getY(i) * 1.5, fold = r * (1 + 0.14 * Math.sin(a * 5 + t * 5)); p.setX(i, Math.cos(a) * fold); p.setZ(i, Math.sin(a) * fold); }
    shaft.computeVertexNormals();
    k.add(at(shaft, x, 1.95, z), 0xe9d5bd).box(x - 0.36, x + 0.36, z - 0.36, z + 0.36, 0, 0.3, 0xd9c3a8);
    for (let r = 0; r < 4; r++) k.box(x - 0.3 - r * 0.16, x + 0.3 + r * 0.16, z - 0.3 - r * 0.16, z + 0.3 + r * 0.16, 3.6 + r * 0.42, 0.44, r % 2 ? pink : 0xf0dcc6);
  }
  k.box(west, HALL.east, north, south - 0.6, HALL.high - 0.06, 0.05, 0xf3d9cc, 0.35);
  for (const z of [bayAt(1), DOOR, bayAt(5)]) k.post(HALL.east - 4.4, z, 3.7, 1.7, 0.015, 0.015, 0xb08a3c, 5).add(at(new T.TorusGeometry(0.55, 0.04, 6, 16).rotateX(Math.PI / 2), HALL.east - 4.4, 3.7, z), 0xd8a441).add(at(new T.SphereGeometry(0.2, 10, 8), HALL.east - 4.4, 3.55, z), 0xfff0cc, 2.4);

  // The court: stone paving, the pool and orange trees in square beds
  stone.push(worldUV(slab(HALL.east + 0.2, east - 0.4, north, south - 0.6, -0.06, 0.075), 3), worldUV(slab(PORTAL.x - 2, PORTAL.x + 2, south - 1.4, south + 0.4, -0.06, 0.075), 3));
  const rx = POOL.width / 2 + 0.17, rz = POOL.length / 2 + 0.17;
  for (const s of [-1, 1]) {
    stone.push(worldUV(slab(POOL.x + s * rx - 0.175, POOL.x + s * rx + 0.175, POOL.z - rz - 0.175, POOL.z + rz + 0.175, 0, 0.3), 2), worldUV(slab(POOL.x - POOL.width / 2, POOL.x + POOL.width / 2, POOL.z + s * rz - 0.175, POOL.z + s * rz + 0.175, 0, 0.3), 2));
  }
  buildWater(root, clock, 0.21, [POOL]);
  for (const [x, z] of TREES) k.box(x - 0.8, x + 0.8, z - 0.8, z + 0.8, 0, 0.1, 0x7a5a3c).box(x - 0.9, x + 0.9, z - 0.9, z + 0.9, 0, 0.07, teal);
  plantFruitTrees(root, m.leafy, m.painted, TREES.map(([x, z], i): Place => ({ x, z, scale: 0.85, turn: i * 1.7 })));
  // Pots of roses along the pool
  const pots: Place[] = [-1, 1].flatMap((s) => [-3.6, -1.2, 1.2, 3.6].map((d, i) => ({ x: POOL.x + s * 2.5, y: 0.1, z: POOL.z + d, turn: i * 1.3 + s, scale: 0.62 })));
  for (const { x, z } of pots) k.post(x, z, 0, 0.4, 0.2, 0.3, 0xb8623c, 10);
  plantRoses(root, m.leafy, m.petals, pots.map((p) => ({ ...p, y: 0.18 })));

  solid(root, worldUV(merge(brick), 2), m.buff);
  solid(root, merge(tiled), tiles);
  solid(root, merge(stone), m.stone);
  k.build(root, m.homes);
  const glass = stainedGlass("#2a1c18"), window = new T.MeshStandardMaterial({ map: glass, emissive: 0xffffff, emissiveMap: glass, emissiveIntensity: 0.62, roughness: 0.25, side: T.DoubleSide });
  solid(root, merge(panes), window, false);
  // Coloured light: added to what lies there, and gone after sunset
  const beams = new T.MeshBasicMaterial({ map: stainedGlass("#000000"), transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false, fog: false });
  beams.onBeforeCompile = (shader) => {
    shader.uniforms.night = NIGHT;
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform float night;").replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb *= 1.0 - night;");
  };
  solid(root, merge(light), beams, false).receiveShadow = false;
}
