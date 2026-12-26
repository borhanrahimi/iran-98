import * as T from "three";
import type { City } from "../cities/city";
import type { Block } from "../cities/city";
import { createCollider, createCrowd } from "../collision";
import { cutDoor, joinDoors } from "./door";
import { createGrime } from "./grime";
import { createWipers } from "./wipers";
import { carBlocks, type CarSpec } from "./garage";
import { DETAIL_LAYER } from "../environment/kit";
import { standingOf } from "./takeApart";
import { lightPool } from "../environment/night";
import type { Movement } from "../input";

const { clamp, damp } = T.MathUtils;
const REVERSE_SPEED = 4.5, HANDBRAKE = 7.5, COASTING = 1.1;
/** Share of the grip left at the back while the handbrake locks the rear wheels. */
const LOCKED = 0.42;
/** From this many meters away a car is drawn in one piece again. One from the fleet looks the same either way, so it is only taken apart when used. */
const USED = 7, NEAR = 12;
/** Beyond this its plates cannot be read. */
const LEGIBLE = 40;
/** How far the door swings, in radians. */
const DOOR = 1.12;

/**
 * Drivable car on level ground, in meters and seconds. The rear axle follows the front wheels as long as the tyres hold.
 * They stand a limited sideways pull: past it the car runs wide, and with the handbrake on its tail comes round.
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
  const plates = root.getObjectByName("Plates"), standing = standingOf(root), body3d = standing?.parts ?? root, grime = createGrime(standing?.state, spec.axles, spec.dust);
  const pipe = new T.Mesh(new T.CylinderGeometry(0.026, 0.026, 0.22, 8, 1, true).rotateX(Math.PI / 2), new T.MeshStandardMaterial({ color: 0x5c5a58, metalness: 0.5, roughness: 0.6, side: T.DoubleSide }));
  pipe.position.set(spec.exhaust.x, spec.exhaust.y, spec.exhaust.z + 0.08);
  /** Driver's door first, then the other front door and the two behind. `open` eases towards `wanted`. */
  const doors = ([[1, false], [-1, false], [1, true], [-1, true]] as const).filter(([, rear]) => !rear || spec.rear !== undefined).map(([side, rear]) => ({
    side, rear, z: rear ? (spec.door.back + spec.rear!) / 2 : (spec.door.front + spec.door.back) / 2, open: 0, wanted: 0,
  }));
  const position = root.position, height = position.y;

  const solids = createCollider(city.blocks, PROBE_RADIUS);
  /** The car stops at people instead of running them over. */
  let crowd: ReturnType<typeof createCrowd> | undefined;
  /** The other cars, wherever they were left. */
  let traffic: ReturnType<typeof createCollider> | undefined;
  const walker = createCollider(city.blocks);
  /** Finds or makes everything that moves: wheels, doors, wipers and lamps. */
  function fit() {
    standing?.prepare?.();
    grime.cover(body3d);
    const wipers = createWipers(body3d, spec), leaves = doors.map((place) => cutDoor(body3d, spec, place));
    body3d.add(pipe);
    const wheels = ["FL", "FR", "RL", "RR"].flatMap((name) => body3d.getObjectByName("Wheel" + name) ?? []);
    for (const wheel of wheels) wheel.rotation.order = "YXZ";
    const lamps = new Set<T.MeshStandardMaterial>(), lenses = new Set<T.MeshStandardMaterial>();
    body3d.traverse((node) => {
      if (!(node instanceof T.Mesh)) return;
      if (node.material.name === "Tail") lamps.add(node.material);
      if (node.material.name === "Lens") lenses.add(node.material);
    });
    for (const lens of lenses) lens.emissive.set(0xffe2a8);
    return { wipers, leaves, wheels, hubs: wheels.map((wheel) => wheel.position.y), lamps, lenses, separate: joinDoors(body3d, leaves) };
  }
  let fitted: ReturnType<typeof fit> | undefined;
  /** Swaps between the car in one piece and its parts, which are made the first time they are needed. */
  function detail(on: boolean) {
    if (on && !fitted) {
      fitted = fit();
      pose();
    }
    if (!standing || standing.parts.visible === on) return;
    standing.parts.visible = on;
    for (const node of standing.still) node.visible = !on;
  }

  // The light of the headlamps on the road
  const beam = new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), lightPool(13, "beam"));
  beam.scale.set(2.6, 1, 5.5);
  beam.position.set(0, 0.05, spec.nose + 5.3);
  beam.layers.set(DETAIL_LAYER);
  root.add(beam);

  const forward = new T.Vector3(), probe = new T.Vector3(), before = new T.Vector3(), slip = new T.Vector3(), seat = new T.Vector3();
  /** `slide` is the speed of the rear axle to the car's left, and `swerve` how fast the car turns, radians per second. */
  let throttled = 0, busy = false;
  let speed = 0, slide = 0, swerve = 0, steer = 0, spin = 0, rear = 0, skid = 0, turn = parked.turn;
  /** Body roll and pitch on the springs, and how far the door is open, 0 to 1. */
  let roll = 0, dive = 0, ajar = 0;
  let rolling = 0, diving = 0;

  function pose() {
    position.y = height;
    root!.rotation.set(dive, turn, roll);
    if (!fitted) return;
    const { wheels, hubs, leaves, separate } = fitted;
    separate(ajar > 0 || doors.some(({ open, wanted }) => open || wanted));
    for (const [i, { side, open }] of doors.entries()) leaves[i].rotation.y = -side * DOOR * (i ? open : Math.max(open, ajar));
    for (const [i, wheel] of wheels.entries()) {
      const front = wheel.name.includes("F");
      wheel.rotation.set(front ? spin : rear, front ? steer : 0, 0);
      // The body moves on its springs; the wheels stay on the road
      wheel.position.y = hubs[i] - wheel.position.x * roll + wheel.position.z * dive;
    }
  }

  function reset() {
    position.set(parked.x, height, parked.z);
    turn = parked.turn;
    speed = slide = swerve = steer = spin = rear = skid = roll = dive = rolling = diving = ajar = 0;
    brake(false);
    for (const door of doors) door.open = door.wanted = 0;
    fitted?.wipers.stop();
    grime.reset();
    pose();
    settled();
  }
  function brake(on: boolean) {
    for (const lamp of fitted?.lamps ?? []) lamp.emissive.setRGB(on ? 0.45 : 0, 0, 0);
    if (standing) standing.state.brake.value = on ? 1 : 0;
  }
  /** The dust keeps its place on the car. */
  function settled(meters = 0) {
    root!.updateMatrixWorld();
    grime.update(meters, root!);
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
      if (along * speed < 0) {
        const lost = speed * Math.min(1, along * along * 1.6);
        speed -= lost;
        // The nose dips with the blow
        diving += clamp(lost * 0.06, -0.5, 0.5);
      }
      slide *= 0.6;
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
    const hold = spec.grip * (braking ? LOCKED : 1), going = Math.hypot(speed, slide), wanted = (speed * Math.tan(steer)) / WHEELBASE;
    // Front tyres past their grip push wide; a car that slides also turns towards the way it is moving
    const most = (spec.grip * 1.15) / Math.max(going, 1), drift = going > 1 ? Math.atan2(slide, Math.abs(speed)) : 0;
    swerve = damp(swerve, clamp(wanted, -most, most) * (braking && going > 3 ? 2.3 : 1) + drift * (braking ? 0.3 : 2.6) * Math.sign(speed), 16, dt);
    // Slow cars simply roll where the wheels point
    const loose = clamp((going - 2) / 3, 0, 1);
    swerve = wanted + (swerve - wanted) * loose;
    const travel = speed * dt, yaw = swerve * dt;
    // Turning leaves the car moving sideways a little; the tyres take that away as fast as they can
    const vx = speed * Math.cos(yaw) + slide * Math.sin(yaw), side = slide * Math.cos(yaw) - speed * Math.sin(yaw);
    if (loose) speed = vx;
    const pull = clamp(side, -hold * dt, hold * dt);
    slide = side - pull;
    const over = clamp((Math.abs(slide) - 0.25) / 2.2, 0, 1), locked = braking && going > 1.5 ? 0.35 + 0.4 * clamp(going / 12, 0, 1) : 0;
    skid = Math.max(over, locked);
    position.x += Math.sin(turn) * REAR_AXLE;
    position.z += Math.cos(turn) * REAR_AXLE;
    position.x += Math.sin(turn + yaw / 2) * travel;
    position.z += Math.cos(turn + yaw / 2) * travel;
    position.x += Math.cos(turn + yaw / 2) * slide * dt;
    position.z -= Math.sin(turn + yaw / 2) * slide * dt;
    turn += yaw;
    position.x -= Math.sin(turn) * REAR_AXLE;
    position.z -= Math.cos(turn) * REAR_AXLE;
    spin = (spin + travel / WHEEL_RADIUS) % (Math.PI * 2);
    if (!braking) rear = (rear + travel / WHEEL_RADIUS) % (Math.PI * 2);
    collide();
    return slowing;
  }

  function update(dt: number, input: Pick<Movement, "dx" | "dz" | "braking">) {
    // Short steps keep fast driving on slow frames from passing through walls
    const steps = Math.max(1, Math.ceil(dt / 0.02));
    const before = speed;
    throttled = damp(throttled, input.dz && -input.dz * speed >= 0 && !input.braking ? 1 : 0, 9, dt);
    let slowing = false;
    for (let i = 0; i < steps; i++) slowing = step(dt / steps, input) || slowing;
    brake(slowing);
    // The body leans out of corners, squats under power and dips under braking
    if (dt) {
      const surge = clamp((speed - before) / dt, -12, 8), corner = clamp(speed * swerve, -spec.grip, spec.grip);
      settle(dt, clamp(corner * spec.lean, -0.055, 0.055), clamp(-surge * spec.lean * 0.6, -0.026, 0.034));
    }
    pose();
    settled(Math.hypot(speed, slide) * dt);
  }

  /** Lets the body swing on its springs towards a lean and a pitch, past them and back. */
  function settle(dt: number, lean: number, pitch: number) {
    const w = spec.springs.rate * Math.PI * 2, drag = 2 * spec.springs.damping * w, n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
    for (let i = 0; i < n; i++) {
      rolling += ((lean - roll) * w * w - rolling * drag) * h;
      diving += ((pitch - dive) * w * w - diving * drag) * h;
      roll += rolling * h;
      dive += diving * h;
    }
    dive = clamp(dive, -0.05, 0.05);
    roll = clamp(roll, -0.08, 0.08);
  }

  /** Puts the car on the ground elsewhere, at rest. */
  function place(x: number, z: number, heading: number) {
    position.set(x, height, z);
    turn = heading;
    speed = slide = swerve = steer = skid = roll = dive = rolling = diving = 0;
    pose();
    settled();
  }

  /** Someone getting in or out: opens the door by `open`, and the springs give under their `weight` on the left. */
  function board(dt: number, open: number, weight: number) {
    ajar = open;
    settle(dt, -0.022 * weight, 0);
    pose();
    settled();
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
    speed = slide = throttled = swerve = steer = skid = roll = dive = rolling = diving = ajar = 0;
    brake(false);
    pose();
    settled();
  }

  /** First free spot beside the driver's door, the passenger's door, then behind the car. */
  function exit() {
    const side = body.width / 2 + 0.54, end = body.depth / 2 + 0.55;
    for (const [x, z] of [[side, 0.1], [-side, 0.1], [0, -end], [0, end]]) if (free(point(x, z, seat))) return seat;
  }

  // Cars made in parts are ready from the start
  if (!standing?.prepare) detail(true);
  reset();
  return {
    /** Where parts that belong to the car go, so that they are hidden with the others. */
    parts: body3d,
    /** Made in parts from the beginning. */
    inParts: !standing?.prepare,
    /** The parts are needed: somebody is about to use them. */
    prepare() { detail(true); },
    /** Shows as much of the car as can be made out from `far` meters. */
    regard(far: number) {
      const shown = standing?.parts.visible, reach = standing?.prepare ? (shown ? USED : 0) : NEAR + (shown ? 2 : 0);
      detail(far < reach || busy || doors.some(({ open, wanted }) => open || wanted));
      if (plates) plates.visible = far < LEGIBLE;
    },
    spec, root, position, reset, update, place, park, exit, board, point, free,
    avoid(blocks: Block[]) { traffic = createCollider(blocks, PROBE_RADIUS); },
    share(people: { position: T.Vector3 }[]) { crowd = createCrowd(people, PROBE_RADIUS + 0.35); },
    /** Only once the parts are there. */
    get wipers() { return fitted!.wipers; },
    grime,
    /** The door within reach of someone on foot, or -1. */
    doorNear(pos: T.Vector3) {
      let best = -1, gap = 1.15;
      doors.forEach(({ side, z }, i) => {
        const far = point(side * (body.width / 2 + 0.35), z, seat).setY(pos.y).distanceTo(pos);
        if (far < gap) [best, gap] = [i, far];
      });
      return best;
    },
    /** Opens or closes a door by hand. Returns true if it is closing. */
    swing(i: number) {
      detail(true);
      const door = doors[i];
      door.wanted = 1 - door.wanted;
      return !door.wanted;
    },
    isOpen: (i: number) => doors[i].wanted > 0,
    /** Closes every door. True if any was open. */
    shut() {
      const any = doors.some((door) => door.wanted);
      for (const door of doors) door.wanted = 0;
      return any;
    },
    /** Doors and wipers move whether or not anyone drives. */
    tend(dt: number) {
      if (!fitted) return;
      const { wipers } = fitted;
      busy = wipers.moving;
      wipers.update(dt);
      let moved = false;
      for (const door of doors) {
        if (door.open === door.wanted) continue;
        moved = busy = true;
        door.open = door.wanted ? damp(door.open, 1.02, 6, dt) : Math.max(0, door.open - dt * (1.2 + 2.6 * (1 - door.open)));
        if (Math.abs(door.open - door.wanted) < 0.012 || door.open > 1) door.open = door.wanted;
      }
      if (moved) pose();
    },
    /** True while a part of it moves, so its shadow is redrawn. */
    get busy() { return busy; },
    /** How far the accelerator is down, 0 to 1. */
    get throttle() { return throttled; },
    get heading() { return turn; },
    get speed() { return speed; },
    /** How much the tyres are sliding, 0 to 1. */
    get skid() { return skid; },
    /** Speed to the car's left while it slides, m/s. */
    get slide() { return slide; },
    /** Angle of the front wheels, positive to the left. */
    get steer() { return steer; },
    /** `on` while someone is driving; the lamps only show in the dark. */
    light(on: boolean, night: number) {
      beam.visible = on && night > 0.02;
      for (const lens of fitted?.lenses ?? []) lens.emissiveIntensity = on ? night * 2.2 : 0;
      if (standing) standing.state.night.value = on ? night : 0;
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
