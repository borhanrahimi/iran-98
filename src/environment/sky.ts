import * as T from "three";
import { BEHIND, type Clock } from "./kit";
import { NIGHT } from "./night";

/** Direction towards the sun: mid-afternoon, over the visitor's left shoulder. */
export const SUN = new T.Vector3(-0.54, 0.68, 1.08).normalize();

export const HAZE = new T.Color(0xcfe4f7);
/** Upper sky colours, and where the sun and moon stand. `daylight.ts` changes them, and HAZE, in place. */
export const SKY = { zenith: new T.Color(0x4a93ec), middle: new T.Color(0x86bdf8), sun: SUN.clone(), moon: SUN.clone().negate(), glow: new T.Color(1, 0.75, 0.45) };
const { zenith, middle } = SKY;

/** Gradient dome with drifting high cloud, plus a matching low-resolution environment map. */
export function buildSky(scene: T.Scene, clock: Clock) {
  const material = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false,
    uniforms: { clock, night: NIGHT, sun: { value: SKY.sun }, moon: { value: SKY.moon }, glowing: { value: SKY.glow }, haze: { value: HAZE }, middle: { value: middle }, zenith: { value: zenith } },
    vertexShader: /* glsl */ `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        // Centred on the camera, so no walk can reach its edge
        gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0);
        // Behind everything, also mountains farther off than the dome is wide
        gl_Position.z = gl_Position.w * 0.9999999;
      }`,
    fragmentShader: /* glsl */ `
      uniform float clock, night;
      uniform vec3 sun, moon, glowing, haze, middle, zenith;
      varying vec3 vDirection;
      #include <common>
      float value(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(rand(i), rand(i + vec2(1, 0)), f.x), mix(rand(i + vec2(0, 1)), rand(i + 1.0), f.x), f.y);
      }
      float cloud(vec2 p) {
        float sum = 0.0, a = 0.5;
        for (int i = 0; i < 5; i++) { sum += a * value(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; }
        return sum;
      }
      void main() {
        vec3 d = normalize(vDirection);
        float h = max(d.y, 0.0), glow = max(dot(d, sun), 0.0);
        vec3 c = mix(haze, middle, smoothstep(0.0, 0.24, h));
        c = mix(c, zenith, smoothstep(0.12, 0.64, h));
        vec2 p = d.xz / (h + 0.16) * vec2(1.1, 2.0) + clock * 0.004;
        float cover = smoothstep(0.5, 0.82, cloud(p + cloud(p * 1.7) * 0.7)) * smoothstep(0.04, 0.26, h);
        c = mix(c, vec3(1.0, 0.95, 0.88), cover * 0.1 * (1.0 - night));
        c += glowing * (pow(glow, 8.0) * 0.18 + pow(glow, 900.0) * 6.0);
        // Stars twinkle in a grid laid over the dome; the moon is a flat disc with two seas
        if (night > 0.01 && d.y > 0.0) {
          vec2 g = d.xz / (d.y + 0.35) * 46.0, cell = floor(g);
          float seed = rand(cell);
          float star = step(0.93, seed) * smoothstep(0.17, 0.05, length(fract(g) - 0.3 - 0.4 * vec2(rand(cell + 5.0), rand(cell + 9.0))));
          c += vec3(0.75, 0.85, 1.0) * star * (0.6 + 0.4 * sin(clock * 2.0 + seed * 400.0)) * night * smoothstep(0.02, 0.25, d.y);
          float m = dot(d, moon);
          vec3 face = vec3(0.95, 0.96, 0.88) * (1.0 - 0.14 * step(length(d - moon - vec3(0.012, 0.012, 0.0)), 0.014) - 0.12 * step(length(d - moon + vec3(0.012, 0.004, 0.0)), 0.01));
          c = mix(c, face, smoothstep(0.99925, 0.99935, m) * night) + vec3(0.35, 0.45, 0.7) * pow(max(m, 0.0), 160.0) * 0.35 * night;
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dome = new T.Mesh(new T.SphereGeometry(380, 32, 20), material);
  dome.renderOrder = BEHIND.sky;
  dome.frustumCulled = false;
  scene.add(dome);
  scene.background = HAZE;
  scene.fog = new T.Fog(HAZE, 35, 375);
  // The very colour, not a copy of it, so distance darkens with the evening
  scene.fog.color = HAZE;
  scene.environment = environment();
}

/** Equirectangular sky and warm ground, prefiltered by the renderer for image-based light. */
function environment() {
  const w = 64, h = 32, data = new Uint16Array(w * h * 4);
  const c = new T.Color(), d = new T.Vector3(), ground = new T.Color(0x9c8566);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const lat = ((y + 0.5) / h - 0.5) * Math.PI, lon = ((x + 0.5) / w - 0.5) * Math.PI * 2;
      d.set(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon));
      if (d.y < 0) c.copy(ground).lerp(HAZE, Math.max(0, 1 + d.y * 8) * 0.6);
      else c.copy(HAZE).lerp(middle, Math.min(1, d.y * 4)).lerp(zenith, T.MathUtils.smoothstep(d.y, 0.15, 0.8));
      const glow = 3 * Math.pow(Math.max(0, d.dot(SUN)), 24);
      const i = (y * w + x) * 4;
      [c.r + glow, c.g + glow * 0.8, c.b + glow * 0.55, 1].forEach((v, k) => (data[i + k] = T.DataUtils.toHalfFloat(v)));
    }
  const map = new T.DataTexture(data, w, h, T.RGBAFormat, T.HalfFloatType);
  map.mapping = T.EquirectangularReflectionMapping;
  map.minFilter = map.magFilter = T.LinearFilter;
  map.wrapS = T.RepeatWrapping;
  map.needsUpdate = true;
  return map;
}
