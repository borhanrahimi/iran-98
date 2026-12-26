import assert from "node:assert/strict";
import { createServer } from "vite";

/** Lets everybody in the city live through a whole day and checks that they find their own way, their own occupations and something to say. */
const server = await createServer({ server: { middlewareMode: true, hmr: false, watch: null, ws: false }, optimizeDeps: { noDiscovery: true } });
try {
  const { Vector3 } = await import("three");
  const { createSociety } = await server.ssrLoadModule("/src/characters/society.ts");
  const { createCollider } = await server.ssrLoadModule("/src/collision.ts");
  const { createSurface } = await server.ssrLoadModule("/src/footsteps.ts");
  const shiraz = process.argv[2] === "valley" ? (await server.ssrLoadModule("/src/cities/shiraz/valley.ts")).valley : (await server.ssrLoadModule("/src/cities/shiraz/index.ts")).shiraz;
  const ground = createSurface(shiraz), collide = createCollider(shiraz.blocks, 0.24), isRoad = (x, z) => ground(x, z) === "asphalt";
  // The same dice every time
  let seed = 7;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let started = performance.now();
  const town = createSociety(shiraz.society, isRoad, chance), { residents, footways, spots } = town;
  town.update(0, 7);
  console.log(`${residents.length} residents, ${spots.length} of ${shiraz.society.places.length} places, ${footways.nodes.length} corners, ready in ${(performance.now() - started).toFixed(0)} ms`);

  // Nobody has to walk through a wall
  const p = new Vector3(), slip = new Vector3(), bad = [];
  for (const { a, b } of footways.ways) {
    const [[ax, az], [bx, bz]] = [footways.nodes[a], footways.nodes[b]], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.3);
    for (let i = 0; i <= n; i++) {
      const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n;
      collide(p.set(x, shiraz.land?.height(x, z) ?? 0, z), p, slip.set(0, 0, 0));
      if (Math.hypot(p.x - x, p.z - z) > 0.02) { bad.push(`${x.toFixed(1)}, ${z.toFixed(1)}` + (process.env.WHY ? ` (${JSON.stringify(shiraz.blocks.filter((b) => { const c = Math.cos(b.turn ?? 0), s = Math.sin(b.turn ?? 0), dx = x - b.x, dz = z - b.z; return b.radius ? Math.hypot(dx, dz) < b.radius + 0.3 : Math.abs(dx * c - dz * s) < b.width / 2 + 0.3 && Math.abs(dx * s + dz * c) < b.depth / 2 + 0.3; }))})` : "")); break; }
    }
  }
  assert(!bad.length, `${bad.length} ways are blocked, at ${bad.slice(0, 30).join("; ")}`);
  const parts = new Map();
  footways.nodes.forEach(([x, z], i) => parts.set(footways.region[i], [...(parts.get(footways.region[i]) ?? []), `${x.toFixed(0)},${z.toFixed(0)}`]));
  const small = [...parts.values()].sort((a, b) => b.length - a.length).slice(1);
  console.log("parts of the network:", parts.size, small.map((list) => `${list.length} at ${list[0]}`).join("; "));
  assert(small.reduce((n, list) => n + list.length, 0) < footways.nodes.length * 0.12, "the pavements hang together");
  const lost = [...shiraz.society.places, ...shiraz.society.homes].filter(({ x, z }) => !footways.stop(x, z));
  assert(!lost.length, `no way to ${lost.map(({ doing = "home", x, z }) => `${doing} at ${x.toFixed(0)}, ${z.toFixed(0)}`).join("; ")}`);

  // A day from seven to seven, in steps of half a second
  const table = [], days = residents.map(() => []), last = residents.map(() => undefined), seen = new Set(), still = residents.map(() => 0), was = residents.map((r) => [r.x, r.z]);
  let walked = 0, slowest = 0, worst = 0, conversations = 0;
  const RATE = 1 / 60;
  for (let t = 0, hour = 7; t < 24 * 60 * 2; t++) {
    hour = (hour + 0.5 * RATE) % 24;
    started = performance.now();
    town.update(0.5, hour);
    slowest = Math.max(slowest, performance.now() - started);
    residents.forEach((r, i) => {
      const doing = r.lead ? "along" : r.at?.doing;
      const where = r.at && spots.indexOf(r.at) + (r.at === r.home ? -1 : 0);
      if (doing && doing + where !== last[i]) { last[i] = doing + where; days[i].push(last[i]); }
      if (r.at && r.at !== r.home) seen.add(r.at);
      const step = Math.hypot(r.x - was[i][0], r.z - was[i][1]);
      walked += step;
      worst = Math.max(worst, step);
      was[i] = [r.x, r.z];
      still[i] = r.aim && step < 0.01 ? still[i] + 1 : 0;
      assert(still[i] < 20, `${r.name[1]} is stuck on the way to ${r.aim?.doing} at ${r.x.toFixed(1)}, ${r.z.toFixed(1)}`);
    });
    if (t % 240 === 0) {
      const count = {};
      for (const r of residents) { const key = r.lead ? "along" : r.aim ? "walking" : r.at.doing; count[key] = (count[key] ?? 0) + 1; }
      table.push({ hour: `${Math.round(hour)}:00`, ...count });
      if (t % 960 === 0) {
        // Those who stand close together talk, as they do near the player
        const near = town.near(-157, 100, 90), before = near.filter((r) => r.talk).length;
        town.mingle([...near]);
        conversations += near.filter((r) => r.talk).length - before;
      }
    }
  }
  console.table(table);
  const at = (hour) => table.find((row) => row.hour === `${hour}:00`), out = (row) => residents.length - (row.home ?? 0) - (row.work ?? 0) - (row.school ?? 0);
  assert(at(5).home > residents.length * 0.9, "the city sleeps");
  assert(out(at(11)) > residents.length * 0.25 && out(at(19)) > residents.length * 0.25, "and is out and about by day");
  const kinds = new Set(days.map((day) => day.join())).size, busy = days.filter((day) => new Set(day.map((what) => what.replace(/-?\d+|undefined/, ""))).size > 2).length;
  console.log(`${kinds} different days among ${residents.length} people; ${busy} did three things or more; ${(walked / residents.length).toFixed(0)} m walked each; ${seen.size} places visited; slowest update ${slowest.toFixed(1)} ms`);
  const keepers = residents.filter(({ work }) => work && !work.inside).length;
  // Those who mind a shop all day have less to tell
  assert(kinds > (residents.length - keepers) * 0.95, `hardly two days are alike: ${kinds} among ${residents.length}, ${keepers} of them in shops`);
  assert(worst < 3, `nobody jumps (${worst.toFixed(1)} m)`);
  assert(seen.size > spots.length * 0.5, "most places are used");
  assert(residents.every(({ need }) => Object.values(need).every((n) => n >= 0 && n <= 1)), "needs stay within bounds");
  for (const spot of spots) assert(spot.taken >= 0 && spot.taken <= (spot.room ?? 1), `${spot.taken} people at ${spot.doing}`);

  // Everybody has something to say about it, in both languages
  const said = new Set();
  for (const r of residents) for (let i = 0; i < 2; i++) {
    const [fa, en] = town.greet(r);
    assert(!/[{}]|undefined/.test(fa + en) && /[؀-ۿ]/.test(fa) && !/[؀-ۿ]/.test(en), `${fa} / ${en}`);
    said.add(en);
  }
  console.log(`${said.size} different greetings, for example:`, [...said].filter((_, i) => i % Math.floor(said.size / 6) === 0).join(" | "));
  for (const key of Object.keys({ ...shiraz.society.phrases })) for (const say of shiraz.society.phrases[key]) assert.equal(say.length, 2, key);
  console.log("conversations begun in the park:", conversations);
  // Before the player's eyes there should be company nearly everywhere, but no crush
  town.update(0, 17.5);
  for (const [name, x, z] of [["Hafezieh", 0, 10], ["Zand", -150, 170], ["old town", 0, 300], ["west", -400, 100], ["garden quarter", -400, -200], ["east", 300, 100], ["Azadi Park", -157, 90], ["Shah Cheragh", -47, 300], ["Modarres", -200, 430]]) console.log(`within sight at ${name}:`, town.near(x, z, 78).length);
  console.log("PASS");
} finally { await server.close(); }
