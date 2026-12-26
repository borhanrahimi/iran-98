import * as T from "three";

/** Layers that only the shadow camera looks at: scenery that stays put, and whatever is marked `userData.moving`. */
const STILL = 10, MOVING = 11;

/** Lets a figure or car cast its shadow only while it is near enough to notice. Call when `near` may have changed. */
export function castNearby(root: T.Object3D, near: boolean) {
  // Looks again about once a second, for models that arrived meanwhile
  if (root.userData.casting === near && (root.userData.checks = (root.userData.checks ?? 0) + 1) % 60) return;
  root.userData.casting = near;
  root.traverse((node) => {
    if (!node.castShadow && !node.userData.shy) return;
    node.userData.shy = !near;
    node.castShadow = near;
  });
}

/**
 * Draws the shadows of the city once and keeps them, instead of drawing the whole city again every frame.
 * Each frame starts from a copy of the kept shadows and only people and cars are added to it.
 * The kept ones are drawn again when the sun or the area they cover has moved.
 */
export function keepShadows(renderer: T.WebGLRenderer, sun: T.DirectionalLight) {
  const gl = renderer.getContext() as WebGL2RenderingContext, { shadowMap } = renderer, { shadow } = sun;
  const draw = shadowMap.render.bind(shadowMap), clear = renderer.clear;
  const from = new T.Vector3(Infinity), to = new T.Vector3();
  let kept: T.WebGLRenderTarget | undefined;

  const buffer = (target: T.WebGLRenderTarget) => (renderer.properties.get(target) as { __webglFramebuffer?: WebGLFramebuffer }).__webglFramebuffer;
  /** Copies depth between two targets of the same size and leaves the shadow map bound. */
  function copy(source: T.WebGLRenderTarget, target: T.WebGLRenderTarget) {
    const { width, height } = target;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, buffer(source)!);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, buffer(target)!);
    gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer(shadow.map as T.WebGLRenderTarget)!);
  }

  function sort(node: T.Object3D, moving = false) {
    moving ||= !!node.userData.moving;
    if (node.castShadow || node.userData.shy) {
      node.layers[moving ? "enable" : "disable"](MOVING);
      node.layers[moving ? "disable" : "enable"](STILL);
    }
    for (const child of node.children) sort(child, moving);
  }

  function pass(layer: number, prepare: () => void, args: Parameters<typeof draw>) {
    shadow.camera.layers.set(layer);
    renderer.clear = prepare;
    try {
      draw(...args);
    } finally {
      renderer.clear = clear;
    }
  }

  shadowMap.render = (...args: Parameters<typeof draw>) => {
    if (!shadowMap.enabled || (!shadowMap.autoUpdate && !shadowMap.needsUpdate)) return;
    const stale = !from.equals(sun.position) || !to.equals(sun.target.position) || !kept || !buffer(kept) || !shadow.map;
    if (stale) {
      // Models arrive while the game runs, so look through the scene again each time
      sort(args[1]);
      pass(STILL, () => clear.call(renderer), args);
      const map = shadow.map as T.WebGLRenderTarget | null;
      // No light, or shadows turned off
      if (!map) return;
      if (kept?.width !== map.width) {
        kept?.depthTexture?.dispose();
        kept?.dispose();
        kept = new T.WebGLRenderTarget(map.width, map.height, { depthTexture: new T.DepthTexture(map.width, map.height, T.UnsignedIntType) });
      }
      const bound = renderer.getRenderTarget();
      if (!buffer(kept)) renderer.initRenderTarget(kept);
      renderer.setRenderTarget(map);
      copy(map, kept);
      renderer.setRenderTarget(bound);
      from.copy(sun.position);
      to.copy(sun.target.position);
      shadowMap.needsUpdate = true;
      pass(MOVING, () => {}, args);
    } else pass(MOVING, () => copy(kept!, shadow.map as T.WebGLRenderTarget), args);
  };
  return {
    /** Says whether something moves now. Parked cars belong to the scenery until somebody gets in. */
    move(node: T.Object3D, moving: boolean) {
      if (!!node.userData.moving === moving) return;
      node.userData.moving = moving;
      from.setScalar(Infinity);
    },
  };
}
