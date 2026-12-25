import type { City } from "./city";
import { BAZAAR, inBazaar } from "./environment/bazaar";
import { alongAt, TURN, world, type XZ } from "./environment/street";

/** Pavement of the main street, `across` meters from its axis, at world z. */
const pavement = (across: number, z: number) => world(across, alongAt(across, z));
const along = (across: number, from: number, to: number): XZ[] => Array.from({ length: 11 }, (_, i) => pavement(across, from + ((to - from) * i) / 10));

const clerk = { shirt: 0xa9c3da, trousers: 0x4b4f5c, shoes: 0x33282a, longSleeves: true };
const mina = { shirt: 0x4f7f7c, trousers: 0x39424f, hair: 0xe6d3b8, longSleeves: true };
const student = { shirt: 0xd9a441, trousers: 0x3f4a5c };

/** Visitors and neighbours around Hafezieh. Routes keep clear of the straight walk through the gate. */
export const people: City["people"] = [
  {
    model: "shiraz-lady", look: { shirt: 0x2b2c35, trousers: 0x24242b, shoes: 0x26242a, hair: 0x212229, longSleeves: true }, scale: 0.94,
    at: [1.6, 2.9], turn: Math.PI - 0.25,
    greeting: "سلام! این باغ دم غروب یه حال دیگه‌ای داره.", translation: "Hello! This garden feels different around sunset.",
  },
  {
    model: "shiraz-elder", look: { shirt: 0xeadfc6, trousers: 0x5c4330, shoes: 0x2b1d16, hair: 0x9a9a98, moustache: true },
    at: [3.65, 2.9], turn: Math.PI - 0.18, habit: "clasp",
    greeting: "سلام جوون! فال حافظ گرفتی؟", translation: "Hello, young one! Have you asked Hafez for your fortune yet?",
  },
  // Two friends chatting beside the pool
  {
    model: "shiraz-reza", look: { shirt: 0x8f3d38, trousers: 0x55698a, moustache: true }, at: [1.75, -5.5], turn: 2.3, habit: "chat",
    greeting: "سلام کاکو! چه ماشین قشنگی اون‌جا پارکه!", translation: "Hey, friend! That's a nice car parked over there!",
  },
  {
    model: "shiraz-nika", look: { shirt: 0xb5626b, trousers: 0x4a5f80, hair: 0x4b3b55, longSleeves: true }, scale: 0.95, at: [2.45, -6.2], turn: 2.3 - Math.PI, habit: "chat",
    greeting: "سلام! بهار که می‌شه، بوی بهارنارنج همه‌جا رو می‌گیره.", translation: "Hi! When spring comes, the scent of orange blossom is everywhere.",
  },
  // Out for a walk
  {
    model: "shiraz-mina", look: mina, scale: 0.95, at: pavement(-0.45, -4), turn: 0, route: along(-0.45, -4, -30), speed: 1.3,
    greeting: "سلام! ببخشید، یه کم عجله دارم.", translation: "Hi! Sorry, I'm in a bit of a hurry.",
  },
  {
    model: "shiraz-student", look: student, at: pavement(-15.9, -22), turn: 0, route: along(-15.9, -22, 4), speed: 1.45, habit: "phone",
    greeting: "سلام! کلاسم دیر شد، ولی هوا عالیه.", translation: "Hi! I'm late for class, but the weather is lovely.",
  },
  {
    model: "shiraz-clerk", look: clerk, at: [8.4, 2.6], turn: 0, route: [[8.4, 2.6], [8.7, -2.5], [8.6, -7], [8.7, -2.5]], speed: 1.1, habit: "phone",
    greeting: "سلام، خسته نباشی! بستنی این خیابون حرف نداره.", translation: "Hello, hope your day is going well! The ice cream on this street is unbeatable.",
  },
  {
    model: "shiraz-clerk", look: clerk, at: [19.2, -65.9], turn: 0, loop: true, speed: 1.35,
    route: [[19.2, -65.9], [19.2, -40.9], pavement(0.35, -40.9), pavement(0.35, -50), pavement(0.35, -58), pavement(0.35, -65.9)],
    greeting: "سلام! نون سنگک داغ همین الان دراومد.", translation: "Hello! Hot sangak bread just came out of the oven.",
  },
  {
    model: "shiraz-mina", look: mina, scale: 0.94, at: [19.2, 10], turn: 0, route: [[19.2, 10], [19.2, -12], [19.2, -31]], speed: 1.2,
    greeting: "سلام! از این طرف به حافظیه می‌رسی.", translation: "Hi! This way takes you to Hafezieh.",
  },
  // Vakil Bazaar
  {
    id: "rahim", model: "shiraz-merchant", look: { shirt: 0xe9e2d3, vest: 0x6b3f2a, trousers: 0x3f3a3a, shoes: 0x2b1d16, hair: 0x8d8986, longSleeves: true, moustache: true },
    at: inBazaar(BAZAAR.merchant.x, BAZAAR.merchant.z), turn: TURN + Math.PI + 0.4,
    greeting: "به به! خوش اومدی به بازار وکیل. بفرما یه چایی، بعد فرش‌ها رو نشونت می‌دم.", translation: "Welcome to Vakil Bazaar! Have a tea first, then I'll show you the carpets.",
  },
  {
    model: "shiraz-nika", look: { shirt: 0xb5626b, trousers: 0x4a5f80, hair: 0x4b3b55, longSleeves: true }, scale: 0.94, at: inBazaar(-1.35, 9.8), turn: TURN - Math.PI / 2,
    greeting: "سلام! این زعفرون بوی بهشت می‌ده.", translation: "Hi! This saffron smells like heaven.",
  },
  {
    model: "shiraz-elder", look: { shirt: 0xeadfc6, trousers: 0x5c4330, shoes: 0x2b1d16, hair: 0x9a9a98, moustache: true }, at: inBazaar(1.35, 17.6), turn: TURN + Math.PI / 2, habit: "clasp",
    greeting: "سلام. این بازار رو کریم‌خان زند ساخته.", translation: "Hello. Karim Khan Zand built this bazaar.",
  },
  {
    model: "shiraz-reza", look: { shirt: 0x8f3d38, trousers: 0x55698a, moustache: true }, at: inBazaar(-0.55, 3), turn: 0, route: [inBazaar(-0.55, 3), inBazaar(-0.55, 12), inBazaar(-0.55, 22.5)], speed: 1.05,
    greeting: "سلام کاکو! قیمت‌ها رو چونه بزن.", translation: "Hey, friend! Always haggle over the price.",
  },
  {
    model: "shiraz-lady", look: { shirt: 0x2b2c35, trousers: 0x24242b, shoes: 0x26242a, hair: 0x212229, longSleeves: true }, scale: 0.94, at: inBazaar(0.6, 46), turn: 0,
    route: [inBazaar(0.6, 46), inBazaar(0.6, 37), inBazaar(2.6, 32), inBazaar(2.6, 27.4), inBazaar(0.7, 23), inBazaar(0.7, 5)], speed: 1.15,
    greeting: "سلام! پارچه‌های این‌جا حرف نداره.", translation: "Hello! You won't find better fabric than here.",
  },
  {
    model: "shiraz-student", look: student, at: inBazaar(-3.9, 55.4), turn: TURN + 0.9, habit: "chat",
    greeting: "سلام! بیا بشین، این‌جا خنکه.", translation: "Hi! Come and sit down, it's cool in here.",
  },
  {
    model: "shiraz-mina", look: mina, scale: 0.95, at: inBazaar(-3.2, 56.3), turn: TURN + 0.9 + Math.PI, habit: "chat",
    greeting: "سلام! چایی با مسقطی می‌چسبه.", translation: "Hi! Tea goes so well with masghati.",
  },
];
