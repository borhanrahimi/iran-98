import * as T from "three";
import { aged } from "./ground";
import { noise } from "./kit";

/** Heights on a square grid, row by row from the north-west corner. */
export interface Relief { x: number; z: number; cell: number; columns: number; rows: number; heights: Float32Array }

/** Cells along one side of a fine tile, how many of them one coarse cell covers, and how far the ground is drawn finely, in meters. */
const TILE = 32, STEP = 4, REACH = 190;

/**
 * Hills and valleys for a whole city. Near the eye every point of the grid is drawn, farther off every fourth.
 * `picture` covers the whole relief. `nearby` is told which tiles are drawn finely, so roads and kerbs can come and go with them.
 */
export function createTerrain(parent: T.Object3D, relief: Relief, picture: T.Texture, nearby: (tile: number, near: boolean) => void) {
  const { x: x0, z: z0, cell, columns, rows, heights } = relief, across = columns - 1, down = rows - 1;
  const wide = across / TILE, deep = down / TILE;
  const material = aged(new T.MeshStandardMaterial({ map: picture, roughness: 1, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }), "soil");
  const root = new T.Object3D();
  root.name = "Land";
  root.userData.whole = true;
  parent.add(root);
  const high = (i: number, k: number) => heights[Math.min(down, Math.max(0, k)) * columns + Math.min(across, Math.max(0, i))];

  /** Points `i0..`, `k0..` of the grid, every `step`th. */
  function sheet(i0: number, k0: number, n: number, m: number, step: number, hem: number) {
    const position: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = [], v = new T.Vector3();
    const point = (i: number, k: number, drop: number) => {
      position.push(x0 + i * cell, high(i, k) - drop, z0 + k * cell);
      v.set(high(i - step, k) - high(i + step, k), 2 * step * cell, high(i, k - step) - high(i, k + step)).normalize();
      normal.push(v.x, v.y, v.z);
      uv.push(i / across, 1 - k / down);
    };
    for (let k = 0; k <= m; k++) for (let i = 0; i <= n; i++) point(i0 + i * step, k0 + k * step, 0);
    // The same diagonal as the ground that is walked on
    for (let k = 0; k < m; k++) for (let i = 0; i < n; i++) { const o = k * (n + 1) + i; index.push(o, o + n + 1, o + 1, o + 1, o + n + 1, o + n + 2); }
    if (hem) {
      // A hem hangs down all round and closes the cracks beside coarser ground
      const rim: [number, number][] = [];
      for (let i = 0; i < n; i++) rim.push([i, 0]);
      for (let k = 0; k < m; k++) rim.push([n, k]);
      for (let i = n; i > 0; i--) rim.push([i, m]);
      for (let k = m; k > 0; k--) rim.push([0, k]);
      const first = position.length / 3;
      for (const [i, k] of rim) point(i0 + i * step, k0 + k * step, hem);
      rim.forEach(([i, k], at) => {
        const next = (at + 1) % rim.length, [ni, nk] = rim[next], a = k * (n + 1) + i, b = nk * (n + 1) + ni;
        index.push(a, b, first + at, b, first + next, first + at);
      });
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(position, 3));
    geometry.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
    geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    return geometry;
  }
  const place = (geometry: T.BufferGeometry, name: string) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    // Never between the camera and the player: the camera asks for the height itself
    mesh.userData.low = true;
    root.add(mesh);
    return mesh;
  };

  const broad = place(sheet(0, 0, across / STEP, down / STEP, STEP, 0), "Land far");
  broad.frustumCulled = false;
  const every = broad.geometry.index!.array, order = new T.BufferAttribute(new Uint32Array(every.length), 1);
  order.setUsage(T.DynamicDrawUsage);
  broad.geometry.setIndex(order);
  const tiles: (T.Mesh | undefined)[] = [], fine = new Uint8Array(wide * deep), before = new Uint8Array(wide * deep);
  const side = TILE / STEP, line = across / STEP, isFine = (i: number, k: number) => i < 0 || k < 0 || i >= wide || k >= deep || fine[k * wide + i] === 1;
  let seenX = Infinity, seenZ = Infinity;

  /** Chooses the tiles again once the eye has moved on. `reach` is only for pictures of the whole city. */
  function update(eye: T.Vector3, reach = REACH) {
    if (Math.abs(eye.x - seenX) < 16 && Math.abs(eye.z - seenZ) < 16) return;
    seenX = eye.x;
    seenZ = eye.z;
    before.set(fine);
    const size = TILE * cell;
    let changed = false;
    for (let k = 0; k < deep; k++) for (let i = 0; i < wide; i++) {
      const dx = Math.max(x0 + i * size - eye.x, 0, eye.x - x0 - (i + 1) * size), dz = Math.max(z0 + k * size - eye.z, 0, eye.z - z0 - (k + 1) * size), t = k * wide + i;
      // A little slack, so walking along an edge does not switch back and forth
      fine[t] = Math.hypot(dx, dz) < reach + (before[t] ? 24 : 0) ? 1 : 0;
      if (fine[t] === before[t]) continue;
      changed = true;
      if (fine[t]) (tiles[t] ??= place(sheet(i * TILE, k * TILE, TILE, TILE, 1, 12), "Land near")).visible = true;
      else tiles[t]!.visible = false;
      nearby(t, fine[t] === 1);
    }
    if (!changed && seenOnce) return;
    seenOnce = true;
    let n = 0;
    const list = order.array as Uint32Array;
    for (let k = 0; k < down / STEP; k++) for (let i = 0; i < line; i++) {
      const ti = Math.floor(i / side), tk = Math.floor(k / side);
      // Coarse ground laps one cell under the finely drawn part, so no gap opens between them
      if (isFine(ti, tk)) {
        const a = i % side, b = k % side;
        if (!((a === 0 && !isFine(ti - 1, tk)) || (a === side - 1 && !isFine(ti + 1, tk)) || (b === 0 && !isFine(ti, tk - 1)) || (b === side - 1 && !isFine(ti, tk + 1)))) continue;
      }
      const o = (k * line + i) * 6;
      for (let c = 0; c < 6; c++) list[n++] = every[o + c];
    }
    broad.geometry.setDrawRange(0, n);
    order.clearUpdateRanges();
    order.addUpdateRange(0, n);
    order.needsUpdate = true;
  }
  let seenOnce = false;

  return { root, material, update, tileAt: (x: number, z: number) => Math.min(deep - 1, Math.max(0, Math.floor((z - z0) / cell / TILE))) * wide + Math.min(wide - 1, Math.max(0, Math.floor((x - x0) / cell / TILE))) };
}

/** Mountains out of reach: a wide frame around the relief that carries its edge onward and lifts it into ranges, so the land has no end. */
export function buildFrame(parent: T.Object3D, { x: x0, z: z0, cell, columns, rows, heights }: Relief, width: number, tone: (height: number, steep: number, out: T.Color) => T.Color) {
  const x1 = x0 + (columns - 1) * cell, z1 = z0 + (rows - 1) * cell, step = 64;
  const n = Math.round((x1 - x0) / step), m = Math.round((z1 - z0) / step), rim = Math.round(width / step), wide = n + 2 * rim + 1, deep = m + 2 * rim + 1;
  const position: number[] = [], index: number[] = [], paint: number[] = [];
  for (let k = 0; k < deep; k++) for (let i = 0; i < wide; i++) {
    const x = x0 + (i - rim) * step, z = z0 + (k - rim) * step, cx = Math.min(x1, Math.max(x0, x)), cz = Math.min(z1, Math.max(z0, z)), away = Math.hypot(x - cx, z - cz);
    const edge = heights[Math.round((cz - z0) / cell) * columns + Math.round((cx - x0) / cell)], ridge = 1 - Math.abs(noise(x / 420 + 40, z / 420 + 40) * 2 - 1), small = noise(x / 150 + 9, z / 150 + 9);
    position.push(x, edge - (away ? 0 : 0.6) + 260 * (1 - Math.exp(-((away / 620) ** 1.7))) * (0.25 + 0.6 * ridge + 0.25 * small), z);
    if (i < wide - 1 && k < deep - 1 && !(i >= rim && i < rim + n && k >= rim && k < rim + m)) { const o = k * wide + i; index.push(o, o + wide, o + 1, o + 1, o + wide, o + wide + 1); }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const normal = geometry.getAttribute("normal"), color = new T.Color();
  for (let i = 0; i < normal.count; i++) { tone(position[i * 3 + 1], 1 - normal.getY(i), color); paint.push(color.r, color.g, color.b); }
  geometry.setAttribute("color", new T.Float32BufferAttribute(paint, 3));
  const mesh = new T.Mesh(geometry, aged(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), "rock"));
  mesh.name = "Land beyond";
  mesh.userData.low = mesh.userData.whole = true;
  mesh.frustumCulled = false;
  parent.add(mesh);
  return mesh;
}
