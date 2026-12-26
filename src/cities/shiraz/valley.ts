import * as T from "three";
import type { Block, City, Person } from "../city";
import { buildFrame, createTerrain, type Relief } from "../../environment/terrain";
import { HAZE } from "../../environment/sky";
import { AIRPORT, airportBlocks, airportMap, buildAirport } from "./airport";
import { arteryBlocks, arteryKerbs, arteryMap, buildArteries, pedestrian, ways } from "./arteries";
import { BAZAAR, bazaarBlocks, bazaarMap, buildBazaar, inBazaar } from "./bazaar";
import { buildEast, eastBlocks, eastMap, eastRoadMap } from "./east";
import { buildEram, eramBlocks, eramMap } from "./eram";
import { carry, CELL, EXTENT, GH, GW, land, levelOf, quarters, REACH, rounds, SITES, type Site } from "./geography";
import { shiraz } from "./index";
import { buildMosque, mosqueBlocks, mosqueMap } from "./mosque";
import { blocks as coreBlocks, buildNeighborhood, gardenMap, parking, streetMap, type Surroundings } from "./neighborhood";
import { buildPark, parkBlocks, parkMap } from "./park";
import { chart, drawnHeights, groundPicture } from "./picture";
import { ROUND } from "./plan";
import { buildQuranGate, quranBlocks, quranMap } from "./quran";
import { road } from "./road";
import { buildSaadi, saadiBlocks, saadiMap } from "./saadi";
import { buildShrine, shrineBlocks, shrineMap } from "./shrine";
import { buildOldQuarter } from "./skyline";
import { TURN, type XZ } from "./street";
import { buildWest, westBlocks, westMap } from "./west";

import { houses, fields, outline, courts, delgosha, streets } from "./growth";
import { buildFrontages } from "./frontages";
import { traffic } from "./traffic";
import { society } from "./society";
import { loop } from "../../vehicles/routes";

const gaz = rounds.find(({ name }) => name === "Falakeh Gaz")!;
const FLAME: Site = { name: "Falakeh Gaz", from: [ROUND.x, ROUND.z], x: gaz.x, z: gaz.z, width: 2 * gaz.r, depth: 2 * gaz.r, turn: 0, level: land.height(gaz.x, gaz.z) };
const near = ({ from, width, depth }: Site, [x, z]: XZ, room = 0) => Math.abs(x - from[0]) < width / 2 + room && Math.abs(z - from[1]) < depth / 2 + room;
/** Whether a point of today's city lies in the bazaar, which stands at an angle right behind the streets that stay. */
const inside = ([x, z]: XZ) => { const [bx, bz] = inBazaar(0, 0), dx = x - bx, dz = z - bz, along = dx * Math.sin(TURN) + dz * Math.cos(TURN), side = dx * Math.cos(TURN) - dz * Math.sin(TURN); return along > -3.6 && along < 72 && Math.abs(side) < 16; };
/** The site that a point of today's city moves with. */
const homeOf = (at: XZ): Site | undefined => inside(at) ? SITES.bazaar : [SITES.core, FLAME, SITES.quran, SITES.eram, SITES.park, SITES.shrine, SITES.mosque, SITES.saadi, SITES.mall, SITES.culture, SITES.airport].find((site) => near(site, at, 6));
const move = (at: XZ): XZ | undefined => { const site = homeOf(at); return site && carry(site).point(at); };

/** What each place brings along: its obstacles and its outlines on the map, both in the coordinates of today's city. */
const sorted = <I>(list: I[], where: (item: I) => XZ) => [FLAME, SITES.mall, SITES.culture].map((site) => ({ site, items: list.filter((item) => near(site, where(item), 8)) }));
const middle = ({ points }: City["map"][number]): XZ => [points.reduce((sum, [x]) => sum + x, 0) / points.length, points.reduce((sum, [, z]) => sum + z, 0) / points.length];
const solids: [Site, Block[]][] = [
  [SITES.bazaar, bazaarBlocks], [SITES.quran, quranBlocks], [SITES.eram, eramBlocks], [SITES.park, parkBlocks], [SITES.shrine, shrineBlocks], [SITES.mosque, mosqueBlocks], [SITES.saadi, saadiBlocks], [SITES.airport, [...eastBlocks, ...airportBlocks]],
  ...sorted(westBlocks, ({ x, z }) => [x, z]).map(({ site, items }): [Site, Block[]] => [site, items]),
];
const outlines: [Site, City["map"]][] = [
  [SITES.airport, [...eastMap, ...eastRoadMap, ...airportMap]], [SITES.quran, quranMap], [SITES.eram, eramMap], [SITES.park, parkMap], [SITES.shrine, shrineMap], [SITES.mosque, mosqueMap], [SITES.saadi, saadiMap], [SITES.bazaar, bazaarMap],
  ...sorted(westMap, middle).map(({ site, items }): [Site, City["map"]] => [site, items]),
];

const people = (shiraz.people ?? []).flatMap((person): Person[] => {
  const site = homeOf(person.at);
  if (!site) return [];
  const { point, turn } = carry(site);
  return [{ ...person, at: point(person.at), turn: person.turn + turn, ...(person.route && { route: person.route.map(point) }) }];
});

/** The rest of the city around the streets of Hafezieh. */
const buildAround: Surroundings = (parent, m, clock, scene) => {
  const relief: Relief = { x: EXTENT.x0, z: EXTENT.z0, cell: CELL, columns: GW, rows: GH, heights: drawnHeights() };
  const rock = new T.Color(0xa88c6c), crest = new T.Color(0xc4aa86);
  buildFrame(parent, relief, 1408, (height, steep, out) => out.copy(rock).lerp(crest, T.MathUtils.clamp(height / 260 + 0.3 - steep, 0, 1)));
  let show: ReturnType<typeof buildArteries> | undefined;
  const terrain = createTerrain(parent, relief, groundPicture(), (tile, close) => show?.(tile, close));
  show = buildArteries(parent, m, clock, terrain.tileAt);
  buildFrontages(parent);
  // The far side of the valley stays in sight
  scene.fog = new T.Fog(HAZE, 110, 3000);

  /** Stands something built in the coordinates of today's city at its new place. */
  const stand = (site: Site, build: (root: T.Object3D) => void) => {
    const root = new T.Object3D(), [x, z] = carry(site).point([0, 0]);
    root.name = `${site.name} site`;
    root.position.set(x, site === FLAME ? site.level! : levelOf(site.name), z);
    root.rotation.y = site.turn;
    parent.add(root);
    build(root);
    return root;
  };
  stand(SITES.mosque, (root) => buildMosque(root, m, clock));
  stand(SITES.eram, (root) => buildEram(root, m, clock));
  stand(SITES.quran, (root) => buildQuranGate(root, m));
  stand(SITES.saadi, (root) => buildSaadi(root, m, clock));
  stand(SITES.shrine, (root) => buildShrine(root, m, clock));
  stand(SITES.bazaar, (root) => { buildOldQuarter(root, m); buildBazaar(root, m, clock); });
  const lively: { root: T.Object3D; move: (dt: number, eye: T.Vector3) => void }[] = [], keep = (site: Site, build: (root: T.Object3D) => (dt: number, eye: T.Vector3) => void) => {
    let act: ((dt: number, eye: T.Vector3) => void) | undefined;
    lively.push({ root: stand(site, (root) => { act = build(root); }), move: (dt, eye) => act!(dt, eye) });
  };
  keep(SITES.park, (root) => buildPark(root, m, clock));
  keep(SITES.airport, (root) => { buildEast(root, m); return buildAirport(root, m, clock); });
  // Three places are built together and part ways here
  const burn = buildWest(parent, m, clock);
  for (const site of [FLAME, SITES.mall, SITES.culture]) {
    const own = parent.children.find(({ name }) => name === site.name)!, root = stand(site, (to) => { to.add(own); });
    if (site === FLAME) lively.push({ root, move: burn });
  }
  parent.updateMatrixWorld(true);
  const local = new T.Vector3();
  return (dt, eye) => {
    terrain.update(eye);
    for (const { root, move } of lively) move(dt, root.worldToLocal(local.copy(eye)));
  };
};

// A return run on the undivided avenue, using the same normals as the asphalt.
const run = ways.find(w => w.name === "Abunasr Road")!.at.slice(12, 145);
const lane = (side: number) => run.map(({ x, z, rx, rz }): XZ => [x + side * rx, z + side * rz]);
const ring = loop([lane(2.65), lane(-2.65).reverse()]);
// Keep paths inside the hand-authored sites. In residential districts connect
// front doors and shops to the lane that supplied the plot.
const footways = society.ways.flatMap(chain => {
  const site = homeOf(chain[0]);
  return site && chain.every(p => homeOf(p) === site) ? [chain.map(carry(site).point)] : [];
});
const neighbourhoods = streets.filter((w, i) => w.half < 2 || i % 6 === 0);
const doors = houses.filter(h => neighbourhoods.includes(h.street)).map(h => {
  const out = h.front * (h.depth / 2 + 0.9);
  return { x: h.x + out * Math.sin(h.turn), z: h.z + out * Math.cos(h.turn), turn: h.turn + (h.front < 0 ? Math.PI : 0) };
});

const moved = move(BAZAAR.gate)!;
export const valley: City = {
  ...shiraz,
  bounds: REACH,
  land,
  chart,
  parking,
  pedestrian,
  blocks: [...coreBlocks, ...houses, ...arteryBlocks, ...solids.flatMap(([site, list]) => carry(site).blocks(list))],
  road: { ...road, bumps: [...road.bumps, ...arteryKerbs] },
  map: [
    ...courts.map(points => ({ kind: "garden" as const, points })),
    ...fields.map(f => ({ kind: "garden" as const, points: outline(f) })),
    ...houses.map(h => ({ kind: "house" as const, points: outline(h) })),
    ...streetMap, ...arteryMap, ...outlines.flatMap(([site, list]) => carry(site).map(list)), ...gardenMap],
  airport: { desk: move(AIRPORT.desk)!, arrival: move(AIRPORT.arrival)! },
  people,
  places: [{ name: "Delgosha Garden", persian: "باغ دلگشا", x: delgosha.x, z: delgosha.z, radius: 26, icon: "eram" }, ...shiraz.places.map((place) => { const at = place.name === "Bazaar Gate" ? moved : move([place.x, place.z]); return at ? { ...place, x: at[0], z: at[1] } : place; })],
  quarters,
  traffic: { ...traffic, routes: { avenue: traffic.routes.avenue, garden: traffic.routes.garden, town: traffic.routes.town, ring } },
  society: {
    ...society,
    ways: [...footways, ...neighbourhoods.map(w => w.line)],
    homes: [
      ...society.homes.filter(h => homeOf([h.x, h.z]) === SITES.core),
      ...doors.filter((_, i) => i % 2 === 0).map(door => ({ ...door, people: 2 })),
    ],
    places: [
      ...society.places.flatMap(p => {
        const site = homeOf([p.x, p.z]);
        if (!site) return [];
        const [x, z] = carry(site).point([p.x, p.z]);
        return [{ ...p, x, z, turn: p.turn + site.turn }];
      }),
      ...doors.filter((_, i) => i % 2 === 1).map(door => ({ ...door, doing: "shop" as const })),
    ],
  },
  build: (scene, assets) => buildNeighborhood(scene, assets, buildAround),
};
