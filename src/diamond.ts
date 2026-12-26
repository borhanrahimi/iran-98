import { BackSide, MathUtils, Mesh, MeshBasicMaterial, type MeshStandardMaterial, OctahedronGeometry } from "three";
import type { Assets } from "./assets";

/** Small golden diamond that marks where to go. It grows a little with distance, so it can be found without a beam of light. */
export function createDiamond(assets: Assets) {
  const gem = assets.mesh(new OctahedronGeometry(0.19).scale(0.86, 1.18, 0.86), 0xffc02e, 0, 2.5, 0);
  gem.userData.moving = true;
  gem.castShadow = false;
  const gold = gem.material as MeshStandardMaterial;
  gold.emissive.set(0xb87400);
  gold.roughness = 0.35;
  const outline = new Mesh(gem.geometry, new MeshBasicMaterial({ color: 0x3a2608, side: BackSide }));
  outline.scale.setScalar(1.15);
  gem.add(outline);
  return {
    gem,
    /** Lets it hover over a point, turning slowly. */
    float(x: number, y: number, z: number, far: number, now: number) {
      gem.rotation.y = now * 0.0012;
      gem.scale.setScalar(MathUtils.clamp(far / 11, 1, 6));
      gem.position.set(x, y + 0.06 * Math.sin(now * 0.0024), z);
    },
  };
}
