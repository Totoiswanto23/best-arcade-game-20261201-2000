// The screenshot scenes behind ?shot=start|play|action|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (chase the nearest crystal, shoot the nearest rock, keep clear of rocks), so every frame
// is what a short game really looks like and the same seed always gives the same frame.

import { FIELD, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const ACTION_SECONDS = 24;
const END_LIMIT_SECONDS = 600;
const SAMPLE = 1 / 30;

/** Distance from a rock at which the autopilot starts to swerve away. */
const DODGE_RADIUS = 130;

/** Steer toward (tx, ty) while pushing away from any rock too close to the ship. */
function steer(state, tx, ty) {
  const ship = state.ship;
  let ax = tx - ship.x;
  let ay = ty - ship.y;
  const d = Math.hypot(ax, ay) || 1;
  ax /= d;
  ay /= d;
  for (const rock of state.rocks) {
    const dx = ship.x - rock.x;
    const dy = ship.y - rock.y;
    const dist = Math.hypot(dx, dy);
    if (dist < DODGE_RADIUS && dist > 0.01) {
      const push = (DODGE_RADIUS - dist) / DODGE_RADIUS;
      ax += (dx / dist) * push * 1.6;
      ay += (dy / dist) * push * 1.6;
    }
  }
  // Keep the ship in frame: the belt spawns on the right, so a pilot chasing every rock
  // ends up hugging the edge. Pull gently back toward the middle near any edge.
  if (ship.x > 1000) ax -= ((ship.x - 1000) / 280) * 1.4;
  if (ship.x < 120) ax += ((120 - ship.x) / 120) * 1.0;
  if (ship.y < 100) ay += ((100 - ship.y) / 100) * 1.0;
  if (ship.y > 380) ay -= ((ship.y - 380) / 100) * 1.0;
  const len = Math.hypot(ax, ay) || 1;
  return { ax: ax / len, ay: ay / len };
}

/** The nearest crystal, or null when the belt holds none. */
function nearestCrystal(state) {
  let best = null;
  let bestD = Infinity;
  for (const crystal of state.crystals) {
    const d = Math.hypot(crystal.x - state.ship.x, crystal.y - state.ship.y);
    if (d < bestD) {
      bestD = d;
      best = crystal;
    }
  }
  return best;
}

/** The nearest rock, or null when the belt is clear. */
function nearestRock(state) {
  let best = null;
  let bestD = Infinity;
  for (const rock of state.rocks) {
    const d = Math.hypot(rock.x - state.ship.x, rock.y - state.ship.y);
    if (d < bestD) {
      bestD = d;
      best = rock;
    }
  }
  return best;
}

/**
 * The careful pilot: chase crystals first (they pay), shoot at rocks on the way, and
 * swerve clear of anything close. Fires whenever a rock is ahead of the ship.
 */
function autopilot(state) {
  const ship = state.ship;
  const crystal = nearestCrystal(state);
  const rock = nearestRock(state);
  const target = crystal ?? rock;
  const ctl = target
    ? steer(state, target.x, target.y)
    : steer(state, FIELD.width * 0.6, FIELD.height / 2);
  let fire = false;
  let aim;
  if (rock) {
    const dx = rock.x - ship.x;
    const dy = rock.y - ship.y;
    const dist = Math.hypot(dx, dy);
    aim = Math.atan2(dy, dx);
    fire = dist < 520;
  }
  return { ax: ctl.ax, ay: ctl.ay, fire, aim };
}

/** The greedy pilot: chase crystals even when a rock is right beside them (DARING pay). */
function greedyPilot(state) {
  const crystal = nearestCrystal(state);
  const rock = nearestRock(state);
  const target = crystal ?? rock;
  const ctl = target
    ? steer(state, target.x, target.y)
    : steer(state, FIELD.width * 0.6, FIELD.height / 2);
  const aim = rock ? Math.atan2(rock.y - state.ship.y, rock.x - state.ship.x) : undefined;
  return { ax: ctl.ax, ay: ctl.ay, fire: rock !== null, aim };
}

/** The reckless pilot: fly straight at the nearest rock and never fire. */
function recklessPilot(state) {
  const rock = nearestRock(state);
  if (!rock) return { ax: 1, ay: 0, fire: false };
  const dx = rock.x - state.ship.x;
  const dy = rock.y - state.ship.y;
  const d = Math.hypot(dx, dy) || 1;
  return { ax: dx / d, ay: dy / d, fire: false };
}

/** Run the world forward for `seconds`, one fixed step at a time, under `pilot`. */
function playFor(world, seconds, pilot) {
  for (let index = 0; index < seconds / STEP; index += 1) {
    if (world.step(STEP, pilot(world.state), false) & EVENT_OVER) break;
  }
}

/**
 * Set `world` to the named scene (start, play, action or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'action' && name !== 'end') {
    // Title over a live belt: the ship cruises in attract mode behind the logo.
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      const t = index * STEP;
      world.step(STEP, { ax: Math.cos(t * 0.5) * 0.6, ay: Math.sin(t * 0.7) * 0.6, fire: false }, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    // Play until the belt is busy — several rocks and a crystal on screen, score moving —
    // or 25 s, whichever comes first, so the frame never lands in a between-waves lull.
    const cap = 25;
    for (let t = 0; t < cap; t += SAMPLE) {
      for (let i = 0; i < SAMPLE / STEP; i += 1) {
        if (world.step(STEP, autopilot(world.state), false) & EVENT_OVER) break;
      }
      const s = world.state;
      if (s.rocks.length >= 7 && s.crystals.length >= 1 && s.score > 800 && s.ship.alive) break;
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'action') {
    // Seed the belt with a crystal trail and a shield cell, so the greedy pilot chains a
    // big combo and picks up a shield on camera.
    for (let i = 0; i < 5; i += 1) {
      world.state.crystals.push({
        x: 420 + i * 90, y: 200 + (i % 2) * 80,
        vx: -26, vy: 0, kind: 'star', spin: i, age: 0,
      });
    }
    world.state.crystals.push({
      x: 900, y: 150, vx: -26, vy: 0, kind: 'shield', spin: 0, age: 0,
    });
    playFor(world, ACTION_SECONDS, greedyPilot);
    // Finale: fresh rocks and a crystal trail just ahead of the ship's flight, so the
    // frame is caught mid-fight — bullets flying, combo live, shield up — not in a lull.
    const ship = world.state.ship;
    const speed = Math.hypot(ship.vx, ship.vy);
    const dirX = speed > 24 ? ship.vx / speed : Math.cos(ship.angle);
    const dirY = speed > 24 ? ship.vy / speed : Math.sin(ship.angle);
    const ahead = (dist, side) => ({
      x: Math.min(1240, Math.max(40, ship.x + dirX * dist - dirY * side)),
      y: Math.min(430, Math.max(90, ship.y + dirY * dist + dirX * side)),
    });
    for (let i = 0; i < 3; i += 1) {
      const at = ahead(90 + i * 80, i % 2 === 0 ? -50 : 50);
      world.state.crystals.push({ ...at, vx: -26, vy: 0, kind: 'star', spin: i, age: 0 });
    }
    const shieldAt = ahead(70, -80);
    world.state.crystals.push({ ...shieldAt, vx: -26, vy: 0, kind: 'shield', spin: 0, age: 0 });
    for (let i = 0; i < 4; i += 1) {
      const at = ahead(300 + i * 110, (i - 1.5) * 70);
      world.state.rocks.push({
        ...at,
        vx: -70, vy: (i % 2 === 0 ? 18 : -18),
        r: i === 0 ? 46 : 28, rot: i, vr: 0.6, size: i === 0 ? 3 : 2,
        hp: i === 0 ? 2 : 1, flash: 0,
        verts: [0.9, 1.1, 0.85, 1.05, 0.95, 1.1, 0.8, 1.0, 0.9],
      });
    }
    playFor(world, 2.2, greedyPilot);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  // end: the reckless pilot keeps flying into rocks until the lives run out.
  for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
    if (world.step(STEP, recklessPilot(world.state), false) & EVENT_OVER) break;
  }
  const over = world.state.lives === 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
