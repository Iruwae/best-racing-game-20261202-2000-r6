# Sunny Day GP — Festival Edition

A bright, colourful, festive daytime 3D Formula 1 street-circuit race, built as a
hand-written software 3D engine (perspective projection + painter's algorithm,
plain canvas 2D). No libraries, no Three.js, no network requests, no external
assets — everything is code-drawn.

## The race

3 laps around the Sunny Day festival circuit: a long start/finish straight, a
fast sweeper, a tight hairpin and an S-curve, with gentle hills. 4 cars — you
in red #16, against blue #23, yellow #4 and green #7. 3-2-1-GO auto-start.

The circuit is a street festival: grandstands PACKED with hundreds of colourful
spectators on both sides of the straight, crowds lining the fences and standing
on the grassy hills, bunting strung across the track, flags everywhere, balloon
clusters, striped tents, sponsor billboards, six big feature trees at the key
corners (oak, pine, wide spreading shade tree, pink and orange blossom), plus
confetti at the start and finish and fireworks over the finish line.

## How to play

- **Arrows / WASD** — steer, accelerate, brake
- **R** — restart the race
- Touch buttons appear on mobile.
- HUD: lap + time + position (top left), sector (top centre), minimap
  (top right), speed + gear (bottom left), tyre / fuel / DRS (bottom centre).

## Files

- `game/index.html` — page + HUD, loads the scripts in order
- `game/styles.css` — HUD styling
- `game/src/math3d.js` — vectors, camera, projection, shading
- `game/src/track.js` — circuit spline + stands, crowds, trees, ornaments
- `game/src/car.js` — detailed open-wheel formula car model
- `game/src/rivals.js` — AI rivals (pace, corner limits, rubber-banding)
- `game/src/render.js` — software renderer (sky, painter's algorithm)
- `game/src/game.js` — loop, arcade physics, HUD, minimap
- `game/src/shots.js` — deterministic frozen frames (`?shot=play|start|hairpin|finish`)
- `main.ts` — entrypoint: copies `game/` + `screenshots/` and writes `dossier.json`
- `vendor/makefun-game.ts` — kit library, unchanged

Serve `game/` from any static server and open `index.html` in desktop Chrome.
Add `?shot=play` (or `start`, `hairpin`, `finish`) for the frozen screenshot frames.

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Iruwae/best-racing-game-20261202-2000-r6/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Iruwae/best-racing-game-20261202-2000-r6/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
