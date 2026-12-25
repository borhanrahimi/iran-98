import type { Vector3 } from "three";
import type { City } from "./city";

const SIZE = 150, SCALE = 2.1;

/** North-up map centred on the player, with an arrow for heading and a pin for the objective. */
export function createMinimap(city: City) {
  const canvas = document.createElement("canvas");
  canvas.id = "map";
  canvas.width = canvas.height = SIZE * 2;
  document.body.append(canvas);
  const c = canvas.getContext("2d")!;
  const shapes = city.map.map(({ color, points }) => {
    const path = new Path2D();
    for (const [x, z] of points) path.lineTo(x, z);
    path.closePath();
    return { color, path };
  });
  let last = "";

  return (pos: Vector3, heading: number, completed: boolean) => {
    // Redraw only when something visible has changed
    const key = `${pos.x.toFixed(1)} ${pos.z.toFixed(1)} ${heading.toFixed(2)} ${completed}`;
    if (key === last) return;
    last = key;
    const k = SCALE * 2;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = "#3f4246";
    c.fillRect(0, 0, SIZE * 2, SIZE * 2);
    c.setTransform(k, 0, 0, k, SIZE - pos.x * k, SIZE - pos.z * k);
    for (const { color, path } of shapes) {
      c.fillStyle = color;
      c.fill(path);
    }
    if (!completed) {
      // Hold a distant objective at the edge of the map
      const edge = SIZE - 26, x = (city.guide.x - pos.x) * k, z = (city.guide.z - pos.z) * k;
      const fit = Math.min(1, edge / Math.max(Math.abs(x), Math.abs(z), 1));
      c.setTransform(1, 0, 0, 1, SIZE + x * fit, SIZE + z * fit);
      c.rotate(Math.PI / 4);
      c.fillStyle = "#ffc400";
      c.fillRect(-14, -14, 28, 28);
    }
    c.setTransform(1, 0, 0, 1, SIZE, SIZE);
    c.rotate(Math.PI - heading);
    c.fillStyle = "#fff";
    c.beginPath();
    c.moveTo(0, -24);
    c.lineTo(18, 20);
    c.lineTo(0, 11);
    c.lineTo(-18, 20);
    c.fill();
  };
}
