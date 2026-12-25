import { MathUtils } from "three";
import { createWalkAnimation } from "./animation";
import type { Assets } from "./assets";
import type { City } from "./city";
import type { Movement } from "./input";

const walkSpeed = 3.5;

export function createPlayer(assets: Assets, { spawn, bounds }: City) {
  const rig = assets.person({ shirt: 0x202028 }, ...spawn);
  const { body } = rig;
  const animate = createWalkAnimation(rig);
  const position = body.position;

  function reset() {
    position.set(spawn[0], 0, spawn[1]);
    body.rotation.y = Math.PI;
  }

  function update(dt: number, { dx, dz, running }: Movement) {
    if (!dx && !dz) return animate(0, dt);
    const distance = walkSpeed * (running ? 1.8 : 1) * dt;
    const step = distance / Math.hypot(dx, dz);
    position.x = MathUtils.clamp(position.x + dx * step, bounds.minX, bounds.maxX);
    position.z = MathUtils.clamp(position.z + dz * step, bounds.minZ, bounds.maxZ);
    body.rotation.y = Math.atan2(dx, dz);
    animate(distance, dt);
  }

  reset();
  return { position, reset, update };
}
