/** Gear changes: top speed of each gear in m/s. */
const GEARS = [4.2, 7.6, 11, 16];
const IDLE = 820, SHIFT = 4100;

/** One loop of eight turns of the crank: sixteen uneven little explosions. */
export function explosions(context: BaseAudioContext, firing: number) {
  const beats = 16, length = Math.round((beats / firing) * context.sampleRate), buffer = context.createBuffer(1, length, context.sampleRate), data = buffer.getChannelData(0);
  const cylinders = [1, 0.84, 1.08, 0.91];
  for (let b = 0; b < beats; b++) {
    const start = Math.round((b / beats) * length), force = cylinders[b % 4] * (0.93 + Math.random() * 0.14);
    for (let i = 0, n = Math.round(length / beats * 1.8); i < n; i++) {
      const t = i / context.sampleRate, thump = Math.exp(-t / 0.0052) * Math.sin(2 * Math.PI * 88 * t + 0.5), crack = Math.exp(-t / 0.0042) * (Math.random() * 2 - 1) * 0.85;
      data[(start + i) % length] += force * (thump + crack);
    }
  }
  return buffer;
}

/**
 * Four-stroke engine. Explosions speed up with the crank, while the resonances of the exhaust and the body stay where
 * they are, which is what makes it sound like a car and not like a synthesizer.
 */
export function createEngine(context: BaseAudioContext, output: AudioNode, noise: AudioBuffer) {
  const base = 40, level = context.createGain(), source = context.createBufferSource(), open = context.createBiquadFilter();
  level.gain.value = 0;
  level.connect(output);
  open.type = "lowpass";
  open.Q.value = 0.4;
  open.connect(level);
  source.buffer = explosions(context, base);
  source.loop = true;
  const band = (type: BiquadFilterType, frequency: number, q: number, loud: number) => {
    const filter = context.createBiquadFilter(), gain = context.createGain();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    gain.gain.value = loud;
    source.connect(filter).connect(gain).connect(open);
    return { filter, gain, frequency, loud };
  };
  const pipe = band("bandpass", 98, 1.1, 0.95), box = band("bandpass", 235, 1.3, 1.7), panel = band("bandpass", 560, 1.2, 1.25), bark = band("highpass", 1300, 0.5, 0.16);
  source.start();
  // Fan, belts and air through the filter
  const whirr = context.createBufferSource(), air = context.createBiquadFilter(), breath = context.createGain();
  whirr.buffer = noise;
  whirr.loop = true;
  air.type = "bandpass";
  air.Q.value = 0.8;
  breath.gain.value = 0;
  whirr.connect(air).connect(breath).connect(output);
  whirr.start();

  let rpm = 0, gear = 0, change = 0, running = false, flare = 0, time = 0, load = 0;
  /** The starter motor turns the engine over. */
  function crank() {
    const now = context.currentTime, motor = context.createOscillator(), gain = context.createGain(), tone = context.createBiquadFilter(), labour = context.createOscillator(), depth = context.createGain();
    motor.type = "sawtooth";
    motor.frequency.value = 178;
    labour.frequency.value = 9.5;
    depth.gain.value = 34;
    labour.connect(depth).connect(motor.frequency);
    tone.type = "bandpass";
    tone.frequency.value = 900;
    tone.Q.value = 0.9;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.04);
    gain.gain.setValueAtTime(0.24, now + 0.5);
    gain.gain.linearRampToValueAtTime(0.0001, now + 0.62);
    motor.connect(tone).connect(gain).connect(output);
    for (const voice of [motor, labour]) { voice.start(now); voice.stop(now + 0.7); }
    motor.onended = () => gain.disconnect();
  }

  return {
    get rpm() { return rpm; },
    get gear() { return gear + 1; },
    /** `pitch` is the character of the car: below 1 for bigger, slower engines. */
    update(dt: number, on: boolean, speed: number, throttle: number, pitch: number) {
      const now = context.currentTime, v = Math.abs(speed);
      time += dt;
      if (on && !running) { crank(); flare = -0.62; rpm = 260; gear = 0; }
      running = on;
      flare += dt;
      const lit = on && flare > 0;
      if (lit) {
        if (gear < GEARS.length - 1 && v > GEARS[gear] * 0.94) { gear++; change = 0.28; }
        else if (gear && v < GEARS[gear - 1] * 0.62) { gear--; change = 0.16; }
        change = Math.max(0, change - dt);
        const drive = change ? 0 : throttle, rolling = IDLE + (SHIFT - IDLE) * (v / GEARS[gear]) * (gear ? 0.96 : 0.9);
        // The clutch slips while pulling away; the engine hunts a little when idling
        const goal = Math.max(IDLE + 28 * Math.sin(time * 7.1) * Math.sin(time * 2.3) + 1100 * drive * Math.max(0, 1 - v / 3.2), rolling) + 1300 * Math.exp(-flare * 4.5);
        rpm += (goal - rpm) * (1 - Math.exp(-(change ? 11 : 8) * dt));
        load += (drive - load) * (1 - Math.exp(-10 * dt));
      } else {
        rpm *= Math.exp(-3 * dt);
        load *= Math.exp(-8 * dt);
      }
      // Two explosions per turn in a four-cylinder
      source.playbackRate.setTargetAtTime(Math.max(0.12, rpm / 30 / base) * (0.75 + 0.25 * pitch), now, 0.03);
      const revs = Math.min(1, rpm / 4400);
      for (const { filter, frequency } of [pipe, box, panel, bark]) filter.frequency.setTargetAtTime(frequency * (0.45 + 0.55 * pitch), now, 0.2);
      panel.gain.gain.setTargetAtTime(panel.loud * (0.5 + 0.9 * load + 0.5 * revs), now, 0.06);
      bark.gain.gain.setTargetAtTime(bark.loud * (0.4 + 2.4 * load * revs), now, 0.06);
      open.frequency.setTargetAtTime(950 + 1300 * revs + 2200 * load, now, 0.06);
      level.gain.setTargetAtTime(lit ? 0.19 + 0.07 * revs + 0.06 * load : 0, now, lit ? 0.05 : 0.12);
      air.frequency.setTargetAtTime(700 + 1900 * revs, now, 0.08);
      breath.gain.setTargetAtTime(lit ? 0.006 + 0.03 * revs * (0.5 + load) : 0, now, 0.08);
    },
  };
}
