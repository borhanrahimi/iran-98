import { Vector3 } from "three";
import type { Rig } from "./character";
import { reachHand } from "./reach";

const thigh = 0.43, shin = 0.38, hipHeight = 0.9;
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

/**
 * Solves both legs against the ground the body really covers. A planted foot stays where it was put down:
 * the heel lands, the sole lies flat, and the heel peels off over the toe before the leg swings through.
 */
export function createWalkAnimation(rig: Rig, gait = BRISK, motion?: Motion) {
  const { torso, head, legs, knees, feet, arms, elbows } = rig;
  let cycle = 0, weight = 0, run = 0, time = 0, lean = 0, pace = 0;
  const forward = [0, 0], lift = [0, 0], pitch = [0, 0], bump = [0, 0];
  /** Share of the jumping pose, bend of the knees after landing, lean into a change of speed, and share of the climbing pose. */
  let air = 0, squat = 0, push = 0, hold = 0;
  const hand = new Vector3(), elbow = new Vector3();
  return (distance: number, dt: number, reset = false, turnRate = 0) => {
    if (reset) cycle = weight = run = time = lean = pace = air = squat = push = hold = bump[0] = bump[1] = 0;
    time += dt;
    const ease = 1 - Math.exp(-12 * dt);
    const speed = dt ? distance / dt : 0, climb = motion?.climb;
    if (motion) {
      air += (Number(motion.airborne) - air) * (1 - Math.exp(-(motion.airborne ? 16 : 22) * dt));
      squat = Math.max(squat * Math.exp(-7 * dt), Math.min(0.34, motion.impact * 0.031));
      push += (clamp(motion.surge * 0.022, -0.24, 0.17) - push) * (1 - Math.exp(-9 * dt));
      hold += (Number(climb!.on) - hold) * (1 - Math.exp(-(climb!.on ? 20 : 14) * dt));
      if (climb!.on) air *= Math.exp(-14 * dt);
    }
    weight += ((motion?.airborne || climb?.on ? 0 : Math.min(1, speed / gait.full)) - weight) * ease;
    pace += (speed - pace) * ease;
    run += (clamp((speed - TROT) / (SPRINT - TROT)) - run) * ease;
    lean += (clamp(turnRate / 5, -1, 1) * weight - lean) * ease;

    // Longer steps with speed; a run leaves the ground between them
    const stride = mix(0.75 + 0.4 * Math.min(pace, 3.2), 3.6, run);
    const duty = mix(0.66 - 0.05 * Math.min(pace, 2.6), 0.215, run), travel = stride * duty;
    const landing = travel / 2 - 0.07 * Math.min(1, pace / 2.4) * (1 - run), leaving = travel - landing;
    const heel = mix(0.34, 0.1, run) * mix(gait.effort, 1, 0.5), toe = mix(0.86, 1, run) * mix(gait.effort, 1, 0.5);
    const flatFrom = Math.min(0.25, landing * 0.7), flatTo = Math.min(0.2, leaving * 0.55);
    cycle = (cycle + distance / stride) % 1;
    const breath = Math.sin(time * 1.7), swing = Math.cos(cycle * tau), rest = 1 - weight;

    // The hips are highest over a walking leg, but lowest over a running one
    const walkBob = (0.052 + 0.024 * Math.cos(cycle * 2 * tau)) * clamp(travel / 0.9, 0.5, 1);
    const runBob = 0.088 + 0.044 * Math.cos((cycle - duty / 2) * 2 * tau);
    const stage = climb?.stage ?? 0;
    const crouch = 0.24 * smooth(stage - 1.7) * (1 - smooth((stage - 2.6) * 2.5));
    const drop = squat + 0.001 + rest * 0.009 + weight * mix(walkBob, runBob, run) + hold * crouch;
    for (let i = 0; i < 2; i++) {
      const phase = (cycle + i * 0.5) % 1;
      if (phase < duty) {
        const spot = landing - stride * phase;
        pitch[i] = spot > flatFrom ? -heel * (spot - flatFrom) / (landing - flatFrom) : spot < -flatTo ? toe * ((-spot - flatTo) / (leaving - flatTo)) ** 1.25 : 0;
        const { ahead, up } = roll(pitch[i]);
        forward[i] = spot + ahead;
        lift[i] = up;
      } else {
        const u = (phase - duty) / (1 - duty), v = 1 - u;
        const start = roll(toe), startAhead = start.ahead - leaving, startUp = start.up, end = roll(-heel);
        // Both ends of the swing keep some of the ground's speed, so the foot neither snaps off nor stabs down
        const drag = -stride * (1 - duty) * mix(0.42, 0.34, run);
        forward[i] = startAhead * v * v * (1 + 2 * u) + drag * u * v * v + (landing + end.ahead) * u * u * (3 - 2 * u) - drag * u * u * v;
        const arc = Math.sin(Math.PI * u ** 0.78);
        lift[i] = mix(startUp, end.up, u) + gait.effort * mix(0.05 * arc * arc, 0.33 * arc, run);
        pitch[i] = mix(toe, -heel, smooth(u * 1.12)) + run * 0.55 * Math.sin(Math.PI * u) * v;
      }
      forward[i] *= weight;
      lift[i] *= weight;
      pitch[i] *= weight;
      if (motion) {
        const height = motion.airborne || climb!.on ? 0 : clamp(motion.ground(i ? 0.088 : -0.088, forward[i]), 0, 0.4);
        bump[i] += (height - bump[i]) * (1 - Math.exp(-24 * dt));
        // Knees come up on the way up, and the feet reach for the ground on the way down. A runner leaps with legs apart.
        const tuck = clamp(0.55 + motion.rise * 0.12);
        forward[i] += ((i ? 0.2 + 0.26 * run : -0.16 - 0.28 * run) - forward[i]) * air;
        lift[i] += ((i ? 0.12 : 0.05) + tuck * (i ? 0.2 : 0.14 + 0.1 * run) - lift[i]) * air + bump[i];
        pitch[i] += ((i ? 0.1 : 0.6) - pitch[i]) * air;
        if (hold > 0.001) {
          // Shoes against the wall, then the left foot goes up onto the edge and the right one follows
          const step = smooth(i ? (stage - 1.45) / 0.65 : (stage - 2.15) / 0.65), hang = i ? 0.16 : 0.06;
          const ahead = mix(Math.min(0.26, climb!.gap - 0.16), climb!.gap + 0.1, step);
          const top = Math.max(0, climb!.up);
          const over = step * (1 - step) * 0.5;
          forward[i] += (clamp(mix(ahead, 0, smooth((stage - 2.45) / 0.5)), -0.3, 0.5) - forward[i]) * hold;
          lift[i] += (Math.min(0.62, mix(hang + 0.1 * smooth(stage - 0.6), top, step) + over) - lift[i]) * hold;
          pitch[i] += (mix(0.35, 0, step) - pitch[i]) * hold;
        }
      }
      // Never through the ground, toe or heel first
      lift[i] = Math.max(lift[i], roll(pitch[i]).up);
      const reach = Math.sqrt((thigh + shin - 0.001) ** 2 - forward[i] ** 2);
      lift[i] = Math.max(lift[i], thigh + shin - drop - reach);
    }

    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      const down = thigh + shin - drop - lift[i];
      const knee = Math.acos(clamp((down * down + forward[i] ** 2 - thigh ** 2 - shin ** 2) / (2 * thigh * shin), -1, 1));
      legs[i].position.y = hipHeight - drop;
      legs[i].rotation.x = -Math.atan2(forward[i], down)
        - Math.atan2(shin * Math.sin(knee), thigh + shin * Math.cos(knee));
      knees[i].rotation.x = knee;
      // Standing: soft knees, feet a little apart and turned out. A runner's feet land nearer the middle.
      const spread = side * (rest * 0.035 - weight * run * 0.03);
      legs[i].rotation.z = spread;
      feet[i].rotation.set(pitch[i] - legs[i].rotation.x - knee, side * rest * 0.16, -spread);
      // Each arm swings with the opposite leg, bent at the elbow in a run
      const back = side * -swing;
      const arm = arms[i].rotation, bend = elbows[i].rotation;
      arm.x = weight * gait.effort * (back * mix(0.4, 0.72, run) + run * 0.16) + rest * (i ? 0.05 : -0.06);
      arm.y = -side * weight * run * 0.42;
      arm.z = side * (0.12 + breath * 0.008 + weight * mix(0.02, 0.1, run));
      bend.set(-0.16 - weight * gait.effort * mix(0.16 - back * 0.14, 1.38 - back * 0.2, run) - rest * (i ? 0.1 : 0.24), 0, 0);
      // Arms spread for balance in the air
      arm.x += ((i ? 0.45 : -0.75 - run * 0.3) - arm.x) * air;
      arm.y *= 1 - air;
      arm.z += (side * 0.62 - arm.z) * air;
      bend.x += (-0.75 - bend.x) * air;
    }
    const haul = hold * smooth(stage - 0.8) * (1 - smooth((stage - 2.35) * 1.8));
    torso.rotation.x = weight * (0.045 + run * 0.15) + breath * 0.004 + push + squat * 1.5 + air * 0.1 + haul * 0.62;
    torso.rotation.y = -swing * weight * mix(0.09, 0.17, run) * gait.effort + lean * 0.12 - rest * 0.05;
    torso.rotation.z = Math.sin(cycle * tau) * weight * mix(0.03, 0.02, run) - lean * mix(0.1, 0.26, run) + rest * (0.022 + 0.008 * Math.sin(time * 0.6));
    torso.position.set(0, -hipHeight, 0).applyQuaternion(torso.quaternion);
    torso.position.y += hipHeight - drop;
    head.rotation.x = -torso.rotation.x * 0.7 - hold * 0.45 * (1 - smooth(stage - 0.9));
    head.rotation.y = -torso.rotation.y + lean * 0.25 + rest * Math.sin(time * 0.45) * 0.08;
    head.rotation.z = -torso.rotation.z * 0.75;
    if (hold > 0.001) for (let i = 0; i < 2; i++) {
      // Palms on the edge until the body is over it
      const side = i ? 1 : -1, share = hold * (1 - smooth((stage - 2.3) * 2.2));
      reachHand(rig, i, hand.set(side * 0.23, climb!.up + 0.03, climb!.gap + 0.08), elbow.set(side * 0.7, -0.3, -0.6), share);
    }
  };
}
