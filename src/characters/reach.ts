import { Matrix4, Quaternion, Vector3 } from "three";
import type { Rig } from "./character";

/** Shoulder to elbow, and elbow to the middle of the palm. */
const UPPER = 0.3, LOWER = 0.31;
/** Hip to knee, and knee to ankle. */
export const THIGH = 0.43, SHIN = 0.38;
const point = new Vector3(), along = new Vector3(), out = new Vector3(), across = new Vector3(), turn = new Quaternion(), goal = new Quaternion();
const from = new Matrix4(), to = new Matrix4();

/**
 * Turns a limb of two bones that hangs straight down until its end lies on `point`. `out` is the way the joint sticks out,
 * and `fold` the way it folds: 1 for an elbow, -1 for a knee. Leaves the turn in `goal` and returns the bend of the joint.
 */
function solve(a: number, b: number, far: number, fold: number) {
  along.copy(point).normalize();
  const bend = Math.acos(Math.max(-1, Math.min(1, (far * far - a * a - b * b) / (2 * a * b))));
  out.addScaledVector(along, -out.dot(along)).normalize();
  across.crossVectors(along, out);
  to.makeBasis(across, along, out);
  // The same three directions while the first bone hangs straight down
  along.set(0, -(a + b * Math.cos(bend)), fold * b * Math.sin(bend)).normalize();
  across.set(1, 0, 0);
  out.crossVectors(across, along);
  from.makeBasis(across, along, out).transpose();
  goal.setFromRotationMatrix(to.multiply(from));
  return bend;
}

/**
 * Bends an arm until its palm rests on `target`, in the figure's own space. `elbow` is the way the elbow points.
 * Call it after the torso has been posed. `share` blends from the pose the arm already has.
 */
export function reachHand({ torso, arms, elbows }: Rig, i: number, target: Vector3, elbow: Vector3, share = 1) {
  if (share <= 0) return;
  turn.copy(torso.quaternion).invert();
  point.copy(target).sub(torso.position).applyQuaternion(turn).sub(arms[i].position);
  out.copy(elbow).applyQuaternion(turn);
  const bend = solve(UPPER, LOWER, Math.max(0.12, Math.min(UPPER + LOWER - 0.004, point.length())), 1);
  arms[i].quaternion.slerp(goal, share);
  elbows[i].rotation.set(elbows[i].rotation.x + (-bend - elbows[i].rotation.x) * share, elbows[i].rotation.y * (1 - share), elbows[i].rotation.z * (1 - share));
}

const sole = new Quaternion(), flat = new Quaternion(), UP = new Vector3(0, 1, 0), SIDE = new Vector3(1, 0, 0);

/** Bends a leg until its ankle is at `target`, in the figure's own space, with the knee and shoe turned by `yaw` and the shoe tipped by `pitch`. */
export function reachFoot({ legs, knees, feet }: Rig, i: number, target: Vector3, yaw: number, pitch: number) {
  point.copy(target).sub(legs[i].position);
  // The knee follows about half of the turn of the shoe
  out.set(-Math.sin(yaw * 0.6), 0, -Math.cos(yaw * 0.6));
  const bend = solve(THIGH, SHIN, Math.max(0.2, Math.min(THIGH + SHIN - 0.001, point.length())), -1);
  legs[i].quaternion.copy(goal);
  knees[i].rotation.set(bend, 0, 0);
  turn.copy(goal).multiply(knees[i].quaternion).invert();
  flat.setFromAxisAngle(UP, yaw).multiply(sole.setFromAxisAngle(SIDE, pitch));
  feet[i].quaternion.copy(turn).multiply(flat);
}
