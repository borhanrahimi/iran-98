import { type Scene, Vector3 } from "three";
import type { City } from "../cities/city";
import { specFor, type VehicleKind } from "./fleet";
import { standCar } from "./parked";
import type { createTraffic, TrafficCar } from "./traffic";
import { createVehicle, type Vehicle } from "./vehicle";

/** A vehicle left behind goes back to its driver once the player is this far away, in meters. */
const FORGOTTEN = 170;
/** How many get out: the driver first, then the passengers. */
const ABOARD: Partial<Record<VehicleKind, number>> = { taxi: 2, taxivan: 3, minibus: 3, bus: 4 };

/** Lets the player drive any vehicle from the traffic: the same one, with its paint, plates and dents, but empty and with doors that open. */
export function createTakeover(scene: Scene, city: City, traffic: ReturnType<typeof createTraffic> | undefined) {
  const taken = new Map<Vehicle, TrafficCar>();
  function giveBack(vehicle: Vehicle) {
    traffic!.giveBack(taken.get(vehicle)!);
    taken.delete(vehicle);
    vehicle.dispose();
  }
  return {
    /** Whatever stands still in the road within reach. */
    near: (pos: Vector3) => traffic?.stopped(pos),
    nameOf: (car: TrafficCar) => specFor(car.kind).name,
    /** Swaps a car of the traffic for one to drive, and says where its people get out. */
    take(car: TrafficCar): { vehicle: Vehicle; exits: Vector3[] } | undefined {
      const { kind, paint, plate, position, heading } = car, object = `Taken ${kind}`, root = standCar(kind, paint, plate, city.plates, object);
      root.position.set(position.x, city.land?.height(position.x, position.z) ?? 0, position.z);
      root.rotation.y = heading;
      scene.add(root);
      const vehicle = createVehicle(scene, city, { ...specFor(kind), object });
      if (!vehicle) return;
      vehicle.inherit(car.damage.dents);
      traffic!.lend(car);
      taken.set(vehicle, car);
      // The driver by the front wheel, out of the way of the door, and the others on the pavement side
      const { width, depth, z } = vehicle.spec.boxes[0], side = width / 2 + 0.7;
      const exits = Array.from({ length: ABOARD[kind] ?? 1 }, (_, i) => (i ? vehicle.point(-side - (i % 2) * 0.5, z + depth * (0.25 - i * 0.16)) : vehicle.point(side + 0.5, z + depth / 2 - 0.2)));
      return { vehicle, exits };
    },
    /** Vehicles the player has left far behind, or all of them, are taken out of the world and named here. */
    settle(player: Vector3, driven?: Vehicle, all = false) {
      const gone = [...taken.keys()].filter((vehicle) => all || (vehicle !== driven && vehicle.position.distanceTo(player) > FORGOTTEN));
      gone.forEach(giveBack);
      return gone;
    },
  };
}
