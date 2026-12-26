interface CameraControls {
  rotate(dx: number, dy: number): void;
  scroll(delta: number): void;
  cycle(): void;
  behind(on: boolean): void;
}

export interface Actions {
  pause(): void;
  readonly movement: string;
  readonly paused: boolean;
  reset(): void;
  interact(): void;
  map(open?: boolean): void;
  mute(): void;
  /** Opens or closes the nearest car door. */
  door(): void;
  wipers(): void;
  /** Mends the car close by. */
  repair(): void;
  /** Moves the clock on to the next part of the day. */
  skip(): void;
  /** While true the keys belong to the map. */
  readonly busy: boolean;
}

export function bindInput(canvas: HTMLCanvasElement, view: CameraControls, actions: Actions) {
  const keys = new Set<string>();
  const layouts: Record<string, string[]> = {
    wasd: ["KeyW", "KeyA", "KeyS", "KeyD"],
    arrows: ["ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight"],
    zqsd: ["KeyZ", "KeyQ", "KeyS", "KeyD"],
  };
  /** Remembers a tap shorter than a frame. */
  let tapped = false;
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
    // Dragging works too, for browsers and embedded pages that refuse to capture the mouse
    if (actions.busy) return;
    if (document.pointerLockElement === canvas || (event.target === canvas && event.buttons & 1)) view.rotate(event.movementX, event.movementY);
  });
  canvas.addEventListener("wheel", event => {
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1;
    view.scroll(event.deltaY * unit);
  }, { passive: false });
  window.addEventListener("keydown", (event) => {
    if (event.code === "KeyP" && !actions.busy) {
      if (!event.repeat) actions.pause();
      keys.clear();
      tapped = false;
      view.behind(false);
      return;
    }
    if (actions.paused) return;
    if (event.code === "Escape" && document.pointerLockElement === canvas) document.exitPointerLock();
    if (event.code === "Space") event.preventDefault();
    if (!event.repeat && (event.code === "KeyM" || (actions.busy && event.code === "Escape"))) {
      actions.map();
      keys.clear();
      view.behind(false);
    }
    if (actions.busy) return;
    if (event.code.startsWith("Arrow") && actions.movement === "arrows") event.preventDefault();
    keys.add(event.code);
    if (event.repeat) return;
    if (event.code === "Space") tapped = true;
    if (event.code === "KeyT") actions.skip();
    if (event.code === "KeyR") actions.reset();
    if (event.code === "KeyE") actions.interact();
    if (event.code === "KeyF") actions.door();
    if (event.code === "KeyX") actions.wipers();
    if (event.code === "KeyB") actions.repair();
    if (event.code === "KeyN") actions.mute();
    if (event.code === "KeyV") view.cycle();
    if (event.code === "KeyC") view.behind(true);
  });
  window.addEventListener("keyup", (event) => {
    keys.delete(event.code);
    if (event.code === "KeyC") view.behind(false);
  });
  window.addEventListener("blur", () => {
    keys.clear();
    view.behind(false);
  });

  return {
    get dx() { return Number(keys.has(layouts[actions.movement][3])) - Number(keys.has(layouts[actions.movement][1])); },
    get dz() { return Number(keys.has(layouts[actions.movement][2])) - Number(keys.has(layouts[actions.movement][0])); },
    get horn() { return keys.has("KeyH"); },
    get jump() {
      const jump = tapped || keys.has("Space");
      tapped = false;
      return jump;
    },
    get braking() { return keys.has("Space"); },
    get running() { return keys.has("ShiftLeft") || keys.has("ShiftRight"); },
  };
}

export type Movement = ReturnType<typeof bindInput>;
