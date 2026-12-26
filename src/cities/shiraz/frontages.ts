import * as T from "three";
import { random } from "../../environment/kit";
import { soil } from "./geography";
import { fields, houses } from "./growth";

type Part = { matrix: T.Matrix4; color: number };

/** Keep batches small enough to cull whole neighbourhoods, with separate near detail. */
export function buildFrontages(parent: T.Object3D) {
  const rng = random(713), root = new T.Object3D();
  root.userData.whole = true;
  parent.add(root);
  const cube = new T.BoxGeometry(), crown = new T.DodecahedronGeometry(0.5);
  const material = new T.MeshLambertMaterial();
  const batches = new Map<string, Part[]>();
  function add(x: number, y: number, z: number, w: number, h: number, d: number, angle: number, color: number, type = "wall") {
    const key = type + "/" + Math.floor(x / 128) + "/" + Math.floor(z / 128);
    let batch = batches.get(key);
    if (!batch) batches.set(key, batch = []);
    const matrix = new T.Matrix4().makeRotationY(angle).scale(new T.Vector3(w, h, d)).setPosition(x, y, z);
    batch.push({ matrix, color });
  }
  const paints = [0xc7ad88, 0xd9c7a8, 0xb88158, 0xe0cbb3, 0xd3ab80, 0xb4a395];
  for (const { x, z, width, depth, turn, kind, main } of houses) {
    // Loading bays and low metal roofs on the industrial approach to the airport.
    if (kind === "worker" && x > 320 && z > 520) {
      const base = soil(x, z), high = 5 + rng() * 2;
      add(x, base + high / 2 - 1.5, z, width, high + 3, depth, turn, 0xb0987e);
      add(x, base + high, z, width + 0.4, 0.4, depth + 0.4, turn, 0x7c888c);
      for (const side of [-depth / 2, depth / 2]) {
        add(x + side * Math.sin(turn), base + 2, z + side * Math.cos(turn), width * 0.6, 4, 0.2, turn, 0x59777b, "detail");
      }
      continue;
    }
    const floors = 1 + Math.floor(rng() * (kind === "modern" ? 7 : kind === "old" || kind === "garden" ? 2 : main ? 5 : 3));
    const y = soil(x, z), h = 3.1 * floors + 0.45, paint = paints[Math.floor(rng() * paints.length)];
    add(x, y + h / 2 - 1.5, z, width, h + 3, depth, turn, paint);
    add(x, y + h, z, width + 0.3, 0.32, depth + 0.3, turn, 0xe4d5b7);
    add(x, y + h + 0.85, z, width * 0.33, 1.6, depth * 0.31, turn, paint, "detail");
    const bays = Math.max(2, Math.floor(width / 3.2)), sin = Math.sin(turn), cos = Math.cos(turn);
    for (const side of [-1, 1]) for (let i = 0; i < bays; i++) {
      const u = width * ((i + 0.5) / bays - 0.5), v = side * depth / 2;
      for (let f = 0; f < floors; f++) {
        const door = !f && i === 0, shop = !f && main;
        add(x + cos * u + sin * v, y + f * 3.1 + (door || shop ? 1.2 : 1.8), z - sin * u + cos * v,
          width / bays * (shop ? 0.87 : 0.55), door || shop ? 2.4 : 1.45, 0.16, turn, door ? 0x614637 : 0x415159, "detail");
      }
    }
  }
  for (const field of fields) if (field.kind === "orchard") {
    const { x, z, width, depth, turn } = field;
    for (let u = 3; u < width - 2; u += 7) for (let v = 3; v < depth - 2; v += 7) {
      const a = x + (u - width / 2) * Math.cos(turn) + (v - depth / 2) * Math.sin(turn);
      const b = z - (u - width / 2) * Math.sin(turn) + (v - depth / 2) * Math.cos(turn);
      const y = soil(a, b);
      add(a, y + 1, b, 0.35, 2.4, 0.35, turn, 0x67523b);
      add(a, y + 3, b, 4, 3 + rng() * 2, 4, rng() * 6, rng() < 0.5 ? 0x536b33 : 0x748343, "tree");
    }
  }
  const color = new T.Color();
  for (const [key, parts] of batches) {
    const mesh = new T.InstancedMesh(key.startsWith("tree") ? crown : cube, material, parts.length);
    if (key.startsWith("detail")) mesh.userData.near = 170;
    parts.forEach(({ matrix, color: tint }, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color.setHex(tint));
    });
    root.add(mesh);
  }
}
