import * as T from "three";

import { createWorld } from "./world";
import { createThirdPersonCamera } from "./camera";
import { createPlayer } from "./player";
import { createPeople, type Townsperson } from "./npc";
import { createCrowd } from "./collision";
import { Dialogue } from "./dialogue";
import { createMission } from "./mission";
import { createUI } from "./ui";
import { createVehicle } from "./vehicle";
import { createAudio } from "./audio";
import { createMaps } from "./map";
import { bindInput } from "./input";
import { startLoop } from "./loop";
import { createFinish } from "./finish";
import type { City } from "./city";

export async function startGame(city: City, renderer = new T.WebGLRenderer({ antialias: true, powerPreference: "high-performance" })) {
  const { scene, assets, followSun } = await createWorld(city);
  const vehicle = createVehicle(scene, city);
  const view = createThirdPersonCamera(scene);
  const { camera } = view;
  const balanced = new URLSearchParams(location.search).get("quality") === "balanced";
  const finish = balanced ? undefined : createFinish(renderer, camera);

  document.body.append(renderer.domElement);
  function resize() {
    const pixelBudget = finish ? 2560 * 1440 : 1920 * 1080;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75, Math.sqrt(pixelBudget / (innerWidth * innerHeight))));
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    finish?.resize();
  }
  resize();
  window.addEventListener("resize", resize);
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = 1.04;

  const player = createPlayer(assets, city);
  view.reset(player.position);
  const people = createPeople(assets, city);
  const { guide } = people;
  player.share(createCrowd(people.crowd, 0.55));
  vehicle?.share(people.crowd);
  const dialogue = new Dialogue();
  const mission = createMission(city.mission);
  const renderUI = createUI(city);
  const maps = createMaps(city), audio = createAudio();
  const waypoint = createBeacon(scene);
  let driving = false;
  /** Whoever E would talk to. The guide comes first, then the car, then anyone else close by. */
  function listener() {
    if (driving) return;
    if (dialogue.open) return people.nearest(player.position, partner);
    if (guide.near(player.position)) return guide;
    if (!vehicle?.near(player.position)) return people.nearest(player.position);
  }
  let partner: Townsperson | undefined;
  if (vehicle) player.avoid(vehicle.footprint());

  function reset() {
    driving = false;
    maps.clear();
    vehicle?.reset();
    if (vehicle) player.avoid(vehicle.footprint());
    player.reset();
    view.reset(player.position);
    dialogue.close();
    partner = undefined;
    people.reset();
    mission.reset();
  }

  /** Steps out once the car has almost stopped and a door has room to open. */
  function leaveCar() {
    const spot = vehicle && Math.abs(vehicle.speed) < 1 ? vehicle.exit() : undefined;
    if (!vehicle || !spot) return;
    driving = false;
    vehicle.park();
    player.avoid(vehicle.footprint());
    player.stepOut(spot);
    view.drive();
  }

  function hint() {
    if (driving && vehicle) {
      const speed = `${Math.round(Math.abs(vehicle.speed) * 3.6)} km/h`;
      return Math.abs(vehicle.speed) < 1 ? `${speed} · W/S · Drive\u2002 A/D · Steer\u2002 E · Get out` : `${speed} · W/S · Drive\u2002 A/D · Steer\u2002 Space · Brake\u2002 H · Horn`;
    }
    if (partner) return dialogue.open ? "E · Close" : partner === guide ? "E · Talk to guide" : "E · Say hello";
    if (vehicle?.near(player.position)) return "E · Drive";
  }

  function interact() {
    if (driving) return leaveCar();
    partner = listener();
    if (!partner && vehicle?.near(player.position)) {
      driving = true;
      view.drive(vehicle.root);
      return;
    }
    if (!partner) return;
    dialogue.toggle();
    if (dialogue.open) partner.greet();
    mission.meet(partner.id);
  }

  const input = bindInput(renderer.domElement, view, {
    reset, interact, mute: audio.toggle,
    map() {
      maps.toggle();
      audio.pause(maps.open);
    },
    get busy() { return maps.open; },
  });
  /** How far inside the covered bazaar the player is, for sound. */
  const bazaar = city.places.find(({ name }) => name === "Vakil Bazaar");
  const before = new T.Vector3().copy(player.position);
  startLoop(renderer, (dt, now) => {
    // The city waits while the map is open
    if (maps.open) return;
    assets.clock.value += dt;
    const yaw = view.update(dt);
    if (driving && vehicle) {
      vehicle.update(dt, input);
      view.chase(vehicle.heading, vehicle.speed, dt);
      player.ride(vehicle.position, vehicle.heading);
    } else {
      player.update(dt, input, yaw);
      view.trail(player.rotation.y, player.velocity, dt);
    }
    partner = listener();
    if (!partner) dialogue.close();
    people.update(dt, now, player.position, driving && vehicle ? vehicle : undefined, vehicle?.position, dialogue.open ? partner : undefined, people.find(mission.target));
    maps.update({ pos: player.position, heading: player.rotation.y, yaw, driving, car: vehicle?.position, objective: people.find(mission.target) });
    waypoint(maps.waypoint, now);
    renderUI(dialogue.open ? partner : undefined, mission.label, hint(), { distance: maps.distance, waypoint: !!maps.waypoint, pos: player.position });
    const step = driving ? 0 : before.distanceTo(player.position);
    before.copy(player.position);
    audio.update(dt, {
      step: step < 2 ? step : 0, speed: driving && vehicle ? vehicle.speed : 0, engine: driving, horn: input.horn,
      indoors: bazaar ? T.MathUtils.smoothstep(bazaar.radius + 6 - Math.hypot(player.position.x - bazaar.x, player.position.z - bazaar.z), 0, 12) : 0,
    });
    view.follow(player.position, dt);
    followSun(player.position, yaw);
    if (finish) finish.render(scene);
    else renderer.render(scene, camera);
  });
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
