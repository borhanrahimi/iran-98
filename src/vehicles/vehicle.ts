import * as T from "three";
import type { City } from "../cities/city";
import type { Block } from "../cities/city";
import { createCollider, createCrowd } from "../collision";
import { createDamage, createScars, dentFrom, severity, type Dent } from "./damage";
import { createGearbox, pullOf } from "./gearbox";
import { createRoad, FOOTING } from "./road";
import { cutDoor, joinDoors } from "./door";
import { createGrime } from "./grime";
import { createWipers } from "./wipers";
import { carBlocks, type CarSpec } from "./garage";
import { DETAIL_LAYER } from "../environment/kit";
import { standingOf } from "./takeApart";
import { lightPool } from "../environment/night";
import type { Movement } from "../input";

const { clamp, damp } = T.MathUtils;
const REVERSE_SPEED = 4.5, COASTING = 0.75, GRAVITY = 9.81;
/** Seconds between two steps of the simulation. Tyres are stiff, so it runs much faster than the picture. */
const STEP = 1 / 240;
/** Slip angles at which the front and the back tyres hold best, in radians. The back ones bite earlier, which keeps a car straight. */
const BITE = [0.115, 0.095];
/** Tyres hold better along than across. A locked wheel slides with this share of the grip. */
const ALONG = 1.28, LOCKED = 0.78;
/** Extra braking of the front wheels while the handbrake locks the back ones, m/s². */
const ASSIST = 3.4;
/** Bounce of a hard and of a soft contact, and the friction of bodywork. */
const BOUNCE = 0.14, SCRAPE = 0.38;
/** From this many meters away a car is drawn in one piece again. One from the fleet looks the same either way, so it is only taken apart when used. */
const USED = 7, NEAR = 12;
/** Beyond this its plates cannot be read. */
const LEGIBLE = 40;
/** How far the door swings, in radians. */
const DOOR = 1.12;

/** A knock during the last frame, for sound, sparks and the camera. `force` is the change of speed in m/s. */
export interface Knock { kind: "crash" | "scrape" | "bump"; x: number; y: number; z: number; nx: number; nz: number; force: number }
/** Something with weight that a car can run into. `half` and `long` are half its width and length about a middle `ahead` of its position. */
export interface Body {
  readonly position: T.Vector3; readonly heading: number; readonly mass: number;
  readonly shape: { half: number; long: number; ahead: number };
  /** Reaches everything around it from this far. */
  readonly present: boolean;
  /** Velocity of a point of it. */
  drift(x: number, z: number, out: T.Vector3): T.Vector3;
  /** A push at a point, in kg m/s along a direction, by which it moves `give` meters at once. */
  shove(x: number, z: number, nx: number, nz: number, push: number, give: number): void;
}
/** Kilograms, from the size of a car unless its data say otherwise. */
export const weigh = (width: number, length: number) => 158 * width * length * (1 + Math.max(0, length - 4.2) * 0.25);

/**
 * Drivable car, in meters and seconds. Four tyres push it, each with the weight that rests on it and the ground it stands on.
 * They hold until they slip too far: then the car runs wide, spins its wheels or, with the handbrake on, brings its tail round.
 * The body rides on springs over kerbs and humps, and crashes push, turn and dent it.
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
  const plates = root.getObjectByName("Plates"), standing = standingOf(root), body3d = standing?.parts ?? root, scars = standing?.state ?? createScars(), grime = createGrime(standing?.state, spec.axles, spec.dust, scars);
  /** How far the body may roll. Two wheels lean into a bend, four are pushed out of it. */
  const bike = !!spec.bike, TILT = bike ? 0.56 : 0.16;
  const pipe = new T.Mesh(new T.CylinderGeometry(0.026, 0.026, 0.22, 8, 1, true).rotateX(Math.PI / 2), new T.MeshStandardMaterial({ color: 0x5c5a58, metalness: 0.5, roughness: 0.6, side: T.DoubleSide }));
  pipe.position.set(spec.exhaust.x, spec.exhaust.y, spec.exhaust.z + 0.08);
  /** Driver's door first, then the other front door and the two behind. `open` eases towards `wanted`. */
  const doors = ([[1, false], [-1, false], [1, true], [-1, true]] as const).filter(([side, rear]) => !bike && (!rear || spec.rear !== undefined) && (!spec.sole || (side > 0 && !rear))).map(([side, rear]) => ({
    side, rear, z: rear ? (spec.door.back + spec.rear!) / 2 : (spec.door.front + spec.door.back) / 2, open: 0, wanted: 0,
  }));
  const position = root.position, height = position.y - (city.land?.height(position.x, position.z) ?? 0), road = createRoad(city), gears = createGearbox();
  const { land } = city;
  /** The hill under the car: its height below the middle of the car, how it climbs ahead and to the left. The springs work on top of it. */
  const slope = { floor: land?.height(position.x, position.z) ?? 0, ahead: 0, left: 0 }, axle = (REAR_AXLE + frontAxle) / 2;
  const mass = spec.mass ?? weigh(body.width, body.depth), SWING = ((body.depth ** 2 + body.width ** 2) / 12) * (spec.bike ? 2.2 : 0.95), [byRear, byFront] = spec.drive ?? [0, 1];
  const damage = createDamage(root, scars);

  const barriers = city.pedestrian ? [...city.blocks ?? [], ...city.pedestrian] : city.blocks;
  const solids = createCollider(barriers, PROBE_RADIUS, undefined, city.land);
  /** The car stops at people instead of running them over. */
  let crowd: ReturnType<typeof createCrowd> | undefined;
  /** The other cars, wherever they were left, for people looking for room. */
  let traffic: ReturnType<typeof createCollider> | undefined;
  /** Everything with weight. */
  let others: Body[] = [];
  const walker = createCollider(city.blocks, undefined, undefined, city.land);
  /** Finds or makes everything that moves: wheels, doors, wipers and lamps. */
  function fit() {
    standing?.prepare?.();
    grime.cover(body3d);
    const wipers = createWipers(body3d, spec), leaves = doors.map((place) => cutDoor(body3d, spec, place));
    if (!bike) body3d.add(pipe);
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
  /** The same on a car that may have been hit before. */
  function refit() {
    const made = damage.whole(fit);
    damage.adopt(body3d);
    return made;
  }
  let fitted: ReturnType<typeof fit> | undefined;
  /** Swaps between the car in one piece and its parts, which are made the first time they are needed. */
  function detail(on: boolean) {
    if (on && !fitted) {
      fitted = refit();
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
  let throttled = 0, busy = false;
  /** Velocity of the middle of the car over the ground, and how fast it turns, radians per second. */
  let vx = 0, vz = 0, swerve = 0;
  /** `speed` is what the speedometer shows, and `slide` how fast the back slips to the car's left. */
  let speed = 0, slide = 0, steer = 0, spin = 0, rear = 0, skid = 0, turn = parked.turn;
  /** Body roll, pitch and height on the springs, their speeds, and how far the door is open, 0 to 1. */
  let roll = 0, dive = 0, ride = height, ajar = 0;
  let rolling = 0, diving = 0, riding = 0, surge = 0;
  /** What is left of the engine and the wheel alignment: 1 when new, and the steering pull towards the left. */
  let health = 1, bent = 0, dark = false;
  /** Moving, though nobody may be driving. */
  let awake = false;
  const knocks: Knock[] = [];
  /** The four wheels: to the left, ahead, whether steered, height of the ground and the ground itself. */
  const tyres = ([[1, 1], [-1, 1], [1, 0], [-1, 0]] as const).map(([side, front]) => ({ x: side * spec.track, z: front ? frontAxle : REAR_AXLE, front, ground: height, hill: 0, bump: 0, was: 0, load: 1, grip: 1, rough: 0, drag: 0 }));
  const wheelAt = (name: string) => tyres[(name.includes("F") ? 0 : 2) + (name.endsWith("R") ? 1 : 0)];

  /** Reads the ground under a tyre. The bare ground and its grip change slowly, so they are read once a frame. */
  function feel(all: boolean) {
    if (!road) return;
    const sin = Math.sin(turn), cos = Math.cos(turn);
    for (const tyre of tyres) {
      const x = position.x + cos * tyre.x + sin * tyre.z, z = position.z - sin * tyre.x + cos * tyre.z;
      if (all) {
        const { grip, rough, drag } = FOOTING[road.surface(x, z)];
        Object.assign(tyre, { grip, drag, rough: rough * road.grain(x, z) });
      }
      tyre.bump = road.bump(x, z);
      tyre.ground = road.level(x, z) + tyre.bump;
      if (land) tyre.hill = land.height(x, z, position.y + 1);
    }
    if (!land) return;
    const [fl, fr, rl, rr] = tyres;
    slope.ahead = bike ? (fl.hill - rl.hill) / WHEELBASE : (fl.hill + fr.hill - rl.hill - rr.hill) / 2 / WHEELBASE;
    slope.left = bike ? 0 : (fl.hill + rl.hill - fr.hill - rr.hill) / 4 / spec.track;
    slope.floor = (fl.hill + fr.hill + rl.hill + rr.hill) / 4 - axle * slope.ahead;
    // What is left of uneven ground once the car stands along the hill
    for (const tyre of tyres) tyre.ground += tyre.hill - slope.floor - tyre.x * slope.left - tyre.z * slope.ahead;
  }
  /** Slope of the ground from the right wheels to the left ones, with or without its small stones. */
  function across(rough = 0) {
    const [fl, fr, rl, rr] = tyres;
    return bike ? 0 : Math.atan((fl.ground + rl.ground - fr.ground - rr.ground + rough * (fl.rough + rl.rough - fr.rough - rr.rough)) / 4 / spec.track);
  }
  /** Lets the body rest on the ground where it stands. */
  function level() {
    feel(true);
    const [fl, fr, rl, rr] = tyres;
    ride = (fl.ground + fr.ground + rl.ground + rr.ground) / 4;
    dive = -Math.atan((fl.ground + fr.ground - rl.ground - rr.ground) / 2 / WHEELBASE);
    roll = across();
  }

  function pose() {
    position.y = slope.floor + ride;
    root!.rotation.set(dive - Math.atan(slope.ahead), turn, roll + Math.atan(slope.left));
    if (!fitted) return;
    const { wheels, hubs, leaves, separate } = fitted;
    separate(ajar > 0 || doors.some(({ open, wanted }) => open || wanted));
    for (const [i, { side, open }] of doors.entries()) leaves[i].rotation.y = -side * DOOR * (i ? open : Math.max(open, ajar));
    for (const [i, wheel] of wheels.entries()) {
      const front = wheel.name.includes("F");
      wheel.rotation.set(front ? spin : rear, front ? steer : 0, 0);
      // The body moves on its springs; the wheels stay on the road
      wheel.position.y = hubs[i] + clamp(wheelAt(wheel.name).ground - ride - wheel.position.x * roll + wheel.position.z * dive, -0.11, 0.13);
    }
  }

  /** Takes away all motion. */
  function still() {
    vx = vz = swerve = speed = slide = throttled = steer = skid = rolling = diving = riding = surge = 0;
    awake = false;
    gears.reset();
  }
  function repair() {
    damage.repair();
    health = 1;
    bent = 0;
    dark = false;
  }
  function reset() {
    position.set(parked.x, height, parked.z);
    if (land) position.y = land.height(parked.x, parked.z);
    turn = parked.turn;
    still();
    spin = rear = ajar = 0;
    level();
    brake(false);
    for (const door of doors) door.open = door.wanted = 0;
    fitted?.wipers.stop();
    if (damage.dents.length || health < 1) repair();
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

  /** Notes a blow of `force` m/s at a point of the world, and leaves a dent if it was hard enough. The normal points into the car. */
  function strike(x: number, z: number, nx: number, nz: number, force: number, scrape: number) {
    const hurt = severity(force), dx = x - position.x, dz = z - position.z, sin = Math.sin(turn), cos = Math.cos(turn);
    if (scrape > 1.5 || force > 0.7) knocks.push({ kind: force > 0.7 ? "crash" : "scrape", x, y: slope.floor + 0.5, z, nx, nz, force: Math.max(force, scrape * 0.2) });
    if (!hurt) return;
    // On the bodywork itself, not on the circle that stands for it
    hitAt.set(clamp(dx * cos - dz * sin, -body.width / 2, body.width / 2), Math.min(body.top * 0.52, 0.8), clamp(dx * sin + dz * cos, body.z - body.depth / 2, body.z + body.depth / 2));
    damage.hit(dentFrom(hitAt, hitWay.set(nx * cos - nz * sin, 0, nx * sin + nz * cos), hurt));
    const ahead = clamp(hitAt.z / spec.nose, -1, 1);
    // The engine is in front, and so are the lamps and the steering
    health = Math.max(0, health - hurt * (0.26 + 0.26 * Math.max(0, ahead)));
    if (ahead > 0.6 && hurt > 0.35) dark = true;
    if (ahead > 0.4) bent = clamp(bent + hurt * 0.028 * Math.sign(hitAt.x || 1), -0.035, 0.035);
  }
  const hitAt = new T.Vector3(), hitWay = new T.Vector3(), drift = new T.Vector3();

  /** One contact: pushes the car out of it and answers the speed it came with, turning the car if it was hit off its middle. */
  function contact(x: number, z: number, nx: number, nz: number, push: number, other?: Body, soft = false) {
    const lift = other ? other.mass / (mass + other.mass) : 1;
    position.x += nx * push * lift;
    position.z += nz * push * lift;
    const rx = x - position.x, rz = z - position.z;
    drift.set(0, 0, 0);
    other?.drift(x, z, drift);
    const ux = vx + swerve * rz - drift.x, uz = vz - swerve * rx - drift.z, into = ux * nx + uz * nz, arm = rz * nx - rx * nz;
    if (into >= 0) { other?.shove(x, z, -nx, -nz, 0, push * (1 - lift)); return; }
    const ease = 1 + (arm * arm) / SWING + (other ? mass / other.mass : 0), blow = (-(1 + (into < -2 && !soft ? BOUNCE : 0)) * into) / ease;
    // Bodywork drags along what it touches
    const tx = -nz, tz = nx, along = ux * tx + uz * tz, reach = rz * tx - rx * tz, rub = soft ? 0 : clamp(-along / (1 + (reach * reach) / SWING + (other ? mass / other.mass : 0)), -SCRAPE * blow, SCRAPE * blow);
    vx += nx * blow + tx * rub;
    vz += nz * blow + tz * rub;
    swerve = clamp(swerve + (arm * blow + reach * rub) / SWING, -4.5, 4.5);
    diving += clamp((nx * Math.sin(turn) + nz * Math.cos(turn)) * -blow * 0.05, -0.45, 0.45);
    rolling += clamp((nx * Math.cos(turn) - nz * Math.sin(turn)) * blow * 0.05, -0.45, 0.45);
    if (!soft) strike(x, z, nx, nz, blow, Math.abs(along));
    other?.shove(x, z, -nx, -nz, mass * blow, push * (1 - lift));
  }

  /** Finds what the car touches. */
  function collide() {
    for (const offset of PROBES) {
      forward.set(Math.sin(turn), 0, Math.cos(turn));
      probe.copy(position).addScaledVector(forward, offset).setY(slope.floor);
      before.copy(probe);
      solids(before, probe, slip.set(0, 0, 0));
      probe.x = clamp(probe.x, city.bounds.minX + PROBE_RADIUS, city.bounds.maxX - PROBE_RADIUS);
      probe.z = clamp(probe.z, city.bounds.minZ + PROBE_RADIUS, city.bounds.maxZ - PROBE_RADIUS);
      let dx = probe.x - before.x, dz = probe.z - before.z, push = Math.hypot(dx, dz);
      if (push > 1e-6) contact(before.x - (dx / push) * PROBE_RADIUS, before.z - (dz / push) * PROBE_RADIUS, dx / push, dz / push, push);
      // Nobody is run over: the car simply stops
      if (crowd) {
        before.copy(probe.copy(position).addScaledVector(forward, offset).setY(slope.floor));
        crowd(before, probe, slip.set(0, 0, 0));
        dx = probe.x - before.x; dz = probe.z - before.z; push = Math.hypot(dx, dz);
        if (push > 1e-6) contact(before.x, before.z, dx / push, dz / push, push, undefined, true);
      }
    }
    for (const other of others) {
      if (!other.present) continue;
      const { half, long, ahead } = other.shape, sin = Math.sin(other.heading), cos = Math.cos(other.heading), mx = other.position.x + sin * ahead, mz = other.position.z + cos * ahead;
      if (Math.abs(position.x - mx) + Math.abs(position.z - mz) > body.depth + long * 2 + 2) continue;
      for (const offset of PROBES) {
        const px = position.x + Math.sin(turn) * offset, pz = position.z + Math.cos(turn) * offset, dx = px - mx, dz = pz - mz, lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
        const cx = clamp(lx, -half, half), cz = clamp(lz, -long, long);
        let nx = lx - cx, nz = lz - cz, gap = Math.hypot(nx, nz);
        if (gap >= PROBE_RADIUS) continue;
        if (gap > 1e-5) { nx /= gap; nz /= gap; }
        else if (half - Math.abs(lx) < long - Math.abs(lz)) { nx = Math.sign(lx) || 1; nz = 0; gap = Math.abs(lx) - half; }
        else { nx = 0; nz = Math.sign(lz) || 1; gap = Math.abs(lz) - long; }
        const wx = nx * cos + nz * sin, wz = nz * cos - nx * sin;
        contact(px - wx * PROBE_RADIUS, pz - wz * PROBE_RADIUS, wx, wz, PROBE_RADIUS - gap, other);
      }
    }
  }

  /** One step of the tyres, the engine and the springs. `held` locks every wheel, as in a parked car. */
  function step(h: number, { dx, dz, braking }: Pick<Movement, "dx" | "dz" | "braking">, held: boolean) {
    const sin = Math.sin(turn), cos = Math.cos(turn), u = vx * sin + vz * cos, v = vx * cos - vz * sin, moving = Math.abs(u), throttle = -dz;
    // Full lock when parking; at speed only as much as the tyres can use. In a slide the wheels turn towards the way the car is going
    const lock = Math.min(spec.lock, Math.atan((WHEELBASE * spec.grip) / Math.max(1, u * u)) * (bike ? 0.86 : 1) + (bike ? 0.012 : 0.075)), slip = u > 3 ? Math.atan2(v + swerve * REAR_AXLE, u) : 0;
    const caught = Math.abs(slip) > 0.1 ? clamp((slip - Math.sign(slip) * 0.1) * 0.75, -0.35, 0.35) : 0;
    steer = damp(steer, clamp(-dx * lock + caught, -spec.lock, spec.lock), dx ? 5.5 : 8, h);
    const angle = steer + bent * Math.min(1, moving / 6), sinS = Math.sin(angle), cosS = Math.cos(angle);

    const slowing = held || braking || !!(throttle && throttle * u < -0.05);
    gears.update(h, Math.max(0, u));
    let drive = 0;
    if (!slowing && throttle) {
      // Drivers ease off the accelerator while the tail is out
      const power = 0.42 + 0.58 * health;
      if (throttle > 0) drive = gears.change ? 0 : ENGINE * 1.3 * power * pullOf(gears.gear, Math.max(0, u)) * throttle * (1 - 0.75 * clamp((Math.abs(slip) - 0.16) * 3, 0, 1));
      else drive = ENGINE * 0.8 * Math.min(0, u / REVERSE_SPEED > -1 ? -1 - u / REVERSE_SPEED : 0);
    }
    // Air takes what the engine can give at top speed
    const air = (ENGINE * 1.3 * pullOf(3, TOP_SPEED) * u * moving) / TOP_SPEED ** 2, stopping = held ? 99 : braking ? 0 : BRAKES;
    const roadside = tyres.reduce((sum, tyre) => sum + tyre.drag / 4, 0), coast = (throttle > 0 && !slowing ? 0.15 : COASTING + moving * 0.05) + roadside;

    // Weight on each wheel, from how far its spring is pressed
    const stiff = (spec.springs.rate * Math.PI * 2) ** 2 / GRAVITY;
    let weight = 0;
    for (const tyre of tyres) weight += tyre.load = clamp(1 + (tyre.ground + tyre.rough - ride - tyre.x * roll + tyre.z * dive) * stiff, 0.05, 2.1);
    let ax = 0, ay = 0, spun = 0, worst = 0;
    for (const tyre of tyres) {
      const { x, z, front, load, grip } = tyre, rests = (GRAVITY / 4) * load, hold = (spec.grip / GRAVITY) * grip * rests * (1.06 - 0.06 * load), most = hold * ALONG;
      const px = u - swerve * x, py = v + swerve * z, c = front ? cosS : 1, s = front ? sinS : 0, rolls = px * c + py * s, slips = py * c - px * s;
      let along: number, across: number;
      if (held || (braking && !front)) {
        // Locked: rubber slides against the way it moves
        const going = Math.hypot(rolls, slips), drag = Math.min(hold * LOCKED * ALONG, (going / h) * 0.24);
        along = going ? (-rolls / going) * drag : 0;
        across = going ? (-slips / going) * drag : 0;
        if (going > 1.2) worst = Math.max(worst, 0.42 + 0.4 * clamp(going / 11, 0, 1));
      } else {
        const wanted = slowing ? -Math.sign(rolls) * Math.min((stopping || ASSIST) * (load / weight), (Math.abs(rolls) / h) * 0.25) : (drive * (front ? byFront : byRear)) / 2;
        along = clamp(wanted, -most * 0.97, most * 0.97);
        spun = Math.max(spun, slowing || !hold ? 0 : (Math.abs(wanted) - most) / most);
        const bite = Math.atan2(slips, Math.max(Math.abs(rolls), 1.3)) / BITE[front ? 0 : 1], far = Math.abs(bite), curve = far < 1 ? 1.5 * far - 0.5 * far ** 3 : 1 - 0.13 * Math.min(1, (far - 1) / 2.5);
        across = -Math.sign(bite) * curve * hold * (front ? 0.97 : 1.06) * Math.sqrt(1 - (along / most) ** 2 * 0.92);
        if (moving > 2) worst = Math.max(worst, clamp((far - 1.15) / 1.9, 0, 1));
      }
      const fx = along * c - across * s, fy = along * s + across * c;
      ax += fx;
      ay += fy;
      swerve += ((fy * z - fx * x) / SWING) * h;
    }
    // Lazy turning in a wild slide, so it can be caught
    swerve *= Math.exp(-(0.25 + 1.5 * clamp(Math.abs(slip) - 0.35, 0, 1)) * h);
    // Hills pull the car down, but one that stands still stays where it is
    const hill = land && !held && (moving > 0.25 || throttle) ? (GRAVITY * slope.ahead) / Math.hypot(1, slope.ahead) : 0;
    const roll0 = Math.min(moving / h, coast), pull = ax - air - hill - (held ? 0 : Math.sign(u) * roll0);
    vx += (sin * pull + cos * ay) * h;
    vz += (cos * pull - sin * ay) * h;
    if (u && (slowing || !throttle) && moving < 0.12 && Math.abs(v) < 0.12 && Math.abs(swerve) < 0.15) vx = vz = swerve = 0;

    for (const tyre of tyres) tyre.was = tyre.bump;
    position.x += vx * h;
    position.z += vz * h;
    turn += swerve * h;
    if (road && (vx || vz)) {
      feel(false);
      // A climb takes speed, and the way down gives some of it back
      const go = Math.max(0.4, Math.hypot(vx, vz));
      let climb = 0, jolt = 0;
      for (const tyre of tyres) { const rise = tyre.bump - tyre.was; climb += clamp(rise / (go * h), -0.6, 0.8) * tyre.load * (rise > 0 ? 1 : 0.7); jolt = Math.max(jolt, rise / h); }
      const lost = Math.min(go, (climb / 4) * GRAVITY * 0.55 * h);
      vx -= (vx / go) * lost;
      vz -= (vz / go) * lost;
      if (jolt > 0.5 && (jolting += jolt * h) > 0.03) { jolted = Math.max(jolted, jolt); jolting = 0; }
    }
    surge = damp(surge, clamp(ax - air, -12, 8), 14, h);
    const corner = clamp(u * swerve, -spec.grip, spec.grip), [fl, fr, rl, rr] = tyres;
    settle(h, (bike ? Math.atan(corner * spec.lean) : clamp(corner * spec.lean, -0.055, 0.055)) + across(1),
      clamp(-surge * Math.abs(spec.lean) * 0.6, -0.026, 0.034) - Math.atan((fl.ground + fl.rough + fr.ground + fr.rough - rl.ground - rl.rough - rr.ground - rr.rough) / 2 / WHEELBASE), tyres.reduce((sum, tyre) => sum + tyre.ground / 4, 0));
    skid = Math.max(skid, worst, clamp((spun - 0.3) * 1.2, 0, 0.8));
    const travel = u * h;
    spin = (spin + travel / WHEEL_RADIUS) % (Math.PI * 2);
    if (!braking && !held) rear = (rear + (travel + (byRear ? clamp(spun, 0, 1.5) * 5 * h : 0)) / WHEEL_RADIUS) % (Math.PI * 2);
    return slowing;
  }
  let jolting = 0, jolted = 0;

  /** Moves the car for one frame. */
  function move(dt: number, input: Pick<Movement, "dx" | "dz" | "braking">, held = false) {
    const steps = Math.max(1, Math.ceil(dt / STEP - 1e-6)), h = dt / steps;
    let slowing = false;
    skid = jolted = 0;
    feel(true);
    for (let i = 0; i < steps && dt; i++) {
      slowing = step(h, input, held) || slowing;
      // Contacts change far less often than the tyres
      if (i % 3 === 2 || i === steps - 1) collide();
    }
    const sin = Math.sin(turn), cos = Math.cos(turn), back = vx * cos - vz * sin + swerve * REAR_AXLE, free = Math.abs(vx * sin + vz * cos) * 0.075;
    speed = vx * sin + vz * cos || 0;
    // Tyres always creep a little in a bend; only what is beyond that counts as sliding
    slide = Math.sign(back) * Math.max(0, Math.abs(back) - free);
    if (jolted > 0.8) {
      const hard = jolted * 0.55;
      knocks.push({ kind: "bump", x: position.x, y: slope.floor + 0.1, z: position.z, nx: 0, nz: 0, force: hard });
      // Kerbs taken at speed are hard on the wheels
      if (jolted > 3.5) health = Math.max(0.15, health - 0.004 * (jolted - 3.5));
    }
    awake = !!(vx || vz || swerve);
    return slowing;
  }

  function update(dt: number, input: Pick<Movement, "dx" | "dz" | "braking">) {
    throttled = damp(throttled, input.dz && -input.dz * speed >= 0 && !input.braking ? 1 : 0, 9, dt);
    brake(move(dt, input));
    pose();
    settled(Math.hypot(vx, vz) * dt);
  }

  /** Springs swing the body towards a lean, a pitch and a height, past them and back. `h` must be short. */
  function settle(h: number, lean: number, pitch: number, up: number) {
    const w = spec.springs.rate * Math.PI * 2, drag = 2 * spec.springs.damping * w;
    rolling += ((lean - roll) * w * w - rolling * drag) * h;
    diving += ((pitch - dive) * w * w - diving * drag) * h;
    riding += ((up - ride) * w * w * 1.2 - riding * drag * 1.2) * h;
    roll = clamp(roll + rolling * h, -TILT, TILT);
    dive = clamp(dive + diving * h, -0.12, 0.12);
    ride = clamp(ride + riding * h, up - 0.1, up + 0.13);
  }

  /** Puts the car on the ground elsewhere, at rest. */
  function place(x: number, z: number, heading: number) {
    position.set(x, height, z);
    if (land) position.y = land.height(x, z);
    turn = heading;
    still();
    level();
    pose();
    settled();
  }

  /** Someone getting in or out: opens the door by `open`, and the springs give under their `weight` on the left. */
  function board(dt: number, open: number, weight: number) {
    ajar = open;
    const n = Math.max(1, Math.ceil(dt * 120)), [fl, fr, rl, rr] = tyres;
    for (let i = 0; i < n && dt; i++) settle(dt / n, -0.022 * weight + across(), -Math.atan((fl.ground + fr.ground - rl.ground - rr.ground) / 2 / WHEELBASE), (fl.ground + fr.ground + rl.ground + rr.ground) / 4);
    pose();
    settled();
  }

  /** World position of a point on the car. */
  function point(x: number, z: number, out = new T.Vector3()) {
    return out.set(position.x + Math.cos(turn) * x + Math.sin(turn) * z, slope.floor + x * slope.left + z * slope.ahead, position.z - Math.sin(turn) * x + Math.cos(turn) * z);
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
    still();
    ajar = 0;
    level();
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
  damage.adopt(root);
  reset();
  /** The car as others run into it. */
  const solid: Body = {
    position, mass, present: true, shape: { half: body.width / 2, long: body.depth / 2 - 0.05, ahead: body.z },
    get heading() { return turn; },
    drift: (x, z, out) => out.set(vx + swerve * (z - position.z), 0, vz - swerve * (x - position.x)),
    shove(x, z, nx, nz, push, give) {
      position.x += nx * give;
      position.z += nz * give;
      const blow = push / mass, rx = x - position.x, rz = z - position.z;
      vx += nx * blow;
      vz += nz * blow;
      swerve = clamp(swerve + ((rz * nx - rx * nz) * blow) / SWING, -4.5, 4.5);
      awake = true;
      if (blow) strike(x, z, nx, nz, blow, 0);
    },
  };
  return {
    solid, repair,
    /** What it has been through, as dents from the hands of its last driver. */
    inherit(dents: Dent[]) { for (const dent of dents) { damage.hit(dent); health = Math.max(0.2, health - dent.deep * 0.5); } },
    /** Sets it rolling straight ahead. */
    roll(speed: number) { vx = Math.sin(turn) * speed; vz = Math.cos(turn) * speed; awake = true; },
    /** Takes it out of the world for good. */
    dispose() {
      root.removeFromParent();
      root.traverse((node) => { if (node instanceof T.Mesh && !node.layers.isEnabled(1)) node.geometry.dispose(); });
    },
    /** What it hit during the last frame. The game empties this. */
    knocks,
    /** 1 for a sound engine, 0 for a wreck that only crawls. */
    get health() { return health; },
    /** Whether there is anything to mend. */
    get hurt() { return health < 1 || damage.dents.length > 0; },
    /** What the front wheels roll on, and how rough it is, 0 to 1. */
    get rough() { return (tyres[0].rough || tyres[1].rough) && road ? FOOTING[road.surface(position.x, position.z)].rough / 0.022 : 0; },
    /** Everything heavy it can run into. */
    meet(bodies: Body[]) { others = bodies.filter((other) => other !== solid); },
    /** Lets a car without a driver slide to a stop after a knock. True while it moves. */
    coast(dt: number) {
      if (!awake || !dt) return false;
      move(dt, { dx: 0, dz: 0, braking: false }, true);
      pose();
      settled(0);
      return true;
    },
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
    get busy() { return busy || awake; },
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
      beam.visible = on && !dark && night > 0.02;
      for (const lens of fitted?.lenses ?? []) lens.emissiveIntensity = on && !dark ? night * 2.2 : 0;
      if (standing) standing.state.night.value = on && !dark ? night : 0;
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
