import * as T from "three";
import { at, merge, solid, tint } from "../../environment/kit";
import type { Bump, RoadShape } from "../../vehicles/road";
import { roadWear } from "./clutter";
import { districtKerbs, EAST, isJunction, onSideStreet } from "./district";
import { bend, JUB, mainKerbs, STREET, TURN, world, type XZ } from "./street";

/** Rubber speed humps, as on most streets of an Iranian city: across each side street and both sides of the boulevard. */
export const HUMP = { depth: 0.62, top: 0.065 };
const across = (from: number, to: number, along: number, depth: number, top: number): Bump => {
  const [x, z] = world((from + to) / 2, along);
  return { x, z, width: to - from, depth, top, turn: TURN + Math.atan(bend(along).slope) };
};
export const humps: Bump[] = [
  across(STREET.westKerb + 0.5, STREET.medianWest - 0.1, -29.7, HUMP.depth, HUMP.top),
  across(STREET.medianEast + 0.1, STREET.eastKerb - 0.5, -29.7, HUMP.depth, HUMP.top),
  { x: 13.5, z: -70, width: 5, depth: HUMP.depth, top: HUMP.top, turn: Math.PI / 2 },
  { x: 12, z: -36.5, width: 5, depth: HUMP.depth, top: HUMP.top, turn: Math.PI / 2 },
  ...[-20, -58].map((z) => ({ x: (EAST[0] + EAST[1]) / 2, z, width: 5, depth: HUMP.depth, top: HUMP.top, turn: 0 })),
].map((hump) => ({ ...hump, round: true }));

/** Long kerb stones between two points, as bumps. */
export const kerbLine = ([[ax, az], [bx, bz]]: [XZ, XZ]): Bump => ({ x: (ax + bx) / 2, z: (az + bz) / 2, turn: -Math.atan2(bz - az, bx - ax), width: Math.hypot(bx - ax, bz - az) + 0.02, depth: 0.26, top: 0.13 });

/** The channel beside the far pavement, in short straight pieces that follow the bend. */
const jub: Bump[] = Array.from({ length: Math.ceil((STREET.from - STREET.to) / 5) }, (_, i) => {
  const along = STREET.from - (i + 0.5) * 5, [x, z] = world(JUB.x, along);
  return { x, z, width: 5.1, depth: JUB.width - 0.2, top: -JUB.deep, turn: TURN + Math.atan(bend(along).slope) + Math.PI / 2 };
});

/** The streets around Hafezieh. The rest of the city adds its kerbs. */
export const road: RoadShape = {
  bumps: [
    ...humps, ...jub,
    ...mainKerbs(isJunction).map(({ x, along }): Bump => { const [wx, wz] = world(x, along + 1.2); return { x: wx, z: wz, width: 2.42, depth: 0.26, top: 0.13, turn: TURN + Math.atan(bend(along + 1.2).slope) + Math.PI / 2 }; }),
    ...districtKerbs.map(({ x, z, turn }): Bump => ({ x, z, turn, width: 2.42, depth: 0.26, top: 0.13 })),
    // Sunken manholes, cracks and patches where they are painted on the road
    ...roadWear().filter(({ name }) => name !== "oil").map(({ name, size, across: x, along }): Bump => {
      const [wx, wz] = world(x, along), wide = size * 0.6;
      return { x: wx, z: wz, width: wide, depth: wide, turn: TURN, top: name === "patch" ? 0.016 : -0.024, round: true };
    }),
  ],
  level(x, z) {
    if (onSideStreet(x, z)) return 0.008;
    // Back to street coordinates
    const dx = x, dz = z - 10, along = dx * Math.sin(TURN) + dz * Math.cos(TURN), side = dx * Math.cos(TURN) - dz * Math.sin(TURN) - bend(along).x;
    return side > STREET.westKerb && side < STREET.eastKerb && along < STREET.from && along > STREET.to ? -0.02 : 0;
  },
};

/** The humps as cars feel them: arched strips of black and yellow rubber. */
export function buildHumps(parent: T.Object3D, painted: T.Material) {
  const pieces = humps.flatMap(({ x, z, width, depth, top, turn }) => {
    const n = Math.round(width / 0.5), part = width / n;
    return Array.from({ length: n }, (_, i) => {
      const arch = new T.PlaneGeometry(part - 0.012, depth, 1, 8).rotateX(-Math.PI / 2), points = arch.getAttribute("position");
      for (let k = 0; k < points.count; k++) points.setY(k, Math.max(0.004, Math.cos((points.getZ(k) / depth) * Math.PI) * top));
      arch.computeVertexNormals();
      return at(tint(arch.translate((i + 0.5) * part - width / 2, 0, 0), i % 2 ? 0xe9b21c : 0x26272b), x, road.level(x, z), z, turn);
    });
  });
  solid(parent, merge(pieces), painted);
}
