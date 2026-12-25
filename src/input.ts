export function bindInput(reset: () => void, interact: () => void) {
  const keys = new Set<string>();
  window.addEventListener("keydown", (event) => {
    keys.add(event.code);
    if (event.repeat) return;
    if (event.code === "KeyR") reset();
    if (event.code === "KeyE") interact();
  });
  window.addEventListener("keyup", (event) => keys.delete(event.code));
  window.addEventListener("blur", () => keys.clear());

  return {
    get dx() { return Number(keys.has("KeyD")) - Number(keys.has("KeyA")); },
    get dz() { return Number(keys.has("KeyS")) - Number(keys.has("KeyW")); },
    get running() { return keys.has("ShiftLeft") || keys.has("ShiftRight"); },
  };
}

export type Movement = ReturnType<typeof bindInput>;
