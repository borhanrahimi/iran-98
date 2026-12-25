import { Scene } from "three";
import { createAssets } from "./assets";
import type { City } from "./city";
import { addLighting } from "./lighting";

export async function createWorld(city: City) {
  const scene = new Scene();
  const assets = createAssets(scene);
  addLighting(scene);
  await city.build(scene, assets);
  return { scene, assets };
}
