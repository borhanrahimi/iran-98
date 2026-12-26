import { streets, fields, outline, courts } from "./growth";
import * as T from "three";
import type { City } from "../city";
import { stations } from "./arteries";
import { areaAt, areas, beyond, CELL, EXTENT, grid, GH, GW, HALF, mains, noise, RIVER, riverAt, rounds, runway, siteAt, type Quarter } from "./geography";
import type { XZ } from "./street";

// The land seen from above, painted from `geography.ts`: once in the colours of the ground, for the terrain, and once dark
// and shaded, for the map. Both have a point for every height of the ground.

type RGB = [number, number, number];
const rgb = (hex: number): RGB => [hex >> 16, (hex >> 8) & 255, hex & 255];
/** Ground between the houses, by the kind of district. */
const TINTS: Record<Quarter, RGB> = { old: rgb(0xc49b70), modern: rgb(0xb7ada0), leafy: rgb(0xa2a573), hill: rgb(0xbd9d7c), worker: rgb(0xc0a888), village: rgb(0xb5a56f), garden: rgb(0x93a35c) };
const FIELDS = [0x8fa257, 0xa9a563, 0xc6a96c, 0x7c9150, 0xb89b69, 0x9aa85e].map(rgb), EARTH = rgb(0xc4a47a), ROCK = rgb(0xa88c6c), CREST = rgb(0xcbb18d), GULLY = rgb(0x7f6b55), SCRUB = rgb(0x9a9465), GRAVEL = rgb(0xcfc3ae), REED = rgb(0x8b9a5a);
const blend = (to: RGB, from: RGB, k: number) => { for (let c = 0; c < 3; c++) to[c] += (from[c] - to[c]) * k; };
const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v)), smooth = (v: number, a: number, b: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (i: number, k: number, s: number) => { let h = Math.imul(i, 374761393) ^ Math.imul(k, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

function paint() {
  const ground = new Uint8ClampedArray(GW * GH * 4), dark = new Uint8ClampedArray(GW * GH * 4), c: RGB = [0, 0, 0], number = new Map(areas.map((area, i) => [area, i]));
  for (let k = 0; k < GH; k++) for (let i = 0; i < GW; i++) {
    const o = k * GW + i, x = EXTENT.x0 + i * CELL, z = EXTENT.z0 + k * CELL, h = grid[o], d = beyond(x, z), river = riverAt(x, z);
    const l = grid[k * GW + Math.max(0, i - 2)], r = grid[k * GW + Math.min(GW - 1, i + 2)], u = grid[Math.max(0, k - 2) * GW + i], b = grid[Math.min(GH - 1, k + 2) * GW + i];
    const sx = (r - l) / (4 * CELL), sz = (b - u) / (4 * CELL), steep = Math.hypot(sx, sz), curl = l + r + u + b - 4 * h, grain = noise(x, z, 46, 81), fine = noise(x, z, 13, 82);
    c[0] = EARTH[0]; c[1] = EARTH[1]; c[2] = EARTH[2];
    blend(c, SCRUB, 0.35 * smooth(grain + fine * 0.4, 0.1, 0.9));
    // Mountains: pale crests, dark gullies, a breath of green where it is not too steep
    const up = smooth(d + grain * 22, -34, 40);
    if (up > 0) {
      const rock: RGB = [...ROCK];
      blend(rock, curl > 0 ? GULLY : CREST, clamp(Math.abs(curl) / 5.5) * 0.8);
      blend(rock, SCRUB, 0.42 * smooth(grain + 0.3 * fine, -0.1, 0.7) * (1 - smooth(steep, 0.35, 0.7)));
      blend(c, rock, up);
    }
    // Districts thin out towards the foot of the mountains, with a ragged edge
    const place = up < 1 ? areaAt(x, z) : undefined;
    if (place) {
      const { area, deep } = place, many = smooth(deep + 0.16 * grain + 0.07 * fine, 0.06, 0.34);
      if (area.kind === "village" || area.kind === "garden") {
        // Fields and orchards, each turned like the lanes between them
        const turn = area.turn + number.get(area)! * 1.7, w = x + noise(x, z, 70, 83) * 13, q = z + noise(x, z, 70, 84) * 13, a = Math.floor((w * Math.cos(turn) + q * Math.sin(turn)) / 38), e = Math.floor((q * Math.cos(turn) - w * Math.sin(turn)) / 26), lot = hash(a, e, 85);
        blend(c, TINTS[area.kind], 0.5 * many);
        if (lot < (area.kind === "garden" ? 0.86 : 0.62) * smooth(deep + 0.1 * grain, -0.05, 0.3) + 0.12) blend(c, FIELDS[Math.floor(hash(a, e, 86) * FIELDS.length)], 0.85);
      } else blend(c, TINTS[area.kind], 0.8 * many);
    }
    if (river < RIVER.half + RIVER.bank + 24) {
      blend(c, REED, 0.7 * smooth(river, RIVER.half + RIVER.bank + 14, RIVER.half + 6) * smooth(grain + 0.6 * fine, -0.7, 0.4));
      blend(c, GRAVEL, smooth(river, RIVER.half + 6, RIVER.half - 1));
      blend(c, REED, 0.45 * smooth(river, RIVER.half, 4) * smooth(fine, 0.1, 0.6));
    }
    // Hollows gather shade, also in the light of noon
    const tone = 1 + 0.05 * fine - clamp(curl / 26, -0.1, 0.16), sun = clamp(0.78 + 1.35 * (sx * 0.62 + sz * 0.78), 0.3, 1.75), night = 0.3 + 0.1 * (1 - up);
    ground.set([c[0] * tone, c[1] * tone, c[2] * tone, 255], o * 4);
    const grey = (c[0] + c[1] + c[2]) / 3, green = place && (place.area.kind === "garden" || place.area.kind === "village" || place.area.kind === "leafy") ? 1 : 0;
    const wash = (v: number, cool: number) => (grey * 0.55 + v * 0.45) * night * (up > 0 ? 1 + (sun - 1) * up : 1) * cool;
    if (river < RIVER.half + 1) dark.set([101, 89, 75, 255], o * 4);
    else dark.set([wash(c[0], 0.93 - 0.12 * green), wash(c[1], 0.98 + 0.05 * green), wash(c[2], 1.08 - 0.1 * green), 255], o * 4);
    // The shaded relief ends along the outer ridges beyond the playable streets.
    const margin = Math.min(i, GW - 1 - i, k, GH - 1 - k) * CELL;
    dark[o * 4 + 3] = 255 * smooth(margin, 0, 100 + 80 * grain);
  }
  const canvas = (data: Uint8ClampedArray) => { const out = document.createElement("canvas"); out.width = GW; out.height = GH; out.getContext("2d")!.putImageData(new ImageData(data as Uint8ClampedArray<ArrayBuffer>, GW, GH), 0, 0); return out; };
  return { ground: canvas(ground), dark: canvas(dark) };
}
let done: ReturnType<typeof paint> | undefined;
const sheets = () => (done ??= paint());

/** The dark picture under the map. */
export const chart: NonNullable<City["chart"]> = () => ({ image: sheets().dark, x: EXTENT.x0 - CELL / 2, z: EXTENT.z0 - CELL / 2, width: GW * CELL, depth: GH * CELL });

/** The picture on the ground, one dot for each meter, with the main roads for all the land too far away to draw them on. */
export function groundPicture() {
  const wide = EXTENT.x1 - EXTENT.x0, deep = EXTENT.z1 - EXTENT.z0, canvas = document.createElement("canvas");
  canvas.width = wide;
  canvas.height = deep;
  const c = canvas.getContext("2d")!;
  c.imageSmoothingQuality = "high";
  c.drawImage(sheets().ground, -CELL / 2, -CELL / 2, GW * CELL, GH * CELL);
  c.translate(-EXTENT.x0, -EXTENT.z0);
  c.lineCap = "round";
  c.lineJoin = "round";
  const line = (points: XZ[], width: number, paint: string) => { c.beginPath(); for (const [x, z] of points) c.lineTo(x, z); c.lineWidth = width; c.strokeStyle = paint; c.stroke(); };
  const dot = (x: number, z: number, r: number, paint: string) => { c.beginPath(); c.arc(x, z, r, 0, Math.PI * 2); c.fillStyle = paint; c.fill(); };
  c.fillStyle = "#869462";
  for (const court of courts) {
    c.beginPath();
    for (const point of court) c.lineTo(...point);
    c.fill();
  }
  for (const field of fields) {
    c.beginPath();
    for (const point of outline(field)) c.lineTo(...point);
    c.fillStyle = { wheat: "#beaa67", fallow: "#aa8664", greens: "#849354", orchard: "#788953" }[field.kind];
    c.fill();
  }
  for (const road of streets) line(road.line, road.half * 2, road.half < 2 ? "#bba98e" : "#77736d");
  c.lineCap = "butt";
  for (const strip of runway.lines) { line(strip, runway.half * 2, "#6b6964"); line(strip, 1.4, "#d8d4c8"); }
  c.lineCap = "round";
  for (const { line: way, half, kind } of mains) line(way, half * 2 + (kind === "avenue" || kind === "boulevard" ? 4.8 : 1.6), kind === "mountain" || kind === "rural" ? "#b39a77" : "#c3b8a6");
  for (const { x, z, r } of rounds) dot(x, z, r + 2.4, "#c3b8a6");
  for (const { line: way, half } of mains) line(way, half * 2, "#615e5b");
  for (const { line: way, kind } of mains) if (kind === "boulevard") line(stations(way).map(({ x, z }): XZ => [x, z]), 2, "#8a9a58");
  for (const { x, z, r, island } of rounds) { dot(x, z, r, "#615e5b"); dot(x, z, island, "#8a9a58"); }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Heights as they are drawn: a hand's breadth lower under roads and under places built by hand, which bring their own ground. */
export function drawnHeights() {
  const heights = grid.slice();
  const lower = (x: number, z: number, room: number, by: number) => {
    for (let k = Math.max(0, Math.ceil((z - room - EXTENT.z0) / CELL)); k <= Math.min(GH - 1, (z + room - EXTENT.z0) / CELL); k++) for (let i = Math.max(0, Math.ceil((x - room - EXTENT.x0) / CELL)); i <= Math.min(GW - 1, (x + room - EXTENT.x0) / CELL); i++)
      if (Math.hypot(EXTENT.x0 + i * CELL - x, EXTENT.z0 + k * CELL - z) < room) { const o = k * GW + i; heights[o] = Math.min(heights[o], grid[o] - by); }
  };
  for (const { line, half, kind } of [...mains, ...streets]) for (const [x, z] of line) lower(x, z, half + (half === HALF.avenue || kind === "boulevard" ? 6 : 3.4), 0.07);
  for (const { x, z, r } of rounds) lower(x, z, r + 6, 0.07);
  for (const strip of runway.lines) for (const { x, z } of stations(strip, 4)) lower(x, z, runway.half + 4, 0.07);
  for (let k = 0; k < GH; k++) for (let i = 0; i < GW; i++) if (siteAt(EXTENT.x0 + i * CELL, EXTENT.z0 + k * CELL)) heights[k * GW + i] = grid[k * GW + i] - 0.2;
  return heights;
}
