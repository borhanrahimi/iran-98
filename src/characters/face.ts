import { type BufferAttribute, BoxGeometry, Color, Matrix4, Mesh, MeshStandardMaterial, Object3D, type SkinnedMesh, SphereGeometry, Vector3 } from "three";
import { at, merge, tint } from "../environment/kit";

/** What a face is doing. Whoever owns the figure changes it; the face follows. */
export interface Mood {
  /** Speaking, from 0 to 1. */
  talk: number;
  /** Looking down: how far the lids hang, 0 to 1. */
  lids: number;
}

const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
const DARK = 0x43181a, TEETH = 0xf2ece0;

/** Attaches something to a bone, in the coordinates the figure was modelled in: upright, facing +Z, feet at 0. */
export function onBone(figure: SkinnedMesh, name: string) {
  const { bones, boneInverses } = figure.skeleton, i = bones.findIndex((bone) => bone.name === name), node = new Object3D();
  if (i < 0) throw new Error("Missing bone " + name);
  node.matrixAutoUpdate = false;
  node.matrix.copy(new Matrix4().multiplyMatrices(boneInverses[i], figure.bindMatrix));
  bones[i].add(node);
  return node;
}

/** Colour and place of the modelled surface nearest to a point. */
function nearest(figure: SkinnedMesh, x: number, y: number, z: number) {
  const position = figure.geometry.getAttribute("position") as BufferAttribute, color = figure.geometry.getAttribute("color");
  const p = new Vector3(), goal = new Vector3(x, y, z);
  let best = 0, gap = Infinity;
  for (let i = 0; i < position.count; i++) {
    const far = p.fromBufferAttribute(position, i).distanceToSquared(goal);
    if (far < gap) [best, gap] = [i, far];
  }
  return new Color(color.getX(best), color.getY(best), color.getZ(best));
}

/**
 * Lids that blink and a mouth that opens. The modelled eyes and lips stay as they are; these parts only
 * appear while they move, so a calm face costs nothing to draw.
 */
export function createFace(figure: SkinnedMesh, mood: Mood) {
  const node = onBone(figure, "Head");
  // The cheekbone gives the skin colour
  const skin = nearest(figure, 0.1, 1.6, 0.075), lash = skin.clone().multiplyScalar(0.42);
  const position = figure.geometry.getAttribute("position");
  let front = 0;
  for (let i = 0; i < position.count; i++) if (Math.abs(position.getX(i)) < 0.012 && Math.abs(position.getY(i) - 1.562) < 0.007) front = Math.max(front, position.getZ(i));

  const lids = new Mesh(merge([-1, 1].flatMap((s) => [
    at(tint(new SphereGeometry(1, 8, 6).scale(0.0275, 0.0145, 0.0125), skin), s * 0.0497, -0.0135, 0.1305),
    at(tint(new BoxGeometry(0.044, 0.004, 0.005), lash), s * 0.0497, -0.026, 0.1375, s * 0.25),
  ])), material);
  lids.position.y = 1.6545;
  const mouth = new Mesh(merge([
    tint(new SphereGeometry(1, 10, 6).scale(0.024, 0.0135, 0.006), DARK),
    at(tint(new BoxGeometry(0.028, 0.005, 0.006), TEETH), 0, 0.007, 0.002),
  ]), material);
  mouth.position.set(0, 1.5585, front - 0.0015);
  for (const part of [lids, mouth]) {
    part.visible = false;
    part.receiveShadow = true;
    node.add(part);
  }

  let time = Math.random() * 20, wait = 1 + Math.random() * 4, blink = 1, open = 0;
  return (dt: number) => {
    time += dt;
    wait -= dt;
    if (wait < 0) {
      // Now and then twice in a row
      wait = Math.random() < 0.18 ? 0.28 : 1.6 + Math.random() * 4.2;
      blink = 0;
    }
    blink = Math.min(1, blink + dt / 0.17);
    const shut = Math.max(mood.lids * 0.5, Math.sin(Math.PI * Math.min(1, blink * 1.15)));
    lids.visible = shut > 0.04;
    lids.scale.y = Math.max(0.05, shut);
    // Syllables come in groups with short breaths between them
    const phrase = Math.max(0, Math.sin(time * 1.3) + 0.55), syllable = 0.35 + 0.65 * Math.abs(Math.sin(time * 8.7) * Math.cos(time * 5.1));
    open += (mood.talk * Math.min(1, phrase) * syllable - open) * (1 - Math.exp(-26 * dt));
    mouth.visible = open > 0.06;
    mouth.scale.set(1 - open * 0.22, Math.max(0.08, open), 1);
  };
}
