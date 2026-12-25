import * as T from "three";

import { createWorld } from "./world";
import { createThirdPersonCamera } from "./camera";
import { createPlayer } from "./player";
import { createGuide } from "./npc";
import { Dialogue } from "./dialogue";
import { createMission } from "./mission";
import { createUI } from "./ui";
import { createMinimap } from "./minimap";
import { bindInput } from "./input";
import { startLoop } from "./loop";
import { createFinish } from "./finish";
import type { City } from "./city";

export async function startGame(city: City, renderer = new T.WebGLRenderer({ antialias: true })) {
  const { scene, assets } = await createWorld(city);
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

  function reset() {
    player.reset();
    view.reset(player.position);
    dialogue.close();
    mission.reset();
  }

  function interact() {
    if (!near()) return;
    dialogue.toggle();
    mission.complete();
  }

  const input = bindInput(renderer.domElement, view, reset, interact);
  startLoop(renderer, (dt, now) => {
    assets.clock.value += dt;
    player.update(dt, input, view.update(dt));
    const inRange = near();
    if (!inRange) dialogue.close();
    guide.update(now, mission.completed);
    renderUI(inRange, dialogue.open, mission.label);
    renderMap(player.position, player.rotation.y, mission.completed);
    view.follow(player.position, dt);
    if (finish) finish.render(scene);
    else renderer.render(scene, camera);
  });
}
