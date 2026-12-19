# Skyward Rings — Canyon Courier Flight

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/shim76688/skyward-flight-20261219/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/shim76688/skyward-flight-20261219/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A complete little flight game built for the make.fun bounty
[Make the best flight game](https://make.fun/bounty/best-flight-game-20261219-1200).
You fly a cream-and-orange bush plane over a procedural dusk canyon — a
snaking river, pine slopes, a lamplit riverside town, a coast to the west
and one lit airstrip — with a brass-and-teal instrument panel showing
altitude, airspeed, heading, attitude, throttle, fuel and hull.

## The four sorties

1. **Ring Run** — thread 8 gold rings down the canyon; dead-centre passes pay double.
2. **Cargo Courier** — drop parachute crates onto 3 lit pads; low, slow and centred scores best, and a crosswind pushes every drop.
3. **Dusk Landing** — line up on the lit strip in a crosswind and touch down gentle: sink under 4 m/s, speed under 55 m/s, on the centreline for full marks.
4. **Low Recon** — photograph 4 landmarks from under 260 m above the ground, minding the canyon walls.

Every sortie is scored and graded S–D at the debrief, with hull and fuel
bonuses for bringing the plane home tidy. The flight model has teeth:
stall under 66 kt and the nose drops, hard banks at speed load the
airframe past 4.6 G and bend it, fuel burns faster at full throttle, and
each sortie flies in its own wind.

## Controls

| Input | Action |
| --- | --- |
| Arrow Up / Down | climb / descend |
| Arrow Left / Right or A / D | bank left / right |
| W / S (or Shift / Ctrl) | throttle up / down |
| Mouse drag | steer toward the pointer |
| Mouse wheel | trim throttle |
| Space | drop cargo (Cargo Courier) |
| B | brake |
| C | chase camera / cockpit camera |
| P | pause · M mute · R restart sortie · Esc back to sorties |
| 1–4 or click | pick a sortie |

## Running it

The game is plain static files with no build step and no network requests.
Serve the `game/` folder with any static server and open it in a desktop
browser, for example:

```sh
python3 -m http.server -d game 8080
# then open http://localhost:8080
```

`main.ts` is the submission entry point (Node 22): it copies `game/` and
`screenshots/` into `MAKEFUN_OUTPUT_DIR` (or `/output`) and writes
`dossier.json` using `vendor/makefun-game.ts`.

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Source layout

- `game/index.html` — page shell and canvas.
- `game/src/main.js` — camera, 3D projection, world rendering, game state, scoring, debriefs.
- `game/src/terrain.js` — procedural canyon height field, river, coast, town lamps, pines, ground palette.
- `game/src/aircraft.js` — flight model (throttle, stall, G-load, wind, fuel, hull) and the hand-drawn plane and cockpit.
- `game/src/missions.js` — the four sorties, rings, drop pads, runway, photo points, grading.
- `game/src/hud.js` — altitude/airspeed/heading instruments, compass tape, attitude ball, gauges, menus.
- `game/src/input.js` — keyboard and mouse controls.
- `game/src/audio.js` — synthesised engine, wind and chimes (WebAudio, no samples).
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged.
- `screenshots/` — real renders of the game (cover first).

MIT licensed; see `LICENSE`.
