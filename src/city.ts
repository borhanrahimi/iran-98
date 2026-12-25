import type { Scene, Vector3 } from "three";
import type { Assets } from "./assets";
import type { Look } from "./character";
import type { CarSpec } from "./garage";
import type { IconName } from "./icons";

/**
 * Solid footprint on the ground: a circle, or a box turned about its centre. With a `top` the player can
 * stand on it, stepping up if it is low enough and jumping otherwise. Cars and directions go around every block.
 */
export interface Block {
  x: number;
  z: number;
  radius?: number;
  width?: number;
  depth?: number;
  turn?: number;
  /** Height of its walkable upper face. Leave it out for walls and anything nobody should climb. */
  top?: number;
  /** A basin: inside a rim this wide, the floor lies at `floor` under shallow water. */
  basin?: { rim: number; floor: number };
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
  habit?: "clasp" | "chat" | "phone" | "shop" | "sell" | "buy" | "eat";
  /** Takes part in one of the conversations in `chatter.ts`. Parts 0 and 1 take turns; anyone else listens. */
  talk?: { about: string; part: number };
  /** Out in the street during these hours of the day only. */
  hours?: [from: number, to: number][];
  /** What is eaten with the habit "eat". */
  food?: "ice" | "wrap";
  scale?: number;
  /** Size of the head against the body. Children have larger ones. */
  head?: number;
  /** Sits on a bench of this height. */
  seat?: number;
  /** Carries a shopping bag of this colour in the left hand. */
  bag?: number;
  /** Holds a chador closed in front. */
  cloak?: boolean;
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
  /** Whether other drivers use the streets. */
  traffic?: boolean;
  /** Cars the player can drive. Each finds its scenery object by name. */
  cars?: CarSpec[];
  /** Obstacles inside the bounds, except the drivable cars. */
  blocks?: Block[];
  /** Ground outlines for the map, drawn in order. */
  map: { kind: Ground; points: [x: number, z: number][] }[];
  /** Named spots. Entering `radius` shows the name; the map lists them as destinations. */
  places: { name: string; persian: string; x: number; z: number; radius: number; icon: IconName }[];
  /** People to visit, in order, by `id`. The guide's id is "guide". */
  mission: { steps: { objective: string; who: string }[]; completed: string };
  /** Builds the scenery. May return a function that moves it, called with the seconds since the last frame and the place it is seen from. */
  build(scene: Scene, assets: Assets): Promise<((dt: number, eye: Vector3) => void) | void>;
}
