import assert from "node:assert/strict";
import { Mesh, MeshStandardMaterial, BoxGeometry, Object3D, Scene, Vector3 } from "three";
import { createServer } from "vite";

/** Gets into and out of every car from all around it, without rendering, and drives each a little. */
const server = await createServer({ server: { middlewareMode: true, hmr: false, watch: null, ws: false }, optimizeDeps: { noDiscovery: true } });
try {
  const load = path => server.ssrLoadModule(path);
  const { createPlayer } = await load("/src/player.ts");
  const { createCharacter } = await load("/src/characters/character.ts");
  const { createVehicle } = await load("/src/vehicles/vehicle.ts");
  const { createDriver } = await load("/src/vehicles/driver.ts");
  const { createBoarding } = await load("/src/vehicles/boarding.ts");
  const { GARAGE } = await load("/src/vehicles/garage.ts");
  const { buildTraffic, KINDS, specFor } = await load("/src/vehicles/fleet.ts");
  const { makeDrivable } = await load("/src/vehicles/takeApart.ts");
  const warn = console.warn;
  console.warn = () => {};
  const rigs = [], scene = new Scene();
  const assets = { person() { const rig = createCharacter({}); rigs.push(rig); scene.add(rig.body); return rig; }, loadGLB: () => Promise.reject(new Error("not needed")) };
  const city = { spawn: [0, 30], blocks: [], bounds: { minX: -4000, maxX: 4000, minZ: -4000, maxZ: 4000 } };
  const cars = Object.values(GARAGE).map((spec, i) => {
    const root = new Object3D(), shell = new Mesh(new BoxGeometry(1.6, 1.2, 3.8, 8, 8, 20).translate(0, 0.8, 0), new MeshStandardMaterial({ name: "Pearl" }));
    root.name = spec.object;
    root.position.set(i * 20, 0, 0);
    root.rotation.y = i;
    root.add(shell);
    scene.add(root);
    return { car: createVehicle(scene, city, spec), spec, shell };
  });
  // The lettering of the taxi is drawn on a canvas, which only a browser has
  const pen = new Proxy({}, { get: () => () => ({ addColorStop() {}, width: 1 }), set: () => true });
  globalThis.document ??= { createElement: () => ({ getContext: () => pen }) };
  // The cars from the fleet, taken apart when somebody uses them
  for (const [i, kind] of Object.keys(KINDS).entries()) {
    const spec = specFor(kind), { root, shell, panes, state } = buildTraffic(kind, 0xffffff, true);
    root.name = spec.object;
    root.position.set(-20 - i * 20, 0, 0);
    root.rotation.y = i;
    makeDrivable(root, shell, panes, state, spec.boxes[1].top);
    scene.add(root);
    const car = createVehicle(scene, city, spec), corners = shell.geometry.attributes.position.count;
    assert(shell.visible && !root.getObjectByName("Door"), `${kind}: in one piece until needed`);
    const start = performance.now();
    car.prepare();
    const took = performance.now() - start, { parts } = root.userData.standing;
    assert(!shell.visible && parts.visible && took < 400, `${kind}: taken apart in ${took.toFixed(0)} ms`);
    // Shut, the parts have every triangle of the whole but the wipers, which are made anew
    let count = 0;
    for (const node of [...parts.children, ...["FL", "FR", "RL", "RR"].flatMap(name => parts.getObjectByName("Wheel" + name)?.children ?? [])]) if (node.isMesh && node.geometry.attributes.hub) count += (node.userData.whole ?? node.geometry).attributes.position.count;
    assert(corners - count >= 0 && corners - count < 400, `${kind}: ${corners - count} corners missing`);
    assert.equal(car.wipers.count, spec.bike ? 0 : 2, `${kind}: wipers on the glass`);
    console.log(`${kind}: taken apart in ${took.toFixed(0)} ms, ${corners / 3} triangles`);
    cars.push({ car, spec });
  }
  const player = createPlayer(assets, city), driver = createDriver(assets, cars.map(({ car }) => car));
  await new Promise(resolve => setTimeout(resolve, 0));
  console.warn = warn;
  const boarding = createBoarding(player, driver), rig = rigs[1];
  player.avoid(cars.flatMap(({ car }) => car.footprint()));
  const palm = (i, out) => rig.elbows[i].localToWorld(out.set(0, -0.31, 0)), at = new Vector3(), was = new Vector3();
  let longest = 0;
  /** Astride a motorcycle: mounted and left from every side, hands on the grips, leaning into the bend and upright again. */
  function bike(car, spec) {
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      player.stepOut(car.point(Math.sin(a), Math.cos(a) * 1.7), a);
      let done = false, time = 0;
      assert(boarding.enter(car, () => { done = true; }), "room beside it");
      for (; !done; time += 1 / 60) { assert(time < 7.5, `${spec.name}: never got on from side ${k}`); boarding.update(1 / 60); }
      longest = Math.max(longest, time);
      driver.show(car);
      let most = 0;
      for (const dx of [0, 1, -1]) {
        for (let i = 0; i < 90; i++) { car.update(1 / 60, { dx, dz: -1, braking: false }); driver.update(1 / 60); }
        // To the right the right side goes down
        if (dx) assert(car.root.rotation.z * dx > 0.1, `${spec.name}: leans ${car.root.rotation.z.toFixed(2)} when steering ${dx}`);
        most = Math.max(most, Math.abs(car.root.rotation.z));
        scene.updateMatrixWorld(true);
        for (const i of [0, 1]) {
          car.root.worldToLocal(palm(i, at));
          assert(Math.hypot(Math.abs(at.x) - 0.36, at.y - 1.1, at.z - 0.25) < 0.16, `${spec.name}: hand ${i} at ${at.toArray().map(v => v.toFixed(2))}`);
        }
      }
      assert(most < 0.62 && car.speed > 7, `${spec.name}: ${car.speed} m/s, leans ${most}`);
      for (let i = 0; i < 300; i++) { car.update(1 / 60, { dx: 0, dz: 0, braking: true }); driver.update(1 / 60); }
      assert(car.speed === 0 && Math.abs(car.root.rotation.z) < 0.01, "stands upright");
      done = false;
      assert(boarding.leave(car, () => { done = true; }), "room to get off");
      for (time = 0; !done; time += 1 / 60) { assert(time < 3); boarding.update(1 / 60); }
      driver.show();
      car.reset();
    }
    assert.equal(car.doorNear(car.point(0.6, 0)), -1, "no doors");
    console.log(`${spec.name}: mounted, ridden and left from all sides`);
  }
  for (const { car, spec, shell } of cars) {
    if (spec.bike) { bike(car, spec); continue; }
    const door = car.root.getObjectByName("Door"), leaves = door.parent.children.filter(node => node.name === "Door");
    assert.equal(leaves.length, spec.sole ? 1 : spec.rear === undefined ? 2 : 4, "doors");
    assert(!door.visible, "drawn in one piece while shut");
    car.swing(0);
    car.tend(1 / 60);
    // The cut leaves every bit of paint: the same area as before, now in two parts
    const area = mesh => { const p = mesh.geometry.attributes.position, a = new Vector3(), b = new Vector3(), c = new Vector3(); let sum = 0; for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); sum += b.cross(c).length() / 2; } return sum; };
    if (shell) {
    const whole = 2 * (1.6 * 1.2 + 1.2 * 3.8 + 1.6 * 3.8), parts = leaves.reduce((sum, { children }) => sum + area(children[0]), area(shell));
    assert(Math.abs(parts - whole) < 0.01 && leaves.every(({ children }) => area(children[0]) > 0.4), `${spec.name}: door cut ${parts.toFixed(2)} of ${whole.toFixed(2)}`);

    car.reset();
    assert(!door.visible && shell.geometry.index, "whole again");
    } else {
      assert(leaves.every(({ children }) => children.length > 3 && area(children[0]) > 0.4), `${spec.name}: doors have paint, glass and lining`);
      car.reset();
    }

    for (const fps of [30, 60]) for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2, spot = car.point(Math.sin(a) * (spec.boxes[0].width / 2 + 0.7), Math.cos(a) * (spec.boxes[0].depth / 2 + 0.7));
      player.stepOut(spot, a);
      let done = false, time = 0, widest = 0, jump = 0;
      assert(boarding.enter(car, () => { done = true; }), "room at the door");
      for (; !done; time += 1 / fps) {
        assert(time < 7.5, `${spec.name}: never got in from side ${k}`);
        const seated = driver.visible;
        was.copy(player.position);
        boarding.update(1 / fps);
        jump = Math.max(jump, player.position.distanceTo(was));
        widest = Math.max(widest, -door.rotation.y);
        if (seated) assert(!player.visible, "one figure at a time");
      }
      longest = Math.max(longest, time);
      assert(jump < 0.75, `${spec.name}: moved ${jump.toFixed(2)} m in one frame from side ${k}`);
      assert(widest > 1 && Math.abs(door.rotation.y) < 1e-6, "door opens and closes");

      // Seated: both hands on the rim, also in a bend, head below the roof
      driver.show(car);
      for (const dx of [0, -1, 1]) {
        for (let i = 0; i < 20; i++) { car.update(1 / 30, { dx, dz: -1, braking: false }); driver.update(1 / 30); }
        scene.updateMatrixWorld(true);
        for (const i of [0, 1]) {
          car.root.worldToLocal(palm(i, at)).sub(new Vector3(spec.seat.x, spec.wheel.y, spec.wheel.z));
          assert(Math.abs(at.length() - spec.wheel.radius) < 0.05, `${spec.name}: hand ${i} is ${at.length().toFixed(2)} m from the hub`);
        }
        const crown = car.root.worldToLocal(rig.head.localToWorld(at.set(0, 0.28, 0))).y;
        assert(crown < spec.boxes[1].top + 0.02, `${spec.name}: head at ${crown.toFixed(2)} m`);
      }
      car.reset();
      done = false;
      assert(boarding.leave(car, () => { done = true; }), "room to get out");
      for (time = 0; !done; time += 1 / fps) { assert(time < 3); boarding.update(1 / fps); }
      driver.show();
      assert(Math.abs(door.rotation.y) < 1e-6, "door closed behind");
    }
    // Each door is found from beside it and opens outwards by hand, without anything left over when closed
    const { front, back } = spec.door;
    for (const [i, [side, z]] of [[1, (front + back) / 2], [-1, (front + back) / 2], [1, (back + spec.rear) / 2], [-1, (back + spec.rear) / 2]].slice(0, leaves.length).entries()) {
      const where = car.point(side * (spec.boxes[0].width / 2 + 0.4), z);
      assert.equal(car.doorNear(where), i, `${spec.name}: door ${i}`);
      assert(!car.swing(i) && car.isOpen(i));
      for (let k = 0; k < 90; k++) car.tend(1 / 60);
      assert(-side * leaves[i].rotation.y > 1 && leaves.every(({ rotation }, k) => k === i || !rotation.y), "only this door opens");
      assert(!car.busy, "comes to rest");
      assert(car.shut() && !car.shut(), "shuts once");
      for (let k = 0; k < 90; k++) car.tend(1 / 60);
      assert(leaves[i].rotation.y === 0 || Object.is(leaves[i].rotation.y, -0), "closes");
    }
    assert.equal(car.doorNear(car.point(6, 0)), -1, "out of reach");
    // Every car drives: speeds up, corners without tipping over, and stops
    car.reset();
    for (let i = 0; i < 180; i++) car.update(1 / 60, { dx: i > 90 ? 1 : 0, dz: -1, braking: false });
    const speed = car.speed, lean = Math.abs(car.root.rotation.z);
    assert(speed > (spec.sole ? 4 : 4.5) && lean > 0.002 && lean < 0.06, `${spec.name}: ${speed} m/s, lean ${lean}`);
    for (let i = 0; i < 240; i++) car.update(1 / 60, { dx: 0, dz: 0, braking: true });
    assert.equal(car.speed, 0);
    assert(car.grime.amount > spec.dust && car.grime.amount < spec.dust + 0.05, "gathers a little dust");
    car.reset();
    assert.equal(car.grime.amount, spec.dust);
    console.log(`${spec.name}: ${(speed * 3.6).toFixed(0)} km/h after 3 s, leans ${(lean * 57.3).toFixed(1)} degrees`);
  }
  console.log("longest way in:", longest.toFixed(1), "s");
  // Nobody gets in through a wall
  const tight = createVehicle(Object.assign(new Scene()).add(Object.assign(new Object3D(), { name: GARAGE.paykan.object })), { ...city, blocks: [{ x: 1.3, z: 0, width: 0.4, depth: 6 }] }, GARAGE.paykan);
  assert(!boarding.enter(tight, () => {}), "blocked door");
  assert(tight.exit().x < 0, "leaves on the free side");
  console.log("PASS");
} finally {
  await server.close();
}
