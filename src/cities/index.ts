import type { City } from "./city";

/** Every city of the game, by the name used in the address: /?city=shiraz. Only the one being played is loaded. */
export const CITIES: Record<string, () => Promise<City>> = {
  shiraz: () => import("./shiraz/valley").then(({ valley }) => valley),
};
/** Cities under construction. They can be opened by name, but nobody flies there and they need not be complete. */
export const DRAFTS: Record<string, () => Promise<City>> = {
  "shiraz-classic": () => import("./shiraz").then(({ shiraz }) => shiraz),
  "shiraz-new": () => import("./shiraz/valley").then(({ valley }) => valley),
};
const FIRST = "shiraz";

/** The city called `name`, or the first one when there is none. */
export function loadCity(name: string | null) {
  if (name && Object.hasOwn(DRAFTS, name)) return DRAFTS[name]();
  if (name && !Object.hasOwn(CITIES, name)) console.warn(`There is no city called ${name}`);
  return CITIES[name && Object.hasOwn(CITIES, name) ? name : FIRST]();
}
