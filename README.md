# Emberfall — Duel of the Ashen Court

[![make.fun bounty](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
![rank](https://make.fun/badge/best-card-game-20261218-0000/kexie693/emberfall/rank.svg)
![reward](https://make.fun/badge/best-card-game-20261218-0000/kexie693/emberfall/reward.svg)

Entered in the [make.fun best card game bounty](https://make.fun/bounty/best-card-game-20261218-0000).

An original browser card game. You hold the last ember; the Ashen Warden wants it
cold. Spend growing energy on creatures and spells, trade minions through his
Guards, and burn his 30 health to cinders before he does the same to you.

## Play

Open `game/index.html` in a desktop browser — no build step, no network, no
dependencies. Or serve the folder with any static file server.

- Click a glowing hand card to play it; targeted spells ask for a red-ringed target.
- Click a ready minion, then a target, to attack. **Guard** minions must be
  attacked first; **Rush** minions can attack the turn they land.
- **Ember Strike** hero power: 2 energy, 1 damage to any target, once per turn.
- Keys: `1`–`8` pick a hand card, `H` hero power, `E` end turn, `Esc` cancel.

## Layout

- `game/index.html` — title, battle and end screens.
- `game/src/cards.js` — the card pool and deck recipe (pure data).
- `game/src/state.js` — the rules engine: turns, energy, combat, fatigue, winning.
- `game/src/ai.js` — the Ashen Warden's readable, counterable brain.
- `game/src/render.js` — painting the table, heroes, boards and hands.
- `game/src/effects.js` — synthesized sound, ember particles, floating numbers.
- `game/src/main.js` — input wiring and the animated Warden turn.
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to the output
  directory and writes `dossier.json`.
- `screenshots/` — the title screen, a mid-duel board, victory and defeat.

## License

MIT — see `LICENSE`.
