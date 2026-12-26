import type { City } from "../city";
import { BAZAAR, inBazaar } from "./bazaar";
import { conversations } from "./conversations";
import { HOTEL } from "./hotel";
import { blocks, buildNeighborhood, garage, map } from "./neighborhood";
import { guide, people } from "./people";
import { plates } from "./plates";
import { world } from "./street";
import { traffic } from "./traffic";

const spot = ([x, z]: [number, number]) => ({ x, z });

export const shiraz: City = {
  name: "Shiraz",
  persian: "شیراز",
  label: "SHIRAZ / 071",
  spawn: [0, 10],
  bounds: { minX: -63, maxX: 84, minZ: -74.6, maxZ: 122 },
  blocks,
  traffic,
  plates,
  cars: garage,
  map,
  guide,
  people,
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
  ],

  build: buildNeighborhood,
};
