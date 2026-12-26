import * as T from "three";
import type { Block } from "../city";
import { block } from "../../environment/architecture";
import { at, merge, random, solid, tint, worldUV } from "../../environment/kit";
import { inBazaar } from "./bazaar";
import { faceted } from "../../environment/lowpoly";
import type { StreetMaterials } from "./neighborhood";
import { TURN, type XZ } from "./street";
import { NIGHT } from "../../environment/night";
import { skylineTextures } from "../../environment/textures";

/** The rest of the city: plain apartment blocks between the streets of the game and the mountains. Nobody can reach them. The blocks in `keep` stay free of them. */
export function buildSkyline(parent: T.Object3D, { minX, maxX, minZ, maxZ }: { minX: number; maxX: number; minZ: number; maxZ: number }, keep: Block[]) {
  const rnd = random(1404), parts: T.BufferGeometry[] = [], placed: [number, number][] = [];
  const paints = [0xf0e4d0, 0xe3cfae, 0xdcd8d0, 0xf4ecdf, 0xd9b98e, 0xcfc8bd, 0xe8d6bb];
  for (let tries = 0; tries < 16000 && placed.length < 520; tries++) {
    const x = minX - 95 + rnd() * (maxX - minX + 190), z = minZ - 95 + rnd() * (maxZ - minZ + 190);
    const away = Math.hypot(Math.max(minX - x, 0, x - maxX), Math.max(minZ - z, 0, z - maxZ));
    if (away < 30 || away > 90 || placed.some(([a, b]) => Math.hypot(a - x, b - z) < 13)) continue;
    if (keep.some(({ x: kx, z: kz, width = 0, depth = 0 }) => Math.abs(x - kx) < width / 2 + 12 && Math.abs(z - kz) < depth / 2 + 12)) continue;
    placed.push([x, z]);
    // Mostly four to six storeys, with a few towers further out
    const floors = away > 55 && rnd() < 0.16 ? 10 + Math.floor(rnd() * 6) : 4 + Math.floor(rnd() * 4), height = floors * 3.1 + 0.8;
    const wide = 9 + rnd() * 7, deep = 9 + rnd() * 6, turn = 0.28 + (rnd() < 0.5 ? 0 : Math.PI / 2), paint = paints[Math.floor(rnd() * paints.length)];
    // The roof boxes sample the windowless edge of the texture
    const clutter = [block(2.8, 2.4, 3, (rnd() - 0.5) * wide * 0.5, height, 0), block(1.2, 1.3, 1.2, wide * 0.3, height, deep * 0.2)];
    for (const geo of clutter) { const uv = geo.getAttribute("uv"); for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.01, 0.01); }
    const spread = [0.8, 1, 1.3][placed.length % 3];
    const body = worldUV(block(wide, height, deep), 12.4), uv = body.getAttribute("uv"), normal = body.getAttribute("normal"), shift = Math.floor(rnd() * 4) / 4;
    for (let i = 0; i < uv.count; i++) Math.abs(normal.getY(i)) > 0.5 ? uv.setXY(i, 0.01, 0.01) : uv.setX(i, uv.getX(i) * spread + shift);
    parts.push(tint(at(merge([body, ...clutter]), x, -1, z, turn), paint));
  }
  const mesh = solid(parent, merge(parts), skylineMaterial(), false);
  mesh.receiveShadow = false;
  mesh.userData.whole = true;
}

/** Painted walls with drawn windows, some of which light up at night. The corner of the picture is plain wall. */
export function skylineMaterial() {
  const { map, lights } = skylineTextures();
  const material = new T.MeshLambertMaterial({ map, vertexColors: true, emissive: 0xffa550, emissiveMap: lights });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.night = NIGHT;
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform float night;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= night;");
  };
  return material;
}

/** Roofs of the old quarter around the bazaar, seen from the caravanserai's roof: low brick houses, small domes and one wind tower. */
/** `within` leaves out houses that would stand outside the ground of the bazaar. */
export function buildOldQuarter(parent: T.Object3D, m: StreetMaterials, within?: (x: number, z: number, room: number) => boolean) {
  const root = new T.Object3D(), rnd = random(1179), walls: T.BufferGeometry[] = [], roofs: T.BufferGeometry[] = [], dark: T.BufferGeometry[] = [];
  const [ox, oz] = inBazaar(0, 0);
  root.position.set(ox, 0, oz);
  root.rotation.y = TURN;
  parent.add(root);
  for (let z = 7; z < 104; z += 9.6) for (let x = -48; x < 50; x += 9.6) {
    const cx = x + rnd() * 1.6, cz = z + rnd() * 1.6, half = 4.6;
    // Leave the lane, the domed crossroads and the court clear
    const inner = z > 40 ? 13.3 : z > 16 && z < 40 ? 8.6 : 6.2;
    if ((Math.abs(cx) < inner + half && cz < 68 + half) || (cz < 12 && Math.abs(cx) > 14)) continue;
    // Nor the streets round the old quarter
    const [wx, wz] = [ox + cx * Math.cos(TURN) + cz * Math.sin(TURN), oz - cx * Math.sin(TURN) + cz * Math.cos(TURN)];
    if (within && !within(wx, wz, 6.6)) continue;
    if (wz > 144 || (wx > -20 && wx < 19) || wx > 106) continue;
    const h = 3.4 + rnd() * 1.5, w = 8.4 + rnd() * 1.4;
    walls.push(block(w, h, w, cx, 0, cz), block(w + 0.1, 0.5, 0.3, cx, h, cz - w / 2 + 0.15), block(w + 0.1, 0.5, 0.3, cx, h, cz + w / 2 - 0.15), block(0.3, 0.5, w, cx - w / 2 + 0.15, h, cz), block(0.3, 0.5, w, cx + w / 2 - 0.15, h, cz));
    if (rnd() < 0.4) roofs.push(tint(faceted(at(new T.SphereGeometry(2.1, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.8, 1), cx, h - 0.05, cz)), 0xd8b98c));
    else roofs.push(tint(block(1.1, 1, 1.1, cx + 2, h, cz - 2), 0xcfc7b4), tint(block(2.4, 2.1, 2.6, cx - 1.8, h, cz + 1.6), 0xdcc094));
  }
  // Badgir: tall slits over a band of diamonds
  const tower: XZ = [-22, 66];
  walls.push(block(3.4, 10, 3.4, tower[0], 0, tower[1]));
  roofs.push(...[5.9, 9.9].map((y) => tint(block(3.8, 0.22, 3.8, tower[0], y, tower[1]), 0xe6cda4)));
  for (let s = 0; s < 4; s++) for (let i = 0; i < 6; i++) {
    dark.push(at(tint(block(0.26, 3.1, 0.05, (i - 2.5) * 0.52, 6.5, 1.7), 0x3b2a1e), tower[0], 0, tower[1], (s * Math.PI) / 2));
    dark.push(at(tint(at(new T.BoxGeometry(0.3, 0.3, 0.05).rotateZ(Math.PI / 4), (i - 2.5) * 0.52, 5.3, 1.7), 0x8a6139), tower[0], 0, tower[1], (s * Math.PI) / 2));
  }
  solid(root, worldUV(merge(walls), 2), m.buff);
  solid(root, merge([...roofs, ...dark]), m.painted);
}
