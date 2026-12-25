import { createShirazAnimation } from "./shirazModel";
import { MathUtils, Vector3 } from "three";
import type { Assets } from "./assets";
import { createCollider, type Footprint } from "./collision";
import type { City } from "./city";
import type { Movement } from "./input";

const turnSpeed = 10, turnResponse = 13;

/** Split a frame at the point where exponential easing falls below the speed cap. */
function turnStep(angle: number, dt: number) {
  const remaining = Math.abs(angle);
  const cappedTime = Math.max(0, remaining / turnSpeed - 1 / turnResponse);
  if (dt <= cappedTime) return Math.sign(angle) * turnSpeed * dt;
  const eased = (remaining - turnSpeed * cappedTime) * Math.exp(-turnResponse * (dt - cappedTime));
  return Math.sign(angle) * (remaining - eased);
}

export function createPlayer(assets: Assets, { spawn, bounds, blocks }: City) {
  const rig = assets.person({ shirt: 0x202028 }, ...spawn);
  const { body } = rig;
  const animate = createShirazAnimation(assets, rig);
  const position = body.position;
  const collide = createCollider(blocks);
  /** The parked car moves between visits, so it has its own footprint. */
  let car: Footprint | undefined, crowd: Footprint | undefined;
  const velocity = new Vector3(), desired = new Vector3(), previous = new Vector3();

  function reset() {
    position.set(spawn[0], 0, spawn[1]);
    velocity.set(0, 0, 0);
    body.visible = true;
    body.rotation.y = Math.PI;
    animate(0, 0, true);
  }

  function update(dt: number, { dx, dz, running }: Pick<Movement, "dx" | "dz" | "running">, yaw: number) {
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    desired.set(dx * cos + dz * sin, 0, dz * cos - dx * sin).setLength(running ? 6.3 : 3.5);
    const previousYaw = body.rotation.y;
    if (dx || dz) {
      const angle = Math.atan2(desired.x, desired.z) - body.rotation.y;
      body.rotation.y += turnStep(Math.atan2(Math.sin(angle), Math.cos(angle)), dt);
    }

    // Integrate exponential velocity smoothing exactly over this frame.
    const rate = dx || dz ? 9 : 14;
    const blend = 1 - Math.exp(-rate * dt);
    previous.copy(position);
    position.addScaledVector(velocity, blend / rate).addScaledVector(desired, dt - blend / rate);
    velocity.lerp(desired, blend);
    if (velocity.lengthSq() < 0.000001) velocity.setScalar(0);
    const x = MathUtils.clamp(position.x, bounds.minX, bounds.maxX);
    const z = MathUtils.clamp(position.z, bounds.minZ, bounds.maxZ);
    if (x !== position.x) velocity.x = 0;
    if (z !== position.z) velocity.z = 0;
    position.set(x, 0, z);
    // People first, so nobody can be nudged through a wall
    crowd?.(previous, position, velocity);
    collide(previous, position, velocity);
    car?.(previous, position, velocity);
    animate(position.distanceTo(previous), dt, false, dt ? (body.rotation.y - previousYaw) / dt : 0);
  }

  /** Rides along unseen while driving. */
  function ride(pos: Vector3, heading: number) {
    position.set(pos.x, 0, pos.z);
    body.rotation.y = heading;
    body.visible = false;
  }

  function stepOut(pos: Vector3) {
    position.set(pos.x, 0, pos.z);
    velocity.setScalar(0);
    body.visible = true;
    animate(0, 0, true);
  }

  reset();
  return {
    position, velocity, rotation: body.rotation, reset, update, ride, stepOut,
    avoid(footprint: Footprint) { car = footprint; },
    share(people: Footprint) { crowd = people; },
  };
}
