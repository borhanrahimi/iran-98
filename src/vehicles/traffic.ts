import * as T from "three";
import type { City } from "../cities/city";
import type { Look } from "./coachwork";
import { shadeUnder } from "./parked";
import { platesFor } from "./plates";
import { buildTraffic, KINDS, type VehicleKind } from "./fleet";
import { DETAIL_LAYER } from "../environment/kit";
import { lightPool, NIGHT } from "../environment/night";
import { castNearby } from "../shadows";
import { createRoom, sampleRoute, type Route } from "./routes";
import { createCollider } from "../collision";
import { createDamage, dentFrom, severity } from "./damage";
import { createRoad, type Road } from "./road";
import { weigh, type Body } from "./vehicle";

const { clamp, damp } = T.MathUtils;
/** One of the drivers of a city: in what, on which of its routes, and how far along they start, from 0 to 1. */
export interface TrafficDriver<Name extends string = string> {
  kind: VehicleKind;
  paint?: number;
  route: Name;
  start: number;
  /** Who sits at the wheel. Each kind of vehicle has somebody already. */
  look?: Look;
}
/** Everyone else on the road. The first drivers are out at any hour, the last only when it is busy. */
export interface Traffic {
  routes: Record<string, Route>;
  drivers: TrafficDriver[];
  /** Number of the first driver's plate. The parked cars must not use it or those after it. */
  firstPlate: number;
}
type Streets = Pick<City, "blocks" | "map" | "plates" | "road" | "land">;
/** Share of the drivers on the road by the hour: a morning and an evening rush, and quiet nights. */
const BUSY: [hour: number, share: number][] = [[0, 0.34], [5, 0.34], [7.5, 1], [9.5, 0.8], [15, 0.8], [17, 1], [20.5, 0.9], [23, 0.45], [24, 0.34]];
export function busyness(hour: number) {
  const i = Math.max(1, BUSY.findIndex(([h]) => h >= hour)), [a, x] = BUSY[i - 1], [b, y] = BUSY[i];
  return x + ((y - x) * (hour - a)) / (b - a);
}

/** Sideways pull drivers accept, how hard they brake, and the space they leave, in meters and seconds. */
const PULL = 1.9, BRAKE = 2.6, GAP = 1.7, LOOK = 17;
/** Farther back from what stands still in the lane, to have room to steer round it. */
const STANDOFF = 3.7;
/** Vehicles come and go only this far from the player, and are not drawn beyond `UNSEEN`. */
const AWAY = 46, UNSEEN = 120;
/** In a big city drivers farther off than `LOST` turn up on some road near the player instead, `APPEAR` meters away. */
const LOST = 160, APPEAR = [88, 118];
/** Drivers take a hump at this speed. A car that was hit slides to rest at `SKID` m/s², and its driver needs `SHOCK` seconds to go on. */
const HUMP = 2.7, SKID = 6.5, SHOCK = 5;

type Spot = { position: T.Vector3 };
type Car = Spot & { heading?: number; speed?: number };
/** Something in the way: a circle on the ground. */
type Bar = { x: number; z: number; r: number; still: boolean; living: boolean; by?: Driver; soon?: boolean };
type Driver = ReturnType<typeof createDriver>;

function createDriver(scene: T.Scene, city: Streets, road: Road | undefined, { routes, firstPlate }: Traffic, { kind, paint, route: name, start, look }: TrafficDriver, rank: number) {
  const spec = KINDS[kind], route = routes[name], { root, state } = buildTraffic(kind, paint, false, look);
  root.name = `Traffic ${kind}`;
  const shade = shadeUnder(spec), plates = platesFor(kind, firstPlate + rank, city.plates);
  if (plates) root.add(plates);
  const beam = new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), lightPool(9, "beam"));
  beam.scale.set(spec.half + 1.3, 1, 4.6);
  beam.position.set(0, 0.03, spec.length / 2 + 4.7);
  for (const extra of [shade, beam]) { extra.layers.set(DETAIL_LAYER); root.add(extra); }
  scene.add(root);
  // Circles along the vehicle, for the people and cars around it
  const count = spec.length > 6 ? 5 : spec.length > 3 ? 3 : 1, reach = Math.max(0, spec.length / 2 - spec.half * 0.8);
  const probes = Array.from({ length: count }, () => ({ position: new T.Vector3() }));
  // Long vehicles only turn up where the bends are no tighter than on their own route
  const tight = sharpest(route) + 0.01, roams = Object.keys(routes).filter((key) => spec.length < 6 || sharpest(routes[key]) <= tight);
  // The shell is one piece, and only its bodywork gives way
  const mass = weigh(spec.half * 2, spec.length), damage = createDamage(root, state);
  /** How far a crash has moved it from its place on the route, and the speed of that. */
  const knock = { x: 0, z: 0, turn: 0, vx: 0, vz: 0, spin: 0, shock: 0 };
  return {
    solid: undefined as unknown as Body, mass, damage, knock, rise: 0, tip: 0, shape: { half: spec.half, long: spec.length / 2, ahead: 0 },
    kind, spec, route, name, rank, root, state, probes, reach, beam, limit: pace(route, spec, road) as Float32Array, roams, home: name, start: start * route.length,
    position: root.position, distance: 0, speed: 0, aside: 0, wanted: 0, heading: 0, turning: 0, waited: 0, patience: 0, on: true, blockedBy: undefined as Bar | undefined, lean: 0, dive: 0,
    paint, plate: firstPlate + rank,
    /** Its driver has handed it over, so it is not on the road. */
    lent: false,
  };
}

/** How fast one kind of vehicle takes every part of a route. */
function pace(route: Route, spec: (typeof KINDS)[VehicleKind], road: Road | undefined) {
  // The bend ahead limits the speed, early enough to brake for it
  const n = route.curve.length, step = route.length / n, limit = new Float32Array(n);
  for (let i = 0; i < n; i++) limit[i] = Math.min(spec.pace, Math.sqrt(PULL / Math.max(0.01, Math.abs(route.curve[i]))));
  if (road) for (let i = 0; i < n; i++) if (road.bump(route.points[i * 2], route.points[i * 2 + 1]) > 0.04) for (let k = -Math.ceil(spec.length / 2 / step); k <= spec.length / 2 / step; k++) limit[(i + k + n) % n] = Math.min(limit[(i + k + n) % n], HUMP);
  for (let lap = 0; lap < 2; lap++) for (let i = n - 1; i >= 0; i--) limit[i] = Math.min(limit[i], Math.sqrt(limit[(i + 1) % n] ** 2 + 2 * BRAKE * 0.7 * step));
  return limit;
}
const sharpest = ({ curve }: Route) => curve.reduce((most, bend) => Math.max(most, Math.abs(bend)), 0);

export type TrafficCar = Driver;

/** Drivers who keep right, slow for bends, queue, let people cross, steer round what will not move, and lose patience. */
export function createTraffic(scene: T.Scene, city: Streets, traffic: Traffic) {
  const road = createRoad(city), walls = createCollider(city.blocks, 0.8);
  const room = createRoom(city), paces = new Map<string, Float32Array>();
  const fleet = traffic.drivers.map((who, i) => createDriver(scene, city, road, traffic, who, i));
  const probes = fleet.flatMap((car) => car.probes), p = new T.Vector3(), q = new T.Vector3(), push = new T.Vector3();
  /** Speed of everyone on foot, to see who is about to step out. */
  const before: { x: number; z: number; vx: number; vz: number }[] = [];
  const hoots: { x: number; z: number; pitch: number }[] = [];
  let time = 0;
  const bendAt = ({ route: { curve, length } }: Driver, distance: number) => curve[Math.floor(((distance % length) / length) * curve.length) % curve.length];

  function place(car: Driver, dt = 0) {
    const { route, spec, state, root } = car;
    sampleRoute(route, car.distance, car.position, car.aside);
    // The body follows its axles, so long vehicles cut the inside of a bend a little
    const half = spec.length * 0.3;
    sampleRoute(route, car.distance + half, p, car.aside);
    sampleRoute(route, car.distance - half, q, car.aside);
    const slew = dt && car.speed > 0.2 ? Math.atan(car.turning / Math.max(1.5, car.speed)) : 0, bend = bendAt(car, car.distance);
    car.heading = Math.atan2(p.x - q.x, p.z - q.z) + slew + car.knock.turn;
    car.position.x += car.knock.x;
    car.position.z += car.knock.z;
    // Each axle climbs what lies under it
    if (road && dt) {
      const axle = spec.length * 0.31, sin = Math.sin(car.heading) * axle, cos = Math.cos(car.heading) * axle, at = (s: number) => road.bump(car.position.x + sin * s, car.position.z + cos * s), front = at(1), back = at(-1);
      car.rise = damp(car.rise, (front + back) / 2, 16, dt);
      car.tip = damp(car.tip, -Math.atan((front - back) / 2 / axle), 16, dt);
    }
    car.position.y += car.rise + (city.land?.height(car.position.x, car.position.z) ?? 0);
    car.lean = damp(car.lean, spec.lean * clamp((bend * car.speed * car.speed) / 9.8, -0.5, 0.5), 5, dt || 1);
    root.rotation.set(car.dive + car.tip, car.heading, -car.lean, "YXZ");
    state.steer.value = clamp(Math.atan(bend * spec.length * 0.62) + slew, -0.6, 0.6);
    car.probes.forEach(({ position }, i) => {
      const along = car.probes.length > 1 ? ((i / (car.probes.length - 1)) * 2 - 1) * car.reach : 0;
      position.set(car.position.x + Math.sin(car.heading) * along, 0, car.position.z + Math.cos(car.heading) * along);
    });
  }

  function show(car: Driver, on: boolean) {
    car.on = car.root.visible = on;
    car.speed = car.aside = car.wanted = car.waited = car.patience = car.turning = 0;
    car.blockedBy = undefined;
    car.rise = car.tip = 0;
    Object.assign(car.knock, { x: 0, z: 0, turn: 0, vx: 0, vz: 0, spin: 0, shock: 0 });
    if (car.damage.dents.length) car.damage.repair();
    // Out of everybody's way
    if (!on) for (const { position } of car.probes) position.set(1e4, 0, 1e4);
  }

  /** A driver who was hit: the car slides to rest, stands with its hazard lights on, and then finds its way back to the lane. */
  function reel(car: Driver, dt: number) {
    const { knock, state } = car, speed = Math.hypot(knock.vx, knock.vz);
    knock.shock -= dt;
    if (speed || knock.spin) {
      const slow = Math.max(0, 1 - (SKID * dt) / Math.max(speed, 1e-3)), x = car.position.x, z = car.position.z;
      knock.vx *= slow;
      knock.vz *= slow;
      knock.spin *= Math.exp(-3.5 * dt);
      if (Math.abs(knock.spin) < 0.02) knock.spin = 0;
      knock.x += knock.vx * dt;
      knock.z += knock.vz * dt;
      knock.turn += knock.spin * dt;
      // Not through houses, nor through the next car
      for (const s of [-1, 0, 1]) {
        p.set(x + Math.sin(car.heading) * car.reach * s, 0, z + Math.cos(car.heading) * car.reach * s);
        q.copy(p);
        q.x += knock.vx * dt;
        q.z += knock.vz * dt;
        const gx = q.x, gz = q.z;
        push.set(knock.vx, 0, knock.vz);
        walls(p, q, push);
        knock.x += q.x - gx;
        knock.z += q.z - gz;
        if (q.x !== gx || q.z !== gz) { knock.vx = push.x; knock.vz = push.z; }
      }
      for (const other of fleet) {
        if (other === car || !other.on || Math.hypot(other.position.x - x, other.position.z - z) > other.spec.length / 2 + car.spec.length / 2) continue;
        for (const a of car.probes) for (const b of other.probes) {
          const dx = b.position.x - a.position.x, dz = b.position.z - a.position.z, far = Math.hypot(dx, dz) || 1, into = (knock.vx * dx + knock.vz * dz) / far;
          if (far > car.spec.half + other.spec.half || into <= 0) continue;
          const blow = into / (1 / car.mass + 1 / other.mass);
          other.solid.shove((a.position.x + b.position.x) / 2, (a.position.z + b.position.z) / 2, dx / far, dz / far, blow, 0);
          knock.vx -= (dx / far) * blow / car.mass;
          knock.vz -= (dz / far) * blow / car.mass;
        }
      }
    }
    state.left.value = state.right.value = time % 0.8 < 0.42 ? 1 : 0;
    state.brake.value = 1;
    car.dive = damp(car.dive, 0, 6, dt);
    car.speed = 0;
    place(car, dt);
  }

  /** What the player's cars run into. */
  function solidOf(car: Driver): Body {
    const { position, mass, shape, knock, spec } = car, light = spec.half < 0.5;
    return {
      position, mass, shape,
      get present() { return car.on; },
      get heading() { return car.heading; },
      drift: (x, z, out) => out.set(Math.sin(car.heading) * car.speed + knock.vx + knock.spin * (z - position.z), 0, Math.cos(car.heading) * car.speed + knock.vz - knock.spin * (x - position.x)),
      shove(x, z, nx, nz, blow, give) {
        knock.x += nx * give;
        knock.z += nz * give;
        position.x += nx * give;
        position.z += nz * give;
        if (!blow) return;
        // Riders are only nudged along
        const kick = Math.min(blow / mass, light ? 1.6 : 14), rx = x - position.x, rz = z - position.z;
        knock.vx += Math.sin(car.heading) * car.speed + nx * kick;
        knock.vz += Math.cos(car.heading) * car.speed + nz * kick;
        car.speed = 0;
        const swing = (spec.length ** 2 + (spec.half * 2) ** 2) / 12;
        knock.spin = clamp(knock.spin + ((rz * nx - rx * nz) * kick) / swing, light ? -0.4 : -3, light ? 0.4 : 3);
        knock.shock = Math.max(knock.shock, kick > 0.6 ? SHOCK : 1.2);
        const hurt = severity(kick);
        if (!hurt || light) return;
        const sin = Math.sin(car.heading), cos = Math.cos(car.heading);
        car.damage.hit(dentFrom(p.set(clamp(rx * cos - rz * sin, -spec.half, spec.half), 0.55, clamp(rx * sin + rz * cos, -spec.length / 2, spec.length / 2)), q.set(nx * cos - nz * sin, 0, nx * sin + nz * cos), hurt));
      },
    };
  }

  /** Sends a driver to another route. */
  function assign(car: Driver, name: string) {
    if (car.name === name) return;
    const key = `${car.kind} ${name}`;
    if (!paces.has(key)) paces.set(key, pace(traffic.routes[name], car.spec, road));
    car.name = name;
    car.route = traffic.routes[name];
    car.limit = paces.get(key)!;
  }

  /** Puts a driver on some road near the player, out of sight in the distance. False when the first place thought of does not suit. */
  function turnUp(car: Driver, player: T.Vector3, bars: Bar[]) {
    const name = car.roams[Math.floor(Math.random() * car.roams.length)], route = traffic.routes[name], n = route.points.length / 2, from = Math.floor(Math.random() * n);
    // On from there to the first point that is far enough away and near enough
    for (let i = 0; i < n; i += 24) {
      const k = (from + i) % n, x = route.points[k * 2], z = route.points[k * 2 + 1], away = Math.hypot(x - player.x, z - player.z);
      if (away < APPEAR[0] || away > APPEAR[1]) continue;
      if (bars.some((bar) => Math.hypot(bar.x - x, bar.z - z) < 14)) return false;
      show(car, true);
      assign(car, name);
      car.distance = (k / n) * route.length;
      car.speed = car.limit[k] * 0.8;
      return true;
    }
    return false;
  }

  function reset() {
    for (const car of fleet) {
      car.lent = false;
      assign(car, car.home);
      show(car, true);
      car.distance = car.start;
      car.dive = car.lean = car.state.spin.value = 0;
      place(car);
    }
    before.length = 0;
  }

  /** Meters until something blocks the way when steering towards `aside`, and what it is. `from` below zero checks beside the vehicle too. */
  function look(car: Driver, bars: Bar[], aside: number, from = 0.4) {
    const front = car.spec.length / 2, { half } = car.spec;
    if (bars.length) for (let d = from; d < LOOK; d += 0.8) {
      const reach = d * 0.45;
      sampleRoute(car.route, car.distance + front + d, p, from < 0 ? aside : car.aside + clamp(aside - car.aside, -reach, reach));
      for (const bar of bars) if ((bar.x - p.x) ** 2 + (bar.z - p.z) ** 2 < (bar.r + half) ** 2) return { gap: d, bar };
    }
    return { gap: Infinity, bar: undefined };
  }

  /** Whether `other` is held up by `car` itself, not by where it is about to be. */
  const waitsFor = (other: Driver, car: Driver) => other.blockedBy?.by === car && !other.blockedBy.soon;

  /** A clear way round: nearest first, only over open road, and never into a bend, where oncoming drivers swing wide. */
  function wayRound(car: Driver, bars: Bar[]) {
    for (let d = 0; d < 14; d += 2) if (Math.abs(bendAt(car, car.distance + d)) > 0.05) return;
    for (const step of [0.7, 1.4, 2.1, 2.8]) for (const side of [1, -1]) {
      const aside = car.aside + side * step;
      let open = true;
      for (let d = -car.spec.length / 2; open && d < 13; d++) open = room(car.route, car.spec.half, car.distance + d, aside);
      if (open && look(car, bars, aside).gap > 11) return aside;
    }
  }

  function drive(car: Driver, dt: number, bars: Bar[]) {
    const { spec, route, state, knock } = car;
    if (knock.shock > 0 || knock.vx || knock.vz) return reel(car, dt);
    const { gap, bar } = look(car, bars, car.wanted);
    // Two drivers waiting for each other: the lower number goes first, and only squeezes past after a long wait
    const giving = !!bar?.by && bar.by.blockedBy?.by === car && car.rank < bar.by.rank && bar.by.speed < 0.3 && (gap > 1.2 || car.waited > 6);
    car.blockedBy = gap < 9 ? bar : undefined;
    let goal = car.limit[Math.floor((car.distance / route.length) * car.limit.length) % car.limit.length] * (1 - 0.18 * NIGHT.value);
    if (giving) goal = Math.min(goal, 1.4);
    else if (bar) goal = Math.min(goal, Math.sqrt(2 * BRAKE * Math.max(0, gap - (bar.still && !bar.by && Math.abs(car.wanted - car.aside) < 0.3 ? STANDOFF : GAP + (bar.living ? 0.6 : 0)))));
    if (Math.abs(car.wanted) > 0.1) goal = Math.min(goal, 4.2);
    if (knock.x || knock.z || knock.turn) goal = Math.min(goal, 2.5);
    if (goal < 0.12) goal = 0;

    // Stuck behind something that stays put
    car.waited = bar && gap < 9 && bar.still ? car.waited + dt : 0;
    if (bar && car.waited > (spec.half < 0.5 ? 0.5 : 1.4) && !bar.by?.blockedBy) {
      const way = wayRound(car, bars);
      if (way !== undefined) { car.wanted = way; car.waited = 0; }
    } else if (car.wanted && !bar && look(car, bars, 0, -spec.length - 0.6).gap > 13) car.wanted = 0;
    car.patience = goal === 0 && bar && !bar.by ? car.patience + dt : Math.min(0, car.patience);
    if (car.patience > 3.2) {
      car.patience = -3 - Math.random() * 3;
      hoots.push({ x: car.position.x, z: car.position.z, pitch: spec.pitch });
    }

    const was = car.speed;
    car.speed = goal > was ? Math.min(goal, was + spec.pull * dt) : Math.max(goal, was - (gap < 4 ? 9 : BRAKE * 1.7) * dt);
    state.brake.value = damp(state.brake.value, was - car.speed > 0.4 * dt || car.speed < 0.1 ? 1 : 0, 12, dt);
    car.dive = damp(car.dive, clamp(((was - car.speed) / Math.max(dt, 1e-3)) * 0.005, -0.012, 0.022), 6, dt);
    const travel = car.speed * dt;
    car.distance = (car.distance + travel) % route.length;
    state.spin.value = (state.spin.value + travel / spec.wheel) % (Math.PI * 2);
    const aside = car.aside + clamp((car.wanted - car.aside) * 2.4, -0.45 * car.speed, 0.45 * car.speed) * dt;
    car.turning = dt ? (aside - car.aside) / dt : 0;
    car.aside = Math.abs(aside) < 0.004 && !car.wanted ? 0 : aside;

    // Back into the lane after a crash, as fast as the wheels turn
    if (knock.x || knock.z || knock.turn) {
      const off = Math.hypot(knock.x, knock.z), keep = off > 0.01 ? Math.max(0, 1 - (0.4 * travel) / off) : 0;
      knock.x *= keep;
      knock.z *= keep;
      knock.turn = off > 0.01 || Math.abs(knock.turn) > 0.005 ? Math.atan2(Math.sin(knock.turn), Math.cos(knock.turn)) * Math.exp(-0.5 * travel) : 0;
    }

    // Signals: for the next bend, or for moving aside
    let bend = 0;
    for (let d = 3; d < 15; d += 2) { const next = bendAt(car, car.distance + d); if (Math.abs(next) > Math.abs(bend)) bend = next; }
    const turn = Math.abs(bend) > 0.09 ? Math.sign(bend) : Math.abs(car.wanted - car.aside) > 0.3 ? Math.sign(car.wanted - car.aside) : 0;
    const lit = (time + car.rank * 0.17) % 0.8 < 0.42 ? 1 : 0;
    state.left.value = turn > 0 ? lit : 0;
    state.right.value = turn < 0 ? lit : 0;
    place(car, dt);
  }

  for (const car of fleet) {
    car.damage.adopt(car.root);
    car.solid = solidOf(car);
  }
  reset();
  return {
    reset, fleet, probes, hoots,
    /** The vehicle that stands, or almost, within reach of somebody on foot. */
    stopped(pos: T.Vector3) {
      let best: Driver | undefined, gap = 1.5;
      for (const car of fleet) {
        if (!car.on || car.speed > 2.2 || Math.hypot(car.knock.vx, car.knock.vz) > 1) continue;
        const dx = pos.x - car.position.x, dz = pos.z - car.position.z, cos = Math.cos(car.heading), sin = Math.sin(car.heading);
        const far = Math.hypot(Math.max(0, Math.abs(dx * cos - dz * sin) - car.spec.half), Math.max(0, Math.abs(dx * sin + dz * cos) - car.spec.length / 2));
        if (far < gap) { gap = far; best = car; }
      }
      return best;
    },
    /** Takes a vehicle off the road, for as long as somebody else has it. */
    lend(car: Driver) { show(car, false); car.lent = true; },
    giveBack(car: Driver) { car.lent = false; },
    /** Everyone on the road, as something to run into. */
    bodies: fleet.map((car) => car.solid),
    /** `vehicles` are the player's cars, parked or driven. */
    update(dt: number, player: T.Vector3, people: Spot[], vehicles: Car[], hour = 13) {
      time += dt;
      hoots.length = 0;
      const wanted = Math.round(fleet.length * busyness(hour));
      const far = (position: T.Vector3) => Math.hypot(position.x - player.x, position.z - player.z);

      const bars: Bar[] = [];
      [{ position: player }, ...people].forEach(({ position: { x, z } }, i) => {
        const old = (before[i] ??= { x, z, vx: 0, vz: 0 });
        if (dt > 0) {
          const vx = (x - old.x) / dt, vz = (z - old.z) / dt, jump = Math.hypot(vx, vz) > 9;
          old.vx = jump ? 0 : damp(old.vx, vx, 8, dt);
          old.vz = jump ? 0 : damp(old.vz, vz, 8, dt);
          old.x = x;
          old.z = z;
        }
        const still = Math.hypot(old.vx, old.vz) < 0.25;
        bars.push({ x, z, r: 0.7, still, living: true });
        // Where they will be in a moment
        if (!still) for (const t of [0.7, 1.4]) bars.push({ x: x + old.vx * t, z: z + old.vz * t, r: 0.45, still: false, living: true });
      });
      for (const { position: { x, z }, heading = 0, speed = 0 } of vehicles) for (const k of [-1.3, 0, 1.3])
        bars.push({ x: x + Math.sin(heading) * k, z: z + Math.cos(heading) * k, r: 0.95, still: Math.abs(speed) < 0.3, living: false });
      for (const car of fleet) if (car.on) {
        for (const { position: { x, z } } of car.probes) bars.push({ x, z, r: car.spec.half + 0.15, still: car.speed < 0.1, living: false, by: car });
        // Traffic going straight on has priority: whoever joins it sees where it is about to be
        if (car.speed > 0.6 && Math.abs(bendAt(car, car.distance)) < 0.05) for (const t of [0.8, 1.6, 2.4]) {
          sampleRoute(car.route, car.distance + car.spec.length / 2 + car.speed * t, p, car.aside);
          bars.push({ x: p.x, z: p.z, r: car.spec.half + 0.5, still: false, living: false, by: car, soon: true });
        }
      }

      let moved = false;
      for (const car of fleet) {
        if (!car.on) {
          if (car.lent || car.rank >= wanted) continue;
          // Joins again at a quiet spot out of sight
          const distance = Math.random() * car.route.length;
          sampleRoute(car.route, distance, p);
          if (far(p) < AWAY || bars.some((bar) => Math.hypot(bar.x - p.x, bar.z - p.z) < 9)) continue;
          show(car, true);
          car.distance = distance;
          car.speed = car.spec.pace * 0.6;
        } else if (car.rank >= wanted && far(car.position) > AWAY) { show(car, false); continue; }
        // One at a time, the others follow in the next frames
        if (!moved && far(car.position) > LOST) moved = turnUp(car, player, bars);
        drive(car, dt, bars.filter((bar) => bar.by !== car && (!bar.soon || (Math.cos(car.heading - bar.by!.heading) < 0.94 && !waitsFor(bar.by!, car))) && Math.hypot(bar.x - car.position.x, bar.z - car.position.z) < LOOK + car.spec.length / 2 + 2));
        const away = far(car.position);
        car.root.visible = away < UNSEEN;
        castNearby(car.root, away < 40);
        car.beam.visible = NIGHT.value > 0.05 && away < 70;
      }
    },
  };
}
