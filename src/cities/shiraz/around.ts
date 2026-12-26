import * as T from "three";
import type { Block, City } from "../city";
import { at, solid } from "../../environment/kit";
import { buildCityFurniture, cityFurniture } from "./furniture";
import { buildHills } from "../../environment/mountains";
import { AIRFIELD, airportBlocks, airportMap, buildAirport } from "./airport";
import { bazaarBlocks, bazaarMap, buildBazaar } from "./bazaar";
import { buildEast, eastBlocks, eastMap, eastRoadMap } from "./east";
import { buildEram, eramBlocks, eramMap } from "./eram";
import { buildMosque, mosqueBlocks, mosqueMap } from "./mosque";
import { blocks as coreBlocks, gardenMap, streetMap, type Surroundings } from "./neighborhood";
import { buildPark, parkBlocks, parkMap } from "./park";
import { planBlocks, planMap, planRoadMap } from "./plan";
import { buildQuranGate, quranBlocks, quranMap } from "./quran";
import { buildSaadi, saadiBlocks, saadiMap } from "./saadi";
import { buildShrine, shrineBlocks, shrineMap } from "./shrine";
import { buildOldQuarter, buildSkyline } from "./skyline";
import { buildSuburbs } from "./suburbs";
import { buildWest, westBlocks, westMap } from "./west";

// The city around the streets of Hafezieh as it is played today: straight roads from `plan.ts` on flat ground.
// `valley.ts` is the one that will replace it.

export const blocks: Block[] = [...coreBlocks, ...bazaarBlocks, ...eastBlocks, ...mosqueBlocks, ...eramBlocks, ...quranBlocks, ...airportBlocks, ...planBlocks, ...cityFurniture, ...parkBlocks, ...westBlocks, ...shrineBlocks, ...saadiBlocks];

export const map: City["map"] = [
  // The wider city first, then the ground around Hafezieh and what stands on it
  ...planMap, ...eastMap, ...streetMap,
  ...planRoadMap, ...eastRoadMap,
  ...westMap, ...mosqueMap, ...eramMap, ...quranMap, ...airportMap, ...parkMap, ...shrineMap, ...saadiMap,
  ...gardenMap, ...bazaarMap,
];

export const buildAround: Surroundings = (parent, m, clock) => {
  // Behind everything, and always as far away
  // Derak in the west with its long southern shoulder, and Babakuhi in the north behind the Quran Gate
  const hills = buildHills(parent, 2.4, [{ at: -1.62, height: 128, before: 0.95, after: 0.6 }, { at: 0.12, height: 104, before: 0.5, after: 0.62 }]);
  buildSkyline(parent, { minX: -1150, maxX: 520, minZ: -424, maxZ: 582 }, [AIRFIELD, { x: 590, z: 17.5, width: 90, depth: 130 }]);
  const settle = buildSuburbs(parent, m, clock);
  buildCityFurniture(parent, m);
  buildEast(parent, m);
  buildMosque(parent, m, clock);
  buildEram(parent, m, clock);
  buildQuranGate(parent, m);
  buildSaadi(parent, m, clock);
  buildShrine(parent, m, clock);
  const burn = buildWest(parent, m, clock), spin = buildPark(parent, m, clock), fly = buildAirport(parent, m, clock);
  buildOldQuarter(parent, m);
  buildBazaar(parent, m, clock);
  solid(parent, at(new T.CircleGeometry(1750, 48).rotateX(-Math.PI / 2), -300, -0.6, 90), m.earth, false);
  return (dt, eye) => {
    settle(eye);
    spin(dt, eye);
    burn(dt, eye);
    fly(dt);
    hills.position.set(eye.x, 0, eye.z);
    hills.updateMatrixWorld();
  };
};
