import { createServer } from "vite";
import { writeFileSync } from "node:fs";

const server = await createServer({ server: { middlewareMode: true, hmr: false, watch: null, ws: false }, optimizeDeps: { noDiscovery: true } });
try {
  const load = name => server.ssrLoadModule("/src/cities/shiraz/" + name + ".ts");
  const { mains, valley, RIVER, EXTENT, rounds } = await load("geography");
  const { streets } = await load("growth");
  const { streetMap } = await load("neighborhood");
  const { x0, x1, z0, z1 } = EXTENT;
  const points = line => line.map(p => p.map(Math.round).join(",")).join(" ");
  const stroke = (line, color, width) => `<polyline fill="none" stroke="${color}" stroke-width="${width}" points="${points(line)}"/>`;
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${z0} ${x1-x0} ${z1-z0}" style="background:#19222a">`,
    stroke(valley, "#567369", 4),
    stroke(RIVER.line, "#b17f51", 2 * RIVER.half),
    ...streets.map(w => stroke(w.line, "#8b9ba3", 2 * w.half)),
    ...mains.map(w => stroke(w.line, "#ede0c3", 2 * w.half)),
    ...streetMap.filter(item => item.kind === "road").map(item => `<polygon fill="#ede0c3" points="${points(item.points)}"/>`),
    ...rounds.map(({x,z,island,r}) => `<circle cx="${x}" cy="${z}" r="${(island+r)/2}" fill="#567369" stroke="#ede0c3" stroke-width="${r-island}"/>`),
    "</svg>"
  ];
  writeFileSync("docs/images/shiraz-roads.svg", svg.join("\n"));
} finally {
  await server.close();
}
