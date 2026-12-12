// Emberwick Maze — tuning: canvas layout, palette, difficulties and the level ladder.
// Every other module reads its numbers from here so the game can be rebalanced in one place.

export const VIEW = { width: 1280, height: 720 };
export const MAZE_BOX = { x: 36, y: 104, size: 580 };
export const PANEL = { x: 648, y: 104, width: 596, height: 580 };
export const HUD = { x: 36, y: 24, width: 1208, height: 62 };

export const PALETTE = {
  night: '#0b1026',
  nightDeep: '#070a1a',
  panel: '#141b38',
  panelEdge: '#2b3766',
  floorLit: '#3a4470',
  floorSeen: '#232c52',
  floorDark: '#141c40',
  wallLit: '#8fa3e8',
  wallSeen: '#4a5a9e',
  wallDark: '#2a3770',
  hedge: '#2e7d6b',
  gold: '#ffc94d',
  ember: '#ff9a3d',
  exit: '#5df2b8',
  wisp: '#c792ff',
  danger: '#ff5d73',
  ink: '#eef1ff',
  muted: '#9aa7d4',
  lantern: '#ffd98a',
};

export const DIFFICULTIES = {
  cozy: {
    label: 'Cozy', blurb: 'Wide lantern, slow wisps, 4 hearts',
    lantern: 4.4, wispStepMs: 560, hearts: 4, scoreMul: 1,
  },
  standard: {
    label: 'Standard', blurb: 'The intended dusk: 3 hearts',
    lantern: 3.6, wispStepMs: 430, hearts: 3, scoreMul: 1.5,
  },
  brutal: {
    label: 'Brutal', blurb: 'A candle in a storm. 2 hearts, fast wisps',
    lantern: 2.9, wispStepMs: 330, hearts: 2, scoreMul: 2.25,
  },
};

// The ladder: each level is a bigger maze with more keys to hunt and more wisps
// patrolling it. Par is derived from the true shortest route at generation time,
// so a "par" always means something for that exact maze.
export const LEVELS = [
  { name: 'The Garden Gate', size: 15, keys: 2, wisps: 1, embers: 8, torches: 1, braid: 0.10 },
  { name: 'Hedge Rows', size: 19, keys: 3, wisps: 2, embers: 12, torches: 2, braid: 0.08 },
  { name: 'The Sunken Court', size: 23, keys: 3, wisps: 3, embers: 16, torches: 2, braid: 0.07 },
  { name: 'Wisp Hollow', size: 27, keys: 4, wisps: 4, embers: 20, torches: 3, braid: 0.06 },
  { name: 'The Emberwick Deep', size: 31, keys: 5, wisps: 5, embers: 26, torches: 3, braid: 0.05 },
];

export const TUNING = {
  playerStepMs: 132,        // one cell of travel, eased
  hintSeconds: 2.6,         // how long the golden thread stays lit
  hintCost: 150,            // score paid per hint
  torchSeconds: 9,          // lantern flare from a torch pickup
  torchBonusRadius: 2.2,
  wispSight: 7,             // BFS distance at which a wisp starts hunting
  wispTimePenalty: 5,       // seconds added when a wisp catches you
  invulnerableSeconds: 2,
  keyScore: 250,
  emberScore: 60,
  torchScore: 40,
};

export function levelConfig(level) {
  // Past the ladder the maze keeps growing gently instead of ending.
  if (level <= LEVELS.length) return LEVELS[level - 1];
  const extra = level - LEVELS.length;
  return {
    name: `The Deep, ${extra + 1}th Turning`,
    size: Math.min(39, 31 + extra * 2),
    keys: Math.min(7, 5 + extra),
    wisps: Math.min(8, 5 + extra),
    embers: 26 + extra * 4,
    torches: 3,
    braid: 0.05,
  };
}

export function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
