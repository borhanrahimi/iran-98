// Writes one GLB for every vehicle, shared by all cities, to public/models/vehicles. Run: node scripts/build-vehicles.mjs
// The game builds these vehicles from the same code, src/vehicles/fleet.ts, classics.ts and javanan.ts. Edit the code, not the GLBs.
// Two exceptions, which this script leaves alone: peugeot-206.glb is modelled in Blender by scripts/author-206.py, and nissan-patrol.glb comes from scripts/build-patrol.mjs.
import { writeFileSync } from "node:fs";
import { BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial, Object3D, Vector3 } from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { createServer } from "vite";

// The exporter expects a browser
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then(result => { this.result = result; this.onloadend(); }); }
};

// Badges are drawn on a canvas; the models go without them
const pen = new Proxy({}, { get: (_, key) => key === "measureText" ? () => ({ width: 10 }) : () => ({ addColorStop() {} }), set: () => true });
globalThis.document ??= { createElement: () => ({ getContext: () => pen, style: {} }) };

/** Surfaces by their gloss, and lamps by what they do. */
const LAMPS = [, ["Lens", 0.12], ["Tail", 0.14], ["Indicator", 0.15], ["Indicator", 0.15], ["Board", 0.5]];
const surface = (gloss, lamp) => lamp ? LAMPS[lamp] : gloss < 0.24 ? ["Chrome", 0.22] : gloss < 0.5 ? ["Paint", 0.3] : gloss < 0.85 ? ["Trim", 0.7] : ["Matte", 0.95];
const SIDES = 2;

/** Splits the one-piece body into its wheels and surfaces, as nodes that turn about their hubs. */
function unpack(name, body, glass) {
  const root = new Object3D(), { attributes: { position, normal, color, uv, hub } } = body, groups = new Map(), materials = new Map();
  root.name = name;
  for (let i = 0; i < position.count; i += 3) {
    const kind = hub.getW(i), wheel = kind > 0.5 && kind < 2.5, at = wheel ? [hub.getX(i), hub.getY(i), hub.getZ(i)] : [0, 0, 0];
    const [skin, roughness] = surface(uv.getX(i), Math.round(uv.getY(i)));
    // Motorcycles have one wheel at each end, long buses may have more
    const place = !wheel ? "Body" : `Wheel${kind > 1.5 ? "F" : "R"}${Math.abs(at[0]) < 0.05 ? "" : at[0] > 0 ? "L" : "R"}`, key = `${place} ${skin} ${at}`;
    if (!groups.has(key)) groups.set(key, { place, skin, roughness, at, faces: [] });
    groups.get(key).faces.push(i);
  }
  const nodes = new Map();
  for (const { place, skin, roughness, at, faces } of groups.values()) {
    const slot = `${place} ${at}`;
    if (!nodes.has(slot)) {
      const node = new Object3D();
      node.name = place;
      node.position.set(...at);
      nodes.set(slot, node);
      root.add(node);
    }
    const geometry = new BufferGeometry(), points = new Float32Array(faces.length * 9), normals = new Float32Array(faces.length * 9), paints = new Uint16Array(faces.length * 12), n = new Vector3();
    faces.forEach((from, f) => {
      for (let k = 0; k < 3; k++) {
        const to = f * 3 + k, i = from + k;
        points.set([position.getX(i) - at[0], position.getY(i) - at[1], position.getZ(i) - at[2]], to * 3);
        n.fromBufferAttribute(normal, i);
        normals.set((n.lengthSq() ? n.normalize() : n.set(0, 1, 0)).toArray(), to * 3);
        paints.set([...[color.getX(i), color.getY(i), color.getZ(i)].map(v => Math.round(Math.min(1, Math.max(0, v)) * 65535)), 65535], to * 4);
      }
    });
    geometry.setAttribute("position", new BufferAttribute(points, 3));
    geometry.setAttribute("normal", new BufferAttribute(normals, 3));
    geometry.setAttribute("color", new BufferAttribute(paints, 4, true));
    if (!materials.has(skin)) materials.set(skin, new MeshStandardMaterial({ name: skin, roughness, metalness: 0, vertexColors: true, side: SIDES }));
    const mesh = new Mesh(mergeVertices(geometry, 1e-4), materials.get(skin));
    mesh.name = `${place}_${skin}`;
    nodes.get(slot).add(mesh);
  }
  if (glass) {
    const panes = new Mesh(mergeVertices(glass.clone(), 1e-4), new MeshStandardMaterial({ name: "Glass", color: 0x40506a, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.44, side: SIDES }));
    panes.name = "Glass";
    root.add(panes);
  }
  return root;
}

const server = await createServer({ server: { middlewareMode: true, hmr: false, watch: null, ws: false }, optimizeDeps: { noDiscovery: true } });
try {
  const load = path => server.ssrLoadModule(path);
  const { buildTraffic, KINDS } = await load("/src/vehicles/fleet.ts");
  const { buildPaykan } = await load("/src/vehicles/classics.ts"), { buildJavanan } = await load("/src/vehicles/javanan.ts");
  const { Parts } = await load("/src/vehicles/coachwork.ts");
  const { traffic } = await load("/src/cities/shiraz/traffic.ts");
  const { parkedCars } = await load("/src/cities/shiraz/neighborhood.ts");
  // Each in the colour it has in the city, without its driver
  const seen = new Map();
  for (const { kind, paint } of [...traffic.drivers, ...parkedCars()]) if (!seen.has(kind)) seen.set(kind, paint);
  const missing = Object.keys(KINDS).filter(kind => !seen.has(kind));
  if (missing.length) throw Error("not in the city: " + missing);
  const jobs = [["paykan", new Parts().absorb(buildPaykan()).build()], ["javanan", new Parts().absorb(buildJavanan(0x0a3d2c)).build()]];
  for (const [kind, paint] of seen) {
    const { shell, panes } = buildTraffic(kind, paint, true);
    jobs.push([kind, { body: shell.geometry, glass: panes?.geometry }]);
  }
  let total = 0;
  for (const [kind, { body, glass }] of jobs.sort(([a], [b]) => a < b ? -1 : 1)) {
    const data = Buffer.from(await new GLTFExporter().parseAsync(unpack(kind, body, glass), { binary: true }));
    writeFileSync(new URL(`../public/models/vehicles/${kind}.glb`, import.meta.url), data);
    total += data.length;
    console.log(`${kind}.glb: ${body.attributes.position.count / 3} triangles, ${(data.length / 1024).toFixed(0)} KB`);
  }
  console.log(`${jobs.length} vehicles, ${(total / 1048576).toFixed(1)} MB`);
} finally {
  await server.close();
}
