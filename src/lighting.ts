import * as T from "three";
import { SUN } from "./environment/sky";

/** Low, warm afternoon sun with soft shadows. The sky's environment map supplies most fill light. */
export function addLighting(scene: T.Scene) {
  scene.add(new T.HemisphereLight(0xcfe0f2, 0xc9a37a, 0.55));
  const sun = new T.DirectionalLight(0xffd9a3, 3.3);
  sun.target.position.set(0, 0, -5);
  sun.position.copy(SUN).multiplyScalar(60).add(sun.target.position);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -27, right: 27, top: 24, bottom: -24, near: 15, far: 110 });
  sun.shadow.normalBias = 0.04;
  sun.shadow.bias = -0.0004;
  sun.shadow.radius = 2.6;
  scene.add(sun, sun.target);
}
