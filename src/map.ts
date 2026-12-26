import type { Vector3 } from "three";
import type { City, Ground } from "./cities/city";
import { iconElement, paintIcon, type IconName } from "./icons";
import { createNavigator, lengthOf } from "./navigation";

type XZ = [x: number, z: number];
/** What the maps show besides the city itself. */
export interface MapState {
  pos: Vector3;
  heading: number;
  /** Camera direction; the corner map turns with it. */
  yaw: number;
  driving: boolean;
  objective?: { position: { x: number; z: number } };
}

const PAINT: Record<Ground, string> = {
  paved: "#3a3e43", road: "#6d7278", building: "#23262a", house: "#2b2f34", garden: "#4a4a40", park: "#2f5236", water: "#2d6f86", landmark: "#c9ae78", bazaar: "#9a6a3a",
};
/** Roads at least this many meters wide are main roads and stand out. */
const MAIN = 8.5, MAIN_PAINT = "#c3c7cb";
const LAND = "#1c1f22", GOAL = "#f5b82e";
const SIZE = 220, SCALE = 2.4;

/** The corner radar and the full-screen map. Both draw the same outlines, places and route. */
export function createMaps(city: City) {
  const navigate = createNavigator(city);
  const shapes = city.map.map(({ kind, points }) => {
    const path = new Path2D();
    for (const [x, z] of points) path.lineTo(x, z);
    path.closePath();
    const xs = points.map(([x]) => x), zs = points.map(([, z]) => z);
    // Average width: the area over half the outline
    let area = 0, round = 0;
    points.forEach(([x, z], i) => { const [u, v] = points[(i + 1) % points.length]; area += x * v - u * z; round += Math.hypot(u - x, v - z); });
    const main = kind === "road" && Math.abs(area) / round >= MAIN;
    return { main, kind, path, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  });
  const chart = city.chart?.();
  const radar = document.createElement("canvas");
  radar.id = "map";
  radar.width = radar.height = SIZE * 2;
  const screen = document.createElement("div"), sheet = document.createElement("canvas"), list = document.createElement("ul");
  screen.id = "bigmap";
  screen.hidden = true;
  const side = document.createElement("section"), title = document.createElement("h1"), help = document.createElement("p");
  title.textContent = `${city.name.toUpperCase()} · ${city.persian}`;
  help.textContent = "Click · Set waypoint\nClick it again · Remove\nDrag · Move    Wheel · Zoom\nM or Esc · Close";
  const toggle = document.createElement("button");
  toggle.textContent = "Hide destinations";
  toggle.setAttribute("aria-expanded", "true");
  toggle.onclick = () => {
    title.hidden = list.hidden = help.hidden = !list.hidden;
    side.classList.toggle("collapsed", list.hidden);
    toggle.textContent = list.hidden ? "Destinations" : "Hide destinations";
    toggle.setAttribute("aria-expanded", String(!list.hidden));
  };
  side.append(toggle, title, list, help);
  if (city.credit) { const credit = document.createElement("small"); credit.textContent = city.credit; screen.append(credit); }
  screen.append(sheet, side);
  document.body.append(radar, screen);
  const small = radar.getContext("2d")!, big = sheet.getContext("2d")!;

  let waypoint: XZ | undefined, state: MapState | undefined, route: XZ[] = [], measured = 0;
  let routedFrom: XZ = [Infinity, 0], routedTo = "";
  let centre: XZ = [0, 0], zoom = 4, drawn = "";

  for (const place of city.places) {
    const item = document.createElement("li"), go = document.createElement("button");
    go.append(iconElement(place.icon), `${place.name} · ${place.persian}`);
    go.addEventListener("click", () => {
      waypoint = [place.x, place.z];
      centre = [place.x, place.z];
      refresh();
    });
    item.append(go);
    list.append(item);
  }

  /** Marks a clicked spot, or the nearest place to it that can be walked to. */
  function mark(spot: XZ) {
    const way = state && navigate([state.pos.x, state.pos.z], spot);
    waypoint = way?.at(-1) ?? spot;
  }

  /** Drops what has been passed of the marked way. False once the traveller has left it. */
  function follow(x: number, z: number) {
    let far = Infinity, at = 0;
    for (let i = 0; i + 1 < Math.min(route.length, 12); i++) {
      const [ax, az] = route[i], dx = route[i + 1][0] - ax, dz = route[i + 1][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), gap = Math.hypot(ax + dx * t - x, az + dz * t - z);
      if (gap < far - 0.01) [far, at] = [gap, i];
    }
    if (at) route.splice(1, at);
    return far < 6;
  }

  /** Finds the way again once the traveller or the destination has moved. */
  function plan() {
    if (!state) return;
    const { pos, objective, driving } = state;
    if (waypoint && Math.hypot(waypoint[0] - pos.x, waypoint[1] - pos.z) < 3.5) waypoint = undefined;
    const goal: XZ | undefined = waypoint ?? (objective && [objective.position.x, objective.position.z]);
    if (!goal) {
      route = [];
      measured = 0;
      routedTo = "";
      return;
    }
    const to = `${goal[0].toFixed(0)} ${goal[1].toFixed(0)} ${driving}`;
    // Along the way the next stretch is looked at again now and then; far off it, at once
    const moved = Math.hypot(pos.x - routedFrom[0], pos.z - routedFrom[1]);
    if (to !== routedTo || moved > 60 || (moved > 2 && !follow(pos.x, pos.z))) {
      routedTo = to;
      routedFrom = [pos.x, pos.z];
      route = navigate(routedFrom, goal, driving);
    }
    if (route.length) route[0] = [pos.x, pos.z];
    measured = lengthOf(route);
  }

  /** Everything within `reach` meters across and down from a point. */
  function ground(c: CanvasRenderingContext2D, x: number, z: number, wide: number, deep: number, lined: boolean) {
    if (chart) c.drawImage(chart.image, chart.x, chart.z, chart.width, chart.depth);
    for (const { main, kind, path, x0, x1, z0, z1 } of shapes) {
      if (x1 < x - wide || x0 > x + wide || z1 < z - deep || z0 > z + deep) continue;
      c.fillStyle = main ? MAIN_PAINT : PAINT[kind];
      c.fill(path);
      if (kind !== "house" || !lined) continue;
      c.strokeStyle = "#454a51";
      c.lineWidth = 0.35;
      c.stroke(path);
    }
  }

  function trace(c: CanvasRenderingContext2D, width: number) {
    if (route.length < 2) return;
    c.lineJoin = c.lineCap = "round";
    c.beginPath();
    for (const [x, z] of route) c.lineTo(x, z);
    c.strokeStyle = "#1b1d1f99";
    c.lineWidth = width * 1.7;
    c.stroke();
    c.strokeStyle = GOAL;
    c.lineWidth = width;
    c.stroke();
  }

  const diamond = (c: CanvasRenderingContext2D, x: number, y: number, r: number, paint: string) => {
    c.beginPath();
    for (const [dx, dy] of [[0, -r], [r, 0], [0, r], [-r, 0]]) c.lineTo(x + dx, y + dy);
    c.closePath();
    c.fillStyle = paint;
    c.strokeStyle = "#1b1d1f";
    c.lineWidth = r / 5;
    c.fill();
    c.stroke();
  };
  const arrow = (c: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number) => {
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    c.beginPath();
    for (const [dx, dy] of [[0, -1], [0.75, 0.84], [0, 0.46], [-0.75, 0.84]]) c.lineTo(dx * r, dy * r);
    c.closePath();
    c.fillStyle = "#fff";
    c.strokeStyle = "#1b1d1f";
    c.lineWidth = r / 7;
    c.fill();
    c.stroke();
    c.restore();
  };
  const badge = (c: CanvasRenderingContext2D, x: number, y: number, r: number, icon: IconName) => {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = "#1b1d1fdd";
    c.fill();
    c.strokeStyle = "#ffffff59";
    c.lineWidth = r / 12;
    c.stroke();
    paintIcon(c, icon, x, y, r * 1.28);
  };

  function drawRadar({ pos, heading, yaw, driving, objective }: MapState) {
    // Driving needs to see further ahead
    const k = SCALE * 2 * (driving ? 0.72 : 1), cos = Math.cos(yaw), sin = Math.sin(yaw), c = small;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = LAND;
    c.fillRect(0, 0, SIZE * 2, SIZE * 2);
    c.translate(SIZE, SIZE);
    c.rotate(yaw);
    c.scale(k, k);
    c.translate(-pos.x, -pos.z);
    ground(c, pos.x, pos.z, (SIZE * Math.SQRT2) / k, (SIZE * Math.SQRT2) / k, true);
    trace(c, 11 / k);
    c.setTransform(1, 0, 0, 1, 0, 0);
    /** Screen position, held at the edge for anything out of view. */
    const pin = (x: number, z: number, margin: number, hold = true): XZ | undefined => {
      const dx = (x - pos.x) * k, dz = (z - pos.z) * k, px = dx * cos - dz * sin, py = dx * sin + dz * cos;
      const fit = Math.min(1, (SIZE - margin) / Math.max(Math.abs(px), Math.abs(py), 1));
      if (hold || fit === 1) return [SIZE + px * fit, SIZE + py * fit];
    };
    for (const { x, z, icon } of city.places) {
      const spot = pin(x, z, 28, false);
      if (spot) badge(c, ...spot, 21, icon);
    }
    if (objective) diamond(c, ...pin(objective.position.x, objective.position.z, 32)!, 20, GOAL);
    if (waypoint) diamond(c, ...pin(...waypoint, 32)!, 20, GOAL);
    const [nx, ny] = [SIZE + (SIZE - 26) * clampUnit(sin, cos), SIZE - (SIZE - 26) * clampUnit(cos, sin)];
    c.font = "600 28px system-ui";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.lineWidth = 7;
    c.strokeStyle = "#1b1d1f";
    c.fillStyle = "#e8eaed";
    c.strokeText("N", nx, ny);
    c.fillText("N", nx, ny);
    arrow(c, SIZE, SIZE, 27, Math.PI - heading + yaw);
  }

  const toScreen = ([x, z]: XZ): XZ => [sheet.width / 2 + (x - centre[0]) * zoom, sheet.height / 2 + (z - centre[1]) * zoom];
  const toWorld = (px: number, py: number): XZ => [centre[0] + (px - sheet.width / 2) / zoom, centre[1] + (py - sheet.height / 2) / zoom];

  function drawSheet() {
    if (!state) return;
    const ratio = sharpness();
    if (sheet.width !== Math.round(innerWidth * ratio) || sheet.height !== Math.round(innerHeight * ratio)) {
      sheet.width = Math.round(innerWidth * ratio);
      sheet.height = Math.round(innerHeight * ratio);
    }
    const c = big, unit = ratio;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = LAND;
    c.fillRect(0, 0, sheet.width, sheet.height);
    c.setTransform(zoom, 0, 0, zoom, sheet.width / 2 - centre[0] * zoom, sheet.height / 2 - centre[1] * zoom);
    ground(c, centre[0], centre[1], sheet.width / 2 / zoom, sheet.height / 2 / zoom, zoom > 1.6);
    trace(c, (5 * unit) / zoom);
    c.setTransform(1, 0, 0, 1, 0, 0);
    // Reserve badges first, then fit both scripts into the remaining screen space.
    const occupied: [number, number, number, number][] = [];
    const reserve = (x: number, y: number, w: number, h: number) => {
      if (occupied.some(([a, b, u, v]) => Math.abs(a - x) < w + u && Math.abs(b - y) < h + v)) return false;
      occupied.push([x, y, w, h]);
      return true;
    };
    const visible = city.places.filter(place => {
      const [x, y] = toScreen([place.x, place.z]);
      if (!reserve(x, y, 16 * unit, 16 * unit)) return false;
      badge(c, x, y, 15 * unit, place.icon);
      return true;
    });
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.lineJoin = "round";
    c.lineWidth = 4 * unit;
    c.strokeStyle = "#16181ccc";
    function label(x: number, y: number, fa: string, en: string, size: number, paint: string) {
      const font = (n: number) => (c.font = `600 ${n * unit}px system-ui, Tahoma`);
      font(size);
      const width = c.measureText(fa).width;
      font(size * 0.72);
      if (!reserve(x, y, Math.max(width, c.measureText(en).width) / 2 + 5 * unit, (size + 3) * unit)) return;
      c.fillStyle = paint;
      c.strokeText(en, x, y + size * unit * 0.56);
      c.fillText(en, x, y + size * unit * 0.56);
      font(size);
      c.strokeText(fa, x, y - size * unit * 0.46);
      c.fillText(fa, x, y - size * unit * 0.46);
    }
    for (const place of visible) {
      const [x, y] = toScreen([place.x, place.z]);
      label(x, y + 37 * unit, place.persian, place.name, zoom < unit ? 14 : 17, "#fff");
    }
    if (zoom > 0.45 * unit && zoom < 4 * unit) for (const q of city.quarters ?? []) {
      label(...toScreen([q.x, q.z]), q.persian, q.name.toUpperCase(), 19, "#ffe9b8d0");
    }
    if (state.objective) diamond(c, ...toScreen([state.objective.position.x, state.objective.position.z]), 12 * unit, GOAL);
    if (waypoint) diamond(c, ...toScreen(waypoint), 12 * unit, GOAL);
    arrow(c, ...toScreen([state.pos.x, state.pos.z]), 15 * unit, Math.PI - state.heading);
    // Scale bar and compass
    const meters = [20, 50, 100, 200, 500].find((m) => m * zoom > 60 * unit) ?? 500, bar = meters * zoom, left = sheet.width - bar - 30 * unit, low = sheet.height - 30 * unit;
    c.fillStyle = "#fff";
    c.fillRect(left, low, bar, 3 * unit);
    c.font = `600 ${13 * unit}px system-ui`;
    c.textAlign = "center";
    c.fillText(`${meters} m`, left + bar / 2, low - 8 * unit);
    c.font = `bold ${22 * unit}px system-ui`;
    c.fillText("N", sheet.width - 40 * unit, 58 * unit);
    c.fillText("↑", sheet.width - 40 * unit, 36 * unit);
  }

  const { minX, maxX, minZ, maxZ } = city.bounds, sharpness = () => Math.min(devicePixelRatio, 2);
  /** The zoom that shows the whole city beside the list. */
  const fit = () => sharpness() * Math.min((innerWidth * 0.72) / (maxX - minX), (innerHeight * 0.9) / (maxZ - minZ));

  function refresh() {
    plan();
    drawSheet();
  }

  // Mouse: drag to move, wheel to zoom about the pointer, click to set or remove the waypoint
  let held: { x: number; y: number; moved: number } | undefined;
  const scaled = (event: MouseEvent): XZ => [(event.clientX * sheet.width) / innerWidth, (event.clientY * sheet.height) / innerHeight];
  sheet.addEventListener("pointerdown", (event) => { held = { x: event.clientX, y: event.clientY, moved: 0 }; });
  window.addEventListener("pointermove", (event) => {
    if (!held || screen.hidden) return;
    const dx = event.clientX - held.x, dy = event.clientY - held.y, k = sheet.width / innerWidth / zoom;
    held = { x: event.clientX, y: event.clientY, moved: held.moved + Math.abs(dx) + Math.abs(dy) };
    centre = [centre[0] - dx * k, centre[1] - dy * k];
    drawSheet();
  });
  window.addEventListener("pointerup", (event) => {
    if (held && held.moved < 6 && !screen.hidden) {
      const spot = scaled(event);
      if (waypoint) {
        const [wx, wy] = toScreen(waypoint);
        if (Math.hypot(wx - spot[0], wy - spot[1]) < 18 * (sheet.width / innerWidth)) waypoint = undefined;
        else mark(toWorld(...spot));
      } else mark(toWorld(...spot));
      refresh();
    }
    held = undefined;
  });
  let target = zoom, focus: XZ = [0, 0], frame = 0;
  function easeZoom() {
    const before = toWorld(...focus);
    zoom += (target - zoom) * 0.32;
    if (Math.abs(target - zoom) < zoom * 0.002) zoom = target;
    const after = toWorld(...focus);
    centre = [centre[0] + before[0] - after[0], centre[1] + before[1] - after[1]];
    drawSheet();
    frame = zoom === target ? 0 : requestAnimationFrame(easeZoom);
  }
  sheet.addEventListener("wheel", (event) => {
    event.preventDefault();
    focus = scaled(event);
    target = Math.min(26, Math.max(fit() * 0.8, target * Math.exp(-event.deltaY * 0.0012)));
    if (!frame) frame = requestAnimationFrame(easeZoom);
  }, { passive: false });
  window.addEventListener("resize", () => { if (!screen.hidden) drawSheet(); });

  return {
    get open() { return !screen.hidden; },
    /** Meters left along the marked route. */
    get distance() { return measured; },
    get waypoint() { return waypoint; },
    get route() { return route; },
    clear() { waypoint = undefined; },
    toggle(on = screen.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
      screen.hidden = !on || !state;
      if (screen.hidden) return;
      document.exitPointerLock?.();
      // Open on the whole city, a little to the right of the list
      target = zoom = fit();
      centre = [(minX + maxX) / 2 - (innerWidth * sharpness() * 0.1) / zoom, (minZ + maxZ) / 2];
      refresh();
    },
    update(next: MapState) {
      state = next;
      plan();
      // Redraw only when something visible has changed
      const { pos, heading, yaw, driving, objective } = next;
      const key = `${pos.x.toFixed(1)} ${pos.z.toFixed(1)} ${heading.toFixed(2)} ${yaw.toFixed(2)} ${driving} ${objective?.position.x} ${waypoint}`;
      if (key === drawn) return;
      drawn = key;
      drawRadar(next);
    },
  };
}

/** Projects a direction onto the edge of a square. */
const clampUnit = (a: number, b: number) => a / Math.max(Math.abs(a), Math.abs(b));
