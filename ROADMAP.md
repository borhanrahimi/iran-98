# IRAN 98 roadmap

## Current playable scope

Shiraz has a playable street corner and garden inspired by Hafezieh. Walk past the parked hatchback and through the signed gateway to meet the guide. The city contract supports one guide and one objective.

## Visual direction and delivery order

Use the supplied Shiraz garden gate illustration as the art target. Compare the [original approach](screenshots/streetCorner.png) with the [current gameplay view](screenshots/hafeziehApproach.png) at 1280 × 720. Capture after reset with the character loaded. Also review the walk through the gate, the pool edge and the reverse view toward the street.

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

Phase 2.1 replaces the [base mesh](screenshots/playerPhase2.png) with a 5,272-triangle Blender model. Compare the [rear](screenshots/streetwear.png) and [front](screenshots/streetwearFront.png) poses. The 12-bone skeleton keeps FootR and FootL for ankle motion. The camera eases back by up to 38 cm during movement.

- [x] Document Blender regeneration, export and the procedural fallback in the README.
- [x] Phase 2.2. Drive ankle targets from displacement and solve hip and knee angles on flat ground. Compare the [new gait](screenshots/gaitPhase2.png) with the Phase 2.1 poses. Inspect the full motion in play for arm clearance and foot sliding during sharp turns.
- [ ] Confirm the integration from a clean checkout once recorded in Git. Test slopes and stairs when elevation is supported.

## Milestones 2–5 — Movement and rendering quality

Rendering pass for milestone 5. Compare the [original lighting](screenshots/hafeziehApproach.png) and [graded view](screenshots/hafeziehLighting.png) at 1280 × 720. Profile both quality settings during the walk to the guide on integrated and discrete GPUs before setting frame-rate targets. Test window resizing and high-DPI monitors. Reuse this browser build for a Windows packaging trial after profiling, then verify offline GLB loading, pointer lock and fullscreen in the packaged app.

| Order | Work | Acceptance check |
| --- | --- | --- |
| 2 | Refine gait and transitions. The GLB contains no animation clips and follows the procedural rig. | Review foot contact, stride length, arm swing, turns and stops at several frame rates. Check for sliding and clipping. |
| 3 | Refine camera and mouse response for the wider custom player. | Keep approximately 50–55% default screen height, the guide and marker readable, and orbit and zoom stable near scenery. |
| 4 | Extend existing round and rotated obstacle collision to new scenery and walkable steps. | Test corners, sliding, sprinting and slow frames. Preserve access to the guide and check camera recovery separately. |
| 5 | Tune lighting, shadows and materials. | Capture comparable views and profile frame time, draw calls and loading cost before increasing detail. |

## Milestones 6–15 — Expansion

6. **First entrance pass complete.** The gateway, lattice screens, flowering canopy and raised beds frame the existing walk. Compare [before](screenshots/gardenBefore.png), [after](screenshots/gardenAfter.png) and [side view](screenshots/angleGate.png). At 1280 × 720 in headless Chrome, spawn draw calls rose from 133 to 155 and submitted triangles from 880,006 to 880,098. Profile on target hardware before expanding the approach.
   **Street corner pass (2026-12-25).** `neighborhood.ts` replaces the enclosed garden with a street, houses, parked hatchbacks, an angled gateway, the garden and two standing visitors. See the [street corner](screenshots/streetCorner.png). It includes first versions of items 4, 7, 8, 9 (206 only) and 11. Forced-sync frame time at 1280 × 720 on Intel UHD 770 was 25 ms for the enclosed garden and 21.5 ms for this scene. Still open: walking up the pavilion steps, camera checks near every new obstacle and a longer walkable street.
   **Reference match pass (2026-12-25).** Moves the spawn view closer to the garden gate illustration. See the [current view](screenshots/referenceMatch.png). The road bends beyond the car, the garden wall turns its pierced screens to the visitor, the houses are pale and varied, and the light, paving, flowers, hills and dome follow the illustration's colours. Status against the illustration:
   - [x] Hatchback: shorter, rounder body, flush headlights, clean lower edges and separate wheels.
   - [x] Player: large flat facets, looser denim and a relaxed standing pose.
   - [x] Guide and visitors: faceted clothes, looser trousers and matching proportions. Their faces and hands are still simpler than the player's.
   - [x] Flowers: cupped roses on stems and fuller bougainvillea.
   - [x] Pavilion: a flatter ribbed dome and more slender columns.
   - [ ] Garden wall: the pierced screens are larger, but still seen at a shallow angle from the spawn point.
   - [x] Minimap: real streets, houses and the surrounding grid.
7. **First pass complete.** `district.ts` joins the garden and a residential block with four streets, crossings, shops and street trees. `node scripts/check-district.mjs` walks the garden loop (151 m), the residential loop (155 m) and the outer loop (294 m) in both directions. Frame time with forced GPU sync in headless Chrome at 1280 × 720 averaged 36 ms against 34–36 ms before the reference work. Still open: walkable steps, interiors and a frame-time pass on target hardware.
8. **First pass complete.** Streets, painted kerbs, sidewalks and varied town houses line both loops.
9. **Phase 3, parked Peugeot 206.** The [foreground hatchback](screenshots/shiraz206.png) uses a Blender model with 13,956 triangles and eight material groups. The [street view](screenshots/phase3Street.png) retains the existing parking footprint. Profile camera probes and rendering on target hardware before expanding the fleet. The Pride remains open. The wheels are separate nodes that spin and steer about their hubs.
10. **First pass complete.** Press E beside the 206 to drive it. See the [driving view](screenshots/driving.png). `node scripts/check-driving.mjs` covers steering, braking, crashes, getting out and a lap of the outer loop in both directions. Still open: a visible driver, engine and tyre sound, damage, kerb height and driving the other parked cars.
11. Add a functional minimap aligned with player position, heading and objectives.
12. Add Persian NPC voice acting with synchronized dialogue and subtitles.
13. Introduce traffic and pedestrians with measured browser performance.
14. Expand the single objective into a mission system with progression and an economy.
15. Extend the city contract and add Tehran, Isfahan, Rasht, Kish and future locations incrementally.

Use the checks in [AGENTS.md](AGENTS.md) at each milestone. Keep expansion work separate from the current player verification phase.
