// Track geometry: a closed centerline sampled from control points, plus the racing line,
// checkpoints, the pit box, the minimap transform and the nearest-point lookup every car uses
// to know where it is on the circuit.
import { NITRO_CANS } from './config.js';

const SAMPLES_PER_SEGMENT = 48;
const TRACK_ORIGIN_X = 20;
const TRACK_ORIGIN_Y = 20;

/** One Catmull-Rom point between p1 and p2, shaped by p0 and p3. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

/**
 * Build a track from a config entry. Returns the sampled centerline (points, tangents,
 * normals, curvature, cumulative length), the start/finish pose, the pit box beside the main
 * straight, the nitro can spots and a minimap transform.
 */
export function buildTrack(def, random) {
  const pts = def.points;
  const count = pts.length;
  const raw = [];
  for (let i = 0; i < count; i += 1) {
    const p0 = pts[(i - 1 + count) % count];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % count];
    const p3 = pts[(i + 2) % count];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      const [x, y] = catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT);
      raw.push([x + TRACK_ORIGIN_X, y + TRACK_ORIGIN_Y]);
    }
  }
  const n = raw.length;
  const points = raw;
  const tangents = [];
  const normals = [];
  const curvature = [];
  const cumulative = [0];
  for (let i = 0; i < n; i += 1) {
    const a = points[(i - 1 + n) % n];
    const b = points[(i + 1) % n];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    tangents.push([dx / len, dy / len]);
    normals.push([-dy / len, dx / len]);
  }
  for (let i = 1; i <= n; i += 1) {
    cumulative.push(cumulative[i - 1] + distance(points[i - 1][0], points[i - 1][1], points[i % n][0], points[i % n][1]));
  }
  const length = cumulative[n];
  for (let i = 0; i < n; i += 1) {
    const a = tangents[(i - 1 + n) % n];
    const b = tangents[(i + 1) % n];
    const turn = Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]);
    const seg = (cumulative[i + 1] - cumulative[i]) || 1;
    curvature.push(Math.abs(turn) / seg);
  }
  // Smooth the curvature over a 5-sample window: a single duplicated control point makes
  // one sample spike (a square street corner), and the AI should brake for the corner,
  // not crawl to a stop for one sample.
  const smoothed = curvature.map((_, i) => {
    let sum = 0;
    for (let k = -2; k <= 2; k += 1) sum += curvature[(((i + k) % n) + n) % n];
    return sum / 5;
  });
  for (let i = 0; i < n; i += 1) curvature[i] = smoothed[i];

  const halfWidth = def.width / 2;
  const start = points[0];
  const startTangent = tangents[0];
  const startNormal = normals[0];
  const startAngle = Math.atan2(startTangent[1], startTangent[0]);

  // Pit box: a lane beside the main straight, just past the start line, offset outside the
  // track edge so a driver gives up time to use it.
  const pitCentre = [
    start[0] + startTangent[0] * 120 + startNormal[0] * (halfWidth + 34),
    start[1] + startTangent[1] * 120 + startNormal[1] * (halfWidth + 34),
  ];
  const pit = {
    x: pitCentre[0] - 90, y: pitCentre[1] - 26, w: 180, h: 52,
    cx: pitCentre[0], cy: pitCentre[1],
  };

  // Nitro cans sit on the racing line at fixed progress marks, alternating sides.
  const cans = NITRO_CANS.map((s, i) => {
    const idx = Math.floor(s * n) % n;
    const side = i % 2 === 0 ? -halfWidth * 0.45 : halfWidth * 0.45;
    return {
      s,
      x: points[idx][0] + normals[idx][0] * side,
      y: points[idx][1] + normals[idx][1] * side,
      taken: false, timer: 0,
    };
  });

  // Decor: trees, rocks, lamps and buildings scattered outside the track, seeded.
  const decor = [];
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p[0]); minY = Math.min(minY, p[1]);
    maxX = Math.max(maxX, p[0]); maxY = Math.max(maxY, p[1]);
  }
  for (let i = 0; i < 90; i += 1) {
    const x = minX - 20 + random() * (maxX - minX + 40);
    const y = minY - 20 + random() * (maxY - minY + 40);
    const near = nearestIndex(points, x, y, 0);
    const d = distance(x, y, points[near][0], points[near][1]);
    if (d < halfWidth + 26 || d > halfWidth + 150) continue;
    decor.push({ x, y, kind: random() < 0.55 ? 'tree' : random() < 0.5 ? 'rock' : 'lamp', r: 5 + random() * 9 });
  }

  const minimap = { x: 0, y: 0, w: 0, h: 0, scale: 1, minX, minY, maxX, maxY };

  return {
    def, points, tangents, normals, curvature, cumulative, length, n, halfWidth,
    start, startAngle, startNormal, pit, cans, decor, minimap,
  };
}

/** Index of the centerline sample nearest (x, y), searching around `hint` first. */
export function nearestIndex(points, x, y, hint) {
  const n = points.length;
  let best = hint | 0;
  let bestD = Infinity;
  const window = 40;
  for (let k = -window; k <= window; k += 1) {
    const i = (((hint + k) % n) + n) % n;
    const d = (points[i][0] - x) ** 2 + (points[i][1] - y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  if (bestD > 120 * 120) {
    // Far off the racing line (a spin, a pit visit): fall back to a full scan.
    for (let i = 0; i < n; i += 1) {
      const d = (points[i][0] - x) ** 2 + (points[i][1] - y) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  return best;
}

/** Progress 0..1 along the track from a sample index. */
export function progressOf(track, index) {
  return index / track.n;
}

/** Point on the centerline at progress s, plus its tangent and normal. */
export function pointAt(track, s) {
  const idx = Math.floor((((s % 1) + 1) % 1) * track.n) % track.n;
  return { x: track.points[idx][0], y: track.points[idx][1], tx: track.tangents[idx][0], ty: track.tangents[idx][1], nx: track.normals[idx][0], ny: track.normals[idx][1], index: idx };
}

/** Cornering speed the track allows at progress s (px/s), from curvature ahead. */
export function cornerSpeedAt(track, s, lookAhead) {
  const idx = Math.floor((((s + lookAhead) % 1) + 1) % 1 * track.n) % track.n;
  const k = track.curvature[idx];
  if (k < 0.0004) return 9999;
  // v = sqrt(lateral acceleration / curvature): 1200 px/s^2 of lateral grip keeps hairpins
  // near 170-250 px/s and lets gentle bends run flat out. Never crawl below 120 px/s.
  return Math.max(120, Math.sqrt(1200 / k));
}
