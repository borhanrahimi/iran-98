import * as T from "three";
import type { City } from "./city";
import { createCollider, createCrowd } from "./collision";
import type { Movement } from "./input";

const { clamp, damp } = T.MathUtils;
const WHEELBASE = 2.22, REAR_AXLE = -1.13, WHEEL_RADIUS = 0.302;
const TOP_SPEED = 15, REVERSE_SPEED = 4.5, ENGINE = 4.2, BRAKES = 9.5, HANDBRAKE = 12, COASTING = 1.1;
/** The body is tested as three overlapping circles along its length. */
const PROBES = [1.02, 0, -1.02], PROBE_RADIUS = 0.86;
const WIDTH = 1.7, LENGTH = 3.7;

/**
 * Drivable car on level ground. A kinematic bicycle model follows the rear axle, in meters and seconds.
 * The model faces +Z, so heading `turn` points along (sin, cos).
 */
export function createVehicle(scene: T.Scene, city: City) {
  const root = city.car ? scene.getObjectByName(city.car) : undefined;
  if (!root) return;
  scene.attach(root);
  const parked = { x: root.position.x, z: root.position.z, turn: new T.Euler().setFromQuaternion(root.quaternion, "YXZ").y };
  root.rotation.set(0, parked.turn, 0);
  const position = root.position, height = position.y;

  const solids = createCollider(city.blocks, PROBE_RADIUS);
  /** The car stops at people instead of running them over. */
  let crowd: ReturnType<typeof createCrowd> | undefined;
  const walker = createCollider(city.blocks);
  const wheels = ["FL", "FR", "RL", "RR"].flatMap((name) => root.getObjectByName("Wheel" + name) ?? []);
  for (const wheel of wheels) wheel.rotation.order = "YXZ";
  const lamps: T.MeshStandardMaterial[] = [];
  root.traverse((node) => {
    if (node instanceof T.Mesh && node.material.name === "Tail" && !lamps.includes(node.material)) lamps.push(node.material);
  });

  const forward = new T.Vector3(), probe = new T.Vector3(), before = new T.Vector3(), slip = new T.Vector3(), seat = new T.Vector3();
  let speed = 0, steer = 0, spin = 0, turn = parked.turn;

  function pose() {
    position.y = height;
    root!.rotation.y = turn;
    for (const wheel of wheels) wheel.rotation.set(spin, wheel.name.includes("F") ? steer : 0, 0);
  }

  function reset() {
    position.set(parked.x, height, parked.z);
    turn = parked.turn;
    speed = steer = spin = 0;
    for (const lamp of lamps) lamp.emissive.setScalar(0);
    pose();
  }

  /** Moves the body out of anything it touches and takes away the speed that drove it in. */
  function collide() {
    for (const offset of PROBES) {
      forward.set(Math.sin(turn), 0, Math.cos(turn));
      probe.copy(position).addScaledVector(forward, offset).setY(0);
      before.copy(probe);
      crowd?.(before, probe, slip.set(0, 0, 0));
      solids(before, probe, slip.set(0, 0, 0));
      probe.x = clamp(probe.x, city.bounds.minX + PROBE_RADIUS, city.bounds.maxX - PROBE_RADIUS);
      probe.z = clamp(probe.z, city.bounds.minZ + PROBE_RADIUS, city.bounds.maxZ - PROBE_RADIUS);
      probe.sub(before);
      const push = probe.length();
      if (push < 1e-6) continue;
      position.x += probe.x;
      position.z += probe.z;
      probe.divideScalar(push);
      // Head-on contact stops the car; a glancing one only scrubs speed and turns the nose along the wall
      const along = probe.dot(forward);
      if (along * speed < 0) speed *= 1 - Math.min(1, along * along * 1.6);
      const side = probe.x * forward.z - probe.z * forward.x;
      turn += clamp((side * push * offset) / 1.2, -0.05, 0.05);
    }
  }

  function step(dt: number, { dx, dz, braking }: Pick<Movement, "dx" | "dz" | "braking">) {
    const throttle = -dz, moving = Math.abs(speed);
    // Full lock when parking, much less at speed. Pressing A turns towards +X of the car, its left.
    const lock = 0.6 / (1 + (moving / 7) ** 2);
    steer = damp(steer, -dx * lock, dx ? 5 : 8, dt);
    const slowing = braking || (throttle && throttle * speed < 0);
    if (slowing) speed -= Math.sign(speed) * Math.min(moving, (braking ? HANDBRAKE : BRAKES) * dt);
    else if (throttle > 0) speed = Math.min(TOP_SPEED, speed + ENGINE * (1 - speed / (TOP_SPEED * 1.15)) * dt);
    else if (throttle < 0) speed = Math.max(-REVERSE_SPEED, speed - ENGINE * 0.7 * dt);
    else speed -= Math.sign(speed) * Math.min(moving, (COASTING + moving * 0.06) * dt);

    // Advance the rear axle, then place the centre ahead of it
    const travel = speed * dt, yaw = (travel * Math.tan(steer)) / WHEELBASE;
    position.x += Math.sin(turn) * REAR_AXLE;
    position.z += Math.cos(turn) * REAR_AXLE;
    position.x += Math.sin(turn + yaw / 2) * travel;
    position.z += Math.cos(turn + yaw / 2) * travel;
    turn += yaw;
    position.x -= Math.sin(turn) * REAR_AXLE;
    position.z -= Math.cos(turn) * REAR_AXLE;
    spin = (spin + travel / WHEEL_RADIUS) % (Math.PI * 2);
    collide();
    return slowing;
  }

  function update(dt: number, input: Pick<Movement, "dx" | "dz" | "braking">) {
    // Short steps keep fast driving on slow frames from passing through walls
    const steps = Math.max(1, Math.ceil(dt / 0.02));
    let slowing = false;
    for (let i = 0; i < steps; i++) slowing = step(dt / steps, input) || slowing;
    for (const lamp of lamps) lamp.emissive.setRGB(slowing ? 0.45 : 0, 0, 0);
    pose();
  }

  /** Puts the car on the ground elsewhere, at rest. */
  function place(x: number, z: number, heading: number) {
    position.set(x, height, z);
    turn = heading;
    speed = steer = 0;
    pose();
  }

  /** Brings the car to rest without input, for example after the driver leaves. */
  function park() {
    speed = steer = 0;
    for (const lamp of lamps) lamp.emissive.setScalar(0);
    pose();
  }

  /** First free spot beside the driver's door, the passenger's door, then behind the car. */
  function exit() {
    for (const [x, z] of [[1.35, 0.1], [-1.35, 0.1], [0, -2.4], [0, 2.4]]) {
      seat.set(position.x + Math.cos(turn) * x + Math.sin(turn) * z, 0, position.z - Math.sin(turn) * x + Math.cos(turn) * z);
      before.copy(seat);
      walker(before, seat, slip.set(0, 0, 0));
      const { minX, maxX, minZ, maxZ } = city.bounds;
      if (seat.distanceTo(before) < 0.25 && seat.x > minX && seat.x < maxX && seat.z > minZ && seat.z < maxZ) return seat;
    }
  }

  reset();
  return {
    root, position, reset, update, place, park, exit,
    share(people: { position: T.Vector3 }[]) { crowd = createCrowd(people, PROBE_RADIUS + 0.35); },
    get heading() { return turn; },
    get speed() { return speed; },
    near(pos: T.Vector3) { return Math.hypot(pos.x - position.x, pos.z - position.z) < 2.6; },
    /** Footprint for people walking around the parked car. */
    footprint: () => createCollider([{ x: position.x, z: position.z, width: WIDTH, depth: LENGTH, turn }]),
  };
}

export type Vehicle = NonNullable<ReturnType<typeof createVehicle>>;
