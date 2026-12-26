import { startGame } from "./game";
import { loadCity } from "./cities";

const loading = document.querySelector<HTMLElement>("#loading");
const query = new URLSearchParams(location.search);
loadCity(query.get("city")).then((city) => {
  const [persian, english] = [loading?.querySelector("span"), loading?.querySelector("i")?.nextSibling];
  if (persian) persian.textContent = city.persian;
  if (english) english.textContent = `Loading ${city.name}…`;
  // Passengers begin outside the terminal
  return startGame(query.get("via") === "air" && city.airport ? { ...city, spawn: city.airport.arrival } : city);
}).then(() => {
  if (!loading) return;
  loading.style.opacity = "0";
  setTimeout(() => loading.remove(), 700);
}, (error) => {
  console.error(error);
  if (loading) loading.textContent = "The game could not start. It needs a browser with WebGL 2.";
});
