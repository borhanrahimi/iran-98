import type { City } from "./city";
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
  let here = "";
  function arrive(x: number, z: number) {
    const place = city.places.filter((p) => Math.hypot(p.x - x, p.z - z) < p.radius).sort((a, b) => a.radius - b.radius)[0];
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

  /** `hint` replaces the control list and stays on screen while it applies. */
  return (line: { greeting: string; translation: string } | undefined, label: string, hint: string | undefined, trip: { distance: number; waypoint: boolean; pos: { x: number; z: number } }, time = "", sky?: IconName) => {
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
}
