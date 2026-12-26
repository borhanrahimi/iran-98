import * as T from "three";

import { createTraffic } from "./vehicles/traffic";
import { createWorld } from "./world";
import { createThirdPersonCamera } from "./camera";
import { createPlayer } from "./player";
import { createPeople, type Townsperson } from "./characters/npc";
import { createCrowd } from "./collision";
import { Dialogue } from "./dialogue";
import { createMission } from "./mission";
import { createUI } from "./ui";
import { createDashboard } from "./dashboard";
import { createVehicle, type Vehicle } from "./vehicles/vehicle";
import { createBoarding } from "./vehicles/boarding";
import { createDriver } from "./vehicles/driver";
import { createCarEffects } from "./vehicles/effects";
import { WADER } from "./environment/water";
import { CLOUDS } from "./environment/clouds";
import { blow, WIND } from "./environment/wind";
import { createAudio } from "./audio";
import { createSurface } from "./footsteps";
import { createMaps } from "./map";
import { bindInput } from "./input";
import { startLoop } from "./loop";
import { createResolution } from "./resolution";
import { createFinish, supportsFinish } from "./finish";
import { keepShadows } from "./shadows";
import type { City } from "./cities/city";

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
  const applyQuality = ({ scale, fine }: import("./resolution").Quality) => {
    sharpness = scale;
    if (finish) finish.fine = fine;
    resize();
  };
  let adapt = createResolution(applyQuality);
  renderer.shadowMap.enabled = true;
  const shadows = keepShadows(renderer, sun);
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = 1.04;

  const player = createPlayer(assets, city);
  view.reset(player.position);
  const driver = createDriver(assets, vehicles.filter((car) => car.inParts)), boarding = createBoarding(player, driver, (shut) => audio.door(shut));
  const people = createPeople(assets, city);
  const { guide } = people;
  const traffic = city.traffic && createTraffic(scene, city, city.traffic);
  const pedestrians = createCrowd(people.crowd, 0.55);
  const movingCars = createCrowd(traffic?.probes ?? [], 1.12);
  const carPositions = [...vehicles, ...traffic?.probes ?? []].map((car) => car.position);
  player.share((from, to, velocity) => {
    pedestrians(from, to, velocity);
    movingCars(from, to, velocity);
  });
  const obstacles = [...people.crowd, ...traffic?.probes ?? []];
  for (const car of vehicles) car.share(obstacles);
  const dialogue = new Dialogue();
  const mission = createMission(city.mission);
  const renderUI = createUI(city), dashboard = createDashboard();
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
    traffic?.reset();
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
      return Math.abs(vehicle.speed) < 1 ? "W/S · Drive\u2002 A/D · Steer\u2002 E · Get out" : "W/S · Drive\u2002 A/D · Steer\u2002 Space · Brake\u2002 H · Horn\u2002 X · Wipers";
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

  const menu = document.createElement("dialog");
  menu.id = "pause";
  menu.innerHTML = `<h2>${city.name} <span lang="fa" dir="rtl">${city.persian}</span></h2>
    <p>Move with selected keys &bull; Shift Run &bull; Space Jump / climb<br>
    E Talk / drive &bull; F Door &bull; M Map<br>
    V Camera &bull; Hold C Look back &bull; Wheel Zoom<br>
    Space Brake &bull; H Horn &bull; X Wipers<br>
    N Sound &bull; T Time &bull; R Reset</p>
    <label>Resolution <select><option value="auto">Automatic</option><option value="1">Full</option><option value="0.75">75%</option></select></label>
    <label>Dialogue <select id="subtitles"><option value="both">Both languages</option><option value="fa">فارسی</option><option value="en">English</option></select></label>
    <label>Movement <select id="movement"><option value="wasd">WASD</option><option value="arrows">Arrow keys</option><option value="zqsd">ZQSD</option></select></label>
    <button>Resume</button>`;
  document.body.append(menu);
  const quality = menu.querySelector("select")!;
  const subtitles = menu.querySelector<HTMLSelectElement>("#subtitles")!;
  subtitles.onchange = () => {
    document.querySelector<HTMLElement>("#fa")!.hidden = subtitles.value === "en";
    document.querySelector<HTMLElement>("#en")!.hidden = subtitles.value === "fa";
  };
  const movement = menu.querySelector<HTMLSelectElement>("#movement")!;
  quality.onchange = () => {
    sharpness = quality.value === "auto" ? 1 : Number(quality.value);
    if (finish) finish.fine = sharpness === 1;
    resize();
    adapt = createResolution(applyQuality);
  };
  function pause() {
    if (menu.open) menu.close();
    else {
      if (document.pointerLockElement) document.exitPointerLock();
      menu.showModal();
    }
    audio.pause(menu.open);
  }
  menu.querySelector("button")!.onclick = pause;
  menu.oncancel = event => { event.preventDefault(); pause(); };
  const input = bindInput(renderer.domElement, view, {
    get movement() { return movement.value; },
    pause, get paused() { return menu.open; },
    reset, interact, door, wipers: () => { if (driving) vehicle?.wipers.toggle(); }, mute: audio.toggle, skip: daylight.skip,
    map() {
      maps.toggle();
      audio.pause(maps.open);
    },
    get busy() { return maps.open; },
  });
  /** Covered place that muffles the street. */
  const bazaar = city.places.find(({ indoors }) => indoors);
  const surfaceAt = createSurface(city), surface = () => surfaceAt(player.position.x, player.position.z);
  const mouth = new T.Vector3();
  startLoop(renderer, (dt, now) => {
    // The city waits while the map is open
    if (maps.open || menu.open) return;
    if (quality.value === "auto") adapt(dt);
    assets.clock.value += dt;
    daylight.update(dt);
    blow(dt, CLOUDS.cover);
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
      car.regard(car === vehicle ? 0 : car.distance(player.position));
      shadows.move(car.root, car === vehicle || car.busy);
    }
    effects.update(dt, driving ? vehicle : undefined);
    WADER.value.set(player.position.x, player.position.z, player.wet && !driving ? 1 : 0);
    partner = listener();
    if (!partner) dialogue.close();
    traffic?.update(dt, player.position, people.crowd, vehicles, daylight.hour);
    people.update(dt, now, player.position, driving && vehicle ? vehicle : undefined, carPositions, dialogue.open ? partner : undefined, people.find(mission.target), daylight.hour);
    maps.update({ pos: player.position, heading: player.rotation.y, yaw, driving, cars: vehicles.filter((car) => car !== vehicle).map((car) => car.position), objective: people.find(mission.target) });
    waypoint(maps.waypoint, now);
    renderUI(dialogue.open ? partner : undefined, mission.label, hint(), { distance: maps.distance, waypoint: !!maps.waypoint, pos: player.position }, daylight.label, daylight.sky);
    dashboard(driving ? vehicle?.spec : undefined, vehicle?.speed);
    const indoors = bazaar ? T.MathUtils.smoothstep(bazaar.radius + 6 - Math.hypot(player.position.x - bazaar.x, player.position.z - bazaar.z), 0, 12) : 0;
    const hear = (x: number, z: number) => {
      const dx = x - player.position.x, dz = z - player.position.z, far = Math.hypot(dx, dz);
      return { far, pan: ((dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(3, far)) * 0.85 };
    };
    if (traffic) {
      audio.traffic(traffic.fleet.filter(({ on }) => on).map(({ position, speed, spec, rank }) => ({ ...hear(position.x, position.z), speed, pitch: spec.pitch, id: rank })), indoors, dt);
      for (const { x, z, pitch } of traffic.hoots) { const { far, pan } = hear(x, z); audio.hoot(far, pan, pitch, indoors); }
    }
    // Conversations within earshot
    const overheard = dialogue.open || driving ? undefined : people.overheard(player.position);
    if (overheard) {
      const { person: { position }, line } = overheard;
      mouth.set(position.x, line.height, position.z).project(camera);
      const shown = mouth.z < 1 && Math.abs(mouth.x) < 0.95 && Math.abs(mouth.y) < 0.95;
      renderUI.overhear(shown ? line : undefined, (mouth.x + 1) / 2 * innerWidth, (1 - mouth.y) / 2 * innerHeight - 6);
      audio.speak({ ...hear(position.x, position.z), high: line.high }, dt);
    } else {
      renderUI.overhear();
      audio.speak(undefined, dt);
    }
    for (const { tread, position } of people.crowd) {
      if (!tread) continue;
      const dx = position.x - player.position.x, dz = position.z - player.position.z, far = Math.hypot(dx, dz);
      if (far < 13) audio.passer(surfaceAt(position.x, position.z), tread, far, (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(2.5, far) * 0.8, indoors);
    }
    audio.update(dt, {
      tread: driving || boarding.aboard ? 0 : player.motion.tread, surface,
      speed: driving && vehicle ? vehicle.speed : 0, engine: driving, throttle: vehicle?.throttle ?? 0, skid: driving && vehicle ? vehicle.skid : 0, growl: vehicle?.spec.growl ?? 1, horn: input.horn, night: daylight.night, impact: driving ? 0 : player.motion.impact, wet: player.wet, indoors, wind: WIND.value.x,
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
