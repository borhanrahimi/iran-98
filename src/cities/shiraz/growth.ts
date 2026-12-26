import { random } from "../../environment/kit";
import type { XZ } from "./street";

// PROPOSAL, not used by the game yet. The land and the plan of the whole city, after the real Shiraz: a long town between
// two mountain ranges and two dry rivers, from the north-west to the south-east. It is worked out in the order in which a
// city comes about: the land, the main roads, the neighbourhoods, the side streets that branch off, and last the houses.
// Kept for the buildings of the valley draft; nothing reads it yet.

/** The plan is drawn on a sheet with Hafezieh at 1135, 868 and north at the top. One unit is 1.55 m, about a seventh to an eighth of the real distance. */
const SCALE = 1.55;
export const sheet = (u: number, v: number): XZ => [(u - 1135) * SCALE, (v - 868) * SCALE];
const trail = (list: number[][]) => list.map(([u, v]) => sheet(u, v));
export const EXTENT = { x0: sheet(-60, 0)[0], x1: sheet(1860, 0)[0], z0: sheet(0, -40)[1], z1: sheet(0, 1900)[1] };

/** Smooth curve through all points, with a point every few metres. */
export function curve(points: XZ[], step = 6): XZ[] {
  const out: XZ[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [points[i - 1] ?? points[i], points[i], points[i + 1], points[i + 2] ?? points[i + 1]], n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, f = (q: number) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t);
      out.push([f(0), f(1)]);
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
const near = (points: XZ[], x: number, z: number) => {
  let best = Infinity;
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i], dx = points[i + 1][0] - ax, dz = points[i + 1][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
};

// 1. The land ------------------------------------------------------------------------------------------------------------

/** Mountain ranges: the line of the crest, its height in metres and how wide the slopes are. */
export const ranges = [
  { name: "Derak", persian: "دراک", line: trail([[10, 330], [40, 460], [75, 590], [110, 700], [120, 790]]), high: 190, wide: 78 },
  { name: "Babakuhi", persian: "باباکوهی", line: trail([[640, 60], [700, 210], [770, 350], [860, 460], [950, 560], [1030, 620], [1074, 672]]), high: 165, wide: 82 },
  { name: "", persian: "", line: trail([[850, 20], [960, 180], [1000, 330], [1016, 450], [1030, 540]]), high: 130, wide: 66 },
  { name: "Chehel Maqam", persian: "چهل‌مقام", line: trail([[1284, 752], [1345, 778], [1430, 780], [1540, 752], [1660, 742], [1840, 748]]), high: 125, wide: 50 },
  { name: "Bamu", persian: "بمو", line: trail([[1410, -20], [1432, 150], [1480, 300], [1620, 400], [1840, 420]]), high: 210, wide: 120 },
  { name: "", persian: "", line: trail([[1840, 930], [1740, 1010], [1660, 1080], [1620, 1120]]), high: 80, wide: 48 },
  { name: "Sabzpushan", persian: "سبزپوشان", line: trail([[-50, 1230], [90, 1330], [240, 1460], [400, 1580], [490, 1720], [530, 1900]]), high: 220, wide: 100 },
  { name: "", persian: "", line: trail([[860, 1840], [960, 1900]]), high: 60, wide: 50 },
].map((range) => ({ ...range, line: curve(range.line, 30) }));

/** The two seasonal rivers: Khoshk through the middle of the city and Chenar Rahdar along its south-western edge. */
export const rivers = [
  { name: "Khoshk River", persian: "رودخانه خشک", half: 11, line: trail([[345, -40], [352, 40], [338, 95], [382, 150], [428, 182], [452, 232], [488, 278], [480, 330], [512, 392], [538, 440], [542, 500], [552, 552], [590, 612], [604, 648], [648, 684], [672, 742], [712, 792], [760, 826], [822, 836], [872, 862], [930, 872], [978, 902], [1040, 930], [1062, 978], [1106, 1010], [1156, 1016], [1206, 1056], [1262, 1086], [1310, 1138], [1372, 1172], [1432, 1216], [1500, 1236], [1562, 1284], [1626, 1322], [1672, 1374], [1740, 1402], [1880, 1430]]) },
  { name: "Chenar Rahdar River", persian: "رودخانه چنار راهدار", half: 8, line: trail([[-80, 948], [10, 962], [70, 1006], [122, 1012], [186, 1076], [240, 1118], [262, 1168], [322, 1204], [346, 1262], [430, 1306], [486, 1350], [566, 1372], [622, 1410], [684, 1424], [742, 1462], [806, 1492], [866, 1512], [904, 1560], [962, 1612], [1030, 1640], [1090, 1694], [1130, 1760], [1230, 1900]]) },
].map((river) => ({ ...river, line: curve(river.line) }));

const LAND = 12, LW = Math.ceil((EXTENT.x1 - EXTENT.x0) / LAND) + 1, LH = Math.ceil((EXTENT.z1 - EXTENT.z0) / LAND) + 1, land = new Float32Array(LW * LH);
for (let k = 0; k < LH; k++) for (let i = 0; i < LW; i++) {
  const x = EXTENT.x0 + i * LAND, z = EXTENT.z0 + k * LAND;
  // The plain falls gently towards the salt lake in the south-east
  let high = 9 - (x + z) * 0.0035 + noise(x, z, 320, 1) * 1.6;
  for (const { line, high: top, wide } of ranges) {
    const d = near(line, x, z) / SCALE, crest = top * (0.8 + 0.3 * noise(x, z, 210, 2)), foot = wide * (1 + 0.3 * noise(x, z, 170, 3) + 0.12 * noise(x, z, 60, 4));
    if (d < foot * 2.4) high = Math.max(high, high * 0.5 + crest * Math.exp(-((d / foot) ** 2) * 1.6) * (1 + 0.16 * noise(x, z, 46, 5)));
  }
  land[k * LW + i] = high;
}
/** Height of the ground in metres. */
export function height(x: number, z: number) {
  const u = Math.min(LW - 1.001, Math.max(0, (x - EXTENT.x0) / LAND)), v = Math.min(LH - 1.001, Math.max(0, (z - EXTENT.z0) / LAND)), i = Math.floor(u), k = Math.floor(v), a = u - i, b = v - k, o = k * LW + i;
  return (land[o] * (1 - a) + land[o + 1] * a) * (1 - b) + (land[o + LW] * (1 - a) + land[o + LW + 1] * a) * b;
}
const slope = (x: number, z: number): XZ => [(height(x + 8, z) - height(x - 8, z)) / 16, (height(x, z + 8) - height(x, z - 8)) / 16];
const steep = (x: number, z: number) => Math.hypot(...slope(x, z));

// 2. The main roads ------------------------------------------------------------------------------------------------------

export type RoadKind = "highway" | "boulevard" | "avenue" | "rural" | "mountain" | "street" | "alley";
export interface Way { name: string; persian: string; kind: RoadKind; half: number; line: XZ[]; /** The towns it leads to beyond the first and the last point. */ exits?: [string | undefined, string | undefined]; dead?: boolean }
const HALF = { highway: 8, boulevard: 7, avenue: 4.5, rural: 3, mountain: 3 };
const way = (name: string, persian: string, kind: keyof typeof HALF, line: number[][], end?: string, start?: string): Way => ({ name, persian, kind, half: HALF[kind], line: curve(trail(line)), exits: [start, end] });
export const mains: Way[] = [
  way("Chamran Boulevard", "بلوار چمران", "boulevard", [[446, 316], [502, 322], [534, 386], [562, 438], [566, 500], [578, 548], [614, 604], [634, 638], [672, 672], [698, 734], [734, 778], [776, 802], [822, 806]]),
  way("Zand Boulevard", "بلوار زند", "boulevard", [[820, 866], [870, 898], [918, 922], [978, 956], [1040, 1010], [1092, 1038], [1148, 1062], [1190, 1130], [1250, 1230], [1318, 1346], [1400, 1470], [1465, 1585]]),
  way("Airport Road", "جاده فرودگاه", "boulevard", [[1465, 1585], [1508, 1660], [1535, 1700], [1600, 1742], [1638, 1772], [1640, 1830], [1660, 1900]], "Fasa"),
  way("Western Ring", "کمربندی غربی", "highway", [[60, -40], [22, 60], [44, 140], [100, 200], [168, 236], [214, 300], [212, 356], [238, 430], [248, 540], [262, 640], [286, 720], [292, 830], [322, 960], [334, 1030], [408, 1078], [438, 1170], [500, 1246], [600, 1318], [660, 1368], [780, 1396], [872, 1414], [950, 1482], [1010, 1552], [1090, 1716], [1170, 1810], [1240, 1900]], "Bushehr", "Sepidan"),
  way("Rahmat Boulevard", "بلوار رحمت", "highway", [[500, 1056], [576, 1078], [646, 1130], [738, 1166], [834, 1184], [934, 1240], [1040, 1272], [1130, 1326], [1210, 1374], [1262, 1382], [1318, 1346], [1388, 1300], [1418, 1238], [1432, 1180], [1434, 1132]]),
  way("Isfahan Road", "جاده اصفهان", "highway", [[1262, -40], [1244, 40], [1186, 110], [1168, 180], [1122, 208], [1112, 300], [1132, 380], [1138, 470], [1178, 536], [1222, 590], [1240, 652], [1214, 712], [1184, 752], [1152, 790], [1150.4, 806]], undefined, "Isfahan"),
  way("Haft Tanan Boulevard", "بلوار هفت‌تنان", "boulevard", [[1208, 879], [1226, 906], [1240, 946], [1286, 996], [1330, 1042], [1384, 1096], [1434, 1132], [1508, 1192], [1556, 1218], [1592, 1282], [1690, 1318], [1728, 1360], [1712, 1408], [1676, 1480], [1660, 1572], [1592, 1656], [1535, 1700]]),
  way("Hafezieh Avenue", "خیابان حافظیه", "avenue", [[1081, 879], [1036, 890], [968, 872], [890, 842], [822, 806]]),
  way("Lotf Ali Khan Street", "خیابان لطفعلی‌خان", "avenue", [[1138.5, 965], [1140, 1004], [1148, 1062], [1132, 1110], [1094, 1184], [1102, 1240], [1130, 1326], [1164, 1420], [1250, 1500], [1330, 1560], [1404, 1600]]),
  way("Jomhuri Boulevard", "بلوار جمهوری", "avenue", [[880, 756], [924, 742], [986, 752], [1060, 780], [1112, 804], [1152, 790]]),
  way("Haeri Boulevard", "بلوار حائری", "boulevard", [[290, -40], [382, 60], [446, 108], [484, 172], [530, 214], [532, 286], [566, 350], [622, 418], [650, 500], [698, 580], [768, 648], [838, 692], [866, 730], [880, 756]], undefined, "Marvdasht"),
  way("Eram Street", "خیابان ارم", "avenue", [[880, 756], [846, 778], [822, 806], [820, 866]]),
  way("Farhangshahr Boulevard", "بلوار فرهنگ‌شهر", "avenue", [[214, 300], [262, 372], [288, 452], [294, 560], [302, 650], [322, 722], [358, 760]]),
  way("Pasdaran Boulevard", "بلوار پاسداران", "boulevard", [[292, 830], [322, 800], [358, 760], [402, 806], [460, 858], [506, 900], [548, 946], [534, 1010], [508, 1062], [500, 1106], [462, 1160], [438, 1170]]),
  way("Maaliabad Boulevard", "بلوار معالی‌آباد", "boulevard", [[190, -40], [236, 30], [278, 112], [324, 176], [372, 226], [416, 288], [446, 316], [430, 372], [396, 430], [404, 520], [444, 582], [512, 628], [540, 620]], undefined, "Sadra"),
  way("Shariati Boulevard", "بلوار شریعتی", "avenue", [[262, 372], [318, 372], [380, 348], [446, 316]]),
  way("Vokala Boulevard", "بلوار وکلا", "avenue", [[358, 760], [392, 712], [450, 670], [540, 620], [592, 582], [650, 562], [698, 580]]),
  way("Motahari Boulevard", "بلوار مطهری", "avenue", [[460, 858], [488, 832], [548, 824], [606, 808], [660, 788], [698, 734]]),
  way("Qasrodasht Street", "خیابان قصردشت", "avenue", [[512, 628], [526, 676], [508, 726], [544, 772], [606, 808], [640, 852], [704, 884], [768, 902], [828, 936], [894, 958], [978, 956]]),
  way("Afif Abad Street", "خیابان عفیف‌آباد", "avenue", [[660, 788], [690, 834], [704, 884], [690, 948], [668, 996], [660, 1052]]),
  way("Sattar Khan Street", "خیابان ستارخان", "avenue", [[506, 900], [570, 890], [640, 852]]),
  way("Mollasadra Street", "خیابان ملاصدرا", "avenue", [[820, 866], [792, 884], [768, 902], [756, 962], [784, 1020], [785, 1088]]),
  way("Amir Kabir Boulevard", "بلوار امیرکبیر", "boulevard", [[-60, 922], [50, 946], [130, 968], [220, 962], [322, 960], [400, 980], [470, 996], [534, 1010], [660, 1052], [785, 1088]], undefined, "Kazerun"),
  way("Dastghaib Street", "خیابان دستغیب", "avenue", [[785, 1088], [842, 1064], [900, 1072], [960, 1088], [1022, 1112], [1078, 1106], [1132, 1110]]),
  way("Kazerun Gate Street", "خیابان دروازه کازرون", "avenue", [[918, 922], [902, 990], [912, 1034], [900, 1072], [886, 1128], [834, 1184]]),
  way("Edalat Boulevard", "بلوار عدالت", "avenue", [[785, 1088], [744, 1130], [738, 1166], [724, 1214], [706, 1300], [700, 1376], [684, 1440], [650, 1520], [668, 1600], [742, 1660]]),
  way("Modarres Boulevard", "بلوار مدرس", "boulevard", [[1148, 1062], [1206, 1096], [1258, 1132], [1304, 1178], [1362, 1210], [1418, 1238], [1494, 1290], [1570, 1332], [1690, 1410], [1790, 1462], [1880, 1500]], "Sarvestan"),
  way("Fazilat Street", "خیابان فضیلت", "avenue", [[1383, 996], [1330, 1042], [1290, 1090], [1258, 1132], [1210, 1164]]),
  way("Bustan Street", "خیابان بوستان", "avenue", [[1240, 946], [1212, 984], [1190, 1026], [1148, 1062]]),
  way("Saadi Boulevard", "بلوار سعدی", "avenue", [[1286, 996], [1308, 956], [1356, 936], [1420, 926], [1472, 884], [1496, 842]]),
  way("Douran Boulevard", "بلوار دوران", "avenue", [[1400, 1470], [1482, 1420], [1510, 1376], [1570, 1332], [1592, 1282]]),
  way("Parvin Etesami Boulevard", "بلوار پروین اعتصامی", "avenue", [[1482, 1420], [1508, 1486], [1542, 1534], [1566, 1600], [1592, 1656]]),
  way("Shiroudi Boulevard", "بلوار شیرودی", "avenue", [[1404, 1600], [1465, 1585], [1504, 1552], [1542, 1534]]),
  way("Eastern Bypass", "کنارگذر شرقی", "highway", [[1222, 590], [1286, 592], [1350, 622], [1420, 640], [1500, 612], [1590, 624], [1690, 592], [1880, 602]], "Kerman"),
  way("Derak Mountain Road", "جاده کوه دراک", "mountain", [[248, 540], [206, 520], [182, 552], [196, 592], [168, 622], [142, 588], [152, 546], [128, 514], [108, 548], [118, 588], [92, 622]]),
  way("Babakuhi Mountain Road", "جاده باباکوهی", "mountain", [[986, 752], [980, 722], [1010, 700], [1046, 714], [1062, 690], [1034, 668], [998, 674], [974, 650], [992, 624], [1026, 634], [1040, 616]]),
  way("Chehel Maqam Road", "جاده چهل‌مقام", "mountain", [[1420, 926], [1398, 878], [1364, 862], [1382, 836], [1352, 816], [1322, 832], [1300, 808], [1322, 786], [1352, 790]]),
  way("Mianrud Road", "جاده میانرود", "rural", [[600, 1318], [586, 1362], [560, 1408], [566, 1462], [540, 1510], [592, 1562], [668, 1600]]),
  way("Khoramshahr Road", "جاده خرمشهر", "rural", [[804, 1400], [796, 1470], [766, 1530], [746, 1590], [742, 1660], [712, 1740], [690, 1900]], "Firuzabad"),
  way("Goldasht Road", "جاده گلدشت", "rural", [[130, 968], [116, 910], [160, 872], [210, 854], [252, 862], [292, 830]]),
  way("Orchard Lane", "کوچه‌باغ قصردشت", "rural", [[444, 582], [452, 640], [450, 670], [470, 730], [508, 726], [560, 700], [598, 712], [660, 788]]),
  way("Kaftarak Road", "جاده کفترک", "rural", [[1728, 1360], [1770, 1330], [1822, 1322], [1880, 1290]], "Kharameh"),
  way("Riverside Road", "جاده ساحلی", "rural", [[334, 1030], [280, 1060], [300, 1130], [352, 1180], [378, 1238], [440, 1282], [500, 1246]]),
  way("Soltanabad Road", "جاده سلطان‌آباد", "rural", [[1090, 1716], [1040, 1700], [980, 1690], [920, 1650], [840, 1640], [742, 1660]]),
];
/** Roundabouts: middle, radius of the island and of the whole circle in metres. */
export const rounds = ([["Falakeh Gaz", 785, 1088, 11, 21], ["Moallem Square", 358, 760, 13, 24], ["Namazi Square", 820, 866, 9, 18], ["Daneshjoo Square", 822, 806, 6, 14], ["Eram Square", 880, 756, 7, 16], ["Valiasr Square", 1148, 1062, 11, 22], ["Gol-e Sorkh Square", 1465, 1585, 13, 25], ["Haft Tanan Square", 1240, 946, 5, 13],
  ["Motahari Square", 460, 858, 7, 16], ["Parseh Square", 500, 1106, 6, 15], ["Mirzaye Shirazi Square", 446, 316, 9, 19], ["Sardaran Square", 1418, 1238, 12, 23], ["Kuzehgari Square", 1130, 1326, 8, 18], ["Shohada Square", 1570, 1332, 6, 15], ["Edalat Square", 738, 1166, 8, 18], ["Afif Abad Square", 704, 884, 4, 11]] as const)
  .map(([name, u, v, island, r]) => { const [x, z] = sheet(u, v); return { name, x, z, island, r }; });

// 3. The neighbourhoods --------------------------------------------------------------------------------------------------

/** old: winding lanes and dead ends. modern: straight blocks. leafy: villas and trees. hill: streets along the slope. worker: small plots. village: a few lanes among fields. garden: walled orchards with a house here and there. */
export type Quarter = "old" | "modern" | "leafy" | "hill" | "worker" | "village" | "garden";
interface Habit { /** Distance between streets one way and the other. */ gap: [number, number]; half: number; lot: [number, number]; deep: number; /** How crooked, how often a street ends at the next one, and how long it may grow. */ bend: number; stop: number; long: number; full: number }
export const habits: Record<Quarter, Habit> = {
  old: { gap: [31, 40], half: 1.5, lot: [8, 12], deep: 11, bend: 0.62, stop: 0.62, long: 130, full: 0.97 },
  modern: { gap: [43, 92], half: 3.5, lot: [12, 17], deep: 14, bend: 0.05, stop: 0.1, long: 520, full: 0.94 },
  leafy: { gap: [46, 84], half: 3.5, lot: [14, 20], deep: 13, bend: 0.2, stop: 0.3, long: 300, full: 0.84 },
  hill: { gap: [36, 62], half: 2.5, lot: [9, 13], deep: 10, bend: 0.3, stop: 0.42, long: 220, full: 0.88 },
  worker: { gap: [35, 66], half: 2.6, lot: [8, 12], deep: 11, bend: 0.16, stop: 0.3, long: 260, full: 0.93 },
  village: { gap: [40, 48], half: 2, lot: [10, 16], deep: 11, bend: 0.55, stop: 0.5, long: 110, full: 0.6 },
  garden: { gap: [84, 120], half: 2, lot: [26, 44], deep: 26, bend: 0.5, stop: 0.5, long: 260, full: 0.42 },
};
export interface Area { name: string; persian: string; x: number; z: number; r: number; kind: Quarter; /** Degrees by which straight streets are turned. */ turn: number }
const area = (name: string, persian: string, u: number, v: number, r: number, kind: Quarter, turn = 0): Area => { const [x, z] = sheet(u, v); return { name, persian, x, z, r: r * SCALE, kind, turn: (turn * Math.PI) / 180 }; };
export const areas: Area[] = [
  area("Golestan Town", "شهرک گلستان", 236, 118, 92, "modern", 58), area("Maaliabad", "معالی‌آباد", 372, 420, 118, "modern", 12), area("Farhangshahr", "فرهنگ‌شهر", 324, 556, 96, "leafy", 4), area("Shahrak-e Arian", "شهرک آرین", 440, 232, 60, "leafy", 50),
  area("Qasrodasht", "قصردشت", 540, 716, 104, "garden", 30), area("Pasdaran", "پاسداران", 398, 872, 92, "modern", 45), area("Sattar Khan", "ستارخان", 576, 868, 76, "leafy", 8), area("Zargari", "زرگری", 632, 766, 56, "leafy", 60), area("Derak", "دراک", 206, 690, 66, "hill"),
  area("Afif Abad", "عفیف‌آباد", 648, 906, 84, "leafy", 20), area("Mollasadra", "ملاصدرا", 762, 860, 82, "modern", 28), area("Abivardi", "ابیوردی", 772, 742, 78, "hill"), area("Chanchaneh", "چنچنه", 944, 790, 76, "hill"), area("Kuhsar-e Mahdi", "کوهسار مهدی", 968, 716, 50, "hill"),
  area("Rahmat Abad", "رحمت‌آباد", 830, 970, 88, "modern", 32), area("Amir Kabir", "امیرکبیر", 592, 984, 92, "worker", 16), area("Bahonar", "باهنر", 610, 1096, 66, "worker", 18), area("Shahrak-e Mobasat", "شهرک مبعث", 414, 1008, 62, "worker", 14),
  area("Sang-e Siah", "سنگ سیاه", 978, 1026, 84, "old"), area("Lab-e Ab", "لب آب", 1052, 1150, 82, "old"), area("Sar-e Dozak", "سردزک", 1086, 1068, 76, "old"), area("Kazerun Gate", "دروازه کازرون", 880, 1112, 70, "old"),
  area("Haft Tanan", "هفت‌تنان", 1232, 872, 58, "hill"), area("Delgosha", "دلگشا", 1246, 1010, 80, "worker", 48), area("Fazilat", "فضیلت", 1344, 1100, 74, "worker", 42), area("Saadi", "سعدی", 1398, 924, 66, "worker", 0), area("Shahrak-e Saadi", "شهرک سعدی", 1508, 864, 62, "hill"),
  area("Adel Abad", "عادل‌آباد", 742, 1282, 106, "modern", 14), area("Ghahramanan", "قهرمانان", 610, 1222, 70, "worker", 30), area("Shahrak-e Valiasr", "شهرک ولیعصر", 1040, 1218, 88, "worker", 26), area("Shahrak-e Golha", "شهرک گل‌ها", 960, 1348, 70, "leafy", 34),
  area("Modarres", "مدرس", 1262, 1206, 92, "worker", 58), area("Podonak", "پودنک", 1452, 1348, 82, "worker", 32), area("Douran", "دوران", 1470, 1488, 72, "modern", 60), area("Abunasr", "ابونصر", 1650, 1290, 46, "worker", 25), area("Minoo", "مینو", 1600, 1476, 56, "leafy", 70), area("Zerehi", "زرهی", 1232, 1310, 52, "modern", 60),
  area("Mianrud", "میانرود", 548, 1466, 38, "village"), area("Soltanabad", "سلطان‌آباد", 742, 1650, 44, "village"), area("Goldasht", "گلدشت", 174, 896, 44, "village"), area("Kaftarak", "کفترک", 1806, 1336, 34, "village"), area("Dudman", "دودمان", 1640, 1806, 38, "village"), area("Akbarabad", "اکبرآباد", 1150, 260, 36, "village"), area("Chenar Rahdar", "چنار راهدار", 100, 966, 34, "village"),
];
/** The neighbourhood of a place and how deep inside it lies: 0 on its edge, 1 in the middle. The edges are ragged. */
export function areaAt(x: number, z: number) {
  let best: Area | undefined, deep = 0;
  for (const a of areas) {
    const d = Math.hypot(x - a.x, z - a.z);
    if (d > a.r * 1.85) continue;
    // Near the middle of the city the neighbourhoods have grown together; further out open land lies between them
    const w = 1 - d / (a.r * (1.1 + 0.32 * Math.max(0, 1 - Math.hypot(a.x + 150, a.z - 200) / 1250) + 0.3 * noise(x, z, 130, 7) + 0.12 * noise(x, z, 45, 8)));
    if (w > deep) { deep = w; best = a; }
  }
  return best && { area: best, deep };
}

/** Everything built by hand, with its size and turn. The old streets round Hafezieh, with the bazaar, the Arg and the hotel, stay as they are. */
export interface Site { name: string; persian: string; x: number; z: number; width: number; depth: number; turn: number; kind: "core" | "garden" | "landmark" | "airport" }
const site = (name: string, persian: string, u: number, v: number, width: number, depth: number, degrees: number, kind: Site["kind"]): Site => { const [x, z] = sheet(u, v); return { name, persian, x, z, width, depth, turn: (degrees * Math.PI) / 180, kind }; };
export const sites: Site[] = [
  { name: "Hafezieh", persian: "حافظیه", x: 15, z: -18, width: 196, depth: 160, turn: 0, kind: "core" }, { name: "Vakil Bazaar", persian: "بازار وکیل", x: 15, z: 106.5, width: 196, depth: 89, turn: 0, kind: "core" },
  site("Quran Gate", "دروازه قرآن", 1174, 764, 22, 12, 40, "landmark"), site("Eram Garden", "باغ ارم", 906, 792, 44, 64, 20, "garden"), site("Azadi Park", "پارک آزادی", 1016, 830, 101, 118, -12, "garden"), site("Shah Cheragh", "شاهچراغ", 1056, 1062, 92, 66, -28, "landmark"), site("Nasir al-Mulk", "نصیرالملک", 1106, 1080, 29, 25, -28, "landmark"),
  site("Tomb of Saadi", "آرامگاه سعدی", 1384, 962, 70, 80, 90, "garden"), site("Persian Gulf Complex", "مجتمع خلیج فارس", 372, 300, 54, 72, 42, "landmark"), site("Farhangshahr Park", "پارک فرهنگ‌شهر", 322, 520, 54, 56, 3, "garden"), site("Shahid Dastghaib Airport", "فرودگاه شهید دستغیب", 1374, 1656, 120, 80, -58, "airport"), site("Afif Abad Garden", "باغ عفیف‌آباد", 648, 926, 74, 96, 14, "garden"), site("Delgosha Garden", "باغ دلگشا", 1288, 936, 58, 66, 48, "garden"),
];
export const runway = { line: trail([[1210, 1560], [1500, 1860]]), half: 24 };

// 4. The side streets ----------------------------------------------------------------------------------------------------

const CELL = 2, GW = Math.ceil((EXTENT.x1 - EXTENT.x0) / CELL), GH = Math.ceil((EXTENT.z1 - EXTENT.z0) / CELL);
/** What stands on each square of two metres: 0 nothing, 1 road with pavement, 2 river, 3 a place of its own, 4 a building. */
const taken = new Uint8Array(GW * GH);
const square = (x: number, z: number) => { const i = Math.floor((x - EXTENT.x0) / CELL), k = Math.floor((z - EXTENT.z0) / CELL); return i < 0 || k < 0 || i >= GW || k >= GH ? -1 : k * GW + i; };
export const useOf = (x: number, z: number) => { const at = square(x, z); return at < 0 ? 3 : taken[at]; };
function disc(x: number, z: number, r: number, what: number) { for (let dz = -r; dz <= r; dz += 1.4) for (let dx = -r; dx <= r; dx += 1.4) if (dx * dx + dz * dz <= r * r) { const at = square(x + dx, z + dz); if (at >= 0 && (what === 1 || !taken[at])) taken[at] = what; } }
const turned = (x: number, z: number, turn: number, u: number, v: number): XZ => [x + u * Math.cos(turn) + v * Math.sin(turn), z - u * Math.sin(turn) + v * Math.cos(turn)];
export const outline = ({ x, z, width, depth, turn }: { x: number; z: number; width: number; depth: number; turn: number }): XZ[] => ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([s, t]) => turned(x, z, turn, (s * width) / 2, (t * depth) / 2));
function over(rect: { x: number; z: number; width: number; depth: number; turn: number }, visit: (at: number, x: number, z: number) => boolean | void) {
  const { x, z, width, depth, turn } = rect, n = Math.ceil(width / 1.9), m = Math.ceil(depth / 1.9);
  for (let i = 0; i <= n; i++) for (let k = 0; k <= m; k++) { const [px, pz] = turned(x, z, turn, (i / n - 0.5) * width, (k / m - 0.5) * depth); if (visit(square(px, pz), px, pz)) return true; }
  return false;
}
const PAVE = (half: number) => (half > 3 ? 3 : half > 2.2 ? 1.6 : 0.4);
for (const { line, half } of rivers) for (const [x, z] of line) disc(x, z, half + 7, 2);
for (const { line, half } of mains) for (const [x, z] of line) disc(x, z, half + PAVE(half), 1);
for (const { x, z, r } of rounds) disc(x, z, r + 3, 1);
for (const s of sites) over({ ...s, width: s.width + 11, depth: s.depth + 11 }, (at) => void (at >= 0 && !taken[at] && (taken[at] = 3)));
for (const [x, z] of curve(runway.line, 8)) disc(x, z, runway.half + 30, 3);

// Streets grow like branches. Each main road sends out side streets on both sides, and these send out more. A street follows
// the grain of its neighbourhood and of the slope, and ends where it meets another one, leaves the neighbourhood or simply stops.
interface Track { x: number; z: number; dx: number; dz: number; way: number; half: number }
const HASH = 24, tracks = new Map<number, Track[]>(), keyOf = (x: number, z: number) => Math.floor((x - EXTENT.x0) / HASH) * 4096 + Math.floor((z - EXTENT.z0) / HASH);
const record = (line: XZ[], id: number, half: number) => line.forEach(([x, z], i) => {
  const [ax, az] = line[Math.max(0, i - 1)], [bx, bz] = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az) || 1, key = keyOf(x, z), track = { x, z, dx: (bx - ax) / l, dz: (bz - az) / l, way: id, half };
  const list = tracks.get(key);
  if (list) list.push(track); else tracks.set(key, [track]);
});
function* around(x: number, z: number, r: number) {
  for (let i = -Math.ceil(r / HASH); i <= Math.ceil(r / HASH); i++) for (let k = -Math.ceil(r / HASH); k <= Math.ceil(r / HASH); k++) for (const t of tracks.get(keyOf(x + i * HASH, z + k * HASH)) ?? []) if (Math.hypot(t.x - x, t.z - z) < r) yield t;
}
/** Direction of the streets at a place, one of four at right angles, given how it was going. */
function grain(x: number, z: number, going: number, { kind, turn }: Area) {
  const { bend } = habits[kind];
  let own = turn, weight = 1;
  if (kind === "hill" || kind === "village") { const [sx, sz] = slope(x, z); if (Math.hypot(sx, sz) > 0.015) own = Math.atan2(-sx, sz); }
  else if (kind === "old") own = 0.5 + 1.3 * noise(x, z, 170, 11);
  let c = Math.cos(4 * own), s = Math.sin(4 * own);
  // Next to a main road the streets square up to it
  let close: Track | undefined, d = 70;
  for (const t of around(x, z, 70)) if (t.way < mains.length && Math.hypot(t.x - x, t.z - z) < d) { d = Math.hypot(t.x - x, t.z - z); close = t; }
  if (close) { const a = Math.atan2(close.dz, close.dx), w = 1.6 * (1 - d / 70); c += w * Math.cos(4 * a); s += w * Math.sin(4 * a); weight += w; }
  const angle = Math.atan2(s, c) / 4 + bend * noise(x, z, 38, 12);
  return angle + Math.round((going - angle) / (Math.PI / 2)) * (Math.PI / 2);
}
const fits = (x: number, z: number) => { const at = useOf(x, z), slopeHere = steep(x, z); return at !== 2 && at !== 3 && slopeHere < 0.3; };
export const streets: Way[] = [];
{
  const rnd = random(1398), STEP = 5, queue: { way: Way; id: number; depth: number }[] = mains.filter(({ kind }) => kind !== "mountain").map((w) => ({ way: w, id: mains.indexOf(w), depth: 0 }));
  mains.forEach((w, i) => record(w.line, i, w.half));
  const grow = (x: number, z: number, going: number, from: number, home: Area, depth: number) => {
    const habit = habits[home.kind], line: XZ[] = [[x, z]], long = habit.long * (0.45 + rnd() * 0.75), alley = home.kind === "old" ? (depth < 1 && rnd() < 0.4 ? 2.4 : habit.half) : depth > 2 && rnd() < 0.3 ? Math.min(habit.half, 2) : habit.half;
    let dead = true, last = from, crossed = 0;
    for (let run = 0; run < long; run += STEP) {
      going = grain(x, z, going, home);
      const nx = x + Math.cos(going) * STEP, nz = z + Math.sin(going) * STEP, here = areaAt(nx, nz);
      if (!here || !fits(nx, nz)) break;
      let hit: Track | undefined, tight = false;
      for (const t of around(nx, nz, habit.gap[0] * 0.72)) {
        const d = Math.hypot(t.x - nx, t.z - nz), along = Math.abs(t.dx * Math.cos(going) + t.dz * Math.sin(going));
        if (t.way !== last && d < Math.max(STEP * 0.75, t.half) && along < 0.75 && (!hit || d < Math.hypot(hit.x - nx, hit.z - nz))) hit = t;
        else if (t.way !== from && along > 0.8 && d > STEP && run > 0) tight = true;
      }
      if (hit) { last = hit.way; line.push([hit.x, hit.z]); x = hit.x; z = hit.z; crossed = line.length; if (hit.way < mains.length || rnd() < habit.stop) { dead = false; break; } continue; }
      if (tight) break;
      line.push([nx, nz]);
      x = nx; z = nz;
    }
    // Outside the old lanes few streets run on past the last crossing
    if (dead && crossed > 1 && home.kind !== "old" && home.kind !== "village" && rnd() < 0.85) { line.length = crossed; dead = false; }
    if ((line.length - 1) * STEP < (dead ? 24 : 12)) return;
    const kind = alley < 2.2 ? "alley" : "street", grown: Way = { name: "", persian: "", kind, half: alley, line, dead }, id = mains.length + streets.length;
    streets.push(grown);
    record(line, id, alley);
    for (let i = 0; i < line.length - 1; i++) for (const t of [0, 0.25, 0.5, 0.75, 1]) disc(line[i][0] + (line[i + 1][0] - line[i][0]) * t, line[i][1] + (line[i + 1][1] - line[i][1]) * t, alley + PAVE(alley), 1);
    queue.push({ way: grown, id, depth: depth + 1 });
  };
  for (let q = 0; q < queue.length; q++) {
    const { way: { line, half }, id, depth } = queue[q];
    const next = [0, 0].map(() => 14 + rnd() * 30);
    let run = 0;
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1], [x, z] = line[i], step = Math.hypot(x - ax, z - az), dir = Math.atan2(z - az, x - ax), here = areaAt(x, z);
      run += step;
      if (!here || here.deep < 0.04) { next[0] = next[1] = run + 12; continue; }
      const habit = habits[here.area.kind], across = depth % 2 ? habit.gap[0] : depth ? habit.gap[1] : habit.gap[0] * 1.15;
      for (const s of [0, 1]) {
        if (run < next[s]) continue;
        const going = dir + (s ? 1 : -1) * (Math.PI / 2), px = x + Math.cos(going) * (half + 9), pz = z + Math.sin(going) * (half + 9);
        // Leave room to streets that run the same way
        let clear = fits(px, pz) && !!areaAt(px, pz);
        for (const t of around(px, pz, habit.gap[0] * 0.8)) if (t.way !== id && Math.abs(t.dx * Math.cos(going) + t.dz * Math.sin(going)) > 0.75) { clear = false; break; }
        if (!clear) { next[s] = run + 6; continue; }
        next[s] = run + across * (0.85 + rnd() * (here.area.kind === "modern" ? 0.15 : 0.6));
        grow(x, z, going, id, here.area, depth);
      }
    }
  }
}

// 5. The buildings -------------------------------------------------------------------------------------------------------

export interface House { x: number; z: number; width: number; depth: number; turn: number; kind: Quarter; /** 0 on a side street, 1 on a main road, where shops belong. */ main: boolean }
export const houses: House[] = [];
/** Farmland outside the neighbourhoods. */
export interface Field { x: number; z: number; width: number; depth: number; turn: number; kind: "orchard" | "wheat" | "fallow" | "greens" }
export const fields: Field[] = [];
{
  const rnd = random(1357);
  const build = ({ line, half, kind: road }: Way, main: boolean) => {
    if (road === "mountain") return;
    for (const s of [-1, 1]) {
      let i = 0, along = 0;
      const place = (): [number, number, number] | undefined => { while (i < line.length - 1) { const l = Math.hypot(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]); if (along <= l) { const t = along / (l || 1); return [line[i][0] + (line[i + 1][0] - line[i][0]) * t, line[i][1] + (line[i + 1][1] - line[i][1]) * t, Math.atan2(line[i + 1][1] - line[i][1], line[i + 1][0] - line[i][0])]; } along -= l; i++; } };
      for (;;) {
        const spot = place();
        if (!spot) break;
        const [x, z, dir] = spot, here = areaAt(x + s * -Math.sin(dir) * (half + 10), z + s * Math.cos(dir) * (half + 10));
        if (!here) { along += 8; continue; }
        const { kind } = here.area, habit = habits[kind], big = main && kind !== "garden" && kind !== "village" ? 1.25 : 1, width = (habit.lot[0] + rnd() * (habit.lot[1] - habit.lot[0])) * big;
        // Towards the edge of town the houses thin out
        if (rnd() > habit.full * Math.min(1, 0.3 + here.deep * 4.5)) { along += width; continue; }
        let done = false;
        for (const deep of [habit.deep * big * (0.9 + rnd() * 0.25), habit.deep * 0.68]) {
          const out = half + PAVE(half) + 2 + deep / 2, house: House = { x: x + Math.cos(dir) * (width / 2) - s * Math.sin(dir) * out, z: z + Math.sin(dir) * (width / 2) + s * Math.cos(dir) * out, width: width - 0.6, depth: deep, turn: -dir, kind, main };
          if (over(house, (at) => at >= 0 && taken[at] > 0 && taken[at] < 4) || over({ ...house, width: house.width - 2.6, depth: deep - 2.2 }, (at, px, pz) => at < 0 || taken[at] !== 0 || steep(px, pz) > 0.32)) continue;
          over(house, (at) => void (taken[at] = 4));
          houses.push(house);
          done = true;
          break;
        }
        along += done ? width : 2;
      }
    }
  };
  mains.filter(({ kind }) => kind !== "highway").forEach((w) => build(w, true));
  streets.forEach((w) => build(w, false));

  // Fields and orchards on flat open land, in rows that follow the nearest river, thinning out into the steppe
  const banks = rivers.flatMap(({ line }) => line.filter((_, i) => i % 8 === 0).map((p, i, all): [XZ, number] => { const q = all[Math.min(all.length - 1, i + 1)], o = all[Math.max(0, i - 1)]; return [p, Math.atan2(q[1] - o[1], q[0] - o[0])]; }));
  for (const pass of [0, 1, 2]) for (let v = EXTENT.z0; v < EXTENT.z1; v += 26) for (let u = EXTENT.x0; u < EXTENT.x1; u += 26) {
    const x = u + rnd() * 24, z = v + rnd() * 24;
    if (taken[square(x, z)] || steep(x, z) > 0.09 || height(x, z) > 34) continue;
    const [bank, dir] = banks.reduce((a, b) => (Math.hypot(b[0][0] - x, b[0][1] - z) < Math.hypot(a[0][0] - x, a[0][1] - z) ? b : a)), wet = Math.hypot(bank[0] - x, bank[1] - z), here = areaAt(x, z), green = here?.area.kind === "garden", town = Math.hypot(x + 150, z - 250) < 620 || (here && here.deep > 0.12 && here.area.kind !== "village");
    if ((town && !green) || rnd() > (green ? 1 : 1.1 - wet / 380 + 0.25 * noise(x, z, 240, 22))) continue;
    for (const size of [[1.15, 0.8, 0.55], [0.75, 0.5], [0.45, 0.3]][pass]) {
      const field = { x, z, width: (38 + rnd() * 34) * size, depth: (30 + rnd() * 26) * size, turn: -dir + noise(x, z, 420, 21) * 0.4, kind: (green || rnd() < 0.36 ? "orchard" : (["wheat", "greens", "fallow", "wheat"] as const)[Math.floor(rnd() * 4)]) as Field["kind"] };
      if (over(field, (at) => at < 0 || taken[at] !== 0)) continue;
      over({ ...field, width: field.width + 1, depth: field.depth + 1 }, (at) => void (at >= 0 && !taken[at] && (taken[at] = 5)));
      fields.push(field);
      break;
    }
  }
}
