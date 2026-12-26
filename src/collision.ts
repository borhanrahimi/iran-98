import type { Vector3 } from "three";
import type { Block, Land } from "./cities/city";

/** Shoulder clearance in meters. */
const BODY = 0.3;
/** Height of a person, who passes below anything higher, and blocks that are solid at every height. */
const TALL = 1.7, ALWAYS: [number, number] = [-Infinity, Infinity];
/** Highest edge that can be walked up without jumping. */
export const STEP = 0.42;

/** Keeps `to` out of people, who move, so their places are read on every call. */
export function createCrowd(people: { position: Vector3 }[], reach: number) {
  return (_from: Vector3, to: Vector3, velocity: Vector3) => {
    for (const { position } of people) {
      // Someone on the roof does not bump into people below
      if (Math.abs(to.y - position.y) > 1.6) continue;
      const dx = to.x - position.x, dz = to.z - position.z, gap = Math.hypot(dx, dz);
      if (gap >= reach) continue;
      const nx = gap ? dx / gap : 1, nz = gap ? dz / gap : 0, into = velocity.x * nx + velocity.z * nz;
      to.x += nx * (reach - gap);
      to.z += nz * (reach - gap);
      if (into < 0) {
        velocity.x -= nx * into;
        velocity.z -= nz * into;
      }
    }
  };
}
export type Footprint = ReturnType<typeof createCrowd>;

type Box = { x: number; z: number; radius: number; w: number; d: number; cos: number; sin: number };
/** Side of the squares in which footprints are looked up, in meters. */
const CELL = 8;
/** Finds everything within `room` of a point, in the order of the list, without going through a whole city. */
function finder<S extends Box>(all: S[], room: number) {
  if (all.length < 40) return () => all;
  const squares = new Map<number, S[]>(), none: S[] = [];
  for (const item of all) {
    const { x, z, radius, w, d, cos, sin } = item;
    const wide = (radius || Math.abs(cos) * w + Math.abs(sin) * d) + room, deep = (radius || Math.abs(sin) * w + Math.abs(cos) * d) + room;
    for (let i = Math.floor((x - wide) / CELL); i <= Math.floor((x + wide) / CELL); i++) for (let j = Math.floor((z - deep) / CELL); j <= Math.floor((z + deep) / CELL); j++) {
      const key = i * 65536 + j, list = squares.get(key);
      if (list) list.push(item);
      else squares.set(key, [item]);
    }
  }
  return (x: number, z: number) => squares.get(Math.floor(x / CELL) * 65536 + Math.floor(z / CELL)) ?? none;
}

/**
 * Pushes the player out of solid footprints, so movement slides along walls and corners.
 * `climb` is how far above the feet a walkable top may be before its sides stop the mover; by default they always do.
 */
export function createCollider(blocks: Block[] = [], body = BODY, climb = -Infinity, land?: Land) {
  const solids = blocks.map(({ x, z, radius = 0, width = 0, depth = 0, turn = 0, top = Infinity, span: [low, high] = ALWAYS }) => ({
    top: top + (land?.height(x, z) ?? 0), low, high, x, z, radius, reach: radius && radius + body, w: width / 2 + body, d: depth / 2 + body, cos: Math.cos(turn), sin: Math.sin(turn),
  }));
  // With room to be pushed from one footprint into the next
  const near = finder(solids, body + 1.5);

  /** Moves `pos` clear of every block and removes the velocity heading into it. */
  function settle(pos: Vector3, velocity: Vector3) {
    let hit = false;
    for (const s of near(pos.x, pos.z)) {
      if (pos.y + climb >= s.top || pos.y + TALL < s.low || pos.y > s.high) continue;
      const dx = pos.x - s.x, dz = pos.z - s.z;
      let nx = 0, nz = 0, push = 0;
      if (s.reach) {
        const gap = Math.hypot(dx, dz);
        if (gap >= s.reach) continue;
        nx = gap ? dx / gap : 1;
        nz = gap ? dz / gap : 0;
        push = s.reach - gap;
      } else {
        const lx = dx * s.cos - dz * s.sin, lz = dx * s.sin + dz * s.cos;
        const ox = s.w - Math.abs(lx), oz = s.d - Math.abs(lz);
        if (ox <= 0 || oz <= 0) continue;
        const ux = ox < oz ? Math.sign(lx) || 1 : 0, uz = ox < oz ? 0 : Math.sign(lz) || 1;
        nx = ux * s.cos + uz * s.sin;
        nz = uz * s.cos - ux * s.sin;
        push = Math.min(ox, oz);
      }
      pos.x += nx * push;
      pos.z += nz * push;
      const into = velocity.x * nx + velocity.z * nz;
      if (into < 0) {
        velocity.x -= nx * into;
        velocity.z -= nz * into;
      }
      hit = true;
    }
    return hit;
  }

  return (from: Vector3, to: Vector3, velocity: Vector3) => {
    const dx = to.x - from.x, dz = to.z - from.z;
    // Short steps stop a sprint on a slow frame from passing through a thin wall
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.25));
    if (steps === 1) {
      settle(to, velocity);
      return;
    }
    const goalX = to.x, goalZ = to.z;
    let hit = false;
    to.set(from.x, to.y, from.z);
    for (let i = 0; i < steps; i++) {
      to.x += dx / steps;
      to.z += dz / steps;
      hit = settle(to, velocity) || hit;
    }
    if (!hit) to.set(goalX, to.y, goalZ);
  };
}

/** Finds the ground under a point: the highest top within a step of height `y`, or the street. */
export function createGround(blocks: Block[] = [], land?: Land) {
  // A little margin, so nobody balances on an edge they are being pushed off
  const EDGE = 0.1;
  const tops = blocks.flatMap(({ x, z, radius = 0, width = 0, depth = 0, turn = 0, top, basin }) =>
    top === undefined ? [] : [{ x, z, radius, w: width / 2, d: depth / 2, cos: Math.cos(turn), sin: Math.sin(turn), top: top + (land?.height(x, z) ?? 0), basin: basin && { ...basin, floor: basin.floor + (land?.height(x, z) ?? 0) } }]);
  const near = finder(tops, EDGE);
  const found = { height: 0, wet: false };
  return (x: number, z: number, y: number) => {
    found.height = land?.height(x, z, y) ?? 0;
    found.wet = false;
    for (const s of near(x, z)) {
      if (s.top > y + STEP && !s.basin) continue;
      const dx = x - s.x, dz = z - s.z;
      if (s.radius) {
        if (s.top > found.height && Math.hypot(dx, dz) < s.radius + EDGE) found.height = s.top;
        continue;
      }
      const inset = Math.min(s.w - Math.abs(dx * s.cos - dz * s.sin), s.d - Math.abs(dx * s.sin + dz * s.cos));
      if (inset < -EDGE) continue;
      if (s.basin && inset > s.basin.rim) {
        found.height = s.basin.floor;
        found.wet = true;
        return found;
      }
      if (s.top > found.height && s.top <= y + STEP) found.height = s.top;
    }
    return found;
  };
}

/** Nobody reaches farther than this, in meters. */
const GRASP = 3;
/** A face the player can climb or kick off: the nearest point of its edge, the way out from it, its height and thickness. */
export interface Ledge { x: number; z: number; nx: number; nz: number; gap: number; top: number; thick: number }

/** Finds the nearest face within `reach` whose top is `low` to `high` above the feet. With a direction, only faces ahead count. */
export function createLedges(blocks: Block[] = [], land?: Land) {
  const faces = blocks.flatMap(({ x, z, radius = 0, width = 0, depth = 0, turn = 0, top = Infinity, span, basin }) =>
    basin || span ? [] : [{ x, z, radius, w: width / 2, d: depth / 2, cos: Math.cos(turn), sin: Math.sin(turn), top: top + (land?.height(x, z) ?? 0) }]);
  const near = finder(faces, GRASP);
  return (pos: Vector3, reach: number, low: number, high: number, dx = 0, dz = 0): Ledge | undefined => {
    let best: Ledge | undefined;
    for (const s of near(pos.x, pos.z)) {
      if (s.top < pos.y + low || s.top > pos.y + high) continue;
      const ax = pos.x - s.x, az = pos.z - s.z;
      let nx = 0, nz = 0, gap = 0, x = 0, z = 0, thick = 0;
      if (s.radius) {
        const far = Math.hypot(ax, az);
        gap = far - s.radius;
        if (gap > reach || far < 0.001) continue;
        nx = ax / far;
        nz = az / far;
        x = s.x + nx * s.radius;
        z = s.z + nz * s.radius;
        thick = s.radius * 2;
      } else {
        const lx = ax * s.cos - az * s.sin, lz = ax * s.sin + az * s.cos, ox = Math.abs(lx) - s.w, oz = Math.abs(lz) - s.d;
        const side = ox > oz;
        gap = side ? ox : oz;
        // Past the corner there is nothing to hold
        if (gap > reach || (side ? oz : ox) > 0.1) continue;
        const ux = side ? Math.sign(lx) || 1 : 0, uz = side ? 0 : Math.sign(lz) || 1;
        const inX = Math.max(0, s.w - 0.12), inZ = Math.max(0, s.d - 0.12);
        const ex = side ? ux * s.w : Math.max(-inX, Math.min(inX, lx)), ez = side ? Math.max(-inZ, Math.min(inZ, lz)) : uz * s.d;
        nx = ux * s.cos + uz * s.sin;
        nz = uz * s.cos - ux * s.sin;
        x = s.x + ex * s.cos + ez * s.sin;
        z = s.z + ez * s.cos - ex * s.sin;
        thick = 2 * (side ? s.w : s.d);
      }
      if (gap < -0.05 || (best && gap >= best.gap) || ((dx || dz) && dx * nx + dz * nz > -0.5)) continue;
      best = { x, z, nx, nz, gap, top: s.top, thick };
    }
    return best;
  };
}
