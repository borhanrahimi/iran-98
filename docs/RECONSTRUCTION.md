# Rebuilding Shiraz on real geography

Handoff note. It says what is done, what is not, and how to go on. Update it after every step.

## Where the work stands (2026-12-26)

| Phase | State |
| --- | --- |
| 1. Audit | Done, below |
| 2. Real coordinates and relocation table | Done: `atlas.ts`, checked by `scripts/check-geography.mjs` |
| 3. Terrain, river, roads | Done. `geography.ts` builds the city from `survey.json`: 37 surveyed roads, the river, both runways and real heights. Spurs and ledges on the mountains (`crag` in `geography.ts`) and beds of limestone (`ROCKS` in `environment/ground.ts`) are new |
| 4. Moving the landmarks | Done for everything that has a model, each with its obstacles, people, cars, map outline and missions. Vakil Mosque (`vakil.ts`) and Afif Abad Garden (`afifabad.ts`) are new |
| 5. Houses | Done: 15 kinds in `frontages.ts`, made of the parts in `environment/facade.ts` |
| 6. Night | Windows, shops, signs and street lamps are lit, and the monuments from below (`uplight` in `environment/night.ts`). **The bridges are still dim** |
| 7. Directions, traffic, map | Directions and map follow the new roads. People walk the pavements of the whole city (`pavements.ts`) and have homes, shops, schools and jobs there. Traffic has a circuit on every main road that is long enough, 40 in all (`circuits.ts`); the nine drivers move to the one nearest to the player |
| 8. Speed and final checks | Checks, build and `smoke.html` pass. Speed measured on a graphics card and on integrated graphics, below. Pictures in [images/rebuild](images/rebuild) |

## How the pieces depend on each other

`survey.json` → `geography.ts` (roads, sites, land) → `growth.ts` (side streets, houses) → `arteries.ts` → `sites.ts` (paths by hand, moved with their site) → `pavements.ts` → `roadside.ts` (keeps clear of the pavements) → `circuits.ts` (traffic) → `valley.ts`. To move a landmark change its line in `SITES`; everything else follows.

## Audit

- `/` loads `valley.ts`, which already takes land, roads, river, map, obstacles and directions from `geography.ts`. The older street grid (`plan.ts`, `around.ts`, `suburbs.ts`, `buildings.ts`) is only built by `/?city=shiraz-classic`. It is not drawn inside the new city.
- `valley.ts` still spreads `...shiraz` from `index.ts`, so it loads the old plan and takes places, people and cars from it before moving them.
- The old plan in `geography.ts` was drawn by hand, not projected, and joined Hafezieh, the Arg, the shops and Chamran Grand Hotel into one block. That is why places were wrong. Both are solved.
- Of the checks, `check-valley`, `check-geography`, `check-society valley` and `smoke.html` test the new city. `check-cities`, `-district`, `-driving`, `-map`, `-movement`, `-people` and `-society` still test the classic one, so it cannot be deleted yet.

## Decisions

- One scale of 1 : 7 in every direction, also for heights. Transverse Mercator on WGS84, centred on the tomb of Hafez, which keeps its place in the game. North is -z.
- Goldasht Maali Abad lies north-west of Maali Abad, on the same side of the river. Shahrak Golestan is another place, 8 km further north-west.
- At 1 : 7 the old town is narrower than its models, so places are shifted by a few meters. The shifts are the last two numbers of `real(…)` in `SITES`, in meters of the game (times 7 in reality).

| Place | Shift east, south | Why |
| --- | --- | --- |
| Arg of Karim Khan | 30, -11 | Clear of Zand Boulevard and the bazaar |
| Vakil Mosque | -57, -28 | West of the bazaar, whose model is wider than the real one at this scale |
| Chamran Grand Hotel | 32, -41 | North-east bank of the river, beside Chamran Boulevard |
| Quran Gate | -18, -16 | West of the highway, which now passes beside it as in reality |
| Eram Garden | 1, 20 | Clear of the roads around it |
| Shah Cheragh | -29, 52 | Clear of the roads around it |
| Nasir al-Mulk | 3, 24 | Clear of the roads around it |
| Tomb of Saadi | 24, 0 | Clear of the roads around it |
| Delgosha Garden | -3, -40 | Clear of the roads around it |
| Airport | -56, -63 | Beside the surveyed runways |

Approximations that are not surveyed:

- Chamran Boulevard is drawn along the north-east bank, because the surveyed line would lie in the river at this scale.
- Derak Mountain Road, Baba Kuhi Road, Boostan Street, Golshan, Mosalla, Atlasi and Hejrat Bridge Street are joined or invented by hand so that the network is connected.
- Interchanges are level crossings. Side streets and houses are grown, not surveyed. Borders of districts are judged from points.

## Next steps

1. Drive through the city by day and by night and look at the traffic.
2. Light on the bridges.
3. The empty ground around the bazaar.
4. Move the remaining checks to the new city, then remove the classic one.
5. Make Eram Garden cheaper to draw: it has six times the draw calls it had.
6. More people outside Hafezieh. Most quarters show fewer than ten at a time.

## Relocation table

"Before" is where the place stood before this work, "belongs at" where the real coordinates put it. It stands there now, apart from the shifts above. OpenStreetMap gives districts as points, so their borders stay approximate.

| Landmark | Latitude, longitude | OSM | Before (x, z) | Belongs at (x, z) | Off by |
| --- | --- | --- | --- | --- | --- |
| Hafezieh · حافظیه | 29.62577, 52.5585 | way/380807930 | 8, -14 | 8, -16 | 2 m |
| Chamran Grand Hotel · هتل بزرگ چمران | 29.65125, 52.49612 | way/695712449 | 55, -37 | -855, -420 | 988 m |
| Quran Gate · دروازه قرآن | 29.63558, 52.56193 | way/380807931 | 32, -139 | 55, -171 | 40 m |
| Eram Garden · باغ ارم | 29.6357, 52.52574 | way/68611018 | -760, 186 | -445, -173 | 478 m |
| Vakil Bazaar · بازار وکیل | 29.61435, 52.54669 | way/467776449 | 87, 386 | -156, 165 | 328 m |
| Vakil Mosque · مسجد وکیل | 29.61426, 52.54537 | relation/1082540 | did not exist | -174, 166 |  |
| Arg of Karim Khan · ارگ کریم‌خان | 29.61761, 52.54471 | relation/1082541 | -44, -70 | -183, 113 | 230 m |
| Nasir al-Mulk Mosque · مسجد نصیرالملک | 29.60851, 52.5485 | relation/2982490 | 369, 495 | -130, 257 | 553 m |
| Tomb of Saadi · آرامگاه سعدی | 29.62255, 52.5831 | way/380807936 | 1179, 190 | 348, 35 | 845 m |
| Delgosha Garden · باغ دلگشا | 29.61939, 52.57487 | way/28367275 | 223, 96 | 234, 85 | 16 m |
| Afif Abad Garden · باغ عفیف‌آباد | 29.62216, 52.4985 | way/80736021 | did not exist | -822, 41 |  |
| Azadi Park · پارک آزادی | 29.62947, 52.53952 | way/68611029 | -148, 33 | -255, -75 | 151 m |
| Shah Cheragh · شاهچراغ | 29.60967, 52.5432 | way/741730189 | 181, 465 | -204, 239 | 446 m |
| Shahid Dastghaib Airport · فرودگاه شهید دستغیب | 29.546, 52.5887 | way/27908851 | 938, 1028 | 426, 1247 | 557 m |
| Haft Tanan · هفت‌تنان | 29.62889, 52.56235 | way/1265505783 | did not exist | 61, -65 |  |
| Falakeh Gaz · فلکه گاز | 29.6322, 52.5385 | node/5894313563 | -371, 422 | -269, -118 | 549 m |
| Persian Gulf Complex · مجتمع خلیج فارس | 29.75646, 52.43407 | way/668218015 | -1013, -300 | -1711, -2086 | 1918 m |

| District | Latitude, longitude | OSM | Belongs at (x, z) |
| --- | --- | --- | --- |
| Goldasht Maali Abad · گلدشت معالی‌آباد | 29.6859, 52.4626 | node/6803077798 | -1318, -969 |
| Maali Abad · معالی‌آباد | 29.6813, 52.4715 | node/6803038368 | -1195, -896 |
| Farhang Shahr · فرهنگ‌شهر | 29.6697, 52.4529 | node/6803055944 | -1452, -712 |
| Ghasrodasht · قصرالدشت | 29.648, 52.4953 | node/6796240638 | -866, -368 |
| Afif Abad · عفیف‌آباد | 29.627, 52.5055 | node/5887051534 | -725, -36 |
| Zargari · زرگری | 29.6341, 52.4999 | node/5892423347 | -803, -148 |
| Molla Sadra · ملاصدرا | 29.6297, 52.5166 | node/5892082409 | -572, -78 |
| Eram · ارم | 29.6336, 52.5298 | node/6796222952 | -389, -140 |
| Zand · زند | 29.617, 52.5326 | node/6800724405 | -350, 123 |
| Saadi · سعدی | 29.6287, 52.5853 | node/6801344640 | 379, -62 |
| Hafezieh · حافظیه | 29.62777, 52.5587 | node/7457592363 | 11, -48 |
| Haft Tanan · هفت‌تنان | 29.62443, 52.56546 | node/6801320743 | 104, 5 |
| Delgosha · دلگشا | 29.6173, 52.574 | node/5650154050 | 222, 118 |
| Derak · دراک | 29.68959, 52.43503 | relation/10055313 | -1699, -1028 |
| Shahrak Golestan · شهرک گلستان | 29.7559, 52.4208 | node/6806910826 | -1895, -2078 |
| Tachara · تاچارا | 29.6913, 52.4652 | node/6803058758 | -1282, -1054 |
| Pasdaran · پاسداران | 29.6261, 52.4827 | node/6796218199 | -1041, -22 |

## Checks

Run every `scripts/check-*.mjs`, and `node scripts/check-society.mjs valley` for the people of the new city. Each runs on its own, so start them side by side.

Map data © OpenStreetMap contributors, available under the Open Database License (ODbL). The credit is shown in the full map and in the README.

## Speed before the changes

`/performance.html` in headless Chrome, 1280 × 720, NVIDIA RTX 3060 Ti.

| View | ms | Draw calls | Million triangles |
| --- | --- | --- | --- |
| Spawn | 6.9 | 622 | 1.23 |
| Garden | 5.6 | 401 | 0.75 |
| Garden, looking back | 6.7 | 723 | 1.21 |
| Shops | 5 | 214 | 0.41 |
| Shops, looking south | 7.7 | 862 | 1.22 |
| Airport Road | 4.1 | 161 | 0.17 |
| Eram Garden | 3.9 | 104 | 0.24 |
| Airport | 4.1 | 114 | 0.16 |
| Airport, looking back | 5.7 | 689 | 0.56 |
| Bazaar gate | 8 | 370 | 0.38 |
| Bazaar lane | 8.2 | 350 | 0.37 |
| Bazaar crossroads | 7.5 | 312 | 0.34 |
| Caravanserai | 7 | 244 | 0.29 |
| Caravanserai, looking back | 10.2 | 999 | 1.16 |

## Speed now (2026-12-26)

The last commit (old) and the working copy (new) on the same machine, on an NVIDIA RTX 3060 Ti and on the integrated Intel UHD Graphics 770, 1280 × 720, one run each. Runs differ by several milliseconds. "Eram Garden" and "Airport" were moved, so there the two look at different surroundings.

| View | RTX old, ms | RTX new, ms | UHD old, ms | UHD new, ms | Old draws | New draws |
| --- | --- | --- | --- | --- | --- | --- |
| Spawn | 21.7 | 19.5 | 46.6 | 29.3 | 622 | 754 |
| Garden | 14.7 | 16.4 | 34.3 | 25.1 | 401 | 512 |
| Garden, looking back | 15.9 | 18.6 | 48.6 | 52.2 | 724 | 905 |
| Shops | 12 | 14.1 | 32.6 | 33.7 | 212 | 364 |
| Shops, looking south | 16.2 | 18.2 | 45.9 | 53.3 | 859 | 1065 |
| Airport Road | 9 | 10.5 | 28.2 | 30.5 | 161 | 193 |
| Eram Garden | 9.4 | 16.1 | 28.3 | 43.6 | 104 | 686 |
| Airport | 8.9 | 15.8 | 28 | 32.2 | 114 | 258 |
| Airport, looking back | 11.3 | 16.7 | 38.9 | 33.1 | 689 | 364 |
| Bazaar gate | 12.3 | 16.8 | 34.2 | 32.7 | 369 | 480 |
| Bazaar lane | 12.5 | 16.4 | 37 | 38.1 | 349 | 507 |
| Bazaar crossroads | 11.5 | 16.1 | 35.3 | 36.1 | 312 | 527 |
| Caravanserai | 10.4 | 18.4 | 32.4 | 38.3 | 247 | 517 |
| Caravanserai, looking back | 15.5 | 15.5 | 46.7 | 44.4 | 1000 | 748 |

## Speed after houses and streets

The last commit (old) and the working copy (new) measured one after the other on the same machine. It was busier than for the table above, so compare only the two columns here. Single runs differ by a few milliseconds.

| View | Old ms | New ms | Old draws | New draws |
| --- | --- | --- | --- | --- |
| Spawn | 19.3 | 23.1 | 622 | 691 |
| Garden | 15.3 | 16.6 | 402 | 462 |
| Garden, looking back | 17.1 | 19.2 | 723 | 902 |
| Shops | 13.4 | 13.3 | 214 | 272 |
| Shops, looking south | 16.5 | 19.5 | 860 | 1043 |
| Airport Road | 8.5 | 10.8 | 161 | 272 |
| Eram Garden | 8.7 | 12 | 104 | 272 |
| Airport | 8.9 | 12.9 | 114 | 177 |
| Airport, looking back | 11.8 | 12.4 | 689 | 781 |
| Bazaar gate | 13.6 | 14.8 | 369 | 530 |
| Bazaar lane | 12.6 | 14.2 | 349 | 503 |
| Bazaar crossroads | 11.9 | 13.4 | 311 | 459 |
| Caravanserai | 12.3 | 16.1 | 245 | 381 |
| Caravanserai, looking back | 14.9 | 17.4 | 1000 | 1186 |
