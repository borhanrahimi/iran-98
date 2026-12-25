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
| Startup | `main.ts` selects the city. `game.ts` connects the renderer, resize handling, controls, simulation, UI and rendering. `loop.ts` limits elapsed time after stalls. `resolution.ts` lowers the drawing quality on slow machines. `shadows.ts` redraws only moving shadows; mark anything that moves with `userData.moving`. |
| World | `city.ts` defines the city contract. `shiraz.ts` supplies spawn, bounds, guide, places, mission steps and scenery. `world.ts` creates the scene with `lighting.ts` and `assets.ts`. |
| Art | `environment/neighborhood.ts` lays out the street corner and garden, its obstacles and its map outlines. `environment/district.ts` does the same for the surrounding streets and `environment/bazaar.ts` for Vakil Bazaar. `environment/boulevard.ts` and `environment/arg.ts` own the planted median and the Arg, `environment/hotel.ts` Chamran Grand Hotel, `environment/houses.ts` the apartment houses, `environment/goods.ts` what the shops sell, `environment/clutter.ts` poles, bins and benches, `environment/wear.ts` stains, cracks and posters, `environment/signs.ts` the Persian boards, `environment/classics.ts` the Paykan and Patrol, `environment/fleet.ts` all other vehicles and their occupants on shapes from `environment/coachwork.ts`, `environment/parked.ts` the parking bays and plates, `environment/ground.ts` worn ground, `environment/overcast.ts` cloud shadows and `environment/skyline.ts` the unreachable city. Never show the same shop, house, figure or vehicle twice. Draw obstacles and map outlines from the same constants. `environment/cells.ts` splits city-wide meshes for culling after everything is placed. `environment/hafezieh.ts` is the earlier garden and is not loaded. The other environment modules own architecture, geometry tools, procedural textures, materials, plants, sky, mountains and water. Water is flat and stylized, without reflections. Light things at night through `environment/night.ts`. Give small things that cast no shadow a `userData.near` distance to hide them beyond it. Move scenery in shaders; uploading instance buffers every frame stalls the graphics driver. |
| Movement | `input.ts` handles keys, mouse capture and wheel input. `camera.ts` supplies yaw and probes static scenery collected before actors spawn. `player.ts` owns position, rotation, velocity and bounds. `vehicle.ts` owns each drivable car, `garage.ts` its measurements and handling, `boarding.ts` getting in and out, and `door.ts` the four opening doors. `effects.ts` owns exhaust, tyre smoke and tyre marks, `grime.ts` the dust and `wipers.ts` the wipers. `traffic.ts` drives the other vehicles on the loops in `routes.ts`. |
| Characters | `character.ts` builds the procedural rig. `animation.ts` produces its gait and climbing pose, and `reach.ts` places hands. `face.ts` moves lids and mouths, `flutter.ts` hair and hems, `props.ts` adds bags and phones and `idle.ts` holds the player's idle habits. `driver.ts` seats the figure in a car. `shirazModel.ts` loads the authored figures through `assets.loadGLB` and copies poses. `scripts/author-player.py` makes the player and all townspeople on one skeleton; edit its `LOOKS` table, not the GLBs. |
| Map and sound | `map.ts` owns the corner map, full map and waypoint. `navigation.ts` finds walking and driving routes from the city's `blocks`. `audio.ts` synthesizes sound, `engine.ts` the engine, and `footsteps.ts` plays the CC0 step recordings in `public/sounds`. See [docs/WORLD.md](docs/WORLD.md) before changing the layout and run `node scripts/check-map.mjs` afterwards. |
| Interaction | `npc.ts` owns the guide, the marker and the behaviour of the townspeople listed in `shirazPeople.ts`. `chatter.ts` holds overheard conversations. `dialogue.ts` and `mission.ts` keep conversation visibility and mission progress separate. `ui.ts` updates the HTML overlay. `icons.ts` draws every icon; do not use emojis in the game. |

Keep the player root stable during async loading and reset. The current smoke test finds the first top-level Group as the player. Parent scenery under a plain Object3D. The model at `public/models/characters/shiraz-player-lowpoly.glb` is generated by `node scripts/build-player.mjs`; edit the script, not the GLB. The earlier Blender export remains beside it as `shiraz-player.glb`. Either model needs Chest, Head and paired Arm, Forearm, Thigh and Shin bones with R/L suffixes. Preserve the procedural fallback if loading or joint lookup fails.

## Verification

1. Use Node.js 24 LTS as recommended in the README. Install with `npm ci` on a fresh checkout. Reuse the project's existing Vite server if available, otherwise run `npm run dev`. On Windows use `npm.cmd` if PowerShell blocks the npm script.
2. Run `npm run build` after meaningful changes. Open `/smoke.html` on the development server in a WebGL 2 browser and check for PASS. Update tests for changed behavior.
3. For character changes, separately confirm a successful GLB response, visible skinned mesh, hidden fallback and moving joints. Inspect idle, walk, sprint and turns in rendered gameplay. Block the model request to test fallback independently.
4. Check click capture, orbit, wheel zoom, Escape, WASD, Shift, E near the guide, leaving range and R reset as applicable. Compare screenshots at equal viewport sizes for visual changes.
5. For rendering changes, compare `/performance.html` before and after on the same machine.
6. Check the final diff and Git status. Report evidence, warnings and untested areas. Keep documentation aligned with verified behavior.
