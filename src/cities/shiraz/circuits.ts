import { loop, type Route } from "../../vehicles/routes";
import { crossed, ways, type Station } from "./arteries";
import { bridgeAt, offSite, placed, rounds } from "./geography";
import type { XZ } from "./street";

// Where traffic drives in the city beyond Hafezieh: up one side of every main road and back on the other. Roundabouts and the
// places built by hand divide a road into several circuits. Drivers move to the circuit that is nearest to the player.

/** Shortest stretch worth driving, and the room to turn before the end of the asphalt, in meters. */
const SHORT = 90, ROOM = 9;
const open = ({ x, z }: Station) => placed.every((s) => offSite(s, x, z) > 8) && rounds.every((r) => Math.hypot(r.x - x, r.z - z) > r.r + 6);

export const circuits: Record<string, Route> = {};
ways.forEach(({ name, at, half, middle }, own) => {
  const lane = middle ? (half + middle) / 2 : half / 2, runs: Station[][] = [[]];
  for (const p of at) if (open(p)) runs[runs.length - 1].push(p); else if (runs[runs.length - 1].length) runs.push([]);
  runs.forEach((run, k) => {
    if (!run.length) return;
    // Where a strip or a wall parts the two directions, drivers turn at a crossing, and never on a bridge
    const clear = ({ x, z }: Station) => !bridgeAt(x, z, 6) && (!middle || crossed(x, z, own, 3)), inner = (p: Station) => Math.min(p.run - run[0].run, run[run.length - 1].run - p.run) > ROOM;
    const from = run.findIndex((p, i) => inner(p) && run.slice(i - 3, i + 1).every(clear)), to = run.reduce((last, p, i) => (inner(p) && run.slice(i, i + 4).every(clear) ? i : last), -1);
    if (from < 0 || to < from || run[to].run - run[from].run < SHORT) return;
    const side = (s: number) => run.slice(from, to + 1).map(({ x, z, rx, rz }): XZ => [x + rx * s, z + rz * s]);
    circuits[k ? `${name} ${k + 1}` : name] = loop([side(lane), side(-lane).reverse()]);
  });
});
