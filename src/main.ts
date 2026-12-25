import * as T from "three";

// Edit these first. Distances are in meters.
const walkSpeed = 3.5;
const greeting = "سلام کاکو! به شیراز خوش اومدی!";
const translation = "Hey, friend! Welcome to Shiraz!";

const scene = new T.Scene();
scene.background = new T.Color(0x92cffa);
scene.fog = new T.Fog(0xffe5cb, 28, 85);
const camera = new T.PerspectiveCamera(55, 1, 0.1, 120);
const renderer = new T.WebGLRenderer({ antialias: true });
document.body.append(renderer.domElement);
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
resize();
window.addEventListener("resize", resize);
scene.add(new T.HemisphereLight(0xfffaff, 0xffdfbf, 1.7));
const sun = new T.DirectionalLight(0xffedcf, 2.15);
sun.position.set(-12, 20, 8);
sun.castShadow = renderer.shadowMap.enabled = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, {
  left: -24,
  right: 24,
  top: 24,
  bottom: -24,
});
sun.shadow.normalBias = 0.025;
scene.add(sun);

function mesh(
  geo: T.BufferGeometry,
  color: number,
  x: number,
  y: number,
  z: number,
  parent: T.Object3D = scene,
) {
  const m = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({ color, flatShading: true }),
  );
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
function box(
  w: number,
  h: number,
  d: number,
  c: number,
  x: number,
  y: number,
  z: number,
  parent: T.Object3D = scene,
) {
  return mesh(new T.BoxGeometry(w, h, d), c, x, y, z, parent);
}

// A compact, fictional garden walk inspired by Hafezieh
box(100, 0.2, 100, 0x77994c, 0, -0.18, 0);
for (let i = -6; i <= 9; i++)
  box(6, 0.1, 1.99, i % 2 ? 0xe0c8a9 : 0xe5ceaf, 0, -0.05, i * 2);
for (const side of [-1, 1]) {
  const x = side * 4.2;
  box(1.8, 0.15, 29, 0x37babb, x, -0.07, 2);
  for (const edge of [-1, 1])
    box(0.18, 0.22, 29, 0xe5c49b, x + edge * 0.94, 0.03, 2);
  for (let z = -12; z < 18; z += 4) {
    mesh(new T.ConeGeometry(1, 6.8, 8), 0x24593d, side * 6, 3.3, z);
    box(1.1, 0.56, 1.1, 0xb76441, side * 3.04, 0.28, z);
    for (let j = 0; j < 6; j++)
      mesh(
        new T.DodecahedronGeometry(0.32),
        j % 2 ? 0xcb3163 : 0xff789a,
        side * 3.04 + 0.36 * Math.cos(j),
        0.69,
        z + 0.4 * Math.sin(j),
      );
    box(4, 5 + Math.cos(z), 3.9, 0xd1ac80, side * 13, 1, z);
  }
}
for (let i = -5; i <= 5; i++)
  mesh(
    new T.ConeGeometry(12, 12 + 5 * Math.cos(i * 4), 6),
    0xb69589,
    i * 10,
    1,
    -43,
  );
for (let i = 0; i < 3; i++)
  mesh(
    new T.CylinderGeometry(5 - i * 0.32, 5 - i * 0.32, 0.25, 8),
    0xe5c59c,
    0,
    0.125 + 0.25 * i,
    -14,
  );
for (let i = 0; i < 8; i++) {
  const a = ((i + 0.5) * Math.PI) / 4;
  mesh(
    new T.CylinderGeometry(0.18, 0.22, 4.5, 12),
    0xffe2b2,
    3.7 * Math.cos(a),
    3,
    -14 + 3.7 * Math.sin(a),
  );
}
mesh(new T.CylinderGeometry(4.6, 4.4, 0.5, 8), 0x155c72, 0, 5.45, -14);
mesh(new T.CylinderGeometry(2.7, 4.65, 1.35, 8), 0x398c82, 0, 6.35, -14);
mesh(new T.ConeGeometry(2.7, 1, 8), 0x579f95, 0, 7.5, -14);

function person(shirt: number, x: number, z: number) {
  const body = new T.Group();
  scene.add(body);
  body.position.set(x, 0, z);
  box(0.55, 0.7, 0.34, shirt, 0, 1.06, 0, body);
  box(0.38, 0.42, 0.36, 0xc78458, 0, 1.61, 0, body);
  box(0.42, 0.19, 0.4, 0x251e20, 0, 1.79, 0, body);
  const legs = [-1, 1].map((s) => {
    box(0.15, 0.65, 0.2, 0xc78458, s * 0.36, 1, 0, body);
    box(0.18, 0.31, 0.25, shirt, s * 0.36, 1.24, 0, body);
    const hip = new T.Group();
    hip.position.set(0.15 * s, 0.76, 0);
    body.add(hip);
    box(0.22, 0.68, 0.27, 0x345373, 0, -0.33, 0, hip);
    box(0.23, 0.13, 0.36, 0xffffff, 0, -0.69, 0.035, hip);
    return hip;
  });
  return { body, legs };
}
const player = person(0x202028, 0, 10);
const guide = person(0x027c84, 0, -6);
const marker = mesh(new T.OctahedronGeometry(0.28), 0xffb611, 0, 2.5, -6);
const keys = new Set<string>();
const panel = document.querySelector("aside")!;
const task = document.querySelector("#task")!;
const help = document.querySelector("footer")!;
const controls = help.textContent;
const pos = player.body.position;
document.querySelector("#fa")!.textContent = greeting;
document.querySelector("#en")!.textContent = translation;
function near() {
  return pos.distanceTo(guide.body.position) < 2.6;
}
function reset() {
  pos.set(0, 0, 10);
  player.body.rotation.y = Math.PI;
  panel.hidden = marker.visible = true;
  task.textContent = "◆ Meet the guide at Hafezieh";
}
reset();
window.addEventListener("keydown", (e) => {
  keys.add(e.code);
  if (e.repeat) return;
  if (e.code === "KeyR") reset();
  if (e.code === "KeyE" && near()) {
    panel.hidden = !panel.hidden;
    marker.visible = false;
    task.textContent = "✓ Welcome to Shiraz";
  }
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("blur", () => keys.clear());
let last = performance.now(),
  stride = 0;
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const dx = Number(keys.has("KeyD")) - Number(keys.has("KeyA"));
  const dz = Number(keys.has("KeyS")) - Number(keys.has("KeyW"));
  const moving = dx !== 0 || dz !== 0;
  if (moving) {
    const speed =
      walkSpeed * (keys.has("ShiftLeft") || keys.has("ShiftRight") ? 1.8 : 1);
    const step = (speed * dt) / Math.hypot(dx, dz);
    pos.x = T.MathUtils.clamp(pos.x + dx * step, -2, 2);
    pos.z = T.MathUtils.clamp(pos.z + dz * step, -5, 12);
    player.body.rotation.y = Math.atan2(dx, dz);
    stride += speed * dt * 3;
  }
  player.legs[0].rotation.x = moving ? 0.55 * Math.sin(stride) : 0;
  player.legs[1].rotation.x = -player.legs[0].rotation.x;
  marker.rotation.y = now * 0.002;
  if (!near()) panel.hidden = true;
  help.textContent = near()
    ? panel.hidden
      ? "E · Talk to guide"
      : "E · Close"
    : controls;
  camera.position.set(pos.x, 3.2, pos.z + 5.1);
  camera.lookAt(pos.x, 1.38, pos.z - 2);
  renderer.render(scene, camera);
});
