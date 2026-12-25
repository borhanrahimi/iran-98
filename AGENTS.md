# IRAN 98 development guide

## Direction

Build an original third-person open-world game set in Iran. Start with a playable Shiraz neighborhood around Hafezieh, then expand to Tehran, Isfahan, Rasht, Kish and other cities. Aim for detailed stylized low-poly 3D, recognizable Iranian architecture and vehicles, culturally grounded Persian dialogue and believable movement. Treat visual references as art direction. Follow the requested phase in [ROADMAP.md](ROADMAP.md).

## Working agreement

- Inspect the checkout, branch, staged and unstaged diffs, untracked assets and relevant tests before editing. Preserve unrelated local work. Never commit or push without explicit permission.
- Work one phase at a time. Keep changes focused, preserve working gameplay and explain any assumptions or remaining issues. Avoid unnecessary dependencies.
- Use strict TypeScript, Three.js and Vite. Use Blender for character authoring and export runtime assets as GLB. Keep asset paths and rig contracts consistent across development and production.
- Favor reusable geometry, instancing and shared materials. Avoid per-frame allocations in hot paths. Measure rendering cost on representative hardware before expanding scene complexity.
- Keep gameplay in meters and seconds. Use elapsed time for motion, preserve camera-relative controls and drive gait from actual displacement. Keep Persian text UTF-8 and verify right-to-left display and English translation.

## Architecture

Paths below are relative to `src/` unless stated otherwise.

| Area | Responsibility |
| --- | --- |
| Startup | `main.ts` selects the city. `game.ts` connects the renderer, resize handling, controls, simulation, UI and rendering. `loop.ts` limits elapsed time after stalls. |
| World | `city.ts` defines the city contract. `shiraz.ts` supplies spawn, bounds, guide, mission and scenery. `world.ts` creates the scene with `lighting.ts` and `assets.ts`. |
| Art | `environment/neighborhood.ts` lays out the street corner and garden, its obstacles and its minimap outlines. `environment/hafezieh.ts` is the earlier garden and is not loaded. The other environment modules own architecture, geometry tools, procedural textures, materials, plants, sky, mountains and water. Keep detail layers and the shared water reflection pass intact. |
| Movement | `input.ts` handles keys, mouse capture and wheel input. `camera.ts` supplies yaw and probes static scenery collected before actors spawn. `player.ts` owns position, rotation, velocity and bounds. |
| Characters | `character.ts` builds the procedural rig. `animation.ts` produces its gait. `shirazModel.ts` loads the custom player through `assets.loadGLB` and copies poses. The guide retains the procedural rig. |
| Interaction | `npc.ts` owns guide proximity and the marker. `dialogue.ts` and `mission.ts` keep conversation visibility and completion separate. `ui.ts` updates the HTML overlay. |

Keep the player root stable during async loading and reset. The current smoke test finds the first top-level Group as the player. Parent scenery under a plain Object3D. The model at `public/models/characters/shiraz-player.glb` needs Chest, Head and paired Arm, Forearm, Thigh and Shin bones with R/L suffixes. Preserve the procedural fallback if loading or joint lookup fails.

## Verification

1. Use Node.js 24 LTS as recommended in the README. Install with `npm ci` on a fresh checkout. Reuse the project's existing Vite server if available, otherwise run `npm run dev`. On Windows use `npm.cmd` if PowerShell blocks the npm script.
2. Run `npm run build` after meaningful changes. Open `/smoke.html` on the development server in a WebGL 2 browser and check for PASS. Update tests for changed behavior.
3. For character changes, separately confirm a successful GLB response, visible skinned mesh, hidden fallback and moving joints. Inspect idle, walk, sprint and turns in rendered gameplay. Block the model request to test fallback independently.
4. Check click capture, orbit, wheel zoom, Escape, WASD, Shift, E near the guide, leaving range and R reset as applicable. Compare screenshots at equal viewport sizes for visual changes.
5. Check the final diff and Git status. Report evidence, warnings and untested areas. Keep documentation aligned with verified behavior.
