import type { Block } from "../cities/city";

/** Everything that sets one car apart from another. Coordinates: +X is the car's left, +Z its nose, meters from its centre on the ground. */
export interface CarSpec {
  /** Name of its object in the scene. */
  object: string;
  name: string;
  persian: string;
  /** Axle positions along the car, and the rolling radius of the wheels. */
  axles: [rear: number, front: number];
  wheelRadius: number;
  /** m/s and m/s². `lock` is the steering angle when parking, in radians, and `lean` how far the body rolls in a corner. */
  speed: number;
  engine: number;
  brakes: number;
  lock: number;
  lean: number;
  /** Sideways pull the tyres stand before they slide, m/s². */
  grip: number;
  /** Springs: swings per second, and how soon they settle, from 0 for never to 1 for at once. */
  springs: { rate: number; damping: number };
  /** Kilograms. Worked out from its size when left out. */
  mass?: number;
  /** Share of the engine that goes to the back and to the front wheels. Front-wheel drive when left out. */
  drive?: [rear: number, front: number];
  /** Pitch of the engine sound. */
  growl: number;
  /** The body is tested against walls as circles of radius `room` along its length. */
  probes: number[];
  room: number;
  /** Boxes to walk around and stand on, bonnet and boot first, then the roof. */
  boxes: { z: number; width: number; depth: number; top: number }[];
  seat: { x: number; hip: number; z: number };
  wheel: { y: number; z: number; tilt: number; radius: number };
  /** Driver's door: hinge at `front`, latch at `back`, from `low` to `high`, and the slope of the windscreen post above `belt`. */
  door: { front: number; back: number; low: number; belt: number; high: number; slope: number; inner: number; upper: number; hinge: number };
  /** The other doors: gap at the back of the rear ones, which start where the front doors end. Two-door cars have none. */
  rear?: number;
  /** End of the exhaust pipe, and how much it smokes, 0 to 1. */
  exhaust: { x: number; y: number; z: number; smoke: number };
  /** Half the distance between the wheels of one axle. */
  track: number;
  /** Where the wipers turn, how far above the steering wheel, and their length. */
  wiper: { pivots: [number, number]; low: number; length: number };
  /** Dust on the paint to begin with, 0 to 1. */
  dust: number;
  /** Where the driver stands to use the door, and the size of the headlamp pool. */
  step: { x: number; z: number };
  nose: number;
  /** Wood on the doors and a sporting steering wheel. */
  wood?: boolean;
  /** Height of the floor under the driver's feet, where it is not just above the foot of the door. */
  floor?: number;
  /** Only the driver has a door that opens by hand. */
  sole?: boolean;
  /** Two wheels: no doors, sat astride, and leaning into the bends. */
  bike?: boolean;
}

const HATCHBACK: CarSpec = {
  object: "Parked 206", name: "Peugeot 206", persian: "پژو ۲۰۶", axles: [-1.13, 1.09], wheelRadius: 0.302,
  speed: 15, engine: 4.2, brakes: 9.5, lock: 0.6, lean: 0.0044, grip: 8.4, springs: { rate: 1.7, damping: 0.42 }, growl: 1, probes: [1.02, 0, -1.02], room: 0.86,
  boxes: [{ z: 0, width: 1.62, depth: 3.6, top: 0.95 }, { z: -0.62, width: 1.2, depth: 1.75, top: 1.44 }],
  seat: { x: 0.37, hip: 0.57, z: -0.13 }, wheel: { y: 0.91, z: 0.33, tilt: -0.5, radius: 0.165 },
  door: { front: 0.7, back: -0.06, low: 0.27, belt: 0.93, high: 1.36, slope: 1.05, inner: 0.72, upper: 0.5, hinge: 0.8 }, step: { x: 1.22, z: 0.02 }, nose: 1.8,
  rear: -0.76, exhaust: { x: -0.42, y: 0.24, z: -1.8, smoke: 0.45 }, track: 0.7, wiper: { pivots: [0.5, -0.06], low: 0.06, length: 0.5 }, dust: 0.22,
};
const PAYKAN: CarSpec = {
  object: "Parked Paykan", name: "Paykan", persian: "پیکان", drive: [1, 0], axles: [-1.13, 1.22], wheelRadius: 0.292,
  speed: 13.5, engine: 3.4, brakes: 7.8, lock: 0.56, lean: 0.0072, grip: 6.8, springs: { rate: 1.35, damping: 0.3 }, growl: 0.82, probes: [1.22, 0, -1.25], room: 0.82,
  boxes: [{ z: -0.02, width: 1.54, depth: 4.06, top: 0.93 }, { z: -0.24, width: 1.14, depth: 1.3, top: 1.44 }],
  seat: { x: 0.35, hip: 0.5, z: -0.14 }, wheel: { y: 0.9, z: 0.34, tilt: -0.42, radius: 0.185 },
  door: { front: 0.68, back: -0.2, low: 0.27, belt: 0.92, high: 1.365, slope: 0.92, inner: 0.7, upper: 0.52, hinge: 0.765 }, step: { x: 1.18, z: -0.06 }, nose: 2.02,
  rear: -0.86, exhaust: { x: -0.4, y: 0.24, z: -2.08, smoke: 1 }, track: 0.67, wiper: { pivots: [0.46, -0.02], low: 0.07, length: 0.4 }, dust: 0.38,
};
const PATROL: CarSpec = {
  object: "Parked Patrol", name: "Nissan Patrol", persian: "نیسان پاترول", mass: 1900, drive: [0.5, 0.5], axles: [-1.3, 1.46], wheelRadius: 0.37,
  speed: 12.5, engine: 3.7, brakes: 7.4, lock: 0.52, lean: 0.0088, grip: 6.2, springs: { rate: 1.2, damping: 0.28 }, growl: 0.66, probes: [1.42, 0.05, -1.5], room: 0.9,
  boxes: [{ z: -0.08, width: 1.68, depth: 4.6, top: 1.14 }, { z: -0.82, width: 1.36, depth: 2.7, top: 1.75 }],
  seat: { x: 0.37, hip: 0.84, z: -0.02 }, wheel: { y: 1.19, z: 0.44, tilt: -0.5, radius: 0.19 },
  door: { front: 0.8, back: -0.12, low: 0.5, belt: 1.14, high: 1.68, slope: 0.52, inner: 0.74, upper: 0.6, hinge: 0.815 }, step: { x: 1.28, z: 0.04 }, nose: 2.28,
  rear: -0.98, exhaust: { x: -0.52, y: 0.36, z: -2.3, smoke: 0.8 }, track: 0.7, wiper: { pivots: [0.5, 0.0], low: 0.02, length: 0.42 }, dust: 0.45,
};
/** The sporting Paykan: a little quicker and firmer, and kept clean. */
const JAVANAN: CarSpec = { ...PAYKAN, object: "Parked Javanan", name: "Paykan Javanan", persian: "پیکان جوانان", speed: 15, engine: 3.9, lean: 0.0062, grip: 7.2, growl: 0.86, dust: 0.05, exhaust: { ...PAYKAN.exhaust, smoke: 0.5 }, wood: true };
export const GARAGE = { hatchback: HATCHBACK, paykan: PAYKAN, patrol: PATROL, javanan: JAVANAN };

/** Footprints of a car standing at a spot. Its bonnet and roof can be climbed on. */
export function carBlocks({ boxes }: Pick<CarSpec, "boxes">, x: number, z: number, turn: number): Block[] {
  return boxes.map((b) => ({ x: x + Math.sin(turn) * b.z, z: z + Math.cos(turn) * b.z, width: b.width, depth: b.depth, turn, top: b.top }));
}
