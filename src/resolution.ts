/** Frames per reading, and the frame times in seconds that lower or allow a higher resolution. */
const FRAMES = 40, SLOW = 0.03, FAST = 0.0185;
const STEP = 0.1, LOWEST = 0.7;
/** Seconds of smooth play before trying a sharper picture, and before retrying one that was too slow. */
const PATIENCE = 6, RETRY = 45;

/** Trades sharpness for smoothness on slow machines. `apply` receives a share of full resolution, per side. */
export function createResolution(apply: (scale: number) => void) {
  const times = new Float64Array(FRAMES);
  let count = 0, scale = 1, smooth = 0, tooSlow = Infinity, sinceSlow = 0;
  return (dt: number) => {
    times[count++] = dt;
    sinceSlow += dt;
    if (count < FRAMES) return;
    count = 0;
    // The middle reading ignores single hitches, such as a model arriving
    const typical = times.sort()[FRAMES >> 1];
    smooth = typical < FAST ? smooth + typical * FRAMES : 0;
    if (typical > SLOW && scale > LOWEST) {
      tooSlow = scale;
      sinceSlow = 0;
      scale = Math.max(LOWEST, Math.round((scale - STEP) * 10) / 10);
    } else if (smooth > PATIENCE && scale < 1) {
      const next = Math.min(1, Math.round((scale + STEP) * 10) / 10);
      if (next >= tooSlow && sinceSlow < RETRY) return;
      scale = next;
      smooth = 0;
    } else return;
    apply(scale);
  };
}
