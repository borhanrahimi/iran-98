import * as T from "three";
import type { Form, Parts, Style } from "./coachwork";

/**
 * The drawing style every car follows, after the two pictures in docs/references. See docs/CARS.md before adding a car.
 * Calm shapes and few colours: pale paint, dark slate glass in broad black frames, matte rubber, plain grey wheel covers.
 * scripts/author-206.py repeats these colours for the 206, which is made in Blender.
 */
export const LOOK = {
  white: 0xefe8e6, frame: 0x2c2e35, rubber: 0x34343a, cover: 0x97939a, glass: 0x46597a,
  red: 0xc4221f, deepRed: 0xa81c20, amber: 0xf5851f, mirror: 0x4c5563, ink: "#46454b", paleInk: "#d9dade",
} as const;
export const RUBBER: Style = { gloss: 0.75 };

const pane = (opacity: number) => new T.MeshStandardMaterial({ color: LOOK.glass, roughness: 0.16, transparent: true, opacity, depthWrite: false, side: T.DoubleSide, envMapIntensity: 0.9 });
/** Glass of parked cars. It clears by itself when somebody drives, see `driver.ts`. */
export const tinted = pane(0.82);
/** Clearer glass for traffic, so the people inside can be seen. */
export const windows = pane(0.46);

/** Broad black frames round the rear window and the side windows. `house` is the cabin, from `sill` to `eave`. */
export function frameWindows(k: Parts, house: Form, sill: number, eave: number, from: (y: number) => number, to: (y: number) => number) {
  const lift = 0.011, mid = (sill + eave) / 2;
  for (const s of [1, -1]) {
    k.cap(house, -1, [sill, mid, eave], LOOK.frame, RUBBER, { from: s * 0.8, to: s * 0.88, steps: 2, lift });
    // Upright edges beside the pillars, then the edge under the roof
    const strip = (rows: [z: number, y: number][][]) => k.sheet(rows.map((row) => row.map(([z, y]) => [s * (house.x(z, y) + lift), y, z])), new T.Vector3(s, 0, 0), LOOK.frame, RUBBER);
    const ys = [sill, mid, eave];
    strip([0, 0.035].map((w) => ys.map((y) => [from(y) + w, y])));
    strip([-0.035, 0].map((w) => ys.map((y) => [to(y) + w, y])));
    strip([eave - 0.03, eave].map((y) => [0, 0.5, 1].map((t) => [T.MathUtils.lerp(from(y), to(y), t), y])));
  }
  for (const [a, b] of [[sill, sill + 0.045], [eave - 0.03, eave + 0.004]]) k.cap(house, -1, [a, b], LOOK.frame, RUBBER, { from: -0.88, to: 0.88, lift });
}

/** Square dark mirror on a short arm. `x` is where the glass of the door begins. */
export function mirror(k: Parts, s: number, x: number, y: number, z: number) {
  k.box(0.1, 0.03, 0.04, s * (x + 0.04), y - 0.03, z + 0.01, LOOK.frame, RUBBER).box(0.17, 0.125, 0.09, s * (x + 0.145), y + 0.015, z, LOOK.frame, RUBBER);
  k.box(0.14, 0.095, 0.004, s * (x + 0.145), y + 0.015, z - 0.046, LOOK.mirror, { gloss: 0.3 });
}
