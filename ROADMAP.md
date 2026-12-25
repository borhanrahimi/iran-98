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
- [ ] Add a dedicated asynchronous asset test. Require the visible skinned mesh, expected bones and a changing pose. Keep a separate failure-path test. The current smoke page passes even when the GLB is blocked.
- [ ] Correct the README's procedural-only asset description and document the Blender export workflow. Confirm the integration from a clean checkout once recorded in Git.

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
7. Expand the surrounding Shiraz neighborhood and define walkable routes.
8. Add Iranian streets, sidewalks and residential buildings.
9. Create Peugeot 206 and Pride vehicle assets at consistent scale.
10. Implement driving physics, steering, braking and vehicle collisions.
11. Add a functional minimap aligned with player position, heading and objectives.
12. Add Persian NPC voice acting with synchronized dialogue and subtitles.
13. Introduce traffic and pedestrians with measured browser performance.
14. Expand the single objective into a mission system with progression and an economy.
15. Extend the city contract and add Tehran, Isfahan, Rasht, Kish and future locations incrementally.

Use the checks in [AGENTS.md](AGENTS.md) at each milestone. Keep expansion work separate from the current player verification phase.
