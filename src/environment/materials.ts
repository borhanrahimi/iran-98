import * as T from "three";
import type { Clock } from "./kit";
import { NIGHT } from "./night";
import * as tex from "./textures";
import { WIND } from "./wind";

/** Foliage overlaps heavily, so it uses cheap diffuse shading: outward normals on both card faces, a little light through the leaf, and wind. */
export function foliage(map: T.Texture | null, clock: Clock, sway: number, glow = 0.3) {
  const material = new T.MeshLambertMaterial({ map, alphaTest: 0.42, side: T.DoubleSide, vertexColors: true });
  material.customProgramCacheKey = () => `foliage-${sway}-${glow}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.clock = clock;
    shader.uniforms.night = NIGHT;
    shader.uniforms.wind = WIND;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float clock;\nuniform vec3 wind;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 root = instanceMatrix[3].xz;
          float gust = sin(clock * 1.1 + root.x * 0.35 + root.y * 0.5) + 0.5 * sin(clock * 2.7 + root.y + position.x * 2.0 + position.y * 1.5);
          // Leans with the same gusts that lift the flags
          gust = gust * (0.45 + 1.1 * wind.x) + 1.4 * wind.x * wind.x;
          transformed.xz += vec2(1.0, 0.45) * gust * ${sway.toFixed(4)} * max(position.y, 0.0);
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float night;")
      .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;")
      .replace("#include <emissivemap_fragment>", `totalEmissiveRadiance += diffuseColor.rgb * ${glow.toFixed(3)} * (1.0 - 0.94 * night);`);
  };
  return material;
}

export function createMaterials(clock: Clock) {
  const lit = (options: T.MeshStandardMaterialParameters) => new T.MeshStandardMaterial({ roughness: 0.85, ...options });
  const tile = (map: T.Texture) => lit({ map, roughness: 0.24, envMapIntensity: 0.9 });
  return {
    walk: lit({ ...tex.walkTextures(), roughness: 0.72, normalScale: new T.Vector2(0.7, 0.7) }),
    plaza: lit({ ...tex.plazaTextures(), roughness: 0.75, normalScale: new T.Vector2(0.6, 0.6) }),
    brick: lit({ ...tex.brickTextures(), normalScale: new T.Vector2(0.48, 0.48), roughness: 0.88 }),
    stone: lit({ map: tex.stoneTexture(), roughness: 0.6 }),
    plaster: lit({ map: tex.plasterTexture(), roughness: 0.95 }),
    lawn: lit({ map: tex.lawnTexture(), roughness: 1 }),
    soil: lit({ map: tex.soilTexture(), roughness: 1 }),
    earth: lit({ map: tex.plasterTexture(), color: 0xb39a72, roughness: 1 }),
    copper: lit({ map: tex.copperTexture(), metalness: 0.35, roughness: 0.55 }),
    gold: lit({ color: 0xd8a441, metalness: 0.85, roughness: 0.3 }),
    terracotta: lit({ color: 0xc4643e, roughness: 0.88 }),
    girih: tile(tex.girihTexture()),
    floral: tile(tex.floralTexture()),
    frieze: tile(tex.friezeTexture()),
    ceiling: tile(tex.ceilingTexture()),
    tomb: lit({ map: tex.tombTexture(), roughness: 0.4 }),
    /** Vertex-coloured solids: trunks, inner foliage, fruit. */
    painted: lit({ vertexColors: true, roughness: 0.85 }),
    petals: new T.MeshLambertMaterial({ side: T.DoubleSide }),
    leaves: foliage(tex.leafTexture(), clock, 0.006, 0.2),
    spray: foliage(tex.sprayTexture(), clock, 0.004, 0.2),
    blades: foliage(tex.bladeTexture(), clock, 0.05, 0.25),
  };
}

export type Materials = ReturnType<typeof createMaterials>;
