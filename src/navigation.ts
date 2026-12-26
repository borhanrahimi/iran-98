import type { Block, City } from "./cities/city";

type XZ = [x: number, z: number];
/** Grid step in meters. */
const CELL = 1;

/** Walking and driving directions over the same footprints the player and the car collide with. */
export function createNavigator(city: City) {
  const { minX, maxX, minZ, maxZ } = city.bounds;
  const columns = Math.floor((maxX - minX) / CELL) + 1, rows = Math.floor((maxZ - minZ) / CELL) + 1, size = columns * rows;
  const roads = city.map.filter(({ kind }) => kind === "road").map(({ points }) => points);
  const x = (i: number) => minX + (i % columns) * CELL, z = (i: number) => minZ + Math.floor(i / columns) * CELL;

  /** Cost of each cell: 0 is blocked, 1 is best. */
  function survey(room: number, driving: boolean) {
    const cost = new Uint8Array(size).fill(driving ? 5 : 1);
    if (driving) for (let i = 0; i < size; i++) if (roads.some((road) => inside(road, x(i), z(i)))) cost[i] = 1;
    // Posts thin enough to step around do not close a doorway to someone on foot
    // and low kerbs can be stepped onto
    for (const block of city.blocks ?? []) if (driving || (block.top ?? 1) > 0.2 || block.basin) if (driving || !block.radius || block.radius >= 0.2) stamp(cost, block, room);
    return cost;
  }

  function stamp(cost: Uint8Array, { x: bx, z: bz, radius = 0, width = 0, depth = 0, turn = 0 }: Block, room: number) {
    const far = radius ? radius + room : Math.hypot(width / 2 + room, depth / 2 + room), cos = Math.cos(turn), sin = Math.sin(turn);
    const from = (v: number, low: number) => Math.max(0, Math.ceil((v - far - low) / CELL)), to = (v: number, low: number, n: number) => Math.min(n - 1, Math.floor((v + far - low) / CELL));
    for (let r = from(bz, minZ); r <= to(bz, minZ, rows); r++) for (let c = from(bx, minX); c <= to(bx, minX, columns); c++) {
      const dx = minX + c * CELL - bx, dz = minZ + r * CELL - bz;
      const hit = radius ? Math.hypot(dx, dz) < far : Math.abs(dx * cos - dz * sin) < width / 2 + room && Math.abs(dx * sin + dz * cos) < depth / 2 + room;
      if (hit) cost[r * columns + c] = 0;
    }
  }

  const grids = new Map<boolean, Uint8Array>();
  const best = new Float32Array(size), cameFrom = new Int32Array(size);

  /** Nearest open cell to a point. */
  function snap(cost: Uint8Array, px: number, pz: number) {
    const c = Math.round((px - minX) / CELL), r = Math.round((pz - minZ) / CELL);
    for (let reach = 0; reach < 14; reach++) {
      let found = -1, near = Infinity;
      for (let dr = -reach; dr <= reach; dr++) for (let dc = -reach; dc <= reach; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== reach) continue;
        const cc = c + dc, rr = r + dr;
        if (cc < 0 || rr < 0 || cc >= columns || rr >= rows || !cost[rr * columns + cc]) continue;
        const gap = Math.hypot(minX + cc * CELL - px, minZ + rr * CELL - pz);
        if (gap < near) [near, found] = [gap, rr * columns + cc];
      }
      if (found >= 0) return found;
    }
    return -1;
  }

  /** True when the straight line between two points stays on open cells no dearer than `limit`. */
  function clear(cost: Uint8Array, [ax, az]: XZ, [bx, bz]: XZ, limit: number) {
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / (CELL * 0.4));
    for (let i = 1; i < steps; i++) {
      const t = i / steps, k = Math.round((az + (bz - az) * t - minZ) / CELL) * columns + Math.round((ax + (bx - ax) * t - minX) / CELL);
      if (!cost[k] || cost[k] > limit) return false;
    }
    return true;
  }

  /** Shortest way as world points, ending as near the goal as it can be reached. */
  return function route(from: XZ, to: XZ, driving = false): XZ[] {
    let cost = grids.get(driving);
    if (!cost) grids.set(driving, cost = survey(driving ? 0.95 : 0.35, driving));
    const start = snap(cost, ...from), goal = snap(cost, ...to);
    if (start < 0 || goal < 0) return [from, to];
    best.fill(Infinity);
    best[start] = 0;
    cameFrom[start] = -1;
    const guess = (i: number) => Math.hypot(x(i) - x(goal), z(i) - z(goal));
    const heap = createHeap();
    heap.push(start, guess(start));
    let end = start, nearest = guess(start);
    for (let i = heap.pop(); i >= 0; i = heap.pop()) {
      const left = guess(i);
      if (left < nearest) [nearest, end] = [left, i];
      if (i === goal) break;
      const c = i % columns, r = (i - c) / columns;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const cc = c + dc, rr = r + dr, k = rr * columns + cc;
        if ((!dr && !dc) || cc < 0 || rr < 0 || cc >= columns || rr >= rows || !cost[k]) continue;
        // No squeezing diagonally past a corner
        if (dr && dc && (!cost[r * columns + cc] || !cost[rr * columns + c])) continue;
        const total = best[i] + cost[k] * (dr && dc ? Math.SQRT2 : 1) * CELL;
        if (total >= best[k] - 1e-4) continue;
        best[k] = total;
        cameFrom[k] = i;
        heap.push(k, total + guess(k));
      }
    }
    const cells: number[] = [];
    for (let i = end; i >= 0; i = cameFrom[i]) cells.push(i);
    cells.reverse();
    // Pull the staircase of cells straight wherever the view is clear and no dearer
    const points: XZ[] = [from];
    let anchor: XZ = [x(cells[0]), z(cells[0])], last = anchor, surface = cost[cells[0]];
    for (const i of cells.slice(1)) {
      const here: XZ = [x(i), z(i)];
      // Turn where the road begins or ends, so straight pieces never cut across the pavement
      if (cost[i] !== surface || !clear(cost, anchor, here, surface)) {
        points.push(last);
        anchor = cost[i] === surface ? last : here;
        surface = cost[i];
      }
      last = here;
    }
    points.push(last);
    // The last meter to a spot inside a wall is left out
    if (end === goal && Math.hypot(last[0] - to[0], last[1] - to[1]) < CELL) points.push(to);
    return points;
  };
}

export const lengthOf = (path: XZ[]) => path.reduce((sum, [px, pz], i) => i ? sum + Math.hypot(px - path[i - 1][0], pz - path[i - 1][1]) : 0, 0);

function inside(points: XZ[], px: number, pz: number) {
  let odd = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, az] = points[i], [bx, bz] = points[j];
    if (az > pz !== bz > pz && px < ((bx - ax) * (pz - az)) / (bz - az) + ax) odd = !odd;
  }
  return odd;
}

/** Binary heap of cells, smallest key first. */
function createHeap() {
  const items: number[] = [], keys: number[] = [];
  const swap = (a: number, b: number) => {
    [items[a], items[b]] = [items[b], items[a]];
    [keys[a], keys[b]] = [keys[b], keys[a]];
  };
  return {
    push(item: number, key: number) {
      let i = items.push(item) - 1;
      keys.push(key);
      for (let up = (i - 1) >> 1; i && keys[up] > keys[i]; i = up, up = (i - 1) >> 1) swap(i, up);
    },
    pop() {
      if (!items.length) return -1;
      swap(0, items.length - 1);
      const top = items.pop()!;
      keys.pop();
      for (let i = 0; ;) {
        let low = i;
        for (const k of [2 * i + 1, 2 * i + 2]) if (k < items.length && keys[k] < keys[low]) low = k;
        if (low === i) return top;
        swap(i, low);
        i = low;
      }
    },
  };
}
