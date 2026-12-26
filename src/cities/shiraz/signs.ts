import * as T from "three";
import type { Trade } from "../../environment/goods";
import { at } from "../../environment/kit";
import { floodlit } from "../../environment/night";

const FONT = "'Noto Naskh Arabic', 'Sakkal Majalla', Tahoma, serif";
/** Trade, name and board colours of every shop in the city. No two are alike. The first `STREET_SHOPS` stand in the side streets, the rest along the main street. */
const SHOPS: [trade: Trade, name: string, back: string, ink?: string][] = [
  // Shopping street
  ["clothes", "پوشاک شیراز", "#7a1f3d", "#ffe6b8"], ["ices", "فالوده شیرازی", "#b0305e"], ["fruit", "میوه‌فروشی", "#2c7a35"], ["spices", "عطاری گل‌گاوزبان", "#3f6b3a"],
  ["toys", "اسباب‌بازی بادبادک", "#e0a81c", "#7a2416"], ["sweets", "قنادی یاس", "#f3d9e2", "#8d2350"], ["books", "کتاب‌فروشی حافظ", "#0b6b7d"],
  // Other side streets
  ["grocer", "خواربار همسایه", "#e9e2cf", "#8a2f1c"], ["grill", "جگرکی سر کوچه", "#5a1c16", "#ffd27a"], ["medicine", "داروخانه شفا", "#f4f4ef", "#137a43"],
  ["flowers", "گل‌سرای نرگس", "#5b2f73"], ["barber", "پیرایش مردانه", "#22262d"], ["cleaner", "خشکشویی برف", "#3d8fc4"],
  ["clothes", "مانتو و شال ترمه", "#0f5a5a", "#f7e3c0"], ["bread", "نان بربری", "#c98a3a", "#3a1f10"], ["bags", "کیف و کفش گام", "#2b2a55", "#ffd98a"],
  ["medicine", "داروخانه دکتر بهار", "#d9efe2", "#0f5f6f"], ["gold", "جواهری ماه", "#1d2a3f", "#f0c45a"], ["oil", "تعویض روغن آریا", "#f2c21a", "#1d2430"],
  ["tea", "دمنوش و قهوه", "#6b4a2f", "#f6e2bd"], ["fruit", "میوه‌سرای باغ", "#f0b429", "#2c5a24"], ["books", "نوشت‌افزار مداد", "#c44a7a"],
  // Main street
  ["bread", "نانوایی سنگک", "#8c4a24"], ["clothes", "خیاطی سوزن طلایی", "#2f3a4f", "#f2dfb4"], ["ices", "بستنی سنتی", "#f7ead0", "#b0305e"],
  ["books", "شهر کتاب", "#14505a", "#ffe0a0"], ["grocer", "سوپرمارکت زند", "#1d7a3c"], ["grill", "کبابی کوبیده", "#a3271f"], ["medicine", "داروخانه شبانه‌روزی", "#0f7f5a"],
  ["gold", "طلافروشی زرین", "#2b2320", "#f0c45a"], ["phones", "موبایل پارس", "#1c3f8f"], ["flowers", "گل‌فروشی بنفشه", "#e6dcf0", "#5b2f73"],
  ["bread", "نان تافتون", "#e8cf9f", "#6b3317"], ["clothes", "پیراهن ایرانی", "#8a3a2a", "#f7ecd0"], ["ices", "آبمیوه و هویج", "#e8731f"],
  ["fruit", "بازارچه میوه", "#4f8f2a", "#fff6c8"], ["spices", "ادویه زعفران", "#a8321f", "#ffdc7a"],
  ["toys", "دنیای بچه‌ها", "#2f8fc4", "#fff2a8"], ["barber", "آرایشگاه مدرن", "#d7d2c8", "#2a2d33"], ["sweets", "شیرینی خانگی", "#7a3f5f", "#ffe3ee"],
  ["cleaner", "اتوشویی سپید", "#eef3f6", "#2f6f9f"], ["tea", "چای و قهوه", "#4a2f22"], ["appliances", "لوازم خانگی", "#d8641f"], ["estate", "املاک حافظ", "#26304a", "#ffe27a"],
];
/** Number of the first shop on the main street. */
export const STREET_SHOPS = 22;
export const tradeOf = (index: number) => (index < OUTER ? SHOPS[index] : outerShop(index - OUTER))[0];
/** Shops from this number on belong to the wider city. Their names are made up by trade and owner, and none comes twice. */
export const OUTER = 1000;
const KINDS_OF: Partial<Record<Trade, string[]>> = {
  clothes: ["پوشاک", "بوتیک", "لباس"], bags: ["کیف و کفش", "چرم"], fruit: ["میوه‌فروشی", "تره‌بار"], spices: ["عطاری", "ادویه"], toys: ["اسباب‌بازی"], bread: ["نانوایی", "نان فانتزی", "سنگکی"],
  grocer: ["سوپرمارکت", "خواربار", "هایپر"], books: ["کتاب‌فروشی", "نوشت‌افزار"], flowers: ["گل‌فروشی", "گل‌سرای"], sweets: ["قنادی", "شیرینی‌سرای"], gold: ["جواهری", "گالری طلای"], phones: ["موبایل", "رایانه"],
  medicine: ["داروخانه", "عینک"], barber: ["پیرایش", "آرایشگاه"], cleaner: ["خشکشویی"], appliances: ["لوازم خانگی", "الکتریکی"], tea: ["کافه", "چای‌سرای", "قهوه"], ices: ["بستنی", "آبمیوه"], grill: ["کبابی", "ساندویچ", "رستوران"],
  oil: ["تعویض روغن", "لاستیک"], repair: ["تعمیرگاه", "باتری‌سازی"], estate: ["املاک", "مشاور املاک"],
};
const TRADES = Object.keys(KINDS_OF) as Trade[];
const OWNERS = "مهر سعدی برادران‌احمدی پارس گلستان نسیم آریا کریمی بهاران ستاره ارم دنا رستمی یاس زاگرس رضایی مروارید تخت‌جمشید سپید کوروش مهتاب نوین حسینی سرو نارنج امید قصرالدشت طلوع محمدی باران پرستو جام‌جم صبا شقایق فردوسی نیلوفر دریا رحمتی آفتاب پاسارگاد خیام کاج مینا عباسی سیمرغ آسمان پونه هخامنش شاهین نجفی بلوط ترنج چمران زیتون آذر کیان لاله رحیمی‌نژاد صدف پگاه تندیس معالی‌آباد دلگشا".split(" ").map((name) => name.replaceAll("‌", " "));
function outerShop(i: number): [trade: Trade, name: string, back: string, ink: string] {
  // Neighbours never sell the same, and every owner has one shop of a kind
  const n = TRADES.length, trade = TRADES[(i * 7) % n], round = Math.floor(i / n), kinds = KINDS_OF[trade]!, hue = (i * 137.5) % 360, dark = i % 3 !== 1;
  return [trade, `${kinds[round % kinds.length]} ${OWNERS[(round + TRADES.indexOf(trade) * 5) % OWNERS.length]}`, `hsl(${hue.toFixed(0)} ${30 + (i * 11) % 45}% ${dark ? 20 + ((i * 5) % 20) : 78 + ((i * 3) % 14)}%)`, dark ? ["#fffaf0", "#ffe27a", "#ffd9c0", "#d8f3ef"][i % 4] : `hsl(${((hue + 180) % 360).toFixed(0)} 60% 22%)`];
}
/** How many shops share a house front of this width. */
export const shopsAcross = (width: number) => Math.max(2, Math.round(width / 4));
const COLUMNS = 4, ROWS = SHOPS.length / COLUMNS, BOARD = { width: 512, height: 128 };

const board = (width: number, height: number, draw: (c: CanvasRenderingContext2D) => void) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext("2d")!;
  c.direction = "rtl";
  c.textAlign = "center";
  c.textBaseline = "middle";
  draw(c);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return floodlit(new T.MeshStandardMaterial({ map, roughness: 0.6 }));
};

let boards: T.Material | undefined;
/** Every shop board in one picture, so all of them draw together. */
export const shopBoards = () => (boards ??= board(BOARD.width * COLUMNS, BOARD.height * ROWS, (c) => SHOPS.forEach((shop, i) => letter(c, i, i, shop))));
/** The boards of a run of shops in the wider city, no more than `RUN`. */
const RUN = 32;
export const boardsFrom = (first: number, count: number) => board((BOARD.width / 2) * COLUMNS, (BOARD.height / 2) * (RUN / COLUMNS), (c) => {
  c.scale(0.5, 0.5);
  for (let i = first; i < first + count; i++) letter(c, (i - OUTER) % RUN, i, outerShop(i - OUTER));
});
function letter(c: CanvasRenderingContext2D, slot: number, i: number, [, text, back, ink = "#fffaf0"]: (typeof SHOPS)[number]) {
  const { width: w, height: h } = BOARD;
  c.save();
  c.translate((slot % COLUMNS) * w, Math.floor(slot / COLUMNS) * h);
  c.beginPath();
  c.rect(0, 0, w, h);
  c.clip();
  c.fillStyle = back;
  c.fillRect(0, 0, w, h);
  c.fillStyle = c.strokeStyle = ink;
  // Painters and printers each had their own way with a border
  const way = (i * 3) % 7;
  if (way === 0) { c.lineWidth = 4; c.strokeRect(9, 9, w - 18, h - 18); }
  else if (way === 1) { c.fillRect(0, h - 16, w, 7); c.fillRect(0, 9, w, 7); }
  else if (way === 2) { for (const x of [0, w - 26]) c.fillRect(x, 0, 26, h); }
  else if (way === 3) { c.lineWidth = 3; c.beginPath(); c.roundRect(14, 12, w - 28, h - 24, 40); c.stroke(); }
  else if (way === 4) for (let x = 14; x < w; x += 28) for (const y of [11, h - 11]) { c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); }
  else if (way === 5) for (const x of [44, w - 44]) { c.save(); c.translate(x, h / 2); for (let k = 0; k < 2; k++) { c.rotate(Math.PI / 4); c.fillRect(-15, -15, 30, 30); } c.restore(); }
  else { c.globalAlpha = 0.22; c.beginPath(); c.moveTo(0, h); c.lineTo(150, h); c.lineTo(80, 0); c.lineTo(0, 0); c.fill(); c.globalAlpha = 1; }
  c.font = i % 3 === 1 ? "bold 62px Tahoma, sans-serif" : `bold ${68 + (i % 4) * 4}px ${FONT}`;
  c.fillText(text, w / 2, h / 2 + 2, w - (way === 5 ? 160 : 84));
  c.restore();
}

/** One board, 4 to 1, facing +Z and centred on the given point. */
export function shopBoard(index: number, width: number, x: number, y: number, z: number) {
  const geo = new T.PlaneGeometry(width, width / 4), uv = geo.getAttribute("uv"), i = index < OUTER ? index : (index - OUTER) % RUN, rows = index < OUTER ? ROWS : RUN / COLUMNS;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, ((i % COLUMNS) + uv.getX(k)) / COLUMNS, 1 - (Math.floor(i / COLUMNS) + 1 - uv.getY(k)) / rows);
  return at(geo, x, y, z);
}

/** Red lettering on the stone base of the hotel. */
export const hotelSign = () => Object.assign(board(1024, 384, (c) => {
  c.fillStyle = "#c4231d";
  c.font = `bold 190px "IranNastaliq", "Urdu Typesetting", ${FONT}`;
  c.fillText("هتل بزرگ چمران", 512, 130, 980);
  c.font = "46px Tahoma";
  for (let i = 0; i < 5; i++) c.fillText("★", 332 + i * 90, 262);
  c.direction = "ltr";
  c.font = "600 62px 'Segoe UI', Tahoma, sans-serif";
  c.fillText("Chamran Grand Hotel", 512, 336, 800);
}), { transparent: true, alphaTest: 0.3 });

/** The name over the airport, white on blue-green. */
export const airportSign = () => board(2048, 256, (c) => {
  c.fillStyle = "#14505c";
  c.fillRect(0, 0, 2048, 256);
  c.fillStyle = "#ffffff";
  c.font = `bold 128px ${FONT}`;
  c.fillText("فرودگاه بین‌المللی شهید دستغیب شیراز", 1024, 88, 1960);
  c.direction = "ltr";
  c.font = "600 58px 'Segoe UI', Tahoma, sans-serif";
  c.fillText("SHAHID DASTGHAIB INTERNATIONAL AIRPORT", 1024, 206, 1900);
});

/** Departures in amber on black, with a column for each language. */
export const departureBoard = (flights: { time: string; name: string; persian: string; number: string; open: boolean }[]) => board(2048, 512, (c) => {
  c.fillStyle = "#0d1013";
  c.fillRect(0, 0, 2048, 512);
  c.fillStyle = "#ffc400";
  c.fillRect(0, 0, 2048, 84);
  c.fillStyle = "#14171a";
  c.font = `bold 58px ${FONT}`;
  c.textAlign = "right";
  c.fillText("پروازهای خروجی", 2000, 44);
  c.direction = "ltr";
  c.textAlign = "left";
  c.font = "bold 50px 'Segoe UI', Tahoma, sans-serif";
  c.fillText("DEPARTURES", 48, 44);
  const row = 428 / Math.max(4, flights.length);
  flights.forEach(({ time, name, persian, number, open }, i) => {
    const y = 84 + (i + 0.5) * row;
    c.fillStyle = i % 2 ? "#171c20" : "#1d2328";
    c.fillRect(0, y - row / 2, 2048, row - 4);
    c.fillStyle = "#ffd76a";
    c.direction = "ltr";
    c.textAlign = "left";
    c.font = "600 54px Consolas, 'Courier New', monospace";
    c.fillText(time, 48, y);
    c.fillText(name.toUpperCase(), 260, y, 470);
    c.fillText(number, 770, y);
    c.fillStyle = open ? "#7fe08d" : "#c9a75a";
    c.fillText(open ? "BOARDING" : "SOON", 1100, y);
    c.direction = "rtl";
    c.textAlign = "right";
    c.font = `bold 62px ${FONT}`;
    c.fillText(open ? "سوار شوید" : "به‌زودی", 1640, y);
    c.fillStyle = "#ffd76a";
    c.fillText(persian, 2000, y);
  });
});

export type Way = { persian: string; english: string; arrow: "ahead" | "left" | "right" };
/** Iranian direction sign, 2 to 1, with one line for each destination. City signs are blue, those to the sights orange. */
export const roadSign = (ways: Way[], paint = "#1553a5") => board(1024, 512, (c) => {
  c.fillStyle = "#f7f8fa";
  c.fillRect(0, 0, 1024, 512);
  c.fillStyle = paint;
  c.beginPath();
  c.roundRect(14, 14, 996, 484, 34);
  c.fill();
  c.fillStyle = c.strokeStyle = "#ffffff";
  const h = 484 / ways.length;
  ways.forEach(({ persian, english, arrow }, i) => {
    const y = 14 + (i + 0.5) * h;
    if (i) c.fillRect(40, 12 + i * h, 944, 5);
    c.textAlign = "right";
    c.direction = "rtl";
    c.font = `bold 104px ${FONT}`;
    c.fillText(persian, 960, y - 26, 640);
    c.direction = "ltr";
    c.font = "bold 46px Arial, sans-serif";
    c.fillText(english, 960, y + 66, 640);
    c.save();
    c.translate(160, y);
    c.rotate({ ahead: 0, right: Math.PI / 2, left: -Math.PI / 2 }[arrow]);
    c.beginPath();
    for (const [x, q] of [[0, -84], [62, -14], [21, -14], [21, 84], [-21, 84], [-21, -14], [-62, -14]]) c.lineTo(x, q);
    c.fill();
    c.restore();
  });
});

/** A long name board in two languages on one colour. */
export const signBoard = (persian: string, english: string, paint: string, ink: string) => board(1536, 256, (c) => {
  c.fillStyle = paint;
  c.fillRect(0, 0, 1536, 256);
  c.fillStyle = ink;
  c.font = `bold 132px ${FONT}`;
  c.fillText(persian, 768, 92, 1440);
  c.direction = "ltr";
  c.font = "600 58px 'Segoe UI', Tahoma, sans-serif";
  c.fillText(english, 768, 206, 1440);
});
