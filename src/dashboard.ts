import type { CarSpec } from "./vehicles/garage";

/** Center and radius of the dial, and the sweep of its needle from the lower left to the lower right, in degrees. */
const MIDDLE = 90, RADIUS = 74, FROM = -130, SWEEP = 260;
const KMH = 3.6;

const spot = (angle: number, radius: number) => {
  const a = (angle * Math.PI) / 180;
  return `${(MIDDLE + Math.sin(a) * radius).toFixed(2)} ${(MIDDLE - Math.cos(a) * radius).toFixed(2)}`;
};
const arc = `M${spot(FROM, RADIUS)} A${RADIUS} ${RADIUS} 0 1 1 ${spot(FROM + SWEEP, RADIUS)}`;

/** Speedometer with the name of the car, on screen while someone drives. */
export function createDashboard() {
  const root = document.createElement("div");
  root.id = "dash";
  root.hidden = true;
  root.innerHTML = `<svg viewBox="0 0 180 156" aria-hidden="true"><path class="track" d="${arc}"/><path class="fill" d="${arc}" pathLength="100"/><g></g><path class="needle" d="M${MIDDLE} 24V44"/></svg>
    <output><b>0</b><span>km/h</span></output><i>R</i><div class="car"><strong></strong><span lang="fa" dir="rtl"></span></div><div class="state"><span>Condition</span><div><b></b></div></div>`;
  document.body.append(root);
  const find = <E extends Element>(selector: string) => root.querySelector<E>(selector)!;
  const fill = find<SVGPathElement>(".fill"), needle = find<SVGPathElement>(".needle"), marks = find<SVGGElement>("g");
  const number = find("b"), reverse = find<HTMLElement>("i"), name = find("strong"), persian = find(".car span"), state = find<HTMLElement>(".state b");
  let car: CarSpec | undefined, top = 60, shown = -1, sound = -1;

  /** Each car has a dial that reaches just past its own top speed. */
  function fit(spec: CarSpec) {
    car = spec;
    shown = -1;
    top = Math.ceil((spec.speed * KMH + 2) / 10) * 10;
    name.textContent = spec.name;
    persian.textContent = spec.persian;
    let ticks = "";
    for (let v = 0; v <= top; v += 5) {
      const angle = FROM + (v / top) * SWEEP, long = v % 10 === 0;
      ticks += `<path d="M${spot(angle, 66)} L${spot(angle, long ? 58 : 62)}"/>`;
      if (long) ticks += `<text x="${spot(angle, 48).replace(" ", '" y="')}">${v}</text>`;
    }
    marks.innerHTML = ticks;
  }

  /** `speed` in m/s, negative in reverse, and `health` from 1 for a sound car to 0. Without a car the dashboard goes away. */
  return (spec?: CarSpec, speed = 0, health = 1) => {
    if (root.hidden !== !spec) {
      root.hidden = !spec;
      document.body.classList.toggle("driving", !!spec);
    }
    if (!spec) return;
    if (spec !== car) fit(spec);
    const left = Math.max(3, Math.round(health * 100));
    if (left !== sound) {
      sound = left;
      state.style.width = `${left}%`;
      state.style.background = left > 65 ? "#7fd08a" : left > 30 ? "#ffc400" : "#ff5a3c";
    }
    const kmh = Math.round(Math.abs(speed) * KMH * 10) / 10;
    reverse.hidden = speed > -0.2;
    if (kmh === shown) return;
    shown = kmh;
    const share = Math.min(1, kmh / top), text = String(Math.round(kmh));
    if (number.textContent !== text) number.textContent = text;
    fill.style.strokeDasharray = `${share * 100} 200`;
    needle.setAttribute("transform", `rotate(${FROM + share * SWEEP} ${MIDDLE} ${MIDDLE})`);
  };
}
