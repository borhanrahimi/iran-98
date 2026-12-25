import * as T from "three";

/** Drift of the cloud shadows in meters, and how dark they are. Plain objects, so every material shares them. */
export const SHADE = { x: 0, y: 0, z: 0 };

// Sunlight dims as clouds pass over. Three.js hands these chunks to all of its lit materials.
const lit = T.ShaderChunk.lights_fragment_begin, here = "getDirectionalLightInfo( directionalLight, directLight );";
if (!lit.includes("cloudShade") && lit.includes(here)) {
  T.ShaderChunk.lights_pars_begin = `uniform vec3 cloudShade;\n${T.ShaderChunk.lights_pars_begin}`;
  T.ShaderChunk.lights_fragment_begin = lit.replace(here, `${here}
    {
      // Back to world space: the view matrix only turns, so its transpose undoes it
      vec2 ground = (cameraPosition - vViewPosition * mat3(viewMatrix)).xz * 0.021 + cloudShade.xy;
      float veil = sin(ground.x + 1.3 * sin(ground.y * 0.7)) + sin(ground.y * 1.27 + 1.1 * sin(ground.x * 0.83 + 2.0)) + 0.5 * sin((ground.x + ground.y) * 2.3);
      directLight.color *= 1.0 - cloudShade.z * smoothstep(0.35, 1.5, veil);
    }`);
  for (const name of ["standard", "physical", "lambert"] as const) T.ShaderLib[name].uniforms.cloudShade = { value: SHADE as T.Vector3 };
}
