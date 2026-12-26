import { castNearby } from "../shadows";
import { Mesh, MathUtils, Object3D, PlaneGeometry, ShaderMaterial, type SkinnedMesh, Vector3 } from "three";
import { STROLL, type Motion } from "./animation";
import type { Assets } from "../assets";
import { createDiamond } from "../diamond";
import { createChatter } from "./chatter";
import type { City, Person } from "../cities/city";
import { DETAIL_LAYER } from "../environment/kit";
import type { Mood } from "./face";
import { createSurface } from "../footsteps";
import { giveBag, giveFood, givePhone } from "./props";
import { reachFoot, reachHand, SHIN, THIGH } from "./reach";
import { createFigure } from "./figure";
import { createCollider } from "../collision";
import { createSociety, type Crowd, type Resident } from "./society";
import { unshare, type Figure } from "./wardrobe";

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
/** Residents get a body when they come this near the player, lose it beyond the second distance, and no more than so many have one at a time. */
const MEET = 78, PART = 92, BODIES = 26, FIGURES = 34;
/** Sitting down moves the hips this far back. */
const BACK = 0.42;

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

/** What a body needs to act for the residents of a city, one after the other. */
interface Stage { town: Crowd; collide: ReturnType<typeof createCollider>; figure: Figure }
type Actor = Omit<Person, "look"> & { look?: Person["look"] };

function createPerson(assets: Assets, load: Assets["loadGLB"], who: Actor, seed: number, ground: ReturnType<typeof createSurface>, turnOf: ReturnType<typeof createChatter>, stage?: Stage) {
  const { at, route, loop, talk, hours } = who;
  let { turn: home, habit, scale = 1, speed: pace = 1.25, seat, cloak, greeting, translation } = who;
  /** The resident this body acts for at the moment. */
  let self: Resident | undefined;
  /** How far somebody has sat down, 0 to 1. */
  let low = seat ? 1 : 0;
  const rig = assets.person(who.look, ...at);
  const { body, head, torso } = rig, { position } = body;
  body.scale.setScalar(scale);

  let time = 0, frame = 0;
  /** A seated figure lends only its right arm to a gesture. */
  const share = (i: number) => (low > 0.5 && i > 1 ? 0 : grip);
  // Attention: sideways and downward turn of the head, and a nod or wave that fades
  let gaze = 0, down = 0, nod = 0, waving = 0, noticed = false;
  // Walking
  let next = 0, way = 1, speed = 0, waiting = 0, blocked = 0;
  let kerb = -1, present = !stage, settled = false, clock = 0;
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
  /** A resident's body: dyes the clothes, and holds whatever has been needed so far. */
  let dye: ReturnType<typeof unshare> | undefined, skull: Object3D | undefined, shape: SkinnedMesh | undefined;
  const foods: { ice?: Object3D; wrap?: Object3D } = {};
  function dress(figure: SkinnedMesh) {
    if (stage) {
      shape = figure;
      dye = unshare(figure);
      skull = figure.skeleton.bones.find((bone) => bone.name === "Head");
      phone = givePhone(figure);
      bag = giveBag(figure, [0xf0ead8, 0x7a5c9a, 0xd8e4ea, 0xc98f52, 0x4f8f6a][seed % 5]);
      bag.visible = false;
      return;
    }
    if (who.head) figure.skeleton.bones.find((bone) => bone.name === "Head")!.scale.setScalar(who.head);
    if (who.bag !== undefined) bag = giveBag(figure, who.bag);
    if (habit === "phone") phone = givePhone(figure);
    if (habit === "eat") giveFood(figure, who.food ?? "wrap");
  }
  const target = new Vector3(), pole = new Vector3();
  /** Hips on the bench, shoes on the ground if the legs are long enough, hands in the lap. */
  function sit() {
    const down = low * low * (3 - 2 * low), end = (seat! + 0.085) / scale, hip = MathUtils.lerp(0.9, end, down);
    // Leans forward on the way
    torso.rotation.x += (-0.07 - torso.rotation.x * 0.8) * down + 0.5 * Math.sin(Math.PI * low);
    torso.position.set(0, -0.9, 0).applyQuaternion(torso.quaternion);
    torso.position.y += hip;
    for (let i = 0; i < 2; i++) {
      const out = i ? 1 : -1, cross = i ? 0.02 * Math.sin(seed) : 0.05 * Math.cos(seed);
      rig.legs[i].position.set(out * 0.088, hip, 0);
      reachFoot(rig, i, target.set(out * 0.12, MathUtils.lerp(0.09, Math.max(0.09, end - SHIN - 0.01), down), (THIGH + 0.02 - cross) * down), out * 0.12, 0);
      reachHand(rig, i, target.set(out * 0.085, hip + 0.115, 0.33), pole.set(out * 0.8, -0.4, -0.5), down);
    }
  }

  const joints = [rig.arms[0], rig.elbows[0], rig.arms[1], rig.elbows[1]];
  function pose(dt: number) {
    if (seat && low > 0) sit();
    let wanted: Hands | undefined = waving > 0 ? "wave" : talking ? "talk" : speed < 0.15 ? habit : undefined;
    // The turn to speak passes back and forth
    const turn = talk && !talking && speed < 0.15 ? turnOf(talk.about, clock) : undefined, mine = self ? !talking && !!stage!.town.line(self) : !!turn?.speaking && turn.part === talk!.part;
    if (turn?.handing && turn.speaking && (habit === "sell" || habit === "buy")) wanted = "give";
    else if (mine && habit !== "eat" && !waving && speed < 0.4) wanted = "chat";
    else if (self?.talk || self?.alert) wanted = wanted === "talk" ? wanted : undefined;
    const quiet = wanted === "chat" ? !mine : wanted === "shop" && Math.sin(time * 0.7 + seed) < 0.25;
    const speaking = wanted === "talk" || mine;
    mood.talk = damp(mood.talk, speaking ? 1 : 0, 9, dt);
    grip = damp(grip, wanted && !quiet ? 1 : 0, 5, dt);
    if (wanted && !quiet) {
      const goal = arms(wanted, time);
      if (low > 0.5) goal.splice(6, 6, ...hands.slice(6));
      const blend = grip < 0.05 ? 1 : 1 - Math.exp(-7 * dt);
      for (let i = 0; i < 12; i++) hands[i] += (goal[i] - hands[i]) * blend;
    }
    joints.forEach((joint: Object3D, i) => joint.rotation.set(
      MathUtils.lerp(joint.rotation.x, hands[i * 3], share(i)),
      low > 0 ? MathUtils.lerp(joint.rotation.y, hands[i * 3 + 1], share(i)) : hands[i * 3 + 1] * grip,
      MathUtils.lerp(i % 2 && !low ? 0 : joint.rotation.z, hands[i * 3 + 2], share(i)),
    ));
    if (phone) phone.visible = wanted === "phone" && grip > 0.5;
    if (cloak) for (let i = 0; i < 2; i++) reachHand(rig, i, target.set(i ? 0.05 : -0.03, i ? 1.02 : 1.17, 0.215).add(torso.position), pole.set((i ? 1 : -1) * 0.9, -0.6, -0.2), i ? 1 : 1 - grip);
    if (habit === "eat" && !waving && !talking) {
      // A bite every few seconds, never while speaking
      const bite = mine ? 0 : MathUtils.smoothstep(Math.sin(time * 0.95 + seed), 0.35, 0.8);
      reachHand(rig, 0, target.set(-0.13 + 0.09 * bite, 1.13 + 0.27 * bite, 0.3 - 0.07 * bite).add(torso.position), pole.set(-0.7, -0.8, -0.1));
      if (!mine) mood.talk = damp(mood.talk, bite > 0.1 && bite < 0.9 ? 0.45 : 0.12, 9, dt);
    }
    if (bag?.visible) {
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
  const animate = createFigure({ loadGLB: load }, rig, { model: who.model, loose: who.loose, gait: STROLL, motion, pose, mood, dress });

  /** Lends this body to somebody. False while its figure is still being fetched. */
  function assume(who?: Resident) {
    if (self) self.shown = false;
    self = undefined;
    present = false;
    body.visible = false;
    speed = motion.tread = 0;
    position.set(seed * 20, 0, 9000);
    if (!who || !dye || !stage) return false;
    self = who;
    present = who.shown = true;
    dye(stage.figure, who.dress, who.age === "old");
    const child = who.age === "child";
    scale = child ? 0.68 + (who.size - 0.9) * 0.6 : who.size;
    skull!.scale.setScalar(child ? 1.24 : 0.97 + (who.dress % 7) * 0.012);
    body.scale.setScalar(scale);
    cloak = stage.figure.cloak;
    pace = who.pace;
    seat = who.at?.seat;
    const spot = who.at || who.lead?.at ? stage.town.footing(who) : who, step = who.path[who.next];
    low = seat ? 1 : 0;
    home = (who.lead?.at ?? who.at)?.turn ?? 0;
    position.set(spot.x, 0, spot.z);
    body.rotation.y = who.aim && step ? Math.atan2(step.x - who.x, step.z - who.z) : home;
    time = seed * 7.3 + who.id;
    kerb = -1;
    allowed = step;
    waiting = blocked = ghost = gaze = down = nod = waving = grip = owedDistance = owedTime = owedTurn = 0;
    noticed = talking = false;
    if (who.aim) speed = pace;
    animate(0, 0, true);
    return true;
  }

  function reset() {
    if (stage) return void assume();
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

  // The way of a resident. `allowed` is the step they have looked both ways for; `ghost` lets them squeeze past after a long wait
  let allowed: Resident["path"][number] | undefined, ghost = 0, swerve = 0, dodge = 0, dodgeX = 0, dodgeZ = 0;
  const probe = new Vector3(), slip = new Vector3();
  /** True if a step in this direction runs into nobody, no car and no wall. */
  function free(angle: number, player: Vector3, others: { position: Vector3 }[], cars: Mover[], walls: boolean) {
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const hits = ({ x, z }: Vector3, reach: number, width: number) => { const dx = x - position.x, dz = z - position.z, along = dx * sin + dz * cos; return along > 0 && along < reach && Math.abs(dx * cos - dz * sin) < width; };
    if (hits(player, 1.3, 0.55) || cars.some((car) => hits(car.position, 3.4, 1.35))) return false;
    if (ghost <= 0) for (const { position: o } of others) if (o !== position && Math.abs(o.x - position.x) < 1.5 && Math.abs(o.z - position.z) < 1.5 && hits(o, 1.2, 0.48)) return false;
    if (!walls) return true;
    probe.set(position.x + sin * 0.7, 0, position.z + cos * 0.7);
    stage!.collide(probe, probe, slip.set(0, 0, 0));
    return Math.hypot(probe.x - position.x - sin * 0.7, probe.z - position.z - cos * 0.7) < 0.05;
  }
  /** True if something will drive over the way to `step` within the next moments. */
  function approaching(step: { x: number; z: number }, cars: Mover[]) {
    const long = Math.hypot(step.x - position.x, step.z - position.z), n = Math.ceil(long / 0.8);
    return cars.some(({ position: p, vx, vz }) => {
      if (Math.hypot(vx, vz) < 0.8 || Math.hypot(p.x - position.x, p.z - position.z) > 34) return false;
      for (let t = 0; t < 3; t += 0.4) for (let k = 0; k <= n; k++) if (Math.hypot(p.x + vx * t - position.x - ((step.x - position.x) * k) / n, p.z + vz * t - position.z - ((step.z - position.z) * k) / n) < 1.7) return true;
      return false;
    });
  }
  /** Walks wherever the resident has decided to go, and sits or stands there. Returns the distance covered. */
  function roam(dt: number, player: Vector3, others: { position: Vector3 }[], cars: Mover[]) {
    const r = self!, { town, collide } = stage!, { lead } = r, spot = lead ? lead.at : r.at, still = talking || !!r.talk?.still || !!lead?.talk?.still || !!r.alert || !!lead?.alert;
    // Jumps out of the way of a car
    for (const { position: p, vx, vz } of cars) {
      const fast = Math.hypot(vx, vz), dx = position.x - p.x, dz = position.z - p.z;
      if (dodge > 0 || fast < 4.5 || Math.abs(dx) > 14 || Math.abs(dz) > 14) continue;
      const along = (dx * vx + dz * vz) / fast, off = (dx * vz - dz * vx) / fast;
      if (along < 0 || along > fast * 0.75 + 2 || Math.abs(off) > 1.5 || ground(position.x, position.z) === "asphalt" && along > fast * 0.4 + 2) continue;
      dodge = 0.55;
      dodgeX = (vz / fast) * (Math.sign(off) || 1);
      dodgeZ = (-vx / fast) * (Math.sign(off) || 1);
      town.alarm(position.x, position.z, 0, [r]);
    }
    if (dodge > 0) {
      dodge -= dt;
      const { x, z } = position;
      probe.set(x + dodgeX * 3 * dt, 0, z + dodgeZ * 3 * dt);
      collide(position, probe, slip.set(0, 0, 0));
      position.copy(probe);
      return Math.hypot(position.x - x, position.z - z);
    }
    let goal: { x: number; z: number } | undefined, wanted = pace, last = false;
    if (spot) goal = town.footing(r);
    else if (lead) {
      // Beside whoever they came with, catching up or falling back
      const step = lead.path[lead.next], angle = step ? Math.atan2(step.x - lead.x, step.z - lead.z) : 0;
      goal = { x: lead.x + Math.cos(angle) * 0.62 + Math.sin(angle) * 0.35, z: lead.z - Math.sin(angle) * 0.62 + Math.cos(angle) * 0.35 };
      wanted = Math.min(pace * 1.5, Math.hypot(goal.x - position.x, goal.z - position.z) * 1.6 + (still ? 0 : lead.pace * 0.55));
    } else {
      goal = r.path[r.next];
      last = r.next >= r.path.length - 1;
      if (!goal) { town.reached(r); return 0; }
    }
    const gap = Math.hypot(goal.x - position.x, goal.z - position.z), there = !!spot && gap < 0.2;
    seat = spot?.seat ?? seat;
    home = r.talk?.still && !seat ? Math.atan2((r.talk.a === r ? r.talk.b : r.talk.a).x - position.x, (r.talk.a === r ? r.talk.b : r.talk.a).z - position.z) : r.alert && !low ? Math.atan2(r.alert.x - position.x, r.alert.z - position.z) : spot?.turn ?? body.rotation.y;
    // Sits once facing away from the bench, and gets up before walking
    if (spot?.seat && (there || low > 0)) {
      const turned = Math.abs(wrap(spot.turn - body.rotation.y)) < 0.3;
      if (turned) low = Math.min(1, low + dt / 0.9);
      position.set(goal.x - Math.sin(spot.turn) * BACK * low, 0, goal.z - Math.cos(spot.turn) * BACK * low);
      speed = 0;
      return 0;
    }
    if (low > 0) {
      const before = low;
      low = Math.max(0, low - dt / 0.8);
      position.x += Math.sin(body.rotation.y) * BACK * (before - low);
      position.z += Math.cos(body.rotation.y) * BACK * (before - low);
      return 0;
    }
    const step = lead ? undefined : r.path[r.next];
    if (step?.cross && !spot && allowed !== step && !still) {
      kerb = kerb < 0 ? 0 : kerb + dt;
      if ((kerb > 0.8 && !approaching(step, cars)) || kerb > PATIENCE * 1.6) { allowed = step; kerb = -1; }
    } else kerb = -1;
    ghost -= dt;
    swerve = Math.max(0, swerve - dt);
    const hold = there || (still && !step?.cross) || (still && r.alert) || kerb >= 0 || (lead && gap < 0.25);
    let angle = Math.atan2(goal.x - position.x, goal.z - position.z), open = true;
    if (!hold) {
      // Keeps a little to the right, so that people coming the other way fit past
      if (!last && !spot && !lead && gap > 1.6) angle -= Math.min(0.12, 0.35 / gap);
      if (!free(angle, player, others, cars, false)) {
        const side = [-0.6, 0.6, -1.15, 1.15].find((turn) => free(angle + turn, player, others, cars, true));
        if (side === undefined) open = false;
        else angle += side;
      }
      blocked = open ? 0 : blocked + dt;
      if (blocked > 2.5) { ghost = 1.6; blocked = 0; }
    }
    const pull = hold || !open ? 0 : last || spot ? Math.min(wanted, 0.35 + gap * 1.5) : wanted;
    speed = damp(speed, pull, pull ? 3.5 : 8, dt);
    if (speed < 0.02) speed = 0;
    if (!hold) {
      const turn = wrap(angle - body.rotation.y);
      body.rotation.y += clamp(turn * 6, -3.6, 3.6) * dt;
      if (Math.abs(turn) > 1) speed = Math.min(speed, 0.3);
    }
    const travel = speed * dt;
    position.x += Math.sin(body.rotation.y) * travel;
    position.z += Math.cos(body.rotation.y) * travel;
    r.x = position.x;
    r.z = position.z;
    if (!spot && !lead && gap < (last ? 0.18 : 0.55)) town.reached(r);
    return travel;
  }
  /** What the hands do at the place somebody has gone to. */
  function occupy() {
    const r = self!, spot = r.lead ? r.lead.at : r.at, doing = spot?.doing, taste = (r.dress + Math.floor(time / 14)) % 5, busy = !!spot && speed < 0.15;
    habit = !busy ? undefined : doing === "shop" || doing === "bread" ? "shop" : doing === "eat" || doing === "ice" ? "eat" : doing === "work" ? (taste < 2 ? "clasp" : taste === 2 ? "phone" : undefined) : taste === 0 ? "phone" : taste === 1 && !seat ? "clasp" : undefined;
    if (!spot?.seat && low <= 0) seat = undefined;
    if (bag) bag.visible = r.bag && !seat;
    const eats = habit === "eat" ? (doing === "ice" ? "ice" : "wrap") : undefined;
    if (eats && shape) foods[eats] ??= giveFood(shape, eats);
    if (foods.ice) foods.ice.visible = eats === "ice";
    if (foods.wrap) foods.wrap.visible = eats === "wrap";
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
    if (self) occupy();
    clock = now;
    time += dt;
    talking = inTalk;
    waving = Math.max(0, waving - dt);
    nod = nod >= 1 ? 0 : nod > 0 ? nod + dt * 1.5 : 0;
    const before = body.rotation.y, distance = player.distanceTo(position);
    castNearby(body, distance < 28);
    const travel = self ? roam(dt, player, others, cars) : walk(dt, player, others, cars);

    const bearing = Math.atan2(player.x - position.x, player.z - position.z);
    const side = wrap(bearing - body.rotation.y);
    const { alert, talk: chatting } = self ?? {}, partner = chatting && (chatting.a === self ? chatting.b : chatting.a), look = !inTalk && (alert ?? partner);
    const aware = !look && (inTalk || distance < (driving ? NOTICE * 2 : NOTICE) && Math.abs(side) < (noticed ? 2.4 : 1.9) && (!self || inTalk || self.temper.social > 0.45));
    if (aware && !noticed && !driving && (!self || self.met > 0)) nod = 0.01;
    if (aware || distance > NOTICE + 1) noticed = aware;
    // Otherwise look around now and then, or down at the phone
    const idle = Math.sin(time * 0.31 + seed) * Math.sin(time * 0.83 + seed * 2);
    const reading = (habit === "phone" ? idle < 0.35 : habit === "shop" && idle < 0.5) && speed < 0.15 && !aware;
    const goal = look ? clamp(wrap(Math.atan2(look.x - position.x, look.z - position.z) - body.rotation.y), -1.15, 1.15) : aware ? clamp(side, -1.15, 1.15) : reading ? 0 : kerb >= 0 ? Math.sin(kerb * 3.4) * 0.95 : idle * (speed > 0.15 ? 0.45 : talk ? 0.3 : 0.8);
    gaze = damp(gaze, goal, aware || look ? 6 : 2.2, dt);
    down = damp(down, reading ? 0.42 : 0, 5, dt);
    // Turn to face whoever is talking, then back again
    if ((!route || inTalk) && (!seat || (self && low <= 0)) && !(self && (speed > 0.15 || low > 0 || (!inTalk && kerb >= 0)))) {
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
    position, reset, update, assume,
    get greeting() { return greeting; },
    get translation() { return translation; },
    /** The resident who has this body now, and whether it can be lent. */
    get self() { return self; },
    get ready() { return !!dye; },
    id: who.id,
    near(pos: Vector3, reach = TALK) { return pos.distanceToSquared(position) < reach * reach; },
    /** How firmly a shoe came down this frame, or 0. */
    get tread() { return motion.tread; },
    get present() { return present; },
    /** What this person is saying to somebody else just now, and how high above the ground to show it. */
    get saying() {
      if (self) {
        const line = talking ? undefined : stage!.town.line(self);
        return line && { persian: line[0], english: line[1], height: ((low > 0.5 ? seat! + 1.13 : 1.98)) * scale, high: (self.female ? 1.5 : 1) / scale };
      }
      if (!talk || !present || talking || speed > 0.15) return;
      const { part, speaking, line } = turnOf(talk.about, clock);
      return speaking && part === talk.part ? { persian: line[0], english: line[1], height: (seat ? seat + 1.13 : 1.98) * scale, high: who.look?.moustache ? 1 : 1.5 / scale } : undefined;
    },
    greet() {
      nod = 0.01;
      if (self) [greeting, translation] = stage!.town.greet(self);
    },
    wave() { waving = 2.2; },
  };
}

export type Townsperson = ReturnType<typeof createPerson>;

/** Small diamond over whoever the mission is about, and a quiet ring on the ground that shows only from nearby. */
function createMarker(assets: Assets) {
  const { gem, float } = createDiamond(assets);
  const ring = new Mesh(new PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2), new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { near: { value: 1 } },
    vertexShader: "varying vec3 vSpot; void main() { vSpot = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec3 vSpot; uniform float near; void main() {
      float line = smoothstep(0.05, 0.02, abs(length(vSpot.xz) - 0.66)) * near;
      if (line < 0.01) discard;
      gl_FragColor = vec4(1.0, 0.72, 0.16, 0.6 * line); }`,
  }));
  ring.layers.set(DETAIL_LAYER);
  ring.renderOrder = 3;
  const root = new Object3D();
  root.add(ring);
  gem.parent?.add(root);
  return (at: Vector3 | undefined, player: Vector3, now: number) => {
    gem.visible = root.visible = !!at;
    if (!at) return;
    const far = Math.hypot(player.x - at.x, player.z - at.z);
    float(at.x, at.y + 2.18 + 0.2 * clamp(far / 11, 1, 6), at.z, far, now);
    root.position.set(at.x, at.y + 0.05, at.z);
    ring.material.uniforms.near.value = 1 - MathUtils.smoothstep(far, 9, 16);
  };
}

/** The guide with the floating marker, and everyone else out in the city. */
export function createPeople(assets: Assets, city: City) {
  const { guide: spot, people = [] } = city, ground = createSurface(city), turnOf = createChatter(city.conversations ?? {});
  let clock = 0;
  const movers: Mover[] = [];
  // Several people may share a model; the file is fetched once
  const files = new Map<string, ReturnType<Assets["loadGLB"]>>();
  const load: Assets["loadGLB"] = async (url) => {
    if (!files.has(url)) files.set(url, assets.loadGLB(url));
    const [{ clone }, file] = await Promise.all([import("three/addons/utils/SkeletonUtils.js"), files.get(url)!]);
    return { ...file, scene: clone(file.scene) as typeof file.scene };
  };
  const guide = createPerson(assets, load, { ...spot, id: "guide", at: [spot.x, spot.z] }, 0, ground, turnOf);
  guide.near = (pos) => pos.distanceToSquared(guide.position) < spot.radius * spot.radius;
  const others = people.map((who, i) => createPerson(assets, load, who, i + 1, ground, turnOf));
  /** Everybody with a body. More are added while the game runs, always to this same list. */
  const crowd = [guide, ...others];

  const town = city.society && createSociety(city.society, (x, z) => ground(x, z) === "asphalt"), collide = town && createCollider(city.blocks, 0.24);
  /** Bodies that residents take turns to use, each with its figure. */
  const bodies: { person: Townsperson; figure: number }[] = [], cast: Resident[] = [];
  let look = 0, mingling = 0;
  /** Finds a body for somebody who comes near: one that is free, or a new one of a figure that is seen least. */
  function embody(r: Resident) {
    const { figures } = town!, suits = (i: number) => figures[i].female === r.female && figures[i].ages.includes(r.age);
    const used = (i: number) => bodies.reduce((n, { figure, person }) => n + (figure === i && person.self ? 1 : 0), 0);
    if (r.figure < 0) {
      let best = Infinity;
      figures.forEach((_, i) => { const load = used(i) + ((r.dress * (i + 3)) % 97) / 100; if (suits(i) && load < best) { best = load; r.figure = i; } });
      if (r.figure < 0) return;
    }
    const spare = bodies.find(({ person, figure }) => figure === r.figure && !person.self);
    if (spare) return void (spare.person.ready && spare.person.assume(r));
    if (bodies.length < FIGURES) {
      if (bodies.some(({ person }) => !person.ready)) return;
      const figure = figures[r.figure], person = createPerson(assets, load, { model: figure.model, loose: figure.loose, at: [0, 9000], turn: 0, greeting: "", translation: "" }, 100 + bodies.length, ground, turnOf, { town: town!, collide: collide!, figure });
      bodies.push({ person, figure: r.figure });
      crowd.push(person);
      return;
    }
    const other = bodies.find(({ person, figure }) => suits(figure) && !person.self && person.ready);
    if (other) { r.figure = other.figure; other.person.assume(r); }
  }
  /** Gives those near the player a body and takes it from those who have left or gone indoors. */
  function direct(dt: number, player: Vector3, hour: number) {
    if (!town) return;
    if (town.update(dt, hour)) for (const { person } of bodies) person.assume();
    cast.length = 0;
    for (const { person } of bodies) {
      const r = person.self;
      if (!r) continue;
      if ((r.lead ? r.lead.at : r.at)?.inside || Math.hypot(r.x - player.x, r.z - player.z) > PART) person.assume();
      else cast.push(r);
    }
    if ((mingling += dt) > 0.4) { mingling = 0; town.mingle(cast); }
    if (++look % 3 || cast.length >= BODIES) return;
    let next: Resident | undefined, best = MEET;
    for (const r of town.near(player.x, player.z, MEET)) {
      if (r.shown) continue;
      const far = Math.hypot(r.x - player.x, r.z - player.z);
      if (far < best && !cast.some((o) => o !== r.lead && o !== r.mate && Math.hypot(o.x - r.x, o.z - r.z) < 0.5)) { best = far; next = r; }
    }
    if (next) embody(next);
  }

  const marker = createMarker(assets);
  /** Last person who waved the player over. */
  let beckoned: string | undefined;

  return {
    guide, crowd, town,
    /** Makes those close by stop and look at something loud. `force` is 0 for a horn. */
    alarm(at: Vector3, force: number) { town?.alarm(at.x, at.z, force, cast); },
    /** Lets the driver and the passengers of a car get out at these places. */
    alight(places: Vector3[], player: Vector3) { town?.alight(places, ["lend", "alight"], player.x, player.z); },
    find(id?: string) { return id ? crowd.find((person) => person.id === id) : undefined; },
    reset() {
      beckoned = undefined;
      for (const person of crowd) person.reset();
      town?.scatter();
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
      direct(dt, player, hour);
      for (const person of crowd) {
        person.update(dt, player, crowd, movers, driving, person === partner, hour, clock);
        const p = person.position;
        if (city.land) p.y = city.land.height(p.x, p.z);
      }
      marker(target?.position, player, now);
    },
  };
}
