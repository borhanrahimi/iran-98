import { MathUtils, PerspectiveCamera, Vector3, type Mesh, type Object3D, type Scene } from "three";
import { BEHIND, DETAIL_LAYER } from "./environment/kit";
import { createSight } from "./sight";
import type { Land } from "./cities/city";

const { clamp, damp } = MathUtils;
/** The opening view is composed like the reference illustration. The first steps ease into the follow camera. */
const OPENING = { distance: 3.55, pitch: 0.085, height: 1.58, side: 0.02 };
const FOLLOW = { pitch: 0.205, height: 1.7, side: 0.26 };
/** Distances behind the walker; V steps through them. A car adds CAR_ROOM. */
const VIEWS = [3.1, 4.3, 6.2], CAR_ROOM = 2.3;
const FOV = 55, REST = 9;

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

// Collect static scenery before the player, guide and marker are added. Whatever never stands between the camera and the player is marked `userData.low`.
export function createThirdPersonCamera(scene: Scene, land?: Land) {
  // Across a valley the mountains on the other side can be seen
  const camera = new PerspectiveCamera(FOV, 1, 0.05, land ? 3200 : 900);
  camera.layers.enable(DETAIL_LAYER);
  const obstacles: Mesh[] = [], carParts = new Set<Mesh>();
  let solids = obstacles;
  scene.updateMatrixWorld(true);
  scene.traverseVisible(object => {
    const mesh = object as Mesh;
    if (mesh.isMesh && mesh.layers.isEnabled(0) && mesh.renderOrder <= BEHIND.ground && !mesh.userData.low) {
      obstacles.push(mesh);
      // Lets probes skip whole streets that are out of reach
      mesh.geometry.computeBoundingBox();
    }
  });

  const focus = new Vector3(), pivot = new Vector3(), back = new Vector3(), origin = new Vector3();
  const sight = createSight();
  const previous = new Vector3();
  let strideRoom = 0;
  let yaw = 0, targetYaw = 0, pitch = OPENING.pitch, targetPitch = OPENING.pitch;
  let distance = OPENING.distance, zoom = OPENING.distance, reach = OPENING.distance;
  /** 0 for the opening view, 1 once the player has set off. */
  let started = false, play = 0, framed = false;
  // Driving pulls the camera back, then lets it swing in behind the car
  let riding = false, room = CAR_ROOM, lift = 0, ride = 0, rush = 0, reverse = false;
  /** What is left of a jolt, and where in its wobble it is. */
  let jolt = 0, wobble = 0;
  /** Seconds since the mouse last moved. The camera only steers itself when the mouse is left alone. */
  let sinceLook = REST;

  function reset(pos: Vector3) {
    focus.copy(pos);
    previous.copy(pos);
    strideRoom = 0;
    yaw = targetYaw = 0;
    pitch = targetPitch = OPENING.pitch;
    distance = zoom = reach = OPENING.distance;
    started = framed = reverse = false;
    play = ride = rush = jolt = 0;
    drive();
  }

  /** Follows a car, ignoring its own body, or returns to the walker when called without one. Long and tall ones are seen from further back. */
  function drive(car?: Object3D, long = 4.2, tall = 1.5) {
    riding = !!car;
    if (car) { room = CAR_ROOM + (long - 4.2) * (long > 4.2 ? 1.1 : 0.5); lift = Math.max(0, tall - 1.5) * 0.8; }
    if (car) begin();
    sinceLook = REST;
    carParts.clear();
    car?.traverse(node => { if ((node as Mesh).isMesh) carParts.add(node as Mesh); });
    solids = car ? obstacles.filter(mesh => !carParts.has(mesh)) : obstacles;
  }

  function begin() {
    if (started) return;
    started = true;
    // Keep a zoom or an angle the player already chose
    if (!framed) zoom = VIEWS[1];
    if (sinceLook >= REST) targetPitch = FOLLOW.pitch;
  }

  /** Eases behind a car heading unless the mouse moved recently. A little to the left while slow, so the driver stays in view. */
  function chase(heading: number, speed: number, dt: number) {
    sinceLook += dt;
    if (sinceLook < 1.5 || Math.abs(speed) < 0.6) return;
    const aside = 0.24 * (1 - Math.min(1, Math.abs(speed) / 14));
    targetYaw += wrap(heading + Math.PI - aside - targetYaw) * (1 - Math.exp(-2.6 * dt));
    targetPitch = damp(targetPitch, 0.15, 2, dt);
  }

  /** Watches someone get into or out of a car from behind its driver's side, unless the mouse is in use. */
  function attend(car: Object3D, heading: number, dt: number) {
    if (!carParts.size) {
      car.traverse(node => { if ((node as Mesh).isMesh) carParts.add(node as Mesh); });
      solids = obstacles.filter(mesh => !carParts.has(mesh));
      begin();
    }
    sinceLook += dt;
    if (sinceLook < 1.2) return;
    targetYaw += wrap(heading + Math.PI - 0.62 - targetYaw) * (1 - Math.exp(-3 * dt));
    targetPitch = damp(targetPitch, 0.2, 3, dt);
  }

  /** Drifts round behind a walker. Running straight at the camera leaves it alone. */
  function trail(heading: number, velocity: Vector3, dt: number) {
    const speed = Math.hypot(velocity.x, velocity.z);
    if (speed > 0.5) begin();
    sinceLook += dt;
    if (sinceLook < 1.2 || speed < 0.6) return;
    const behind = wrap(heading + Math.PI - targetYaw);
    targetYaw += Math.sin(behind) * Math.min(1, 0.52 * speed / 3.5) * dt;
    targetPitch = damp(targetPitch, FOLLOW.pitch, 0.8, dt);
  }

  function rotate(dx: number, dy: number) {
    sinceLook = 0;
    targetYaw -= dx * 0.0025;
    targetPitch = clamp(targetPitch + dy * 0.0022, -0.45, 1.15);
  }

  function update(dt: number) {
    yaw = damp(yaw, targetYaw, 23, dt);
    pitch = damp(pitch, targetPitch, started && sinceLook > 1 ? 4 : 23, dt);
    return yaw;
  }

  function follow(pos: Vector3, dt: number) {
    const speed = dt > 0 ? previous.distanceTo(pos) / dt : 0;
    previous.copy(pos);
    play = damp(play, started ? 1 : 0, 2.2, dt);
    ride = damp(ride, riding ? 1 : 0, 6, dt);
    // Leave room for the trailing shoe when the stride extends toward the camera.
    strideRoom = damp(strideRoom, (1 - play) * Math.min(0.38, speed * 0.09), 14, dt);
    // The camera trails a little, so starts, stops and turns can be felt
    focus.lerp(pos, 1 - Math.exp(-(32 - 20 * play) * dt));
    // Speed widens the view
    rush = damp(rush, riding ? clamp((speed - 4) / 11, 0, 1) : 0.35 * clamp((speed - 4) / 2.3, 0, 1), 3, dt);
    const fov = FOV + 11 * rush;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const view = yaw + (reverse ? Math.PI : 0);
    // Stand the walker left of centre; a car stays in the middle
    const side = MathUtils.lerp(OPENING.side, FOLLOW.side, play) * (1 - ride);
    const height = MathUtils.lerp(OPENING.height, FOLLOW.height, play) + ride * (0.15 + lift);
    pivot.set(side * Math.cos(view), height, -side * Math.sin(view)).add(focus);
    camera.rotation.set(-pitch, view, 0, "YXZ");
    back.set(0, 0, 1).applyQuaternion(camera.quaternion);
    // Probe the center and near-plane corners. Retract immediately, ease back out.
    reach = damp(reach, zoom + ride * room, started ? 4 : 12, dt);
    let limit = Math.min(damp(distance, reach + strideRoom, 12, dt), reach + strideRoom + 1);
    sight.survey(solids, pivot, limit + 0.15, dt);
    const h = camera.near * Math.tan(MathUtils.degToRad(camera.fov / 2));
    for (const [x, y] of probes) {
      origin.set(x * h * camera.aspect, y * h, 0).applyQuaternion(camera.quaternion).add(pivot);
      limit = Math.min(limit, Math.max(0.05, sight.hit(origin, back, limit + 0.15) - 0.15));
    }
    distance = limit;
    camera.position.copy(pivot).addScaledVector(back, distance);
    // Uphill behind the player the camera rises with the ground
    if (land) camera.position.y = Math.max(camera.position.y, land.height(camera.position.x, camera.position.z, pos.y + 1) + 0.4);
    if (jolt > 0.002) {
      // Turning alone never pushes the camera into a wall
      wobble += dt * 46;
      camera.rotation.x += Math.sin(wobble) * jolt * 0.022;
      camera.rotation.z = Math.sin(wobble * 0.83 + 1) * jolt * 0.02;
      jolt *= Math.exp(-6.5 * dt);
    }
  }

  function scroll(delta: number) {
    framed = true;
    zoom = clamp(zoom * Math.exp(delta * 0.001), 2.2, 7);
  }

  /** Next of the fixed camera distances. */
  function cycle() {
    framed = true;
    zoom = VIEWS.find(view => view > zoom + 0.05) ?? VIEWS[0];
  }

  /** Jolts the view: 1 for a crash at full speed. */
  function shake(force: number) { jolt = Math.min(1, Math.max(jolt, force)); }

  /** Looks back over the shoulder while held. */
  function behind(on: boolean) { reverse = on; }

  return { camera, reset, rotate, scroll, cycle, behind, update, follow, drive, attend, chase, trail, shake };
}

const probes = [[0, 0], [-1, -1], [-1, 1], [1, -1], [1, 1]];
