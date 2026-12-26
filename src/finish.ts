import * as T from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

function multisamplesHDR(gl: WebGL2RenderingContext) {
  if (!gl.getExtension("EXT_color_buffer_float")) return false;
  return (gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) as Int32Array).includes(4);
}

/** Checks on a throwaway context, because antialiasing is fixed when the real one is created. */
export function supportsFinish() {
  const gl = document.createElement("canvas").getContext("webgl2");
  const supported = !!gl && multisamplesHDR(gl);
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return supported;
}

/** Resolve the scene once, then shade nearby creases and grade the linear HDR image. */
export function createFinish(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera) {
  if (!multisamplesHDR(renderer.getContext() as WebGL2RenderingContext)) return;

  const target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType, samples: 4, depthTexture: new T.DepthTexture(1, 1),
  });
  const size = new T.Vector2(), soften = { value: 0 };
  const quad = new FullScreenQuad(new T.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: {
      beauty: { value: target.texture }, depths: { value: target.depthTexture },
      size: { value: size }, soften, clipRange: { value: new T.Vector2(camera.near, camera.far) },
      focal: { value: 0.5 / Math.tan(T.MathUtils.degToRad(camera.fov / 2)) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D beauty, depths;
      uniform vec2 size, clipRange;
      uniform float focal, soften;
      float distanceAt(vec2 p) {
        float d = texture2D(depths, p).x;
        return clipRange.x * clipRange.y / mix(clipRange.y, clipRange.x, d);
      }
      float horizon(float dz, float radius) {
        return dz * inversesqrt(radius * radius + dz * dz);
      }
      // Brightness roughly as the eye sees it, so edges against the sky count like any other
      float seen(vec3 c) { float l = dot(max(c, vec3(0.)), vec3(.2126, .7152, .0722)); return sqrt(l / (1. + l)); }
      /** Blends along an edge instead of drawing every pixel four times. */
      vec3 smoothed(vec3 here) {
        vec2 px = 1. / size;
        float m = seen(here);
        float nw = seen(texture2D(beauty, vUv + vec2(-.5, .5) * px).rgb), ne = seen(texture2D(beauty, vUv + vec2(.5, .5) * px).rgb);
        float sw = seen(texture2D(beauty, vUv + vec2(-.5, -.5) * px).rgb), se = seen(texture2D(beauty, vUv + vec2(.5, -.5) * px).rgb);
        float low = min(m, min(min(nw, ne), min(sw, se))), high = max(m, max(max(nw, ne), max(sw, se)));
        if (high - low < max(.02, high * .08)) return here;
        vec2 along = vec2((sw + se) - (nw + ne), (ne + se) - (nw + sw));
        float least = 1. / (min(abs(along.x), abs(along.y)) + max((nw + ne + sw + se) * .02, .006));
        along = clamp(along * least, -6., 6.) * px;
        vec3 near = .5 * (texture2D(beauty, vUv - along / 6.).rgb + texture2D(beauty, vUv + along / 6.).rgb);
        vec3 wide = near * .5 + .25 * (texture2D(beauty, vUv - along * .5).rgb + texture2D(beauty, vUv + along * .5).rgb);
        float l = seen(wide);
        return l < low || l > high ? near : wide;
      }
      void main() {
        vec3 rgb = texture2D(beauty, vUv).rgb;
        if (soften > .5) rgb = smoothed(rgb);
        float z = distanceAt(vUv);
        float shade = 0.;
        if (z < 45.) {
          // Opposing slopes cancel on flat surfaces. Limit the radius at silhouettes.
          float px = z / (size.y * focal);
          for (int i = 0; i < 8; ++i) {
            float a = float(i) * 1.9634954;
            float r = clamp(.034 + .036 * float(i), px, 18. * px);
            vec2 offset = vec2(cos(a), sin(a)) * (r / px) / size;
            float left = z - distanceAt(vUv + offset);
            float right = z - distanceAt(vUv - offset);
            float bend = horizon(left, r) + horizon(right, r);
            // Fade both samples together to avoid bands on receding pavement.
            float weight = 1. - smoothstep(.16, .62, max(abs(left), abs(right)));
            shade += max(bend - .09, 0.) * weight;
          }
          shade *= 1. - smoothstep(25., 45., z);
        }
        rgb *= exp(-.16 * shade);
        float light = dot(rgb, vec3(.2126, .7152, .0722));
        rgb = mix(vec3(light), rgb, 1.05);
        // A touch more depth in the darks, and warmth in what the sun reaches
        rgb = max(rgb, vec3(0.));
        rgb *= mix(.88, 1., smoothstep(0., .22, light));
        rgb *= mix(vec3(.985, .995, 1.02), vec3(1.025, 1.005, .965), smoothstep(.1, .6, light));
        gl_FragColor = vec4(rgb, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  return {
    /** Either four samples per pixel, or on slow machines one, with edges smoothed afterwards. */
    set fine(on: boolean) {
      if ((soften.value === 0) === on) return;
      soften.value = on ? 0 : 1;
      target.samples = on ? 4 : 0;
      target.dispose();
    },
    resize() {
      renderer.getDrawingBufferSize(size);
      target.setSize(size.x, size.y);
    },
    render(scene: T.Scene) {
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      quad.render(renderer);
    },
  };
}
