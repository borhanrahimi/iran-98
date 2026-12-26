import assert from "node:assert/strict";
import { createServer } from "vite";

/** Jumps, climbs, wades and skids through the real footprints, without rendering. */
const server = await createServer({ server: { middlewareMode: true, hmr: false, watch: null, ws: false }, optimizeDeps: { noDiscovery: true } });
try {
  const { createPlayer } = await server.ssrLoadModule("/src/player.ts");
  const { createCharacter } = await server.ssrLoadModule("/src/characters/character.ts");
  const { shiraz } = await server.ssrLoadModule("/src/cities/shiraz/index.ts");
  const { inBazaar } = await server.ssrLoadModule("/src/cities/shiraz/bazaar.ts");
  const warn = console.warn;
  console.warn = () => {};
  const assets = { person: () => createCharacter({}), loadGLB: () => Promise.reject(new Error("not needed")) };
  const player = createPlayer(assets, shiraz), pos = player.position;
  await new Promise(resolve => setTimeout(resolve, 0));
  console.warn = warn;
  const still = { dx: 0, dz: 0, running: false };
  const put = (x, z) => { player.reset(); pos.set(x, 0, z); };
  const run = (seconds, input = still, fps = 60, each) => { for (let i = 0; i < Math.round(seconds * fps); i++) { player.update(1 / fps, input, 0); each?.(); } };
  /** Walks to a point; returns false if something is in the way. */
  const go = (x, z, running = false, jump = false) => {
    for (let i = 0; i < 1500; i++) {
      if (Math.hypot(x - pos.x, z - pos.z) < 0.35) return true;
      player.update(1 / 60, { dx: x - pos.x, dz: z - pos.z, running, jump: jump && i % 60 === 20 }, 0);
      assert(Number.isFinite(pos.y) && pos.y > -0.2, "fell through the ground");
    }
    return false;
  };

  // Jump: same height at any frame rate, one jump per key press, back on the ground
  const peaks = [];
  for (const fps of [20, 30, 60, 144]) {
    put(0, 10);
    let peak = 0, takeoffs = 0, was = false;
    run(2, { ...still, jump: true }, fps, () => { peak = Math.max(peak, pos.y); if (player.motion.airborne && !was) takeoffs++; was = player.motion.airborne; });
    assert.equal(takeoffs, 1, "holding the key jumps once");
    assert.equal(pos.y, 0, "lands on the street");
    peaks.push(peak);
  }
  console.log("jump height (m) at 20, 30, 60 and 144 fps:", peaks.map(p => p.toFixed(2)).join(", "));
  assert(peaks.every(p => p > 0.75 && p < 0.87), "jump height");

  // A press just before landing still counts
  put(0, 10);
  run(1 / 60, { ...still, jump: true });
  while (pos.y > 0.15 || player.motion.rise > 0) run(1 / 60);
  run(1 / 60, { ...still, jump: true });
  run(0.15);
  assert(player.motion.airborne, "early press is remembered");

  // Running builds up and skids; walking stops short
  const stop = running => { put(0, 10); run(0.75, { dx: 0, dz: -1, running }); const speed = player.velocity.length(), z = pos.z; run(1.5); return { speed, slide: z - pos.z }; };
  const walk = stop(false), sprint = stop(true);
  console.log(`walk ${walk.speed.toFixed(1)} m/s stops in ${walk.slide.toFixed(2)} m, run ${sprint.speed.toFixed(1)} m/s in ${sprint.slide.toFixed(2)} m`);
  assert(walk.slide < 0.3 && sprint.slide > 0.7 && sprint.slide < 1.3, "stopping distance");

  // Up the pavilion steps, stopped by the tomb, and down again without a jump
  const { x, z } = { x: 7.9, z: -16 };
  put(x, -8.8);
  assert(go(x, z + 2.2), "climbs the pavilion");
  run(0.6);
  assert(Math.abs(pos.y - 5 * 0.17 * 1.08) < 0.01, "stands on the pavilion floor: " + pos.y);
  assert(!go(x, z, false, true) && Math.abs(pos.z - z) > 1.2, "nobody stands on the tomb");
  let flew = false;
  put(x, -8.8); go(x, z + 2.2);
  for (let i = 0; i < 240 && pos.z < -8.9; i++) { player.update(1 / 60, { dx: 0, dz: 1, running: false }, 0); flew ||= player.motion.airborne; }
  run(0.5);
  assert(!flew && pos.y === 0, "walks down again");

  // Wading: in over the rim, slower in the water, and out again
  put(4.95, 3); assert(go(4.95, -2), "steps into the pool");
  assert(player.wet && pos.y < 0, "wades");
  run(1, { dx: 0, dz: -1, running: true });
  assert(player.velocity.length() < 3.3, "water slows a runner");
  assert(go(7.8, -5) && !player.wet, "steps out");

  // The court stair, walking and running, then the roof and a jump back down
  const court = (a, b) => inBazaar(a, b);
  for (const running of [false, true]) {
    put(...court(-10.2, 50));
    assert(go(...court(-10.2, 60.2), running), "climbs the stair");
    // The body eases up the last stair
    run(0.4);
    assert(pos.y > 4.95, `reaches the top${running ? " running" : ""}: ${pos.y}`);
  }
  assert(go(...court(-11.6, 60)) && go(...court(-11.6, 66)) && go(...court(11.6, 66)) && go(...court(11.6, 49)), "walks round the roof");
  run(0.3);
  assert(Math.abs(pos.y - 5.2) < 0.01, "roof height");
  for (const [a, b] of [[14, 55], [11.6, 44]]) { assert(!go(...court(a, b), true, true), "parapets hold"); go(...court(11.6, 55)); }
  let impact = 0;
  for (let i = 0; i < 300 && !impact; i++) { const [tx, tz] = court(7, 57); player.update(1 / 60, { dx: tx - pos.x, dz: tz - pos.z, running: true }, 0); impact = player.motion.impact; }
  run(0.5);
  assert(impact > 10 && pos.y === 0, "drops into the court");

  // Over the garden wall: jump for the edge, pull up, stand on it, and jump down on the other side. The same at any frame rate.
  const { world } = await server.ssrLoadModule("/src/cities/shiraz/street.ts");
  const beside = shift => world(0.35 + shift, -13), into = Math.cos(0.28), tops = [];
  const hop = { dx: into, dz: -Math.sin(0.28), running: false };
  for (const fps of [20, 60, 144]) {
    put(...beside(-0.9));
    let time = 0;
    run(1 / fps, { ...hop, jump: true }, fps);
    assert(player.climbing, "reaches for the wall");
    while (player.climbing) { run(1 / fps, hop, fps); assert((time += 1 / fps) < 2, "climb ends"); }
    run(0.05, still, fps);
    tops.push(time);
    assert(Math.abs(pos.y - 2.54) < 0.01 && !player.motion.airborne, "stands on the wall: " + pos.y);
  }
  console.log("onto a 2.5 m wall (s) at 20, 60 and 144 fps:", tops.map(t => t.toFixed(2)).join(", "));
  assert(Math.max(...tops) - Math.min(...tops) < 0.06, "climb time");
  let peak = 0;
  run(1, { ...hop, running: true, jump: true }, 60, () => { peak = Math.max(peak, pos.y); });
  run(0.6);
  assert(peak > 3 && pos.y === 0, "jumps off the wall: " + peak);
  // Walking into it without the jump key does nothing
  put(...beside(-0.9)); run(1.5, hop);
  assert(pos.y === 0 && !player.climbing, "walls still stop a walker");

  // A running jump over a planter keeps its speed
  put(2.55, 5); let up = 0;
  for (let i = 0; i < 90 && pos.z > -0.6; i++) { player.update(1 / 60, { dx: 0, dz: -1, running: true, jump: pos.z < 2.6 && pos.z > 2 }, 0); up = Math.max(up, pos.y); }
  assert(up > 0.55 && pos.z < 0 && player.velocity.length() > 3, "vaults the planter");

  // House walls have no edge to hold, but a second press in the air kicks off them, twice at most
  put(25.6, 0); run(0.6, { dx: 1, dz: 0, running: true });
  const press = (seconds, input) => { run(1 / 60, { ...input, jump: true }); run(seconds, input); };
  const house = { dx: 1, dz: 0, running: false };
  put(28.2, 0); run(0.5, house);
  const wallX = pos.x;
  press(0.25, still); press(0.05, still);
  assert(player.motion.airborne && player.velocity.x < -2, "kicks off the wall");
  let highest = 0;
  for (let i = 0; i < 8; i++) press(0.2, { ...house, dx: 1 }), highest = Math.max(highest, pos.y);
  run(1);
  assert(pos.y === 0 && highest < 3.2 && pos.x < wallX + 0.3, "no climbing houses");

  // Parked cars can be climbed, from bonnet or boot to roof
  const { carBlocks, GARAGE } = await server.ssrLoadModule("/src/vehicles/garage.ts");
  for (const spec of Object.values(GARAGE)) {
    player.avoid(carBlocks(spec, 8, 17, 0));
    put(8, 17 + spec.boxes[0].z + spec.boxes[0].depth / 2 + 0.8);
    const ahead = { dx: 0, dz: -1, running: false }, seen = new Set();
    for (let i = 0; i < 300 && (pos.y < spec.boxes[1].top - 0.01 || player.climbing || player.motion.airborne); i++) {
      player.update(1 / 60, { ...ahead, jump: i % 40 === 5 }, 0);
      if (!player.climbing && !player.motion.airborne) seen.add(+pos.y.toFixed(2));
    }
    assert(seen.has(spec.boxes[0].top) && Math.abs(pos.y - spec.boxes[1].top) < 0.02, `${spec.name}: up to the roof ${[...seen]}`);
    run(1.4, { ...ahead, running: true });
    assert.equal(pos.y, 0, "jumps down behind the car");
  }
  player.avoid([]);
  console.log("PASS");
} finally {
  await server.close();
}
