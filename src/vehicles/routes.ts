import type { Block, City } from "../cities/city";
import { createCollider } from "../collision";
import { createSurface } from "../footsteps";
import { Vector3 } from "three";

type XZ = [x: number, z: number];
/** Meters between two samples of a route, and between two measurements of the space beside it. */
const STEP = 0.25, ROOM = 1;
/** A closed way through the streets, sampled evenly. */
export interface Route {
  length: number;
  /** x, z of each sample. */
  points: Float32Array;
  /** Signed curvature in 1/m: positive to the left. */
  curve: Float32Array;
}

/** Joins straight pieces into a loop with round corners. */
export function loop(pieces: XZ[][]): Route {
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

/** How far a vehicle of half width `half` can move aside, to the left and to the right, anywhere along the routes of a city. Measured meter by meter as it is asked for. */
export function createRoom({ blocks = [], map }: Pick<City, "blocks" | "map">) {
  const ground = createSurface({ map }), solids = new Map<number, ReturnType<typeof createCollider>>(), known = new Map<Route, Map<number, { left: Float32Array; right: Float32Array }>>();
  const p = new Vector3(), q = new Vector3(), v = new Vector3();
  const free = (route: Route, half: number, distance: number, aside: number) => {
    sampleRoute(route, distance, p, aside);
    q.copy(p);
    solids.get(half)!(p, q, v.set(0, 0, 0));
    if (Math.abs(q.x - p.x) + Math.abs(q.z - p.z) > 1e-4) return false;
    // Both sides of the car must stay on the road
    for (const edge of [-half, half]) { sampleRoute(route, distance, q, aside + edge); if (ground(q.x, q.z) !== "asphalt") return false; }
    return true;
  };
  return (route: Route, half: number, distance: number, aside: number) => {
    if (!solids.has(half)) solids.set(half, createCollider(blocks as Block[], half + 0.12));
    if (!known.has(route)) known.set(route, new Map());
    const n = Math.ceil(route.length / ROOM), measured = known.get(route)!;
    if (!measured.has(half)) measured.set(half, { left: new Float32Array(n).fill(-1), right: new Float32Array(n).fill(-1) });
    const i = Math.floor((((distance % route.length) + route.length) % route.length) / ROOM) % n, side = aside > 0 ? 1 : -1, room = measured.get(half)![aside > 0 ? "left" : "right"];
    if (room[i] < 0) {
      let reach = 0;
      while (reach < 3 && free(route, half, i * ROOM, side * (reach + 0.3))) reach += 0.3;
      room[i] = reach;
    }
    return room[i] >= Math.abs(aside);
  };
}
