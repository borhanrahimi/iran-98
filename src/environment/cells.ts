import { DETAIL } from "../graphics";
import * as T from "three";
import { BEHIND } from "./kit";

/** Side of a cell in meters, and the fewest triangles worth splitting. */
const CELL = 26, WORTH = 1200;

/**
 * Splits scenery that spans the whole city into square cells, so the view, the shadows and the pool's
 * reflection only draw the parts near them.
 * Anything under an object marked `userData.whole` moves on its own and stays in one piece. Call it once everything is placed. Nothing changes in looks.
 */
export function splitIntoCells(root: T.Object3D) {
  const found: T.Mesh[] = [];
  root.traverse((node) => {
    const mesh = node as T.Mesh;
    for (let up: T.Object3D | null = node; up; up = up.parent) if (up.userData.whole) return;
    if (!mesh.isMesh || "isSkinnedMesh" in mesh || "isReflector" in mesh || mesh.children.length) return;
    // Sky and mountains surround everything
    if (mesh.renderOrder <= BEHIND.ground && !Array.isArray(mesh.material)) found.push(mesh);
  });
  for (const mesh of found) {
    const { index, attributes } = mesh.geometry, corners = (index ?? attributes.position).count;
    const pieces = mesh instanceof T.InstancedMesh
      ? corners / 3 * mesh.count > WORTH ? splitCopies(mesh) : []
      : corners / 3 > WORTH ? splitFaces(mesh) : [];
    if (pieces.length < 2) continue;
    for (const piece of pieces) {
      piece.name = mesh.name;
      piece.userData = { ...mesh.userData };
      piece.position.copy(mesh.position);
      piece.quaternion.copy(mesh.quaternion);
      piece.scale.copy(mesh.scale);
      piece.updateMatrix();
      piece.matrixAutoUpdate = mesh.matrixAutoUpdate;
      piece.customDepthMaterial = mesh.customDepthMaterial;
      piece.castShadow = mesh.castShadow;
      piece.receiveShadow = mesh.receiveShadow;
      piece.renderOrder = mesh.renderOrder;
      piece.layers.mask = mesh.layers.mask;
    }
    mesh.parent!.add(...pieces);
    mesh.removeFromParent();
    if (mesh instanceof T.InstancedMesh) mesh.dispose();
    else mesh.geometry.dispose();
  }
}

/** Trees show their simpler leaves this many meters beyond the edge of a cell. */
const SIMPLE = 16;

/**
 * Hides small things too far away to make out. `userData.near` gives the distance in meters.
 * Plants with a simpler version in `userData.far` change to it, and back a little nearer.
 * Only for things that cast no shadow, because still shadows are kept between frames.
 */
export function hideDistant(root: T.Object3D) {
  const found: { mesh: T.Mesh; middle: T.Vector3; edge: number; near: number; full: T.BufferGeometry; far?: T.BufferGeometry }[] = [];
  root.updateMatrixWorld(true);
  root.traverse((node) => {
    const mesh = node as T.Mesh;
    if (!mesh.isMesh || !(node.userData.near || node.userData.far)) return;
    if (mesh instanceof T.InstancedMesh) mesh.computeBoundingSphere();
    else mesh.geometry.computeBoundingSphere();
    const { center, radius } = (mesh instanceof T.InstancedMesh ? mesh.boundingSphere : mesh.geometry.boundingSphere)!;
    found.push({ mesh, middle: center.clone().applyMatrix4(mesh.matrixWorld), edge: radius, near: node.userData.near ?? Infinity, full: mesh.geometry, far: node.userData.far });
  });
  return (eye: T.Vector3) => {
    for (const { mesh, middle, edge, near, full, far } of found) {
      const away = middle.distanceTo(eye);
      mesh.visible = away < edge + near * DETAIL.reach;
      if (far) mesh.geometry = away > (DETAIL.reach > 0.5 ? edge + SIMPLE * DETAIL.reach : 0) + (mesh.geometry === far ? -3 : 0) ? far : full;
    }
  };
}

const cellOf = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;

function group(count: number, cell: (i: number) => string) {
  const cells = new Map<string, number[]>();
  for (let i = 0; i < count; i++) {
    const key = cell(i), list = cells.get(key);
    if (list) list.push(i);
    else cells.set(key, [i]);
  }
  return [...cells.values()];
}

function splitCopies(mesh: T.InstancedMesh) {
  const matrix = new T.Matrix4(), color = new T.Color();
  const at = mesh.instanceMatrix.array;
  const cells = group(mesh.count, (i) => cellOf(at[i * 16 + 12], at[i * 16 + 14]));
  if (cells.length < 2) return [];
  return cells.map((list) => {
    const piece = new T.InstancedMesh(mesh.geometry, mesh.material, list.length);
    list.forEach((from, to) => {
      mesh.getMatrixAt(from, matrix);
      piece.setMatrixAt(to, matrix);
      if (!mesh.instanceColor) return;
      mesh.getColorAt(from, color);
      piece.setColorAt(to, color);
    });
    return piece;
  });
}

function splitFaces(mesh: T.Mesh) {
  const { index, attributes } = mesh.geometry, position = attributes.position;
  const corner = (i: number) => index ? index.getX(i) : i;
  const cells = group((index ?? position).count / 3, (face) => {
    let x = 0, z = 0;
    for (let k = 0; k < 3; k++) {
      const i = corner(face * 3 + k);
      x += position.getX(i) / 3;
      z += position.getZ(i) / 3;
    }
    return cellOf(x, z);
  });
  if (cells.length < 2) return [];
  return cells.map((faces) => {
    // Copy only the vertices this cell uses
    const used = new Map<number, number>(), order: number[] = [];
    for (const face of faces) for (let k = 0; k < 3; k++) {
      const i = corner(face * 3 + k);
      if (!used.has(i)) used.set(i, used.size);
      order.push(used.get(i)!);
    }
    const geometry = new T.BufferGeometry(), from = [...used.keys()];
    for (const [name, attribute] of Object.entries(attributes)) {
      const { array, itemSize, normalized } = attribute as T.BufferAttribute;
      const copy = new (array.constructor as Float32ArrayConstructor)(from.length * itemSize);
      from.forEach((i, to) => { for (let k = 0; k < itemSize; k++) copy[to * itemSize + k] = array[i * itemSize + k]; });
      geometry.setAttribute(name, new T.BufferAttribute(copy, itemSize, normalized));
    }
    geometry.setIndex(order);
    return new T.Mesh(geometry, mesh.material);
  });
}
