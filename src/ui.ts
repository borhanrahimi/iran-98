import type { City } from "./city";

export function createUI(city: City) {
  const panel = document.querySelector("aside")!;
  const task = document.querySelector("#task")!;
  const help = document.querySelector("footer")!;
  const controls = help.textContent;
  document.title = `IRAN 98 · ${city.label}`;
  document.querySelector("#fa")!.textContent = city.guide.greeting;
  document.querySelector("#en")!.textContent = city.guide.translation;

  /** `hint` replaces the control list and stays on screen while it applies. */
  return (open: boolean, label: string, hint?: string) => {
    const text = hint ?? controls;
    if (help.textContent !== text) help.textContent = text;
    help.classList.toggle("hint", hint !== undefined);
    if (task.textContent !== label) task.textContent = label;
    if (panel.hidden === open) panel.hidden = !open;
  };
}
