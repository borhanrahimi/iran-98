import { cultureBenches, MALL_DOOR } from "./west";
import type { Doing, Place, Say, Society } from "../../characters/society";
import type { Figure } from "../../characters/wardrobe";
import type { Trade } from "../../environment/goods";
import { ERAM } from "./eram";
import { MOSQUE } from "./mosque";
import { benches as parkBenches, PARK } from "./park";
import { ACROSS, crossings, DOWN, ROUND, stretches, type Lot, type Road } from "./plan";
import { QURAN } from "./quran";
import { TOMB } from "./saadi";
import { OUTER, shopsAcross, tradeOf } from "./signs";
import { alongAt, world, type XZ } from "./street";

// Who lives in Shiraz, where they can go and how they talk. What they do with it is up to them, see `characters/society.ts`.

/** Distance of the walking line from the kerb, clear of the trees on one side and the houses on the other. */
const LINE = 2.15;
const round = (a: Road, b: Road) => (a.at === ROUND.x && b.at === ROUND.z) || (a.at === ROUND.z && b.at === ROUND.x);
const lineOf = ({ name, half }: Road) => half + (name === "Boostan" ? 1.95 : LINE);
/** One line along each side of every road, with a corner on both sides of every road it crosses. */
const pavements = [DOWN, ACROSS].flatMap((roads, across) => roads.flatMap((road) => [-1, 1].flatMap((side) => {
  const at = road.at + side * lineOf(road), stops: number[] = [], runs: XZ[][] = [[]], others = crossings.filter(({ down, across: other }) => (across ? other : down) === road).map(({ down, across: other }) => (across ? down : other));
  // Where two roads end in the same corner there is no pavement behind it
  for (const other of others) for (const s of [-1, 1]) if ((s < 0 ? road.from < other.at - other.half - 1 : road.to > other.at + other.half + 1) || (side < 0 ? other.from < road.at - road.half - 1 : other.to > road.at + road.half + 1)) stops.push(other.at + s * (round(road, other) ? 18.2 : lineOf(other)));
  // The Quran Gate stands across the end of its road
  for (const [end, inward] of [[road.name === "Quran Gate" ? -354 : road.from, 1], [road.to, -1]]) if (!others.some(({ at, half }) => Math.abs(at - end) < half + 9)) stops.push(end + inward * 5);
  if (!across && road.from < -226) stops.push(-231, -204.2);
  stops.sort((a, b) => a - b).forEach((stop, i) => {
    // Bridges have no pavement, and nobody walks through the roundabout
    if (i && ((!across && stops[i - 1] < -215 && stop > -215) || (road.at === (across ? ROUND.z : ROUND.x) && Math.abs(stop - (across ? ROUND.x : ROUND.z) - 18.2) < 0.01))) runs.push([]);
    runs.at(-1)!.push(across ? [stop, at] : [at, stop]);
  });
  return runs;
})));

const street = (across: number, from: number, to: number, n = 12): XZ[] => Array.from({ length: n + 1 }, (_, i) => { const z = from + ((to - from) * i) / n; return world(across, alongAt(across, z)); });
const main = (across: number, z: number) => world(across, alongAt(across, z));
/** The old streets around Hafezieh, and the paths of the gardens and squares. */
const paths: XZ[][] = [
  // Main street, east and west pavement, and on to Lotf Ali Khan
  [...street(0.25, -74.15, -40.76, 6), main(-0.55, -39.8), ...street(-0.45, -32.65, 13.2), main(-0.5, 21.8), ...street(0.25, 30, 48, 3), [10.4, 54], [11.2, 58], [11.55, 64]],
  [...street(-15.6, -74.15, 13.2), main(-15.6, 21.8), ...street(-15.6, 30, 48, 3), [-0.75, 64]],
  // The side streets between them and the road to the Quran Gate
  [main(-0.35, 13.2), [19.2, 13.2]], [main(0.25, 21.8), [20.4, 21.8], [27.9, 21.8]], [main(-0.35, -32.65), [19.2, -32.65]], [main(0.25, -40.76), [19.2, -40.76]],
  [main(0.25, -65.5), [10, -65.5], [19.2, -66.05]], [main(0.25, -74.15), [19.2, -74.15]],
  [[19.2, 13.2], [19.2, -32.65], [19.2, -40.76], [19.2, -66.05], [19.2, -74.15], [18.65, -78]], [[27.9, 21.8], [27.9, 12.6], [27.9, -32.65], [27.9, -40.76], [27.9, -66.05], [27.9, -74.15], [28.1, -76.6], [28.95, -78]],
  [[19.2, 13.2], [27.9, 13.2]], [[19.2, -66.05], [27.9, -66.05]], [[19.2, -74.15], [27.9, -74.15]], [main(0.25, -48), [-26.8, -40.5], [-39.3, -36], main(-15.6, -30)],
  // Hafezieh
  [main(-0.35, 9.2), [4, 3], [8, 3], [8.8, -8.6], [6, -9.6], [3.6, -11.4], [2, -14], [2, -20], [4, -24]],
  // Towards the bazaar
  [[10.4, 54], [18.2, 51.6]],
  // Azadi Park
  [[-157.5, 22.6], [-156, 68], [-151.5, 76], [-156, 90], [-156, 116], [-151, 128], [-154, 158], [-157, 161.8]], [[-208.85, 92], [-191.5, 103], [-157, 116]], [[-106.15, 92], [-130, 107], [-156, 116]],
  // Shah Cheragh
  [[-47, 256.15], [-44, 262], [-29, 270], [-29, 291], [-37, 303], [-40, 313], [-45, 320], [-47, 323.85]], [[-37, 303], [-47, 300], [-57, 303], [-65, 291]],
  // Round Falakeh Gaz: across the four streets, and along the circle between them
  ...[-1, 1].flatMap((s): XZ[][] => [
    [[ROUND.x - 6.15, ROUND.z + s * 18.2], [ROUND.x + 6.15, ROUND.z + s * 18.2]], [[ROUND.x + s * 18.2, ROUND.z - 8.15], [ROUND.x + s * 18.2, ROUND.z + 8.15]],
    ...[-1, 1].map((q): XZ[] => [[ROUND.x + s * 6.15, ROUND.z + q * 18.2], [ROUND.x + s * 10.2, ROUND.z + q * 15], [ROUND.x + s * 14, ROUND.z + q * 11.4], [ROUND.x + s * 18.2, ROUND.z + q * 8.15]]),
  ]),
  // The shopping centre and the park of Farhangshahr
  [[-851.85, 92], [-846, 92]], [[-983.85, 207], [-976, 207], [-968, 203], [-960, 202], [-952, 203], [-944, 207]], [[-976, 207], [-968, 213], [-960, 214], [-952, 213], [-944, 207]],
  // Saadi, Eram, Nasir al-Mulk and the Quran Gate
  [[486, 17.5], [498, 21], [521, 22]], [[-278, -192.5], [-276, -183], [-274, -160]], [[66, 323.85], [66, 320]], [[28.95, -349], [30, -352], [31, -355]],
];

const FRONT = (lot: Lot, along: number, out: number, turn = lot.turn) => ({ x: lot.x + Math.cos(lot.turn) * along + Math.sin(lot.turn) * out, z: lot.z - Math.sin(lot.turn) * along + Math.cos(lot.turn) * out, turn });
const lots = stretches.flatMap(({ lots }) => lots), homes: Society["homes"] = [], places: Place[] = [];
/** What a shop is good for, and how people speak of what it sells. */
const TRADES: Record<Trade, [doing: Doing, fa: string, en: string]> = {
  clothes: ["shop", "لباس", "clothes"], bags: ["shop", "کفش", "shoes"], fruit: ["shop", "میوه", "fruit"], spices: ["shop", "زعفرون", "saffron"], toys: ["shop", "اسباب‌بازی", "toys"], bread: ["bread", "نون تازه", "fresh bread"],
  grocer: ["shop", "یه کم خرت و پرت", "a few groceries"], books: ["shop", "کتاب", "books"], flowers: ["shop", "گل", "flowers"], sweets: ["shop", "شیرینی", "pastries"], gold: ["shop", "یه انگشتر", "a ring"], phones: ["shop", "گوشی", "a phone"],
  medicine: ["shop", "دارو", "medicine"], barber: ["shop", "وقت آرایشگاه", "a haircut"], cleaner: ["shop", "لباس‌های اتوشده", "the ironing"], appliances: ["shop", "یه لامپ", "a light bulb"], tea: ["tea", "چایی", "tea"], ices: ["ice", "فالوده", "faloodeh"], oil: ["shop", "روغن ماشین", "engine oil"], repair: ["shop", "ماشین تعمیرشده", "the car from the garage"], estate: ["shop", "یه آپارتمان", "a flat to rent"], grill: ["eat", "کباب", "kebab"],
};
const OPEN: Place["hours"] = [[8.5, 13.2], [15.8, 21.5]], LONG: Place["hours"] = [[8, 22.5]];
for (const lot of lots) {
  const { kind, width, style, shop } = lot, side = style % 2 ? 1 : -1;
  // Houses on the far bank look at the river, where nobody walks
  if (kind === "site" || (lot.z > -235 && lot.z < -220)) continue;
  if (kind === "mosque") { places.push({ doing: "pray", ...FRONT(lot, 0, 0.1), inside: true, room: 40, what: ["مسجد", "the mosque"] }); continue; }
  if (kind === "school") { places.push({ doing: "school", ...FRONT(lot, 0, -0.5), inside: true, room: 400, what: ["مدرسه", "school"] }); continue; }
  if (shop !== undefined) {
    const n = shopsAcross(width), each = width / n;
    for (let i = 0; i < n; i++) {
      // Shutters stay down at some, as in `houses.ts`
      if ((style + i) % 7 === 0) continue;
      const trade = tradeOf(OUTER + shop + i), [doing, fa, en] = TRADES[trade], x = (i + 0.5) * each - width / 2, hours = doing === "shop" ? OPEN : LONG, what: Say = [fa, en], eats = doing === "eat" || doing === "ice";
      places.push(doing === "tea" ? { doing, ...FRONT(lot, x, -0.3), inside: true, room: 6, hours, what }
        : { doing, ...FRONT(lot, x + each * 0.12, eats ? 0.55 : 0.66, eats ? lot.turn : lot.turn + Math.PI), room: 1, hours, what });
      if ((style * 3 + i) % 5 < 2) places.push({ doing: "work", ...FRONT(lot, x - each * 0.3, 0.42, lot.turn), room: 1, hours, what: ["مغازه", "the shop"] });
    }
    continue;
  }
  const door = FRONT(lot, side * width * (kind === "villa" ? 0.22 : 0.08), -0.35);
  if (kind === "modern" && style % 5 === 0) places.push({ doing: "work", ...door, inside: true, room: 12, hours: [[7.8, 15.5]], what: ["اداره", "the office"] });
  else homes.push({ ...door, people: (kind === "modern" ? 2 : 1) + (style % (kind === "old" ? 2 : 3)) + (Math.hypot(lot.x - 10, lot.z) < 240 ? 2 : 0) });
}
for (const { extras } of stretches) for (const { x, z, turn, what } of extras) if (what === "bench") places.push({ doing: "sit", x: x + Math.sin(turn) * 0.42, z: z + Math.cos(turn) * 0.42, turn, seat: 0.45, what: ["نیمکت", "a bench"] });
/** The shops, offices and benches of the older street grid, which the city on real geography does not have. */
export const gridPlaces: ReadonlySet<Place> = new Set(places);
const park: Say = ["پارک آزادی", "Azadi Park"], shrine: Say = ["شاهچراغ", "Shah Cheragh"], hafez: Say = ["حافظیه", "Hafezieh"], saadi: Say = ["سعدیه", "Saadi's tomb"], eram: Say = ["باغ ارم", "Eram Garden"];
/** Several people at once, each on a spot of their own around a point. */
const ring = (doing: Doing, [x, z]: XZ, r: number, n: number, what: Say, fame: number, hours?: Place["hours"]) => {
  for (let i = 0; i < n; i++) { const a = (i * Math.PI * 2) / n + 0.4; places.push({ doing, x: x + Math.sin(a) * r, z: z + Math.cos(a) * r, turn: a + Math.PI + 0.3 * Math.sin(i * 5), what, fame, hours }); }
};
for (const { x, z, side } of parkBenches) places.push({ doing: "sit", x: x - side * 0.42, z, turn: (-side * Math.PI) / 2, seat: 0.46, what: park, fame: 0.35, hours: [[7, 23]] });
ring("stroll", [PARK.foot[0], 117], 2.6, 7, park, 0.5, [[7, 23]]);
ring("visit", [-37, 303], 2.4, 6, shrine, 0.8);
ring("visit", [-57, 303], 2.4, 5, shrine, 0.8);
places.push({ doing: "pray", x: -47, z: 294, turn: Math.PI, inside: true, room: 200, what: shrine, fame: 1 });
ring("visit", [521, 23], 2.2, 5, saadi, 0.9, [[8, 21]]);
ring("visit", ERAM.heart, 1.9, 5, eram, 0.9, [[8, 20]]);
ring("visit", [4, -25.4], 1.6, 4, hafez, 1, [[7.5, 22]]);
ring("visit", [0.6, -17], 1.2, 3, hafez, 1, [[7.5, 22]]);
ring("visit", [31, -354], 1.3, 3, ["دروازه قرآن", "the Quran Gate"], 0.8);
places.push({ doing: "shop", x: MALL_DOOR[0], z: MALL_DOOR[1], turn: Math.PI / 2, inside: true, room: 60, hours: [[9.5, 22.5]], what: ["خلیج فارس", "the Persian Gulf Complex"], fame: 0.9 });
ring("stroll", [-976, 207], 1.6, 4, ["پارک فرهنگ‌شهر", "Farhangshahr Park"], 0.4, [[7, 23]]);
for (const { x, z, turn } of cultureBenches) places.push({ doing: "sit", x: x + Math.sin(turn) * 0.42, z: z + Math.cos(turn) * 0.42, turn, seat: 0.46, what: ["پارک فرهنگ‌شهر", "Farhangshahr Park"], fame: 0.35, hours: [[7, 23]] });
ring("visit", MOSQUE.door, 1.2, 3, ["مسجد صورتی", "the Pink Mosque"], 0.7, [[7.5, 18]]);

// Shop windows of the old streets, between the people who always stand there
const windows: [XZ, XZ, Trade][] = [
  ...([[5, "clothes"], [-4.5, "books"], [-13.2, "grocer"], [-21, "ices"], [-28, "sweets"]] as [number, Trade][]).map(([z, trade]): [XZ, XZ, Trade] => [main(-16.3, z), main(-18, z), trade]),
  ...([[-17, "clothes"], [-11.5, "ices"], [-7.8, "fruit"], [6.5, "sweets"], [12.5, "books"]] as [number, Trade][]).map(([x, trade]): [XZ, XZ, Trade] => [[x, -41.05], [x, -42], trade]),
  ...([[-18, "grocer"], [-9, "clothes"], [-1, "medicine"], [12, "bread"]] as [number, Trade][]).map(([x, trade]): [XZ, XZ, Trade] => [[x, -65.15], [x, -64], trade]),
];
for (const [[x, z], [tx, tz], trade] of windows) { const [doing, fa, en] = TRADES[trade]; places.push({ doing, x, z, turn: Math.atan2(tx - x, tz - z) + (doing === "ice" ? Math.PI : 0), hours: LONG, what: [fa, en], fame: 0.3 }); }

const FIGURES: Figure[] = [
  { model: "shiraz/reza", female: false, ages: ["young", "adult"], parts: { skin: 0xc98753, hair: 0x1f1918, top: 0x8f3d38, bottom: 0x55698a } },
  { model: "shiraz/clerk", female: false, ages: ["adult"], parts: { skin: 0xd2925f, hair: 0x2a2220, top: 0xa9c3da, bottom: 0x4b4f5c, shoes: 0x33282a } },
  { model: "shiraz/student", female: false, ages: ["young"], parts: { skin: 0xd9935f, hair: 0x2e211c, top: 0xd9a441, bottom: 0x3f4a5c } },
  { model: "shiraz/hoodie", female: false, ages: ["young"], parts: { skin: 0xd49160, hair: 0x1d1716, top: 0x3f7d5a, bottom: 0x34373f, shoes: 0xe9e4da } },
  { model: "shiraz/omid", female: false, ages: ["adult"], parts: { skin: 0xcf8d5b, hair: 0x2f211a, top: 0xc9cfb4, bottom: 0x5b4a3d, shoes: 0x3b2a20 } },
  { model: "shiraz/arash", female: false, ages: ["young", "adult"], parts: { skin: 0xd29463, hair: 0x33231b, top: 0x2f3340, bottom: 0x7a6a52, shoes: 0x6b4a30 } },
  { model: "shiraz/mehdi", female: false, ages: ["young", "adult"], parts: { skin: 0xb8784a, hair: 0x16110f, top: 0x7fa6a0, bottom: 0x3a4038, shoes: 0x5c4030 } },
  { model: "shiraz/kaveh", female: false, ages: ["young"], parts: { skin: 0xd6975f, hair: 0x5a3a24, top: 0x7a3b63, bottom: 0x8c95a3, shoes: 0x2b2d33 } },
  { model: "shiraz/babak", female: false, ages: ["young", "adult"], parts: { skin: 0xc58453, hair: 0x201815, top: 0xe0b04e, vest: 0x33302f, bottom: 0x4a5f86, shoes: 0x8a6a4a } },
  { model: "shiraz/sina", female: false, ages: ["young"], parts: { skin: 0xdea06e, hair: 0x6a4528, top: 0x4f7fb5, bottom: 0x2d3036, shoes: 0xe8e2d6 } },
  { model: "shiraz/milad", female: false, ages: ["young"], parts: { skin: 0xcc8c58, hair: 0x7a5230, top: 0xe07b39, bottom: 0x5f6b4e } },
  { model: "shiraz/jamshid", female: false, ages: ["adult"], parts: { skin: 0xb97a4b, hair: 0x191413, top: 0xd8cfbb, bottom: 0x6c6a4d, shoes: 0xe8e2d6 } },
  { model: "shiraz/baba", female: false, ages: ["adult", "old"], parts: { skin: 0xcf8f5e, hair: 0x4a4340, top: 0x55808f, bottom: 0x5a5148, shoes: 0x3a2a20 } },
  { model: "shiraz/nader", female: false, ages: ["adult", "old"], parts: { skin: 0xd59b6c, hair: 0x564b45, top: 0xdfe6ec, vest: 0x7a6a58, bottom: 0x39404d, shoes: 0x4a2f22 } },
  { model: "shiraz/dariush", female: false, ages: ["adult"], parts: { skin: 0xd8a072, hair: 0x3a2d27, top: 0xe9eef4, vest: 0x5c6b5a, bottom: 0x46524a, shoes: 0x3a241a } },
  { model: "shiraz/suit", female: false, ages: ["adult", "old"], parts: { skin: 0xd3966a, hair: 0x77716d, top: 0xf1eee6, vest: 0x3b4458, bottom: 0x363e50, shoes: 0x241c19 } },
  { model: "shiraz/elder", female: false, ages: ["old"], parts: { skin: 0xcf9468, hair: 0xb9b6b2, top: 0xeadfc8, bottom: 0x6b4f3b, shoes: 0x4d3527 } },
  { model: "shiraz/hashem", female: false, ages: ["old"], parts: { skin: 0xbf8154, hair: 0xe6e2dc, top: 0x8c8f86, vest: 0x2f3b4a, bottom: 0x4d4238, shoes: 0x2a201a } },
  { model: "shiraz/kid", female: false, ages: ["child"], parts: { skin: 0xdd9a68, hair: 0x2a1d19, top: 0xd8432f, bottom: 0x41618c } },
  { model: "shiraz/lady", female: true, ages: ["adult"], loose: "coat", parts: { skin: 0xe2a577, hair: 0x2a1f1d, top: 0x2b2c35, bottom: 0x24242b, scarf: 0x212229 } },
  { model: "shiraz/mina", female: true, ages: ["young", "adult"], loose: "coat", parts: { skin: 0xdda072, hair: 0x4a2f22, top: 0x4f7f7c, bottom: 0x39424f, scarf: 0xe6d3b8 } },
  { model: "shiraz/nika", female: true, ages: ["young"], loose: "coat", parts: { skin: 0xe4aa7e, hair: 0x33221d, top: 0xb5626b, bottom: 0x4a5f80, scarf: 0x4b3b55 } },
  { model: "shiraz/sara", female: true, ages: ["young", "adult"], loose: "coat", parts: { skin: 0xe6b08a, hair: 0x5a3626, top: 0xc69a62, bottom: 0x2e3442, scarf: 0xb03a3f, shoes: 0x7a4a30 } },
  { model: "shiraz/leila", female: true, ages: ["young", "adult"], loose: "coat", parts: { skin: 0xe0a679, hair: 0x6a4129, top: 0x34506e, bottom: 0x23262e, scarf: 0xe2a23c, shoes: 0x8a5a3c } },
  { model: "shiraz/zahra", female: true, ages: ["adult"], loose: "coat", parts: { skin: 0xd89a6b, hair: 0x211816, top: 0x8a3f52, bottom: 0x2d2b33, scarf: 0xefe2cf } },
  { model: "shiraz/parisa", female: true, ages: ["young"], loose: "coat", parts: { skin: 0xebb890, hair: 0x8a5a34, top: 0x7d8f5a, bottom: 0x4c4438, scarf: 0xf3efe6, shoes: 0x5a3c2a } },
  { model: "shiraz/taraneh", female: true, ages: ["young", "adult"], loose: "coat", parts: { skin: 0xdc9f70, hair: 0x2a1c18, top: 0xc9774b, bottom: 0x2f3a4c, scarf: 0x2f6f73, shoes: 0xefe7da } },
  { model: "shiraz/mahin", female: true, ages: ["adult", "old"], loose: "coat", parts: { skin: 0xdda377, hair: 0x4a3228, top: 0xa3486a, bottom: 0x3a3340, scarf: 0x3f3a5c, shoes: 0x3a2a30 } },
  { model: "shiraz/shirin", female: true, ages: ["young"], loose: "coat", parts: { skin: 0xf0c199, hair: 0xb07a45, top: 0xe8dcc6, bottom: 0x6b7d92, scarf: 0x8fb0a9, shoes: 0xb9835a } },
  { model: "shiraz/golnar", female: true, ages: ["young", "adult"], loose: "coat", parts: { skin: 0xd99c6f, hair: 0x7a2f22, top: 0xf0e4d0, bottom: 0x8a6a56, scarf: 0x7a4a8a, shoes: 0xc9a24a } },
  { model: "shiraz/roya", female: true, ages: ["adult"], loose: "coat", parts: { skin: 0xe2ab80, hair: 0x2f211b, top: 0x27455c, bottom: 0x1f2a36, scarf: 0x182430 } },
  { model: "shiraz/azam", female: true, ages: ["adult", "old"], loose: "coat", parts: { skin: 0xd49a6e, hair: 0x2a201c, top: 0x4b5a4a, bottom: 0x2c302d, scarf: 0x26302b } },
  { model: "shiraz/chador", female: true, ages: ["adult", "old"], loose: "coat", cloak: true, parts: { skin: 0xdba077, hair: 0x2a201e, top: 0x1c1b22, scarf: 0x4a4450 } },
  { model: "shiraz/nane", female: true, ages: ["old"], loose: "coat", cloak: true, parts: { skin: 0xcf9670, hair: 0xcfcac3, top: 0x4a4f6b, scarf: 0xe8dccb } },
  { model: "shiraz/granny", female: true, ages: ["old"], loose: "coat", parts: { skin: 0xd6a07a, hair: 0xb5b0aa, top: 0x6b5a78, bottom: 0x38343c, scarf: 0xc9b28f, shoes: 0x2a2424 } },
  { model: "shiraz/girl", female: true, ages: ["child"], loose: "coat", parts: { skin: 0xe4aa7e, hair: 0x33221d, top: 0x3f5a86, bottom: 0x2f3c58, scarf: 0xe8e6e2 } },
  { model: "shiraz/bahar", female: true, ages: ["child"], loose: "coat", parts: { skin: 0xe8b184, hair: 0x3a261d, top: 0xe58fa5, bottom: 0x6b7fa8, scarf: 0xfbf6ee } },
];

const pairs = (list: string): Say[] => list.split(",").map((pair) => pair.trim().split(" ") as Say);
export const society: Society = {
  ways: [...pavements, ...paths], homes, places, figures: FIGURES,
  names: {
    women: pairs("نیلوفر Niloofar, مریم Maryam, فاطمه Fatemeh, الهام Elham, سمیرا Samira, نرگس Narges, شیما Shima, پریسا Parisa, لاله Laleh, مهسا Mahsa, سحر Sahar, نگین Negin, رویا Roya, آزاده Azadeh, فرشته Fereshteh, ستاره Setareh, یاسمن Yasaman, هانیه Hanieh, نسرین Nasrin, پروین Parvin, مینو Minoo, زهره Zohreh, ملیحه Maliheh, شبنم Shabnam, ساناز Sanaz, غزل Ghazal, ترانه Taraneh, مژگان Mozhgan, سیما Sima, گلناز Golnaz, اعظم Azam, راضیه Razieh, مهین Mahin, طاهره Tahereh, سارا Sara, نازنین Nazanin"),
    men: pairs("علی Ali, محمد Mohammad, رضا Reza, حسین Hossein, امیر Amir, مهدی Mehdi, سعید Saeed, بهرام Bahram, کامران Kamran, فرهاد Farhad, جواد Javad, حمید Hamid, ناصر Naser, بابک Babak, آرش Arash, سهراب Sohrab, کیان Kian, پیمان Peyman, مجید Majid, داریوش Dariush, یوسف Yousef, اکبر Akbar, اصغر Asghar, منصور Mansour, شهرام Shahram, نوید Navid, پویا Pouya, احسان Ehsan, مسعود Masoud, جلال Jalal, کریم Karim, رامین Ramin, فریدون Fereydoun, هوشنگ Houshang, سینا Sina, ایمان Iman"),
  },
  phrases: {
    here: [["این‌جا", "here"]],
    hello: [["سلام! من {me} هستم.", "Hello! I'm {me}."], ["سلام کاکو! {me}، خوشبختم.", "Hey there, friend! {me}, nice to meet you."], ["سلام علیکم. اسمم {me}ه.", "Good day to you. My name is {me}."], ["بفرما! من {me}ام.", "Yes? I'm {me}."]],
    child: [["سلام! من {me}ام. تو کی هستی؟", "Hi! I'm {me}. Who are you?"], ["سلام! مامانم گفته با غریبه‌ها حرف نزنم!", "Hi! Mum says I shouldn't talk to strangers!"]],
    again: [["به‌به، باز هم شما!", "Well, well, you again!"], ["سلام! دوباره همدیگه رو دیدیم.", "Hello! We meet again."], ["سلام رفیق، چطوری؟", "Hello, my friend. How are you?"], ["این شهر چقدر کوچیکه! سلام.", "What a small town this is! Hello."]],
    witness: [["اون تصادف رو دیدی؟ هنوز دستم می‌لرزه.", "Did you see that crash? My hands are still shaking."], ["یکی داشت مثل دیوونه‌ها رانندگی می‌کرد. تو نبودی که؟", "Somebody was driving like a madman. It wasn't you, was it?"]],
    "go.home": [["دیگه دارم می‌رم خونه.", "I'm on my way home."], ["خسته‌م، می‌رم خونه یه کم استراحت کنم.", "I'm tired. I'm going home for a rest."], ["خونه منتظرم هستن.", "They're waiting for me at home."]],
    "go.work": [["دارم می‌رم سر کار.", "I'm off to work."], ["دیرم شده، باید برم {what}.", "I'm late. I have to get to {what}."]],
    "go.school": [["دارم می‌رم مدرسه.", "I'm going to school."], ["امروز امتحان ریاضی دارم!", "I've got a maths test today!"]],
    "go.shop": [["می‌رم {what} بخرم.", "I'm going to buy {what}."], ["می‌خوام {what} بگیرم، این دور و بر یه جای خوب هست.", "I need {what}. There's a good place around here."], ["دنبال {what} می‌گردم.", "I'm looking for {what}."]],
    "go.bread": [["می‌رم {what} بگیرم، تا داغه می‌چسبه.", "I'm going for {what}. It's best while it's hot."], ["نون تموم کردیم، می‌رم نونوایی.", "We've run out of bread. I'm off to the baker's."]],
    "go.eat": [["گرسنه‌مه، می‌رم یه {what} بزنم.", "I'm hungry. I'm going to have some {what}."], ["بوی {what} تا این‌جا میاد! دارم می‌رم اون‌جا.", "You can smell the {what} from here! That's where I'm going."]],
    "go.ice": [["هوس {what} کردم.", "I fancy some {what}."], ["می‌رم {what} بخورم. تو هم بیا!", "I'm going for {what}. You should come too!"]],
    "go.tea": [["می‌رم یه {what} بخورم و گپ بزنم.", "I'm going for {what} and a chat."], ["یه {what} خستگی رو درمی‌کنه.", "A glass of {what} puts everything right."]],
    "go.sit": [["می‌رم یه کم بشینم، پاهام درد گرفته.", "I'm going to sit down for a bit. My feet hurt."], ["می‌رم یه گوشه بشینم و مردم رو تماشا کنم.", "I'm going to find a seat and watch the world go by."]],
    "go.stroll": [["می‌رم {what} یه قدمی بزنم.", "I'm going for a stroll in {what}."], ["هوا خوبه، می‌رم {what}.", "The weather's nice, so I'm off to {what}."]],
    "go.pray": [["می‌رم {what}، وقت نمازه.", "I'm going to {what}. It's time for prayers."], ["دارم می‌رم {what}. التماس دعا.", "I'm on my way to {what}. Remember me in your prayers."]],
    "go.visit": [["دارم می‌رم {what}، خیلی وقته نرفتم.", "I'm going to {what}. I haven't been in ages."], ["دلم برای {what} تنگ شده بود.", "I've been missing {what}."]],
    "at.home": [["همین‌جا زندگی می‌کنم.", "I live right here."]], "at.work": [["سر کارم، بفرما تو!", "I'm working. Come on in!"], ["امروز مشتری زیاده، خدا رو شکر.", "Plenty of customers today, thank God."], ["بازار یه کم کساده.", "Business is a little slow."]],
    "at.school": [["زنگ تفریحه!", "It's break time!"]], "at.shop": [["دارم {what} می‌بینم. به نظرت کدوم بهتره؟", "I'm looking for {what}. Which do you think is best?"], ["قیمت‌ها رو دیدی؟ چه خبره!", "Have you seen these prices? Goodness!"]],
    "at.bread": [["تو صف نونم. این یکی داغِ داغه.", "I'm queuing for bread. This one's piping hot."]], "at.eat": [["بفرما! این {what} حرف نداره.", "Help yourself! This {what} is unbeatable."], ["جات خالی، خیلی خوشمزه‌ست.", "Wish you'd joined me, it's delicious."]],
    "at.ice": [["{what} با آبلیمو، بهتر از این نمیشه!", "It doesn't get better than {what} with lime!"], ["به‌به، چه {what}ی!", "Mmm, what lovely {what}!"]], "at.tea": [["یه چایی مهمون من!", "Have a tea on me!"]],
    "at.sit": [["نشستم خستگی در کنم.", "I'm just resting my legs."], ["همین‌جا می‌شینم و مردم رو تماشا می‌کنم.", "I like to sit here and watch people."], ["بیا بشین، عجله‌ات چیه؟", "Come and sit down. What's the hurry?"]],
    "at.stroll": [["{what} این وقت روز خیلی قشنگه.", "{what} is lovely at this hour."], ["اومدم یه هوایی بخورم.", "I came out for some fresh air."]], "at.pray": [["قبول باشه.", "May your prayers be accepted."]],
    "at.visit": [["هر بار میام {what} حالم خوب میشه.", "I always feel better after coming to {what}."], ["{what} رو با هیچ جای دنیا عوض نمی‌کنم.", "I wouldn't trade {what} for anywhere in the world."]],
    "need.rest": [["از صبح سر پام، دیگه جون ندارم.", "I've been on my feet since morning. I'm worn out."], ["دیشب اصلاً نخوابیدم.", "I didn't sleep at all last night."]],
    "need.food": [["از گرسنگی دارم ضعف می‌کنم.", "I'm starving."], ["هنوز ناهار نخوردم.", "I still haven't had lunch."], ["دلم یه قرمه‌سبزی می‌خواد!", "I could murder a ghormeh sabzi!"]],
    "need.company": [["خیلی وقته با کسی درست حرف نزدم.", "It's been ages since I had a proper chat."], ["یه شب همه دور هم جمع بشیم.", "Let's all get together one evening."]],
    "need.fun": [["حوصله‌م سر رفته.", "I'm bored stiff."], ["جمعه بریم بیرون شهر؟", "Shall we drive out of town on Friday?"], ["دلم یه سفر می‌خواد.", "I could do with a holiday."]],
    "need.spirit": [["این روزها دلم گرفته.", "I've been feeling low these days."], ["یه فال حافظ بگیریم؟", "Shall we ask Hafez for our fortune?"]], "need.errand": [["یه عالمه خرید دارم.", "I've got so much shopping to do."], ["یخچالمون خالیه.", "Our fridge is empty."]],
    small: [["هوا امروز خیلی خوبه.", "Lovely weather today."], ["ترافیک امروز خیلی بده.", "Traffic's awful today."], ["دیشب بازی رو دیدی؟", "Did you see the match last night?"], ["بچه‌ها خوبن، سلام می‌رسونن.", "The kids are fine. They send their love."], ["کوچه‌مون رو دارن آسفالت می‌کنن.", "They're resurfacing our street."], ["این نارنج‌ها رو ببین، چه بویی!", "Look at these bitter oranges. What a scent!"], ["همسایه‌مون ماشین نو خریده.", "Our neighbour has bought a new car."], ["پسرخاله‌م داره از تهران میاد.", "My cousin's coming from Tehran."]],
    morning: [["صبح خنکیه.", "It's a chilly morning."], ["هنوز صبحونه نخوردم.", "I haven't had breakfast yet."], ["امروز زود بیدار شدم.", "I got up early today."], ["نون تازه با پنیر، صبح رو می‌سازه.", "Fresh bread and cheese make the morning."]],
    night: [["شب‌های شیراز یه چیز دیگه‌ست.", "Nights in Shiraz are something else."], ["هوا داره سرد میشه.", "It's getting cold."], ["چراغ‌های خیابون چقدر قشنگن.", "How pretty the street lights are."], ["شام چی داریم؟", "What's for dinner?"]],
    saw: [["اون تصادف رو دیدی؟ خدا رحم کرد!", "Did you see that crash? What a narrow escape!"], ["یه ماشین همین الان خورد به یه چیزی، چه صدایی!", "A car just hit something. What a noise!"]],
    meet: [["به‌به، {you}! چه عجب!", "Well, if it isn't {you}!"], ["سلام {you}، خوبی؟", "Hello {you}, how are you?"], ["{you}! خیلی وقته ندیدمت.", "{you}! I haven't seen you in ages."], ["سلام {you} جان، چه خبر؟", "Hello {you} dear, what's new?"]],
    stranger: [["ببخشید، این‌جا همیشه این‌قدر شلوغه؟", "Excuse me, is it always this busy here?"], ["چه روز خوبیه، نه؟", "A nice day, isn't it?"], ["شما هم اهل همین محله‌اید؟", "Are you from around here too?"]],
    ask: [["قربونت! کجا می‌ری؟", "Fine, thanks! Where are you off to?"], ["خوبم، تو چی کار می‌کنی؟", "I'm well. What are you up to?"], ["سلامتی. چه خبر از تو؟", "All good. What about you?"]],
    yes: [["آره والا.", "You can say that again."], ["راست می‌گی.", "You're right."], ["ان‌شاءالله.", "God willing."], ["جدی می‌گی؟", "Are you serious?"], ["چه جالب!", "How interesting!"], ["ای بابا!", "Oh dear!"]],
    bye: [["به خونواده سلام برسون.", "Say hello to the family."], ["فعلاً خداحافظ.", "Bye for now."], ["می‌بینمت!", "See you!"], ["مواظب خودت باش.", "Take care of yourself."]],
    buy: [["خسته نباشید. {what} دارید؟", "Hello there. Do you have {what}?"], ["ببخشید، {what} چنده؟", "Excuse me, how much for {what}?"], ["{what} می‌خواستم، لطفاً.", "I'd like {what}, please."]],
    sell: [["بله، بفرمایید. تازه رسیده.", "Of course, here you are. It's just come in."], ["قابل شما رو نداره.", "For you, it's a gift!"], ["چشم، بهترینش رو می‌دم.", "Certainly. I'll give you the best."]],
    take: [["دستتون درد نکنه. همین خوبه.", "Thank you. This one's fine."], ["یه کم تخفیف نمی‌دید؟", "Couldn't you knock a bit off?"], ["عالیه، همین رو می‌برم.", "Perfect, I'll take it."]],
    thanks: [["خدا برکت بده.", "God bless you."], ["به سلامت! باز هم تشریف بیارید.", "Goodbye! Do come again."], ["مبارکتون باشه.", "Enjoy it!"]],
    crash: [["یا خدا!", "Good God!"], ["چی شد؟!", "What happened?!"], ["کسی طوریش نشده؟", "Is anybody hurt?"], ["آقا حواست کجاست؟!", "Watch where you're going!"], ["زنگ بزنید اورژانس!", "Somebody call an ambulance!"]],
    lend: [["بفرما، قابل نداره! فقط مواظبش باش.", "Go ahead, be my guest! Just take care of it."], ["کجا؟! باشه، ولی زود بیارش!", "Where are you off to?! Fine, but bring it back soon!"], ["آروم برون‌ها! هنوز قسطش تموم نشده.", "Drive gently! It isn't paid off yet."]],
    alight: [["ما که هنوز نرسیدیم!", "But we aren't there yet!"], ["خب، بقیه‌ش رو پیاده می‌ریم.", "Well, we'll walk the rest."], ["کرایه‌مون چی می‌شه؟", "What about our fare?"]],
    horn: [["چه خبرته؟!", "What's your problem?!"], ["یواش‌تر!", "Slow down!"], ["ترسیدم!", "You scared me!"], ["بوق نزن بابا!", "Enough with the horn!"]],
  },
};
