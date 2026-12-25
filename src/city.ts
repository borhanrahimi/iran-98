import type { Scene } from "three";
import type { Assets } from "./assets";
import type { Look } from "./character";

/** Solid footprint on the ground: a circle, or a box turned about its centre. */
export interface Block {
  x: number;
  z: number;
  radius?: number;
  width?: number;
  depth?: number;
  turn?: number;
}

/** A townsperson: either standing at `at`, or walking `route`. */
export interface Person {
  /** Name used by mission steps. */
  id?: string;
  /** Character file under `public/models/characters`, without the extension. */
  model: string;
  /** Clothes of the code-built figure used when the file cannot be loaded. */
  look: Look;
  at: [x: number, z: number];
  /** Facing when standing, as for `rotation.y`. */
  turn: number;
  /** What the hands do while standing. */
  habit?: "clasp" | "chat" | "phone";
  scale?: number;
  route?: [x: number, z: number][];
  /** Walk the route round and round instead of back and forth. */
  loop?: boolean;
  speed?: number;
  greeting: string;
  translation: string;
}

export type Ground = "paved" | "road" | "building" | "garden" | "park" | "water" | "landmark" | "bazaar";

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
  people?: Person[];
  /** Name of the scenery object the player can drive. */
  car?: string;
  /** Obstacles inside the bounds, except the drivable car. */
  blocks?: Block[];
  /** Ground outlines for the map, drawn in order. */
  map: { kind: Ground; points: [x: number, z: number][] }[];
  /** Named spots. Entering `radius` shows the name; the map lists them as destinations. */
  places: { name: string; persian: string; x: number; z: number; radius: number; icon: string }[];
  /** People to visit, in order, by `id`. The guide's id is "guide". */
  mission: { steps: { objective: string; who: string }[]; completed: string };
  build(scene: Scene, assets: Assets): void | Promise<void>;
}
