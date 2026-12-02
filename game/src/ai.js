// Rival AI and the player's autopilot (used by the screenshot scenes): follow the racing
// line (centerline plus a per-driver lateral offset), brake for corners by their curvature,
// and rubber-band gently so the field stays close for the whole race.
import { cornerSpeedAt, pointAt } from './track.js';
import { CAR, RUBBER_BAND } from './config.js';

/** Angle difference wrapped to -PI..PI. */
function angleDiff(target, current) {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Drive `car` toward the racing line. `profile` is { skill, aggression, offset, topSpeed } and
 * `reference` is the car to rubber-band against (the player, or null for the autopilot).
 * Returns a physics input { throttle, brake, steer, drift, nitro }.
 */
export function aiDrive(car, track, profile, reference, dt) {
  const lookAhead = 0.012 + Math.min(0.05, car.speed / track.length * 0.9);
  const target = pointAt(track, car.progress - car.lapsDone + lookAhead);
  // Each driver holds their own line: offset laterally, wider on the straights.
  const offset = profile.offset * (1 + 0.4 * Math.sin(car.progress * Math.PI * 2 + profile.offset));
  const tx = target.x + target.nx * offset;
  const ty = target.y + target.ny * offset;
  const desired = Math.atan2(ty - car.y, tx - car.x);
  const diff = angleDiff(desired, car.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Corner speed from curvature ahead; brake early for the sharp ones.
  const corner = cornerSpeedAt(track, car.progress - car.lapsDone, lookAhead * 2.2);
  let top = profile.topSpeed * profile.skill;
  if (reference) {
    const gap = reference.progress - car.progress;
    if (gap > 0.12) top *= 1 + RUBBER_BAND; // behind: catch up
    else if (gap < -0.12) top *= 1 - RUBBER_BAND; // ahead: let the pack close in
  }
  const wantSpeed = Math.min(top, corner * (0.92 + profile.aggression * 0.1));
  const throttle = car.speed < wantSpeed ? 1 : 0;
  const brake = car.speed > wantSpeed * 1.12 ? 1 : 0;

  // Drift only on the sharpest bends, when the driver is aggressive and already turning hard.
  const drift = Math.abs(diff) > 0.55 && profile.aggression > 0.6 && car.speed > 200;
  // Nitro on the straights when the meter is full and a rival is just ahead (or, with no
  // reference to chase, whenever the road ahead is straight: the autopilot's case).
  const nitro = car.nitro > 90 && corner > 600 && (reference === null || reference.progress - car.progress > 0.01);
  return { throttle, brake, steer, drift, nitro };
}

/** The player's autopilot for screenshots: a skilled, clean driver in the player's car. */
export function autopilotDrive(car, track) {
  return aiDrive(car, track, { skill: 0.99, aggression: 0.7, offset: 4, topSpeed: car.spec.topSpeed * 1.06 }, null, 1 / 60);
}

/** Rubber-band helper kept for the world tests: speed multiplier from a progress gap. */
export function rubberBandMultiplier(gap) {
  if (gap > 0.12) return 1 + RUBBER_BAND;
  if (gap < -0.12) return 1 - RUBBER_BAND;
  return 1;
}

export { CAR };
