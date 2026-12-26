import { BufferAttribute, BufferGeometry, Color, type SkinnedMesh } from "three";

/** What a figure wears, each with the colour it was painted in. */
export type Part = "top" | "bottom" | "scarf" | "hair" | "vest" | "skin" | "shoes";
/** A character file that many people can share, because everybody gets their own clothes, hair and build. */
export interface Figure {
  /** File under `public/models/characters`, without the extension. */
  model: string;
  female: boolean;
  ages: ("child" | "young" | "adult" | "old")[];
  loose?: "hair" | "coat";
  /** Holds a chador closed in front. */
  cloak?: boolean;
  parts: Partial<Record<Part, number>>;
}

const MEN = [0xe8e2d4, 0x9fb4cf, 0x2f4a6e, 0x6f7d4f, 0x8a3f3a, 0x3a3d45, 0xb98a52, 0x5a8a8f, 0xd9c9a8, 0x7a5a78, 0x4a6b4f, 0xc46f3f, 0x25324a, 0xaab0b4, 0x6b3f2a, 0xd8d0e0];
const COATS = [0x2b2c35, 0x7a2f45, 0x34506e, 0x8a7a5f, 0x4b5a4a, 0xc9b08a, 0x5b4a72, 0x2f6b68, 0xb5626b, 0x3a3038, 0xa8623f, 0x6f8094, 0x1f2f4a, 0x9a9f7a, 0xd8cbb8, 0x5f3a2c];
const SCARVES = [0xe6d3b8, 0xb03a3f, 0x26283a, 0xe2a23c, 0x2f7f80, 0xefe9de, 0x7a4a8a, 0xd98aa0, 0x5f7f4a, 0x9a4f2f, 0x3f5f9a, 0xc9c2b6, 0x1d1d24, 0xd0b26a];
const TROUSERS = [0x2e3442, 0x4b4f5c, 0x5b4a3d, 0x34373f, 0x55698a, 0x8a7a62, 0x3a4038, 0x23262d, 0x6b6a5a, 0x4a3a34, 0x7f8794];
const HAIR = [0x1b1614, 0x2b2019, 0x3d2b20, 0x5a3f2a, 0x241c1a, 0x7a5636], GREY = [0xb9b6b2, 0x8d8986, 0xdcd8d2, 0x5d5754], CHADORS = [0x1c1b22, 0x232633, 0x2f2a2a, 0x3a3f52];
const SHOES = [0x2b211c, 0xe6e1d6, 0x4a3226, 0x6e6a66, 0x1d1c20];

const joints = new Map<string, Uint8Array>();
const linear = (hex: number) => new Color(hex);

/** Tells for every corner of a figure which garment it belongs to: by the limb it hangs on and the colour it was painted in. */
function sort(model: string, { geometry, skeleton }: SkinnedMesh, parts: Figure["parts"]) {
  const known = joints.get(model);
  if (known) return known;
  const { position, color, skinIndex, skinWeight } = geometry.attributes, names = Object.keys(parts) as Part[], paints = names.map((part) => linear(parts[part]!)), found = new Uint8Array(color.count);
  const bones = skeleton.bones.map(({ name }) => (name === "Head" ? "head" : /^Foot/.test(name) ? "foot" : /^(Thigh|Shin)/.test(name) ? "leg" : "trunk"));
  const fits: Record<string, Part[]> = { head: ["skin", "hair", "scarf"], foot: ["shoes", "skin", "bottom"], leg: ["bottom", "top"], trunk: ["skin", "top", "vest", "scarf", "bottom", "hair"] };
  const c = new Color();
  for (let i = 0; i < color.count; i++) {
    let bone = 0, most = -1;
    for (let k = 0; k < 4; k++) if (skinWeight.getComponent(i, k) > most) { most = skinWeight.getComponent(i, k); bone = skinIndex.getComponent(i, k); }
    c.setRGB(color.getX(i), color.getY(i), color.getZ(i));
    const size = Math.hypot(c.r, c.g, c.b) || 1e-6, allowed = fits[bones[bone]];
    let best = 0.16;
    for (let p = 0; p < names.length; p++) {
      // Belts and straps are not scarves or locks of hair
      if (!allowed.includes(names[p]) || (bones[bone] === "trunk" && (names[p] === "scarf" || names[p] === "hair") && position.getY(i) < 1.12)) continue;
      const b = paints[p], shade = (c.r * b.r + c.g * b.g + c.b * b.b) / (b.r * b.r + b.g * b.g + b.b * b.b);
      // The painted shade is lighter or darker, but of the same colour
      const miss = Math.hypot(c.r - b.r * shade, c.g - b.g * shade, c.b - b.b * shade) / size + Math.max(0, Math.abs(Math.log(Math.max(0.01, shade))) - 0.35) * 0.25;
      if (miss < best) { best = miss; found[i] = p + 1; }
    }
  }
  joints.set(model, found);
  return found;
}

/** Gives a figure colours of its own, so it can be dyed without dyeing everyone who shares its shape. */
export function unshare(figure: SkinnedMesh) {
  const own = new BufferGeometry(), shared = figure.geometry;
  own.index = shared.index;
  for (const name in shared.attributes) own.setAttribute(name, shared.attributes[name]);
  own.boundingBox = shared.boundingBox;
  own.boundingSphere = shared.boundingSphere;
  const { color } = shared.attributes, dyed = new Float32Array(color.count * 3);
  for (let i = 0; i < color.count; i++) { dyed[i * 3] = color.getX(i); dyed[i * 3 + 1] = color.getY(i); dyed[i * 3 + 2] = color.getZ(i); }
  own.setAttribute("color", new BufferAttribute(dyed, 3));
  figure.geometry = own;
  const paint = dyed.slice();
  /** Dresses the figure for somebody. The same number always gives the same clothes. */
  return ({ model, female, cloak, parts }: Figure, dress: number, old: boolean) => {
    const pick = (list: number[], n: number) => linear(list[Math.floor(dress / n) % list.length]);
    const garment = sort(model, figure, parts), names = Object.keys(parts) as Part[];
    const wear: Partial<Record<Part, Color>> = {
      top: pick(cloak ? CHADORS : female ? COATS : MEN, 1), bottom: pick(TROUSERS, 17), scarf: pick(SCARVES, 7), hair: pick(old ? GREY : HAIR, 31), vest: pick(MEN, 53), shoes: pick(SHOES, 71), // The skin stays as it is, to match the eyelids
    };
    const ratio = names.map((part) => { const to = wear[part] ?? linear(parts[part]!), was = linear(parts[part]!); return [to.r / Math.max(0.004, was.r), to.g / Math.max(0.004, was.g), to.b / Math.max(0.004, was.b)]; });
    for (let i = 0; i < garment.length; i++) {
      const by = garment[i] ? ratio[garment[i] - 1] : undefined;
      for (let k = 0; k < 3; k++) dyed[i * 3 + k] = Math.min(1, paint[i * 3 + k] * (by ? by[k] : 1));
    }
    own.getAttribute("color").needsUpdate = true;
  };
}
