/** Icons drawn for this game on a 24 by 24 grid: coloured shapes, painted in order. */
type Shape = [path: string, color: string];

const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
/** Eight-pointed sun, like the shamseh of Shirazi tilework. */
const star = (x: number, y: number, out: number, inner: number, points = 8) =>
  "M" + Array.from({ length: points * 2 }, (_, i) => {
    const a = (i * Math.PI) / points, r = i % 2 ? inner : out;
    return `${(x + Math.sin(a) * r).toFixed(2)} ${(y - Math.cos(a) * r).toFixed(2)}`;
  }).join("L") + "z";
const cloud = (dx: number, dy: number) => `M${6 + dx} ${18 + dy}a4 4 0 0 1 .3-8a5.4 5.4 0 0 1 10.2-1a4.6 4.6 0 0 1 .7 9z`;

const STONE = "#f3e4c2", BRICK = "#dca564", DARK = "#33261f", TILE = "#2f9bb0", GOLD = "#ffc83d";
const ICONS = {
  /** The poet's pavilion: copper hat, columns and steps. */
  hafezieh: [
    ["M12 1.6l.7 1.8c4 .8 6.9 3.2 8 6.2H3.3c1.1-3 4-5.4 8-6.2z", "#7cc0a4"], ["M3 9.6h18v1.9H3z", STONE],
    ["M4.2 11.5h1.9v7H4.2zM8.6 11.5h1.7v7H8.6zM13.7 11.5h1.7v7h-1.7zM17.9 11.5h1.9v7h-1.9z", STONE], ["M10.7 14.8h2.6v3.7h-2.6z", "#e8748f"],
    ["M3 18.5h18v1.7H3z", STONE], ["M1.7 20.2h20.6v1.9H1.7z", "#d8c49a"],
  ],
  /** A vaulted lane with a hanging lamp. */
  bazaar: [
    ["M2 22V9.5C2 5 7 2.8 12 1.3C17 2.8 22 5 22 9.5V22z", BRICK], ["M5 22v-11.5c0-3 3.4-4.9 7-6.3c3.6 1.4 7 3.3 7 6.3V22z", "#8c5a34"],
    ["M8 22v-9.8c0-1.9 2-3.2 4-4.1c2 .9 4 2.2 4 4.1V22z", DARK], ["M11.7 4.2h.6v6.2h-.6z", STONE], [circle(12, 12, 1.9), GOLD],
    ["M5 16.5h3v5.5H5z", "#c4423a"], ["M16 16.5h3v5.5h-3z", TILE],
  ],
  /** Tiled portal with studded leaves. */
  gate: [
    ["M2.5 22V2.5h19V22z", TILE], ["M4 4h16v1.7H4z", STONE], ["M5.5 22v-10c0-2.7 3.2-4.2 6.5-5.5c3.3 1.3 6.5 2.8 6.5 5.5v10z", STONE],
    ["M7 22v-9.5c0-1.9 2.2-3 4.7-4V22zM17 22v-9.5c0-1.9-2.2-3-4.7-4V22z", "#8a5530"], [circle(10.3, 16.3, 0.7) + circle(13.7, 16.3, 0.7), GOLD],
  ],
  /** Courtyard pool with three jets. */
  fountain: [
    ["M11.3 14V4.5h1.4V14zM6.5 14c0-5 1.2-7.5 4-8l.3 1.2C8.7 7.8 8 10 7.9 14zM17.5 14c0-5-1.2-7.5-4-8l-.3 1.2c2.1.6 2.8 2.8 2.9 6.8z", "#8fe0f0"],
    [circle(12, 3.4, 1.3), "#d8f6fb"], ["M2.5 14h19v2.2h-19z", STONE], ["M4 16.2h16c-.6 3.6-3 5.8-8 5.8s-7.4-2.2-8-5.8z", TILE], ["M6 22h12v1H6z", STONE],
  ],
  /** Round brick tower of the Arg, with its patterned bands. */
  arg: [
    ["M4.3 5.5V2h2.6v1.7h2.1V2h2v1.7h2V2h2v1.7h2.1V2h2.6v3.5z", BRICK], ["M4.8 5.5h14.4L20.3 22H3.7z", BRICK],
    ["M4.65 8l1.7-1.6L8 8l1.6-1.6L11.2 8l1.6-1.6L14.4 8L16 6.4L17.7 8l1.5-1.4l.25 2.9L17.7 11L16 9.4L14.4 11l-1.6-1.6L11.2 11L9.6 9.4L8 11L6.3 9.4L4.5 11z", "#a8693a"],
    ["M4.1 16h15.8l.15 1.4H4z", "#a8693a"], ["M11 12.3h2v2.5h-2z", DARK],
  ],
  /** Tall bowed tower with a round restaurant on its roof. */
  hotel: [
    ["M7 22V6.4c3.3-1.6 6.7-1.6 10 0V22z", STONE], ["M10.7 5.3h2.6V22h-2.6z", TILE], ["M7.9 8h2v1.6h-2zM7.9 11h2v1.6h-2zM7.9 14h2v1.6h-2zM14.1 8h2v1.6h-2zM14.1 11h2v1.6h-2zM14.1 14h2v1.6h-2z", "#5b8ea0"],
    ["M8.6 2.8h6.8v2.4H8.6z", GOLD], ["M11.7.6h.6v2.4h-.6z", DARK], ["M3 17.6h18V22H3z", BRICK], ["M10 18.8h4V22h-4z", DARK],
  ],
  /** Shop front under a striped awning. */
  shops: [
    ["M3 10h18v12H3z", STONE], ["M2 4h20l.8 5.5a2 2 0 0 1-2 1.8H3.2a2 2 0 0 1-2-1.8z", "#d2473f"],
    ["M5.6 4h3.2l-.5 7.3H4.5zM12 4h3l.5 7.3H12zM18.3 4H21l1 6.5l-2.4.8z", "#fff3dc"], ["M5 13.5h7v5H5z", "#7ec3da"], ["M14 13.5h5V22h-5z", "#7a4b2b"], [circle(15.2, 18, 0.6), GOLD],
  ],
  /** A boxy saloon seen from the side. */
  car: [
    ["M1.5 16.5v-4c0-.8.5-1.3 1.3-1.4l3-.4l2.7-4c.4-.6.9-.9 1.6-.9h5.4c.7 0 1.2.3 1.6.9l2.2 3.7l2 .5c.8.2 1.2.7 1.2 1.5v4.1z", "#f0662b"],
    ["M7.6 10.5L9.7 7.3h2.5v3.2zM13.5 7.3h2.2l1.9 3.2h-4.1z", "#26333f"], ["M1.5 13h21v1h-21z", "#2a2320"], [circle(6.5, 17, 2.5) + circle(17.5, 17, 2.5), "#17181b"], [circle(6.5, 17, 1.1) + circle(17.5, 17, 1.1), "#dfe3e8"],
  ],
  sun: [[star(12, 12, 11, 6.8), GOLD], [circle(12, 12, 5.2), "#ff9f2e"], [star(12, 12, 4, 2.2), "#ffe9a8"]],
  moon: [["M15.5 2.5a10 10 0 1 0 6 14.2a8.3 8.3 0 0 1-6-14.2z", "#f5e7b4"], [star(18.5, 7.5, 3, 1.2, 5), "#cfe0ff"]],
  cloud: [[cloud(2, -3), "#8f9db3"], [cloud(0, 1), "#e6edf6"]],
  fair: [[star(16, 8.5, 7.5, 4.8), GOLD], [circle(16, 8.5, 3.6), "#ff9f2e"], [cloud(-1.5, 2.5), "#f4f8fd"]],
} satisfies Record<string, Shape[]>;

export type IconName = keyof typeof ICONS;
const drawn = new Map<IconName, { path: Path2D; color: string }[]>();

/** Paints an icon on a canvas, centred at a point. */
export function paintIcon(c: CanvasRenderingContext2D, name: IconName, x: number, y: number, size: number) {
  if (!drawn.has(name)) drawn.set(name, (ICONS[name] as Shape[]).map(([path, color]) => ({ path: new Path2D(path), color })));
  c.save();
  c.translate(x - size / 2, y - size / 2);
  c.scale(size / 24, size / 24);
  for (const { path, color } of drawn.get(name)!) {
    c.fillStyle = color;
    c.fill(path);
  }
  c.restore();
}

/** The same drawing as an element for the page. */
export function iconElement(name: IconName) {
  const space = "http://www.w3.org/2000/svg", svg = document.createElementNS(space, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("icon");
  for (const [d, fill] of ICONS[name] as Shape[]) {
    const path = document.createElementNS(space, "path");
    path.setAttribute("d", d);
    path.setAttribute("fill", fill);
    svg.append(path);
  }
  return svg;
}
