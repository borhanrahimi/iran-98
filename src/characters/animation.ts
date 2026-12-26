import { Vector3 } from "three";
import type { Rig } from "./character";
import { reachFoot, reachHand, SHIN, THIGH } from "./reach";

const hipHeight = 0.9, hipWidth = 0.088, LEG = THIGH + SHIN;
/** Sole of the shoe from the ankle: its depth, and how far the toe and the heel reach. */
const SOLE = 0.089, TOE = 0.19, HEEL = 0.06;
const tau = 2 * Math.PI;
/** Speeds between which a walk turns into a run, m/s. */
const TROT = 2.7, SPRINT = 5;

const clamp = (v: number, low = 0, high = 1) => Math.max(low, Math.min(high, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => { const k = clamp(t); return k * k * (3 - 2 * k); };

/** `full` is the speed of a complete stride, `effort` scales lift and arm swing. */
export interface Gait { full: number; effort: number }
const BRISK: Gait = { full: 1, effort: 1 };
/** Unhurried steps for people out for a walk, at about 1 to 1.5 m/s. */
export const STROLL: Gait = { full: 0.6, effort: 0.7 };

/** Getting onto something, as the body sees it. */
export interface Climb {
  on: boolean;
  /** 0 to 1 jumping for the edge, 1 to 2 pulling up, 2 to 3 stepping onto it. */
  stage: number;
  /** Height of the edge above the feet, and its distance ahead. */
  up: number;
  gap: number;
}

/** What the player's body is doing besides walking. Townspeople leave it out. */
export interface Motion {
  airborne: boolean;
  /** Vertical speed, m/s. */
  rise: number;
  /** Gain in forward speed, m/s². Negative while braking. */
  surge: number;
  /** Downward speed of a landing this frame, or 0. */
  impact: number;
  climb: Climb;
  /** Set by the gait: how firmly a shoe came down this frame, from 0 for not at all to 1 for a running step. */
  tread: number;
  /** Height of the ground above the player's feet, `side` meters to the left and `ahead` meters forward. */
  ground(side: number, ahead: number): number;
}

/** Where an ankle goes when the shoe tips by `pitch` over its toe (positive) or its heel (negative). */
const tip = { ahead: 0, up: 0 };
function roll(pitch: number) {
  const reach = pitch > 0 ? TOE : -HEEL, sin = Math.sin(pitch), cos = Math.cos(pitch);
  tip.ahead = SOLE * sin + reach * (1 - cos);
  tip.up = SOLE * (cos - 1) + reach * sin;
  return tip;
}

/** One shoe, in the figure's own space: x to its left, z ahead. */
interface Step {
  planted: boolean;
  /** Where the sole lies flat, and the way the shoe points. */
  x: number; z: number; yaw: number;
  /** How far ahead it came down, and how far the toes were up. */
  strike: number; heel: number;
  /** Progress through the air from 0 to 1, and the pose it left the ground in. */
  u: number; fromX: number; fromZ: number; fromUp: number; fromYaw: number; fromPitch: number;
  /** Where the ankle is now, its height above a flat sole, and the pitch of the shoe. */
  ax: number; az: number; up: number; pitch: number;
  bump: number;
}
const step = (): Step => ({
  planted: true, x: 0, z: 0, yaw: 0, strike: 0, heel: 0, u: 0, fromX: 0, fromZ: 0, fromUp: 0, fromYaw: 0, fromPitch: 0, ax: 0, az: 0, up: 0, pitch: 0, bump: 0,
});

/**
 * Walks the body over its feet. A shoe that is down keeps its place in the world, whatever the body does above it:
 * the heel lands, the sole lies flat, and the heel peels off over the toe before the leg swings through.
 * Standing still, the feet take small steps of their own until they are back under the hips.
 *
 * `distance` and `side` are the meters covered ahead and to the left since the last call.
 */
export function createWalkAnimation(rig: Rig, gait = BRISK, motion?: Motion) {
  const { torso, head, legs, arms, elbows } = rig;
  const steps = [step(), step()];
  let cycle = 0, weight = 0, run = 0, time = 0, lean = 0, pace = 0, walking = false;
  /** Smoothed velocity in the figure's own space, side to side sway, lead of the right foot, and sink of the hips. */
  let vx = 0, vz = 0, sway = 0, lead = 0, sink = 0;
  /** Share of the jumping pose, bend of the knees after landing, lean into a change of speed, and share of the climbing pose. */
  let air = 0, squat = 0, push = 0, hold = 0, aloft = false;
  const hand = new Vector3(), elbow = new Vector3(), ankle = new Vector3();

  /** Feet side by side under the hips. */
  function gather() {
    for (const [i, s] of steps.entries()) Object.assign(s, step(), { x: homeX(i), yaw: homeYaw(i) });
  }
  const homeX = (i: number) => (i ? 1 : -1) * mix(0.1, mix(0.066, 0.045, run), weight);
  const homeYaw = (i: number) => (i ? 1 : -1) * mix(0.16, mix(0.07, 0.02, run), weight);
  function liftOff(s: Step, u = 0) {
    s.planted = false;
    s.u = u;
    s.fromX = s.ax;
    s.fromZ = s.az;
    s.fromUp = s.up;
    s.fromYaw = s.yaw;
    s.fromPitch = s.pitch;
  }

  return (distance: number, dt: number, reset = false, turnRate = 0, side = 0) => {
    // Far away people are not animated; they start afresh when somebody comes near
    if (reset || Math.hypot(distance, side) > 2) {
      cycle = weight = run = lean = pace = vx = vz = sway = lead = sink = air = squat = push = hold = 0;
      walking = aloft = false;
      if (reset) time = 0;
      gather();
      distance = side = 0;
    }
    time += dt;
    const ease = 1 - Math.exp(-12 * dt), covered = Math.hypot(distance, side), climb = motion?.climb;
    const speed = dt ? covered / dt : 0, free = !!motion?.airborne || !!climb?.on;
    if (motion) {
      motion.tread = 0;
      air += (Number(motion.airborne) - air) * (1 - Math.exp(-(motion.airborne ? 16 : 22) * dt));
      squat = Math.max(squat * Math.exp(-7 * dt), Math.min(0.34, motion.impact * 0.031));
      push += (clamp(motion.surge * 0.022, -0.24, 0.17) - push) * (1 - Math.exp(-9 * dt));
      hold += (Number(climb!.on) - hold) * (1 - Math.exp(-(climb!.on ? 20 : 14) * dt));
      if (climb!.on) air *= Math.exp(-14 * dt);
    }
    weight += ((free ? 0 : Math.min(1, speed / gait.full)) - weight) * ease;
    pace += (speed - pace) * ease;
    run += (clamp((speed - TROT) / (SPRINT - TROT)) - run) * ease;
    lean += (clamp(turnRate / 5, -1, 1) * weight - lean) * ease;

    // The world turns the other way round under a turning body
    const turned = turnRate * dt, cos = Math.cos(turned), sin = Math.sin(turned);
    const swerve = vx * cos - vz * sin;
    vz = vx * sin + vz * cos;
    vx = swerve;
    if (dt) {
      vx += (side / dt - vx) * ease;
      vz += (distance / dt - vz) * ease;
    }
    const flow = Math.hypot(vx, vz), dirX = flow > 0.05 ? vx / flow : 0, dirZ = flow > 0.05 ? vz / flow : 1;
    for (const s of steps) {
      const { x, z, fromX, fromZ } = s;
      s.fromX = fromX * cos - fromZ * sin;
      s.fromZ = fromX * sin + fromZ * cos;
      s.fromYaw -= turned;
      if (!s.planted) continue;
      s.x = x * cos - z * sin - side;
      s.z = x * sin + z * cos - distance;
      s.yaw -= turned;
    }

    // Longer steps with speed; a run leaves the ground between them
    const stride = mix(Math.min(0.35 + 0.95 * pace, 0.62 + 0.55 * Math.min(pace, 3.2)), 3.6, run);
    const duty = mix(0.67 - 0.05 * Math.min(pace, 2.6), 0.215, run), travel = stride * duty, go = smooth(pace / 0.9);
    const landing = travel / 2 - 0.09 * Math.min(1, pace / 1.7) * (1 - run), leaving = travel - landing;
    const heel = mix(0.32, 0.1, run) * mix(gait.effort, 1, 0.5) * go, toe = mix(0.8, 1, run) * mix(gait.effort, 1, 0.5) * go;
    const moved = covered / stride;
    cycle = (cycle + moved) % 1;

    if (free) {
      for (const s of steps) s.planted = false;
      walking = false;
      aloft = true;
    } else if (aloft) {
      // The feet stay where they touched down
      aloft = false;
      for (const s of steps) Object.assign(s, { planted: true, x: s.ax, z: s.az, strike: 0, heel: 0 });
    }
    const going = !free && speed > 0.15;
    if (going && !walking) {
      // The foot that is further behind goes first
      const along = (s: Step) => s.x * dirX + s.z * dirZ, first = along(steps[0]) <= along(steps[1]) + 0.01 ? 0 : 1;
      if (steps[0].planted && steps[1].planted) cycle = (duty + (1 - first * 0.5)) % 1;
    }
    walking = going;

    for (let i = 0; i < 2 && !free; i++) {
      const s = steps[i], other = steps[1 - i], restX = homeX(i), restYaw = homeYaw(i), phase = (cycle + i * 0.5) % 1;
      if (s.planted) {
        const dx = s.x - restX, spot = dx * dirX + s.z * dirZ, twist = Math.abs(s.yaw - restYaw);
        if (going) {
          const due = phase >= duty && phase < duty + 0.3 && spot < 0.1;
          // Too far behind, crossed over or twisted: step before the leg runs out
          const late = other.planted && (spot < -leaving - 0.14 || twist > 0.6 || (i ? s.x : -s.x) < -0.03);
          if (due) liftOff(s, clamp((phase - duty) / (1 - duty), 0, 0.5));
          else if (late) {
            liftOff(s);
            cycle = (duty + 1 - i * 0.5) % 1;
          }
        } else if (other.planted && (Math.hypot(dx, s.z) > 0.045 || twist > 0.3)) {
          // The worse placed foot corrects first
          const o = other, off = Math.hypot(o.x - homeX(1 - i), o.z) + 0.15 * Math.abs(o.yaw - homeYaw(1 - i));
          if (Math.hypot(dx, s.z) + 0.15 * twist >= off) liftOff(s);
        }
      } else {
        // In time with the ground covered, but never dawdling in the air
        s.u += going ? Math.max(moved / (1 - duty), dt / (Math.abs(turnRate) > 2 ? 0.3 : 0.5)) : dt / 0.3;
        if (s.u >= 1) {
          const over = going ? Math.min(0.2, (s.u - 1) * (1 - duty)) : 0, reach = landing * go - over * stride;
          s.planted = true;
          s.x = restX + dirX * reach;
          s.z = dirZ * reach;
          s.yaw = restYaw;
          s.strike = Math.max(0.05, landing * go);
          s.heel = heel * clamp(dirZ);
          if (going) cycle = (over + i * 0.5) % 1;
          if (motion) motion.tread = Math.max(motion.tread, going ? mix(0.3 + 0.12 * Math.min(pace, 2), 1, run) : 0.16);
        }
      }
    }

    const breath = Math.sin(time * 1.7), rest = 1 - weight, stage = climb?.stage ?? 0;
    for (let i = 0; i < 2; i++) {
      const s = steps[i], restX = homeX(i);
      if (s.planted) {
        // Pivot on the ball of the foot rather than twist the knee
        s.yaw = clamp(s.yaw, homeYaw(i) - 0.7, homeYaw(i) + 0.7);
        const far = Math.hypot(s.x - restX, s.z), most = 0.66;
        if (far > most) {
          s.x = restX + (s.x - restX) * most / far;
          s.z *= most / far;
        }
        const spot = (s.x - restX) * dirX + s.z * dirZ, flatFrom = Math.min(0.25, s.strike * 0.7), flatTo = Math.min(0.2, leaving * 0.55);
        s.pitch = spot > flatFrom ? -s.heel * go * clamp((spot - flatFrom) / Math.max(0.02, s.strike - flatFrom))
          : spot < -flatTo ? toe * clamp(dirZ) * Math.min(1.25, (-spot - flatTo) / Math.max(0.05, leaving - flatTo)) ** 1.25 : 0;
        const { ahead, up } = roll(s.pitch);
        s.ax = s.x + Math.sin(s.yaw) * ahead;
        s.az = s.z + Math.cos(s.yaw) * ahead;
        s.up = up;
      } else if (!free) {
        const u = s.u, v = 1 - u, end = roll(-heel), reach = landing * go + end.ahead, blend = u * u * (3 - 2 * u);
        // Both ends of the swing keep some of the ground's speed, so the foot neither snaps off nor stabs down
        const drag = -stride * (1 - duty) * mix(0.42, 0.34, run) * go * (u * v * v - u * u * v);
        s.ax = mix(s.fromX, restX + dirX * reach, blend) + dirX * drag;
        s.az = mix(s.fromZ, dirZ * reach, blend) + dirZ * drag;
        const arc = Math.sin(Math.PI * u ** 0.78);
        s.up = mix(s.fromUp, end.up, u) + mix(0.03, gait.effort * mix(0.05, 0.3 / Math.max(arc, 0.01), run), go) * arc * arc;
        s.pitch = mix(s.fromPitch, -heel, smooth(u * 1.12)) + run * 0.55 * Math.sin(Math.PI * u) * v;
        s.yaw = mix(s.fromYaw, homeYaw(i) + clamp(turnRate * 0.1, -0.35, 0.35) * v, blend);
      }
      if (motion) {
        const height = free ? 0 : clamp(motion.ground(s.ax, s.az), 0, 0.4);
        s.bump += (height - s.bump) * (1 - Math.exp(-24 * dt));
      }
    }

    // Swing of the arms and turn of the hips follow the feet; the body leans over the foot that carries it
    const quick = 1 - Math.exp(-16 * dt), [right, left] = steps;
    lead += (clamp((right.az - left.az) / Math.max(0.35, travel * 0.92), -1.15, 1.15) * go - lead) * quick;
    const load = Number(left.planted) - Number(right.planted);
    sway += (load * mix(0.02, 0.012, run) * (going || load ? 1 : 0) + rest * 0.014 * Math.sin(time * 0.5) - sway) * (1 - Math.exp(-(going ? 11 : 5) * dt));
    // Highest over a walking leg that is nearly straight, but lowest over a running one
    const wave = (cycle - duty / 2) * 2 * tau;
    const walkBob = (0.044 + 0.025 * Math.cos(cycle * 2 * tau)) * clamp(travel / 0.85, 0.4, 1), runBob = 0.076 + 0.042 * Math.cos(wave);
    sink += (weight * mix(walkBob, runBob, run) + rest * 0.009 - sink) * (1 - Math.exp(-30 * dt));
    const crouch = 0.24 * smooth(stage - 1.7) * (1 - smooth((stage - 2.6) * 2.5));
    const drop = squat + 0.001 + sink + hold * crouch;
    const twist = 0.1 * lead * weight, list = sway * 0.5 * weight;

    for (let i = 0; i < 2; i++) {
      const s = steps[i], out = i ? 1 : -1;
      let x = s.ax, z = s.az, up = s.up, pitch = s.pitch, yaw = s.yaw;
      if (motion) {
        // Knees come up on the way up, and the feet reach for the ground on the way down. A runner leaps with legs apart.
        const tuck = clamp(0.55 + motion.rise * 0.12);
        x += (homeX(i) - x) * air;
        z += ((i ? 0.2 + 0.26 * run : -0.16 - 0.28 * run) - z) * air;
        up += ((i ? 0.12 : 0.05) + tuck * (i ? 0.2 : 0.14 + 0.1 * run) - up) * air + s.bump;
        pitch += ((i ? 0.1 : 0.6) - pitch) * air;
        yaw += (homeYaw(i) - yaw) * air;
        if (hold > 0.001) {
          // Shoes against the wall, then the left foot goes up onto the edge and the right one follows
          const climbed = smooth(i ? (stage - 1.45) / 0.65 : (stage - 2.15) / 0.65), hang = i ? 0.16 : 0.06;
          const ahead = mix(Math.min(0.26, climb!.gap - 0.16), climb!.gap + 0.1, climbed);
          const top = Math.max(0, climb!.up), over = climbed * (1 - climbed) * 0.5;
          x += (homeX(i) - x) * hold;
          z += (clamp(mix(ahead, 0, smooth((stage - 2.45) / 0.5)), -0.3, 0.5) - z) * hold;
          up += (Math.min(0.62, mix(hang + 0.1 * smooth(stage - 0.6), top, climbed) + over) - up) * hold;
          pitch += (mix(0.35, 0, climbed) - pitch) * hold;
          yaw += (homeYaw(i) - yaw) * hold;
        }
      }
      if (free) {
        s.ax = x;
        s.az = z;
        s.up = up;
        s.pitch = pitch;
        s.yaw = yaw;
      }
      const hip = legs[i].position.set(out * hipWidth * Math.cos(twist) + sway, hipHeight - drop + out * list, -out * hipWidth * Math.sin(twist));
      // Never through the ground, toe or heel first
      up = Math.max(up, roll(pitch).up);
      // A leg that is too short lifts its heel, over the toe
      const room = (LEG - 0.001) ** 2 - (x - hip.x) ** 2 - (z - hip.z) ** 2;
      up = Math.max(up, hip.y - (hipHeight - LEG) - Math.sqrt(Math.max(0.04, room)));
      reachFoot(rig, i, ankle.set(x, hipHeight - LEG + up, z), yaw, pitch);

      // Each arm swings with the opposite leg from a loose shoulder, bent at the elbow in a run
      const back = out * -lead, effort = weight * gait.effort;
      const arm = arms[i].rotation, bend = elbows[i].rotation;
      arm.x = effort * (back * mix(back > 0 ? 0.3 : 0.38, 0.72, run) + run * 0.16) + rest * (i ? 0.05 : -0.04);
      arm.y = -out * weight * run * 0.42;
      arm.z = out * (0.1 + breath * 0.008 + weight * mix(0.015, 0.1, run)) - sway * 0.8;
      bend.set(-0.16 - effort * mix(0.12 - back * 0.13, 1.38 - back * 0.2, run) - rest * (i ? 0.1 : 0.2), 0, 0);
      // Arms spread for balance in the air
      arm.x += ((i ? 0.45 : -0.75 - run * 0.3) - arm.x) * air;
      arm.y *= 1 - air;
      arm.z += (out * 0.62 - arm.z) * air;
      bend.x += (-0.75 - bend.x) * air;
    }
    const haul = hold * smooth(stage - 0.8) * (1 - smooth((stage - 2.35) * 1.8));
    torso.rotation.x = weight * (0.03 + run * 0.16) + breath * 0.004 + push + squat * 1.5 + air * 0.1 + haul * 0.62;
    torso.rotation.y = -lead * weight * mix(0.075, 0.17, run) * gait.effort + lean * 0.12 - rest * 0.05;
    torso.rotation.z = sway * mix(0.9, 1.3, weight) - lean * mix(0.1, 0.26, run) + rest * 0.012;
    torso.position.set(0, -hipHeight, 0).applyQuaternion(torso.quaternion);
    torso.position.x += sway;
    torso.position.y += hipHeight - drop;
    head.rotation.x = -torso.rotation.x * 0.7 - hold * 0.45 * (1 - smooth(stage - 0.9));
    head.rotation.y = -torso.rotation.y + lean * 0.25 + rest * Math.sin(time * 0.45) * 0.08;
    head.rotation.z = -torso.rotation.z * 0.75;
    if (hold > 0.001) for (let i = 0; i < 2; i++) {
      // Palms on the edge until the body is over it
      const out = i ? 1 : -1, share = hold * (1 - smooth((stage - 2.3) * 2.2));
      reachHand(rig, i, hand.set(out * 0.23, climb!.up + 0.03, climb!.gap + 0.08), elbow.set(out * 0.7, -0.3, -0.6), share);
    }
  };
}
