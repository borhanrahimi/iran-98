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
  /** Parked cars that can be driven. */
  cars: Vector3[];
  objective?: { position: { x: number; z: number } };
}

const PAINT: Record<Ground, string> = {
  paved: "#8b8f97", road: "#e9ebee", building: "#3b3f47", garden: "#a59d85", park: "#5d9a50", water: "#3fb0cf", landmark: "#f0dca6", bazaar: "#d9964c",
};
const LAND = "#2a2d32", GOAL = "#ffc400", ROUTE = "#b45cff";
const SIZE = 220, SCALE = 2.4;

/** The corner radar and the full-screen map. Both draw the same outlines, places and route. */
export function createMaps(city: City) {
  const navigate = createNavigator(city);
  const shapes = city.map.map(({ kind, points }) => {
    const path = new Path2D();
    for (const [x, z] of points) path.lineTo(x, z);
    path.closePath();
    return { kind, path };
  });
  const radar = document.createElement("canvas");
  radar.id = "map";
  radar.width = radar.height = SIZE * 2;
  const screen = document.createElement("div"), sheet = document.createElement("canvas"), list = document.createElement("ul");
  screen.id = "bigmap";
  screen.hidden = true;
  const side = document.createElement("section"), title = document.createElement("h1"), help = document.createElement("p");
  title.textContent = `${city.name.toUpperCase()} · ${city.persian}`;
  help.textContent = "Click · Set waypoint\nClick it again · Remove\nDrag · Move    Wheel · Zoom\nM or Esc · Close";
  side.append(title, list, help);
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
    if (to !== routedTo || Math.hypot(pos.x - routedFrom[0], pos.z - routedFrom[1]) > 2) {
      routedTo = to;
      routedFrom = [pos.x, pos.z];
      route = navigate(routedFrom, goal, driving);
    }
    if (route.length) route[0] = [pos.x, pos.z];
    measured = lengthOf(route);
  }

  function ground(c: CanvasRenderingContext2D) {
    for (const { kind, path } of shapes) {
      c.fillStyle = PAINT[kind];
      c.fill(path);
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
    c.strokeStyle = waypoint ? ROUTE : GOAL;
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
    c.strokeStyle = "#f3e4c2";
    c.lineWidth = r / 9;
    c.stroke();
    paintIcon(c, icon, x, y, r * 1.28);
  };

  function drawRadar({ pos, heading, yaw, driving, cars, objective }: MapState) {
    // Driving needs to see further ahead
    const k = SCALE * 2 * (driving ? 0.72 : 1), cos = Math.cos(yaw), sin = Math.sin(yaw), c = small;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = LAND;
    c.fillRect(0, 0, SIZE * 2, SIZE * 2);
    c.translate(SIZE, SIZE);
    c.rotate(yaw);
    c.scale(k, k);
    c.translate(-pos.x, -pos.z);
    ground(c);
    trace(c, 13 / k);
    c.setTransform(1, 0, 0, 1, 0, 0);
    /** Screen position, held at the edge for anything out of view. */
    const pin = (x: number, z: number, margin: number, hold = true): XZ | undefined => {
      const dx = (x - pos.x) * k, dz = (z - pos.z) * k, px = dx * cos - dz * sin, py = dx * sin + dz * cos;
      const fit = Math.min(1, (SIZE - margin) / Math.max(Math.abs(px), Math.abs(py), 1));
      if (hold || fit === 1) return [SIZE + px * fit, SIZE + py * fit];
    };
    for (const { x, z, icon } of city.places) {
      const spot = pin(x, z, 28, false);
      if (spot) badge(c, ...spot, 24, icon);
    }
    for (const car of cars) {
      const parked = pin(car.x, car.z, 24, false);
      if (parked) badge(c, ...parked, 19, "car");
    }
    if (objective) diamond(c, ...pin(objective.position.x, objective.position.z, 32)!, 25, GOAL);
    if (waypoint) diamond(c, ...pin(...waypoint, 32)!, 25, ROUTE);
    const [nx, ny] = [SIZE + (SIZE - 26) * clampUnit(sin, cos), SIZE - (SIZE - 26) * clampUnit(cos, sin)];
    c.font = "bold 36px system-ui";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.lineWidth = 8;
    c.strokeStyle = "#1b1d1f";
    c.fillStyle = "#fff";
    c.strokeText("N", nx, ny);
    c.fillText("N", nx, ny);
    arrow(c, SIZE, SIZE, 32, Math.PI - heading + yaw);
  }

  const toScreen = ([x, z]: XZ): XZ => [sheet.width / 2 + (x - centre[0]) * zoom, sheet.height / 2 + (z - centre[1]) * zoom];
  const toWorld = (px: number, py: number): XZ => [centre[0] + (px - sheet.width / 2) / zoom, centre[1] + (py - sheet.height / 2) / zoom];

  function drawSheet() {
    if (!state) return;
    const ratio = Math.min(devicePixelRatio, 2);
    if (sheet.width !== Math.round(innerWidth * ratio) || sheet.height !== Math.round(innerHeight * ratio)) {
      sheet.width = Math.round(innerWidth * ratio);
      sheet.height = Math.round(innerHeight * ratio);
    }
    const c = big, unit = ratio;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = LAND;
    c.fillRect(0, 0, sheet.width, sheet.height);
    c.setTransform(zoom, 0, 0, zoom, sheet.width / 2 - centre[0] * zoom, sheet.height / 2 - centre[1] * zoom);
    ground(c);
    trace(c, (5 * unit) / zoom);
    c.setTransform(1, 0, 0, 1, 0, 0);
    for (const { x, z, icon, name, persian } of city.places) {
      const [px, py] = toScreen([x, z]);
      badge(c, px, py, 15 * unit, icon);
      c.textAlign = "center";
      c.textBaseline = "alphabetic";
      c.lineWidth = 4 * unit;
      c.strokeStyle = "#1b1d1fcc";
      c.fillStyle = "#fff";
      for (const [text, size, down] of [[persian, 17, 35], [name, 12, 50]] as const) {
        c.font = `600 ${size * unit}px system-ui, Tahoma`;
        c.strokeText(text, px, py + down * unit);
        c.fillText(text, px, py + down * unit);
      }
    }
    for (const { x, z } of state.cars) badge(c, ...toScreen([x, z]), 13 * unit, "car");
    if (state.objective) diamond(c, ...toScreen([state.objective.position.x, state.objective.position.z]), 12 * unit, GOAL);
    if (waypoint) diamond(c, ...toScreen(waypoint), 12 * unit, ROUTE);
    arrow(c, ...toScreen([state.pos.x, state.pos.z]), 15 * unit, Math.PI - state.heading);
    // Scale bar and compass
    const bar = 20 * zoom, left = sheet.width - bar - 30 * unit, low = sheet.height - 30 * unit;
    c.fillStyle = "#fff";
    c.fillRect(left, low, bar, 3 * unit);
    c.font = `600 ${13 * unit}px system-ui`;
    c.textAlign = "center";
    c.fillText("20 m", left + bar / 2, low - 8 * unit);
    c.font = `bold ${22 * unit}px system-ui`;
    c.fillText("N", sheet.width - 40 * unit, 58 * unit);
    c.fillText("↑", sheet.width - 40 * unit, 36 * unit);
  }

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
  sheet.addEventListener("wheel", (event) => {
    event.preventDefault();
    const spot = scaled(event), before = toWorld(...spot);
    zoom = Math.min(26, Math.max(1.6, zoom * Math.exp(-event.deltaY * 0.0012)));
    const after = toWorld(...spot);
    centre = [centre[0] + before[0] - after[0], centre[1] + before[1] - after[1]];
    drawSheet();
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
      screen.hidden = !on;
      if (!on || !state) return;
      document.exitPointerLock?.();
      const { minX, maxX, minZ, maxZ } = city.bounds, ratio = Math.min(devicePixelRatio, 2);
      // Open on the whole city, a little to the right of the list
      zoom = Math.min((innerWidth * ratio * 0.72) / (maxX - minX), (innerHeight * ratio * 0.9) / (maxZ - minZ));
      centre = [(minX + maxX) / 2 - (innerWidth * ratio * 0.1) / zoom, (minZ + maxZ) / 2];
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
