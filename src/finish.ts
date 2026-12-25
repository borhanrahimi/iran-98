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
  const size = new T.Vector2();
  const quad = new FullScreenQuad(new T.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: {
      beauty: { value: target.texture }, depths: { value: target.depthTexture },
      size: { value: size }, clipRange: { value: new T.Vector2(camera.near, camera.far) },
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
      uniform float focal;
      float distanceAt(vec2 p) {
        float d = texture2D(depths, p).x;
        return clipRange.x * clipRange.y / mix(clipRange.y, clipRange.x, d);
      }
      float horizon(float dz, float radius) {
        return dz * inversesqrt(radius * radius + dz * dz);
      }
      void main() {
        vec3 rgb = texture2D(beauty, vUv).rgb;
        float z = distanceAt(vUv);
        float shade = 0.;
        if (z < 45.) {
          // Opposing slopes cancel on flat surfaces. Limit the radius at silhouettes.
          float px = z / (size.y * focal);
          for (int i = 0; i < 8; ++i) {
            float a = float(i) * 1.9634954;
            float r = clamp(.032 + .024 * float(i), px, 18. * px);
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
        rgb *= exp(-.105 * shade);
        float light = dot(rgb, vec3(.2126, .7152, .0722));
        rgb = mix(vec3(light), rgb, 1.06);
        rgb = max(rgb, vec3(0.)) * vec3(1.01, 1., .985) + vec3(.006);
        gl_FragColor = vec4(rgb, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  return {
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
