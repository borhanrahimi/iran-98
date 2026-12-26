import * as T from "three";
import type { Block } from "../cities/city";
import { contactMaterial, contactPlane } from "../environment/contact";
import { badgesFor, buildTraffic, KINDS, parkedBlocks, specFor, type VehicleKind } from "./fleet";
import { DETAIL_LAYER } from "../environment/kit";
import { platesFor, type Plates } from "./plates";
import { makeDrivable } from "./takeApart";

/** A car at the kerb. No make appears twice, on the road or beside it. */
export type Bay = { kind: VehicleKind; paint?: number; x: number; z: number; y?: number; turn: number };
/** Footprint of one that stays where it is. Those that can be driven bring their own, wherever they are. */
export const bayBlocks = ({ kind, x, z, turn }: Bay): Block[] => specFor(kind) ? [] : parkedBlocks(kind, x, z, turn);

export function shadeUnder({ half, length }: { half: number; length: number }) {
  const shade = new T.Mesh(contactPlane, contactMaterial());
  shade.position.y = 0.012;
  shade.scale.set(half * 2 + 0.9, 1, length + 1.3);
  shade.layers.set(DETAIL_LAYER);
  return shade;
}

/** Puts the parked cars in their bays, with the plates of the city, numbered from `first`. */
export function parkBays(parent: T.Object3D, bays: Bay[], first: number, region: Plates) {
  bays.forEach(({ kind, paint, x, z, y = 0, turn }, i) => {
    const { root, shell, panes, state } = buildTraffic(kind, paint, true), spec = specFor(kind), plates = platesFor(kind, first + i, region);
    root.name = `Parked ${kind}`;
    root.position.set(x, y, z);
    root.rotation.y = turn;
    root.add(shadeUnder(KINDS[kind]));
    if (plates) root.add(plates);
    const badges = badgesFor(kind, paint);
    if (badges) plates?.add(badges);
    if (spec) {
      root.name = spec.object;
      makeDrivable(root, shell, panes, state, spec.boxes[1].top);
      // They move with the car, which hides them itself
      if (plates) { plates.name = "Plates"; plates.userData = {}; }
    }
    parent.add(root);
  });
}
