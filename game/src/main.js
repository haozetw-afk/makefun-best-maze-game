// Emberwick Maze — boot and game loop. Owns the state machine
// (menu / playing / paused / won / failed), wires input to the world,
// turns world events into sound, and keeps the best score.

import { isMuted, playEvent, startAmbience, toggleMute } from './audio.js';
import { VIEW } from './config.js';
import { createInput, pointInRect } from './input.js';
import { drawScene, getButtons, pointToCell } from './render.js';
import { applyShot } from './shots.js';
import { createRun, queueDirection, starRating, updateRun, useHint, walkTo } from './world.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const shotSeed = Number(params.get('seed')) || 20261213;

const store = {
  get(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(key, value); } catch { /* a sandboxed host: play on without saving */ }
  },
};

const game = {
  state: 'menu',
  level: 1,
  difficultyKey: 'standard',
  run: null,
  stars: 0,
  muted: false,
  best: Number(store.get('emberwick-best') || 0) || 0,
  unlocked: Number(store.get('emberwick-unlocked') || 1) || 1,
};

function newRun(level = game.level, seed = Math.floor(Math.random() * 1e9)) {
  game.level = level;
  game.run = createRun(level, game.difficultyKey, seed);
  game.state = 'playing';
  announce(`Level ${level}: ${game.run.spec.name}. Find ${game.run.keys.length} brass keys, then reach the exit.`);
}

function previewRun() {
  // The menu sits over a real maze so the game is visible before you start.
  game.run = createRun(game.level, game.difficultyKey, 20261213 + game.level * 7919);
}

function announce(text) {
  status.textContent = text;
}

function pressButton(id) {
  playEvent('click');
  startAmbience();
  if (id.startsWith('difficulty:')) {
    game.difficultyKey = id.split(':')[1];
    previewRun();
  } else if (id.startsWith('level:')) {
    game.level = Number(id.split(':')[1]);
    previewRun();
  } else if (id === 'start') {
    newRun(game.level);
  } else if (id === 'hint') {
    doHint();
  } else if (id === 'pause') {
    if (game.state === 'playing') game.state = 'paused';
  } else if (id === 'resume') {
    game.state = 'playing';
  } else if (id === 'restart') {
    newRun(game.level, game.run ? game.run.seed : undefined);
  } else if (id === 'next') {
    newRun(game.level + 1);
  } else if (id === 'menu') {
    game.state = 'menu';
    previewRun();
  } else if (id === 'mute') {
    game.muted = toggleMute();
  }
}

function doHint() {
  if (game.state !== 'playing' || !game.run) return;
  useHint(game.run, performance.now() / 1000);
  playEvent('hint');
  announce('The golden thread shows the way to the next key.');
}

const input = createInput(canvas, {
  onDirection(dir) {
    startAmbience();
    if (game.state === 'playing') queueDirection(game.run, dir);
  },
  onHint: doHint,
  onPause() {
    if (game.state === 'playing') game.state = 'paused';
    else if (game.state === 'paused') game.state = 'playing';
  },
  onRestart() {
    if (game.state !== 'menu') newRun(game.level, game.run.seed);
  },
  onMute() {
    game.muted = toggleMute();
  },
  onConfirm() {
    if (game.state === 'menu') newRun(game.level);
    else if (game.state === 'won') newRun(game.level + 1);
    else if (game.state === 'failed' || game.state === 'paused') {
      if (game.state === 'paused') game.state = 'playing';
      else newRun(game.level, game.run.seed);
    }
  },
  onPointerDown() {
    startAmbience();
  },
  onPointerUp(point) {
    for (const button of getButtons(game)) {
      if (pointInRect(point, button.rect)) {
        pressButton(button.id);
        return;
      }
    }
    if (game.state === 'playing') {
      const cell = pointToCell(game.run, point);
      if (cell) walkTo(game.run, cell);
    }
  },
});

function handleEvents(events) {
  for (const event of events) {
    playEvent(event);
    if (event === 'win') {
      game.state = 'won';
      game.stars = starRating(game.run);
      if (game.run.score > game.best) {
        game.best = game.run.score;
        store.set('emberwick-best', String(game.best));
      }
      game.unlocked = Math.max(game.unlocked, game.level + 1);
      store.set('emberwick-unlocked', String(game.unlocked));
      announce(`Out of the maze! ${game.stars} stars, score ${game.run.score}.`);
    } else if (event === 'fail') {
      game.state = 'failed';
      announce('The lantern went out. Try again.');
    } else if (event === 'key') {
      announce(`Brass key ${game.run.keysHeld} of ${game.run.keys.length}.`);
    } else if (event === 'wispHit') {
      announce(`A wisp caught you. ${game.run.hearts} hearts left.`);
    }
  }
}

previewRun();
if (shot) applyShot(game, shot, shotSeed);

let last = performance.now();
function frame(nowMs) {
  const now = nowMs / 1000;
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  if (game.state === 'playing' && !shot) {
    const held = input.heldDirection();
    if (held !== null && game.run.player.progress >= 1 && game.run.player.path.length === 0) {
      queueDirection(game.run, held);
    }
    handleEvents(updateRun(game.run, dt, now));
  }
  drawScene(ctx, game, shot ? 12.5 : now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
