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
import { createVehicle, type Knock, type Vehicle } from "./vehicles/vehicle";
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
import { DETAIL, PRESETS, saveGraphics, savedGraphics, type Graphics } from "./graphics";
import { createDiamond } from "./diamond";
import type { Assets } from "./assets";
import { createFinish, supportsFinish } from "./finish";
import { keepShadows } from "./shadows";
import { createTravel } from "./travel";
import { createTakeover } from "./vehicles/takeover";
import type { TrafficCar } from "./vehicles/traffic";
import type { City, Land } from "./cities/city";

const isBalanced = () => new URLSearchParams(location.search).get("quality") === "balanced";

/** The finish smooths edges in its own buffer, so the canvas only needs to when drawing to it directly. */
export function createRenderer() {
  const renderer = new T.WebGLRenderer({ antialias: isBalanced() || !supportsFinish(), powerPreference: "high-performance" });
  // Near to far, so hidden surfaces are rejected before they are shaded
  renderer.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.z - b.z || a.id - b.id);
  return renderer;
}

export async function startGame(city: City, renderer = createRenderer()) {
  const { scene, assets, sun, followSun, shadowReach, daylight, live } = await createWorld(city);
  const vehicles = (city.cars ?? []).flatMap((spec) => createVehicle(scene, city, spec) ?? []);
  /** The car being driven, or getting in and out of. */
  let vehicle: Vehicle | undefined;
  const view = createThirdPersonCamera(scene, city.land);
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
    // A machine that needs a coarser picture also gets fewer small things to draw
    DETAIL.reach = scale < 0.85 ? 0.5 : 1;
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
  const carPositions: T.Vector3[] = [], takeover = createTakeover(scene, city, traffic);
  player.share((from, to, velocity) => {
    pedestrians(from, to, velocity);
    movingCars(from, to, velocity);
  });
  /** Tells everyone which cars there are. */
  function enrol() {
    carPositions.splice(0, Infinity, ...[...vehicles, ...traffic?.probes ?? []].map((car) => car.position));
    for (const car of vehicles) car.meet([...vehicles.map(({ solid }) => solid), ...traffic?.bodies ?? []]);
  }
  for (const car of vehicles) car.share(people.crowd);
  enrol();
  /** How hard the bodywork scrapes along something, 0 to 1, fading in between. */
  let scrape = 0, quiet = 0;
  const dialogue = new Dialogue();
  const mission = createMission(city.mission);
  const renderUI = createUI(city), dashboard = createDashboard();
  const maps = createMaps(city), audio = createAudio(), travel = createTravel(city);
  const waypoint = createBeacon(scene, assets, city.land), effects = createCarEffects(scene, assets.clock);
  let driving = false;
  /** Tells everyone where the parked cars stand now. */
  function survey() {
    player.avoid(vehicles.flatMap((car) => car.footprint()));
    for (const car of vehicles) car.avoid(vehicles.filter((other) => other !== car).flatMap((other) => other.footprint()));
  }
  /** The car somebody could mend now: the one they stand by or sit in, once it has stopped. */
  function wreck() {
    const car = driving ? vehicle : boarding.active ? undefined : ride();
    return car && car.hurt && Math.abs(car.speed) < 0.5 ? car : undefined;
  }
  function repair() {
    const car = wreck();
    if (!car) return;
    car.repair();
    audio.repair();
  }
  /** Sound, splinters and a shaken view for whatever the cars hit during this frame. */
  function answer(dt: number) {
    scrape = Math.max(0, scrape - dt * 7);
    quiet -= dt;
    for (const car of vehicles) {
      if (!car.knocks.length) continue;
      const near = car.position.distanceTo(player.position) < 30, driven = driving && car === vehicle;
      let worst: Knock | undefined, dragged: Knock | undefined;
      for (const knock of car.knocks) {
        if (knock.kind === "scrape") dragged = knock;
        else if (!worst || knock.force > worst.force) worst = knock;
      }
      car.knocks.length = 0;
      if (!near) continue;
      if (dragged) {
        scrape = Math.max(scrape, Math.min(1, dragged.force * 0.6));
        effects.knock(dragged);
      }
      if (!worst) continue;
      if (worst.kind === "crash") {
        effects.knock(worst);
        if (worst.force > 1.2) people.alarm(car.position, worst.force);
        // One crash is many small contacts
        if (quiet <= 0 || worst.force > 3) { audio.crash(worst.force); quiet = 0.16; }
      } else audio.bump(worst.force);
      if (driven) view.shake(worst.kind === "crash" ? worst.force / 7 : worst.force / 14);
    }
  }
  /** Makes a car out of the traffic one of those the player can drive. */
  function hail(car: TrafficCar) {
    const found = takeover.take(car);
    if (!found) return;
    const { vehicle: taken, exits } = found;
    taken.share(people.crowd);
    vehicles.push(taken);
    enrol();
    survey();
    people.alight(exits, player.position);
    return taken;
  }
  /** Takes cars from the traffic out of the game again that nobody needs. */
  function giveBack(all = false) {
    const gone = takeover.settle(player.position, vehicle, all);
    if (!gone.length) return;
    for (const car of gone) { vehicles.splice(vehicles.indexOf(car), 1); driver.forget(car); }
    enrol();
    survey();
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
    if (!ride() && !takeover.near(player.position)) return people.nearest(player.position);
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
    giveBack(true);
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
      view.drive(car.root, car.spec.boxes[0].depth, car.spec.boxes[1].top);
    };
    if (!boarding.enter(car, start)) start();
  }

  function hint() {
    const mend = wreck() ? "\u2002 B\u00a0·\u00a0Repair" : "";
    if (driving && vehicle) {
      return Math.abs(vehicle.speed) < 1 ? "W/S · Drive\u2002 A/D · Steer\u2002 E · Get out" + mend : "W/S · Drive\u2002 A/D · Steer\u2002 Space · Brake\u2002 H · Horn\u2002 X · Wipers";
    }
    if (!boarding.active && travel.near(player.position)) return "E · See the flights";
    if (partner) return dialogue.open ? "E · Close" : partner === guide ? "E · Talk to guide" : "E · Say hello";
    if (boarding.active) return "";
    const car = ride();
    if (car) {
      const door = car.doorNear(player.position);
      return `E · Drive the ${car.spec.name}` + (door < 0 ? "" : `\u2002 F · ${car.isOpen(door) ? "Close" : "Open"} the door`) + mend;
    }
    const passing = takeover.near(player.position);
    if (passing) return `E · Take the ${takeover.nameOf(passing)}`;
  }

  function interact() {
    if (boarding.active || player.climbing) return;
    if (!driving && travel.near(player.position)) return travel.show();
    if (driving) return leaveCar();
    partner = listener();
    const car = !partner && ride();
    if (car) return takeCar(car);
    const passing = !partner && takeover.near(player.position), taken = passing && hail(passing);
    if (taken) return takeCar(taken);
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
    Space Brake &bull; H Horn &bull; X Wipers &bull; B Repair<br>
    N Sound &bull; T Time &bull; R Reset</p>
    <label>Graphics <select id="graphics"><option value="auto">Automatic</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label>
    <label>Resolution <select id="resolution"><option value="auto">Automatic</option><option value="1">Full</option><option value="0.75">75%</option></select></label>
    <label>Dialogue <select id="subtitles"><option value="both">Both languages</option><option value="fa">فارسی</option><option value="en">English</option></select></label>
    <label>Movement <select id="movement"><option value="wasd">WASD</option><option value="arrows">Arrow keys</option><option value="zqsd">ZQSD</option></select></label>
    <button>Resume</button>`;
  document.body.append(menu);
  const quality = menu.querySelector<HTMLSelectElement>("#resolution")!, graphics = menu.querySelector<HTMLSelectElement>("#graphics")!;
  const subtitles = menu.querySelector<HTMLSelectElement>("#subtitles")!;
  subtitles.onchange = () => {
    document.querySelector<HTMLElement>("#fa")!.hidden = subtitles.value === "en";
    document.querySelector<HTMLElement>("#en")!.hidden = subtitles.value === "fa";
  };
  const movement = menu.querySelector<HTMLSelectElement>("#movement")!;
  /** Puts both choices to work. A fixed resolution also overrules the one of the preset. */
  function choose() {
    const preset = graphics.value === "auto" ? undefined : PRESETS[graphics.value as Exclude<Graphics, "auto">], fixed = quality.value === "auto" ? undefined : Number(quality.value);
    applyQuality({ scale: fixed ?? preset?.scale ?? 1, fine: preset?.fine ?? (fixed ?? 1) === 1 });
    DETAIL.reach = preset?.detail ?? 1;
    shadowReach(preset?.shadows ?? 1);
    adapt = createResolution(applyQuality);
  }
  quality.onchange = choose;
  graphics.onchange = () => { saveGraphics(graphics.value as Graphics); choose(); };
  graphics.value = savedGraphics();
  if (graphics.value !== "auto") choose();
  function pause() {
    if (travel.open) return;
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
    pause, get paused() { return menu.open || travel.open; },
    reset, interact, door, repair, wipers: () => { if (driving) vehicle?.wipers.toggle(); }, mute: audio.toggle, skip: daylight.skip,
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
    if (maps.open || menu.open || travel.open) return;
    if (quality.value === "auto" && graphics.value === "auto") adapt(dt);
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
    let moved = false;
    for (const car of vehicles) if (!(driving && car === vehicle) && car.coast(dt)) moved = true;
    if (moved) survey();
    giveBack();
    answer(dt);
    for (const car of vehicles) {
      if (car === vehicle || car.distance(player.position) < 40) effects.fume(dt, car);
      car.light(driving && car === vehicle, daylight.night);
      car.tend(dt);
      car.regard(car === vehicle ? 0 : car.distance(player.position));
      shadows.move(car.root, car === vehicle || car.busy);
    }
    effects.update(dt, driving ? vehicle : undefined);
    WADER.value.set(player.position.x, player.position.z, player.wet && !driving ? 1 : 0);
    partner = listener();
    if (!partner) dialogue.close();
    if (driving && input.horn && vehicle) people.alarm(vehicle.position, 0);
    traffic?.update(dt, player.position, people.crowd, vehicles, daylight.hour);
    people.update(dt, now, player.position, driving && vehicle ? vehicle : undefined, carPositions, dialogue.open ? partner : undefined, people.find(mission.target), daylight.hour);
    maps.update({ pos: player.position, heading: player.rotation.y, yaw, driving, objective: people.find(mission.target) });
    waypoint(maps.waypoint, player.position, now);
    renderUI(dialogue.open ? partner : undefined, mission.label, hint(), { distance: maps.distance, waypoint: !!maps.waypoint, pos: player.position }, daylight.label, daylight.sky);
    dashboard(driving ? vehicle?.spec : undefined, vehicle?.speed, vehicle?.health);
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
      mouth.set(position.x, position.y + line.height, position.z).project(camera);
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
      speed: driving && vehicle ? vehicle.speed : 0, engine: driving, throttle: vehicle?.throttle ?? 0, skid: driving && vehicle ? vehicle.skid : 0, scrape, rough: driving && vehicle ? vehicle.rough : 0, growl: vehicle?.spec.growl ?? 1, horn: input.horn, night: daylight.night, impact: driving ? 0 : player.motion.impact, wet: player.wet, indoors, wind: WIND.value.x,
    });
    view.follow(player.position, dt);
    followSun(player.position, yaw);
    if (finish) finish.render(scene);
    else renderer.render(scene, camera);
  });
  return { scene, camera, player, people, traffic, vehicles, vehicle: vehicles[0], daylight, effects };
}

/** Golden diamond over the waypoint. It floats higher the further away it is, to be seen above traffic and trees. */
function createBeacon(scene: T.Scene, assets: Assets, land?: Land) {
  const { gem, float } = createDiamond(assets);
  gem.visible = false;
  scene.add(gem);
  return (spot: [x: number, z: number] | undefined, { x, z }: T.Vector3, now: number) => {
    gem.visible = !!spot;
    if (!spot) return;
    const far = Math.hypot(x - spot[0], z - spot[1]);
    float(spot[0], (land?.height(...spot) ?? 0) + 2.2 + Math.min(9, Math.max(0, far - 12) * 0.12), spot[1], far, now);
  };
}
