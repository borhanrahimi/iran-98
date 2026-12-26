/** Gear changes: top speed of each gear in m/s. */
export const GEARS = [4.2, 7.6, 11, 16];

/** Changes gear with the speed of the car. `change` is the time left with the clutch down, in seconds. */
export function createGearbox() {
  let gear = 0, change = 0;
  return {
    get gear() { return gear; },
    get change() { return change; },
    update(dt: number, speed: number) {
      if (gear < GEARS.length - 1 && speed > GEARS[gear] * 0.94) { gear++; change = 0.28; }
      else if (gear && speed < GEARS[gear - 1] * 0.62) { gear--; change = 0.16; }
      change = Math.max(0, change - dt);
    },
    reset() { gear = change = 0; },
  };
}
/** Pull of the engine against its pull in first gear, by speed. Each gear is strongest in its middle. */
export function pullOf(gear: number, speed: number) {
  const revs = Math.min(1.1, speed / GEARS[gear]);
  return (0.86 + 0.5 * revs - 0.42 * revs * revs) / (GEARS[gear] / GEARS[0]) ** 0.42;
}
