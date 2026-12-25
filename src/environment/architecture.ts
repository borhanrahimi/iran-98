import * as T from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { archWall, at, instances, merge, solid, surface, turned, worldUV, type Place } from "./kit";
import type { Materials } from "./materials";

const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => at(new T.BoxGeometry(w, h, d), x, y + h / 2, z);

function scaleUV(geo: T.BufferGeometry, u: number, v: number) {
  const uv = geo.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
  return geo;
}

export const COLUMN_HEIGHT = 5;

/** Stone column with moulded base, gentle entasis and a three-tier muqarnas capital. */
export function columnGeometry() {
  const base = scaleUV(toCreasedNormals(turned([[0.33, 0.16], [0.35, 0.2], [0.35, 0.25], [0.31, 0.29], [0.27, 0.31], [0.27, 0.35], [0.3, 0.38], [0.3, 0.42], [0.25, 0.46]], 28), 0.7), 1, 0.3);
  const shaft: [number, number][] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    shaft.push([0.235 - 0.045 * t + 0.012 * Math.sin(Math.PI * t), 0.44 + t * 3.76]);
  }
  const necking = turned([[0.19, 4.14], [0.23, 4.17], [0.23, 4.21], [0.19, 4.24]], 28);
  const tiers = [0, 1, 2].map((tier) => {
    const r = 0.2 + tier * 0.085, y = 4.22 + tier * 0.2;
    const scallop = (angle: number, row: number) => 1 + (row ? 0.16 : 0.04) * (Math.abs(Math.sin(4 * angle + (tier * Math.PI) / 2)) - 0.4);
    return toCreasedNormals(turned([[r, y], [r + 0.035, y + 0.09], [r + 0.105, y + 0.17], [r + 0.105, y + 0.2], [r * 0.6, y + 0.2]], 48, scallop), 0.6);
  });
  return merge([
    worldUV(box(0.74, 0.17, 0.74)),
    base,
    scaleUV(turned(shaft, 28), 1, 2.6),
    necking,
    ...tiers,
    worldUV(box(0.98, 0.18, 0.98, 0, 4.82)),
  ]);
}

/** Open octagonal ring whose corners sit above the eight columns. */
function octagon(profile: [number, number][]) {
  return toCreasedNormals(turned(profile, 8).rotateY(Math.PI / 8), 0.3);
}

/** The eight-column pavilion over the tomb, on circular steps with a ribbed copper dome. */
export function buildPavilion(parent: T.Object3D, m: Pick<Materials, "stone" | "frieze" | "girih" | "ceiling" | "copper" | "gold" | "tomb">, x: number, z: number) {
  const root = new T.Object3D();
  root.position.set(x, 0, z);
  parent.add(root);

  const steps = 5, rise = 0.17, floor = steps * rise, tall = 0.86;
  const treads: T.BufferGeometry[] = [];
  for (let i = 0; i < steps; i++) {
    const r = 5.75 - i * 0.33, y = i * rise;
    treads.push(worldUV(at(new T.CylinderGeometry(r - 0.04, r - 0.04, rise - 0.05, 72), 0, y + (rise - 0.05) / 2, 0), 2));
    treads.push(worldUV(at(new T.CylinderGeometry(r, r, 0.05, 72), 0, y + rise - 0.025, 0), 2));
  }
  solid(root, merge(treads), m.stone);

  const places: Place[] = [];
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * Math.PI) / 4;
    places.push({ x: 3.75 * Math.cos(a), y: floor, z: 3.75 * Math.sin(a), turn: -a, scale: [0.86, tall, 0.86] });
  }
  instances(root, columnGeometry(), m.stone, places);

  // Entablature: architrave, tiled frieze, projecting cornice
  const top = floor + COLUMN_HEIGHT * tall;
  const ring = octagon([
    [3.4, top], [4.2, top], [4.2, top + 0.22], [4.3, top + 0.26], [4.3, top + 0.32], [4.18, top + 0.32],
    [4.18, top + 1.0], [4.34, top + 1.04], [4.38, top + 1.12], [4.62, top + 1.2], [4.78, top + 1.24], [4.78, top + 1.36], [3.4, top + 1.4],
  ]);
  solid(root, merge([worldUV(ring, 2)]), m.stone);
  solid(root, scaleUV(octagon([[4.2, top + 0.34], [4.2, top + 0.99]]), 16, 1), m.frieze, false);
  solid(root, scaleUV(octagon([[3.38, top + 0.7], [3.38, top]]), 24, 1.2), m.girih, false);

  // Mosaic ceiling
  const vault: [number, number][] = [];
  for (let i = 0; i <= 10; i++) vault.push([3.42 * Math.sin((i / 10) * Math.PI / 2) + 0.001, top + 0.55 + 0.8 * Math.cos((i / 10) * Math.PI / 2)]);
  const ceiling = turned(vault, 48), pos = ceiling.getAttribute("position"), uv = ceiling.getAttribute("uv");
  for (let i = 0; i < pos.count; i++) uv.setXY(i, 0.5 + pos.getX(i) / 6.9, 0.5 + pos.getZ(i) / 6.9);
  solid(root, ceiling, m.ceiling, false);

  // Dome in the shape of a dervish's hat, with sixteen raised seams
  const curve = new T.CatmullRomCurve3(
    [[4.42, 1.34], [4.4, 1.95], [4.22, 2.3], [3.2, 2.78], [2.15, 3.32], [1.1, 3.76], [0.05, 4.02]].map(([r, y]) => new T.Vector3(r, top + y, 0)),
  );
  const rows = 28, points = curve.getSpacedPoints(rows);
  const dome = turned(points.map((p) => [Math.max(p.x, 0.02), p.y] as [number, number]), 160, (angle, row) => {
    const seam = Math.pow(Math.abs(Math.cos(angle * 8)), 10);
    return 1 + (0.055 * seam - 0.02) * Math.min(1, (rows - row) / 8);
  });
  solid(root, scaleUV(toCreasedNormals(dome, 0.16), 8, 2), m.copper);
  solid(root, turned([[0.16, 4.08], [0.2, 4.14], [0.07, 4.22], [0.17, 4.33], [0.17, 4.42], [0.05, 4.52], [0.1, 4.6], [0.1, 4.66], [0.025, 4.76], [0.005, 5.1]].map(([r, y]) => [r, top + y - 0.12] as [number, number]), 16), m.gold);

  // Alabaster tomb
  solid(root, merge([
    worldUV(box(1.5, 0.12, 2.7, 0, floor)), worldUV(box(1.24, 0.1, 2.44, 0, floor + 0.12)),
    worldUV(box(1, 0.4, 2.2, 0, floor + 0.22)), worldUV(box(1.1, 0.06, 2.3, 0, floor + 0.62)),
  ]), m.stone);
  solid(root, at(new T.PlaneGeometry(1.02, 2.2).rotateX(-Math.PI / 2), 0, floor + 0.684, 0), m.tomb, false);
}

const BAY = 4;

/** Repeating arcade: brick wall with a pointed niche, floral tile surround, dado, frieze and cornice. */
export function buildArcade(parent: T.Object3D, m: Materials, places: Place[]) {
  const arch = { width: 2.7, spring: 1.95, rise: 1.15 };
  instances(parent, merge([worldUV(archWall(BAY, 4.3, 0.7, arch), 1.3)]), m.brick, places);
  instances(parent, merge([
    worldUV(at(archWall(3.4, 3.42, 0.05, arch), 0, 0.12, 0.68), 1.6),
  ]), m.floral, places, { cast: false });
  instances(parent, merge([
    worldUV(box(0.42, 0.34, 0.16, -1.79, 0, 0.74)), worldUV(box(0.42, 0.34, 0.16, 1.79, 0, 0.74)),
    worldUV(box(0.22, 3.6, 0.1, -1.89, 0, 0.72)), worldUV(box(0.22, 3.6, 0.1, 1.89, 0, 0.72)),
    worldUV(box(BAY, 0.09, 0.2, 0, 3.58, 0.7)),
    worldUV(box(BAY, 0.12, 1.02, 0, 4.2, 0.4)), worldUV(box(BAY, 0.14, 1.2, 0, 4.32, 0.42)),
  ]), m.stone, places);
  const plane = (w: number, h: number, y: number, z: number) => at(new T.PlaneGeometry(w, h), 0, y + h / 2, z);
  instances(parent, plane(BAY, 0.52, 3.67, 0.715), m.frieze, places, { cast: false });
  instances(parent, plane(2.8, 3.2, 0, 0.06), m.plaster, places, { cast: false });
  instances(parent, merge([scaleUV(plane(2.75, 1.05, 0, 0.09), 5.2, 2)]), m.girih, places, { cast: false });
}

/** Long columned hall closing the garden behind the tomb. Its front edge is at `z`. */
export function buildTalar(parent: T.Object3D, m: Materials, z: number) {
  const width = 23, depth = 5, floor = 0.6, rows = 8, scale = 0.86;
  const root = new T.Object3D();
  root.position.z = z;
  parent.add(root);
  const top = floor + COLUMN_HEIGHT * scale;
  solid(root, merge([
    ...[0, 1, 2].map((i) => worldUV(box(9, 0.2 * (3 - i) - 0.02, 0.36, 0, 0, 0.18 + i * 0.36), 2)),
    worldUV(box(width, floor, depth, 0, 0, -depth / 2), 2),
    worldUV(box(width, 0.34, depth + 0.1, 0, top, -depth / 2), 2),
    worldUV(box(width - 0.1, 0.72, depth, 0, top + 0.34, -depth / 2), 2),
    worldUV(box(width + 0.4, 0.12, depth + 0.5, 0, top + 1.06, -depth / 2), 2),
    worldUV(box(width + 0.7, 0.16, depth + 0.8, 0, top + 1.18, -depth / 2), 2),
  ]), m.stone);
  const places: Place[] = [];
  for (let i = 0; i < rows; i++) places.push({ x: (i - (rows - 1) / 2) * 3, y: floor, z: -0.55, scale });
  instances(root, columnGeometry(), m.stone, places);
  solid(root, at(scaleUV(new T.PlaneGeometry(width - 0.1, 0.66), 16, 1), 0, top + 0.7, 0.012), m.frieze, false);
}

/** Terracotta pot with a rolled rim. The soil surface sits at 0.42. */
export function potGeometry() {
  return toCreasedNormals(surface(20, 9, (u, v, out) => {
    const row = Math.round(v * 9);
    const [r, y] = [[0.17, 0], [0.19, 0.03], [0.25, 0.26], [0.28, 0.38], [0.33, 0.4], [0.34, 0.45], [0.33, 0.48], [0.29, 0.48], [0.28, 0.42], [0, 0.42]][row];
    out.set(Math.cos(u * Math.PI * 2) * r, y, Math.sin(u * Math.PI * 2) * r);
  }), 0.7);
}

export { box as block };
