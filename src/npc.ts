import { type MeshStandardMaterial, MathUtils, type Object3D, OctahedronGeometry, Vector3 } from "three";
import { STROLL } from "./animation";
import type { Assets } from "./assets";
import type { City, Person } from "./city";
import { createShirazAnimation } from "./shirazModel";

const { clamp, damp } = MathUtils;
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
/** How far away people notice the player, and how close they must be to talk. */
const NOTICE = 4, TALK = 1.9;
/** Beyond this distance limbs move on every fourth frame only. */
const FAR = 28, GONE = 75;

type Hands = NonNullable<Person["habit"]> | "wave" | "talk";
/** Arm angles by pose: right shoulder, right elbow, left shoulder, left elbow, each as x, y, z. */
function arms(hands: Hands, time: number): number[] {
  const slow = Math.sin(time * 2.3), quick = Math.sin(time * 3.7 + 1);
  switch (hands) {
    // Hands folded behind the back
    case "clasp": return [0.42, 0, 0.02, -0.25, 0, 0.95, 0.42, 0, -0.02, -0.25, 0, -0.95];
    case "phone": return [-0.62, 0, -0.02, -1.45, 0, 0.42 + 0.03 * quick, 0.05, 0, 0.1, -0.2, 0, 0];
    case "wave": return [-0.35, 0, -2.0, -0.25, 0, -0.75 + 0.42 * Math.sin(time * 9), 0.05, 0, 0.13, -0.2, 0, 0];
    // One hand explains while the other rests, then both open up
    case "chat": return [-0.4 + 0.16 * slow, 0, -0.14, -1.15 + 0.3 * quick, 0, 0.25 * slow, 0.02, 0, 0.12, -0.35 - 0.12 * slow, 0, 0];
    case "talk": return [-0.3 + 0.12 * slow, 0, -0.16, -1.45 + 0.32 * quick, 0, 0.3 + 0.15 * slow, -0.05, 0, 0.13, -0.55 + 0.22 * slow, 0, -0.15];
  }
}

function createPerson(assets: Assets, load: Assets["loadGLB"], who: Person, seed: number) {
  const { at, turn: home, route, loop, habit, scale = 1, speed: pace = 1.25 } = who;
  const rig = assets.person(who.look, ...at);
  const { body, head, torso } = rig, { position } = body;
  body.scale.setScalar(scale);

  let time = 0, frame = 0;
  // Attention: sideways and downward turn of the head, and a nod or wave that fades
  let gaze = 0, down = 0, nod = 0, waving = 0, noticed = false;
  // Walking
  let next = 0, way = 1, speed = 0, waiting = 0, blocked = 0;
  // Hands ease from one pose to the next through these angles
  const hands = new Array<number>(12).fill(0);
  let grip = 0, owedDistance = 0, owedTime = 0, owedTurn = 0, talking = false;

  const joints = [rig.arms[0], rig.elbows[0], rig.arms[1], rig.elbows[1]];
  function pose(dt: number) {
    const wanted = waving > 0 ? "wave" : talking ? "talk" : speed < 0.15 ? habit : undefined;
    // In a chat the turn to speak passes back and forth
    const quiet = wanted === "chat" && Math.sin(time * 0.55 + (seed % 2) * Math.PI) < 0;
    grip = damp(grip, wanted && !quiet ? 1 : 0, 5, dt);
    if (wanted && !quiet) {
      const goal = arms(wanted, time);
      const blend = grip < 0.05 ? 1 : 1 - Math.exp(-7 * dt);
      for (let i = 0; i < 12; i++) hands[i] += (goal[i] - hands[i]) * blend;
    }
    joints.forEach((joint: Object3D, i) => joint.rotation.set(
      MathUtils.lerp(joint.rotation.x, hands[i * 3], grip),
      hands[i * 3 + 1] * grip,
      MathUtils.lerp(i % 2 ? 0 : joint.rotation.z, hands[i * 3 + 2], grip),
    ));
    const beat = wanted === "talk" || wanted === "chat" ? 0.05 * Math.sin(time * 2.9) : 0;
    torso.rotation.y += gaze * 0.18;
    head.rotation.y += gaze * 0.82;
    head.rotation.x += down + beat + 0.26 * Math.sin(Math.min(1, nod) * Math.PI) ** 2;
  }
  const animate = createShirazAnimation({ loadGLB: load }, rig, { model: who.model, gait: STROLL, pose });

  function reset() {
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
    const last = route!.length - 1;
    if (loop) next = (next + way + last + 1) % (last + 1);
    else {
      if (next + way < 0 || next + way > last) {
        way = -way;
        // Take a moment at the end of the street before heading back
        waiting = 3 + ((seed * 3 + time) % 5);
      }
      next = clamp(next + way, 0, last);
    }
  }

  /** Walks towards the next point, giving way to the player, other people and the car. */
  function walk(dt: number, player: Vector3, others: { position: Vector3 }[], car?: Vector3) {
    if (!route) return 0;
    const stop = ahead(player, 1.25, 0.6) || (car && ahead(car, 3.2, 1.5)) || others.some((o) => o.position !== position && ahead(o.position, 1.1, 0.5));
    blocked = stop ? blocked + dt : 0;
    if (blocked > 3.5 && !talking) turnBack();
    waiting = Math.max(0, waiting - dt);
    const goal = stop || waiting || talking ? 0 : pace;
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

  function update(dt: number, player: Vector3, others: { position: Vector3 }[], car: Vector3 | undefined, driving: { speed: number } | undefined, inTalk: boolean) {
    time += dt;
    talking = inTalk;
    waving = Math.max(0, waving - dt);
    nod = nod >= 1 ? 0 : nod > 0 ? nod + dt * 1.5 : 0;
    const before = body.rotation.y, distance = player.distanceTo(position);
    const travel = walk(dt, player, others, car);

    const bearing = Math.atan2(player.x - position.x, player.z - position.z);
    const side = wrap(bearing - body.rotation.y);
    const aware = inTalk || (distance < (driving ? NOTICE * 2 : NOTICE) && Math.abs(side) < (noticed ? 2.4 : 1.9));
    if (aware && !noticed && !driving) nod = 0.01;
    if (aware || distance > NOTICE + 1) noticed = aware;
    // Otherwise look around now and then, or down at the phone
    const idle = Math.sin(time * 0.31 + seed) * Math.sin(time * 0.83 + seed * 2);
    const reading = habit === "phone" && speed < 0.15 && idle < 0.35 && !aware;
    const goal = aware ? clamp(side, -1.15, 1.15) : reading ? 0 : idle * (speed > 0.15 ? 0.45 : 0.8);
    gaze = damp(gaze, goal, aware ? 6 : 2.2, dt);
    down = damp(down, reading ? 0.42 : 0, 5, dt);
    // Turn to face whoever is talking, then back again
    if (!route || inTalk) {
      const turn = wrap((inTalk ? bearing : home) - body.rotation.y);
      body.rotation.y += clamp(turn * 4, -2.6, 2.6) * dt;
    }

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
    greet() { nod = 0.01; },
    wave() { waving = 2.2; },
  };
}

export type Townsperson = ReturnType<typeof createPerson>;

/** The guide with the floating marker, and everyone else out in the city. */
export function createPeople(assets: Assets, city: City) {
  const { guide: spot, people = [] } = city;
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
  }, 0);
  guide.near = (pos) => pos.distanceToSquared(guide.position) < spot.radius * spot.radius;
  const others = people.map((who, i) => createPerson(assets, load, who, i + 1)), crowd = [guide, ...others];

  const marker = assets.mesh(new OctahedronGeometry(0.42), 0xffc400, spot.x, 2.5, spot.z);
  (marker.material as MeshStandardMaterial).emissive.set(0xb37a00);
  /** Last person who waved the player over. */
  let beckoned: string | undefined;

  return {
    guide, crowd,
    find(id?: string) { return id ? crowd.find((person) => person.id === id) : undefined; },
    reset() {
      beckoned = undefined;
      for (const person of crowd) person.reset();
    },
    /** Whoever is close enough to talk to. `current` keeps the floor while still in range. */
    nearest(pos: Vector3, current?: Townsperson): Townsperson | undefined {
      if (current?.near(pos)) return current;
      return crowd.filter((person) => person.near(pos)).sort((a, b) => a.position.distanceToSquared(pos) - b.position.distanceToSquared(pos))[0];
    },
    update(dt: number, now: number, player: Vector3, driving: { speed: number } | undefined, car: Vector3 | undefined, partner: Townsperson | undefined, target: Townsperson | undefined) {
      if (target && beckoned !== target.id && player.distanceToSquared(target.position) < 81) {
        beckoned = target.id;
        target.wave();
      }
      for (const person of crowd) person.update(dt, player, crowd, car, driving, person === partner);
      marker.rotation.y = now * 0.002;
      marker.visible = !!target;
      if (target) marker.position.set(target.position.x, 2.5, target.position.z);
    },
  };
}
