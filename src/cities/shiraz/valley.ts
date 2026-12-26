import * as T from "three";
import type { Place, Society } from "../../characters/society";
import type { Block, City, Person } from "../city";
import { buildFrame, createTerrain, type Relief } from "../../environment/terrain";
import { HAZE } from "../../environment/sky";
import { AIRPORT, airportBlocks, airportMap, buildAirport } from "./airport";
import { arteryBlocks, arteryKerbs, arteryMap, buildArteries, pedestrian } from "./arteries";
import { worldUV } from "../../environment/kit";
import { uplight } from "../../environment/night";
import { BAZAAR, bazaarBlocks, bazaarMap, buildBazaar } from "./bazaar";
import { AFIF, afifBlocks, afifMap, buildAfifabad } from "./afifabad";
import { circuits } from "./circuits";
import { buildEast, eastBlocks, eastMap, eastRoadMap } from "./east";
import { buildEram, eramBlocks, eramMap } from "./eram";
import { carry, CELL, EXTENT, GH, GW, land, levelOf, quarters, REACH, SITES, type Site } from "./geography";
import { shiraz } from "./index";
import { buildMosque, mosqueBlocks, mosqueMap } from "./mosque";
import { buildArg, fortBlocks, fortMap } from "./arg";
import { buildHotel, hotelBlocks, hotelMap } from "./hotel";
import { HAFT_TANAN } from "./hafttanan";
import { buildNeighborhood, hotelParking, parkHotelCars, quarter, streetMap, type Surroundings } from "./neighborhood";
import { buildPark, parkBlocks, parkMap } from "./park";
import { chart, drawnHeights, groundPicture } from "./picture";
import { buildQuranGate, quranBlocks, quranMap } from "./quran";
import { road } from "./road";
import { buildSaadi, saadiBlocks, saadiMap } from "./saadi";
import { buildShrine, shrineBlocks, shrineMap } from "./shrine";
import { buildOldQuarter } from "./skyline";
import { type XZ } from "./street";
import { buildVakil, VAKIL, vakilBlocks, vakilMap } from "./vakil";
import { buildWest, westBlocks, westMap } from "./west";

import { houses, fields, outline, courts, delgosha } from "./growth";
import { buildFrontages } from "./frontages";
import { pavements, trodden } from "./pavements";
import { buildRoadside, roadsideBlocks, roadsideMap } from "./roadside";
import { traffic } from "./traffic";
import { FLAME, homeOf, move, near } from "./sites";
import { gridPlaces, society } from "./society";

/** What each place brings along: its obstacles and its outlines on the map, both in the coordinates of today's city. */
const sorted = <I>(list: I[], where: (item: I) => XZ) => [FLAME, SITES.mall, SITES.culture].map((site) => ({ site, items: list.filter((item) => near(site, where(item), 8)) }));
const middle = ({ points }: City["map"][number]): XZ => [points.reduce((sum, [x]) => sum + x, 0) / points.length, points.reduce((sum, [, z]) => sum + z, 0) / points.length];
const solids: [Site, Block[]][] = [
  [SITES.arg, fortBlocks], [SITES.vakil, vakilBlocks], [SITES.afifabad, afifBlocks], [SITES.hotel, hotelBlocks], [SITES.bazaar, bazaarBlocks], [SITES.quran, quranBlocks], [SITES.eram, eramBlocks], [SITES.park, parkBlocks], [SITES.shrine, shrineBlocks], [SITES.mosque, mosqueBlocks], [SITES.saadi, saadiBlocks], [SITES.airport, [...eastBlocks, ...airportBlocks]],
  ...sorted(westBlocks, ({ x, z }) => [x, z]).map(({ site, items }): [Site, Block[]] => [site, items]),
];
const outlines: [Site, City["map"]][] = [
  [SITES.arg, fortMap], [SITES.vakil, vakilMap], [SITES.afifabad, afifMap], [SITES.hotel, hotelMap], [SITES.airport, [...eastMap, ...eastRoadMap, ...airportMap]], [SITES.quran, quranMap], [SITES.eram, eramMap], [SITES.park, parkMap], [SITES.shrine, shrineMap], [SITES.mosque, mosqueMap], [SITES.saadi, saadiMap], [SITES.bazaar, bazaarMap],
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
  const squares = [buildFrontages(parent), buildRoadside(parent, m)];
  // The far side of the valley stays in sight
  scene.fog = new T.Fog(HAZE, 110, 3000);
  scene.fog.color = HAZE;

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
  stand(SITES.arg, (root) => buildArg(root, m, true));
  stand(SITES.hotel, (root) => { buildHotel(root, m, clock); parkHotelCars(root); });
  stand(SITES.mosque, (root) => buildMosque(root, m, clock));
  stand(SITES.vakil, (root) => buildVakil(root, m, clock));
  stand(SITES.afifabad, (root) => buildAfifabad(root, m, clock));
  stand(SITES.eram, (root) => buildEram(root, m, clock));
  stand(SITES.quran, (root) => {
    buildQuranGate(root, m);
    // The highway passes beside the gate, which stands on a paved square for walkers
    const { from: [x, z], width, depth } = SITES.quran, floor = new T.Mesh(worldUV(new T.BoxGeometry(width - 1, 0.4, depth - 1).translate(x, -0.16, z), 3.2), m.paving);
    floor.name = "Square of the Quran Gate";
    floor.receiveShadow = true;
    root.add(floor);
  });
  stand(SITES.saadi, (root) => buildSaadi(root, m, clock));
  stand(SITES.shrine, (root) => buildShrine(root, m, clock));
  stand(SITES.bazaar, (root) => { buildOldQuarter(root, m, (x, z, room) => near(SITES.bazaar, [x, z], -room)); buildBazaar(root, m, clock); });
  // The monuments are lit after dark
  for (const [site, high] of [[SITES.arg, 16], [SITES.mosque, 15], [SITES.eram, 13], [SITES.vakil, 14], [SITES.afifabad, 12], [SITES.quran, 17], [SITES.saadi, 20], [SITES.shrine, 26]] as const) uplight(parent.children.find(({ name }) => name === `${site.name} site`)!, levelOf(site.name), high);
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
    for (const switchOn of squares) switchOn(eye);
    for (const { root, move } of lively) move(dt, root.worldToLocal(local.copy(eye)));
  };
};

const spot = ([x, z]: XZ) => ({ x, z });
/** The front of a house, `aside` of its middle and `out` from its wall. */
const front = (h: (typeof houses)[number], aside = 0, out = 0.9) => {
  const by = h.front * (h.depth / 2 + out), turn = h.turn + (h.front < 0 ? Math.PI : 0);
  return { x: h.x + by * Math.sin(h.turn) + aside * Math.cos(h.turn), z: h.z + by * Math.cos(h.turn) - aside * Math.sin(h.turn), turn };
};
const OPEN: Place["hours"] = [[8.5, 13.2], [15.8, 21.5]], LONG: Place["hours"] = [[8, 22.5]], OFFICE: Place["hours"] = [[7.8, 15.5]];
/** What the shops along the main roads sell, in turn. */
const TRADES: Pick<Place, "doing" | "hours" | "what" | "room" | "inside">[] = [
  { doing: "shop", hours: OPEN, what: ["یه کم خرت و پرت", "a few groceries"] }, { doing: "bread", hours: LONG, what: ["نون تازه", "fresh bread"] }, { doing: "shop", hours: OPEN, what: ["میوه", "fruit"] }, { doing: "tea", hours: LONG, what: ["چایی", "tea"], room: 6, inside: true },
  { doing: "shop", hours: OPEN, what: ["دارو", "medicine"] }, { doing: "eat", hours: LONG, what: ["کباب", "kebab"], room: 6, inside: true }, { doing: "shop", hours: OPEN, what: ["لباس", "clothes"] }, { doing: "ice", hours: LONG, what: ["فالوده", "faloodeh"] },
];
const doors: Society["homes"] = [], places: Place[] = [];
{
  let main = 0, side = 0;
  for (const h of houses) {
    if (h.main) {
      // Every other building by a main road: a shop with its keeper, an office, a school or a mosque
      const n = main++;
      if (n % 2) continue;
      const k = n / 2;
      if (k % 23 === 11) places.push({ doing: "school", ...front(h, 0, 0.6), inside: true, room: 400, what: ["مدرسه", "school"] });
      else if (k % 23 === 19) places.push({ doing: "pray", ...front(h, 0, 0.6), inside: true, room: 40, what: ["مسجد", "the mosque"] });
      else if (k % 6 === 5) places.push({ doing: "work", ...front(h, 0, 0.6), inside: true, room: 12, hours: OFFICE, what: ["اداره", "the office"] });
      else {
        const trade = TRADES[k % TRADES.length], at = front(h, 0.9);
        places.push({ ...trade, ...at, turn: at.turn + (trade.doing === "ice" ? 0 : Math.PI) });
        if (k % 3) places.push({ doing: "work", ...front(h, -1.1, 0.7), hours: trade.hours, what: ["مغازه", "the shop"] });
      }
    } else if (++side % 90 === 7) places.push({ doing: "school", ...front(h, 0, 0.6), inside: true, room: 400, what: ["مدرسه", "school"] });
    else if (side % 13 === 4) {
      // A grocer or a baker round the corner
      const bread = side % 3 === 0;
      places.push({ doing: bread ? "bread" : "shop", ...front(h), hours: LONG, what: bread ? ["نون تازه", "fresh bread"] : ["یه کم خرت و پرت", "a few groceries"] });
    } else if (side % 6 === 0) doors.push({ ...front(h), people: 1 + (side % 4) });
  }
  const vakil: Place["what"] = ["مسجد وکیل", "Vakil Mosque"], afif: Place["what"] = ["باغ عفیف‌آباد", "Afif Abad Garden"];
  places.push({ doing: "pray", ...spot(carry(SITES.vakil).point([0, -9])), turn: SITES.vakil.turn + Math.PI, inside: true, room: 60, what: vakil, fame: 0.8 });
  for (const [site, what, spots] of [[SITES.vakil, vakil, [[4.6, 2], [4.8, 8], [3.6, -2]]], [SITES.afifabad, afif, [[4.4, 6], [4.4, 14], [1.6, 1.7], [-1.8, 1.7]]]] as const)
    for (const at of spots) places.push({ doing: "visit", ...spot(carry(site).point([at[0], at[1]])), turn: site.turn + Math.PI, what, fame: 0.7, hours: [[8, 21]] });
  // A round through the gardens between the houses, for whoever can get near them
  for (const f of fields.filter(({ kind }) => kind === "orchard" || kind === "greens")) for (const [u, v] of [[-0.25, 0], [0.25, 0.1]]) {
    const c = Math.cos(f.turn), k = Math.sin(f.turn), a = u * f.width, b = v * f.depth;
    const x = f.x + a * c + b * k, z = f.z - a * k + b * c;
    if (trodden(x, z, 14)) places.push({ doing: "stroll", x, z, turn: f.turn, hours: [[7, 23]], what: ["فضای سبز محل", "the neighbourhood green"] });
  }
}

/** Those whose days are lived through have something to do near their door. The other houses stay private. */
const homes = [...doors.filter(({ x, z }) => places.filter((p) => p.doing !== "work" && Math.abs(p.x - x) < 110 && Math.abs(p.z - z) < 110).length > 5),
  // The houses by hand in Boostan Street and beside the main street of Hafezieh
  ...[44, 54, 64, 74, 84, 94].flatMap((x) => [{ x, z: 11.9, turn: 0, people: 4 }, { x: x + 4, z: 23.1, turn: Math.PI, people: 4 }]),
  ...[-60, -46, -20, 0].map((z) => ({ x: 29.2, z, turn: -Math.PI / 2, people: 4 }))];

const moved = move(BAZAAR.gate)!;
export const valley: City = {
  ...shiraz,
  bounds: REACH,
  land,
  chart,
  credit: "Map data © OpenStreetMap contributors, ODbL",
  parking: [...quarter.parking, ...carry(SITES.hotel).blocks(hotelParking)],
  pedestrian,
  blocks: [...quarter.blocks, ...houses, ...arteryBlocks, ...roadsideBlocks, ...solids.flatMap(([site, list]) => carry(site).blocks(list))],
  road: { ...road, bumps: [...road.bumps, ...arteryKerbs] },
  map: [
    ...courts.map(points => ({ kind: "garden" as const, points })),
    ...fields.map(f => ({ kind: "garden" as const, points: outline(f) })),
    ...houses.map(h => ({ kind: "house" as const, points: outline(h) })),
    ...roadsideMap, ...streetMap, ...arteryMap, ...outlines.flatMap(([site, list]) => carry(site).map(list)), ...quarter.map],
  airport: { desk: move(AIRPORT.desk)!, arrival: move(AIRPORT.arrival)! },
  people,
  places: [{ name: "Vakil Mosque", persian: "مسجد وکیل", ...spot(carry(SITES.vakil).point(VAKIL.court)), radius: 13, icon: "mosque" }, { name: "Afif Abad Garden", persian: "باغ عفیف‌آباد", ...spot(carry(SITES.afifabad).point(AFIF.terrace)), radius: 24, icon: "eram" }, { name: "Haft Tanan", persian: "هفت‌تنان", x: HAFT_TANAN.terrace[0], z: HAFT_TANAN.terrace[1], radius: 14, icon: "eram" }, { name: "Delgosha Garden", persian: "باغ دلگشا", x: delgosha.x, z: delgosha.z, radius: 26, icon: "eram" }, ...shiraz.places.map((place) => { const at = place.name === "Bazaar Gate" ? moved : move([place.x, place.z]); return at ? { ...place, x: at[0], z: at[1] } : place; })],
  quarters,
  traffic: { ...traffic, routes: { avenue: traffic.routes.avenue, garden: traffic.routes.garden, town: traffic.routes.town, ...circuits }, drivers: traffic.drivers.map((who) => who.route === "ring" ? { ...who, route: "Ghasrodasht Street" } : who) },
  society: {
    ...society,
    ways: pavements,
    homes,
    places: [
      ...society.places.flatMap(p => {
        const site = homeOf([p.x, p.z]);
        if (!site || gridPlaces.has(p)) return [];
        const [x, z] = carry(site).point([p.x, p.z]);
        return [{ ...p, x, z, turn: p.turn + site.turn }];
      }),
      ...places,
    ],
  },
  build: (scene, assets) => buildNeighborhood(scene, assets, buildAround, true),
};
