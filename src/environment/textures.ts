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

/**
 * Irregular flagstones: courses of uneven depth, stones of uneven width with corners knocked out of line, and here and there one split in two.
 * The picture repeats on all sides. `wild` is how far the corners stray, in pixels of 1024.
 */
function flagstones(rows: number, across: number, tones: number[], joint: string, seed: number, wild: number, gap: number) {
  const rnd = random(seed), size = 1024;
  const height = paint(size, size, (ctx) => { ctx.fillStyle = "#4a4a4a"; ctx.fillRect(0, 0, size, size); }), h = height.getContext("2d")!;
  const color = paint(size, size, (ctx) => {
    ctx.fillStyle = joint;
    ctx.fillRect(0, 0, size, size);
    const depths = Array.from({ length: rows }, () => 0.75 + rnd() * 0.6), total = depths.reduce((a, b) => a + b), lines = [0];
    for (const d of depths) lines.push(lines[lines.length - 1] + (d / total) * size);
    /** Corners stray the same way for all stones that share them, also across the edge of the picture. */
    const stray = (x: number, y: number, k: number) => { const v = Math.sin(((Math.round(x) % size) + size) * 12.9 + ((Math.round(y) % size) + size) * 7.3 + k * 41.7) * 9173; return (v - Math.floor(v) - 0.5) * 2 * wild; };
    const stone = (points: [number, number][]) => {
      const mx = points.reduce((a, [x]) => a + x, 0) / points.length, my = points.reduce((a, [, y]) => a + y, 0) / points.length, tone = tones[Math.floor(rnd() * tones.length)], light = 0.95 + rnd() * 0.1, up = 0.88 + rnd() * 0.16, tilt = rnd() * 6;
      for (const dx of [-size, 0, size]) for (const c of [ctx, h]) {
        const trace = (inset: number) => { c.beginPath(); points.forEach(([x, y]) => { const l = Math.hypot(x - mx, y - my) || 1; c.lineTo(x + dx - ((x - mx) / l) * inset * 1.4, y - ((y - my) / l) * inset * 1.4); }); c.closePath(); };
        c.lineJoin = "round";
        // Worn round at the rim, where dirt also settles
        trace(gap);
        c.fillStyle = c === ctx ? shade(tone, light * 0.9) : shade(0xa0a0a0, up);
        c.fill();
        trace(gap + 3.5);
        if (c === ctx) c.fillStyle = shade(tone, light);
        else { const slope = c.createLinearGradient(mx + dx - Math.cos(tilt) * 60, my - Math.sin(tilt) * 60, mx + dx + Math.cos(tilt) * 60, my + Math.sin(tilt) * 60); slope.addColorStop(0, shade(0xc4c4c4, up)); slope.addColorStop(1, shade(0xd4d4d4, up)); c.fillStyle = slope; }
        c.fill();
      }
    };
    for (let r = 0; r < rows; r++) {
      const [y0, y1] = [lines[r], lines[r + 1]], n = across + (rnd() < 0.4 ? 1 : 0), widths = Array.from({ length: n }, () => 0.65 + rnd() * 0.8), sum = widths.reduce((a, b) => a + b);
      let x = rnd() * 200;
      for (const w of widths) {
        const x1 = x + (w / sum) * size, p = (px: number, py: number): [number, number] => [px + stray(px, py, 1), py + (Math.round(py) % size ? stray(px, py, 2) * 0.55 : 0)];
        const [a, b, c, d] = [p(x, y0), p(x1, y0), p(x1, y1), p(x, y1)];
        if (rnd() < 0.24 && x1 - x > 120) {
          const t = 0.35 + rnd() * 0.3, k = 0.35 + rnd() * 0.3, m: [number, number] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], q: [number, number] = [d[0] + (c[0] - d[0]) * k, d[1] + (c[1] - d[1]) * k];
          stone([a, m, q, d]);
          stone([m, b, c, q]);
        } else stone([a, b, c, d]);
        x = x1;
      }
    }
    // Veins, pits and trodden dirt
    for (let i = 0; i < 1500; i++) { ctx.fillStyle = `rgba(${rnd() < 0.5 ? "96,70,46" : "255,240,214"},${0.05 + rnd() * 0.09})`; ctx.fillRect(rnd() * size, rnd() * size, 2 + rnd() * 9, 1 + rnd() * 2); }
    weather(ctx, 0.07, 8);
    weather(ctx, 0.05, 32);
  });
  weather(h, 0.12, 24);
  return { map: texture(color), normalMap: normals(height, 1.9) };
}

/** Warm sandstone flags of the garden and its forecourt, 6 m square. */
export const pavingTextures = () => flagstones(8, 4, [0xe3bf97, 0xdcb48a, 0xeacba6, 0xd6ac85, 0xe0b995, 0xe7c6a4, 0xd2a57f], "#a07c5c", 76, 17, 2.2);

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

/** Slim brick, 2 m square. The default is the warm buff of the old walls. */
export function buffBrickTextures(tone = 0xecc491, joint = "#d9ae7c") {
  return masonry(1024, joint, (slab) => {
    const rows = 24, d = 1024 / rows;
    for (let r = 0; r < rows; r++) for (let x = r % 2 ? -64 : 0; x < 1024; x += 128) slab(x, r * d, 128, d, tone, 0.045, 1.6);
  }, 0.06);
}

export function asphaltTexture() {
  const rnd = random(44);
  return texture(paint(512, 512, (ctx) => {
    ctx.fillStyle = "#6a6765";
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 7000; i++) {
      const v = 66 + rnd() * 84;
      ctx.fillStyle = `rgba(${v + 5},${v},${v - 4},.42)`;
      ctx.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 2.4, 1 + rnd() * 2);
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
export function signTexture(words = "حافظیه") {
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
    ctx.fillText(words, 518, 466, 640);
    ctx.fillStyle = "#fffaf0";
    ctx.fillText(words, 512, 456, 640);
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

/** Pavement of the streets, 3.2 m square: worn cement tiles in warm greys, a few of them replaced, with a band of reddish ones and dirt in the joints. */
export function sidewalkTextures() {
  const rnd = random(1402);
  return masonry(1024, "#84725f", (slab, ctx, height) => {
    const n = 8, d = 1024 / n;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const band = (r % 4 === 1 && c % 4 === 1) || (r % 4 === 2 && c % 4 === 2), odd = rnd();
      slab(c * d, r * d, d, d, band ? 0xb8866a : odd < 0.05 ? 0xe2d6c2 : odd < 0.12 ? 0xb3a48f : [0xcdbca3, 0xc7b59c, 0xd2c3ab][Math.floor(rnd() * 3)], 0.03, 2.4);
      // Four pads pressed into each tile
      for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        ctx.strokeStyle = "rgba(92,72,52,.2)";
        ctx.lineWidth = 2;
        ctx.strokeRect((c + 0.07 + x * 0.44) * d, (r + 0.07 + y * 0.44) * d, d * 0.42, d * 0.42);
        height.strokeStyle = "rgba(90,90,90,.5)";
        height.lineWidth = 3;
        height.strokeRect((c + 0.07 + x * 0.44) * d, (r + 0.07 + y * 0.44) * d, d * 0.42, d * 0.42);
      }
      // A corner broken off, or a crack
      if (rnd() < 0.09) { ctx.fillStyle = "#8d7a66"; ctx.beginPath(); ctx.moveTo(c * d, r * d); ctx.lineTo((c + 0.3) * d, r * d); ctx.lineTo(c * d, (r + 0.22) * d); ctx.fill(); }
      if (rnd() < 0.08) { ctx.strokeStyle = "rgba(70,54,40,.6)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo((c + rnd()) * d, r * d); ctx.lineTo((c + rnd()) * d, (r + 0.5) * d); ctx.lineTo((c + rnd()) * d, (r + 1) * d); ctx.stroke(); }
    }
  }, 0.1);
}

/** Long tile picture over a gate: a name in white between two gardens of golden scrolls, framed by a border of small flowers. */
export function lintelTexture(words: string) {
  return texture(paint(2048, 448, (ctx) => {
    const W = 2048, H = 448, blue = "#0d6f8a", gold = "#e2ae55";
    ctx.fillStyle = "#123f63";
    ctx.fillRect(0, 0, W, H);
    for (const [inset, color] of [[8, "#e9cf9c"], [14, "#123f63"], [56, "#e9cf9c"], [62, blue]] as const) { ctx.fillStyle = color; ctx.fillRect(inset, inset, W - inset * 2, H - inset * 2); }
    // Flowers and lozenges along the border
    for (let i = 0; i < 46; i++) for (const y of [35, H - 35]) {
      const x = 60 + (i * (W - 120)) / 45;
      if (i % 2) { ctx.fillStyle = gold; star(ctx, x, y, 11, 6, 4); ctx.fill(); } else rosette(ctx, x, y, 16, 6, i % 4 ? "#f6e7c6" : "#e58b4a", "#c8452f");
    }
    for (let i = 1; i < 8; i++) for (const x of [35, W - 35]) rosette(ctx, x, 35 + (i * (H - 70)) / 8, 14, 6, i % 2 ? "#f6e7c6" : "#e58b4a", "#c8452f");
    // Scrolls grow from the outer ends towards the name
    const vine = () => {
      const curl = (x: number, y: number, r: number, dir: number, from: number, turns = 1.35) => {
        ctx.strokeStyle = gold;
        ctx.lineWidth = 6;
        ctx.lineCap = "round";
        ctx.beginPath();
        for (let t = 0; t <= 1; t += 0.02) { const a = from + dir * t * TAU * turns, q = r * (1 - t * 0.82); ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
        ctx.stroke();
        for (let k = 0; k < 7; k++) { const t = k * 0.1, a = from + dir * t * TAU * turns, q = r * (1 - t * 0.82); leafShape(ctx, x + Math.cos(a) * q, y + Math.sin(a) * q, a + dir * (k % 2 ? 0.7 : 2.2), 27, 9, k % 3 ? "#f3dca6" : "#5fc0b8", "#c79b52"); }
        rosette(ctx, x, y, r * 0.34, 7, "#fff1cf", "#e58b4a");
        rosette(ctx, x, y, r * 0.16, 5, "#e5703a", "#fff1cf");
      };
      curl(158, 140, 76, 1, 2.6); curl(158, 308, 76, -1, -2.6); curl(318, 224, 88, 1, 3.4); curl(460, 134, 62, -1, 2.2); curl(460, 314, 62, 1, -2.2); curl(584, 224, 58, -1, 3.1, 1.1);
      ctx.strokeStyle = gold;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(74, 224); ctx.bezierCurveTo(180, 180, 300, 330, 420, 250); ctx.bezierCurveTo(520, 190, 560, 300, 680, 224);
      ctx.stroke();
    };
    vine();
    ctx.setTransform(-1, 0, 0, 1, W, 0);
    vine();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.direction = "rtl";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 270px 'Noto Naskh Arabic', 'Sakkal Majalla', 'Traditional Arabic', Tahoma, serif";
    ctx.fillStyle = "#07415a";
    ctx.fillText(words, W / 2 + 7, H / 2 - 2, 700);
    ctx.fillStyle = "#fffaf0";
    ctx.fillText(words, W / 2, H / 2 - 10, 700);
    ctx.fillStyle = "rgba(4,40,60,.3)";
    for (let i = 112; i < W; i += 112) ctx.fillRect(i, 0, 2, H);
    for (let i = 112; i < H; i += 112) ctx.fillRect(0, i, W, 2);
    weather(ctx, 0.07, 8);
  }));
}

/** An eight-pointed star of tiles on a clear ground, to be set into a wall. */
export function starTileTexture() {
  return texture(paint(256, 256, (ctx) => {
    star(ctx, 128, 128, 124, 95, 8);
    ctx.fillStyle = "#e9cf9c";
    ctx.fill();
    star(ctx, 128, 128, 115, 88, 8);
    ctx.fillStyle = "#15577c";
    ctx.fill();
    star(ctx, 128, 128, 88, 60, 8, Math.PI / 8);
    ctx.fillStyle = "#25a0a4";
    ctx.fill();
    ctx.strokeStyle = "#f3e3bd";
    ctx.lineWidth = 5;
    ctx.stroke();
    star(ctx, 128, 128, 60, 34, 8);
    ctx.fillStyle = "#15577c";
    ctx.fill();
    ctx.stroke();
    rosette(ctx, 128, 128, 34, 8, "#f6e7c6", "#dd8a3c");
  }));
}

/** Brickwork of the Arg's towers: bands of zigzag and stacked diamonds in raised, darker brick. One eighth of the way round, foot to top. */
export function argTowerTexture() {
  return texture(paint(256, 1024, (ctx) => {
    const rnd = random(1766), w = 16, h = 8, dark = 0x8a6139, plain = 0xd9ae78;
    for (let r = 0; r < 128; r++) for (let c = 0; c < 16; c++) {
      const up = 127 - r, x = Math.abs(c - 7.5), band = up % 34;
      const zigzag = band < 14 && (band + Math.round(x)) % 7 < 3;
      const y = Math.abs(band - 24), diamond = band >= 16 && band < 32 && (Math.abs(y + x - 7) < 1 || y + x < 3);
      const line = band === 14 || band === 15 || band >= 32;
      ctx.fillStyle = shade(up < 12 ? plain : zigzag || diamond ? dark : line ? 0xb98a55 : plain, 0.93 + rnd() * 0.12);
      ctx.fillRect(c * w, r * h, w - 1, h - 1);
    }
    weather(ctx, 0.08, 2);
  }));
}

/** Tile picture over the Arg's gate, after the legend of Rostam and the white demon. */
export function rostamTexture() {
  return texture(paint(704, 512, (ctx) => {
    const rnd = random(5), oval = (x: number, y: number, a: number, b: number, color: string, turn = 0) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x, y, a, b, turn, 0, TAU);
      ctx.fill();
    };
    const line = (color: string, width: number, ...points: [number, number][]) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = ctx.lineJoin = "round";
      ctx.beginPath();
      for (const [x, y] of points) ctx.lineTo(x, y);
      ctx.stroke();
    };
    ctx.fillStyle = "#e9eee6";
    ctx.fillRect(0, 0, 704, 512);
    ctx.fillStyle = "#b9d4a0";
    ctx.fillRect(0, 400, 704, 112);
    for (const x of [70, 640]) { oval(x, 250, 34, 150, "#2f7f56"); line("#6b4526", 12, [x, 400], [x, 440]); }
    for (let i = 0; i < 46; i++) rosette(ctx, 40 + rnd() * 624, i % 3 ? 420 + rnd() * 80 : 40 + rnd() * 200, 9 + rnd() * 7, 6, ["#d9518a", "#e8a03a", "#4a7fc0"][i % 3], "#fff3c4");
    // The red horse Rakhsh
    oval(200, 330, 82, 42, "#c8503c");
    line("#c8503c", 34, [140, 310], [112, 240]);
    oval(98, 226, 34, 17, "#c8503c", -0.5);
    for (const x of [140, 170, 235, 262]) line("#a83f30", 14, [x, 350], [x - 6, 438]);
    line("#2c2a33", 12, [120, 215], [150, 290]);
    // Rostam in his spotted coat, sword raised
    line("#7a5a34", 22, [330, 380], [318, 446]);
    line("#7a5a34", 22, [372, 380], [392, 446]);
    oval(350, 320, 46, 76, "#e08a2c");
    for (let i = 0; i < 16; i++) oval(320 + rnd() * 60, 265 + rnd() * 105, 5, 5, "#5a3315");
    line("#1f8f8a", 24, [380, 285], [430, 235]);
    line("#1f8f8a", 24, [322, 285], [292, 330]);
    line("#e6e9ee", 9, [430, 235], [470, 130]);
    oval(350, 215, 30, 34, "#e8b88c");
    oval(350, 242, 26, 26, "#33241f");
    oval(350, 188, 36, 20, "#d8b24a");
    line("#d8b24a", 8, [322, 182], [306, 150]);
    line("#d8b24a", 8, [378, 182], [394, 150]);
    // The white demon
    line("#f6f5f0", 34, [505, 370], [478, 446]);
    line("#f6f5f0", 34, [560, 370], [586, 446]);
    oval(530, 320, 58, 78, "#f8f7f2");
    line("#f6f5f0", 28, [490, 285], [448, 330]);
    line("#f6f5f0", 28, [570, 285], [612, 330]);
    oval(530, 215, 42, 38, "#f8f7f2");
    for (let i = 0; i < 24; i++) oval(485 + rnd() * 90, 260 + rnd() * 120, 6, 6, "#5c6f86");
    for (const s of [-1, 1]) { line("#c99a3a", 11, [530 + s * 28, 190], [530 + s * 48, 150]); oval(530 + s * 15, 210, 6, 8, "#b3261f"); }
    line("#b3261f", 7, [512, 234], [548, 234]);
    // Tile joints and a flowered border
    ctx.strokeStyle = "rgba(90,110,120,.35)";
    ctx.lineWidth = 2;
    for (let x = 64; x < 704; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke(); }
    for (let y = 64; y < 512; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(704, y); ctx.stroke(); }
    ctx.strokeStyle = "#1d6fa3";
    ctx.lineWidth = 30;
    ctx.strokeRect(15, 15, 674, 482);
    for (let x = 15; x < 704; x += 48) for (const y of [15, 497]) rosette(ctx, x, y, 11, 6, "#f3dc8c", "#c8503c");
  }));
}

/** Four storeys of plain windows, 12.4 m square, and which of them are lit at night. */
export function skylineTextures() {
  const rnd = random(33), lit: [number, number, number, number][] = [];
  const map = texture(paint(256, 256, (ctx) => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 4; r++) {
      ctx.fillStyle = "#dcd6cc";
      ctx.fillRect(8, r * 64 + 60, 248, 4);
      for (let c = 0; c < 4; c++) {
        const w = [44, 30, 44, 22][c], x = c * 64 + 34 - w / 2, y = r * 64 + 14;
        ctx.fillStyle = "#5c6c74";
        ctx.fillRect(x, y, w, 30);
        ctx.fillStyle = "#7c8d95";
        ctx.fillRect(x + 2, y + 2, w / 2 - 3, 26);
        if (rnd() < 0.4) lit.push([x, y, w, 30]);
      }
    }
  }));
  const lights = texture(paint(256, 256, (ctx) => {
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = "#ffffff";
    for (const spot of lit) ctx.fillRect(...spot);
  }));
  return { map, lights };
}
