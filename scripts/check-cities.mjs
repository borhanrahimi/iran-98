import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { Vector3 } from "three";
import { createServer } from "vite";

/** Checks that every city in src/cities/index.ts is complete, and that what the cities share knows none of them. */
const root = new URL("../", import.meta.url), file = path => new URL(path, root);
const filesIn = folder => readdirSync(file(folder), { recursive: true }).map(name => `${folder}/${String(name).replaceAll("\\", "/")}`);

// Only the registry may name a city. Everything else has to work for all of them
for (const path of filesIn("src").filter(path => path.endsWith(".ts"))) {
  const own = /^src\/cities\/([^/]+)\//.exec(path)?.[1];
  if (path === "src/cities/index.ts") continue;
  for (const [, from] of readFileSync(file(path), "utf8").matchAll(/(?:from|import\()\s*"(\.[^"]+)"/g)) {
    const target = new URL(from, file(path)).href.slice(root.href.length), city = /^src\/cities\/([^/]+)/.exec(target)?.[1];
    assert(!city || city === "city" || city === own, `${path} depends on the city ${city}`);
  }
}

const server = await createServer({ server: { middlewareMode: true, hmr: false, watch: null, ws: false }, optimizeDeps: { noDiscovery: true } });
try {
  const { flightsFrom, flightTo } = await server.ssrLoadModule("/src/travel.ts"), { createCollider } = await server.ssrLoadModule("/src/collision.ts");
  const isFree = (blocks, x, z) => { const to = new Vector3(x, 0, z); createCollider(blocks)(to.clone(), to, new Vector3()); return Math.hypot(to.x - x, to.z - z) < 1e-6; };
  const { CITIES } = await server.ssrLoadModule("/src/cities/index.ts"), codes = new Map(), figures = new Map();
  for (const [id, load] of Object.entries(CITIES)) {
    const city = await load(), say = text => `${id}: ${text}`, { guide, people = [], conversations = {}, traffic, plates, bounds, spawn, mission, cars = [], airport, blocks } = city;
    assert(city.name && city.persian && city.label, say("name, persian and label"));
    assert(spawn[0] > bounds.minX && spawn[0] < bounds.maxX && spawn[1] > bounds.minZ && spawn[1] < bounds.maxZ, say("the player starts inside the bounds"));

    // Plates belong to one region only
    assert(plates.codes.length, say("needs plate codes"));
    for (const code of plates.codes) {
      assert(Number.isInteger(code) && code > 9 && code < 100, say(`plate code ${code}`));
      assert(!codes.has(code), say(`plate code ${code} belongs to ${codes.get(code)}`));
      codes.set(code, id);
    }

    // Its people live in its own folder, and nobody turns up twice
    for (const { model } of [guide, ...people]) {
      assert(model.startsWith(`${id}/`), say(`${model} should be in the folder of the city`));
      assert(existsSync(file(`public/models/characters/${model}.glb`)), say(`${model}.glb is missing. Make it with scripts/author-player.py`));
      assert(!figures.has(model), say(`${model} appears twice`));
      figures.set(model, id);
    }
    for (const { model, talk } of people) if (talk) assert(conversations[talk.about], say(`${model} takes part in "${talk.about}", which is not in the conversations`));
    for (const name of Object.keys(conversations)) for (const part of [0, 1]) assert(people.some(({ talk }) => talk?.about === name && talk.part === part), say(`nobody speaks part ${part} of "${name}"`));
    const known = new Set(["guide", ...people.flatMap(({ id }) => id ?? [])]);
    for (const { who } of mission.steps) assert(known.has(who), say(`the mission looks for ${who}`));

    // Whoever lands or leaves by plane stands on free ground inside the city, and somebody works at the desk
    if (airport) {
      for (const [x, z] of [airport.desk, airport.arrival]) assert(x > bounds.minX && x < bounds.maxX && z > bounds.minZ && z < bounds.maxZ && isFree(blocks, x, z), say(`nobody can stand at ${x}, ${z} in the airport`));
      assert(people.some(({ at }) => Math.hypot(at[0] - airport.desk[0], at[1] - airport.desk[1]) < 4), say("nobody works at the check-in desk"));
      const flights = flightsFrom(city);
      assert(flights.length && flights.every((flight) => flight.name !== city.name && flight.open === Object.hasOwn(CITIES, flight.id)), say("only cities that exist can be flown to"));
      assert.equal(flightTo("tehran", "?city=shiraz&quality=low"), "?city=tehran&quality=low&via=air");
    }

    // Shared cars, each named once
    assert.equal(new Set(cars.map(({ object }) => object)).size, cars.length, say("every drivable car needs its own object"));
    for (const { kind, route, start } of traffic?.drivers ?? []) assert(traffic.routes[route] && start >= 0 && start <= 1, say(`the ${kind} takes the route "${route}"`));
    console.log(`${city.name}: plates ${plates.codes.join(", ")}, ${people.length + 1} people, ${Object.keys(conversations).length} conversations, ${cars.length} cars to drive, ${traffic?.drivers.length ?? 0} in traffic`);
  }
  assert(existsSync(file("public/models/characters/player/streetwear.glb")), "the player");
  const unused = filesIn("public/models/characters").filter(path => path.endsWith(".glb") && !path.includes("/player/")).filter(path => !figures.has(path.slice("public/models/characters/".length, -4)));
  if (unused.length) console.log("figures nobody uses:", unused.join(", "));
  console.log("PASS");
} finally {
  await server.close();
}
