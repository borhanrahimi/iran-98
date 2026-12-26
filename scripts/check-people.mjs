import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Mesh, MeshStandardMaterial, Object3D, PerspectiveCamera, Scene, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createServer } from "vite";

/** Lets the townspeople live for a few minutes without rendering, then tests their manners and the follow camera. */
const server = await createServer({ server: { middlewareMode: true, hmr: false, watch: null, ws: false }, optimizeDeps: { noDiscovery: true } });
try {
  const { createPeople } = await server.ssrLoadModule("/src/characters/npc.ts");
  const { createCharacter } = await server.ssrLoadModule("/src/characters/character.ts");
  const { createCollider } = await server.ssrLoadModule("/src/collision.ts");
  const { createVehicle } = await server.ssrLoadModule("/src/vehicles/vehicle.ts");
  const { createThirdPersonCamera } = await server.ssrLoadModule("/src/camera.ts");
  const { GARAGE } = await server.ssrLoadModule("/src/vehicles/garage.ts");
  const { shiraz } = await server.ssrLoadModule("/src/cities/shiraz/index.ts");
  const rigs = [], pending = [];
  const assets = {
    person(look, x, z) { const rig = createCharacter(look); rig.body.position.set(x, 0, z); rigs.push(rig); return rig; },
    mesh: geometry => new Mesh(geometry, new MeshStandardMaterial()),
    loadGLB(url) {
      const file = readFile(new URL("../public/" + url, import.meta.url))
        .then(bytes => new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), ""));
      pending.push(file);
      return file;
    },
  };
  const town = createPeople(assets, { ...shiraz, society: undefined }), dt = 1 / 30;
  await Promise.all(pending);
  await new Promise(resolve => setTimeout(resolve, 300));
  assert(rigs.every(rig => rig.body.getObjectByName("FootR")?.isBone), "every person uses an authored model");
  assert.equal(new Set(rigs.map(rig => rig.body.getObjectByName("Chest"))).size, rigs.length, "separate skeletons");

  const figures = shiraz.people.map(({ model }) => model);
  assert.equal(new Set([...figures, shiraz.guide.model, "player/streetwear"]).size, figures.length + 2, "nobody shares a figure");

  // Nobody walks through scenery or each other while the player is elsewhere
  const away = new Vector3(-40, 0, 20), collide = createCollider(shiraz.blocks, 0.12), spot = new Vector3(), slip = new Vector3();
  const start = town.crowd.map(p => p.position.clone()), walked = town.crowd.map(() => 0), last = start.map(p => p.clone());
  let now = 0;
  // Everyone keeps their own hours, so the day is sampled in the morning, afternoon, evening and night
  let hour = 13.7;
  const live = (seconds, player, car, driving, partner) => {
    for (let t = 0; t < seconds; t += dt) town.update(dt, now += dt * 1000, player, driving, car ? [car] : [], partner, town.guide, hour);
  };
  const crowded = {}, strolled = town.crowd.map(() => 0);
  for (hour of [2, 8.5, 13.7, 19.5]) {
   town.reset();
   live(1, away);
   crowded[hour] = town.crowd.filter(p => p.present).length;
   town.crowd.forEach((person, i) => { walked[i] = 0; last[i].copy(person.position); });
   for (let t = 0; t < 90; t += dt) {
    live(dt / 2, away);
    town.crowd.forEach((person, i) => {
      if (!person.present) return;
      walked[i] += person.position.distanceTo(last[i]);
      last[i].copy(person.position);
      if (i && shiraz.people[i - 1].seat) return;
      collide(spot.copy(person.position), spot, slip.set(0, 0, 0));
      assert(spot.distanceTo(person.position) < 1e-6, `person ${i} walks into scenery at ${person.position.x.toFixed(1)}, ${person.position.z.toFixed(1)}`);
      for (const other of town.crowd) assert(other === person || other.position.distanceTo(person.position) > 0.45, `person ${i} touches somebody at ${person.position.x.toFixed(1)}, ${person.position.z.toFixed(1)}`);
    });
   }
   walked.forEach((far, i) => { strolled[i] = Math.max(strolled[i], far); });
  }
  hour = 13.7;
  const strollers = shiraz.people.flatMap(({ route }, i) => route ? i + 1 : []);
  for (const i of strollers) assert(strolled[i] > 40 && strolled[i] < 200, `stroller ${i} walked ${strolled[i].toFixed(0)} m in 90 s`);
  console.log("furthest walk in 90 s:", strollers.map(i => strolled[i].toFixed(0) + " m").join(", "));
  console.log("people about at 2:00, 8:30, 13:42 and 19:30:", Object.values(crowded).join(", "));
  assert(crowded[2] < crowded[8.5] && crowded[8.5] < crowded[13.7], "the streets fill up during the day");

  // Seated people stay on their bench with bent knees, and walkers are heard step by step
  town.reset();
  const sitters = shiraz.people.flatMap(({ seat }, i) => seat ? i + 1 : []);
  assert(sitters.length >= 3, "somebody sits");
  live(4, start[sitters[0]].clone().add(new Vector3(6, 0, 0)));
  for (const i of sitters) {
    if (!town.crowd[i].present) continue;
    assert(town.crowd[i].position.distanceTo(start[i]) < 0.01, `sitter ${i} stays`);
    const joint = name => rigs[i].body.getObjectByName(name).getWorldPosition(new Vector3());
    rigs[i].body.updateWorldMatrix(true, true);
    const thigh = joint("ThighR").sub(joint("ShinR"));
    assert(thigh.y < 0.2 * thigh.length() + 0.1, `sitter ${i}: thigh level`);
  }
  let steps = 0, foot0 = 0;
  const heard = strollers[0];
  for (let t = 0; t < 20; t += dt) { live(dt / 2, town.crowd[heard].position.clone().add(new Vector3(4, 0, 0))); if (town.crowd[heard].tread && !foot0) steps++; foot0 = town.crowd[heard].tread; }
  assert(steps > 8 && steps < 60, `${steps} steps heard in 20 s`);

  // Feet stay planted while someone strolls past
  town.reset();
  const near = new Vector3(), foot = new Vector3(), previous = new Vector3();
  const walker = strollers[0], bone = rigs[walker].body.getObjectByName("FootR");
  near.copy(start[walker]).add(new Vector3(-8, 0, 0));
  live(3, near);
  const slides = [];
  bone.getWorldPosition(previous);
  for (let i = 0; i < 90; i++) {
    live(dt / 2, near);
    rigs[walker].body.updateMatrixWorld(true);
    bone.getWorldPosition(foot);
    if (foot.y < 0.094 && previous.y < 0.094) slides.push(Math.hypot(foot.x - previous.x, foot.z - previous.z) / dt);
    previous.copy(foot);
  }
  slides.sort((a, b) => a - b);
  assert(slides.length > 15 && slides[Math.floor(slides.length * 0.8)] < 0.25, `planted feet slide at ${slides[Math.floor(slides.length * 0.8)]} m/s over ${slides.length} frames`);

  // A walker stops short of the player and of the car
  for (const what of ["player", "car"]) {
    town.reset();
    live(2, away);
    const person = town.crowd[walker], ahead = new Vector3(Math.sin(rigs[walker].body.rotation.y), 0, Math.cos(rigs[walker].body.rotation.y));
    const block = person.position.clone().addScaledVector(ahead, 5);
    let closest = 9;
    for (let t = 0; t < 6; t += dt) {
      if (what === "player") live(dt / 2, block); else live(dt / 2, away, block);
      closest = Math.min(closest, person.position.distanceTo(block));
    }
    assert(closest > (what === "player" ? 0.8 : 2.4) && closest < 3.4, `${what}: closest ${closest.toFixed(2)} m`);
  }

  // Someone spoken to turns round to the speaker, and turns back afterwards
  town.reset();
  const lady = town.crowd[1], turn = rigs[1].body.rotation.y, behind = lady.position.clone().add(new Vector3(0, 0, 1.4));
  assert.equal(town.nearest(behind), lady, "nearest listener");
  const facing = () => Math.cos(rigs[1].body.rotation.y - Math.atan2(behind.x - lady.position.x, behind.z - lady.position.z));
  assert(facing() < 0);
  live(2, behind, undefined, undefined, lady);
  assert(facing() > 0.98, "faces the speaker");
  live(3, away);
  assert(Math.cos(rigs[1].body.rotation.y - turn) > 0.99, "turns back");

  // Residents with a mind of their own act it out near the player: they walk clear of walls, of each other and of cars, sit, talk and change clothes
  {
    const lively = createPeople(assets, shiraz), here = new Vector3(-90, 0, 186), sat = new Set(), talked = new Set(), acted = new Set(), clothes = new Set();
    const van = new Vector3(-94, 0, 400), slides = [];
    let clock = 0, hits = 0, frames = 0, most = 0, jump = 0;
    const was = new Map();
    for (let t = 0; t < 110; t += dt) {
      // Files arrive between the frames
      if (Math.round(t / dt) % 10 === 0) await new Promise(resolve => setTimeout(resolve, 1));
      // A car keeps driving down the street
      van.z = 400 - ((t * 9) % 400);
      lively.update(dt, clock += dt * 1000, here, undefined, [van], undefined, undefined, 10.5 + t / 60);
      const shown = lively.crowd.filter(p => p.self);
      most = Math.max(most, shown.length);
      for (const person of was.keys()) if (!person.self) was.delete(person);
      for (const person of shown) {
        const { self, position } = person, seated = (self.lead ? self.lead.at : self.at)?.seat;
        acted.add(self); clothes.add(self.dress);
        if (person.saying) talked.add(self);
        const before = was.get(person);
        if (before?.self === self) jump = Math.max(jump, before.position.distanceTo(position));
        was.set(person, { self, position: position.clone() });
        if (seated) { sat.add(self); continue; }
        frames++;
        collide(spot.copy(position), spot, slip.set(0, 0, 0));
        if (spot.distanceTo(position) > 0.02 && !self.at && self.path[self.next + 1]) slides.push(`${position.x.toFixed(1)}, ${position.z.toFixed(1)}`);
        for (const other of shown) if (other !== person && other.position.distanceTo(position) < 0.3) hits++;
      }
    }
    console.log(`residents near Zand: up to ${most} at once, ${acted.size} in all, ${sat.size} sat down, ${talked.size} spoke, longest step ${jump.toFixed(2)} m, too close ${(hits / frames * 100).toFixed(2)}%, touching walls ${(slides.length / frames * 100).toFixed(2)}% ${[...new Set(slides)].slice(0, 5).join("; ")}`);
    assert(most > 8 && acted.size > 15, "the street is alive");
    assert(talked.size > 3, "people talk");
    assert(jump < 0.35, "nobody jumps");
    assert(hits / frames < 0.02, "people keep apart");
    assert(slides.length / frames < 0.01, "people keep off walls");
    const someone = lively.crowd.find(p => p.self && !p.self.lead);
    someone.greet();
    assert(someone.greeting && someone.translation && someone.self.met === 1, "a resident answers");
    lively.alarm(someone.position, 4);
    assert(lively.crowd.some(p => p.self?.alert), "a crash turns heads");
  }

  // The car stops at people
  const scene = new Scene(), root = new Object3D();
  root.name = GARAGE.hatchback.object;
  scene.add(root);
  const car = createVehicle(scene, { ...shiraz, blocks: [] }, GARAGE.hatchback), victim = { position: new Vector3(0, 0, -30) };
  car.share([victim]);
  car.place(0, -10, Math.PI);
  let gap = 99;
  for (let t = 0; t < 6; t += dt) { car.update(dt, { dx: 0, dz: -1, braking: false }); gap = Math.min(gap, car.position.distanceTo(victim.position)); }
  assert(gap > 1.15, "car keeps off people: " + gap.toFixed(2));

  // Camera: swings in behind a walker, holds while the mouse moves, looks back, steps its distance
  const view = createThirdPersonCamera(new Scene()), pos = new Vector3(), velocity = new Vector3(3.5, 0, 0);
  assert(view.camera instanceof PerspectiveCamera);
  const settle = (seconds, heading, moving, steer) => {
    for (let t = 0; t < seconds; t += 1 / 60) { steer?.(); view.update(1 / 60); view.trail(heading, moving, 1 / 60); view.follow(pos, 1 / 60); }
  };
  view.reset(pos);
  settle(0.5, Math.PI, new Vector3());
  const opening = view.camera.position.z;
  assert(opening > 3.4 && opening < 3.6, "opening view: " + opening.toFixed(2));
  settle(3, Math.PI / 2, velocity, () => view.rotate(0, 0));
  assert(Math.abs(view.camera.position.x) < 0.5 && view.camera.position.z > opening + 0.7, "mouse in charge, further back");
  settle(12, Math.PI / 2, velocity);
  assert(view.camera.position.x < -3.8, "behind a walker heading +X");
  view.behind(true); settle(0.1, Math.PI / 2, velocity);
  assert(view.camera.position.x > 3.5, "look back");
  view.behind(false); view.cycle(); settle(3, Math.PI / 2, velocity);
  assert(view.camera.position.x < -5.5, "wider view");
  console.log("PASS");
} finally {
  await server.close();
}
