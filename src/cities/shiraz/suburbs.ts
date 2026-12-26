import * as T from "three";
import { block } from "../../environment/architecture";
import { hideDistant } from "../../environment/cells";
import { aged } from "../../environment/ground";
import { at, instances, merge, random, solid, tint, worldUV, type Clock, type Place } from "../../environment/kit";
import { plantBoulevardLamps, plantLamps } from "../../environment/lamps";
import { faceted, plantBushes, plantFruitTrees, plantPalms, plantSpires, plantStreetTrees } from "../../environment/lowpoly";
import { buildWater } from "../../environment/water";
import { buildExtra, buildSpecial, special, specialHeight } from "./buildings";
import { houseHeight, houseTone, Row } from "./houses";
import type { StreetMaterials } from "./neighborhood";
import { BACK, circle, corners, kerbs, medians, MEDIAN_TOP, MOUTH, parapets, paved, RIVER, roads, rocks, ROUND, stretches, strip, yards, zebras, DOWN, ACROSS, type Rect, type Stretch } from "./plan";
import { boardsFrom, OUTER, roadSign, shopsAcross, type Way } from "./signs";
import { skylineMaterial } from "./skyline";
import { groundShape, type XZ } from "./street";

/** Houses are built in full when somebody comes this near, and given up again beyond `AWAY`. Until then a plain box stands there. Meters. */
const NEAR = 82, AWAY = 125;
/** Time spent on building per frame, in milliseconds, and the distance at which nothing may be missing. */
const SLICE = 2.5, CLOSE = 42;
const FLOOR = 3.1;

/** A plain house: walls with drawn windows, and a stair head on the roof. */
function plain(width: number, height: number, depth: number, paint: number, shift: number) {
  const body = worldUV(block(width, height, depth), FLOOR * 4), uv = body.getAttribute("uv"), normal = body.getAttribute("normal"), head = block(2.8, 2.2, 3, width * 0.22, height, 0), flat = head.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) Math.abs(normal.getY(i)) > 0.5 ? uv.setXY(i, 0.01, 0.01) : uv.setX(i, uv.getX(i) + shift);
  for (let i = 0; i < flat.count; i++) flat.setXY(i, 0.01, 0.01);
  return tint(merge([body, head]), paint);
}
const dull = <G extends T.BufferGeometry>(geo: G) => { const uv = geo.getAttribute("uv"); for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.01, 0.01); return geo; };
/** Marks what the camera may look over. */
const low = (mesh: T.Mesh) => { mesh.userData.low = true; };
const box = ({ x0, x1, z0, z1 }: Rect, y: number, h: number) => block(x1 - x0, h, z1 - z0, (x0 + x1) / 2, y, (z0 + z1) / 2);

const SIGNS: { at: XZ; turn: number; ways: Way[] }[] = [
  { at: [133, 178.4], turn: Math.PI / 2, ways: [{ persian: "حرم شاهچراغ", english: "Shah Cheragh", arrow: "ahead" }, { persian: "حافظیه", english: "Hafezieh", arrow: "right" }] },
  { at: [-105.7, 161.6], turn: -Math.PI / 2, ways: [{ persian: "آرامگاه سعدی", english: "Tomb of Saadi", arrow: "ahead" }, { persian: "شاهچراغ", english: "Shah Cheragh", arrow: "right" }] },
  { at: [31, -106.8], turn: Math.PI, ways: [{ persian: "دروازه قرآن", english: "Quran Gate", arrow: "ahead" }, { persian: "باغ ارم", english: "Eram Garden", arrow: "left" }] },
  { at: [-90.5, -191], turn: Math.PI / 2, ways: [{ persian: "باغ ارم", english: "Eram Garden", arrow: "ahead" }, { persian: "بلوار زند", english: "Zand Boulevard", arrow: "left" }] },
  { at: [-3, 424], turn: 0, ways: [{ persian: "فرودگاه", english: "Airport", arrow: "ahead" }, { persian: "شاهچراغ", english: "Shah Cheragh", arrow: "ahead" }] },
  { at: [240, 548], turn: -Math.PI / 2, ways: [{ persian: "فرودگاه بین‌المللی", english: "International Airport", arrow: "ahead" }] },
  { at: [359, 23.2], turn: -Math.PI / 2, ways: [{ persian: "آرامگاه سعدی", english: "Tomb of Saadi", arrow: "ahead" }] },
  { at: [-590, 161.6], turn: Math.PI / 2, ways: [{ persian: "فلکه گاز", english: "Falakeh Gaz", arrow: "ahead" }, { persian: "معالی‌آباد", english: "Maaliabad", arrow: "ahead" }] },
  { at: [-698, 161.6], turn: Math.PI / 2, ways: [{ persian: "فرهنگ‌شهر", english: "Farhangshahr", arrow: "ahead" }, { persian: "قصردشت", english: "Qasrodasht", arrow: "right" }] },
  { at: [-762, 178.4], turn: -Math.PI / 2, ways: [{ persian: "حافظیه", english: "Hafezieh", arrow: "ahead" }, { persian: "شاهچراغ", english: "Shah Cheragh", arrow: "ahead" }] },
  { at: [-846, -106.6], turn: Math.PI / 2, ways: [{ persian: "فرهنگ‌شهر", english: "Farhangshahr", arrow: "ahead" }, { persian: "معالی‌آباد", english: "Maaliabad", arrow: "left" }] },
];

/** The streets beyond the old quarter: ground, kerbs, river and far houses at once, and the houses beside the visitor as they are reached. */
export function buildSuburbs(parent: T.Object3D, m: StreetMaterials, clock: Clock) {
  const root = new T.Object3D(), rnd = random(5150);
  root.name = "Suburbs";
  // Kept in one piece: the parts are chosen here
  root.userData.whole = true;
  parent.add(root);

  // Ground
  for (const plot of paved) solid(root, groundShape(corners(plot), -0.01, 3.2), m.sidewalk, false);
  const asphalt = aged(m.asphalt.clone(), "asphalt"), marking = aged(m.markings.clone(), "markings");
  Object.assign(asphalt, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  Object.assign(marking, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  // Where two roads cross only one of them is drawn
  for (const { at: x, half, from, to } of DOWN) solid(root, groundShape(corners({ x0: x - half, x1: x + half, z0: from, z1: to }), 0.008, 5), asphalt, false);
  for (const road of ACROSS) {
    let from = road.from;
    const gaps = DOWN.filter((down) => down.at + down.half > road.from && down.at - down.half < road.to && down.from < road.at && down.to > road.at);
    for (const [a, b] of [...gaps.map(({ at: x, half }) => [x - half, x + half]), [road.to, road.to]]) {
      if (a - from > 0.05) solid(root, groundShape(corners({ x0: from, x1: a, z0: road.at - road.half, z1: road.at + road.half }), 0.008, 5), asphalt, false);
      from = Math.max(from, b);
    }
  }
  // Where the main street narrows
  solid(root, groundShape(corners({ x0: -3, x1: 13, z0: 52, z1: 62.2 }), -0.05, 3.2), m.sidewalk, false);
  solid(root, groundShape(MOUTH, 0.004, 5), asphalt, false);
  solid(root, groundShape(circle(ROUND.r, 64), 0.009, 5), asphalt, false);

  const marks: T.BufferGeometry[] = [], paint = (w: number, d: number, x: number, z: number) => marks.push(at(new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), x, 0.014, z));
  for (const { x, z, alongX, half } of zebras) for (let i = -half + 0.6; i < half - 0.3; i++) alongX ? paint(2.4, 0.5, x, z + i) : paint(0.5, 2.4, x + i, z);
  const free = (x: number, z: number, room: number) => zebras.every((zebra) => Math.abs(zebra.x - x) > (zebra.alongX ? room : zebra.half) || Math.abs(zebra.z - z) > (zebra.alongX ? zebra.half : room));
  const lined = (road: (typeof DOWN)[number], down: boolean) => {
    const others = (down ? ACROSS : DOWN).filter(({ from, to }) => road.at > from && road.at < to);
    const lanes = road.half >= 6 ? [-3.4, 3.4] : [0];
    for (let t = road.from + 3; t < road.to - 2; t += 6) {
      if (others.some((other) => Math.abs(other.at - t) < ((down ? road.at === ROUND.x && other.at === ROUND.z : road.at === ROUND.z && other.at === ROUND.x) ? ROUND.r + 5 : other.half + 1.5))) continue;
      for (const lane of lanes) { const [x, z] = down ? [road.at + lane, t] : [t, road.at + lane]; if (free(x, z, 3)) down ? paint(0.15, 2.8, x, z) : paint(2.8, 0.15, x, z); }
    }
  };
  for (const road of DOWN) lined(road, true);
  for (const road of ACROSS) lined(road, false);
  low(solid(root, tint(merge(marks), 0xf4f1ea), marking, false));

  // Kerbs in green and white, drawn on long stones
  const canvas = document.createElement("canvas"), c = canvas.getContext("2d")!;
  canvas.width = 64;
  canvas.height = 8;
  c.fillStyle = "#f3efe4";
  c.fillRect(0, 0, 64, 8);
  c.fillStyle = "#2f8f3f";
  c.fillRect(0, 0, 32, 8);
  c.fillStyle = "#6f7f66";
  for (const x of [0, 31, 63]) c.fillRect(x, 0, 1, 8);
  const striped = new T.CanvasTexture(canvas);
  striped.colorSpace = T.SRGBColorSpace;
  striped.wrapS = striped.wrapT = T.RepeatWrapping;
  striped.anisotropy = 8;
  const stones = kerbs.map(([[ax, az], [bx, bz]]) => {
    const long = Math.hypot(bx - ax, bz - az), stone = block(long, 0.13, 0.26), uv = stone.getAttribute("uv"), p = stone.getAttribute("position");
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 2.4, 0.5);
    return at(stone, (ax + bx) / 2, 0, (az + bz) / 2, -Math.atan2(bz - az, bx - ax));
  });
  low(solid(root, merge(stones), aged(new T.MeshStandardMaterial({ map: striped, roughness: 0.85 }), "kerb"), false));

  // The dry river: a stony bed between walls, with a little water left in it
  const long = RIVER.x1 - RIVER.x0, mid = (RIVER.x0 + RIVER.x1) / 2, bed = (RIVER.z0 + RIVER.z1) / 2;
  solid(root, worldUV(at(new T.PlaneGeometry(long, RIVER.z1 - RIVER.z0).rotateX(-Math.PI / 2), mid, -0.52, bed), 4), m.earth, false);
  buildWater(root, clock, -0.46, [{ x: mid, z: bed + 1.5, width: long, length: 5 }]);
  solid(root, worldUV(merge([
    ...[RIVER.z0, RIVER.z1].map((z) => box({ x0: RIVER.x0, x1: RIVER.x1, z0: z - 0.2, z1: z + 0.2 }, -0.6, 0.6)), ...parapets.map((wall) => box(wall, 0, 0.82)),
    ...RIVER.bridges.map(({ at: x, half }) => box({ x0: x - half - 0.3, x1: x + half + 0.3, z0: RIVER.z0, z1: RIVER.z1 }, -0.3, 0.295)),
  ]), 3), m.ashlar, false);
  solid(root, worldUV(merge(parapets.map(({ x0, x1, z0, z1 }) => box({ x0: x0 - 0.08, x1: x1 + 0.08, z0: z0 - 0.08, z1: z1 + 0.08 }, 0.82, 0.12))), 3), m.stone, false);
  const pebbles: T.BufferGeometry[] = [];
  for (let i = 0; i < 420; i++) { const x = RIVER.x0 + rnd() * long, z = RIVER.z0 + 1 + rnd() * (RIVER.z1 - RIVER.z0 - 2); if (Math.abs(z - bed - 1.5) > 3 || rnd() < 0.2) pebbles.push(tint(at(new T.IcosahedronGeometry(0.16 + rnd() * 0.34, 0).scale(1.3, 0.6, 1), x, -0.5, z, rnd() * 6), [0xb9ac98, 0xa3978a, 0xcbbfa9][i % 3])); }
  low(solid(root, merge(pebbles), m.painted, false));

  // The gorge behind the Quran Gate
  const crags: T.BufferGeometry[] = [];
  for (const { x0, x1, z0, z1 } of rocks) for (let i = 0, n = ((x1 - x0) * (z1 - z0)) / 42; i < n; i++) {
    const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0), edge = Math.min(Math.abs(x - 13.5), Math.abs(x - 34), 40), deep = x > 13.5 && x < 34, size = 2.2 + rnd() * 2 + (deep ? 2 : Math.min(9, edge * 0.24)), tall = 0.9 + rnd() * 0.7;
    // Nothing leans over the pavement
    const reach = deep ? size : Math.min(size, Math.max(1.4, edge + 0.3)), geo = new T.IcosahedronGeometry(1, 1), p = geo.getAttribute("position");
    for (let k = 0; k < p.count; k++) { const s = 0.82 + 0.3 * Math.abs(Math.sin(p.getX(k) * 5.1 + i) * Math.cos(p.getZ(k) * 4.3 + p.getY(k) * 3.7 + i)); p.setXYZ(k, p.getX(k) * s, p.getY(k) * s, p.getZ(k) * s); }
    crags.push(tint(faceted(at(geo.scale(reach, size * tall, reach), x, size * 0.2, Math.min(z, deep ? -397 - size * 0.9 : z), rnd() * 6)), [0xb79f7f, 0xa89072, 0xc4ad8b, 0x9c866b][i % 4]));
  }
  solid(root, merge(crags), m.painted);

  // The blind back of the bazaar
  const back: T.BufferGeometry[] = [box(BACK, 0, 4.6)];
  for (let z = BACK.z0 + 7; z < BACK.z1 - 1; z += 4) back.push(block(0.3, 4.6, 0.7, BACK.x0 - 0.05, 0, z), block(0.24, 0.3, 4, BACK.x0 - 0.02, 4.1, z));
  solid(root, tint(worldUV(merge(back), 2), 0xffffff), m.brick);

  // Far houses and trees, block by block
  const far = skylineMaterial();
  for (const { houses } of yards) {
    const parts = houses.map(({ x, z, width, depth, floors, tone }) => at(plain(width, floors * FLOOR + 0.8, depth, [0xf0e4d0, 0xe3cfae, 0xdcd8d0, 0xf4ecdf, 0xd9b98e, 0xcfc8bd, 0xe8d6bb][tone], (tone % 4) / 4), x, 0, z));
    solid(root, merge(parts), far, false);
  }
  const crown = (x: number, z: number, paint: number) => tint(dull(faceted(at(new T.IcosahedronGeometry(1.35, 0).scale(1, 1.25, 1), x, 3.1, z))), paint);
  const stubs = stretches.map(({ lots, trees, golden }) => {
    const houses = lots.map(({ x, z, turn, width, depth, floors, style, kind }) => at(at(plain(width, special(kind) ? specialHeight(kind, floors) : houseHeight(floors), depth, houseTone(style, kind === "modern"), (style % 4) / 4), 0, 0, -depth / 2), x, 0, z, turn));
    const crowns = [...trees.map(([x, z]) => crown(x, z, 0x5f8f35)), ...golden.map(([x, z]) => crown(x, z, 0xd99a2b))];
    if (!houses.length && !crowns.length) return;
    const stub = solid(root, merge([...houses, ...crowns]), far, false), walls = houses.reduce((n, geo) => n + (geo.index?.count ?? geo.getAttribute("position").count), 0);
    // The camera keeps clear of the walls, whether they are drawn in full or not, but not of the trees
    stub.userData.walls = walls;
    return stub;
  });

  // Boulevards: planted strips with palms, bitter oranges and tall lamps
  const green = new T.Object3D();
  parent.add(green);
  low(solid(root, worldUV(merge(medians.map((bed) => box(bed, 0, MEDIAN_TOP))), 2), m.stone, false));
  low(solid(root, worldUV(merge(medians.map(({ x0, x1, z0, z1 }) => groundShape(corners({ x0: x0 + 0.2, x1: x1 - 0.2, z0: z0 + 0.2, z1: z1 - 0.2 }), MEDIAN_TOP + 0.01, 3))), 3), m.lawn, false));
  const grown = (list: XZ[], low: number): Place[] => list.map(([x, z]) => ({ x, y: 0.1, z, turn: rnd() * 6, scale: low + rnd() * 0.2 }));
  plantPalms(green, m.leafy, m.painted, grown(strip.palms, 0.8));
  plantFruitTrees(green, m.leafy, m.painted, grown(strip.oranges, 0.78));
  plantBoulevardLamps(green, m.homes, strip.lamps);
  plantBushes(green, m.leafy, m.painted, medians.flatMap(({ x0, x1, z0, z1 }) => { const along = x1 - x0 > z1 - z0, n = Math.floor((along ? x1 - x0 : z1 - z0) / 5); return Array.from({ length: n }, (_, i): Place => ({ x: along ? x0 + (i + 0.5) * 5 : (x0 + x1) / 2, y: 0.12, z: along ? (z0 + z1) / 2 : z0 + (i + 0.5) * 5, turn: rnd() * 6, scale: 0.5 + rnd() * 0.2 })); }));
  // Beyond the shadows, so hiding them is never noticed there
  for (const child of green.children) { child.userData.near ??= 150; child.userData.low = true; }

  for (const { at: [x, z], turn, ways } of SIGNS) {
    const sign = new T.Object3D();
    sign.position.set(x, 0, z);
    sign.rotation.y = turn;
    root.add(sign);
    solid(sign, at(new T.PlaneGeometry(3.4, ways.length * 0.85 + 0.1), 0, 3.6, 0.07), roadSign(ways), false);
    solid(sign, merge([block(3.5, ways.length * 0.85 + 0.2, 0.06, 0, 3.55 - ways.length * 0.425, 0), block(0.12, 3.6, 0.12, 0, 0, -0.06)]), m.stone);
  }

  // One tree of each kind to copy
  const nursery = new T.Object3D(), eight = Array.from({ length: 16 }, (_, i): Place => ({ x: i, z: 0 }));
  plantStreetTrees(nursery, m.leafy, m.painted, eight);
  /** Meshes that together make one tree. */
  type Kind = T.InstancedMesh[];
  const pairs = (): Kind[] => { const all = nursery.children.splice(0) as Kind; return Array.from({ length: all.length / 2 }, (_, k) => all.slice(k * 2, k * 2 + 2)); };
  const summer = pairs();
  plantStreetTrees(nursery, m.leafy, m.painted, eight, true);
  const autumn = pairs(), one = (plant: typeof plantPalms): Kind[] => { plant(nursery, m.leafy, m.painted, eight); return [nursery.children.splice(0) as Kind]; };
  // What a street is planted with, and what stands between: planes, bitter oranges, cypresses, palms, or planes in autumn
  const oranges = one(plantFruitTrees), cypresses = one(plantSpires), palms = one(plantPalms);
  const SPECIES: [Kind[], Kind[]][] = [[summer, autumn], [oranges, summer], [cypresses, autumn], [palms, oranges], [autumn, summer]];
  const grove = (into: T.Object3D, kinds: Kind[], spots: XZ[]) => {
    for (let k = 0; k < kinds.length; k++) {
      const places = spots.filter(([x, z]) => Math.abs(Math.round(x * 7 + z * 3)) % kinds.length === k).map(([x, z]): Place => {
        const v = Math.sin(x * 12.9 + z * 4.1), size = 0.8 + 0.09 * v;
        return { x, z, turn: v * 9, scale: [size, size * (1 - v * 0.08), size], color: new T.Color(1 + v * 0.1, 1 - v * 0.05, 1 + v * 0.08) };
      });
      if (places.length) for (const mesh of kinds[k]) {
        const copy = instances(into, mesh.geometry, mesh.material as T.Material, places, { cast: mesh.castShadow });
        copy.layers.mask = mesh.layers.mask;
        copy.userData = { ...mesh.userData };
      }
    }
  };

  type Home = { root: T.Object3D; hide: (eye: T.Vector3) => void; own: T.BufferGeometry[]; boards?: T.MeshStandardMaterial };
  const homes = new Map<number, Home>();
  let work: { index: number; row: Row; done: number; group: T.Object3D; steps?: (() => void)[]; boards?: T.MeshStandardMaterial } | undefined, tick = 0;
  const away = ({ x, z, reach }: Stretch, eye: T.Vector3) => Math.hypot(x - eye.x, z - eye.z) - reach;

  function finish({ index, group, boards }: NonNullable<typeof work>) {
    const { trees, golden, lamps, species } = stretches[index], own: T.BufferGeometry[] = [];
    if (lamps.length) plantLamps(group, m.homes, lamps);
    // Given back with the stretch; the trees share theirs
    group.traverse((node) => { if (node instanceof T.Mesh) own.push(node.geometry); });
    grove(group, SPECIES[species][0], trees);
    grove(group, SPECIES[species][1], golden);
    root.add(group);
    group.traverse((node) => { node.updateMatrix(); node.matrixAutoUpdate = false; });
    const stub = stubs[index];
    if (stub) stub.visible = false;
    homes.set(index, { root: group, hide: hideDistant(group), own, boards });
  }
  function give(index: number, { root: group, own, boards }: Home) {
    group.removeFromParent();
    boards?.map?.dispose();
    boards?.dispose();
    for (const geo of own) geo.dispose();
    group.traverse((node) => { if (node instanceof T.InstancedMesh) node.dispose(); });
    const stub = stubs[index];
    if (stub) stub.visible = true;
    homes.delete(index);
  }
  /** Works on the nearest unfinished stretch until `until`, or to its end. */
  function build(eye: T.Vector3, reach: number, until = Infinity) {
    if (!work) {
      let best = -1, near = reach;
      stretches.forEach((stretch, i) => { if (homes.has(i)) return; const d = away(stretch, eye); if (d < near) { near = d; best = i; } });
      if (best < 0) return false;
      work = { index: best, row: new Row(), done: 0, group: new T.Object3D() };
    }
    const { lots, extras } = stretches[work.index];
    while (work.done < lots.length) {
      if (performance.now() > until) return true;
      const { x, z, turn, kind, shop, ...house } = lots[work.done++];
      if (special(kind)) work.row.put(buildSpecial(kind, house), house, x, z, turn);
      else work.row.add({ ...house, old: kind === "old", modern: kind === "modern", ...(shop !== undefined && { shop: OUTER + shop }) }, x, z, turn);
      if (work.done === lots.length && until < Infinity) return true;
    }
    if (!work.steps) {
      for (const { x, z, turn, what, style } of extras) work.row.detail.push(...buildExtra(what, style).map((geo) => at(geo, x, 0, z, turn)));
      const trading = lots.filter(({ shop }) => shop !== undefined), first = trading[0]?.shop, last = trading.at(-1);
      if (first !== undefined) work.boards = boardsFrom(OUTER + first, last!.shop! + shopsAcross(last!.width) - first);
      work.steps = work.row.steps(work.group, m, work.boards ?? m.homes);
      if (until < Infinity) return true;
    }
    // One mesh in each frame
    while (work.steps.length) {
      work.steps.shift()!();
      if (until < Infinity) return true;
    }
    finish(work);
    work = undefined;
    return true;
  }

  return (eye: T.Vector3) => {
    tick++;
    // After a jump, or at full speed on a slow machine, everything close is finished at once
    if (tick % 15 === 1) {
      for (const [index, home] of homes) if (away(stretches[index], eye) > AWAY) give(index, home);
      if (stretches.some((stretch, i) => !homes.has(i) && away(stretch, eye) < CLOSE)) while (build(eye, CLOSE));
    }
    build(eye, NEAR, performance.now() + SLICE);
    for (const { hide } of homes.values()) hide(eye);
  };
}
