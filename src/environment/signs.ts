import * as T from "three";
import { at } from "./kit";
import { floodlit } from "./night";

const FONT = "'Noto Naskh Arabic', 'Sakkal Majalla', Tahoma, serif";
/** Shop names and board colours, shared out along the streets in turn. */
const SHOPS = [
  ["نانوایی سنگکی", "#8c4a24"], ["فالوده شیرازی", "#b0305e"], ["کتاب‌فروشی حافظ", "#0b6b7d"], ["سوپرمارکت زند", "#1d7a3c"],
  ["کبابی", "#a3271f"], ["داروخانه", "#f4f4ef", "#137a43"], ["طلافروشی", "#2b2320", "#f0c45a"], ["قنادی", "#f3d9e2", "#8d2350"],
  ["عطاری", "#3f6b3a"], ["موبایل", "#1c3f8f"], ["بستنی سنتی", "#f2c230", "#7a2416"], ["آرایشگاه", "#22262d"],
  ["خشکشویی", "#3d8fc4"], ["گل‌فروشی", "#5b2f73"], ["لوازم خانگی", "#d8641f"], ["چای و قهوه", "#4a2f22"],
];
const COLUMNS = 2, ROWS = SHOPS.length / COLUMNS;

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

/** Every shop board in one picture, so all of them draw together. */
export const shopBoards = () => board(1024, 1024, (c) => SHOPS.forEach(([text, back, ink = "#fffaf0"], i) => {
  const w = 1024 / COLUMNS, h = 1024 / ROWS, x = (i % COLUMNS) * w, y = Math.floor(i / COLUMNS) * h;
  c.fillStyle = back;
  c.fillRect(x, y, w, h);
  c.fillStyle = c.strokeStyle = ink;
  c.lineWidth = 4;
  c.strokeRect(x + 9, y + 9, w - 18, h - 18);
  c.font = `bold 72px ${FONT}`;
  c.fillText(text, x + w / 2, y + h / 2, w - 70);
}));

/** One board, 4 to 1, facing +Z and centred on the given point. */
export function shopBoard(index: number, width: number, x: number, y: number, z: number) {
  const geo = new T.PlaneGeometry(width, width / 4), uv = geo.getAttribute("uv"), i = index % SHOPS.length;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, ((i % COLUMNS) + uv.getX(k)) / COLUMNS, 1 - (Math.floor(i / COLUMNS) + 1 - uv.getY(k)) / ROWS);
  return at(geo, x, y, z);
}

export type Way = { persian: string; english: string; arrow: "ahead" | "left" | "right" };
/** Blue Iranian direction sign, 2 to 1, with one line for each destination. */
export const roadSign = (ways: Way[]) => board(1024, 512, (c) => {
  c.fillStyle = "#f7f8fa";
  c.fillRect(0, 0, 1024, 512);
  c.fillStyle = "#1553a5";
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
