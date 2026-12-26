import type { Quality } from "./resolution";

/** How a picture is drawn. `shadows` is the share of the full shadow distance and `detail` how far small things stay visible. */
export interface Preset extends Quality { shadows: number; detail: number }
export type Graphics = "auto" | "low" | "medium" | "high";

export const PRESETS: Record<Exclude<Graphics, "auto">, Preset> = {
  low: { scale: 0.7, fine: false, shadows: 0.5, detail: 0.5 },
  medium: { scale: 1, fine: false, shadows: 1, detail: 1 },
  high: { scale: 1, fine: true, shadows: 1.5, detail: 1.6 },
};

/** Multiplies every `userData.near` distance. At a half or less, plants show their simpler leaves everywhere. */
export const DETAIL = { reach: 1 };

const KEY = "iran98.graphics";
/** The choice made last time. Browsers may refuse storage; then the game measures for itself. */
export function savedGraphics(): Graphics {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved && saved in PRESETS) return saved as Graphics;
  } catch { /* no storage */ }
  return "auto";
}
export function saveGraphics(choice: Graphics) {
  try { localStorage.setItem(KEY, choice); } catch { /* no storage */ }
}
