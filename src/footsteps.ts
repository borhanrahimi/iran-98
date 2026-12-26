import type { City, Ground } from "./cities/city";

/** What a shoe comes down on. */
export type Surface = "stone" | "asphalt" | "grass";
const SURFACES: Partial<Record<Ground, Surface>> = { road: "asphalt", park: "grass" };

/** Finds the surface at a spot from the same outlines the map is drawn with. */
export function createSurface({ map }: Pick<City, "map">) {
  // Outlines are kept by the square they reach into, the last drawn first
  const CELL = 12, squares = new Map<number, typeof map>(), none: typeof map = [];
  for (let k = map.length - 1; k >= 0; k--) {
    const xs = map[k].points.map(([x]) => x), zs = map[k].points.map(([, z]) => z), i1 = Math.floor(Math.max(...xs) / CELL), j1 = Math.floor(Math.max(...zs) / CELL);
    for (let i = Math.floor(Math.min(...xs) / CELL); i <= i1; i++) for (let j = Math.floor(Math.min(...zs) / CELL); j <= j1; j++) { const key = i * 65536 + j, list = squares.get(key); if (list) list.push(map[k]); else squares.set(key, [map[k]]); }
  }
  const near = (x: number, z: number) => squares.get(Math.floor(x / CELL) * 65536 + Math.floor(z / CELL)) ?? none;
  return (x: number, z: number): Surface => {
    for (const { kind, points } of near(x, z)) {
      let inside = false;
      for (let a = 0, b = points.length - 1; a < points.length; b = a++) {
        const [ax, az] = points[a], [bx, bz] = points[b];
        if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
      }
      // Later outlines lie on top
      if (inside) return SURFACES[kind] ?? "stone";
    }
    return "stone";
  };
}

/** Recordings of real steps: a soft thump, a hard tap, dry grass and loose grit. See `public/sounds/CREDITS.txt`. */
const TAKES = { thump: ["carpet-0", "carpet-1", "carpet-3"], tap: 5, grass: 5, grit: 5 } as const;
const TAKE_COUNT = Object.keys(TAKES).length;
const FILES = { tap: "concrete", grass: "grass", grit: "snow" } as const;
type Take = keyof typeof TAKES;

/** Loudness of each part, and how bright the tap is, in Hz. */
const MIX: Record<Surface, { thump: number; tap: number; grass: number; grit: number; bright: number }> = {
  stone: { thump: 0.62, tap: 0.4, grass: 0, grit: 0.17, bright: 3400 },
  asphalt: { thump: 0.7, tap: 0.2, grass: 0, grit: 0.26, bright: 2200 },
  grass: { thump: 0.42, tap: 0, grass: 0.8, grit: 0.05, bright: 1500 },
};

/** Fading noise, as the echo of a space `seconds` long. */
function echo(context: BaseAudioContext, seconds: number, dark: number) {
  const buffer = context.createBuffer(2, Math.ceil(seconds * context.sampleRate), context.sampleRate);
  for (let side = 0; side < 2; side++) {
    const data = buffer.getChannelData(side);
    for (let i = 0, last = 0; i < data.length; i++) {
      last += (Math.random() * 2 - 1 - last) * dark;
      data[i] = last * (1 - i / data.length) ** 3;
    }
  }
  return buffer;
}

/** Plays one footfall at a time. Every step picks another recording, pitch and loudness, so no two sound alike. */
export function createFootsteps(context: BaseAudioContext, output: AudioNode, load = (name: string) => fetch(`./sounds/steps/${name}.ogg`).then((file) => {
  if (!file.ok) throw new Error(`${name}: ${file.status}`);
  return file.arrayBuffer();
})) {
  const takes = new Map<Take, AudioBuffer[]>(), last = new Map<Take, number>();
  const ready = Promise.all((Object.keys(TAKES) as Take[]).map(async (take) => {
    const names = take === "thump" ? TAKES.thump : Array.from({ length: TAKES[take] }, (_, i) => `${FILES[take]}-${i}`);
    takes.set(take, await Promise.all(names.map(async (name) => context.decodeAudioData(await load(name)))));
  })).then(() => true, (error) => {
    console.warn("Using plain footsteps", error);
    takes.clear();
    return false;
  });

  const noise = context.createBuffer(1, context.sampleRate, context.sampleRate), data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  // Walls close to the street answer faintly, the vaults of the bazaar much longer
  const spaces = [[0.16, 0.5], [1.1, 0.32]].map(([seconds, dark]) => {
    const space = context.createConvolver();
    space.buffer = echo(context, seconds, dark);
    space.connect(output);
    return space;
  });
  const vary = (amount: number) => 1 + (Math.random() * 2 - 1) * amount;
  let left = false;

  /** One layer of a step, through a filter into `to`. */
  function layer(buffer: AudioBuffer, at: number, loud: number, pitch: number, type: BiquadFilterType, frequency: number, to: AudioNode, attack = 0.002, length = buffer.duration) {
    const source = context.createBufferSource(), tone = context.createBiquadFilter(), level = context.createGain();
    source.buffer = buffer;
    source.playbackRate.value = pitch;
    tone.type = type;
    tone.frequency.value = frequency;
    level.gain.setValueAtTime(0.0001, at);
    level.gain.linearRampToValueAtTime(loud, at + attack);
    level.gain.setValueAtTime(loud, at + Math.max(attack, length * 0.35));
    level.gain.linearRampToValueAtTime(0.0001, at + length);
    source.connect(tone).connect(level).connect(to);
    source.start(at, buffer === noise ? Math.random() * 0.5 : 0, length * pitch);
  }
  function pick(take: Take) {
    const list = takes.get(take)!;
    let i = Math.floor(Math.random() * list.length);
    if (i === last.get(take)) i = (i + 1) % list.length;
    last.set(take, i);
    return list[i];
  }

  return {
    ready,
    /** `force` is 0.15 for a shuffle, about 0.5 for a walking step and 1 for a running one. `indoors` and `wet` run from 0 to 1. `loud` and `pan` place somebody else's steps. */
    play(surface: Surface, force: number, indoors: number, wet: boolean, at = context.currentTime, loud = 1, pan = 0) {
      left = !left;
      const step = context.createGain(), side = context.createStereoPanner();
      side.pan.value = Math.max(-1, Math.min(1, pan + (left ? -0.1 : 0.1) * vary(0.4)));
      step.gain.value = 0.85 * loud * force ** 0.8 * vary(0.16);
      step.connect(side).connect(output);
      const near = context.createGain(), hall = context.createGain();
      near.gain.value = 0.35 * (1 - indoors);
      hall.gain.value = 0.9 * indoors;
      side.connect(near).connect(spaces[0]);
      side.connect(hall).connect(spaces[1]);

      // The sole follows the heel; a runner lands almost flat
      const sole = at + (0.115 - 0.085 * Math.min(1, force)) * vary(0.2), hard = 0.7 + 0.5 * force, { thump, tap, grass, grit, bright } = MIX[surface];
      if (takes.size === TAKE_COUNT) {
        layer(pick("thump"), at, thump, 0.82 * vary(0.07), "lowpass", 900 * hard, step, 0.004);
        if (tap) layer(pick("tap"), at, tap, 0.86 * vary(0.08), "lowpass", bright * hard * (1 + 0.4 * indoors), step, 0.0015);
        if (grass) layer(pick("grass"), at, grass, 0.95 * vary(0.1), "lowpass", 3800, step, 0.006, 0.3);
        layer(pick("thump"), sole, thump * 0.45, 1.05 * vary(0.08), "lowpass", 1300 * hard, step, 0.006);
        if (tap) layer(pick("tap"), sole, tap * 0.3, 1.1 * vary(0.1), "lowpass", bright, step, 0.002);
        layer(pick("grit"), sole - 0.02, grit * vary(0.45), 1.15 * vary(0.12), "highpass", 1300, step, 0.03, 0.16);
      } else {
        layer(noise, at, thump * 3.4, 0.5, "lowpass", 260 * hard, step, 0.004, 0.07);
        layer(noise, sole, 0.3, 1, "bandpass", 1500, step, 0.02, 0.11);
      }
      if (wet) {
        // A plunge, then drops falling back
        layer(noise, at, 0.5, 0.7, "bandpass", 620 * vary(0.2), step, 0.02, 0.2);
        layer(noise, at + 0.05, 0.16, 1, "bandpass", 2400 * vary(0.2), step, 0.05, 0.34);
      }
      // Free the nodes once the echo has died away
      if (context instanceof AudioContext) setTimeout(() => { step.disconnect(); side.disconnect(); near.disconnect(); hall.disconnect(); }, 2500);
    },
  };
}
