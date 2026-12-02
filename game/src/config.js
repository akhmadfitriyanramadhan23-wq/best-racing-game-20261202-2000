// Every tuning number, track, car, rival and price in one place. The playfield is a fixed
// 1280x720 logical area: the track fills x 0..960 and a dense HUD panel fills x 960..1280, so
// the whole circuit is visible at once and the interface never covers the road.

export const STEP = 1 / 60;
export const VIEW = { width: 1280, height: 720, trackWidth: 960, panelX: 960, panelWidth: 320 };
export const LAPS = 5;
export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const SAVE_KEY = 'ember-coast-grand-prix.save.v1';

// ---- Tracks: closed centerline control points in a 920x680 world box (drawn at 20,20). ----
// Catmull-Rom sampling in track.js smooths these; a duplicated point sharpens a corner.
export const TRACKS = [
  {
    id: 'saltwind-loop',
    name: 'Saltwind Loop',
    tagline: 'A breezy beach oval for first-timers.',
    difficulty: 'Beginner',
    length: 'Short',
    width: 62,
    theme: {
      ground: '#c9a86a', groundDark: '#b3925a', asphalt: '#3d4450', asphaltEdge: '#2c313c',
      curbA: '#e8e4d8', curbB: '#c0392b', line: '#f5f0dc', decor: '#2e7d5b', accent: '#1f8ac9',
      sky: '#f4e3b2', night: false,
    },
    points: [
      [150, 120], [460, 78], [770, 120], [862, 340], [770, 562], [460, 604], [150, 562], [58, 340],
    ],
  },
  {
    id: 'ember-ridge-climb',
    name: 'Ember Ridge Climb',
    tagline: 'Hairpins stacked up a burning ridge.',
    difficulty: 'Hard',
    length: 'Medium',
    width: 56,
    theme: {
      ground: '#7a5a3a', groundDark: '#654a30', asphalt: '#41454f', asphaltEdge: '#2e3138',
      curbA: '#efe6c8', curbB: '#d35400', line: '#f5f0dc', decor: '#4a6b2f', accent: '#e67e22',
      sky: '#e8b48a', night: false,
    },
    points: [
      [110, 590], [300, 600], [430, 500], [330, 400], [170, 360], [300, 250], [500, 270],
      [700, 180], [830, 260], [760, 420], [600, 470], [520, 580], [300, 620],
    ],
  },
  {
    id: 'neon-harbor-sprint',
    name: 'Neon Harbor Sprint',
    tagline: 'A night street circuit of hard 90-degree corners.',
    difficulty: 'Medium',
    length: 'Medium',
    width: 58,
    theme: {
      ground: '#1c2030', groundDark: '#161a26', asphalt: '#333a4a', asphaltEdge: '#232835',
      curbA: '#f2f2f2', curbB: '#e74c3c', line: '#ffe066', decor: '#0f8b8d', accent: '#ff2e88',
      sky: '#141828', night: true,
    },
    // Duplicated points keep the street corners square instead of rounded.
    points: [
      [100, 100], [820, 100], [820, 100], [820, 220], [620, 220], [620, 220], [620, 340],
      [820, 340], [820, 340], [820, 580], [100, 580], [100, 580], [100, 460], [300, 460],
      [300, 460], [300, 340], [100, 340], [100, 340],
    ],
  },
  {
    id: 'cinderwood-forest-run',
    name: 'Cinderwood Forest Run',
    tagline: 'Narrow S-curves under a smoky canopy.',
    difficulty: 'Hard',
    length: 'Medium',
    width: 52,
    theme: {
      ground: '#3d5a34', groundDark: '#33492b', asphalt: '#3a3f47', asphaltEdge: '#2a2e35',
      curbA: '#e8e0c8', curbB: '#27ae60', line: '#f5f0dc', decor: '#24401f', accent: '#f39c12',
      sky: '#9db98a', night: false,
    },
    points: [
      [140, 560], [300, 600], [460, 520], [420, 380], [560, 300], [720, 320], [820, 200],
      [700, 110], [520, 140], [380, 220], [260, 180], [160, 300], [200, 440],
    ],
  },
  {
    id: 'grand-ember-coast',
    name: 'Grand Ember Coast',
    tagline: 'The championship: every trick of the coast in one long lap.',
    difficulty: 'Expert',
    length: 'Long',
    width: 60,
    theme: {
      ground: '#b98a5a', groundDark: '#a1764a', asphalt: '#3c414d', asphaltEdge: '#2b2f38',
      curbA: '#f2ead2', curbB: '#c0392b', line: '#f5f0dc', decor: '#2e6b4f', accent: '#e74c3c',
      sky: '#f0c98f', night: false,
    },
    points: [
      [120, 120], [460, 78], [760, 140], [862, 300], [780, 520], [560, 602], [380, 540],
      [300, 420], [180, 460], [90, 300],
    ],
  },
];

// ---- Player cars: pick one before each race. Handling really differs. ----
export const PLAYER_CARS = [
  {
    id: 'dunefox', name: 'Dunefox', body: 'gt', color: '#3fae5a', dark: '#2a7d40',
    topSpeed: 420, accel: 305, grip: 1.0, steer: 1.0,
    desc: 'Balanced all-rounder. Forgiving in the hairpins.',
  },
  {
    id: 'cinder-gt', name: 'Cinder GT', body: 'f1', color: '#e86a2a', dark: '#a84a18',
    topSpeed: 472, accel: 345, grip: 0.86, steer: 0.92,
    desc: 'Highest top speed, wild at the limit. Brake early.',
  },
  {
    id: 'tide-runner', name: 'Tide Runner', body: 'coupe', color: '#2a7fd6', dark: '#1c5a99',
    topSpeed: 392, accel: 285, grip: 1.18, steer: 1.12,
    desc: 'Grips like a barnacle. Slower on the straights.',
  },
];

// ---- Rivals: five named drivers, each with a silhouette, a colour and a temper. ----
export const RIVALS = [
  {
    name: 'Mara Voss', team: 'Crimson Comet', body: 'f1', color: '#e63946', dark: '#a02030',
    skill: 0.99, aggression: 0.9, offset: -14, number: 7,
    bark: ['Voss: "Out of my way, rookie."', 'Voss: "You call that a racing line?"'],
  },
  {
    name: 'Juno Park', team: 'Ghostline', body: 'gt', color: '#2ec4b6', dark: '#1d857c',
    skill: 0.96, aggression: 0.45, offset: 12, number: 22,
    bark: ['Park: "Smooth is fast. Watch and learn."', 'Park: "Clean air, clean lap."'],
  },
  {
    name: 'Bram Kade', team: 'Ironhaul', body: 'truck', color: '#f4842b', dark: '#b35c14',
    skill: 0.9, aggression: 0.75, offset: 0, number: 44,
    bark: ['Kade: "HAUL COMING THROUGH!"', 'Kade: "My truck eats hairpins."'],
  },
  {
    name: 'Sable Reyes', team: 'Nightfox', body: 'coupe', color: '#9b5de5', dark: '#6d34ad',
    skill: 0.94, aggression: 0.6, offset: -6, number: 13,
    bark: ['Reyes: "You never saw me coming."', 'Reyes: "The fox hunts at night."'],
  },
  {
    name: 'Tomas Ibarra', team: 'El Rayo', body: 'open', color: '#f2c230', dark: '#b08a14',
    skill: 0.92, aggression: 0.8, offset: 8, number: 5,
    bark: ['Ibarra: "¡El Rayo strikes!"', 'Ibarra: "Too slow, amigo!"'],
  },
];

// ---- Economy: credits, payouts and the garage. ----
export const START_CREDITS = 500;
export const PAYOUT = [400, 300, 220, 160, 110, 70]; // by finishing place, 1st..6th
export const FASTEST_LAP_BONUS = 80;
export const CLEAN_RACE_BONUS = 50;
export const UPGRADES = {
  engine: [
    { name: 'Engine Mk II', cost: 350, topSpeed: 1.08, accel: 1.07 },
    { name: 'Engine Mk III', cost: 700, topSpeed: 1.16, accel: 1.14 },
  ],
  tires: [
    { name: 'Soft Tires', cost: 250, grip: 1.1 },
    { name: 'Racing Slicks', cost: 600, grip: 1.22 },
  ],
  nitro: [
    { name: 'Nitro Tank', cost: 300, capacity: 1.4 },
    { name: 'Twin Nitro', cost: 650, capacity: 1.9 },
  ],
};

// ---- Physics and race tuning. ----
export const CAR = {
  length: 30, width: 16, // drawing size in px
  brake: 520, reverseTop: 140,
  turnBase: 2.9, // rad/s at full steer and full speed
  driftTurn: 1.55, driftLatGrip: 1.4, normalLatGrip: 9.0,
  drag: 0.22, offTrackDrag: 1.6, offTrackCap: 0.55,
  wallBounce: 0.55, scrapeSlow: 0.72,
  tireWearPerSecond: 1.1, driftWear: 3.2, offTrackWear: 2.0,
  nitroDrain: 34, nitroRefillDrift: 9, nitroPickup: 45, nitroBoost: 1.42,
  slipstreamRange: 130, slipstreamBoost: 1.08,
  pitSpeed: 150, pitRepair: 55, // wear points per second inside the pit box
};
export const NITRO_CANS = [0.18, 0.42, 0.66, 0.9]; // track progress positions of cans
export const RUBBER_BAND = 0.06; // speed swing that keeps the field close

export const PALETTE = {
  panel: '#171c26', panelEdge: '#2a3140', panelText: '#eef1f5', panelMuted: '#9aa3b2',
  accent: '#ffb020', good: '#43d17c', bad: '#ff5a4e', info: '#4fc3f7',
  overlay: 'rgba(10, 12, 18, 0.78)',
};
