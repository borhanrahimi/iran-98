import * as T from "three";
import type { City } from "./city";
import type { Block } from "./city";
import { createCollider, createCrowd } from "./collision";
import { cutDoor } from "./door";
import { carBlocks, type CarSpec } from "./garage";
import { DETAIL_LAYER } from "./environment/kit";
import { lightPool } from "./environment/night";
import type { Movement } from "./input";

const { clamp, damp } = T.MathUtils;
const REVERSE_SPEED = 4.5, HANDBRAKE = 12, COASTING = 1.1;
/** How far the door swings, in radians. */
const DOOR = 1.12;

/**
 * Drivable car on level ground. A kinematic bicycle model follows the rear axle, in meters and seconds.
 * The model faces +Z, so heading `turn` points along (sin, cos).
 */
export function createVehicle(scene: T.Scene, city: City, spec: CarSpec) {
  const { speed: TOP_SPEED, engine: ENGINE, brakes: BRAKES, probes: PROBES, room: PROBE_RADIUS, wheelRadius: WHEEL_RADIUS } = spec;
  const [REAR_AXLE, frontAxle] = spec.axles, WHEELBASE = frontAxle - REAR_AXLE;
  const body = spec.boxes[0];
  const root = scene.getObjectByName(spec.object);
  if (!root) return;
  scene.attach(root);
  const parked = { x: root.position.x, z: root.position.z, turn: new T.Euler().setFromQuaternion(root.quaternion, "YXZ").y };
  root.rotation.set(0, parked.turn, 0, "YXZ");
  const door = cutDoor(root, spec);
  const position = root.position, height = position.y;

  const solids = createCollider(city.blocks, PROBE_RADIUS);
  /** The car stops at people instead of running them over. */
  let crowd: ReturnType<typeof createCrowd> | undefined;
  /** The other cars, wherever they were left. */
  let traffic: ReturnType<typeof createCollider> | undefined;
  const walker = createCollider(city.blocks);
  const wheels = ["FL", "FR", "RL", "RR"].flatMap((name) => root.getObjectByName("Wheel" + name) ?? []);
  for (const wheel of wheels) wheel.rotation.order = "YXZ";
  const lamps: T.MeshStandardMaterial[] = [];
  root.traverse((node) => {
    if (node instanceof T.Mesh && node.material.name === "Tail" && !lamps.includes(node.material)) lamps.push(node.material);
  });

  // Headlamps: glowing lenses and their light on the road
  const lenses = new Set<T.MeshStandardMaterial>();
  root.traverse((node) => { if (node instanceof T.Mesh && node.material.name === "Lens") lenses.add(node.material); });
  for (const lens of lenses) lens.emissive.set(0xffe2a8);
  const beam = new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), lightPool(13, "beam"));
  beam.scale.set(2.6, 1, 5.5);
  beam.position.set(0, 0.05, spec.nose + 5.3);
  beam.layers.set(DETAIL_LAYER);
  root.add(beam);

  const forward = new T.Vector3(), probe = new T.Vector3(), before = new T.Vector3(), slip = new T.Vector3(), seat = new T.Vector3();
  let speed = 0, steer = 0, spin = 0, turn = parked.turn;
  /** Body roll and pitch on the springs, and how far the door is open, 0 to 1. */
  let roll = 0, dive = 0, ajar = 0;

  function pose() {
    position.y = height;
    root!.rotation.set(dive, turn, roll);
    door.rotation.y = -ajar * DOOR;
    for (const wheel of wheels) wheel.rotation.set(spin, wheel.name.includes("F") ? steer : 0, 0);
  }

  function reset() {
    position.set(parked.x, height, parked.z);
    turn = parked.turn;
    speed = steer = spin = roll = dive = ajar = 0;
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
      traffic?.(before, probe, slip.set(0, 0, 0));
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
    const lock = spec.lock / (1 + (moving / 7) ** 2);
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
    const before = speed;
    let slowing = false;
    for (let i = 0; i < steps; i++) slowing = step(dt / steps, input) || slowing;
    for (const lamp of lamps) lamp.emissive.setRGB(slowing ? 0.45 : 0, 0, 0);
    // The body leans out of corners, squats under power and dips under braking
    if (dt) {
      const surge = clamp((speed - before) / dt, -12, 8), corner = (speed * speed * Math.tan(steer)) / WHEELBASE;
      roll = damp(roll, clamp(corner * spec.lean, -0.05, 0.05), 6, dt);
      dive = damp(dive, clamp(-surge * spec.lean * 0.6, -0.022, 0.03), 7, dt);
    }
    pose();
  }

  /** Puts the car on the ground elsewhere, at rest. */
  function place(x: number, z: number, heading: number) {
    position.set(x, height, z);
    turn = heading;
    speed = steer = roll = dive = 0;
    pose();
  }

  /** Someone getting in or out: opens the door by `open`, and the springs give under their `weight` on the left. */
  function board(dt: number, open: number, weight: number) {
    ajar = open;
    roll = damp(roll, -0.022 * weight, 8, dt);
    dive = damp(dive, 0, 6, dt);
    pose();
  }

  /** World position of a point on the car. */
  function point(x: number, z: number, out = new T.Vector3()) {
    return out.set(position.x + Math.cos(turn) * x + Math.sin(turn) * z, 0, position.z - Math.sin(turn) * x + Math.cos(turn) * z);
  }

  /** Whether a person has room at a point beside the car. */
  function free(spot: T.Vector3) {
    before.copy(spot);
    walker(spot, before, slip.set(0, 0, 0));
    traffic?.(spot, before, slip);
    const { minX, maxX, minZ, maxZ } = city.bounds;
    return spot.distanceTo(before) < 0.25 && spot.x > minX && spot.x < maxX && spot.z > minZ && spot.z < maxZ;
  }

  /** Brings the car to rest without input, for example after the driver leaves. */
  function park() {
    speed = steer = roll = dive = ajar = 0;
    for (const lamp of lamps) lamp.emissive.setScalar(0);
    pose();
  }

  /** First free spot beside the driver's door, the passenger's door, then behind the car. */
  function exit() {
    const side = body.width / 2 + 0.54, end = body.depth / 2 + 0.55;
    for (const [x, z] of [[side, 0.1], [-side, 0.1], [0, -end], [0, end]]) if (free(point(x, z, seat))) return seat;
  }

  reset();
  return {
    spec, root, position, reset, update, place, park, exit, board, point, free,
    avoid(blocks: Block[]) { traffic = createCollider(blocks, PROBE_RADIUS); },
    share(people: { position: T.Vector3 }[]) { crowd = createCrowd(people, PROBE_RADIUS + 0.35); },
    get heading() { return turn; },
    get speed() { return speed; },
    /** Angle of the front wheels, positive to the left. */
    get steer() { return steer; },
    /** `on` while someone is driving; the lamps only show in the dark. */
    light(on: boolean, night: number) {
      beam.visible = on && night > 0.02;
      for (const lens of lenses) lens.emissiveIntensity = on ? night * 2.2 : 0;
    },
    /** Meters from the bodywork to someone on foot. */
    distance(pos: T.Vector3) {
      const dx = pos.x - position.x, dz = pos.z - position.z, cos = Math.cos(turn), sin = Math.sin(turn);
      return Math.hypot(Math.max(0, Math.abs(dx * cos - dz * sin) - body.width / 2), Math.max(0, Math.abs(dx * sin + dz * cos - body.z) - body.depth / 2));
    },
    /** Footprint of the parked car. */
    footprint: () => carBlocks(spec, position.x, position.z, turn),
  };
}

export type Vehicle = NonNullable<ReturnType<typeof createVehicle>>;
