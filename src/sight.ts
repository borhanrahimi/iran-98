import { DoubleSide, InstancedMesh, Matrix4, Vector3, type Material, type Mesh } from "three";

/** How far the middle may move before the walls around it are collected again, in meters, and after how many seconds in any case, for things that move. */
const SLACK = 2, STALE = 0.5;

/**
 * Finds walls between two points close to each other. Instead of going through every triangle of the city for each ray,
 * the triangles around a point are collected once and used until that point has moved on.
 */
export function createSight() {
  let store = new Float32Array(9 * 4096), sides = new Uint8Array(4096), count = 0;
  const middle = new Vector3(Infinity), local = new Vector3(), matrix = new Matrix4(), inverse = new Matrix4(), one = new Matrix4();
  let reach = 0, age = 0, from: readonly Mesh[] | undefined;

  function take(mesh: Mesh, world: Matrix4, radius: number) {
    const { geometry } = mesh, position = geometry.getAttribute("position"), index = geometry.index;
    if (!position) return;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const e = world.elements, scale = Math.min(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10])) || 1e-6, r = radius / scale;
    local.copy(middle).applyMatrix4(inverse.copy(world).invert());
    const { min, max } = geometry.boundingBox!, { x, y, z } = local;
    if (min.x > x + r || max.x < x - r || min.y > y + r || max.y < y - r || min.z > z + r || max.z < z - r) return;
    const both = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material as Material).side === DoubleSide ? 1 : 0;
    // Only the first `walls` corners of some meshes stand in the way
    const total = Math.min(mesh.userData.walls ?? Infinity, index ? index.count : position.count), plain = !("isInterleavedBufferAttribute" in position), a = position.array, x0 = x - r, x1 = x + r, y0 = y - r, y1 = y + r, z0 = z - r, z1 = z + r;
    for (let i = 0; i < total; i += 3) {
      const p = index ? index.array[i] : i, q = index ? index.array[i + 1] : i + 1, s = index ? index.array[i + 2] : i + 2;
      const px = plain ? a[p * 3] : position.getX(p), qx = plain ? a[q * 3] : position.getX(q), sx = plain ? a[s * 3] : position.getX(s);
      if ((px < x0 && qx < x0 && sx < x0) || (px > x1 && qx > x1 && sx > x1)) continue;
      const pz = plain ? a[p * 3 + 2] : position.getZ(p), qz = plain ? a[q * 3 + 2] : position.getZ(q), sz = plain ? a[s * 3 + 2] : position.getZ(s);
      if ((pz < z0 && qz < z0 && sz < z0) || (pz > z1 && qz > z1 && sz > z1)) continue;
      const py = plain ? a[p * 3 + 1] : position.getY(p), qy = plain ? a[q * 3 + 1] : position.getY(q), sy = plain ? a[s * 3 + 1] : position.getY(s);
      if ((py < y0 && qy < y0 && sy < y0) || (py > y1 && qy > y1 && sy > y1)) continue;
      if (count === sides.length) { const more = new Float32Array(store.length * 2), flags = new Uint8Array(count * 2); more.set(store); flags.set(sides); store = more; sides = flags; }
      sides[count] = both;
      let k = count++ * 9;
      store[k++] = e[0] * px + e[4] * py + e[8] * pz + e[12]; store[k++] = e[1] * px + e[5] * py + e[9] * pz + e[13]; store[k++] = e[2] * px + e[6] * py + e[10] * pz + e[14];
      store[k++] = e[0] * qx + e[4] * qy + e[8] * qz + e[12]; store[k++] = e[1] * qx + e[5] * qy + e[9] * qz + e[13]; store[k++] = e[2] * qx + e[6] * qy + e[10] * qz + e[14];
      store[k++] = e[0] * sx + e[4] * sy + e[8] * sz + e[12]; store[k++] = e[1] * sx + e[5] * sy + e[9] * sz + e[13]; store[k] = e[2] * sx + e[6] * sy + e[10] * sz + e[14];
    }
  }

  return {
    /** Prepares for rays that start near `at` and are no longer than `far`. */
    survey(meshes: readonly Mesh[], at: Vector3, far: number, dt: number) {
      age += dt;
      if (from === meshes && age < STALE && far <= reach && at.distanceToSquared(middle) < SLACK * SLACK) return;
      from = meshes;
      age = count = 0;
      reach = far + 1;
      middle.copy(at);
      const radius = reach + SLACK + 0.5;
      for (const mesh of meshes) {
        if (!(mesh instanceof InstancedMesh)) { take(mesh, mesh.matrixWorld, radius); continue; }
        for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, one); take(mesh, matrix.multiplyMatrices(mesh.matrixWorld, one), radius); }
      }
    },
    /** Distance to the first wall along a ray, or `far`. Surfaces seen from behind do not count, unless they have two sides. */
    hit({ x: ox, y: oy, z: oz }: Vector3, { x: dx, y: dy, z: dz }: Vector3, far: number) {
      for (let i = 0, k = 0; i < count; i++, k += 9) {
        const ax = store[k], ay = store[k + 1], az = store[k + 2], ex = store[k + 3] - ax, ey = store[k + 4] - ay, ez = store[k + 5] - az, fx = store[k + 6] - ax, fy = store[k + 7] - ay, fz = store[k + 8] - az;
        const px = dy * fz - dz * fy, py = dz * fx - dx * fz, pz = dx * fy - dy * fx, det = ex * px + ey * py + ez * pz;
        if (det < 1e-9 && (!sides[i] || det > -1e-9)) continue;
        const tx = ox - ax, ty = oy - ay, tz = oz - az, u = (tx * px + ty * py + tz * pz) / det;
        if (u < 0 || u > 1) continue;
        const qx = ty * ez - tz * ey, qy = tz * ex - tx * ez, qz = tx * ey - ty * ex, v = (dx * qx + dy * qy + dz * qz) / det;
        if (v < 0 || u + v > 1) continue;
        const t = (fx * qx + fy * qy + fz * qz) / det;
        if (t >= 0 && t < far) far = t;
      }
      return far;
    },
  };
}
