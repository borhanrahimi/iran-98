# IRAN 98 roadmap

## Current playable scope

Shiraz joins a garden inspired by Hafezieh, a residential block with shops, and Vakil Bazaar with its caravanserai. Meet the guide, then follow the map to Haj Rahim in the bazaar. The white 206 can be driven, townspeople answer when spoken to, and the full map gives walking and driving directions. See [docs/WORLD.md](docs/WORLD.md).

## Visual direction and delivery order

Use the supplied Shiraz garden gate illustration as the art target. Capture the spawn view at 1280 × 720 after reset with the character loaded. Also review the walk through the gate, the pool edge and the reverse view toward the street.

| Phase | Work and exit check |
| --- | --- |
| Current approach | Keep the player centered at roughly half screen height with visible shoes. At 16:9 keep the hatchback left, Persian sign fully readable right, and water and roof visible together. Preserve the straight walk through the gate and the right turn to the guide. |
| Character and light | Finish milestones 1–5. Check foot planting and shadows across the shaded pavement. Review the silhouette of the hair, loose shirt and denim in motion. Compare noon and afternoon lighting on the same route before choosing a preset. |
| Street detail | Shape the bend beyond the car, break up repeating façades, refine wheel arches and glass, and add depth to the lattice and floral tile border. Check both sides of each asset at walking distance. Measure frame times and draw calls on the same hardware before and after each addition. |
| Walkable district | Complete milestones 6–8 and 11 together. Connect two blocks with a return route, navigable steps and crossings. Walk the loop in both directions and verify collision, camera clearance and map alignment. |
| Vehicles and residents | Complete 9–10 and 12–13. Test boarding, braking and exiting on the same loop before adding traffic. Check pedestrian crossings and Persian speech against RTL subtitles and English translations. |
| Progression and travel | For 14–15, save and resume a multi-stop Shiraz mission first. Then add one district per city, starting with Tehran. Verify travel, return spawn, saved objectives and asset unloading before adding the next city. |

| Delivered capability | Scope |
| --- | --- |
| Modular browser game | TypeScript, Three.js, Vite, city configuration, render loop and HTML overlays |
| Hafezieh garden | Pavilion, arcades, decorative tilework, planting, reflecting pools, mountains, sky, lighting and shadows |
| Third-person controls | Mouse orbit, pointer lock, Escape, wheel zoom, camera obstruction probes, camera-relative WASD, acceleration, smooth turning and Shift sprint |
| Interaction | Guide marker, Persian and English dialogue, completion, reopening and reset |
| Verification | Strict type check, production build and browser smoke page covering movement, camera, bounds, dialogue and mission state |

## Milestone 1 — Verify and protect the custom player

Verified in the local working tree on 2026-12-25. The integration was outside Git HEAD at audit time. Keep the player change, adapter and GLB together when an authorized commit is prepared.

- [x] Verify the Blender export in Chrome. The 797,896-byte GLB returned HTTP 200. The visible Shiraz_player mesh has 7,238 triangles and ten bones. The procedural body was hidden and leg rotations changed during walking and sprinting.
- [x] Reach the guide with the custom model, open bilingual dialogue, complete the objective and reset. Verify the original character appears when the model request is blocked.
- [x] Run the build and browser smoke page. The production GLB matched the source byte for byte. Vite warned about the 676.68 kB minified main chunk.
- [x] Add a dedicated asynchronous asset test. On the Vite server, open `/character.html` and `/character.html?blocked` to check the 12-bone generated player and the procedural fallback separately.

Phase 2.1 replaces the base mesh with a 5,272-triangle Blender model. Review the front and rear poses in gameplay. The 12-bone skeleton keeps FootR and FootL for ankle motion. The camera eases back by up to 38 cm during movement.

- [x] Document Blender regeneration, export and the procedural fallback in the README.
- [x] Phase 2.2. Drive ankle targets from displacement and solve hip and knee angles on flat ground. Inspect the full motion in play for arm clearance and foot sliding during sharp turns.
- [ ] Confirm the integration from a clean checkout once recorded in Git. Test slopes and stairs when elevation is supported.

## Milestones 2–5 — Movement and rendering quality

Rendering pass for milestone 5. Compare both quality settings at 1280 × 720. Profile both quality settings during the walk to the guide on integrated and discrete GPUs before setting frame-rate targets. Test window resizing and high-DPI monitors. Reuse this browser build for a Windows packaging trial after profiling, then verify offline GLB loading, pointer lock and fullscreen in the packaged app.

| Order | Work | Acceptance check |
| --- | --- | --- |
| 2 | Refine gait and transitions. The GLB contains no animation clips and follows the procedural rig. | Review foot contact, stride length, arm swing, turns and stops at several frame rates. Check for sliding and clipping. |
| 3 | Refine camera and mouse response for the wider custom player. | Keep approximately 50–55% default screen height, the guide and marker readable, and orbit and zoom stable near scenery. |
| 4 | Extend existing round and rotated obstacle collision to new scenery and walkable steps. | Test corners, sliding, sprinting and slow frames. Preserve access to the guide and check camera recovery separately. |
| 5 | Tune lighting, shadows and materials. | Capture comparable views and profile frame time, draw calls and loading cost before increasing detail. |

## Milestones 6–15 — Expansion

6. **First entrance pass complete.** The gateway, lattice screens, flowering canopy and raised beds frame the existing walk. At 1280 × 720 in headless Chrome, spawn draw calls rose from 133 to 155 and submitted triangles from 880,006 to 880,098. Profile on target hardware before expanding the approach.
   **Street corner pass (2026-12-25).** `neighborhood.ts` replaces the enclosed garden with a street, houses, parked hatchbacks, an angled gateway, the garden and two standing visitors. It includes first versions of items 4, 7, 8, 9 (206 only) and 11. Forced-sync frame time at 1280 × 720 on Intel UHD 770 was 25 ms for the enclosed garden and 21.5 ms for this scene. Still open: camera checks near every new obstacle and a longer walkable street.
   **Reference match pass (2026-12-25).** Moves the spawn view closer to the garden gate illustration. The road bends beyond the car, the garden wall turns its pierced screens to the visitor, the houses are pale and varied, and the light, paving, flowers, hills and dome follow the illustration's colours. Status against the illustration:
   - [x] Hatchback: shorter, rounder body, flush headlights, clean lower edges and separate wheels.
   - [x] Player: large flat facets, looser denim and a relaxed standing pose.
   - [x] Guide and visitors: faceted clothes, looser trousers and matching proportions. They now use the player's modelling, faces and hands.
   - [x] Flowers: cupped roses on stems and fuller bougainvillea.
   - [x] Pavilion: a flatter ribbed dome and more slender columns.
   - [ ] Garden wall: the pierced screens are larger, but still seen at a shallow angle from the spawn point.
   - [x] Minimap: real streets, houses and the surrounding grid.
7. **First pass complete.** `district.ts` joins the garden and a residential block with four streets, crossings, shops and street trees. `node scripts/check-district.mjs` walks the garden loop (151 m), the residential loop (155 m) and the outer loop (294 m) in both directions. Frame time with forced GPU sync in headless Chrome at 1280 × 720 averaged 36 ms against 34–36 ms before the reference work. Still open: interiors and a frame-time pass on target hardware.
8. **First pass complete.** Streets, painted kerbs, sidewalks and varied town houses line both loops.
9. **Phase 3, parked Peugeot 206.** The foreground hatchback uses a Blender model with 18,132 triangles and ten material groups, reshaped to match the illustration. Parked cars are instanced copies of it. The street view retains the existing parking footprint. Profile camera probes and rendering on target hardware before expanding the fleet. The Pride remains open. The wheels are separate nodes that spin and steer about their hubs.
10. **First pass complete.** Press E beside the 206 to drive it. `node scripts/check-driving.mjs` covers steering, braking, crashes, getting out and a lap of the outer loop in both directions. Still open: tyre sound, damage, kerb height and driving the other parked cars.
11. **First pass complete (2026-12-25).** The corner map and full map (M) show the player, car, objective, places and a waypoint with directions. `node scripts/check-map.mjs` finds the map right at about 98% of the points it compares, reaches every listed place on foot and keeps 91% of a driving route on the road. Still open: spoken or on-road turn directions and showing people on the map.
12. Add Persian NPC voice acting with synchronized dialogue and subtitles.
13. **Pedestrians, first pass complete.** Ten people from eight authored models stand, chat and walk around Hafezieh and answer when spoken to. `node scripts/check-people.mjs` covers them. Forced-sync frame time at 1280 × 720 on Intel UHD 770 rose from about 35 to 38 ms. Still open: traffic, sitting people, crossing the road and blinking or talking faces.
14. **Started.** A mission is now a list of people to visit in order; Shiraz has two steps. Still open: saving, other kinds of task, rewards and an economy. Buying from the bazaar shops is a natural first use.
15. Extend the city contract and add Tehran, Isfahan, Rasht, Kish and future locations incrementally.
16. **Vakil Bazaar, first pass complete (2026-12-25).** A tiled gate, vaulted lane with six trades, domed crossroads and open caravanserai, with seven people. Still open: buying, side lanes and sitting customers. Mean frame time with forced GPU sync in headless Chrome at 1280 × 720 on Intel UHD 770 was 39 ms at spawn, 44 ms at the crossroads, 39 ms in the lane and 37 ms in the court, the last two facing north only. Item 18 explains why these figures read too high.
17. **Sound, first pass.** Footsteps, engine, horn, birds and the bazaar crowd are synthesized. The levels have not been judged by ear. Still open: tyre sound, music and voices.
18. **Performance pass (2026-12-25).** City-wide meshes are split into cells, the pool's reflection skips what it cannot show, surfaces draw near to far and slow machines lower their resolution. Images match the previous version. On the real page at 1920 × 1080 on Intel UHD 770, with an editor also using that GPU, the mean frame time at spawn fell from about 43 to 30 ms, with resolution at 70%. At full resolution the shops view fell by 20–26%, the caravanserai by 13% and spawn hardly changed. An RTX 3060 Ti holds 60 frames per second at full resolution. The earlier forced-sync figures in this file overstate frame time and should not be compared with these. Still open: pixel shading and 4× antialiasing dominate at spawn, and the browser's choice of graphics chip is outside the game's control.

19. **Movement, daylight and Shiraz pass (2026-12-25).** Steps, stairs, roofs, jumping, wading and new running physics, all covered by `node scripts/check-movement.mjs`. A visible driver. Day, dusk and night with clouds. Flat stylized water. The main street is now a divided boulevard with bitter oranges, palms, two-armed lamps and shops, closed by the Arg of Karim Khan, with brick and stone apartment houses, a distant city and bare mountains. The shade tree no longer stands in the road, and `check-map.mjs` guards against it. At 1920 × 1080 on Intel UHD 770, compared with 9c23a59 in one alternating run, frames take about 1 ms less at spawn, 7 ms less at the shops, and 2–6 ms more at three bazaar viewpoints. Still open: the driver's head is hidden by the roof edge from directly behind, traffic, rain, and iron railings at Hafezieh like the real entrance.

20. **Movement, cars and icons pass (2026-12-25).** New walk and run with heel strike, toe-off and a slower walk (2.4 m/s, run 6 m/s). Climbing walls, planters and cars, vaulting and wall kicks. Getting in and out through an opening door, with both hands on the wheel. Drivable Paykan Javanan and Nissan Patrol with their own handling, and Paykan taxis. Drawn icons replace emojis. Covered by `check-movement.mjs`, `check-boarding.mjs` and `/smoke.html`. At 1920 × 1080 on Intel UHD 770 the two new cars cost less than 1 ms. Still open: passengers, other doors, engine sounds judged by ear, and hanging from or shuffling along a ledge.

21. **Walking, physics, sound and speed pass (2026-12-25).** Planted shoes keep their place in the world through starts, turns and stops, at a real walking pace (1.7 m/s, run 5.6 m/s). Cars have tyre grip, slides, handbrake turns and sprung bodies with the wheels on the road. Recorded footsteps by surface, tyre squeal, and a clock that counts every minute. City shadows are kept between frames and slow machines give up 4× samples before resolution. The Paykan now follows a photo of the plain white saloon. On the real page at 1920 × 1080 on Intel UHD 770, spawn rose from about 39 to 47 frames per second, at 80% resolution instead of 70%. Covered by `check-gait.mjs`, `check-driving.mjs` and `/smoke.html`. Still open: sound levels judged by ear, skid marks, and steps of townspeople.

22. **Detail pass (2026-12-25).** No new streets. Shops show their goods behind glass, with awnings, old brick houses with wooden balconies, orange direction signs, yellowing trees, cables, bins, benches and worn walls. Eight more figures sit, shop, carry bags and wear chadors; people blink, look, move their mouths and are heard walking. The player has separate fingers, moving hair and shirt, and idle habits. Cars have four opening doors, moving wipers, exhaust and tyre smoke, tyre marks, dust and a new engine sound. Alternating forced-sync runs at 1344 × 756 on Intel UHD 770, before to after: spawn about 29 to 31 ms, shopping street 22 to 24 ms, bazaar unchanged at 23 ms. Covered by `check-boarding.mjs`, `check-people.mjs` and `/smoke.html`. Still open: every sound judged by ear, passengers, and opening the 206's bonnet or boot.

23. **Shiraz street life and presentation (first pass).** A yellow Paykan taxi and a saloon circulate on the divided avenue. They slow for turns and at night, yield to nearby people and cars, and have drivers, rolling wheels, lamps and positional sound. One shopper crosses at the south junction. The opening view leaves space below the shoes. The hills fade into the sky, trees vary in shape, and the guide marker has a dark edge. P opens controls, resolution, movement layouts and bilingual dialogue settings. Check the loop with `node scripts/check-map.mjs`, pedestrians with `node scripts/check-people.mjs` and pause and reset in `/smoke.html`.

## Planned work

24. **Busier streets, first pass complete (2026-12-25).** Nine drivers on three routes: taxi, Tiba, Xantia, Zamyad pickup, bus, two vans and two motorcycles, with visible occupants. They signal, queue, give way, steer round obstacles and thin out at night. 49 townspeople, no two alike, keep their own hours; they buy, sell, eat, sit, cross roads and hold Persian conversations with subtitles. Ten simulated minutes at rush hour, with the player on the kerb, in the lane and blocking a side street, showed no overlapping vehicles. Still open: traffic lights and recorded voices.

25. **Environment and characters, first pass complete (2026-12-25).** Hazy smooth mountains, cloud shadows, wider ambient occlusion and shaded wall feet. Unique house fronts with balconies, curtains, coolers and tanks, 44 unique shops and 18 unique stalls. Patched asphalt, worn paint, drains and kerb joints. Four habits of street tree. New hair, folds and hands. Alternating forced-sync runs at 1344 × 756 on Intel UHD 770, against the previous commit's working copy: spawn 32 to between 36 and 41 ms, shops 24 to 25 ms, bazaar crossroads 24 to 25 ms. The automatic quality levels absorb this. Next: cheaper crowds near spawn.

    **Drivable cars and drawing cost (2026-12-25).** A Pride and a hotel tower after photographs. Eleven more parked cars can be driven, fourteen in all, each fitted with doors, wheels and wipers only when used. Unused cars are drawn in one piece and distant trees use simpler leaves. At 1344 × 756 on Intel UHD 770, best of alternating runs while another program loaded the graphics chip: looking south from the shops 32.9 to 30.6 ms and 690 to 590 draw calls; spawn unchanged at 23.5 ms. People, traffic and parked cars each take 1 to 2 ms there. Still open: driving the minibus, motorcycles and traffic.

    **Chamran Grand Hotel (2026-12-25).** One new place east of the garden, with a lobby to walk into and four people. Still open: the upper floors, and figures look dark in the lit lobby at night.

    **Dashboard, wind and one style for all cars (2026-12-25).** A speedometer with the name of the car in English and Persian. Gusts move the hotel flags, washing, awning edges and trees together, with a soft sound. The 206 and the Pride follow two reference pictures, and every other car now shares their style through `src/vehicles/look.ts`: dark framed glass, rubber trim, square mirrors, plain wheel covers and lettering. Three Paykan Javanans, in green, navy and light yellow, follow photographs. See [docs/CARS.md](docs/CARS.md). Covered by `/smoke.html` and `/cars.html`. Still open: listening to the wind on speakers. The Javanan and the Nissan Patrol, in green, navy and white, have curved bodies made with `vehicles/smooth.ts`. The Patrol is a GLB with a Blender source, a detailed cabin and separate wheels, doors and lamps, checked by `/patrol.html`. Still open: opening its two back doors in the game.

    **Room for more cities (2026-12-25).** Cars, the player and the building kit are shared; streets, people, conversations, number plates and traffic belong to a city folder. See [docs/CITIES.md](docs/CITIES.md). Nothing in the game looks or plays differently. Covered by `check-cities.mjs`. Still open: sun, mountains and loading picture per city.

    **Graphics pass (2026-12-25).** The layout, landmarks, camera and controls are unchanged.
    - Three rocky Zagros ranges with ridges, valleys, haze, bushes, houses and winding roads replace the smooth hills.
    - Warmer afternoon light, deeper shade, a bluer sky, a gentle grade and sun spots under trees. Day and night still run.
    - Irregular warm flagstones, new cement tiles, stone chips in the asphalt and chipped kerb paint.
    - A tall tiled gate with the name حافظیه at Hafezieh, star tiles, green iron leaves and bougainvillea. The pool has a tiled floor, ripples and a reflection of the pavilion.
    - Street names in Persian and English, traffic signs, bus shelters, a newspaper kiosk, bollards, rose planters, and shops for oil changes, repairs and property.
    - Darker window frames and railings, and glossier car glass.
    - A small golden diamond without a beam, a charcoal map with a golden route, and a quieter mission panel.
    - Low, Medium and High graphics in the pause menu.

    Forced-sync frame time in headless Chrome at 1280 × 720 on Intel UHD 770, High quality, one run each. Runs differ by several milliseconds.

    | View | Before, ms | After, ms | Draw calls | Million triangles |
    | --- | --- | --- | --- | --- |
    | Hafezieh entrance | 42.8 | 48.0 | 683 / 706 | 1.19 / 1.26 |
    | Hafezieh interior | 40.3 | 38.6 | 488 / 495 | 0.79 / 0.82 |
    | Residential street | 39.0 | 40.2 | 470 / 478 | 0.71 / 0.75 |
    | Main boulevard | 49.1 | 45.2 | 565 / 598 | 0.93 / 1.00 |
    | Road to the mountains | 30.5 | 31.4 | 110 / 113 | 0.20 / 0.23 |
    | Bazaar gate | 37.6 | 38.4 | 661 / 661 | 0.48 / 0.51 |
    | Shops | 45.5 | 45.7 | 950 / 908 | 0.92 / 0.88 |

    Frames per second at spawn on the same machine: Low 60, Medium 59, High 43. The screen allows 60 at most. Before and after pictures of all seven views are in [docs/images/graphics](docs/images/graphics). Still open: machines weaker than this one, 1080p, blank side walls of some corner houses, and reflections of anything but the pavilion, the cypresses and the sky.

![Hafezieh before and after the graphics pass](docs/images/graphics/entrance.jpg)

Rebuilding on real geography, after phase 25: roads, river, heights and landmarks now follow surveyed data at 1 : 7, with new houses, pavements, traffic circuits, night lighting, Vakil Mosque and Afif Abad Garden. What is done, what is open and the speed on two graphics chips are in [docs/RECONSTRUCTION.md](docs/RECONSTRUCTION.md). Open: brighter bridges at night, the bare ground around the bazaar, more people outside Hafezieh, and retiring the classic street grid.

![The whole city on the map](docs/images/rebuild/map.jpg)

26. **Progress and economy.** Save and restore a multi-stop mission, player position and vehicle state across a reload. Add paid taxi jobs, bazaar deliveries, a toman balance, shops for food and clothes, car upgrades and ownership of apartments and garages. Check that reloading cannot duplicate payments.

27. **Interiors.** Start with a tea house and a supermarket, then homes and traditional restaurants. Verify entry, exit, camera clearance and return positions on foot and near a parked car.

28. **Interface and performance.** Add full Persian and English interface localization, individual key rebinding and persistent preferences. Check narrow windows, keyboard navigation and right-to-left layouts. Investigate the 644 map samples over walls, driving route accuracy and the large startup bundle. Compare the same benchmark views before and after asset or rendering changes.

29. **Travel.** Expand Shiraz first. After save and resume work, connect one Tehran district and verify return travel, objectives and unloading before adding more cities.

Ideas for more of Shiraz: Nasir al-Mulk Mosque, Eram Garden, the Quran Gate and a tea house.

Use the checks in [AGENTS.md](AGENTS.md) at each milestone. Keep expansion work separate from the current player verification phase.
