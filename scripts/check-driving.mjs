import assert from "node:assert/strict";
import { BoxGeometry, Mesh, MeshStandardMaterial, Object3D, Scene, Vector3 } from "three";
import { createServer } from "vite";

/** Drives the car on the real street layout without rendering. */
const server = await createServer({ server: { middlewareMode: true, hmr: false, watch: null, ws: false }, optimizeDeps: { noDiscovery: true } });
try {
  const { createVehicle } = await server.ssrLoadModule("/src/vehicles/vehicle.ts");
  const { GARAGE } = await server.ssrLoadModule("/src/vehicles/garage.ts");
  const { shiraz } = await server.ssrLoadModule("/src/cities/shiraz/index.ts");
  const { createCollider } = await server.ssrLoadModule("/src/collision.ts");
  const { CAR } = await server.ssrLoadModule("/src/cities/shiraz/neighborhood.ts");
  const { alongAt, TURN, world } = await server.ssrLoadModule("/src/cities/shiraz/street.ts");
  const scene = new Scene(), root = new Object3D();
  root.name = GARAGE.hatchback.object;
  const [x0, z0] = world(CAR.x, CAR.z);
  root.position.set(x0, 0, z0);
  root.rotation.y = CAR.turn + TURN;
  scene.add(root);
  const car = createVehicle(scene, shiraz, GARAGE.hatchback);
  const idle = { dx: 0, dz: 0, braking: false }, gas = { ...idle, dz: -1 };
  const run = (seconds, input, dt = 1 / 60) => { for (let t = 0; t < seconds - 1e-9; t += dt) car.update(dt, input); };

  // Parked cars stay put; W moves towards the nose; A turns left
  run(1, idle);
  assert(Math.hypot(car.position.x - x0, car.position.z - z0) < 0.02, "parked car clear of its surroundings");
  run(1.5, gas);
  assert(car.speed > 4 && car.position.z < z0 - 2.5, "accelerates forwards");
  const heading = car.heading;
  run(0.4, { ...gas, dx: -1 });
  assert(car.heading > heading + 0.05, "A turns left");

  // Same result at different frame rates
  const ends = [30, 60, 120].map(fps => { car.reset(); run(2, gas, 1 / fps); return car.position.clone(); });
  assert(ends.every(p => p.distanceTo(ends[1]) < 0.12), "frame rate independence");

  // Braking, reversing
  // On the open boulevard, clear of the tree in front of the parking space
  const [bx, bz] = world(-4.75, alongAt(-4.75, -2)), [ax, az] = world(-4.75, alongAt(-4.75, -12));
  car.reset(); car.place(bx, bz, Math.atan2(ax - bx, az - bz)); run(2.5, gas);
  const speed = car.speed, from = car.position.clone();
  run(speed / 9.5 + 0.1, { ...idle, dz: 1 });
  const stop = car.position.distanceTo(from);
  assert(stop < speed * speed / (2 * 9.5) + 0.6, "braking distance " + stop.toFixed(1));
  run(1, { ...idle, dz: 1 });
  assert(car.speed < -1, "reverses after stopping");
  run(3, { ...idle, braking: true });
  assert.equal(car.speed, 0, "handbrake holds");
  console.log("braking from", (speed * 3.6).toFixed(0), "km/h:", stop.toFixed(1), "m");

  // Full speed into the houses at a slow frame rate must not pass through
  for (const [x, z, turn] of [[0, -36, 0], [24, -30, Math.PI / 2], [-6, -70, Math.PI], [8, 17, -0.3]]) {
    car.reset();
    car.place(x, z, turn);
    run(5, gas, 1 / 12);
    const { minX, maxX, minZ, maxZ } = shiraz.bounds;
    assert(car.position.x > minX && car.position.x < maxX && car.position.z > minZ && car.position.z < maxZ, "stays inside the district");
    const probe = car.position.clone();
    car.update(1 / 60, idle);
    assert(probe.distanceTo(car.position) < 0.3, "rests outside walls");
    assert(Math.hypot(car.position.x - x, car.position.z - z) < 45 && Math.abs(car.speed) < 16, "stopped by the wall");
    assert(car.exit(), "room to get out after a crash");
  }

  // One lap of the outer loop each way
  const main = z => world(-3, alongAt(-3, z));
  // Pass the shade tree beside the parking space on its road side
  const wide = z => world(-5.3, alongAt(-5.3, z));
  const lap = [main(-8), main(-20), main(-32), main(-44), main(-56), [main(-68)[0] + 1, -67.5], [main(-70)[0] + 9, -69.4], [0, -69.4], [18, -69.4], [23.2, -66], [23.2, -40], [23.2, 0], [23.2, 12], [18.5, 17.4], [6, 17.4], [0.5, 17], wide(12), wide(5), wide(1)];
  for (const path of [lap, [...lap].reverse()]) {
    const [a, b] = path;
    car.reset();
    car.place(a[0], a[1], Math.atan2(b[0] - a[0], b[1] - a[1]));
    let time = 0, last = 0;
    const hits = [];
    for (const [x, z] of [...path.slice(1), a]) {
      let t = 0;
      while (Math.hypot(x - car.position.x, z - car.position.z) > 2.2) {
        assert((t += 1 / 60) < 30, `stuck near ${car.position.x.toFixed(1)}, ${car.position.z.toFixed(1)} on the way to ${x.toFixed(1)}, ${z.toFixed(1)}`);
        const want = Math.atan2(x - car.position.x, z - car.position.z) - car.heading;
        const error = Math.atan2(Math.sin(want), Math.cos(want));
        // Slow down for corners like a careful driver
        const goal = Math.abs(error) > 0.4 || Math.hypot(x - car.position.x, z - car.position.z) < 7 ? 3 : 7;
        car.update(1 / 60, { dx: Math.max(-1, Math.min(1, -error * 3)), dz: car.speed < goal ? -1 : car.speed > goal + 0.5 ? 1 : 0, braking: false });
        if (car.speed < last - 0.3) hits.push(car.position.toArray().map(v => v.toFixed(1)).join(" "));
        last = car.speed;
      }
      time += t;
    }
    assert.deepEqual(hits, [], "lap without hitting anything");
    console.log("lap", path === lap ? "forward" : "reverse", time.toFixed(0) + " s");
  }

  // Open ground: tyres hold in a gentle bend, run wide in a tight one, and the handbrake brings the tail round
  for (const spec of Object.values(GARAGE)) {
    const yard = new Scene(), shell = new Object3D();
    shell.name = spec.object;
    for (const [name, x, z] of [["FL", .7, spec.axles[1]], ["FR", -.7, spec.axles[1]], ["RL", .7, spec.axles[0]], ["RR", -.7, spec.axles[0]]]) {
      const wheel = new Object3D();
      wheel.name = "Wheel" + name;
      wheel.position.set(x, spec.wheelRadius, z);
      shell.add(wheel);
    }
    yard.add(shell);
    const test = createVehicle(yard, { ...shiraz, road: undefined, blocks: [], bounds: { minX: -999, maxX: 999, minZ: -999, maxZ: 999 } }, spec), hub = new Vector3();
    /** Reaches top speed, then drives `seconds` with `input` and reports the extremes. */
    const stunt = (seconds, input, fps = 60, from = 6) => {
      test.reset();
      for (let t = 0; t < from; t += 1 / fps) test.update(1 / fps, gas);
      const out = { speed: test.speed, slide: 0, skid: 0, pull: 0, lean: 0, lift: 0, turned: test.heading }, last = new Vector3(), v = new Vector3(), was = new Vector3();
      last.copy(test.position);
      for (let t = 0; t < seconds; t += 1 / fps) {
        test.update(1 / fps, input);
        v.copy(test.position).sub(last).multiplyScalar(fps);
        if (t > .25) out.pull = Math.max(out.pull, v.distanceTo(was) * fps);
        was.copy(v);
        last.copy(test.position);
        out.slide = Math.max(out.slide, Math.abs(test.slide));
        out.skid = Math.max(out.skid, test.skid);
        out.lean = Math.max(out.lean, Math.abs(test.root.rotation.z));
        test.root.updateMatrixWorld(true);
        for (const wheel of test.root.children) if (wheel.name.startsWith("Wheel")) out.lift = Math.max(out.lift, Math.abs(wheel.getWorldPosition(hub).y - spec.wheelRadius));
      }
      out.turned = test.heading - out.turned;
      return out;
    };
    const bend = stunt(1.5, { dx: -.3, dz: 0, braking: false }), tight = stunt(2, { dx: -1, dz: -1, braking: false }), brake = stunt(1.6, { dx: -1, dz: 0, braking: true });
    const show = o => Object.entries(o).map(([k, n]) => `${k} ${n.toFixed(2)}`).join(", ");
    console.log(spec.name, "\n  bend ", show(bend), "\n  tight", show(tight), "\n  brake", show(brake));
    assert(bend.slide < .1 && bend.skid < .05, "grips in a gentle bend");
    assert(tight.pull < spec.grip * 1.6, "sideways pull stays within the grip: " + tight.pull);
    assert(brake.slide > 1.5 && brake.skid > .5 && brake.turned > tight.turned * .5, "handbrake turn");
    assert(brake.turned < 3.4, "does not spin like a top: " + brake.turned);
    assert(Math.max(bend.lift, tight.lift, brake.lift) < .008, "wheels stay on the road");
    const ways = [30, 60, 120].map(fps => stunt(1.5, { dx: -1, dz: -1, braking: false }, fps).turned);
    assert(Math.max(...ways) - Math.min(...ways) < .12, "slides alike at any frame rate: " + ways);
    // The springs swing past and come to rest
    for (let t = 0; t < 4; t += 1 / 60) test.update(1 / 60, { ...idle, dz: test.speed > .3 ? 1 : 0 });
    test.park();
    const nose = [];
    for (let i = 0; i < 240; i++) { test.update(1 / 60, i < 60 ? gas : idle); nose.push(test.root.rotation.x); }
    assert(Math.min(...nose) < -.004 && Math.max(...nose.slice(60)) > 0 && Math.abs(nose.at(-1)) < .004, "springs squat, swing back and settle");
  }

  // Kerbs, humps and lawns can be felt
  const { humps } = await server.ssrLoadModule("/src/cities/shiraz/road.ts"), { createRoad, FOOTING } = await server.ssrLoadModule("/src/vehicles/road.ts"), feel = createRoad(shiraz);
  for (const { x, z, top } of humps) assert(Math.abs(feel.bump(x, z) - top) < .01, "a hump lies where it is drawn");
  assert(FOOTING.grass.grip < FOOTING.stone.grip && FOOTING.stone.grip < FOOTING.asphalt.grip, "lawns are slippery");
  const [hump] = humps.slice(4);
  car.reset(); car.place(hump.x + 1, hump.z + 9, Math.PI);
  car.knocks.length = 0;
  let high = 0, tilt = 0;
  for (let i = 0; i < 180; i++) { car.update(1 / 60, gas); high = Math.max(high, car.position.y); tilt = Math.max(tilt, Math.abs(car.root.rotation.x)); }
  assert(car.position.z < hump.z - 3 && high > .015 && tilt > .012 && car.health === 1, `rolls over a hump: ${high.toFixed(3)} m, ${tilt.toFixed(3)} rad`);
  assert(car.knocks.some(({ kind }) => kind === "bump") && !car.knocks.some(({ kind }) => kind === "crash"), "a hump is a bump, not a crash: " + JSON.stringify(car.knocks.map(({ kind, force }) => [kind, force])));
  car.knocks.length = 0;

  // Crashes: a wall dents the car and hurts its engine, a nudge does not, and mending brings back every point of the body
  {
    const yard = new Scene(), pair = [new Object3D(), new Object3D()], skin = [], size = [1.62, .7, 3.6];
    pair.forEach((shell, i) => {
      shell.name = "Test " + i;
      shell.position.set(0, 0, i * 9);
      const mesh = new Mesh(new BoxGeometry(...size, 8, 4, 16).translate(0, .6, 0), new MeshStandardMaterial());
      skin.push(mesh.geometry);
      shell.add(mesh);
      yard.add(shell);
    });
    const city = { ...shiraz, road: undefined, blocks: [{ x: 0, z: -30, width: 60, depth: 1 }], bounds: { minX: -999, maxX: 999, minZ: -999, maxZ: 999 } };
    const [one, two] = pair.map((shell) => createVehicle(yard, city, { ...GARAGE.hatchback, object: shell.name }));
    const fresh = skin[0].getAttribute("position").array.slice();
    one.place(0, -27.5, Math.PI);
    for (let i = 0; i < 40; i++) one.update(1 / 60, gas);
    assert(one.health === 1 && !one.hurt, "leaning on a wall does no harm");
    one.place(0, 0, Math.PI);
    for (let i = 0; i < 300; i++) one.update(1 / 60, gas);
    const moved = skin[0].getAttribute("position").array.reduce((far, v, i) => Math.max(far, Math.abs(v - fresh[i])), 0);
    console.log("wall at full speed: health", one.health.toFixed(2), "deepest dent", moved.toFixed(2), "m, knocks", one.knocks.length);
    assert(one.hurt && one.health < .85 && one.health >= 0 && moved > .08 && moved < .4, "a crash leaves dents");
    assert(one.position.z > -30 + .5 + 1.4, "and stops the car");
    one.repair();
    assert(one.health === 1 && !one.hurt && skin[0].getAttribute("position").array.every((v, i) => v === fresh[i]), "mended like new");

    // Into a parked car: it is pushed along, both are hurt, and no speed appears from nowhere
    for (const car of [one, two]) { car.reset(); car.meet([one.solid, two.solid]); }
    one.place(0, -20, 0); two.place(.5, 0, Math.PI / 2);
    const from = two.position.clone();
    let fast = 0, total = 0;
    for (let i = 0; i < 420; i++) { one.update(1 / 60, i < 200 ? gas : idle); two.coast(1 / 60); fast = Math.max(fast, one.speed); total = Math.max(total, two.position.distanceTo(from)); }
    console.log("into a parked car at", (fast * 3.6).toFixed(0), "km/h: pushed", total.toFixed(1), "m, health", one.health.toFixed(2), two.health.toFixed(2));
    assert(total > .6 && total < 14 && two.hurt && one.hurt && !two.busy, "a parked car is pushed and comes to rest");
    assert(one.position.distanceTo(two.position) > 1.2, "cars do not end up inside each other");
  }

  car.reset();
  assert(Math.hypot(car.position.x - x0, car.position.z - z0) < 1e-6 && car.speed === 0, "reset");
  const door = car.exit().clone(), blocked = new Vector3().copy(door);
  createCollider(car.footprint())(door, blocked, new Vector3());
  assert(blocked.distanceTo(door) < 0.01, "driver steps out clear of the car");
  console.log("PASS");
} finally {
  await server.close();
}
