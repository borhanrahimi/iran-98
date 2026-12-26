import { Quaternion, type SkinnedMesh, Vector3, type Object3D } from "three";
import type { Assets } from "../assets";
import type { Rig } from "./character";
import { createWalkAnimation, type Gait, type Motion } from "./animation";
import { createFace, type Mood } from "./face";
import { createFlutter, type Loose } from "./flutter";

/** The player, who is the same person in every city. */
const PLAYER = "player/streetwear";

interface Options {
  /** File under `public/models/characters`, without the extension. Every figure shares the player's skeleton. */
  model?: string;
  /** What swings with the body besides the hem of a shirt: open locks of hair, or a long coat. */
  loose?: Loose;
  gait?: Gait;
  motion?: Motion;
  /** Adjusts the rig after the gait and before the model copies it. */
  pose?: (dt: number) => void;
  /** What the face is doing. Faces only move when this is given. */
  mood?: Mood;
  /** Called once the figure is in place, to hang things on it. */
  dress?: (figure: SkinnedMesh) => void;
}

/** Hip joints of the procedural rig at rest, right and left. */
const HIPS = [new Vector3(-0.088, 0.9, 0), new Vector3(0.088, 0.9, 0)];

/** Transfer the shared gait to the generated skeleton and compensate for its root pivot. */
export function createFigure(assets: Pick<Assets, "loadGLB">, rig: Rig, { model = PLAYER, loose = model === PLAYER ? "hair" : undefined, gait, motion, pose, mood, dress }: Options = {}) {
  const step = createWalkAnimation(rig, gait, motion);
  let sync: (() => void) | undefined, live: ((dt: number, ahead: number, side: number, turn: number) => void) | undefined;

  async function attach() {
    const { scene } = await assets.loadGLB(`./models/characters/${model}.glb`);
    function joint(name: string) {
      const node = scene.getObjectByName(name);
      if (!node) throw new Error("Missing bone " + name);
      return node;
    }
    const chest = joint("Chest");
    const sources: [Object3D, Object3D][] = [[joint("Head"), rig.head]];
    for (const [i, side] of ["R", "L"].entries()) {
      sources.push([joint("Arm"+side), rig.arms[i]], [joint("Forearm"+side), rig.elbows[i]],
        [joint("Shin"+side), rig.knees[i]]);
    }
    const legs = ["R", "L"].map((side, i) => {
      const thigh = joint("Thigh" + side);
      return { thigh, offset: thigh.position.clone().sub(HIPS[i]), foot: scene.getObjectByName("Foot" + side) };
    });
    const inverse = new Quaternion();
    scene.traverse(node => { node.castShadow = node.receiveShadow = true; });
    const update = () => {
      chest.quaternion.copy(rig.torso.quaternion);
      // The GLB chest is also the skeleton root. Lean around the hips and
      // cancel that rotation on the legs, as on the procedural rig.
      chest.position.copy(rig.torso.position);
      inverse.copy(chest.quaternion).invert();
      for (let i = 0; i < legs.length; i++) {
        const { thigh, offset, foot } = legs[i];
        thigh.position.copy(rig.legs[i].position).add(offset).sub(chest.position).applyQuaternion(inverse);
        thigh.quaternion.copy(inverse).multiply(rig.legs[i].quaternion);
        if (foot) foot.quaternion.copy(rig.feet[i].quaternion);
      }
      for (let i=0; i<sources.length; i++) {
        const [bone, source] = sources[i];
        bone.quaternion.copy(source.quaternion);
      }
    };
    update();
    // Keep the ground shadow visible when replacing the procedural figure.
    for (const part of [rig.torso, ...rig.legs]) part.visible = false;
    rig.body.add(scene);
    const figure = scene.getObjectByProperty("isSkinnedMesh", true) as SkinnedMesh | undefined;
    if (figure) {
      const flutter = createFlutter(figure, loose), face = mood && createFace(figure, mood);
      dress?.(figure);
      live = (dt, ahead, side, turn) => {
        flutter(dt, ahead, side, turn, motion?.tread ?? 0);
        face?.(dt);
      };
    }
    sync = update;
  }
  void attach().catch(error => console.warn(`Using procedural figure for ${model}`, error));
  return (distance: number, dt: number, reset = false, turnRate = 0, side = 0) => {
    step(distance, dt, reset, turnRate, side);
    pose?.(dt);
    sync?.();
    if (dt) live?.(dt, distance / dt, side / dt, turnRate);
  };
}
