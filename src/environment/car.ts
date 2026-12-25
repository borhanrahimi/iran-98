import * as T from "three";
import type { Assets } from "../assets";
import { GARAGE, type CarSpec } from "../garage";
import { buildPaykan } from "./classics";
import { TAXI } from "./district";
import { contactMaterial, contactPlane } from "./contact";
import { at, instances, merge, solid, tint, type Place } from "./kit";
import { Facets, faceted, type Point } from "./lowpoly";

const { lerp } = T.MathUtils;
const glass = 0x2b3b52, trim = 0x2b2e33, lamp = 0xe0231f;

function decal(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return new T.MeshStandardMaterial({ map, transparent: true, roughness: 0.5 });
}

/** Iranian private plate: blue band, two digits, letter, three digits, then the region code. */
function plateMaterial() {
  return decal(512, 112, (c) => {
    c.fillStyle = "#f7f7f2";
    c.fillRect(0, 0, 512, 112);
    c.fillStyle = "#1747a6";
    c.fillRect(0, 0, 54, 112);
    ["#239f40", "#ffffff", "#da0000"].forEach((color, i) => { c.fillStyle = color; c.fillRect(9, 12 + i * 8, 36, 8); });
    c.fillStyle = "#fff";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "bold 20px Tahoma, sans-serif";
    c.fillText("ایران", 27, 84);
    c.fillStyle = "#15171a";
    c.font = "bold 70px Tahoma, sans-serif";
    // Placed one by one, so bidirectional reordering cannot swap the groups
    for (const [text, x] of [["۴۵", 110], ["ب", 202], ["۸۷۳", 318]] as const) c.fillText(text, x, 58);
    c.fillRect(408, 0, 5, 112);
    c.font = "bold 18px Tahoma, sans-serif";
    c.fillText("ایران", 462, 22);
    c.font = "bold 50px Tahoma, sans-serif";
    c.fillText("۶۳", 462, 70);
    c.lineWidth = 7;
    c.strokeStyle = "#15171a";
    c.strokeRect(3, 3, 506, 106);
  });
}

/** Lower body half width: rounded in plan at both ends and tucked in at the sill. */
function halfWidth(z: number, y: number) {
  const nose = Math.max(0, (z - 1.05) / 0.87), tail = Math.max(0, (-z - 1.3) / 0.62);
  const plan = 0.82 - 0.2 * nose * nose - 0.1 * tail * tail;
  return plan - (y < 0.55 ? (0.55 - y) * 0.13 : (y - 0.55) * 0.16);
}

const axles = [-1.27, 1.17], wheelRadius = 0.3, arch = 0.36;

/** Height of the lower edge, following the wheel arches. */
function sill(z: number) {
  for (const axle of axles) {
    const d = Math.abs(z - axle);
    if (d < arch) return Math.max(0.22, wheelRadius + Math.sqrt(arch * arch - d * d));
  }
  return 0.22;
}

function shoulder(z: number) {
  if (z > 0.8) return lerp(0.94, 0.68, Math.pow((z - 0.8) / 1.12, 1.35));
  return lerp(0.97, 0.94, T.MathUtils.clamp((z + 1.9) / 2.7, 0, 1));
}

/** Rearing lion drawn for this game in a few strokes. */
function lionBadge() {
  return decal(128, 128, (c) => {
    c.strokeStyle = c.fillStyle = "#37343a";
    c.lineCap = c.lineJoin = "round";
    const stroke = (width: number, ...points: [number, number][]) => {
      c.lineWidth = width;
      c.beginPath();
      for (const [x, y] of points) c.lineTo(x, y);
      c.stroke();
    };
    stroke(20, [62, 46], [58, 66], [50, 84]);
    stroke(9, [64, 54], [84, 50], [98, 40]);
    stroke(9, [62, 64], [84, 70], [100, 64]);
    stroke(11, [52, 84], [72, 94], [66, 112], [80, 114]);
    stroke(10, [48, 86], [38, 102], [30, 114], [44, 116]);
    stroke(6, [46, 84], [28, 78], [24, 58], [34, 46], [24, 36]);
    c.beginPath();
    for (let i = 0; i < 9; i++) c.lineTo(66 + Math.cos(i * 0.7) * (i % 2 ? 15 : 22), 30 + Math.sin(i * 0.7) * (i % 2 ? 15 : 22));
    c.fill();
    stroke(10, [74, 26], [88, 30]);
  });
}

type Loader = Assets["loadGLB"];

/** The authored hatchback, or nothing when it cannot be loaded. */
async function loadHatchback(load: Loader) {
  try {
    const { scene } = await load("./models/vehicles/shiraz-206.glb");
    if (!scene.getObjectByName("Shiraz206")) throw new Error("Missing hatchback mesh");
    scene.traverse(node => {
      if (!(node instanceof T.Mesh)) return;
      node.castShadow = !node.material.transparent;
      node.receiveShadow = !node.material.transparent;
      if (node.material.name === "Smoke") Object.assign(node.material, { depthWrite: false, envMapIntensity: 0.35 });
    });
    return scene;
  } catch (error) {
    console.warn("Using procedural hatchback", error);
  }
}

/** Draws any number of parked copies with one call per material. Paint takes the colour of each place. */
function parkCopies(parent: T.Object3D, model: T.Object3D, places: Place[], name = "hatchbacks") {
  const surfaces = new Map<T.Material, T.BufferGeometry[]>();
  model.updateMatrixWorld(true);
  model.traverse(node => {
    if (!(node instanceof T.Mesh)) return;
    const list = surfaces.get(node.material) ?? [];
    list.push(node.geometry.clone().applyMatrix4(node.matrixWorld));
    surfaces.set(node.material, list);
  });
  for (const [source, parts] of surfaces) {
    const paint = source.name === "Pearl", material = source.clone() as T.MeshStandardMaterial;
    if (paint) material.color.set(0xffffff);
    const mesh = instances(parent, merge(parts), material, paint ? places : places.map(({ color: _, ...p }) => p), { cast: paint || source.name === "Rubber" });
    if (paint) mesh.name = parent.name + name;
  }
}

/** Parks a drivable car built in code, with its plates and the shade under it. */
export function parkClassic(parent: T.Object3D, model: T.Object3D, spec: CarSpec, { x, y = 0, z, turn = 0 }: Place) {
  model.name = spec.object;
  model.position.set(x, y, z);
  model.rotation.y = turn;
  // It drives off, so it must stay in one piece
  model.userData.whole = true;
  parent.add(model);
  const length = spec.boxes[0].depth, low = spec === GARAGE.patrol ? 0.72 : 0.57;
  instances(model, contactPlane, contactMaterial(), [{ x: 0, y: 0.012, z: 0, scale: [2.6, 1, length + 1.5] }], { cast: false, receive: false, detail: true });
  const plate = plateMaterial(), tail = spec.nose + (spec === GARAGE.patrol ? 0.145 : 0.038);
  solid(model, at(new T.PlaneGeometry(0.5, 0.109).rotateY(Math.PI), spec === GARAGE.patrol ? 0.45 : 0, low, -tail), plate, false);
  solid(model, at(new T.PlaneGeometry(0.5, 0.109), 0, spec === GARAGE.patrol ? 0.58 : 0.44, spec.nose + 0.09), plate, false);
}

export type Parking = { parent: T.Object3D; places: Place[] };

/** Parks a small 206 style hatchback, 3.6 m long and facing +Z, at `near`, and simpler copies in every other bay. */
export async function parkCars(parent: T.Object3D, painted: T.Material, near: Place, others: Parking[], load: Loader) {
  const detailed = await loadHatchback(load);
  const taxi = buildPaykan(0xffffff, true), isTaxi = ({ color }: Place) => color === TAXI;
  for (const { parent, places } of others) if (places.some(isTaxi)) parkCopies(parent, taxi, places.filter(isTaxi), "taxis");
  others = others.map(({ parent, places }) => ({ parent, places: places.filter((place) => !isTaxi(place)) }));
  if (detailed) for (const { parent, places } of others) parkCopies(parent, detailed, places);
  else others.forEach(({ parent: bay, places }) => parkSimpleCars(bay, painted, bay === parent ? [near, ...places] : places));
  const root = new T.Object3D();
  root.name = "Parked 206";
  root.userData.whole = true;
  root.position.set(near.x, near.y ?? 0, near.z);
  root.rotation.y = near.turn ?? 0;
  parent.add(root);
  if (detailed) root.add(detailed);
  instances(root, contactPlane, contactMaterial(), [{ x: 0, y: 0.012, z: 0, scale: [2.65, 1, 5.2] }], { cast: false, receive: false, detail: true });
  const plate = plateMaterial();
  const back = (w: number, h: number, px: number, py: number, pz: number) =>
    at(new T.PlaneGeometry(w, h).rotateY(Math.PI), px, py, pz);
  solid(root, detailed ? back(0.6, 0.131, 0, 0.334, -1.8) : back(0.54, 0.118, 0, 0.37, -1.958), plate, false);
  solid(root, at(new T.PlaneGeometry(0.5, 0.109), 0, detailed ? 0.465 : 0.455, detailed ? 1.822 : 1.972), plate, false);
  const badge = decal(256, 96, c => {
    c.fillStyle = "#37343a";
    c.font = "italic 900 92px Arial, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("206", 128, 50);
  });
  // The hatch leans forward, so its badges follow
  const lean = (geo: T.BufferGeometry, y: number, z: number) => geo.rotateX(0.1).translate(0, y, z);
  if (detailed) {
    solid(root, lean(back(0.24, 0.09, -0.29, 0, 0), 0.665, -1.772), badge, false);
    solid(root, lean(back(0.15, 0.15, 0, 0, 0), 0.79, -1.753), lionBadge(), false);
  } else solid(root, back(0.18, 0.068, -0.33, 0.673, -1.942), badge, false);
}

export function parkSimpleCars(parent: T.Object3D, painted: T.Material, places: Place[]) {
  const shell = new Facets(), dark = new Facets(), white = 0xffffff;
  const stations = [-1.9, -1.76];
  for (const axle of axles) for (let i = 0; i <= 8; i++) stations.push(axle - Math.cos((i / 8) * Math.PI) * arch);
  stations.push(-0.5, 0, 0.45, 0.78, 1.62, 1.78, 1.92);
  stations.sort((a, b) => a - b);

  for (const s of [1, -1]) {
    const side = (z: number, y: number): Point => [s * halfWidth(z, y), y, z];
    const face = (f: Facets, a: Point, b: Point, c: Point, d: Point, paint: T.ColorRepresentation) => s > 0 ? f.quad(a, b, c, d, paint) : f.quad(d, c, b, a, paint);
    for (let i = 0; i + 1 < stations.length; i++) {
      const [a, b] = [stations[i], stations[i + 1]];
      const crease = (z: number) => Math.max(sill(z) + 0.01, Math.min(0.6, shoulder(z) - 0.06));
      face(shell, side(b, sill(b)), side(a, sill(a)), side(a, crease(a)), side(b, crease(b)), white);
      face(shell, side(b, crease(b)), side(a, crease(a)), side(a, shoulder(a)), side(b, shoulder(b)), white);
      // Bonnet and the shelf under the windows
      const deck = (z: number): Point => [0, shoulder(z) + (z > 0.6 ? 0.045 : 0), z];
      face(shell, side(b, shoulder(b)), side(a, shoulder(a)), deck(a), deck(b), white);
    }
    // Tail and nose
    const end = (z: number, low: number, high: number, f: Facets, paint: T.ColorRepresentation, push = 0) => {
      const a: Point = [0, low, z + Math.sign(z) * (0.04 + push)], b = side(z, low), c = side(z, high), d: Point = [0, high, z + Math.sign(z) * (0.04 + push)];
      b[2] += Math.sign(z) * push; c[2] += Math.sign(z) * push;
      face(f, ...(z > 0 ? [a, b, c, d] : [b, a, d, c]) as [Point, Point, Point, Point], paint);
    };
    end(-1.9, 0.22, 0.97, shell, white);
    end(1.92, 0.22, 0.68, shell, white);
    // Bumper strips wrap round the corners
    for (const [z, inner, low, high] of [[-1.9, -1.64, 0.5, 0.6], [1.92, 1.6, 0.42, 0.5]]) {
      end(z, low, high, dark, trim, 0.05);
      const o = (q: number, y: number): Point => [s * (halfWidth(q, y) + 0.035), y, q];
      const tip = (y: number): Point => [s * halfWidth(z, y), y, z + Math.sign(z) * 0.05];
      const strip: [Point, Point, Point, Point] = z > 0 ? [tip(low), o(inner, low), o(inner, high), tip(high)] : [o(inner, low), tip(low), tip(high), o(inner, high)];
      face(dark, ...strip, trim);
      const top: [Point, Point, Point, Point] = [tip(high), z > 0 ? o(inner, high) : [0, high, z - 0.09], side(z, high), z > 0 ? [0, high, z] : o(inner, high)];
      face(dark, ...top, trim);
    }
    // Rub strip along the doors
    const rub = (z: number, y: number): Point => [s * (halfWidth(z, y) + 0.018), y, z];
    face(dark, rub(0.76, 0.5), rub(-0.86, 0.5), rub(-0.86, 0.57), rub(0.76, 0.57), trim);

    // Tail lamps: a rear face and a pointed wrap onto the wing
    const out = (z: number, y: number, grow = 0.008): Point => [s * (halfWidth(z, y) + grow), y, z];
    const corner = (y: number): Point => [s * (halfWidth(-1.9, y) + 0.008), y, -1.912];
    face(dark, corner(0.65), [s * 0.43, 0.65, -1.925], [s * 0.5, 0.92, -1.922], corner(0.92), lamp);
    face(dark, out(-1.72, 0.7), corner(0.65), corner(0.92), out(-1.6, 0.92), 0xc51a1a);
    face(dark, corner(0.65), [s * 0.44, 0.65, -1.93], [s * 0.455, 0.71, -1.93], [s * (halfWidth(-1.9, 0.71) + 0.009), 0.71, -1.916], 0xff8f7d);
    // Swept headlamps
    face(dark, [s * 0.3, 0.55, 1.962], [s * (halfWidth(1.92, 0.55) + 0.006), 0.55, 1.93], [s * (halfWidth(1.92, 0.66) + 0.006), 0.66, 1.93], [s * 0.42, 0.65, 1.955], 0xe8f1f7);
    face(dark, [s * (halfWidth(1.92, 0.55) + 0.006), 0.55, 1.93], out(1.6, 0.6), out(1.42, 0.73), [s * (halfWidth(1.92, 0.66) + 0.006), 0.66, 1.93], 0xd6e4ee);

    // Greenhouse: u runs tail to windscreen, t from belt to roof
    const cab = (u: number, t: number, grow = 0): Point => [s * (lerp(0.745, 0.57, t) + grow), lerp(0.96, 1.37 + 0.05 * Math.sin(u * Math.PI), t), lerp(lerp(-1.84, 0.82, u), lerp(-1.42, -0.02, u), t)];
    for (let i = 0; i < 6; i++) {
      const [a, b] = [i / 6, (i + 1) / 6];
      face(shell, cab(b, 0), cab(a, 0), cab(a, 1), cab(b, 1), white);
      const [ra, rb] = [cab(a, 1), cab(b, 1)];
      face(shell, rb, ra, [0, ra[1] + 0.045, ra[2]], [0, rb[1] + 0.045, rb[2]], white);
    }
    for (const [a, b] of [[0.13, 0.29], [0.32, 0.58], [0.61, 0.93]])
      face(dark, cab(b, 0.08, 0.006), cab(a, 0.08, 0.006), cab(a + 0.015, 0.88, 0.006), cab(b - 0.015, 0.88, 0.006), glass);
    // Rear window and windscreen; each half spans to the centre line
    for (const u of [0, 1]) {
      const pane = (f: Facets, low: number, high: number, inset: number, lift: number, paint: T.ColorRepresentation) => {
        const point = (t: number, middle: boolean): Point => {
          const p = cab(u, t);
          return [middle ? 0 : p[0] - s * inset, p[1] + (middle ? t * 0.045 : 0) + lift * 0.5, p[2] + (u ? 1 : -1) * (lift + (middle ? 0.05 : 0))];
        };
        const order = [point(low, true), point(low, false), point(high, false), point(high, true)] as [Point, Point, Point, Point];
        face(f, ...(u ? order : [order[1], order[0], order[3], order[2]]) as [Point, Point, Point, Point], paint);
      };
      pane(shell, 0, 1, 0, 0, white);
      pane(dark, 0.07, 0.88, 0.075, 0.012, u ? glass : 0x455974);
    }
    // Door gaps and handles
    for (const z of [0.72, -0.1, -0.82]) face(dark, out(z + 0.006, 0.3, 0.003), out(z - 0.006, 0.3, 0.003), out(z - 0.006, 0.93, 0.003), out(z + 0.006, 0.93, 0.003), 0x7d8085);
    for (const z of [0.06, -0.66]) face(dark, out(z + 0.07, 0.79, 0.012), out(z - 0.07, 0.79, 0.012), out(z - 0.07, 0.83, 0.012), out(z + 0.07, 0.83, 0.012), trim);
  }

  const box = (w: number, h: number, d: number, x: number, y: number, z: number, paint: T.ColorRepresentation, tilt = 0) =>
    tint(at(faceted(new T.BoxGeometry(w, h, d).rotateZ(tilt)), x, y, z), paint);
  const fittings: T.BufferGeometry[] = [
    dark.build(),
    box(1.34, 0.5, 3.5, 0, 0.45, 0, 0x15161a),
    box(0.3, 0.03, 0.03, 0, 1.4, -1.47, lamp),
    box(0.46, 0.032, 0.04, 0.06, 1.055, -1.838, 0x15161a, 0.12),
    at(tint(new T.CylinderGeometry(0.006, 0.012, 0.42, 5).rotateX(-0.35), 0x15161a), 0, 1.62, -1.32),
    box(0.62, 0.09, 0.03, 0, 0.32, 1.965, 0x15161a),
  ];
  for (const s of [-1, 1]) {
    fittings.push(box(0.17, 0.12, 0.09, s * 0.85, 1.02, 0.55, trim));
    for (const axle of axles) {
      const wheel = (radius: number, width: number, x: number, paint: number, sides = 18) =>
        at(tint(faceted(new T.CylinderGeometry(radius, radius, width, sides).rotateZ(Math.PI / 2)), paint), s * x, wheelRadius, axle);
      fittings.push(wheel(wheelRadius, 0.19, 0.7, 0x1d1e21), wheel(0.2, 0.03, 0.79, 0xb9bdc4, 12), wheel(0.06, 0.03, 0.8, 0x7c8088, 8));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        fittings.push(box(0.012, 0.05, 0.05, s * 0.806, wheelRadius + Math.cos(a) * 0.13, axle + Math.sin(a) * 0.13, 0x4a4d53));
      }
    }
  }
  const paint = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.12, envMapIntensity: 0.9 });
  instances(parent, shell.build(), paint, places).name = parent.name + "hatchbacks";
  instances(parent, merge(fittings), painted, places.map(({ color: _, ...p }) => p));
}
