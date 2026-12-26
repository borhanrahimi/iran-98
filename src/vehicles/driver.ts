import { type BufferGeometry, CylinderGeometry, MathUtils, type Material, Mesh, MeshStandardMaterial, Object3D, TorusGeometry, Vector3 } from "three";
import type { Assets } from "../assets";
import type { CarSpec } from "./garage";
import { reachHand } from "../characters/reach";
import { createFigure } from "../characters/figure";
import type { Vehicle } from "./vehicle";

const { damp, clamp, lerp, smoothstep } = MathUtils;
/** Size of the seated figure, and the length of its leg segments. */
const SMALL = 0.87, THIGH = 0.43, SHIN = 0.38, ANKLE = 0.09;
const ease = (t: number) => smoothstep(t, 0, 1);

/** The seats minus every face above the backrests on the car's left. */
function withoutHeadrests(whole: BufferGeometry, high: number) {
  const { position } = whole.attributes, { index } = whole, low = whole.clone(), kept: number[] = [];
  for (let i = 0, n = (index ?? position).count; i < n; i += 3) {
    const face = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k));
    if (!face.every((v) => position.getX(v) > 0 && position.getY(v) > high)) kept.push(...face);
  }
  low.setIndex(kept);
  return low;
}

interface Cabin {
  spec: CarSpec;
  root: Object3D;
  wheel: Object3D;
  windows: Map<Material, number>;
  seats?: { mesh: Mesh; whole: BufferGeometry; low: BufferGeometry };
}

/** Fits a steering wheel to a car and finds the glass and seats that change while someone drives. */
function fitOut({ parts: root, spec }: Vehicle): Cabin {
  const wheel = new Object3D(), dark = new MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.7 }), { radius } = spec.wheel;
  wheel.add(new Mesh(new TorusGeometry(radius, 0.014, 6, 20), dark), new Mesh(new CylinderGeometry(0.012, 0.012, radius * 2, 5).rotateZ(Math.PI / 2), dark),
    new Mesh(new CylinderGeometry(0.045, 0.05, 0.03, 8).rotateX(Math.PI / 2), dark));
  if (spec.wood) {
    // Broad arms that slope down from the hub, with a bright emblem
    wheel.children[1].visible = false;
    for (const s of [1, -1]) wheel.add(new Mesh(new CylinderGeometry(0.011, 0.02, radius, 6).translate(0, radius / 2, 0).rotateZ(s * 1.95), dark));
    wheel.add(new Mesh(new CylinderGeometry(0.02, 0.02, 0.012, 6).rotateX(Math.PI / 2).translate(0, 0, -0.02), new MeshStandardMaterial({ color: 0xd3d7dd, roughness: 0.3, metalness: 0.35 })));
  }
  wheel.position.set(spec.seat.x, spec.wheel.y, spec.wheel.z);
  wheel.visible = !spec.bike;
  // Its face looks up at the driver
  wheel.rotation.x = -spec.wheel.tilt;
  root.add(wheel);
  const cabin: Cabin = { spec, root, wheel, windows: new Map() };
  root.traverse((node) => {
    const mesh = node as Mesh, material = mesh.material as Material | undefined;
    if (material?.name === "Smoke") cabin.windows.set(material, material.opacity);
    // The one that came with the car stood still
    if (material?.name === "Steering") mesh.visible = false;
    if (material?.name === "Upholstery") cabin.seats = { mesh, whole: mesh.geometry, low: withoutHeadrests(mesh.geometry, spec.door.belt + 0.185) };
  });
  return cabin;
}

/**
 * The player's figure in and beside a car. It belongs to the car, so it never lags behind it.
 * `stage` runs from 0, standing by the closed door, over 1, door open, and 2, seated, to 3, door closed.
 */
export function createDriver(assets: Assets, ready: Vehicle[] = []) {
  const rig = assets.person({ shirt: 0x202028 }, 0, 0);
  const { body, torso, head, arms, elbows, legs, knees, feet } = rig;
  const cabins = new Map(ready.map((vehicle) => [vehicle, fitOut(vehicle)]));
  let vehicle: Vehicle | undefined, cabin: Cabin | undefined, stage = 3, last = 0, straight = 0;
  let steer = 0, sway = 0, nod = 0, rest = 0, foot = 0;
  /** Where the figure stood when it took over from the player: car coordinates and heading. */
  const origin = { x: 0, z: 0, turn: 0 };
  const target = new Vector3(), pole = new Vector3();

  /** Car coordinates to the figure's own. */
  function local(out: Vector3, x: number, y: number, z: number) {
    const dx = x - body.position.x, dz = z - body.position.z, cos = Math.cos(body.rotation.y), sin = Math.sin(body.rotation.y);
    return out.set(dx * cos - dz * sin, y - body.position.y, dx * sin + dz * cos).divideScalar(body.scale.x);
  }

  /** Stands an ankle at a point in car coordinates. */
  function stand(i: number, x: number, y: number, z: number, pitch: number) {
    local(target, x, y, z).sub(legs[i].position);
    const far = clamp(target.length(), 0.2, THIGH + SHIN - 0.002);
    target.setLength(far);
    const bend = Math.acos(clamp((far * far - THIGH * THIGH - SHIN * SHIN) / (2 * THIGH * SHIN), -1, 1));
    const down = THIGH + SHIN * Math.cos(bend), side = Math.asin(clamp(target.x / down, -0.9, 0.9)), y0 = -Math.cos(side) * down, z0 = -SHIN * Math.sin(bend);
    // Turn the bent leg about the hip until its end points at the target
    const lean = Math.atan2(target.z, target.y) - Math.atan2(z0, y0);
    legs[i].rotation.set(Math.atan2(Math.sin(lean), Math.cos(lean)), 0, side);
    knees[i].rotation.set(bend, 0, 0);
    feet[i].rotation.set(pitch - legs[i].rotation.x - bend, 0, -side);
  }

  /** A hand on a point in car coordinates. */
  function hand(i: number, x: number, y: number, z: number, share: number) {
    if (share > 0) reachHand(rig, i, local(target, x, y, z), pole.set((i ? 1 : -1) * 0.75, -0.75, -0.3), share);
  }

  /** Astride a motorcycle: the right leg swings over the seat, the hands go to the grips, and a foot comes down whenever it stops. */
  function ride({ seat, step, wheel }: CarSpec) {
    const arrive = ease(stage / 0.6), over = ease((stage - 0.8) / 1.1), sit = ease((stage - 1.5) / 0.8), scale = lerp(1, 0.96, sit);
    const facing = lerp(-Math.PI / 2, 0, ease(stage / 0.8)), swing = Math.sin(Math.PI * over);
    body.scale.setScalar(scale);
    body.rotation.set(0, origin.turn + Math.atan2(Math.sin(facing - origin.turn), Math.cos(facing - origin.turn)) * arrive, 0);
    const beside = lerp(0.36, seat.x, over);
    body.position.set(lerp(lerp(origin.x, step.x, arrive), beside, ease((stage - 0.5) / 0.5)), lerp(0.9, seat.hip, sit) - 0.9 * scale, lerp(lerp(origin.z, step.z, arrive), seat.z, ease((stage - 0.5) / 0.6)));
    torso.rotation.set(lerp(0.03, 0.2 + nod, sit) + 0.18 * swing, 0, sway * 0.5 + 0.16 * swing);
    torso.position.set(0, -0.9, 0).applyQuaternion(torso.quaternion);
    torso.position.y += 0.9;
    head.rotation.set(0.02 - torso.rotation.x * 0.8, steer * 0.35 * sit, -torso.rotation.z * 0.6);
    const side = Math.cos(body.rotation.y), front = -Math.sin(body.rotation.y);
    for (let i = 0; i < 2; i++) {
      const s = i ? 0.095 : -0.095, x = lerp(origin.x, step.x, arrive) + s * side, z = lerp(origin.z, step.z, arrive) + s * front;
      legs[i].position.set(i ? 0.088 : -0.088, 0.9, 0);
      if (i) {
        // The left foot stays down until the motorcycle rolls
        const up = ease((stage - 2.3) / 0.6) * (1 - foot);
        stand(i, lerp(lerp(x, 0.27, over), 0.17, up), lerp(ANKLE, 0.41, up) + 0.05 * Math.sin(Math.PI * up), lerp(lerp(z, -0.12, over), 0.08, up), 0);
      } else stand(i, lerp(x, -0.17, over), lerp(ANKLE, 0.41, over) + 0.78 * swing, lerp(z, 0.08, over) - 0.42 * swing, 0);
      arms[i].rotation.set(0.05, 0, (i ? 1 : -1) * 0.12);
      elbows[i].rotation.set(-0.3, 0, 0);
      const a = steer * 0.5, u = (i ? 1 : -1) * wheel.radius;
      hand(i, seat.x + u * Math.cos(a), wheel.y + 0.03, wheel.z - u * Math.sin(a) - 0.02, i ? ease((stage - 0.7) / 0.4) : ease((stage - 1.6) / 0.5));
    }
  }

  function pose() {
    if (!cabin) return;
    if (cabin.spec.bike) return ride(cabin.spec);
    const { spec, wheel } = cabin, { seat, door, step } = spec, floor = spec.floor ?? door.low + 0.03;
    // Shares of the way in: hips, right leg, left leg, and the head dipping under the roof
    const sit = ease((stage - 1.08) / 0.8), right = ease((stage - 1) / 0.5), left = ease((stage - 1.5) / 0.5), duck = Math.sin(Math.PI * clamp((stage - 0.95) / 0.95, 0, 1));
    const arrive = ease(stage / 0.35), turned = ease((stage - 0.85) / 0.45), scale = lerp(1, SMALL, sit);
    const standing = { x: step.x, z: Math.min(step.z, door.back + 0.12) };
    // Facing the door at first, then along the car
    const facing = lerp(-Math.PI / 2 - 0.12, 0, turned);
    body.scale.setScalar(scale);
    body.rotation.set(0, origin.turn + Math.atan2(Math.sin(facing - origin.turn), Math.cos(facing - origin.turn)) * arrive, 0);
    const hip = lerp(0.9, seat.hip, sit) + 0.05 * Math.sin(Math.PI * sit);
    body.position.set(
      lerp(lerp(origin.x, standing.x, arrive), seat.x, sit), hip - 0.9 * scale, lerp(lerp(origin.z, standing.z, arrive), seat.z, sit),
    );
    const speaking = 1 - sit;
    torso.rotation.set(lerp(0.03, -0.1 + nod, sit) + duck * 0.42 + 0.1 * Math.sin(Math.PI * clamp(stage, 0, 1)), 0, sway - 0.09 * rest + duck * 0.2);
    torso.position.set(0, -0.9, 0).applyQuaternion(torso.quaternion);
    torso.position.y += 0.9;
    head.rotation.set(0.06 - nod * 0.6 + duck * 0.12, steer * 0.5 * sit - speaking * 0.1, 0.05 * rest - sway * 0.7);

    const side = Math.cos(body.rotation.y), front = -Math.sin(body.rotation.y), spread = 0.095;
    // Right foot over the sill first, then the left one
    for (let i = 0; i < 2; i++) {
      legs[i].position.set(i ? 0.088 : -0.088, 0.9, 0);
      const s = i ? spread : -spread, share = i ? left : right, over = Math.sin(Math.PI * share);
      const outX = lerp(origin.x, standing.x, arrive) + s * side, outZ = lerp(origin.z, standing.z, arrive) + s * front;
      const inX = seat.x + s * 1.15, inZ = seat.z + (i ? 0.56 : 0.66);
      const walk = arrive < 1 ? 0.07 * Math.abs(Math.sin(arrive * Math.PI * 2 + i * Math.PI / 2)) : 0;
      stand(i, lerp(outX, inX, share), lerp(ANKLE + walk, floor + 0.09, share) + over * (door.low * 0.6 + 0.16), lerp(outZ, inZ, share), lerp(0, -0.38, share) + over * 0.3);
    }

    for (let i = 0; i < 2; i++) {
      arms[i].rotation.set(0.05, 0, (i ? 1 : -1) * 0.12);
      elbows[i].rotation.set(-0.3, 0, 0);
    }
    // The handle swings with the door
    const angle = doorAngle() * 1.12, long = door.front - door.back - 0.1, hx = door.hinge + 0.03 + long * Math.sin(angle), hz = door.front - long * Math.cos(angle);
    hand(1, hx, door.belt - 0.1, hz, ease((stage - 0.08) / 0.2) * (1 - ease((stage - 0.98) / 0.22)));
    // From the seat it is pulled shut by the armrest
    const near = long * 0.62;
    hand(1, door.hinge - 0.17 + near * Math.sin(angle), door.belt - 0.12, door.front - near * Math.cos(angle), ease((stage - 1.95) / 0.2) * (1 - ease((stage - 2.72) / 0.2)));
    // Hands at nine and three follow the rim as it turns, and slide back on it past a quarter turn
    const grip = clamp(steer * 1.9, -0.95, 0.95), { radius } = spec.wheel;
    for (let i = 0; i < 2; i++) {
      const a = grip + (i ? -0.12 : Math.PI + 0.12), u = Math.cos(a) * radius, v = -Math.sin(a) * radius * (i ? 1 : 1);
      const share = i ? ease((stage - 2.8) / 0.2) * (1 - rest) : ease((stage - 1.35) / 0.3);
      hand(i, wheel.position.x + u, wheel.position.y + v * Math.cos(wheel.rotation.x) + 0.02, wheel.position.z + v * Math.sin(wheel.rotation.x) - 0.02, share);
    }
    // An easy drive: elbow out of the open window
    if (rest > 0) hand(1, door.hinge - 0.02, door.belt + 0.05, seat.z + 0.33, rest);
  }
  const animate = createFigure(assets, rig, { pose });

  /** Opens as the figure steps up, stays open while it gets in, and closes from inside. */
  const doorAngle = () => (cabin?.spec.bike ? 0 : 1) * ease((stage - 0.28) / 0.6) * (1 - ease((stage - 2.12) / 0.62));

  // The patch of shade under a standing figure is not needed here
  for (const child of body.children) if ((child as Mesh).isMesh) child.visible = false;
  body.visible = false;

  /** Swaps in clear glass and low seats while somebody sits behind them. */
  function dress(on: boolean) {
    if (!cabin) return;
    const { seats, windows } = cabin;
    if (seats) seats.mesh.geometry = on ? seats.low : seats.whole;
    for (const [glass, opacity] of windows) glass.opacity = on ? opacity * 0.24 : opacity;
  }

  return {
    get visible() { return body.visible; },
    /** Puts the figure into or beside a car, or takes it away when called without one. */
    show(next?: Vehicle, at = 3) {
      dress(false);
      vehicle = next;
      foot = 0;
      next?.prepare();
      if (next && !cabins.has(next)) cabins.set(next, fitOut(next));
      cabin = next && cabins.get(next);
      body.visible = !!cabin;
      steer = sway = nod = last = rest = straight = 0;
      stage = at;
      if (!cabin) return;
      const { step, door } = cabin.spec;
      Object.assign(origin, { x: step.x, z: Math.min(step.z, door.back + 0.12), turn: -Math.PI / 2 });
      cabin.root.add(body);
      dress(true);
      animate(0, 0);
    },
    /** Lets go of a car that is taken out of the world. */
    forget(gone: Vehicle) { cabins.delete(gone); },
    /** Takes over from the player where they stand, in car coordinates. */
    from(x: number, z: number, turn: number) { Object.assign(origin, { x, z, turn }); },
    /** Moves the figure to a stage of getting in; the car's door and springs follow. */
    board(dt: number, at: number) {
      if (!vehicle) return;
      stage = at;
      vehicle.board(dt, doorAngle(), ease((stage - 1.1) / 0.6) * (1 - 0.6 * ease((stage - 2) / 0.8)));
      animate(0, dt);
    },
    update(dt: number) {
      if (!vehicle || !cabin || !dt) return;
      const { speed } = vehicle, surge = (speed - last) / dt;
      last = speed;
      stage = 3;
      steer = damp(steer, clamp(vehicle.steer / cabin.spec.lock, -1, 1), 10, dt);
      // The elbow only goes out on a straight, steady road
      straight = Math.abs(steer) > 0.12 || surge < -4 || speed < 4 ? 0 : straight + dt;
      rest = damp(rest, straight > 2.5 ? 1 : 0, straight ? 3 : 9, dt);
      if (rest < 0.001) rest = 0;
      // Leans out of corners, back under power and forward under braking
      sway = damp(sway, clamp(vehicle.steer * speed * 0.05, -0.12, 0.12), 6, dt);
      nod = damp(nod, clamp(-surge * 0.012, -0.05, 0.13), 7, dt);
      foot = damp(foot, Math.abs(speed) < 0.8 ? 1 : 0, 7, dt);
      cabin.wheel.rotation.z = -steer * 1.9;
      animate(0, dt);
    },
  };
}
export type Driver = ReturnType<typeof createDriver>;
