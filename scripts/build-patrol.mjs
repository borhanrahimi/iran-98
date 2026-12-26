// Makes art/vehicles/nissan-patrol.blend and public/models/vehicles/nissan-patrol.glb from src/vehicles/patrol.ts. Run: node scripts/build-patrol.mjs
// This overwrites the Blender file. After editing that by hand, export it with: node scripts/build-patrol.mjs --export
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { BufferAttribute, Mesh, MeshStandardMaterial, Object3D, PlaneGeometry } from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { createServer } from "vite";

const blender = process.env.BLENDER ?? "C:/Program Files/Blender Foundation/Blender 4.5/blender.exe";
const local = path => fileURLToPath(new URL("../" + path, import.meta.url));
const run = (...args) => {
  const { status, stdout, stderr } = spawnSync(blender, ["-b", ...args], { encoding: "utf8" });
  const lines = `${stdout}\n${stderr}`.split("\n");
  console.log(lines.filter(line => /^(nissan-patrol|Error|Traceback|\w*Error)/.test(line)).join("\n"));
  if (status) throw Error(lines.slice(-25).join("\n"));
};
if (!existsSync(blender)) throw Error("Blender not found. Set BLENDER to its program file.");

/** Cuts the four side doors with the tool the game uses, and hangs each on a node at its hinge. */
function cutSideDoors(root, cutDoor, spec, TONES) {
  const own = new Map();
  root.traverse(node => { if (node.isMesh) own.set(node.material, node.material.name); });
  for (const [material, tone] of own) material.name = TONES[tone].game;
  const doors = [];
  for (const rear of [false, true]) for (const side of [1, -1]) doors.push([`Door${rear ? "R" : "F"}${side > 0 ? "L" : "R"}`, cutDoor(root, spec, { side, rear })]);
  for (const [material, tone] of own) material.name = tone;
  for (const [name, leaf] of doors) {
    // The linings `cutDoor` adds are for cars without cards of their own
    const groups = new Map();
    for (const { geometry, material } of [...leaf.children]) if (own.has(material)) groups.set(material, [...groups.get(material) ?? [], geometry]);
    leaf.name = name;
    leaf.clear();
    for (const [material, list] of groups) {
      const mesh = new Mesh(mergeGeometries(list), material);
      mesh.name = `${name}_${material.name}`;
      leaf.add(mesh);
    }
  }
}

if (process.argv.includes("--export")) run(local("art/vehicles/nissan-patrol.blend"), "--python-exit-code", "1", "-P", local("scripts/author-patrol.py"), "--", "--export");
else {
  globalThis.FileReader ??= class { readAsArrayBuffer(blob) { blob.arrayBuffer().then(result => { this.result = result; this.onloadend(); }); } };
  const server = await createServer({ server: { middlewareMode: true, hmr: false, watch: null, ws: false }, optimizeDeps: { noDiscovery: true } }), folder = mkdtempSync(join(tmpdir(), "patrol-"));
  try {
    const { buildPatrol, PATROL_PAINTS, PATROL_PLATES, TONES } = await server.ssrLoadModule("/src/vehicles/patrol.ts"), { cutDoor } = await server.ssrLoadModule("/src/vehicles/door.ts"), { GARAGE } = await server.ssrLoadModule("/src/vehicles/garage.ts");
    const root = buildPatrol(PATROL_PAINTS.navy);
    root.name = "NissanPatrol";
    cutSideDoors(root, cutDoor, GARAGE.patrol, TONES);
    // Blender gives the plates their picture
    const paper = new MeshStandardMaterial({ name: "Plate", roughness: 0.5 });
    for (const [end, at] of Object.entries(PATROL_PLATES)) {
      const node = new Object3D(), plate = new Mesh(new PlaneGeometry(0.5, 0.1094), paper);
      node.name = end === "front" ? "PlateFront" : "PlateRear";
      node.position.set(...at);
      if (end === "back") node.rotation.y = Math.PI;
      plate.name = node.name + "_Plate";
      // Pictures in a GLB start at the top
      const { uv } = plate.geometry.attributes;
      for (let i = 0; i < 4; i++) uv.setY(i, 1 - uv.getY(i));
      node.add(plate);
      root.add(node);
    }
    root.traverse(node => {
      if (!node.isMesh || node.material === paper) return;
      const { geometry } = node;
      for (const name of Object.keys(geometry.attributes)) if (name !== "position" && name !== "normal") geometry.deleteAttribute(name);
      const { array } = geometry.getAttribute("normal"), whole = new Float32Array(array.length);
      for (let i = 0; i < array.length; i += 3) { const n = Math.hypot(array[i], array[i + 1], array[i + 2]); whole.set(n > 1e-6 ? [array[i] / n, array[i + 1] / n, array[i + 2] / n] : [0, 1, 0], i); }
      geometry.setAttribute("normal", new BufferAttribute(whole, 3));
      node.geometry = mergeVertices(geometry, 1e-4);
    });
    const raw = join(folder, "raw.glb");
    writeFileSync(raw, Buffer.from(await new GLTFExporter().parseAsync(root, { binary: true })));
    run("--factory-startup", "--python-exit-code", "1", "-P", local("scripts/author-patrol.py"), "--", raw, local("art/vehicles/patrol-plate.png"));
  } finally {
    rmSync(folder, { recursive: true, force: true });
    await server.close();
  }
}

// What came out, read back from the file itself
const file = readFileSync(local("public/models/vehicles/nissan-patrol.glb")), json = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString());
const triangles = json.nodes.reduce((sum, { mesh }) => sum + (mesh === undefined ? 0 : json.meshes[mesh].primitives.reduce((n, { indices }) => n + json.accessors[indices].count / 3, 0)), 0);
console.log(`nissan-patrol.glb: ${triangles} triangles, ${json.nodes.length} nodes, ${json.materials.length} materials, ${(file.length / 1024).toFixed(0)} KB`);
if (triangles < 15000 || triangles > 30000) throw Error("outside the budget of 15,000 to 30,000 triangles");
