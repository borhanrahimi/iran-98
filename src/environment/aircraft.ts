import * as T from "three";
import { at, merge, turned } from "./kit";
import { Model } from "./model";

/** Overall length in meters, and the height of the middle of its body over the ground. */
export const AIRLINER = { length: 33, middle: 3.35, radius: 1.95 };

/** Paints name, windows and doors on one side of the body. */
function sideTexture(stripe: string, tail: string, name: string) {
  const canvas = document.createElement("canvas"), c = canvas.getContext("2d")!;
  canvas.width = 2048;
  canvas.height = 512;
  // The picture runs once round the body: 0 is the top, the middle the belly
  c.fillStyle = "#f4f5f6";
  c.fillRect(0, 0, 2048, 512);
  c.fillStyle = "#b9c0c6";
  c.fillRect(0, 196, 2048, 120);
  for (const y of [176, 326]) { c.fillStyle = stripe; c.fillRect(0, y, 2048, 10); }
  for (const y of [128, 384]) {
    c.fillStyle = "#2b3743";
    for (let x = 330; x < 1640; x += 26) c.fillRect(x, y - 9, 12, 18);
    c.strokeStyle = "#8c959d";
    c.lineWidth = 3;
    for (const x of [262, 1690]) c.strokeRect(x, y - 24, 36, 66);
  }
  // The cockpit: three panes on each side, from the middle of the nose round to the doors
  c.fillStyle = "#1f2932";
  for (const [from, to, x, long] of [[7, 42, 80, 34], [49, 84, 86, 36], [91, 114, 98, 30]]) for (const side of [0, 1]) {
    c.beginPath();
    const y = (v: number) => (side ? 512 - v : v);
    c.moveTo(x, y(from)); c.lineTo(x + long, y(from + 3)); c.lineTo(x + long + 4, y(to - 3)); c.lineTo(x + 8, y(to));
    c.fill();
  }
  c.fillStyle = tail;
  c.beginPath();
  c.moveTo(2048, 0); c.lineTo(1740, 0); c.lineTo(1900, 256); c.lineTo(1740, 512); c.lineTo(2048, 512);
  c.fill();
  c.font = "bold 70px Tahoma, sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = stripe;
  for (const [y, turn] of [[72, Math.PI], [440, 0]]) { c.save(); c.translate(620, y); c.rotate(turn); c.scale(-1, 1); c.fillText(name, 0, 0); c.restore(); }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** A twin-engined airliner in the colours of an invented airline. Its nose points along +Z and its wheels stand on y = 0. */
export function buildAirliner(material: T.Material, { stripe = "#0f5c74", tail = "#0f5c74", name = "ایران ۹۸  ·  IRAN 98", gear = true } = {}) {
  const root = new T.Object3D(), { length, middle, radius: r } = AIRLINER, k = new Model(), white = 0xeef0f2, grey = 0xb4bcc3, half = length / 2;
  // Nose, tube, and a tail that sweeps up
  const rings: [z: number, radius: number, lift: number][] = [[half, 0.03, -0.35], [half - 0.35, 0.55, -0.3], [half - 1.1, 1.08, -0.2], [half - 2.3, 1.55, -0.08], [half - 4, 1.86, 0], [half - 5.5, r, 0], [-half + 11, r, 0], [-half + 7, 1.62, 0.3], [-half + 3.4, 0.98, 0.78], [-half + 0.8, 0.36, 1.25], [-half, 0.05, 1.4]];
  const body = turned(rings.map(([z, radius]) => [radius, z]), 24), points = body.getAttribute("position"), uv = body.getAttribute("uv");
  for (let i = 0; i < points.count; i++) {
    const [z, , lift] = rings[Math.floor(i / 25)], x = points.getX(i), y = points.getZ(i);
    points.setXYZ(i, x, y + lift + middle, z);
    // Length along the picture, and the way round it counted from the top
    let round = Math.atan2(x, y) / (Math.PI * 2);
    if (round < 0) round += 1;
    uv.setXY(i, (half - z) / length, 1 - round);
  }
  const { index } = body;
  // Seen from outside again after swapping two axes, and without a seam where the count starts anew
  const flat = body.toNonIndexed(), p = flat.getAttribute("position"), t = flat.getAttribute("uv");
  for (let i = 0; i < p.count; i += 3) if (Math.max(t.getY(i), t.getY(i + 1), t.getY(i + 2)) - Math.min(t.getY(i), t.getY(i + 1), t.getY(i + 2)) > 0.5) for (let j = i; j < i + 3; j++) if (t.getY(j) > 0.5) t.setY(j, t.getY(j) - 1);
  if (index) flat.computeVertexNormals();
  const smooth = merge([flat]);
  smooth.computeVertexNormals();
  const skin = new T.Mesh(smooth, new T.MeshStandardMaterial({ map: sideTexture(stripe, tail, name), roughness: 0.38, side: T.DoubleSide }));
  skin.material.map!.wrapT = T.RepeatWrapping;
  skin.castShadow = skin.receiveShadow = true;
  root.add(skin);

  /** A flat wing between a root and a tip, each given as front, back and height, reaching from x0 to x1. */
  const wing = (x0: number, x1: number, a: [number, number, number], b: [number, number, number], thick: number, paint: number) => {
    for (const s of [-1, 1]) {
      const corner = (x: number, [front, back, y]: [number, number, number], h: number) => [[s * x, y + h, front - 0.25], [s * x, y + h * 0.4, back], [s * x, y - h * 0.5, back], [s * x, y - h, front - 0.25], [s * x, y, front]];
      const root = corner(x0, a, thick), tip = corner(x1, b, thick * 0.35), faces: number[] = [];
      for (let i = 0; i < 5; i++) { const j = (i + 1) % 5, quad = [root[i], root[j], tip[j], root[i], tip[j], tip[i]]; faces.push(...(s > 0 ? quad : quad.reverse()).flat()); }
      const fan = s > 0 ? [0, 1, 2, 0, 2, 3, 0, 3, 4] : [2, 1, 0, 3, 2, 0, 4, 3, 0];
      faces.push(...fan.flatMap((i) => tip[i]));
      const geo = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(faces, 3));
      geo.setAttribute("uv", new T.Float32BufferAttribute(new Float32Array(faces.length / 3 * 2), 2));
      geo.computeVertexNormals();
      k.add(geo, paint);
    }
  };
  wing(1.2, 15.6, [4.2, -2.6, middle - 1.05], [-4.6, -6.3, middle + 0.75], 0.32, 0xd7dce0);
  wing(0.6, 5.9, [-half + 5.2, -half + 2.0, middle + 1.0], [-half + 2.3, -half + 0.9, middle + 1.35], 0.13, 0xd7dce0);
  // Fin, in the colour of the tail
  const fin = new T.Shape([[-half + 6.6, middle + 1.5], [-half + 2.2, middle + 7.6], [-half + 0.4, middle + 7.6], [-half + 1.2, middle + 1.4]].map(([z, y]) => new T.Vector2(-z, y)));
  k.add(new T.ExtrudeGeometry(fin, { depth: 0.24, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-0.12, 0, 0), tail);
  for (const s of [-1, 1]) {
    // Upturned wing tips
    k.add(at(new T.BoxGeometry(0.1, 1.5, 0.9).rotateZ(-s * 0.25), s * 15.75, middle + 1.4, -5.6), tail);
    // Engines hang ahead of the wings
    k.add(at(new T.CylinderGeometry(1.0, 0.72, 3.4, 18).rotateX(Math.PI / 2), s * 5.1, 1.55, 2.9), white).add(at(new T.CylinderGeometry(1.03, 1.0, 0.3, 18).rotateX(Math.PI / 2), s * 5.1, 1.55, 4.6), grey);
    k.add(at(new T.CylinderGeometry(0.86, 0.86, 0.05, 18).rotateX(Math.PI / 2), s * 5.1, 1.55, 4.76), 0x23282d).add(at(new T.ConeGeometry(0.26, 0.5, 10).rotateX(Math.PI / 2), s * 5.1, 1.55, 4.95), 0xdfe3e6);
    k.add(at(new T.BoxGeometry(0.22, 0.9, 2.6), s * 5.1, 2.62, 1.6), white);
    k.add(at(new T.SphereGeometry(0.1, 8, 6), s * 15.6, middle + 0.75, -4.7), s > 0 ? 0xd83a2f : 0x2f9d4f, 3);
  }
  if (gear) for (const [x, z, y] of [[0, half - 5.4, 0.36], [2.6, -1.6, 0.52], [-2.6, -1.6, 0.52]]) {
    k.post(x, z, y, middle - 1.6 - y + 0.5, 0.1, 0.12, grey, 8);
    for (const dx of [-0.32, 0.32]) k.add(at(new T.CylinderGeometry(y, y, 0.26, 14).rotateZ(Math.PI / 2), x + dx, y, z), 0x1c1d1f).add(at(new T.CylinderGeometry(y * 0.5, y * 0.5, 0.28, 10).rotateZ(Math.PI / 2), x + dx, y, z), 0xc9ced2);
  }
  k.build(root, material);
  root.userData.whole = true;
  return root;
}
