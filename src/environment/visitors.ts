import * as T from "three";
import { createCharacter } from "../character";
import { at, merge, surface, tint } from "./kit";
import { faceted, limb } from "./lowpoly";

/** Standing visitors near the gate. They are scenery: no movement and no dialogue. */
export function placeVisitors(parent: T.Object3D, painted: T.Material, womanAt: [x: number, z: number], manAt: [x: number, z: number]) {
  // Characters are Groups, so they stay under a plain Object3D
  const root = new T.Object3D();
  parent.add(root);
  const add = (geo: T.BufferGeometry, to: T.Object3D) => {
    const mesh = new T.Mesh(geo, painted);
    mesh.castShadow = mesh.receiveShadow = true;
    to.add(mesh);
  };

  // A woman in a long dark manteau and headscarf, with a tan shoulder bag
  const cloth = 0x23252e;
  const woman = createCharacter({ shirt: cloth, trousers: 0x1c1d24, shoes: 0x141418, hair: cloth, longSleeves: true });
  woman.body.position.set(womanAt[0], 0, womanAt[1]);
  woman.body.rotation.y = Math.PI - 0.25;
  woman.body.scale.setScalar(0.93);
  const ring = (rows: [y: number, rx: number, rz: number, cz: number][], paint: number) => tint(faceted(surface(12, rows.length - 1, (u, v, out) => {
    const [y, rx, rz, cz] = rows[Math.round(v * (rows.length - 1))], a = u * Math.PI * 2;
    out.set(Math.cos(a) * rx, y, Math.sin(a) * rz + cz);
  })), paint);
  add(merge([
    ring([[0.42, 0.25, 0.2, 0], [0.7, 0.22, 0.175, 0], [0.98, 0.18, 0.145, 0], [1.2, 0.185, 0.14, 0.005], [1.38, 0.2, 0.12, 0], [1.46, 0.12, 0.09, -0.005]], cloth),
    limb([-0.13, 1.44, 0.05], [0.25, 0.95, 0.09], 0.012, 0.012, 0xb98248, 4), limb([-0.13, 1.44, -0.06], [0.25, 0.95, -0.09], 0.012, 0.012, 0xb98248, 4),
    tint(at(faceted(new T.BoxGeometry(0.1, 0.24, 0.3)), 0.28, 0.85, 0), 0xd39a5b),
  ]), woman.torso);
  add(ring([[-0.12, 0.2, 0.13, -0.01], [-0.02, 0.12, 0.1, -0.01], [0.06, 0.092, 0.085, -0.022], [0.15, 0.104, 0.1, -0.018], [0.23, 0.092, 0.095, -0.012], [0.29, 0.06, 0.066, -0.01], [0.31, 0.002, 0.002, -0.01]], 0x1b1c23), woman.head);
  woman.arms.forEach((arm, i) => { arm.rotation.z = (i ? 1 : -1) * 0.16; });

  // An older man looking at the pavilion, hands clasped behind his back
  const man = createCharacter({ shirt: 0xeadfc6, trousers: 0x5c4330, shoes: 0x2b1d16, hair: 0x9a9a98 });
  man.body.position.set(manAt[0], 0, manAt[1]);
  man.body.rotation.y = Math.PI - 0.18;
  man.arms.forEach((arm, i) => {
    const s = i ? 1 : -1;
    arm.rotation.set(0.42, 0, s * 0.2);
    man.elbows[i].rotation.set(0.12, 0, -s * 0.95);
  });
  // Flat cap
  add(tint(faceted(at(new T.SphereGeometry(0.108, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 1.14), 0, 0.225, 0.012)), 0x77797c), man.head);
  root.add(woman.body, man.body);
}
