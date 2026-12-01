// Every tuning number and colour for Starlight Salvage lives here. The playfield is a
// fixed 1280x480 logical area; the renderer scales it to the window, so no rule below
// depends on the screen size. Nothing here is read from the network.

export const FIELD = { width: 1280, height: 480 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const SHIP = {
  radius: 14,
  accel: 1500,
  maxSpeed: 340,
  drag: 1.6,
  fireInterval: 0.13,
  invulnerable: 2.0,
  respawnX: 180,
  respawnY: 240,
};

export const LIVES = 3;

/** Asteroid sizes: 3 = big rock, 2 = chunk, 1 = shard. Smaller rocks are worth more. */
export const ROCK = {
  radius: { 3: 46, 2: 28, 1: 16 },
  points: { 3: 20, 2: 40, 1: 60 },
  speed: { 3: 72, 2: 102, 1: 132 },
  speedPerWave: 7,
  /** Chance a destroyed rock drops a star crystal. */
  crystalChance: 0.55,
  /** Chance a destroyed rock drops a shield cell instead. */
  shieldChance: 0.06,
};

export const BULLET = { speed: 760, radius: 4, life: 0.9 };

export const CRYSTAL = {
  radius: 11,
  points: 25,
  /** Seconds between crystal pickups before the combo chain breaks. */
  comboWindow: 3.0,
  /** A crystal grabbed this close to a rock pays the DARING bonus. */
  daringDistance: 150,
  daringBonus: 25,
  drift: 26,
};

/** How each wave is built: rocks to spawn, spawn gap, and the speed bonus. */
export const WAVE = {
  baseRocks: 6,
  rocksPerWave: 2,
  spawnInterval: 0.9,
  intervalScale: 0.93,
  minInterval: 0.35,
  max: 12,
  /** Breather, in seconds, between clearing a wave and the next one starting. */
  breather: 1.5,
};

/** Combo multiplier caps at x8; every 2 chained crystals add one step. */
export const COMBO = { maxMultiplier: 8, perStep: 2 };

/** Particle and popup pools, allocated once at boot. */
export const POOL = { bullets: 48, particles: 256, popups: 24 };

export const PALETTE = {
  space: '#070b1e',
  spaceEdge: '#0d1230',
  nebulaA: 'rgba(88, 40, 160, 0.20)',
  nebulaB: 'rgba(16, 120, 140, 0.16)',
  nebulaC: 'rgba(190, 60, 110, 0.12)',
  star: '#dfe8ff',
  ship: '#5ef2ff',
  shipCore: '#eafcff',
  flame: '#ffb347',
  bullet: '#ffe066',
  rock: '#8f7fb8',
  rockEdge: '#c9b8ff',
  rockDark: '#241d3d',
  crystal: '#ffd94a',
  crystalEdge: '#fff3b0',
  shield: '#4dff9d',
  danger: '#ff5d73',
  text: '#f2f6ff',
  muted: '#9aa7c7',
  dim: '#5d6a8c',
  panel: 'rgba(10, 16, 38, 0.72)',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'starlight-salvage.best';
