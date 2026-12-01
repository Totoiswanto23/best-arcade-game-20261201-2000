// Every pixel of Starlight Salvage: the neon belt, the skiff, the rocks, the crystals and
// every screen. The canvas is the fixed 1280x480 field, scaled by CSS to fit the window;
// nothing here loads an image or a font from anywhere.

import { FIELD, PALETTE, FONT, ROCK, CRYSTAL, SHIP, LIVES } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;

  function text(str, x, y, size, color, align = 'center', weight = 'bold') {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }

  /** The deep-space backdrop: vertical gradient, soft nebulae, scrolling twinkling stars. */
  function drawBackground(state) {
    const grad = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, PALETTE.space);
    grad.addColorStop(1, PALETTE.spaceEdge);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const nebula of state.nebulae) {
      const tint = nebula.tint === 'A' ? PALETTE.nebulaA : nebula.tint === 'B' ? PALETTE.nebulaB : PALETTE.nebulaC;
      const glow = ctx.createRadialGradient(nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.r);
      glow.addColorStop(0, tint);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(nebula.x - nebula.r, nebula.y - nebula.r, nebula.r * 2, nebula.r * 2);
    }
    for (const star of state.stars) {
      const alpha = 0.45 + 0.55 * Math.abs(Math.sin(star.twinkle));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = PALETTE.star;
      ctx.fillRect(star.x, star.y, star.size, star.size);
    }
    ctx.globalAlpha = 1;
  }

  /** A jagged rock: dark violet fill, bright neon rim, a few crater dots, flash white on hit. */
  function drawRocks(state) {
    for (const rock of state.rocks) {
      ctx.save();
      ctx.translate(rock.x, rock.y);
      ctx.rotate(rock.rot);
      ctx.beginPath();
      for (let i = 0; i < rock.verts.length; i += 1) {
        const angle = (i / rock.verts.length) * Math.PI * 2;
        const r = rock.r * rock.verts[i];
        if (i === 0) ctx.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
        else ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
      }
      ctx.closePath();
      ctx.fillStyle = rock.flash > 0 ? '#e8e2ff' : PALETTE.rockDark;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = rock.flash > 0 ? '#ffffff' : PALETTE.rockEdge;
      ctx.stroke();
      ctx.fillStyle = 'rgba(201, 184, 255, 0.35)';
      ctx.beginPath();
      ctx.arc(-rock.r * 0.25, -rock.r * 0.15, rock.r * 0.18, 0, Math.PI * 2);
      ctx.arc(rock.r * 0.3, rock.r * 0.28, rock.r * 0.13, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // A red ring warns when a big rock is about to leave the field on the left.
      if (rock.x < 60) {
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = PALETTE.danger;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(rock.x, rock.y, rock.r + 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  }

  /** Star crystals (gold diamonds) and shield cells (green hexagons), spinning and glowing. */
  function drawCrystals(state) {
    for (const crystal of state.crystals) {
      const pulse = 1 + 0.15 * Math.sin(crystal.spin * 2);
      const isShield = crystal.kind === 'shield';
      const color = isShield ? PALETTE.shield : PALETTE.crystal;
      const edge = isShield ? '#d2ffe6' : PALETTE.crystalEdge;
      const glow = ctx.createRadialGradient(crystal.x, crystal.y, 0, crystal.x, crystal.y, CRYSTAL.radius * 2.4);
      glow.addColorStop(0, isShield ? 'rgba(77, 255, 157, 0.5)' : 'rgba(255, 217, 74, 0.5)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(crystal.x - 30, crystal.y - 30, 60, 60);
      ctx.save();
      ctx.translate(crystal.x, crystal.y);
      ctx.rotate(crystal.spin);
      ctx.scale(pulse, pulse);
      ctx.beginPath();
      if (isShield) {
        for (let i = 0; i < 6; i += 1) {
          const angle = (i / 6) * Math.PI * 2;
          if (i === 0) ctx.moveTo(Math.cos(angle) * CRYSTAL.radius, Math.sin(angle) * CRYSTAL.radius);
          else ctx.lineTo(Math.cos(angle) * CRYSTAL.radius, Math.sin(angle) * CRYSTAL.radius);
        }
      } else {
        ctx.moveTo(0, -CRYSTAL.radius);
        ctx.lineTo(CRYSTAL.radius * 0.7, 0);
        ctx.lineTo(0, CRYSTAL.radius);
        ctx.lineTo(-CRYSTAL.radius * 0.7, 0);
      }
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = edge;
      ctx.stroke();
      ctx.restore();
      if (isShield) {
        text('S', crystal.x, crystal.y + 0.5, 11, '#062b16');
      }
    }
  }

  /** Bolts: short glowing streaks along their flight. */
  function drawBullets(state) {
    ctx.lineCap = 'round';
    for (const bullet of state.bullets) {
      ctx.strokeStyle = PALETTE.bullet;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(bullet.x - bullet.vx * 0.016, bullet.y - bullet.vy * 0.016);
      ctx.lineTo(bullet.x, bullet.y);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(bullet.x, bullet.y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Sparks and thruster flames, fading as they age. */
  function drawParticles(state) {
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** The salvage skiff: a cyan dart with a white core, engine flame, shield ring when up. */
  function drawShip(state) {
    const ship = state.ship;
    if (!ship.alive) return;
    // Blink while invulnerable so a fresh ship reads as untouchable.
    if (ship.invuln > 0 && Math.floor(ship.invuln * 12) % 2 === 0) return;
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.angle);
    const flame = 10 + Math.random() * 8;
    ctx.beginPath();
    ctx.moveTo(-SHIP.radius, 6);
    ctx.lineTo(-SHIP.radius - flame, 0);
    ctx.lineTo(-SHIP.radius, -6);
    ctx.closePath();
    ctx.fillStyle = '#ff9d2e';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(SHIP.radius + 8, 0);
    ctx.lineTo(-SHIP.radius, 11);
    ctx.lineTo(-SHIP.radius * 0.55, 0);
    ctx.lineTo(-SHIP.radius, -11);
    ctx.closePath();
    ctx.fillStyle = PALETTE.ship;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = PALETTE.shipCore;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(SHIP.radius - 2, 0);
    ctx.lineTo(-SHIP.radius * 0.4, 5);
    ctx.lineTo(-SHIP.radius * 0.4, -5);
    ctx.closePath();
    ctx.fillStyle = PALETTE.shipCore;
    ctx.fill();
    ctx.restore();
    if (ship.shield) {
      ctx.strokeStyle = PALETTE.shield;
      ctx.globalAlpha = 0.75 + 0.25 * Math.sin(state.elapsed * 6);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(ship.x, ship.y, SHIP.radius + 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  /** Floating score popups. */
  function drawPopups(state) {
    for (const p of state.popups) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      text(p.text, p.x, p.y, 16, p.color);
    }
    ctx.globalAlpha = 1;
  }

  /** A small ship icon, used for the lives counter. */
  function drawLifeIcon(x, y, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(size, 0);
    ctx.lineTo(-size, size * 0.75);
    ctx.lineTo(-size * 0.5, 0);
    ctx.lineTo(-size, -size * 0.75);
    ctx.closePath();
    ctx.fillStyle = PALETTE.ship;
    ctx.fill();
    ctx.restore();
  }

  /**
   * The HUD, always on one screen: SCORE big at the top centre, lives as ship icons
   * top-left, WAVE top-right, and the combo meter under the score.
   */
  function drawHud(state, screen) {
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, 0, FIELD.width, 64);
    ctx.fillStyle = 'rgba(94, 242, 255, 0.25)';
    ctx.fillRect(0, 64, FIELD.width, 2);
    // Lives, top-left.
    text('LIVES', 24, 22, 13, PALETTE.muted, 'left');
    for (let i = 0; i < LIVES; i += 1) {
      if (i < state.lives) drawLifeIcon(36 + i * 30, 46, 11);
      else {
        ctx.globalAlpha = 0.25;
        drawLifeIcon(36 + i * 30, 46, 11);
        ctx.globalAlpha = 1;
      }
    }
    if (state.ship.shield) {
      text('SHIELD', 130, 46, 13, PALETTE.shield, 'left');
    }
    // Score, big, top centre.
    text('SCORE', FIELD.width / 2, 18, 13, PALETTE.muted);
    text(String(state.score), FIELD.width / 2, 44, 30, PALETTE.text);
    // Combo meter under the score.
    if (state.multiplier > 1 || state.combo > 0) {
      const label = `COMBO x${state.multiplier}  ·  ${state.combo} in a row`;
      text(label, FIELD.width / 2, 74, 13, '#ffd94a');
      ctx.fillStyle = 'rgba(255, 217, 74, 0.25)';
      ctx.fillRect(FIELD.width / 2 - 60, 84, 120, 4);
      ctx.fillStyle = '#ffd94a';
      ctx.fillRect(FIELD.width / 2 - 60, 84, 120 * Math.max(0, state.comboTimer / CRYSTAL.comboWindow), 4);
    }
    // Wave, top-right.
    text('WAVE', FIELD.width - 24, 22, 13, PALETTE.muted, 'right');
    text(String(state.wave), FIELD.width - 24, 44, 30, PALETTE.text, 'right');
  }

  /** Centre-screen wave announcement, fading with its timer. */
  function drawBanner(state) {
    if (state.banner.timer <= 0) return;
    const alpha = Math.min(1, state.banner.timer);
    ctx.globalAlpha = alpha;
    text(state.banner.text, FIELD.width / 2, FIELD.height / 2 - 40, 44, PALETTE.text);
    if (state.banner.sub) text(state.banner.sub, FIELD.width / 2, FIELD.height / 2 + 2, 16, PALETTE.muted);
    ctx.globalAlpha = 1;
  }

  /** A dark veil behind overlay screens, so the text reads over the field. */
  function veil(alpha) {
    ctx.fillStyle = `rgba(4, 7, 20, ${alpha})`;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  function drawTitle(state, best) {
    veil(0.55);
    text('STARLIGHT', FIELD.width / 2, 108, 64, PALETTE.ship);
    text('SALVAGE', FIELD.width / 2, 168, 64, '#ffd94a');
    text('a salvage run through the neon belt', FIELD.width / 2, 214, 18, PALETTE.muted);
    text('Blast rocks apart · grab the star crystals they drop', FIELD.width / 2, 258, 17, PALETTE.text);
    text('Chain crystals fast to raise your combo — snatch one close to a rock for a DARING bonus', FIELD.width / 2, 284, 17, PALETTE.text);
    text('WASD / arrows to fly · mouse steers and aims · SPACE or CLICK to fire · P pause · M mute', FIELD.width / 2, 330, 15, PALETTE.muted);
    text('3 lives · shield cells save one hit · clear each wave to face a faster one', FIELD.width / 2, 354, 15, PALETTE.muted);
    const blink = Math.floor(state.elapsed * 2) % 2 === 0;
    if (blink) text('— PRESS SPACE OR CLICK TO LAUNCH —', FIELD.width / 2, 404, 20, '#ffffff');
    if (best > 0) text(`BEST  ${best}`, FIELD.width / 2, 440, 15, '#ffd94a');
  }

  function drawPaused() {
    veil(0.6);
    text('PAUSED', FIELD.width / 2, FIELD.height / 2 - 16, 48, PALETTE.text);
    text('press P or SPACE to keep flying', FIELD.width / 2, FIELD.height / 2 + 30, 17, PALETTE.muted);
  }

  function drawGameOver(state, best, isNewBest) {
    veil(0.72);
    text('GAME OVER', FIELD.width / 2, 108, 56, PALETTE.danger);
    text('the belt claims another skiff', FIELD.width / 2, 152, 17, PALETTE.muted);
    text('FINAL SCORE', FIELD.width / 2, 206, 15, PALETTE.muted);
    text(String(state.score), FIELD.width / 2, 248, 48, '#ffd94a');
    text(`BEST  ${best}`, FIELD.width / 2, 296, 18, PALETTE.text);
    if (isNewBest) text('★ NEW BEST! ★', FIELD.width / 2, 326, 18, '#4dff9d');
    text(`WAVE ${state.wave}  ·  ${state.rocksDestroyed} rocks broken  ·  ${state.crystalsCollected} crystals salvaged  ·  ${state.daringCount} daring grabs`, FIELD.width / 2, 362, 15, PALETTE.muted);
    const blink = Math.floor(state.elapsed * 2) % 2 === 0;
    if (blink) text('— PRESS R TO FLY AGAIN —', FIELD.width / 2, 412, 20, '#ffffff');
  }

  /** Paint one frame: the field, then the HUD, then the screen on top. */
  function draw(state, screen, best, isNewBest) {
    drawBackground(state);
    drawCrystals(state);
    drawRocks(state);
    drawBullets(state);
    drawShip(state);
    drawParticles(state);
    drawPopups(state);
    drawHud(state, screen);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawBanner(state);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawGameOver(state, best, isNewBest);
  }

  return { draw };
}
