// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between six screens: title (track + car pick), garage, countdown,
// race, results and pause.
//
// ?seed=N fixes the random stream. ?shot=cover|grid|garage|podium (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady for
// a screenshot. Any error is written to document.title and #errors so a screenshot run
// can prove the game ran clean.
import { STEP, TRACKS } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FINISH, EVENT_LAP } from './world.js';
import { EVENT_PICKUP, EVENT_SCRAPE } from './physics.js';
import { ACTION_BACK, ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const errors = document.getElementById('errors');

window.addEventListener('error', (event) => {
  const message = `ERROR: ${event.message}`;
  document.title = message;
  if (errors) errors.textContent = message;
});
window.addEventListener('unhandledrejection', (event) => {
  const message = `ERROR: ${event.reason}`;
  document.title = message;
  if (errors) errors.textContent = message;
});

const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function runShot(name) {
  stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let paused = false;
  let lastLight = -1;
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  /** Route one clicked button to the world. */
  function handleButton(id) {
    const state = world.state;
    audio.unlock();
    if (id.startsWith('track-')) {
      const index = Number.parseInt(id.slice(6), 10);
      if (state.unlocked[index]) {
        state.trackIndex = index;
        world.buildCars();
        announce(`${TRACKS[index].name} selected.`);
      } else {
        world.showMessage('Locked — finish top 3 to unlock it!', 1.6);
      }
    } else if (id.startsWith('car-')) {
      state.carIndex = Number.parseInt(id.slice(4), 10);
      world.buildCars();
    } else if (id === 'race' || id === 'again') {
      world.startCountdown();
      announce('Lights out soon. Hold Up to launch.');
    } else if (id === 'garage') {
      world.toGarage();
    } else if (id === 'to-title') {
      world.toTitle();
    } else if (id.startsWith('buy-')) {
      const kind = id.slice(4);
      if (world.buyUpgrade(kind)) announce('Upgrade bought.');
      else world.showMessage('Cannot buy that yet — check your credits!', 1.6);
    } else if (id === 'next-track') {
      if (state.trackIndex + 1 < TRACKS.length && state.unlocked[state.trackIndex + 1]) {
        state.trackIndex += 1;
        world.startCountdown();
      } else {
        world.toTitle();
      }
    }
  }

  function handleClicks() {
    const clicks = input.takeClicks();
    if (clicks.length > 0) {
      // A pointerdown also raises ACTION_CONFIRM: swallow it, or every click on a
      // track/car card would start the race as well.
      input.takeActions();
    }
    for (const click of clicks) {
      audio.unlock();
      if (paused) {
        paused = false;
        announce('Resumed.');
        continue;
      }
      const hit = renderer.buttonsFor(world.state).find(
        (b) => click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h,
      );
      if (hit) handleButton(hit.id);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    const state = world.state;
    if (actions & ACTION_PAUSE) {
      if (state.screen === 'race' || state.screen === 'countdown') {
        paused = !paused;
        announce(paused ? 'Paused.' : 'Resumed.');
      }
    }
    if (actions & ACTION_BACK) {
      if (state.screen === 'garage' || state.screen === 'results') world.toTitle();
      else if (state.screen === 'race' || state.screen === 'countdown') paused = true;
    }
    if (actions & ACTION_CONFIRM) {
      if (state.screen === 'title' || state.screen === 'select') world.startCountdown();
      else if (state.screen === 'results') world.startCountdown();
    }
  }

  function step() {
    const state = world.state;
    if (paused) return;
    const events = world.step(STEP, input.drive(), false);
    const player = state.cars[0];
    if (state.screen === 'countdown' && state.countdownLight !== lastLight) {
      lastLight = state.countdownLight;
      if (lastLight > 0) audio.countdown(false);
    }
    if (state.screen === 'race' && state.goFlash > 1.18) audio.countdown(true);
    if (events & EVENT_LAP) audio.chime();
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_SCRAPE) audio.scrape();
    if (events & EVENT_FINISH) audio.finish();
    audio.update(player.speed, player.spec.topSpeed, player.drifting, state.screen === 'race');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleClicks();
    handleActions();
    const state = world.state;
    if (!paused && (state.screen === 'countdown' || state.screen === 'race')) {
      while (accumulator >= STEP && (state.screen === 'countdown' || state.screen === 'race')) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      world.step(STEP, input.drive(), false);
    }
    renderer.draw(state, paused);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && world.state.screen === 'race') {
      paused = true;
      announce('Paused.');
    }
  });

  announce('Ember Coast Grand Prix. Pick a track and a car, then race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
