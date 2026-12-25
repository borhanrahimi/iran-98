import { MathUtils, PerspectiveCamera, Raycaster, Vector3, type Mesh, type Object3D, type Scene } from "three";
import { BEHIND, DETAIL_LAYER } from "./environment/kit";

const defaultDistance = 3.22;
const defaultPitch = 0.013;

// Collect static scenery before the player, guide and marker are added.
export function createThirdPersonCamera(scene: Scene) {
  const camera = new PerspectiveCamera(55, 1, 0.05, 420);
  camera.layers.enable(DETAIL_LAYER);
  const obstacles: Mesh[] = [], carParts = new Set<Mesh>();
  let solids = obstacles;
  scene.updateMatrixWorld(true);
  scene.traverseVisible(object => {
    const mesh = object as Mesh;
    if (mesh.isMesh && mesh.layers.isEnabled(0) && mesh.renderOrder <= BEHIND.ground) {
      obstacles.push(mesh);
      // Lets probes skip whole streets that are out of reach
      mesh.geometry.computeBoundingBox();
    }
  });

  const focus = new Vector3(), pivot = new Vector3(), back = new Vector3(), origin = new Vector3();
  const ray = new Raycaster();
  const previous = new Vector3();
  let strideRoom = 0;
  let yaw = 0, targetYaw = 0, pitch = defaultPitch, targetPitch = defaultPitch;
  let distance = defaultDistance, zoom = defaultDistance;
  // Driving pulls the camera back and up, then lets it swing in behind the car
  let riding = false, ride = 0, sinceLook = 9;

  function reset(pos: Vector3) {
    focus.copy(pos);
    previous.copy(pos);
    strideRoom = 0;
    yaw = targetYaw = 0;
    pitch = targetPitch = defaultPitch;
    distance = zoom = defaultDistance;
    ride = 0;
    drive();
  }

  /** Follows a car, ignoring its own body, or returns to the walker when called without one. */
  function drive(car?: Object3D) {
    riding = !!car;
    sinceLook = 9;
    carParts.clear();
    car?.traverse(node => { if ((node as Mesh).isMesh) carParts.add(node as Mesh); });
    solids = car ? obstacles.filter(mesh => !carParts.has(mesh)) : obstacles;
  }

  /** Eases behind a car heading unless the mouse moved recently. */
  function chase(heading: number, speed: number, dt: number) {
    sinceLook += dt;
    if (sinceLook < 1.5 || Math.abs(speed) < 0.6) return;
    const angle = heading + Math.PI - targetYaw;
    targetYaw += Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - Math.exp(-2.6 * dt));
    targetPitch = MathUtils.damp(targetPitch, 0.13, 2, dt);
  }

  function rotate(dx: number, dy: number) {
    sinceLook = 0;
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
    ride = MathUtils.damp(ride, riding ? 1 : 0, 6, dt);
    pivot.set(0.02 * Math.cos(yaw), 1.54 + ride * 0.12, -0.02 * Math.sin(yaw)).add(focus);
    camera.rotation.set(-pitch, yaw, 0, "YXZ");
    back.set(0, 0, 1).applyQuaternion(camera.quaternion);
    // Probe the center and near-plane corners. Retract immediately, ease back out.
    let limit = MathUtils.damp(distance, zoom + strideRoom + ride * 2.6, 12, dt);
    const h = camera.near * Math.tan(MathUtils.degToRad(camera.fov / 2));
    for (const [x, y] of probes) {
      origin.set(x * h * camera.aspect, y * h, 0).applyQuaternion(camera.quaternion).add(pivot);
      ray.set(origin, back);
      ray.far = limit + 0.15;
      const hit = ray.intersectObjects(solids, false)[0];
      if (hit) limit = Math.min(limit, Math.max(0.05, hit.distance - 0.15));
    }
    distance = limit;
    camera.position.copy(pivot).addScaledVector(back, distance);
  }

  function scroll(delta: number) {
    zoom = MathUtils.clamp(zoom * Math.exp(delta * 0.001), 2.2, 7);
  }

  return { camera, reset, rotate, scroll, update, follow, drive, chase };
}

const probes = [[0, 0], [-1, -1], [-1, 1], [1, -1], [1, 1]];
