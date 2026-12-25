/** All sound is synthesized, so the game ships no audio files. It starts with the first key or click. */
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
  let walked = 0, chirp = 2;

  return {
    get muted() { return muted; },
    toggle() {
      muted = !muted;
      live?.master.gain.setTargetAtTime(muted ? 0 : 0.5, live.context.currentTime, 0.05);
    },
    pause(on: boolean) { live?.master.gain.setTargetAtTime(on || muted ? 0 : 0.5, live.context.currentTime, 0.05); },
    /** A car door swinging open, or falling shut. */
    door(shut: boolean) { live?.thud(shut); },
    /** `indoors` runs from 0 in the street to 1 inside the bazaar. */
    update(dt: number, { step, speed, engine, growl: pitch, horn, indoors, night, impact, wet }: { step: number; speed: number; engine: boolean; growl: number; horn: boolean; indoors: number; night: number; impact: number; wet: boolean }) {
      if (!live) return;
      const { context, motor, low, growl, beep, crowd, footstep, bird, cricket } = live, now = context.currentTime;
      const v = Math.abs(speed), gear = Math.min(4, Math.floor(v / 4)), revs = engine ? 46 + (v - gear * 3.2) * 9 : 40;
      for (const [i, voice] of motor.entries()) voice.frequency.setTargetAtTime(revs * pitch * [1, 2.01][i], now, 0.08);
      low.frequency.setTargetAtTime(260 + v * 45, now, 0.1);
      growl.gain.setTargetAtTime(engine ? 0.1 + v * 0.006 : 0, now, 0.12);
      beep.gain.setTargetAtTime(engine && horn ? 0.12 : 0, now, 0.01);
      crowd.gain.setTargetAtTime(indoors * 0.16, now, 0.5);
      walked += step;
      const stride = step / Math.max(dt, 1e-3) > 3.6 ? 1.75 : 0.86;
      if (walked > stride) {
        walked %= stride;
        footstep(stride > 1.2 ? 0.34 : 0.22, indoors, wet);
      }
      if (impact > 1) footstep(Math.min(0.7, 0.2 + impact * 0.05), indoors, wet);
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
  const growl = gain(0), low = filter("lowpass", 300, 1, growl), motor = [tone("sawtooth", 46, low), tone("square", 92, low)];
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

  function footstep(loud: number, indoors: number, wet: boolean) {
    const now = context.currentTime, source = context.createBufferSource(), level = gain(0);
    source.buffer = noise;
    source.connect(filter("bandpass", (wet ? 1150 : 520) + Math.random() * 260, 0.9, level));
    level.gain.setValueAtTime(loud, now);
    level.gain.exponentialRampToValueAtTime(0.001, now + (wet ? 0.24 : 0.09) + indoors * 0.12);
    source.start(now, Math.random() * 1.5, 0.35);
    source.onended = () => level.disconnect();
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
  return { context, master, motor, low, growl, beep, crowd, footstep, thud, bird, cricket };
}
