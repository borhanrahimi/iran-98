import * as T from "three";
import type { Trade } from "./goods";
import { at } from "./kit";
import { floodlit } from "./night";

const FONT = "'Noto Naskh Arabic', 'Sakkal Majalla', Tahoma, serif";
/** Trade, name and board colours of every shop in the city. No two are alike. The first `STREET_SHOPS` stand in the side streets, the rest along the main street. */
const SHOPS: [trade: Trade, name: string, back: string, ink?: string][] = [
  // Shopping street
  ["clothes", "پوشاک شیراز", "#7a1f3d", "#ffe6b8"], ["ices", "فالوده شیرازی", "#b0305e"], ["fruit", "میوه و تره‌بار", "#2c7a35"], ["spices", "عطاری گل‌گاوزبان", "#3f6b3a"],
  ["toys", "اسباب‌بازی بادبادک", "#e0a81c", "#7a2416"], ["sweets", "قنادی یاس", "#f3d9e2", "#8d2350"], ["books", "کتاب‌فروشی حافظ", "#0b6b7d"],
  // Other side streets
  ["grocer", "خواربار همسایه", "#e9e2cf", "#8a2f1c"], ["grill", "جگرکی سر کوچه", "#5a1c16", "#ffd27a"], ["medicine", "داروخانه شفا", "#f4f4ef", "#137a43"],
  ["flowers", "گل‌سرای نرگس", "#5b2f73"], ["barber", "پیرایش مردانه", "#22262d"], ["cleaner", "خشکشویی برف", "#3d8fc4"],
  ["clothes", "مانتو و شال ترمه", "#0f5a5a", "#f7e3c0"], ["bread", "نان بربری", "#c98a3a", "#3a1f10"], ["bags", "کیف و کفش گام", "#2b2a55", "#ffd98a"],
  ["medicine", "داروخانه دکتر بهار", "#d9efe2", "#0f5f6f"], ["gold", "جواهری ماه", "#1d2a3f", "#f0c45a"], ["phones", "موبایل سیب", "#dfe6f2", "#1c3f8f"],
  ["tea", "دمنوش و قهوه", "#6b4a2f", "#f6e2bd"], ["fruit", "میوه‌سرای باغ", "#f0b429", "#2c5a24"], ["books", "نوشت‌افزار مداد", "#c44a7a"],
  // Main street
  ["bread", "نانوایی سنگکی", "#8c4a24"], ["clothes", "خیاطی سوزن طلایی", "#2f3a4f", "#f2dfb4"], ["ices", "بستنی سنتی", "#f7ead0", "#b0305e"],
  ["books", "شهر کتاب", "#14505a", "#ffe0a0"], ["grocer", "سوپرمارکت زند", "#1d7a3c"], ["grill", "کبابی کوبیده", "#a3271f"], ["medicine", "داروخانه شبانه‌روزی", "#0f7f5a"],
  ["gold", "طلافروشی زرین", "#2b2320", "#f0c45a"], ["phones", "موبایل پارس", "#1c3f8f"], ["flowers", "گل‌فروشی بنفشه", "#e6dcf0", "#5b2f73"],
  ["bread", "نان تافتون", "#e8cf9f", "#6b3317"], ["clothes", "پیراهن ایرانی", "#8a3a2a", "#f7ecd0"], ["ices", "آبمیوه و هویج", "#e8731f"],
  ["fruit", "بازارچه میوه", "#4f8f2a", "#fff6c8"], ["spices", "ادویه زعفران", "#a8321f", "#ffdc7a"],
  ["toys", "دنیای بچه‌ها", "#2f8fc4", "#fff2a8"], ["barber", "آرایشگاه مدرن", "#d7d2c8", "#2a2d33"], ["sweets", "شیرینی خانگی", "#7a3f5f", "#ffe3ee"],
  ["cleaner", "اتوشویی سپید", "#eef3f6", "#2f6f9f"], ["tea", "چای و قهوه", "#4a2f22"], ["appliances", "لوازم خانگی", "#d8641f"], ["appliances", "برق و لوستر", "#26304a", "#ffe27a"],
];
/** Number of the first shop on the main street. */
export const STREET_SHOPS = 22;
export const tradeOf = (index: number) => SHOPS[index][0];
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
export const shopBoards = () => (boards ??= board(BOARD.width * COLUMNS, BOARD.height * ROWS, (c) => SHOPS.forEach(([, text, back, ink = "#fffaf0"], i) => {
  const { width: w, height: h } = BOARD;
  c.save();
  c.translate((i % COLUMNS) * w, Math.floor(i / COLUMNS) * h);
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
})));

/** One board, 4 to 1, facing +Z and centred on the given point. */
export function shopBoard(index: number, width: number, x: number, y: number, z: number) {
  const geo = new T.PlaneGeometry(width, width / 4), uv = geo.getAttribute("uv"), i = index;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, ((i % COLUMNS) + uv.getX(k)) / COLUMNS, 1 - (Math.floor(i / COLUMNS) + 1 - uv.getY(k)) / ROWS);
  return at(geo, x, y, z);
}

/** Name of the hotel on the crown of its tower. */
export const hotelSign = () => board(512, 512, (c) => {
  c.fillStyle = "#123c44";
  c.fillRect(0, 0, 512, 512);
  c.strokeStyle = c.fillStyle = "#f3cf86";
  c.lineWidth = 9;
  c.beginPath();
  c.arc(256, 256, 236, 0, 7);
  c.stroke();
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; c.beginPath(); c.arc(256 + Math.cos(a) * 212, 256 + Math.sin(a) * 212, 6, 0, 7); c.fill(); }
  c.font = `bold 128px ${FONT}`;
  c.fillText("هتل", 256, 170, 300);
  c.fillText("چمران", 256, 300, 340);
  c.font = "bold 40px Georgia, serif";
  c.direction = "ltr";
  c.fillText("CHAMRAN", 256, 392);
});
/** The full name along the canopy. */
export const hotelCanopySign = () => board(1024, 128, (c) => {
  c.fillStyle = "#123c44";
  c.fillRect(0, 0, 1024, 128);
  c.fillStyle = c.strokeStyle = "#f3cf86";
  c.lineWidth = 4;
  c.strokeRect(8, 8, 1008, 112);
  c.font = `bold 74px ${FONT}`;
  c.fillText("هتل بزرگ چمران", 740, 62, 480);
  c.direction = "ltr";
  c.font = "bold 40px Georgia, serif";
  c.fillText("CHAMRAN GRAND HOTEL", 260, 66, 440);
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
