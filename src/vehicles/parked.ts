import * as T from "three";
import { contactMaterial, contactPlane } from "../environment/contact";
import { badgesFor, buildTraffic, KINDS, specFor, type VehicleKind } from "./fleet";
import { DETAIL_LAYER } from "../environment/kit";
import { platesFor, type Plates } from "./plates";
import { makeDrivable } from "./takeApart";

/** A car at the kerb. No make appears twice, on the road or beside it. */
export type Bay = { kind: VehicleKind; paint?: number; x: number; z: number; y?: number; turn: number };

export function shadeUnder({ half, length }: { half: number; length: number }) {
  const shade = new T.Mesh(contactPlane, contactMaterial());
  shade.position.y = 0.012;
  shade.scale.set(half * 2 + 0.9, 1, length + 1.3);
  shade.layers.set(DETAIL_LAYER);
  return shade;
}

/** An empty car with its plates, ready to be driven. `object` is its name in the scene. */
export function standCar(kind: VehicleKind, paint: number | undefined, plate: number, region: Plates, object = specFor(kind).object) {
  const { root, shell, panes, state } = buildTraffic(kind, paint, true), plates = platesFor(kind, plate, region), badges = badgesFor(kind, paint);
  root.name = object;
  root.add(shadeUnder(KINDS[kind]));
  if (plates) {
    if (badges) plates.add(badges);
    // They move with the car, which hides them itself
    plates.name = "Plates";
    plates.userData = {};
    root.add(plates);
  }
  makeDrivable(root, shell, panes, state, specFor(kind).boxes[1].top);
  return root;
}

/** Puts the parked cars in their bays, with the plates of the city, numbered from `first`. */
export function parkBays(parent: T.Object3D, bays: Bay[], first: number, region: Plates) {
  bays.forEach(({ kind, paint, x, z, y = 0, turn }, i) => {
    const root = standCar(kind, paint, first + i, region);
    root.position.set(x, y, z);
    root.rotation.y = turn;
    parent.add(root);
  });
}
