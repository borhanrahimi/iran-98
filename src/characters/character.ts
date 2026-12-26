import * as T from "three";
import { faceted } from "../environment/lowpoly";
import { at, merge, noise, surface, tint } from "../environment/kit";

export interface Look {
  shirt: number;
  trousers?: number;
  shoes?: number;
  skin?: number;
  hair?: number;
  /** Waistcoat worn open over the shirt. */
  vest?: number;
  longSleeves?: boolean;
  moustache?: boolean;
}

export interface Rig {
  body: T.Group;
  /** Moves with the gait, so `body` stays at the exact gameplay position. */
  torso: T.Object3D;
  head: T.Object3D;
  legs: T.Group[];
  knees: T.Object3D[];
  feet: T.Object3D[];
  arms: T.Object3D[];
  elbows: T.Object3D[];
}

/** Cross-section: height, half width, half depth, forward offset, sideways offset. */
type Ring = [y: number, rx: number, rz: number, cz?: number, cx?: number];

/** Smooth limb or garment through elliptical rings, listed bottom to top. */
function loft(rings: Ring[], color: T.ColorRepresentation | ((angle: number, y: number) => T.Color), square = 2, folds = 0, girth?: (angle: number, y: number) => number) {
  const flat = typeof color === "function" ? undefined : new T.Color(color);
  // Cloth has folds: build it from broad flat facets like the player's clothes
  const broad = folds > 0;
  const around = girth ? 36 : broad ? 10 : 20, along = (rings.length - 1) * (girth ? 3 : broad ? 1 : 4);
  const value = (v: number, k: number) => {
    const s = v * (rings.length - 1), i = Math.min(Math.floor(s), rings.length - 2), t = s - i;
    const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map((n) => rings[T.MathUtils.clamp(n, 0, rings.length - 1)][k] ?? 0);
    const m0 = (c - a) / 2, m1 = (d - b) / 2, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * b + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c + (t3 - t2) * m1;
  };
  const shape = surface(around, along, (u, v, out) => {
    const a = u * Math.PI * 2, cos = Math.cos(a), sin = Math.sin(a);
    const y = value(v, 0), crease = (1 + folds * (noise(u * 6, y * 16, 6) - 0.5)) * (girth?.(a, y) ?? 1);
    const round = (n: number) => Math.sign(n) * Math.pow(Math.abs(n), 2 / square);
    out.set(
      value(v, 4) + round(cos) * Math.max(0.0005, value(v, 1)) * crease, y,
      value(v, 3) + round(sin) * Math.max(0.0005, value(v, 2)) * crease,
    );
  }, (u, _v, p) => flat ?? (color as (angle: number, y: number) => T.Color)(u * Math.PI * 2, p.y));
  if (!broad) return shape;
  const cut = faceted(shape), shades = cut.getAttribute("color");
  for (let i = 0; i < shades.count; i++) {
    const k = 0.9 + 0.2 * noise(Math.floor(i / 3) * 0.71, rings.length * 3.3);
    shades.setXYZ(i, shades.getX(i) * k, shades.getY(i) * k, shades.getZ(i) * k);
  }
  return cut;
}

const ball = (r: number, x: number, y: number, z: number, color: T.ColorRepresentation, sx = 1, sy = 1, sz = 1) =>
  at(tint(new T.SphereGeometry(r, 12, 9).scale(sx, sy, sz), color), x, y, z);

/** Head point for a direction given by turn `a` and polar height `b`; the neck joint is the origin. */
function skull(a: number, b: number, out: T.Vector3) {
  const y = -Math.cos(b), ring = Math.sin(b), front = Math.sin(a);
  const jaw = T.MathUtils.smoothstep(-y, 0.05, 1);
  const width = 0.077 * (1 - 0.24 * jaw), depth = front > 0 ? 0.094 - 0.004 * jaw : 0.098 * (1 - 0.3 * jaw);
  return out.set(Math.cos(a) * ring * width, 0.155 + y * 0.12, front * ring * depth + 0.014 + 0.012 * jaw);
}

function headGeometry(skin: T.Color, hair: T.Color, moustache: boolean) {
  const shadow = skin.clone().lerp(hair, 0.28), lips = skin.clone().lerp(new T.Color(0x8c3b32), 0.45);
  const face = surface(28, 22, (u, v, out) => {
    skull(u * Math.PI * 2, v * Math.PI, out);
    if (out.z < 0.04) return;
    // Eye sockets and cheekbones
    const socket = Math.exp(-(((Math.abs(out.x) - 0.031) / 0.017) ** 2) - ((out.y - 0.168) / 0.014) ** 2);
    const cheek = Math.exp(-(((Math.abs(out.x) - 0.042) / 0.02) ** 2) - ((out.y - 0.128) / 0.02) ** 2);
    out.z += cheek * 0.004 - socket * 0.009;
  }, (_u, _v, p) => {
    const beard = p.z > 0.005 && p.y < 0.115 ? T.MathUtils.smoothstep(0.115 - p.y, 0, 0.03) : 0;
    return skin.clone().lerp(shadow, beard * 0.75);
  });
  // The hair shell only rises above the scalp behind the hairline
  const cap = surface(36, 26, (u, v, out) => {
    const a = u * Math.PI * 2, front = Math.sin(a);
    skull(a, v * Math.PI, out);
    const line = front > 0.25 ? 0.212 + 0.012 * (1 - front) : T.MathUtils.lerp(0.075, 0.15, T.MathUtils.smoothstep(front, -0.35, 0.25));
    const cover = T.MathUtils.smoothstep(out.y, line - 0.008, line + 0.02);
    const lock = noise(u * 30, v * 9, 30) * 0.011 + (front > 0 ? 0.01 * front : 0);
    const k = 0.95 + cover * (0.115 + lock * 3);
    out.set(out.x * k, 0.155 + (out.y - 0.155) * k, 0.012 + (out.z - 0.012) * k);
  }, (u, v) => hair.clone().multiplyScalar(0.75 + 0.7 * noise(u * 44, v * 6, 44)));
  const parts = [
    face, cap,
    loft([[-0.05, 0.062, 0.062, -0.006], [0, 0.054, 0.056, 0], [0.06, 0.051, 0.055, 0.004], [0.1, 0.05, 0.055, 0.006]], skin),
    // Nose bridge, tip and wings
    loft([[0.118, 0.004, 0.004, 0.104], [0.126, 0.0135, 0.013, 0.109], [0.14, 0.0095, 0.012, 0.109], [0.162, 0.007, 0.009, 0.103], [0.18, 0.004, 0.004, 0.1]], skin),
    ball(0.0075, -0.0095, 0.1255, 0.105, skin), ball(0.0075, 0.0095, 0.1255, 0.105, skin),
    ball(0.02, 0, 0.0965, 0.0975, lips, 0.95, 0.24, 0.42), ball(0.02, 0, 0.0885, 0.0965, lips, 0.8, 0.27, 0.42),
  ];
  for (const s of [-1, 1]) {
    parts.push(
      ball(0.0118, s * 0.031, 0.167, 0.0865, 0xf4efe6, 1.15, 0.72, 0.8),
      ball(0.0058, s * 0.0305, 0.167, 0.0935, 0x2a1a10, 1, 1, 0.5),
      ball(0.0135, s * 0.031, 0.1745, 0.0865, skin, 1.15, 0.42, 0.85),
      at(tint(new T.CapsuleGeometry(0.0042, 0.024, 3, 6).rotateZ(Math.PI / 2 + s * 0.02), hair), s * 0.0315, 0.187, 0.0975, s * 0.3),
      ball(0.021, s * 0.0785, 0.152, 0.004, skin, 0.36, 1.25, 0.8),
    );
    if (moustache) parts.push(at(tint(new T.CapsuleGeometry(0.0072, 0.022, 4, 8).rotateZ(Math.PI / 2 + s * 0.28), hair), s * 0.0145, 0.1065, 0.1035, s * 0.35));
  }
  return merge(parts);
}

const cloth = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, envMapIntensity: 0.8 });

/** The joints alone, for a figure that is never without its model. */
function createJoints(): Rig {
  const joint = <J extends T.Object3D>(node: J, parent: T.Object3D, x: number, y: number, z: number) => { node.position.set(x, y, z); parent.add(node); return node; };
  const body = new T.Group(), torso = joint(new T.Object3D(), body, 0, 0, 0), head = joint(new T.Object3D(), torso, 0, 1.495, 0), sides = [-1, 1];
  // Slightly large heads match the proportions of the player model
  head.scale.setScalar(1.1);
  const arms = sides.map((s) => joint(new T.Object3D(), torso, s * 0.186, 1.39, -0.006)), elbows = arms.map((arm) => joint(new T.Object3D(), arm, 0, -0.295, 0));
  const legs = sides.map((s) => joint(new T.Group(), body, s * 0.088, 0.9, 0)), knees = legs.map((leg) => joint(new T.Object3D(), leg, 0, -0.43, 0)), feet = knees.map((knee) => joint(new T.Object3D(), knee, 0, -0.38, 0));
  return { body, torso, head, legs, knees, feet, arms, elbows };
}

/** Adult about 1.77 m tall, facing +Z. Each joint holds a single merged mesh. Without a look it is only the joints. */
export function createCharacter(look?: Look): Rig {
  if (!look) return createJoints();
  const shirt = new T.Color(look.shirt), skin = new T.Color(look.skin ?? 0xc08a62), hair = new T.Color(look.hair ?? 0x1b1512);
  const trousers = new T.Color(look.trousers ?? 0x345373), shoes = new T.Color(look.shoes ?? 0xeae6dd);
  const vest = look.vest === undefined ? undefined : new T.Color(look.vest);

  const { body, torso, head, legs, knees, feet, arms, elbows } = createJoints();
  function wear(node: T.Object3D, parts: T.BufferGeometry[]) {
    const mesh = new T.Mesh(merge(parts), cloth);
    mesh.castShadow = mesh.receiveShadow = true;
    node.add(mesh);
  }

  const trunk: Ring[] = [
    [0.875, 0.182, 0.138], [0.9, 0.182, 0.138], [1.0, 0.168, 0.122], [1.1, 0.157, 0.109, 0.004], [1.22, 0.172, 0.118, 0.008],
    [1.32, 0.186, 0.119, 0.004], [1.385, 0.194, 0.102, -0.004], [1.435, 0.165, 0.084, -0.01], [1.475, 0.098, 0.07, -0.008], [1.505, 0.064, 0.062, -0.002],
  ];
  const seam = shirt.clone().multiplyScalar(0.62), light = shirt.clone().lerp(new T.Color(0xffffff), 0.35);
  const clothes = [
    loft(trunk, (a, y) => {
      if (y < 0.905) return seam;
      return Math.abs(a - Math.PI / 2) < 0.04 ? seam : shirt;
    }, 2.35, 0.02),
    loft([[0.79, 0.03, 0.04], [0.815, 0.09, 0.05], [0.86, 0.148, 0.084], [0.93, 0.153, 0.106], [0.99, 0.14, 0.095]], trousers, 2.2, 0.02),
    // Collar stands proud of the neck
    loft([[1.475, 0.079, 0.074, 0.002], [1.505, 0.075, 0.073, 0.004], [1.53, 0.069, 0.068, 0.002], [1.532, 0.056, 0.056, 0.002]], light.clone().lerp(shirt, 0.8)),
  ];
  // The waistcoat dips under the shirt along its front opening, which gives a crisp edge
  if (vest) clothes.push(loft(trunk.slice(0, 9), vest, 2.35, 0.01, (a, y) => {
    const open = 0.05 + Math.max(0, y - 1.12) * 1.5;
    return T.MathUtils.lerp(0.95, 1.045, T.MathUtils.smoothstep(Math.abs(a - Math.PI / 2), open - 0.06, open + 0.12)) - T.MathUtils.smoothstep(y, 1.41, 1.45) * 0.09;
  }));
  for (const s of [-1, 1]) clothes.push(at(tint(new T.BoxGeometry(0.046, 0.026, 0.006).rotateZ(s * 0.5).rotateY(s * 0.45).rotateX(-0.5), shirt.clone().lerp(light, 0.3)), s * 0.031, 1.489, 0.071));
  for (let i = 0; i < 5; i++) clothes.push(ball(0.006, 0, 0.98 + i * 0.095, 0.1165 + (i > 1 ? 0.0085 : 0.001), light, 1, 1, 0.5));

  wear(torso, clothes);
  wear(head, [headGeometry(skin, hair, look.moustache ?? false)]);
  for (const [i, s] of [-1, 1].entries()) {
    const sleeve = look.longSleeves ? shirt : skin;
    const upper = [loft([[-0.3, 0.043, 0.046], [-0.2, 0.05, 0.054], [-0.08, 0.053, 0.06], [0, 0.05, 0.062], [0.03, 0.036, 0.048, 0, -s * 0.014], [0.046, 0.004, 0.004, 0, -s * 0.026]], shirt, 2, 0.07)];
    if (!look.longSleeves) {
      upper[0] = loft([[-0.17, 0.047, 0.05], [-0.165, 0.055, 0.061], [-0.08, 0.054, 0.062], [0, 0.05, 0.062], [0.03, 0.036, 0.048, 0, -s * 0.014], [0.046, 0.004, 0.004, 0, -s * 0.026]], shirt, 2, 0.05);
      upper.push(loft([[-0.31, 0.037, 0.04], [-0.24, 0.041, 0.045], [-0.14, 0.047, 0.05]], skin));
    }
    wear(arms[i], upper);
    const hand = [
      loft([[-0.415, 0.006, 0.012, 0.012], [-0.4, 0.011, 0.028, 0.01], [-0.34, 0.0145, 0.04, 0.006], [-0.29, 0.017, 0.041, 0.004], [-0.245, 0.02, 0.027], [-0.2, 0.024, 0.029]], skin),
      loft([[-0.345, 0.004, 0.004, 0.056], [-0.33, 0.009, 0.01, 0.055], [-0.28, 0.011, 0.013, 0.036], [-0.26, 0.008, 0.01, 0.022]], skin),
    ];
    // Finger creases read as separate fingers at play distance
    for (let f = 0; f < 3; f++) hand.push(at(tint(new T.BoxGeometry(0.03, 0.062, 0.0022), skin.clone().multiplyScalar(0.55)), 0, -0.378, -0.008 + f * 0.018));
    wear(elbows[i], [
      loft([...(look.longSleeves ? [[-0.245, 0.027, 0.032], [-0.235, 0.032, 0.036]] : [[-0.25, 0.023, 0.028], [-0.22, 0.027, 0.032]]) as Ring[], [-0.12, 0.039, 0.043], [-0.03, 0.041, 0.045], [0.02, 0.036, 0.04], [0.035, 0.004, 0.004]], sleeve, 2, look.longSleeves ? 0.07 : 0), ...hand,
    ]);
    wear(legs[i], [
      loft([[-0.44, 0.069, 0.079, 0.004], [-0.3, 0.075, 0.084, 0.004], [-0.12, 0.083, 0.098], [0, 0.079, 0.1], [0.04, 0.05, 0.07]], trousers, 2.1, 0.05),
    ]);
    const stripe = shoes.clone().multiplyScalar(0.72);
    wear(knees[i], [
      loft([[-0.4, 0.068, 0.084, -0.002], [-0.3, 0.066, 0.078, -0.006], [-0.12, 0.068, 0.079, -0.008], [0, 0.069, 0.078], [0.03, 0.055, 0.062], [0.045, 0.004, 0.004]], trousers, 2.1, 0.08),
    ]);
    wear(feet[i], [
      loft([[-0.448, 0.044, 0.125, 0.048], [-0.425, 0.047, 0.128, 0.048], [-0.405, 0.044, 0.112, 0.036], [-0.38, 0.041, 0.075, 0.004], [-0.35, 0.04, 0.05, -0.014]], shoes, 2.4),
      loft([[-0.47, 0.044, 0.128, 0.048], [-0.466, 0.05, 0.135, 0.048], [-0.448, 0.05, 0.135, 0.048], [-0.444, 0.044, 0.126, 0.048]], stripe, 2.4),
      at(tint(new T.CylinderGeometry(0.048, 0.048, 0.002, 12).scale(1, 1, 2.6), stripe), 0, -0.4695, 0.048),
    ].map(geometry => geometry.translate(0, 0.38, 0)));
  }
  return { body, torso, head, legs, knees, feet, arms, elbows };
}
