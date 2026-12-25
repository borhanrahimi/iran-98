import type { City } from "./city";
import { blocks, buildNeighborhood, map } from "./environment/neighborhood";

const greeting = "سلام کاکو! به شیراز خوش اومدی!";
const translation = "Hey, friend! Welcome to Shiraz!";

export const shiraz: City = {
  label: "SHIRAZ / 071",
  spawn: [0, 10],
  bounds: { minX: -53, maxX: 28.6, minZ: -74.6, maxZ: 26 },
  blocks,
  car: "Parked 206",
  map,
  guide: { x: 5.4, z: -9.4, shirt: 0x027c84, radius: 2.6, greeting, translation },
  mission: { objective: "Visit Hafezieh", completed: "Welcome to Shiraz" },

  build: buildNeighborhood,
};
