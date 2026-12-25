import { Scene } from "three";
import { createAssets } from "./assets";
import type { City } from "./city";
import { addLighting } from "./lighting";

export async function createWorld(city: City) {
  const scene = new Scene();
  const assets = createAssets(scene);
  const followSun = addLighting(scene);
  await city.build(scene, assets);
  return { scene, assets, followSun };
}
