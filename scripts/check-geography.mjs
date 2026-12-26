import assert from "node:assert/strict";
import { createServer } from "vite";

/** Checks the projection and the compass relations of the real places, and prints where each landmark stands now and belongs. */
const server = await createServer({ server: { middlewareMode: true, hmr: false, watch: null, ws: false }, optimizeDeps: { noDiscovery: true } });
try {
  const { LANDMARKS: L, DISTRICTS: D, SCALE, metres, project } = await server.ssrLoadModule("/src/cities/shiraz/atlas.ts");
  const { valley } = await server.ssrLoadModule("/src/cities/shiraz/valley.ts");
  const at = ({ lat, lon }) => project(lat, lon), east = (a, b) => at(a)[0] > at(b)[0], north = (a, b) => at(a)[1] < at(b)[1];
  // A great-circle distance worked out separately must agree with the projection
  const far = (a, b) => { const r = Math.PI / 180, h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2; return 2 * 6371000 * Math.asin(Math.sqrt(h)); };
  for (const [a, b] of [[L.hafezieh, L.airport], [L.hafezieh, L.hotel], [L.hafezieh, L.mall]]) {
    const [ax, ay] = metres(a.lat, a.lon), [bx, by] = metres(b.lat, b.lon);
    assert(Math.abs(Math.hypot(ax - bx, ay - by) / far(a, b) - 1) < 0.006, "projection of " + b.name);
  }
  assert(north(D.goldasht, D.maaliabad) && !east(D.goldasht, D.maaliabad), "Goldasht lies above Maali Abad");
  assert(Math.hypot(at(D.goldasht)[0] - at(D.golestan)[0], at(D.goldasht)[1] - at(D.golestan)[1]) > 900, "Goldasht is not Shahrak Golestan");
  assert(north(L.quran, L.hafezieh) && north(L.hafezieh, L.bazaar) && !east(L.bazaar, L.hafezieh), "Quran Gate, Hafezieh, old town");
  assert(east(L.saadi, L.hafezieh) && !east(L.hotel, L.eram) && north(L.hotel, L.hafezieh), "Saadi east, hotel north-west");
  const now = (name) => valley.places.find((p) => p.name === name);
  console.log(`1 : ${SCALE}\n| Landmark | Latitude, longitude | OSM | In the game now (x, z) | Belongs at (x, z) | Off by |\n| --- | --- | --- | --- | --- | --- |`);
  for (const fix of Object.values(L)) {
    const [x, z] = at(fix), p = now(fix.name);
    console.log(`| ${fix.name} · ${fix.persian} | ${fix.lat}, ${fix.lon} | ${fix.osm} | ${p ? `${p.x.toFixed(0)}, ${p.z.toFixed(0)}` : "not built"} | ${x.toFixed(0)}, ${z.toFixed(0)} | ${p ? Math.hypot(p.x - x, p.z - z).toFixed(0) + " m" : ""} |`);
  }
  console.log("\n| District | Latitude, longitude | OSM | Belongs at (x, z) |\n| --- | --- | --- | --- |");
  for (const fix of Object.values(D)) console.log(`| ${fix.name} · ${fix.persian} | ${fix.lat}, ${fix.lon} | ${fix.osm} | ${at(fix).map((v) => v.toFixed(0)).join(", ")} |`);
  console.log("PASS");
} finally { await server.close(); }
