import * as T from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Clock } from "./kit";
import { SUN } from "./sky";
import { basinTexture } from "./textures";

const shader = {
  name: "GardenWater",
  uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, {
    tDiffuse: { value: null }, textureMatrix: { value: null }, color: { value: null },
    basin: { value: null }, clock: { value: 0 }, sun: { value: new T.Vector3() },
  }]),
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vMirror;
    varying vec3 vWorld;
    #include <fog_pars_vertex>
    void main() {
      vMirror = textureMatrix * vec4(position, 1.0);
      vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
      vec4 mvPosition = viewMatrix * vec4(vWorld, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse, basin;
    uniform vec3 color, sun;
    uniform float clock;
    varying vec4 vMirror;
    varying vec3 vWorld;
    #include <common>
    #include <fog_pars_fragment>
    // Slope of a few crossing wave trains, two slow and two fine
    vec2 slope(vec2 p) {
      vec2 s = vec2(0.0);
      p += 0.25 * vec2(sin(p.y * 1.7 + clock * 0.4), cos(p.x * 2.1 - clock * 0.3));
      s += vec2(0.8, 0.6) * cos(dot(p, vec2(0.8, 0.6)) * 5.0 + clock * 1.3) * 0.35;
      s += vec2(-0.5, 0.87) * cos(dot(p, vec2(-0.5, 0.87)) * 8.0 - clock * 1.7) * 0.3;
      s += vec2(0.97, -0.26) * cos(dot(p, vec2(0.97, -0.26)) * 17.0 + clock * 2.6) * 0.2;
      s += vec2(0.2, 0.98) * cos(dot(p, vec2(0.2, 0.98)) * 23.0 - clock * 3.1) * 0.16;
      return s;
    }
    void main() {
      vec3 eye = cameraPosition - vWorld;
      float range = length(eye);
      eye /= range;
      vec2 s = slope(vWorld.xz) * 0.06 / (1.0 + range * 0.07);
      vec3 n = normalize(vec3(-s.x, 1.0, -s.y));

      // Tiled floor 45 cm down, seen through the moving surface
      vec2 floorPoint = vWorld.xz - eye.xz / max(eye.y, 0.15) * 0.3 - s * 1.5;
      vec3 bed = texture2D(basin, floorPoint / 1.6).rgb;
      vec2 c = floorPoint * 4.0 + s * 9.0;
      float caustic = pow(0.5 + 0.5 * sin(c.x + 1.3 * sin(c.y * 1.1 + clock)) * sin(c.y + 1.3 * sin(c.x * 0.9 - clock * 0.8)), 5.0);
      bed = bed * color * (1.0 + caustic * 0.8);

      vec4 mirror = vMirror;
      mirror.xy += s * 0.9 * mirror.w * vec2(1.0, 0.7);
      vec3 sky = texture2DProj(tDiffuse, mirror).rgb;
      float fresnel = 0.08 + 0.92 * pow(1.0 - max(dot(n, eye), 0.0), 2.6);
      vec3 result = mix(bed, sky, min(fresnel, 0.72)) * vec3(0.78, 1.14, 1.18);
      result += vec3(1.0, 0.85, 0.6) * pow(max(dot(reflect(-sun, n), eye), 0.0), 240.0) * 2.0;
      gl_FragColor = vec4(result, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`,
};

type Pool = { x: number; z: number; width: number; length: number };

/** All pools share one level, and so a single reduced-size reflection pass per frame. */
export function buildWater(parent: T.Object3D, clock: Clock, level: number, pools: Pool[]) {
  // The mirror plane faces local +Z, so pools are laid out in XY and tipped over
  const sheets = pools.map(({ x, z, width, length }) => new T.PlaneGeometry(width, length).translate(x, -z, 0));
  const water = new Reflector(mergeGeometries(sheets), { shader, color: 0xb9d6d8, textureWidth: 640, textureHeight: 360, multisample: 0 });
  water.rotation.x = -Math.PI / 2;
  water.position.y = level;
  const material = water.material as T.ShaderMaterial;
  material.fog = true;
  material.uniforms.clock = clock;
  material.uniforms.basin.value = basinTexture();
  material.uniforms.sun.value.copy(SUN);

  // Skip small ground cover in the mirrored view
  const mirror = water.getReflectionCamera;
  water.getReflectionCamera = function (camera) {
    const reflected = mirror.call(water, camera);
    reflected.layers.set(0);
    return reflected;
  };
  parent.add(water);
}
