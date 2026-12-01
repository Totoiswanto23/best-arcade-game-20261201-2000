// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the belt's pattern. ?shot=start|play|action|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot. window.__salvage exposes the world for playtests.

import { BEST_KEY, LIVES, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { createWorld, EVENT_CRYSTAL, EVENT_DARING, EVENT_HIT, EVENT_OVER, EVENT_SHIELD_HIT, EVENT_SHIELD_UP, EVENT_WAVE_CLEAR } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;
/** How close the mouse must steer the ship before it stops thrusting. */
const MOUSE_DEAD_ZONE = 14;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

let currentScreen = SCREEN_TITLE;

/** The handle playtests and screenshots read the live game through. */
window.__salvage = { world, get screen() { return currentScreen; }, audio };

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, scene.screen === SCREEN_OVER);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let isNewBest = false;
  let accumulator = 0;
  let last = performance.now();

  function setScreen(next) {
    screen = next;
    currentScreen = next;
  }

  // Screen readers (and anyone watching the page's text) hear the screen changes and hits.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    isNewBest = false;
    accumulator = 0;
    setScreen(SCREEN_PLAY);
    audio.unlock();
    audio.startHum();
    audio.waveStart();
    announce(`Playing. ${LIVES} lives. Wave 1.`);
  }

  function endGame() {
    setScreen(SCREEN_OVER);
    if (world.state.score > best) {
      best = world.state.score;
      isNewBest = true;
      saveBest(best);
    }
    audio.gameOver();
    announce(`Game over. Final score ${world.state.score}. Best ${best}. Press R to fly again.`);
  }

  /**
   * Mouse steering and aim: thrust toward the cursor; keys override the mouse when
   * pressed. Once the mouse has moved, the nose points at the cursor, so the player
   * flies with keys and shoots with the mouse — or steers with the mouse alone.
   */
  function control() {
    const keys = input.keyDirection();
    const mouse = input.mouse();
    const ship = world.state.ship;
    const aim = mouse.moved ? Math.atan2(mouse.y - ship.y, mouse.x - ship.x) : undefined;
    if (keys.x !== 0 || keys.y !== 0) return { ax: keys.x, ay: keys.y, fire: input.firing(), aim };
    if (!mouse.moved) return { ax: 0, ay: 0, fire: input.firing(), aim: undefined };
    const dx = mouse.x - ship.x;
    const dy = mouse.y - ship.y;
    const dist = Math.hypot(dx, dy);
    if (dist < MOUSE_DEAD_ZONE) return { ax: 0, ay: 0, fire: input.firing(), aim };
    return { ax: dx / dist, ay: dy / dist, fire: input.firing(), aim };
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_OVER || screen === SCREEN_PLAY)) {
      startGame();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      audio.unlock();
      audio.click();
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      setScreen(SCREEN_PAUSED);
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      setScreen(SCREEN_PLAY);
      announce('Playing.');
    }
  }

  function playSounds(events) {
    if (events & EVENT_CRYSTAL) audio.crystal(world.state.multiplier);
    if (events & EVENT_DARING) audio.daring();
    if (events & EVENT_SHIELD_UP) audio.shieldUp();
    if (events & EVENT_SHIELD_HIT) audio.shieldBreak();
    if (events & EVENT_WAVE_CLEAR) audio.waveClear();
    if (events & EVENT_HIT) audio.shipHit();
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { ax: Math.cos(world.state.elapsed * 0.5) * 0.5, ay: Math.sin(world.state.elapsed * 0.7) * 0.5, fire: false }, true);
      return;
    }
    const bulletsBefore = world.state.bullets.length;
    const events = world.step(STEP, control(), false);
    if (world.state.bullets.length > bulletsBefore) audio.laser();
    playSounds(events);
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_HIT) {
      announce(world.state.lives === 1 ? 'Hit. 1 life left.' : `Hit. ${world.state.lives} lives left.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, isNewBest);
  }

  // Leaving the tab pauses a running game rather than letting rocks fly unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      setScreen(SCREEN_PAUSED);
      announce('Paused.');
    }
  });

  announce('Starlight Salvage. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
