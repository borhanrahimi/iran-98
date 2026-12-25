import { type MeshStandardMaterial, OctahedronGeometry, type Vector3 } from "three";
import { createWalkAnimation } from "./animation";
import type { Assets } from "./assets";
import type { City } from "./city";

export function createGuide(assets: Assets, { x, z, shirt, radius }: City["guide"]) {
  const rig = assets.person(
    { shirt, vest: 0x3a2c26, trousers: 0x3b3a3d, shoes: 0x2b1d16, hair: 0x2a2523, longSleeves: true, moustache: true },
    x, z,
  );
  const { body } = rig;
  const animate = createWalkAnimation(rig);
  const marker = assets.mesh(new OctahedronGeometry(0.28), 0xffb611, x, 2.5, z);
  (marker.material as MeshStandardMaterial).emissive.set(0x8a5200);
  let last = 0;
  return {
    near(pos: Vector3) {
      return pos.distanceToSquared(body.position) < radius * radius;
    },
    update(now: number, completed: boolean) {
      animate(0, Math.min(0.05, Math.max(0, (now - last) / 1000)));
      last = now;
      marker.rotation.y = now * 0.002;
      marker.visible = !completed;
    },
  };
}
