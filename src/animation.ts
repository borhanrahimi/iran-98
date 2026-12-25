import type { Rig } from "./character";

const thigh = 0.43, shin = 0.38, hipHeight = 0.9;
const tau = 2 * Math.PI;

/** `full` is the speed of a complete stride, `contact` half the ground covered per step, `effort` scales lift and arm swing. */
export interface Gait { full: number; stride: number; contact: number; effort: number }
const BRISK: Gait = { full: 1.6, stride: 2.04, contact: 0.28, effort: 1 };
/** Unhurried steps for people out for a walk, at about 1 to 1.5 m/s. */
export const STROLL: Gait = { full: 0.7, stride: 1.36, contact: 0.33, effort: 0.6 };

/** Solve the two leg segments against a distance-driven ankle path on level ground. */
export function createWalkAnimation({ torso, head, legs, knees, feet, arms, elbows }: Rig, gait = BRISK) {
  let cycle = 0, weight = 0, run = 0, time = 0, lean = 0;
  const forward = [0, 0], lift = [0, 0], pitch = [0, 0];
  return (distance: number, dt: number, reset = false, turnRate = 0) => {
    if (reset) cycle = weight = run = time = lean = 0;
    time += dt;
    const ease = 1 - Math.exp(-12 * dt);
    const speed = dt ? distance / dt : 0;
    weight += (Math.min(1, speed / gait.full) - weight) * ease;
    run += (Math.min(1, Math.max(0, speed - 3.5) / 2.8) - run) * ease;
    lean += (Math.max(-1, Math.min(1, turnRate / 5)) * weight - lean) * ease;

    const stride = gait.stride + 1.16 * run;
    cycle = (cycle + distance / stride) % 1;
    const angle = cycle * tau;
    const breath = Math.sin(time * 1.7);
    // One smooth compression per step. Let the airborne foot absorb any
    // remaining reach limit instead of pulling the pelvis down twice.
    const rest = 1 - weight;
    const drop = 0.001 + rest * 0.009 + weight * (0.018 + 0.025 * run + 0.052 * Math.sin(angle) ** 2);
    for (let i = 0; i < 2; i++) {
      // During stance subtract exactly the ground distance traveled. The cubic
      // return matches that velocity at both ends of the swing.
      const phase = (cycle + i * 0.5 + 0.5) % 1 - 0.5;
      const contact = (gait.contact - run * 0.015) / stride;
      const t = Math.max(0, (Math.abs(phase) - contact) / (1 - 2 * contact));
      const arc = Math.sin(Math.PI * t) ** 2;
      forward[i] = weight * stride * (Math.sign(phase) * t * t * (3 - 2 * t) - phase);
      lift[i] = weight * gait.effort * arc * (0.18 + run * 0.23) * (1 + Math.sin(phase * tau) * 0.22);
      pitch[i] = weight * gait.effort * arc * (0.35 + run * 0.59);
      const reach = Math.sqrt((thigh + shin - 0.001) ** 2 - forward[i] ** 2);
      lift[i] = Math.max(lift[i], thigh + shin - drop - reach);
    }

    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      const down = thigh + shin - drop - lift[i];
      const knee = Math.acos(Math.max(-1, Math.min(1,
        (down * down + forward[i] ** 2 - thigh ** 2 - shin ** 2) / (2 * thigh * shin))));
      legs[i].position.y = hipHeight - drop;
      legs[i].rotation.x = -Math.atan2(forward[i], down)
        - Math.atan2(shin * Math.sin(knee), thigh + shin * Math.cos(knee));
      knees[i].rotation.x = knee;
      // Standing: soft knees, feet a little apart and turned out
      legs[i].rotation.z = side * rest * 0.035;
      feet[i].rotation.set(pitch[i] - legs[i].rotation.x - knee, side * rest * 0.16, -side * rest * 0.035);
      arms[i].rotation.x = side * Math.sin(angle) * weight * gait.effort * (0.43 + run * 0.36) + rest * (i ? 0.05 : -0.06);
      arms[i].rotation.z = side * (0.13 + breath * 0.008 + weight * 0.035);
      elbows[i].rotation.x = -0.16 - weight * gait.effort * (0.2 + run * 0.92) - rest * (i ? 0.1 : 0.24);
    }
    torso.rotation.x = weight * (0.04 + run * 0.12) + breath * 0.003;
    torso.rotation.y = Math.sin(angle) * weight * 0.11 + lean * 0.12 - rest * 0.05;
    torso.rotation.z = Math.cos(angle) * weight * 0.025 - lean * 0.12 + rest * (0.022 + 0.008 * Math.sin(time * 0.6));
    torso.position.set(0, -hipHeight, 0).applyQuaternion(torso.quaternion);
    torso.position.y += hipHeight - drop;
    head.rotation.x = -torso.rotation.x * 0.7;
    head.rotation.y = -torso.rotation.y + lean * 0.25 + (1 - weight) * Math.sin(time * 0.45) * 0.08;
    head.rotation.z = -torso.rotation.z * 0.75;
  };
}
