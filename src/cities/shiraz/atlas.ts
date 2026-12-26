import type { XZ } from "./street";

// Where things really are. Latitudes and longitudes are those of OpenStreetMap (© OpenStreetMap contributors, ODbL), read on
// 2026-12-25; `osm` names the element each came from. Everything that needs a real place asks here, by a stable id.

/** One metre in the game stands for this many in the city, in every direction. */
export const SCALE = 7;
/** The tomb of Hafez is the origin of the map projection. */
export const ORIGIN = { lat: 29.62577, lon: 52.5585 };
/** Where the tomb stands in the game: the pavilion of the garden. */
const HOME: XZ = [7.9, -16];

// Transverse Mercator on the WGS84 ellipsoid with its central meridian through the origin, so north is -z without any
// convergence. Terms beyond the third order are below 0.1 m within 25 km.
const A = 6378137, E2 = 0.00669437999014, RAD = Math.PI / 180;
const arc = (phi: number) => A * ((1 - E2 / 4 - (3 * E2 ** 2) / 64) * phi - ((3 * E2) / 8 + (3 * E2 ** 2) / 32) * Math.sin(2 * phi) + ((15 * E2 ** 2) / 256) * Math.sin(4 * phi));
/** Metres east and north of the origin, in the real city. */
export function metres(lat: number, lon: number): [east: number, north: number] {
  const phi = lat * RAD, cos = Math.cos(phi), t = Math.tan(phi) ** 2, n = A / Math.sqrt(1 - E2 * Math.sin(phi) ** 2), c = (E2 / (1 - E2)) * cos ** 2, a = (lon - ORIGIN.lon) * RAD * cos;
  return [n * (a + ((1 - t + c) * a ** 3) / 6), arc(phi) - arc(ORIGIN.lat * RAD) + n * Math.tan(phi) * (a ** 2 / 2)];
}
/** The place in the game that stands for a latitude and longitude. */
export function project(lat: number, lon: number): XZ {
  const [east, north] = metres(lat, lon);
  return [HOME[0] + east / SCALE, HOME[1] - north / SCALE];
}

export interface Fix { name: string; persian: string; lat: number; lon: number; osm: string }
const fix = (name: string, persian: string, lat: number, lon: number, osm: string): Fix => ({ name, persian, lat, lon, osm });
export const LANDMARKS = {
  hafezieh: fix("Hafezieh", "حافظیه", 29.62577, 52.5585, "way/380807930"),
  hotel: fix("Chamran Grand Hotel", "هتل بزرگ چمران", 29.65125, 52.49612, "way/695712449"),
  quran: fix("Quran Gate", "دروازه قرآن", 29.63558, 52.56193, "way/380807931"),
  eram: fix("Eram Garden", "باغ ارم", 29.6357, 52.52574, "way/68611018"),
  bazaar: fix("Vakil Bazaar", "بازار وکیل", 29.61435, 52.54669, "way/467776449"),
  vakilMosque: fix("Vakil Mosque", "مسجد وکیل", 29.61426, 52.54537, "relation/1082540"),
  arg: fix("Arg of Karim Khan", "ارگ کریم‌خان", 29.61761, 52.54471, "relation/1082541"),
  mosque: fix("Nasir al-Mulk Mosque", "مسجد نصیرالملک", 29.60851, 52.5485, "relation/2982490"),
  saadi: fix("Tomb of Saadi", "آرامگاه سعدی", 29.62255, 52.5831, "way/380807936"),
  delgosha: fix("Delgosha Garden", "باغ دلگشا", 29.61939, 52.57487, "way/28367275"),
  afifabad: fix("Afif Abad Garden", "باغ عفیف‌آباد", 29.62216, 52.4985, "way/80736021"),
  park: fix("Azadi Park", "پارک آزادی", 29.62947, 52.53952, "way/68611029"),
  shrine: fix("Shah Cheragh", "شاهچراغ", 29.60967, 52.5432, "way/741730189"),
  airport: fix("Shahid Dastghaib Airport", "فرودگاه شهید دستغیب", 29.546, 52.5887, "way/27908851"),
  haftTanan: fix("Haft Tanan", "هفت‌تنان", 29.62889, 52.56235, "way/1265505783"),
  gaz: fix("Falakeh Gaz", "فلکه گاز", 29.6322, 52.5385, "node/5894313563"),
  mall: fix("Persian Gulf Complex", "مجتمع خلیج فارس", 29.75646, 52.43407, "way/668218015"),
} satisfies Record<string, Fix>;
export type LandmarkId = keyof typeof LANDMARKS;

/** Neighbourhoods. OpenStreetMap marks most of them by a point, so their middles are real but their borders are not known. */
export const DISTRICTS = {
  goldasht: fix("Goldasht Maali Abad", "گلدشت معالی‌آباد", 29.6859, 52.4626, "node/6803077798"),
  maaliabad: fix("Maali Abad", "معالی‌آباد", 29.6813, 52.4715, "node/6803038368"),
  farhangshahr: fix("Farhang Shahr", "فرهنگ‌شهر", 29.6697, 52.4529, "node/6803055944"),
  ghasrodasht: fix("Ghasrodasht", "قصرالدشت", 29.648, 52.4953, "node/6796240638"),
  afifabad: fix("Afif Abad", "عفیف‌آباد", 29.627, 52.5055, "node/5887051534"),
  zargari: fix("Zargari", "زرگری", 29.6341, 52.4999, "node/5892423347"),
  mollasadra: fix("Molla Sadra", "ملاصدرا", 29.6297, 52.5166, "node/5892082409"),
  eram: fix("Eram", "ارم", 29.6336, 52.5298, "node/6796222952"),
  zand: fix("Zand", "زند", 29.617, 52.5326, "node/6800724405"),
  saadi: fix("Saadi", "سعدی", 29.6287, 52.5853, "node/6801344640"),
  hafezieh: fix("Hafezieh", "حافظیه", 29.62777, 52.5587, "node/7457592363"),
  haftTanan: fix("Haft Tanan", "هفت‌تنان", 29.62443, 52.56546, "node/6801320743"),
  delgosha: fix("Delgosha", "دلگشا", 29.6173, 52.574, "node/5650154050"),
  derak: fix("Derak", "دراک", 29.68959, 52.43503, "relation/10055313"),
  golestan: fix("Shahrak Golestan", "شهرک گلستان", 29.7559, 52.4208, "node/6806910826"),
  tachara: fix("Tachara", "تاچارا", 29.6913, 52.4652, "node/6803058758"),
  pasdaran: fix("Pasdaran", "پاسداران", 29.6261, 52.4827, "node/6796218199"),
} satisfies Record<string, Fix>;
