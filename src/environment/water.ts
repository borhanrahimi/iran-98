import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Clock } from "./kit";
import { HAZE } from "./sky";

/** Someone wading: world x and z, and how much they stir the water, 0 to 1. */
export const WADER = { value: new T.Vector3() };
/** Colour of the light falling on open water. */
export const WATER_LIGHT = { value: new T.Color(1, 1, 1) };

const vertexShader = /* glsl */ `
  attribute vec2 inner, extent;
  varying vec2 vInner, vExtent;
  varying vec3 vWorld;
  #include <fog_pars_vertex>
  void main() {
    vInner = inner;
    vExtent = extent;
    vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
    vec4 mvPosition = viewMatrix * vec4(vWorld, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

// Drawn, not simulated: three flat blues, a web of light lines, and foam where the water meets stone
const fragmentShader = /* glsl */ `
  uniform float clock;
  uniform vec3 light, haze, wader;
  varying vec2 vInner, vExtent;
  varying vec3 vWorld;
  #include <common>
  #include <fog_pars_fragment>
  vec2 hash2(vec2 p) { return vec2(rand(p), rand(p + 17.3)); }
  // Distance to the nearest border between drifting cells
  float web(vec2 p) {
    vec2 cell = floor(p), f = fract(p);
    float near = 8.0, next = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(x, y), o = 0.5 + 0.38 * sin(clock * 0.7 + 6.28 * hash2(cell + g));
      float d = length(g + o - f);
      if (d < near) { next = near; near = d; } else next = min(next, d);
    }
    return next - near;
  }
  // A crisp edge at any distance
  float cut(float edge, float v) { float w = fwidth(v) + 1e-4; return smoothstep(edge - w, edge + w, v); }
  void main() {
    vec2 p = vWorld.xz;
    vec2 margin = vExtent - abs(vInner);
    float shore = min(margin.x, margin.y);
    float wobble = 0.05 * sin(p.x * 5.0 + clock * 1.1) + 0.05 * sin(p.y * 6.0 - clock * 0.9);
    float depth = shore + wobble;

    vec3 c = mix(vec3(0.20, 0.72, 0.74), vec3(0.09, 0.53, 0.64), cut(0.32, depth));
    c = mix(c, vec3(0.05, 0.40, 0.55), cut(0.85, depth));
    float range = distance(cameraPosition, vWorld);
    float lines = 1.0 - cut(0.07, web(p * 1.15 + wobble));
    c = mix(c, vec3(0.42, 0.87, 0.86), lines * 0.6 * (1.0 - smoothstep(14.0, 40.0, range)));

    // The sky tints water seen at a low angle, in two flat steps
    float low = 1.0 - (cameraPosition.y - vWorld.y) / range;
    c = mix(c, haze, 0.14 * cut(0.72, low) + 0.12 * cut(0.86, low));

    float foam = 1.0 - cut(0.07, shore + wobble * 0.5);
    float second = cut(0.15, shore + wobble) * (1.0 - cut(0.18, shore + wobble));
    // Rings spread from whoever stands in the water
    float away = distance(p, wader.xy);
    float rings = cut(0.72, sin(away * 13.0 - clock * 8.0)) * (1.0 - smoothstep(0.3, 1.7, away)) * wader.z;
    c = mix(c, vec3(0.93, 1.0, 0.98), max(max(foam * 0.9, second * 0.5), rings * 0.8));

    // A few four-pointed twinkles
    vec2 cell = floor(p * 1.6), q = abs(fract(p * 1.6) - 0.5);
    float beat = pow(max(sin(clock * 1.4 + 40.0 * rand(cell)), 0.0), 24.0);
    c += vec3(0.9, 0.95, 0.8) * step(0.8, rand(cell + 3.0)) * step(q.x * q.y * 90.0 + max(q.x, q.y) * 3.4, beat * 0.8);

    gl_FragColor = vec4(c * light, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

type Pool = { x: number; z: number; width: number; length: number };

let material: T.ShaderMaterial | undefined;

/** Flat stylized water. Pools in one call share a level and a draw call. */
export function buildWater(parent: T.Object3D, clock: Clock, level: number, pools: Pool[]) {
  material ??= new T.ShaderMaterial({
    fog: true, vertexShader, fragmentShader,
    uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), clock, light: WATER_LIGHT, haze: { value: HAZE }, wader: WADER },
  });
  const sheets = pools.map(({ x, z, width, length }) => {
    const sheet = new T.PlaneGeometry(width, length).rotateX(-Math.PI / 2), position = sheet.getAttribute("position");
    const inner = new Float32Array(position.count * 2), extent = new Float32Array(position.count * 2);
    for (let i = 0; i < position.count; i++) {
      inner.set([position.getX(i), position.getZ(i)], i * 2);
      extent.set([width / 2, length / 2], i * 2);
    }
    sheet.setAttribute("inner", new T.BufferAttribute(inner, 2));
    sheet.setAttribute("extent", new T.BufferAttribute(extent, 2));
    return sheet.translate(x, level, z);
  });
  const water = new T.Mesh(mergeGeometries(sheets), material);
  water.name = "Water";
  parent.add(water);
  return water;
}
