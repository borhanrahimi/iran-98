import { castNearby } from "./shadows";
import { BackSide, CylinderGeometry, DoubleSide, Mesh, MeshBasicMaterial, type MeshStandardMaterial, MathUtils, Object3D, OctahedronGeometry, PlaneGeometry, ShaderMaterial, type SkinnedMesh, Vector3 } from "three";
import { STROLL, type Motion } from "./animation";
import type { Assets } from "./assets";
import { turnOf } from "./chatter";
import type { City, Person } from "./city";
import { DETAIL_LAYER } from "./environment/kit";
import type { Mood } from "./face";
import { createSurface } from "./footsteps";
import { giveBag, giveFood, givePhone } from "./props";
import { reachFoot, reachHand, SHIN, THIGH } from "./reach";
import { createShirazAnimation } from "./shirazModel";

const { clamp, damp } = MathUtils;
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
/** How far away people notice the player, and how close they must be to talk. */
const NOTICE = 4, TALK = 1.9;
/** Beyond this distance limbs move on every fourth frame only. */
const FAR = 28, GONE = 75;
/** Hidden altogether beyond this. */
const UNSEEN = 90;
/** People come out and go home only this far from the player. */
const AWAY = 24;
/** Longest wait at a kerb before stepping out, in seconds: drivers stop for whoever is crossing. */
const PATIENCE = 5;

/** Something on wheels: where it is and how fast it goes. */
type Mover = { position: Vector3; vx: number; vz: number };

type Hands = NonNullable<Person["habit"]> | "wave" | "talk" | "give";
/** Arm angles by pose: right shoulder, right elbow, left shoulder, left elbow, each as x, y, z. */
function arms(hands: Hands, time: number): number[] {
  const slow = Math.sin(time * 2.3), quick = Math.sin(time * 3.7 + 1);
  switch (hands) {
    // Hands folded behind the back
    case "clasp": return [0.42, 0, 0.02, -0.25, 0, 0.95, 0.42, 0, -0.02, -0.25, 0, -0.95];
    case "phone": return [-0.62, 0, -0.02, -1.45, 0, 0.42 + 0.03 * quick, 0.05, 0, 0.1, -0.2, 0, 0];
    case "wave": return [-0.35, 0, -2.0, -0.25, 0, -0.75 + 0.42 * Math.sin(time * 9), 0.05, 0, 0.13, -0.2, 0, 0];
    // Reaches for something on the shelf, while the left arm keeps out of the way
    case "shop": return [-0.95 + 0.09 * slow, 0, -0.04 + 0.12 * quick, -0.5 + 0.1 * quick, 0, 0.12, 0.05, 0, 0.12, -0.35, 0, 0];
    // Money one way, goods the other
    case "give": return [-1.05 + 0.05 * slow, 0, 0.1, -0.42, 0, 0.12, -0.5, 0, 0.08, -0.9, 0, -0.1];
    // Beside the goods, one hand on the hip
    case "sell": case "buy": case "eat": return [-0.1, 0, -0.1, -0.35, 0, 0, 0.32, 0, 0.62, -1.75, 0, -0.75];
    // One hand explains while the other rests, then both open up
    case "chat": return [-0.4 + 0.16 * slow, 0, -0.14, -1.15 + 0.3 * quick, 0, 0.25 * slow, 0.02, 0, 0.12, -0.35 - 0.12 * slow, 0, 0];
    case "talk": return [-0.3 + 0.12 * slow, 0, -0.16, -1.45 + 0.32 * quick, 0, 0.3 + 0.15 * slow, -0.05, 0, 0.13, -0.55 + 0.22 * slow, 0, -0.15];
  }
}

function createPerson(assets: Assets, load: Assets["loadGLB"], who: Person, seed: number, ground: ReturnType<typeof createSurface>) {
  const { at, turn: home, route, loop, habit, scale = 1, speed: pace = 1.25, seat, cloak, talk, hours } = who;
  const rig = assets.person(who.look, ...at);
  const { body, head, torso } = rig, { position } = body;
  body.scale.setScalar(scale);

  let time = 0, frame = 0;
  /** A seated figure lends only its right arm to a gesture. */
  const share = (i: number) => (seat && i > 1 ? 0 : grip);
  // Attention: sideways and downward turn of the head, and a nod or wave that fades
  let gaze = 0, down = 0, nod = 0, waving = 0, noticed = false;
  // Walking
  let next = 0, way = 1, speed = 0, waiting = 0, blocked = 0;
  let kerb = -1, present = true, settled = false, clock = 0;
  /** Points of the way over the road between two neighbouring stops, for every leg that crosses one. */
  const crossings = (route ?? []).map(([ax, az], i): [number, number][] => {
    const [bx, bz] = route![(i + 1) % route!.length], far = Math.hypot(bx - ax, bz - az), n = Math.ceil(far / 0.7);
    return Array.from({ length: n }, (_, k): [number, number] => [ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]).filter(([x, z]) => ground(x, z) === "asphalt");
  });
  // Hands ease from one pose to the next through these angles
  const hands = new Array<number>(12).fill(0);
  let grip = 0, owedDistance = 0, owedTime = 0, owedTurn = 0, talking = false;

  const mood: Mood = { talk: 0, lids: 0 };
  /** Only the footfalls are needed from it. */
  const motion: Motion = { airborne: false, rise: 0, surge: 0, impact: 0, tread: 0, climb: { on: false, stage: 0, up: 0, gap: 0 }, ground: () => 0 };
  let bag: Object3D | undefined, phone: Object3D | undefined;
  function dress(figure: SkinnedMesh) {
    if (who.head) figure.skeleton.bones.find((bone) => bone.name === "Head")!.scale.setScalar(who.head);
    if (who.bag !== undefined) bag = giveBag(figure, who.bag);
    if (habit === "phone") phone = givePhone(figure);
    if (habit === "eat") giveFood(figure, who.food ?? "wrap");
  }
  const target = new Vector3(), pole = new Vector3();
  /** Hips on the bench, shoes on the ground if the legs are long enough, hands in the lap. */
  function sit() {
    const hip = (seat! + 0.085) / scale;
    torso.rotation.x += -0.07 - torso.rotation.x * 0.8;
    torso.position.set(0, -0.9, 0).applyQuaternion(torso.quaternion);
    torso.position.y += hip;
    for (let i = 0; i < 2; i++) {
      const out = i ? 1 : -1, cross = i ? 0.02 * Math.sin(seed) : 0.05 * Math.cos(seed);
      rig.legs[i].position.set(out * 0.088, hip, 0);
      reachFoot(rig, i, target.set(out * 0.12, Math.max(0.09, hip - SHIN - 0.01), THIGH + 0.02 - cross), out * 0.12, 0);
      reachHand(rig, i, target.set(out * 0.085, hip + 0.115, 0.33), pole.set(out * 0.8, -0.4, -0.5));
    }
  }

  const joints = [rig.arms[0], rig.elbows[0], rig.arms[1], rig.elbows[1]];
  function pose(dt: number) {
    if (seat) sit();
    let wanted: Hands | undefined = waving > 0 ? "wave" : talking ? "talk" : speed < 0.15 ? habit : undefined;
    // The turn to speak passes back and forth
    const turn = talk && !talking && speed < 0.15 ? turnOf(talk.about, clock) : undefined, mine = !!turn?.speaking && turn.part === talk!.part;
    if (turn?.handing && turn.speaking && (habit === "sell" || habit === "buy")) wanted = "give";
    else if (mine && habit !== "eat" && !waving) wanted = "chat";
    const quiet = wanted === "chat" ? !mine : wanted === "shop" && Math.sin(time * 0.7 + seed) < 0.25;
    const speaking = wanted === "talk" || mine;
    mood.talk = damp(mood.talk, speaking ? 1 : 0, 9, dt);
    grip = damp(grip, wanted && !quiet ? 1 : 0, 5, dt);
    if (wanted && !quiet) {
      const goal = arms(wanted, time);
      if (seat) goal.splice(6, 6, ...hands.slice(6));
      const blend = grip < 0.05 ? 1 : 1 - Math.exp(-7 * dt);
      for (let i = 0; i < 12; i++) hands[i] += (goal[i] - hands[i]) * blend;
    }
    joints.forEach((joint: Object3D, i) => joint.rotation.set(
      MathUtils.lerp(joint.rotation.x, hands[i * 3], share(i)),
      seat ? MathUtils.lerp(joint.rotation.y, hands[i * 3 + 1], share(i)) : hands[i * 3 + 1] * grip,
      MathUtils.lerp(i % 2 && !seat ? 0 : joint.rotation.z, hands[i * 3 + 2], share(i)),
    ));
    if (phone) phone.visible = wanted === "phone" && grip > 0.5;
    if (cloak) for (let i = 0; i < 2; i++) reachHand(rig, i, target.set(i ? 0.05 : -0.03, i ? 1.02 : 1.17, 0.215).add(torso.position), pole.set((i ? 1 : -1) * 0.9, -0.6, -0.2), i ? 1 : 1 - grip);
    if (habit === "eat" && !waving && !talking) {
      // A bite every few seconds, never while speaking
      const bite = mine ? 0 : MathUtils.smoothstep(Math.sin(time * 0.95 + seed), 0.35, 0.8);
      reachHand(rig, 0, target.set(-0.13 + 0.09 * bite, 1.13 + 0.27 * bite, 0.3 - 0.07 * bite).add(torso.position), pole.set(-0.7, -0.8, -0.1));
      if (!mine) mood.talk = damp(mood.talk, bite > 0.1 && bite < 0.9 ? 0.45 : 0.12, 9, dt);
    }
    if (bag) {
      // The weight keeps the arm down and the bag upright
      const arm = rig.arms[1].rotation, bend = rig.elbows[1].rotation;
      arm.x *= 0.4;
      bend.set(-0.1, 0, 0);
      bag.rotation.set(-(torso.rotation.x + arm.x + bend.x) + 0.05 * Math.sin(time * 5) * Math.min(1, speed), 0, -arm.z);
    }
    mood.lids = damp(mood.lids, down > 0.2 ? 1 : 0, 8, dt);
    const beat = speaking ? 0.05 * Math.sin(time * 2.9) : 0;
    torso.rotation.y += gaze * 0.18;
    head.rotation.y += gaze * 0.82;
    head.rotation.x += down + beat + 0.26 * Math.sin(Math.min(1, nod) * Math.PI) ** 2;
  }
  const animate = createShirazAnimation({ loadGLB: load }, rig, { model: who.model, gait: STROLL, motion, pose, mood, dress });

  function reset() {
    settled = false;
    kerb = -1;
    position.set(at[0], 0, at[1]);
    time = seed * 7.3;
    speed = waiting = blocked = gaze = down = nod = waving = grip = owedDistance = owedTime = owedTurn = 0;
    noticed = talking = false;
    next = route ? 1 : 0;
    way = 1;
    body.rotation.y = route ? Math.atan2(route[1][0] - at[0], route[1][1] - at[1]) : home;
    animate(0, 0, true);
  }

  /** True if something stands within reach along the way ahead. */
  function ahead(spot: Vector3, reach: number, width: number) {
    const dx = spot.x - position.x, dz = spot.z - position.z;
    const sin = Math.sin(body.rotation.y), cos = Math.cos(body.rotation.y), along = dx * sin + dz * cos;
    return along > 0 && along < reach && Math.abs(dx * cos - dz * sin) < width;
  }

  function turnBack() {
    way = -way;
    advance();
    blocked = 0;
  }

  function advance() {
    const last = route!.length - 1, from = next;
    if (loop) next = (next + way + last + 1) % (last + 1);
    else {
      if (next + way < 0 || next + way > last) {
        way = -way;
        // Take a moment at the end of the street before heading back
        waiting = 3 + ((seed * 3 + time) % 5);
      }
      next = clamp(next + way, 0, last);
    }
    kerb = crossings[(next - from + last + 1) % (last + 1) === 1 ? from : next].length && ground(position.x, position.z) !== "asphalt" ? 0 : -1;
  }

  /** True if something will drive over the way across within the next moments. */
  function traffic(cars: Mover[]) {
    const leg = crossings[next].length ? [crossings[next], crossings[(next + route!.length - 1) % route!.length]] : [crossings[(next + route!.length - 1) % route!.length]];
    const spots = leg.flat().filter(([x, z]) => Math.hypot(x - position.x, z - position.z) < 9);
    return cars.some(({ position: p, vx, vz }) => {
      const pace = Math.hypot(vx, vz);
      if (pace < 0.8 || Math.hypot(p.x - position.x, p.z - position.z) > 30) return false;
      for (let t = 0; t < 2.6; t += 0.4) if (spots.some(([x, z]) => Math.hypot(p.x + vx * t - x, p.z + vz * t - z) < 1.7)) return true;
      return false;
    });
  }

  /** Walks towards the next point, giving way to the player, other people and the car. */
  function walk(dt: number, player: Vector3, others: { position: Vector3 }[], cars: Mover[]) {
    if (!route) return 0;
    const stop = ahead(player, 1.25, 0.6) || cars.some((car) => ahead(car.position, 3.2, 1.5)) || others.some((o) => o.position !== position && ahead(o.position, 1.1, 0.5));
    blocked = stop ? blocked + dt : 0;
    if (blocked > 3.5 && !talking) turnBack();
    waiting = Math.max(0, waiting - dt);
    // Look before crossing
    if (kerb >= 0 && !waiting && !talking) kerb = (kerb > 0.9 && !traffic(cars)) || kerb > PATIENCE ? -1 : kerb + dt;
    const goal = stop || waiting || talking || kerb >= 0 ? 0 : pace;
    speed = damp(speed, goal, goal ? 3 : 7, dt);
    if (speed < 0.02) speed = 0;
    const [x, z] = route[next], gap = Math.hypot(x - position.x, z - position.z);
    if (!talking && !waiting) {
      const angle = wrap(Math.atan2(x - position.x, z - position.z) - body.rotation.y);
      body.rotation.y += clamp(angle * 5, -3.2, 3.2) * dt;
      // Turn on the spot before setting off the other way
      if (Math.abs(angle) > 1) speed = Math.min(speed, 0.35);
    }
    const travel = speed * dt;
    position.x += Math.sin(body.rotation.y) * travel;
    position.z += Math.cos(body.rotation.y) * travel;
    if (gap < 0.4) advance();
    return travel;
  }

  function update(dt: number, player: Vector3, others: { position: Vector3 }[], cars: Mover[], driving: { speed: number } | undefined, inTalk: boolean, hour: number, now: number) {
    // Come out or go home, out of sight
    if (hours) {
      const wanted = hours.some(([from, to]) => hour >= from && hour < to), free = (x: number, z: number) => Math.hypot(player.x - x, player.z - z) > AWAY && others.every(({ position: o }) => o === position || Math.hypot(o.x - x, o.z - z) > 1);
      if (wanted !== present && (!settled || (present ? player.distanceTo(position) > AWAY : free(...at)))) {
        present = wanted;
        if (present) reset();
        else {
          body.visible = false;
          speed = motion.tread = 0;
          position.set(seed * 20, 0, 9000);
        }
      }
    }
    settled = true;
    if (!present) return;
    clock = now;
    time += dt;
    talking = inTalk;
    waving = Math.max(0, waving - dt);
    nod = nod >= 1 ? 0 : nod > 0 ? nod + dt * 1.5 : 0;
    const before = body.rotation.y, distance = player.distanceTo(position);
    castNearby(body, distance < 28);
    const travel = walk(dt, player, others, cars);

    const bearing = Math.atan2(player.x - position.x, player.z - position.z);
    const side = wrap(bearing - body.rotation.y);
    const aware = inTalk || (distance < (driving ? NOTICE * 2 : NOTICE) && Math.abs(side) < (noticed ? 2.4 : 1.9));
    if (aware && !noticed && !driving) nod = 0.01;
    if (aware || distance > NOTICE + 1) noticed = aware;
    // Otherwise look around now and then, or down at the phone
    const idle = Math.sin(time * 0.31 + seed) * Math.sin(time * 0.83 + seed * 2);
    const reading = (habit === "phone" ? idle < 0.35 : habit === "shop" && idle < 0.5) && speed < 0.15 && !aware;
    const goal = aware ? clamp(side, -1.15, 1.15) : reading ? 0 : kerb >= 0 ? Math.sin(kerb * 3.4) * 0.95 : idle * (speed > 0.15 ? 0.45 : talk ? 0.3 : 0.8);
    gaze = damp(gaze, goal, aware ? 6 : 2.2, dt);
    down = damp(down, reading ? 0.42 : 0, 5, dt);
    // Turn to face whoever is talking, then back again
    if ((!route || inTalk) && !seat) {
      const turn = wrap((inTalk ? bearing : home) - body.rotation.y);
      body.rotation.y += clamp(turn * 4, -2.6, 2.6) * dt;
    }

    motion.tread = 0;
    body.visible = distance < UNSEEN;
    owedDistance += travel;
    owedTime += dt;
    owedTurn += body.rotation.y - before;
    if (distance > FAR && (distance > GONE || ++frame % 4)) return;
    animate(owedDistance / scale, owedTime, false, owedTime ? owedTurn / owedTime : 0);
    owedDistance = owedTime = owedTurn = 0;
  }

  reset();
  return {
    position, greeting: who.greeting, translation: who.translation, reset, update,
    id: who.id,
    near(pos: Vector3, reach = TALK) { return pos.distanceToSquared(position) < reach * reach; },
    /** How firmly a shoe came down this frame, or 0. */
    get tread() { return motion.tread; },
    get present() { return present; },
    /** What this person is saying to somebody else just now, and how high above the ground to show it. */
    get saying() {
      if (!talk || !present || talking || speed > 0.15) return;
      const { part, speaking, line } = turnOf(talk.about, clock);
      return speaking && part === talk.part ? { persian: line[0], english: line[1], height: (seat ? seat + 1.13 : 1.98) * scale, high: who.look.moustache ? 1 : 1.5 / scale } : undefined;
    },
    greet() { nod = 0.01; },
    wave() { waving = 2.2; },
  };
}

export type Townsperson = ReturnType<typeof createPerson>;

/** Diamond over whoever the mission is about, with a shaft of light and a ring on the ground. It grows with distance, so it stays readable. */
function createMarker(assets: Assets, spot: { x: number; z: number }) {
  const gem = assets.mesh(new OctahedronGeometry(0.34).scale(0.82, 1.2, 0.82), 0xffa200, spot.x, 2.5, spot.z);
  gem.userData.moving = true;
  gem.castShadow = false;
  (gem.material as MeshStandardMaterial).emissive.set(0x8a4300);
  const outline = new Mesh(gem.geometry, new MeshBasicMaterial({ color: 0x1d1420, side: BackSide }));
  outline.scale.setScalar(1.26);
  gem.add(outline);
  const glow = (vertex: string, shade: string) => new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, uniforms: { near: { value: 1 }, time: { value: 0 } },
    vertexShader: `varying vec3 vSpot; void main() { vSpot = position; ${vertex} }`,
    fragmentShader: `varying vec3 vSpot; uniform float near, time; void main() { ${shade} }`,
  });
  const shaft = new Mesh(new CylinderGeometry(0.16, 0.16, 1, 10, 1, true).translate(0, 0.5, 0), glow("gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);", "gl_FragColor = vec4(1.0, 0.62, 0.05, 0.62 * near * pow(max(0.0, 1.0 - vSpot.y), 1.5));"));
  const ring = new Mesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), glow("gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);", `
    float d = length(vSpot.xz), wave = fract(time * 0.55), edge = 0.72;
    float line = smoothstep(0.1, 0.05, abs(d - edge)) + 0.7 * (1.0 - wave) * smoothstep(0.07, 0.0, abs(d - edge * wave));
    if (line < 0.01) discard;
    gl_FragColor = vec4(1.0, 0.66, 0.08, 0.85 * min(1.0, line));`));
  for (const part of [shaft, ring]) { part.layers.set(DETAIL_LAYER); part.renderOrder = 3; }
  const root = new Object3D();
  root.add(shaft, ring);
  gem.parent?.add(root);
  return (at: Vector3 | undefined, player: Vector3, now: number) => {
    gem.visible = root.visible = !!at;
    if (!at) return;
    const far = Math.hypot(player.x - at.x, player.z - at.z), size = clamp(far / 13, 1, 3.4), lift = 2.45 + 0.42 * size + 0.07 * Math.sin(now * 0.003);
    gem.rotation.y = now * 0.002;
    gem.scale.setScalar(size);
    gem.position.set(at.x, lift, at.z);
    root.position.set(at.x, 0, at.z);
    shaft.position.y = lift + 0.4 * size;
    shaft.scale.set(size, 9 + 4 * size, size);
    shaft.material.uniforms.near.value = MathUtils.smoothstep(far, 4, 12);
    ring.position.y = 0.05;
    ring.material.uniforms.time.value = (now * 0.001) % 100;
  };
}

/** The guide with the floating marker, and everyone else out in the city. */
export function createPeople(assets: Assets, city: City) {
  const { guide: spot, people = [] } = city, ground = createSurface(city);
  let clock = 0;
  const movers: Mover[] = [];
  // Several people may share a model; the file is fetched once
  const files = new Map<string, ReturnType<Assets["loadGLB"]>>();
  const load: Assets["loadGLB"] = async (url) => {
    if (!files.has(url)) files.set(url, assets.loadGLB(url));
    const [{ clone }, file] = await Promise.all([import("three/addons/utils/SkeletonUtils.js"), files.get(url)!]);
    return { ...file, scene: clone(file.scene) as typeof file.scene };
  };
  const guide = createPerson(assets, load, {
    id: "guide", model: "shiraz-guide", at: [spot.x, spot.z], turn: Math.atan2(-spot.x, 6), greeting: spot.greeting, translation: spot.translation,
    look: { shirt: spot.shirt, vest: 0x3a2c26, trousers: 0x3b3a3d, shoes: 0x2b1d16, hair: 0x2a2523, longSleeves: true, moustache: true },
  }, 0, ground);
  guide.near = (pos) => pos.distanceToSquared(guide.position) < spot.radius * spot.radius;
  const others = people.map((who, i) => createPerson(assets, load, who, i + 1, ground)), crowd = [guide, ...others];

  const marker = createMarker(assets, spot);
  /** Last person who waved the player over. */
  let beckoned: string | undefined;

  return {
    guide, crowd,
    find(id?: string) { return id ? crowd.find((person) => person.id === id) : undefined; },
    reset() {
      beckoned = undefined;
      for (const person of crowd) person.reset();
    },
    /** The nearest conversation the player can follow. */
    overheard(pos: Vector3) {
      let best = 7.5, found: { person: Townsperson; line: NonNullable<Townsperson["saying"]> } | undefined;
      for (const person of crowd) {
        const far = person.position.distanceTo(pos), line = far < best ? person.saying : undefined;
        if (line) [best, found] = [far, { person, line }];
      }
      return found;
    },
    /** Whoever is close enough to talk to. `current` keeps the floor while still in range. */
    nearest(pos: Vector3, current?: Townsperson): Townsperson | undefined {
      if (current?.near(pos)) return current;
      return crowd.filter((person) => person.near(pos)).sort((a, b) => a.position.distanceToSquared(pos) - b.position.distanceToSquared(pos))[0];
    },
    update(dt: number, now: number, player: Vector3, driving: { speed: number } | undefined, cars: Vector3[], partner: Townsperson | undefined, target: Townsperson | undefined, hour = 13.7) {
      clock += dt;
      cars.forEach((position, i) => {
        const car = (movers[i] ??= { position: position.clone(), vx: 0, vz: 0 }), dx = position.x - car.position.x, dz = position.z - car.position.z, jump = Math.hypot(dx, dz) > 2;
        if (dt > 0) [car.vx, car.vz] = jump ? [0, 0] : [dx / dt, dz / dt];
        car.position.copy(position);
      });
      movers.length = cars.length;
      if (target && beckoned !== target.id && player.distanceToSquared(target.position) < 81) {
        beckoned = target.id;
        target.wave();
      }
      for (const person of crowd) person.update(dt, player, crowd, movers, driving, person === partner, hour, clock);
      marker(target?.position, player, now);
    },
  };
}
