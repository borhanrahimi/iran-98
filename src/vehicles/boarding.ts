import { MathUtils, Vector3 } from "three";
import type { Driver } from "./driver";
import type { createPlayer } from "../player";
import type { Vehicle } from "./vehicle";

type Player = ReturnType<typeof createPlayer>;
/** Seconds for opening the door, sitting down and pulling it shut; and for the way out. */
const IN = [0.6, 0.85, 0.6], OUT = [0.6, 0.85, 0.5];
/** Longest walk to the door, after which the player is put beside it. */
const PATIENCE = 7;

/** Walks the player round to the driver's door, opens it, sits them down and closes it again; and the same back out. */
export function createBoarding(player: Player, driver: Driver, sound?: (shut: boolean) => void) {
  let car: Vehicle | undefined, walking = false, leaving = false, stage = 0, waited = 0, done: (() => void) | undefined;
  const goal = new Vector3(), spot = new Vector3();

  function toCar({ x, z }: { x: number; z: number }) {
    const dx = x - car!.position.x, dz = z - car!.position.z, cos = Math.cos(car!.heading), sin = Math.sin(car!.heading);
    return { x: dx * cos - dz * sin, z: dx * sin + dz * cos };
  }

  function door(vehicle: Vehicle) {
    const { step, door } = vehicle.spec;
    return vehicle.point(step.x, Math.min(step.z, door.back + 0.12), spot);
  }

  /** Next point on the way round the car, in world space. */
  function ahead() {
    const { step, boxes: [body] } = car!.spec, { x, z } = toCar(player.position);
    const side = body.width / 2 + 0.5, end = body.depth / 2 + 0.5;
    if (x > body.width / 2 + 0.2 && Math.abs(z) < end + 0.3) return goal.copy(door(car!));
    // Round whichever end is nearer
    const way = z >= body.z ? 1 : -1;
    if (x > -side + 0.25 && Math.abs(z) > end - 0.3) return car!.point(side + 0.15, way * (end - 0.05), goal);
    if (x > -body.width / 2 - 0.1 && Math.abs(z) < end - 0.3) return car!.point(x < 0 ? -side - 0.1 : side + 0.1, z, goal);
    return car!.point(-side + 0.3, way * (end + 0.1), goal);
  }

  /** Hands over from the walking player to the figure that belongs to the car. */
  function sit() {
    walking = false;
    const { x, z } = toCar(player.position), turn = player.rotation.y - car!.heading;
    driver.show(car, 0);
    driver.from(x, z, turn);
    stage = 0;
    driver.board(0, 0);
    player.ride(player.position, player.rotation.y);
  }

  return {
    get active() { return !!car; },
    /** True from the moment the figure stands in for the player. */
    get aboard() { return !!car && !walking; },
    /** Starts getting in. Returns false if there is no room at the driver's door. */
    enter(vehicle: Vehicle, then: () => void) {
      if (!vehicle.free(door(vehicle))) return false;
      car = vehicle;
      done = then;
      walking = true;
      leaving = false;
      waited = 0;
      return true;
    },
    /** Starts getting out, or returns false when the driver's side is blocked. */
    leave(vehicle: Vehicle, then: () => void) {
      if (!vehicle.free(door(vehicle))) return false;
      car = vehicle;
      done = then;
      walking = false;
      leaving = true;
      stage = 3;
      driver.show(vehicle, 3);
      return true;
    },
    cancel() {
      car = done = undefined;
      walking = false;
    },
    update(dt: number) {
      if (!car) return;
      if (walking) {
        waited += dt;
        const to = ahead(), dx = to.x - player.position.x, dz = to.z - player.position.z, far = door(car).distanceTo(player.position);
        // Close enough for the first step, which the figure takes itself
        if (player.position.y < car.position.y + 0.07 + Math.abs(car.root.rotation.x) && Math.hypot(spot.x - player.position.x, spot.z - player.position.z) < 0.3) sit();
        else if (waited > PATIENCE) {
          player.position.copy(door(car));
          sit();
        } else player.update(dt, { dx, dz, running: far > 3.4 }, 0);
        return;
      }
      const pace = leaving ? OUT : IN, i = Math.min(2, Math.max(0, leaving ? Math.ceil(stage) - 1 : Math.floor(stage)));
      const before = stage;
      stage = MathUtils.clamp(stage + (leaving ? -1 : 1) * dt / pace[i], 0, 3);
      driver.board(dt, stage);
      const crossed = (at: number) => (before < at) !== (stage < at);
      if (!car.spec.bike && crossed(0.3)) sound?.(leaving);
      if (!car.spec.bike && crossed(2.68)) sound?.(!leaving);
      // The camera follows the figure across
      const { step, door: { back } } = car.spec, share = MathUtils.smoothstep(stage, 1, 2);
      car.point(step.x * (1 - share), Math.min(step.z, back + 0.12) * (1 - share), goal);
      player.ride(goal, leaving ? car.heading : player.rotation.y);
      if (leaving ? stage > 0 : stage < 3) return;
      const finished = done;
      car = done = undefined;
      finished?.();
    },
  };
}
