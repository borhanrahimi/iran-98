import * as T from "three";
import { at } from "../environment/kit";
import { LOOK } from "./look";

type Pen = CanvasRenderingContext2D;
/** Drawing on a clear sheet, for badges and lettering. */
export function decal(width: number, height: number, draw: (c: Pen) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return new T.MeshStandardMaterial({ map, transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
}

/** Rearing lion drawn for this game in a few broad strokes, about 120 units high round the origin. */
export function drawLion(c: Pen, ink: string = LOOK.ink) {
  c.strokeStyle = c.fillStyle = ink;
  c.lineCap = "round";
  c.lineJoin = "miter";
  const stroke = (width: number, ...points: [number, number][]) => {
    c.lineWidth = width;
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.stroke();
  };
  // Mane and muzzle, then the trunk
  c.beginPath();
  for (const [x, y] of [[-30, -46], [-14, -58], [2, -58], [16, -50], [24, -36], [20, -20], [26, -6], [22, 16], [10, 30], [-10, 26], [-14, 6], [-10, -14], [-28, -28], [-36, -36]]) c.lineTo(x, y);
  c.fill();
  stroke(11, [-6, -16], [-30, -12], [-44, -24]);
  stroke(11, [-4, 4], [-28, 8], [-42, -2]);
  stroke(15, [4, 22], [-16, 34], [-12, 50], [-32, 54]);
  stroke(15, [12, 22], [26, 36], [18, 54], [32, 56]);
  stroke(8, [18, 20], [40, 18], [46, 0], [36, -12], [46, -26]);
}
/** Three upright blades. */
export function drawBlades(c: Pen, ink: string = LOOK.ink) {
  c.fillStyle = ink;
  for (const [x, low, high] of [[-34, 50, -6], [0, 28, -54], [34, 50, -6]]) for (const s of [-1, 1]) {
    c.beginPath();
    for (const [u, v] of [[3, high], [3, low - 22], [27, low], [27, low - 18], [14, low - 32], [14, high + 12]]) c.lineTo(x + s * u, v);
    c.fill();
  }
}
/** Upright rhombus with an open middle. */
export function drawRhombus(c: Pen, ink: string = LOOK.ink) {
  c.strokeStyle = ink;
  c.lineWidth = 13;
  c.beginPath();
  for (const [x, y] of [[0, -48], [30, 0], [0, 48], [-30, 0]]) c.lineTo(x, y);
  c.closePath();
  c.stroke();
}

export type Lettering = { left: string; right: string; mark?: (c: Pen, ink: string) => void };
/** Lettering across the back of a car, facing -Z: the maker, its mark and the model. `width` is in meters. Dark `paint` gets pale letters. */
export function lettering({ left, right, mark }: Lettering, width: number, y: number, z: number, paint: number) {
  const { r, g, b } = new T.Color(paint), ink = 0.3 * r + 0.6 * g + 0.1 * b < 0.16 ? LOOK.paleInk : LOOK.ink;
  const scale = 915, w = Math.round(width * scale), material = decal(w, 128, (c) => {
    c.fillStyle = ink;
    c.textBaseline = "middle";
    // Long names give way to the mark in the middle
    const room = w / 2 - (mark ? 78 : 14);
    c.font = "bold 66px Arial, sans-serif";
    c.textAlign = "left";
    c.fillText(left, 6, 68, room);
    c.font = "bold 72px Arial, sans-serif";
    c.textAlign = "right";
    c.fillText(right, w - 6, 66, room);
    c.translate(w / 2, 64);
    mark?.(c, ink);
  });
  return new T.Mesh(at(new T.PlaneGeometry(width, 128 / scale).rotateY(Math.PI), 0, y, z), material);
}
