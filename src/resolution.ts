/** One way to draw: a share of full resolution, per side, and whether edges get four samples per pixel. */
export interface Quality { scale: number; fine: boolean }

/** From best to fastest. `until` is the frame time in seconds that is still good enough to stay there. */
const LEVELS: (Quality & { until: number })[] = [
  // Edge samples cost more than anything else on integrated graphics and are missed least
  { scale: 1, fine: true, until: 0.021 },
  { scale: 1, fine: false, until: 0.021 },
  { scale: 0.9, fine: false, until: 0.021 },
  { scale: 0.8, fine: false, until: 0.029 },
  { scale: 0.7, fine: false, until: Infinity },
];
/** Frames per reading, and the frame time that allows a better picture. */
const FRAMES = 40, FAST = 0.0185;
/** Seconds of smooth play before trying a better picture, and before retrying one that was too slow, twice as long after each failure. */
const PATIENCE = 6, RETRY = 45;

/** Trades sharpness for smoothness on slow machines. */
export function createResolution(apply: (quality: Quality) => void) {
  const times = new Float64Array(FRAMES);
  let count = 0, level = 0, smooth = 0, tooSlow = -1, sinceSlow = 0, retry = RETRY;
  return (dt: number) => {
    times[count++] = dt;
    sinceSlow += dt;
    if (count < FRAMES) return;
    count = 0;
    // The middle reading ignores single hitches, such as a model arriving
    const typical = times.sort()[FRAMES >> 1];
    smooth = typical < FAST ? smooth + typical * FRAMES : 0;
    if (typical > LEVELS[level].until) {
      if (level === tooSlow) retry *= 2;
      tooSlow = level++;
      sinceSlow = 0;
    } else if (smooth > PATIENCE && level > 0) {
      if (level - 1 <= tooSlow && sinceSlow < retry) return;
      level--;
      smooth = 0;
    } else return;
    apply(LEVELS[level]);
  };
}
