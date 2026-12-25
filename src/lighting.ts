import * as T from "three";
import { SUN } from "./environment/sky";

/** Warm afternoon sun over bright, near-neutral fill, so shaded walls and paving keep their own colour. */
export function addLighting(scene: T.Scene) {
  scene.add(new T.HemisphereLight(0xe4ebff, 0xffe8d2, 1.36));
  const sun = new T.DirectionalLight(0xfff3e2, 4.15);
  sun.target.position.set(0, 0, -5);
  sun.position.copy(SUN).multiplyScalar(60).add(sun.target.position);
  scene.environmentIntensity = 0.36;
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 27, bottom: -27, near: 15, far: 110 });
  sun.shadow.normalBias = 0.035;
  sun.shadow.bias = -0.00032;
  sun.shadow.radius = 1.5;
  scene.add(sun, sun.target);
}
