# IRAN 98 | Shiraz 071

An original third-person Three.js game set in a small, fictional Shiraz. Walk, climb, jump or drive along a boulevard modelled on Zand Boulevard, between a garden inspired by Hafezieh, the Arg of Karim Khan, a residential block, Chamran Grand Hotel and Vakil Bazaar, through changing days, nights and clouds. Most scenery is generated at startup. The people, the Peugeot 206 and the Nissan Patrol are Blender models. The Paykan is built in code.

![The boulevard with orange trees, palms and the mountains behind](docs/images/boulevard.jpg)

See [docs/WORLD.md](docs/WORLD.md) for the places, the map and how to add to the world, and [ROADMAP.md](ROADMAP.md) for what comes next.

## Controls

| Key | On foot | Driving |
| --- | --- | --- |
| W A S D | Walk | Accelerate, brake or reverse, steer |
| Shift | Run | |
| E | Talk, or get into a parked car | Get out, once slow |
| Space | Jump, climb what is ahead, or kick off a wall in mid-air | Handbrake |
| F | Open or close the nearest car door | |
| H | | Horn |
| X | | Wipers |
| B | Repair a damaged car nearby | Repair, once stopped |
| Mouse | Look (click to capture, or drag) | Look |
| Wheel, V | Zoom freely, or step through three distances | Same |
| C | Hold to look back | Same |
| M | Open or close the map | Same |
| T | Skip to the next time of day | Same |
| N | Sound on or off | Same |
| R | Start again | Same |
| Esc | Close the map or release the mouse | Same |

## Player assets

Open `art/characters/player/streetwear.blend` in Blender 4.5 for editing. The game loads `public/models/characters/player/streetwear.glb`. Export the mesh and armature together as GLB with +Y up, skinning and material vertex colors enabled. Preserve the object names and bone rest transforms for `src/characters/figure.ts`.

To regenerate both files from the scripted design, run the following from the project root. Save any manual edits separately first. The first command rebuilds the base rig and is only needed when its generator changes.

```powershell
node scripts/build-player.mjs
& 'C:/Program Files/Blender Foundation/Blender 4.5/blender.exe' --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/author-player.py
```

On the development server, open `/character.html` for four gameplay poses, `/character.html?front` for the reverse angle and `/character.html?blocked` for a simulated missing GLB.

Run `node scripts/check-gait.mjs` to simulate walks, sprints, turns, stops and resets at 30, 60 and 120 frames per second. It also checks that shoes lying flat do not slide while the player sets off, turns about and stops. The main figure is forward ankle drift on flat ground during steady straight travel. Each contact spans consecutive samples within 3 mm of resting ankle height. The tolerance is 12 mm of drift per contact.

## Cars

![Getting into the Paykan, and driving the Patrol](docs/images/cars.jpg)

Nineteen parked cars can be driven, each with its own speed, grip, engine note and dust: the white Peugeot 206 at spawn, a cream white Paykan, three rare Paykan Javanans in dark green, navy and light yellow, three Nissan Patrols in green, navy and white over silver, a white Pride, and a Pars, 405, Megane, Samand, Renault 5, Tondar 90, Jian, Mercedes-Benz, Corolla and pickup around the city. A speedometer with the name of the car shows while driving. The minibus, the motorcycles and the cars in traffic cannot be driven yet. `src/vehicles/garage.ts` holds each car's size, handling, seat and door. `src/vehicles/classics.ts` builds the Paykan, `src/vehicles/javanan.ts` the Javanan and `src/vehicles/patrolModel.ts` loads the Patrol, and `src/vehicles/door.ts` cuts four opening doors out of any of them. `src/vehicles/effects.ts` makes exhaust, tyre smoke and tyre marks, `src/vehicles/grime.ts` the dust that gathers with distance, `src/vehicles/wipers.ts` the wipers and `src/vehicles/engine.ts` the engine sound. The yellow taxis are Paykans too. Every car has a version drawn in one piece, which is all that is shown until somebody comes near or gets in; `src/vehicles/takeApart.ts` makes the wheels, seats and panels out of it. All cars share one drawing style, described with its reference pictures in [docs/CARS.md](docs/CARS.md); `/cars.html` shows them side by side. To make another car from `fleet.ts` drivable, name it in `TEMPER` there and park it in a bay.

## Parked 206

The white car at spawn uses `public/models/vehicles/peugeot-206.glb`. Its editable Blender file is `art/vehicles/peugeot-206.blend`. Keep the object name `Shiraz206`, the origin on the road and the nose toward game +Z. The game adds the Persian plates and 206 badge. If loading fails, a simpler code-built car takes its place. Every other vehicle is built in code by `src/vehicles/fleet.ts` and `classics.ts`, and no two parked ones are alike. `node scripts/build-vehicles.mjs` writes each of them to `public/models/vehicles` as a GLB, with separate wheels, for viewing or for work in Blender. The game does not load those 24 files, so edit the code and run the script again. The lion on the hatch is an original drawing.

Run the following from the project root to regenerate both vehicle files. Save manual edits separately before rebuilding.

```powershell
& 'C:/Program Files/Blender Foundation/Blender 4.5/blender.exe' --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/author-206.py
```

Use `/vehicle.html` on the Vite server for four views and a material check. Use `/vehicle.html?blocked` to simulate a missing GLB and verify the stand-in and that no parked vehicle repeats.

## Run

Use Node.js 24 LTS and a WebGL 2 browser.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Run `npm run build` to type-check in strict mode and produce `dist/`.

## Play and verify

The default view uses a multisampled HDR buffer on supported WebGL 2 devices, with screen-space ambient occlusion and color grading. It caps the drawing buffer at 3.7 million pixels. Open `/?quality=balanced` for direct rendering at up to 2.1 million pixels. This is also the fallback when 4× multisampling on half-float color targets is unavailable. Both paths keep real-time shadows.

If frames stay slower than about 48 per second, the 3D view first smooths edges in a shader instead of sampling every pixel four times, then lowers its resolution in steps to 80% per side, and to 70% below about 34 frames per second. It sharpens again when there is time to spare. The shadows of the still city are drawn once and kept; only people and the car in use are added every frame. On a PC with two graphics chips the browser may pick the slower one. In Windows, set the browser to High performance under Settings > System > Display > Graphics, then restart it.

Press P to pause and resume. The pause menu offers Automatic, Low, Medium or High graphics, automatic, full or 75% resolution, Persian or English dialogue or both, and WASD, arrow keys or ZQSD for movement. The graphics choice is kept in the browser; the others last until reload.

Low draws at 70% resolution with half the shadow distance, simpler trees and fewer small things. Medium draws at full resolution and smooths edges in a shader. High samples edges four times, reaches further with shadows and shows small things from further away. Automatic starts sharp and gives way step by step as described above.

Click the game after resuming to recapture the mouse. Up to nine drivers are out at once: a Paykan taxi, a Tiba, a Xantia, a Zamyad pickup, a bus, two vans and two motorcycles. They signal, queue, yield to people, steer round what will not move and sound the horn when they lose patience. Morning and evening are busiest. They cannot be driven; the parked cars can.

The camera follows on its own: it sits behind the walker's right shoulder and swings round when you change direction. Click the game to steer it with the mouse, or drag if the mouse cannot be captured. It takes over again about a second after the mouse stops. Press V to step through three distances, scroll to zoom freely, hold C to look back and press Escape to release the mouse. Walk relative to the camera with WASD and hold either Shift to run. Follow the golden diamond with W. Press E near the guide to show the Persian greeting and English translation. The objective then moves to Haj Rahim in Vakil Bazaar, and talking to him completes the mission. Press E again to close a conversation, or walk away. Return to reopen it. Press E near anyone else to say hello. R restores the spawn, camera, marker, objective and car.

Walk up steps and stairs without a key; anything up to 42 cm is a step. The pavilion and the stair to the caravanserai roof can both be climbed. Space jumps about 85 cm. Facing a wall, a planter or a parked car, it climbs instead: low things in one bound, walls up to about 3 m by pulling up. Running over something narrow vaults it. In the air you grab any edge you steer towards, and a second press kicks off a wall, twice at most. House walls have no edge to hold. You can wade through the pools, which slows you down.

The clock counts every minute. One passes in a second by day and in half a second at night, so a day lasts ten minutes and a night seven. Cloud cover drifts between clear and overcast. The header shows the time. Press T to skip ahead. Lamps, windows, signs and headlights come on at dusk.

Press M for the full map. Click a spot or choose a place to set a waypoint, then follow the golden route on the corner map to the golden diamond in the street. Main roads are light grey on the map, side streets darker. The header shows the distance left. The game pauses while the map is open.

Sound starts with the first key or click. Footsteps are layered from 18 short recordings by Kenney, free under CC0 (see `public/sounds/CREDITS.txt`). They play when a shoe really lands and differ on paving, asphalt, grass, in water and under the bazaar's vaults. Engine, horn, tyres, birds and the bazaar crowd are synthesized in the browser, and so are plain footsteps if the recordings cannot be loaded.

Press E beside a car to drive. The player walks round to the driver's door, opens it, sits down and shuts it, which takes about two seconds at the door. W accelerates, S brakes and then reverses, A and D steer, and Space is the handbrake. Tyres hold only so much: take a bend too fast and the car runs wide, pull the handbrake in a turn and its tail comes round. The body rocks on its springs. The camera swings in behind the car unless you move the mouse. Slow down and press E to get out.

`node scripts/check-district.mjs` walks every street loop in both directions. `node scripts/check-driving.mjs` tests steering, braking, crashes, and full laps. `node scripts/check-boarding.mjs` gets into and out of all three cars from every side and checks the door, the hands on the wheel and the headroom. `node scripts/check-people.mjs` lets the townspeople walk at four times of day and tests their routes, foot contact, manners and the follow camera. `node scripts/check-map.mjs` compares the map with the solid world and follows its directions to every listed place. It also fails if a tree, lamp or post stands in the road. `node scripts/check-cities.mjs` checks that every city is complete and that the shared code depends on none of them. `node scripts/check-movement.mjs` tests jumping, climbing, vaulting, wall kicks, running, steps, stairs, roofs and wading at several frame rates. None needs a browser.

For a repeatable smoke test open `/smoke.html` on the development server. The page renders the first frame in WebGL, then advances the actual game loop in 50 ms steps with synthetic keyboard events. It plays the whole mission, opens the map, sets a waypoint and reports PASS or the failing assertion. This checks game state and DOM behavior. Inspect visual smoothness separately on the main page.

Open `/performance.html` to time ten fixed views at full resolution. It lists the graphics chip, frame time, draw calls and triangles. Every frame waits for the GPU, so times read higher than in play. Compare them only with runs on the same machine and window size, and close other programs that use the GPU, including editors.

## Architecture

All modules below live in `src/`: the core at the top, everything on wheels in `vehicles/`, people in `characters/`, the building kit in `environment/` and each city in `cities/<name>/`. One game instance owns the page for its lifetime.

- `main.ts` loads the city named in the address, or Shiraz. `game.ts` initializes the renderer, handles resizing, and connects controls to gameplay and UI.
- `world.ts` creates the scene, installs `lighting.ts`, and awaits the city's scenery builder. `assets.ts` supplies basic meshes, characters and the shared animation clock. Its optional `loadGLB(url)` imports the Three.js loader on demand and returns the parsed model and clips. A builder can add the returned model's scene to the world.
- `resolution.ts` chooses edge smoothing and drawing resolution on slow machines. `shadows.ts` keeps the shadows of everything that stands still; mark objects that move with `userData.moving`.
- `loop.ts` caps elapsed time at 250 ms. `input.ts` handles pointer lock, mouse look, zoom and held keys, filters repeated actions and clears movement on blur.
- `player.ts` smooths camera-relative velocity in the XZ plane, clamps movement to city bounds, slides around the city's `blocks` through `collision.ts` and drives `animation.ts` from actual distance traveled. Units are meters and seconds. `camera.ts` orbits a shoulder-height target and checks static scenery for obstructions before placing the camera.
- `daylight.ts` runs the clock and the weather. It moves the sun, blends the light and sky colours, and sets the shared `NIGHT` value from `environment/night.ts`.
- `vehicles/driver.ts` moves the player's figure into the car and seats it at the wheel. `boarding.ts` runs the walk to the door and the way in and out. `characters/reach.ts` bends an arm or a leg so the hand or foot rests on a point: the wheel, the door, a ledge or the ground.
- `icons.ts` holds the drawn icons for the map, the place list and the clock. Use these instead of emojis.
- `vehicles/vehicle.ts` drives one scenery object from the city's `cars`, with the handling given in `garage.ts`. It steers about the rear axle with limited tyre grip, leans on damped springs and tests three circles along the body against the city's `blocks` and the other cars. `game.ts` switches between walking and driving.
- `characters/npc.ts` owns the guide, interaction radius and marker, and brings the townspeople in the city's `people.ts` to life. They stand, chat or walk a route, notice the player, answer when spoken to and give way to the player, the car and each other. `scripts/author-player.py` builds them on the player's skeleton; name people after `--` to rebuild only those. `dialogue.ts` controls conversation visibility independently of progress in `mission.ts`, which runs the city's `mission.steps` in order. Leaving range closes the panel while progress persists until reset. `ui.ts` updates the DOM when displayed values change.
- `vehicles/traffic.ts` drives everyone else along the routes in the city's `traffic.ts`; `vehicles/routes.ts` makes and measures them. `characters/chatter.ts` times the street conversations in the city's `conversations.ts`, which appear as subtitles when the player stands near.
- `map.ts` draws the corner map and the full map from the city's `map` outlines and `places`, and owns the waypoint. `navigation.ts` finds walking and driving routes with A* on a 1 m grid made from the same `blocks` that stop the player and the car.
- `audio.ts` synthesizes sound with Web Audio. `footsteps.ts` finds the surface underfoot from the map outlines and plays the recorded steps.

## Environment art

`cities/shiraz/index.ts` calls `neighborhood.ts`, which lays out the street corner, gateway and garden from reusable parts in `src/environment/`. It also exports the player's obstacles and the map outlines, so all three share one set of positions. The earlier enclosed garden remains in `hafezieh.ts` and `entrance.ts` but is not loaded.

The layout modules `district.ts`, `bazaar.ts`, `hotel.ts`, `boulevard.ts`, `houses.ts`, `signs.ts`, `arg.ts`, `skyline.ts` and `street.ts` are in `src/cities/shiraz/`. The others below are shared.

- `lowpoly.ts` builds faceted trees, cypresses, roses and bougainvillea. Leaves do not cast shadows except on the tree beside the spawn point; the opaque hearts of the crowns do.
- `district.ts` adds the cross streets, east street, residential block, shops and their obstacles and map outlines.
- `bazaar.ts` builds Vakil Bazaar and its caravanserai, with their obstacles and map outlines.
- `hotel.ts` builds Chamran Grand Hotel: its forecourt, lobby and tower, with their obstacles and map outlines.
- `fleet.ts` describes every vehicle except the 206, Paykan and Patrol, with drivers and passengers, using the body shapes in `coachwork.ts`. `parked.ts` fills the parking bays and `plates.ts` draws the number plates with the codes of the city. `takeApart.ts` splits a car when somebody uses it. `hatchback.ts` loads the 206. These are in `src/vehicles/`.
- `ground.ts` ages asphalt, paint and paving by position, and shades the foot of walls. `overcast.ts` draws the shadows of passing clouds into every lit material.
- `boulevard.ts` builds the planted strip between the two carriageways, its lamps and road signs, and the water channel (jub) on the far pavement. `houses.ts` builds the apartment houses and shops, and `signs.ts` their Persian boards.
- `arg.ts` builds the wall and towers of the Arg of Karim Khan. `skyline.ts` adds the distant city and the roofs of the old quarter.
- `street.ts` builds the road, kerbs, rows of houses and pierced screens. Lay street scenery out along a straight road; `followBend()` then shifts it onto the curve. Use `bend()` for anything added afterwards.
- `kit.ts` has the shared tools: seeded random, noise, geometry merging, arches, turned profiles and `instances()`, which draws any number of copies in one call.
- `textures.ts` paints stone, brick, tilework and foliage onto canvases. `materials.ts` turns them into one shared material set and adds wind to foliage.
- `architecture.ts` builds the pavilion, arcade bays, columned hall and pots. `plants.ts` builds cypresses, orange trees, flowers, hedges and grass. Both take lists of placements.
- `cells.ts` splits city-wide meshes into 26 m cells once everything is placed, so only nearby parts are drawn. It needs no care when adding scenery, but do not keep references to static meshes.
- `water.ts` draws flat, stylized water with foam lines, and rings around anyone wading. It has no reflection pass.
- `night.ts` holds the materials that react to nightfall. Mark a part with `glowing(geometry, strength)` and draw it with `m.homes` to make it shine after dark. `lamps.ts` plants the street lamps and lanterns.
- `clouds.ts` drifts faceted clouds in the vertex shader.
- `sky.ts` owns the sky colours, stars, moon, haze and environment light. `lighting.ts` adds the matching sun and shadows. `mountains.ts` builds the skyline.

`characters/character.ts` builds the jointed figures and `characters/animation.ts` moves them. Keep two rules when adding scenery: parent it to a plain `Object3D`, because the smoke test finds the player as the first `Group` in the scene, and pass `detail: true` for small ground cover.

## Adding cities

Each city is a folder in `src/cities/` with its own streets, people, conversations, number plates and traffic, registered in `src/cities/index.ts` and opened with `/?city=name`. The cars, the player and the building kit are shared. [docs/CITIES.md](docs/CITIES.md) explains step by step how to add one. The contract covers one guide, any number of townspeople and one mission of ordered visits per city. Travel between cities during play does not exist yet.

## Map data

Roads, river, runways and the positions of the landmarks of Shiraz come from OpenStreetMap: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the Open Database License. The full map in the game shows the same credit. The source files are in `data/shiraz/`; `node scripts/import-geography.mjs` turns them into `src/cities/shiraz/survey.json`.
