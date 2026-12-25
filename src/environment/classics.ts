import * as T from "three";
import { GARAGE, type CarSpec } from "../garage";
import { at, merge, tint } from "./kit";
import { Facets, faceted, type Point } from "./lowpoly";

const { lerp, clamp } = T.MathUtils;
type Surface = "Pearl" | "Roof" | "Graphite" | "Rubber" | "Smoke" | "Seam" | "Alloy" | "Lens" | "Tail" | "Amber" | "Upholstery" | "Cabin";

/** Post of the cabin frame: where it meets the belt line and the roof. */
type Post = [belt: number, roof: number];
interface Shape {
  spec: CarSpec;
  nose: number;
  tail: number;
  sill: number;
  arch: number;
  /** Height of the body's upper edge, and its half width, along the car. */
  shoulder(z: number): number;
  half(z: number, y: number): number;
  /** Heights where the side panel folds. */
  folds: number[];
  belt: number;
  roof: number;
  crown: number;
  /** Half width of the cabin at the belt and at the roof. */
  cabin: [belt: number, roof: number];
  /** From tail to windscreen. Post, window, post, window, post. */
  posts: Post[];
  /** Cream roof, as on many Patrols. */
  twoTone?: boolean;
}

/** Collects the parts of one car by material. */
function kit() {
  const faces = new Map<Surface, Facets>(), parts = new Map<Surface, T.BufferGeometry[]>();
  const on = (name: Surface) => {
    if (!faces.has(name)) faces.set(name, new Facets());
    return faces.get(name)!;
  };
  const add = (name: Surface, geo: T.BufferGeometry, color: T.ColorRepresentation = 0xffffff) => {
    const list = parts.get(name) ?? [];
    list.push(tint(faceted(geo), color));
    parts.set(name, list);
  };
  return {
    on, add,
    box: (name: Surface, w: number, h: number, d: number, x: number, y: number, z: number, color?: T.ColorRepresentation, tilt = 0) =>
      add(name, new T.BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z), color),
    /** Round plate facing along the selected axis. */
    disc: (name: Surface, r: number, deep: number, x: number, y: number, z: number, color?: T.ColorRepresentation, axis: "x" | "y" | "z" = "z", sides = 12) => {
      const geo = new T.CylinderGeometry(r, r, deep, sides);
      add(name, (axis === "y" ? geo : axis === "z" ? geo.rotateX(Math.PI / 2) : geo.rotateZ(Math.PI / 2)).translate(x, y, z), color);
    },
    build(materials: Record<Surface, T.MeshStandardMaterial>, parent: T.Object3D, compact = false) {
      const body: T.BufferGeometry[] = [];
      for (const name of new Set([...faces.keys(), ...parts.keys()])) {
        const list = [...parts.get(name) ?? []], face = faces.get(name);
        if (face) list.push(face.build());
        // Traffic has no opening doors. Bake trim and tyre colours into one batch per moving part.
        if (compact && name !== "Smoke" && name !== "Lens" && name !== "Tail") {
          const paint = materials[name].color;
          for (const geometry of list) {
            const color = geometry.getAttribute("color");
            if (!color) tint(geometry, paint);
            else for (let i = 0; i < color.count; i++)
              color.setXYZ(i, color.getX(i) * paint.r, color.getY(i) * paint.g, color.getZ(i) * paint.b);
            body.push(geometry);
          }
          continue;
        }
        const mesh = new T.Mesh(merge(list), materials[name]);
        mesh.castShadow = mesh.receiveShadow = name !== "Smoke";
        parent.add(mesh);
      }
      if (body.length) {
        const mesh = new T.Mesh(merge(body), materials.Upholstery);
        mesh.castShadow = mesh.receiveShadow = true;
        parent.add(mesh);
      }
    },
  };
}
type Kit = ReturnType<typeof kit>;

/** Body panels, cabin frame, glass and a plain interior. */
function bodywork(k: Kit, s: Shape) {
  const { spec, posts, cabin, belt, roof } = s, body = k.on("Pearl"), top = k.on(s.twoTone ? "Roof" : "Pearl"), glass = k.on("Smoke");
  const white = 0xffffff, [rear, front] = [posts[0], posts[posts.length - 1]];
  const edge = (z: number) => {
    for (const axle of spec.axles) {
      const d = Math.abs(z - axle);
      if (d < s.arch) return Math.max(s.sill, spec.wheelRadius + Math.sqrt(s.arch ** 2 - d * d));
    }
    return s.sill;
  };
  const stations = [s.tail, s.tail + 0.12, rear[0], ...posts.map(([z]) => z), 0, (front[0] + s.nose) / 2, s.nose - 0.14, s.nose];
  for (const axle of spec.axles) for (let i = 0; i <= 8; i++) stations.push(axle - Math.cos((i / 8) * Math.PI) * s.arch * 0.999);
  const zs = [...new Set(stations)].sort((a, b) => a - b);
  for (const side of [1, -1]) {
    const p = (z: number, y: number): Point => [side * s.half(z, y), y, z];
    const face = (f: Facets, a: Point, b: Point, c: Point, d: Point, paint: T.ColorRepresentation = white) => side > 0 ? f.quad(a, b, c, d, paint) : f.quad(d, c, b, a, paint);
    for (let i = 0; i + 1 < zs.length; i++) {
      const [a, b] = [zs[i], zs[i + 1]], rows = [0, ...s.folds.map((_, n) => n + 1), s.folds.length + 1];
      const row = (z: number, n: number) => n === 0 ? edge(z) : n > s.folds.length ? s.shoulder(z) : clamp(s.folds[n - 1], edge(z) + 0.01 * n, s.shoulder(z) - 0.02);
      for (let n = 0; n + 1 < rows.length; n++) face(body, p(b, row(b, n)), p(a, row(a, n)), p(a, row(a, n + 1)), p(b, row(b, n + 1)));
      // Bonnet and boot reach the middle; beside the cabin only a shelf under the glass
      const open = a >= rear[0] - 0.001 && b <= front[0] + 0.001;
      const inner = (z: number): Point => open ? [side * cabin[0], belt, z] : [0, s.shoulder(z) + (z > 0 ? 0.035 : 0.02), z];
      face(body, p(b, s.shoulder(b)), p(a, s.shoulder(a)), inner(a), inner(b));
    }
    // Flat ends
    for (const z of [s.nose, s.tail]) face(body, [0, s.sill + 0.05, z], p(z, s.sill + 0.05), p(z, s.shoulder(z)), [0, s.shoulder(z) + 0.03, z]);

    const post = ([b, r]: Post, t: number, grow = 0): Point => [side * (lerp(cabin[0], cabin[1], t) + grow), lerp(belt, roof, t), lerp(b, r, t)];
    for (let i = 0; i + 1 < posts.length; i++) {
      const [a, b] = [posts[i], posts[i + 1]];
      if (i % 2 === 0) face(body, post(b, 0), post(a, 0), post(a, 1), post(b, 1));
      else {
        face(body, post(b, 0), post(a, 0), post(a, 0.05), post(b, 0.05));
        face(top, post(b, 0.9), post(a, 0.9), post(a, 1), post(b, 1));
        face(glass, post(b, 0.05, -0.008), post(a, 0.05, -0.008), post(a, 0.9, -0.008), post(b, 0.9, -0.008));
        // Bright surround
        for (const [low, high] of [[0.03, 0.07], [0.88, 0.92]]) face(k.on("Alloy"), post(b, low, 0.004), post(a, low, 0.004), post(a, high, 0.004), post(b, high, 0.004));
      }
      const [ra, rb] = [post(a, 1), post(b, 1)];
      face(top, rb, ra, [0, roof + s.crown, a[1]], [0, roof + s.crown, b[1]]);
    }
    // Windscreen and rear window, with a frame
    for (const [frame, out] of [[front, 1], [rear, -1]] as const) {
      const q = (x: number, t: number, lift = 0): Point => {
        const o = post(frame, t);
        return [o[0] * x, o[1] + (1 - x) * s.crown * t, o[2] + out * ((1 - x) * 0.05 + lift)];
      };
      const pane = (f: Facets, x0: number, x1: number, t0: number, t1: number, lift = 0) =>
        out > 0 ? face(f, q(x0, t0, lift), q(x1, t0, lift), q(x1, t1, lift), q(x0, t1, lift)) : face(f, q(x1, t0, lift), q(x0, t0, lift), q(x0, t1, lift), q(x1, t1, lift));
      pane(body, 0.9, 1, 0, 1);
      pane(body, 0, 0.9, 0, 0.07);
      pane(top, 0, 0.9, 0.91, 1);
      pane(glass, 0, 0.9, 0.07, 0.91, -0.004);
    }
    // Drip rail over the doors
    k.add("Alloy", new T.BoxGeometry(0.02, 0.018, front[1] - rear[1]).translate(side * (cabin[1] + 0.012), roof - 0.012, (front[1] + rear[1]) / 2), 0xb8bcc2);
  }
  // Under the floor, behind the wheels and in the engine bay it is dark
  const length = s.nose - s.tail;
  k.box("Graphite", 1.04, 0.16, length - 0.3, 0, s.sill + 0.1, (s.nose + s.tail) / 2, 0x55555a);
  for (const [from, to] of [[front[0], s.nose - 0.1], [s.tail + 0.1, rear[0]]] as const)
    k.box("Graphite", 1.1, belt - s.sill - 0.42, Math.abs(to - from), 0, (belt + s.sill) / 2 - 0.05, (from + to) / 2, 0x55555a);
}

/** Seats, dashboard and the lining seen through an open door. */
function interior(k: Kit, s: Shape, cloth: number) {
  const { seat, wheel } = s.spec, floor = s.sill + 0.17, [back, front] = [s.posts[0][0], s.posts[s.posts.length - 1][0]];
  // Facing inwards, so the near side never hides the seats
  const lining = new T.BoxGeometry(2 * s.cabin[0] - 0.03, s.belt - floor - 0.02, front - back - 0.02);
  lining.translate(0, (s.belt + floor) / 2 - 0.01, (front + back) / 2);
  k.add("Cabin", lining, 0x2b2a2e);
  const hip = seat.hip - 0.12, high = s.belt + 0.09;
  const bench = (x: number, z: number, w: number) => {
    k.box("Upholstery", w, 0.14, 0.46, x, hip - 0.05, z + 0.12, cloth, -0.08);
    k.box("Upholstery", w, high - hip, 0.11, x, (high + hip) / 2 - 0.02, z - 0.17, cloth, -0.16);
    for (const o of [-0.25, 0, 0.25]) k.box("Upholstery", 0.012, high - hip - 0.1, 0.012, x + o * w, (high + hip) / 2, z - 0.112, 0x3c3026, -0.16);
  };
  for (const x of [seat.x, -seat.x]) bench(x, seat.z - 0.06, 0.46);
  bench(0, Math.max(back + 0.32, seat.z - 0.88), 1.16);
  k.box("Cabin", 2 * s.cabin[0] - 0.08, 0.2, 0.2, 0, wheel.y - 0.03, front - 0.14, 0x1f1f22);
  k.box("Cabin", 0.34, 0.12, 0.03, seat.x, wheel.y + 0.06, front - 0.24, 0x101012);
  for (const x of [-0.07, 0.07]) k.disc("Lens", 0.04, 0.012, seat.x + x, wheel.y + 0.065, front - 0.262, 0xf2eee2, "z", 10);
}

/** Four wheels as separate nodes, each turning about its own hub. */
function wheels(root: T.Object3D, s: Shape, materials: Record<Surface, T.MeshStandardMaterial>, style: "hubcap" | "steel", compact = false) {
  const { axles, wheelRadius: r } = s.spec, wide = style === "steel" ? 0.23 : 0.17;
  for (const [end, z] of [["R", axles[0]], ["F", axles[1]]] as const) for (const [name, side] of [["L", 1], ["R", -1]] as const) {
    const k = kit(), node = new T.Object3D(), out = side * wide / 2;
    k.disc("Rubber", r, wide, 0, 0, 0, 0xffffff, "x", 18);
    if (style === "hubcap") {
      k.disc("Alloy", r * 0.66, 0.012, out + side * 0.002, 0, 0, 0x8d9096, "x", 18);
      k.disc("Alloy", r * 0.5, 0.028, out + side * 0.008, 0, 0, 0xffffff, "x", 16);
      k.disc("Alloy", r * 0.36, 0.05, out + side * 0.014, 0, 0, 0xffffff, "x", 14);
    } else {
      k.disc("Roof", r * 0.6, 0.02, out + side * 0.004, 0, 0, 0xffffff, "x", 12);
      k.disc("Graphite", r * 0.24, 0.08, out + side * 0.02, 0, 0, 0xffffff, "x", 8);
      // Chunky tread
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        k.add("Rubber", new T.BoxGeometry(wide + 0.01, 0.03, 0.07).translate(0, r - 0.006, 0).rotateX(a), 0xd0d0d0);
      }
    }
    if (style === "steel") for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      k.box("Graphite", 0.012, 0.04, 0.04, out + side * 0.014, Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45);
    }
    k.build(materials, node, compact);
    node.name = "Wheel" + end + name;
    node.position.set(side * (s.half(z, r) - wide / 2 - 0.005), r, z);
    root.add(node);
  }
}

function materialSet(color: T.ColorRepresentation): Record<Surface, T.MeshStandardMaterial> {
  const make = (name: Surface, paint: T.ColorRepresentation, roughness: number, extra: T.MeshStandardMaterialParameters = {}) =>
    new T.MeshStandardMaterial({ name, color: paint, roughness, vertexColors: true, side: T.DoubleSide, ...extra });
  return {
    Pearl: make("Pearl", color, 0.42), Roof: make("Roof", 0xf1ecdc, 0.5), Graphite: make("Graphite", 0x2b2c31, 0.8), Rubber: make("Rubber", 0x1c1b20, 0.9),
    Smoke: make("Smoke", 0x40506a, 0.26, { transparent: true, opacity: 0.72, depthWrite: false, envMapIntensity: 0.52 }),
    Seam: make("Seam", 0x4d4a50, 0.9), Alloy: make("Alloy", 0xd3d7dd, 0.28, { metalness: 0.35 }), Lens: make("Lens", 0xe6edf2, 0.3),
    Tail: make("Tail", 0xd8322b, 0.45), Amber: make("Amber", 0xf09a2a, 0.45), Upholstery: make("Upholstery", 0xffffff, 0.95),
    // Only the walls facing the viewer from inside
    Cabin: make("Cabin", 0xffffff, 0.95, { side: T.BackSide }),
  };
}

/** Door gaps, handles, and mirrors. The wipers belong to `wipers.ts`. */
function fittings(k: Kit, s: Shape, gaps: number[]) {
  const { door } = s.spec, seam = k.on("Seam");
  for (const side of [1, -1]) {
    const p = (z: number, y: number, grow = 0.004): Point => [side * (s.half(z, y) + grow), y, z];
    for (const z of gaps) for (const [low, high] of [[s.sill + 0.05, s.folds[0]], [s.folds[0], s.belt - 0.01]])
      seam.quad(p(z + 0.006, low), p(z - 0.006, low), p(z - 0.006, high), p(z + 0.006, high), 0xffffff);
    seam.quad(p(door.front, s.sill + 0.05), p(gaps[gaps.length - 1], s.sill + 0.05), p(gaps[gaps.length - 1], s.sill + 0.062), p(door.front, s.sill + 0.062), 0xffffff);
    for (const z of gaps.slice(0, -1)) k.box("Alloy", 0.03, 0.026, 0.13, side * (s.half(z, s.belt - 0.12) + 0.012), s.belt - 0.12, z + 0.12);
    // Round mirrors on stalks
    const mz = door.front - 0.06, mx = s.half(mz, s.belt) + 0.09;
    k.box("Alloy", 0.12, 0.016, 0.016, side * (mx - 0.05), s.belt + 0.05, mz);
    k.disc("Alloy", 0.058, 0.05, side * mx, s.belt + 0.1, mz, 0xffffff, "z", 10);
  }
}

const label = (width: number, height: number, draw: (c: CanvasRenderingContext2D) => void) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return new T.MeshStandardMaterial({ map, transparent: true, roughness: 0.4 });
};
const script = (text: string, color: string, font = "bold 74px 'Noto Naskh Arabic', 'Sakkal Majalla', Tahoma, serif") => label(256, 96, (c) => {
  c.fillStyle = color;
  c.font = font;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(text, 128, 50, 240);
});
/** Flat badge facing the nose, the tail or a side. */
function badge(root: T.Object3D, material: T.Material, w: number, h: number, x: number, y: number, z: number, turn: number) {
  const mesh = new T.Mesh(new T.PlaneGeometry(w, h).rotateY(turn), material);
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  root.add(mesh);
}

/** Paykan saloon in the cream white most of them wore, with oblong lamps and plain hubcaps. */
export function buildPaykan(color: T.ColorRepresentation = 0xece7d6, taxi = false, occupied = false) {
  const spec = GARAGE.paykan, root = new T.Object3D(), k = kit(), materials = materialSet(color);
  const shape: Shape = {
    spec, nose: 1.98, tail: -2.04, sill: 0.24, arch: 0.345,
    shoulder: (z) => z > 0.7 ? lerp(0.92, 0.84, (z - 0.7) / 1.28) : z < -1.05 ? lerp(0.92, 0.88, (-1.05 - z) / 1) : 0.92,
    half: (z, y) => {
      const end = Math.max(0, z - 1.5) ** 2 * 0.22 + Math.max(0, -z - 1.55) ** 2 * 0.2;
      return 0.77 - end - (y < 0.62 ? (0.62 - y) * 0.1 : (y - 0.62) * 0.16);
    },
    folds: [0.62, 0.7], belt: 0.92, roof: 1.39, crown: 0.045, cabin: [0.68, 0.565],
    posts: [[-1.12, -0.82], [-0.92, -0.72], [-0.26, -0.24], [-0.16, -0.16], [0.6, 0.23], [0.7, 0.3]],
  };
  bodywork(k, shape);
  interior(k, shape, 0x8a5a34);
  fittings(k, shape, [-0.86, spec.door.back, spec.door.front]);
  if (occupied) materials.Upholstery.roughness = 0.57;
  wheels(root, shape, materials, "hubcap", occupied);

  // Two oblong lamps and a grille in two halves, each in a bright frame on a dark panel
  k.box("Graphite", 1.44, 0.235, 0.03, 0, 0.69, 1.985, 0x9a9a9a);
  for (const y of [0.812, 0.568]) k.box("Alloy", 1.47, 0.016, 0.05, 0, y, 1.99);
  for (const side of [-1, 1]) {
    const frame = (x: number, w: number, h: number) => {
      for (const e of [-1, 1]) {
        k.box("Alloy", w, 0.012, 0.03, side * x, 0.69 + e * h / 2, 2.006);
        k.box("Alloy", 0.012, h, 0.03, side * (x + e * w / 2), 0.69, 2.006);
      }
    };
    frame(0.595, 0.235, 0.18);
    k.box("Lens", 0.212, 0.158, 0.03, side * 0.595, 0.69, 2.0);
    // Ribs in the glass
    for (const x of [-0.06, 0, 0.06]) k.box("Alloy", 0.005, 0.15, 0.012, side * 0.595 + x, 0.69, 2.012, 0xe8ecef);
    frame(0.235, 0.42, 0.15);
    for (let i = 0; i < 6; i++) k.box("Alloy", 0.4, 0.008, 0.016, side * 0.235, 0.633 + i * 0.023, 2.004, 0xb9bdc2);
    k.box("Alloy", 0.74, 0.012, 0.012, 0, 0.545, 1.985, 0x8e9196);
    // Indicators hang under the bumper, repeaters sit on the wings
    k.box("Amber", 0.17, 0.05, 0.05, side * 0.56, 0.352, 2.03);
    k.box("Amber", 0.012, 0.028, 0.08, side * (shape.half(1.62, 0.74) + 0.008), 0.74, 1.62);
    // Upright tail lamps: amber over red over white
    for (const [name, y, h] of [["Amber", 0.785, 0.055], ["Tail", 0.7, 0.11], ["Lens", 0.62, 0.045]] as const) k.box(name, 0.17, h, 0.03, side * 0.58, y, -2.045);
    k.box("Alloy", 0.2, 0.26, 0.02, side * 0.58, 0.7, -2.038, 0xb8bcc2);
    // Slim bumper ends that wrap round
    for (const z of [1.94, -1.98]) k.box("Alloy", 0.03, 0.075, 0.24, side * 0.755, 0.44, z);
    // Vent panes at the front and back of the side windows
    for (const [z, lean] of [[0.36, 0.05], [-0.78, 0.1]]) {
      const t = 0.47, x = lerp(shape.cabin[0], shape.cabin[1], t) + 0.002;
      k.add("Alloy", new T.BoxGeometry(0.014, 0.41, 0.014).rotateX(-lean).rotateZ(side * 0.24).translate(side * x, lerp(shape.belt, shape.roof, t), z));
    }
  }
  for (const z of [2.055, -2.095]) {
    k.box("Alloy", 1.5, 0.075, 0.045, 0, 0.44, z);
    k.box("Alloy", 1.46, 0.018, 0.075, 0, 0.48, z);
  }
  // Two pressed lines on the bonnet, and one along the side
  const crease = new T.Color(0.8, 0.8, 0.79);
  for (const side of [1, -1]) {
    for (let i = 0; i < 6; i++) {
      const z = 0.82 + i * 0.19;
      k.box("Pearl", 0.022, 0.012, 0.192, side * (0.4 - i * 0.012), shape.shoulder(z) + 0.035 * (1 - (0.4 - i * 0.012) / shape.half(z, 0.9)) + 0.003, z, crease, 0.0625);
    }
    for (let i = 0; i < 14; i++) {
      const z = (n: number) => lerp(-1.95, 1.85, n / 14), p = (n: number, y: number): Point => [side * (shape.half(z(n), y) + 0.004), y, z(n)];
      // Taxis carry a bright strip there
      k.on(taxi ? "Alloy" : "Pearl").quad(p(i + 1, 0.7), p(i, 0.7), p(i, taxi ? 0.722 : 0.712), p(i + 1, taxi ? 0.722 : 0.712), taxi ? 0xffffff : crease);
    }
  }
  if (occupied) {
    // A seated silhouette behind the glass, batched with the existing interior.
    const { x, z } = spec.seat;
    const shirt = taxi ? 0x31545c : 0x6f4740;
    k.box("Upholstery", 0.4, 0.44, 0.22, x, 0.79, z, shirt);
    k.disc("Upholstery", 0.114, 0.22, x, 1.12, z + 0.04, 0xb4815c, "y", 8);
    k.disc("Upholstery", 0.12, 0.088, x, 1.215, z + 0.03, 0x322821, "y", 8);
    for (const side of [-1, 1]) k.box("Upholstery", 0.095, 0.1, 0.38, x + side * 0.18, 0.89, z + 0.19, shirt);
  }
  k.build(materials, root, occupied);
  badge(root, script("پیکان", "#e9ebee"), 0.3, 0.112, -0.02, 0.76, -2.052, Math.PI);
  return root;
}

/** Nissan Patrol station wagon: upright, two-tone, with its spare wheel on the back door. */
export function buildPatrol(color: T.ColorRepresentation = 0x3b6b57) {
  const spec = GARAGE.patrol, root = new T.Object3D(), k = kit(), materials = materialSet(color);
  const shape: Shape = {
    spec, nose: 2.02, tail: -2.12, sill: 0.44, arch: 0.45,
    shoulder: (z) => z > 0.8 ? lerp(1.13, 1.08, (z - 0.8) / 1.22) : 1.14,
    half: (z, y) => 0.815 - Math.max(0, z - 1.7) ** 2 * 0.3 - (y > 0.86 ? (y - 0.86) * 0.12 : (0.86 - y) * 0.05),
    folds: [0.86, 0.92], belt: 1.14, roof: 1.74, crown: 0.05, cabin: [0.755, 0.665],
    posts: [[-2.1, -2.0], [-1.98, -1.9], [-1.14, -1.12], [-1.02, -1.02], [-0.2, -0.2], [-0.08, -0.08], [0.74, 0.46], [0.84, 0.54]], twoTone: true,
  };
  bodywork(k, shape);
  interior(k, shape, 0x5b5e66);
  fittings(k, shape, [-0.98, spec.door.back, spec.door.front]);
  wheels(root, shape, materials, "steel");

  // One black panel holds the grille and both lamps
  k.box("Graphite", 1.42, 0.3, 0.04, 0, 0.89, 2.03);
  for (let i = -5; i <= 5; i++) k.box("Alloy", 0.018, 0.21, 0.02, i * 0.075, 0.89, 2.055, 0xb4b8bf);
  k.box("Alloy", 1.46, 0.025, 0.05, 0, 1.045, 2.035);
  k.box("Alloy", 1.6, 0.13, 0.1, 0, 0.58, 2.12);
  k.box("Graphite", 1.62, 0.12, 0.1, 0, 0.58, -2.19);
  for (const side of [-1, 1]) {
    k.disc("Alloy", 0.128, 0.03, side * 0.56, 0.89, 2.05, 0xffffff, "z", 16);
    k.disc("Lens", 0.108, 0.03, side * 0.56, 0.89, 2.06, 0xffffff, "z", 14);
    k.box("Amber", 0.2, 0.06, 0.03, side * 0.58, 0.705, 2.03);
    for (const [name, y] of [["Amber", 1.0], ["Tail", 0.89], ["Lens", 0.79]] as const) k.box(name, 0.1, 0.095, 0.03, side * 0.735, y, -2.13);
    // Wheel flares
    for (const axle of spec.axles) for (let i = 0; i < 9; i++) {
      const a = ((i + 0.5) / 9) * Math.PI, r = shape.arch + 0.025;
      k.add("Graphite", new T.BoxGeometry(0.11, 0.05, 0.175).rotateX(Math.PI / 2 - a).translate(side * 0.815, spec.wheelRadius + Math.sin(a) * r, axle + Math.cos(a) * r));
    }
    // Running boards and roof rack
    k.box("Graphite", 0.17, 0.035, 1.72, side * 0.86, 0.42, 0.07);
    k.box("Graphite", 0.025, 0.025, 1.9, side * 0.6, 1.9, -0.86);
    for (const z of [-1.75, -0.86, 0.02]) k.box("Graphite", 0.025, 0.14, 0.025, side * 0.6, 1.83, z);
    k.box("Alloy", 0.012, 0.02, 3.1, side * (shape.half(0, 0.89) + 0.006), 0.89, -0.25);
  }
  for (let i = 0; i < 7; i++) k.box("Graphite", 1.2, 0.02, 0.03, 0, 1.895, -1.78 + i * 0.3);
  for (const z of [-1.81, 0.09]) k.box("Graphite", 1.22, 0.03, 0.03, 0, 1.91, z);
  k.disc("Rubber", 0.35, 0.2, -0.12, 1.02, -2.25, 0xffffff, "z", 18);
  k.disc("Roof", 0.21, 0.02, -0.12, 1.02, -2.36, 0xffffff, "z", 12);
  k.disc("Graphite", 0.07, 0.04, -0.12, 1.02, -2.37, 0xffffff, "z", 8);
  k.build(materials, root);
  badge(root, script("PATROL", "#eceef1", "italic 900 58px Arial, sans-serif"), 0.26, 0.098, 0.822, 1.01, 1.02, Math.PI / 2);
  badge(root, script("PATROL", "#eceef1", "italic 900 58px Arial, sans-serif"), 0.26, 0.098, -0.822, 1.01, 1.02, -Math.PI / 2);
  badge(root, script("پاترول", "#eceef1"), 0.26, 0.098, 0.46, 0.99, -2.135, Math.PI);
  return root;
}
