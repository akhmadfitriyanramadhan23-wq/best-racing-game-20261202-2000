// Car physics: one arcade car with a velocity vector, so drifting is a real slide (low
// lateral grip, extra yaw, smoke and tyre wear) instead of a flag. Handles acceleration,
// braking, nitro, slipstream, off-track drag, wall scrapes, tyre wear and the pit lane.
import { CAR } from './config.js';
import { nearestIndex, progressOf } from './track.js';

export const EVENT_SCRAPE = 1;
export const EVENT_PICKUP = 2;
export const EVENT_PIT = 4;
export const EVENT_DRIFT = 8;

/** A fresh car on the grid, facing along the start tangent. */
export function createCar(track, spec, gridSlot) {
  const lateral = (gridSlot % 2 === 0 ? -1 : 1) * 13;
  const back = Math.floor(gridSlot / 2) * 42;
  const x = track.start[0] - track.tangents[0][0] * back + track.startNormal[0] * lateral;
  const y = track.start[1] - track.tangents[0][1] * back + track.startNormal[1] * lateral;
  // Start behind the line: initialise the nearest sample and the progress from the real
  // spot, or the first step trips every checkpoint at once and counts a phantom lap.
  const sample = nearestIndex(track.points, x, y, 0);
  const s = progressOf(track, sample);
  return {
    spec, x, y, angle: track.startAngle, vx: 0, vy: 0,
    speed: 0, steer: 0, throttle: 0, drifting: false, nitroOn: false,
    nitro: 100, tireWear: 0, lap: 1, progress: s > 0.9 ? s - 1 : s, lastProgress: s,
    checkpoints: [false, false, false], finished: false, finishTime: 0,
    place: gridSlot + 1, slipstream: false, inPit: false, pitted: false,
    offTrack: false, scraped: false, sample, smokeTimer: 0, sparkTimer: 0,
    gridSlot, lapsDone: 0,
  };
}

/** Effective top speed and acceleration for a car, after upgrades, nitro and slipstream. */
export function carLimits(car, upgrades) {
  const mult = upgrades || { topSpeed: 1, accel: 1, grip: 1, capacity: 1 };
  let top = car.spec.topSpeed * mult.topSpeed;
  if (car.nitroOn && car.nitro > 0) top *= CAR.nitroBoost;
  if (car.slipstream) top *= CAR.slipstreamBoost;
  return { top, accel: car.spec.accel * mult.accel, grip: car.spec.grip * mult.grip };
}

/**
 * One fixed step of driving. `input` is { throttle: 0..1, brake, steer: -1..1, drift, nitro }.
 * Returns event flags for sound and particles.
 */
export function stepCar(car, input, track, upgrades, dt, raceTime) {
  let events = 0;
  const limits = carLimits(car, upgrades);
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const rightX = -forwardY;
  const rightY = forwardX;
  let vForward = car.vx * forwardX + car.vy * forwardY;
  let vLat = car.vx * rightX + car.vy * rightY;

  const wantDrift = input.drift && Math.abs(vForward) > 60 && input.steer !== 0;
  car.drifting = wantDrift;
  car.nitroOn = input.nitro && car.nitro > 0 && vForward > 40;

  // Longitudinal: throttle, brake, reverse, drag.
  if (input.throttle > 0) vForward += limits.accel * (car.nitroOn ? 1.35 : 1) * input.throttle * dt;
  if (input.brake > 0) {
    if (vForward > 20) vForward -= CAR.brake * input.brake * dt;
    else vForward -= limits.accel * 0.45 * input.brake * dt; // reverse
  }
  const drag = car.offTrack ? CAR.offTrackDrag : CAR.drag;
  vForward *= Math.exp(-drag * dt * 0.6);
  if (vForward > limits.top) vForward = Math.max(limits.top, vForward - 900 * dt);
  if (vForward < -CAR.reverseTop) vForward = -CAR.reverseTop;

  // Steering: sharper at low speed, lazier at full speed; drift adds yaw and slide.
  const speedFactor = Math.min(1, Math.abs(vForward) / 180);
  const steerRate = CAR.turnBase * car.spec.steer * speedFactor * (wantDrift ? CAR.driftTurn : 1);
  car.angle += input.steer * steerRate * dt * (vForward < 0 ? -1 : 1);
  car.steer = input.steer;

  // Lateral grip: high normally, low while drifting, so the tail steps out.
  const latGrip = (wantDrift ? CAR.driftLatGrip : CAR.normalLatGrip) * limits.grip;
  vLat *= Math.exp(-latGrip * dt);

  // Recompose the velocity vector from the (possibly turned) heading.
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  car.vx = fx * vForward + -fy * vLat;
  car.vy = fy * vForward + fx * vLat;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);

  // Where on the track: nearest centerline sample, off-track check, wall scrape.
  car.sample = nearestIndex(track.points, car.x, car.y, car.sample);
  const px = track.points[car.sample][0];
  const py = track.points[car.sample][1];
  const dist = Math.hypot(car.x - px, car.y - py);
  const limit = track.halfWidth + 4;
  car.offTrack = dist > track.halfWidth - 2;
  if (dist > limit) {
    const nx = (car.x - px) / dist;
    const ny = (car.y - py) / dist;
    car.x = px + nx * limit;
    car.y = py + ny * limit;
    const outward = car.vx * nx + car.vy * ny;
    if (outward > 0) {
      car.vx -= nx * outward * 1.4;
      car.vy -= ny * outward * 1.4;
    }
    car.speed *= CAR.scrapeSlow;
    car.scraped = true;
    car.sparkTimer = 0.25;
    events |= EVENT_SCRAPE;
  } else {
    car.scraped = false;
  }

  // Tyre wear: drifting and off-track running chew the rubber; grip falls with wear.
  car.tireWear += (CAR.tireWearPerSecond + (wantDrift ? CAR.driftWear : 0) + (car.offTrack ? CAR.offTrackWear : 0)) * dt;
  if (car.tireWear > 100) car.tireWear = 100;

  // Pit lane: inside the box and slow enough, the crew swaps the tyres.
  const inPitBox = car.x > track.pit.x && car.x < track.pit.x + track.pit.w
    && car.y > track.pit.y && car.y < track.pit.y + track.pit.h;
  car.inPit = inPitBox;
  if (inPitBox && car.speed < CAR.pitSpeed) {
    car.tireWear = Math.max(0, car.tireWear - CAR.pitRepair * dt);
    if (!car.pitted) { car.pitted = true; events |= EVENT_PIT; }
  } else if (!inPitBox) {
    car.pitted = false;
  }

  // Nitro: drains while boosting, refills while drifting and from cans.
  if (car.nitroOn) car.nitro = Math.max(0, car.nitro - CAR.nitroDrain * dt);
  if (wantDrift) car.nitro = Math.min(100 * (upgrades?.capacity || 1), car.nitro + CAR.nitroRefillDrift * dt);
  for (const can of track.cans) {
    if (can.taken) continue;
    if (Math.hypot(car.x - can.x, car.y - can.y) < 34) {
      can.taken = true;
      can.timer = 8;
      car.nitro = Math.min(100 * (upgrades?.capacity || 1), car.nitro + CAR.nitroPickup);
      events |= EVENT_PICKUP;
    }
  }

  // Lap progress via checkpoints at 25/50/75% then the start line.
  const s = progressOf(track, car.sample);
  if (car.lastProgress > 0.9 && s < 0.1) {
    if (car.checkpoints[0] && car.checkpoints[1] && car.checkpoints[2]) {
      car.lapsDone += 1;
      car.lap = car.lapsDone + 1;
      car.checkpoints = [false, false, false];
    }
  }
  if (s > 0.25 && car.lastProgress <= 0.25) car.checkpoints[0] = true;
  if (s > 0.5 && car.lastProgress <= 0.5) car.checkpoints[1] = true;
  if (s > 0.75 && car.lastProgress <= 0.75) car.checkpoints[2] = true;
  car.lastProgress = s;
  // Before the first crossing the cars sit behind the line: report progress just below
  // zero, so the standings order the grid correctly instead of ranking the back first.
  car.progress = (car.lapsDone === 0 && s > 0.9) ? s - 1 : s + car.lapsDone;

  car.smokeTimer -= dt;
  car.sparkTimer -= dt;
  if (wantDrift && car.smokeTimer <= 0) {
    car.smokeTimer = 0.05;
    events |= EVENT_DRIFT;
  }
  return events;
}

/** Grip multiplier from tyre wear: fresh rubber grips, worn rubber slides. */
export function gripFromWear(wear) {
  return 1 - 0.42 * (wear / 100);
}

/** Slipstream: true when `behind` sits close behind `ahead` inside a narrow cone. */
export function slipstreamActive(behind, ahead) {
  const dx = ahead.x - behind.x;
  const dy = ahead.y - behind.y;
  const dist = Math.hypot(dx, dy);
  if (dist > CAR.slipstreamRange || dist < 8) return false;
  const fx = Math.cos(behind.angle);
  const fy = Math.sin(behind.angle);
  const dot = (dx * fx + dy * fy) / dist;
  return dot > 0.82;
}
