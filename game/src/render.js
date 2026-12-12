// Rendering: everything is drawn on one 1280x720 canvas, scaled to fit.
// The maze is lit by the keeper's lantern — cells inside the light are warm
// and bright, cells the light has touched before stay on view dimmer (that
// is the map filling as you go), and the rest is night with only the faintest
// wall silhouettes, the exit's green beacon and the glint of brass keys.

import { DIFFICULTIES, HUD, LEVELS, MAZE_BOX, PALETTE, PANEL, VIEW, formatTime } from './config.js';
import { cellIndex } from './maze.js';
import { exitUnlocked, exploredPercent, lanternRadius, totalSeconds, walkerPosition } from './world.js';

const FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';

export function cellSize(run) {
  return MAZE_BOX.size / run.maze.width;
}

export function cellCentre(run, x, y) {
  const s = cellSize(run);
  return { x: MAZE_BOX.x + (x + 0.5) * s, y: MAZE_BOX.y + (y + 0.5) * s, s };
}

export function pointToCell(run, point) {
  const s = cellSize(run);
  const x = Math.floor((point.x - MAZE_BOX.x) / s);
  const y = Math.floor((point.y - MAZE_BOX.y) / s);
  if (x < 0 || y < 0 || x >= run.maze.width || y >= run.maze.height) return null;
  return { x, y };
}

// Buttons are declared once here; render draws them and main hit-tests them,
// so what you see is always exactly what you can click.
export function getButtons(game) {
  const buttons = [];
  if (game.state === 'menu') {
    Object.entries(DIFFICULTIES).forEach(([key, diff], i) => {
      buttons.push({
        id: `difficulty:${key}`, label: diff.label, active: game.difficultyKey === key,
        rect: { x: 392 + i * 176, y: 452, width: 160, height: 46 },
      });
    });
    LEVELS.forEach((level, i) => {
      buttons.push({
        id: `level:${i + 1}`, label: `${i + 1}`, active: game.level === i + 1,
        rect: { x: 500 + i * 62, y: 516, width: 50, height: 42 },
      });
    });
    buttons.push({
      id: 'start', label: 'Light the lantern  >', primary: true,
      rect: { x: 490, y: 578, width: 300, height: 56 },
    });
  } else if (game.state === 'playing') {
    const labels = [
      ['hint', 'Hint thread  (Space)'],
      ['pause', 'Pause  (P)'],
      ['restart', 'Restart  (R)'],
      ['mute', game.muted ? 'Sound off  (M)' : 'Sound on  (M)'],
    ];
    labels.forEach(([id, label], i) => {
      buttons.push({
        id, label,
        rect: { x: PANEL.x + 24 + (i % 2) * 282, y: 512 + Math.floor(i / 2) * 58, width: 266, height: 46 },
      });
    });
  } else if (game.state === 'paused' || game.state === 'failed' || game.state === 'won') {
    const labels = game.state === 'won'
      ? [['next', 'Next level  >'], ['restart', 'Replay level'], ['menu', 'Menu']]
      : game.state === 'paused'
        ? [['resume', 'Resume  >'], ['restart', 'Restart level'], ['menu', 'Menu']]
        : [['restart', 'Try again  >'], ['menu', 'Menu']];
    labels.forEach(([id, label], i) => {
      buttons.push({
        id, label, primary: i === 0,
        rect: { x: 490, y: 492 + i * 56, width: 300, height: 46 },
      });
    });
  }
  return buttons;
}

export function drawScene(ctx, game, now) {
  const { run } = game;
  drawBackdrop(ctx, now);
  if (run) {
    drawHud(ctx, game, now);
    drawMaze(ctx, game, now);
    drawPanel(ctx, game, now);
  }
  if (game.state === 'menu') drawMenu(ctx, game, now);
  if (game.state === 'paused') drawOverlayCard(ctx, game, 'Paused', 'The wisps wait with you. Nothing is ticking.');
  if (game.state === 'failed') drawOverlayCard(ctx, game, 'The lantern went out',
    `Level ${run.level} · ${formatTime(totalSeconds(run))} · ${run.moves} moves · map ${exploredPercent(run)}% explored`);
  if (game.state === 'won') drawWinCard(ctx, game, now);
  drawButtons(ctx, game);
}

function drawBackdrop(ctx, now) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, '#101736');
  grad.addColorStop(0.55, PALETTE.night);
  grad.addColorStop(1, PALETTE.nightDeep);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // A fixed scatter of stars (seeded by index, so they never twinkle-jump).
  for (let i = 0; i < 90; i++) {
    const x = (i * 173.3) % VIEW.width;
    const y = (i * 97.7) % 150;
    const twinkle = 0.35 + 0.3 * Math.sin(now * 1.4 + i * 1.7);
    ctx.fillStyle = `rgba(220,228,255,${twinkle.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, i % 7 === 0 ? 1.8 : 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#f4ead0';
  ctx.beginPath();
  ctx.arc(1218, 52, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#101736';
  ctx.beginPath();
  ctx.arc(1207, 45, 19, 0, Math.PI * 2);
  ctx.fill();
}

function chip(ctx, x, label, value, colour = PALETTE.ink) {
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 12px ${FONT}`;
  ctx.fillText(label.toUpperCase(), x, HUD.y + 18);
  ctx.fillStyle = colour;
  ctx.font = `700 25px ${FONT}`;
  ctx.fillText(value, x, HUD.y + 48);
  return ctx.measureText(value).width;
}

function drawHud(ctx, game) {
  const { run } = game;
  panelBox(ctx, HUD.x, HUD.y, HUD.width, HUD.height, 16);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `800 24px ${FONT}`;
  ctx.fillText('EMBERWICK', HUD.x + 20, HUD.y + 27);
  flame(ctx, HUD.x + 196, HUD.y + 20, 13, PALETTE.ember, '#fff3c4');
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 13px ${FONT}`;
  ctx.fillText(`Level ${run.level} · ${run.spec.name} · seed ${run.seed}`, HUD.x + 20, HUD.y + 50);
  const hearts = '♥'.repeat(Math.max(0, run.hearts)) + '♡'.repeat(Math.max(0, run.difficulty.hearts - run.hearts));
  chip(ctx, 430, 'Time', formatTime(totalSeconds(run)), totalSeconds(run) > run.parSeconds ? PALETTE.ember : PALETTE.ink);
  chip(ctx, 540, 'Par', formatTime(run.parSeconds), PALETTE.muted);
  chip(ctx, 630, 'Moves', String(run.moves));
  chip(ctx, 740, 'Brass keys', `${run.keysHeld} / ${run.keys.length}`, PALETTE.gold);
  chip(ctx, 900, 'Embers', `${run.embersHeld} / ${run.embers.length}`, PALETTE.ember);
  chip(ctx, 1010, 'Hearts', hearts, PALETTE.danger);
  chip(ctx, 1120, 'Score', String(run.score), PALETTE.exit);
}

function visibility(run, x, y, playerPos, radius) {
  const dist = Math.hypot(x + 0.5 - (playerPos.x + 0.5), y + 0.5 - (playerPos.y + 0.5));
  if (dist <= radius) return 2;                                   // in the lantern light
  if (run.explored[cellIndex(run.maze, x, y)]) return 1;          // mapped, remembered
  return 0;                                                        // night
}

function drawMaze(ctx, game, now) {
  const { run } = game;
  const s = cellSize(run);
  const playerPos = walkerPosition(run.player);
  const flicker = 0.14 * Math.sin(now * 9.3) + 0.09 * Math.sin(now * 23.7);
  const radius = lanternRadius(run, now) + flicker;
  panelBox(ctx, MAZE_BOX.x - 8, MAZE_BOX.y - 8, MAZE_BOX.size + 16, MAZE_BOX.size + 16, 18);

  for (let y = 0; y < run.maze.height; y++) {
    for (let x = 0; x < run.maze.width; x++) {
      const seen = visibility(run, x, y, playerPos, radius);
      const checker = (x + y) % 2 === 0;
      ctx.fillStyle = seen === 2
        ? (checker ? '#46538c' : '#3d4a80')
        : seen === 1
          ? (checker ? PALETTE.floorSeen : '#1f2850')
          : (checker ? PALETTE.floorDark : '#111a3c');
      ctx.fillRect(MAZE_BOX.x + x * s, MAZE_BOX.y + y * s, s + 0.5, s + 0.5);
    }
  }

  drawTrail(ctx, run);
  if (now < run.hintUntil) drawHintThread(ctx, run, now);
  drawExit(ctx, run, now, s);
  drawPickups(ctx, run, now, playerPos, radius, s);
  drawWalls(ctx, run, playerPos, radius, s);
  drawWisps(ctx, run, now, playerPos, radius, s);
  drawPlayer(ctx, run, now, playerPos, s);
  drawParticles(ctx, run, s);
  drawLanternGlow(ctx, run, playerPos, radius, s);
  if (now < run.bannerUntil && run.banner) drawBanner(ctx, run.banner);
}

function drawWalls(ctx, run, playerPos, radius, s) {
  ctx.lineCap = 'round';
  for (let y = 0; y < run.maze.height; y++) {
    for (let x = 0; x < run.maze.width; x++) {
      const walls = run.maze.walls[cellIndex(run.maze, x, y)];
      const seen = visibility(run, x, y, playerPos, radius);
      ctx.strokeStyle = seen === 2 ? PALETTE.wallLit : seen === 1 ? PALETTE.wallSeen : PALETTE.wallDark;
      ctx.lineWidth = Math.max(2.4, s * 0.16);
      const px = MAZE_BOX.x + x * s;
      const py = MAZE_BOX.y + y * s;
      ctx.beginPath();
      if (walls[0]) { ctx.moveTo(px, py); ctx.lineTo(px + s, py); }
      if (walls[3]) { ctx.moveTo(px, py); ctx.lineTo(px, py + s); }
      if (y === run.maze.height - 1 && walls[2]) { ctx.moveTo(px, py + s); ctx.lineTo(px + s, py + s); }
      if (x === run.maze.width - 1 && walls[1]) { ctx.moveTo(px + s, py); ctx.lineTo(px + s, py + s); }
      ctx.stroke();
      // A mossy cap on lit walls, so corridors read as a garden at dusk.
      if (seen === 2 && walls[0]) {
        ctx.strokeStyle = 'rgba(46,125,107,0.55)';
        ctx.lineWidth = Math.max(1.2, s * 0.07);
        ctx.beginPath();
        ctx.moveTo(px, py - s * 0.05);
        ctx.lineTo(px + s, py - s * 0.05);
        ctx.stroke();
      }
    }
  }
}

function drawTrail(ctx, run) {
  ctx.fillStyle = 'rgba(255,217,138,0.5)';
  for (const cell of run.trail.slice(-90)) {
    const c = cellCentre(run, cell.x, cell.y);
    ctx.beginPath();
    ctx.arc(c.x, c.y, Math.max(1.6, c.s * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHintThread(ctx, run, now) {
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 3;
  ctx.setLineDash([2, 9]);
  ctx.lineDashOffset = -now * 46;
  ctx.lineCap = 'round';
  ctx.beginPath();
  run.hintPath.forEach((cell, i) => {
    const c = cellCentre(run, cell.x, cell.y);
    if (i === 0) ctx.moveTo(c.x, c.y);
    else ctx.lineTo(c.x, c.y);
  });
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawExit(ctx, run, now, s) {
  const c = cellCentre(run, run.exit.x, run.exit.y);
  const open = exitUnlocked(run);
  const pulse = 0.75 + 0.25 * Math.sin(now * 3.2);
  // The beacon: the way out is always marked, even through the fog.
  const beam = ctx.createLinearGradient(0, c.y - s * 3.4, 0, c.y);
  beam.addColorStop(0, 'rgba(93,242,184,0)');
  beam.addColorStop(1, `rgba(93,242,184,${open ? 0.4 : 0.18})`);
  ctx.fillStyle = beam;
  ctx.fillRect(c.x - s * 0.3, c.y - s * 3.4, s * 0.6, s * 3.4);
  const glow = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, s * 1.5 * pulse);
  glow.addColorStop(0, open ? 'rgba(93,242,184,0.75)' : 'rgba(93,242,184,0.35)');
  glow.addColorStop(1, 'rgba(93,242,184,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(c.x, c.y, s * 1.5 * pulse, 0, Math.PI * 2);
  ctx.fill();
  // The gate itself: an arch with a door that swings open once unlocked.
  ctx.strokeStyle = open ? PALETTE.exit : '#3d9c7c';
  ctx.lineWidth = Math.max(2.6, s * 0.14);
  ctx.beginPath();
  ctx.arc(c.x, c.y + s * 0.34, s * 0.36, Math.PI, 0);
  ctx.moveTo(c.x - s * 0.36, c.y + s * 0.34);
  ctx.lineTo(c.x - s * 0.36, c.y + s * 0.42);
  ctx.moveTo(c.x + s * 0.36, c.y + s * 0.34);
  ctx.lineTo(c.x + s * 0.36, c.y + s * 0.42);
  ctx.stroke();
  ctx.fillStyle = open ? '#d8fff0' : '#173b31';
  ctx.beginPath();
  ctx.arc(c.x, c.y + s * 0.1, s * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = open ? PALETTE.exit : PALETTE.muted;
  ctx.font = `800 ${Math.max(10, s * 0.34)}px ${FONT}`;
  ctx.textAlign = 'center';
  const labelX = Math.min(MAZE_BOX.x + MAZE_BOX.size - 52, Math.max(MAZE_BOX.x + 52, c.x));
  const labelY = Math.max(MAZE_BOX.y + 16, c.y - s * 0.52);
  ctx.fillText(open ? 'EXIT OPEN' : 'EXIT · LOCKED', labelX, labelY);
}

function drawPickups(ctx, run, now, playerPos, radius, s) {
  for (const ember of run.embers) {
    if (ember.taken || visibility(run, ember.x, ember.y, playerPos, radius) === 0) continue;
    const c = cellCentre(run, ember.x, ember.y);
    const bob = Math.sin(now * 4 + ember.x * 1.3 + ember.y) * s * 0.06;
    flame(ctx, c.x, c.y + bob, s * 0.3, PALETTE.ember, '#ffe3a3');
  }
  for (const torch of run.torches) {
    if (torch.taken || visibility(run, torch.x, torch.y, playerPos, radius) === 0) continue;
    const c = cellCentre(run, torch.x, torch.y);
    ctx.strokeStyle = '#b07a45';
    ctx.lineWidth = Math.max(2.4, s * 0.11);
    ctx.beginPath();
    ctx.moveTo(c.x, c.y + s * 0.34);
    ctx.lineTo(c.x, c.y - s * 0.05);
    ctx.stroke();
    flame(ctx, c.x, c.y - s * 0.22, s * 0.42, '#ffb03d', '#fff3c4');
  }
  for (const key of run.keys) {
    if (key.taken) continue;
    const seen = visibility(run, key.x, key.y, playerPos, radius);
    const c = cellCentre(run, key.x, key.y);
    // Keys glint through the night: a faint sparkle marks where they wait.
    ctx.globalAlpha = seen === 0 ? 0.4 : 1;
    const bob = Math.sin(now * 3 + key.x) * s * 0.05;
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = Math.max(2.6, s * 0.13);
    ctx.beginPath();
    ctx.arc(c.x - s * 0.14, c.y + bob, s * 0.17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(c.x, c.y + bob);
    ctx.lineTo(c.x + s * 0.34, c.y + bob);
    ctx.moveTo(c.x + s * 0.24, c.y + bob);
    ctx.lineTo(c.x + s * 0.24, c.y + bob + s * 0.16);
    ctx.moveTo(c.x + s * 0.34, c.y + bob);
    ctx.lineTo(c.x + s * 0.34, c.y + bob + s * 0.2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function flame(ctx, x, y, size, outer, inner) {
  ctx.fillStyle = outer;
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.quadraticCurveTo(x + size * 0.62, y - size * 0.1, x + size * 0.4, y + size * 0.42);
  ctx.quadraticCurveTo(x, y + size * 0.72, x - size * 0.4, y + size * 0.42);
  ctx.quadraticCurveTo(x - size * 0.62, y - size * 0.1, x, y - size);
  ctx.fill();
  ctx.fillStyle = inner;
  ctx.beginPath();
  ctx.arc(x, y + size * 0.22, size * 0.24, 0, Math.PI * 2);
  ctx.fill();
}

function drawWisps(ctx, run, now, playerPos, radius, s) {
  for (const wisp of run.wisps) {
    const pos = walkerPosition(wisp);
    if (visibility(run, Math.round(pos.x), Math.round(pos.y), playerPos, radius) === 0) continue;
    const c = cellCentre(run, pos.x, pos.y);
    const bob = Math.sin(now * 5 + wisp.phase) * s * 0.09;
    const glow = ctx.createRadialGradient(c.x, c.y + bob, 2, c.x, c.y + bob, s * 0.85);
    glow.addColorStop(0, wisp.hunting ? 'rgba(255,93,115,0.5)' : 'rgba(199,146,255,0.45)');
    glow.addColorStop(1, 'rgba(199,146,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(c.x, c.y + bob, s * 0.85, 0, Math.PI * 2);
    ctx.fill();
    flame(ctx, c.x, c.y + bob, s * 0.52, wisp.hunting ? '#b04dff' : PALETTE.wisp, '#f0e2ff');
    ctx.fillStyle = wisp.hunting ? '#ff2233' : '#2a1450';
    const eye = Math.max(1.6, s * 0.07);
    ctx.beginPath();
    ctx.arc(c.x - s * 0.13, c.y + bob - s * 0.05, eye, 0, Math.PI * 2);
    ctx.arc(c.x + s * 0.13, c.y + bob - s * 0.05, eye, 0, Math.PI * 2);
    ctx.fill();
    if (wisp.hunting) {
      ctx.fillStyle = PALETTE.danger;
      ctx.font = `800 ${Math.max(11, s * 0.4)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('!', c.x, c.y + bob - s * 0.62);
    }
  }
}

function drawPlayer(ctx, run, now, pos, s) {
  const c = cellCentre(run, pos.x, pos.y);
  const blink = now < run.invulnerableUntil && Math.floor(now * 9) % 2 === 0;
  ctx.globalAlpha = blink ? 0.35 : 1;
  // Shadow, cloak, hood, face — the lantern keeper.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(c.x, c.y + s * 0.38, s * 0.3, s * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1f8a70';
  ctx.beginPath();
  ctx.moveTo(c.x, c.y - s * 0.44);
  ctx.quadraticCurveTo(c.x + s * 0.38, c.y - s * 0.1, c.x + s * 0.3, c.y + s * 0.4);
  ctx.lineTo(c.x - s * 0.3, c.y + s * 0.4);
  ctx.quadraticCurveTo(c.x - s * 0.38, c.y - s * 0.1, c.x, c.y - s * 0.44);
  ctx.fill();
  ctx.fillStyle = '#ffd9b3';
  ctx.beginPath();
  ctx.arc(c.x, c.y - s * 0.16, s * 0.19, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#17352c';
  ctx.beginPath();
  ctx.arc(c.x - s * 0.07, c.y - s * 0.17, Math.max(1.4, s * 0.045), 0, Math.PI * 2);
  ctx.arc(c.x + s * 0.07, c.y - s * 0.17, Math.max(1.4, s * 0.045), 0, Math.PI * 2);
  ctx.fill();
  // The swinging lantern, out front in the facing direction.
  const swing = Math.sin(now * 6) * s * 0.05;
  const lx = c.x + s * 0.42;
  const ly = c.y + s * 0.14 + swing;
  ctx.strokeStyle = '#8a6a3b';
  ctx.lineWidth = Math.max(1.8, s * 0.07);
  ctx.beginPath();
  ctx.moveTo(c.x + s * 0.2, c.y + s * 0.05);
  ctx.lineTo(lx, ly - s * 0.16);
  ctx.stroke();
  ctx.fillStyle = '#3a2c14';
  roundRect(ctx, lx - s * 0.13, ly - s * 0.16, s * 0.26, s * 0.34, s * 0.06);
  ctx.fill();
  flame(ctx, lx, ly, s * 0.17, PALETTE.ember, '#fff3c4');
  ctx.globalAlpha = 1;
}

function drawParticles(ctx, run, s) {
  for (const p of run.particles) {
    const alpha = 1 - p.age / p.life;
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(MAZE_BOX.x + p.x * s, MAZE_BOX.y + p.y * s, Math.max(1.4, p.size * s), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawLanternGlow(ctx, run, playerPos, radius, s) {
  const c = cellCentre(run, playerPos.x, playerPos.y);
  const warm = ctx.createRadialGradient(c.x, c.y, s * 0.4, c.x, c.y, radius * s);
  warm.addColorStop(0, 'rgba(255,205,110,0.34)');
  warm.addColorStop(0.65, 'rgba(255,180,90,0.12)');
  warm.addColorStop(1, 'rgba(255,170,80,0)');
  ctx.fillStyle = warm;
  ctx.fillRect(MAZE_BOX.x, MAZE_BOX.y, MAZE_BOX.size, MAZE_BOX.size);
  // Night presses in past the light, but the remembered map stays readable.
  const dark = ctx.createRadialGradient(c.x, c.y, radius * s * 0.82, c.x, c.y, radius * s * 1.9);
  dark.addColorStop(0, 'rgba(4,6,18,0)');
  dark.addColorStop(1, 'rgba(4,6,18,0.42)');
  ctx.fillStyle = dark;
  ctx.fillRect(MAZE_BOX.x, MAZE_BOX.y, MAZE_BOX.size, MAZE_BOX.size);
}

function drawBanner(ctx, text) {
  ctx.font = `700 19px ${FONT}`;
  const width = ctx.measureText(text).width + 44;
  const x = MAZE_BOX.x + (MAZE_BOX.size - width) / 2;
  ctx.fillStyle = 'rgba(10,14,34,0.88)';
  roundRect(ctx, x, MAZE_BOX.y + 14, width, 40, 20);
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'center';
  ctx.fillText(text, MAZE_BOX.x + MAZE_BOX.size / 2, MAZE_BOX.y + 41);
}

function drawPanel(ctx, game, now) {
  const { run } = game;
  panelBox(ctx, PANEL.x, PANEL.y, PANEL.width, PANEL.height, 18);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `800 20px ${FONT}`;
  ctx.fillText('Map — fills as you explore', PANEL.x + 24, PANEL.y + 34);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `800 20px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(`${exploredPercent(run)}%`, PANEL.x + PANEL.width - 24, PANEL.y + 34);
  drawMinimap(ctx, run, now);
  drawLegendAndStats(ctx, game);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 14.5px ${FONT}`;
  ctx.fillText('Move: WASD / arrows (hold to keep walking) · Click a cell to pathfind there', PANEL.x + 24, 646);
  ctx.fillText('Touch: swipe to step, tap a cell to walk · Space = hint · P pause · R restart · M mute', PANEL.x + 24, 668);
}

function drawMinimap(ctx, run, now) {
  const box = { x: PANEL.x + 24, y: PANEL.y + 50, size: 340 };
  ctx.fillStyle = '#0d1330';
  roundRect(ctx, box.x, box.y, box.size, box.size, 12);
  ctx.fill();
  const s = box.size / run.maze.width;
  for (let y = 0; y < run.maze.height; y++) {
    for (let x = 0; x < run.maze.width; x++) {
      if (!run.explored[cellIndex(run.maze, x, y)]) continue;
      ctx.fillStyle = (x + y) % 2 === 0 ? '#2c3870' : '#263162';
      ctx.fillRect(box.x + x * s, box.y + y * s, s + 0.5, s + 0.5);
    }
  }
  ctx.strokeStyle = '#7e92dd';
  ctx.lineWidth = Math.max(1.2, s * 0.14);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let y = 0; y < run.maze.height; y++) {
    for (let x = 0; x < run.maze.width; x++) {
      if (!run.explored[cellIndex(run.maze, x, y)]) continue;
      const walls = run.maze.walls[cellIndex(run.maze, x, y)];
      const px = box.x + x * s;
      const py = box.y + y * s;
      if (walls[0]) { ctx.moveTo(px, py); ctx.lineTo(px + s, py); }
      if (walls[3]) { ctx.moveTo(px, py); ctx.lineTo(px, py + s); }
      if (y === run.maze.height - 1 && walls[2]) { ctx.moveTo(px, py + s); ctx.lineTo(px + s, py + s); }
      if (x === run.maze.width - 1 && walls[1]) { ctx.moveTo(px + s, py); ctx.lineTo(px + s, py + s); }
    }
  }
  ctx.stroke();
  const dot = (cell, colour, r) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(box.x + (cell.x + 0.5) * s, box.y + (cell.y + 0.5) * s, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const key of run.keys) if (!key.taken) dot(key, PALETTE.gold, Math.max(2.4, s * 0.24));
  dot(run.exit, PALETTE.exit, Math.max(3.4, s * 0.34));
  ctx.strokeStyle = PALETTE.exit;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(box.x + (run.exit.x + 0.5) * s, box.y + (run.exit.y + 0.5) * s,
    Math.max(5, s * 0.5) + Math.sin(now * 3.2) * 1.6, 0, Math.PI * 2);
  ctx.stroke();
  for (const wisp of run.wisps) {
    if (run.explored[cellIndex(run.maze, wisp.cell.x, wisp.cell.y)]) dot(wisp.cell, PALETTE.wisp, Math.max(2.6, s * 0.26));
  }
  dot(run.player.cell, '#ffffff', Math.max(3.2, s * 0.3));
  dot(run.player.cell, PALETTE.lantern, Math.max(2, s * 0.18));
}

function drawLegendAndStats(ctx, game) {
  const { run } = game;
  const x = PANEL.x + 420;
  let y = PANEL.y + 76;
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `800 16px ${FONT}`;
  ctx.fillText('Legend', x, y);
  const rows = [
    [PALETTE.lantern, 'You, the keeper'],
    [PALETTE.exit, exitUnlocked(run) ? 'Exit — OPEN!' : 'Exit gate (locked)'],
    [PALETTE.gold, `Brass key (${run.keys.length - run.keysHeld} left)`],
    [PALETTE.ember, 'Ember · +60'],
    ['#ffb03d', 'Torch · wider light'],
    [PALETTE.wisp, 'Wisp · avoid!'],
  ];
  ctx.font = `600 14.5px ${FONT}`;
  for (const [colour, label] of rows) {
    y += 27;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(x + 7, y - 5, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.ink;
    ctx.fillText(label, x + 22, y);
  }
  y += 42;
  ctx.font = `800 16px ${FONT}`;
  ctx.fillText('This run', x, y);
  ctx.font = `600 14.5px ${FONT}`;
  const stats = [
    `Route to gate: ${run.routeLength} steps`,
    `Par: ${formatTime(run.parSeconds)} · ${run.parMoves} moves`,
    `Hints used: ${run.hintsUsed}`,
    `Difficulty: ${run.difficulty.label} ×${run.difficulty.scoreMul}`,
    game.best ? `Best score: ${game.best}` : 'Best score: —',
  ];
  for (const line of stats) {
    y += 26;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(line, x, y);
  }
}

function drawMenu(ctx, game, now) {
  ctx.fillStyle = 'rgba(5,8,22,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const card = { x: 330, y: 92, width: 620, height: 556 };
  panelBox(ctx, card.x, card.y, card.width, card.height, 24);
  ctx.textAlign = 'center';
  flame(ctx, 640, 168 + Math.sin(now * 4) * 3, 34, PALETTE.ember, '#fff3c4');
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `900 58px ${FONT}`;
  ctx.fillText('EMBERWICK MAZE', 640, 248);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `600 19px ${FONT}`;
  ctx.fillText('A lantern, a hedge maze at dusk, and wisps in the dark.', 640, 284);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 16.5px ${FONT}`;
  const lines = [
    'Find every brass key to open the green EXIT gate.',
    'Your lantern lights the way — the map fills as you explore.',
    'Grab embers, light torches, dodge the purple wisps:',
    'a touch costs a heart and +5 seconds. Beat par for 3 stars!',
    'WASD / arrows or click a cell to walk · Space = golden hint thread',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 640, 322 + i * 26));
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `700 13px ${FONT}`;
  ctx.fillText(`DIFFICULTY — ${DIFFICULTIES[game.difficultyKey].blurb}`, 640, 444);
  ctx.fillText('LEVEL', 640, 510);
}

function drawOverlayCard(ctx, game, title, subtitle) {
  ctx.fillStyle = 'rgba(5,8,22,0.66)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panelBox(ctx, 390, 150, 500, 512, 24);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `900 46px ${FONT}`;
  ctx.fillText(title, 640, 300);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `600 18px ${FONT}`;
  wrapText(ctx, subtitle, 640, 350, 430, 26);
}

function drawWinCard(ctx, game, now) {
  const { run } = game;
  ctx.fillStyle = 'rgba(5,8,22,0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panelBox(ctx, 390, 150, 500, 512, 24);
  ctx.textAlign = 'center';
  flame(ctx, 640, 206 + Math.sin(now * 5) * 3, 28, PALETTE.exit, '#eafff5');
  ctx.fillStyle = PALETTE.exit;
  ctx.font = `900 44px ${FONT}`;
  ctx.fillText('OUT OF THE MAZE!', 640, 278);
  ctx.font = `900 40px ${FONT}`;
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('★'.repeat(game.stars) + '☆'.repeat(3 - game.stars), 640, 326);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `600 19px ${FONT}`;
  const lines = [
    `Level ${run.level} · ${run.spec.name}`,
    `Time ${formatTime(totalSeconds(run))}  (par ${formatTime(run.parSeconds)})`,
    `Moves ${run.moves}  (par ${run.parMoves})  ·  Map ${exploredPercent(run)}%`,
    `Keys ${run.keysHeld}/${run.keys.length}  ·  Embers ${run.embersHeld}/${run.embers.length}  ·  Hearts ${run.hearts}`,
    `Score ${run.score}${game.best && run.score >= game.best ? '  — new best!' : ''}`,
  ];
  lines.forEach((line, i) => ctx.fillText(line, 640, 362 + i * 28));
}

function drawButtons(ctx, game) {
  for (const button of getButtons(game)) {
    const { rect } = button;
    ctx.fillStyle = button.primary ? '#1f8a70' : button.active ? '#2c3a78' : '#1a2348';
    roundRect(ctx, rect.x, rect.y, rect.width, rect.height, 13);
    ctx.fill();
    ctx.strokeStyle = button.primary ? PALETTE.exit : button.active ? PALETTE.gold : PALETTE.panelEdge;
    ctx.lineWidth = button.active || button.primary ? 2.4 : 1.4;
    ctx.stroke();
    ctx.fillStyle = PALETTE.ink;
    ctx.font = `700 ${button.primary ? 19 : 16}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(button.label, rect.x + rect.width / 2, rect.y + rect.height / 2 + 6);
  }
}

function panelBox(ctx, x, y, width, height, radius) {
  ctx.fillStyle = 'rgba(20,27,56,0.92)';
  roundRect(ctx, x, y, width, height, radius);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

export function roundRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = word;
      cy += lineHeight;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, cy);
}
