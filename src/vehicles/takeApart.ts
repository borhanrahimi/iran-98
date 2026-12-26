import * as T from "three";
import { Parts } from "./coachwork";
import { roadPaint } from "./fleet";
import { tinted } from "./look";

/** A car that can be driven keeps a version drawn in one piece, and shows its parts only to someone close by. */
export interface Standing {
  /** The one-piece version. */
  still: T.Object3D[];
  /** Holds everything that moves by itself: doors, wheels, wipers, seats. */
  parts: T.Object3D;
  /** Makes the parts out of the one piece, for cars that were built that way. */
  prepare?: () => void;
  /** Lamps and dust of the shared vehicle shader. */
  state: ReturnType<typeof roadPaint>["state"];
}
export const standingOf = (root: T.Object3D) => root.userData.standing as Standing | undefined;

/** Gives a car made of many meshes a version in one piece. Call before adding its plates and the shade under it. */
export function standIn(root: T.Object3D, pane = tinted) {
  const parts = new T.Object3D(), { body, glass } = new Parts().absorb(root).build(), { material, state } = roadPaint(true);
  parts.name = "Parts";
  // Badges are not part of the one piece, so they stay on the car itself
  const isBadge = (node: T.Object3D) => node instanceof T.Mesh && !!(node.material as T.MeshStandardMaterial).map;
  parts.add(...root.children.filter((node) => !isBadge(node)));
  parts.visible = false;
  const shell = new T.Mesh(body, material), still: T.Object3D[] = [shell];
  shell.castShadow = shell.receiveShadow = true;
  if (glass) still.push(new T.Mesh(glass, pane));
  root.add(parts, ...still);
  root.userData.standing = { still, parts, state } satisfies Standing;
}

/** Lets a car from the fleet be taken apart when somebody wants to get in. */
export function makeDrivable(root: T.Object3D, shell: T.Mesh, glass: T.Mesh | undefined, state: Standing["state"], roof: number) {
  const parts = new T.Object3D(), still = glass ? [shell, glass] : [shell];
  parts.name = "Parts";
  parts.visible = false;
  root.add(parts);
  root.userData.standing = { still, parts, state, prepare: () => takeApart(parts, shell, glass, roof) } satisfies Standing;
}

/**
 * Sorts the triangles of a one-piece car into four wheels, the cabin that stays when a door opens, and the panels.
 * They keep the paint of the whole, so nothing changes in looks.
 */
function takeApart(parts: T.Object3D, shell: T.Mesh, glass: T.Mesh | undefined, roof: number) {
  const { attributes } = shell.geometry, { position, uv, hub } = attributes, paint = shell.material as T.Material;
  const panels: number[] = [], cabin: number[] = [], steering: number[] = [], hollow: number[] = [], wheels = new Map<string, { at: T.Vector3; faces: number[] }>();
  for (let i = 0; i < position.count; i += 3) {
    const kind = hub.getW(i), gloss = uv.getX(i);
    // The wipers are made anew
    if (kind > 2.5 && kind < 3.5) continue;
    if (kind > 3.5) { steering.push(i); continue; }
    if (kind > 0.5) {
      const name = `Wheel${kind > 1.5 ? "F" : "R"}${hub.getX(i) > 0 ? "L" : "R"}`;
      if (!wheels.has(name)) wheels.set(name, { at: new T.Vector3(hub.getX(i), hub.getY(i), hub.getZ(i)), faces: [] });
      wheels.get(name)!.faces.push(i);
    } else if (gloss > 0.97) hollow.push(i);
    else if (Math.abs(gloss - 0.95) < 0.005 && position.getY(i) < roof - 0.06) cabin.push(i);
    else panels.push(i);
  }
  const piece = (faces: number[], name: string, away?: T.Vector3) => {
    const geometry = new T.BufferGeometry();
    for (const key of Object.keys(attributes)) {
      // Real wheels turn as objects, so the shader leaves these alone
      if (key === "hub") { geometry.setAttribute(key, new T.BufferAttribute(new Float32Array(faces.length * 12), 4)); continue; }
      const { array, itemSize } = attributes[key] as T.BufferAttribute, size = itemSize * 3, copy = new Float32Array(faces.length * size);
      faces.forEach((from, to) => copy.set(array.subarray(from * itemSize, from * itemSize + size), to * size));
      geometry.setAttribute(key, new T.BufferAttribute(copy, itemSize));
    }
    if (away) geometry.translate(-away.x, -away.y, -away.z);
    const material = paint.clone(), mesh = new T.Mesh(geometry, material);
    material.name = name;
    // Clones forget these two
    material.onBeforeCompile = paint.onBeforeCompile;
    material.customProgramCacheKey = paint.customProgramCacheKey;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };
  parts.add(piece(panels, "Pearl"), piece(cabin, "Upholstery"), piece(hollow, "Hollow"), piece(steering, "Steering"));
  for (const [name, { at, faces }] of wheels) {
    const node = new T.Object3D();
    node.name = name;
    node.position.copy(at);
    node.add(piece(faces, "Rubber", at));
    parts.add(node);
  }
  if (!glass) return;
  const panes = new T.Mesh(glass.geometry, (glass.material as T.Material).clone());
  panes.material.name = "Smoke";
  parts.add(panes);
}
