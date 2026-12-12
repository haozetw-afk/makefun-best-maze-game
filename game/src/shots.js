// Deterministic screenshot states: ?shot=cover|play|deep|win&seed=N puts the
// game into a real, reachable moment of a real run (the keeper is walked
// along the true solution route, collecting what the route passes), so the
// screenshots in screenshots/ show the game exactly as it plays.

import { cellIndex, distanceField, shortestPath } from './maze.js';
import { createRun, revealAround, useHint } from './world.js';

// Walk the keeper cell by cell along a route, the way updateRun would:
// revealing the map, counting moves, picking up whatever lies on the way.
export function walkRoute(run, route, secondsPerStep = 0.42) {
  for (const cell of route.slice(1)) {
    run.player.cell = { ...cell };
    run.player.from = { ...cell };
    run.player.to = { ...cell };
    run.player.progress = 1;
    run.moves += 1;
    run.elapsed += secondsPerStep;
    revealAround(run, cell.x, cell.y);
    run.trail.push({ ...cell });
    for (const key of run.keys) {
      if (!key.taken && key.x === cell.x && key.y === cell.y) {
        key.taken = true;
        run.keysHeld += 1;
        run.score += 250;
      }
    }
    for (const ember of run.embers) {
      if (!ember.taken && ember.x === cell.x && ember.y === cell.y) {
        ember.taken = true;
        run.embersHeld += 1;
        run.score += 60;
      }
    }
  }
}

function routeViaKeys(run) {
  // Start -> each key in nearest order -> exit: an honest full clear.
  const route = [];
  let at = run.start;
  const remaining = run.keys.slice();
  while (remaining.length > 0) {
    remaining.sort((a, b) =>
      shortestPath(run.maze, at, a).length - shortestPath(run.maze, at, b).length);
    const key = remaining.shift();
    route.push(...shortestPath(run.maze, at, key).slice(route.length ? 1 : 0));
    at = key;
  }
  route.push(...shortestPath(run.maze, at, run.exit).slice(1));
  return route;
}

// A hunting wisp closes to a few corridors away — put the nearest one where
// its own hunting would have brought it, so the shot shows the threat.
function bringWispNear(run, distance) {
  if (run.wisps.length === 0) return;
  const dist = distanceField(run.maze, run.player.cell);
  let best = null;
  for (let y = 0; y < run.maze.height; y++) {
    for (let x = 0; x < run.maze.width; x++) {
      if (dist[cellIndex(run.maze, x, y)] === distance) best = { x, y };
    }
  }
  if (!best) return;
  const wisp = run.wisps[0];
  wisp.cell = { ...best };
  wisp.from = { ...best };
  wisp.to = { ...best };
  wisp.progress = 1;
  wisp.hunting = true;
}

export function applyShot(game, shot, seed) {
  if (shot === 'cover') {
    game.level = 2;
    game.run = createRun(2, game.difficultyKey, seed);
    const route = routeViaKeys(game.run);
    walkRoute(game.run, route.slice(0, Math.floor(route.length * 0.45)));
    game.state = 'menu';
  } else if (shot === 'play') {
    game.level = 2;
    game.run = createRun(2, game.difficultyKey, seed);
    const route = routeViaKeys(game.run);
    walkRoute(game.run, route.slice(0, Math.floor(route.length * 0.52)));
    bringWispNear(game.run, 4);
    game.run.banner = game.run.keysHeld > 0
      ? `Brass key ${game.run.keysHeld} of ${game.run.keys.length} — the map is filling in`
      : 'Follow the lantern light';
    game.run.bannerUntil = Number.POSITIVE_INFINITY;
    game.state = 'playing';
  } else if (shot === 'deep') {
    game.level = 4;
    game.run = createRun(4, game.difficultyKey, seed);
    const route = routeViaKeys(game.run);
    walkRoute(game.run, route.slice(0, Math.floor(route.length * 0.68)));
    bringWispNear(game.run, 5);
    useHint(game.run, 0);
    game.run.hintUntil = Number.POSITIVE_INFINITY;
    game.run.banner = 'The golden thread points to the next key';
    game.run.bannerUntil = Number.POSITIVE_INFINITY;
    game.state = 'playing';
  } else if (shot === 'win') {
    game.level = 3;
    game.run = createRun(3, game.difficultyKey, seed);
    walkRoute(game.run, routeViaKeys(game.run), 0.34);
    game.run.finished = true;
    game.run.score += 900;
    game.stars = 3;
    game.state = 'won';
  }
  return game;
}
