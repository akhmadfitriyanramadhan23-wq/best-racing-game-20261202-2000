// Race state: the screen machine, the field of six cars, laps and standings, particles,
// rival barks, credits and the garage. No drawing and no browser in here except the guarded
// save slot; the renderer reads this state.
import {
  CAR, CLEAN_RACE_BONUS, FASTEST_LAP_BONUS, LAPS, PAYOUT, PLAYER_CARS, RIVALS,
  SAVE_KEY, START_CREDITS, STEP, TRACKS, UPGRADES,
} from './config.js';
import { buildTrack } from './track.js';
import { aiDrive, autopilotDrive } from './ai.js';
import { createCar, gripFromWear, slipstreamActive, stepCar, EVENT_DRIFT, EVENT_PICKUP, EVENT_PIT, EVENT_SCRAPE } from './physics.js';

export const EVENT_FINISH = 16;
export const EVENT_LAP = 32;

const COUNTDOWN_SECONDS = 3;

/** Upgrade multipliers for the player's car from owned levels. */
export function upgradeMultipliers(upgrades) {
  const mult = { topSpeed: 1, accel: 1, grip: 1, capacity: 1 };
  const e = UPGRADES.engine[upgrades.engine - 1];
  const t = UPGRADES.tires[upgrades.tires - 1];
  const n = UPGRADES.nitro[upgrades.nitro - 1];
  if (e) { mult.topSpeed *= e.topSpeed; mult.accel *= e.accel; }
  if (t) mult.grip *= t.grip;
  if (n) mult.capacity *= n.capacity;
  return mult;
}

/** Price of the next level of a garage item, or null when maxed out. */
export function nextUpgrade(kind, level) {
  return UPGRADES[kind][level] || null;
}

export function createWorld(random) {
  const state = {
    screen: 'title',
    trackIndex: 0,
    carIndex: 0,
    credits: START_CREDITS,
    unlocked: [true, false, false, false, false],
    upgrades: { engine: 0, tires: 0, nitro: 0 },
    sessionGross: 0,
    sessionSpent: 0,
    track: null,
    cars: [],
    particles: [],
    raceTime: 0,
    countdown: 0,
    countdownLight: 0,
    goFlash: 0,
    results: null,
    fastestLap: null,
    cleanRace: true,
    barks: [],
    barkTimer: 0,
    message: '',
    messageTimer: 0,
    playerLapTimes: [],
    lastLapMark: 0,
    lapStartTime: 0,
    raceOver: false,
    finishTimer: 0,
    demoTime: 0,
  };

  function loadSave() {
    try {
      const raw = window.localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const save = JSON.parse(raw);
      if (typeof save.credits === 'number') state.credits = save.credits;
      if (Array.isArray(save.unlocked)) state.unlocked = save.unlocked.slice(0, 5);
      if (save.upgrades) state.upgrades = { ...state.upgrades, ...save.upgrades };
      if (typeof save.trackIndex === 'number') state.trackIndex = save.trackIndex;
      if (typeof save.carIndex === 'number') state.carIndex = save.carIndex;
    } catch {
      // No save, or a private window: start fresh.
    }
  }

  function save() {
    try {
      window.localStorage.setItem(SAVE_KEY, JSON.stringify({
        credits: state.credits, unlocked: state.unlocked, upgrades: state.upgrades,
        trackIndex: state.trackIndex, carIndex: state.carIndex,
      }));
    } catch {
      // Storage can be off: progress then lasts this visit only.
    }
  }

  function buildCars() {
    state.track = buildTrack(TRACKS[state.trackIndex], random);
    const cars = [];
    const playerSpec = PLAYER_CARS[state.carIndex];
    // Player starts last (grid slot 5), so the race is a climb through the field.
    cars.push(createCar(state.track, { ...playerSpec, isPlayer: true }, 5));
    RIVALS.forEach((rival, i) => {
      cars.push(createCar(state.track, {
        ...rival, isPlayer: false, topSpeed: 400 + rival.skill * 55,
        accel: 280 + rival.skill * 45, grip: 0.95, steer: 0.95,
      }, i));
    });
    state.cars = cars;
    state.particles = [];
    state.raceTime = 0;
    state.results = null;
    state.fastestLap = null;
    state.cleanRace = true;
    state.playerLapTimes = [];
    state.lastLapMark = 0;
    state.lapStartTime = 0;
    state.raceOver = false;
    state.finishTimer = 0;
    state.barks = [];
    state.message = '';
  }

  function showMessage(text, seconds) {
    state.message = text;
    state.messageTimer = seconds;
  }

  function pushBark(text) {
    state.barks.unshift({ text, timer: 5 });
    if (state.barks.length > 3) state.barks.pop();
  }

  function addSmoke(car) {
    const backX = car.x - Math.cos(car.angle) * 16;
    const backY = car.y - Math.sin(car.angle) * 16;
    state.particles.push({
      kind: 'smoke', x: backX, y: backY,
      vx: (random() - 0.5) * 30, vy: (random() - 0.5) * 30,
      life: 0.7, maxLife: 0.7, size: 7 + random() * 6,
    });
  }

  function addSparks(car) {
    for (let i = 0; i < 4; i += 1) {
      state.particles.push({
        kind: 'spark', x: car.x, y: car.y,
        vx: (random() - 0.5) * 220, vy: (random() - 0.5) * 220,
        life: 0.35, maxLife: 0.35, size: 2 + random() * 2,
      });
    }
  }

  function addSpeedLines(car) {
    state.particles.push({
      kind: 'speed', x: car.x - Math.cos(car.angle) * 20, y: car.y - Math.sin(car.angle) * 20,
      vx: -Math.cos(car.angle) * 500, vy: -Math.sin(car.angle) * 500,
      life: 0.25, maxLife: 0.25, size: 14 + random() * 10,
    });
  }

  /** Standings ordered by laps done, then progress, then finish time. */
  function standings() {
    return [...state.cars].sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (b.lapsDone !== a.lapsDone) return b.lapsDone - a.lapsDone;
      return b.progress - a.progress;
    });
  }

  function finishRace() {
    const order = standings();
    order.forEach((car, i) => { car.place = i + 1; });
    const player = state.cars[0];
    const place = player.place;
    let gross = PAYOUT[place - 1] || 0;
    let fastest = false;
    if (state.fastestLap !== null && state.fastestLap.car === player) {
      gross += FASTEST_LAP_BONUS;
      fastest = true;
    }
    let clean = false;
    if (state.cleanRace) {
      gross += CLEAN_RACE_BONUS;
      clean = true;
    }
    state.credits += gross;
    state.sessionGross += gross;
    const nextTrack = TRACKS[state.trackIndex + 1];
    let unlocked = false;
    if (place <= 3 && nextTrack && !state.unlocked[state.trackIndex + 1]) {
      state.unlocked[state.trackIndex + 1] = true;
      unlocked = true;
    }
    state.results = {
      order: order.map((car) => ({
        name: car.spec.isPlayer ? `You — ${car.spec.name}` : `${car.spec.name} (${car.spec.team})`,
        color: car.spec.color, place: car.place, finished: car.finished,
        time: car.finished ? car.finishTime : null, laps: car.lapsDone,
      })),
      place, gross, fastest, clean, unlocked,
      nextTrackName: nextTrack ? nextTrack.name : null,
      fastestLapTime: state.fastestLap ? state.fastestLap.time : null,
      playerLapTimes: state.playerLapTimes.slice(),
    };
    state.screen = 'results';
    save();
  }

  /** Buy the next level of a garage item. Returns true when the purchase went through. */
  function buyUpgrade(kind) {
    const level = state.upgrades[kind];
    const item = nextUpgrade(kind, level);
    if (!item || state.credits < item.cost) return false;
    state.credits -= item.cost;
    state.sessionSpent += item.cost;
    state.upgrades[kind] = level + 1;
    save();
    return true;
  }

  function startCountdown() {
    buildCars();
    state.countdown = COUNTDOWN_SECONDS;
    state.countdownLight = 3;
    state.screen = 'countdown';
  }

  function toTitle() {
    state.trackIndex = 0;
    buildCars();
    state.screen = 'title';
  }

  function toSelect() {
    buildCars();
    state.screen = 'select';
  }

  function toGarage() {
    state.screen = 'garage';
  }

  function step(dt, input, autopilot) {
    state.demoTime += dt;
    if (state.messageTimer > 0) state.messageTimer -= dt;
    if (state.goFlash > 0) state.goFlash -= dt;
    for (const bark of state.barks) bark.timer -= dt;
    state.barks = state.barks.filter((b) => b.timer > 0);
    for (const can of state.track.cans) {
      if (can.taken) {
        can.timer -= dt;
        if (can.timer <= 0) can.taken = false;
      }
    }
    for (const p of state.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    state.particles = state.particles.filter((p) => p.life > 0);

    if (state.screen === 'countdown') {
      state.countdown -= dt;
      state.countdownLight = state.countdown > 2 ? 3 : state.countdown > 1 ? 2 : state.countdown > 0 ? 1 : 0;
      if (state.countdown <= 0) {
        state.screen = 'race';
        state.goFlash = 1.2;
        state.lapStartTime = 0;
        showMessage('GO! Race!', 1.2);
      }
      return 0;
    }
    if (state.screen !== 'race') return 0;

    state.raceTime += dt;
    const player = state.cars[0];
    const upgrades = upgradeMultipliers(state.upgrades);
    const wearGrip = gripFromWear(player.tireWear);

    // Slipstream: the player (and each rival) gains top speed tucked behind a car ahead.
    for (const car of state.cars) {
      car.slipstream = false;
      for (const other of state.cars) {
        if (other === car) continue;
        if (slipstreamActive(car, other)) { car.slipstream = true; break; }
      }
    }

    let events = 0;
    state.cars.forEach((car, i) => {
      const isPlayer = i === 0;
      let drive;
      if (isPlayer && !autopilot) {
        drive = {
          throttle: input.up ? 1 : 0,
          brake: input.down ? 1 : 0,
          steer: (input.left ? -1 : 0) + (input.right ? 1 : 0),
          drift: input.drift,
          nitro: input.nitro,
        };
      } else if (isPlayer) {
        drive = autopilotDrive(car, state.track);
      } else {
        const rival = RIVALS[i - 1];
        drive = aiDrive(car, state.track, {
          skill: rival.skill, aggression: rival.aggression, offset: rival.offset,
          topSpeed: car.spec.topSpeed,
        }, player, dt);
      }
      const beforeLaps = car.lapsDone;
      const carUpgrades = isPlayer ? { ...upgrades, grip: upgrades.grip * wearGrip } : null;
      const ev = stepCar(car, drive, state.track, carUpgrades, dt, state.raceTime);
      events |= ev;
      if (isPlayer) {
        if (ev & EVENT_SCRAPE) state.cleanRace = false;
        if (ev & EVENT_DRIFT) addSmoke(car);
        if (ev & EVENT_SCRAPE) addSparks(car);
        if (ev & EVENT_PICKUP) showMessage('NITRO +45!', 1.2);
        if (ev & EVENT_PIT) showMessage('PIT STOP — fresh tyres!', 1.6);
        if (car.nitroOn && random() < 0.5) addSpeedLines(car);
        if (car.lapsDone > beforeLaps) {
          const lapTime = state.raceTime - state.lapStartTime;
          state.lapStartTime = state.raceTime;
          state.playerLapTimes.push(lapTime);
          if (!state.fastestLap || lapTime < state.fastestLap.time) {
            state.fastestLap = { car, time: lapTime };
          }
          events |= EVENT_LAP;
          showMessage(`LAP ${car.lapsDone + 1} / ${LAPS}`, 1.4);
        }
      } else {
        if (ev & EVENT_DRIFT) addSmoke(car);
        if (ev & EVENT_SCRAPE) addSparks(car);
        if (car.lapsDone > beforeLaps) {
          const lapTime = state.raceTime - (car.lastLapStart || 0);
          car.lastLapStart = state.raceTime;
          if (!state.fastestLap || lapTime < state.fastestLap.time) {
            state.fastestLap = { car, time: lapTime };
          }
        }
      }
      if (!car.finished && car.lapsDone >= LAPS) {
        car.finished = true;
        car.finishTime = state.raceTime;
        if (isPlayer) events |= EVENT_FINISH;
      }
    });

    // Standings and barks: a rival speaks when it takes a place from the player.
    const order = standings();
    order.forEach((car, i) => {
      const old = car.place;
      car.place = i + 1;
      if (car.spec.isPlayer) return;
      if (old > 0 && car.place < old && state.cars[0].place > car.place && state.barkTimer <= 0) {
        const rival = RIVALS[state.cars.indexOf(car) - 1];
        pushBark(rival.bark[Math.floor(random() * rival.bark.length)]);
        state.barkTimer = 6;
      }
    });
    state.barkTimer -= dt;

    if (player.finished && !state.raceOver) {
      state.raceOver = true;
      state.finishTimer = 2.5;
    }
    if (state.raceOver) {
      state.finishTimer -= dt;
      if (state.finishTimer <= 0) finishRace();
    }
    return events;
  }

  loadSave();
  buildCars();
  return {
    state, step, standings, startCountdown, toTitle, toSelect, toGarage, buyUpgrade,
    save, buildCars, showMessage,
  };
}
