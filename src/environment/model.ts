import * as T from "three";
import { block } from "./architecture";
import { at, merge, solid } from "./kit";
import { tint } from "./kit";
import { glowing } from "./night";

/** Collects painted parts of one building, which then draw together. `glow` is how strongly a part shines after dark. */
export class Model {
  private parts: T.BufferGeometry[] = [];

  add(geo: T.BufferGeometry, paint: T.ColorRepresentation, glow = 0) {
    this.parts.push(glowing(tint(geo, paint), glow));
    return this;
  }
  /** A box between two corners on the ground, `h` high from `y`. */
  box(x0: number, x1: number, z0: number, z1: number, y: number, h: number, paint: T.ColorRepresentation, glow = 0) {
    return this.add(block(Math.abs(x1 - x0), h, Math.abs(z1 - z0), (x0 + x1) / 2, y, (z0 + z1) / 2), paint, glow);
  }
  /** An upright round post, `from` wide at its foot and `to` at its top. */
  post(x: number, z: number, y: number, h: number, from: number, to: number, paint: T.ColorRepresentation, sides = 12, glow = 0) {
    return this.add(at(new T.CylinderGeometry(to, from, h, sides), x, y + h / 2, z), paint, glow);
  }
  dome(x: number, z: number, y: number, r: number, tall: number, paint: T.ColorRepresentation, sides = 20) {
    return this.add(at(new T.SphereGeometry(r, sides, 9, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, tall, 1), x, y, z), paint);
  }
  /** Draws everything with a vertex-coloured material, `m.homes` for parts that shine. */
  build(parent: T.Object3D, material: T.Material, cast = true) { return solid(parent, merge(this.parts), material, cast); }
}
