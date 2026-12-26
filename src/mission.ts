import type { City } from "./cities/city";

/** A list of people to visit in order. Talking to the right one moves it on. */
export function createMission({ steps, completed }: City["mission"]) {
  let at = 0;
  return {
    get completed() { return at >= steps.length; },
    get label() { return steps[at]?.objective ?? completed; },
    /** Id of the person to see next. */
    get target() { return steps[at]?.who; },
    /** True if meeting `who` finished the current step. */
    meet(who?: string) {
      if (!who || who !== steps[at]?.who) return false;
      at++;
      return true;
    },
    reset() { at = 0; },
  };
}
