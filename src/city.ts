import type { Scene } from "three";
import type { Assets } from "./assets";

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
  mission: { objective: string; completed: string };
  build(scene: Scene, assets: Assets): void | Promise<void>;
}
