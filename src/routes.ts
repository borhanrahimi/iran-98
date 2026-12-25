import type { Block, City } from "./city";
import { createCollider } from "./collision";
import { CROSS, EAST } from "./environment/district";
import { medians } from "./environment/boulevard";
import { alongAt, world, type XZ } from "./environment/street";
import { createSurface } from "./footsteps";
import { Vector3 } from "three";

/** Meters between two samples of a route, and between two measurements of the space beside it. */
const STEP = 0.25, ROOM = 1;
/** Lanes of the main street, across from its axis. Traffic keeps right. */
const NORTHBOUND = -4.75, SOUTHBOUND = -10.75;

/** A closed way through the streets, sampled evenly. */
export interface Route {
  length: number;
  /** x, z of each sample. */
  points: Float32Array;
  /** Signed curvature in 1/m: positive to the left. */
  curve: Float32Array;
}

const lane = (across: number, from: number, to: number): XZ[] => {
  const n = Math.max(2, Math.ceil(Math.abs(to - from) / 1.5));
  return Array.from({ length: n + 1 }, (_, i) => world(across, from + ((to - from) * i) / n));
};
const line = (a: XZ, b: XZ): XZ[] => [a, b];
/** A lane that keeps `wide` meters further out near its two ends, to leave room for turning round. */
const swing = (across: number, wide: number, from: number, to: number): XZ[] => {
  const n = Math.ceil(Math.abs(to - from));
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = Math.max(0, 1 - Math.min(i, n - i) / 13);
    return world(across + wide * t * t * (3 - 2 * t), from + ((to - from) * i) / n);
  });
};

/** Joins straight pieces into a loop with round corners. */
function loop(pieces: XZ[][]): Route {
  const rough: XZ[] = [];
  const heading = ([ax, az]: XZ, [bx, bz]: XZ): XZ => { const d = Math.hypot(bx - ax, bz - az); return [(bx - ax) / d, (bz - az) / d]; };
  pieces.forEach((piece, i) => {
    rough.push(...piece);
    const next = pieces[(i + 1) % pieces.length], a = piece[piece.length - 1], b = next[0];
    const [ux, uz] = heading(piece[piece.length - 2], a), [vx, vz] = heading(b, next[1]), chord = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const angle = Math.acos(Math.max(-1, Math.min(1, ux * vx + uz * vz))), reach = angle < 0.05 ? chord / 3 : (chord * (4 / 3) * Math.tan(angle / 4)) / (2 * Math.sin(angle / 2));
    for (let k = 1; k < 24; k++) {
      const t = k / 24, s = 1 - t, [p, q, r, w] = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t];
      rough.push([0, 1].map((n) => p * a[n] + q * (a[n] + [ux, uz][n] * reach) + r * (b[n] - [vx, vz][n] * reach) + w * b[n]) as XZ);
    }
  });
  const far = [0];
  for (let i = 1; i <= rough.length; i++) far.push(far[i - 1] + Math.hypot(rough[i % rough.length][0] - rough[i - 1][0], rough[i % rough.length][1] - rough[i - 1][1]));
  const total = far[rough.length], n = Math.round(total / STEP), points = new Float32Array(n * 2), curve = new Float32Array(n);
  for (let i = 0, k = 0; i < n; i++) {
    const d = (i * total) / n;
    while (far[k + 1] < d) k++;
    const t = (d - far[k]) / (far[k + 1] - far[k]), a = rough[k], b = rough[(k + 1) % rough.length];
    points[i * 2] = a[0] + (b[0] - a[0]) * t;
    points[i * 2 + 1] = a[1] + (b[1] - a[1]) * t;
  }
  const wide = 6;
  for (let i = 0; i < n; i++) {
    const at = (k: number) => { const j = ((i + k + n) % n) * 2; return [points[j], points[j + 1]]; }, [a, b, c] = [at(-wide), at(0), at(wide)];
    const turn = Math.atan2(c[0] - b[0], c[1] - b[1]) - Math.atan2(b[0] - a[0], b[1] - a[1]);
    curve[i] = Math.atan2(Math.sin(turn), Math.cos(turn)) / (wide * STEP);
  }
  return { length: total, points, curve };
}

const [south, middle, north] = CROSS;
/** World z of the eastbound lane in a side street, and of the westbound one. */
const eastbound = ([, high]: number[]) => high - 1.75, westbound = ([low]: number[]) => low + 1.75;
const down = EAST[0] + 1.95;
const mainX = (z: number) => world(NORTHBOUND, alongAt(NORTHBOUND, z))[0];
/** Clockwise round one or two blocks: only right turns, so nobody crosses oncoming cars. */
const round = (corner: number[]) => {
  const out = eastbound(corner), home = westbound(south), r = 5;
  return loop([
    lane(NORTHBOUND, alongAt(NORTHBOUND, home - r - 0.5), alongAt(NORTHBOUND, out + r)),
    line([mainX(out) + r + 0.8, out], [down - r, out]),
    line([down, out + r], [down, home - r]),
    line([down - r, home], [mainX(home) + r + 1.2, home]),
  ]);
};
const top = medians[medians.length - 1][1] - 8.5, bottom = medians[0][0] + 1.2;
export const ROUTES = {
  /** Up and down the boulevard, turning at its two open ends. */
  avenue: loop([swing(NORTHBOUND, 1.8, bottom, top), swing(SOUTHBOUND, -1.3, top, bottom)]),
  /** Round the garden. */
  garden: round(middle),
  /** Round both blocks. */
  town: round(north),
};
export type RouteName = keyof typeof ROUTES;

/** Position `aside` meters to the left of a route, `distance` meters along it. */
export function sampleRoute({ points, length }: Route, distance: number, out: Vector3, aside = 0) {
  const n = points.length / 2, t = ((((distance % length) + length) % length) / length) * n, i = Math.floor(t) % n, j = (i + 1) % n, f = t - Math.floor(t);
  const ax = points[i * 2], az = points[i * 2 + 1], dx = points[j * 2] - ax, dz = points[j * 2 + 1] - az;
  out.set(ax + dx * f, -0.02, az + dz * f);
  if (aside) {
    const d = Math.hypot(dx, dz) || 1;
    out.x += (dz / d) * aside;
    out.z -= (dx / d) * aside;
  }
  return out;
}

/** How far a vehicle of half width `half` can move aside, to the left and to the right, at every meter of a route. */
export function measureRoom(route: Route, { blocks = [], map }: Pick<City, "blocks" | "map">, half: number) {
  const solid = createCollider(blocks as Block[], half + 0.12), ground = createSurface({ map }), n = Math.ceil(route.length / ROOM);
  const left = new Float32Array(n), right = new Float32Array(n), p = new Vector3(), q = new Vector3(), v = new Vector3();
  const free = (distance: number, aside: number) => {
    sampleRoute(route, distance, p, aside);
    q.copy(p);
    solid(p, q, v.set(0, 0, 0));
    if (Math.abs(q.x - p.x) + Math.abs(q.z - p.z) > 1e-4) return false;
    // Both sides of the car must stay on the road
    return [-half, half].every((edge) => { sampleRoute(route, distance, q, aside + edge); return ground(q.x, q.z) === "asphalt"; });
  };
  for (let i = 0; i < n; i++) for (const [side, room] of [[1, left], [-1, right]] as const) {
    let reach = 0;
    while (reach < 3 && free(i * ROOM, side * (reach + 0.3))) reach += 0.3;
    room[i] = reach;
  }
  return (distance: number, aside: number) => {
    const i = Math.floor((((distance % route.length) + route.length) % route.length) / ROOM) % n;
    return aside > 0 ? left[i] >= aside : right[i] >= -aside;
  };
}
