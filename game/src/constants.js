/**
 * Pitch dimensions, match rules, team kits, and physics tuning constants.
 */
export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;

export const PITCH = {
  x: 110,
  y: 96,
  w: 1060,
  h: 560,
  goalWidth: 134,
  goalDepth: 42,
  goalHeight: 46,
  penaltyW: 150,
  penaltyH: 290,
  sixYardW: 54,
  sixYardH: 158,
  centerRadius: 74,
  penaltySpotDist: 106,
  cornerRadius: 18,
};

export const MATCH = {
  halfDurationSec: 90,
  goalCelebrationSec: 2.6,
  halftimePauseSec: 2.4,
  kickoffPauseSec: 1.0,
};

export const PHYSICS = {
  ballRadius: 8.5,
  playerRadius: 15,
  gravity: 820,
  groundFriction: 0.985,
  airDrag: 0.996,
  bounceRestitution: 0.58,
  playerAccel: 1420,
  playerFriction: 0.84,
  baseMaxSpeed: 215,
  sprintMultiplier: 1.38,
  dribbleSpeedFactor: 0.89,
  staminaDrainPerSec: 28,
  staminaRecoverPerSec: 16,
  tackleSpeed: 410,
  tackleDuration: 0.28,
  tackleCooldown: 1.05,
  passMinSpeed: 370,
  passMaxSpeed: 540,
  shotMinSpeed: 460,
  shotMaxSpeed: 840,
  shotMaxLoft: 320,
};

export const TEAMS = {
  home: {
    id: 'home',
    name: 'SOLARIS FC',
    short: 'SOL',
    primary: '#e03e36',
    secondary: '#ffd166',
    trim: '#ffffff',
    gkPrimary: '#f59e0b',
    gkSecondary: '#1f2937',
  },
  away: {
    id: 'away',
    name: 'TIDEWATER',
    short: 'TDW',
    primary: '#1d8cf8',
    secondary: '#0f2747',
    trim: '#a5f3fc',
    gkPrimary: '#10b981',
    gkSecondary: '#064e3b',
  },
};

export const TACTICS = [
  { id: 'balanced', label: 'BALANCED', pressBias: 0.0, attackPush: 0.0 },
  { id: 'high_press', label: 'HIGH PRESS', pressBias: 0.25, attackPush: 0.1 },
  { id: 'counter', label: 'COUNTER', pressBias: -0.22, attackPush: -0.08 },
];
