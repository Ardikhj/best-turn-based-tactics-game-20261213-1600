# Lanterns of the Saltmarsh

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Ardikhj/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Ardikhj/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

A turn-based tactics battle on a tidal marsh, built for the
[make.fun "best turn-based tactics game" bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).

Lead five lantern-keepers — a Banneret who rallies, a Harpooner who drags
enemies closer, a Tidecaller who mends, a Sparkwright whose cinders splash,
and a Marsh Scout who flanks — against the seven-strong Mire Host. Break the
host, or hold the Lantern Beacon at the end of two of your turns, before the
tide drowns the marsh on turn 14.

## How it plays

- **Grid + terrain that matters:** a tide channel splits the marsh and cannot
  be crossed; reedbeds give cover (-25% to be hit), lantern stone is high
  ground (+1 damage, +10% hit), sucking mud costs 2 move.
- **Ranges you can read:** selecting a keeper paints blue move tiles and red
  attack tiles; hovering an enemy shows the exact damage, hit chance, every
  modifier by name, and the counterattack you would eat.
- **Enemy AI turns:** husks, venom spitters, a silt brute and a tide wraith
  pick tiles and targets by expected damage, kills, cover and contesting the
  beacon — then act one by one in the open.
- **Feedback:** floating damage, crits, misses that name the cover that saved
  the target, poison ticks, a battle log, turn-order strip, synthesized sound.
- **Keyboard and mouse:** click to select/move/attack, or arrows/WASD + Enter,
  Tab for the next keeper, E to end turn, Space to wait, R to restart, M mute.

## Run it

Serve `game/` with any static server and open `index.html` in desktop Chrome —
no build step, no network requests, no libraries. Or `node serve.ts` and open
http://localhost:8080.

`main.ts` (Node 22) is the make.fun hand-in: it copies `game/` and
`screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes
`dossier.json` via `vendor/makefun-game.ts`.

## Layout

- `game/index.html` + `game/src/` — the game: `config.js` (terrain, classes,
  map), `state.js`, `rules.js` (reach, previews, combat), `ai.js`,
  `render.js` (canvas art), `audio.js` (synthesized sound), `main.js`
  (input and turn flow).
- `screenshots/` — four real renders of the game.
- `main.ts`, `vendor/makefun-game.ts` — the hand-in program and kit library.

MIT licensed. All names, art, sounds and numbers are original to this game.

![The battle at the beacon crossing](screenshots/1-cover.jpg)
