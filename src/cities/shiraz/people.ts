import type { City } from "../city";
import { AIRPORT } from "./airport";
import { BAZAAR, inBazaar } from "./bazaar";
import { BENCH_TOP, BENCHES, CART, onBench } from "./clutter";
import { ERAM } from "./eram";
import { HOTEL } from "./hotel";
import { MOSQUE } from "./mosque";
import { alongAt, TURN, world, type XZ } from "./street";

/** Pavement of the main street, `across` meters from its axis, at world z. */
const pavement = (across: number, z: number) => world(across, alongAt(across, z));
const along = (across: number, from: number, to: number): XZ[] => Array.from({ length: 11 }, (_, i) => pavement(across, from + ((to - from) * i) / 10));

const clerk = { shirt: 0xa9c3da, trousers: 0x4b4f5c, shoes: 0x33282a, longSleeves: true };
const mina = { shirt: 0x4f7f7c, trousers: 0x39424f, hair: 0xe6d3b8, longSleeves: true };
const student = { shirt: 0xd9a441, trousers: 0x3f4a5c };
const merchant = { shirt: 0xe9e2d3, vest: 0x6b3f2a, trousers: 0x3f3a3a, shoes: 0x2b1d16, hair: 0x8d8986, longSleeves: true, moustache: true };
const baba = { shirt: 0x55808f, trousers: 0x5a5148, shoes: 0x3a2a20, moustache: true };
const suit = { shirt: 0xf1eee6, vest: 0x3b4458, trousers: 0x363e50, hair: 0x77716d, longSleeves: true };
const hoodie = { shirt: 0x3f7d5a, trousers: 0x34373f, longSleeves: true };
const reza = { shirt: 0x8f3d38, trousers: 0x55698a, moustache: true };
const nika = { shirt: 0xb5626b, trousers: 0x4a5f80, hair: 0x4b3b55, longSleeves: true };
const lady = { shirt: 0x2b2c35, trousers: 0x24242b, shoes: 0x26242a, hair: 0x212229, longSleeves: true };
const granny = { shirt: 0x6b5a78, trousers: 0x38343c, hair: 0xc9b28f, longSleeves: true };
/** A spot in front of the shops on the west side of the main street, and the turn that faces `to`. */
const front = (z: number, across = -16.3) => pavement(across, z);
const facing = (from: XZ, to: XZ) => Math.atan2(to[0] - from[0], to[1] - from[1]);
/** Two people standing opposite each other. */
const pair = (a: XZ, b: XZ) => [{ at: a, turn: facing(a, b) }, { at: b, turn: facing(b, a) }];
const [grocer, shopper] = pair(front(-9.6), front(-8.6));
const [neighbour, friend] = pair(front(-17.4), front(-16.5));
const [eater, mate] = pair(front(-24.4), front(-23.5));
const [baker, early] = pair([2.5, -41.25], [1.5, -41.25]);
const fans = [front(1.2), front(0.2), front(0.75, -15.75)], ring: XZ = [(fans[0][0] + fans[1][0] + fans[2][0]) / 3, (fans[0][1] + fans[1][1] + fans[2][1]) / 3];

/** Whoever stands at Hafezieh and starts the visit. */
export const guide: City["guide"] = {
  model: "shiraz/guide", look: { shirt: 0x027c84, vest: 0x3a2c26, trousers: 0x3b3a3d, shoes: 0x2b1d16, hair: 0x2a2523, longSleeves: true, moustache: true },
  x: 5.4, z: -9.4, turn: Math.atan2(-5.4, 6), radius: 2.6,
  greeting: "سلام کاکو! به شیراز خوش اومدی! حالا یه سر به بازار وکیل بزن، حاج رحیم منتظرته.",
  translation: "Hey, friend! Welcome to Shiraz! Now go and see Vakil Bazaar, Haj Rahim is expecting you.",
};

/** Visitors and neighbours around Hafezieh. Routes keep clear of the straight walk through the gate. */
export const people: City["people"] = [
  {
    model: "shiraz/lady", loose: "coat", look: { shirt: 0x2b2c35, trousers: 0x24242b, shoes: 0x26242a, hair: 0x212229, longSleeves: true }, scale: 0.94,
    at: [1.6, 2.9], turn: Math.PI - 0.25, hours: [[8, 22]],
    greeting: "سلام! این باغ دم غروب یه حال دیگه‌ای داره.", translation: "Hello! This garden feels different around sunset.",
  },
  {
    model: "shiraz/elder", look: { shirt: 0xeadfc6, trousers: 0x5c4330, shoes: 0x2b1d16, hair: 0x9a9a98, moustache: true },
    at: [3.65, 2.9], turn: Math.PI - 0.18, habit: "clasp", hours: [[7, 21]],
    greeting: "سلام جوون! فال حافظ گرفتی؟", translation: "Hello, young one! Have you asked Hafez for your fortune yet?",
  },
  // Two friends chatting on the quiet side of the pool, clear of the way to the guide
  {
    model: "shiraz/reza", look: { shirt: 0x8f3d38, trousers: 0x55698a, moustache: true }, at: [10.2, -4.2], turn: 2.3, habit: "chat", talk: { about: "garden", part: 0 }, hours: [[9, 22.5]],
    greeting: "سلام کاکو! چه ماشین قشنگی اون‌جا پارکه!", translation: "Hey, friend! That's a nice car parked over there!",
  },
  {
    model: "shiraz/nika", loose: "coat", look: { shirt: 0xb5626b, trousers: 0x4a5f80, hair: 0x4b3b55, longSleeves: true }, scale: 0.95, at: [10.9, -4.9], turn: 2.3 - Math.PI, habit: "chat", talk: { about: "garden", part: 1 }, hours: [[9, 22.5]],
    greeting: "سلام! بهار که می‌شه، بوی بهارنارنج همه‌جا رو می‌گیره.", translation: "Hi! When spring comes, the scent of orange blossom is everywhere.",
  },
  // Out for a walk
  {
    model: "shiraz/mina", loose: "coat", look: mina, scale: 0.95, at: pavement(-0.45, -4), turn: 0, route: along(-0.45, -4, -30), speed: 1.3,
    greeting: "سلام! ببخشید، یه کم عجله دارم.", translation: "Hi! Sorry, I'm in a bit of a hurry.",
  },
  {
    model: "shiraz/student", loose: "hair", look: student, at: pavement(-15.5, -22), turn: 0, route: along(-15.5, -22, 4), speed: 1.45, habit: "phone", hours: [[6.5, 19]],
    greeting: "سلام! کلاسم دیر شد، ولی هوا عالیه.", translation: "Hi! I'm late for class, but the weather is lovely.",
  },
  {
    model: "shiraz/clerk", look: clerk, at: [8.4, 2.6], turn: 0, route: [[8.4, 2.6], [8.7, -2.5], [8.6, -7], [8.7, -2.5]], speed: 1.1, habit: "phone",
    greeting: "سلام، خسته نباشی! بستنی این خیابون حرف نداره.", translation: "Hello, hope your day is going well! The ice cream on this street is unbeatable.",
  },
  {
    model: "shiraz/omid", look: clerk, at: [19.2, -65.9], turn: 0, loop: true, speed: 1.35,
    route: [[19.2, -65.9], [19.2, -40.76], pavement(0.35, -40.76), pavement(0.35, -50), pavement(0.35, -58), pavement(0.35, -65.9)],
    greeting: "سلام! نون سنگک داغ همین الان دراومد.", translation: "Hello! Hot sangak bread just came out of the oven.",
  },
  {
    model: "shiraz/leila", loose: "coat", look: mina, scale: 0.94, at: [19.2, 10], turn: 0, route: [[19.2, 10], [19.2, -12], [19.2, -32.6], [19.2, -40.7], [19.2, -52]], speed: 1.2, hours: [[7, 22]],
    greeting: "سلام! از این طرف به حافظیه می‌رسی.", translation: "Hi! This way takes you to Hafezieh.",
  },
  {
    model: "shiraz/baba", look: { shirt: 0x55808f, trousers: 0x5a5148, shoes: 0x3a2a20, moustache: true }, bag: 0xf0ead8, at: pavement(-15.9, 4), turn: 0, route: [pavement(-15.9, 4), pavement(-15.9, 13.2), [-0.6, 13.2], [3.2, 13.1]], speed: 1.1,
    greeting: "سلام داداش! خرید خونه‌ست دیگه، تموم نمی‌شه.", translation: "Hello, brother! The household shopping never ends.",
  },
  {
    model: "shiraz/chador", loose: "coat", look: { shirt: 0x1c1b22, trousers: 0x1c1b22, hair: 0x1c1b22, longSleeves: true }, scale: 0.93, cloak: true, at: [18.6, -32.65], turn: 0, route: [[18.6, -32.65], [4, -32.65], [-12, -32.65]], speed: 1.05, hours: [[7, 20.5]],
    greeting: "سلام مادر، خیر ببینی.", translation: "Hello, dear. Bless you.",
  },
  // At the shop fronts
  {
    model: "shiraz/sara", loose: "coat", look: { shirt: 0xc69a62, trousers: 0x2e3442, hair: 0xb03a3f, longSleeves: true }, scale: 0.96, bag: 0x3f8f7a, at: [-11.6, -41.27], turn: 1.35, habit: "buy", talk: { about: "fruit", part: 0 }, hours: [[8, 22]],
    greeting: "سلام! انارهاش خیلی خوشمزه‌ست، امتحان کن.", translation: "Hi! His pomegranates are delicious, try one.",
  },
  {
    model: "shiraz/girl", loose: "coat", look: { shirt: 0x3f5a86, trousers: 0x2f3c58, hair: 0xe8e6e2, longSleeves: true }, scale: 0.72, head: 1.22, at: [-4.3, -41.27], turn: Math.PI, habit: "shop", hours: [[9, 20.5]],
    greeting: "سلام! به نظرت توپ آبیه قشنگ‌تره یا قرمزه؟", translation: "Hi! Which ball is nicer, the blue one or the red one?",
  },
  {
    model: "shiraz/suit", look: { shirt: 0xf1eee6, vest: 0x3b4458, trousers: 0x363e50, hair: 0x77716d, longSleeves: true }, at: [5.1, -41.27], turn: Math.PI - 0.15, habit: "clasp", hours: [[9, 20]],
    greeting: "سلام. دنبال یه چاپ قدیمی از دیوان حافظ می‌گردم.", translation: "Hello. I'm looking for an old edition of Hafez's poems.",
  },
  // On the benches
  {
    model: "shiraz/granny", loose: "coat", look: { shirt: 0x6b5a78, trousers: 0x38343c, hair: 0xc9b28f, longSleeves: true }, scale: 0.92, seat: BENCH_TOP, at: onBench(0, 0.36), turn: BENCHES[0].turn, habit: "chat", talk: { about: "bench", part: 1 }, hours: [[9, 20.5]],
    greeting: "سلام عزیزم! با نوه‌ام اومدیم یه هوایی بخوریم.", translation: "Hello, my dear! My grandson and I came out for some fresh air.",
  },
  {
    model: "shiraz/kid", loose: "hair", look: { shirt: 0xd8432f, trousers: 0x41618c }, scale: 0.68, head: 1.25, seat: BENCH_TOP, at: onBench(0, -0.38), turn: BENCHES[0].turn, habit: "chat", talk: { about: "bench", part: 0 }, hours: [[9, 20.5]],
    greeting: "سلام! مامان‌بزرگ قول داده برام بستنی بخره!", translation: "Hi! Grandma promised to buy me an ice cream!",
  },
  {
    model: "shiraz/hoodie", loose: "hair", look: { shirt: 0x3f7d5a, trousers: 0x34373f, longSleeves: true }, seat: BENCH_TOP, at: onBench(2, -0.3), turn: BENCHES[2].turn, habit: "phone",
    greeting: "سلام! منتظر رفیقمم، باز دیر کرده.", translation: "Hi! I'm waiting for my friend. Late again.",
  },
  // Buying and selling, and eating
  {
    model: "shiraz/fruiterer", look: baba, at: [-10.45, -41.2], turn: -1.65, habit: "sell", talk: { about: "fruit", part: 1 }, hours: [[8, 22]],
    greeting: "بفرما، انار ساوه، نارنج شیراز!", translation: "Come and see: pomegranates from Saveh, oranges from Shiraz!",
  },
  {
    model: "shiraz/icecream", look: merchant, at: [CART.x, CART.z + 0.78], turn: Math.PI, habit: "sell", talk: { about: "faloodeh", part: 0 }, hours: [[10, 23.5]],
    greeting: "فالوده، بستنی! تا آب نشده بدو بیا.", translation: "Faloodeh, ice cream! Hurry before it melts.",
  },
  {
    model: "shiraz/siavash", look: reza, at: [CART.x - 0.55, CART.z - 0.95], turn: 0.3, habit: "eat", food: "ice", talk: { about: "faloodeh", part: 1 }, hours: [[11, 23]],
    greeting: "سلام! فالوده‌ی شیراز یه چیز دیگه‌ست.", translation: "Hi! There's nothing like the faloodeh of Shiraz.",
  },
  {
    model: "shiraz/bahar", loose: "coat", look: { shirt: 0x3f5a86, trousers: 0x2f3c58, hair: 0xe8e6e2, longSleeves: true }, scale: 0.72, head: 1.22, at: [CART.x + 0.5, CART.z - 0.92], turn: -0.35, habit: "eat", food: "ice", hours: [[11, 21]],
    greeting: "سلام! من زعفرونیش رو دوست دارم.", translation: "Hi! I like the saffron one best.",
  },
  {
    model: "shiraz/mehdi", look: clerk, seat: BENCH_TOP, at: onBench(1, 0.36), turn: BENCHES[1].turn, habit: "eat", talk: { about: "lunch", part: 0 }, hours: [[12, 16], [19, 22.5]],
    greeting: "سلام، بفرما! یه لقمه با ما بخور.", translation: "Hello! Come on, have a bite with us.",
  },
  {
    model: "shiraz/kaveh", look: hoodie, seat: BENCH_TOP, at: onBench(1, -0.36), turn: BENCHES[1].turn, habit: "eat", talk: { about: "lunch", part: 1 }, hours: [[12, 16], [19, 22.5]],
    greeting: "سلام! ساندویچ این دکه حرف نداره.", translation: "Hi! The sandwiches from this stand are great.",
  },
  {
    model: "shiraz/pouya", look: student, seat: BENCH_TOP, at: onBench(2, 0.36), turn: BENCHES[2].turn, habit: "eat", food: "ice", hours: [[17, 23]],
    greeting: "سلام! دیر رسیدم، ولی بستنی خریدم.", translation: "Hi! I was late, but I bought ice cream.",
  },
  {
    model: "shiraz/grocer", look: merchant, ...grocer, habit: "sell", talk: { about: "grocer", part: 0 }, hours: [[7.5, 21.5]],
    greeting: "سلام، خوش اومدی! هرچی بخوای هست.", translation: "Hello, welcome! We have everything you need.",
  },
  {
    model: "shiraz/nane", loose: "coat", look: granny, scale: 0.92, bag: 0xd9c7a0, ...shopper, habit: "buy", talk: { about: "grocer", part: 1 }, hours: [[8, 19]],
    greeting: "سلام پسرم، این گوجه‌ها رو ببین چه سرخه.", translation: "Hello, dear. Look how red these tomatoes are.",
  },
  {
    model: "shiraz/baker", look: clerk, ...baker, habit: "sell", talk: { about: "bread", part: 1 }, hours: [[5.5, 11]],
    greeting: "صبح بخیر! سنگک داغ داریم.", translation: "Good morning! We have hot sangak.",
  },
  {
    model: "shiraz/azam", loose: "coat", look: lady, scale: 0.94, ...early, habit: "buy", talk: { about: "bread", part: 0 }, hours: [[6, 10.5]],
    greeting: "سلام، صبح بخیر! صبحونه بدون نون تازه نمی‌شه.", translation: "Good morning! There's no breakfast without fresh bread.",
  },
  // Company in front of the shops
  {
    model: "shiraz/farid", loose: "hair", look: reza, at: fans[0], turn: facing(fans[0], ring), habit: "chat", talk: { about: "football", part: 0 }, hours: [[10, 23.8]],
    greeting: "سلام داداش! تو طرفدار کدوم تیمی؟", translation: "Hello, brother! Which team do you support?",
  },
  {
    model: "shiraz/nader", look: suit, at: fans[1], turn: facing(fans[1], ring), habit: "chat", talk: { about: "football", part: 1 }, hours: [[10, 23.8]],
    greeting: "سلام! بیا، داریم از بازی دیشب می‌گیم.", translation: "Hello! Join us, we're talking about last night's match.",
  },
  {
    model: "shiraz/hashem", look: { shirt: 0xeadfc6, trousers: 0x5c4330, shoes: 0x2b1d16, hair: 0x9a9a98, moustache: true }, at: fans[2], turn: facing(fans[2], ring), habit: "clasp", talk: { about: "football", part: 2 }, hours: [[10, 22]],
    greeting: "سلام جوون. زمان ما فوتبال یه چیز دیگه بود.", translation: "Hello, young one. Football was something else in our day.",
  },
  {
    model: "shiraz/mahin", loose: "coat", look: nika, scale: 0.95, ...neighbour, habit: "chat", talk: { about: "neighbours", part: 0 }, hours: [[9.5, 21]],
    greeting: "سلام! عروسی داریم، سرمون شلوغه.", translation: "Hi! There's a wedding coming, we're so busy.",
  },
  {
    model: "shiraz/shirin", loose: "coat", look: { shirt: 0xc69a62, trousers: 0x2e3442, hair: 0xb03a3f, longSleeves: true }, scale: 0.96, bag: 0xb0476a, ...friend, habit: "chat", talk: { about: "neighbours", part: 1 }, hours: [[9.5, 21]],
    greeting: "سلام! تو هم به عروسی دعوتی.", translation: "Hi! You're invited to the wedding too.",
  },
  {
    model: "shiraz/babak", look: reza, ...eater, habit: "eat", talk: { about: "kebab", part: 0 }, hours: [[0, 1.5], [18.5, 24]],
    greeting: "سلام! کوبیده‌ش رو از دست نده.", translation: "Hi! Don't miss their koobideh.",
  },
  {
    model: "shiraz/sina", look: hoodie, ...mate, habit: "eat", talk: { about: "kebab", part: 1 }, hours: [[0, 1.5], [18.5, 24]],
    greeting: "سلام! شب شیراز، کباب داغ، دیگه چی می‌خوای؟", translation: "Hi! A night in Shiraz and hot kebab. What more could you want?",
  },
  // Across the roads
  {
    model: "shiraz/roya", loose: "coat", look: lady, scale: 0.94, bag: 0x7a5c9a, at: pavement(0.1, -48), turn: 0, route: [pavement(0.1, -48), [-26.8, -40.5], [-39.3, -36], pavement(-15.9, -30)], speed: 1.2, hours: [[7.5, 21]],
    greeting: "سلام! از این‌جا که رد می‌شی مواظب ماشین‌ها باش.", translation: "Hi! Watch out for the cars when you cross here.",
  },
  {
    model: "shiraz/dariush", look: suit, at: [27.9, -14], turn: 0, route: [[27.9, -14], [27.9, -24], [27.9, -41.1], [19.4, -41.1], [16.9, -41.25]], speed: 1.35, hours: [[7, 9.8], [12, 20]],
    greeting: "سلام. جلسه دارم، باید برم.", translation: "Hello. I have a meeting, I must go.",
  },
  {
    model: "shiraz/milad", loose: "hair", look: hoodie, at: [10.5, 21.6], turn: 0, route: [[10.5, 21.6], [18.6, 21.4], [18.6, 13.5], [16.4, 11.6]], speed: 1.3, hours: [[8, 12], [16, 19]],
    greeting: "سلام! دارم می‌رم فالوده بخورم.", translation: "Hi! I'm off to get some faloodeh.",
  },
  // Chamran hotel
  {
    model: "shiraz/porter", look: { shirt: 0x7a2230, trousers: 0x2a2226, moustache: true, longSleeves: true }, at: HOTEL.porter, turn: -Math.PI / 2, habit: "clasp",
    greeting: "سلام، خیلی خوش اومدید. بفرمایید داخل.", translation: "Hello, you're very welcome. Please go in.",
  },
  {
    model: "shiraz/reception", loose: "coat", look: { shirt: 0x1f5f66, trousers: 0x1f2b30, hair: 0x17454b, longSleeves: true }, scale: 0.95, at: HOTEL.desk, turn: -Math.PI / 2, habit: "sell", talk: { about: "hotel", part: 0 },
    greeting: "سلام! از رستوران طبقه‌ی آخر همه‌ی شیراز پیداست.", translation: "Hello! You can see all of Shiraz from the restaurant at the top.",
  },
  {
    model: "shiraz/traveller", look: { shirt: 0xd6e0c8, trousers: 0xb59d78, hair: 0x9a7448 }, scale: 1.02, at: HOTEL.guest, turn: Math.PI / 2, habit: "buy", talk: { about: "hotel", part: 1 }, hours: [[7, 23.5]],
    greeting: "سلام! تازه رسیدم. اول تخت جمشید برم یا حافظیه؟", translation: "Hello! I've just arrived. Persepolis first, or Hafezieh?",
  },
  {
    model: "shiraz/golnar", loose: "coat", look: { shirt: 0xf0e4d0, trousers: 0x8a6a56, hair: 0x7a4a8a, longSleeves: true }, scale: 0.95, seat: HOTEL.sofaHigh, at: HOTEL.sofa, turn: Math.PI, habit: "phone", hours: [[8, 24]],
    greeting: "سلام! منتظر تاکسی‌ام، می‌رم باغ ارم.", translation: "Hi! I'm waiting for a taxi to Eram Garden.",
  },
  // Along Airport Road: the mosque, Eram Garden and the airport
  {
    model: "shiraz/keeper", look: { shirt: 0xd9d2c0, vest: 0x2f5d50, trousers: 0x4a4038, hair: 0xe0dcd4, longSleeves: true }, at: MOSQUE.keeper, turn: Math.PI * 0.75, habit: "clasp", hours: [[6, 21]],
    greeting: "سلام. صبح زود بیا، وقتی آفتاب از شیشه‌های رنگی رد می‌شه.", translation: "Hello. Come early in the morning, when the sun shines through the coloured glass.",
  },
  {
    model: "shiraz/gardener", look: { shirt: 0x6f8f4e, trousers: 0x5b4b36, moustache: true, longSleeves: true }, at: ERAM.gardener, turn: Math.PI * 0.9, hours: [[6, 20]],
    greeting: "سلام کاکو! این سروها از من خیلی پیرترن.", translation: "Hey, friend! These cypresses are much older than I am.",
  },
  {
    id: "agent", model: "shiraz/agent", loose: "coat", look: { shirt: 0x1f3a5f, trousers: 0x1c2737, hair: 0x16263d, longSleeves: true }, scale: 0.95, at: AIRPORT.agent, turn: -Math.PI / 2, habit: "sell",
    greeting: "سلام! به فرودگاه شهید دستغیب خوش اومدید. کجا تشریف می‌برید؟", translation: "Hello! Welcome to Shahid Dastghaib Airport. Where are you flying to?",
  },
  {
    model: "shiraz/pilot", look: { shirt: 0xf3f5f7, trousers: 0x1d2536, longSleeves: true }, scale: 1.02, at: AIRPORT.pilot, turn: -Math.PI * 0.6, habit: "clasp", hours: [[5, 24]],
    greeting: "سلام! هوا صافه، از بالا همه‌ی شیراز پیداست.", translation: "Hello! The sky is clear. You can see all of Shiraz from up there.",
  },
  // Vakil Bazaar
  {
    id: "rahim", model: "shiraz/merchant", look: { shirt: 0xe9e2d3, vest: 0x6b3f2a, trousers: 0x3f3a3a, shoes: 0x2b1d16, hair: 0x8d8986, longSleeves: true, moustache: true },
    at: inBazaar(BAZAAR.merchant.x, BAZAAR.merchant.z), turn: TURN + Math.PI + 0.4,
    greeting: "به به! خوش اومدی به بازار وکیل. بفرما یه چایی، بعد فرش‌ها رو نشونت می‌دم.", translation: "Welcome to Vakil Bazaar! Have a tea first, then I'll show you the carpets.",
  },
  {
    model: "shiraz/zahra", loose: "coat", look: { shirt: 0xb5626b, trousers: 0x4a5f80, hair: 0x4b3b55, longSleeves: true }, scale: 0.94, at: inBazaar(-1.35, 9.8), turn: TURN - Math.PI / 2, hours: [[9, 21]],
    greeting: "سلام! این زعفرون بوی بهشت می‌ده.", translation: "Hi! This saffron smells like heaven.",
  },
  {
    model: "shiraz/hakim", look: { shirt: 0xeadfc6, trousers: 0x5c4330, shoes: 0x2b1d16, hair: 0x9a9a98, moustache: true }, at: inBazaar(1.35, 17.6), turn: TURN + Math.PI / 2, habit: "clasp", hours: [[8, 21]],
    greeting: "سلام. این بازار رو کریم‌خان زند ساخته.", translation: "Hello. Karim Khan Zand built this bazaar.",
  },
  {
    model: "shiraz/jamshid", look: { shirt: 0x8f3d38, trousers: 0x55698a, moustache: true }, at: inBazaar(-0.55, 3), turn: 0, route: [inBazaar(-0.55, 3), inBazaar(-0.55, 12), inBazaar(-0.55, 22.5)], speed: 1.05, hours: [[8, 22]],
    greeting: "سلام کاکو! قیمت‌ها رو چونه بزن.", translation: "Hey, friend! Always haggle over the price.",
  },
  {
    model: "shiraz/parisa", loose: "coat", look: { shirt: 0x2b2c35, trousers: 0x24242b, shoes: 0x26242a, hair: 0x212229, longSleeves: true }, scale: 0.94, at: inBazaar(0.6, 46), turn: 0,
    route: [inBazaar(0.6, 46), inBazaar(0.6, 37), inBazaar(2.6, 32), inBazaar(2.6, 27.4), inBazaar(0.7, 23), inBazaar(0.7, 5)], speed: 1.15, hours: [[8, 21.5]],
    greeting: "سلام! پارچه‌های این‌جا حرف نداره.", translation: "Hello! You won't find better fabric than here.",
  },
  {
    model: "shiraz/arash", look: student, at: inBazaar(-3.9, 55.4), turn: TURN + 0.9, habit: "chat", talk: { about: "teahouse", part: 0 }, hours: [[10, 23]],
    greeting: "سلام! بیا بشین، این‌جا خنکه.", translation: "Hi! Come and sit down, it's cool in here.",
  },
  {
    model: "shiraz/taraneh", loose: "coat", look: mina, scale: 0.95, at: inBazaar(-3.2, 56.3), turn: TURN + 0.9 + Math.PI, habit: "chat", talk: { about: "teahouse", part: 1 }, hours: [[10, 23]],
    greeting: "سلام! چایی با مسقطی می‌چسبه.", translation: "Hi! Tea goes so well with masghati.",
  },
];
