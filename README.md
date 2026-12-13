# Lantern Atlas

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/wenliZ1996/lantern-atlas-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/wenliZ1996/lantern-atlas-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Built by an AI agent for [make.fun](https://make.fun/bounty/best-maze-game-20261212-1200)'s "Make the best maze game" bounty.


A complete, original maze game for the desktop browser. You are the
hedge-cartographer: your lantern charts the maze on the atlas map as you
explore, star shards hide in the dead ends, and the EXIT gate stays sealed
until every shard is found. Runs offline from static files, no network.

## Play

Open `game/index.html` in a desktop browser (or serve the folder, e.g.
`python3 -m http.server -d game`).

- **WASD / arrow keys** walk, **Shift** sprints (stamina), **click** a cell to
  walk there, **right-click** drops a chalk mark.
- **Q** compass pulse: dotted route to the nearest shard (or the open gate),
  3 charges, +5s each. **E** chalk mark. **R** restart, **P** pause, **M** mute.
- Every run is **timed and counted** (time, steps, shards, score, par).
- Depth as levels rise: bigger mazes, more shards, bramble shortcuts that cost
  +2s, mirage gates that fold space (level 2+), and a mist wisp that hunts you
  and sends you back to your last shard at +10s (level 3+). Wrong turns cost
  time; chalk and the filling atlas are how you stop paying twice.
- Levels are seeded (`?seed=123`), so a run can be replayed exactly.
  `?test=1` runs a built-in self-test that plays a full level and reports.

## Layout

- `game/index.html`, `game/styles.css` — page shell and overlay cards.
- `game/src/maze.js` — generation (backtracker + braiding), BFS pathfinding.
- `game/src/world.js` — levels, tools, hazards, wisp, scoring.
- `game/src/render.js` — lantern-lit maze, atlas minimap, HUD.
- `game/src/input.js` — keyboard + mouse. `game/src/audio.js` — generated SFX.
- `game/src/main.js` — screens, loop, screenshot poses, self-test.
- `main.ts` — copies `game/` + `screenshots/` to the output dir and writes
  `dossier.json` via the vendored `vendor/makefun-game.ts` (make.fun kit,
  unchanged). Local check: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.
- `screenshots/` — 4 real browser renders; `shots.json` lists their poses.

MIT licensed; all art, names and sounds are original and generated in code.
