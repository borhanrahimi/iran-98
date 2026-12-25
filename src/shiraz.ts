import type { City } from "./city";
import { buildHafezieh } from "./environment/hafezieh";

const greeting = "سلام کاکو! به شیراز خوش اومدی!";
const translation = "Hey, friend! Welcome to Shiraz!";

export const shiraz: City = {
  label: "SHIRAZ / 071",
  spawn: [0, 10],
  bounds: { minX: -2, maxX: 2, minZ: -5, maxZ: 12 },
  guide: { x: 0, z: -6, shirt: 0x027c84, radius: 2.6, greeting, translation },
  mission: { objective: "◆ Meet the guide at Hafezieh", completed: "✓ Welcome to Shiraz" },

  build(scene, { clock }) {
    buildHafezieh(scene, clock);
  },
};
