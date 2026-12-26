import type { City } from "../city";
import { AIRPORT } from "./airport";
import { BAZAAR, inBazaar } from "./bazaar";
import { conversations } from "./conversations";
import { ERAM } from "./eram";
import { HOTEL } from "./hotel";
import { MOSQUE } from "./mosque";
import { PARK } from "./park";
import { QURAN } from "./quran";
import { TOMB } from "./saadi";
import { SHRINE } from "./shrine";
import { society } from "./society";
import { blocks, buildAround, map } from "./around";
import { buildNeighborhood, garage } from "./neighborhood";
import { guide, people } from "./people";
import { plates } from "./plates";
import { kerbLine, road } from "./road";
import { kerbs, quarters, ROUND } from "./plan";
import { world } from "./street";
import { CULTURE_HEART, MALL_DOOR } from "./west";
import { traffic } from "./traffic";

const spot = ([x, z]: [number, number]) => ({ x, z });

export const shiraz: City = {
  name: "Shiraz",
  persian: "شیراز",
  label: "SHIRAZ / 071",
  spawn: [0, 10],
  bounds: { minX: -1116, maxX: 556, minZ: -400, maxZ: 585 },
  blocks,
  road: { ...road, bumps: [...road.bumps, ...kerbs.map(kerbLine)] },
  traffic,
  plates,
  cars: garage,
  airport: { desk: AIRPORT.desk, arrival: AIRPORT.arrival },
  map,
  guide,
  people,
  society,
  conversations,
  mission: {
    steps: [{ objective: "Visit Hafezieh", who: "guide" }, { objective: "Meet Haj Rahim in Vakil Bazaar", who: "rahim" }],
    completed: "Welcome to Shiraz",
  },
  places: [
    { name: "Hafezieh", persian: "حافظیه", x: 7.9, z: -14, radius: 19, icon: "hafezieh" },
    { name: "Vakil Bazaar", persian: "بازار وکیل", ...spot(BAZAAR.crossroads), radius: 30, icon: "bazaar", indoors: true },
    { name: "Bazaar Gate", persian: "دروازهٔ بازار", ...spot(BAZAAR.gate), radius: 9, icon: "gate" },
    { name: "Caravanserai", persian: "کاروانسرا", ...spot(inBazaar(0, 56.2)), radius: 12, icon: "fountain" },
    { name: "Arg of Karim Khan", persian: "ارگ کریم‌خان", ...spot(world(-3.6, -89)), radius: 14, icon: "arg" },
    { name: "Shops", persian: "مغازه‌ها", x: 1, z: -40.6, radius: 11, icon: "shops" },
    { name: "Chamran Grand Hotel", persian: "هتل بزرگ چمران", ...spot(HOTEL.door), radius: 14, icon: "hotel" },
    { name: "Nasir al-Mulk Mosque", persian: "مسجد نصیرالملک", ...spot(MOSQUE.door), radius: 13, icon: "mosque" },
    { name: "Eram Garden", persian: "باغ ارم", ...spot(ERAM.heart), radius: 26, icon: "eram" },
    { name: "Quran Gate", persian: "دروازه قرآن", ...spot(QURAN.foot), radius: 11, icon: "quran" },
    { name: "Tomb of Saadi", persian: "آرامگاه سعدی", ...spot(TOMB.heart), radius: 30, icon: "saadi" },
    { name: "Shah Cheragh", persian: "شاهچراغ", ...spot(SHRINE.court), radius: 34, icon: "shrine" },
    { name: "Azadi Park", persian: "پارک آزادی", ...spot(PARK.foot), radius: 44, icon: "wheel" },
    { name: "Shahid Dastghaib Airport", persian: "فرودگاه شهید دستغیب", ...spot(AIRPORT.door), radius: 24, icon: "airport" },
    { name: "Falakeh Gaz", persian: "فلکه گاز", x: ROUND.x, z: ROUND.z, radius: 30, icon: "fountain" },
    { name: "Persian Gulf Complex", persian: "مجتمع خلیج فارس", ...spot(MALL_DOOR), radius: 22, icon: "shops" },
    { name: "Farhangshahr Park", persian: "پارک فرهنگ‌شهر", ...spot(CULTURE_HEART), radius: 26, icon: "eram" },
  ],
  quarters,

  build: (scene, assets) => buildNeighborhood(scene, assets, buildAround),
};
