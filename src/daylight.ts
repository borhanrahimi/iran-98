import * as T from "three";
import { CLOUDS } from "./environment/clouds";
import { NIGHT } from "./environment/night";
import { HAZE, SKY, SUN } from "./environment/sky";
import { WATER_LIGHT } from "./environment/water";
import type { IconName } from "./icons";
import type { Lighting } from "./lighting";

const { clamp, damp, smoothstep, degToRad } = T.MathUtils;

/** The opening light, the length of each half in real seconds (a minute passes in a second by day and in half of one at night), and the hours the clock key stops at. */
const START = 13.7, DAY_LENGTH = 600, NIGHT_LENGTH = 420;
const STOPS = [7.6, 13.7, 16.4, 21];
/** Shiraz in late December. At START this puts the sun exactly where the scene was painted. */
const LATITUDE = degToRad(30), DECLINATION = Math.asin(SUN.y * Math.sin(LATITUDE) - SUN.z * Math.cos(LATITUDE));
const SUNRISE = 7.05, SUNSET = 24 - SUNRISE;

type Mood = { at: number; haze: T.Color; middle: T.Color; zenith: T.Color; light: T.Color; power: number; sky: T.Color; ground: T.Color; fill: number; mirror: number; cloud: T.Color; shade: T.Color };
const mood = (at: number, haze: number, middle: number, zenith: number, light: number, power: number, sky: number, ground: number, fill: number, mirror: number, cloud: number, shade: number): Mood => ({
  at, power, fill, mirror, haze: new T.Color(haze), middle: new T.Color(middle), zenith: new T.Color(zenith), light: new T.Color(light),
  sky: new T.Color(sky), ground: new T.Color(ground), cloud: new T.Color(cloud), shade: new T.Color(shade),
});
/** Looks by height of the sun, from deep night to full day. */
const MOODS = [
  mood(-0.24, 0x24365f, 0x172650, 0x0c1637, 0xa9c0ff, 1.5, 0x86a0e6, 0x5a679c, 1.3, 0.12, 0x3c4d7c, 0x232f57),
  mood(-0.07, 0xb9708a, 0x6b5c9c, 0x2d3b7c, 0xffa06a, 0, 0xaaa4dc, 0x93748a, 1.25, 0.18, 0xd98a92, 0x5d5688),
  mood(0.07, 0xffbe8a, 0xd59aa6, 0x5b78bd, 0xffa45c, 2.9, 0xd6c4e2, 0xe6b498, 1.35, 0.27, 0xffd2a8, 0xb58ba6),
  mood(0.24, 0xe9e0dc, 0x96bbee, 0x4a88dc, 0xffd3a0, 4.1, 0xd9e0fa, 0xffd6b0, 1.12, 0.31, 0xfff3e2, 0xbfc6de),
  mood(0.42, 0xcfe2f5, 0x74b0f5, 0x3a84e4, 0xffeace, 4.75, 0xd8e4ff, 0xffdcb8, 1.12, 0.32, 0xffffff, 0xd3dff2),
];
/** Cloud cover as the weather turns, starting fair. Above 0.6 the sun begins to hide. */
const WEATHER = [0.3, 0.55, 0.95, 0.65, 0.2, 0.75, 0.4], TURN = 75;

/** Runs the clock: sun and moon, sky colours, light, lamps and clouds. */
export function createDaylight(scene: T.Scene, { sun, fill, aim }: Lighting) {
  const now = { ...MOODS[4], haze: HAZE, middle: SKY.middle, zenith: SKY.zenith, light: sun.color, sky: fill.color, ground: fill.groundColor, cloud: CLOUDS.lit, shade: CLOUDS.shade };
  const grey = new T.Color(), direction = new T.Vector3();
  let hour = START, weather = 0;

  function place(out: T.Vector3, angle: number, declination: number) {
    const east = -Math.cos(declination) * Math.sin(angle), pole = Math.cos(declination) * Math.cos(angle);
    return out.set(
      east, Math.sin(LATITUDE) * Math.sin(declination) + Math.cos(LATITUDE) * pole,
      -(Math.cos(LATITUDE) * Math.sin(declination) - Math.sin(LATITUDE) * pole),
    );
  }

  function paint() {
    const angle = degToRad((hour - 12) * 15);
    place(SKY.sun, angle, DECLINATION);
    // The moon crosses the summer sun's path while the real one is down
    place(SKY.moon, angle + Math.PI, 0.3);
    const height = SKY.sun.y;
    let i = 0;
    while (i < MOODS.length - 2 && height > MOODS[i + 1].at) i++;
    const a = MOODS[i], b = MOODS[i + 1], t = clamp((height - a.at) / (b.at - a.at), 0, 1);
    for (const key of ["haze", "middle", "zenith", "light", "sky", "ground", "cloud", "shade"] as const) now[key].lerpColors(a[key], b[key], t);
    for (const key of ["power", "fill", "mirror"] as const) now[key] = a[key] + (b[key] - a[key]) * t;

    // Overcast drains the colour from the sky and softens the sun
    const dull = smoothstep(CLOUDS.cover, 0.6, 0.95), tone = HAZE.r * 0.3 + HAZE.g * 0.5 + HAZE.b * 0.2;
    grey.setRGB(tone * 0.86, tone * 0.9, tone * 0.98);
    HAZE.lerp(grey, dull * 0.7);
    SKY.middle.lerp(grey, dull * 0.75);
    SKY.zenith.lerp(grey, dull * 0.6);
    CLOUDS.lit.lerp(grey, dull * 0.35);

    NIGHT.value = 1 - smoothstep(height, -0.1, 0.09);
    sun.intensity = now.power * (1 - 0.72 * dull);
    fill.intensity = now.fill * (1 + 0.12 * dull);
    scene.environmentIntensity = now.mirror;
    SKY.glow.setRGB(1, 0.75, 0.45).multiplyScalar((1 - dull) * smoothstep(height, -0.12, 0.05));
    WATER_LIGHT.value.copy(sun.color).multiplyScalar(0.62 * Math.min(1, sun.intensity / 4.75)).add(grey.copy(fill.color).multiplyScalar(0.42 * fill.intensity / 1.12));

    // Sunlight fades out before moonlight takes over the same lamp; neither drops so low that shadows cover the city
    direction.copy(height > -0.07 ? SKY.sun : SKY.moon);
    direction.y = Math.max(direction.y, 0.2);
    aim(direction.normalize());
  }

  paint();
  return {
    /** Hours since midnight. */
    get hour() { return hour; },
    get night() { return NIGHT.value; },
    /** Icon for the sky as it is now. */
    get sky(): IconName { return CLOUDS.cover > 0.72 ? "cloud" : NIGHT.value > 0.6 ? "moon" : CLOUDS.cover > 0.45 ? "fair" : "sun"; },
    get label() {
      const minutes = Math.floor(hour * 60 + 1e-6);
      return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
    },
    update(dt: number) {
      const day = hour > SUNRISE && hour < SUNSET;
      hour = (hour + dt * (day ? (SUNSET - SUNRISE) / DAY_LENGTH : (24 - SUNSET + SUNRISE) / NIGHT_LENGTH)) % 24;
      weather = (weather + dt / TURN) % WEATHER.length;
      CLOUDS.cover = damp(CLOUDS.cover, WEATHER[Math.floor(weather)], 0.09, dt);
      paint();
    },
    /** Jumps to the next of morning, afternoon, sunset and night. */
    skip() {
      hour = STOPS.find((stop) => stop > hour + 0.05) ?? STOPS[0];
      paint();
    },
    /** Sets the time and cover outright, for tests and pictures. */
    set(time: number, cover = CLOUDS.cover) {
      hour = time;
      CLOUDS.cover = cover;
      paint();
    },
    reset() {
      hour = START;
      weather = 0;
      CLOUDS.cover = WEATHER[0];
      paint();
    },
  };
}
