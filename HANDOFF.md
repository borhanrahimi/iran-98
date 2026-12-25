# IRAN 98 · December 25, 2026

## Where we left off

Shiraz is playable on `feature/game-architecture`. The working tree includes uncommitted character, pedestrian, camera and Peugeot 206 changes. Keep the untracked Blender and GLB files with their authoring scripts. Nothing was staged or committed in this session.

This pass changed `src/player.ts` and `scripts/check-gait.mjs`. A turn now eases out at the same angle even if a frame crosses the speed limit transition. At matching times across 30, 60 and 120 FPS, the maximum heading difference for a 90° turn dropped from 0.436° to under 0.000001°. Both directions passed.

The production build and the gait, district, driving and people scripts passed. Headless Chrome passed /smoke.html, /character.html (HTTP 200, 12 bones) and /character.html?blocked (404, fallback). Reviewed idle, walk, sprint and turn stills. Used Node 22.16.0 locally. Recheck with the recommended Node 24 LTS. Vite flagged the 734.34 kB main chunk.

## Start here on December 26

1. Reuse http://localhost:5173/ if running, otherwise run `npm.cmd run dev`. On open pavement, sprint forward and switch to A or D, then release. Watch the planted shoe against a paving seam through the turn and stop. Check live mouse capture, orbit, wheel zoom and Escape too.
2. Extend `node scripts/check-gait.mjs` to measure planted-foot drift in both horizontal axes during those turns. The existing stance measurement covers straight travel only. Record a baseline before tuning `src/animation.ts`. Keep straight-line drift below 12 mm and preserve the turn timing test.
3. Rerun the build and browser pages above. Review the pending assets and code together before a clean-checkout verification.

## Added later the same night

Vakil Bazaar, the full map with directions, a second mission step, synthesized sound and a loading screen. [docs/WORLD.md](docs/WORLD.md) describes them. These changes are uncommitted too.

- Listen to the sound and adjust the levels in `src/audio.ts`. It has only been tested without speakers.
- Frame time is 37–44 ms on Intel UHD 770. Do a performance pass before adding more scenery.
