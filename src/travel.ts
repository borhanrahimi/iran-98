import type { City } from "./cities/city";
import { CITIES } from "./cities";

/** Where the planes go. A city opens by itself as soon as `cities/index.ts` knows it. The numbers are invented. */
const FLIGHTS: { id: string; name: string; persian: string; number: string; time: string }[] = [
  { id: "shiraz", name: "Shiraz", persian: "شیراز", number: "IR98 071", time: "14:10" },
  { id: "tehran", name: "Tehran", persian: "تهران", number: "IR98 021", time: "14:35" },
  { id: "isfahan", name: "Isfahan", persian: "اصفهان", number: "IR98 031", time: "15:20" },
  { id: "rasht", name: "Rasht", persian: "رشت", number: "IR98 013", time: "16:05" },
  { id: "kish", name: "Kish Island", persian: "کیش", number: "IR98 076", time: "17:45" },
];
/** Destinations other than the city being played, for the board in the hall and the panel at the desk. */
export const flightsFrom = (city: Pick<City, "name">) => FLIGHTS.filter(({ name }) => name !== city.name).map((flight) => ({ ...flight, open: Object.hasOwn(CITIES, flight.id) }));

/** The address of a city reached by plane. Keeps the other settings of the game. */
export function flightTo(id: string, address = location.search) {
  const query = new URLSearchParams(address);
  query.set("city", id);
  query.set("via", "air");
  return `?${query}`;
}

/** The panel at the check-in desk. `leave` is called with the address of the chosen city. */
export function createTravel(city: City, leave = (address: string) => { location.search = address; }) {
  const panel = document.createElement("dialog"), list = document.createElement("ul"), close = document.createElement("button");
  panel.id = "flights";
  panel.innerHTML = `<h2>Departures <span lang="fa" dir="rtl">پروازهای خروجی</span></h2>`;
  let gone = false;
  for (const { id, name, persian, number, time, open } of flightsFrom(city)) {
    const row = document.createElement("li"), go = document.createElement("button");
    go.innerHTML = `<time>${time}</time><b>${name}</b><b lang="fa" dir="rtl">${persian}</b><i>${number}</i><em>${open ? "Boarding" : "Not open yet"}</em>`;
    go.disabled = !open;
    go.onclick = () => {
      if (gone) return;
      gone = true;
      panel.dataset.leaving = "";
      panel.querySelector("h2")!.textContent = `Flight to ${name}`;
      setTimeout(() => leave(flightTo(id)), 900);
    };
    row.append(go);
    list.append(row);
  }
  close.textContent = "Close";
  close.className = "close";
  close.onclick = () => panel.close();
  panel.append(list, close);
  document.body.append(panel);
  return {
    get open() { return panel.open; },
    /** Whether somebody at a point can reach the desk. */
    near: ({ x, z }: { x: number; z: number }) => !!city.airport && Math.hypot(x - city.airport.desk[0], z - city.airport.desk[1]) < 2.4,
    show() {
      if (document.pointerLockElement) document.exitPointerLock();
      panel.showModal();
    },
    close() { panel.close(); },
  };
}
