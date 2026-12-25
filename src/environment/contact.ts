import * as T from "three";

// A small ground decal keeps objects anchored in indirect light on the flat garden floor.
export const contactPlane = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0.006, 0);

export function contactMaterial() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const shade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  shade.addColorStop(0, "#24162999");
  shade.addColorStop(0.35, "#24162962");
  shade.addColorStop(0.7, "#24162919");
  shade.addColorStop(1, "#24162900");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 64, 64);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
}
