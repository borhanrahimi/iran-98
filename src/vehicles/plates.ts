import * as T from "three";
import { at, merge } from "../environment/kit";
import type { VehicleKind } from "./fleet";

/** What the plates of a city look like. Every city names its own; the cars that wear them are shared. */
export interface Plates {
  /** Region codes at the right end of the plate, handed out in turn. */
  codes: number[];
}

const digits = (n: number) => String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[+d]), LETTERS = "بجدسصطقلمنوهی";
const COLUMNS = 4, ROWS = 8, W = 256, H = 56;

/** Iranian plate number `i`: blue band, two digits, letter, three digits, then the code of the region. Taxis wear yellow. */
function draw(c: CanvasRenderingContext2D, i: number, codes: number[], taxi: boolean) {
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.setTransform(1, 0, 0, 1, (i % COLUMNS) * W, Math.floor(i / COLUMNS) * H);
  c.fillStyle = taxi ? "#f2c12e" : "#f7f7f2";
  c.fillRect(0, 0, W, H);
  c.fillStyle = "#1747a6";
  c.fillRect(0, 0, 27, H);
  ["#239f40", "#ffffff", "#da0000"].forEach((color, k) => { c.fillStyle = color; c.fillRect(5, 6 + k * 4, 18, 4); });
  c.fillStyle = "#fff";
  c.font = "bold 10px Tahoma, sans-serif";
  c.fillText("ایران", 13, 42);
  c.fillStyle = c.strokeStyle = "#15171a";
  c.font = "bold 35px Tahoma, sans-serif";
  // Placed one by one, so bidirectional reordering cannot swap the groups
  const first = 12 + ((i * 37) % 87), last = 112 + ((i * 269) % 887);
  for (const [text, x] of [[digits(first), 56], [taxi ? "ت" : LETTERS[(i * 5) % LETTERS.length], 101], [digits(last), 159]] as const) c.fillText(text, x, 29);
  c.fillRect(204, 0, 3, H);
  c.font = "bold 9px Tahoma, sans-serif";
  c.fillText("ایران", 231, 11);
  c.font = "bold 25px Tahoma, sans-serif";
  c.fillText(digits(codes[i % codes.length]), 231, 35);
  c.lineWidth = 3;
  c.strokeRect(2, 2, W - 4, H - 4);
}

function createSheet({ codes }: Plates) {
  const canvas = document.createElement("canvas"), drawn = new Set<number>();
  canvas.width = W * COLUMNS;
  canvas.height = H * ROWS;
  const c = canvas.getContext("2d")!, map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return {
    /** One material for all plates of the city. */
    material: new T.MeshStandardMaterial({ map, roughness: 0.5 }),
    /** Plate number `index` facing +Z, `width` meters wide. Two cars with the same index would share a number. */
    plate(index: number, width: number, taxi = false) {
      if (index >= COLUMNS * ROWS) throw new RangeError(`Plate ${index}: the sheet in plates.ts holds ${COLUMNS * ROWS}. Add rows to it.`);
      if (!drawn.has(index)) {
        drawn.add(index);
        draw(c, index, codes, taxi);
        map.needsUpdate = true;
      }
      const geo = new T.PlaneGeometry(width, width * 0.2188), uv = geo.getAttribute("uv");
      for (let k = 0; k < uv.count; k++) uv.setXY(k, ((index % COLUMNS) + uv.getX(k)) / COLUMNS, 1 - (Math.floor(index / COLUMNS) + 1 - uv.getY(k)) / ROWS);
      return geo;
    },
  };
}
const sheets = new Map<string, ReturnType<typeof createSheet>>();
/** The plates of a region, drawn once however many cars wear them. */
export function plateSheet(region: Plates) {
  const key = region.codes.join();
  if (!sheets.has(key)) sheets.set(key, createSheet(region));
  return sheets.get(key)!;
}

/** Where the plates sit: the front one, then the back one, each as height and distance from the middle, and the width of the back one. */
const HOLDERS: Partial<Record<VehicleKind, [number, number, number, number, number?]>> = {
  taxi: [0.44, 2.075, 0.57, 2.095], pride: [0.4, 2.0, 0.405, 2.034, 0.62], zamyad: [0.44, 2.348, 0.62, 2.388], bus: [0.5, 3.763, 0.5, 3.785], van: [0.44, 2.193, 0.44, 2.155],
  minibus: [0.44, 2.585, 0.44, 2.705], taxivan: [0.44, 2.185, 0.44, 2.205],
  pars: [0.42, 2.268, 0.62, 2.277], samand: [0.42, 2.288, 0.62, 2.257], renault: [0.42, 1.828, 0.62, 1.757], tondar: [0.42, 2.188, 0.62, 2.157], jian: [0.42, 1.988, 0.62, 1.937],
  p405: [0.42, 2.248, 0.62, 2.237], megane: [0.42, 1.988, 0.62, 1.977],
  benz: [0.42, 2.408, 0.62, 2.357], corolla: [0.42, 2.108, 0.62, 2.057], tiba: [0.42, 2.028, 0.62, 2.017], xantia: [0.42, 2.328, 0.62, 2.157], vanet: [0.42, 2.108, 0.62, 2.237],
};
/** Both plates of a vehicle, or nothing for motorcycles. */
export function platesFor(kind: VehicleKind, index: number, region: Plates) {
  const spot = HOLDERS[kind];
  if (!spot) return;
  const { plate, material } = plateSheet(region), taxi = kind === "taxi" || kind === "taxivan";
  const [low, front, high, back, wide = 0.5] = spot, mesh = new T.Mesh(merge([at(plate(index, 0.5, taxi), 0, low, front), at(plate(index, wide, taxi).rotateY(Math.PI), 0, high, -back)]), material);
  mesh.userData.near = 40;
  return mesh;
}
