# Lantern Duel — Ember & Tide

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/yangcundong/makefun-lantern-duel/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/yangcundong/makefun-lantern-duel/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

An original three-lane card battler. You are the Lantern Keeper defending
the festival bridge; Madame Tide, Serpent of the Ninth Wave, has come to
drown the celebration. Both heroes start at 30 health with a 35-card deck
drawn from a 19-card pool across three invented factions — Ember (fast and
fiery), Tide (sturdy and healing) and Thorn (tricky and growing) — plus
charms like Festival Firework and Moon Tea.

Energy grows by one each turn up to eight. Play creatures into three lanes,
attack with gold-ringed ready creatures, respect Guard, pop Wards, ride
Rush, Drain and Grow, and bring Madame Tide to zero before your lanterns
go out. The AI plays its own hand, trades favourably, and goes for lethal
when it can.

Everything is drawn with canvas paths at runtime — card art, heroes,
lanterns, particles — and every sound is a synthesised WebAudio pluck or
chime. No image or audio assets, no network requests.

## Controls

- Click a hand card, then a glowing lane or a red-ringed target
- Click one of your ready creatures, then an enemy creature or hero
- Keys `1`–`7` pick a hand card, `E` ends the turn, `Esc` cancels, `M` mutes
- `Enter` starts and restarts

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or serve the `game/` folder with any static file server and open
`game/index.html`. No build step.

## Layout

- `game/index.html` — page shell
- `game/src/main.js` — game state, AI, rendering, input, effects
- `game/src/cards.js` — the 19-card pool, factions and deck recipe
- `game/src/audio.js` — synthesised sound effects (no audio files)
- `main.ts` — hands the game and screenshots in for judging
- `screenshots/` — title, mid-game table and victory renders
