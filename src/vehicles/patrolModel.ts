import * as T from "three";
import type { Assets } from "../assets";
import { buildPatrol, patrolForGarage, toneColor, type Tone } from "./patrol";

/** The four side doors and the two at the back, and which way each swings open. */
export const PATROL_DOORS = { DoorFL: -1, DoorFR: 1, DoorRL: -1, DoorRR: 1, BackDoorL: -1, BackDoorR: 1 } as const;
export const PATROL_WHEELS = ["WheelFL", "WheelFR", "WheelRL", "WheelRR"] as const;
/** Surfaces that differ from car to car. All others are shared between copies. */
const OWN: Tone[] = ["Paint", "PaintInside", "Badge", "Headlight", "BrakeLight"];

/** The authored Patrol. Load it once, then make as many cars of it as needed. */
export async function loadPatrol(load: Assets["loadGLB"]) {
  const { scene } = await load("./models/vehicles/nissan-patrol.glb");
  const model = scene.getObjectByName("NissanPatrol"), missing = ["Body", "Interior", "SteeringWheel", ...PATROL_WHEELS, ...Object.keys(PATROL_DOORS)].filter((name) => !model?.getObjectByName(name));
  if (!model || missing.length) throw new Error("nissan-patrol.glb lacks " + missing);
  return model;
}

/** One car in its own colour, with doors, wheels and lamps to move and switch. */
export function createPatrol(model: T.Object3D, paint: T.ColorRepresentation) {
  const root = model.clone(), own = new Map<string, T.MeshStandardMaterial>();
  root.traverse((node) => {
    if (!(node instanceof T.Mesh)) return;
    const material = node.material as T.MeshStandardMaterial;
    node.castShadow = node.receiveShadow = !material.transparent;
    if (!OWN.includes(material.name as Tone)) return;
    if (!own.has(material.name)) own.set(material.name, material.clone());
    node.material = own.get(material.name)!;
  });
  const part = (name: string) => root.getObjectByName(name)!, light = (name: Tone, color: number, power: number) => { const lamp = own.get(name)!; lamp.emissive.set(color); lamp.emissiveIntensity = power; };
  const car = {
    root,
    setPaint(color: T.ColorRepresentation) { for (const name of ["Paint", "PaintInside", "Badge"] as const) own.get(name)!.color.set(toneColor(name, color)); },
    /** `angle` in radians, from 0 for shut to about 1.1. */
    openDoor(name: keyof typeof PATROL_DOORS, angle: number) { part(name).rotation.y = PATROL_DOORS[name] * angle; },
    /** Turns the wheels to a distance driven in meters and a steering angle in radians. */
    drive(distance: number, steer = 0) {
      for (const name of PATROL_WHEELS) part(name).rotation.set(distance / 0.37, name.startsWith("WheelF") ? steer : 0, 0, "YXZ");
      part("SteeringWheel").rotation.z = -steer * 3;
    },
    headlights(on: boolean) { light("Headlight", 0xffe2a8, on ? 3 : 0); },
    brakes(on: boolean) { light("BrakeLight", 0xff1c10, on ? 2.6 : 0); },
  };
  car.setPaint(paint);
  return car;
}

/** Makes Patrols for `parkClassic`, from the GLB or, when it cannot be loaded, from the code behind it. */
export async function patrolMaker(load: Assets["loadGLB"]) {
  let model: T.Object3D | undefined;
  try { model = await loadPatrol(load); } catch (error) { console.warn("Using the Patrol built in code", error); }
  return (paint: T.ColorRepresentation) => patrolForGarage(model ?? buildPatrol(paint), paint);
}
