# Kestrel — Survey of the Meridian Reach

[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/Tiiashtf/makefun-best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/Tiiashtf/makefun-best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

An original space exploration game built for the [make.fun bounty](https://make.fun/bounty/best-space-exploration-game-20261204-1200): fly the survey vessel **RSV Kestrel** across six star systems, survey all eighteen planets, recover three precursor artifacts, and find the lost colony ship **SS Meridian Dawn** — before your fuel runs out.

## Play

Serve `game/` with any static server and open `index.html` in a desktop browser — no build step, no network requests:

```sh
node serve.ts
# open http://localhost:8080
```

- **WASD / arrows** — thrust (fuel burns while you thrust; coasting is free)
- **Click** — set a course; the ship flies there on its own
- **E (hold)** — survey a planet, dock at Meridian Station (refuel + repair), scoop fuel from a gas giant, board the derelict
- **Space** — scan pulse: reveals nearby worlds on the star chart
- **M** — star chart · **P** — pause · **B** — sound

Fuel makes every route a decision: thrust is expensive, the station refuels for free, and the gas giants Pyre, Boreas and Shroud can be scooped — if you can reach them. Asteroid belts between the systems will cost you hull.

## What is in the repo

- `game/` — the playable game, plain static files (`index.html` + ES modules under `src/`)
- `game/src/world.js` — physics, survey/scan/dock/scoop, asteroids, the mission log
- `game/src/render.js` — canvas drawing: starfield, planets, ship, HUD, log, minimap, star chart
- `game/src/autopilot.js` — a pilot that plays the real rules (used for screenshots)
- `game/src/shots.js` — the four screenshot scenes (`?shot=cover|scan|chart|end`)
- `game/src/audio.js` — all sound synthesized with WebAudio, no audio files
- `main.ts` — the entry program: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`
- `screenshots/` — four real renders of the game, taken in a browser

Built with Muse for the make.fun bounty. Referral code: `635rx196`.
