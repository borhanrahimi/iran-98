import type { City } from "./cities/city";
import { iconElement, type IconName } from "./icons";

export function createUI(city: City) {
  const panel = document.querySelector("aside")!;
  const task = document.querySelector("#task")!;
  const help = document.querySelector("footer")!;
  const controls = help.textContent;
  document.title = `IRAN 98 · ${city.label}`;
  const fa = document.querySelector("#fa")!, en = document.querySelector("#en")!;

  // Distance along the marked route, and the name of the place just entered
  const far = document.createElement("small"), sign = document.createElement("div");
  far.id = "far";
  sign.id = "place";
  task.after(far);
  const clock = document.createElement("small");
  clock.id = "clock";
  const time24 = document.createElement("span");
  let shown: IconName | undefined;
  clock.append(time24);
  far.after(clock);
  document.body.append(sign);
  // What people nearby say to each other, over the head of whoever speaks
  const bubble = document.createElement("div"), said = document.createElement("b"), meant = document.createElement("div");
  bubble.id = "chatter";
  said.lang = "fa";
  said.dir = "rtl";
  bubble.append(said, meant);
  document.body.append(bubble);
  let here = "";
  function arrive(x: number, z: number) {
    const inside = <P extends { x: number; z: number; radius: number }>(list: P[]) => list.filter((p) => Math.hypot(p.x - x, p.z - z) < p.radius).sort((a, b) => a.radius - b.radius)[0];
    const place = inside(city.places) ?? inside(city.quarters ?? []);
    if ((place?.name ?? "") === here) return;
    here = place?.name ?? "";
    sign.classList.remove("show");
    if (!place) return;
    sign.innerHTML = "";
    const persian = document.createElement("b"), name = document.createElement("span");
    persian.textContent = place.persian;
    name.textContent = place.name;
    sign.append(persian, name);
    // Restart the fade
    void sign.offsetWidth;
    sign.classList.add("show");
  }

  /** Shows a line at a point of the screen, in pixels, or nothing. Follows the choice of languages for dialogue. */
  function overhear(line?: { persian: string; english: string }, x = 0, y = 0) {
    bubble.classList.toggle("show", !!line);
    if (!line) return;
    if (said.textContent !== line.persian) {
      said.textContent = line.persian;
      meant.textContent = line.english;
    }
    said.hidden = (fa as HTMLElement).hidden;
    meant.hidden = (en as HTMLElement).hidden;
    bubble.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
  }

  /** `hint` replaces the control list and stays on screen while it applies. */
  const render = (line: { greeting: string; translation: string } | undefined, label: string, hint: string | undefined, trip: { distance: number; waypoint: boolean; pos: { x: number; z: number } }, time = "", sky?: IconName) => {
    if (time24.textContent !== time) time24.textContent = time;
    if (sky && sky !== shown) {
      if (shown) clock.firstChild!.remove();
      clock.prepend(iconElement(shown = sky));
    }
    const text = hint ?? controls;
    if (help.textContent !== text) help.textContent = text;
    help.classList.toggle("hint", hint !== undefined);
    if (task.textContent !== label) task.textContent = label;
    if (line && fa.textContent !== line.greeting) {
      fa.textContent = line.greeting;
      en.textContent = line.translation;
    }
    const left = trip.distance > 1 ? `${trip.waypoint ? "Waypoint · " : ""}${Math.max(5, Math.round(trip.distance / 5) * 5)} m` : "";
    if (far.textContent !== left) far.textContent = left;
    far.classList.toggle("waypoint", trip.waypoint);
    arrive(trip.pos.x, trip.pos.z);
    if (panel.hidden === !!line) panel.hidden = !line;
  };
  return Object.assign(render, { overhear });
}
