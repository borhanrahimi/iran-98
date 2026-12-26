import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { createServer } from "vite";

/**
 * Turns OpenStreetMap and elevation data into src/cities/shiraz/survey.json, all in game metres.
 *   node scripts/import-geography.mjs --fetch   downloads the sources into .cache/geography first
 *   node scripts/import-geography.mjs           works offline from that folder
 * Map data © OpenStreetMap contributors, ODbL. Elevation: Terrain Tiles on AWS (SRTM and others).
 */
const CACHE = ".cache/geography", OUT = "src/cities/shiraz/survey.json", ZOOM = 11, TILES = { x0: 1321, x1: 1324, y0: 846, y1: 848 };
const file = (name) => path.join(CACHE, name);
if (process.argv.includes("--fetch")) {
  fs.mkdirSync(CACHE, { recursive: true });
  const save = async (name, url, options) => {
    const answer = await fetch(url, { ...options, headers: { "User-Agent": "geography-import/1.0" }, signal: AbortSignal.timeout(180000) });
    if (!answer.ok) throw Error(`${url}: ${answer.status}`);
    fs.writeFileSync(file(name), Buffer.from(await answer.arrayBuffer()));
  };
  const tiles = [];
  for (let x = TILES.x0; x <= TILES.x1; x++) for (let y = TILES.y0; y <= TILES.y1; y++) tiles.push(save(`${x}-${y}.png`, `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${ZOOM}/${x}/${y}.png`));
  await Promise.all(tiles);
  // One after the other: the server allows few questions at a time
  for (const name of ["roads", "water"]) await save(`${name}.json`, "https://overpass-api.de/api/interpreter", { method: "POST", body: new URLSearchParams({ data: fs.readFileSync(`data/shiraz/${name}.overpassql`, "utf8") }) });
}
const server = await createServer({ server: { middlewareMode: true, hmr: false, watch: null, ws: false }, optimizeDeps: { noDiscovery: true } });
const { project, ORIGIN, SCALE } = await server.ssrLoadModule("/src/cities/shiraz/atlas.ts").finally(() => server.close());
const read = (name) => JSON.parse(fs.readFileSync(file(name), "utf8")).elements;
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// Roads --------------------------------------------------------------------------------------------------------------------
const nodes = new Map(), RANK = { trunk: 1, motorway: 1, primary: 1, secondary: 1.1, tertiary: 1.3 };
const nodeAt = (p) => { const key = `${p.lat},${p.lon}`; let n = nodes.get(key); if (!n) nodes.set(key, (n = { at: project(p.lat, p.lon), to: [] })); return n; };
for (const { geometry, tags } of read("roads.json")) for (let i = 1; i < geometry.length; i++) {
  const a = nodeAt(geometry[i - 1]), b = nodeAt(geometry[i]), long = far(a.at, b.at), link = tags.highway.endsWith("_link"), cost = long * (link ? 1.5 : RANK[tags.highway]);
  a.to.push({ n: b, cost, long, name: tags.name ?? "" }); b.to.push({ n: a, cost, long, name: tags.name ?? "" });
}
const all = [...nodes.values()];
/** Crossings by name, roughly where they lie in the game; each moves to the nearest point of the real network. */
const { junctions: seeds, roads: wanted } = JSON.parse(fs.readFileSync("data/shiraz/arterials.json", "utf8"));
const junctions = Object.fromEntries(Object.entries(seeds).map(([name, at]) => {
  const n = all.reduce((a, b) => (far(b.at, at) < far(a.at, at) ? b : a));
  if (far(n.at, at) > 25) throw Error(`${name}: no road within 25 m`);
  return [name, n];
}));
/** Shortest way over the network. Pieces that carry the name of the road count for less. */
function route(from, to, name) {
  const best = new Map([[from, 0]]), back = new Map(), heap = [[0, from]];
  const push = (item) => { let i = heap.push(item) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; for (let i = 0; ;) { let k = 2 * i + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[i][0] <= heap[k][0]) break; [heap[i], heap[k]] = [heap[k], heap[i]]; i = k; } } return top; };
  while (heap.length) {
    const [d, n] = pop();
    if (n === to) break;
    if (d > best.get(n)) continue;
    for (const e of n.to) { const next = d + e.cost * (name && e.name.includes(name) ? 0.55 : 1); if (next < (best.get(e.n) ?? Infinity)) { best.set(e.n, next); back.set(e.n, n); push([next, e.n]); } }
  }
  if (!back.has(to)) throw Error("no way");
  const line = [to.at];
  for (let n = to; n !== from; ) line.push((n = back.get(n)).at);
  return line.reverse();
}
function simplify(line, room) {
  if (line.length < 3) return line;
  const [a, b] = [line[0], line.at(-1)], l = far(a, b) || 1; let worst = 0, at = 0;
  line.forEach((p, i) => { const d = Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / l; if (d > worst) { worst = d; at = i; } });
  return worst < room ? [a, b] : [...simplify(line.slice(0, at + 1), room).slice(0, -1), ...simplify(line.slice(at), room)];
}
const tidy = (line) => line.map((p) => p.map((v) => Math.round(v * 10) / 10));
const roads = wanted.map(({ via, find, ...road }) => {
  const line = via.slice(1).flatMap((name, i) => {
    const [a, b] = [junctions[via[i]], junctions[name]];
    if (!a || !b) throw Error(`${road.name}: ${via[i]} or ${name} is not a crossing`);
    const piece = route(a, b, find), long = piece.slice(1).reduce((sum, p, k) => sum + far(p, piece[k]), 0);
    if (long > 1.6 * far(a.at, b.at) + 30) console.warn(`${road.name}: ${via[i]} to ${name} takes ${long.toFixed(0)} m for ${far(a.at, b.at).toFixed(0)} m`);
    return simplify(piece, 3).slice(i ? 1 : 0);
  });
  return { ...road, line: tidy(line) };
});

// Water and runways ---------------------------------------------------------------------------------------------------------
const water = new Map(read("water.json").map((e) => [e.id, e.geometry?.map(({ lat, lon }) => project(lat, lon))]));
const join = (ids) => tidy(simplify(ids.flatMap((id) => { if (!water.get(id)) throw Error(`way ${id} is missing`); return water.get(id); }), 2));
const river = join([26270763, 1214501555, 26270783, 129840921]), runways = [23054419, 23054420].map((id) => join([id]));

// Elevation -----------------------------------------------------------------------------------------------------------------
function png(name) {
  const data = fs.readFileSync(file(name)), parts = []; let wide = 0, high = 0, depth = 0;
  for (let at = 8; at < data.length;) { const long = data.readUInt32BE(at), type = data.toString("latin1", at + 4, at + 8), body = data.subarray(at + 8, at + 8 + long); if (type === "IHDR") { wide = body.readUInt32BE(0); high = body.readUInt32BE(4); depth = { 2: 3, 6: 4 }[body[9]]; if (body[8] !== 8 || !depth || body[12]) throw Error(`${name}: unexpected kind of PNG`); } if (type === "IDAT") parts.push(body); at += long + 12; }
  const raw = zlib.inflateSync(Buffer.concat(parts)), row = wide * depth, out = Buffer.alloc(row * high);
  for (let y = 0; y < high; y++) for (let x = 0; x < row; x++) {
    const v = raw[y * (row + 1) + 1 + x], a = x < depth ? 0 : out[y * row + x - depth], b = y ? out[(y - 1) * row + x] : 0, c = x < depth || !y ? 0 : out[(y - 1) * row + x - depth], p = a + b - c, [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
    out[y * row + x] = v + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][raw[y * (row + 1)]];
  }
  return (x, y) => { const o = y * row + x * depth; return out[o] * 256 + out[o + 1] + out[o + 2] / 256 - 32768; };
}
const tiles = new Map(), tile = (x, y) => { const key = `${x}-${y}`; if (!tiles.has(key)) tiles.set(key, png(`${key}.png`)); return tiles.get(key); };
function height(lat, lon) {
  const n = 256 * 2 ** ZOOM, px = ((lon + 180) / 360) * n - 0.5, py = ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n - 0.5, i = Math.floor(px), k = Math.floor(py), at = (x, y) => tile(x >> 8, y >> 8)(x & 255, y & 255), a = px - i, b = py - k;
  return (at(i, k) * (1 - a) + at(i + 1, k) * a) * (1 - b) + (at(i, k + 1) * (1 - a) + at(i + 1, k + 1) * a) * b;
}
/** Back from the game to a latitude and longitude, by a few steps of correction. */
function unproject(x, z) { let lat = ORIGIN.lat, lon = ORIGIN.lon; for (let i = 0; i < 5; i++) { const [px, pz] = project(lat, lon); lon += ((x - px) * SCALE) / 96800; lat -= ((z - pz) * SCALE) / 110850; } return [lat, lon]; }
const cell = 32, x0 = -2176, z0 = -2304, columns = 101, rows = 129, base = height(ORIGIN.lat, ORIGIN.lon), heights = new Int16Array(columns * rows);
for (let k = 0; k < rows; k++) for (let i = 0; i < columns; i++) heights[k * columns + i] = Math.round((height(...unproject(x0 + i * cell, z0 + k * cell)) - base) / SCALE * 10);

fs.writeFileSync(OUT, JSON.stringify({
  note: "Written by scripts/import-geography.mjs; do not edit. Map data © OpenStreetMap contributors, ODbL 1.0. Elevation: Terrain Tiles on AWS.",
  roads, river, runways,
  /** Tenths of a game metre above the tomb of Hafez, 16-bit little endian, row by row from the north-west. */
  relief: { x: x0, z: z0, cell, columns, rows, base: Math.round(base), heights: Buffer.from(heights.buffer).toString("base64") },
}) + "\n");
console.log(`${roads.length} roads, ${roads.reduce((n, { line }) => n + line.length, 0)} points; river ${river.length} points; heights ${Math.min(...heights) / 10} to ${Math.max(...heights) / 10} m, Hafezieh at ${base.toFixed(0)} m; ${(fs.statSync(OUT).size / 1024).toFixed(0)} kB`);
