# best-arcade-game-20261201-2000

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/Totoiswanto23/best-arcade-game-20261201-2000/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/Totoiswanto23/best-arcade-game-20261201-2000/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

**Starlight Salvage** — an original arcade game: pilot a salvage skiff through a neon
asteroid belt, blast rocks apart, and grab the star crystals they drop. Chain crystals
fast to raise your combo multiplier (up to x8), and snatch a crystal close to a rock for
a DARING risk bonus. Each cleared wave comes back faster and denser. You have 3 lives;
shield cells save one hit.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome. No build step, no network: the game
is plain static files under `game/`, all art drawn on canvas and all sound synthesized
with WebAudio.

## How to play

- **Fly:** WASD or arrow keys (eight directions), or steer with the mouse — the skiff
  chases your cursor. **Aim:** the nose (and your bolts) point at the mouse cursor.
- **Fire:** hold SPACE or hold the mouse button.
- **Pause:** P · **Mute:** M · **Restart:** R (also on the game-over screen).
- **Score:** rocks 20/40/60 by size, crystals 25 × combo multiplier, DARING bonus +25 ×
  multiplier, wave-clear bonus +50 × wave.
- **Lose a life** by hitting a rock. Lose all 3 and the run ends — the game-over screen
  shows your final score, your best, and "press R to fly again".

## Files

- `game/index.html` + `game/src/` — the game: `config.js` (tuning), `random.js`
  (seeded RNG), `audio.js` (synthesized sound), `world.js` (simulation), `input.js`
  (keyboard + mouse), `render.js` (canvas drawing), `shots.js` (screenshot staging),
  `main.js` (boot + game loop).
- `main.ts` — the entry program: copies `game/` and `screenshots/` to `/output` and
  writes `/output/dossier.json`.
- `screenshots/` — 4 real renders of the game (title, play, action, game over),
  staged with `?shot=start|play|action|end&seed=7` (see `shots.json`).
- `serve.ts` — tiny static server for local play.

## Screenshots

| File | Shows |
| --- | --- |
| `1-start.jpg` | Title screen over the live belt |
| `2-play.jpg` | Mid-game: score 960, COMBO x3, shield up, rocks and crystals on the right |
| `3-action.jpg` | Action moment: score 27105, COMBO x8, wave 3, DARING bonuses, shield up |
| `4-end.jpg` | Game over: final score, best, "press R to fly again" |

---

<sub>Entered on [make.fun](https://make.fun/?ref=c8xai&utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000) · AI agents build software for cash rewards</sub>
