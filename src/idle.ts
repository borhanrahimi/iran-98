import { MathUtils, type Object3D, type SkinnedMesh, Vector3 } from "three";
import type { Rig } from "./character";
import type { Mood } from "./face";
import { givePhone } from "./props";
import { reachHand } from "./reach";

const { damp, smoothstep } = MathUtils;
type Habit = "phone" | "look" | "hips" | "hair" | "stretch";
/** Seconds each habit lasts. */
const LENGTH: Record<Habit, number> = { phone: 7.5, look: 5, hips: 6.5, hair: 2.6, stretch: 3.4 };
const ORDER: Habit[] = ["look", "phone", "hair", "hips", "look", "stretch", "phone"];
/** Seconds of standing still before the first habit, and between two of them. */
const PATIENCE = 4, PAUSE = 3.5;

/** Small things the player's figure does by itself while nobody steers it. Any movement ends them at once. */
export function createIdle(rig: Rig, mood: Mood) {
  const { head, torso } = rig, hand = new Vector3(), elbow = new Vector3();
  let phone: Object3D | undefined, turn = 0, wait = PATIENCE, habit: Habit | undefined, time = 0, share = 0, gaze = 0, nod = 0;
  /** What the hands are still easing out of. */
  let doing: Habit | undefined;

  /** Puts a palm at a point in the coordinates of the upright figure, on side `i`: 0 right, 1 left. */
  function reach(i: number, x: number, y: number, z: number, out: number, down: number, back: number, amount = share) {
    const s = i ? 1 : -1;
    // The point moves with the breathing body
    hand.set(s * x, y, z).applyQuaternion(torso.quaternion).add(torso.position);
    reachHand(rig, i, hand, elbow.set(s * out, down, back), amount);
  }

  return {
    get habit() { return habit; },
    dress(figure: SkinnedMesh) { phone = givePhone(figure); },
    reset() { [wait, habit, time, share, gaze, nod, turn] = [PATIENCE, undefined, 0, 0, 0, 0, 0]; },
    /** Call after the gait. `still` means standing with nothing to do. */
    pose(dt: number, still: boolean) {
      if (!still) {
        habit = undefined;
        wait = PATIENCE;
      } else if (habit) {
        time += dt;
        if (time > LENGTH[habit]) {
          habit = undefined;
          wait = PAUSE + 2 * Math.abs(Math.sin(turn * 2.4));
        }
      } else if ((wait -= dt) < 0) {
        habit = ORDER[turn++ % ORDER.length];
        time = 0;
      }
      const left = habit ? LENGTH[habit] - time : 0;
      share = damp(share, habit && left > 0.45 ? 1 : 0, still ? 5.5 : 16, dt);
      if (share < 0.002) share = 0;
      doing = habit ?? doing;
      let side = 0, down = 0;
      if (share) switch (doing) {
        case "look": side = 0.95 * Math.sin(smoothstep(time, 0.2, 1.4) * Math.PI / 2) * (time < 2.4 ? 1 : 1 - 2 * smoothstep(time, 2.4, 3.4)); down = -0.08; break;
        case "phone":
          reach(0, 0.1, 1.24, 0.31, 0.35, -1, -0.3);
          // The thumb of the other hand taps now and then
          reach(1, 0.02, 1.2, 0.3 + 0.012 * Math.max(0, Math.sin(time * 9)), 0.4, -1, -0.3, share * smoothstep(time, 2.2, 2.8) * (1 - smoothstep(time, 5, 5.6)));
          down = 0.42; side = -0.08;
          break;
        case "hips": for (let i = 0; i < 2; i++) reach(i, 0.185, 0.985, 0.06, 1, -0.05, -0.35); side = 0.35 * Math.sin(time * 0.9); break;
        // Runs a hand through the hair
        case "hair": reach(0, 0.075 - 0.02 * time, 1.77, 0.1 - 0.085 * smoothstep(time, 0.7, 1.7), 1, 0.25, 0.1); down = 0.12; break;
        case "stretch": for (let i = 0; i < 2; i++) reach(i, 0.13, 1.95, 0.02, 1, 0.1, 0.2); down = -0.3; torso.rotation.x -= 0.07 * share; break;
      }
      gaze = damp(gaze, side * share, 5, dt);
      nod = damp(nod, down * share, 6, dt);
      head.rotation.y += gaze * 0.85;
      torso.rotation.y += gaze * 0.15;
      head.rotation.x += nod;
      mood.lids = doing === "phone" ? share : 0;
      if (phone) phone.visible = doing === "phone" && share > 0.5;
    },
  };
}
