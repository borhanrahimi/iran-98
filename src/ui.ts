import type { City } from "./city";

export function createUI(city: City) {
  const panel = document.querySelector("aside")!;
  const task = document.querySelector("#task")!;
  const help = document.querySelector("footer")!;
  const controls = help.textContent;
  document.querySelector("small")!.textContent = city.label;
  document.querySelector("#fa")!.textContent = city.guide.greeting;
  document.querySelector("#en")!.textContent = city.guide.translation;

  return (near: boolean, open: boolean, label: string) => {
    const hint = near ? (open ? "E · Close" : "E · Talk to guide") : controls;
    if (help.textContent !== hint) help.textContent = hint;
    if (task.textContent !== label) task.textContent = label;
    if (panel.hidden === open) panel.hidden = !open;
  };
}
