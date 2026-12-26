import { BoxGeometry, CylinderGeometry, Mesh, MeshStandardMaterial, OctahedronGeometry, type SkinnedMesh } from "three";
import { at, merge, tint } from "../environment/kit";
import { onBone } from "./face";

const painted = new MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), screen = new MeshStandardMaterial({ color: 0x9fc6e8, emissive: 0x8fbce6, emissiveIntensity: 0.55, roughness: 0.3 });

/** Full carrier bag in the left hand. Keep it upright by turning the mesh. */
export function giveBag(figure: SkinnedMesh, color: number) {
  const body = new CylinderGeometry(0.115, 0.1, 0.27, 6, 1).scale(1, 1, 0.55), handle = (z: number) => at(tint(new BoxGeometry(0.13, 0.014, 0.008), color), 0, -0.006, z);
  const bag = new Mesh(merge([
    at(tint(body, color), 0, -0.29, 0), at(tint(new CylinderGeometry(0.108, 0.108, 0.02, 6).scale(1, 1, 0.5), 0x5b3d26), 0, -0.155, 0),
    ...[-0.018, 0.018].flatMap((z) => [handle(z), ...[-0.06, 0.06].map((x) => at(tint(new BoxGeometry(0.018, 0.17, 0.008), color), x, -0.09, z))]),
    // Bread and greens stick out of the top
    at(tint(new BoxGeometry(0.06, 0.16, 0.03).rotateZ(0.3), 0xcf9550), 0.04, -0.1, 0), at(tint(new OctahedronGeometry(0.05), 0x5d9a38), -0.045, -0.13, 0),
  ]), painted);
  bag.position.set(0.222, 0.75, 0.012);
  bag.castShadow = bag.receiveShadow = true;
  onBone(figure, "ForearmL").add(bag);
  return bag;
}

/** Something to eat in the right hand: saffron ice cream in a cone, or a wrapped sandwich. */
export function giveFood(figure: SkinnedMesh, kind: "ice" | "wrap") {
  const food = new Mesh(merge(kind === "ice"
    ? [tint(new CylinderGeometry(0.034, 0.008, 0.11, 7), 0xc98a45), at(tint(new OctahedronGeometry(0.047, 1), 0xf4c542), 0, 0.078, 0), at(tint(new OctahedronGeometry(0.014), 0x6b8f3a), 0.02, 0.118, 0.016)]
    : [tint(new CylinderGeometry(0.032, 0.03, 0.12, 7), 0xf1eee6), at(tint(new CylinderGeometry(0.03, 0.031, 0.07, 7), 0xd9a05a), 0, 0.09, 0), at(tint(new OctahedronGeometry(0.02), 0x5d9a38), 0.008, 0.125, 0)]), painted);
  // Upright while the forearm points up and forward
  food.position.set(-0.212, 0.745, 0.055);
  food.rotation.x = 1.9;
  food.castShadow = true;
  onBone(figure, "ForearmR").add(food);
  return food;
}

/** Telephone in the right hand, put away until it is made visible. */
export function givePhone(figure: SkinnedMesh) {
  const phone = new Mesh(tint(new BoxGeometry(0.068, 0.145, 0.011), 0x1b1d22), painted), glass = new Mesh(new BoxGeometry(0.058, 0.128, 0.003), screen);
  glass.position.z = 0.006;
  phone.add(glass);
  phone.position.set(-0.212, 0.735, 0.062);
  phone.rotation.x = -0.15;
  phone.visible = false;
  onBone(figure, "ForearmR").add(phone);
  return phone;
}
