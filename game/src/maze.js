// Maze generation and pathfinding. A maze is a grid of cells, each with four
// walls [north, east, south, west]. Generation is a recursive-backtracker walk
// (long winding corridors, honest dead ends) with a little "braiding": a few
// extra walls knocked through so the maze has loops to escape a wisp through,
// instead of being a pure tree where every chase is a death sentence.

import { makeRng, rngInt, shuffle } from './random.js';

export const DIRS = [
  { dx: 0, dy: -1, wall: 0, opposite: 2, name: 'north' },
  { dx: 1, dy: 0, wall: 1, opposite: 3, name: 'east' },
  { dx: 0, dy: 1, wall: 2, opposite: 0, name: 'south' },
  { dx: -1, dy: 0, wall: 3, opposite: 1, name: 'west' },
];

export function cellIndex(maze, x, y) {
  return y * maze.width + x;
}

export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.width && y < maze.height;
}

export function generateMaze(size, seed, braid = 0.08) {
  const rng = makeRng(seed);
  const maze = {
    width: size,
    height: size,
    seed,
    walls: Array.from({ length: size * size }, () => [true, true, true, true]),
  };
  carvePassages(maze, rng);
  braidMaze(maze, rng, braid);
  return maze;
}

function carvePassages(maze, rng) {
  const visited = new Uint8Array(maze.width * maze.height);
  const stack = [{ x: 0, y: 0 }];
  visited[0] = 1;
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = DIRS.filter((dir) => {
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      return inBounds(maze, nx, ny) && !visited[cellIndex(maze, nx, ny)];
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = options[rngInt(rng, options.length)];
    const nx = cell.x + dir.dx;
    const ny = cell.y + dir.dy;
    maze.walls[cellIndex(maze, cell.x, cell.y)][dir.wall] = false;
    maze.walls[cellIndex(maze, nx, ny)][dir.opposite] = false;
    visited[cellIndex(maze, nx, ny)] = 1;
    stack.push({ x: nx, y: ny });
  }
}

function braidMaze(maze, rng, braid) {
  // Knock through some interior walls at random, and more at dead ends:
  // loops make chases escapable, shorten the honest route from a slog to a
  // journey, and give the player route choices the hint has to arbitrate.
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      for (const dir of [DIRS[1], DIRS[2]]) {
        const nx = x + dir.dx;
        const ny = y + dir.dy;
        if (!inBounds(maze, nx, ny)) continue;
        if (maze.walls[cellIndex(maze, x, y)][dir.wall] && rng() < braid) {
          maze.walls[cellIndex(maze, x, y)][dir.wall] = false;
          maze.walls[cellIndex(maze, nx, ny)][dir.opposite] = false;
        }
      }
    }
  }
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      const walls = maze.walls[cellIndex(maze, x, y)];
      const open = walls.filter((w) => !w).length;
      if (open !== 1 || rng() > braid * 4) continue;
      const closed = DIRS.filter((dir) =>
        walls[dir.wall] && inBounds(maze, x + dir.dx, y + dir.dy));
      if (closed.length === 0) continue;
      const dir = closed[rngInt(rng, closed.length)];
      walls[dir.wall] = false;
      maze.walls[cellIndex(maze, x + dir.dx, y + dir.dy)][dir.opposite] = false;
    }
  }
}

export function canMove(maze, x, y, dir) {
  return inBounds(maze, x + dir.dx, y + dir.dy)
    && !maze.walls[cellIndex(maze, x, y)][dir.wall];
}

export function openNeighbours(maze, x, y) {
  return DIRS
    .filter((dir) => canMove(maze, x, y, dir))
    .map((dir) => ({ x: x + dir.dx, y: y + dir.dy, dir }));
}

// Breadth-first distances from one cell to everywhere: the workhorse behind
// exit placement, key placement, wisp hunting and the golden-thread hint.
export function distanceField(maze, from) {
  const dist = new Int32Array(maze.width * maze.height).fill(-1);
  const queue = [from];
  dist[cellIndex(maze, from.x, from.y)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    const d = dist[cellIndex(maze, cell.x, cell.y)];
    for (const next of openNeighbours(maze, cell.x, cell.y)) {
      const idx = cellIndex(maze, next.x, next.y);
      if (dist[idx] === -1) {
        dist[idx] = d + 1;
        queue.push(next);
      }
    }
  }
  return dist;
}

export function shortestPath(maze, from, to) {
  if (from.x === to.x && from.y === to.y) return [{ ...from }];
  const prev = new Int32Array(maze.width * maze.height).fill(-2);
  const queue = [from];
  prev[cellIndex(maze, from.x, from.y)] = -1;
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    if (cell.x === to.x && cell.y === to.y) break;
    for (const next of openNeighbours(maze, cell.x, cell.y)) {
      const idx = cellIndex(maze, next.x, next.y);
      if (prev[idx] === -2) {
        prev[idx] = cellIndex(maze, cell.x, cell.y);
        queue.push(next);
      }
    }
  }
  const target = cellIndex(maze, to.x, to.y);
  if (prev[target] === -2) return [];
  const path = [];
  for (let at = target; at !== -1; at = prev[at]) {
    path.push({ x: at % maze.width, y: Math.floor(at / maze.width) });
  }
  return path.reverse();
}

export function deadEnds(maze) {
  const ends = [];
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      const open = maze.walls[cellIndex(maze, x, y)].filter((w) => !w).length;
      if (open === 1) ends.push({ x, y });
    }
  }
  return ends;
}

// Scatter pickups where the walk actually goes: keys favour far dead ends (a
// wrong turn that pays), embers favour junctions and the true route's edges.
export function placePickups(maze, rng, spec, start, exit) {
  const dist = distanceField(maze, start);
  const taken = new Set([cellIndex(maze, start.x, start.y), cellIndex(maze, exit.x, exit.y)]);
  const claim = (cell) => {
    taken.add(cellIndex(maze, cell.x, cell.y));
    return { x: cell.x, y: cell.y, taken: false };
  };
  // Keys hide in dead ends a good walk from the start — far enough to be a
  // hunt, not so far that the first key is half the run away.
  const maxDist = Math.max(...dist);
  const farEnds = shuffle(rng, deadEnds(maze)
    .filter((c) => !taken.has(cellIndex(maze, c.x, c.y))
      && dist[cellIndex(maze, c.x, c.y)] > maxDist * 0.28));
  const keys = [];
  for (const cell of farEnds) {
    if (keys.length >= spec.keys) break;
    if (keys.some((k) => Math.abs(k.x - cell.x) + Math.abs(k.y - cell.y) < 5)) continue;
    keys.push(claim(cell));
  }
  const everywhere = shuffle(rng, allCells(maze)
    .filter((c) => !taken.has(cellIndex(maze, c.x, c.y))
      && dist[cellIndex(maze, c.x, c.y)] > 3));
  while (keys.length < spec.keys && everywhere.length > 0) keys.push(claim(everywhere.pop()));
  const embers = [];
  while (embers.length < spec.embers && everywhere.length > 0) embers.push(claim(everywhere.pop()));
  const torches = [];
  while (torches.length < spec.torches && everywhere.length > 0) torches.push(claim(everywhere.pop()));
  return { keys, embers, torches };
}

export function allCells(maze) {
  const cells = [];
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) cells.push({ x, y });
  }
  return cells;
}

// The exit is the cell farthest (by corridor, not by crow) from the start:
// the longest honest walk the maze can offer.
export function farthestCell(maze, from) {
  const dist = distanceField(maze, from);
  let best = from;
  let bestDist = -1;
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      const d = dist[cellIndex(maze, x, y)];
      if (d > bestDist) {
        bestDist = d;
        best = { x, y };
      }
    }
  }
  return { cell: best, distance: bestDist };
}
