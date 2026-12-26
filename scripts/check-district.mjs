import assert from "node:assert/strict";
import { createServer } from "vite";

/** Walks both street loops in both directions through the real collision footprints. */
const server = await createServer({ server: { middlewareMode: true, hmr: false, watch: null, ws: false }, optimizeDeps: { noDiscovery: true } });
try {
  const { createPlayer } = await server.ssrLoadModule("/src/player.ts");
  const { createCharacter } = await server.ssrLoadModule("/src/characters/character.ts");
  const { shiraz } = await server.ssrLoadModule("/src/cities/shiraz/index.ts");
  const { alongAt, world } = await server.ssrLoadModule("/src/cities/shiraz/street.ts");
  const warn = console.warn;
  console.warn = () => {};
  const player = createPlayer({ person: () => createCharacter({}), loadGLB: () => Promise.reject(new Error("not needed")) }, shiraz);
  await new Promise(resolve => setTimeout(resolve, 0));
  console.warn = warn;
  // Garden-side pavement of the main street, at world z
  const main = z => world(-0.42, alongAt(-0.42, z));
  const west = (from, to) => Array.from({ length: 9 }, (_, i) => main(from + (to - from) * i / 8));
  const loops = {
    garden: [[0, 10], ...west(2, -32.4), [19.2, -32.4], [19.2, 12.4], [14, 13.4], [9, 13.4], [0, 12.4]],
    houses: [main(-40.4), ...west(-41, -65.9), [19.2, -65.9], [19.2, -40.9], main(-40.9)],
    outer: [[0, 10], ...west(2, -73.8), [28, -73.8], [28, 21.2], [6, 21.6], [1.5, 12.4]],
  };
  for (const [name, loop] of Object.entries(loops)) for (const path of [loop, [...loop].reverse()]) {
    player.reset();
    player.position.set(path[0][0], 0, path[0][1]);
    let metres = 0;
    for (const [x, z] of [...path.slice(1), path[0]]) {
      let steps = 0;
      while (Math.hypot(x - player.position.x, z - player.position.z) > 0.5) {
        assert(++steps < 1500, `${name}: stuck near ${player.position.x.toFixed(1)}, ${player.position.z.toFixed(1)} on the way to ${x.toFixed(1)}, ${z.toFixed(1)}`);
        const before = player.position.clone();
        player.update(0.05, { dx: x - player.position.x, dz: z - player.position.z, running: false }, 0);
        metres += before.distanceTo(player.position);
      }
    }
    console.log(name, path === loop ? "forward" : "reverse", metres.toFixed(0) + " m");
  }
} finally {
  await server.close();
}
