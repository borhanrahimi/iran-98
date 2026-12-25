import { Matrix4, Mesh, type MeshStandardMaterial, type Object3D } from "three";

/** Dust on a car's paint: thick along the sills and behind the wheels, thin on the doors. It builds up with the distance driven. */
export function createGrime(root: Object3D, [rear, front]: [number, number], start: number) {
  const amount = { value: start }, toCar = { value: new Matrix4() }, painted = new Map<MeshStandardMaterial, MeshStandardMaterial>();
  root.traverse((node) => {
    if (!(node instanceof Mesh) || Array.isArray(node.material) || !["Pearl", "Smoke"].includes(node.material.name)) return;
    const clean = node.material as MeshStandardMaterial, glass = clean.name === "Smoke";
    if (!painted.has(clean)) {
      // Parked cars of the same kind share the paint, so this one gets its own
      const material = clean.clone();
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, { grime: amount, toCar });
        shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform mat4 toCar;\nvarying vec3 vCar;")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\nvCar = (toCar * modelMatrix * vec4(position, 1.0)).xyz;");
        shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform float grime;\nvarying vec3 vCar;")
          .replace("#include <color_fragment>", `#include <color_fragment>
            float patchy = 0.5 + 0.2 * sin(vCar.z * 3.1 + vCar.x * 2.0) + 0.12 * sin(vCar.z * 8.3 + 1.0) + 0.08 * sin(vCar.z * 19.0 + vCar.y * 3.0);
            float height = vCar.y - 0.16 * patchy;
            float splash = max(smoothstep(0.62, 0.0, length(vec2(vCar.z - ${(rear - 0.32).toFixed(2)}, height - 0.3))), smoothstep(0.62, 0.0, length(vec2(vCar.z - ${(front - 0.32).toFixed(2)}, height - 0.3))));
            ${glass ? "float dust = grime * (0.10 + 0.22 * smoothstep(1.35, 0.95, vCar.y));" : "float dust = grime * clamp(smoothstep(0.78, 0.22, height) * 0.8 + splash * 0.5 + 0.07 * patchy, 0.0, 0.86);"}
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.41, 0.31, 0.20), dust);
            ${glass ? "diffuseColor.a = mix(diffuseColor.a, 1.0, dust * 0.35);" : ""}`);
      };
      painted.set(clean, material);
    }
    node.material = painted.get(clean)!;
  });
  return {
    get amount() { return amount.value; },
    /** Call when the car has moved. */
    update(meters: number) {
      amount.value = Math.min(1, amount.value + meters / 2600);
      toCar.value.copy(root.matrixWorld).invert();
    },
    reset() { amount.value = start; },
  };
}
