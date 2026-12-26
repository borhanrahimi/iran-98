import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { DETAIL_LAYER, tint } from "./kit";
import { NIGHT } from "./night";

/** Shared by everything that moves in the wind: strength from 0 to 1, then a quick and a slow phase in radians. */
export const WIND = { value: new T.Vector3(0.5, 0, 0) };
/** Where it blows to, on the ground. */
const TOWARDS = "vec2(0.912, 0.41)";
const TURN = Math.PI * 2;
let time = 0;

/** Gusts come and go, stronger under a closed sky. The phases wrap, so shaders may only multiply them by whole numbers. */
export function blow(dt: number, cover: number) {
  time += dt;
  const gust = 0.5 + 0.3 * Math.sin(time * 0.43) + 0.2 * Math.sin(time * 1.13 + 1.7);
  const wind = WIND.value;
  wind.x = Math.min(1, 0.22 + 0.2 * cover + 0.62 * gust);
  wind.y = (wind.y + dt * (3.5 + 7.5 * wind.x)) % TURN;
  wind.z = (wind.z + dt * 1.3) % TURN;
}

/** Marks washing and awning edges for materials made with `lamplit`: each corner swings by how far it hangs below `top`. */
export function hanging<G extends T.BufferGeometry>(geo: G, top: number) {
  const { position, uv } = geo.attributes;
  // Below zero, because ordinary texture coordinates never are
  for (let i = 0; i < uv.count; i++) uv.setY(i, Math.min(0, position.getY(i) - top));
  return geo;
}
/** Moves what `hanging` marked. Goes after `begin_vertex`; `wind` must be declared. */
export const SWING = /* glsl */ `
  float hang = max(0.0, -uv.y);
  if (hang > 0.0) {
    float spot = position.x * 2.3 + position.z * 2.9;
    float swing = wind.x * (0.2 + 0.16 * sin(wind.z * 2.0 + spot) + 0.09 * sin(wind.y + spot * 1.7 + hang * 3.0));
    transformed.xz += ${TOWARDS} * hang * swing;
    transformed.y += hang * swing * swing * 0.5;
  }`;

const FLAP = /* glsl */ `
  uniform vec3 wind;
  attribute vec3 hoist;
  attribute float fly;
  /** Point of the cloth from its distance to the pole and below its top edge, in meters. */
  vec3 flap(vec2 at) {
    float u = at.x / fly, own = hoist.x * 1.3 + hoist.z * 1.9;
    float gust = clamp(wind.x + 0.12 * sin(wind.z + own), 0.0, 1.0);
    // A slack flag hangs down along its pole, a strong wind lifts it
    float droop = mix(1.15, 0.07, smoothstep(0.12, 0.85, gust)), swing = 0.2 * sin(wind.z + own * 2.0);
    float loose = smoothstep(0.0, 0.3, u) * (0.05 + 0.13 * u) * mix(0.7, 1.15, gust);
    // Folds run from the pole to the free edge
    float wave = loose * (sin(at.x * 4.4 - wind.y + at.y * 0.9 + own) + 0.32 * sin(at.x * 8.6 - wind.y * 2.0 - at.y * 1.7 + own));
    vec2 along = ${TOWARDS};
    along = vec2(along.x * cos(swing) - along.y * sin(swing), along.x * sin(swing) + along.y * cos(swing));
    vec2 flat2 = along * at.x * cos(droop) * 0.96 + vec2(-along.y, along.x) * wave;
    return hoist + vec3(flat2.x, -at.y - at.x * sin(droop) - 0.05 * u * sin(wind.y + own), flat2.y);
  }`;
const PLACE = "vec2 at = vec2(position.x - hoist.x, hoist.y - position.y);";

export type Flag = { x: number; y: number; z: number; bands: [number, number, number] };

/** Flags of three bands that fly from the top of their poles, all in one mesh. The shader does the waving. */
export function flyFlags(parent: T.Object3D, flags: Flag[], width: number, height: number) {
  const parts = flags.flatMap(({ x, y, z, bands }) => bands.map((paint, i) => {
    const h = height / 3, geo = tint(new T.PlaneGeometry(width, h, 26, 4).translate(x + width / 2, y - h * (i + 0.5), z), paint), { count } = geo.attributes.position;
    const hoist = new Float32Array(count * 3);
    for (let v = 0; v < count; v++) hoist.set([x, y, z], v * 3);
    geo.setAttribute("hoist", new T.BufferAttribute(hoist, 3));
    geo.setAttribute("fly", new T.BufferAttribute(new Float32Array(count).fill(width), 1));
    return geo;
  }));
  const geometry = mergeGeometries(parts)!;
  // The wind carries the cloth away from where the geometry lies
  geometry.computeBoundingSphere();
  geometry.boundingSphere!.radius += width;
  const material = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.75 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { wind: WIND, night: NIGHT });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${FLAP}`)
      .replace("#include <beginnormal_vertex>", `${PLACE}
        vec3 cloth = flap(at);
        vec3 objectNormal = normalize(cross(flap(at + vec2(0.0, 0.03)) - cloth, flap(at + vec2(0.03, 0.0)) - cloth));`)
      .replace("#include <begin_vertex>", "vec3 transformed = cloth;");
    // Some daylight comes through the cloth
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float night;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb * mix(0.16, 0.05, night);");
  };
  const shade = new T.MeshDepthMaterial({ side: T.DoubleSide });
  shade.onBeforeCompile = (shader) => {
    shader.uniforms.wind = WIND;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${FLAP}`)
      .replace("#include <begin_vertex>", `${PLACE}\nvec3 transformed = flap(at);`);
  };
  const mesh = new T.Mesh(geometry, material);
  mesh.name = "Flags";
  mesh.customDepthMaterial = shade;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.userData.moving = mesh.userData.whole = true;
  mesh.layers.set(DETAIL_LAYER);
  parent.add(mesh);
  return mesh;
}
