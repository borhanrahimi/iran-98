import * as T from "three";
import type { Block, City } from "../city";
import { block } from "../../environment/architecture";
import { archWall, at, instances, merge, solid, tint, turned, worldUV, type Place } from "../../environment/kit";
import type { StreetMaterials } from "./neighborhood";
import { bend, STREET, strip, TURN, world, type XZ } from "./street";
import { argTowerTexture, rostamTexture } from "../../environment/textures";

// The Arg of Karim Khan closes the boulevard: a plain brick wall 12 m high between round towers
// of 14 m wrapped in patterned brickwork. Its long wall faces down the street.
const Z = -101, FACE = TURN + Math.atan(bend(Z).slope), [OX, OZ] = world(-9, Z);
/** Point `x` meters along the wall and `z` in front of it. */
const onWall = (x: number, z: number): XZ => [OX + x * Math.cos(FACE) + z * Math.sin(FACE), OZ - x * Math.sin(FACE) + z * Math.cos(FACE)];
/** Where the wall and the towers at the back stand. */
const REAR = -23;
const EAST = 11.5, WEST = -19, HIGH = 11.4, TOWER = { height: 13.6, foot: 4.2, top: 3.5 };

/** Garden wall from the last houses to the Arg. */
const CLOSE = strip(world(STREET.west - 0.3, -88), world(STREET.west - 0.3, Z + 0.5), 0.6);

/** The fortress alone, which can stand anywhere; `CLOSE` belongs to the street at whose end it used to be. */
export const fortBlocks: Block[] = [
  { x: onWall((EAST + WEST) / 2, REAR / 2)[0], z: onWall((EAST + WEST) / 2, REAR / 2)[1], width: EAST - WEST + 2, depth: -REAR, turn: FACE },
  ...[-1, REAR].flatMap((z) => [EAST, WEST].map((x) => ({ x: onWall(x, z)[0], z: onWall(x, z)[1], radius: TOWER.foot }))),
];
/** At the end of the street only the front exists. */
export const argBlocks: Block[] = [CLOSE, { ...fortBlocks[0], x: onWall((EAST + WEST) / 2, -1)[0], z: onWall((EAST + WEST) / 2, -1)[1], width: EAST - WEST, depth: 2 }, ...fortBlocks.slice(1, 3)];
const closeMap: City["map"] = [
  { kind: "building", points: [world(STREET.west - 9, -89), world(STREET.west, -89), world(STREET.west, Z), world(STREET.west - 9, Z)] },
];
export const fortMap: City["map"] = [
  { kind: "landmark", points: [onWall(WEST, 0), onWall(EAST, 0), onWall(EAST, REAR), onWall(WEST, REAR)] },
  ...[-1, REAR].flatMap((z) => [EAST, WEST].map((x) => ({ kind: "landmark" as const, points: Array.from({ length: 12 }, (_, i): XZ => onWall(x + TOWER.foot * Math.cos((i * Math.PI) / 6), z + TOWER.foot * Math.sin((i * Math.PI) / 6))) }))),
];
export const argMap = [...closeMap, ...fortMap];
/** Middle of the fortress with its forecourt, and which way it faces. */
export const ARG = { from: onWall((EAST + WEST) / 2, -6), face: FACE };

export function buildArg(parent: T.Object3D, m: StreetMaterials, alone = false) {
  const root = new T.Object3D();
  root.name = "Arg of Karim Khan";
  root.position.set(OX, 0, OZ);
  root.rotation.y = FACE;
  parent.add(root);
  if (!alone) solid(parent, worldUV(at(merge([block(CLOSE.width!, 3.2, 0.5), block(CLOSE.width!, 0.16, 0.7, 0, 3.2, 0)]), CLOSE.x, 0, CLOSE.z, CLOSE.turn), 2), m.buff);
  const wall = EAST - WEST, middle = (EAST + WEST) / 2;
  const gate = { width: 3.4, spring: 3.4, rise: 1.7 };
  solid(root, worldUV(merge([
    block(wall, HIGH, 2, middle, 0, -1), at(archWall(7, 9.6, 0.7, gate), 0, 0, 0), block(2, HIGH, -REAR, EAST, 0, REAR / 2), block(2, HIGH, -REAR, WEST, 0, REAR / 2), block(wall, HIGH, 2, middle, 0, REAR + 1), block(wall, 0.2, -REAR, middle, 7, REAR / 2),
  ]), 2), m.buff);

  // Towers lean in as they rise. The brick pattern wraps around them eight times.
  const { height, foot, top } = TOWER;
  const tower = turned([[foot, 0], [foot - 0.1, 2], [(foot + top) / 2, height * 0.5], [top, height]], 28), uv = tower.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 8);
  const corners = (alone ? [-1, REAR] : [-1]).flatMap((z) => [EAST, WEST].map((x) => ({ x, z })));
  instances(root, tower, new T.MeshStandardMaterial({ map: argTowerTexture(), roughness: 0.9 }), corners);
  instances(root, worldUV(at(new T.CylinderGeometry(top - 0.3, top - 0.3, 0.2, 28), 0, height - 0.5, 0), 2), m.buff, corners);

  // Pointed battlements, with an arrow slit under every third one
  const merlon = new T.ExtrudeGeometry(new T.Shape([[-0.42, 0], [0.42, 0], [0.42, 0.34], [0, 0.95], [-0.42, 0.34]].map(([x, y]) => new T.Vector2(x, y))), { depth: 0.34, bevelEnabled: false }).translate(0, 0, -0.17);
  const crown: Place[] = [], slits: Place[] = [];
  const row = Math.round((wall - top * 2) / 0.95);
  for (let i = 0; i < row; i++) {
    const x = WEST + top + (i + 0.5) * ((wall - top * 2) / row);
    crown.push({ x, y: HIGH, z: -0.2 }, { x, y: HIGH, z: REAR + 0.2 });
    if (i % 3 === 1) slits.push({ x, y: HIGH - 1.7, z: 0.015 });
  }
  for (let z = REAR + top + 0.5; z < -1 - top; z += 0.95) for (const [x, turn] of [[EAST + 0.8, Math.PI / 2], [WEST - 0.8, -Math.PI / 2]]) crown.push({ x, y: HIGH, z, turn });
  for (const { x, z } of corners) for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2, out = top - 0.1;
    crown.push({ x: x + Math.sin(a) * out, y: height, z: z + Math.cos(a) * out, turn: a });
    if (i % 3 === 0) slits.push({ x: x + Math.sin(a) * (top + 0.09), y: height - 1.6, z: z + Math.cos(a) * (top + 0.09), turn: a });
  }
  instances(root, worldUV(merlon, 2), m.buff, crown);
  instances(root, tint(new T.ShapeGeometry(new T.Shape([[-0.2, 0], [0.2, 0], [0.2, 0.6], [0, 1], [-0.2, 0.6]].map(([x, y]) => new T.Vector2(x, y)))), 0x4a3426), m.painted, slits, { cast: false });

  if (alone) {
    // Paved square before the gate, with orange trees left out so the wall can be seen whole
    const square = new T.Mesh(worldUV(new T.BoxGeometry(wall + 8, 0.1, 13).translate(middle, 0, 7), 3.2), m.sidewalk);
    square.name = "Square of the Arg";
    square.receiveShadow = true;
    root.add(square);
  }

  // Gate under its picture of Rostam and the white demon
  solid(root, merge([
    tint(block(3.4, 5.1, 0.1, 0, 0, 0.02), 0x5a3a25), tint(block(0.08, 5, 0.06, 0, 0, 0.1), 0x2c1d14),
    tint(block(4.5, 0.12, 0.14, 0, 5.4, 0.72), 0x2f8fa0), tint(block(4.5, 0.12, 0.14, 0, 8.72, 0.72), 0x2f8fa0),
    ...[-1, 1].map((s) => tint(block(0.12, 3.4, 0.14, s * 2.25, 5.4, 0.72), 0x2f8fa0)), tint(block(7.4, 0.24, 1, 0, 9.6, 0.4), 0xecd6b8),
  ]), m.painted);
  solid(root, at(new T.PlaneGeometry(4.4, 3.2), 0, 7.12, 0.72), new T.MeshStandardMaterial({ map: rostamTexture(), roughness: 0.4 }), false);
}
