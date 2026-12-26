type XZ = [x: number, z: number];

/** A point to walk to. `cross` when the way there leads over a road. */
export interface Step { x: number; z: number; cross: boolean }
/** Where a place touches the network: the spot itself, and the nearest point of the nearest way. */
export interface Stop { x: number; z: number; way: number; px: number; pz: number }
interface Way { a: number; b: number; long: number; cross: boolean }

/** How close two lines must come to be joined. */
const JOIN = 0.8;
/** Crossing a road counts as this many extra meters, so people do not change sides for nothing. */
const TROUBLE = 6;

/**
 * The pavements, crossings and garden paths of a city as a network of lines, for people who find their own way.
 * Lines are joined where the corner of one touches another and where they cross. `isRoad` tells which stretches cross a road.
 */
export function createFootways(chains: XZ[][], isRoad: (x: number, z: number) => boolean) {
  const nodes: XZ[] = [], ways: Way[] = [], lines: [number, number][] = [];
  const project = (x: number, z: number, [ax, az]: XZ, [bx, bz]: XZ): XZ => {
    const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    return [ax + dx * t, az + dz * t];
  };
  // Corners and lines by the squares they lie in, because a whole city has tens of thousands of them
  const GRID = 8, corners = new Map<number, number[]>(), crossing = new Map<number, number[]>(), at = (x: number, z: number) => Math.floor(x / GRID) * 65536 + Math.floor(z / GRID);
  const file = (map: Map<number, number[]>, k: number, value: number) => { const list = map.get(k); if (list) list.push(value); else map.set(k, [value]); };
  /** Numbers of the squares that a stretch from one point to another may touch. */
  function* squaresOf([ax, az]: XZ, [bx, bz]: XZ, room: number) {
    for (let x = Math.floor((Math.min(ax, bx) - room) / GRID); x <= Math.floor((Math.max(ax, bx) + room) / GRID); x++) for (let z = Math.floor((Math.min(az, bz) - room) / GRID); z <= Math.floor((Math.max(az, bz) + room) / GRID); z++) yield x * 65536 + z;
  }
  /** The node at a point, made by splitting a line if one passes there. */
  function node(x: number, z: number) {
    let same = Infinity;
    for (const k of squaresOf([x, z], [x, z], JOIN)) for (const i of corners.get(k) ?? []) if (i < same && Math.hypot(nodes[i][0] - x, nodes[i][1] - z) < JOIN) same = i;
    if (same < Infinity) return same;
    nodes.push([x, z]);
    file(corners, at(x, z), nodes.length - 1);
    return nodes.length - 1;
  }
  for (const chain of chains) {
    let last = -1;
    for (const [x, z] of chain) {
      const next = node(x, z);
      if (last >= 0 && next !== last) lines.push([last, next]);
      last = next;
    }
  }
  // A corner wherever two lines cross
  lines.forEach(([a, b], n) => {
    const p = nodes[a], q = nodes[b], tried = new Set<number>();
    for (const k of squaresOf(p, q, 0)) {
      for (const other of crossing.get(k) ?? []) {
        if (tried.has(other)) continue;
        tried.add(other);
        const [c, d] = lines[other];
        if (c === a || c === b || d === a || d === b) continue;
        const r = nodes[c], s = nodes[d], ux = q[0] - p[0], uz = q[1] - p[1], vx = s[0] - r[0], vz = s[1] - r[1], turn = ux * vz - uz * vx;
        if (Math.abs(turn) < 1e-6) continue;
        const t = ((r[0] - p[0]) * vz - (r[1] - p[1]) * vx) / turn, u = ((r[0] - p[0]) * uz - (r[1] - p[1]) * ux) / turn;
        if (t > 0 && t < 1 && u > 0 && u < 1) node(p[0] + ux * t, p[1] + uz * t);
      }
      file(crossing, k, n);
    }
  });
  // Split every line at the corners that lie on it
  const known = new Set<number>();
  for (const [a, b] of lines) {
    const [ax, az] = nodes[a], [bx, bz] = nodes[b];
    const near = [...squaresOf(nodes[a], nodes[b], JOIN)].flatMap((k) => corners.get(k) ?? []);
    const on = near.flatMap((i) => {
      const [x, z] = nodes[i];
      if (i === a || i === b || x < Math.min(ax, bx) - JOIN || x > Math.max(ax, bx) + JOIN || z < Math.min(az, bz) - JOIN || z > Math.max(az, bz) + JOIN) return [];
      const [px, pz] = project(x, z, nodes[a], nodes[b]);
      return Math.hypot(px - x, pz - z) < JOIN ? [{ i, t: Math.hypot(px - ax, pz - az) }] : [];
    }).sort((p, q) => p.t - q.t);
    let from = a;
    for (const to of [...on.map(({ i }) => i), b]) {
      const [[x0, z0], [x1, z1]] = [nodes[from], nodes[to]], long = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.ceil(long / 1.2));
      let wet = 0;
      for (let k = 1; k < n; k++) if (isRoad(x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n)) wet++;
      const pair = Math.min(from, to) * 1048576 + Math.max(from, to);
      if (!known.has(pair) && known.add(pair)) ways.push({ a: from, b: to, long, cross: wet > 1 });
      from = to;
    }
  }
  const touching = nodes.map((): number[] => []);
  ways.forEach(({ a, b }, i) => { touching[a].push(i); touching[b].push(i); });
  // Parts of the network that hang together
  const region = new Int32Array(nodes.length).fill(-1);
  nodes.forEach((_, i) => {
    if (region[i] >= 0) return;
    const open = [i];
    region[i] = i;
    for (let k; (k = open.pop()) !== undefined;) for (const w of touching[k]) { const o = ways[w].a === k ? ways[w].b : ways[w].a; if (region[o] < 0) { region[o] = i; open.push(o); } }
  });

  /** Ways by the squares they pass through, to find the nearest one quickly. */
  const CELL = 16, squares = new Map<number, number[]>(), key = (i: number, j: number) => i * 65536 + j;
  ways.forEach(({ a, b }, w) => {
    const [[ax, az], [bx, bz]] = [nodes[a], nodes[b]];
    for (let i = Math.floor(Math.min(ax, bx) / CELL); i <= Math.floor(Math.max(ax, bx) / CELL); i++) for (let j = Math.floor(Math.min(az, bz) / CELL); j <= Math.floor(Math.max(az, bz) / CELL); j++) {
      const list = squares.get(key(i, j));
      if (list) list.push(w);
      else squares.set(key(i, j), [w]);
    }
  });
  /** Joins a place to the network, or nothing if no way comes within reach. */
  function stop(x: number, z: number, reach = CELL): Stop | undefined {
    let found: Stop | undefined, best = reach;
    const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (const way of squares.get(key(i, j)) ?? []) {
      if (ways[way].cross) continue;
      const [px, pz] = project(x, z, nodes[ways[way].a], nodes[ways[way].b]), gap = Math.hypot(px - x, pz - z);
      if (gap < best) { best = gap; found = { x, z, way, px, pz }; }
    }
    return found;
  }

  const cost = new Float64Array(nodes.length), from = new Int32Array(nodes.length), seen = new Uint32Array(nodes.length), shut = new Uint32Array(nodes.length);
  let search = 0;
  const gap = (x: number, z: number, [nx, nz]: XZ) => Math.hypot(nx - x, nz - z);
  /** The shortest way from one place to another, without the starting point. Gives up beyond `most` meters, crossings counted extra. */
  function route(a: Stop, b: Stop, most = Infinity): Step[] | undefined {
    const first = ways[a.way], last = ways[b.way];
    const end = (list: Step[]) => { if (Math.hypot(b.px - b.x, b.pz - b.z) > 0.15) list.push({ x: b.x, z: b.z, cross: false }); return list; };
    if (a.way === b.way) return end([{ x: a.px, z: a.pz, cross: false }, { x: b.px, z: b.pz, cross: false }]);
    if (region[first.a] !== region[last.a]) return;
    search++;
    // A heap with the most promising corner on top; a corner may be in it twice, and the second time is skipped
    const open: number[] = [], hope: number[] = [];
    const push = (n: number, f: number) => {
      let i = open.length;
      for (let up; i && hope[(up = (i - 1) >> 1)] > f; i = up) { open[i] = open[up]; hope[i] = hope[up]; }
      open[i] = n; hope[i] = f;
    };
    const pop = () => {
      const top = open[0], n = open.pop()!, f = hope.pop()!, size = open.length;
      if (size) {
        let i = 0;
        for (let k = 1; k < size; k = 2 * i + 1) { if (k + 1 < size && hope[k + 1] < hope[k]) k++; if (hope[k] >= f) break; open[i] = open[k]; hope[i] = hope[k]; i = k; }
        open[i] = n; hope[i] = f;
      }
      return top;
    };
    const reach = (i: number, price: number, by: number) => {
      if (seen[i] === search && cost[i] <= price) return;
      seen[i] = search;
      cost[i] = price;
      from[i] = by;
      push(i, price + gap(b.px, b.pz, nodes[i]));
    };
    reach(first.a, gap(a.px, a.pz, nodes[first.a]), -1);
    reach(first.b, gap(a.px, a.pz, nodes[first.b]), -1);
    let goal = -1, total = Infinity;
    while (open.length) {
      if (hope[0] >= total || hope[0] > most) break;
      const n = pop();
      if (shut[n] === search) continue;
      shut[n] = search;
      if (n === last.a || n === last.b) { const whole = cost[n] + gap(b.px, b.pz, nodes[n]); if (whole < total) { total = whole; goal = n; } }
      for (const w of touching[n]) { const way = ways[w], o = way.a === n ? way.b : way.a; if (shut[o] !== search) reach(o, cost[n] + way.long + (way.cross ? TROUBLE : 0), n); }
    }
    if (goal < 0) return;
    const list: Step[] = [{ x: b.px, z: b.pz, cross: last.cross }];
    for (let n = goal; n >= 0; n = from[n]) {
      const by = from[n];
      list.push({ x: nodes[n][0], z: nodes[n][1], cross: by < 0 ? first.cross : ways[touching[n].find((w) => ways[w].a === by || ways[w].b === by)!].cross });
    }
    list.push({ x: a.px, z: a.pz, cross: false });
    return end(list.reverse());
  }
  return { nodes, ways, region, stop, route };
}
export type Footways = ReturnType<typeof createFootways>;
