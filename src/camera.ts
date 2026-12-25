import { PerspectiveCamera, type Vector3 } from "three";
import { DETAIL_LAYER } from "./environment/kit";

export function createThirdPersonCamera() {
  const camera = new PerspectiveCamera(55, 1, 0.1, 420);
  camera.layers.enable(DETAIL_LAYER);
  function follow(pos: Vector3) {
    camera.position.set(pos.x, 3.2, pos.z + 5.1);
    camera.lookAt(pos.x, 1.38, pos.z - 2);
  }
  return { camera, follow };
}
