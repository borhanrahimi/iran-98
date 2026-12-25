import type { Rig } from "./character";

/** Full-body gait driven by ground distance, easing into a breathing idle pose. */
export function createWalkAnimation({ torso, head, legs, knees, arms, elbows }: Rig) {
  let stride = 0, weight = 0, run = 0, time = 0;
  return (distance: number, dt: number) => {
    stride += distance * 3;
    time += dt;
    const ease = 1 - Math.exp(-11 * dt);
    const speed = dt ? distance / dt : 0;
    weight += (Math.min(1, speed / 2) - weight) * ease;
    run += (Math.min(1, Math.max(0, speed - 3.5) / 2.8) - run) * ease;

    const breath = Math.sin(time * 1.7);
    for (const i of [0, 1]) {
      const phase = stride + i * Math.PI, side = i ? 1 : -1;
      const swing = Math.sin(phase) * weight, lift = Math.max(0, Math.cos(phase)) * weight;
      // Positive hip rotation carries the leg back; the knee folds while it comes forward
      legs[i].rotation.x = swing * (0.5 + run * 0.25) - lift * run * 0.2;
      knees[i].rotation.x = 0.04 + Math.max(0, -Math.cos(phase + 0.35)) * weight * (0.75 + run * 0.65);
      arms[i].rotation.x = -swing * (0.42 + run * 0.35);
      arms[i].rotation.z = side * (0.1 + breath * 0.008);
      elbows[i].rotation.x = -0.16 - weight * (0.2 + run * 1.0);
    }
    torso.position.y = weight * Math.abs(Math.cos(stride)) * (0.022 + run * 0.02) - weight * 0.022 + breath * 0.002;
    torso.rotation.x = weight * (0.035 + run * 0.09);
    torso.rotation.y = Math.sin(stride) * weight * 0.07;
    head.rotation.x = -torso.rotation.x * 0.7;
    head.rotation.y = -torso.rotation.y + (1 - weight) * Math.sin(time * 0.45) * 0.08;
  };
}
