import { Scene } from "three";
import { createAssets } from "./assets";
import type { City } from "./cities/city";
import { createDaylight } from "./daylight";
import { addLighting } from "./lighting";

export async function createWorld(city: City) {
  const scene = new Scene();
  const assets = createAssets(scene);
  const lighting = addLighting(scene);
  /** Moves scenery that lives, such as clouds. */
  const live = await city.build(scene, assets);
  const daylight = createDaylight(scene, lighting);
  return { scene, assets, sun: lighting.sun, followSun: lighting.follow, shadowReach: lighting.extend, daylight, live: live || undefined };
}
