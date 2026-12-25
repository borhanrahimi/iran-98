import * as T from "three";
import { SUN } from "./environment/sky";

/** Warm sun over bright, near-neutral fill, so shaded walls and paving keep their own colour. `daylight.ts` changes both through the day. */
export function addLighting(scene: T.Scene) {
  const fill = new T.HemisphereLight(0xe4ebff, 0xffe8d2, 1.36);
  scene.add(fill);
  const sun = new T.DirectionalLight(0xfff3e2, 4.15);
  scene.environmentIntensity = 0.36;
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 27, bottom: -27, near: 15, far: 110 });
  sun.shadow.normalBias = 0.035;
  sun.shadow.bias = -0.00032;
  sun.shadow.radius = 1.5;
  scene.add(sun, sun.target);

  const toward = new T.Vector3(), right = new T.Vector3(), up = new T.Vector3(), above = new T.Vector3(0, 1, 0);
  const step = 64 * 60 / 2048, centre = new T.Vector3();
  /** Turns the light to come from `direction`, a unit vector. Steps of 0.06 degrees are too small to see and let shadows be reused. */
  function aim(direction: T.Vector3) {
    if (direction.distanceToSquared(toward) < 1e-6) return;
    toward.copy(direction);
    right.crossVectors(above, toward).normalize();
    up.crossVectors(toward, right);
  }
  /**
   * Shadows cover the area around the visitor. It moves in steps of 64 whole texels, so their edges do not crawl
   * and the shadows of the city can be kept in between. See `shadows.ts`.
   * `yaw` is the camera direction: most of the shadow area lies in view.
   */
  function follow({ x, z }: T.Vector3, yaw = 0) {
    centre.set(x - Math.sin(yaw) * 15, 0, z - Math.cos(yaw) * 15);
    const a = Math.round(centre.dot(right) / step) * step, b = Math.round(centre.dot(up) / step) * step;
    sun.target.position.copy(right).multiplyScalar(a).addScaledVector(up, b).addScaledVector(toward, Math.round(centre.dot(toward) / step) * step);
    sun.position.copy(toward).multiplyScalar(60).add(sun.target.position);
  }
  aim(SUN);
  follow(centre);
  return { sun, fill, aim, follow };
}

export type Lighting = ReturnType<typeof addLighting>;
