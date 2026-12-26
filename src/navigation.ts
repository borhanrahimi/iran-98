import type { Block, City } from "./cities/city";

type XZ = [x: number, z: number];
/** Side of a tile of the overview in steps of the grid. */
const TILE = 8;

/** Walking and driving directions over the same footprints the player and the car collide with. */
// A fixed city can serve the HUD, destination queries and mission tests from one survey.
const surveys = new WeakMap<City, ReturnType<typeof surveyCity>>();
export function createNavigator(city: City) {
  let route = surveys.get(city);
  if (!route) surveys.set(city, route = surveyCity(city));
  return route;
}

function surveyCity(city: City) {
  const { minX, maxX, minZ, maxZ } = city.bounds, { land } = city;
  /** Grid step in meters: coarser in a very large city. */
  const CELL = (maxX - minX) * (maxZ - minZ) > 16e6 ? 2 : 1;
  const columns = Math.floor((maxX - minX) / CELL) + 1, rows = Math.floor((maxZ - minZ) / CELL) + 1, size = columns * rows;
  const roads = city.map.filter(({ kind }) => kind === "road").map(({ points }) => points);
  const paths = city.map.filter(({ kind }) => kind === "paved" || kind === "bazaar").map(({ points }) => points);
  const x = (i: number) => minX + (i % columns) * CELL, z = (i: number) => minZ + Math.floor(i / columns) * CELL;

  /** Cost of each cell: 0 is blocked, 1 is best. */
  function survey(room: number, driving: boolean) {
    const cost = new Uint8Array(size).fill(driving ? 8 : land ? 2 : 1);
    if (driving || land) for (const road of driving ? roads : paths) {
      const xs = road.map(([px]) => px), zs = road.map(([, pz]) => pz), left = Math.max(0, Math.ceil((Math.min(...xs) - minX) / CELL)), right = Math.min(columns - 1, (Math.max(...xs) - minX) / CELL);
      for (let row = Math.max(0, Math.ceil((Math.min(...zs) - minZ) / CELL)); row <= Math.min(rows - 1, (Math.max(...zs) - minZ) / CELL); row++) for (let c = left; c <= right; c++) if (cost[row * columns + c] !== 1 && inside(road, minX + c * CELL, minZ + row * CELL)) cost[row * columns + c] = 1;
    }
    if (driving) for (const lane of city.pedestrian ?? []) stamp(cost, lane, room);
    if (!driving) for (const bay of city.parking ?? []) stamp(cost, bay, 0.95);
    // Thin bollards can stop a walker at the mouth of a narrow lane.
    for (const block of city.blocks ?? []) {
      if (block.span && block.span[1] <= (land?.height(block.x, block.z) ?? 0)) continue;
      if (!driving && (block.top ?? 1) <= 0.2 && !block.basin) continue;
      const post = !driving && block.radius && block.radius < 0.2;
      if (!post || land) stamp(cost, block, post ? 0.41 : room);
    }
    if (land) for (let i = 0; i < size; i++) if (cost[i] && land.barrier(x(i), z(i))) cost[i] = 0;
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

  /**
   * An overview for long ways: patches of equal ground within one tile, and which of them touch.
   * Built from every single cell, so whatever is connected there is connected here.
   */
  function overview(cost: Uint8Array) {
    const patch = new Int32Array(size).fill(-1), px: number[] = [], pz: number[] = [], stack: number[] = [], touching: Set<number>[] = [];
    for (let first = 0; first < size; first++) {
      if (!cost[first] || patch[first] >= 0) continue;
      const id = px.length, tile = tileOf(first);
      let sumX = 0, sumZ = 0, n = 0;
      patch[first] = id;
      stack.push(first);
      while (stack.length) {
        const i = stack.pop()!, c = i % columns;
        sumX += c;
        sumZ += (i - c) / columns;
        n++;
        for (const k of [c ? i - 1 : -1, c < columns - 1 ? i + 1 : -1, i - columns, i + columns]) {
          if (k < 0 || k >= size || patch[k] >= 0 || cost[k] !== cost[first] || tileOf(k) !== tile) continue;
          patch[k] = id;
          stack.push(k);
        }
      }
      px.push(minX + (sumX / n) * CELL);
      pz.push(minZ + (sumZ / n) * CELL);
      touching.push(new Set());
    }
    for (let i = 0; i < size; i++) {
      const a = patch[i];
      if (a < 0) continue;
      for (const k of [(i + 1) % columns ? i + 1 : -1, i + columns]) {
        const b = k < 0 || k >= size ? -1 : patch[k];
        if (b >= 0 && b !== a) { touching[a].add(b); touching[b].add(a); }
      }
    }
    const price = new Uint8Array(px.length);
    for (let i = 0; i < size; i++) if (patch[i] >= 0) price[patch[i]] = cost[i];
    // Patches that hang together share a number
    const region = new Int32Array(px.length).fill(-1);
    for (let first = 0; first < px.length; first++) {
      if (region[first] >= 0) continue;
      region[first] = first;
      stack.push(first);
      while (stack.length) for (const k of touching[stack.pop()!]) if (region[k] < 0) { region[k] = first; stack.push(k); }
    }
    return { patch, px, pz, price, region, touching: touching.map((set) => [...set]) };
  }
  const tilesAcross = Math.ceil(columns / TILE), tileOf = (i: number) => Math.floor((i % columns) / TILE) + Math.floor(i / columns / TILE) * tilesAcross;
  /** Tiles that the present search may enter. */
  const corridor = new Uint8Array(tilesAcross * Math.ceil(rows / TILE));

  /** Opens the tiles along the rough way from one cell to another, or to the reachable ground nearest to it. */
  function outline({ patch, px, pz, price, touching }: ReturnType<typeof overview>, start: number, goal: number) {
    const n = px.length, best = new Float32Array(n).fill(Infinity), cameFrom = new Int32Array(n).fill(-1), from = patch[start], to = patch[goal], heap = createHeap();
    const guess = (i: number) => Math.hypot(px[i] - px[to], pz[i] - pz[to]);
    let end = from, nearest = guess(from);
    best[from] = 0;
    heap.push(from, nearest);
    for (let i = heap.pop(); i >= 0; i = heap.pop()) {
      const left = guess(i);
      if (left < nearest) [nearest, end] = [left, i];
      if (i === to) { end = i; break; }
      for (const k of touching[i]) {
        const total = best[i] + (Math.hypot(px[k] - px[i], pz[k] - pz[i]) * (price[i] + price[k])) / 2;
        if (total >= best[k] - 1e-4) continue;
        best[k] = total;
        cameFrom[k] = i;
        heap.push(k, total + guess(k));
      }
    }
    corridor.fill(0);
    for (let i = end; i >= 0; i = cameFrom[i]) {
      const c = Math.floor((px[i] - minX) / CELL / TILE), r = Math.floor((pz[i] - minZ) / CELL / TILE);
      for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) if (c + dc >= 0 && c + dc < tilesAcross && r + dr >= 0 && (r + dr) * tilesAcross + c + dc < corridor.length) corridor[(r + dr) * tilesAcross + c + dc] = 1;
    }
  }

  const grids = new Map<boolean, { cost: Uint8Array; whole: ReturnType<typeof overview> }>();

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
    let graph = grids.get(driving);
    if (!graph) {
      const cost = survey(driving ? 0.95 : land ? 0.55 : 0.35, driving);
      grids.set(driving, graph = { cost, whole: overview(cost) });
    }
    const { cost, whole } = graph;
    const start = snap(cost, ...from), goal = snap(cost, ...to);
    if (start < 0 || goal < 0) return [from, to];
    const reachable = (cell: number) => cell >= 0 && whole.patch[cell] >= 0 && whole.region[whole.patch[cell]] === whole.region[whole.patch[start]];
    if (driving && !reachable(goal)) {
      // Cars stop where the way on foot leaves the road for good, not at the nearest wall
      const foot = route(from, to);
      for (let i = foot.length - 1; i > 0; i--) {
        const [ax, az] = foot[i], [bx, bz] = foot[i - 1], steps = Math.ceil(Math.hypot(bx - ax, bz - az) / CELL);
        for (let k = 0; k <= steps; k++) {
          const px = ax + ((bx - ax) * k) / steps, pz = az + ((bz - az) * k) / steps, cell = Math.round((pz - minZ) / CELL) * columns + Math.round((px - minX) / CELL);
          if (steps && reachable(cell)) return route(from, [px, pz], true);
        }
      }
    }
    outline(whole, start, goal);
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
        if ((!dr && !dc) || cc < 0 || rr < 0 || cc >= columns || rr >= rows || !cost[k] || !corridor[tileOf(k)]) continue;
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
