# The Shiraz map

How the Shiraz level is laid out, how the map and directions work, and how to add to it.

## Is it the real Shiraz?

The game map is accurate to the game world: it is drawn from the same positions as the buildings, and a test compares the two. The world itself is a small, invented version of Shiraz. In the real city Vakil Bazaar lies south-west of Hafezieh, well over a kilometre away. Here it is about 80 m south of the spawn point, so the walk stays short. Treat street shapes, distances and shop names as fiction.

## Places

| Place | Persian | What is there |
| --- | --- | --- |
| Hafezieh | حافظیه | Gateway, garden, pools, pavilion and the guide |
| Shops | مغازه‌ها | Shop fronts on the residential block, north of the garden |
| Bazaar Gate | دروازهٔ بازار | Tiled portal at the south end of the main street. Bollards let walkers in and keep the car out |
| Vakil Bazaar | بازار وکیل | Vaulted lane of shops and a domed crossroads with a fountain, carpets and Haj Rahim |
| Caravanserai | کاروانسرا | Open court behind the bazaar with a pool, orange trees and day beds |

The shops sell spices, carpets, fabric, copper, ceramics, and nuts and sweets. They are scenery; nothing can be bought yet.

![The tiled gate of Vakil Bazaar](images/bazaar-gate.jpg)
![The domed crossroads with its fountain and carpets](images/bazaar-crossroads.jpg)
![The caravanserai court](images/bazaar-caravanserai.jpg)

## The map

![The full map with a route to Vakil Bazaar](images/map.jpg)

- The corner map turns with the camera. Press M for the full map, which keeps north at the top and pauses the game.
- Drag to move the full map and use the wheel to zoom. Click anywhere, or choose a place from the list, to set a waypoint. Click the waypoint again to remove it.
- Yellow marks the current objective. Purple marks your own waypoint and its route, which takes priority until you arrive or remove it. A column of light stands at the waypoint in the world.
- Routes are worked out separately for walking and driving. Driving prefers roads.

## Mission

1. Follow the yellow marker to the guide in Hafezieh and press E.
2. Follow the new route to Haj Rahim at the bazaar crossroads and press E.

R starts again from the beginning. Progress is not saved.

## Coordinates

Units are meters. In world coordinates +X is east and +Z is south, so north is -Z. The spawn point is near the origin.

- Main street: lay things out as `(across, along)` on a straight road and convert with `world()` from `src/environment/street.ts`.
- Bazaar: use `inBazaar(x, z)` from `src/environment/bazaar.ts`. The lane runs along x = 0, and z grows from the gate towards the caravanserai.

## Adding to the world

**A building or obstacle.** Build it in one of the `src/environment/` layout modules. Add its footprint to that module's `blocks` and its outline to that module's `map` from the same constants. Movement, directions and the map then agree. Parent scenery to a plain `Object3D`.

**A place.** Add an entry to `places` in `src/shiraz.ts` with both names, position, icon and radius. It appears on the map, in the list and as a message when the player walks in. Use a position that can be walked to.

**A person.** Add an entry to `src/shirazPeople.ts` with a `model`, position, greeting and translation. Give a `route` to make them walk. For a new appearance, add it to `LOOKS` in `scripts/author-player.py` and build only that figure:

```powershell
& 'C:/Program Files/Blender Foundation/Blender 4.5/blender.exe' --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/author-player.py -- merchant
```

**A mission step.** Give the person an `id`, then add `{ objective, who }` to `mission.steps` in `src/shiraz.ts`. Steps run in order.

**A bazaar trade.** Add an entry to `trades` in `src/environment/bazaar.ts`. Shops share the trades out in turn.

If the walkable area grows, extend `bounds` in `src/shiraz.ts` too. Then run:

```sh
node scripts/check-map.mjs
node scripts/check-people.mjs
npm run build
```

`check-map.mjs` fails if reachable ground is missing from the map, the map disagrees with the solid world, or a listed place cannot be reached. Add `-v` to print a sample of the points that disagree. Finish with `/smoke.html`, which plays the whole mission.
