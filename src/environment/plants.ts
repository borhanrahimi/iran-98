import * as T from "three";
import { at, instances, merge, noise, random, surface, tint, turned, type Place } from "./kit";
import type { Materials } from "./materials";

type Card = { at: T.Vector3; right: T.Vector3; up: T.Vector3; normal: T.Vector3; shade: number };

/** Packs textured quads, each lit by a chosen normal so a crown shades like one soft volume. */
function cards(list: Card[]) {
  const position: number[] = [], normal: number[] = [], uv: number[] = [], color: number[] = [], index: number[] = [];
  const p = new T.Vector3();
  list.forEach((card, i) => {
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      p.copy(card.at).addScaledVector(card.right, s).addScaledVector(card.up, t).toArray(position, position.length);
      card.normal.toArray(normal, normal.length);
      uv.push((s + 1) / 2, (t + 1) / 2);
      color.push(card.shade, card.shade, card.shade);
    }
    index.push(...[0, 1, 2, 0, 2, 3].map((k) => k + i * 4));
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  geo.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.setAttribute("color", new T.Float32BufferAttribute(color, 3));
  geo.setIndex(index);
  return geo;
}

const up = new T.Vector3(0, 1, 0);

/** Slender Shirazi cypress, 7 m tall at scale 1. */
export function plantCypresses(parent: T.Object3D, m: Materials, places: Place[], backdrop: Place[]) {
  const rnd = random(71), height = 6.6, foot = 0.4;
  const radius = (t: number) => 0.98 * Math.pow(t + 0.02, 0.32) * Math.pow(1 - t, 0.62);
  const core = surface(12, 14, (u, v, out) => {
    const a = u * Math.PI * 2, r = radius(v) * 0.8 * (0.82 + 0.36 * noise(u * 12, v * 14, 12));
    out.set(Math.cos(a) * r, foot + v * height, Math.sin(a) * r);
  });
  const trunk = turned([[0.17, 0], [0.12, 0.15], [0.1, 0.6]], 8);
  const list: Card[] = [];
  for (let i = 0; i < 480; i++) {
    const t = i < 50 ? rnd() * 0.05 : Math.pow(rnd(), 0.85) * 0.97, a = rnd() * Math.PI * 2;
    const out = new T.Vector3(Math.cos(a), 0, Math.sin(a));
    const size = 0.75 + rnd() * 0.5, r = radius(t) * (0.84 + rnd() * 0.2);
    const twist = a + (rnd() - 0.5) * 1.5;
    list.push({
      at: out.clone().multiplyScalar(r).setY(foot + t * height + 0.12),
      right: new T.Vector3(-Math.sin(twist), 0, Math.cos(twist)).multiplyScalar(0.23 * size),
      up: up.clone().addScaledVector(out, 0.2 - t * 0.35).normalize().multiplyScalar(0.46 * size),
      normal: out.clone().setY(0.25 + t * 0.5).normalize(),
      shade: 0.72 + rnd() * 0.5,
    });
  }
  const solids = merge([tint(core, 0x263b20), tint(trunk, 0x5d4632)]), leaves = cards(list);
  instances(parent, solids, m.painted, places);
  instances(parent, leaves, m.spray, places);
  // Beyond the walls the inner volume alone casts a convincing shadow
  instances(parent, solids, m.painted, backdrop);
  // The skyline only needs a sparse silhouette around the opaque core.
  instances(parent, cards(list.filter((_, i) => i % 4 === 0)), m.spray, backdrop, { cast: false });
}

/** Bitter-orange tree with a clipped round crown and limewashed trunk, about 4 m tall. */
export function plantOrangeTrees(parent: T.Object3D, m: Materials, places: Place[]) {
  const rnd = random(98), center = new T.Vector3(0, 2.75, 0);
  const direction = () => {
    const y = rnd() * 1.75 - 0.8, a = rnd() * Math.PI * 2, r = Math.sqrt(Math.max(0, 1 - y * y));
    return new T.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
  };
  const reach = (d: T.Vector3) => 1.02 + 0.5 * noise(d.x * 2 + 9, d.y * 2 + d.z * 2 + 9);
  const list: Card[] = [];
  for (let i = 0; i < 430; i++) {
    const d = direction(), size = 0.3 + rnd() * 0.12;
    const right = new T.Vector3().crossVectors(up, d).normalize().applyAxisAngle(d, rnd() * 6.3);
    const tilt = d.clone().add(new T.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5)).normalize();
    list.push({
      at: d.clone().multiplyScalar(reach(d) * (0.86 + rnd() * 0.22)).add(center),
      right: right.multiplyScalar(size),
      up: new T.Vector3().crossVectors(tilt, right).normalize().multiplyScalar(size),
      normal: d.clone().addScaledVector(up, 0.3).normalize(),
      shade: 0.75 + rnd() * 0.45 + d.y * 0.12,
    });
  }
  const core = surface(12, 8, (u, v, out) => {
    const a = u * Math.PI * 2, b = v * Math.PI;
    out.set(Math.cos(a) * Math.sin(b), -Math.cos(b), Math.sin(a) * Math.sin(b));
    out.multiplyScalar(reach(out) * 0.8).add(center);
  });
  const solids = [tint(core, 0x20341a), tint(turned([[0.17, 0], [0.12, 0.12], [0.1, 0.9]], 10), 0xe6dfcf), tint(turned([[0.1, 0.9], [0.09, 1.4], [0.12, 1.9]], 10), 0x6b5139)];
  for (let i = 0; i < 38; i++) {
    const d = direction(), p = d.clone().multiplyScalar(reach(d) * 1.07).add(center);
    solids.push(at(tint(new T.SphereGeometry(0.085, 8, 6), i % 5 ? 0xf08a1c : 0xf5a92e), p.x, p.y, p.z));
  }
  instances(parent, merge(solids), m.painted, places);
  instances(parent, cards(list), m.leaves, places);
}

const blossomColors = [0xc9254f, 0xe8688c, 0xf4b3c2, 0xfaf0e4, 0xe0572f, 0xf0b43a];

/** Flowering bush: leaves share one draw call and blooms, tinted per plant, another. */
export function plantFlowers(parent: T.Object3D, m: Materials, places: Place[]) {
  const rnd = random(15), list: Card[] = [], blooms: T.BufferGeometry[] = [];
  for (let i = 0; i < 16; i++) {
    const a = rnd() * Math.PI * 2, r = 0.2 * Math.sqrt(rnd()), size = 0.15 + rnd() * 0.07;
    const out = new T.Vector3(Math.cos(a), 0.8, Math.sin(a)).normalize();
    list.push({
      at: new T.Vector3(Math.cos(a) * r, 0.13 + rnd() * 0.2, Math.sin(a) * r),
      right: new T.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(size),
      up: new T.Vector3(Math.cos(a) * -0.5, 0.86, Math.sin(a) * -0.5).multiplyScalar(size),
      normal: out, shade: 0.75 + rnd() * 0.4,
    });
  }
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, r = 0.082 * Math.sqrt(i + 0.3), size = 0.85 + rnd() * 0.5;
    const petal = (row: [number, number][], phase: number) => turned(row, 10, (angle, k) => (k ? 1 + 0.19 * Math.cos(angle * 5 + phase) : 1));
    const bloom = merge([petal([[0.006, 0], [0.05, 0.018], [0.07, 0.04]], 0), petal([[0.004, 0.012], [0.033, 0.055]], 2)]);
    bloom.scale(size, size, size).rotateZ(-0.6 * r * 4).rotateY(-a);
    blooms.push(at(bloom, Math.cos(a) * r, 0.42 - r * r * 1.6 + rnd() * 0.05, Math.sin(a) * r));
  }
  instances(parent, cards(list), m.leaves, places.map(({ color: _, ...p }) => p), { cast: false });
  instances(parent, merge(blooms), m.petals, places.map((p) => ({ ...p, color: p.color ?? blossomColors[Math.floor(rnd() * blossomColors.length)] })), { cast: false, detail: true });
}

/** Clipped box hedge in one-meter modules running along Z. */
export function plantHedges(parent: T.Object3D, m: Materials, places: Place[]) {
  const rnd = random(52), list: Card[] = [];
  for (let i = 0; i < 74; i++) {
    const side = i % 3 === 0 ? 0 : i % 3 === 1 ? 1 : -1;
    const z = rnd() - 0.5, size = 0.1 + rnd() * 0.05;
    const normal = new T.Vector3(side, side ? 0.35 : 1, (rnd() - 0.5) * 0.5).normalize();
    const p = side ? new T.Vector3(side * 0.17, 0.06 + rnd() * 0.34, z) : new T.Vector3((rnd() - 0.5) * 0.34, 0.42, z);
    const right = new T.Vector3(0, 0, 1).applyAxisAngle(normal, rnd() * 6.3).multiplyScalar(size);
    list.push({ at: p, right, up: new T.Vector3().crossVectors(normal, right).normalize().multiplyScalar(size), normal, shade: 0.6 + rnd() * 0.45 });
  }
  instances(parent, at(tint(new T.BoxGeometry(0.32, 0.4, 1), 0x22381c), 0, 0.2, 0), m.painted, places);
  instances(parent, cards(list), m.leaves, places, { cast: false });
}

export function plantGrass(parent: T.Object3D, m: Materials, places: Place[]) {
  const quads = [0, 1].map((k): Card => ({
    at: new T.Vector3(0, 0.1, 0), right: new T.Vector3(k ? 0 : 0.17, 0, k ? 0.17 : 0), up: new T.Vector3(0, 0.1, 0), normal: up, shade: 1,
  }));
  instances(parent, cards(quads), m.blades, places, { cast: false, detail: true });
}
