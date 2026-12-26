import assert from "node:assert/strict";
import { Vector3 } from "three";
import { createServer } from "vite";

/** Compares the map with the solid world, then follows its directions on foot and by car. */
const server = await createServer({ server: { middlewareMode: true, hmr: false, watch: null, ws: false }, optimizeDeps: { noDiscovery: true } });
try {
  const { shiraz } = await server.ssrLoadModule("/src/cities/shiraz/index.ts");
  const { createNavigator, lengthOf } = await server.ssrLoadModule("/src/navigation.ts");
  const { createCollider } = await server.ssrLoadModule("/src/collision.ts");
  const { createPlayer } = await server.ssrLoadModule("/src/player.ts");
  const { createCharacter } = await server.ssrLoadModule("/src/characters/character.ts");
  const { blocks, bounds, map, places } = shiraz;
  const inside = (points, x, z) => {
    let odd = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [ax, az] = points[i], [bx, bz] = points[j];
      if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
    }
    return odd;
  };
  // The topmost outline at a point is what the map shows there
  const shown = (x, z) => map.findLast(({ points }) => inside(points, x, z))?.kind;
  const { sampleRoute } = await server.ssrLoadModule("/src/vehicles/routes.ts");
  const lane = new Vector3(), nose = new Vector3(), probe = new Vector3();
  const curb = createCollider(blocks, 0.81);
  for (const [name, way] of Object.entries(shiraz.traffic.routes)) for (let d = 0; d < way.length; d += 0.2) {
    sampleRoute(way, d, lane);
    sampleRoute(way, d + 0.05, nose);
    nose.sub(lane).normalize();
    for (const offset of [-1.4, 0, 1.4]) {
      probe.copy(lane).addScaledVector(nose, offset);
      const before = probe.clone();
      curb(before, probe, new Vector3());
      assert(probe.distanceTo(before) < 0.001 && shown(before.x, before.z) === "road", `traffic on ${name} leaves the road at ${before.x.toFixed(1)}, ${before.z.toFixed(1)}`);
    }
  }
  const solid = createCollider(blocks.filter(b => Math.max(b.width ?? 0, b.depth ?? 0) > 5 && Math.min(b.width ?? 0, b.depth ?? 0) > 1.6), 0);
  const p = new Vector3(), v = new Vector3(), clear = (x, z) => { p.set(x, 0, z); solid(p, p, v.set(0, 0, 0)); return Math.hypot(p.x - x, p.z - z) < 1e-6; };
  // Ground the player can really get to, spreading out from the spawn point
  const walk = createCollider(blocks), key = (x, z) => `${x} ${z}`, reached = new Set([key(...shiraz.spawn)]), open = [shiraz.spawn];
  while (open.length) {
    const [x, z] = open.pop();
    for (const [dx, dz] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) {
      const nx = x + dx, nz = z + dz;
      if (nx < bounds.minX || nx > bounds.maxX || nz < bounds.minZ || nz > bounds.maxZ || reached.has(key(nx, nz))) continue;
      p.set(nx, 0, nz);
      walk(p, p, v.set(0, 0, 0));
      if (Math.hypot(p.x - nx, p.z - nz) > 1e-6) continue;
      reached.add(key(nx, nz));
      open.push([nx, nz]);
    }
  }
  const lost = [...reached].map(k => k.split(" ").map(Number)).filter(([x, z]) => !shown(x, z));
  assert(!lost.length, `${lost.length} reachable points are off the map, for example ${lost[0]}`);
  let agree = 0, total = 0;
  const wrong = new Map();
  for (let x = Math.ceil(bounds.minX); x <= bounds.maxX; x += 0.5) for (let z = Math.ceil(bounds.minZ); z <= bounds.maxZ; z += 0.5) {
    const kind = shown(x, z);
    // Behind the houses nobody can check
    if (!kind || (clear(x, z) && !reached.has(key(x, z)))) continue;
    total++;
    const good = clear(x, z) ? kind !== "building" : kind === "building" || kind === "water" || kind === "landmark";
    if (!good && process.argv.includes("-v") && Math.random() < 0.02) console.log(kind, x, z);
    if (good) agree++; else wrong.set(kind + (clear(x, z) ? " drawn on open ground" : " drawn over a wall"), (wrong.get(kind + (clear(x, z) ? " drawn on open ground" : " drawn over a wall")) ?? 0) + 1);
  }
  console.log(`map agrees with the world at ${(agree / total * 100).toFixed(1)}% of ${total} points`, Object.fromEntries(wrong));
  assert(agree / total > 0.95);

  // Trees, lamps and posts stand beside the traffic, never in it. Roofs of parked cars are not posts. The planted strip is drawn as a park over the road.
  const inTheWay = blocks.filter(({ x, z, radius, width = 0, depth = 0, top = 0 }) => top < 1.3 && (radius ? radius < 1.5 : Math.max(width, depth) < 1.5) && shown(x, z) === "road");
  assert(!inTheWay.length, `${inTheWay.length} obstacles stand in the road, for example at ${inTheWay[0]?.x.toFixed(1)}, ${inTheWay[0]?.z.toFixed(1)}`);

  // Walk to every place on the list
  const route = createNavigator(shiraz), warn = console.warn;
  console.warn = () => {};
  const player = createPlayer({ person: () => createCharacter({}), loadGLB: () => Promise.reject(new Error("not needed")) }, shiraz);
  await new Promise(resolve => setTimeout(resolve, 0));
  console.warn = warn;
  let slowest = 0;
  for (const place of [...places, { name: "Haj Rahim", ...(([x, z]) => ({ x, z }))(shiraz.people.find(({ id }) => id === "rahim").at) }]) {
    player.reset();
    const began = performance.now(), path = route(shiraz.spawn, [place.x, place.z]);
    slowest = Math.max(slowest, performance.now() - began);
    for (const [x, z] of path.slice(1, -1)) {
      let steps = 0;
      while (Math.hypot(x - player.position.x, z - player.position.z) > 0.6) {
        assert(++steps < 1200, `${place.name}: stuck near ${player.position.x.toFixed(1)}, ${player.position.z.toFixed(1)} on the way to ${x.toFixed(1)}, ${z.toFixed(1)}`);
        player.update(0.05, { dx: x - player.position.x, dz: z - player.position.z, running: false }, 0);
      }
    }
    const left = Math.hypot(player.position.x - place.x, player.position.z - place.z);
    assert(left < 8.5, `${place.name}: directions end ${left.toFixed(1)} m away`);
    console.log(place.name, lengthOf(path).toFixed(0) + " m,", path.length, "points");
  }
  // Driving directions keep to the road and stop outside the pedestrian lane
  const gate = places.find(({ name }) => name === "Bazaar Gate"), bazaar = places.find(({ name }) => name === "Vakil Bazaar");
  const drive = route([-11, -12], [bazaar.x, bazaar.z], true), end = drive.at(-1);
  assert(Math.hypot(end[0] - gate.x, end[1] - gate.z) < 6, `car stops at ${end}`);
  let road = 0, count = 0;
  const across = route([-11, -12], [23.5, -50], true);
  for (let i = 1; i < across.length; i++) for (let t = 0; t < 1; t += 0.05) {
    count++;
    if (shown(across[i - 1][0] + (across[i][0] - across[i - 1][0]) * t, across[i - 1][1] + (across[i][1] - across[i - 1][1]) * t) === "road") road++;
  }
  assert(road / count > 0.85, `only ${(road / count * 100).toFixed(0)}% on the road`);
  console.log("car directions on the road:", (road / count * 100).toFixed(0) + "%, slowest search", slowest.toFixed(0) + " ms");
  assert(slowest < 120);
  console.log("PASS");
} finally {
  await server.close();
}
