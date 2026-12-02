// Screenshot scenes behind ?shot=cover|grid|garage|podium. Each one plays the real rules
// forward from a fresh world for a fixed number of steps (or until a chosen moment), steered
// by the autopilot, so the frame is what a real race looks like and the same seed always
// gives the same frame. The cover stops mid-lap-2 in the middle of a drift or a slipstream,
// so the action reads in a thumbnail.
import { LAPS, PLAYER_CARS, STEP, TRACKS } from './config.js';

/** Step the world while the countdown runs, then into the race. */
function stepCountdown(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) world.step(STEP, null, true);
}

/** Step a race with the autopilot until `stop` says so, or `maxSeconds` elapse. */
function stepRace(world, stop, maxSeconds) {
  const maxSteps = Math.round(maxSeconds / STEP);
  for (let i = 0; i < maxSteps; i += 1) {
    world.step(STEP, null, true);
    if (stop(world.state)) return true;
  }
  return false;
}

/** Pick a track and a car, then line the field up on the grid. */
function setupRace(world, trackIndex, carIndex) {
  world.state.trackIndex = trackIndex;
  world.state.carIndex = carIndex;
  world.startCountdown();
}

/**
 * Set `world` to the named scene and return the screen to draw. Unknown names stage the
 * cover. The world is reset by setupRace/startCountdown, so every scene starts clean.
 */
export function stageShot(name, world) {
  const state = world.state;
  if (name === 'grid') {
    setupRace(world, 0, 0);
    stepCountdown(world, 0.4); // all three lights on, cars on the grid
    return state.screen;
  }
  if (name === 'garage') {
    state.credits = 1250;
    state.upgrades = { engine: 1, tires: 0, nitro: 1 };
    state.sessionGross = 700;
    state.sessionSpent = 350;
    state.trackIndex = 1;
    world.toGarage();
    return state.screen;
  }
  if (name === 'podium') {
    setupRace(world, 0, 0);
    stepCountdown(world, 3.2);
    stepRace(world, (s) => s.screen === 'results', 240);
    return state.screen;
  }
  // cover: the championship circuit, the balanced Dunefox (so the pack stays together),
  // early lap 2 while the field is still bunched, at speed, mid-drift or slipstream.
  setupRace(world, 4, 0);
  stepCountdown(world, 3.2);
  stepRace(world, (s) => {
    const player = s.cars[0];
    if (s.raceTime < 8) return false;
    if (player.speed > 240 && (player.drifting || player.slipstream || player.nitroOn)) return true;
    return s.raceTime > 16; // still early in the race: take the frame anyway
  }, 150);
  // A few more steps so the smoke has somewhere to be.
  for (let i = 0; i < 30; i += 1) world.step(STEP, null, true);
  return state.screen;
}

export { LAPS, PLAYER_CARS, TRACKS };
