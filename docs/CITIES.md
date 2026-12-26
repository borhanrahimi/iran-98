# Cities

Each city is one folder in `src/cities/`. The game, the cars, the way people move and the building kit are shared, so a new city only adds what is really its own. Shiraz is the example to copy from.

## What is shared and what is not

| Shared by all cities | Belongs to one city |
| --- | --- |
| `src/vehicles/`: every car, how it drives, doors, sounds, traffic behaviour | Which cars are parked where, who drives in traffic, and the routes |
| `src/vehicles/plates.ts`: how an Iranian plate is drawn | `plates.ts`: the region codes on it |
| `src/characters/`: skeleton, walking, faces, props, how people behave | `people.ts` and `conversations.ts`: who lives there and what they say |
| `public/models/vehicles/`: vehicle files | `public/models/characters/<city>/`: figure files |
| `public/models/characters/player/`: the player | |
| `src/environment/`: stone, plants, sky, water, lamps, ground, geometry tools | Streets, landmarks, houses and shop signs |
| `src/*.ts`: camera, map, sound, missions, menus | Places, mission steps, spawn point and bounds |

Shared folders never import from a city, and a city never imports from another one. `node scripts/check-cities.mjs` fails if they do. If two cities need the same thing, move it out of the first one: buildings to `src/environment/`, anything on wheels to `src/vehicles/`.

## Inside a city folder

| File in `src/cities/shiraz/` | Contents |
| --- | --- |
| `index.ts` | The `City` itself: name, spawn, bounds, places, mission |
| `plates.ts` | Region codes |
| `people.ts` | The guide and the townspeople |
| `conversations.ts` | What they say to each other |
| `traffic.ts` | Routes, and who drives on them |
| `neighborhood.ts` | Builds the scenery; lists the parked cars, obstacles and map outlines |
| `street.ts`, `district.ts`, `bazaar.ts`, `arg.ts`, `hotel.ts`, `boulevard.ts`, `skyline.ts` | Streets and landmarks |
| `around.ts`, `plan.ts`, `suburbs.ts`, `buildings.ts` | The wider city around the hand-made streets |
| `furniture.ts` | Street names, traffic signs, kiosk, planters |
| `houses.ts`, `signs.ts`, `clutter.ts` | House fronts, shop names, poles and benches. Written for the streets of Shiraz; move the reusable parts to `src/environment/` when a second city needs them |

## Adding Tehran

1. Make `src/cities/tehran/index.ts` and export a `City`. `src/cities/city.ts` describes every field, and TypeScript names the ones that are missing.
2. Register it in `src/cities/index.ts`:

   ```ts
   tehran: () => import("./tehran").then(({ tehran }) => tehran),
   ```

3. Open `/?city=tehran`. Without `?city=` the game starts in Shiraz. Only the city being played is downloaded.
4. Run `node scripts/check-cities.mjs`, then the other checks in [WORLD.md](WORLD.md). Those still test Shiraz only.

### Plates

```ts
export const plates: Plates = { codes: [11, 22, 33] };
```

Pass `plates` to `parkCar`, `parkClassic` and `parkBays` when building the scenery. Traffic takes them from the city by itself. Taxis turn yellow by themselves. A city has 32 plates, numbered from 0; give every car its own number, and set `firstPlate` in `traffic.ts` past or between those of the parked cars.

Codes by province, to be checked again when the city is built: Tehran 11, 22, 33, 44, 55, 66, 77, 88 and 99; Isfahan 13, 23, 43 and 53. Shiraz uses 63, 73, 83 and 93. Two cities cannot share a code.

### Cars

Choose from the shared vehicles in `src/vehicles/fleet.ts` and `garage.ts`; the paint is chosen per car. List the parked ones as bays for `parkBays`, and put those that can be driven in the city's `cars` with `specFor(kind)`. For traffic, a `look` on a driver puts somebody else at the wheel.

A new vehicle goes into `src/vehicles/` and is then available everywhere.

### Characters

1. Add the person to `LOOKS` in `scripts/author-player.py`, under the name of the city: `"tehran/sahar"`.
2. Build one person, or everybody in a city. This writes `public/models/characters/tehran/sahar.glb` and the Blender file in `art/characters/tehran/`:

   ```powershell
   & 'C:/Program Files/Blender Foundation/Blender 4.5/blender.exe' --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/author-player.py -- tehran/sahar
   ```

3. Add an entry to the city's `people.ts` with `model: "tehran/sahar"`. Set `loose: "hair"` for free locks and `loose: "coat"` for a long coat, so they swing while walking.
4. For a conversation, add its lines to `conversations.ts` and give two people `talk` with parts 0 and 1.

## Not separate yet

The sun, seasons and weather in `src/daylight.ts` are those of Shiraz, and so are the mountains in `src/environment/mountains.ts` and the picture on the loading screen. Travel between cities during play does not exist yet; see item 29 in the [roadmap](../ROADMAP.md).
