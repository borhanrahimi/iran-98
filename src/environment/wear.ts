import * as T from "three";
import { at, random } from "./kit";

/** Marks that age the streets: stains, cracks, posters, covers and fallen leaves, all in one picture. */
const MARKS = ["drips", "damp", "plaster", "crack", "split", "drain", "manhole", "oil", "patch", "leaves", "scatter", "concert", "rent", "plumber", "parking", "notes"] as const;
export type Mark = (typeof MARKS)[number];
const CELL = 256, FONT = "'Noto Naskh Arabic', 'Sakkal Majalla', Tahoma, serif";

export function wearMaterial() {
  const canvas = document.createElement("canvas"), rnd = random(713);
  canvas.width = canvas.height = CELL * 4;
  const c = canvas.getContext("2d")!;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.direction = "rtl";
  const text = (words: string, x: number, y: number, size: number, ink: string, width = 220) => { c.fillStyle = ink; c.font = `bold ${size}px ${FONT}`; c.fillText(words, x, y, width); };
  const crack = (x: number, y: number, angle: number, length: number, wide: number) => {
    c.lineWidth = wide;
    c.beginPath();
    c.moveTo(x, y);
    for (let d = 0; d < length; d += 12) {
      angle += (rnd() - 0.5) * 0.9;
      x += Math.cos(angle) * 12;
      y += Math.sin(angle) * 12;
      c.lineTo(x, y);
      if (wide > 1.6 && rnd() < 0.16) { c.stroke(); crack(x, y, angle + (rnd() < 0.5 ? 1 : -1) * 0.9, length * 0.35, wide * 0.5); c.lineWidth = wide; c.beginPath(); c.moveTo(x, y); }
    }
    c.stroke();
  };
  const leaf = (x: number, y: number, size: number) => {
    c.save();
    c.translate(x, y);
    c.rotate(rnd() * 6.3);
    c.fillStyle = ["#d99a1f", "#c97a1c", "#e8bd3a", "#9c5a22", "#b8a233"][Math.floor(rnd() * 5)];
    c.beginPath();
    c.moveTo(-size, 0);
    c.lineTo(0, -size * 0.5);
    c.lineTo(size, 0);
    c.lineTo(0, size * 0.5);
    c.fill();
    c.restore();
  };
  const paper = (back: string) => { c.fillStyle = back; c.beginPath(); c.moveTo(22, 14); c.lineTo(236, 10); c.lineTo(233, 226); c.lineTo(214, 246); c.lineTo(20, 243); c.fill(); };
  const draw: Record<Mark, () => void> = {
    drips() {
      for (let i = 0; i < 34; i++) {
        const x = 20 + rnd() * 216, h = 50 + rnd() * 180, w = 4 + rnd() * 16, fade = c.createLinearGradient(0, 8, 0, h);
        fade.addColorStop(0, "rgba(74,56,40,.34)");
        fade.addColorStop(1, "rgba(74,56,40,0)");
        c.fillStyle = fade;
        c.fillRect(x, 8, w, h);
      }
    },
    damp() {
      for (let i = 0; i < 46; i++) {
        const x = 14 + rnd() * 228, r = 16 + rnd() * 26, fade = c.createRadialGradient(x, 232, 2, x, 232, r + 60 * rnd());
        fade.addColorStop(0, "rgba(82,62,44,.2)");
        fade.addColorStop(1, "rgba(82,62,44,0)");
        c.fillStyle = fade;
        c.fillRect(6, 90, 244, 142);
      }
    },
    plaster() {
      c.beginPath();
      for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2, r = 76 + rnd() * 42; c.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r * 0.85); }
      c.closePath();
      c.save();
      c.clip();
      c.fillStyle = "#8f6a4c";
      c.fillRect(0, 0, 256, 256);
      for (let y = 0, r = 0; y < 256; y += 21, r++) for (let x = r % 2 ? -26 : 0; x < 256; x += 52) { c.fillStyle = ["#c08a5c", "#b57d52", "#c99767", "#a87049"][Math.floor(rnd() * 4)]; c.fillRect(x + 2, y + 2, 48, 17); }
      c.restore();
      c.strokeStyle = "rgba(70,50,35,.55)";
      c.lineWidth = 5;
      c.stroke();
    },
    crack() { c.strokeStyle = "rgba(62,46,36,.75)"; crack(120, 14, 1.4, 230, 3); },
    split() { c.strokeStyle = "rgba(28,26,26,.62)"; crack(14, 120, 0, 250, 4.5); },
    drain() {
      c.fillStyle = "#4b4d4e"; c.fillRect(14, 60, 228, 136);
      c.fillStyle = "#17191a"; for (let i = 0; i < 9; i++) c.fillRect(30 + i * 22.5, 74, 12, 108);
      c.strokeStyle = "#76797a"; c.lineWidth = 5; c.strokeRect(17, 63, 222, 130);
    },
    manhole() {
      c.fillStyle = "#77797a"; c.beginPath(); c.arc(128, 128, 114, 0, 7); c.fill();
      c.fillStyle = "#505355"; c.beginPath(); c.arc(128, 128, 100, 0, 7); c.fill();
      c.save(); c.clip();
      c.strokeStyle = "#6d7072"; c.lineWidth = 7;
      for (let i = -9; i < 10; i++) { c.beginPath(); c.moveTo(128 + i * 24 - 120, 8); c.lineTo(128 + i * 24 + 120, 248); c.moveTo(128 + i * 24 + 120, 8); c.lineTo(128 + i * 24 - 120, 248); c.stroke(); }
      c.restore();
      c.fillStyle = "#505355"; c.fillRect(58, 104, 140, 48);
      text("آب شیراز", 128, 126, 34, "#9a9d9e", 130);
    },
    oil() {
      for (let i = 0; i < 9; i++) {
        const x = 128 + (rnd() - 0.5) * 100, y = 128 + (rnd() - 0.5) * 100, r = 24 + rnd() * 42, fade = c.createRadialGradient(x, y, 3, x, y, r);
        fade.addColorStop(0, "rgba(22,20,22,.42)"); fade.addColorStop(0.6, "rgba(22,20,22,.24)"); fade.addColorStop(1, "rgba(22,20,22,0)");
        c.fillStyle = fade; c.fillRect(0, 0, 256, 256);
      }
    },
    patch() {
      c.fillStyle = "rgba(44,43,45,.72)"; c.beginPath(); c.moveTo(16, 24); c.lineTo(238, 16); c.lineTo(242, 232); c.lineTo(22, 240); c.fill();
      c.strokeStyle = "rgba(20,20,22,.8)"; c.lineWidth = 7; c.stroke();
    },
    leaves() { for (let i = 0; i < 70; i++) { const a = rnd() * 6.3, r = Math.sqrt(rnd()) * 112; leaf(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 7 + rnd() * 5); } },
    scatter() { for (let i = 0; i < 20; i++) leaf(16 + rnd() * 224, 16 + rnd() * 224, 7 + rnd() * 6); },
    concert() {
      paper("#7b2233"); c.fillStyle = "#e9b94e"; c.beginPath(); c.arc(128, 104, 52, 0, 7); c.fill();
      c.fillStyle = "#7b2233"; for (let i = 0; i < 8; i++) { c.beginPath(); c.ellipse(128 + Math.cos(i * 0.785) * 30, 104 + Math.sin(i * 0.785) * 30, 15, 6, i * 0.785, 0, 7); c.fill(); }
      text("شب شعر حافظ", 128, 186, 40, "#fff0cf", 196); text("ورود آزاد", 128, 220, 24, "#e9b94e");
    },
    rent() { paper("#f4d24a"); text("اجاره", 128, 84, 78, "#b01f22"); text("مغازه و آپارتمان", 128, 154, 36, "#1f2a44", 196); c.fillStyle = "#1f2a44"; c.fillRect(48, 188, 160, 10); },
    plumber() { text("لوله بازکنی", 128, 104, 52, "rgba(28,44,120,.82)", 236); text("شبانه‌روزی", 128, 158, 40, "rgba(28,44,120,.82)"); },
    parking() { text("پارک ممنوع", 128, 112, 58, "rgba(176,30,28,.88)", 240); c.fillStyle = "rgba(176,30,28,.88)"; c.fillRect(24, 154, 208, 9); },
    notes() { for (let i = 0; i < 9; i++) { c.save(); c.translate(50 + (i % 3) * 74 + rnd() * 14, 54 + Math.floor(i / 3) * 74); c.rotate((rnd() - 0.5) * 0.3); c.fillStyle = ["#f4f1e6", "#f1c84a", "#9fd0e6", "#f2a9b8"][i % 4]; c.fillRect(-28, -22, 56, 44); c.fillStyle = "rgba(40,40,50,.8)"; for (let k = 0; k < 3; k++) c.fillRect(-20, -13 + k * 11, 40 - k * 8, 4); c.restore(); } },
  };
  MARKS.forEach((name, i) => {
    c.save();
    c.translate((i % 4) * CELL, Math.floor(i / 4) * CELL);
    c.beginPath();
    c.rect(4, 4, CELL - 8, CELL - 8);
    c.clip();
    draw[name]();
    c.restore();
  });
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return new T.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
}

function sheet(mark: Mark, width: number, height: number) {
  const geo = new T.PlaneGeometry(width, height), uv = geo.getAttribute("uv"), i = MARKS.indexOf(mark), inset = 3 / CELL;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, ((i % 4) + inset + uv.getX(k) * (1 - inset * 2)) / 4, 1 - (Math.floor(i / 4) + 1 - inset - uv.getY(k) * (1 - inset * 2)) / 4);
  return geo;
}
/** On a wall facing +Z; `y` is the lower edge. */
export const onWall = (mark: Mark, width: number, height: number, x: number, y: number, z: number) => at(sheet(mark, width, height), x, y + height / 2, z);
export const onGround = (mark: Mark, width: number, depth: number, x: number, z: number, turn = 0, y = 0.012) => at(sheet(mark, width, depth).rotateX(-Math.PI / 2), x, y, z, turn);
