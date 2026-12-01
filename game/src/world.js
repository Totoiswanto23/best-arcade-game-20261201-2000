// The simulation: a salvage skiff in a neon asteroid belt. The ship flies in eight
// directions, shoots rocks apart, and grabs the star crystals they drop. Crystals
// chained quickly build a combo multiplier; a crystal snatched close to a rock pays a
// DARING bonus. Waves escalate in count and speed until the ship runs out of lives.
//
// The world advances in fixed steps and never touches the DOM, so the same seed and the
// same inputs always play out the same way.

import {
  BULLET, COMBO, CRYSTAL, FIELD, LIVES, POOL, ROCK, SHIP, STEP, WAVE,
} from './config.js';

export const EVENT_NONE = 0;
export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_CRYSTAL = 4;
export const EVENT_DARING = 8;
export const EVENT_WAVE_CLEAR = 16;
export const EVENT_SHIELD_UP = 32;
export const EVENT_SHIELD_HIT = 64;

/** A jagged rock outline: 9 radii around the rock, jittered once at spawn. */
function makeVerts(random) {
  const verts = [];
  for (let i = 0; i < 9; i += 1) verts.push(0.72 + random.next() * 0.45);
  return verts;
}

/** A fresh starfield and nebula set for this run's seed. */
function makeSky(random) {
  const stars = [];
  for (let layer = 0; layer < 3; layer += 1) {
    for (let i = 0; i < 42; i += 1) {
      stars.push({
        x: random.next() * FIELD.width,
        y: random.next() * FIELD.height,
        size: layer === 0 ? 1 : layer === 1 ? 1.6 : 2.4,
        speed: 6 + layer * 12,
        twinkle: random.next() * Math.PI * 2,
      });
    }
  }
  const nebulae = [];
  const tints = ['A', 'B', 'C', 'A'];
  for (let i = 0; i < 4; i += 1) {
    nebulae.push({
      x: random.range(80, FIELD.width - 80),
      y: random.range(60, FIELD.height - 60),
      r: random.range(120, 220),
      tint: tints[i],
    });
  }
  return { stars, nebulae };
}

export function createWorld(random) {
  const state = {
    score: 0,
    lives: LIVES,
    wave: 1,
    combo: 0,
    comboTimer: 0,
    multiplier: 1,
    ship: {
      x: SHIP.respawnX, y: SHIP.respawnY, vx: 0, vy: 0,
      angle: 0, invuln: 0, shield: false, fireCooldown: 0, alive: true,
    },
    rocks: [],
    bullets: [],
    crystals: [],
    particles: [],
    popups: [],
    banner: { text: '', sub: '', timer: 0 },
    toSpawn: 0,
    spawnTimer: 0,
    breatherTimer: 0,
    elapsed: 0,
    rocksDestroyed: 0,
    crystalsCollected: 0,
    daringCount: 0,
    ...makeSky(random),
  };

  /** A burst of glowing sparks at (x, y). */
  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      if (state.particles.length >= POOL.particles) state.particles.shift();
      const angle = random.next() * Math.PI * 2;
      const v = speed * (0.3 + random.next() * 0.7);
      state.particles.push({
        x, y,
        vx: Math.cos(angle) * v, vy: Math.sin(angle) * v,
        life: 0.4 + random.next() * 0.4, maxLife: 0.8,
        color, size: 1.5 + random.next() * 2.5,
      });
    }
  }

  /** Floating score text that rises and fades, jittered sideways so a burst of pickups stays readable. */
  function popup(x, y, text, color) {
    if (state.popups.length >= POOL.popups) state.popups.shift();
    state.popups.push({ x: x + random.range(-16, 16), y, text, color, life: 1.1 });
  }

  /** Big centre-screen announcement, e.g. the next wave. */
  function announce(text, sub, seconds) {
    state.banner = { text, sub, timer: seconds };
  }

  /** Add points and show them where they were earned. */
  function award(points, x, y, label) {
    state.score += points;
    popup(x, y, label ?? `+${points}`, '#ffe066');
  }

  /** Drop one rock of `size` at the right edge, drifting left across the belt. */
  function spawnRock(size, x, y) {
    const speed = ROCK.speed[size] + (state.wave - 1) * ROCK.speedPerWave;
    const angle = Math.PI + random.range(-0.45, 0.45);
    state.rocks.push({
      // Just inside the edge, so a fresh wave reads as busy at once.
      x: x ?? FIELD.width - ROCK.radius[size] * 0.5,
      y: y ?? random.range(40, FIELD.height - 40),
      vx: Math.cos(angle) * speed * random.range(0.8, 1.25),
      vy: Math.sin(angle) * speed * 0.6,
      r: ROCK.radius[size],
      rot: random.next() * Math.PI * 2,
      vr: random.range(-1.2, 1.2),
      size,
      // Big rocks take two hits, smaller ones one: a wave clears briskly, not by grind.
      hp: size === 3 ? 2 : 1,
      flash: 0,
      verts: makeVerts(random),
    });
  }

  /** Queue the next wave's rocks and announce it. */
  function startWave(number) {
    state.wave = number;
    state.toSpawn = Math.min(WAVE.baseRocks + (number - 1) * WAVE.rocksPerWave, 26);
    state.spawnTimer = 0.4;
    announce(`WAVE ${number}`, number === 1 ? 'salvage the belt — grab crystals, mind the rocks' : 'faster · denser · richer', 2.2);
  }

  /** A rock may drop a crystal or, rarely, a shield cell where it broke. */
  function maybeDrop(rock) {
    const roll = random.next();
    if (roll < ROCK.shieldChance) {
      state.crystals.push({
        x: rock.x, y: rock.y,
        vx: -CRYSTAL.drift, vy: random.range(-14, 14),
        kind: 'shield', spin: 0, age: 0,
      });
    } else if (roll < ROCK.shieldChance + ROCK.crystalChance) {
      state.crystals.push({
        x: rock.x, y: rock.y,
        vx: -CRYSTAL.drift, vy: random.range(-14, 14),
        kind: 'star', spin: 0, age: 0,
      });
    }
  }

  /** Break a rock: score, split big ones into two smaller, maybe drop a crystal. */
  function destroyRock(index) {
    const rock = state.rocks[index];
    state.rocks.splice(index, 1);
    state.rocksDestroyed += 1;
    burst(rock.x, rock.y, '#c9b8ff', rock.size * 7, 150 + rock.size * 40);
    burst(rock.x, rock.y, '#ffffff', 4, 90);
    award(ROCK.points[rock.size], rock.x, rock.y);
    maybeDrop(rock);
    if (rock.size > 1) {
      for (let i = 0; i < 2; i += 1) {
        spawnRock(rock.size - 1, rock.x + random.range(-14, 14), rock.y + random.range(-14, 14));
        const child = state.rocks[state.rocks.length - 1];
        // Children always drift left with the belt: a shard that escapes off the right
        // edge would be gone for good and its wave could never clear.
        child.vx = random.range(-110, -25);
        child.vy = random.range(-80, 80);
      }
    }
    return EVENT_NONE;
  }

  /** The ship is hit: a shield eats the blow, otherwise a life is lost. */
  function damageShip(rockIndex) {
    const ship = state.ship;
    if (rockIndex >= 0) destroyRock(rockIndex);
    if (ship.shield) {
      ship.shield = false;
      ship.invuln = 1.4;
      burst(ship.x, ship.y, '#4dff9d', 18, 220);
      popup(ship.x, ship.y - 26, 'SHIELD DOWN', '#4dff9d');
      return EVENT_SHIELD_HIT;
    }
    state.lives -= 1;
    state.combo = 0;
    state.multiplier = 1;
    state.comboTimer = 0;
    burst(ship.x, ship.y, '#5ef2ff', 34, 300);
    burst(ship.x, ship.y, '#ffb347', 20, 200);
    if (state.lives <= 0) {
      ship.alive = false;
      return EVENT_HIT | EVENT_OVER;
    }
    ship.x = SHIP.respawnX;
    ship.y = SHIP.respawnY;
    ship.vx = 0;
    ship.vy = 0;
    ship.invuln = SHIP.invulnerable;
    // Clear the respawn pocket so the new ship is not hit the instant it appears.
    for (let i = state.rocks.length - 1; i >= 0; i -= 1) {
      const rock = state.rocks[i];
      const dx = rock.x - ship.x;
      const dy = rock.y - ship.y;
      if (dx * dx + dy * dy < 150 * 150) {
        burst(rock.x, rock.y, '#c9b8ff', 8, 120);
        state.rocks.splice(i, 1);
      }
    }
    return EVENT_HIT;
  }

  /** Grab a crystal: chain the combo, pay the risk bonus when a rock is near. */
  function collectCrystal(index) {
    const crystal = state.crystals[index];
    state.crystals.splice(index, 1);
    if (crystal.kind === 'shield') {
      if (state.ship.shield) {
        award(100, crystal.x, crystal.y, '+100 SHIELD FULL');
      } else {
        state.ship.shield = true;
        popup(crystal.x, crystal.y, 'SHIELD UP', '#4dff9d');
      }
      state.crystalsCollected += 1;
      return EVENT_SHIELD_UP;
    }
    state.combo += 1;
    state.comboTimer = CRYSTAL.comboWindow;
    state.multiplier = Math.min(1 + Math.floor(state.combo / COMBO.perStep), COMBO.maxMultiplier);
    let points = CRYSTAL.points * state.multiplier;
    let daring = false;
    for (const rock of state.rocks) {
      const dx = rock.x - crystal.x;
      const dy = rock.y - crystal.y;
      if (dx * dx + dy * dy < CRYSTAL.daringDistance * CRYSTAL.daringDistance) {
        daring = true;
        break;
      }
    }
    let event = EVENT_CRYSTAL;
    if (daring) {
      points += CRYSTAL.daringBonus * state.multiplier;
      state.daringCount += 1;
      event |= EVENT_DARING;
      popup(crystal.x, crystal.y - 22, `DARING +${CRYSTAL.daringBonus * state.multiplier}`, '#ff5d73');
    }
    state.crystalsCollected += 1;
    state.score += points;
    popup(crystal.x, crystal.y, `+${points}`, '#ffd94a');
    burst(crystal.x, crystal.y, '#ffd94a', 10, 140);
    return event;
  }

  /** Fire one bolt from the ship's nose. */
  function fireBullet() {
    const ship = state.ship;
    if (state.bullets.length >= POOL.bullets) return;
    const noseX = ship.x + Math.cos(ship.angle) * (SHIP.radius + 6);
    const noseY = ship.y + Math.sin(ship.angle) * (SHIP.radius + 6);
    state.bullets.push({
      x: noseX, y: noseY,
      vx: Math.cos(ship.angle) * BULLET.speed + ship.vx * 0.4,
      vy: Math.sin(ship.angle) * BULLET.speed + ship.vy * 0.4,
      life: BULLET.life,
    });
  }

  function reset() {
    state.score = 0;
    state.lives = LIVES;
    state.wave = 1;
    state.combo = 0;
    state.comboTimer = 0;
    state.multiplier = 1;
    state.ship.x = SHIP.respawnX;
    state.ship.y = SHIP.respawnY;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.ship.angle = 0;
    state.ship.invuln = 0;
    state.ship.shield = false;
    state.ship.fireCooldown = 0;
    state.ship.alive = true;
    state.rocks.length = 0;
    state.bullets.length = 0;
    state.crystals.length = 0;
    state.particles.length = 0;
    state.popups.length = 0;
    state.banner = { text: '', sub: '', timer: 0 };
    state.toSpawn = 0;
    state.spawnTimer = 0;
    state.breatherTimer = 0;
    state.elapsed = 0;
    state.rocksDestroyed = 0;
    state.crystalsCollected = 0;
    state.daringCount = 0;
    startWave(1);
  }

  /**
   * Advance the world one fixed step. `ctl` is { ax, ay, fire, aim? }: the thrust direction
   * (-1..1 each way), whether the trigger is held, and an optional aim angle (mouse or
   * autopilot) that points the nose — and the bolts — instead of the flight direction.
   * In attract mode the ship cruises on its own and nothing can kill it. Returns an
   * event bitmask.
   */
  function step(dt, ctl, attract) {
    const ship = state.ship;
    let events = EVENT_NONE;
    state.elapsed += dt;

    if (state.banner.timer > 0) state.banner.timer -= dt;
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.combo = 0;
        state.multiplier = 1;
      }
    }

    // --- ship ---
    if (ship.alive) {
      const ax = ctl.ax ?? 0;
      const ay = ctl.ay ?? 0;
      ship.vx += ax * SHIP.accel * dt;
      ship.vy += ay * SHIP.accel * dt;
      const drag = Math.max(0, 1 - SHIP.drag * dt);
      ship.vx *= drag;
      ship.vy *= drag;
      const speed = Math.hypot(ship.vx, ship.vy);
      if (speed > SHIP.maxSpeed) {
        ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
        ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
      }
      ship.x += ship.vx * dt;
      ship.y += ship.vy * dt;
      if (ship.x < SHIP.radius) { ship.x = SHIP.radius; ship.vx = Math.abs(ship.vx) * 0.4; }
      if (ship.x > FIELD.width - SHIP.radius) { ship.x = FIELD.width - SHIP.radius; ship.vx = -Math.abs(ship.vx) * 0.4; }
      if (ship.y < SHIP.radius) { ship.y = SHIP.radius; ship.vy = Math.abs(ship.vy) * 0.4; }
      if (ship.y > FIELD.height - SHIP.radius) { ship.y = FIELD.height - SHIP.radius; ship.vy = -Math.abs(ship.vy) * 0.4; }
      if (speed > 24) ship.angle = Math.atan2(ship.vy, ship.vx);
      // Mouse aim (or an autopilot's aim) points the nose — and the bolts — at the target.
      if (typeof ctl.aim === 'number') ship.angle = ctl.aim;
      if (ship.invuln > 0) ship.invuln -= dt;
      if (ship.fireCooldown > 0) ship.fireCooldown -= dt;
      if (ctl.fire && ship.fireCooldown <= 0 && !attract) {
        fireBullet();
        ship.fireCooldown = SHIP.fireInterval;
      }
      // Thruster sparks while thrusting.
      if ((ax !== 0 || ay !== 0) && random.next() < 0.5) {
        const backX = ship.x - Math.cos(ship.angle) * SHIP.radius;
        const backY = ship.y - Math.sin(ship.angle) * SHIP.radius;
        state.particles.push({
          x: backX, y: backY,
          vx: -Math.cos(ship.angle) * 120 + random.range(-30, 30),
          vy: -Math.sin(ship.angle) * 120 + random.range(-30, 30),
          life: 0.3, maxLife: 0.3, color: '#ffb347', size: 2,
        });
      }
    }

    // --- wave spawning ---
    if (!attract) {
      if (state.toSpawn > 0) {
        state.spawnTimer -= dt;
        if (state.spawnTimer <= 0) {
          spawnRock(3);
          state.toSpawn -= 1;
          state.spawnTimer = Math.max(
            WAVE.minInterval,
            WAVE.spawnInterval * Math.pow(WAVE.intervalScale, state.wave - 1),
          );
        }
      } else if (state.rocks.length === 0 && ship.alive) {
        if (state.breatherTimer <= 0) {
          state.breatherTimer = WAVE.breather;
          const bonus = 50 * state.wave;
          state.score += bonus;
          popup(FIELD.width / 2, FIELD.height / 2 - 60, `WAVE ${state.wave} CLEAR  +${bonus}`, '#4dff9d');
          events |= EVENT_WAVE_CLEAR;
        } else {
          state.breatherTimer -= dt;
          if (state.breatherTimer <= 0 && state.wave < WAVE.max) startWave(state.wave + 1);
          else if (state.breatherTimer <= 0) startWave(state.wave);
        }
      }
    } else if (state.rocks.length < 6 && random.next() < dt * 0.8) {
      spawnRock(random.pick([3, 2, 1]));
    }

    // --- rocks drift and tumble ---
    for (const rock of state.rocks) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.rot += rock.vr * dt;
      if (rock.flash > 0) rock.flash -= dt;
      if (rock.y < -rock.r) { rock.y = -rock.r; rock.vy = Math.abs(rock.vy); }
      if (rock.y > FIELD.height + rock.r) { rock.y = FIELD.height + rock.r; rock.vy = -Math.abs(rock.vy); }
      if (rock.x < -rock.r - 40) {
        // A rock that drifts off the left edge re-enters from the right, so the belt never empties.
        rock.x = FIELD.width - rock.r * 0.5;
        rock.y = random.range(40, FIELD.height - 40);
      }
      if (rock.x > FIELD.width + rock.r + 40) {
        // Safety net: nothing may leave through the right edge either, or its wave
        // could never clear. Wrap it back to the left edge, still drifting.
        rock.x = -rock.r * 0.5;
        rock.y = random.range(40, FIELD.height - 40);
      }
    }

    // --- bullets fly and smash rocks ---
    for (let i = state.bullets.length - 1; i >= 0; i -= 1) {
      const bullet = state.bullets[i];
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      bullet.life -= dt;
      let dead = bullet.life <= 0
        || bullet.x < -20 || bullet.x > FIELD.width + 20
        || bullet.y < -20 || bullet.y > FIELD.height + 20;
      if (!dead) {
        for (let j = state.rocks.length - 1; j >= 0; j -= 1) {
          const rock = state.rocks[j];
          const dx = rock.x - bullet.x;
          const dy = rock.y - bullet.y;
          const reach = rock.r + BULLET.radius;
          if (dx * dx + dy * dy < reach * reach) {
            dead = true;
            rock.hp -= 1;
            rock.flash = 0.08;
            burst(bullet.x, bullet.y, '#ffe066', 5, 120);
            if (rock.hp <= 0) destroyRock(j);
            break;
          }
        }
      }
      if (dead) state.bullets.splice(i, 1);
    }

    // --- crystals drift, get magnetised, and get collected ---
    for (let i = state.crystals.length - 1; i >= 0; i -= 1) {
      const crystal = state.crystals[i];
      crystal.age += dt;
      crystal.spin += dt * 3;
      if (ship.alive) {
        const dx = ship.x - crystal.x;
        const dy = ship.y - crystal.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 110 * 110) {
          const d = Math.sqrt(d2) || 1;
          crystal.vx += (dx / d) * 420 * dt;
          crystal.vy += (dy / d) * 420 * dt;
        }
        const reach = SHIP.radius + CRYSTAL.radius + 6;
        if (d2 < reach * reach) {
          events |= collectCrystal(i);
          continue;
        }
      }
      crystal.x += crystal.vx * dt;
      crystal.y += crystal.vy * dt;
      if (crystal.x < -30) state.crystals.splice(i, 1);
    }

    // --- the ship meets a rock ---
    if (ship.alive && ship.invuln <= 0 && !attract) {
      for (let j = state.rocks.length - 1; j >= 0; j -= 1) {
        const rock = state.rocks[j];
        const dx = rock.x - ship.x;
        const dy = rock.y - ship.y;
        const reach = rock.r + SHIP.radius - 4;
        if (dx * dx + dy * dy < reach * reach) {
          events |= damageShip(j);
          break;
        }
      }
    }

    // --- particles and popups age ---
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.98;
      p.vy *= 0.98;
      p.life -= dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.popups.length - 1; i >= 0; i -= 1) {
      const p = state.popups[i];
      p.y -= 34 * dt;
      p.life -= dt;
      if (p.life <= 0) state.popups.splice(i, 1);
    }

    // Starfield scrolls left, slowly, and twinkles.
    for (const star of state.stars) {
      star.x -= star.speed * dt;
      if (star.x < 0) {
        star.x = FIELD.width;
        star.y = random.next() * FIELD.height;
      }
      star.twinkle += dt * 2;
    }

    return events;
  }

  reset();
  return { state, reset, step, startWave, destroyRock, collectCrystal, damageShip };
}
