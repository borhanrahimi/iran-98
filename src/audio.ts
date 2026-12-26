import { createEngine, explosions } from "./vehicles/engine";
import { createFootsteps, type Surface } from "./footsteps";

/** Everything but the footsteps is synthesized. Sound starts with the first key or click. */
export function createAudio() {
  let muted = false, live: ReturnType<typeof build> | undefined;
  const start = () => {
    try {
      live ??= build();
      void live.context.resume();
    } catch (error) {
      console.warn("Sound unavailable", error);
    }
    if (live) for (const event of ["keydown", "pointerdown"]) window.removeEventListener(event, start);
  };
  for (const event of ["keydown", "pointerdown"]) window.addEventListener(event, start);
  let chirp = 2, syllable = 0, murmuring = false;

  return {
    get muted() { return muted; },
    toggle() {
      muted = !muted;
      live?.master.gain.setTargetAtTime(muted ? 0 : 0.5, live.context.currentTime, 0.05);
    },
    pause(on: boolean) { live?.master.gain.setTargetAtTime(on || muted ? 0 : 0.5, live.context.currentTime, 0.05); },
    /** Somebody else's step, `far` meters away and `pan` to the right, -1 to 1. */
    passer(surface: Surface, tread: number, far: number, pan: number, indoors: number) {
      const loud = 0.75 / (1 + (far / 2.6) ** 2);
      if (loud > 0.03) live?.steps.play(surface, tread, indoors, false, undefined, loud, pan);
    },
    /** The nearest few vehicles are heard. Each keeps its voice while it stays among them. */
    traffic(cars: { id: number; far: number; pan: number; speed: number; pitch: number }[], indoors: number, dt: number) {
      if (!live) return;
      const { passing, context: { currentTime: now } } = live, near = cars.sort((a, b) => a.far - b.far).slice(0, passing.length).filter(({ far }) => far < 45);
      for (const voice of passing) if (!near.some(({ id }) => id === voice.id)) voice.id = -1;
      for (const { id } of near) if (!passing.some((voice) => voice.id === id)) passing.find((voice) => voice.id < 0)!.id = id;
      for (const voice of passing) {
        const car = near.find(({ id }) => id === voice.id);
        if (!car) { voice.level.gain.setTargetAtTime(0, now, 0.12); continue; }
        // Higher while it comes closer, lower once it has passed
        const closing = voice.last === car.id && dt > 0 ? Math.max(-9, Math.min(9, (voice.far - car.far) / dt)) : 0;
        voice.last = car.id;
        voice.far = car.far;
        voice.pan.pan.setTargetAtTime(car.pan, now, 0.08);
        voice.motor.playbackRate.setTargetAtTime((0.62 + (0.5 * (car.speed % 4.4)) / 4.4 + car.speed * 0.045) * car.pitch * (1 + closing / 90), now, 0.12);
        voice.road.gain.setTargetAtTime(car.speed * 0.05, now, 0.1);
        voice.level.gain.setTargetAtTime(((1 - indoors) * 0.3) / (1 + (car.far / 5.5) ** 2), now, 0.09);
      }
    },
    /** Somebody talking nearby: a soft murmur without words, higher for women and children. */
    speak(who: { far: number; pan: number; high: number } | undefined, dt: number) {
      if (!live) return;
      const { speech, context: { currentTime: now } } = live;
      syllable -= dt;
      if (!who) { if (murmuring) speech.level.gain.setTargetAtTime(0, now, 0.06); murmuring = false; return; }
      murmuring = true;
      if (syllable > 0) return;
      const pause = Math.random() < 0.14, length = 0.1 + Math.random() * 0.11, loud = pause ? 0 : 0.075 / (1 + (who.far / 3) ** 2);
      syllable = pause ? 0.3 : length;
      speech.pan.pan.setTargetAtTime(who.pan, now, 0.05);
      speech.voice.frequency.setTargetAtTime(112 * who.high * (0.9 + Math.random() * 0.26), now, 0.035);
      speech.low.frequency.setTargetAtTime((320 + Math.random() * 380) * (0.8 + 0.2 * who.high), now, 0.03);
      speech.high.frequency.setTargetAtTime((950 + Math.random() * 1150) * (0.8 + 0.2 * who.high), now, 0.03);
      speech.level.gain.setTargetAtTime(loud, now, 0.018);
      speech.level.gain.setTargetAtTime(loud * 0.25, now + length * 0.65, 0.02);
    },
    /** A driver out of patience. */
    hoot(far: number, pan: number, pitch: number, indoors: number) { if (far < 60) live?.hoot((0.16 * (1 - 0.8 * indoors)) / (1 + (far / 9) ** 2), pan, pitch); },
    /** A car door swinging open, or falling shut. */
    door(shut: boolean) { live?.thud(shut); },
    /** Metal, and glass when it was hard. `force` is the change of speed in m/s. */
    crash(force: number) { live?.crash(Math.min(1, 0.18 + force / 8)); },
    /** Wheels over an edge. */
    bump(force: number) { live?.knock(Math.min(0.9, 0.12 + force * 0.14), 95, 0.16); },
    /** Three turns of a ratchet and the bonnet falling shut. */
    repair() { live?.ratchet(); },
    /**
     * `tread` is how firmly a shoe came down this frame, or 0, and `skid` how much the tyres slide, 0 to 1.
     * `indoors` runs from 0 in the street to 1 inside the bazaar.
     */
    update(dt: number, { tread, surface, speed, engine: on, throttle, growl: pitch, skid, scrape, rough, horn, indoors, night, impact, wet, wind }: { tread: number; surface(): Surface; speed: number; engine: boolean; throttle: number; growl: number; skid: number; scrape: number; rough: number; horn: boolean; indoors: number; night: number; impact: number; wet: boolean; wind: number }) {
      if (!live) return;
      const { context, engine, beep, crowd, steps, squeal, rubber, road, texture, grind, bird, cricket, breeze, whistle } = live, now = context.currentTime;
      const v = Math.abs(speed);
      engine.update(dt, on, speed, throttle, pitch);
      beep.gain.setTargetAtTime(on && horn ? 0.12 : 0, now, 0.01);
      crowd.gain.setTargetAtTime(indoors * 0.16, now, 0.5);
      breeze.gain.setTargetAtTime(0.045 * wind * wind * (1 - 0.85 * indoors), now, 0.4);
      whistle.frequency.setTargetAtTime(260 + 380 * wind, now, 0.5);
      squeal.gain.setTargetAtTime(skid * 0.2, now, skid ? 0.05 : 0.09);
      // The road hums on asphalt and rattles on stone and earth
      road.gain.setTargetAtTime(on ? Math.min(1, v / 14) * (0.05 + 0.22 * rough) : 0, now, 0.1);
      texture.frequency.setTargetAtTime(160 + v * 16 + 260 * rough, now, 0.12);
      grind.gain.setTargetAtTime(scrape * 0.3, now, scrape ? 0.02 : 0.07);
      rubber.frequency.setTargetAtTime(760 + v * 22, now, 0.1);
      // Both feet come down after a jump, one just behind the other
      if (impact > 1) for (const late of [0, 0.035]) steps.play(surface(), Math.min(1.5, 0.35 + impact * 0.13), indoors, wet, now + late);
      else if (tread) steps.play(surface(), tread, indoors, wet);
      chirp -= dt;
      if (chirp < 0) {
        chirp = 1.5 + Math.random() * 5;
        if (Math.random() > indoors) night > 0.6 ? cricket() : bird();
      }
    },
  };
}

function build() {
  const context = new AudioContext(), master = context.createGain();
  master.gain.value = 0.5;
  master.connect(context.destination);
  const noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate), data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const gain = (value: number, to: AudioNode = master) => {
    const node = context.createGain();
    node.gain.value = value;
    node.connect(to);
    return node;
  };
  const filter = (type: BiquadFilterType, frequency: number, q: number, to: AudioNode) => {
    const node = context.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = q;
    node.connect(to);
    return node;
  };
  const tone = (type: OscillatorType, frequency: number, to: AudioNode) => {
    const node = context.createOscillator();
    node.type = type;
    node.frequency.value = frequency;
    node.connect(to);
    node.start();
    return node;
  };
  const engine = createEngine(context, master, noise);
  // Passing vehicles: the same firing engine as the player's car, muffled, over the rush of the tyres
  const firing = explosions(context, 40);
  const passing = [0, 1, 2].map((i) => {
    const pan = context.createStereoPanner();
    pan.connect(master);
    const level = gain(0, pan), motor = context.createBufferSource(), rush = context.createBufferSource(), road = gain(0, level);
    motor.buffer = firing;
    rush.buffer = noise;
    motor.loop = rush.loop = true;
    motor.connect(filter("bandpass", 230, 0.7, gain(1.5, level)));
    motor.connect(filter("lowpass", 900, 0.4, gain(0.35, level)));
    rush.connect(filter("bandpass", 620, 0.6, road));
    motor.start(0, i * 0.11);
    rush.start(0, i * 0.7);
    return { pan, level, motor, road, id: -1, last: -1, far: 0 };
  });
  // One voice, two formants
  const mouthPan = context.createStereoPanner();
  mouthPan.connect(master);
  const said = gain(0, mouthPan), voice = context.createOscillator(), low = filter("bandpass", 450, 4, said), high = filter("bandpass", 1500, 6, gain(0.45, said));
  voice.type = "sawtooth";
  voice.connect(low);
  voice.connect(high);
  voice.start();
  const speech = { pan: mouthPan, level: said, voice, low, high };
  /** Two short notes from one horn. */
  function hoot(loud: number, side: number, pitch: number) {
    const now = context.currentTime, pan = context.createStereoPanner(), level = gain(0, pan), soft = filter("lowpass", 1500, 0.8, level), small = pitch > 1.4;
    pan.pan.value = side;
    pan.connect(master);
    const voices = (small ? [520, 655] : [392, 494]).map((frequency) => {
      const voice = context.createOscillator();
      voice.type = "sawtooth";
      voice.frequency.value = frequency;
      voice.connect(soft);
      voice.start(now);
      voice.stop(now + 0.9);
      return voice;
    });
    for (const [from, to] of small ? [[0, 0.09], [0.16, 0.3]] : [[0, 0.13], [0.24, 0.62]]) {
      level.gain.setTargetAtTime(loud, now + from, 0.012);
      level.gain.setTargetAtTime(0, now + to, 0.02);
    }
    voices[0].onended = () => pan.disconnect();
  }
  const beep = gain(0);
  tone("square", 415, filter("lowpass", 1600, 1, beep));
  tone("square", 523, filter("lowpass", 1600, 1, beep));

  // Bazaar murmur: voices suggested by two wavering bands of noise
  const crowd = gain(0);
  for (const [band, rate] of [[340, 0.9], [720, 1.7]]) {
    const level = gain(0.5, crowd), wobble = context.createGain(), source = context.createBufferSource();
    wobble.gain.value = 0.35;
    wobble.connect(level.gain);
    tone("sine", rate, wobble);
    source.buffer = noise;
    source.loop = true;
    source.connect(filter("bandpass", band, 1.6, level));
    source.start();
  }

  // Gusts of wind rise in pitch as they rise in strength
  const breeze = gain(0), whistle = filter("bandpass", 400, 0.7, breeze), air = context.createBufferSource();
  air.buffer = noise;
  air.loop = true;
  air.connect(whistle);
  air.start();

  // Tyres sing on a narrow, slightly wavering band
  const squeal = gain(0), rubber = filter("bandpass", 800, 9, squeal), tyres = context.createBufferSource();
  tyres.buffer = noise;
  tyres.loop = true;
  tyres.connect(rubber);
  tyres.connect(filter("bandpass", 1650, 6, gain(0.4, squeal)));
  tyres.start();

  // Tyres rolling, and bodywork dragged along a wall
  const road = gain(0), texture = filter("bandpass", 240, 0.6, road), grind = gain(0);
  tyres.connect(texture);
  tyres.connect(filter("bandpass", 2300, 2.2, grind));
  tyres.connect(filter("bandpass", 480, 3, gain(1.6, grind)));

  const steps = createFootsteps(context, master);

  /** A burst of noise around a pitch, dying away. */
  function burst(loud: number, type: BiquadFilterType, pitch: number, q: number, long: number, late = 0) {
    const now = context.currentTime + late, source = context.createBufferSource(), level = gain(0);
    source.buffer = noise;
    source.connect(filter(type, pitch, q, level));
    level.gain.setValueAtTime(loud, now);
    level.gain.exponentialRampToValueAtTime(0.0008, now + long);
    source.start(now, Math.random(), long + 0.05);
    source.onended = () => level.disconnect();
  }
  /** A dull blow that drops in pitch. */
  function knock(loud: number, pitch: number, long: number) {
    const now = context.currentTime, voice = context.createOscillator(), level = gain(0);
    voice.frequency.setValueAtTime(pitch, now);
    voice.frequency.exponentialRampToValueAtTime(pitch * 0.4, now + long);
    voice.connect(level);
    level.gain.setValueAtTime(loud, now);
    level.gain.exponentialRampToValueAtTime(0.001, now + long);
    voice.start(now);
    voice.stop(now + long);
    voice.onended = () => level.disconnect();
  }
  function crash(hard: number) {
    knock(hard, 120, 0.3);
    burst(hard * 1.1, "lowpass", 420 + 900 * hard, 0.8, 0.2 + 0.25 * hard);
    // Sheet metal rings a little off key
    for (const [pitch, late] of [[610, 0], [1130, 0.02], [1740, 0.05]]) burst(hard * 0.55, "bandpass", pitch * (0.9 + Math.random() * 0.2), 14, 0.16 + 0.3 * hard, late);
    if (hard > 0.5) for (let i = 0; i < 7; i++) burst(0.1 * hard, "bandpass", 4200 + Math.random() * 3600, 18, 0.07 + Math.random() * 0.1, 0.05 + Math.random() * 0.45);
  }
  function ratchet() {
    for (let i = 0; i < 12; i++) burst(0.14, "bandpass", 2600, 6, 0.03, Math.floor(i / 4) * 0.3 + (i % 4) * 0.045);
    burst(0.8, "lowpass", 210, 2, 0.25, 0.95);
  }

  function thud(shut: boolean) {
    const now = context.currentTime, source = context.createBufferSource(), level = gain(0);
    source.buffer = noise;
    source.connect(filter(shut ? "lowpass" : "bandpass", shut ? 190 : 1500, shut ? 2 : 3, level));
    level.gain.setValueAtTime(shut ? 0.9 : 0.12, now);
    level.gain.exponentialRampToValueAtTime(0.001, now + (shut ? 0.22 : 0.07));
    source.start(now, Math.random() * 1.5, 0.35);
    source.onended = () => level.disconnect();
  }

  function bird() {
    const now = context.currentTime, level = gain(0), voice = context.createOscillator(), pitch = 2300 + Math.random() * 1500;
    voice.connect(level);
    for (let i = 0, n = 2 + Math.floor(Math.random() * 3); i < n; i++) {
      const t = now + i * 0.14;
      voice.frequency.setValueAtTime(pitch, t);
      voice.frequency.exponentialRampToValueAtTime(pitch * 1.35, t + 0.05);
      voice.frequency.exponentialRampToValueAtTime(pitch * 0.9, t + 0.1);
      level.gain.setValueAtTime(0.0001, t);
      level.gain.exponentialRampToValueAtTime(0.02, t + 0.03);
      level.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    }
    voice.start(now);
    voice.stop(now + 0.8);
    voice.onended = () => level.disconnect();
  }
  function cricket() {
    const now = context.currentTime, level = gain(0), voice = context.createOscillator();
    voice.frequency.value = 4100 + Math.random() * 500;
    voice.connect(level);
    for (let i = 0; i < 9; i++) {
      const t = now + Math.floor(i / 3) * 0.32 + (i % 3) * 0.045;
      level.gain.setValueAtTime(0.0001, t);
      level.gain.linearRampToValueAtTime(0.008, t + 0.012);
      level.gain.linearRampToValueAtTime(0.0001, t + 0.034);
    }
    voice.start(now);
    voice.stop(now + 1.1);
    voice.onended = () => level.disconnect();
  }
  return { context, master, passing, hoot, speech, engine, beep, crowd, steps, squeal, rubber, road, texture, grind, knock, crash, ratchet, thud, bird, cricket, breeze, whistle };
}
