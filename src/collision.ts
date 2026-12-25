import type { Vector3 } from "three";
import type { Block } from "./city";

/** Shoulder clearance in meters. */
const BODY = 0.3;

/** Keeps `to` out of people, who move, so their places are read on every call. */
export function createCrowd(people: { position: Vector3 }[], reach: number) {
  return (_from: Vector3, to: Vector3, velocity: Vector3) => {
    for (const { position } of people) {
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

/** Pushes the player out of solid footprints, so movement slides along walls and corners. */
export function createCollider(blocks: Block[] = [], body = BODY) {
  const solids = blocks.map(({ x, z, radius = 0, width = 0, depth = 0, turn = 0 }) => ({
    x, z, reach: radius && radius + body, w: width / 2 + body, d: depth / 2 + body, cos: Math.cos(turn), sin: Math.sin(turn),
  }));

  /** Moves `pos` clear of every block and removes the velocity heading into it. */
  function settle(pos: Vector3, velocity: Vector3) {
    let hit = false;
    for (const s of solids) {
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
    to.set(from.x, 0, from.z);
    for (let i = 0; i < steps; i++) {
      to.x += dx / steps;
      to.z += dz / steps;
      hit = settle(to, velocity) || hit;
    }
    if (!hit) to.set(goalX, 0, goalZ);
  };
}
