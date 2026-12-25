import * as T from "three";
import type { Block } from "../city";
import { contactMaterial, contactPlane } from "./contact";
import { buildTraffic, KINDS, parkedBlocks, type VehicleKind } from "./fleet";
import { at, DETAIL_LAYER, merge } from "./kit";

/** A car at the kerb. No make appears twice, on the road or beside it. */
export type Bay = { kind: VehicleKind; paint?: number; x: number; z: number; y?: number; turn: number };
export const bayBlocks = ({ kind, x, z, turn }: Bay): Block[] => parkedBlocks(kind, x, z, turn);

const digits = (n: number) => String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[+d]), LETTERS = "بجدسصطقلمنوهی";
const COLUMNS = 4, ROWS = 8;
let sheet: T.MeshStandardMaterial | undefined;
/** Iranian plates: blue band, two digits, letter, three digits, then the code of the region. Every car has its own number; taxis wear yellow. */
function plateSheet() {
  if (sheet) return sheet;
  const canvas = document.createElement("canvas"), w = 256, h = 56;
  canvas.width = w * COLUMNS;
  canvas.height = h * ROWS;
  const c = canvas.getContext("2d")!;
  c.textAlign = "center";
  c.textBaseline = "middle";
  for (let i = 0; i < COLUMNS * ROWS; i++) {
    c.setTransform(1, 0, 0, 1, (i % COLUMNS) * w, Math.floor(i / COLUMNS) * h);
    const taxi = TAXIS.includes(i);
    c.fillStyle = taxi ? "#f2c12e" : "#f7f7f2";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#1747a6";
    c.fillRect(0, 0, 27, h);
    ["#239f40", "#ffffff", "#da0000"].forEach((color, k) => { c.fillStyle = color; c.fillRect(5, 6 + k * 4, 18, 4); });
    c.fillStyle = "#fff";
    c.font = "bold 10px Tahoma, sans-serif";
    c.fillText("ایران", 13, 42);
    c.fillStyle = c.strokeStyle = "#15171a";
    c.font = "bold 35px Tahoma, sans-serif";
    // Placed one by one, so bidirectional reordering cannot swap the groups
    const first = 12 + ((i * 37) % 87), last = 112 + ((i * 269) % 887);
    for (const [text, x] of [[digits(first), 56], [taxi ? "ت" : LETTERS[(i * 5) % LETTERS.length], 101], [digits(last), 159]] as const) c.fillText(text, x, 29);
    c.fillRect(204, 0, 3, h);
    c.font = "bold 9px Tahoma, sans-serif";
    c.fillText("ایران", 231, 11);
    c.font = "bold 25px Tahoma, sans-serif";
    c.fillText(digits([63, 73, 83, 93][i % 4]), 231, 35);
    c.lineWidth = 3;
    c.strokeRect(2, 2, w - 4, h - 4);
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return (sheet = new T.MeshStandardMaterial({ map, roughness: 0.5 }));
}
const TAXIS = [1, 13, 21];
/** Plate number `index` facing +Z, `width` meters wide. */
export function plate(index: number, width: number) {
  const geo = new T.PlaneGeometry(width, width * 0.2188), uv = geo.getAttribute("uv");
  for (let k = 0; k < uv.count; k++) uv.setXY(k, ((index % COLUMNS) + uv.getX(k)) / COLUMNS, 1 - (Math.floor(index / COLUMNS) + 1 - uv.getY(k)) / ROWS);
  return geo;
}
export const plateMaterial = plateSheet;

/** Where the plates sit: the front one, then the back one, each as height and distance from the middle. */
const HOLDERS: Partial<Record<VehicleKind, [number, number, number, number]>> = {
  taxi: [0.44, 2.075, 0.57, 2.095], pride: [0.42, 2.008, 0.62, 1.977], zamyad: [0.44, 2.348, 0.62, 2.388], bus: [0.5, 3.763, 0.5, 3.785], van: [0.44, 2.193, 0.44, 2.155],
  minibus: [0.44, 2.585, 0.44, 2.705], taxivan: [0.44, 2.185, 0.44, 2.205],
  pars: [0.42, 2.268, 0.62, 2.277], samand: [0.42, 2.288, 0.62, 2.257], renault: [0.42, 1.828, 0.62, 1.757], tondar: [0.42, 2.188, 0.62, 2.157], jian: [0.42, 1.988, 0.62, 1.937],
  p405: [0.42, 2.248, 0.62, 2.237], megane: [0.42, 1.988, 0.62, 1.977],
  benz: [0.42, 2.408, 0.62, 2.357], corolla: [0.42, 2.108, 0.62, 2.057], tiba: [0.42, 2.028, 0.62, 2.017], xantia: [0.42, 2.328, 0.62, 2.157], vanet: [0.42, 2.108, 0.62, 2.237],
};
export function platesFor(kind: VehicleKind, index: number) {
  const spot = HOLDERS[kind];
  if (!spot) return;
  const [low, front, high, back] = spot, mesh = new T.Mesh(merge([at(plate(index, 0.5), 0, low, front), at(plate(index, 0.5).rotateY(Math.PI), 0, high, -back)]), plateSheet());
  mesh.userData.near = 40;
  return mesh;
}
export function shadeUnder({ half, length }: { half: number; length: number }) {
  const shade = new T.Mesh(contactPlane, contactMaterial());
  shade.position.y = 0.012;
  shade.scale.set(half * 2 + 0.9, 1, length + 1.3);
  shade.layers.set(DETAIL_LAYER);
  return shade;
}

/** Puts the parked cars in their bays. */
export function parkBays(parent: T.Object3D, bays: Bay[], first: number) {
  bays.forEach(({ kind, paint, x, z, y = 0, turn }, i) => {
    const { root } = buildTraffic(kind, paint, true), plates = platesFor(kind, first + i);
    root.name = `Parked ${kind}`;
    root.position.set(x, y, z);
    root.rotation.y = turn;
    root.add(shadeUnder(KINDS[kind]));
    if (plates) root.add(plates);
    parent.add(root);
  });
}
