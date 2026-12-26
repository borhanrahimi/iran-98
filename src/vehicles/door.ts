import * as T from "three";
import type { CarSpec } from "./garage";

/** Materials that swing with the door. Seats, wheels and lining stay behind. */
const PANELS = new Set(["Pearl", "Graphite", "Smoke", "Seam", "Alloy", "Rubber"]);
type Corner = number[];

const lining = new T.MeshStandardMaterial({ color: 0x5b5148, roughness: 0.95, side: T.DoubleSide }), handle = new T.MeshStandardMaterial({ color: 0x2b2927, roughness: 0.9 });
const vinyl = new T.MeshStandardMaterial({ color: 0x343941, roughness: 0.85, side: T.DoubleSide }), veneer = new T.MeshStandardMaterial({ color: 0x8f4a20, roughness: 0.5 }), bright = new T.MeshStandardMaterial({ color: 0xd3d7dd, roughness: 0.28, metalness: 0.35 });

/**
 * With every door shut a car is drawn in one piece, which saves dozens of draw calls.
 * Call once all doors are cut; the result switches between the two.
 */
export function joinDoors(root: T.Object3D, leaves: T.Object3D[]) {
  const bodies: { mesh: T.Mesh; whole: T.BufferGeometry; cut: T.BufferGeometry }[] = [];
  root.traverse((node) => {
    const mesh = node as T.Mesh;
    if (mesh.isMesh && mesh.userData.whole) bodies.push({ mesh, whole: mesh.userData.whole, cut: mesh.geometry });
  });
  let apart: boolean | undefined;
  return (open: boolean) => {
    if (open === apart) return;
    apart = open;
    for (const { mesh, whole, cut } of bodies) mesh.geometry = open ? cut : whole;
    for (const leaf of leaves) leaf.visible = open;
  };
}

/** Where a door hangs: `side` is 1 for the car's left and -1 for its right. */
export interface Place { side: 1 | -1; rear: boolean }

/**
 * Cuts a door out of a finished car, so any body can have one that opens.
 * Triangles crossing its outline are split, which leaves the closed car looking exactly as before.
 */
export function cutDoor(root: T.Object3D, { door, rear, wood }: CarSpec, place: Place = { side: 1, rear: false }) {
  const { low, belt, high, inner, upper } = door, { side: left } = place, hinge = door.hinge * left;
  const front = place.rear ? door.back : door.front, back = place.rear ? rear ?? door.back : door.back, slope = place.rear ? 0 : door.slope;
  const tilt = (inner - upper) / (high - low);
  /** Half spaces [x, y, z, offset] that the door lies inside of. */
  const planes: [number, number, number, number][] = [
    [left, tilt, 0, -(inner + tilt * low)], [0, 0, 1, -back], [0, 0, -1, front], [0, -slope, -1, front + slope * belt], [0, 1, 0, -low], [0, -1, 0, high],
  ];
  const leaf = new T.Object3D();
  leaf.name = "Door";
  leaf.position.set(hinge, 0, front);
  root.updateMatrixWorld(true);
  const toRoot = new T.Matrix4(), base = root.matrixWorld.clone().invert(), found: T.Mesh[] = [];
  root.traverse((node) => {
    const mesh = node as T.Mesh;
    if (mesh.isMesh && !(mesh instanceof T.InstancedMesh) && !/^(Wheel|Door)/.test(mesh.parent!.name) && PANELS.has((mesh.material as T.Material).name)) found.push(mesh);
  });
  for (const mesh of found) {
    toRoot.multiplyMatrices(base, mesh.matrixWorld);
    const whole = mesh.geometry.clone().applyMatrix4(toRoot), { attributes, index } = whole;
    const names = Object.keys(attributes), sizes = names.map((name) => attributes[name].itemSize), at = names.indexOf("position");
    let start = 0;
    for (let i = 0; i < at; i++) start += sizes[i];
    const read = (i: number): Corner => names.flatMap((name, n) => Array.from({ length: sizes[n] }, (_, k) => attributes[name].getComponent(i, k)));
    const side = (c: Corner, [x, y, z, w]: (typeof planes)[number]) => x * c[start] + y * c[start + 1] + z * c[start + 2] + w;
    // Most of a car is nowhere near this door: those triangles are copied as they are
    const swinging: Corner[] = [], fixed: Corner[] = [], kept: number[] = [], { position } = attributes;
    const beyond = (corners: number[]) => planes.some(([x, y, z, w]) => corners.every((i) => x * position.getX(i) + y * position.getY(i) + z * position.getZ(i) + w < 0));
    const fan = (list: Corner[], shape: Corner[]) => { for (let i = 2; i < shape.length; i++) list.push(shape[0], shape[i - 1], shape[i]); };
    for (let f = 0, n = (index ?? attributes.position).count; f < n; f += 3) {
      const corners = [0, 1, 2].map((k) => (index ? index.getX(f + k) : f + k));
      if (beyond(corners)) { kept.push(...corners); continue; }
      let shape = corners.map(read);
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
    const build = (corners: Corner[], copied: number[] = []) => {
      const geometry = new T.BufferGeometry();
      let offset = 0;
      names.forEach((name, n) => {
        const from = offset;
        const size = sizes[n], source = attributes[name], values = new Float32Array((copied.length + corners.length) * size);
        let to = 0;
        for (const i of copied) for (let k = 0; k < size; k++) values[to++] = source.getComponent(i, k);
        for (const c of corners) for (let k = 0; k < size; k++) values[to++] = c[from + k];
        geometry.setAttribute(name, new T.BufferAttribute(values, size));
        offset += sizes[n];
      });
      return geometry;
    };
    const panel = new T.Mesh(build(swinging).translate(-hinge, 0, -front), mesh.material);
    panel.castShadow = mesh.castShadow;
    panel.receiveShadow = mesh.receiveShadow;
    leaf.add(panel);
    if ((mesh.material as T.Material).name === "Pearl") {
      // The trim on the inside, a little way in from the paint
      const inside = new T.Mesh(panel.geometry.clone().translate(-left * 0.024, 0, 0), wood ? vinyl : lining);
      leaf.add(inside);
    }
    mesh.userData.whole ??= mesh.geometry;
    mesh.geometry = build(fixed, kept).applyMatrix4(toRoot.invert());
  }
  const rest = new T.Mesh(new T.BoxGeometry(0.075, 0.05, (front - back) * 0.42), handle);
  rest.position.set(-left * 0.075, belt - 0.24, (back - front) * 0.48);
  leaf.add(rest);
  if (wood) {
    const middle = (back - front) / 2, long = (front - back) * 0.86;
    const cap = new T.Mesh(new T.BoxGeometry(0.02, 0.095, long), veneer), pull = new T.Mesh(new T.BoxGeometry(0.02, 0.018, 0.11), bright), crank = new T.Mesh(new T.BoxGeometry(0.02, 0.016, 0.1).rotateX(0.5), bright);
    cap.position.set(-left * 0.05, belt - 0.08, middle);
    pull.position.set(-left * 0.066, belt - 0.08, middle * 0.55);
    crank.position.set(-left * 0.06, belt - 0.33, middle * 0.6);
    leaf.add(cap, pull, crank);
  }
  root.add(leaf);
  return leaf;
}
