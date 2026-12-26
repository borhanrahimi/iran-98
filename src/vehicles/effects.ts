import * as T from "three";
import { DETAIL_LAYER, type Clock } from "../environment/kit";
import { NIGHT } from "../environment/night";
import type { Knock, Vehicle } from "./vehicle";

/** Puffs alive at once, and pieces of tyre mark kept on the road before the oldest is used again. */
const PUFFS = 44, MARKS = 360;
/** Seconds a tyre mark stays, and the length of one piece in meters. */
const STAY = 75, PIECE = 0.22;
/** Pieces flying or lying about after a crash, and the seconds they stay. */
const SHARDS = 72, LITTER = 14;

/** Soft round puffs that turn to the camera. The few numbers they need travel as uniforms, so nothing is uploaded per copy. */
function createSmoke(scene: T.Scene) {
  const geometry = new T.InstancedBufferGeometry(), quad = new T.PlaneGeometry(2, 2);
  geometry.index = quad.index;
  geometry.setAttribute("position", quad.getAttribute("position"));
  geometry.setAttribute("slot", new T.InstancedBufferAttribute(Float32Array.from({ length: PUFFS }, (_, i) => i), 1));
  geometry.instanceCount = PUFFS;
  const place = Array.from({ length: PUFFS }, () => new T.Vector4()), look = Array.from({ length: PUFFS }, () => new T.Vector2());
  const mesh = new T.Mesh(geometry, new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { place: { value: place }, look: { value: look }, night: NIGHT },
    vertexShader: /* glsl */ `
      uniform vec4 place[${PUFFS}];
      uniform vec2 look[${PUFFS}];
      attribute float slot;
      varying vec2 vSpot, vLook;
      void main() {
        int i = int(slot + 0.5);
        vSpot = position.xy;
        vLook = look[i];
        vec4 p = viewMatrix * vec4(place[i].xyz, 1.0);
        p.xy += position.xy * place[i].w;
        // Nearer than it is, so the road does not cut it
        p.z += place[i].w * 0.7;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      uniform float night;
      varying vec2 vSpot, vLook;
      void main() {
        float d = length(vSpot);
        // Two steps of shade keep it in the drawn style
        float turn = atan(vSpot.y, vSpot.x);
        float body = smoothstep(1.0, 0.15, d * (1.12 + 0.1 * sin(turn * 3.0 + vLook.y * 9.0) + 0.06 * sin(turn * 5.0)));
        float shade = 0.86 + 0.14 * smoothstep(-0.4, 0.3, vSpot.y - vSpot.x * 0.4);
        gl_FragColor = vec4(vec3(1.0, 0.98, 0.95) * vLook.x * shade * (1.0 - 0.82 * night), body * vLook.y);
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 5;
  mesh.layers.set(DETAIL_LAYER);
  scene.add(mesh);

  const puffs = Array.from({ length: PUFFS }, () => ({ age: 1, life: 1, size: 0, grow: 0, tone: 1, strength: 0, speed: new T.Vector3() }));
  let next = 0;
  return {
    get alive() { return mesh.visible; },
    puff(at: T.Vector3, vx: number, vy: number, vz: number, size: number, grow: number, life: number, tone: number, strength: number) {
      const p = puffs[next];
      Object.assign(p, { age: 0, life, size, grow, tone, strength });
      p.speed.set(vx, vy, vz);
      place[next].set(at.x, at.y, at.z, size);
      next = (next + 1) % PUFFS;
    },
    update(dt: number) {
      let alive = false;
      puffs.forEach((p, i) => {
        if (p.age >= p.life) { look[i].y = 0; return; }
        p.age += dt;
        const t = Math.min(1, p.age / p.life), slow = Math.exp(-2.2 * dt);
        p.speed.x *= slow;
        p.speed.z *= slow;
        place[i].x += p.speed.x * dt;
        place[i].y += p.speed.y * dt;
        place[i].z += p.speed.z * dt;
        place[i].w = p.size + p.grow * Math.sqrt(t);
        look[i].set(p.tone, p.strength * Math.min(1, t * 9) * (1 - t) ** 1.4);
        alive = true;
      });
      mesh.visible = alive;
    },
    clear() { for (const p of puffs) p.age = p.life; mesh.visible = false; },
  };
}

/** Rubber left on the road, as a ring of short flat pieces that fade with time. Only new pieces are uploaded. */
function createMarks(scene: T.Scene, clock: Clock) {
  const geometry = new T.BufferGeometry(), position = new T.BufferAttribute(new Float32Array(MARKS * 12), 3), wear = new T.BufferAttribute(new Float32Array(MARKS * 12).fill(-1e4), 3);
  for (const attribute of [position, wear]) attribute.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute("position", position);
  geometry.setAttribute("wear", wear);
  geometry.setIndex(Array.from({ length: MARKS }, (_, i) => [0, 1, 2, 2, 1, 3].map((k) => i * 4 + k)).flat());
  const mesh = new T.Mesh(geometry, new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10,
    uniforms: { time: clock, night: NIGHT },
    vertexShader: /* glsl */ `
      uniform float time;
      attribute vec3 wear;
      varying float vDark, vAcross;
      void main() {
        vDark = wear.x * clamp((wear.y + ${STAY.toFixed(1)} - time) / 12.0, 0.0, 1.0);
        vAcross = wear.z;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vDark, vAcross;
      void main() {
        // Tread leaves two darker lines
        float edge = smoothstep(1.0, 0.8, abs(vAcross)) * (0.7 + 0.3 * smoothstep(0.1, 0.5, abs(vAcross)));
        gl_FragColor = vec4(0.012, 0.012, 0.016, vDark * edge);
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.layers.set(DETAIL_LAYER);
  scene.add(mesh);
  type Track = { x: number; z: number; left: T.Vector2; right: T.Vector2; dark: number; on: boolean };
  const tracks = new Map<string, Track>();
  let next = 0, until = 0, laid = 0;
  return {
    get laid() { return laid; },
    /** Carries on the mark of one tyre, `wide` meters across, or ends it when `dark` is 0. */
    draw(tyre: string, x: number, y: number, z: number, wide: number, dark: number) {
      let track = tracks.get(tyre);
      if (!track) tracks.set(tyre, track = { x, z, left: new T.Vector2(), right: new T.Vector2(), dark: 0, on: false });
      if (dark <= 0) { track.on = false; return; }
      const dx = x - track.x, dz = z - track.z, far = Math.hypot(dx, dz);
      if (track.on && far < PIECE) return;
      if (!track.on || far > 2.5) {
        Object.assign(track, { x, z, dark: 0, on: true });
        track.left.setScalar(NaN);
        return;
      }
      // The mark lies across the way the tyre moves
      const ox = (-dz / far) * wide / 2, oz = (dx / far) * wide / 2;
      if (Number.isNaN(track.left.x)) {
        track.left.set(track.x + ox, track.z + oz);
        track.right.set(track.x - ox, track.z - oz);
      }
      const corners = [track.left.x, y, track.left.y, track.right.x, y, track.right.y, x + ox, y, z + oz, x - ox, y, z - oz];
      position.array.set(corners, next * 12);
      wear.array.set([track.dark, clock.value, -1, track.dark, clock.value, 1, dark, clock.value, -1, dark, clock.value, 1], next * 12);
      for (const attribute of [position, wear]) {
        attribute.addUpdateRange(next * 12, 12);
        attribute.needsUpdate = true;
      }
      next = (next + 1) % MARKS;
      laid++;
      until = clock.value + STAY;
      mesh.visible = true;
      track.left.set(x + ox, z + oz);
      track.right.set(x - ox, z - oz);
      Object.assign(track, { x, z, dark });
    },
    update() { if (mesh.visible && clock.value > until) mesh.visible = false; },
    clear() {
      wear.array.fill(-1e4);
      wear.needsUpdate = true;
      mesh.visible = false;
      tracks.clear();
      laid = 0;
    },
  };
}

/** Broken glass, flakes of paint and sparks. Each flies by itself in the shader, from where and when it was thrown. */
function createShards(scene: T.Scene, clock: Clock) {
  const geometry = new T.InstancedBufferGeometry(), shape = new T.PlaneGeometry(1, 1);
  geometry.index = shape.index;
  geometry.setAttribute("position", shape.getAttribute("position"));
  geometry.setAttribute("slot", new T.InstancedBufferAttribute(Float32Array.from({ length: SHARDS }, (_, i) => i), 1));
  geometry.instanceCount = SHARDS;
  const from = Array.from({ length: SHARDS }, () => new T.Vector4(0, 0, 0, -1e4)), way = Array.from({ length: SHARDS }, () => new T.Vector4()), base = { value: 0 };
  const mesh = new T.Mesh(geometry, new T.ShaderMaterial({
    side: T.DoubleSide, uniforms: { from: { value: from }, way: { value: way }, base, time: clock, night: NIGHT },
    vertexShader: /* glsl */ `
      uniform vec4 from[${SHARDS}];
      uniform vec4 way[${SHARDS}];
      uniform float time, base;
      attribute float slot;
      varying vec3 vTone;
      varying float vGlow;
      void main() {
        int i = int(slot + 0.5);
        float age = time - from[i].w, kind = way[i].w, spark = step(1.5, kind), life = mix(${LITTER.toFixed(1)}, 0.55, spark);
        // It falls, and what falls stays where it lands
        float land = (way[i].y + sqrt(max(0.0, way[i].y * way[i].y + 19.62 * (from[i].y - base)))) / 9.81, t = min(age, land);
        vec3 p = from[i].xyz + way[i].xyz * t;
        p.y = max(base + 0.012, p.y - 4.905 * t * t);
        float size = (0.022 + 0.03 * fract(slot * 0.37)) * step(0.0, age) * (1.0 - smoothstep(life * 0.8, life, age));
        float a = slot * 2.4 + t * (9.0 + fract(slot * 0.71) * 14.0), b = age < land ? a * 1.7 : 1.5708;
        vec3 u = vec3(cos(a), 0.0, sin(a)), v = vec3(-sin(a) * cos(b), sin(b), cos(a) * cos(b));
        if (age >= land) v = vec3(-sin(a), 0.0, cos(a));
        if (spark > 0.5) { u = normalize(way[i].xyz + vec3(0.0, -9.81 * t, 0.0)) * 3.2; v = normalize(cross(u, cameraPosition - p)) * 0.28; }
        vTone = kind < 0.5 ? vec3(0.55, 0.68, 0.70) * (0.8 + 0.5 * fract(slot * 0.53)) : spark > 0.5 ? vec3(1.0, 0.72, 0.28) : vec3(0.09, 0.09, 0.1);
        vGlow = spark;
        gl_Position = projectionMatrix * viewMatrix * vec4(p + (u * position.x + v * position.y) * size, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float night;
      varying vec3 vTone;
      varying float vGlow;
      void main() { gl_FragColor = vec4(vTone * mix(1.0 - 0.75 * night, 1.6, vGlow), 1.0); }`,
  }));
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.layers.set(DETAIL_LAYER);
  scene.add(mesh);
  let next = 0, until = 0;
  return {
    get alive() { return mesh.visible; },
    /** `kind`: 0 for glass, 1 for plastic and paint, 2 for a spark. */
    fling(x: number, y: number, z: number, vx: number, vy: number, vz: number, kind: number, floor = 0) {
      from[next].set(x, y, z, clock.value);
      base.value = floor;
      way[next].set(vx, vy, vz, kind);
      next = (next + 1) % SHARDS;
      until = clock.value + LITTER;
      mesh.visible = true;
    },
    update() { if (mesh.visible && clock.value > until) mesh.visible = false; },
    clear() { for (const slot of from) slot.w = -1e4; mesh.visible = false; },
  };
}

/** Exhaust, tyre smoke and tyre marks of the car being driven, and whatever flies off in a crash. */
export function createCarEffects(scene: T.Scene, clock: Clock) {
  const smoke = createSmoke(scene), marks = createMarks(scene, clock), shards = createShards(scene, clock), at = new T.Vector3();
  let due = 0, burn = 0, started = 0, steam = 0, dust = 0;
  const spread = (n: number) => (Math.random() - 0.5) * n;
  return {
    smoke, marks, shards,
    /** The engine catches: a few bigger puffs. */
    start() { started = 1; },
    clear() { smoke.clear(); marks.clear(); shards.clear(); },
    /** What a knock throws up: dust and splinters, or sparks along a wall. */
    knock({ kind, x, y, z, nx, nz, force }: Knock) {
      if (kind === "bump") return;
      const scrape = kind === "scrape", n = scrape ? 1 : Math.min(26, Math.round(force * 4.5));
      for (let i = 0; i < n; i++) {
        const out = scrape ? 0.8 : 0.5 + Math.random() * force * 0.45, along = spread(scrape ? 3 : 1.2 + force * 0.7);
        shards.fling(x + spread(0.3), y + spread(0.4), z + spread(0.3), nx * out - nz * along, 0.6 + Math.random() * (scrape ? 1.2 : 1 + force * 0.3), nz * out + nx * along, scrape || Math.random() < 0.25 ? 2 : force > 3 && Math.random() < 0.6 ? 0 : 1, y - 0.5);
      }
      if (!scrape && force > 1.5) for (let i = 0; i < Math.min(5, force); i++) smoke.puff(at.set(x + spread(0.4), y - 0.25 + Math.random() * 0.3, z + spread(0.4)), nx * 0.7 + spread(1.4), 0.3, nz * 0.7 + spread(1.4), 0.18, 0.7 + force * 0.06, 0.9 + Math.random() * 0.5, 0.72, 0.4);
    },
    /** A broken engine lets off steam, and black smoke when little of it is left. */
    fume(dt: number, car: Vehicle) {
      if (car.health > 0.62) return;
      const bad = 1 - car.health / 0.62;
      steam += (2.5 + 7 * bad) * dt;
      while (steam >= 1) {
        steam--;
        car.point(spread(0.7), car.spec.nose - 0.5 + spread(0.4), at).y += car.spec.boxes[0].top;
        smoke.puff(at, spread(0.3) + Math.sin(car.heading) * car.speed * 0.6, 0.75 + Math.random() * 0.4, spread(0.3) + Math.cos(car.heading) * car.speed * 0.6, 0.1, 0.5 + 0.6 * bad, 1.3 + Math.random() * 0.7, car.health < 0.25 ? 0.16 : 0.9 - 0.4 * bad, 0.3 + 0.35 * bad);
      }
    },
    update(dt: number, car: Vehicle | undefined) {
      if (car) {
        const { spec, speed, skid, heading, throttle } = car, sin = Math.sin(heading), cos = Math.cos(heading), { exhaust, axles, track } = spec, moving = Math.abs(speed);
        started = Math.max(0, started - dt * 0.9);
        // Thick when idling or pulling away; at speed the wind takes it
        const rate = (3.2 + 5 * throttle + 9 * started) * (1 - 0.55 * Math.min(1, moving / 12)) * (0.6 + 0.4 * exhaust.smoke);
        due += rate * dt;
        while (due >= 1) {
          due--;
          car.point(exhaust.x, exhaust.z, at).y += exhaust.y;
          const push = 0.75 + throttle * 0.8 + Math.random() * 0.3, drift = (Math.random() - 0.5) * 0.25;
          smoke.puff(at, sin * (speed * 0.35 - push) + cos * drift, 0.16 + Math.random() * 0.18, cos * (speed * 0.35 - push) - sin * drift, 0.045, 0.2 + 0.16 * throttle + 0.2 * started, 0.9 + Math.random() * 0.6,
            0.82 - 0.3 * exhaust.smoke * throttle, (0.26 + 0.2 * throttle + 0.2 * started) * exhaust.smoke);
        }
        const rubber = T.MathUtils.clamp((skid - 0.22) * 1.35, 0, 0.72) * (moving > 0.7 || Math.abs(car.slide) > 0.7 ? 1 : 0);
        for (const side of [-1, 1]) {
          car.point(side * track, axles[0], at);
          marks.draw("rear" + side, at.x, at.y - 0.004, at.z, 0.17, rubber);
          car.point(side * track, axles[1], at);
          marks.draw("front" + side, at.x, at.y - 0.004, at.z, 0.15, Math.abs(car.slide) > 1.6 ? rubber * 0.6 : 0);
        }
        burn += Math.max(0, skid - 0.4) * 44 * dt * Math.min(1, moving / 3);
        while (burn >= 1) {
          burn--;
          car.point((Math.random() < 0.5 ? -1 : 1) * track, axles[0] - 0.15, at).y += 0.1;
          smoke.puff(at, sin * speed * 0.3 + (Math.random() - 0.5), 0.35, cos * speed * 0.3 + (Math.random() - 0.5), 0.12, 0.75, 1.1 + Math.random() * 0.6, 0.95, 0.6);
        }
        // Lawns and earth fly up behind the wheels
        dust += car.rough > 0.5 ? Math.min(14, moving * 2.4) * dt : 0;
        while (dust >= 1) {
          dust--;
          car.point((Math.random() < 0.5 ? -1 : 1) * track, axles[0] - 0.25, at).y += 0.08;
          smoke.puff(at, spread(0.8), 0.45, spread(0.8), 0.14, 0.8, 0.9 + Math.random() * 0.5, 0.55, 0.42);
        }
      } else marks.draw("rear1", 0, 0, 0, 0, 0);
      smoke.update(dt);
      marks.update();
      shards.update();
    },
  };
}
