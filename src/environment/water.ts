import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Clock } from "./kit";
import { HAZE, SKY } from "./sky";

/** Someone wading: world x and z, and how much they stir the water, 0 to 1. */
export const WADER = { value: new T.Vector3() };
/** Colour of the light falling on open water. */
export const WATER_LIGHT = { value: new T.Color(1, 1, 1) };

/** The domed pavilion that the water mirrors: x, z, how wide and how tall it is built. Nothing is mirrored while the width is 0. */
export const MONUMENT = { value: new T.Vector4() };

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

// Drawn, not simulated: glazed tiles seen through ripples, a faint web of light, and the sky, the trees and the pavilion
// mirrored in it. The pavilion is worked out from its few round shapes, so nothing has to be drawn twice
const fragmentShader = /* glsl */ `
  uniform float clock;
  uniform vec3 light, haze, sky, wader;
  uniform vec4 monument;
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
  /** What a ray that leaves the water meets, as a colour and how solid it is. */
  vec4 mirrored(vec3 from, vec3 way) {
    // Dark rows of cypress stand round the garden, below the open sky
    float hedge = 0.1 + 0.16 * rand(vec2(floor(atan(way.x, way.z) * 26.0), 3.0)) ;
    vec4 seen = vec4(0.10, 0.16, 0.07, 0.75 * smoothstep(hedge + 0.02, hedge - 0.02, way.y));
    if (monument.z <= 0.0 || distance(from.xz, monument.xy) > 34.0) return seen * vec4(1.0, 1.0, 1.0, 0.0);
    vec3 o = vec3((from.xz - monument.xy) / monument.z, from.y / monument.w).xzy, d = vec3(way.x / monument.z, way.y / monument.w, way.z / monument.z);
    float a = dot(d.xz, d.xz), b = dot(o.xz, d.xz), c = dot(o.xz, o.xz);
    // The dome, flattened to an ellipsoid
    vec3 q = vec3(o.x, (o.y - 6.4) * 1.62, o.z), e = vec3(d.x, d.y * 1.62, d.z);
    float ea = dot(e, e), eb = dot(q, e), en = eb * eb - ea * (dot(q, q) - 19.4);
    if (en > 0.0) { float y = o.y + d.y * (-eb - sqrt(en)) / ea; if (y > 6.4) { float turn = atan(q.z + e.z * (-eb - sqrt(en)) / ea, q.x + e.x * (-eb - sqrt(en)) / ea); seen = vec4(vec3(0.30, 0.50, 0.43) * (0.8 + 0.2 * abs(cos(turn * 8.0))), 1.0); } }
    // Steps, columns before and behind, and the ring of stone they carry
    for (int i = 0; i < 4; i++) {
      float r = i == 0 ? 3.75 : i == 1 ? 3.75 : i == 2 ? 4.5 : 5.2, n = b * b - a * (c - r * r);
      if (n < 0.0) continue;
      float t = (-b + (i == 0 ? 1.0 : -1.0) * sqrt(n)) / a;
      vec3 at = o + d * t;
      vec3 stone = vec3(0.86, 0.74, 0.56) * (i == 0 ? 0.62 : 0.92);
      if (i < 2) {
        float turn = abs(fract(atan(at.z, at.x) / 0.7853982) - 0.5);
        if (at.y > 0.8 && at.y < 5.3 && turn < 0.075) seen = vec4(stone, 1.0);
      } else if (i == 2 ? at.y > 5.1 && at.y < 6.5 : at.y > 0.0 && at.y < 0.85) seen = vec4(stone * (i == 2 && at.y > 5.5 && at.y < 6.1 ? 0.86 : 1.0), 1.0);
    }
    return seen;
  }
  void main() {
    vec2 p = vWorld.xz;
    vec2 margin = vExtent - abs(vInner);
    float shore = min(margin.x, margin.y);
    float wobble = 0.05 * sin(p.x * 5.0 + clock * 1.1) + 0.05 * sin(p.y * 6.0 - clock * 0.9);
    float depth = shore + wobble;

    float range = distance(cameraPosition, vWorld), close = 1.0 - smoothstep(12.0, 34.0, range);
    // Ripples run along the wind and across it
    vec2 swell = vec2(sin(p.x * 2.3 + p.y * 1.1 + clock * 1.3) + 0.6 * sin(p.x * 5.1 - p.y * 3.7 - clock * 1.9), sin(p.y * 2.7 - p.x * 0.9 - clock * 1.1) + 0.6 * sin(p.y * 6.3 + p.x * 2.9 + clock * 2.3));
    // Small glazed tiles on the floor, bent by the water, darker towards the middle
    vec2 tile = (p + swell * 0.022) / 0.24, id = floor(tile), edge = abs(fract(tile) - 0.5);
    float tone = rand(id), joint = smoothstep(0.43, 0.48, max(edge.x, edge.y)) * close;
    vec3 c = mix(vec3(0.11, 0.55, 0.60), vec3(0.05, 0.37, 0.47), smoothstep(0.15, 1.3, depth));
    c *= 1.0 + (0.34 * (tone - 0.5) - 0.3 * joint) * close;
    c = mix(c, vec3(0.05, 0.20, 0.42), 0.55 * close * step(0.9, tone) );
    float lines = 1.0 - smoothstep(0.02, 0.13, web(p * 1.15 + wobble));
    c += vec3(0.16, 0.30, 0.27) * lines * 0.55 * close;

    // The lower one looks across it, the more it mirrors
    vec3 view = (vWorld - cameraPosition) / range, away_ = reflect(view, normalize(vec3(swell.x * 0.016, 1.0, swell.y * 0.03)));
    float low = 1.0 + view.y, mirror = 0.12 + 0.62 * smoothstep(0.45, 0.95, low);
    vec4 seen = mirrored(vWorld, away_);
    vec3 above = mix(haze, sky, smoothstep(0.02, 0.5, away_.y));
    c = mix(c, mix(above, seen.rgb, seen.a), min(0.82, mirror + 0.12 * seen.a));

    float foam = 1.0 - cut(0.035, shore + wobble * 0.3), second = 0.0;
    // Rings spread from whoever stands in the water
    float away = distance(p, wader.xy);
    float rings = cut(0.72, sin(away * 13.0 - clock * 8.0)) * (1.0 - smoothstep(0.3, 1.7, away)) * wader.z;
    c = mix(c, vec3(0.93, 1.0, 0.98), max(foam * 0.6, rings * 0.32));

    // A few four-pointed twinkles
    vec2 cell = floor(p * 1.6), q = abs(fract(p * 1.6) - 0.5);
    float beat = pow(max(sin(clock * 1.4 + 40.0 * rand(cell)), 0.0), 24.0);
    c += vec3(0.9, 0.95, 0.8) * step(0.8, rand(cell + 3.0)) * step(q.x * q.y * 90.0 + max(q.x, q.y) * 3.4, beat * 0.8);

    gl_FragColor = vec4(c * light, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

/** One jet of a fountain: a thin column that opens at its top and falls back. */
export const jet = (x: number, y: number, z: number, height: number) =>
  new T.LatheGeometry([[0.03, 0], [0.045, 0.82], [0.09, 0.95], [0.17, 1], [0.26, 0.95], [0.33, 0.82], [0.37, 0.62]].map(([r, h]) => new T.Vector2(r * (0.45 + height * 0.25), h * height)), 10).translate(x, y, z);

type Pool = { x: number; z: number; width: number; length: number };

let material: T.ShaderMaterial | undefined;
/** The look of water. Its shape needs `inner`, the way from the middle, and `extent`, how far that goes to the shore. */
export const waterMaterial = (clock: Clock) => (material ??= new T.ShaderMaterial({
  fog: true, vertexShader, fragmentShader,
  uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), clock, light: WATER_LIGHT, haze: { value: HAZE }, sky: { value: SKY.middle }, monument: MONUMENT, wader: WADER },
}));

/** Flat stylized water. Pools in one call share a level and a draw call. */
export function buildWater(parent: T.Object3D, clock: Clock, level: number, pools: Pool[]) {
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
  const water = new T.Mesh(mergeGeometries(sheets), waterMaterial(clock));
  water.name = "Water";
  parent.add(water);
  return water;
}
