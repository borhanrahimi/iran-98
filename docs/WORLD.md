# The Shiraz map

How the Shiraz level is laid out, how the map and directions work, and how to add to it.

## Is it the real Shiraz?

Yes, at one seventh of its size. Main roads, the Khoshk river, the airport runways and the heights of the land come from surveyed data, and the landmarks stand at their real coordinates, projected around the tomb of Hafez. Where the models are larger than the real place at this scale they are shifted by a few meters. Side streets, houses and shops are invented. [RECONSTRUCTION.md](RECONSTRUCTION.md) lists every coordinate, shift and approximation.

Map data © OpenStreetMap contributors, available under the Open Database License.

The look follows photographs of the real city. The main street borrows from Zand Boulevard: a planted median with bitter oranges and palms, two-armed lamps with strings of bulbs, striped kerbs, blue road signs and yellow taxis. The houses are flat-roofed brick and stone apartments with ribbon windows, shops, evaporative coolers and water tanks. The Arg copies the real wall height of 12 m and 14 m towers, but stands at the end of this street and cannot be entered.

## Places

| Place | Persian | What is there |
| --- | --- | --- |
| Hafezieh | حافظیه | Gateway, garden, pools, pavilion and the guide |
| Shops | مغازه‌ها | Shop fronts on the residential block, north of the garden |
| Bazaar Gate | دروازهٔ بازار | Tiled portal at the south end of the main street. Bollards let walkers in and keep the car out |
| Arg of Karim Khan | ارگ کریم‌خان | Fortress wall, patterned towers and the tiled picture of Rostam, at the north end of the boulevard |
| Vakil Bazaar | بازار وکیل | Vaulted lane of shops and a domed crossroads with a fountain, carpets and Haj Rahim |
| Caravanserai | کاروانسرا | Open court behind the bazaar with a pool, orange trees and day beds. A stair on its west wall leads to the roof |
| Chamran Grand Hotel | هتل بزرگ چمران | A white twin tower of 21 floors with sloping peaks, beside Chamran Boulevard on the north-east bank of the river. Forecourt with a pool, and a lobby with reception, cafe and sofas that can be walked into. The upper floors are scenery |
| Vakil Mosque | مسجد وکیل | Court with a pool and a prayer hall of twisted columns, west of the bazaar |
| Afif Abad Garden | باغ عفیف‌آباد | Walled garden with a long pool and a mansion |

The hotel is named after the real one on Chamran Boulevard. Its tower, glass lift, orange stone base and red sign follow photographs of it. The forecourt, lobby and number of floors are inventions.

Every shop front and bazaar stall has its own name and colours. They sell spices, carpets, fabric, copper, ceramics, and nuts and sweets. They are scenery; nothing can be bought yet.

![The tiled gate of Vakil Bazaar](images/bazaar-gate.jpg)
![The domed crossroads with its fountain and carpets](images/bazaar-crossroads.jpg)
![Chamran Grand Hotel and its forecourt](images/hotel.jpg)
![The caravanserai court](images/bazaar-caravanserai.jpg)

## The map

![Shiraz in the valley](images/shiraz-after.png)

- The corner map turns with the camera. Press M for the full map, which keeps north at the top and pauses the game.
- Drag to move the full map and use the wheel to zoom. Click anywhere, or choose a place from the list, to set a waypoint. Click the waypoint again to remove it.
- Gold marks the current objective and the way to it. Your own waypoint takes its place until you arrive or remove it. A small golden diamond floats over the goal in the world and grows a little with distance.
- Main roads are light grey, side streets darker, parks dark green. A road counts as a main road from 8.5 m of width, worked out from its outline in `map.ts`.
- Routes are worked out separately for walking and driving. Driving prefers roads.

## Mission

1. Follow the golden diamond to the guide in Hafezieh and press E.
2. Follow the new route to Haj Rahim at the bazaar crossroads and press E.

R starts again from the beginning. Progress is not saved.

## Coordinates

Units are meters. In world coordinates +X is east and +Z is south, so north is -Z. The spawn point is near the origin.

- Main street: lay things out as `(across, along)` on a straight road and convert with `world()` from `src/cities/shiraz/street.ts`.
- Bazaar: use `inBazaar(x, z)` from `src/cities/shiraz/bazaar.ts`. The lane runs along x = 0, and z grows from the gate towards the caravanserai.

## Adding to the world

This is about Shiraz. For a new city see [CITIES.md](CITIES.md).

**A building or obstacle.** Build it in one of the layout modules in `src/cities/shiraz/`. Add its footprint to that module's `blocks` and its outline to that module's `map` from the same constants. Movement, directions and the map then agree. Parent scenery to a plain `Object3D`. Give the block a `top` height if people can stand on it; they step up 42 cm at most and climb up to about 3 m with Space, while cars always stop at it. Leave `top` out for house walls and anything nobody should get onto. A `basin` makes it a pool that can be waded. Keep trees and posts off the road: `check-map.mjs` fails otherwise.

**A place.** Add an entry to `places` in `src/cities/shiraz/index.ts` with both names, position, icon and radius. Icons are drawn in `src/icons.ts`; add a shape there for a new one. It appears on the map, in the list and as a message when the player walks in. Use a position that can be walked to.

**A person.** Add an entry to `src/cities/shiraz/people.ts` with a `model`, position, greeting and translation. Give a `route` to make them walk. For a new appearance, add it to `LOOKS` in `scripts/author-player.py` as `"shiraz/name"` and build only that figure:

```powershell
& 'C:/Program Files/Blender Foundation/Blender 4.5/blender.exe' --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/author-player.py -- shiraz/merchant
```

**A mission step.** Give the person an `id`, then add `{ objective, who }` to `mission.steps` in `src/cities/shiraz/index.ts`. Steps run in order.

**A bazaar stall.** Add an entry to `stalls` in `src/cities/shiraz/bazaar.ts` with its own name and colour. Nothing in the game appears twice: shops in `src/cities/shiraz/signs.ts`, houses, figures and vehicles are each used once, so add a new one instead of repeating an old one.

If the walkable area grows, extend `bounds` in `src/cities/shiraz/geography.ts` too. Then run:

```sh
node scripts/check-valley.mjs
node scripts/check-map.mjs
node scripts/check-people.mjs
node scripts/check-cities.mjs
npm run build
```

`check-map.mjs` fails if reachable ground is missing from the map, the map disagrees with the solid world, or a listed place cannot be reached. Add `-v` to print a sample of the points that disagree. Finish with `/smoke.html`, which plays the whole mission.

## Street furniture

[furniture.ts](../src/cities/shiraz/furniture.ts) places street-name plates, traffic signs, the newspaper kiosk, bollards and planters. In the classic layout, every crossing of the wider city gets its two street names on one corner and a traffic sign on another, where there is room. Bus shelters are an `Extra` in `plan.ts` and `buildings.ts`. A new street needs its Persian name in `NAMES`. Run `check-society.mjs` and `check-people.mjs` after moving anything: they fail when it stands in somebody's way.


## The valley layout

Open `/` or `/?city=shiraz` for the valley. The earlier `shiraz-new` address also works. See [the spawn](images/shiraz-spawn.png) and [the zoomed map](images/shiraz-centre.png). Use `/?city=shiraz-classic` for the [previous street grid](images/shiraz-before.png). The main roads, rivers and neighbourhoods were drawn by hand after OpenStreetMap (? OpenStreetMap contributors, ODbL), simplified and shortened to about a seventh.

- `geography.ts` defines the terrain, Khoshk, sites, roundabouts and chord-length Catmull-Rom arterials. The district survey separates land along roads and riverbanks.
- `growth.ts` branches streets from existing road samples using the slope and district type. It reserves sites and roads before fitting rotated footprints along frontages. A separate seed fills the remaining ground with fields.
- `arteries.ts` uses the same sections for the street meshes and map polygons. `picture.ts` paints distant roads, gravel, orchards and yards. `frontages.ts` batches buildings and orchard trees by location.
- `valley.ts` places the hand-built sites, map outlines, residents and destinations. For example, transform a bazaar point with `carry(SITES.bazaar).point(inBazaar(x, z))` before using it in the valley.
- `navigation.ts` surveys the outlines, collision blocks, terrain barriers and bridge decks at one metre spacing. It builds a separate graph for each travel mode on first use. Road travel costs less for drivers. Paved paths cost less for walkers.
- Click **Hide destinations** for more room. Wheel zoom follows the cursor. The map fits Persian and English place names around the visible badges.

Run `node scripts/preview-valley.mjs` to regenerate the [road-only plan](images/shiraz-roads.svg). Run `node scripts/check-valley.mjs` for generated building clearance, bridges, traffic, landmark walks and driving approaches. `check-map.mjs` still exercises the classic layout.
