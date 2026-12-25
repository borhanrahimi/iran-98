import type { Scene } from "three";
import type { Assets } from "./assets";

/** Solid footprint on the ground: a circle, or a box turned about its centre. */
export interface Block {
  x: number;
  z: number;
  radius?: number;
  width?: number;
  depth?: number;
  turn?: number;
}

export interface City {
  label: string;
  spawn: [x: number, z: number];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  guide: {
    x: number;
    z: number;
    shirt: number;
    radius: number;
    greeting: string;
    translation: string;
  };
  /** Name of the scenery object the player can drive. */
  car?: string;
  /** Obstacles inside the bounds, except the drivable car. */
  blocks?: Block[];
  /** Ground outlines for the minimap, drawn in order. */
  map: { color: string; points: [x: number, z: number][] }[];
  mission: { objective: string; completed: string };
  build(scene: Scene, assets: Assets): void | Promise<void>;
}
