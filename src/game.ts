import * as T from "three";

import { createWorld } from "./world";
import { createThirdPersonCamera } from "./camera";
import { createPlayer } from "./player";
import { createPeople, type Townsperson } from "./npc";
import { createCrowd } from "./collision";
import { Dialogue } from "./dialogue";
import { createMission } from "./mission";
import { createUI } from "./ui";
import { createVehicle, type Vehicle } from "./vehicle";
import { createBoarding } from "./boarding";
import { createDriver } from "./driver";
import { createCarEffects } from "./effects";
import { WADER } from "./environment/water";
import { createAudio } from "./audio";
import { createSurface } from "./footsteps";
import { createMaps } from "./map";
import { bindInput } from "./input";
import { startLoop } from "./loop";
import { createResolution } from "./resolution";
import { createFinish, supportsFinish } from "./finish";
import { keepShadows } from "./shadows";
import type { City } from "./city";

const isBalanced = () => new URLSearchParams(location.search).get("quality") === "balanced";

/** The finish smooths edges in its own buffer, so the canvas only needs to when drawing to it directly. */
export function createRenderer() {
  const renderer = new T.WebGLRenderer({ antialias: isBalanced() || !supportsFinish(), powerPreference: "high-performance" });
  // Near to far, so hidden surfaces are rejected before they are shaded
  renderer.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.z - b.z || a.id - b.id);
  return renderer;
}

export async function startGame(city: City, renderer = createRenderer()) {
  const { scene, assets, sun, followSun, daylight, live } = await createWorld(city);
  const vehicles = (city.cars ?? []).flatMap((spec) => createVehicle(scene, city, spec) ?? []);
  /** The car being driven, or getting in and out of. */
  let vehicle: Vehicle | undefined;
  const view = createThirdPersonCamera(scene);
  const { camera } = view;
  const finish = isBalanced() ? undefined : createFinish(renderer, camera);

  document.body.append(renderer.domElement);
  let sharpness = 1;
  function resize() {
    const pixelBudget = finish ? 2560 * 1440 : 1920 * 1080;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75, Math.sqrt(pixelBudget / (innerWidth * innerHeight))) * sharpness);
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    finish?.resize();
  }
  resize();
  window.addEventListener("resize", resize);
  const adapt = createResolution(({ scale, fine }) => {
    sharpness = scale;
    if (finish) finish.fine = fine;
    resize();
  });
  renderer.shadowMap.enabled = true;
  const shadows = keepShadows(renderer, sun);
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = 1.04;

  const player = createPlayer(assets, city);
  view.reset(player.position);
  const driver = createDriver(assets, vehicles), boarding = createBoarding(player, driver, (shut) => audio.door(shut));
  const people = createPeople(assets, city);
  const { guide } = people;
  player.share(createCrowd(people.crowd, 0.55));
  for (const car of vehicles) car.share(people.crowd);
  const dialogue = new Dialogue();
  const mission = createMission(city.mission);
  const renderUI = createUI(city);
  const maps = createMaps(city), audio = createAudio();
  const waypoint = createBeacon(scene), effects = createCarEffects(scene, assets.clock);
  let driving = false;
  /** Tells everyone where the parked cars stand now. */
  function survey() {
    player.avoid(vehicles.flatMap((car) => car.footprint()));
    for (const car of vehicles) car.avoid(vehicles.filter((other) => other !== car).flatMap((other) => other.footprint()));
  }
  /** The nearest car within reach of its door. */
  function ride() {
    const [car] = vehicles.map((car) => ({ car, far: car.distance(player.position) })).sort((a, b) => a.far - b.far);
    return car && car.far < 1.5 ? car.car : undefined;
  }
  /** Whoever E would talk to. The guide comes first, then the car, then anyone else close by. */
  function listener() {
    if (driving || boarding.active) return;
    if (dialogue.open) return people.nearest(player.position, partner);
    if (guide.near(player.position)) return guide;
    if (!ride()) return people.nearest(player.position);
  }
  let partner: Townsperson | undefined;
  survey();

  function reset() {
    driving = false;
    boarding.cancel();
    driver.show();
    vehicle = undefined;
    daylight.reset();
    maps.clear();
    for (const car of vehicles) car.reset();
    effects.clear();
    survey();
    player.reset();
    view.reset(player.position);
    dialogue.close();
    partner = undefined;
    people.reset();
    mission.reset();
  }

  /** Gets out once the car has almost stopped. With the driver's side blocked, the player leaves by any free side. */
  function leaveCar() {
    const car = vehicle, spot = car && Math.abs(car.speed) < 1 ? car.exit()?.clone() : undefined;
    if (!car || !spot) return;
    driving = false;
    car.wipers.stop();
    car.park();
    survey();
    const out = () => {
      driver.show();
      car.park();
      player.stepOut(spot, car.heading);
      vehicle = undefined;
      view.drive();
    };
    const { step, door } = car.spec;
    if (boarding.leave(car, () => { car.point(step.x, Math.min(step.z, door.back + 0.12), spot); out(); })) return;
    out();
  }

  function takeCar(car: Vehicle) {
    vehicle = car;
    const start = () => {
      driving = true;
      if (car.shut()) audio.door(true);
      car.wipers.sweep();
      effects.start();
      car.park();
      driver.show(car);
      view.drive(car.root);
    };
    if (!boarding.enter(car, start)) start();
  }

  function hint() {
    if (driving && vehicle) {
      const speed = `${Math.round(Math.abs(vehicle.speed) * 3.6)} km/h`;
      return Math.abs(vehicle.speed) < 1 ? `${speed} · W/S · Drive\u2002 A/D · Steer\u2002 E · Get out` : `${speed} · W/S · Drive\u2002 A/D · Steer\u2002 Space · Brake\u2002 H · Horn\u2002 X · Wipers`;
    }
    if (partner) return dialogue.open ? "E · Close" : partner === guide ? "E · Talk to guide" : "E · Say hello";
    if (boarding.active) return "";
    const car = ride();
    if (car) {
      const door = car.doorNear(player.position);
      return `E · Drive the ${car.spec.name}` + (door < 0 ? "" : `\u2002 F · ${car.isOpen(door) ? "Close" : "Open"} the door`);
    }
  }

  function interact() {
    if (boarding.active || player.climbing) return;
    if (driving) return leaveCar();
    partner = listener();
    const car = !partner && ride();
    if (car) return takeCar(car);
    if (!partner) return;
    dialogue.toggle();
    if (dialogue.open) partner.greet();
    mission.meet(partner.id);
  }

  function door() {
    if (driving || boarding.active || player.climbing) return;
    const car = ride(), i = car ? car.doorNear(player.position) : -1;
    if (car && i >= 0) audio.door(car.swing(i));
  }

  const input = bindInput(renderer.domElement, view, {
    reset, interact, door, wipers: () => { if (driving) vehicle?.wipers.toggle(); }, mute: audio.toggle, skip: daylight.skip,
    map() {
      maps.toggle();
      audio.pause(maps.open);
    },
    get busy() { return maps.open; },
  });
  /** How far inside the covered bazaar the player is, for sound. */
  const bazaar = city.places.find(({ name }) => name === "Vakil Bazaar");
  const surfaceAt = createSurface(city), surface = () => surfaceAt(player.position.x, player.position.z);
  startLoop(renderer, (dt, now) => {
    // The city waits while the map is open
    if (maps.open) return;
    adapt(dt);
    assets.clock.value += dt;
    daylight.update(dt);
    live?.(dt, player.position);
    const yaw = view.update(dt);
    if (driving && vehicle) {
      vehicle.update(dt, input);
      driver.update(dt);
      view.chase(vehicle.heading, vehicle.speed, dt);
      player.ride(vehicle.position, vehicle.heading);
    } else if (boarding.active && vehicle) {
      boarding.update(dt);
      if (boarding.aboard) view.attend(vehicle.root, vehicle.heading, dt);
      else view.trail(player.rotation.y, player.velocity, dt);
    } else {
      player.update(dt, input, yaw, dialogue.open);
      view.trail(player.rotation.y, player.velocity, dt);
    }
    for (const car of vehicles) {
      car.light(driving && car === vehicle, daylight.night);
      car.tend(dt);
      shadows.move(car.root, car === vehicle || car.busy);
    }
    effects.update(dt, driving ? vehicle : undefined);
    WADER.value.set(player.position.x, player.position.z, player.wet && !driving ? 1 : 0);
    partner = listener();
    if (!partner) dialogue.close();
    people.update(dt, now, player.position, driving && vehicle ? vehicle : undefined, vehicles.map((car) => car.position), dialogue.open ? partner : undefined, people.find(mission.target));
    maps.update({ pos: player.position, heading: player.rotation.y, yaw, driving, cars: vehicles.filter((car) => car !== vehicle).map((car) => car.position), objective: people.find(mission.target) });
    waypoint(maps.waypoint, now);
    renderUI(dialogue.open ? partner : undefined, mission.label, hint(), { distance: maps.distance, waypoint: !!maps.waypoint, pos: player.position }, daylight.label, daylight.sky);
    const indoors = bazaar ? T.MathUtils.smoothstep(bazaar.radius + 6 - Math.hypot(player.position.x - bazaar.x, player.position.z - bazaar.z), 0, 12) : 0;
    for (const { tread, position } of people.crowd) {
      if (!tread) continue;
      const dx = position.x - player.position.x, dz = position.z - player.position.z, far = Math.hypot(dx, dz);
      if (far < 13) audio.passer(surfaceAt(position.x, position.z), tread, far, (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(2.5, far) * 0.8, indoors);
    }
    audio.update(dt, {
      tread: driving || boarding.aboard ? 0 : player.motion.tread, surface,
      speed: driving && vehicle ? vehicle.speed : 0, engine: driving, throttle: vehicle?.throttle ?? 0, skid: driving && vehicle ? vehicle.skid : 0, growl: vehicle?.spec.growl ?? 1, horn: input.horn, night: daylight.night, impact: driving ? 0 : player.motion.impact, wet: player.wet, indoors,
    });
    view.follow(player.position, dt);
    followSun(player.position, yaw);
    if (finish) finish.render(scene);
    else renderer.render(scene, camera);
  });
  return { scene, camera, player, vehicles, vehicle: vehicles[0], daylight, effects };
}

/** Column of light over the waypoint, tall enough to see above the houses. */
function createBeacon(scene: T.Scene) {
  const beacon = new T.Mesh(new T.CylinderGeometry(0.45, 0.45, 40, 16, 1, true).translate(0, 20, 0), new T.MeshBasicMaterial({
    color: 0xb45cff, transparent: true, opacity: 0.35, side: T.DoubleSide, depthWrite: false, fog: false,
  }));
  beacon.visible = false;
  // Detail layer: the pool reflection skips it
  beacon.layers.set(1);
  scene.add(beacon);
  return (spot: [x: number, z: number] | undefined, now: number) => {
    beacon.visible = !!spot;
    if (!spot) return;
    beacon.position.set(spot[0], 0, spot[1]);
    beacon.material.opacity = 0.3 + 0.08 * Math.sin(now * 0.003);
  };
}
