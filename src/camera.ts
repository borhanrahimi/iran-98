import { MathUtils, PerspectiveCamera, Raycaster, Vector3, type Mesh, type Scene } from "three";
import { BEHIND, DETAIL_LAYER } from "./environment/kit";

const defaultDistance = 3.22;
const defaultPitch = 0.013;

// Collect static scenery before the player, guide and marker are added.
export function createThirdPersonCamera(scene: Scene) {
  const camera = new PerspectiveCamera(55, 1, 0.05, 420);
  camera.layers.enable(DETAIL_LAYER);
  const obstacles: Mesh[] = [];
  scene.updateMatrixWorld(true);
  scene.traverseVisible(object => {
    const mesh = object as Mesh;
    if (mesh.isMesh && mesh.layers.isEnabled(0) && mesh.renderOrder <= BEHIND.ground) {
      obstacles.push(mesh);
    }
  });

  const focus = new Vector3(), pivot = new Vector3(), back = new Vector3(), origin = new Vector3();
  const ray = new Raycaster();
  const previous = new Vector3();
  let strideRoom = 0;
  let yaw = 0, targetYaw = 0, pitch = defaultPitch, targetPitch = defaultPitch;
  let distance = defaultDistance, zoom = defaultDistance;

  function reset(pos: Vector3) {
    focus.copy(pos);
    previous.copy(pos);
    strideRoom = 0;
    yaw = targetYaw = 0;
    pitch = targetPitch = defaultPitch;
    distance = zoom = defaultDistance;
  }

  function rotate(dx: number, dy: number) {
    targetYaw -= dx * 0.0025;
    targetPitch = MathUtils.clamp(targetPitch + dy * 0.0025, -0.35, 1.05);
  }

  function update(dt: number) {
    yaw = MathUtils.damp(yaw, targetYaw, 23, dt);
    pitch = MathUtils.damp(pitch, targetPitch, 23, dt);
    return yaw;
  }

  function follow(pos: Vector3, dt: number) {
    // Leave room for the trailing shoe when the stride extends toward the camera.
    const speed = dt > 0 ? previous.distanceTo(pos) / dt : 0;
    previous.copy(pos);
    strideRoom = MathUtils.damp(strideRoom, Math.min(0.38, speed * 0.09), 14, dt);
    focus.lerp(pos, 1 - Math.exp(-32 * dt));
    // Keep the guide visible over the player's right shoulder.
    pivot.set(0.02 * Math.cos(yaw), 1.54, -0.02 * Math.sin(yaw)).add(focus);
    camera.rotation.set(-pitch, yaw, 0, "YXZ");
    back.set(0, 0, 1).applyQuaternion(camera.quaternion);
    // Probe the center and near-plane corners. Retract immediately, ease back out.
    let limit = MathUtils.damp(distance, zoom + strideRoom, 12, dt);
    const h = camera.near * Math.tan(MathUtils.degToRad(camera.fov / 2));
    for (const [x, y] of probes) {
      origin.set(x * h * camera.aspect, y * h, 0).applyQuaternion(camera.quaternion).add(pivot);
      ray.set(origin, back);
      ray.far = limit + 0.15;
      const hit = ray.intersectObjects(obstacles, false)[0];
      if (hit) limit = Math.min(limit, Math.max(0.05, hit.distance - 0.15));
    }
    distance = limit;
    camera.position.copy(pivot).addScaledVector(back, distance);
  }

  function scroll(delta: number) {
    zoom = MathUtils.clamp(zoom * Math.exp(delta * 0.001), 2.2, 7);
  }

  return { camera, reset, rotate, scroll, update, follow };
}

const probes = [[0, 0], [-1, -1], [-1, 1], [1, -1], [1, 1]];
