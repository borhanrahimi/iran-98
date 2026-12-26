import * as T from "three";
import type { CarSpec } from "./garage";

const arm = new T.MeshStandardMaterial({ color: 0x17171a, roughness: 0.7 });
/** Strokes per second, and how far the blades swing, in radians. */
const PACE = 0.85, SWING = 1.5, REST = 1.46;

/** Two wipers lying at the foot of the windscreen. The glass itself says where that is. */
export function createWipers(root: T.Object3D, { nose, wheel, wiper, bike }: CarSpec) {
  root.updateMatrixWorld(true);
  const glass: T.Mesh[] = [], ray = new T.Raycaster(), from = new T.Vector3(), way = new T.Vector3();
  root.traverse((node) => { if (node instanceof T.Mesh && node.material.name === "Smoke") glass.push(node); });
  const hit = (x: number, y: number) => {
    ray.set(root.localToWorld(from.set(x, y, nose + 1)), way.set(0, 0, -1).transformDirection(root.matrixWorld));
    const found = ray.intersectObjects(glass, false)[0];
    return found && root.worldToLocal(found.point);
  };
  const arms: T.Object3D[] = [];
  for (const x of bike ? [] : wiper.pivots) {
    const low = hit(x, wheel.y + wiper.low), high = hit(x, wheel.y + wiper.low + 0.22);
    if (!low || !high) continue;
    const up = high.sub(low).normalize(), side = new T.Vector3(1, 0, 0), out = new T.Vector3().crossVectors(side, up).normalize();
    const base = new T.Object3D(), blade = new T.Object3D();
    side.crossVectors(up, out);
    base.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(side, up, out));
    base.position.copy(low).addScaledVector(out, 0.018).addScaledVector(up, -0.02);
    const part = (w: number, h: number, d: number, y: number, z: number) => {
      const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), arm);
      mesh.position.set(0, y, z);
      blade.add(mesh);
    };
    part(0.014, wiper.length * 0.6, 0.008, wiper.length * 0.3, 0.012);
    part(0.011, wiper.length * 0.86, 0.014, wiper.length * 0.6, 0);
    part(0.035, 0.035, 0.02, 0, 0.006);
    base.add(blade);
    root.add(base);
    arms.push(blade);
  }
  let on = false, phase = 0;
  const pose = () => { for (const blade of arms) blade.rotation.z = REST - SWING * (0.5 - 0.5 * Math.cos(phase * Math.PI * 2)); };
  pose();
  return {
    count: arms.length,
    get on() { return on; },
    /** True while the blades are away from their rest. */
    get moving() { return phase > 0; },
    toggle() { on = !on; },
    /** One stroke, to clear the dust. */
    sweep() { if (!phase) phase = 1e-4; },
    stop() { on = false; },
    update(dt: number) {
      if (!on && !phase) return;
      phase += dt * PACE;
      // Switched off, they finish the stroke
      if (phase >= 1) phase = on ? phase % 1 : 0;
      pose();
    },
  };
}
