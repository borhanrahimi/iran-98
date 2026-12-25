# IRAN 98 | Shiraz 071

An original Three.js walking prototype set in a fictional garden inspired by Hafezieh. Scenery is generated at startup. The player uses a Blender mesh with a 12-bone skeleton.

## Player assets

Open `art/characters/shiraz-streetwear.blend` in Blender 4.5 for editing. The game loads `public/models/characters/shiraz-streetwear.glb`. Export the mesh and armature together as GLB with +Y up, skinning and material vertex colors enabled. Preserve the object names and bone rest transforms for `src/shirazModel.ts`.

To regenerate both files from the scripted design, run the following from the project root. Save any manual edits separately first. The first command rebuilds the base rig and is only needed when its generator changes.

```powershell
node scripts/build-player.mjs
& 'C:/Program Files/Blender Foundation/Blender 4.5/blender.exe' --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/author-player.py
```

On the development server, open `/character.html` for four gameplay poses, `/character.html?front` for the reverse angle and `/character.html?blocked` for a simulated missing GLB.

Run `node scripts/check-gait.mjs` to simulate walks, sprints, turns, stops and resets at 30, 60 and 120 frames per second. The test measures forward ankle drift on flat ground during steady straight travel. Each contact spans consecutive samples within 3 mm of resting ankle height. The tolerance is 12 mm of drift per contact.

## Parked 206

The white car at spawn uses `public/models/vehicles/shiraz-206.glb`. Its editable Blender file is `art/vehicles/shiraz-206.blend`. Keep the object name `Shiraz206`, the origin on the road and the nose toward game +Z. The game adds the Persian plates and 206 badge. The three distant cars share procedural geometry, which also covers the foreground car if loading fails.

Run the following from the project root to regenerate both vehicle files. Save manual edits separately before rebuilding.

```powershell
& 'C:/Program Files/Blender Foundation/Blender 4.5/blender.exe' --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/author-206.py
```

Use `/vehicle.html` on the Vite server for four views and a material check. Use `/vehicle.html?blocked` to simulate a missing GLB and verify the number of parked cars.

## Run

Use Node.js 24 LTS and a WebGL 2 browser.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Run `npm run build` to type-check in strict mode and produce `dist/`.

## Play and verify

The default view uses a multisampled HDR buffer on supported WebGL 2 devices, with screen-space ambient occlusion and color grading. It caps the drawing buffer at 3.7 million pixels. Open `/?quality=balanced` for direct rendering at up to 2.1 million pixels. This is also the fallback when 4× multisampling on half-float color targets is unavailable. Both paths retain the garden reflection and real-time shadows.

Click the game to capture the mouse. Move the mouse to orbit, scroll to zoom and press Escape to release it. Walk relative to the camera with WASD and hold either Shift to run. Follow the yellow marker with W. Press E near the guide to show the Persian greeting and English translation. The marker disappears and the objective changes. Press E again to close, or walk away. Return to reopen the conversation. R restores the spawn, camera, marker, objective and car.

Press E beside the white 206 to drive. W accelerates, S brakes and then reverses, A and D steer, and Space is the handbrake. The camera swings in behind the car unless you move the mouse. Slow down and press E to get out.

`node scripts/check-district.mjs` walks every street loop in both directions. `node scripts/check-driving.mjs` tests steering, braking, crashes, getting out and full laps. Neither needs a browser.

For a repeatable smoke test open `/smoke.html` on the development server. The page renders the first frame in WebGL, then advances the actual game loop in 50 ms steps with synthetic keyboard events. It reports PASS or the failing assertion. This checks game state and DOM behavior. Inspect visual smoothness separately on the main page.

## Architecture

All modules below live in `src/`. One game instance owns the page for its lifetime.

- `main.ts` selects the city. `game.ts` initializes the renderer, handles resizing, and connects controls to gameplay and UI.
- `world.ts` creates the scene, installs `lighting.ts`, and awaits the city's scenery builder. `assets.ts` supplies basic meshes, characters and the shared animation clock. Its optional `loadGLB(url)` imports the Three.js loader on demand and returns the parsed model and clips. A builder can add the returned model's scene to the world.
- `loop.ts` caps elapsed time at 250 ms. `input.ts` handles pointer lock, mouse look, zoom and held keys, filters repeated actions and clears movement on blur.
- `player.ts` smooths camera-relative velocity in the XZ plane, clamps movement to city bounds, slides around the city's `blocks` through `collision.ts` and drives `animation.ts` from actual distance traveled. Units are meters and seconds. `camera.ts` orbits a shoulder-height target and checks static scenery for obstructions before placing the camera.
- `vehicle.ts` drives the scenery object named by the city's `car`. It uses a kinematic bicycle model about the rear axle and tests three circles along the body against the city's `blocks`. `game.ts` switches between walking and driving.
- `npc.ts` owns the guide, interaction radius and marker. `dialogue.ts` controls conversation visibility independently of completion in `mission.ts`. Leaving range closes the panel while completion persists until reset. `ui.ts` updates the DOM when displayed values change. `minimap.ts` draws the city's `map` outlines around the player.

## Environment art

`shiraz.ts` calls `environment/neighborhood.ts`, which lays out the street corner, gateway and garden from reusable parts in `src/environment/`. It also exports the player's obstacles and the minimap outlines, so all three share one set of positions. The earlier enclosed garden remains in `hafezieh.ts` and `entrance.ts` but is not loaded.

- `lowpoly.ts` builds faceted trees, cypresses, roses and bougainvillea. Leaves do not cast shadows except on the tree beside the spawn point; the opaque hearts of the crowns do.
- `district.ts` adds the cross streets, east street, residential block, shops and their obstacles and map outlines.
- `street.ts` builds the road, kerbs, houses and pierced screens. Lay street scenery out along a straight road; `followBend()` then shifts it onto the curve. Use `bend()` for anything added afterwards. `car.ts` builds the parked hatchback. `visitors.ts` places two standing visitors.

- `kit.ts` has the shared tools: seeded random, noise, geometry merging, arches, turned profiles and `instances()`, which draws any number of copies in one call.
- `textures.ts` paints stone, brick, tilework and foliage onto canvases. `materials.ts` turns them into one shared material set and adds wind to foliage.
- `architecture.ts` builds the pavilion, arcade bays, columned hall and pots. `plants.ts` builds cypresses, orange trees, flowers, hedges and grass. Both take lists of placements.
- `water.ts` draws every pool with one reflection pass. All pools must share one level.
- `sky.ts` owns the sun direction, haze, clouds and environment light. `lighting.ts` adds the matching sun and shadows. `mountains.ts` builds the skyline.

`character.ts` builds the jointed figures and `animation.ts` moves them. Keep two rules when adding scenery: parent it to a plain `Object3D`, because the smoke test finds the player as the first `Group` in the scene, and pass `detail: true` for small ground cover so reflections skip it.

## Adding cities

Implement the `City` interface in `city.ts` using `shiraz.ts` as an example. Supply the label, spawn, walkable bounds, obstacles, minimap outlines, guide, bilingual text, objective and scene builder. Keep the guide within interaction distance of the walkable area. Select the new configuration in `main.ts` before startup. Tehran, Isfahan, Rasht and Kish can each provide their own module. The current contract covers one guide and one objective per city. Runtime travel is outside this phase.
