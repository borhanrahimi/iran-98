import * as T from "three";

const NOISE = /* glsl */ `
  varying vec3 vSpot;
  varying float vLean;
  float crag = 0.0;
  float grit(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float mottle(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(grit(i), grit(i + vec2(1, 0)), f.x), mix(grit(i + vec2(0, 1)), grit(i + 1.0), f.x), f.y);
  }`;

/** Limestone in tilted, folded beds wherever the land leans: pale ledges, darker marl between them, and broken faces. */
const ROCKS = /* glsl */ `
    float rocky = smoothstep(0.03, 0.13, vLean);
    if (rocky > 0.0) {
      vec2 q = vSpot.xz;
      float bed = vSpot.y + 0.2 * q.x - 0.09 * q.y + 26.0 * mottle(q * 0.006) + 3.0 * mottle(q * 0.06) + 0.7 * mottle(q * 0.5), blur = fwidth(bed);
      float near = 1.0 - smoothstep(0.25, 1.1, blur), mid = 1.0 - smoothstep(1.0, 4.5, blur);
      float thick = mottle(vec2(bed * 0.13, 3.0)), thin = mottle(vec2(bed * 0.9, 17.0));
      float soft = 0.03 + 0.12 * blur, ledge = mix(0.5, smoothstep(0.47 - soft, 0.47 + soft, thick), mid);
      float seam = near * smoothstep(0.34, 0.24, thin);
      float chip = mix(0.5, mottle(vec2(q.x + 0.7 * q.y, vSpot.y * 1.6 + 0.4 * q.y) * 1.1), near), face = mottle(vec2(q.x - 0.6 * q.y, vSpot.y * 1.5 + 0.5 * q.x) * 0.15 + 31.0);
      vec3 stone = mix(diffuseColor.rgb * vec3(0.72, 0.69, 0.68), diffuseColor.rgb * vec3(1.26, 1.23, 1.17), ledge);
      stone *= (0.8 + 0.22 * face + 0.2 * chip) * (1.0 - 0.3 * seam);
      diffuseColor.rgb = mix(diffuseColor.rgb, stone, rocky * 0.9);
      crag = rocky * (0.4 * ledge * mid + near * (0.3 * chip - 0.18 * seam));
    }`;

const LOOKS = {
  /** Ranges out of reach. */
  rock: ROCKS,
  // Pale worn lanes, dark repairs with tarred edges, and long filled cracks
  asphalt: /* glsl */ `
    vec2 p = vSpot.xz;
    float broad = mottle(p * 0.11), fine = mottle(p * 0.9 + 7.0);
    diffuseColor.rgb *= 0.8 + 0.34 * broad + 0.12 * fine;
    vec2 cell = floor(p / vec2(7.3, 9.1)), spot = fract(p / vec2(7.3, 9.1)) * vec2(7.3, 9.1);
    float chance = grit(cell + 3.0);
    if (chance > 0.62) {
      vec2 half_ = vec2(0.7 + 1.5 * grit(cell + 11.0), 0.8 + 2.0 * grit(cell + 17.0)), middle = vec2(3.65, 4.55) + (vec2(grit(cell + 23.0), grit(cell + 29.0)) - 0.5) * 2.0;
      vec2 off = abs(spot - middle) - half_ + 0.12 * mottle(p * 2.3);
      float edge = max(off.x, off.y), blur = fwidth(edge) + 0.01;
      float inside = smoothstep(blur, -blur, edge);
      diffuseColor.rgb *= mix(1.0, chance > 0.82 ? 0.72 : 1.2, inside);
      diffuseColor.rgb *= 1.0 - 0.45 * smoothstep(0.05 + blur, 0.03, abs(edge + 0.03));
    }
    float vein = abs(mottle(p * 0.32 + 1.7 * vec2(mottle(p * 0.8), mottle(p * 0.8 + 9.0))) - 0.5);
    diffuseColor.rgb *= 1.0 - 0.42 * smoothstep(0.012 + fwidth(vein), 0.0, vein) * smoothstep(0.62, 0.8, mottle(p * 0.07 + 40.0));`,
  // Paint rubbed thin by tyres: the road shows through
  markings: /* glsl */ `
    vec2 p = vSpot.xz;
    float worn = mottle(p * 3.1) * 0.55 + mottle(p * 9.0) * 0.45;
    float bare = smoothstep(0.52, 0.7, worn + 0.28 * mottle(p * 0.17 + 5.0));
    diffuseColor.rgb = mix(diffuseColor.rgb * (0.82 + 0.16 * worn), vec3(0.17, 0.165, 0.165), bare * 0.86);`,
  // Dry earth: stones, tufts and patches too fine for the picture of the whole city
  soil: /* glsl */ `
    vec2 p = vSpot.xz;
    float away = smoothstep(220.0, 40.0, distance(cameraPosition, vSpot));
    diffuseColor.rgb *= 0.88 + 0.24 * mottle(p * 0.09);
    diffuseColor.rgb *= 1.0 + away * (0.22 * mottle(p * 0.9) + 0.16 * mottle(p * 4.1) - 0.2);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.8, 0.55), away * 0.5 * smoothstep(0.66, 0.8, mottle(p * 0.55 + 20.0)));
    ${ROCKS}`,
  // Kerb paint, chipped down to the concrete by tyres and shoes
  kerb: /* glsl */ `
    vec2 p = vSpot.xz + vSpot.y * 3.0;
    float chip = mottle(p * 7.0) * 0.6 + mottle(p * 23.0) * 0.4;
    diffuseColor.rgb *= 0.88 + 0.18 * mottle(p * 1.3);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.33, 0.29), 0.8 * smoothstep(0.66, 0.74, chip + 0.1 * mottle(p * 0.4)));`,
  // Slabs darken where people walk and water stands
  paving: /* glsl */ `
    vec2 p = vSpot.xz;
    diffuseColor.rgb *= 0.84 + 0.22 * mottle(p * 0.23) + 0.1 * mottle(p * 1.4 + 3.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.66, 0.6), 0.55 * smoothstep(0.7, 0.9, mottle(p * 0.41 + 60.0)));`,
};

/** Ages a ground material by its place in the world, so its texture never visibly repeats. */
export function aged<M extends T.Material>(material: M, look: keyof typeof LOOKS) {
  material.customProgramCacheKey = () => `aged-${look}`;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSpot;\nvarying float vLean;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = (modelMatrix * vec4(position, 1.0)).xyz;\nvLean = 1.0 - normal.y;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\n${NOISE}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n{${LOOKS[look]}\n}`);
    // Ledges catch the light as if they stood out of the rock
    if (look === "soil" || look === "rock") shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_maps>", /* glsl */ `#include <normal_fragment_maps>
      if (crag != 0.0) {
        vec3 along = dFdx(-vViewPosition), down = dFdy(-vViewPosition), r1 = cross(down, normal), r2 = cross(normal, along);
        float area = dot(along, r1);
        normal = normalize(abs(area) * normal - sign(area) * (dFdx(crag) * r1 + dFdy(crag) * r2));
      }`);
  };
  return material;
}

/** Soft dark strips where walls meet the ground: `reach` is how far the shade spreads. */
export const contactStrip = (width: number, reach: number, x: number, z: number) => {
  const geo = new T.PlaneGeometry(width, reach).rotateX(-Math.PI / 2).translate(x, 0.013, z + reach / 2), at = geo.getAttribute("position");
  geo.setAttribute("color", new T.Float32BufferAttribute(Array.from({ length: at.count }, (_, i) => [0.13, 0.08, 0.12, at.getZ(i) > z + reach / 2 ? 0 : 0.46]).flat(), 4));
  return geo;
};
export const contactShade = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
