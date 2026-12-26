import type { Block, City, Land } from "../city";
import type { XZ } from "./street";

// The land and the plan of the new Shiraz: a long town in a valley between two mountain ranges, along a dry river that runs
// from the west-north-west to the east-south-east. Everything else is derived from here: the ground that is drawn and the
// one that is walked and driven on, the roads and bridges, the map and the directions. It is worked out in the order in
// which a city comes about: the land, the main roads, the river cut into it, the bridges, and the districts between them.

/** Places are read off a drawing of 1672 by 941 units with north at the top. One unit is 1.9 m; the spawn point lies near 872, 310. */
const SCALE = 1.9;
export const sheet = (u: number, v: number): XZ => [(u - 872) * SCALE, (v - 310) * SCALE];
const trail = (list: number[][]) => list.map(([u, v]) => sheet(u, v));
/** The ground that exists, and the part of it that can be reached. */
export const EXTENT = { x0: -1792, x1: 1664, z0: -768, z1: 1280 };
export const REACH = { minX: EXTENT.x0 + 60, maxX: EXTENT.x1 - 60, minZ: EXTENT.z0 + 60, maxZ: EXTENT.z1 - 60 };

const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
const smooth = (v: number, from: number, to: number) => { const t = clamp((v - from) / (to - from), 0, 1); return t * t * (3 - 2 * t); };
/** Smooth curve through all points, with a point every few metres. */
export function curve(points: XZ[], step = 5): XZ[] {
  const out: XZ[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const b = points[i], c = points[i + 1], a = points[i - 1] ?? [2 * b[0] - c[0], 2 * b[1] - c[1]], d = points[i + 2] ?? [2 * c[0] - b[0], 2 * c[1] - b[1]], long = Math.hypot(c[0] - b[0], c[1] - b[1]), n = Math.max(1, Math.round(long / step));
    // Slopes measured over the distance between the points, so short pieces next to long ones do not overshoot
    const la = Math.hypot(b[0] - a[0], b[1] - a[1]) || long, lc = Math.hypot(d[0] - c[0], d[1] - c[1]) || long;
    const slope = (q: 0 | 1): [number, number] => [(((c[q] - b[q]) / long) * la + ((b[q] - a[q]) / la) * long) / (la + long) * long, (((d[q] - c[q]) / lc) * long + ((c[q] - b[q]) / long) * lc) / (lc + long) * long];
    const sx = slope(0), sz = slope(1);
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t, f = (p: number, m: number, q: number, w: number) => (2 * t3 - 3 * t2 + 1) * p + (t3 - 2 * t2 + t) * m + (3 * t2 - 2 * t3) * q + (t3 - t2) * w;
      out.push([f(b[0], sx[0], c[0], sx[1]), f(b[1], sz[0], c[1], sz[1])]);
    }
  }
  return [...out, points[points.length - 1]];
}
/** Smooth random values between -1 and 1. */
const lattice = (i: number, k: number, seed: number) => { let h = Math.imul(i, 374761393) ^ Math.imul(k, 668265263) ^ Math.imul(seed, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };
export function noise(x: number, z: number, size: number, seed: number) {
  const u = x / size, v = z / size, i = Math.floor(u), k = Math.floor(v), s = (t: number) => t * t * (3 - 2 * t), a = s(u - i), b = s(v - k);
  return (lattice(i, k, seed) * (1 - a) + lattice(i + 1, k, seed) * a) * (1 - b) + (lattice(i, k + 1, seed) * (1 - a) + lattice(i + 1, k + 1, seed) * a) * b;
}
/** Distance from a point to a line. */
export function away(points: XZ[], x: number, z: number) {
  let best = Infinity;
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i], dx = points[i + 1][0] - ax, dz = points[i + 1][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), px = x - ax - dx * t, pz = z - az - dz * t;
    best = Math.min(best, px * px + pz * pz);
  }
  return Math.sqrt(best);
}
const within = (points: XZ[], x: number, z: number) => {
  let odd = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) { const [ax, az] = points[i], [bx, bz] = points[j]; if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd; }
  return odd;
};

// What lies where -----------------------------------------------------------------------------------------------------------

/** The foot of the mountains. Inside it the valley is flat enough to build on. */
export const valley = curve(trail([
  [-140, 60], [0, 62], [130, 48], [240, 42], [330, 70], [380, 90], [400, 30], [430, -60], [480, -60], [478, 60], [500, 130], [560, 160], [640, 180], [730, 200], [800, 212], [860, 222], [940, 226], [1030, 238], [1070, 290], [1110, 345], [1180, 366], [1250, 340], [1330, 338], [1400, 350], [1450, 340], [1530, 372], [1560, 420], [1640, 380], [1800, 360],
  [1800, 900], [1720, 900], [1640, 930], [1500, 950], [1420, 960], [1400, 1060], [1340, 1060], [1330, 930], [1220, 890], [1140, 838], [1080, 800], [1000, 775], [900, 765], [830, 752], [780, 712], [700, 692], [620, 690], [540, 640], [480, 618], [430, 560], [360, 520], [290, 482], [180, 440], [100, 390], [0, 310], [-140, 290], [-140, 60],
]), 40);

/** The dry river: gravel bed, half its width, and the banks beside it. */
export const RIVER = { half: 15, bank: 12, deep: 4.6, line: curve(trail([[-120, 172], [-60, 172], [0, 172], [60, 180], [105, 206], [140, 244], [185, 272], [240, 290], [300, 308], [352, 328], [410, 333], [470, 322], [525, 324], [575, 342], [620, 372], [665, 398], [715, 413], [770, 415], [820, 407], [872, 401], [925, 405], [975, 426], [1025, 452], [1080, 464], [1140, 490], [1190, 520], [1250, 540], [1310, 568], [1348, 608], [1390, 648], [1440, 667], [1500, 668], [1560, 685], [1610, 705], [1672, 735], [1780, 775]]), 6) };

export type RoadKind = "highway" | "boulevard" | "avenue" | "mountain" | "rural";
export interface Way { name: string; persian: string; kind: RoadKind; half: number; line: XZ[]; /** The towns it leads to beyond its first and its last point. */ exits: [string | undefined, string | undefined] }
export const HALF: Record<RoadKind, number> = { highway: 8.5, boulevard: 7.5, avenue: 5, mountain: 3.4, rural: 3.2 };
/** Steepest climb. */
const GRADE: Record<RoadKind, number> = { highway: 0.06, boulevard: 0.06, avenue: 0.075, mountain: 0.105, rural: 0.09 };
const way = (name: string, persian: string, kind: RoadKind, line: number[][], end?: string, start?: string): Way => ({ name, persian, kind, half: HALF[kind], line: curve(trail(line)), exits: [start, end] });
export const mains: Way[] = [
  way("Chamran Boulevard", "بلوار چمران", "boulevard", [[285, 178], [310, 208], [342, 230], [395, 241], [440, 236], [490, 231], [525, 243], [550, 272], [572, 297], [612, 326], [650, 358], [692, 379], [742, 390], [800, 380], [866, 370]]),
  way("Hafez Boulevard", "بلوار حافظ", "boulevard", [[866, 370], [925, 372], [985, 388], [1032, 414], [1060, 427], [1120, 444], [1165, 470], [1206, 488], [1262, 510], [1333, 536]]),
  way("Maaliabad Boulevard", "بلوار معالی‌آباد", "boulevard", [[-140, 70], [-60, 88], [0, 108], [80, 132], [130, 176], [215, 188], [285, 178], [358, 192]], undefined, "Sepidan"),
  way("Dena Boulevard", "بلوار دنا", "avenue", [[80, 132], [130, 105], [200, 82], [248, 92], [302, 132], [358, 192], [398, 242], [470, 272], [560, 298]]),
  way("Golestan Boulevard", "بلوار گلستان", "avenue", [[200, 82], [290, 70], [350, 110], [398, 168], [432, 186], [500, 190], [560, 196], [588, 230], [585, 255], [640, 278], [700, 292], [738, 308], [750, 342], [742, 390]]),
  way("Sadra Road", "جاده صدرا", "avenue", [[358, 192], [398, 168], [424, 110], [448, 60], [440, 20], [446, -20], [452, -110]], "Sadra"),
  way("Jomhuri Boulevard", "بلوار جمهوری", "avenue", [[585, 255], [640, 246], [700, 252], [750, 244], [800, 236], [845, 238], [870, 250], [884.5, 261]]),
  way("Quran Gate Road", "جاده دروازه قرآن", "avenue", [[884.5, 272], [884.5, 261], [885, 250], [885, 222], [874, 206], [842, 202], [822, 190], [828, 174], [860, 168], [872, 154], [856, 142], [832, 134], [838, 116], [872, 112], [906, 104], [920, 86], [950, 76], [998, 68], [1042, 60], [1066, 42], [1078, 14], [1092, -20], [1106, -110]], "Isfahan"),
  way("Haft Tanan Street", "خیابان هفت‌تنان", "avenue", [[884.5, 261], [930, 255], [985, 262], [1032, 286], [1060, 322], [1062, 372], [1060, 427]]),
  way("Boostan Street", "خیابان بوستان", "avenue", [[886, 319.2], [905, 319.2], [945, 322], [985, 332], [1026, 350], [1062, 372], [1110, 408], [1160, 426], [1220, 428], [1290, 410], [1344, 410], [1378, 430], [1385, 462], [1384, 497]]),
  way("Fazilat Street", "خیابان فضیلت", "avenue", [[1220, 428], [1214, 458], [1206, 488]]),
  way("Saadi Highway", "بزرگراه سعدی", "highway", [[1230, 822], [1248, 775], [1265, 735], [1276, 695], [1284, 655], [1308, 594], [1333, 536], [1384, 497], [1430, 496], [1470, 472], [1512, 454], [1570, 457], [1612, 440], [1642, 414], [1690, 402], [1790, 392]], "Sarvestan"),
  way("Saadi Street", "خیابان سعدی", "avenue", [[1470, 472], [1469, 436], [1469, 384], [1448, 360], [1420, 358]]),
  way("Imam Reza Street", "خیابان امام رضا", "avenue", [[1384, 497], [1380, 545], [1412, 590], [1430, 634]]),
  way("Abunasr Road", "جاده ابونصر", "avenue", [[1333, 536], [1362, 572], [1392, 612], [1430, 634], [1500, 640], [1566, 656], [1640, 684], [1700, 706], [1790, 742]], "Kharameh"),
  way("Southern Ring", "کمربندی جنوبی", "highway", [[-140, 226], [-60, 233], [0, 236], [58, 242], [96, 272], [140, 308], [222, 317], [206, 368], [222, 410], [290, 434], [370, 454], [430, 500], [490, 522], [560, 510], [630, 514], [677, 532], [668, 572], [676, 610], [720, 634], [780, 638], [850, 668], [930, 685], [1010, 690], [1080, 728], [1150, 765], [1230, 822], [1290, 866], [1340, 896], [1368, 950], [1378, 1060]], "Bushehr", "Kazerun"),
  way("Farhangshahr Street", "خیابان فرهنگ‌شهر", "avenue", [[285, 178], [264, 218], [246, 258], [234, 288], [222, 317]]),
  way("Qasrodasht Street", "خیابان قصردشت", "avenue", [[395, 241], [402, 262], [388, 290], [362, 332], [342, 366], [368, 392], [380, 420], [370, 454]]),
  way("Eram Street", "خیابان ارم", "avenue", [[380, 420], [440, 428], [510, 437], [590, 446], [640, 446], [680, 436]]),
  way("Afif Abad Street", "خیابان عفیف‌آباد", "avenue", [[510, 437], [532, 476], [524, 500], [490, 522]]),
  way("Karim Khan Street", "خیابان کریم‌خان", "boulevard", [[692, 379], [688, 408], [680, 436], [683, 470], [694, 500], [677, 532]]),
  way("Lotf Ali Khan Street", "خیابان لطفعلی‌خان", "avenue", [[874.8, 340.5], [874, 352], [866, 370], [860, 400], [854, 430], [846, 458], [850, 492], [862, 530], [866, 572], [880, 625], [905, 658], [930, 685]]),
  way("Zand slip east", "زند", "rural", [[1230, 570], [1262, 581], [1287, 585], [1319, 568]]),
  way("Zand slip south", "زند", "rural", [[1230, 570], [1260, 588], [1280, 613], [1284, 655]]),
  way("Zand Boulevard", "بلوار زند", "boulevard", [[680, 436], [740, 442], [800, 436], [854, 430], [915, 438], [972, 464], [1037, 484], [1080, 496], [1120, 520], [1164, 550], [1230, 570], [1308, 594]]),
  way("Riverside Boulevard", "بلوار ساحلی", "avenue", [[1308, 594], [1338, 636], [1384, 684], [1440, 702], [1500, 706], [1560, 722], [1602, 742], [1652, 776], [1700, 800]]),
  way("Kazerun Gate Street", "خیابان دروازه کازرون", "avenue", [[694, 500], [756, 482], [810, 468], [846, 458]]),
  way("Sang-e Siah Street", "خیابان سنگ سیاه", "avenue", [[677, 532], [738, 562], [790, 590], [812, 616], [850, 668]]),
  way("Ahmadi Street", "خیابان احمدی", "avenue", [[790, 590], [830, 606], [880, 625], [940, 598], [990, 586], [1026, 574], [1072, 584], [1100, 604], [1132, 588], [1164, 550]]),
  way("Delgosha Bridge Street", "خیابان پل دلگشا", "avenue", [[1060, 427], [1048, 456], [1037, 484], [1030, 530], [1026, 574], [1030, 632], [1010, 690]]),
  way("Fazilat Bridge Street", "خیابان پل فضیلت", "avenue", [[1206, 488], [1186, 519], [1164, 550]]),
  way("Modarres Boulevard", "بلوار مدرس", "boulevard", [[1010, 690], [1052, 654], [1100, 604], [1180, 610], [1234, 632], [1284, 655]]),
  way("Shahid Dowran Street", "خیابان شهید دوران", "avenue", [[1080, 728], [1130, 690], [1180, 610]]),
  way("Fajr Street", "خیابان فجر", "avenue", [[1150, 765], [1164, 722], [1214, 682], [1284, 655]]),
  way("Airport Boulevard", "بلوار فرودگاه", "avenue", [[1265, 735], [1300, 758], [1312, 800], [1290, 838], [1320, 850], [1337, 850]]),
  way("Airport Ring Road", "جاده پیرامونی فرودگاه", "avenue", [[1265, 735], [1330, 730], [1384, 684]]),
  way("Kuye Zahra Street", "خیابان کوی زهرا", "avenue", [[490, 522], [540, 560], [600, 586], [668, 572]]),
  way("Derak Mountain Road", "جاده کوه دراک", "mountain", [[206, 368], [196, 396], [186, 440], [150, 466], [110, 478], [106, 500], [150, 506], [184, 520], [160, 540], [104, 544], [70, 556], [94, 578], [60, 594], [10, 604], [-50, 624]]),
  way("Sabzpushan Mountain Road", "جاده سبزپوشان", "mountain", [[850, 668], [824, 696], [806, 726], [814, 762], [848, 792], [880, 824], [872, 856], [838, 872], [806, 882]]),
  way("Bamu Mountain Road", "جاده بمو", "mountain", [[1378, 430], [1404, 392], [1420, 358], [1426, 322], [1452, 296], [1464, 270], [1490, 262], [1502, 242]]),
];
/** Roundabouts: middle, radius of the island and of the whole circle in metres. */
export const rounds = ([["Falakeh Gaz", 677, 532, 7.5, 21], ["Moallem Square", 358, 192, 9, 21], ["Golestan Square", 398, 168, 6, 15], ["Eram Square", 585, 255, 6, 15], ["Qasrodasht Square", 370, 454, 8, 20], ["Kazerun Gate Square", 846, 458, 5, 13], ["Saadi Square", 1384, 497, 8, 20], ["Airport Square", 1265, 735, 11, 24], ["Namazi Square", 285, 178, 9, 20], ["Valiasr Square", 1026, 574, 7, 16], ["Modarres Square", 1284, 655, 8, 20], ["Delgosha Square", 1060, 427, 7, 17]] as const)
  .map(([name, u, v, island, r]) => { const [x, z] = sheet(u, v); return { name, x, z, island, r }; });

/** Something built by hand. `from` is the middle of the place in its own coordinates and `x`, `z` where that point stands here, turned by `turn`. */
export interface Site { name: string; from: XZ; x: number; z: number; width: number; depth: number; turn: number; /** Height of its ground; without it, that of the land around. */ level?: number }
const site = (name: string, from: XZ, [x, z]: XZ, width: number, depth: number, turn = 0, level?: number): Site => ({ name, from, x, z, width, depth, turn, level });
export const SITES = {
  /** The old streets round Hafezieh with the Arg and the hotel stay where they are. */
  core: site("Hafezieh", [0, -22], [0, -22], 176, 178, 0, 0),
  /** The bazaar moves across the river, into the old town. */
  bazaar: site("Vakil Bazaar", [24, 85], [84, 388], 84, 104, 0, 0),
  quran: site("Quran Gate", [23.8, -357], sheet(885, 236), 24, 46, 0, 2.2),
  eram: site("Eram Garden", [-278, -160], sheet(474, 408), 46, 66, Math.PI),
  park: site("Azadi Park", [-157.5, 92.5], sheet(794, 314), 103, 139),
  shrine: site("Shah Cheragh", [-47.5, 290], sheet(962, 548), 95, 70),
  mosque: site("Nasir al-Mulk", [62, 311], sheet(1064, 566), 30, 28),
  saadi: site("Tomb of Saadi", [521.5, 17.5], [sheet(1469, 0)[0] + 45, sheet(0, 408)[1]], 72, 82),
  mall: site("Persian Gulf Complex", [-827, 92], sheet(346, 145), 56, 74, Math.PI / 4),
  culture: site("Farhangshahr Park", [-960, 210], sheet(286, 236), 54, 58, -0.42),
  airport: site("Airport", [445, 538], [sheet(1337, 0)[0] + 75, sheet(0, 850)[1]], 156, 100),
};
export const runway = { line: trail([[1384, 776], [1660, 856]]), half: 22 };

/** Moves something laid out in the coordinates of its own site to where the site stands. */
export function carry({ from, x, z, turn }: Site) {
  const cos = Math.cos(turn), sin = Math.sin(turn), point = ([px, pz]: XZ): XZ => { const dx = px - from[0], dz = pz - from[1]; return [x + dx * cos + dz * sin, z - dx * sin + dz * cos]; };
  return {
    point, turn,
    blocks: (list: Block[]) => list.map((block): Block => { const [px, pz] = point([block.x, block.z]); return { ...block, x: px, z: pz, ...(block.width && { turn: (block.turn ?? 0) + turn }) }; }),
    map: (list: City["map"]): City["map"] => list.map(({ kind, points }) => ({ kind, points: points.map(point) })),
  };
}

// 1. The land ----------------------------------------------------------------------------------------------------------------

const COARSE = 16, CW = (EXTENT.x1 - EXTENT.x0) / COARSE + 1, CH = (EXTENT.z1 - EXTENT.z0) / COARSE + 1;
/** Height of the untouched land, and how far each place lies inside the valley (negative) or in the mountains. */
const wild = new Float32Array(CW * CH), outside = new Float32Array(CW * CH);
{
  const climbs = mains.filter(({ name, kind }) => kind === "mountain" || name === "Quran Gate Road").map(({ line }) => line.filter((_, i) => i % 5 === 0));
  const course = RIVER.line.filter((_, i) => i % 8 === 0);
  /** Crests and ravines: sharp where the noise changes its sign. */
  const crest = (x: number, z: number, size: number, seed: number) => 1 - Math.abs(noise(x + 60 * noise(x, z, 210, seed + 9), z + 60 * noise(x, z, 210, seed + 8), size, seed)) * 1.9;
  for (let k = 0; k < CH; k++) for (let i = 0; i < CW; i++) {
    const x = EXTENT.x0 + i * COARSE, z = EXTENT.z0 + k * COARSE, o = k * CW + i, d = away(valley, x, z) * (within(valley, x, z) ? -1 : 1), river = away(course, x, z);
    outside[o] = d;
    // The valley floor falls towards the east and rises a little from the river to the hills
    let h = -x * 0.0034 + Math.max(0, river - 70) * 0.016 - 2.2 + noise(x, z, 330, 1) * 1.4;
    if (d > -60) {
      const far = Math.max(0, d + 60), ridge = 0.62 * crest(x, z, 330, 2) + 0.27 * crest(x, z, 140, 3) + 0.11 * crest(x, z, 62, 4);
      // Where a road climbs, it follows a valley
      let gorge = Infinity;
      for (const line of climbs) gorge = Math.min(gorge, away(line, x, z));
      h += 235 * (1 - Math.exp(-((far / 330) ** 1.45))) * clamp(0.34 + 0.66 * ridge, 0.1, 1.05) * (0.26 + 0.74 * smooth(gorge, 12, 210));
    }
    wild[o] = h;
  }
}
const mix = (grid: Float32Array, width: number, height: number, cell: number, x: number, z: number) => {
  const u = clamp((x - EXTENT.x0) / cell, 0, width - 1.001), v = clamp((z - EXTENT.z0) / cell, 0, height - 1.001), i = Math.floor(u), k = Math.floor(v), a = u - i, b = v - k, o = k * width + i;
  return (grid[o] * (1 - a) + grid[o + 1] * a) * (1 - b) + (grid[o + width] * (1 - a) + grid[o + width + 1] * a) * b;
};
const wildAt = (x: number, z: number) => mix(wild, CW, CH, COARSE, x, z);
/** Metres into the mountains, negative in the valley. */
export const beyond = (x: number, z: number) => mix(outside, CW, CH, COARSE, x, z);

export const placed = Object.values(SITES).map((s) => {
  const { x, z, turn } = s;
  return { ...s, level: s.level ?? wildAt(x, z), cos: Math.cos(turn), sin: Math.sin(turn) };
});
/** How far outside a site a point lies; negative inside. */
export const offSite = (s: (typeof placed)[number], x: number, z: number) => { const dx = x - s.x, dz = z - s.z; return Math.max(Math.abs(dx * s.cos - dz * s.sin) - s.width / 2, Math.abs(dx * s.sin + dz * s.cos) - s.depth / 2); };
export const levelOf = (name: string) => placed.find((s) => s.name === name)!.level;
/** The site a point belongs to, if any. */
export const siteAt = (x: number, z: number) => placed.find((s) => offSite(s, x, z) <= 0);
/** The land with every site levelled. */
function terraced(x: number, z: number) {
  let h = wildAt(x, z);
  for (const s of placed) { const d = offSite(s, x, z); if (d < 46) h += (s.level - h) * (1 - smooth(d, 5, 46)); }
  const d = away(runway.line, x, z);
  if (d < 150) h += (levelOf("Airport") - h) * (1 - smooth(d, runway.half + 16, 150));
  return h;
}

// 2. The main roads: each follows the land, but never climbs faster than its traffic can ---------------------------------------

const profiles = mains.map(({ line, kind }) => {
  const raw = line.map(([x, z]) => terraced(x, z)), n = line.length, wide = kind === "mountain" ? 4 : 9;
  const p = raw.map((_, i) => { let sum = 0, count = 0; for (let k = Math.max(0, i - wide); k <= Math.min(n - 1, i + wide); k++) { sum += raw[k]; count++; } return sum / count; });
  p[0] = raw[0]; p[n - 1] = raw[n - 1];
  const gap = (i: number) => Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]) * GRADE[kind];
  for (let i = 1; i < n; i++) p[i] = Math.min(p[i], p[i - 1] + gap(i));
  for (let i = n - 2; i >= 0; i--) p[i] = Math.min(p[i], p[i + 1] + gap(i + 1));
  return p;
});
// Where roads meet they share a height
{
  const meet = new Map<string, [number, number][]>();
  mains.forEach(({ line }, r) => line.forEach(([x, z], i) => { const key = `${Math.round(x)},${Math.round(z)}`; meet.set(key, [...(meet.get(key) ?? []), [r, i]]); }));
  for (const list of meet.values()) {
    if (list.length < 2) continue;
    const level = list.reduce((sum, [r, i]) => sum + profiles[r][i], 0) / list.length;
    for (const [r, i] of list) { const change = level - profiles[r][i], own = [...profiles[r]]; for (let k = Math.max(0, i - 14); k <= Math.min(own.length - 1, i + 14); k++) profiles[r][k] = own[k] + change * (1 - smooth(Math.abs(k - i), 0, 14)); }
  }
}

/** The finished ground, a height every four metres. Between them it is flat triangles, exactly as it is drawn. */
export const CELL = 4;
export const GW = (EXTENT.x1 - EXTENT.x0) / CELL + 1, GH = (EXTENT.z1 - EXTENT.z0) / CELL + 1;
export const grid = new Float32Array(GW * GH);
{
  const sum = new Float32Array(GW * GH), total = new Float32Array(GW * GH), hold = new Float32Array(GW * GH);
  for (let k = 0; k < GH; k++) for (let i = 0; i < GW; i++) grid[k * GW + i] = wildAt(EXTENT.x0 + i * CELL, EXTENT.z0 + k * CELL);
  /** Visits every corner of the grid within `r` of a point. */
  const splat = (x: number, z: number, r: number, visit: (o: number, d: number) => void) => {
    for (let k = Math.max(0, Math.ceil((z - r - EXTENT.z0) / CELL)); k <= Math.min(GH - 1, Math.floor((z + r - EXTENT.z0) / CELL)); k++) for (let i = Math.max(0, Math.ceil((x - r - EXTENT.x0) / CELL)); i <= Math.min(GW - 1, Math.floor((x + r - EXTENT.x0) / CELL)); i++) {
      const d = Math.hypot(EXTENT.x0 + i * CELL - x, EXTENT.z0 + k * CELL - z);
      if (d < r) visit(k * GW + i, d);
    }
  };
  mains.forEach(({ line, half }, r) => line.forEach(([x, z], i) => {
    const h = profiles[r][i], flat = half + 8.5, reach = flat + 16 + Math.min(46, Math.abs(wildAt(x, z) - h) * 1.9);
    splat(x, z, reach, (o, d) => { const w = 1 / (1 + (d / 5) ** 4); sum[o] += w * h; total[o] += w; hold[o] = Math.max(hold[o], 1 - smooth(d, flat, reach)); });
  }));
  for (let o = 0; o < grid.length; o++) if (hold[o]) grid[o] += (sum[o] / total[o] - grid[o]) * hold[o];
  for (let k = 0; k < GH; k++) for (let i = 0; i < GW; i++) {
    const x = EXTENT.x0 + i * CELL, z = EXTENT.z0 + k * CELL, o = k * GW + i;
    for (const s of placed) { const d = offSite(s, x, z); if (d < 40) grid[o] += (s.level - grid[o]) * (1 - smooth(d, 5, 40)) * (d > 5 ? 1 - hold[o] : 1); }
    const d = away(runway.line, x, z);
    if (d < 130) grid[o] += (levelOf("Airport") - grid[o]) * (1 - smooth(d, runway.half + 16, 130)) * (1 - hold[o]);
  }
}

// 3. The river, cut into the finished land, and the bridges over it --------------------------------------------------------------

/** Distance to the middle of the river for every corner of the grid, as far as its banks reach. */
const stream = new Float32Array(GW * GH).fill(99);
/** Height of the gravel along the river. */
export const bed: number[] = [];
{
  const raw = RIVER.line.map(([x, z]) => wildAt(x, z) - RIVER.deep), n = raw.length;
  for (let i = 0; i < n; i++) { let sum = 0, count = 0; for (let k = Math.max(0, i - 30); k <= Math.min(n - 1, i + 30); k++) { sum += raw[k]; count++; } bed.push(Math.min(sum / count, bed[i - 1] ?? Infinity)); }
  const floor = new Float32Array(GW * GH), reach = RIVER.half + RIVER.bank;
  RIVER.line.forEach(([x, z], s) => {
    for (let k = Math.max(0, Math.ceil((z - 34 - EXTENT.z0) / CELL)); k <= Math.min(GH - 1, (z + 34 - EXTENT.z0) / CELL); k++) for (let i = Math.max(0, Math.ceil((x - 34 - EXTENT.x0) / CELL)); i <= Math.min(GW - 1, (x + 34 - EXTENT.x0) / CELL); i++) {
      const o = k * GW + i;
      // Compress the gravel flats between bends without moving the bank crest.
      const distance = Math.hypot(EXTENT.x0 + i * CELL - x, EXTENT.z0 + k * CELL - z);
      const d = distance + 4 * noise(x, z, 110, 93) * Math.max(0, 1 - Math.abs(distance - RIVER.half) / RIVER.bank);
      if (d < stream[o]) { stream[o] = d; floor[o] = bed[s]; }
    }
  });
  for (let o = 0; o < grid.length; o++) if (stream[o] < reach) {
    const x = EXTENT.x0 + (o % GW) * CELL, z = EXTENT.z0 + Math.floor(o / GW) * CELL, gravel = floor[o] + noise(x, z, 17, 6) * 0.35 + 0.5 * smooth(stream[o], 5, RIVER.half);
    grid[o] = Math.min(grid[o], gravel + (grid[o] - gravel) * smooth(stream[o], RIVER.half, reach));
  }
}
/** Metres from the middle of the river, as far as its banks reach. */
export const riverAt = (x: number, z: number) => mix(stream, GW, GH, CELL, x, z);

/** The ground without bridges. */
export function soil(x: number, z: number) {
  const u = clamp((x - EXTENT.x0) / CELL, 0, GW - 1.001), v = clamp((z - EXTENT.z0) / CELL, 0, GH - 1.001), i = Math.floor(u), k = Math.floor(v), a = u - i, b = v - k, o = k * GW + i;
  return a + b < 1 ? grid[o] + (grid[o + 1] - grid[o]) * a + (grid[o + GW] - grid[o]) * b : grid[o + GW + 1] + (grid[o + GW] - grid[o + GW + 1]) * (1 - a) + (grid[o + 1] - grid[o + GW + 1]) * (1 - b);
}

/** A bridge: the piece of road that crosses the river, with the height of the deck along it. `run` counts metres from its first point. */
export interface Bridge { name: string; line: XZ[]; run: number[]; deck: number[]; half: number; x0: number; x1: number; z0: number; z1: number }
const NAMES = ["Karim Khan Bridge", "Hafezieh Bridge", "Delgosha Bridge", "Fazilat Bridge", "Saadi Bridge", "Farhangshahr Bridge", "Qasrodasht Bridge"];
export const bridges: Bridge[] = mains.flatMap(({ name: road, line, half }) => {
  const over = line.map(([x, z]) => away(RIVER.line, x, z) < RIVER.half + RIVER.bank + 1), from = over.indexOf(true), to = over.lastIndexOf(true);
  if (from < 1 || to > line.length - 2 || to - from > 30) return [];
  const piece = line.slice(from - 1, to + 2), run = [0];
  for (let i = 1; i < piece.length; i++) run.push(run[i - 1] + Math.hypot(piece[i][0] - piece[i - 1][0], piece[i][1] - piece[i - 1][1]));
  const long = run[run.length - 1], [a, b] = [soil(...piece[0]), soil(...piece[piece.length - 1])], wide = half + 2.4;
  const xs = piece.map(([x]) => x), zs = piece.map(([, z]) => z), first = road.split(" ").slice(0, road.startsWith("Lotf") ? 0 : road.startsWith("Karim") ? 2 : 1).join(" ") || "Hafezieh";
  // A slight arch
  return [{ name: NAMES.find((n) => n.startsWith(first)) ?? `${road} Bridge`, line: piece, run, half: wide, deck: run.map((s) => a + ((b - a) * s) / long + Math.sin((s / long) * Math.PI) * 0.55), x0: Math.min(...xs) - wide, x1: Math.max(...xs) + wide, z0: Math.min(...zs) - wide, z1: Math.max(...zs) + wide }];
});
const crossing = { at: undefined as Bridge | undefined, deck: 0, side: 0 };
/** The bridge above a point, the height of its deck there, and how far from its middle the point is. */
export function bridgeAt(x: number, z: number, room = 0) {
  crossing.at = undefined;
  for (const bridge of bridges) {
    if (x < bridge.x0 - room || x > bridge.x1 + room || z < bridge.z0 - room || z > bridge.z1 + room) continue;
    const { line, deck, half } = bridge;
    for (let i = 0; i < line.length - 1; i++) {
      const [ax, az] = line[i], dx = line[i + 1][0] - ax, dz = line[i + 1][1] - az, t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz);
      if (t < -0.08 || t > 1.08) continue;
      const side = Math.abs((x - ax) * dz - (z - az) * dx) / Math.hypot(dx, dz);
      if (side > half + room || (crossing.at && side > crossing.side)) continue;
      crossing.at = bridge; crossing.side = side; crossing.deck = deck[i] + (deck[i + 1] - deck[i]) * clamp(t, 0, 1);
    }
  }
  return crossing.at ? crossing : undefined;
}

export const land: Land = {
  height(x, z, y = Infinity) {
    const ground = soil(x, z), over = bridgeAt(x, z);
    // Whoever is well below the deck walks in the river bed
    return over && y > over.deck - 1.6 ? Math.max(ground, over.deck) : ground;
  },
  barrier(x, z) {
    if (bridgeAt(x, z)) return false;
    const d = riverAt(x, z);
    if (d < RIVER.half + RIVER.bank - 2) return true;
    if (beyond(x, z) < -60) return false;
    return Math.hypot(soil(x + 3, z) - soil(x - 3, z), soil(x, z + 3) - soil(x, z - 3)) > 6 * 0.62;
  },
};
/** Water left in the river, winding from side to side over the gravel. */
export const trickle: XZ[] = RIVER.line.map(([x, z], i, all) => {
  const [ax, az] = all[Math.max(0, i - 1)], [bx, bz] = all[Math.min(all.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az), side = 7.5 * Math.sin(i * 0.19) * (0.7 + 0.3 * Math.sin(i * 0.071));
  return [x - ((bz - az) / l) * side, z + ((bx - ax) / l) * side];
});

// 4. The districts: the pieces of the valley between main roads, river and mountains ----------------------------------------------

/** old: winding lanes and dead ends. modern: straight blocks. leafy: villas and trees. hill: streets along the slope. worker: small plots. village: a few lanes among fields. garden: orchards with a house here and there. */
export type Quarter = "old" | "modern" | "leafy" | "hill" | "worker" | "village" | "garden";
export interface Area { name: string; persian: string; kind: Quarter; x: number; z: number; /** Degrees by which straight streets are turned. */ turn: number }
const area = (name: string, persian: string, u: number, v: number, kind: Quarter, turn = 0): Area => { const [x, z] = sheet(u, v); return { name, persian, kind, x, z, turn: (turn * Math.PI) / 180 }; };
export const areas: Area[] = [
  area("Maaliabad", "معالی‌آباد", 200, 136, "modern", -18), area("Farhangshahr", "فرهنگ‌شهر", 190, 228, "leafy", 20), area("Golestan Town", "شهرک گلستان", 318, 112, "modern", 45), area("Shahrak-e Arian", "شهرک آرین", 452, 128, "worker", 70), area("Derak", "دراک", 40, 86, "village"),
  area("Dena", "دنا", 470, 216, "modern", 6), area("Zargari", "زرگری", 470, 292, "leafy", 20), area("Chogia", "چوگیا", 312, 262, "garden", 25), area("Goldasht", "گلدشت", 60, 300, "village"), area("Podonak", "پودنک", 130, 360, "worker", 30),
  area("Qasrodasht", "قصردشت", 290, 372, "garden", 20), area("Eram", "ارم", 500, 385, "garden", 8), area("Pasdaran", "پاسداران", 300, 462, "leafy", 14), area("Mollasadra", "ملاصدرا", 445, 468, "leafy", 10), area("Afif Abad", "عفیف‌آباد", 604, 480, "modern", 4), area("Kuye Zahra", "کوی زهرا", 580, 546, "worker", 24), area("Bahonar", "باهنر", 590, 636, "worker", 30),
  area("Abivardi", "ابیوردی", 650, 212, "hill"), area("Chamran", "چمران", 640, 312, "modern", 32), area("Jomhuri", "جمهوری", 756, 276, "modern", 6), area("Hafezieh", "حافظیه", 872, 300, "modern"), area("Kuhsar-e Mahdi", "کوهسار مهدی", 780, 220, "hill"),
  area("Haft Tanan", "هفت‌تنان", 990, 298, "hill"), area("Delgosha", "دلگشا", 990, 362, "worker", 24), area("Golestan", "گلستان", 1090, 380, "hill"), area("Fazilat", "فضیلت", 1130, 432, "worker", 20), area("Shahrak-e Bamu", "شهرک بمو", 1270, 376, "hill"), area("Hosseinabad", "حسین‌آباد", 1300, 466, "worker", 12), area("Saadi", "سعدی", 1440, 418, "leafy", 0), area("Shahrak-e Saadi", "شهرک سعدی", 1480, 540, "worker", 24),
  area("Kazerun Gate", "دروازه کازرون", 758, 458, "old"), area("Sang-e Siah", "سنگ سیاه", 772, 530, "old"), area("Vakil", "وکیل", 910, 510, "old"), area("Lab-e Ab", "لب آب", 930, 646, "old"), area("Sar-e Dozak", "سردزک", 1084, 546, "old"), area("Darvazeh Shah Da'i", "شاه داعی", 740, 606, "worker", 20),
  area("Shahrak-e Valiasr", "شهرک ولیعصر", 900, 726, "worker", 14), area("Zeynabieh", "زینبیه", 1080, 660, "worker", 40), area("Kian Shahr", "کیان‌شهر", 1220, 600, "modern", 18), area("Modarres", "مدرس", 1176, 660, "modern", 30), area("Abiverdi", "آبیاری", 1120, 760, "worker", 32), area("Douran", "دوران", 1220, 740, "modern", 30),
  area("Kushk-e Meydan", "کوشک میدان", 1330, 690, "worker", 40), area("Minoo", "مینو", 1290, 790, "leafy", 60), area("Abunasr", "ابونصر", 1590, 620, "village"), area("Kaftarak", "کفترک", 1600, 500, "village"), area("Dudman", "دودمان", 1560, 900, "village"),
];
const PATCH = 8, PW = (EXTENT.x1 - EXTENT.x0) / PATCH, PH = (EXTENT.z1 - EXTENT.z0) / PATCH;
/** The district of each square of eight metres, or -1 in the mountains and in the river. */
const parts = new Int16Array(PW * PH).fill(-1);
{
  // 0 free, 1 main road, 2 mountains and river
  const use = new Uint8Array(PW * PH), centre = (o: number): XZ => [EXTENT.x0 + ((o % PW) + 0.5) * PATCH, EXTENT.z0 + (Math.floor(o / PW) + 0.5) * PATCH];
  for (let o = 0; o < use.length; o++) { const [x, z] = centre(o); if (beyond(x, z) > -8 || riverAt(x, z) < RIVER.half + 6) use[o] = 2; }
  for (const { line, half } of mains) for (const [x, z] of line) for (let dz = -half - 2; dz <= half + 2; dz += 4) for (let dx = -half - 2; dx <= half + 2; dx += 4) {
    const i = Math.floor((x + dx - EXTENT.x0) / PATCH), k = Math.floor((z + dz - EXTENT.z0) / PATCH);
    if (Math.hypot(dx, dz) <= half + 3 && i >= 0 && k >= 0 && i < PW && k < PH && !use[k * PW + i]) use[k * PW + i] = 1;
  }
  const seen = new Uint8Array(PW * PH), home = areas.map(({ x, z }) => Math.floor((z - EXTENT.z0) / PATCH) * PW + Math.floor((x - EXTENT.x0) / PATCH));
  const beside = (o: number) => [o % PW ? o - 1 : -1, o % PW < PW - 1 ? o + 1 : -1, o - PW, o + PW < use.length ? o + PW : -1];
  for (let first = 0; first < use.length; first++) {
    if (use[first] || seen[first]) continue;
    const cells = [first];
    seen[first] = 1;
    for (let i = 0; i < cells.length; i++) for (const o of beside(cells[i])) if (o >= 0 && !use[o] && !seen[o]) { seen[o] = 1; cells.push(o); }
    let mx = 0, mz = 0;
    for (const o of cells) { const [x, z] = centre(o); mx += x / cells.length; mz += z / cells.length; }
    // A block belongs to the districts named in it, or to the nearest one; a large open one is shared out along a ragged border
    const inBlock = new Set(cells), named = home.flatMap((o, i) => (inBlock.has(o) ? [i] : [])), order = areas.map((_, i) => i).sort((a, b) => Math.hypot(areas[a].x - mx, areas[a].z - mz) - Math.hypot(areas[b].x - mx, areas[b].z - mz)), choice = named.length ? named : order.slice(0, 1);
    for (const o of cells) {
      const [x, z] = centre(o), wx = x + 34 * noise(x, z, 90, 41), wz = z + 34 * noise(x, z, 90, 42);
      parts[o] = choice.reduce((a, b) => (Math.hypot(areas[b].x - wx, areas[b].z - wz) < Math.hypot(areas[a].x - wx, areas[a].z - wz) ? b : a));
    }
  }
  // The roads themselves go to whoever lives beside them
  for (let round = 0; round < 4; round++) { const next = parts.slice(); for (let o = 0; o < use.length; o++) if (use[o] === 1 && parts[o] < 0) for (const p of beside(o)) if (p >= 0 && parts[p] >= 0) { next[o] = parts[p]; break; } parts.set(next); }
}
/** The district of a place and how deep in the city it lies: 0 at the foot of the mountains, 1 far from them. */
export function areaAt(x: number, z: number) {
  const i = Math.floor((x - EXTENT.x0) / PATCH), k = Math.floor((z - EXTENT.z0) / PATCH), part = i < 0 || k < 0 || i >= PW || k >= PH ? -1 : parts[k * PW + i];
  // The built-up valley ends in foothill villages before either countryside exit.
  const end = Math.min(x - REACH.minX, REACH.maxX - x) - 145 + 74 * noise(x, z, 130, 103);
  return part < 0 || end <= 0 ? undefined : { area: areas[part], deep: clamp(Math.min(end, -beyond(x, z)) / 170, 0, 1) };
}
/** Middle and reach of each district, for its name on the map and on the way in. */
export const quarters: NonNullable<City["quarters"]> = areas.map(({ name, persian }, a) => {
  let n = 0, mx = 0, mz = 0;
  for (let o = 0; o < parts.length; o++) if (parts[o] === a) { n++; mx += EXTENT.x0 + ((o % PW) + 0.5) * PATCH; mz += EXTENT.z0 + (Math.floor(o / PW) + 0.5) * PATCH; }
  return { name, persian, x: n ? mx / n : areas[a].x, z: n ? mz / n : areas[a].z, radius: Math.sqrt((n * PATCH * PATCH) / Math.PI) * 0.75 };
}).filter(({ radius }) => radius > 0);
export const nameAt = (x: number, z: number) => areaAt(x, z)?.area;
