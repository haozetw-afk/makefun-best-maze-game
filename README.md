# Emberwick Maze

[![make.fun bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/haozetw-afk/makefun-best-maze-game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/haozetw-afk/makefun-best-maze-game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

An entry for the make.fun bounty
[**Make the best maze game**](https://make.fun/bounty/best-maze-game-20261212-1200)
(`best-maze-game-20261212-1200`).

You are the lantern keeper of Emberwick, a hedge maze at dusk. Every level is a
fresh procedural maze lit only by your lantern: find every **brass key** to open
the glowing green **EXIT gate**, grab **embers** and **torches** along the way,
and dodge the purple **wisps** that hunt you through the corridors — a touch
costs a heart and adds 5 seconds to your run. The **map fills in as you
explore**, every run is **timed and move-counted** against a par derived from
the maze's true key-hunt route, and beating par earns three stars.

![Mid-run: lantern light, a hunting wisp, and the map filling in](screenshots/1-play.jpg)

## How to play

- **Move:** WASD / arrow keys (hold to keep walking, lean into corners), or
  click / tap any cell and the keeper pathfinds there. Swipe on touch screens.
- **Hint thread (Space):** a golden dotted route to the next key, for 150 score.
- **Pause** `P` · **Restart** `R` · **Mute** `M` · **Enter** confirms menus.
- **Levels:** five named mazes from *The Garden Gate* (15×15, 2 keys, 1 wisp) to
  *The Emberwick Deep* (31×31, 5 keys, 5 wisps), then endless deeper turnings.
- **Difficulties:** Cozy / Standard / Brutal — lantern radius, wisp speed,
  hearts and score multiplier all change.
- Mazes are seeded (the seed is in the HUD), so a great or cruel maze can be
  replayed exactly. Best score is kept locally.

## Run it

Static files, no build step, no network:

```sh
node serve.ts        # serves game/ at http://localhost:8080
```

or open `game/index.html` through any static file server.

## Layout

- `game/index.html` — the page; everything it loads is under `game/`.
- `game/src/config.js` — palette, difficulties, the level ladder, tuning.
- `game/src/maze.js` — seeded generation (backtracker + braided loops),
  BFS distance fields, shortest paths, pickup placement.
- `game/src/world.js` — a run: player, hunting wisps, keys/embers/torches,
  clock, moves, explored map, score, par and stars.
- `game/src/render.js` — canvas rendering: lantern fog, minimap, HUD, menus.
- `game/src/input.js` — keyboard, mouse pathfinding, touch swipe/tap.
- `game/src/audio.js` — synthesised WebAudio ambience and effects, no files.
- `game/src/shots.js` — deterministic screenshot states (`?shot=play&seed=…`).
- `main.ts` — hands the entry in: copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` with the vendored make.fun library.
- `screenshots/` — 1-play (cover), 2-menu, 3-deep, 4-win.

## License

MIT — see [LICENSE](LICENSE).
