import type { City } from "../cities/city";
import { createSurface, type Surface } from "../footsteps";

/** Something in the road that wheels roll over. `width` runs along it, `depth` is the way across it, and `top` its height; a hollow has a negative one. */
export interface Bump { x: number; z: number; width: number; depth: number; turn: number; top: number; round?: boolean }
export interface RoadShape {
  bumps: Bump[];
  /** Height of the bare ground. */
  level(x: number, z: number): number;
}

/** Share of a tyre's grip on each surface, how uneven it is in meters, and how much it slows a car, m/s². */
export const FOOTING: Record<Surface, { grip: number; rough: number; drag: number }> = {
  asphalt: { grip: 1, rough: 0.004, drag: 0 }, stone: { grip: 0.9, rough: 0.009, drag: 0.1 }, grass: { grip: 0.6, rough: 0.022, drag: 0.9 },
};
/** Meters over which a tyre feels an edge before and after it stands on it. */
const ROLL = 0.17;
/** Bumps are looked up in squares of this size. */
const CELL = 4;

/** What a wheel stands on, anywhere in a city. Without a road shape the ground is flat and smooth. */
export function createRoad({ road, map }: Pick<City, "road" | "map">) {
  if (!road) return;
  const cells = new Map<number, (Bump & { cos: number; sin: number })[]>(), key = (i: number, j: number) => i * 4096 + j, surface = createSurface({ map });
  for (const bump of road.bumps) {
    const entry = { ...bump, cos: Math.cos(bump.turn), sin: Math.sin(bump.turn) }, w = bump.width / 2 + ROLL, d = bump.depth / 2 + ROLL;
    const wide = Math.abs(entry.cos) * w + Math.abs(entry.sin) * d, deep = Math.abs(entry.sin) * w + Math.abs(entry.cos) * d;
    for (let i = Math.floor((bump.x - wide) / CELL); i <= Math.floor((bump.x + wide) / CELL); i++) for (let j = Math.floor((bump.z - deep) / CELL); j <= Math.floor((bump.z + deep) / CELL); j++) {
      if (!cells.has(key(i, j))) cells.set(key(i, j), []);
      cells.get(key(i, j))!.push(entry);
    }
  }
  const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  return {
    surface, level: road.level,
    /** Height of kerbs, humps and hollows above the bare ground. */
    bump(x: number, z: number) {
      let up = 0, down = 0;
      const near = cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
      if (near) for (const { x: bx, z: bz, width, depth, top, round, cos, sin } of near) {
        const dx = x - bx, dz = z - bz, along = width / 2 - Math.abs(dx * cos - dz * sin), across = Math.abs(dx * sin + dz * cos);
        // Humps are arched; kerbs have edges the tyre folds round
        const rise = ease((along + ROLL) / ROLL) * (round ? (across < depth / 2 ? Math.cos((across / depth) * Math.PI) : 0) : ease((depth / 2 + ROLL - across) / ROLL)) * top;
        up = Math.max(up, rise);
        down = Math.min(down, rise);
      }
      return up + down;
    },
    /** Unevenness too small to see, from -1 to 1. */
    grain: (x: number, z: number) => 0.5 * Math.sin(x * 2.1 + z * 1.3) * Math.sin(z * 2.7 - x * 0.6) + 0.3 * Math.sin(x * 5.3 - z * 4.1) + 0.2 * Math.sin(z * 9.7 + x * 7.9),
  };
}
export type Road = NonNullable<ReturnType<typeof createRoad>>;
