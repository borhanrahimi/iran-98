import * as T from "three";
import { SUN } from "./environment/sky";

/** Warm sun over bright, near-neutral fill, so shaded walls and paving keep their own colour. `daylight.ts` changes both through the day. */
export function addLighting(scene: T.Scene) {
  const fill = new T.HemisphereLight(0xd8e4ff, 0xffdcb8, 1.12);
  scene.add(fill);
  const sun = new T.DirectionalLight(0xffeace, 4.75);
  scene.environmentIntensity = 0.32;
  sun.castShadow = true;
  let share = 1;
  /** Changes how far shadows reach. A pixel of the shadow map always covers the same patch of ground, so a shorter reach is cheaper and as sharp. */
  function extend(to: number) {
    if (to === share && sun.shadow.map) return;
    share = to;
    sun.shadow.mapSize.setScalar(2048 * share);
    Object.assign(sun.shadow.camera, { left: -30 * share, right: 30 * share, top: 27 * share, bottom: -27 * share, near: 15, far: 110 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }
  extend(1);
  sun.shadow.normalBias = 0.035;
  sun.shadow.bias = -0.00032;
  sun.shadow.radius = 1.5;
  scene.add(sun, sun.target);

  const toward = new T.Vector3(), right = new T.Vector3(), up = new T.Vector3(), above = new T.Vector3(0, 1, 0);
  const step = 128 * 60 / 2048, centre = new T.Vector3();
  /** Turns the light to come from `direction`, a unit vector. Steps of 0.06 degrees are too small to see and let shadows be reused. */
  function aim(direction: T.Vector3) {
    if (direction.distanceToSquared(toward) < 1e-6) return;
    toward.copy(direction);
    right.crossVectors(above, toward).normalize();
    up.crossVectors(toward, right);
  }
  /**
   * Shadows cover the area around the visitor. It moves in steps of 128 whole texels, so their edges do not crawl
   * and the shadows of the city can be kept in between. See `shadows.ts`.
   * The height only counts in large steps, so a jump does not redraw them.
   * `yaw` is the camera direction: most of the shadow area lies in view.
   */
  function follow({ x, y, z }: T.Vector3, yaw = 0) {
    centre.set(x - Math.sin(yaw) * 15 * share, Math.round(y / 6) * 6, z - Math.cos(yaw) * 15 * share);
    const a = Math.round(centre.dot(right) / step) * step, b = Math.round(centre.dot(up) / step) * step;
    sun.target.position.copy(right).multiplyScalar(a).addScaledVector(up, b).addScaledVector(toward, Math.round(centre.dot(toward) / step) * step);
    sun.position.copy(toward).multiplyScalar(60).add(sun.target.position);
  }
  aim(SUN);
  follow(centre);
  return { sun, fill, aim, follow, extend };
}

export type Lighting = ReturnType<typeof addLighting>;
