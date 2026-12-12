// The run itself: one attempt at one level. Owns the player, the wisps, the
// pickups, the clock, the move counter, the explored map and the score.
// Rendering reads this; input nudges it; nothing here touches the DOM.

import { DIFFICULTIES, TUNING, levelConfig } from './config.js';
import {
  DIRS, canMove, cellIndex, distanceField, farthestCell,
  generateMaze, openNeighbours, placePickups, shortestPath,
} from './maze.js';
import { makeRng, rngInt } from './random.js';

export function createRun(level, difficultyKey, seed) {
  const spec = levelConfig(level);
  const difficulty = DIFFICULTIES[difficultyKey];
  const maze = generateMaze(spec.size, seed, spec.braid);
  const start = { x: 0, y: maze.height - 1 };
  const { cell: exit, distance: routeLength } = farthestCell(maze, start);
  const rng = makeRng(seed ^ 0x9e3779b9);
  const pickups = placePickups(maze, rng, spec, start, exit);
  const run = {
    level,
    spec,
    difficultyKey,
    difficulty,
    seed,
    maze,
    start,
    exit,
    routeLength,
    parSeconds: 0, // filled below, once the key hunt is priced in
    parMoves: 0,
    player: makeWalker(start),
    wisps: spawnWisps(maze, rng, spec.wisps, start),
    keys: pickups.keys,
    embers: pickups.embers,
    torches: pickups.torches,
    keysHeld: 0,
    embersHeld: 0,
    hearts: difficulty.hearts,
    moves: 0,
    elapsed: 0,
    penaltySeconds: 0,
    score: 0,
    hintsUsed: 0,
    hintPath: [],
    hintUntil: 0,
    torchUntil: 0,
    invulnerableUntil: 0,
    explored: new Uint8Array(maze.width * maze.height),
    trail: [{ ...start }],
    particles: [],
    banner: '',
    bannerUntil: 0,
    finished: false,
    failed: false,
    rng,
  };
  // Par prices the whole job — start, every key in a sensible order, then
  // the gate — with headroom for wrong turns, wisp dodges and thinking.
  const hunt = estimateKeyRoute(maze, start, pickups.keys, exit);
  run.routeLength = hunt;
  run.parSeconds = Math.round(hunt * 0.62 + 18);
  run.parMoves = Math.round(hunt * 1.55);
  revealAround(run, start.x, start.y);
  return run;
}

export function estimateKeyRoute(maze, start, keys, exit) {
  let at = start;
  let total = 0;
  const remaining = keys.slice();
  while (remaining.length > 0) {
    remaining.sort((a, b) =>
      shortestPath(maze, at, a).length - shortestPath(maze, at, b).length);
    const key = remaining.shift();
    total += shortestPath(maze, at, key).length - 1;
    at = key;
  }
  return total + shortestPath(maze, at, exit).length - 1;
}

function makeWalker(cell) {
  return {
    cell: { ...cell },
    from: { ...cell },
    to: { ...cell },
    progress: 1,          // 1 = standing on `cell`
    facing: 1,            // DIRS index, for the lantern swing
    queued: null,         // next direction the player asked for
    path: [],             // click-to-walk route, cell by cell
  };
}

function spawnWisps(maze, rng, count, start) {
  const dist = distanceField(maze, start);
  const candidates = [];
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      if (dist[cellIndex(maze, x, y)] > maze.width * 0.9) candidates.push({ x, y });
    }
  }
  const wisps = [];
  for (let i = 0; i < count && candidates.length > 0; i++) {
    const cell = candidates.splice(rngInt(rng, candidates.length), 1)[0];
    wisps.push({
      ...makeWalker(cell),
      home: { ...cell },
      stepTimer: rng() * 0.4,
      phase: rng() * Math.PI * 2,
      hunting: false,
    });
  }
  return wisps;
}

export function lanternRadius(run, now) {
  const flare = now < run.torchUntil ? TUNING.torchBonusRadius : 0;
  return run.difficulty.lantern + flare;
}

// The map fills as you go: every cell the lantern has ever lit stays on the
// minimap, dimmer than the living light but never forgotten.
export function revealAround(run, cx, cy) {
  const radius = Math.ceil(run.difficulty.lantern + TUNING.torchBonusRadius);
  for (let y = Math.max(0, cy - radius); y <= Math.min(run.maze.height - 1, cy + radius); y++) {
    for (let x = Math.max(0, cx - radius); x <= Math.min(run.maze.width - 1, cx + radius); x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= run.difficulty.lantern * run.difficulty.lantern + 2) {
        run.explored[cellIndex(run.maze, x, y)] = 1;
      }
    }
  }
}

export function exploredPercent(run) {
  let seen = 0;
  for (const cell of run.explored) seen += cell;
  return Math.round((seen / run.explored.length) * 100);
}

export function exitUnlocked(run) {
  return run.keysHeld >= run.keys.length;
}

export function queueDirection(run, dirIndex) {
  run.player.queued = dirIndex;
  run.player.path = [];
}

export function walkTo(run, target) {
  const path = shortestPath(run.maze, run.player.cell, target);
  if (path.length > 1) {
    run.player.path = path.slice(1);
    run.player.queued = null;
  }
}

function stepWalker(walker, dir) {
  walker.from = { ...walker.cell };
  walker.to = { x: walker.cell.x + dir.dx, y: walker.cell.y + dir.dy };
  walker.cell = { ...walker.to };
  walker.progress = 0;
  walker.facing = dir.wall;
}

export function walkerPosition(walker) {
  const t = easeInOut(Math.min(1, walker.progress));
  return {
    x: walker.from.x + (walker.to.x - walker.from.x) * t,
    y: walker.from.y + (walker.to.y - walker.from.y) * t,
  };
}

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

// Advance the whole run by dt seconds. Returns events ('key', 'ember', ...)
// so main.js can play sounds and shake the screen without world.js knowing how.
export function updateRun(run, dt, now) {
  const events = [];
  if (run.finished || run.failed) return events;
  run.elapsed += dt;
  updatePlayer(run, dt, now, events);
  updateWisps(run, dt, now, events);
  updateParticles(run, dt);
  return events;
}

function updatePlayer(run, dt, now, events) {
  const player = run.player;
  if (player.progress < 1) {
    player.progress = Math.min(1, player.progress + dt / (TUNING.playerStepMs / 1000));
    if (player.progress >= 1) arriveAtCell(run, now, events);
    return;
  }
  let dir = null;
  if (player.path.length > 0) {
    const next = player.path[0];
    dir = DIRS.find((d) => player.cell.x + d.dx === next.x && player.cell.y + d.dy === next.y);
    if (dir && canMove(run.maze, player.cell.x, player.cell.y, dir)) player.path.shift();
    else { player.path = []; dir = null; }
  }
  if (!dir && player.queued !== null) {
    const wanted = DIRS[player.queued];
    if (canMove(run.maze, player.cell.x, player.cell.y, wanted)) dir = wanted;
    else events.push('bump');
    player.queued = null;
  }
  if (dir) {
    stepWalker(player, dir);
    run.moves += 1;
    spawnDust(run, player.from);
  }
}

function arriveAtCell(run, now, events) {
  const { x, y } = run.player.cell;
  revealAround(run, x, y);
  run.trail.push({ x, y });
  if (run.trail.length > 400) run.trail.shift();
  for (const key of run.keys) {
    if (!key.taken && key.x === x && key.y === y) {
      key.taken = true;
      run.keysHeld += 1;
      run.score += TUNING.keyScore;
      burst(run, x, y, '#ffc94d', 22);
      setBanner(run, now, exitUnlocked(run)
        ? 'The gate is open — run for the green light!'
        : `Brass key ${run.keysHeld} of ${run.keys.length}`);
      events.push('key');
    }
  }
  for (const ember of run.embers) {
    if (!ember.taken && ember.x === x && ember.y === y) {
      ember.taken = true;
      run.embersHeld += 1;
      run.score += TUNING.emberScore;
      burst(run, x, y, '#ff9a3d', 10);
      events.push('ember');
    }
  }
  for (const torch of run.torches) {
    if (!torch.taken && torch.x === x && torch.y === y) {
      torch.taken = true;
      run.torchUntil = now + TUNING.torchSeconds;
      run.score += TUNING.torchScore;
      revealAround(run, x, y);
      setBanner(run, now, 'Torch lit — the lantern flares wide');
      burst(run, x, y, '#ffd98a', 18);
      events.push('torch');
    }
  }
  if (x === run.exit.x && y === run.exit.y) {
    if (exitUnlocked(run)) {
      run.finished = true;
      run.score += finishBonus(run);
      burst(run, x, y, '#5df2b8', 60);
      events.push('win');
    } else if (!run.lockedNudged) {
      run.lockedNudged = true;
      setBanner(run, now, `Locked. ${run.keys.length - run.keysHeld} brass key(s) still out there`);
      events.push('locked');
    }
  }
}

function updateWisps(run, dt, now, events) {
  for (const wisp of run.wisps) {
    if (wisp.progress < 1) {
      wisp.progress = Math.min(1, wisp.progress + dt / (run.difficulty.wispStepMs / 1000));
    } else {
      wisp.stepTimer -= dt;
      if (wisp.stepTimer <= 0) {
        wisp.stepTimer = run.difficulty.wispStepMs / 1000;
        moveWisp(run, wisp);
      }
    }
    const p = walkerPosition(run.player);
    const w = walkerPosition(wisp);
    const touching = Math.hypot(p.x - w.x, p.y - w.y) < 0.55;
    if (touching && now >= run.invulnerableUntil && !run.finished) {
      run.hearts -= 1;
      run.penaltySeconds += TUNING.wispTimePenalty;
      run.invulnerableUntil = now + TUNING.invulnerableSeconds;
      run.score = Math.max(0, run.score - 100);
      burst(run, run.player.cell.x, run.player.cell.y, '#c792ff', 26);
      // The wisp spends itself and drifts home; you keep your ground.
      wisp.cell = { ...wisp.home };
      wisp.from = { ...wisp.home };
      wisp.to = { ...wisp.home };
      wisp.progress = 1;
      setBanner(run, now, run.hearts > 0
        ? `A wisp caught you! +${TUNING.wispTimePenalty}s, ${run.hearts} heart(s) left`
        : 'The last heart guttered out…');
      events.push('wispHit');
      if (run.hearts <= 0) {
        run.failed = true;
        events.push('fail');
      }
    }
  }
}

function moveWisp(run, wisp) {
  const dist = distanceField(run.maze, run.player.cell);
  const myDist = dist[cellIndex(run.maze, wisp.cell.x, wisp.cell.y)];
  const options = openNeighbours(run.maze, wisp.cell.x, wisp.cell.y);
  if (options.length === 0) return;
  wisp.hunting = myDist >= 0 && myDist <= TUNING.wispSight;
  let next;
  if (wisp.hunting) {
    // Hunt downhill on the distance field — but a wisp is a creature of
    // whim, so one step in five it drifts instead. Escapable, never safe.
    next = run.rng() < 0.2
      ? options[rngInt(run.rng, options.length)]
      : options.reduce((best, o) =>
        dist[cellIndex(run.maze, o.x, o.y)] < dist[cellIndex(run.maze, best.x, best.y)] ? o : best);
  } else {
    const forward = options.filter((o) => o.dir.wall !== DIRS[wisp.facing].opposite);
    const pool = forward.length > 0 ? forward : options;
    next = pool[rngInt(run.rng, pool.length)];
  }
  stepWalker(wisp, next.dir);
}

export function useHint(run, now) {
  // The golden thread: route to the nearest unclaimed key, or to the gate.
  const targets = run.keys.filter((k) => !k.taken);
  const goal = targets.length > 0
    ? targets.reduce((best, k) => {
        const a = shortestPath(run.maze, run.player.cell, k).length;
        const b = shortestPath(run.maze, run.player.cell, best).length;
        return a < b ? k : best;
      })
    : run.exit;
  run.hintPath = shortestPath(run.maze, run.player.cell, goal);
  run.hintUntil = now + TUNING.hintSeconds;
  run.hintsUsed += 1;
  run.score = Math.max(0, run.score - TUNING.hintCost);
  return run.hintPath.length;
}

export function totalSeconds(run) {
  return run.elapsed + run.penaltySeconds;
}

export function finishBonus(run) {
  const timeBonus = Math.max(0, Math.round((run.parSeconds - totalSeconds(run)) * 12));
  const moveBonus = Math.max(0, (run.parMoves - run.moves) * 4);
  const heartBonus = run.hearts * 150;
  return Math.round((timeBonus + moveBonus + heartBonus + 500) * run.difficulty.scoreMul);
}

export function starRating(run) {
  let stars = 1;
  if (totalSeconds(run) <= run.parSeconds * 1.25) stars += 1;
  if (totalSeconds(run) <= run.parSeconds && run.moves <= run.parMoves) stars += 1;
  return stars;
}

function setBanner(run, now, text) {
  run.banner = text;
  run.bannerUntil = now + 2.8;
}

export function burst(run, cx, cy, colour, count) {
  for (let i = 0; i < count; i++) {
    const angle = run.rng() * Math.PI * 2;
    const speed = 0.6 + run.rng() * 2.2;
    run.particles.push({
      x: cx + 0.5, y: cy + 0.5,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.6,
      life: 0.7 + run.rng() * 0.7, age: 0, colour,
      size: 0.05 + run.rng() * 0.09,
    });
  }
}

function spawnDust(run, cell) {
  run.particles.push({
    x: cell.x + 0.5, y: cell.y + 0.72,
    vx: (run.rng() - 0.5) * 0.4, vy: -0.25,
    life: 0.45, age: 0, colour: '#9aa7d4', size: 0.045,
  });
}

function updateParticles(run, dt) {
  for (const p of run.particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 1.6 * dt;
  }
  run.particles = run.particles.filter((p) => p.age < p.life);
}
