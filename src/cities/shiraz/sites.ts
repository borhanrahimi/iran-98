import { AFIF } from "./afifabad";
import { ARG } from "./arg";
import { inBazaar } from "./bazaar";
import { carry, land, offSite, placed, rounds, SITES, type Site } from "./geography";
import { ROUND } from "./plan";
import { society } from "./society";
import { TURN, type XZ } from "./street";
import { VAKIL } from "./vakil";

// The places built by hand are drawn in the coordinates of the older city. This says which site a point there moves with, and where it goes.

const gaz = rounds.find(({ name }) => name === "Falakeh Gaz")!;
export const FLAME: Site = { name: "Falakeh Gaz", from: [ROUND.x, ROUND.z], x: gaz.x, z: gaz.z, width: 2 * gaz.r, depth: 2 * gaz.r, turn: 0, level: land.height(gaz.x, gaz.z) };
export const near = ({ from, width, depth }: Site, [x, z]: XZ, room = 0) => Math.abs(x - from[0]) < width / 2 + room && Math.abs(z - from[1]) < depth / 2 + room;
/** Whether a point of today's city lies in the bazaar, which stands at an angle right behind the streets that stay. */
const inside = ([x, z]: XZ) => { const [bx, bz] = inBazaar(0, 0), dx = x - bx, dz = z - bz, along = dx * Math.sin(TURN) + dz * Math.cos(TURN), side = dx * Math.cos(TURN) - dz * Math.sin(TURN); return along > -3.6 && along < 72 && Math.abs(side) < 16; };
if (Math.hypot(ARG.from[0] - SITES.arg.from[0], ARG.from[1] - SITES.arg.from[1]) > 0.1 || Math.abs(ARG.face - SITES.arg.face!) > 0.001) throw Error(`The site of the Arg should start from ${ARG.from} and face ${ARG.face}`);
/** The square before the Arg, at the far end of the old street. */
const square = (at: XZ) => { const { from, face = 0 } = SITES.arg, dx = at[0] - from[0], dz = at[1] - from[1]; return Math.abs(dx * Math.cos(face) - dz * Math.sin(face)) < 17 && Math.abs(dx * Math.sin(face) + dz * Math.cos(face)) < 21; };
/** The site that a point of today's city moves with. */
export const homeOf = (at: XZ): Site | undefined => inside(at) ? SITES.bazaar : square(at) ? SITES.arg : near(SITES.hotel, at) ? SITES.hotel : [SITES.core, FLAME, SITES.quran, SITES.eram, SITES.park, SITES.shrine, SITES.mosque, SITES.saadi, SITES.mall, SITES.culture, SITES.airport].find((site) => near(site, at, 6));
export const move = (at: XZ): XZ | undefined => { const site = homeOf(at); return site && carry(site).point(at); };

/** The paths by hand on the ground of each site, in the coordinates of today's city, cut where they leave it. */
export const paths: XZ[][] = [AFIF.walk.map(carry(SITES.afifabad).point), VAKIL.walk.map(carry(SITES.vakil).point), ...society.ways.flatMap((chain) => {
  const pieces: XZ[][] = [];
  let last: Site | undefined;
  for (let i = 1; i < chain.length; i++) {
    const [ax, az] = chain[i - 1], [bx, bz] = chain[i], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.5);
    for (let k = i > 1 ? 1 : 0; k <= n; k++) {
      const at: XZ = [ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n], site = homeOf(at), to = site && carry(site).point(at), base = site && placed.find(({ name }) => name === site.name);
      const here = to && (!base || offSite(base, ...to) < 1.4) ? site : undefined;
      if (here && here !== last) pieces.push([]);
      if (here) pieces[pieces.length - 1].push(to!);
      last = here;
    }
  }
  return pieces.filter((piece) => piece.length > 1);
})];
