import * as T from "three";
import { BEHIND, random } from "./kit";
import { SHADE } from "./overcast";

/** Share of the sky covered, 0 to 1, and the two flat tones of the clouds. `daylight.ts` changes them. */
export const CLOUDS = { cover: 0.3, lit: new T.Color(0xffffff), shade: new T.Color(0xc4d3ea) };

const COUNT = 30, SPAN = 330, DRIFT = 1.7;

/** Faceted puffs that drift over the city, cut from the same low-poly cloth as the trees. */
export function buildClouds(scene: T.Scene, sun: T.Vector3) {
  const rnd = random(1398);
  const cover = { value: CLOUDS.cover }, blown = { value: 0 };
  // The drift runs in the shader: uploading new positions every frame would stall the graphics driver
  const material = new T.ShaderMaterial({
    uniforms: { lit: { value: CLOUDS.lit }, shade: { value: CLOUDS.shade }, sun: { value: sun }, cover, blown },
    vertexShader: /* glsl */ `
      uniform float cover, blown;
      // Position at the start and size; then turn, rank and pace
      attribute vec4 start;
      attribute vec3 habit;
      varying vec3 vNormal;
      const float SPAN = ${SPAN.toFixed(1)};
      void main() {
        // What leaves the sky on one side comes back on the other, wherever the eye is
        vec3 spot = vec3(mod(start.x + blown * habit.z - cameraPosition.x + SPAN, SPAN * 2.0) - SPAN, start.y, mod(start.z - cameraPosition.z + SPAN, SPAN * 2.0) - SPAN);
        // Clouds swell in and shrink away, one after another as the cover changes and at the rim of the sky
        float size = start.w * (1.0 - smoothstep(SPAN * 0.78, SPAN, length(spot.xz))) * smoothstep(habit.y, habit.y + 0.15, cover * 1.15);
        float c = cos(habit.x), s = sin(habit.x);
        mat3 turn = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
        vNormal = turn * normal;
        spot.xz += cameraPosition.xz;
        gl_Position = projectionMatrix * viewMatrix * vec4(turn * position * size + spot, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 lit, shade, sun;
      varying vec3 vNormal;
      void main() {
        float facing = dot(normalize(vNormal), normalize(sun + vec3(0.0, 0.55, 0.0)));
        gl_FragColor = vec4(mix(shade, lit, smoothstep(-0.55, 0.35, facing)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const shapes = [0, 1, 2].map(() => puff(rnd));
  const each = COUNT / shapes.length;
  shapes.forEach((shape, k) => {
    const start: number[] = [], habit: number[] = [];
    for (let i = k; i < COUNT; i += shapes.length) {
      // Sunflower spacing keeps them apart in any wind
      const turn = i * 2.39996, reach = SPAN * Math.sqrt((i + 0.6) / COUNT);
      start.push(Math.cos(turn) * reach, 62 + rnd() * 52, Math.sin(turn) * reach, 1.1 + rnd() * 1.1);
      habit.push(rnd() * 6, ((i * 7) % COUNT) / COUNT, 0.8 + rnd() * 0.4);
    }
    const geo = new T.InstancedBufferGeometry().copy(shape as T.InstancedBufferGeometry);
    geo.instanceCount = each;
    geo.setAttribute("start", new T.InstancedBufferAttribute(new Float32Array(start), 4));
    geo.setAttribute("habit", new T.InstancedBufferAttribute(new Float32Array(habit), 3));
    const mesh = new T.Mesh(geo, material);
    mesh.name = `Clouds ${k}`;
    mesh.frustumCulled = false;
    mesh.renderOrder = BEHIND.mountains;
    scene.add(mesh);
  });
  return (dt: number) => {
    blown.value += dt * DRIFT;
    cover.value = CLOUDS.cover;
    // Their shadows race over the streets; under a closed sky there are none to tell apart
    SHADE.x = blown.value * -0.03;
    SHADE.y = blown.value * 0.008;
    SHADE.z = 0.62 * T.MathUtils.smoothstep(CLOUDS.cover, 0.1, 0.45) * (1 - T.MathUtils.smoothstep(CLOUDS.cover, 0.7, 0.95));
  };
}

/** One cloud, about 40 m long, with a flat base. */
function puff(rnd: () => number) {
  const position: number[] = [];
  const lumps = 7;
  for (let i = 0; i < lumps; i++) {
    const t = (i / (lumps - 1)) * 2 - 1, r = (9.5 - 5 * t * t) * (0.8 + rnd() * 0.35);
    const ball = new T.IcosahedronGeometry(r, 1), p = ball.getAttribute("position");
    for (let k = 0; k < p.count; k++) {
      const y = p.getY(k);
      position.push(p.getX(k) + t * 17, (y < 0 ? y * 0.22 : y * 0.8), p.getZ(k) + Math.sin(i * 2.4) * 5);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  geo.computeVertexNormals();
  return geo;
}
