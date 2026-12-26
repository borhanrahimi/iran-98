import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createServer } from "vite";

const server = await createServer({ server: { middlewareMode: true, hmr: false, watch: null, ws: false }, optimizeDeps: { noDiscovery: true } });
try {
  const { createPlayer } = await server.ssrLoadModule("/src/player.ts");
  const { createCharacter } = await server.ssrLoadModule("/src/characters/character.ts");
  const rig = createCharacter({});
  let loaded;
  const player = createPlayer({
    person: () => rig,
    loadGLB(url) {
      loaded = readFile(new URL("../public/" + url, import.meta.url))
        .then(bytes => new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), ""));
      return loaded;
    },
  }, { spawn: [0, 0], blocks: [], bounds: { minX: -100, minZ: -100, maxX: 100, maxZ: 100 } });
  await loaded;
  const feet = ["FootR", "FootL"].map(name => rig.body.getObjectByName(name));
  const pos = new Vector3();
  const toe = new Vector3();
  // Compare the same instants as a sharp turn slows into its target heading.
  for (const dx of [-1, 1]) {
    const samples = [];
    for (const fps of [30, 60, 120]) {
      player.reset();
      for (let frame = 1; frame <= fps / 2; frame++) {
        player.update(1 / fps, { dx, dz: 0, running: true }, 0);
        if (frame % (fps / 30) === 0) {
          const index = frame * 30 / fps - 1;
          (samples[index] ??= []).push(player.rotation.y);
        }
      }
    }
    const spread = Math.max(...samples.map(a => Math.max(...a) - Math.min(...a)));
    console.log("Turn spread (degrees)", spread * 180 / Math.PI);
    assert(spread < 1e-8, "turn timing changed with frame rate");
  }
  for (const fps of [30, 60, 120]) for (const running of [false, true]) {
    player.reset();
    const input = { dx: 0, dz: -1, running };
    const contacts = [[], []];
    for (let frame = 0; frame < fps * 6; frame++) {
      player.update(1 / fps, input, 0);
      for (const [i, foot] of feet.entries()) {
        foot.getWorldPosition(pos);
        toe.set(0, -.089, .19).applyMatrix4(foot.matrixWorld);
        assert(toe.y >= -.002, "toe below ground");
        if (frame < fps || Math.abs(pos.y - .09) > .003) continue;
        const last = contacts[i].at(-1);
        if (!last || last.end !== frame - 1) contacts[i].push({ start: frame, end: frame, min: pos.z, max: pos.z });
        else {
          last.end = frame;
          last.min = Math.min(last.min, pos.z);
          last.max = Math.max(last.max, pos.z);
        }
      }
    }
    const spans = contacts.flat().filter(c => c.end > c.start);
    const drift = Math.max(0, ...spans.map(c => c.max - c.min));
    assert(contacts.every(steps => steps.filter(c => c.end > c.start).length >= 4), "missing stance");
    assert(drift < .012, "excessive stance drift");
    console.log(fps, running ? "sprint" : "walk", spans.length, "contacts, max drift (mm)", (drift * 1000).toFixed(2));
    input.dx = 1;
    input.dz = 0;
    for (let i = 0; i < fps; i++) {
      const yaw = player.rotation.y;
      player.update(1 / fps, input, 0);
      assert(Math.abs(player.rotation.y - yaw) <= 10 / fps + 1e-8, "turn snapped");
    }
    assert(Math.abs(player.rotation.y - Math.PI / 2) < .001, "turn did not finish");
    input.dx = 0;
    for (let i = 0; i < fps * 2; i++) player.update(1 / fps, input, 0);
    for (const foot of feet) {
      foot.getWorldPosition(pos);
      assert(Math.abs(pos.y - .09) < .001, "foot did not settle");
      assert(Math.abs(pos.x - player.position.x) < .06, "feet not aligned at rest");
    }
    player.reset();
    // Setting off, turning about and stopping: a shoe that lies flat does not slide
    const places = feet.map(() => undefined), slips = [];
    let treads = 0;
    for (const [seconds, dx, dz] of [[1.3, 0, -1], [1.2, 1, 0], [1.3, 0, 1], [1.2, -1, -1], [1.5, 0, 0]]) for (let t = 0; t < seconds; t += 1 / fps) {
      player.update(1 / fps, { dx, dz, running }, 0);
      if (player.motion.tread) treads++;
      for (const [i, foot] of feet.entries()) {
        foot.getWorldPosition(pos);
        const down = Math.abs(pos.y - .09) < .002;
        if (down && places[i]) slips.push(Math.hypot(pos.x - places[i].x, pos.z - places[i].z) * fps);
        places[i] = down ? pos.clone() : undefined;
      }
    }
    slips.sort((a, b) => a - b);
    const typical = slips[Math.floor(slips.length * .9)];
    console.log("  through turns: slip of flat shoes (m/s), 90% below", typical.toFixed(3), "worst", slips.at(-1).toFixed(2), "treads", treads);
    assert(typical < .12, "feet slide in turns");
    assert(treads > 10 && treads < 40, "footfalls");
    player.reset();
    assert.equal(player.position.length(), 0);
    assert.equal(player.rotation.y, Math.PI);
  }
} finally {
  await server.close();
}
