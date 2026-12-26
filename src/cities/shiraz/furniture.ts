import * as T from "three";
import type { Block } from "../city";
import { block } from "../../environment/architecture";
import { at, merge, random, solid, tint, type Place } from "../../environment/kit";
import { faceted, limb, plantRoses } from "../../environment/lowpoly";
import { floodlit } from "../../environment/night";
import type { StreetMaterials } from "./neighborhood";
import { crossings, onPlanRoad, planBlocks, ROUND } from "./plan";
import { alongAt, STREET, world, type XZ } from "./street";

// Street-name plates, traffic signs, the newspaper kiosk, planters and bollards. Places are worked out once, for the obstacles and the scenery alike.

/** Every street as its plate names it. Boulevards are "بلوار", the others "خیابان". */
const NAMES: [english: string, persian: string][] = [
  ["Niayesh", "نیایش"], ["Farhangshahr", "فرهنگ‌شهر"], ["Maaliabad", "معالی‌آباد"], ["Qasrodasht", "قصردشت"], ["Derak", "دراک"], ["Afif Abad", "عفیف‌آباد"], ["Eram", "ارم"],
  ["Sattar Khan", "ستارخان"], ["Karim Khan", "کریم‌خان زند"], ["Lotf Ali Khan", "لطفعلی‌خان زند"], ["Quran Gate", "دروازه قرآن"], ["Haft Tanan", "هفت‌تنان"], ["Fazilat", "فضیلت"],
  ["Delgosha", "دلگشا"], ["Saadi", "سعدی"], ["Golestan", "گلستان"], ["Chamran", "چمران"], ["Hafez", "حافظ"], ["Azadi", "آزادی"], ["Boostan", "بوستان"], ["Zand", "زند"], ["Shariati", "شریعتی"],
  ["Ahmadi", "احمدی"], ["Dastghaib", "شهید دستغیب"], ["Modarres", "مدرس"], ["Airport", "فرودگاه"],
  // Around Hafezieh
  ["Hafezieh", "حافظیه"], ["Mosalla", "مصلی"], ["Mulla Sadra", "ملاصدرا"],
];
const WIDE = new Set(["Maaliabad", "Eram", "Chamran", "Zand", "Airport", "Hafezieh"]);
const SIGNS = ["walk", "park", "stand", "slow", "bump", "stop", "press"] as const;
type Sign = (typeof SIGNS)[number];
const SHEET = { width: 1024, height: 2048, row: 128 };

type Post = { at: XZ; names?: [alongX: string, alongZ: string]; sign?: Sign; /** The way the sign faces. */ turn?: number };
const mainX = (z: number) => world(STREET.eastKerb, alongAt(STREET.eastKerb, z))[0];
/** Around Hafezieh. */
const corePosts: Post[] = [
  { at: [27.1, -66.6], names: ["Mulla Sadra", "Mosalla"] }, { at: [27.1, -33], names: ["Hafez", "Mosalla"] },
  { at: [27.1, 21], names: ["Boostan", "Mosalla"] }, { at: [mainX(-66.6) + 0.45, -66.6], names: ["Mulla Sadra", "Hafezieh"] },
  { at: [20.45, -29.7], sign: "walk", turn: 0 }, { at: [27.15, -22], sign: "bump", turn: 0 }, { at: [20.45, 1.4], sign: "stand", turn: 0 }, { at: [27.15, -50.6], sign: "park", turn: 0 },
];
const obstacles = planBlocks.filter(({ x, z }) => Number.isFinite(x + z));
const roomy = (x: number, z: number, room: number) => !onPlanRoad(x, z) && obstacles.every((b) => {
  const cos = Math.cos(b.turn ?? 0), sin = Math.sin(b.turn ?? 0), dx = x - b.x, dz = z - b.z, r = b.radius;
  if (r !== undefined) return Math.hypot(dx, dz) > r + room;
  return Math.abs(dx * cos - dz * sin) > (b.width ?? 0) / 2 + room || Math.abs(dx * sin + dz * cos) > (b.depth ?? 0) / 2 + room;
});
/** At every crossing of the wider city: the names on one corner, a traffic sign on another. */
const cityPosts: Post[] = crossings.flatMap(({ down, across }, i): Post[] => {
  if ((down.at === ROUND.x && across.at === ROUND.z) || (Math.abs(down.at - 23.8) < 1 && across.at > -90)) return [];
  const corners = [[1, 1], [-1, -1], [1, -1], [-1, 1]].map(([sx, sz]): XZ => [down.at + sx * (down.half + 0.6), across.at + sz * (across.half + 0.6)]).filter(([x, z]) => roomy(x, z, 0.5));
  const posts: Post[] = [];
  if (corners[0]) posts.push({ at: corners[0], names: [across.name, down.name] });
  if (corners[1]) posts.push({ at: corners[1], sign: (["walk", "slow", "stand", "park", "stop"] as const)[i % 5], turn: i % 2 ? 0 : Math.PI / 2 });
  return posts;
});

/** The newspaper stand at the corner of the square, open to the south. */
const KIOSK = { x: 17.4, z: 10, turn: 0 };
/** Low posts that keep cars off the square, open where people cross. */
const bollards: XZ[] = Array.from({ length: 7 }, (_, i): XZ => [5.6 + i * 1.6, 13.95]);
/** Planters of roses between the trees of the side street. */
const planters: Place[] = [{ x: 27.3, z: -19.2 }, { x: 20.35, z: -24.3 }];

const post = ({ at: [x, z] }: Post): Block => ({ x, z, radius: 0.06 });
export const coreFurniture: Block[] = [
  ...corePosts.map(post), ...bollards.map(([x, z]) => ({ x, z, radius: 0.09, top: 0.8 })),
  { x: KIOSK.x, z: KIOSK.z, width: 2.3, depth: 1.5, turn: 0 }, ...planters.map(({ x, z }) => ({ x, z, width: 0.46, depth: 1.5, turn: 0, top: 0.5 })),
];
export const cityFurniture: Block[] = cityPosts.map(post);

let plates: T.Material | undefined;
/** All plates and signs in one picture, so they draw together. */
function sheet() {
  if (plates) return plates;
  const canvas = document.createElement("canvas"), { width, height, row } = SHEET;
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext("2d")!;
  c.textAlign = "center";
  c.textBaseline = "middle";
  NAMES.forEach(([english, persian], i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * row;
    c.fillStyle = "#f4f6f8";
    c.fillRect(x, y, 512, row);
    c.fillStyle = "#114a96";
    c.fillRect(x + 6, y + 6, 500, row - 12);
    c.strokeStyle = "#f4f6f8";
    c.lineWidth = 3;
    c.strokeRect(x + 13, y + 13, 486, row - 26);
    c.fillStyle = "#ffffff";
    c.direction = "rtl";
    c.font = "bold 58px 'Noto Naskh Arabic', 'Sakkal Majalla', Tahoma, serif";
    c.fillText(`${WIDE.has(english) ? "بلوار" : "خیابان"} ${persian}`, x + 256, y + 50, 460);
    c.direction = "ltr";
    c.font = "600 25px 'Segoe UI', Tahoma, sans-serif";
    c.fillText(`${english} ${WIDE.has(english) ? "Blvd." : "St."}`, x + 256, y + 98, 460);
  });
  SIGNS.forEach((sign, i) => {
    c.save();
    c.translate(i * 128 + 64, 15 * row + 64);
    const disc = (r: number, paint: string) => { c.fillStyle = paint; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); };
    const shape = (points: number[][], paint: string) => { c.fillStyle = paint; c.beginPath(); for (const [x, y] of points) c.lineTo(x, y); c.closePath(); c.fill(); };
    c.direction = "ltr";
    if (sign === "walk") {
      c.fillStyle = "#1553a5"; c.fillRect(-62, -62, 124, 124);
      shape([[0, -52], [52, 46], [-52, 46]], "#ffffff");
      // Somebody walking
      c.translate(0, 8); c.fillStyle = c.strokeStyle = "#15181c"; c.beginPath(); c.arc(1, -24, 6, 0, 7); c.fill();
      c.lineWidth = 7; c.lineCap = "round"; c.beginPath();
      for (const [a, b] of [[[0, -14], [-1, 6]], [[-1, 6], [12, 28]], [[-1, 6], [-13, 28]], [[0, -11], [13, 2]], [[0, -11], [-12, 3]]]) { c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); }
      c.stroke();
    } else if (sign === "park") {
      c.fillStyle = "#1553a5"; c.fillRect(-62, -62, 124, 124); c.fillStyle = "#ffffff"; c.font = "bold 104px Arial, sans-serif"; c.fillText("P", 2, 6);
    } else if (sign === "stand") {
      disc(62, "#c9211e"); disc(50, "#1553a5"); c.rotate(Math.PI / 4); c.fillStyle = "#c9211e"; c.fillRect(-54, -7, 108, 14); c.fillRect(-7, -54, 14, 108);
    } else if (sign === "slow") {
      disc(62, "#c9211e"); disc(48, "#ffffff"); c.fillStyle = "#15181c"; c.font = "bold 62px Tahoma, sans-serif"; c.fillText("۳۰", 0, 6);
    } else if (sign === "bump") {
      shape([[0, -60], [62, 50], [-62, 50]], "#c9211e"); shape([[0, -36], [43, 39], [-43, 39]], "#ffffff");
      c.fillStyle = "#15181c"; c.beginPath(); c.ellipse(0, 32, 24, 17, 0, Math.PI, 0); c.fill(); c.fillRect(-34, 30, 68, 5);
    } else if (sign === "stop") {
      const ring = (r: number) => Array.from({ length: 8 }, (_, k) => [Math.cos(((k + 0.5) * Math.PI) / 4) * r, Math.sin(((k + 0.5) * Math.PI) / 4) * r]);
      shape(ring(63), "#ffffff"); shape(ring(57), "#c9211e"); c.fillStyle = "#ffffff"; c.direction = "rtl"; c.font = "bold 50px Tahoma, sans-serif"; c.fillText("ایست", 0, 0);
    } else {
      c.fillStyle = "#c23a2a"; c.fillRect(-64, -64, 256, 128); c.fillStyle = "#fff6df"; c.direction = "rtl"; c.font = "bold 58px 'Noto Naskh Arabic', Tahoma, serif"; c.fillText("روزنامه و مجله", 64, 4, 230);
    }
    c.restore();
  });
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return (plates = floodlit(new T.MeshStandardMaterial({ map, roughness: 0.45, alphaTest: 0.5 })));
}
/** A piece of the picture, facing +Z. */
function patch(w: number, h: number, x: number, y: number, wide: number, high: number) {
  const geo = new T.PlaneGeometry(w, h), uv = geo.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * wide) / SHEET.width, 1 - (y + (1 - uv.getY(i)) * high) / SHEET.height);
  return geo;
}
const plate = (name: string) => { const i = NAMES.findIndex(([english]) => english === name); return patch(1.4, 0.35, (i % 2) * 512, Math.floor(i / 2) * SHEET.row, 512, SHEET.row); };

function buildPosts(parent: T.Object3D, m: StreetMaterials, posts: Post[], far: boolean) {
  const iron: T.BufferGeometry[] = [], faces: T.BufferGeometry[] = [];
  for (const { at: [x, z], names, sign, turn = 0 } of posts) {
    const high = names ? 3.02 : 2.72;
    iron.push(limb([x, 0, z], [x, high, z], 0.038, 0.034, 0x8f979c, 6));
    names?.forEach((name, k) => {
      const y = 2.82 - k * 0.38, way = k ? Math.PI / 2 : 0, out = 0.74;
      iron.push(tint(at(new T.BoxGeometry(1.42, 0.37, 0.018).translate(out, 0, 0), x, y, z, way), 0xd9dde0));
      for (const s of [0, Math.PI]) faces.push(at(at(plate(name), 0, 0, 0.012, s).translate(out, 0, 0), x, y, z, way));
    });
    if (sign) {
      faces.push(at(patch(0.62, 0.62, SIGNS.indexOf(sign) * 128, 15 * SHEET.row, 128, 128).translate(0, 0, 0.06), x, 2.42, z, turn));
      iron.push(tint(at(new T.BoxGeometry(0.2, 0.3, 0.02).translate(0, 0, 0.04), x, 2.42, z, turn), 0x7d8488));
    }
  }
  const poles = solid(parent, merge(iron), m.painted, !far), signs = solid(parent, merge(faces), sheet(), false);
  poles.userData.low = signs.userData.low = true;
  signs.userData.near = 75;
  if (far) poles.userData.near = 90;
}

export function buildCoreFurniture(parent: T.Object3D, m: StreetMaterials) {
  buildPosts(parent, m, corePosts, false);
  const rnd = random(2204), parts: T.BufferGeometry[] = [], box = (w: number, h: number, d: number, x: number, y: number, z: number, paint: number) => { parts.push(tint(block(w, h, d, x, y, z), paint)); };
  for (const [x, z] of bollards) parts.push(tint(faceted(at(new T.CylinderGeometry(0.075, 0.09, 0.72, 8), x, 0.36, z)), 0x2d3338), tint(faceted(at(new T.CylinderGeometry(0.079, 0.079, 0.09, 8), x, 0.58, z)), 0xf0b52c), tint(faceted(at(new T.SphereGeometry(0.085, 8, 4), x, 0.75, z)), 0x2d3338));
  const roses: Place[] = [];
  for (const { x, z } of planters) {
    box(0.42, 0.46, 1.5, x, 0, z, 0xc9b592); box(0.48, 0.07, 1.58, x, 0.44, z, 0xddccab); box(0.34, 0.02, 1.4, x, 0.505, z, 0x5b4331);
    for (let i = 0; i < 4; i++) roses.push({ x, y: 0.5, z: z - 0.54 + i * 0.36, turn: rnd() * 6, scale: 0.62 + rnd() * 0.18 });
  }
  solid(parent, merge(parts), m.painted);
  plantRoses(parent, m.leafy, m.petals, roses);

  // The kiosk: green steel, a counter of papers and magazines, more of them on both sides
  const kiosk = new T.Object3D(), stand: T.BufferGeometry[] = [];
  const put = (w: number, h: number, d: number, x: number, y: number, z: number, paint: number) => { stand.push(tint(block(w, h, d, x, y, z), paint)); };
  kiosk.position.set(KIOSK.x, 0, KIOSK.z);
  kiosk.rotation.y = KIOSK.turn;
  parent.add(kiosk);
  put(2.1, 0.12, 1.3, 0, 0, 0, 0x8d8f8c); put(2.0, 0.86, 1.2, 0, 0.1, 0, 0x2f6a52); put(2.0, 1.3, 0.06, 0, 0.96, -0.57, 0x2f6a52);
  for (const s of [-1, 1]) { put(0.06, 1.3, 1.2, s * 0.97, 0.96, 0, 0x2a5e49); put(0.07, 1.3, 0.07, s * 0.965, 0.96, 0.565, 0x1f4837); }
  put(2.2, 0.06, 0.5, 0, 0.95, 0.52, 0xd9d2c0); put(2.5, 0.1, 1.9, 0, 2.26, 0.12, 0xe9e4d6); put(2.54, 0.07, 1.94, 0, 2.34, 0.12, 0x2f6a52);
  put(1.86, 0.03, 0.3, 0, 1.55, -0.4, 0x8a5a35);
  const covers = [0xf1eee6, 0xd8432f, 0x2f7fb8, 0xf0b429, 0xc4467f, 0xe9e4da, 0x3f9a62, 0x2b3a5c], cover = () => covers[Math.floor(rnd() * covers.length)];
  for (let i = 0; i < 8; i++) { put(0.2, 0.02 + rnd() * 0.07, 0.28, -0.86 + i * 0.245, 1.01, 0.56, cover()); put(0.17, 0.25, 0.02, -0.8 + i * 0.23, 1.58, -0.36, cover()); put(0.19, 0.26, 0.015, -0.84 + i * 0.24, 0.26 + (i % 2) * 0.3, 0.61, cover()); }
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { stand.push(tint(at(block(0.27, 0.36, 0.015), s * 1.005, 1.05 + Math.floor(i / 3) * 0.48, -0.36 + (i % 3) * 0.36, Math.PI / 2), cover())); }
  solid(kiosk, merge(stand), m.painted);
  solid(kiosk, merge([at(patch(2.2, 0.4, 6 * 128, 15 * SHEET.row, 256, 128), 0, 2.12, 1.075), at(patch(1.2, 0.4, 6 * 128, 15 * SHEET.row, 256, 128), 0, 2.0, -0.61, Math.PI).translate(0, 0, 0)]), sheet(), false);
}
export const buildCityFurniture = (parent: T.Object3D, m: StreetMaterials) => buildPosts(parent, m, cityPosts, true);
