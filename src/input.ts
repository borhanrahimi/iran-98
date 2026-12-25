interface CameraControls {
  rotate(dx: number, dy: number): void;
  scroll(delta: number): void;
}

export function bindInput(canvas: HTMLCanvasElement, view: CameraControls, reset: () => void, interact: () => void) {
  const keys = new Set<string>();
  canvas.addEventListener("click", async () => {
    if (document.pointerLockElement !== canvas) {
      try {
        await canvas.requestPointerLock();
      } catch (error) {
        console.warn("Mouse capture unavailable", error);
      }
    }
  });
  document.addEventListener("mousemove", event => {
    if (document.pointerLockElement === canvas) view.rotate(event.movementX, event.movementY);
  });
  canvas.addEventListener("wheel", event => {
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1;
    view.scroll(event.deltaY * unit);
  }, { passive: false });
  window.addEventListener("keydown", (event) => {
    if (event.code === "Escape" && document.pointerLockElement === canvas) document.exitPointerLock();
    if (event.code === "Space") event.preventDefault();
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
    get braking() { return keys.has("Space"); },
    get running() { return keys.has("ShiftLeft") || keys.has("ShiftRight"); },
  };
}

export type Movement = ReturnType<typeof bindInput>;
