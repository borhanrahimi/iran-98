import { createIdle } from "./characters/idle";
import { createFigure } from "./characters/figure";
import { MathUtils, Vector3 } from "three";
import type { Assets } from "./assets";
import type { Motion } from "./characters/animation";
import type { Mood } from "./characters/face";
import { createCollider, createGround, createLedges, STEP, type Footprint, type Ledge } from "./collision";
import type { Block, City } from "./cities/city";
import type { Movement } from "./input";

const { clamp, lerp, smoothstep } = MathUtils;
const WALK = 1.7, RUN = 5.6, WADE = 0.5;
/** Quickest turn in radians per second. A runner has to lean into it. */
const TURN = { walk: 7.5, run: 7 }, turnResponse = 13;
/** How quickly velocity follows the keys, per second. Running carries weight: it builds up, swings wide and skids to a stop. */
const RESPONSE = { walk: 5.5, run: 3.6, stop: 9, skid: 5.6, air: 1.7, drift: 0.25 };
/** A jump clears about 85 cm. Falling pulls harder than rising, which feels less floaty. */
const JUMP = 4.7, RISING = 13, FALLING = 19;
/** Seconds a jump key press waits for the ground, and that the ground's edge still counts. */
const EARLY = 0.13, LATE = 0.1;
/** Edges up to HOP are taken in one bound, up to HIGH by jumping for them and pulling up. HANG is the reach of straight arms. */
const HOP = 1.25, HIGH = 3.1, HANG = 1.96;
/** A second press in mid-air pushes off a wall, this often before landing. */
const KICKS = 2;
/** Steepest ground anybody can walk up: 45 degrees. */
const STEEP = 1;

/** Split a frame at the point where exponential easing falls below the speed cap. */
function turnStep(angle: number, dt: number, turnSpeed: number) {
  const remaining = Math.abs(angle);
  const cappedTime = Math.max(0, remaining / turnSpeed - 1 / turnResponse);
  if (dt <= cappedTime) return Math.sign(angle) * turnSpeed * dt;
  const eased = (remaining - turnSpeed * cappedTime) * Math.exp(-turnResponse * (dt - cappedTime));
  return Math.sign(angle) * (remaining - eased);
}

export function createPlayer(assets: Assets, { spawn, bounds, blocks, land }: City) {
  const rig = assets.person({ shirt: 0x202028 }, ...spawn);
  const { body } = rig;
  const position = body.position;
  const collide = createCollider(blocks, undefined, STEP, land), street = createGround(blocks, land), walls = createLedges(blocks, land);
  /** Parked cars move between visits, so they have their own footprints. */
  let cars: { collide: Footprint; ground: typeof street; ledges: typeof walls } | undefined;
  /** Highest thing to stand on, in the street or on a car. */
  function ground(x: number, z: number, y: number) {
    const found = street(x, z, y), car = cars?.ground(x, z, y);
    if (car && !found.wet && car.height > found.height) found.height = car.height;
    return found;
  }
  /** Height of the ground underfoot. The body eases towards it, so stairs feel like a ramp. */
  let level = 0;
  let wet = false, sinceGround = 0, wanted = Infinity, held = false, stopping = RESPONSE.stop, moving = false;
  const motion: Motion = {
    airborne: false, rise: 0, surge: 0, impact: 0, tread: 0, climb: { on: false, stage: 0, up: 0, gap: 0 },
    ground(side, ahead) {
      const sin = Math.sin(body.rotation.y), cos = Math.cos(body.rotation.y);
      return ground(position.x + side * cos + ahead * sin, position.z - side * sin + ahead * cos, level).height - position.y;
    },
  };
  const mood: Mood = { talk: 0, lids: 0 }, idle = createIdle(rig, mood);
  /** Standing about with no key pressed. */
  let resting = false;
  const animate = createFigure(assets, rig, { motion, mood, pose: (dt) => idle.pose(dt, resting), dress: idle.dress });
  let crowd: Footprint | undefined;
  /** The climb under way: its key positions, the way in, and seconds per stage. */
  let climb: { ledge: Ledge; spots: Vector3[]; from: number; pace: number[]; heading: number; leave: number; over: boolean } | undefined;
  let kicks = 0;
  const landing = new Vector3(), still = new Vector3();
  const velocity = new Vector3(), desired = new Vector3(), previous = new Vector3();

  /** Puts the player at rest on the street. */
  function settle(x: number, z: number, y?: number) {
    position.set(x, land?.height(x, z, y) ?? 0, z);
    velocity.setScalar(0);
    level = position.y;
    motion.rise = motion.surge = motion.impact = motion.tread = sinceGround = 0;
    motion.airborne = motion.climb.on = wet = moving = held = false;
    climb = undefined;
    kicks = 0;
    wanted = Infinity;
    stopping = RESPONSE.stop;
  }

  function reset() {
    settle(spawn[0], spawn[1]);
    body.visible = true;
    body.rotation.y = Math.PI;
    idle.reset();
    animate(0, 0, true);
  }

  function update(dt: number, { dx, dz, running, jump = false }: Pick<Movement, "dx" | "dz" | "running"> & { jump?: boolean }, yaw: number, busy = false) {
    resting = false;
    if (climb) {
      held = jump;
      return pull(dt);
    }
    const steering = !!(dx || dz), way = steering ? Math.atan2(dx, dz) + yaw : body.rotation.y;
    if (jump && !held ? leap(way) : motion.airborne && steering && motion.rise < 2.5 && catchEdge(way)) {
      held = jump;
      return pull(dt);
    }
    const previousYaw = body.rotation.y, before = Math.hypot(velocity.x, velocity.z);
    if (moving && !steering) stopping = before > 4.4 ? RESPONSE.skid : RESPONSE.stop;
    moving = steering;
    const rate = motion.airborne ? (steering ? RESPONSE.air : RESPONSE.drift) : steering ? (running ? RESPONSE.run : RESPONSE.walk) : stopping;
    previous.copy(position);
    // Short equal steps, because the direction of a run depends on the turn under way
    const steps = Math.max(1, Math.ceil(dt * 120 - 1e-6)), h = dt / steps, blend = 1 - Math.exp(-rate * h);
    for (let i = 0; i < steps; i++) {
      const angle = Math.atan2(Math.sin(way - body.rotation.y), Math.cos(way - body.rotation.y));
      if (steering) body.rotation.y += turnStep(angle, h, running ? TURN.run : TURN.walk);
      // A runner curves round with the shoulders and gives up speed in a sharp turn
      const heading = running && steering ? way - clamp(angle, -1, 1) * 0.55 : way;
      const pace = steering ? (running ? RUN * (1 - 0.5 * smoothstep(Math.abs(angle), 0.6, 2.4)) : WALK) * (wet ? WADE : 1) : 0;
      desired.set(Math.sin(heading) * pace, 0, Math.cos(heading) * pace);
      position.addScaledVector(velocity, blend / rate).addScaledVector(desired, h - blend / rate);
      velocity.lerp(desired, blend);
    }
    if (velocity.lengthSq() < 0.000001) velocity.setScalar(0);
    const x = clamp(position.x, bounds.minX, bounds.maxX);
    const z = clamp(position.z, bounds.minZ, bounds.maxZ);
    if (x !== position.x) velocity.x = 0;
    if (z !== position.z) velocity.z = 0;
    position.x = x;
    position.z = z;
    // People first, so nobody can be nudged through a wall
    crowd?.(previous, position, velocity);
    collide(previous, position, velocity);
    cars?.collide(previous, position, velocity);
    if (land && !motion.airborne) {
      // A mountainside too steep to walk up
      const way = Math.hypot(position.x - previous.x, position.z - previous.z), rise = land.height(position.x, position.z, level) - land.height(previous.x, previous.z, level);
      if (way > 1e-4 && rise > way * STEEP) { position.x = previous.x; position.z = previous.z; velocity.multiplyScalar(0.5); }
    }
    fall(dt, jump);
    resting = !steering && !jump && !motion.airborne && !wet && !busy && velocity.lengthSq() < 0.01;
    motion.surge = dt && !motion.airborne ? (Math.hypot(velocity.x, velocity.z) - before) / dt : 0;
    const east = position.x - previous.x, south = position.z - previous.z, sin = Math.sin(body.rotation.y), cos = Math.cos(body.rotation.y);
    animate(east * sin + south * cos, dt, false, dt ? (body.rotation.y - previousYaw) / dt : 0, east * cos - south * sin);
  }

  /** Free to stand at `spot`, clear of walls. */
  function clear(spot: Vector3) {
    landing.copy(spot);
    collide(landing, landing, still.setScalar(0));
    cars?.collide(landing, landing, still);
    return Math.hypot(landing.x - spot.x, landing.z - spot.z) < 0.02 && spot.x > bounds.minX && spot.x < bounds.maxX && spot.z > bounds.minZ && spot.z < bounds.maxZ;
  }

  /** Nearest edge ahead that is `low` to `high` above the feet and has room on top. */
  function edge(way: number, reach: number, low: number, high: number) {
    const dx = Math.sin(way), dz = Math.cos(way);
    const a = walls(position, reach, low, high, dx, dz), b = cars?.ledges(position, reach, low, high, dx, dz);
    const found = a && b ? (b.gap < a.gap ? b : a) : a ?? b;
    if (!found) return;
    // One stair in a flight is not a wall
    if (found.top - ground(found.x + found.nx * 0.15, found.z + found.nz * 0.15, found.top - STEP + 0.01).height <= STEP) return;
    const inside = Math.min(0.32, found.thick / 2), spot = new Vector3(found.x - found.nx * inside, found.top, found.z - found.nz * inside);
    return clear(spot) ? { ledge: found, spot } : undefined;
  }

  function begin({ ledge, spot }: NonNullable<ReturnType<typeof edge>>, from: number) {
    const { top, nx, nz, x, z } = ledge, height = top - position.y, speed = Math.hypot(velocity.x, velocity.z);
    const heading = Math.atan2(-nx, -nz), stand = from < 1 ? 0.33 : Math.max(0.2, Math.min(0.42, ledge.gap));
    const hang = new Vector3(x + nx * stand, Math.max(position.y, top - HANG), z + nz * stand);
    const brink = hang.clone().setY(Math.max(position.y + height * 0.35, top - 0.92));
    climb = {
      ledge, from, heading, spots: [position.clone(), hang, brink, spot],
      pace: from < 1 ? [0.12 + 0.13 * Math.max(0, hang.y - position.y), 0.4, 0.36] : [0, 0.13 + 0.16 * height, 0.15 + 0.16 * height],
      // Keep running over something thin, step onto anything wider
      over: from >= 1 && ledge.thick <= 1.05 && speed > 1.8, leave: Math.max(speed, 1.4),
    };
    Object.assign(motion.climb, { on: true, stage: from, up: height, gap: ledge.gap });
    motion.airborne = false;
    motion.rise = motion.surge = motion.impact = 0;
    wanted = Infinity;
    return true;
  }

  /** A fresh press of the jump key: up onto what stands ahead, or off a wall in mid-air. True when it starts a climb. */
  function leap(way: number) {
    if (!motion.airborne) {
      const found = edge(way, 0.75 + Math.hypot(velocity.x, velocity.z) * 0.07, STEP, HIGH);
      return !!found && begin(found, found.ledge.top - position.y > HOP ? 0 : 1);
    }
    if (kicks >= KICKS || position.y - ground(position.x, position.z, position.y).height < 0.35) return false;
    const wall = walls(position, 0.62, 0.9, Infinity);
    if (!wall) return false;
    kicks++;
    const into = Math.min(0, velocity.x * wall.nx + velocity.z * wall.nz);
    velocity.x += wall.nx * (3.9 - into);
    velocity.z += wall.nz * (3.9 - into);
    motion.rise = JUMP;
    body.rotation.y = Math.atan2(velocity.x, velocity.z);
    return false;
  }

  /** Grabs an edge within arm's reach while in the air. */
  function catchEdge(way: number) {
    const found = edge(way, 0.5, STEP, HANG + 0.2);
    return !!found && begin(found, found.ledge.top - position.y > HOP ? 0 : 1);
  }

  /** Follows the climb through its key positions. It depends on elapsed time only. */
  function pull(dt: number) {
    const { ledge, spots, pace, heading, leave, over } = climb!, state = motion.climb;
    motion.impact = 0;
    let left = dt;
    while (left > 0 && state.stage < 3) {
      const i = Math.floor(state.stage), need = (i + 1 - state.stage) * pace[i];
      if (left < need) state.stage += left / pace[i];
      else state.stage = i + 1;
      left -= need;
    }
    const i = Math.min(2, Math.floor(state.stage)), t = Math.min(1, state.stage - i);
    // A bound starts from the ground instead of hanging
    const a = i === climb!.from ? spots[0] : spots[i], b = spots[i + 1];
    const rise = i === 1 ? smoothstep(t, 0, 1) : 1 - (1 - t) ** 2, across = i === 2 ? smoothstep(t, 0.12, 1) : smoothstep(t, 0, 1);
    position.set(lerp(a.x, b.x, across), lerp(a.y, b.y, rise), lerp(a.z, b.z, across));
    const angle = Math.atan2(Math.sin(heading - body.rotation.y), Math.cos(heading - body.rotation.y));
    body.rotation.y += angle * (1 - Math.exp(-16 * dt));
    state.up = ledge.top - position.y;
    state.gap = (position.x - ledge.x) * ledge.nx + (position.z - ledge.z) * ledge.nz;
    velocity.setScalar(0);
    if (state.stage >= 3) {
      climb = undefined;
      state.on = false;
      level = position.y;
      kicks = 0;
      velocity.set(-ledge.nx, 0, -ledge.nz).multiplyScalar(over ? leave : 0.8);
      motion.airborne = over;
      motion.rise = over ? 1.6 : 0;
      // The key press that began a vault does not count as another jump
      sinceGround = over ? LATE : 0;
    }
    animate(0, dt);
  }

  /** Jumping, falling and following the ground up and down steps. */
  function fall(dt: number, jump: boolean) {
    motion.impact = 0;
    wanted = jump && !held ? 0 : wanted + dt;
    held = jump;
    sinceGround = motion.airborne ? sinceGround + dt : 0;
    if (motion.airborne) level = position.y;
    const under = ground(position.x, position.z, level);
    wet = under.wet && level < under.height + 0.25;
    if (wanted < EARLY && sinceGround < LATE && motion.rise <= 0) {
      motion.airborne = true;
      motion.rise = JUMP * (wet ? 0.8 : 1);
      wanted = sinceGround = Infinity;
    } else if (!motion.airborne) {
      if (under.height < level - STEP) {
        // Walked off an edge
        motion.airborne = true;
        motion.rise = 0;
      } else {
        // Climbing costs speed
        if (under.height > level) velocity.multiplyScalar(1 - Math.min(0.3, (under.height - level) * 0.45));
        level = under.height;
        position.y += (level - position.y) * (1 - Math.exp(-15 * dt));
        if (Math.abs(level - position.y) < 0.0005) position.y = level;
        return;
      }
    }
    // Rising and falling have their own gravity, so split the frame at the top of the jump
    const up = motion.rise > 0 ? Math.min(dt, motion.rise / RISING) : 0, down = dt - up;
    position.y += motion.rise * up - RISING * up * up / 2;
    motion.rise -= RISING * up;
    position.y += motion.rise * down - FALLING * down * down / 2;
    motion.rise -= FALLING * down;
    if (motion.rise > 0 || position.y > under.height) return;
    motion.impact = -motion.rise;
    motion.airborne = false;
    motion.rise = sinceGround = kicks = 0;
    position.y = level = under.height;
  }

  /** Follows the car while its driver figure stands in for the player. */
  function ride(pos: Vector3, heading: number) {
    settle(pos.x, pos.z, pos.y + 1);
    body.rotation.y = heading;
    body.visible = false;
  }

  function stepOut(pos: Vector3, heading = body.rotation.y) {
    settle(pos.x, pos.z, pos.y + 1);
    body.rotation.y = heading;
    body.visible = true;
    animate(0, 0, true);
  }

  reset();
  return {
    position, velocity, rotation: body.rotation, motion, reset,
    get wet() { return wet; },
    get climbing() { return !!climb; },
    get visible() { return body.visible; },
    update, ride, stepOut,
    /** Footprints of the parked cars, which can be climbed on too. */
    avoid(blocks: Block[]) { cars = { collide: createCollider(blocks, undefined, STEP, land), ground: createGround(blocks, land), ledges: createLedges(blocks, land) }; },
    share(people: Footprint) { crowd = people; },
  };
}
