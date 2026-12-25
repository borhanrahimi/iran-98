import * as T from "three";
import type { CarSpec } from "./garage";

/** Materials that swing with the door. Seats, wheels and lining stay behind. */
const PANELS = new Set(["Pearl", "Graphite", "Smoke", "Seam", "Alloy", "Rubber"]);
type Corner = number[];

/**
 * Cuts the driver's door out of a finished car, so any body can have one that opens.
 * Triangles crossing its outline are split, which leaves the closed car looking exactly as before.
 */
export function cutDoor(root: T.Object3D, { door }: CarSpec) {
  const { front, back, low, belt, high, slope, inner, upper, hinge } = door;
  const tilt = (inner - upper) / (high - low);
  /** Half spaces [x, y, z, offset] that the door lies inside of. */
  const planes: [number, number, number, number][] = [
    [1, tilt, 0, -(inner + tilt * low)], [0, 0, 1, -back], [0, 0, -1, front], [0, -slope, -1, front + slope * belt], [0, 1, 0, -low], [0, -1, 0, high],
  ];
  const leaf = new T.Object3D();
  leaf.name = "Door";
  leaf.position.set(hinge, 0, front);
  root.updateMatrixWorld(true);
  const toRoot = new T.Matrix4(), base = root.matrixWorld.clone().invert(), found: T.Mesh[] = [];
  root.traverse((node) => {
    const mesh = node as T.Mesh;
    if (mesh.isMesh && !(mesh instanceof T.InstancedMesh) && !mesh.parent!.name.startsWith("Wheel") && PANELS.has((mesh.material as T.Material).name)) found.push(mesh);
  });
  for (const mesh of found) {
    toRoot.multiplyMatrices(base, mesh.matrixWorld);
    const whole = mesh.geometry.clone().applyMatrix4(toRoot), { attributes, index } = whole;
    const names = Object.keys(attributes), sizes = names.map((name) => attributes[name].itemSize), at = names.indexOf("position");
    let start = 0;
    for (let i = 0; i < at; i++) start += sizes[i];
    const read = (i: number): Corner => names.flatMap((name, n) => Array.from({ length: sizes[n] }, (_, k) => attributes[name].getComponent(i, k)));
    const side = (c: Corner, [x, y, z, w]: (typeof planes)[number]) => x * c[start] + y * c[start + 1] + z * c[start + 2] + w;
    const swinging: Corner[] = [], fixed: Corner[] = [];
    const fan = (list: Corner[], shape: Corner[]) => { for (let i = 2; i < shape.length; i++) list.push(shape[0], shape[i - 1], shape[i]); };
    for (let f = 0, n = (index ?? attributes.position).count; f < n; f += 3) {
      let shape = [0, 1, 2].map((k) => read(index ? index.getX(f + k) : f + k));
      const whole = shape, rest: Corner[][] = [];
      for (const plane of planes) {
        const inside: Corner[] = [], outside: Corner[] = [];
        shape.forEach((a, i) => {
          const b = shape[(i + 1) % shape.length], da = side(a, plane), db = side(b, plane);
          (da >= 0 ? inside : outside).push(a);
          if (da >= 0 === db >= 0) return;
          const cut = a.map((v, k) => v + ((b[k] - v) * da) / (da - db));
          inside.push(cut);
          outside.push(cut);
        });
        if (outside.length > 2) rest.push(outside);
        shape = inside;
        if (shape.length < 3) break;
      }
      if (shape.length < 3) fan(fixed, whole);
      else {
        fan(swinging, shape);
        for (const part of rest) fan(fixed, part);
      }
    }
    if (!swinging.length) continue;
    const build = (corners: Corner[]) => {
      const geometry = new T.BufferGeometry();
      let offset = 0;
      names.forEach((name, n) => {
        const from = offset;
        geometry.setAttribute(name, new T.Float32BufferAttribute(corners.flatMap((c) => c.slice(from, from + sizes[n])), sizes[n]));
        offset += sizes[n];
      });
      return geometry;
    };
    const panel = new T.Mesh(build(swinging).translate(-hinge, 0, -front), mesh.material);
    panel.castShadow = mesh.castShadow;
    panel.receiveShadow = mesh.receiveShadow;
    leaf.add(panel);
    if ((mesh.material as T.Material).name === "Pearl" && (mesh.material as T.Material).side === T.FrontSide) {
      // The inside of the door
      const lining = new T.Mesh(panel.geometry, new T.MeshStandardMaterial({ color: 0x4a4c54, roughness: 0.9, side: T.BackSide }));
      lining.receiveShadow = true;
      leaf.add(lining);
    }
    mesh.geometry = build(fixed).applyMatrix4(toRoot.invert());
  }
  root.add(leaf);
  return leaf;
}
