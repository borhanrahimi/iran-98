import * as T from "three";
import { SUN } from "./environment/sky";

/** Warm afternoon sun over bright, near-neutral fill, so shaded walls and paving keep their own colour. */
export function addLighting(scene: T.Scene) {
  scene.add(new T.HemisphereLight(0xf4f1f4, 0xffe2c2, 1.75));
  const sun = new T.DirectionalLight(0xffedcf, 3.5);
  sun.target.position.set(0, 0, -5);
  sun.position.copy(SUN).multiplyScalar(60).add(sun.target.position);
  scene.environmentIntensity = 0.36;
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 27, bottom: -27, near: 15, far: 110 });
  sun.shadow.normalBias = 0.035;
  sun.shadow.bias = -0.00032;
  sun.shadow.radius = 2.4;
  scene.add(sun, sun.target);
}
