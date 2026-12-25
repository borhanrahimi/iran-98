import * as T from "three";
import { block } from "./architecture";
import { at, instances, merge, tint, type Place } from "./kit";
import { faceted, limb } from "./lowpoly";
import { glowing, lightPool } from "./night";

const iron = 0x2c3138, pale = 0xb9bfbd, warm = 0xffe6b0;
const pool = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
const post = (top: number, bottom: number, height: number, y: number, x = 0) =>
  glowing(tint(faceted(at(new T.CylinderGeometry(top, bottom, height, 6), x, y + height / 2, 0)), iron), 0);

/** Street lamps with an arm towards local +X. They switch on by themselves at dusk. */
export function plantLamps(parent: T.Object3D, material: T.Material, places: Place[]) {
  instances(parent, merge([
    post(0.09, 0.13, 0.45, 0), post(0.045, 0.065, 3.5, 0.4), post(0.07, 0.07, 0.1, 3.85),
    glowing(tint(block(1.0, 0.06, 0.06, 0.5, 3.86, 0), iron), 0), glowing(tint(block(0.34, 0.06, 0.34, 0.95, 3.82, 0), iron), 0),
    glowing(tint(block(0.22, 0.3, 0.22, 0.95, 3.52, 0), warm), 2.4), glowing(tint(block(0.28, 0.05, 0.28, 0.95, 3.47, 0), iron), 0),
  ]), material, places);
  spill(parent, places.map(({ x, z, turn = 0 }) => ({ x: x + 0.95 * Math.cos(turn), z: z - 0.95 * Math.sin(turn) })), 4.6, 9);
}

/** Tall boulevard lamps with two curved arms along local X, as on Zand Boulevard. */
export function plantBoulevardLamps(parent: T.Object3D, material: T.Material, places: Place[]) {
  const arm = (s: number) => {
    const points: [number, number, number][] = [[0, 6.3, 0], [s * 0.35, 7.0, 0], [s * 0.95, 7.45, 0], [s * 1.7, 7.55, 0], [s * 2.3, 7.45, 0]];
    return [
      ...points.slice(1).map((p, i) => glowing(limb(points[i], p, 0.05, 0.045, pale, 5), 0)),
      glowing(tint(block(0.8, 0.14, 0.3, s * 2.55, 7.36, 0), pale), 0), glowing(tint(block(0.62, 0.06, 0.24, s * 2.58, 7.31, 0), 0xfff3d8), 2.6),
    ];
  };
  const mast = (top: number, bottom: number, from: number, to: number) => glowing(tint(faceted(at(new T.CylinderGeometry(top, bottom, to - from, 7), 0, (from + to) / 2, 0)), pale), 0);
  instances(parent, merge([mast(0.17, 0.2, 0, 0.9), mast(0.06, 0.11, 0.9, 6.4), ...arm(-1), ...arm(1)]), material, places);
  spill(parent, places.flatMap(({ x, z }) => [-1, 1].map((s) => ({ x: x + s * 2.6, z }))), 6.5, 9);
}

/** Little lanterns that stand on a wall or rim. */
export function placeLanterns(parent: T.Object3D, material: T.Material, places: Place[]) {
  instances(parent, merge([
    glowing(tint(block(0.24, 0.04, 0.24), iron), 0), glowing(tint(block(0.17, 0.2, 0.17, 0, 0.04, 0), warm), 2),
    glowing(tint(block(0.24, 0.04, 0.24, 0, 0.24, 0), iron), 0), glowing(tint(block(0.1, 0.05, 0.1, 0, 0.28, 0), iron), 0),
  ]), material, places);
  spill(parent, places, 2.2, 5);
}

function spill(parent: T.Object3D, places: Place[], radius: number, strength: number) {
  instances(parent, pool, lightPool(strength), places.map(({ x, z }) => ({ x, y: 0.03, z, scale: [radius, 1, radius] })), { cast: false, receive: false, detail: true });
}
