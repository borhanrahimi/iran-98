import * as T from "three";
import { block, buildArcade, buildPavilion, buildTalar, potGeometry } from "../../environment/architecture";
import { at, BEHIND, instances, merge, random, solid, worldUV, type Clock, type Place } from "../../environment/kit";
import { contactMaterial, contactPlane } from "../../environment/contact";
import { buildEntrance, entranceZ } from "./entrance";
import { createMaterials } from "../../environment/materials";
import { buildMountains } from "../../environment/mountains";
import { plantCypresses, plantFlowers, plantGrass, plantHedges, plantOrangeTrees } from "../../environment/plants";
import { buildSky } from "../../environment/sky";
import { buildWater } from "../../environment/water";

const sides = [-1, 1];
/** Garden walk and beds run from the plaza edge to behind the spawn point. */
const NORTH = -7, SOUTH = 19;

function floor(width: number, length: number, x: number, y: number, z: number, u: number, v: number) {
  const geo = new T.PlaneGeometry(width, length).rotateX(-Math.PI / 2);
  const uv = geo.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
  return at(geo, x, y, z);
}

/** A compact, fictional garden walk inspired by Hafezieh. */
export function buildHafezieh(scene: T.Scene, clock: Clock) {
  const m = createMaterials(clock);
  const rnd = random(1998);
  // A plain Object3D: the characters stay the only groups at the top of the scene
  const garden = new T.Object3D();
  scene.add(garden);

  buildSky(scene, clock);
  buildMountains(garden);

  const length = SOUTH - NORTH, middle = (SOUTH + NORTH) / 2;

  // Ground, from outermost to innermost
  solid(garden, at(worldUV(new T.CircleGeometry(130, 48).rotateX(-Math.PI / 2), 9), 0, -0.3, 0), m.earth, false);
  solid(garden, merge(sides.map((s) => floor(6.6, length, s * 8.8, 0, middle, 6.6 / 3, length / 3))), m.lawn, false);
  solid(garden, merge(sides.map((s) => floor(1.1, length, s * 6.15, 0.03, middle, 1, length))), m.soil, false);
  solid(garden, floor(6.4, length, 0, 0, middle, 1, length / 6.4), m.walk, false);
  solid(garden, floor(24.6, 23, 0, -0.004, NORTH - 11.5, 24.6 / 2.4, 23 / 2.4), m.plaza, false);

  solid(garden, merge(sides.map((s) => floor(2.6, length, s * 4.4, -0.008, middle, 2.6 / 2.4, length / 2.4))), m.plaza, false);
  for (const ground of garden.children) ground.renderOrder ||= BEHIND.ground;

  // Channels: raised coping around one shared sheet of water
  const start = NORTH + 0.9, end = entranceZ - 0.65;
  const pool = { x: 4.3, z: (start + end) / 2, width: 1.7, length: end - start };
  const kerbs: T.BufferGeometry[] = [];
  for (const s of sides) {
    for (const e of sides) {
      kerbs.push(worldUV(block(0.26, 0.16, pool.length + 0.52, s * pool.x + e * (pool.width / 2 + 0.13), 0, pool.z)));
      kerbs.push(worldUV(block(pool.width, 0.16, 0.26, s * pool.x, 0, pool.z + e * (pool.length / 2 + 0.13))));
    }
    kerbs.push(worldUV(block(0.1, 0.1, length, s * 6.72, 0, middle)));
    kerbs.push(worldUV(block(6.6, 0.1, 0.2, s * 8.8, 0, NORTH + 0.1)));
  }
  solid(garden, merge(kerbs), m.stone);
  buildWater(garden, clock, 0.07, sides.map((s) => ({ ...pool, x: s * pool.x })));

  buildPavilion(garden, m, 0, -14);
  buildTalar(garden, m, -24.6);

  const bays: Place[] = [];
  for (let i = 0; i < 12; i++) for (const s of sides) bays.push({ x: s * 12.75, z: 17 - i * 4, turn: (-s * Math.PI) / 2 });
  for (let i = 0; i < 6; i++) bays.push({ x: (i - 2.5) * 4, y: 0.6, z: -29.6 });
  buildArcade(garden, m, bays);

  // Planting
  const vary = (from: number, to: number) => from + rnd() * (to - from);
  const cypresses: Place[] = [], backdrop: Place[] = [], oranges: Place[] = [], pots: Place[] = [], flowers: Place[] = [], hedges: Place[] = [], grass: Place[] = [];
  for (const s of sides) {
    for (let z = -5; z < SOUTH; z += 4) {
      cypresses.push({ x: s * 6.15, z, turn: rnd() * 6, scale: [0.82, vary(0.92, 1.08), 0.82] });
      oranges.push({ x: s * 9.3, z: z + 2, turn: rnd() * 6, scale: vary(0.88, 1.04) });
    }
    for (let z = -4; z < entranceZ; z += 4) pots.push({ x: s * 2.78, z });
    for (const [x, z] of [[3.6, -7.9], [5.2, -8.9], [6.4, -10.6]]) pots.push({ x: s * x, z, scale: 1.25 });
    for (let z = NORTH + 0.5; z < SOUTH; z++) hedges.push({ x: s * 7.02, z: z + 0.2, turn: rnd() < 0.5 ? Math.PI : 0 });
    for (let z = NORTH + 0.5; z < SOUTH; z += 0.42)
      for (const x of [5.85, 6.45])
        if (Math.abs(((z + 5 + 40) % 4) - 0) > 0.35 || x < 6) flowers.push({ x: s * (x + vary(-0.1, 0.1)), y: 0.02, z: z + vary(-0.1, 0.1), turn: rnd() * 6, scale: vary(0.85, 1.2) });
    for (let i = 0; i < 1500; i++) grass.push({ x: s * vary(7.3, 11.9), z: vary(NORTH + 0.3, SOUTH), turn: rnd() * 6, scale: vary(0.45, 1) });
    // Taller trees outside the walls soften the skyline
    for (let z = -34; z < SOUTH; z += 3.4) backdrop.push({ x: s * vary(15, 21), z, turn: rnd() * 6, scale: [1.05, vary(1, 1.45), 1.05] });
  }
  for (let x = -14; x <= 14; x += 2.8) backdrop.push({ x: x + vary(-0.6, 0.6), z: vary(-37, -33), turn: rnd() * 6, scale: [1.15, vary(1.05, 1.5), 1.15] });

  buildEntrance(garden, m, flowers);
  plantCypresses(garden, m, cypresses, backdrop);
  plantOrangeTrees(garden, m, oranges);
  plantHedges(garden, m, hedges);
  plantGrass(garden, m, grass);
  instances(garden, contactPlane, contactMaterial(), pots, { cast: false, receive: false, detail: true });
  instances(garden, potGeometry(), m.terracotta, pots);
  for (const { x, z, scale = 1 } of pots) {
    const k = scale as number, color = [0xd42a45, 0xe8688c, 0xc9254f][Math.floor(rnd() * 3)];
    for (let i = 0; i < 3; i++) flowers.push({ x: x + Math.cos(i * 2.1) * 0.11 * k, y: 0.36 * k, z: z + Math.sin(i * 2.1) * 0.11 * k, turn: i * 2, scale: 0.98 * k, color });
  }
  plantFlowers(garden, m, flowers);
}
