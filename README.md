# best-racing-game-20261202-2000

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/akhmadfitriyanramadhan23-wq/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/akhmadfitriyanramadhan23-wq/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Ember Coast Grand Prix — a complete top-down 2D circuit racer that runs offline in a desktop browser. Five named coastal circuits, five named rivals, three cars with different handling, nitro, drifting, tyre wear with a pit lane, slipstreaming and a credit economy with a tuning garage.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 and race. Keyboard: Up/W throttle, Down/S brake and reverse, Left/Right steer, Space drift, Shift nitro, P pause. Mouse: click the menus, the garage and the track and car cards.

## The game

- **Five circuits, one championship.** Saltwind Loop (beginner oval), Ember Ridge Climb (hairpins), Neon Harbor Sprint (night street circuit), Cinderwood Forest Run (narrow S-curves) and the Grand Ember Coast finale. Finish top 3 to unlock the next one.
- **Five named rivals.** Mara Voss (Crimson Comet), Juno Park (Ghostline), Bram Kade (Ironhaul), Sable Reyes (Nightfox) and Tomas Ibarra (El Rayo) — each with its own silhouette, colour, skill, aggression and racing line, and each with something to say when it passes you.
- **Three cars that play differently.** Dunefox (balanced), Cinder GT (fastest, wild at the limit) and Tide Runner (grips like a barnacle, slower on the straights).
- **Five systems that interact.** Nitro boost (refilled by drifting and by cans on the track), drifting (builds nitro, wears tyres), tyre wear (grip fades; the pit lane swaps fresh rubber for time), slipstreaming (tuck in behind a rival for +8% top speed) and a credit economy (race payouts, fastest-lap and clean-race bonuses, garage upgrades for engine, tyres and nitro with a running gross/spent/net).
- **A dense HUD that stays off the road.** Live standings, lap counter, big speed readout, nitro and tyre meters, track minimap, credits, objective and rival barks — plus a 3-2-1-GO start with lights, lap times, a results screen with the full payout breakdown, and synthesised engine, skid and countdown sounds (WebAudio, no files).

## Build

Vanilla JavaScript + canvas, no libraries and no network requests. Seeded RNG and a fixed 1/60 s timestep, so the same seed always runs the same race. The source is split by job: `game/src/config.js` (tracks, cars, rivals, prices), `track.js` (circuit geometry), `physics.js` (driving, drift, tyres, pit, slipstream), `ai.js` (rival drivers and the autopilot), `world.js` (race state, standings, credits, garage), `audio.js` (synth), `render.js` (all drawing and screens), `input.js` (keyboard and mouse), `shots.js` (deterministic screenshot staging) and `main.js` (boot and loop).

---

<sub>Entered on [make.fun](https://make.fun/?ref=yd8r37m9&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
