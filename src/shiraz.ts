import type { City } from "./city";
import { people } from "./shirazPeople";
import { BAZAAR, inBazaar } from "./environment/bazaar";
import { blocks, buildNeighborhood, map } from "./environment/neighborhood";

const greeting = "سلام کاکو! به شیراز خوش اومدی! حالا یه سر به بازار وکیل بزن، حاج رحیم منتظرته.";
const translation = "Hey, friend! Welcome to Shiraz! Now go and see Vakil Bazaar, Haj Rahim is expecting you.";

const spot = ([x, z]: [number, number]) => ({ x, z });

export const shiraz: City = {
  label: "SHIRAZ / 071",
  spawn: [0, 10],
  bounds: { minX: -53, maxX: 49, minZ: -74.6, maxZ: 122 },
  blocks,
  car: "Parked 206",
  map,
  guide: { x: 5.4, z: -9.4, shirt: 0x027c84, radius: 2.6, greeting, translation },
  people,
  mission: {
    steps: [{ objective: "Visit Hafezieh", who: "guide" }, { objective: "Meet Haj Rahim in Vakil Bazaar", who: "rahim" }],
    completed: "Welcome to Shiraz",
  },
  places: [
    { name: "Hafezieh", persian: "حافظیه", x: 7.9, z: -14, radius: 19, icon: "🌹" },
    { name: "Vakil Bazaar", persian: "بازار وکیل", ...spot(BAZAAR.crossroads), radius: 30, icon: "🛍️" },
    { name: "Bazaar Gate", persian: "دروازهٔ بازار", ...spot(BAZAAR.gate), radius: 9, icon: "🚪" },
    { name: "Caravanserai", persian: "کاروانسرا", ...spot(inBazaar(0, 56.2)), radius: 12, icon: "⛲" },
    { name: "Shops", persian: "مغازه‌ها", x: 1, z: -40.6, radius: 11, icon: "🛒" },
  ],

  build: buildNeighborhood,
};
