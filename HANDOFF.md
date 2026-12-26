# IRAN 98 · December 25, 2026

## Where we left off

Shiraz is playable on `feature/game-architecture`. Everything up to item 20 in [ROADMAP.md](ROADMAP.md) is committed in a46325d. Items 21 and 22 followed in 9fd2b82. Items 23 to 25, with traffic, new vehicles, the crowd and Chamran Grand Hotel, followed in 9cab764. The photographed Pride and hotel, the drivable parked cars, the vehicle models, simpler distant trees and the new folders for cities, vehicles and characters are not committed yet. The paths below are from before that move; [docs/CITIES.md](docs/CITIES.md) shows where things are now.

An earlier pass changed `src/player.ts` and `scripts/check-gait.mjs`. A turn now eases out at the same angle even if a frame crosses the speed limit transition. At matching times across 30, 60 and 120 FPS, the maximum heading difference for a 90° turn dropped from 0.436° to under 0.000001°. Both directions passed.

The production build and the gait, district, driving and people scripts passed. Headless Chrome passed /smoke.html, /character.html (HTTP 200, 12 bones) and /character.html?blocked (404, fallback). Reviewed idle, walk, sprint and turn stills. Used Node 22.16.0 locally. Recheck with the recommended Node 24 LTS. Vite flagged the 734.34 kB main chunk.

## Start here on December 26

1. Reuse http://localhost:5173/ if running, otherwise run `npm.cmd run dev`. On open pavement, sprint forward and switch to A or D, then release. Watch the planted shoe against a paving seam through the turn and stop. Check live mouse capture, orbit, wheel zoom and Escape too.
2. Extend `node scripts/check-gait.mjs` to measure planted-foot drift in both horizontal axes during those turns. The existing stance measurement covers straight travel only. Record a baseline before tuning `src/characters/animation.ts`. Keep straight-line drift below 12 mm and preserve the turn timing test.
3. Rerun the build and browser pages above. Review the pending assets and code together before a clean-checkout verification.

## Added later the same night

Vakil Bazaar, the full map with directions, a second mission step, sound and a loading screen. [docs/WORLD.md](docs/WORLD.md) describes them.

- Listen to the sound and adjust the levels in `src/audio.ts` and `src/footsteps.ts`. It has only been tested without speakers.
- The performance pass is done. See item 18 in [ROADMAP.md](ROADMAP.md) and `/performance.html`.
- The flat pale disc behind the bazaar was the sky dome cut off by the draw distance. It is fixed.
- Items 19 to 22 in [ROADMAP.md](ROADMAP.md) list what changed last and what is still open.
