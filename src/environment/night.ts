import * as T from "three";
import { SWING, WIND } from "./wind";

/** 0 by day and 1 in the dark. Shared by every material that reacts to nightfall. */
export const NIGHT = { value: 0 };

/** Fades a material's own glow, which stands in for bounced daylight, as the sun goes down. */
export function daylit<M extends T.Material>(material: M) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.night = NIGHT;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float night;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 1.0 - 0.94 * night;");
  };
  return material;
}

/** Marks how strongly a part shines after dark, for `lamplit` materials. Uses the otherwise idle UVs; `hanging` in wind.ts uses the other half. */
export function glowing<G extends T.BufferGeometry>(geo: G, strength: number) {
  const uv = geo.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, strength, 0);
  return geo;
}

/** Vertex-coloured material whose `glowing` parts light up at night. */
export function lamplit(material: T.MeshStandardMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.night = NIGHT;
    shader.uniforms.wind = WIND;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vGlow;\nuniform vec3 wind;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvGlow = uv.x;${SWING}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float night;\nvarying float vGlow;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.62, 0.26) * vGlow * night;");
  };
  return material;
}

/** For signs: lit by a hidden lamp at night, so they stay readable. */
export function floodlit<M extends T.Material>(material: M) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.night = NIGHT;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float night;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.86, 0.66) * 0.75 * night;");
  };
  return material;
}

/**
 * Lights a landmark from lamps at its foot, strongest near the ground and gone `high` meters up. `foot` is the height of the ground.
 * It only changes the materials, so it needs no light sources and no extra draw calls.
 */
export function uplight(root: T.Object3D, foot: number, high: number, strength = 0.55) {
  const lit = new Map<T.Material, T.Material>();
  const change = (source: T.Material) => {
    if (!(source instanceof T.MeshStandardMaterial) || source.transparent) return source;
    const known = lit.get(source);
    if (known) return known;
    const copy = source.clone(), before = source.onBeforeCompile, key = source.customProgramCacheKey;
    copy.customProgramCacheKey = () => `${key.call(source)} uplight`;
    copy.onBeforeCompile = (shader, renderer) => {
      before.call(source, shader, renderer);
      Object.assign(shader.uniforms, { night: NIGHT, upFoot: { value: foot }, upHigh: { value: high }, upStrength: { value: strength } });
      const own = /uniform float night;/.test(shader.fragmentShader) ? "" : "\nuniform float night;";
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying float vUp;").replace("#include <project_vertex>", `#include <project_vertex>
        vec4 upAt = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          upAt = instanceMatrix * upAt;
        #endif
        vUp = (modelMatrix * upAt).y;`);
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>${own}\nvarying float vUp;\nuniform float upFoot, upHigh, upStrength;`)
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n{ float up = clamp(1.0 - (vUp - upFoot) / upHigh, 0.0, 1.0) * smoothstep(-0.1, 0.5, vUp - upFoot); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.74, 0.44) * up * upStrength * night; }");
    };
    lit.set(source, copy);
    return copy;
  };
  root.traverse((part) => { if (part instanceof T.Mesh) part.material = Array.isArray(part.material) ? part.material.map(change) : change(part.material); });
}

/** Light on the ground: brightens whatever is already drawn there. The plane spans -1 to 1 in X and Z. */
export function lightPool(strength: number, shape: "round" | "beam" = "round") {
  return new T.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12,
    blending: T.CustomBlending, blendSrc: T.DstColorFactor, blendDst: T.OneFactor,
    uniforms: { night: NIGHT, strength: { value: strength } },
    vertexShader: /* glsl */ `
      varying vec2 vSpot;
      void main() {
        vSpot = position.xz;
        vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      uniform float night, strength;
      varying vec2 vSpot;
      void main() {
        ${shape === "round" ? "float d = length(vSpot);" : `
        // Widens and fades with distance from the bumper at -Z
        float ahead = vSpot.y * 0.5 + 0.5;
        float d = max(abs(vSpot.x) / (0.35 + 0.65 * ahead), ahead);`}
        float fall = 1.0 - clamp(d, 0.0, 1.0);
        gl_FragColor = vec4(vec3(1.0, 0.68, 0.34) * fall * fall * (3.0 - 2.0 * fall) * strength * night, 1.0);
      }`,
  });
}
