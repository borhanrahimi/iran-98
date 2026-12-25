import { Matrix4, Quaternion, Vector3 } from "three";
import type { Rig } from "./character";

/** Shoulder to elbow, and elbow to the middle of the palm. */
const UPPER = 0.3, LOWER = 0.31;
const point = new Vector3(), along = new Vector3(), out = new Vector3(), across = new Vector3(), turn = new Quaternion(), goal = new Quaternion();
const from = new Matrix4(), to = new Matrix4();

/**
 * Bends an arm until its palm rests on `target`, in the figure's own space. `elbow` is the way the elbow points.
 * Call it after the torso has been posed. `share` blends from the pose the arm already has.
 */
export function reachHand({ torso, arms, elbows }: Rig, i: number, target: Vector3, elbow: Vector3, share = 1) {
  if (share <= 0) return;
  turn.copy(torso.quaternion).invert();
  point.copy(target).sub(torso.position).applyQuaternion(turn).sub(arms[i].position);
  const far = Math.max(0.12, Math.min(UPPER + LOWER - 0.004, point.length()));
  along.copy(point).normalize();
  const bend = Math.acos(Math.max(-1, Math.min(1, (far * far - UPPER * UPPER - LOWER * LOWER) / (2 * UPPER * LOWER))));
  out.copy(elbow).applyQuaternion(turn);
  out.addScaledVector(along, -out.dot(along)).normalize();
  across.crossVectors(along, out);
  to.makeBasis(across, along, out);
  // The same three directions while the upper arm hangs straight down
  along.set(0, -(UPPER + LOWER * Math.cos(bend)), LOWER * Math.sin(bend)).normalize();
  across.set(1, 0, 0);
  out.crossVectors(across, along);
  from.makeBasis(across, along, out).transpose();
  goal.setFromRotationMatrix(to.multiply(from));
  arms[i].quaternion.slerp(goal, share);
  elbows[i].rotation.set(elbows[i].rotation.x + (-bend - elbows[i].rotation.x) * share, elbows[i].rotation.y * (1 - share), elbows[i].rotation.z * (1 - share));
}
