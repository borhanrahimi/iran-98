import type { Scene, Vector3 } from "three";
import type { Assets } from "../assets";
import type { Look } from "../characters/character";
import type { Conversations } from "../characters/chatter";
import type { Loose } from "../characters/flutter";
import type { Society } from "../characters/society";
import type { CarSpec } from "../vehicles/garage";
import type { Plates } from "../vehicles/plates";
import type { RoadShape } from "../vehicles/road";
import type { Traffic } from "../vehicles/traffic";
import type { IconName } from "../icons";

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
  /** Solid only between these two heights above sea level, like the parapet of a bridge or the pier below it. */
  span?: [low: number, high: number];
  /** A basin: inside a rim this wide, the floor lies at `floor` under shallow water. */
  basin?: { rim: number; floor: number };
}

/** Hills, valleys and bridges. Tops of blocks count from the ground they stand on. */
export interface Land {
  /** Height of the ground. On a bridge that is the deck, unless `y` lies well below it. */
  height(x: number, z: number, y?: number): number;
  /** Ground too steep or too deep for directions to lead over it. */
  barrier(x: number, z: number): boolean;
}

/** A townsperson: either standing at `at`, or walking `route`. */
export interface Person {
  /** Name used by mission steps. */
  id?: string;
  /** Character file under `public/models/characters`, without the extension: "shiraz/lady". */
  model: string;
  /** Hair or a long coat that swings while walking. */
  loose?: Loose;
  /** Clothes of the code-built figure used when the file cannot be loaded. */
  look: Look;
  at: [x: number, z: number];
  /** Facing when standing, as for `rotation.y`. */
  turn: number;
  /** What the hands do while standing. */
  habit?: "clasp" | "chat" | "phone" | "shop" | "sell" | "buy" | "eat";
  /** Takes part in one of the `conversations` of the city. Parts 0 and 1 take turns; anyone else listens. */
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

/** A `building` is a whole built-up block; the single houses on it are drawn over it. */
export type Ground = "paved" | "road" | "building" | "house" | "garden" | "park" | "water" | "landmark" | "bazaar";

/**
 * Everything that belongs to one city. The game itself, the vehicles, the figures' movement and the building kit
 * are shared. docs/CITIES.md explains how to add one.
 */
export interface City {
  /** Its name in English and Persian. */
  name: string;
  persian: string;
  /** Page title. */
  label: string;
  spawn: [x: number, z: number];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  guide: {
    model: string;
    loose?: Loose;
    look: Look;
    x: number;
    z: number;
    /** Facing, as for `rotation.y`. */
    turn: number;
    radius: number;
    greeting: string;
    translation: string;
  };
  people?: Person[];
  /** Everybody else: people with homes, needs and plans of their own, who are not told what to do. */
  society?: Society;
  /** What they say to each other, by the name used in `talk.about`. */
  conversations?: Conversations;
  /** Number plates of the region, worn by every car in the city. */
  plates: Plates;
  /** The other drivers and the ways they take. */
  traffic?: Traffic;
  /** Cars the player can drive, out of the shared garage. Each finds its scenery object by name. */
  cars?: CarSpec[];
  /** Obstacles inside the bounds, except the drivable cars. */
  blocks?: Block[];
  /** Bays normally occupied by drivable vehicles. */
  parking?: Block[];
  /** Pedestrian rights of way closed to vehicles. */
  pedestrian?: Block[];
  /** Without it the ground is flat, at a height of 0. */
  land?: Land;
  /** Kerbs, humps and hollows that cars feel. Without it the ground is flat. */
  road?: RoadShape;
  /** Where flights to the other cities are booked, and where those who arrive by plane step out. */
  airport?: { desk: [x: number, z: number]; arrival: [x: number, z: number] };
  /** A picture of the land for the map, drawn below the outlines, and the ground it covers. */
  chart?: () => { image: CanvasImageSource; x: number; z: number; width: number; depth: number };
  /** Who made the map data, shown on the full map. */
  credit?: string;
  /** Ground outlines for the map, drawn in order. */
  map: { kind: Ground; points: [x: number, z: number][] }[];
  /** Named spots. Entering `radius` shows the name; the map lists them as destinations. Under a roof the street sounds distant. */
  places: { name: string; persian: string; x: number; z: number; radius: number; icon: IconName; indoors?: boolean }[];
  /** Neighbourhoods by name. The big map shows them, and their name appears on the way in. */
  quarters?: { name: string; persian: string; x: number; z: number; radius: number }[];
  /** People to visit, in order, by `id`. The guide's id is "guide". */
  mission: { steps: { objective: string; who: string }[]; completed: string };
  /** Builds the scenery. May return a function that moves it, called with the seconds since the last frame and the place it is seen from. */
  build(scene: Scene, assets: Assets): Promise<((dt: number, eye: Vector3) => void) | void>;
}
