import type { City } from "./city";

export function createMission(text: City["mission"]) {
  let completed = false;
  return {
    get completed() { return completed; },
    get label() { return completed ? text.completed : text.objective; },
    complete() { completed = true; },
    reset() { completed = false; },
  };
}
