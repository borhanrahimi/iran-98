import { startGame } from "./game";
import { shiraz } from "./shiraz";

const loading = document.querySelector<HTMLElement>("#loading");
startGame(shiraz).then(() => {
  if (!loading) return;
  loading.style.opacity = "0";
  setTimeout(() => loading.remove(), 700);
}, (error) => {
  console.error(error);
  if (loading) loading.textContent = "The game could not start. It needs a browser with WebGL 2.";
});
