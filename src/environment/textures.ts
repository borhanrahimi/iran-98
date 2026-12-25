import * as T from "three";
import { fbm, random } from "./kit";

// Every texture is painted at startup, so the project ships no image files.

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

function paint(w: number, h: number, draw: (ctx: Ctx) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  draw(ctx);
  return canvas;
}

function texture(canvas: HTMLCanvasElement, color = true) {
  const map = new T.CanvasTexture(canvas);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 8;
  if (color) map.colorSpace = T.SRGBColorSpace;
  return map;
}

/** One shared 512-pixel noise tile, eight cells wide, keeps startup painting cheap. */
let grain: Float32Array | undefined;
function grainTile() {
  if (grain) return grain;
  grain = new Float32Array(512 * 512);
  for (let i = 0; i < grain.length; i++) grain[i] = fbm((i % 512) / 64, Math.floor(i / 512) / 64, 5, 8);
  return grain;
}

/** Multiplies the canvas by tiling noise to break up flat colour. `cells` should be a power of two. */
function weather(ctx: Ctx, amount: number, cells = 8, stretch = 1) {
  const { width: w, height: h } = ctx.canvas;
  const image = ctx.getImageData(0, 0, w, h), d = image.data, tile = grainTile();
  const sx = (cells * 64) / w, sy = (cells * 64 * stretch) / h;
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i += 4) {
      const k = 1 + amount * (tile[((y * sy) & 511) * 512 + ((x * sx) & 511)] - 0.5) * 2;
      d[i] *= k;
      d[i + 1] *= k;
      d[i + 2] *= k;
    }
  ctx.putImageData(image, 0, 0);
}

/** Tangent-space normals from the brightness of a height canvas. */
function normals(canvas: HTMLCanvasElement, strength: number) {
  const { width: w, height: h } = canvas;
  const src = canvas.getContext("2d")!.getImageData(0, 0, w, h).data;
  const height = (x: number, y: number) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  const out = paint(w, h, (ctx) => {
    const image = ctx.createImageData(w, h);
    for (let y = 0, i = 0; y < h; y++)
      for (let x = 0; x < w; x++, i += 4) {
        const nx = (height(x - 1, y) - height(x + 1, y)) * strength;
        const ny = (height(x, y + 1) - height(x, y - 1)) * strength;
        const l = 127.5 / Math.hypot(nx, ny, 1);
        image.data[i] = nx * l + 127.5;
        image.data[i + 1] = ny * l + 127.5;
        image.data[i + 2] = l + 127.5;
        image.data[i + 3] = 255;
      }
    ctx.putImageData(image, 0, 0);
  });
  return texture(out, false);
}

function shade(hex: number, k: number) {
  const c = [hex >> 16, (hex >> 8) & 255, hex & 255].map((v) => Math.min(255, Math.round(v * k)));
  return `rgb(${c})`;
}

function star(ctx: Ctx, x: number, y: number, outer: number, inner: number, points: number, turn = 0) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = turn + (i * Math.PI) / points, r = i % 2 ? inner : outer;
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
}

function rosette(ctx: Ctx, x: number, y: number, r: number, petals: number, petal: string, heart: string) {
  ctx.fillStyle = petal;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * TAU;
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.48, r * 0.3, a, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = heart;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.27, 0, TAU);
  ctx.fill();
}

// --- Stone, brick and ground -------------------------------------------------

/** Lays slabs on matching color and height canvases. */
function masonry(size: number, joint: string, lay: (slab: Slab, color: Ctx, height: Ctx) => void, grain = 0.16) {
  const rnd = random(size + joint.length);
  const height = paint(size, size, (ctx) => {
    ctx.fillStyle = "#555";
    ctx.fillRect(0, 0, size, size);
  });
  const h = height.getContext("2d")!;
  const color = paint(size, size, (ctx) => {
    ctx.fillStyle = joint;
    ctx.fillRect(0, 0, size, size);
    lay((x, y, w, d, hex, vary = 0.12, gap = 2) => {
      ctx.fillStyle = shade(hex, 1 - vary + rnd() * vary * 2);
      ctx.fillRect(x + gap, y + gap, w - gap * 2, d - gap * 2);
      h.fillStyle = shade(0xd0d0d0, 0.92 + rnd() * 0.14);
      h.fillRect(x + gap, y + gap, w - gap * 2, d - gap * 2);
    }, ctx, h);
    weather(ctx, grain);
  });
  weather(h, 0.1, 24);
  return { map: texture(color), normalMap: normals(height, 1.6) };
}
type Slab = (x: number, y: number, w: number, d: number, hex: number, vary?: number, gap?: number) => void;

/** Garden walk, 6.4 m square: bonded limestone, tiled borders and one inlaid shamseh. */
export function walkTextures() {
  return masonry(1024, "#8f7d66", (slab, ctx, height) => {
    const rows = 10, d = 1024 / rows;
    for (let r = 0; r < rows; r++) {
      for (const x of [0, 944]) slab(x, r * d, 80, d, 0xc2a57c);
      for (const x of [80, 912]) for (let k = 0; k < 4; k++) slab(x, r * d + (k * d) / 4, 32, d / 4, k % 2 ? 0x2d8f9b : 0x2b5f8f, 0.1);
      for (const x of [112, 872]) slab(x, r * d, 40, d, 0xa9825f);
      const shift = r % 2 ? 90 : 0;
      for (let x = 152 - shift; x < 872; x += 180) {
        const from = Math.max(152, x), to = Math.min(872, x + 180);
        if (to > from) slab(from, r * d, to - from, d, 0xe0c09f);
      }
    }
    const fill = (style: string) => {
      ctx.fillStyle = style;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#8f7d66";
      ctx.stroke();
    };
    // The medallion is one flush inlay, so clear the slab joints beneath it
    height.fillStyle = "#d0d0d0";
    height.beginPath();
    height.arc(512, 512, 186, 0, TAU);
    height.fill();
    ctx.beginPath();
    ctx.arc(512, 512, 188, 0, TAU);
    fill("#c39a70");
    star(ctx, 512, 512, 182, 136, 8, Math.PI / 8);
    fill("#e2cda6");
    star(ctx, 512, 512, 128, 92, 8);
    fill("#2f7f8c");
    star(ctx, 512, 512, 82, 58, 8, Math.PI / 8);
    fill("#e2cda6");
    star(ctx, 512, 512, 40, 26, 8);
    fill("#a9603c");
  });
}

export function plazaTextures() {
  return masonry(512, "#8d7c66", (slab) => {
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 4; c++) {
        slab(c * 128, r * 128, 128, 128, (r + c) % 2 ? 0xcfb38a : 0xc2a477, 0.07);
      }
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) slab(c * 128 - 14, r * 128 - 14, 28, 28, 0x3b7f88, 0.1);
  });
}

export function brickTextures() {
  return masonry(512, "#f1c792", (slab) => {
    const rows = 16, d = 512 / rows;
    for (let r = 0; r < rows; r++)
      for (let x = r % 2 ? -32 : 0; x < 512; x += 64) {
        slab(x, r * d, 64, d, 0xe3a566, 0.095, 1.5);
      }
  });
}

/** Honed travertine with faint horizontal veins. */
export function stoneTexture() {
  return texture(paint(512, 512, (ctx) => {
    ctx.fillStyle = "#ecd3b0";
    ctx.fillRect(0, 0, 512, 512);
    weather(ctx, 0.08, 4, 4);
    weather(ctx, 0.07, 32);
  }));
}

export function plasterTexture() {
  return texture(paint(256, 256, (ctx) => {
    ctx.fillStyle = "#ecdcc0";
    ctx.fillRect(0, 0, 256, 256);
    weather(ctx, 0.12, 4);
  }));
}

export function lawnTexture() {
  const rnd = random(9);
  return texture(paint(512, 512, (ctx) => {
    ctx.fillStyle = "#5f7a34";
    ctx.fillRect(0, 0, 512, 512);
    weather(ctx, 0.35, 8);
    for (let i = 0; i < 9000; i++) {
      const x = rnd() * 512, y = rnd() * 512, a = rnd() * TAU;
      ctx.strokeStyle = `hsla(${72 + rnd() * 32},${38 + rnd() * 22}%,${20 + rnd() * 26}%,.6)`;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9);
      ctx.stroke();
    }
  }));
}

export function soilTexture() {
  const rnd = random(4);
  return texture(paint(256, 256, (ctx) => {
    ctx.fillStyle = "#6d4c34";
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = `hsla(${22 + rnd() * 12},32%,${14 + rnd() * 28}%,.6)`;
      ctx.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 4, 1 + rnd() * 3);
    }
  }));
}

/** Weathered copper: brown sheets, dark seams and verdigris running down from the ridge. */
export function copperTexture() {
  return texture(paint(512, 512, (ctx) => {
    const image = ctx.createImageData(512, 512);
    const metal = new T.Color("#8f6a4c"), patina = new T.Color("#6d9a88"), c = new T.Color();
    for (let y = 0, i = 0; y < 512; y++)
      for (let x = 0; x < 512; x++, i += 4) {
        const streak = fbm(x / 16, y / 128, 5, 32), blot = fbm(x / 64, y / 64, 4, 8);
        const k = T.MathUtils.smoothstep(streak * 0.55 + blot * 0.6, 0.3, 0.95);
        c.copy(metal).lerp(patina, k).multiplyScalar((0.8 + blot * 0.4) * (y % 64 < 2 ? 0.6 : 1));
        c.convertLinearToSRGB();
        image.data.set([c.r * 255, c.g * 255, c.b * 255, 255], i);
      }
    ctx.putImageData(image, 0, 0);
  }));
}

// --- Tilework ----------------------------------------------------------------

const cobalt = "#1c3f86", turquoise = "#2aa6ad", ivory = "#f3e8cf", saffron = "#dda233", rose = "#d2637c", leaf = "#3d8a5c";

/** Girih of eight-pointed stars and crosses. One repeat holds a single star. */
export function girihTexture() {
  return texture(paint(256, 256, (ctx) => {
    ctx.fillStyle = cobalt;
    ctx.fillRect(0, 0, 256, 256);
    ctx.lineWidth = 7;
    ctx.strokeStyle = ivory;
    // Two overlapping squares make the khatam star, whose tips meet the neighbouring repeats
    star(ctx, 128, 128, 128, 98, 8);
    ctx.fillStyle = turquoise;
    ctx.fill();
    ctx.stroke();
    star(ctx, 128, 128, 76, 52, 8, Math.PI / 8);
    ctx.fillStyle = cobalt;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.stroke();
    rosette(ctx, 128, 128, 40, 8, ivory, saffron);
    for (const x of [0, 256]) for (const y of [0, 256]) rosette(ctx, x, y, 36, 8, saffron, ivory);
    weather(ctx, 0.1, 8);
  }));
}

/** Seven-colour floral panel with the pink roses typical of Shirazi tiles. */
export function floralTexture() {
  return texture(paint(512, 512, (ctx) => {
    ctx.fillStyle = "#f0dfb6";
    ctx.fillRect(0, 0, 512, 512);
    const half = () => {
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      for (const [x, y, r, dir] of [[128, 128, 78, 1], [128, 384, 78, -1], [0, 256, 60, 1], [256, 256, 60, -1], [0, 0, 60, -1], [0, 512, 60, 1], [256, 0, 60, 1], [256, 512, 60, -1]]) {
        ctx.strokeStyle = leaf;
        ctx.beginPath();
        for (let t = 0; t <= 1; t += 0.02) {
          const a = dir * t * TAU * 1.25;
          ctx.lineTo(x + Math.cos(a) * r * (0.35 + t), y + Math.sin(a) * r * (0.35 + t));
        }
        ctx.stroke();
        for (let k = 0; k < 9; k++) {
          const t = 0.15 + k * 0.1, a = dir * t * TAU * 1.25, q = r * (0.35 + t);
          ctx.save();
          ctx.translate(x + Math.cos(a) * q, y + Math.sin(a) * q);
          ctx.rotate(a + (k % 2 ? 0.6 : 2.4));
          ctx.fillStyle = k % 3 ? leaf : turquoise;
          ctx.beginPath();
          ctx.ellipse(13, 0, 13, 6, 0, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
        rosette(ctx, x, y, 44, 7, rose, saffron);
        rosette(ctx, x, y, 25, 6, "#f3b3bd", saffron);
      }
      for (const [x, y] of [[64, 192], [192, 64], [64, 448], [192, 320]]) rosette(ctx, x, y, 21, 6, cobalt, ivory);
    };
    half();
    ctx.setTransform(-1, 0, 0, 1, 512, 0);
    half();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // Joints between the square tiles
    ctx.fillStyle = "rgba(80,60,40,.35)";
    for (let i = 0; i < 512; i += 128) {
      ctx.fillRect(i, 0, 2, 512);
      ctx.fillRect(0, i, 512, 2);
    }
    weather(ctx, 0.08, 8);
  }));
}

/** Horizontal frieze: palmettes in cartouches between turquoise guard bands. */
export function friezeTexture() {
  return texture(paint(512, 256, (ctx) => {
    ctx.fillStyle = cobalt;
    ctx.fillRect(0, 0, 512, 256);
    for (const y of [0, 224]) {
      ctx.fillStyle = turquoise;
      ctx.fillRect(0, y, 512, 32);
      ctx.fillStyle = ivory;
      ctx.fillRect(0, y ? 220 : 32, 512, 4);
      for (let x = 16; x < 512; x += 32) {
        star(ctx, x, y + 16, 11, 5, 4);
        ctx.fill();
      }
    }
    for (const x of [128, 384]) {
      ctx.beginPath();
      ctx.moveTo(x - 112, 128);
      ctx.bezierCurveTo(x - 80, 60, x - 40, 60, x, 48);
      ctx.bezierCurveTo(x + 40, 60, x + 80, 60, x + 112, 128);
      ctx.bezierCurveTo(x + 80, 196, x + 40, 196, x, 208);
      ctx.bezierCurveTo(x - 40, 196, x - 80, 196, x - 112, 128);
      ctx.fillStyle = x === 128 ? "#1d7f8a" : "#a8472f";
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = saffron;
      ctx.stroke();
      rosette(ctx, x, 128, 46, 8, ivory, saffron);
      for (const s of [-1, 1]) rosette(ctx, x + s * 72, 128, 20, 6, "#f3b3bd", rose);
    }
    for (const x of [0, 256, 512]) for (const y of [72, 184]) rosette(ctx, x, y, 24, 6, turquoise, ivory);
    weather(ctx, 0.08, 8);
  }));
}

/** Mosaic medallion for the inside of the dome, centred on the texture. */
export function ceilingTexture() {
  return texture(paint(1024, 1024, (ctx) => {
    ctx.fillStyle = cobalt;
    ctx.fillRect(0, 0, 1024, 1024);
    ctx.translate(512, 512);
    const rings: [number, number, string][] = [[500, 16, turquoise], [430, 16, "#7d2f24"], [350, 16, ivory], [300, 16, "#17305f"], [235, 16, turquoise], [165, 8, ivory], [115, 8, "#7d2f24"], [70, 8, saffron]];
    rings.forEach(([r, points, color], k) => {
      star(ctx, 0, 0, r, r * 0.83, points, k % 2 ? Math.PI / points : 0);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = k % 2 ? saffron : ivory;
      ctx.stroke();
    });
    for (const [r, n, size, petal] of [[455, 32, 20, ivory], [385, 16, 24, saffron], [322, 16, 16, rose], [265, 16, 18, saffron], [198, 16, 14, ivory], [90, 8, 10, ivory]] as [number, number, number, string][])
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n) * TAU;
        rosette(ctx, Math.cos(a) * r, Math.sin(a) * r, size, 6, petal, cobalt);
      }
    rosette(ctx, 0, 0, 44, 8, ivory, cobalt);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    weather(ctx, 0.1, 16);
  }));
}

/** Small glazed tiles lining the water channels. */
export function basinTexture() {
  const rnd = random(12);
  return texture(paint(256, 256, (ctx) => {
    ctx.fillStyle = "#5fa5a5";
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        ctx.fillStyle = (x + y) % 4 === 0 && (x - y) % 4 === 0 ? "#1f5f97" : `hsl(${179 + rnd() * 9},${52 + rnd() * 12}%,${31 + rnd() * 9}%)`;
        ctx.fillRect(x * 32 + 1.5, y * 32 + 1.5, 29, 29);
      }
  }));
}

/** Top of the tomb, carved with the opening couplet of the ghazal inscribed on the original. */
export function tombTexture() {
  return texture(paint(512, 1024, (ctx) => {
    ctx.fillStyle = "#e6d3ae";
    ctx.fillRect(0, 0, 512, 1024);
    ctx.strokeStyle = "#8a6a43";
    for (const [inset, width] of [[24, 8], [44, 3], [78, 5]]) {
      ctx.lineWidth = width;
      ctx.strokeRect(inset, inset, 512 - inset * 2, 1024 - inset * 2);
    }
    ctx.fillStyle = "#6a4d2e";
    ctx.textAlign = "center";
    ctx.direction = "rtl";
    ctx.font = "bold 110px 'Noto Naskh Arabic', 'Traditional Arabic', 'Times New Roman', serif";
    ctx.fillText("حافظ", 256, 260);
    ctx.font = "44px 'Noto Naskh Arabic', 'Traditional Arabic', 'Times New Roman', serif";
    ["مژدهٔ وصل تو کو", "کز سر جان برخیزم", "طایر قدسم و از", "دام جهان برخیزم"].forEach((line, i) => ctx.fillText(line, 256, 420 + i * 100));
    rosette(ctx, 256, 860, 54, 8, "#8a6a43", "#e6d3ae");
    weather(ctx, 0.14, 8);
  }));
}

// --- Foliage cards -----------------------------------------------------------

function leafShape(ctx: Ctx, x: number, y: number, angle: number, length: number, width: number, fill: string, rib: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(length * 0.45, -width, length, 0);
  ctx.quadraticCurveTo(length * 0.45, width, 0, 0);
  ctx.fill();
  ctx.strokeStyle = rib;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(length * 0.9, 0);
  ctx.stroke();
  ctx.restore();
}

/** Broad glossy leaves for citrus, roses and hedges. */
export function leafTexture() {
  const rnd = random(21);
  return texture(paint(256, 256, (ctx) => {
    for (let i = 0; i < 64; i++) {
      const a = rnd() * TAU, r = 100 * Math.sqrt(rnd());
      const light = 24 + (i / 64) * 18 + rnd() * 8;
      leafShape(ctx, 128 + Math.cos(a) * r * 0.7, 128 + Math.sin(a) * r * 0.7, a + (rnd() - 0.5) * 4, 36 + rnd() * 18, 13,
        `hsl(${84 + rnd() * 20},${44 + rnd() * 14}%,${light}%)`, `hsla(78,40%,${light + 16}%,.7)`);
    }
  }));
}

/** Feathery upright spray for cypress. */
export function sprayTexture() {
  const rnd = random(33);
  return texture(paint(128, 256, (ctx) => {
    ctx.lineCap = "round";
    for (let i = 0; i < 420; i++) {
      const t = rnd(), y = 250 - t * 205, spread = 50 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.84)) + 3;
      const side = rnd() * 2 - 1, x = 64 + side * spread;
      ctx.strokeStyle = `hsl(${98 + rnd() * 26},${26 + rnd() * 16}%,${15 + rnd() * 18 + t * 7}%)`;
      ctx.lineWidth = 2.5 + rnd() * 3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + side * 11, y - 14 - rnd() * 24);
      ctx.stroke();
    }
  }));
}

export function bladeTexture() {
  const rnd = random(5);
  return texture(paint(128, 128, (ctx) => {
    for (let i = 0; i < 46; i++) {
      const x = 14 + rnd() * 100, lean = (rnd() - 0.5) * 46, h = 50 + rnd() * 68;
      ctx.fillStyle = `hsl(${74 + rnd() * 26},${40 + rnd() * 18}%,${26 + rnd() * 20}%)`;
      ctx.beginPath();
      ctx.moveTo(x - 3, 128);
      ctx.quadraticCurveTo(x, 128 - h * 0.6, x + lean, 128 - h);
      ctx.quadraticCurveTo(x + 5, 128 - h * 0.5, x + 4, 128);
      ctx.fill();
    }
  }));
}

// --- Street corner -----------------------------------------------------------

/** Large sandstone flags in broken courses, 6 m square. */
export function pavingTextures() {
  const rnd = random(76), tones = [0xe2c8ae, 0xdcc0a4, 0xe7cfb7, 0xd9bda5, 0xe0c5ad];
  return masonry(1024, "#bfa189", (slab) => {
    const rows = 8, d = 1024 / rows;
    for (let r = 0; r < rows; r++) {
      const widths = Array.from({ length: 5 }, () => 0.7 + rnd() * 0.7), sum = widths.reduce((a, b) => a + b);
      let x = 0;
      for (const w of widths) {
        slab(x, r * d, (w / sum) * 1024, d, tones[Math.floor(rnd() * tones.length)], 0.03, 1.6);
        x += (w / sum) * 1024;
      }
    }
  }, 0.06);
}

/** Dressed limestone blocks with fine joints, 3 m square. */
export function ashlarTextures() {
  return masonry(512, "#d3b48c", (slab) => {
    const rows = 8, d = 512 / rows;
    for (let r = 0; r < rows; r++) for (let x = r % 2 ? -64 : 0; x < 512; x += 128) slab(x, r * d, 128, d, 0xecd6b8, 0.03, 0.8);
  }, 0.05);
}

/** Pale travertine cladding for the town houses, 3 m square. */
export function facadeTextures() {
  return masonry(512, "#d9ccb8", (slab) => {
    const rows = 6, d = 512 / rows;
    for (let r = 0; r < rows; r++) for (let x = r % 2 ? -85 : 0; x < 512; x += 171) slab(x, r * d, 171, d, 0xf3e8d7, 0.02, 0.8);
  }, 0.04);
}

/** Slim buff brick, 2 m square. */
export function buffBrickTextures() {
  return masonry(1024, "#d9ae7c", (slab) => {
    const rows = 24, d = 1024 / rows;
    for (let r = 0; r < rows; r++) for (let x = r % 2 ? -64 : 0; x < 1024; x += 128) slab(x, r * d, 128, d, 0xecc491, 0.045, 1.6);
  }, 0.06);
}

export function asphaltTexture() {
  const rnd = random(44);
  return texture(paint(512, 512, (ctx) => {
    ctx.fillStyle = "#6f6d6c";
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 7000; i++) {
      const v = 82 + rnd() * 44;
      ctx.fillStyle = `rgba(${v + 4},${v},${v - 2},.35)`;
      ctx.fillRect(rnd() * 512, rnd() * 512, 2, 2);
    }
    weather(ctx, 0.07, 4);
  }));
}

/** Verdigris sheets with darker rain streaks. */
export function patinaTexture() {
  return texture(paint(256, 256, (ctx) => {
    ctx.fillStyle = "#84ad9d";
    ctx.fillRect(0, 0, 256, 256);
    weather(ctx, 0.16, 8, 0.25);
    // Raised seams between the copper sheets: a lit edge beside a shadow
    for (const x of [0, 128, 256]) {
      ctx.fillStyle = "rgba(58,98,88,.75)";
      ctx.fillRect(x - 5, 0, 10, 256);
      ctx.fillStyle = "rgba(190,222,208,.9)";
      ctx.fillRect(x - 2, 0, 4, 256);
    }
    weather(ctx, 0.08, 16);
  }));
}

/** Tiled nameplate: a turquoise cartouche inside a border of vines. */
export function signTexture() {
  return texture(paint(1024, 928, (ctx) => {
    ctx.fillStyle = "#0b7189";
    ctx.fillRect(0, 0, 1024, 928);
    const quarter = () => {
      ctx.strokeStyle = "#e9c987";
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      for (const [x0, y0, cx, cy, x1, y1] of [[40, 440, 40, 60, 130, 130], [130, 130, 60, 40, 480, 44], [130, 130, 250, 190, 300, 70], [130, 130, 190, 250, 66, 300]]) {
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(cx, cy, x1, y1);
        ctx.stroke();
      }
      const leaves: [number, number, number][] = [[52, 250, 1.2], [78, 210, 2.2], [210, 72, 0.4], [260, 118, 1.1], [330, 60, 2.7], [400, 72, 0.3], [90, 330, 0.5], [54, 385, 1.9], [180, 212, 0.9]];
      for (const [x, y, a] of leaves) leafShape(ctx, x, y, a, 42, 15, "#f3dca6", "#c79b52");
      for (const [x, y, r] of [[130, 130, 56], [300, 78, 32], [72, 296, 32], [440, 58, 26], [56, 420, 24]]) {
        rosette(ctx, x, y, r, 6, "#fff1cf", "#e58f2e");
        rosette(ctx, x, y, r * 0.45, 5, "#f3b562", "#b5482f");
      }
    };
    for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      ctx.setTransform(sx, 0, 0, sy, sx < 0 ? 1024 : 0, sy < 0 ? 928 : 0);
      quarter();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const cartouche = (k: number) => {
      ctx.beginPath();
      for (const [sx, sy] of [[1, -1], [1, 1], [-1, 1], [-1, -1]]) {
        const p = (x: number, y: number): [number, number] => [512 + sx * x * k, 464 + sy * y * k];
        const path: [number, number][][] = [[p(60, 268), p(110, 262), p(190, 236)], [p(230, 220), p(262, 214), p(300, 176)], [p(340, 130), p(372, 96), p(424, 0)]];
        const forward = sx * sy < 0;
        if (forward) {
          ctx.lineTo(...p(0, 318));
          for (const [a, b, c] of path) ctx.bezierCurveTo(...a, ...b, ...c);
        } else {
          ctx.lineTo(...p(424, 0));
          ctx.bezierCurveTo(...p(372, 96), ...p(340, 130), ...p(300, 176));
          ctx.bezierCurveTo(...p(262, 214), ...p(230, 220), ...p(190, 236));
          ctx.bezierCurveTo(...p(110, 262), ...p(60, 268), ...p(0, 318));
        }
      }
      ctx.closePath();
    };
    cartouche(1);
    ctx.fillStyle = "#f3dca6";
    ctx.fill();
    cartouche(0.965);
    ctx.fillStyle = "#0a7f97";
    ctx.fill();
    cartouche(0.9);
    ctx.strokeStyle = "#66c3cc";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.direction = "rtl";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 290px 'Noto Naskh Arabic', 'Sakkal Majalla', 'Traditional Arabic', Tahoma, serif";
    ctx.fillStyle = "#06526a";
    ctx.fillText("حافظیه", 518, 466, 640);
    ctx.fillStyle = "#fffaf0";
    ctx.fillText("حافظیه", 512, 456, 640);
    rosette(ctx, 512, 690, 34, 6, "#f3dca6", "#e58f2e");
    ctx.strokeStyle = "#f3dca6";
    ctx.lineWidth = 12;
    ctx.strokeRect(10, 10, 1004, 908);
    // Joints between the square tiles
    ctx.fillStyle = "rgba(4,50,66,.28)";
    for (let i = 128; i < 1024; i += 128) {
      ctx.fillRect(i, 0, 2, 928);
      ctx.fillRect(0, i - 24, 1024, 2);
    }
  }));
}
