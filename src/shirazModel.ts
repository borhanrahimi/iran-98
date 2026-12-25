import { Quaternion, Vector3, type Object3D } from "three";
import type { Assets } from "./assets";
import type { Rig } from "./character";
import { createWalkAnimation } from "./animation";

/** Transfer the shared gait to the generated skeleton and compensate for its root pivot. */
export function createShirazAnimation(assets: Assets, rig: Rig) {
  const step = createWalkAnimation(rig);
  let sync: (() => void) | undefined;

  async function attach() {
    const { scene } = await assets.loadGLB("./models/characters/shiraz-streetwear.glb");
    function joint(name: string) {
      const node = scene.getObjectByName(name);
      if (!node) throw new Error("Missing player bone " + name);
      return node;
    }
    const chest = joint("Chest");
    const sources: [Object3D, Object3D][] = [[joint("Head"), rig.head]];
    for (const [i, side] of ["R", "L"].entries()) {
      sources.push([joint("Arm"+side), rig.arms[i]], [joint("Forearm"+side), rig.elbows[i]],
        [joint("Shin"+side), rig.knees[i]]);
    }
    const legs = ["R", "L"].map(side => {
      const thigh = joint("Thigh" + side);
      return { thigh, rest: thigh.position.clone(), foot: scene.getObjectByName("Foot" + side) };
    });
    const inverse = new Quaternion(), pivot = new Vector3(0, 0.9, 0);
    scene.traverse(node => { node.castShadow = node.receiveShadow = true; });
    const update = () => {
      chest.quaternion.copy(rig.torso.quaternion);
      // The GLB chest is also the skeleton root. Lean around the hips and
      // cancel that rotation on the legs, as on the procedural rig.
      chest.position.copy(rig.torso.position);
      inverse.copy(chest.quaternion).invert();
      for (let i = 0; i < legs.length; i++) {
        const { thigh, rest, foot } = legs[i];
        thigh.position.copy(rest).sub(pivot).applyQuaternion(inverse).add(pivot);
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
    sync = update;
  }
  void attach().catch(error => console.warn("Using original player model", error));
  return (distance: number, dt: number, reset = false, turnRate = 0) => {
    step(distance, dt, reset, turnRate);
    sync?.();
  };
}
