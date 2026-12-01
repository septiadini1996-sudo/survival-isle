# EMBER ISLE — Survive 3 Nights, Light the Signal, Get Rescued

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/septiadini1996-sudo/survival-isle/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/septiadini1996-sudo/survival-isle/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A 3D survival game that runs entirely in the browser, offline, from its own
files. Washed ashore on a volcanic island, you have 3 nights to live through:
chop trees for **wood**, mine rocks for **stone**, pick bushes for **berries**,
keep **health / hunger / stamina** alive through a full **day–night cycle**,
and build + light the **signal fire** before dawn of day 4 — or the rescue boat
never comes.

**Play it:** https://septiadini1996-sudo.github.io/survival-isle/game/

## The mission — always on screen

- **Survive 3 nights** — 0/3, 1/3, 2/3, 3/3, counted live.
- **Build + light the SIGNAL FIRE** — 12 wood · 6 stone, then survive to dawn of day 4.
- **Gather & craft to stay alive** — every chop, mine and pick is counted.

## How it plays

| Input | Action |
|---|---|
| **WASD** / drag | Move / look around (third-person camera) |
| **SHIFT** | Sprint (drains stamina) |
| **E** | Gather — chop the nearest tree, mine the nearest rock, pick the nearest bush |
| **Q** | Eat a berry (+25 hunger) |
| **1 / 2 / 3** | Craft campfire (6 wood · 3 stone) · shelter (10 wood) · signal fire (12 wood · 6 stone) |
| Touch | Joystick + buttons on screen |

**Day:** gather, craft, build. **Night:** wolves hunt in packs of 3 — they keep
away from campfire light, and the cold bites when you are far from a fire.
**Shelter:** rest inside it and hunger drains half as fast. **Dawn of day 4:**
if the signal burns, a boat turns toward the smoke and you are rescued.

## What is under the hood

- A compact hand-written **WebGL** renderer (no libraries, no CDN, no network
  requests) — terrain, trees, rocks, bushes, wolves, fires, stars, smoke.
- A real survival simulation: hunger, cold, wolf AI (hunt / circle / flee),
  day–night light, weather-free but unforgiving.
- Fully deterministic world: seed 7 always deals the same island.
- Runs offline from `game/` — open `index.html` or serve the folder.

## The four frames

1. **Title** — the whole game in one screen: menu, rules, costs, mission.
2. **Day 1, 12:43** — campfire built, wood 2 · stone 1 · berries 5, score 170.
3. **Night 2, 23:39** — 3 wolves in the dark, health 71, hunger 34, score 150.
4. **Day 4, 06:28** — signal lit, 3/3 nights survived, score 5,010, rescue coming.

The screenshots in `screenshots/` are real renders of this exact build,
captured headless from the game (see `shots.json` for the scripted scenes).

## Build

```sh
node main.ts
```

`main.ts` copies `game/` into `out/` exactly as the starter kit does.
