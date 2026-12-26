import type { Figure } from "./wardrobe";
import { createFootways, type Step, type Stop } from "./footways";

/** The same words in Persian and English. */
export type Say = [persian: string, english: string];
/** What people do with their day. */
export type Doing = "home" | "work" | "school" | "shop" | "bread" | "eat" | "ice" | "tea" | "sit" | "stroll" | "pray" | "visit";
type Need = "rest" | "food" | "company" | "fun" | "spirit" | "errand";

/** Somewhere to do something: a front door, a shop window, a bench. */
export interface Place {
  doing: Doing;
  /** Where to stand, and the way to face there as for `rotation.y`. In front of a bench, not on it. */
  x: number;
  z: number;
  turn: number;
  /** Behind a door, so whoever is here cannot be seen. */
  inside?: boolean;
  /** Height of a seat behind the spot. */
  seat?: number;
  /** How many find room here at a time. */
  room?: number;
  hours?: [from: number, to: number][];
  /** The place, or what is sold there, as people would say it. */
  what?: Say;
  /** How far its name carries: 0 for a corner shop, 1 for a sight known all over town. */
  fame?: number;
}
/** Everything a city tells about the people who live there. */
export interface Society {
  /** Lines people walk on: pavements, crossings, paths. Lines that touch are joined. */
  ways: [x: number, z: number][][];
  homes: { x: number; z: number; turn: number; people: number }[];
  places: Place[];
  figures: Figure[];
  names: { women: Say[]; men: Say[] };
  /** What they say, by occasion. `{me}`, `{you}` and `{what}` stand for names. See `docs/CITIES.md` for the occasions. */
  phrases: Record<string, Say[]>;
}

/** How fast each need grows, per hour of the day. */
const GROWTH: Record<Need, number> = { rest: 1 / 13, food: 1 / 5, company: 1 / 6, fun: 1 / 6, spirit: 1 / 9, errand: 1 / 9 };
const NEEDS = Object.keys(GROWTH) as Need[];
/** What each occupation is good for, and how long it takes in hours of the day. A minute there passes in a second. */
const GOOD: Record<Doing, { for: Partial<Record<Need, number>>; from: number; to: number }> = {
  home: { for: { rest: 0.5, food: 0.75, company: 0.15 }, from: 0.7, to: 2.4 }, work: { for: {}, from: 2, to: 4 }, school: { for: { company: 0.4 }, from: 4, to: 5 },
  shop: { for: { errand: 0.85, fun: 0.2 }, from: 0.35, to: 0.9 }, bread: { for: { errand: 0.45, food: 0.4 }, from: 0.25, to: 0.6 }, eat: { for: { food: 0.9, company: 0.2, fun: 0.1 }, from: 0.6, to: 1.1 },
  ice: { for: { fun: 0.6, food: 0.25 }, from: 0.6, to: 1 }, tea: { for: { company: 0.4, rest: 0.4, fun: 0.2 }, from: 0.6, to: 1.3 }, sit: { for: { rest: 0.6, fun: 0.3 }, from: 0.8, to: 2.2 },
  stroll: { for: { fun: 0.6, company: 0.15 }, from: 0.15, to: 0.6 }, pray: { for: { spirit: 1 }, from: 0.4, to: 0.8 }, visit: { for: { fun: 0.55, spirit: 0.45 }, from: 0.4, to: 1 },
};
/** Hours of the day by which the noon and evening prayers draw people. */
const PRAYERS = [12.2, 17.3];
/** Nobody walks further than this to see something, in meters. */
const FAR = 330;
/** What children do on their own. */
const ERRANDS = new Set<Doing>(["shop", "bread", "ice", "stroll"]);
/** Seconds before two people who have just talked start again. */
const QUIET = 35;

type Spot = Place & { stop: Stop; taken: number };
type Shift = [from: number, to: number][];
export interface Talk { a: Resident; b: Resident; lines: { who: Resident; say: Say; from: number; to: number }[]; from: number; to: number; /** They stand still for it. */ still: boolean }
export interface Resident {
  id: number;
  name: Say;
  female: boolean;
  age: "child" | "young" | "adult" | "old";
  /** Number of the figure and of the clothes, chosen for good when somebody first sees them. */
  figure: number;
  dress: number;
  size: number;
  pace: number;
  temper: { social: number; hurry: number; devout: number; sweet: number; early: number };
  need: Record<Need, number>;
  home: Spot;
  work?: Spot;
  shift: Shift;
  /** Where they are while doing something, and where they are heading otherwise. */
  at?: Spot;
  aim?: Spot;
  path: Step[];
  next: number;
  x: number;
  z: number;
  /** End of what they are doing, in hours since the beginning. */
  until: number;
  /** Goes along with somebody, or is accompanied. */
  lead?: Resident;
  mate?: Resident;
  bag: boolean;
  talk?: Talk;
  rested: number;
  /** Times the player has talked to them, and whether they saw an accident. */
  met: number;
  saw: boolean;
  /** Something that makes them stop and look. */
  alert?: { x: number; z: number; until: number; from: number; say?: Say };
  /** True while a body acts for them, which then moves them. */
  shown: boolean;
  told: number;
}

const hash = (a: number, b = 0) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
const within = (hours: Shift | undefined, hour: number) => !hours || hours.some(([from, to]) => (from < to ? hour >= from && hour < to : hour >= from || hour < to));

/**
 * People with a life of their own. Everybody has a home, a character and needs that grow through the day. Whenever they
 * have finished something they weigh what the places around offer against the way there and go where it suits them best.
 * Nothing of it is written down beforehand. It runs for the whole city, whether anybody is there to see it or not.
 */
export function createSociety(data: Society, isRoad: (x: number, z: number) => boolean, chance: () => number = Math.random) {
  const footways = createFootways(data.ways, isRoad), { figures, names, phrases } = data;
  const join = (place: Place): Spot | undefined => { const stop = footways.stop(place.x, place.z); return stop && { ...place, stop, taken: 0 }; };
  const spots = data.places.flatMap((place) => join(place) ?? []), famous = spots.filter(({ fame }) => fame);
  const SQUARE = 60, squares = new Map<number, Spot[]>(), square = (x: number, z: number) => Math.floor(x / SQUARE) * 4096 + Math.floor(z / SQUARE);
  for (const spot of spots) { const k = square(spot.x, spot.z), list = squares.get(k); if (list) list.push(spot); else squares.set(k, [spot]); }
  const around: Spot[] = [];
  /** Everything within a few minutes' walk, and the sights. */
  function nearby(x: number, z: number) {
    around.length = 0;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const spot of squares.get(square(x + i * SQUARE, z + j * SQUARE)) ?? []) if (!spot.fame) around.push(spot);
    return around;
  }

  let day = 0, now = 0, clock = -1;
  const residents: Resident[] = [], households = new Map<Spot, Resident[]>();
  for (const { people, ...door } of data.homes) {
    const home = join({ ...door, doing: "home", inside: true });
    if (!home) continue;
    const family: Resident[] = [];
    for (let k = 0; k < people; k++) {
      const id = residents.length, h = (n: number) => hash(id, n), dice = h(1);
      const age = k === 0 ? (dice < 0.36 ? "young" : dice < 0.8 ? "adult" : "old") : k === 1 ? (dice < 0.4 ? "young" : dice < 0.86 ? "adult" : "old") : dice < 0.6 ? "child" : "young";
      const female = k === 1 ? (family[0].age === "adult" ? !family[0].female : h(2) < 0.5) : h(2) < 0.5, list = female ? names.women : names.men;
      const resident: Resident = {
        id, age, female, name: list[Math.floor(h(3) * list.length)], figure: -1, dress: Math.floor(h(4) * 1e6),
        size: (female ? 0.94 : 1) + (h(5) - 0.5) * 0.09, pace: (age === "old" ? 0.95 : age === "child" ? 1.2 : 1.28) + (h(6) - 0.4) * 0.3,
        temper: { social: h(7), hurry: h(8) * (age === "old" ? 0.3 : 1), devout: Math.min(1, h(9) * (age === "old" ? 1.5 : 0.9)), sweet: age === "child" ? 1 : h(10), early: h(11) * 0.6 + (age === "old" ? 0.4 : 0) },
        need: { rest: h(12) * 0.4, food: h(13) * 0.7, company: h(14) * 0.8, fun: h(15) * 0.8, spirit: h(16) * 0.6, errand: h(17) * 0.9 },
        home, shift: [], path: [], next: 0, x: home.x, z: home.z, until: 0, at: home, bag: false, rested: 0, met: 0, saw: false, shown: false, told: 0,
      };
      home.taken++;
      family.push(resident);
      residents.push(resident);
    }
    households.set(home, family);
  }
  // Work and school close to home where possible
  {
    const jobs = spots.filter(({ doing }) => doing === "work"), schools = spots.filter(({ doing }) => doing === "school"), left = new Map(jobs.map((job) => [job, job.room ?? 1]));
    const nearest = (list: Spot[], r: Resident, reach: number) => {
      let best: Spot | undefined, score = reach;
      for (const spot of list) { const far = Math.hypot(spot.x - r.x, spot.z - r.z) * (0.6 + hash(r.id, Math.round(spot.x + spot.z * 3)) * 0.8); if (far < score && footways.region[footways.ways[spot.stop.way].a] === footways.region[footways.ways[r.home.stop.way].a]) { score = far; best = spot; } }
      return best;
    };
    for (const r of residents) {
      if (r.age === "child") { r.work = nearest(schools, r, 260); r.shift = [[7, 12.6]]; continue; }
      if (r.age === "old" || hash(r.id, 20) > (r.female ? 0.5 : 0.66)) continue;
      const job = nearest(jobs.filter((spot) => left.get(spot)! > 0), r, 260);
      if (!job) continue;
      left.set(job, left.get(job)! - 1);
      r.work = job;
      // Shops close over midday; offices do not
      r.shift = (job.hours as Shift | undefined) ?? [[8 + hash(r.id, 21), 14 + hash(r.id, 22) * 2.5]];
    }
  }

  const asleep = ({ temper, age }: Resident, hour: number) => { const bed = (age === "child" ? 21 : 23.6 - temper.early * 2), wake = 7.6 - temper.early * 2.2; return hour >= bed || hour < wake; };
  /** How much somebody would like to go to a place just now. */
  function appeal(r: Resident, spot: Spot, hour: number) {
    const { doing } = spot, { temper } = r, far = Math.hypot(spot.x - r.x, spot.z - r.z), back = Math.hypot(spot.x - r.home.x, spot.z - r.home.z);
    let good = 0;
    const gains = GOOD[doing].for;
    for (const need in gains) good += r.need[need as Need] ** 1.6 * gains[need as Need]!;
    if (doing === "pray") { const near = Math.min(...PRAYERS.map((at) => Math.abs(hour - at))); good *= temper.devout * (near < 0.7 ? 2.6 : 0.4); }
    if (doing === "ice" || doing === "tea") good *= 0.5 + temper.sweet;
    if (doing === "stroll" || doing === "sit") good *= r.age === "old" ? 1.35 : 1;
    return good * (1 + (spot.fame ?? 0) * 0.5) - (far * (0.0016 + temper.hurry * 0.0014) + back * 0.0008) / (1 + (spot.fame ?? 0) * 1.4) + chance() * 0.22;
  }
  function choose(r: Resident, hour: number): Spot {
    // Whoever has a long way home leaves in time for bed
    if (asleep(r, hour) || asleep(r, (hour + 0.8 + Math.hypot(r.x - r.home.x, r.z - r.home.z) / 62) % 24)) return r.home;
    if (r.mate && (r.need.rest > 0.8 || (r.work && within(r.shift, hour)))) return r.home;
    if (r.work && within(r.shift, hour) && r.work.taken < (r.work.room ?? 1)) return r.work;
    // Children stay in, or fetch bread and ices from round the corner before dark
    if (r.age === "child" && (hour < 13.5 || hour > 19 || r.at !== r.home)) return r.home;
    // Home calls when tired, hungry, loaded with shopping, or late
    let best = r.home, top = 0.12 + r.need.rest ** 2 * 0.7 + r.need.food ** 2 * 0.35 + (r.bag ? 0.45 : 0) + (r.at === r.home ? -0.25 : 0) + (hour > 20 ? (hour - 20) * 0.22 : 0) + chance() * 0.15;
    const weigh = (spot: Spot) => {
      if (spot === r.at || spot.doing === "work" || spot.doing === "school" || spot.taken >= (spot.room ?? 1) || !within(spot.hours, hour) || (r.bag && spot.doing === "shop") || (r.age === "child" && (gap(spot, r.home) > 110 || !ERRANDS.has(spot.doing)))) return;
      const score = appeal(r, spot, hour);
      if (score > top) { top = score; best = spot; }
    };
    const list = nearby(r.x, r.z), step = Math.max(1, Math.floor(list.length / 45));
    for (let i = Math.floor(chance() * step); i < list.length; i += step) weigh(list[i]);
    for (const spot of famous) if (Math.abs(spot.x - r.x) < FAR && Math.abs(spot.z - r.z) < FAR) weigh(spot);
    return best;
  }
  const aside = (spot: Spot, k: number) => ({ x: spot.x + Math.cos(spot.turn) * k, z: spot.z - Math.sin(spot.turn) * k });
  /** Where exactly somebody stands: two people share a place side by side. */
  function footing(r: Resident) {
    const spot = r.lead ? r.lead.at ?? r.lead.aim! : r.at ?? r.aim!;
    if (spot.inside || (!r.lead && !r.mate)) return spot;
    return aside(spot, (r.lead ? 1 : -1) * (spot.seat ? 0.4 : 0.36));
  }

  function begin(r: Resident) {
    const spot = r.aim!, { from, to } = GOOD[spot.doing];
    r.at = spot;
    r.aim = undefined;
    ({ x: r.x, z: r.z } = r.shown ? r : footing(r));
    r.until = day + from + chance() * (to - from);
    if (spot === r.home) { r.bag = false; part(r); }
  }
  /** What was done has done its good. */
  function finish(r: Resident) {
    const gains = GOOD[r.at!.doing].for;
    for (const who of [r, r.mate]) if (who) for (const need in gains) who.need[need as Need] = Math.max(0, who.need[need as Need] - gains[need as Need]!);
    if (r.at!.doing === "shop" || r.at!.doing === "bread") r.bag = true;
  }
  const gap = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
  const part = (r: Resident) => { if (r.mate) { const { mate } = r; mate.lead = undefined; mate.at = mate.home; mate.home.taken++; mate.until = day + 0.5 + chance(); r.mate = undefined; } };
  function leave(r: Resident, spot: Spot) {
    if (spot === r.at) { r.until = day + 0.3 + chance(); return; }
    const from = r.at ?? footways.stop(r.x, r.z), path = from && footways.route("stop" in from ? from.stop : from, spot.stop, spot === r.home ? Infinity : 110 + 2.8 * gap(spot, r));
    // What lies close by can be a long way round, along a river or a highway
    if (!path) { r.until = day + 0.3 + chance() * 0.3; return; }
    // Now and then somebody from the family comes along
    if (r.at === r.home && !r.mate && spot.doing !== "work" && spot.doing !== "school" && r.age !== "child") {
      const mate = households.get(r.home)!.find((who) => who !== r && who.at === r.home && !who.lead && !who.mate && !(who.work && within(who.shift, hour()) && !asleep(who, hour())) && !asleep(who, hour()));
      if (mate && chance() < (mate.age === "child" ? 0.75 : 0.45)) { mate.lead = r; r.mate = mate; mate.home.taken--; mate.at = undefined; mate.bag = false; }
    }
    if (r.at) r.at.taken--;
    spot.taken++;
    r.at = undefined;
    r.aim = spot;
    r.path = path;
    r.next = 0;
    // The last step ends side by side
    if (r.mate && !spot.inside) { const { x, z } = footing(r); path.push({ x, z, cross: false }); }
  }
  const hour = () => ((clock % 24) + 24) % 24;

  function live(r: Resident, dt: number, hours: number) {
    for (const need of NEEDS) if (!(need === "rest" && r.at === r.home)) r.need[need] = Math.min(1, r.need[need] + GROWTH[need] * hours * (need === "company" ? 0.5 + r.temper.social : 1));
    if (r.lead) { if (!r.shown) { r.x = r.lead.x; r.z = r.lead.z; } return; }
    if (r.at === r.home && asleep(r, hour())) { r.need.rest = Math.max(0, r.need.rest - hours * 0.14); r.need.food = Math.min(r.need.food, 0.7); }
    if (r.aim) {
      if (r.shown) return;
      for (let left = r.pace * dt; left > 0;) {
        const step = r.path[r.next];
        if (!step) return begin(r);
        const dx = step.x - r.x, dz = step.z - r.z, far = Math.hypot(dx, dz);
        if (far <= left) { r.x = step.x; r.z = step.z; r.next++; left -= far || 0.001; } else { r.x += (dx / far) * left; r.z += (dz / far) * left; left = 0; }
      }
      return;
    }
    if (r.talk?.still || r.alert) return;
    if (day < r.until && within(r.at === r.work ? r.shift : r.at?.hours, hour())) return;
    if (r.at) finish(r);
    leave(r, choose(r, hour()));
  }

  /** Puts everybody somewhere they could be at this hour, as after waking up in the middle of the day. */
  function scatter() {
    for (const spot of spots) spot.taken = 0;
    for (const r of residents) {
      Object.assign(r, { at: r.home, aim: undefined, lead: undefined, mate: undefined, talk: undefined, alert: undefined, bag: false, x: r.home.x, z: r.home.z, path: [], shown: false, rested: now + chance() * 10 });
      r.home.taken = households.get(r.home)!.length;
    }
    for (const r of residents) {
      r.until = day + chance() * 1.2;
      if (r.lead || asleep(r, hour())) continue;
      for (const need of NEEDS) r.need[need] = 0.1 + chance() * 0.75;
      const spot = choose(r, hour());
      if (spot === r.home || r.lead || chance() < 0.1) continue;
      leave(r, spot);
      if (!r.aim) continue;
      const done = chance() * 1.6, total = r.path.length;
      if (done > 1) { const end = r.path[total - 1]; r.x = end.x; r.z = end.z; r.next = total; begin(r); if (r.at) r.until = day + chance() * GOOD[spot.doing].to; } else {
        let long = r.path.reduce((sum, step, i) => sum + (i ? Math.hypot(step.x - r.path[i - 1].x, step.z - r.path[i - 1].z) : 0), 0) * done;
        for (r.next = 1, r.x = r.path[0].x, r.z = r.path[0].z; r.next < total; r.next++) {
          const step = r.path[r.next], far = Math.hypot(step.x - r.x, step.z - r.z);
          if (far > long) { r.x += ((step.x - r.x) * long) / far; r.z += ((step.z - r.z) * long) / far; break; }
          long -= far;
          r.x = step.x;
          r.z = step.z;
        }
      }
      if (r.mate) { r.mate.x = r.x; r.mate.z = r.z; }
    }
  }

  // Talking
  const turnOf = new Map<string, number>();
  function phrase(key: string, r: Resident, you?: Resident, spot: Place | undefined = r.aim ?? r.at): Say {
    const list = phrases[key] ?? phrases["small"], n = turnOf.get(key) ?? Math.floor(chance() * list.length);
    turnOf.set(key, n + 1);
    const say = list[n % list.length], what = spot?.what ?? phrases["here"][0];
    return [0, 1].map((i) => say[i].replaceAll("{me}", r.name[i]).replaceAll("{you}", you?.name[i] ?? "").replaceAll("{what}", what[i])) as Say;
  }
  /** What somebody would say about what they are up to. */
  const telling = (r: Resident, you?: Resident) => { const who = r.lead ?? r, spot = who.aim ?? who.at!; return phrase(who.aim ? `go.${spot.doing}` : spot === who.home ? "go.home" : `at.${spot.doing}`, r, you, spot); };
  const worst = (r: Resident) => NEEDS.reduce((a, b) => (r.need[b] > r.need[a] ? b : a));
  const mood = (r: Resident, you?: Resident) => (r.saw && chance() < 0.7 ? phrase("saw", r, you) : r.need[worst(r)] > 0.6 ? phrase(`need.${worst(r)}`, r, you) : phrase(hour() > 17 || hour() < 7 ? "night" : hour() < 11 ? "morning" : "small", r, you));
  function converse(a: Resident, b: Resident, still: boolean, says: [Resident, Say][]) {
    const talk: Talk = { a, b, still, lines: [], from: now, to: now };
    for (const [who, say] of says) { const long = 1.5 + say[1].length * 0.045; talk.lines.push({ who, say, from: talk.to, to: talk.to + long }); talk.to += long + 0.45; }
    a.talk = b.talk = talk;
  }
  /** Neighbours often know each other. */
  const knows = (a: Resident, b: Resident) => a.home === b.home || (Math.hypot(a.home.x - b.home.x, a.home.z - b.home.z) < 170 && hash(Math.min(a.id, b.id), Math.max(a.id, b.id)) < 0.25 + (a.temper.social + b.temper.social) * 0.25);
  const company = (r: Resident) => { r.need.company = Math.max(0, r.need.company - 0.4); };
  /** Lets those who are near each other begin and end conversations. */
  function mingle(list: Resident[]) {
    for (const r of list) {
      if (r.alert && now > r.alert.until) r.alert = undefined;
      const { talk } = r;
      if (talk && (now > talk.to || Math.hypot(talk.a.x - talk.b.x, talk.a.z - talk.b.z) > 4 || talk.a.alert || talk.b.alert)) for (const who of [talk.a, talk.b]) if (who.talk === talk) { who.talk = undefined; who.rested = now + QUIET * (0.6 + chance()); company(who); }
    }
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (a.talk || b.talk || a.alert || b.alert || now < a.rested || now < b.rested || Math.abs(a.x - b.x) > 2.3 || Math.abs(a.z - b.z) > 2.3) continue;
      if (a.lead === b || b.lead === a) {
        // Side by side, walking or not
        if (chance() < 0.5) { a.rested = now + 6; continue; }
        converse(a, b, false, [[a, telling(a, b)], [b, phrase("yes", b, a)], [a, mood(a, b)], [b, mood(b, a)]]);
        continue;
      }
      const keeper = a.at && a.at === a.work ? a : b.at && b.at === b.work ? b : undefined, buyer = keeper === a ? b : a;
      if (keeper) {
        if (buyer.at && buyer.at !== buyer.work && !buyer.lead) converse(buyer, keeper, true, [[buyer, phrase("buy", buyer, keeper, buyer.at)], [keeper, phrase("sell", keeper, buyer, buyer.at)], [buyer, phrase("take", buyer, keeper, buyer.at)], [keeper, phrase("thanks", keeper, buyer, buyer.at)]]);
        continue;
      }
      const known = knows(a, b), resting = a.at && b.at, keen = (a.temper.social + b.temper.social + a.need.company + b.need.company) / 4 - (a.temper.hurry + b.temper.hurry) * 0.12;
      const crossing = [a, b].some((r) => r.aim && [r.path[r.next], r.path[r.next + 1]].some((step) => step?.cross));
      if (crossing || a.lead || b.lead || chance() > (known ? keen * 1.3 : resting ? keen * 0.5 : 0)) { a.rested = Math.max(a.rested, now + 3); continue; }
      converse(a, b, true, known
        ? [[a, phrase("meet", a, b)], [b, phrase("ask", b, a)], [a, telling(a, b)], [b, mood(b, a)], ...(chance() < 0.6 ? [[a, mood(a, b)], [b, phrase("yes", b, a)]] as [Resident, Say][] : []), [a, phrase("bye", a, b)], [b, phrase("bye", b, a)]]
        : [[a, phrase("stranger", a, b)], [b, mood(b, a)], [a, phrase("yes", a, b)], [b, telling(b, a)]]);
    }
  }

  const list: Resident[] = [];
  let turn = 0;
  return {
    residents, footways, spots, footing, mingle, scatter,
    get now() { return now; },
    /** Lets the city live. Everybody gets their turn about once a second. */
    update(dt: number, at: number) {
      now += dt;
      const passed = clock < 0 ? 0 : (((at - (clock % 24)) % 24) + 36) % 24 - 12;
      if (clock < 0 || passed < -0.01 || passed > 0.4) { day += Math.max(0, passed); clock = at; scatter(); return true; }
      clock += passed;
      day += passed;
      const { length } = residents, n = Math.min(length, Math.ceil(length * dt));
      for (let i = 0; i < n; i++) { const r = residents[turn]; turn = (turn + 1) % length; const gone = r.told ? Math.min(3, now - r.told) : dt; r.told = now; live(r, gone, dt > 0 ? (passed / dt) * gone : 0); }
      return false;
    },
    /** Everybody out in the open within reach. The list is used again on the next call. */
    near(x: number, z: number, reach: number) {
      list.length = 0;
      for (const r of residents) if (Math.abs(r.x - x) < reach && Math.abs(r.z - z) < reach && !(r.lead ? r.lead.at : r.at)?.inside && Math.hypot(r.x - x, r.z - z) < reach) list.push(r);
      return list;
    },
    /** Called by a body that has reached the point it was going to. */
    reached(r: Resident) { if (r.aim && ++r.next >= r.path.length) begin(r); },
    line(r: Resident): Say | undefined {
      if (r.alert) return r.alert.say && now > r.alert.from && now < r.alert.from + 2.6 ? r.alert.say : undefined;
      return r.talk?.lines.find(({ who, from, to }) => who === r && now >= from && now < to)?.say;
    },
    /** What they tell the player, from who they are, what they are doing and whether they remember them. */
    greet(r: Resident): Say {
      const parts = [phrase(r.met ? "again" : r.age === "child" ? "child" : "hello", r), r.saw ? phrase("witness", r) : telling(r), ...(r.met && !r.saw ? [mood(r)] : [])];
      r.met++;
      r.saw = false;
      return [parts.map(([persian]) => persian).join(" "), parts.map(([, english]) => english).join(" ")];
    },
    /** Puts people on the street who were out of sight until now, for example out of a car. They go on with their lives from there. */
    alight(places: { x: number; z: number }[], say: string[], px: number, pz: number) {
      const from = Math.floor(chance() * residents.length), out: Resident[] = [];
      for (let i = 0; i < residents.length && out.length < places.length; i++) {
        const r = residents[(from + i) % residents.length], { x, z } = places[out.length];
        if (r.age === "child" || r.shown || r.lead || r.mate || !r.at || r.at === r.work || (!r.at.inside && Math.hypot(r.x - px, r.z - pz) < 120)) continue;
        // The driver is a man, like the one who sat there
        if (!out.length && r.female) continue;
        const was = r.at;
        was.taken--;
        r.at = undefined;
        Object.assign(r, { x, z });
        const spot = choose(r, hour());
        leave(r, spot);
        if (!r.aim) { was.taken++; r.at = was; r.x = was.x; r.z = was.z; continue; }
        r.alert = { x: px, z: pz, from: now + 0.7 + out.length * 1.8, until: now + 3.6 + out.length * 1.8, say: phrase(say[Math.min(out.length, say.length - 1)], r) };
        out.push(r);
      }
      return out;
    },
    /** Something loud: those close by stop and look, and some say something. `force` is how bad it was, 0 for a horn. */
    alarm(x: number, z: number, force: number, list: Resident[]) {
      for (const r of list) {
        const far = Math.hypot(r.x - x, r.z - z);
        if (r.alert || far > (force > 0 ? 24 : 9)) continue;
        if (force > 2) r.saw = true;
        const from = now + 0.2 + chance() * 0.7;
        r.alert = { x, z, from, until: from + (force > 0 ? 3 + chance() * 3 : 1.1), ...(chance() < (force > 2 ? 0.6 : 0.3) && { say: phrase(force > 0 ? "crash" : "horn", r) }) };
      }
    },
    figures,
  };
}
export type Crowd = ReturnType<typeof createSociety>;
