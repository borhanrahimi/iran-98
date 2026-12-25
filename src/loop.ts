import type { WebGLRenderer } from "three";

export function startLoop(renderer: WebGLRenderer, frame: (dt: number, now: number) => void) {
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    frame(dt, now);
  });
}
