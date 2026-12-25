import { BufferAttribute, type MeshStandardMaterial, type SkinnedMesh, Vector3 } from "three";

/** Figures whose locks swing freely, and those in long coats. Everyone else only has a shirt hem to move. */
const LOCKS = ["shiraz-streetwear", "shiraz-student", "shiraz-hoodie", "shiraz-kid", "shiraz-farid", "shiraz-milad"];
const LONG = ["shiraz-lady", "shiraz-mina", "shiraz-nika", "shiraz-granny", "shiraz-sara", "shiraz-girl", "shiraz-chador",
  ...["leila", "zahra", "parisa", "taraneh", "bahar", "nane", "azam", "mahin", "shirin", "roya", "reception", "golnar"].map((name) => "shiraz-" + name)];
const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** How freely each corner moves: hair, then cloth. Worked out once for each model. */
function loosen({ geometry, skeleton }: SkinnedMesh, model: string) {
  if (geometry.hasAttribute("loose")) return;
  const { position, skinIndex, skinWeight } = geometry.attributes, loose = new Float32Array(position.count * 2), names = skeleton.bones.map((bone) => bone.name);
  for (let i = 0; i < position.count; i++) {
    const share = { head: 0, trunk: 0, other: 0 };
    for (let k = 0; k < 4; k++) {
      const name = names[skinIndex.getComponent(i, k)];
      share[name === "Head" ? "head" : /^(Chest|Thigh)/.test(name) ? "trunk" : "other"] += skinWeight.getComponent(i, k);
    }
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    if (share.head > 0.9 && LOCKS.includes(model)) loose[i * 2] = clamp((y - 1.72) / 0.13) ** 1.4;
    if (share.trunk < 0.98) continue;
    if (LONG.includes(model)) loose[i * 2 + 1] = clamp((0.95 - y) / 0.5) ** 1.3;
    // The hem hangs outside the trousers
    else if (y > 0.8 && Math.hypot(x / 0.2, z / 0.165) > 1.02) loose[i * 2 + 1] = 0.7 * clamp((1.02 - y) / 0.18);
  }
  geometry.setAttribute("loose", new BufferAttribute(loose, 2));
}

/** A weight on a spring that trails behind the body. */
function spring(hertz: number, damping: number) {
  const at = new Vector3(), speed = new Vector3(), pull = (2 * Math.PI * hertz) ** 2, drag = 4 * Math.PI * hertz * damping;
  return {
    at, speed,
    step(dt: number, x: number, z: number) {
      for (let left = dt; left > 0; left -= 1 / 90) {
        const h = Math.min(left, 1 / 90);
        speed.x += ((x - at.x) * pull - speed.x * drag) * h;
        speed.y += (-at.y * pull - speed.y * drag) * h;
        speed.z += ((z - at.z) * pull - speed.z * drag) * h;
        at.addScaledVector(speed, h).clampLength(0, 0.05);
      }
    },
  };
}

/** Lets hair and hems trail, bounce and settle with the way the body moves. The shader does the bending. */
export function createFlutter(figure: SkinnedMesh, model: string) {
  loosen(figure, model);
  const hair = spring(2.5, 0.28), cloth = spring(1.6, 0.36), hairSwing = { value: hair.at }, clothSwing = { value: cloth.at }, ripple = { value: new Vector3() };
  const material = figure.material = (figure.material as MeshStandardMaterial).clone();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { hairSwing, clothSwing, ripple });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 loose;\nuniform vec3 hairSwing, clothSwing, ripple;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        transformed += loose.x * hairSwing + loose.y * clothSwing;
        transformed.xz += normalize(position.xz + 0.0001) * loose.y * ripple.y * sin(ripple.x - position.y * 14.0 + position.x * 17.0);`);
  };
  let time = Math.random() * 10;
  /** Speeds are in the body's own space, m/s and radians per second. `tread` is a shoe coming down. */
  return (dt: number, ahead: number, side: number, turn: number, tread: number) => {
    if (!dt) return;
    time += dt;
    const wind = 0.0035 * Math.sin(time * 1.1) + 0.0025 * Math.sin(time * 2.7 + 1);
    hair.speed.y -= tread * 0.3;
    cloth.speed.y -= tread * 0.1;
    hair.step(dt, wind - side * 0.004 - turn * 0.0035, wind * 0.6 - ahead * 0.0042);
    cloth.step(dt, wind * 1.4 - side * 0.006 - turn * 0.005, wind - ahead * 0.0062);
    ripple.value.set(time * (3 + ahead * 2.4), 0.003 + Math.min(0.012, ahead * 0.0024), 0);
  };
}
