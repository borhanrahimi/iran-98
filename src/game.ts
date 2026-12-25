import * as T from "three";

import { createWorld } from "./world";
import { createThirdPersonCamera } from "./camera";
import { createPlayer } from "./player";
import { createGuide } from "./npc";
import { Dialogue } from "./dialogue";
import { createMission } from "./mission";
import { createUI } from "./ui";
import { createVehicle } from "./vehicle";
import { createMinimap } from "./minimap";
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
  const guide = createGuide(assets, city.guide);
  const dialogue = new Dialogue();
  const mission = createMission(city.mission);
  const renderUI = createUI(city);
  const renderMap = createMinimap(city);
  const near = () => guide.near(player.position);
  let driving = false;
  if (vehicle) player.avoid(vehicle.footprint());

  function reset() {
    driving = false;
    vehicle?.reset();
    if (vehicle) player.avoid(vehicle.footprint());
    player.reset();
    view.reset(player.position);
    dialogue.close();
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

  function hint(inRange: boolean) {
    if (driving && vehicle) {
      const speed = `${Math.round(Math.abs(vehicle.speed) * 3.6)} km/h`;
      return Math.abs(vehicle.speed) < 1 ? `${speed} · W/S · Drive\u2002 A/D · Steer\u2002 E · Get out` : `${speed} · W/S · Drive\u2002 A/D · Steer\u2002 Space · Brake`;
    }
    if (inRange) return dialogue.open ? "E · Close" : "E · Talk to guide";
    if (vehicle?.near(player.position)) return "E · Drive";
  }

  function interact() {
    if (driving) return leaveCar();
    if (!near() && vehicle?.near(player.position)) {
      driving = true;
      view.drive(vehicle.root);
      return;
    }
    if (!near()) return;
    dialogue.toggle();
    mission.complete();
  }

  const input = bindInput(renderer.domElement, view, reset, interact);
  startLoop(renderer, (dt, now) => {
    assets.clock.value += dt;
    const yaw = view.update(dt);
    if (driving && vehicle) {
      vehicle.update(dt, input);
      view.chase(vehicle.heading, vehicle.speed, dt);
      player.ride(vehicle.position, vehicle.heading);
    } else player.update(dt, input, yaw);
    const inRange = !driving && near();
    if (!inRange) dialogue.close();
    guide.update(now, mission.completed);
    renderUI(dialogue.open, mission.label, hint(inRange));
    renderMap(player.position, player.rotation.y, mission.completed);
    view.follow(player.position, dt);
    followSun(player.position);
    if (finish) finish.render(scene);
    else renderer.render(scene, camera);
  });
}
