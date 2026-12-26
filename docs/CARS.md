# How cars look

Every car follows one drawing style, taken from two pictures. Compare any new or changed car with them.

| Peugeot 206 | Pride |
| --- | --- |
| ![The 206 from behind](references/peugeot-206.jpg) | ![The Pride from behind](references/pride.jpg) |

## The style

- **Shapes** are simple and readable from a distance: flat panels, clear edges, few small parts.
- **Paint** is one calm colour. White cars are a warm white, never pure white.
- **Glass** is dark slate blue with the seats just visible, inside a broad black frame.
- **Bumpers**, the strip along the doors, handles and mirrors are matte dark rubber. Old cars may keep chrome bumpers.
- **Mirrors** are square and dark. **Wheels** have thick tyres and plain grey covers.
- **Tail lamps** are large flat blocks of red and amber.
- **Lettering** on the back is dark grey: maker on the left, mark in the middle, model on the right. Dark paint gets pale letters.

The Paykan Javanan follows photographs of a real one: [front](references/paykan-javanan-front.jpg), [back](references/paykan-javanan-back.jpg) and [inside](references/paykan-javanan-inside.jpg). It keeps its chrome frames, round mirrors, whitewall tyres and finned covers, because they are what people know it by.

The Nissan Patrol follows two sheets: [outside](references/nissan-patrol-sheet.jpg) and [cabin](references/nissan-patrol-interior.png). Any colour goes above the waist and silver below, also on the white car, which is all white on the sheet. The game loads `public/models/vehicles/nissan-patrol.glb`, 28,862 triangles.

- `src/vehicles/patrol.ts` describes the shape and `TONES`, its materials. `node scripts/build-patrol.mjs` cuts the doors and makes `art/vehicles/nissan-patrol.blend` and the GLB from it. It overwrites the Blender file. After editing that file by hand, run `node scripts/build-patrol.mjs --export` instead. It needs Blender 4.5; set `BLENDER` if it is installed elsewhere.
- Nodes that move: `WheelFL`, `WheelFR`, `WheelRL`, `WheelRR`, `DoorFL`, `DoorFR`, `DoorRL`, `DoorRR`, `BackDoorL`, `BackDoorR` and `SteeringWheel`. The spare wheel is on `BackDoorR`. `HeadlightL`, `HeadlightR`, `BrakeLightL` and `BrakeLightR` have the materials `Headlight` and `BrakeLight`.
- `src/vehicles/patrolModel.ts` makes any number of cars from one file. `createPatrol` offers `setPaint`, `openDoor`, `drive`, `headlights` and `brakes`. `patrolMaker` prepares cars for the game, which still cuts and hangs the side doors itself. If the file cannot be loaded it builds the same car in code.
- `/patrol.html` shows the car with controls for all of this and checks the file. Look for PASS.

## Where it lives

| File | What it holds |
| --- | --- |
| `src/vehicles/look.ts` | The colours, the glass, the window frames and the mirrors. Change the style here and all cars built in code follow |
| `src/vehicles/badges.ts` | Lettering and the marks, drawn for this game |
| `src/vehicles/fleet.ts` | The measurements of each car in `CARS`, its lettering in `NAMES` and its handling in `TEMPER` |
| `src/vehicles/classics.ts` | Paykan, and the parts kit the Javanan and the Patrol share |
| `src/vehicles/javanan.ts` | Paykan Javanan: curved shell, chrome and cabin |
| `src/vehicles/patrol.ts` | Shape and materials of the Nissan Patrol, the source of its GLB |
| `src/vehicles/patrolModel.ts` | Loads the Patrol, paints it and moves its parts |
| `src/vehicles/smooth.ts` | Curved panels, mouldings, windows with round corners, pads, raised letters and turned wheels |
| `scripts/author-206.py` | The 206, made in Blender. It repeats the colours of `look.ts`, so change both |

## Adding a car

1. Add its measurements to `CARS` in `fleet.ts`, in meters. `bodywork` and `saloon` give it the shared style.
2. Add its lettering to `NAMES` and the place of its plates to `HOLDERS` in `plates.ts`.
3. To make it drivable, name it in `TEMPER`. Park it in a bay of a city, for example `STREET_CARS` in `cities/shiraz/neighborhood.ts`.
4. Add what only this car has, such as its grille or lamps, in `saloon`. Take colours from `LOOK`.
5. Open `/cars.html` on the development server, then `/cars.html?front` and `/cars.html?side`. `/cars.html?car=pride` shows one car large, from the angle of the pictures.
6. Run `node scripts/check-boarding.mjs`, `/smoke.html` and `node scripts/build-vehicles.mjs`.

## Smooth bodywork

The Javanan and the Patrol show how to make a car without visible facets. Use `smooth.ts` for the next detailed one:

1. Describe each part of the body as a function from two numbers to a point, as `flank`, `deck`, `end`, `side` and `screen` do in `javanan.ts` and `patrol.ts`. Neighbouring functions must meet in the same place and direction.
2. Draw it with `panel`. It takes the shading from the function, so joints between panels do not show.
3. Lay chrome with `moulding`, which follows any path on the body, and make lamps and badges with `cushion` on a `rounded` outline.
4. Pass everything on the nose and tail through `bend`, so lamps, grille and frames follow the curve of the body.
5. Where a panel ends in a roll, point its `out` direction a little towards that end. Otherwise a bright line appears along the edge.
