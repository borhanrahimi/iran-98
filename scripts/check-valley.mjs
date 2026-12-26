import assert from "node:assert/strict";
import { Vector3 } from "three";
import { createServer } from "vite";

/** Compares the map with the solid world, then follows its directions on foot and by car. */
const server = await createServer({ server: { middlewareMode: true, hmr: false, watch: null, ws: false }, optimizeDeps: { noDiscovery: true } });
try {
  const { valley: shiraz } = await server.ssrLoadModule("/src/cities/shiraz/valley.ts");
  const { createNavigator, lengthOf } = await server.ssrLoadModule("/src/navigation.ts");
  const { createCollider } = await server.ssrLoadModule("/src/collision.ts");
  const { createPlayer } = await server.ssrLoadModule("/src/player.ts");
  const { createCharacter } = await server.ssrLoadModule("/src/characters/character.ts");
  const { blocks, places, land } = shiraz;
  const { rounds, mains, bridges, riverAt, away } = await server.ssrLoadModule("/src/cities/shiraz/geography.ts");
  const { streets, houses } = await server.ssrLoadModule("/src/cities/shiraz/growth.ts");
  const { createSurface } = await server.ssrLoadModule("/src/footsteps.ts");
  const surface = createSurface(shiraz);
  const { sampleRoute } = await server.ssrLoadModule("/src/vehicles/routes.ts");
  const { STREET, world } = await server.ssrLoadModule("/src/cities/shiraz/street.ts");
  for (let z = STREET.from - 2; z <= STREET.from + 4; z += 0.2) {
    assert.equal(surface(...world(-5, z)), "asphalt", "gap leaving Hafezieh");
  }
  // The hotel and the Arg stand once, at their new sites, and leave nothing solid where they used to be
  const { SITES, offSite, placed } = await server.ssrLoadModule("/src/cities/shiraz/geography.ts");
  const { hotelBlocks } = await server.ssrLoadModule("/src/cities/shiraz/hotel.ts"), { fortBlocks } = await server.ssrLoadModule("/src/cities/shiraz/arg.ts");
  for (const [site, own] of [[SITES.hotel, hotelBlocks], [SITES.arg, fortBlocks]]) {
    const stands = placed.find(p => p.name === site.name);
    for (const { x, z, width, depth, radius } of own) {
      const same = b => b.width === width && b.depth === depth && b.radius === radius;
      assert(!blocks.some(b => same(b) && Math.hypot(b.x - x, b.z - z) < 0.01), site.name + " is still solid at its old place");
    }
    assert.equal(blocks.filter(b => own.some(o => o.width === b.width && o.depth === b.depth && o.radius === b.radius && (b.width ?? b.radius) > 3) && offSite(stands, b.x, b.z) < 1).length, own.filter(o => (o.width ?? o.radius) > 3).length, site.name + " is complete at its new place");
    assert.equal(places.filter(p => p.name === site.name && offSite(stands, p.x, p.z) < 1).length, 1, site.name + " on the map");
  }
  const lane = new Vector3(), nose = new Vector3(), probe = new Vector3();
  assert(shiraz.pedestrian.length > 0, "pedestrian lanes");
  assert(bridges.length >= 5 && streets.length > 300 && houses.length > 1500);
  console.log(mains.length, "arterials,", streets.length, "side streets,", houses.length, "buildings");
  for (const bridge of bridges) {
    assert(Math.min(...bridge.line.map(p => riverAt(...p))) < 6, bridge.name);
    for (const p of bridge.line) assert(!land.barrier(...p), bridge.name);
  }
  const connected = new Set([mains[0]]);
  for (const road of connected) for (const other of mains) {
    if (connected.has(other)) continue;
    if (road.line.some(([x, z]) => away(other.line, x, z) < road.half + other.half - 1)) connected.add(other);
  }
  assert.deepEqual(mains.filter(w => !connected.has(w)).map(w => w.name), [], "isolated arterials");
  // Test the distance from each road to the oriented rectangles, including between stations.
  const seen = new Set();
  for (const way of [...mains, ...streets]) {
    if (streets.includes(way)) assert(seen.has(String(way.line[0])), "detached side street");
    for (let i = 1; i < way.line.length; i++) {
      const [x, z] = way.line[i - 1], [u, v] = way.line[i];
      const n = Math.ceil(Math.hypot(u - x, v - z) * 2);
      for (const h of houses) {
        const reach = Math.hypot(h.width, h.depth) / 2 + way.half + n / 2;
        if (Math.abs(h.x - x) > reach || Math.abs(h.z - z) > reach) continue;
        const c = Math.cos(h.turn), s = Math.sin(h.turn);
        for (let k = 0; k <= n; k++) {
          const dx = x + (u - x) * k / n - h.x, dz = z + (v - z) * k / n - h.z;
          const a = Math.max(0, Math.abs(c * dx - s * dz) - h.width / 2);
          const b = Math.max(0, Math.abs(s * dx + c * dz) - h.depth / 2);
          assert(Math.hypot(a, b) > way.half + 0.25, "house on " + way.name + " near " + [x, z]);
        }
      }
    }
    for (const p of way.line) seen.add(String(p));
  }
  // Nothing solid stands on the asphalt of a main road, and none is steeper than a car can climb.
  const inTheWay = new Set(), steepest = [0, ""];
  for (const { name, line, half } of mains) for (let i = 1; i < line.length; i++) {
    const [x, z] = line[i], grade = Math.abs(land.height(x, z) - land.height(...line[i - 1])) / Math.max(1, Math.hypot(x - line[i - 1][0], z - line[i - 1][1]));
    if (grade > steepest[0]) steepest.splice(0, 2, grade, `${name} at ${x.toFixed(0)}, ${z.toFixed(0)}`);
    if (rounds.some(r => Math.hypot(r.x - x, r.z - z) < r.r)) continue;
    for (const b of blocks) {
      const far = half + (b.radius ?? Math.hypot(b.width, b.depth) / 2);
      if (b.top !== undefined || b.span || (b.radius && b.radius < 0.5) || Math.abs(b.x - x) > far || Math.abs(b.z - z) > far) continue;
      const c = Math.cos(b.turn ?? 0), s = Math.sin(b.turn ?? 0), dx = x - b.x, dz = z - b.z;
      const gap = b.radius ? Math.hypot(dx, dz) - b.radius : Math.hypot(Math.max(0, Math.abs(c * dx - s * dz) - b.width / 2), Math.max(0, Math.abs(s * dx + c * dz) - b.depth / 2));
      if (gap < half - 0.6) inTheWay.add(`${name}: ${b.x.toFixed(1)}, ${b.z.toFixed(1)} (${(b.width ?? b.radius).toFixed(1)} x ${(b.depth ?? b.radius).toFixed(1)}) ${placed.find(p => offSite(p, b.x, b.z) < 12)?.name ?? ""}`);
    }
  }
  assert.deepEqual([...inTheWay], [], "solid things on main roads");
  assert(steepest[0] < 0.3, `${steepest[1]} climbs ${(steepest[0] * 100).toFixed(0)}%`);
  console.log("steepest road", (steepest[0] * 100).toFixed(0) + "%", steepest[1]);
  const curb = createCollider(blocks, 0.81);
  const routes = Object.entries(shiraz.traffic.routes), astray = new Set();
  console.log(routes.length, "circuits,", (routes.reduce((sum, [, way]) => sum + way.length, 0) / 1000).toFixed(1), "km for traffic");
  for (const [name, way] of routes) for (let d = 0; d < way.length; d += 0.2) {
    sampleRoute(way, d, lane);
    sampleRoute(way, d + 0.05, nose);
    nose.sub(lane).normalize();
    for (const offset of [-1.4, 0, 1.4]) {
      probe.copy(lane).addScaledVector(nose, offset);
      probe.y = land.height(probe.x, probe.z);
      const before = probe.clone();
      curb(before, probe, new Vector3());
      if (probe.distanceTo(before) > 0.001 || surface(before.x, before.z) !== "asphalt") astray.add(`${name} at ${before.x.toFixed(0)}, ${before.z.toFixed(0)}${probe.distanceTo(before) > 0.001 ? " (solid)" : ""}`);
    }
  }
  assert.deepEqual([...astray], [], "traffic leaves the road");

  const route = createNavigator(shiraz), warn = console.warn;
  console.warn = () => {};
  const player = createPlayer({ person: () => createCharacter({}), loadGLB: () => Promise.reject(new Error("not needed")) }, shiraz);
  await new Promise(resolve => setTimeout(resolve, 0));
  console.warn = warn;
  let slowest = 0, longest = 0;
  for (const place of [...places, { name: "Haj Rahim", ...(([x, z]) => ({ x, z }))(shiraz.people.find(({ id }) => id === "rahim").at) }]) {
    player.reset();
    const began = performance.now(), path = route(shiraz.spawn, [place.x, place.z]);
    slowest = Math.max(slowest, performance.now() - began);
    for (const [x, z] of path.slice(1)) {
      let steps = 0;
      const patience = 1200 + 20 * Math.hypot(x - player.position.x, z - player.position.z);
      while (Math.hypot(x - player.position.x, z - player.position.z) > 0.6) {
        assert(++steps < patience, `${place.name}: stuck near ${player.position.x.toFixed(1)}, ${player.position.z.toFixed(1)} on the way to ${x.toFixed(1)}, ${z.toFixed(1)}`);
        player.update(0.05, { dx: x - player.position.x, dz: z - player.position.z, running: false }, 0);
      }
    }
    const left = Math.hypot(player.position.x - place.x, player.position.z - place.z);
    assert(left < 8.5, `${place.name}: directions end ${left.toFixed(1)} m away`);
    longest = Math.max(longest, lengthOf(path));
    console.log(place.name, lengthOf(path).toFixed(0) + " m,", path.length, "points");
  }
  // Every place can be reached by car too, or at least the street before it, from the airport at the other end of the city
  const outer = places.filter(({ name }) => ["Shahid Dastghaib Airport", "Quran Gate", "Eram Garden", "Chamran Grand Hotel", "Arg of Karim Khan", "Tomb of Saadi", "Azadi Park", "Shah Cheragh", "Nasir al-Mulk Mosque"].includes(name)), terminal = places.find(({ icon }) => icon === "airport");
  assert(outer.length >= 6, "the places of the wider city are on the list");
  for (const place of outer) {
    const began = performance.now(), path = route([terminal.x, terminal.z], [place.x, place.z], true), end = path.at(-1);
    slowest = Math.max(slowest, performance.now() - began);
    assert(Math.hypot(end[0] - place.x, end[1] - place.z) < 75, `${place.name}: a car gets no closer than ${end}`);
  }
  assert(longest > 500, "the city is big");
  console.log("PASS", longest.toFixed(0), "m longest walk,", slowest.toFixed(0), "ms including initial survey");
} finally { await server.close(); }
