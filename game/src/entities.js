import { PITCH } from './constants.js';

/**
 * Deterministic PRNG for crowd layout and screenshot scenarios.
 */
export function createRng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Creates the soccer ball with 3D position (z = height above pitch) and trail history.
 */
export function createBall() {
  return {
    x: PITCH.x + PITCH.w / 2,
    y: PITCH.y + PITCH.h / 2,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    spin: 0,
    angle: 0,
    ownerId: null,
    lastTouchTeam: null,
    lastTouchPlayerId: null,
    trail: [],
  };
}

const HOME_SLOTS = [
  { role: 'GK', number: 1, rx: 0.04, ry: 0.5, pace: 0.94, shot: 0.55 },
  { role: 'DEF', number: 4, rx: 0.22, ry: 0.5, pace: 0.96, shot: 0.72 },
  { role: 'LW', number: 7, rx: 0.38, ry: 0.22, pace: 1.05, shot: 0.86 },
  { role: 'RW', number: 11, rx: 0.38, ry: 0.78, pace: 1.05, shot: 0.86 },
  { role: 'ST', number: 9, rx: 0.46, ry: 0.5, pace: 1.02, shot: 0.96 },
];

/**
 * Builds 5v5 squads for both home (left-to-right) and away (right-to-left).
 */
export function createPlayers() {
  const players = [];
  for (const team of ['home', 'away']) {
    HOME_SLOTS.forEach((slot, idx) => {
      const rx = team === 'home' ? slot.rx : 1 - slot.rx;
      const ry = slot.ry;
      const homeX = PITCH.x + rx * PITCH.w;
      const homeY = PITCH.y + ry * PITCH.h;
      players.push({
        id: `${team}-${idx}`,
        team,
        role: slot.role,
        number: slot.number,
        pace: slot.pace,
        shotSkill: slot.shot,
        x: homeX,
        y: homeY,
        vx: 0,
        vy: 0,
        homeX,
        homeY,
        facing: team === 'home' ? 0 : Math.PI,
        stamina: 100,
        stridePhase: idx * 1.1,
        tackleTimer: 0,
        tackleCooldown: 0,
        stunTimer: 0,
        kickTimer: 0,
      });
    });
  }
  return players;
}

/**
 * Resets all players to kickoff positions.
 */
export function resetPositionsForKickoff(players, ball, kickoffTeam = 'home') {
  ball.x = PITCH.x + PITCH.w / 2;
  ball.y = PITCH.y + PITCH.h / 2;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.ownerId = null;
  ball.trail.length = 0;

  for (const p of players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.facing = p.team === 'home' ? 0 : Math.PI;
    p.tackleTimer = 0;
    p.stunTimer = 0;
    p.kickTimer = 0;
    if (p.role === 'ST' && p.team === kickoffTeam) {
      p.x = PITCH.x + PITCH.w / 2 + (p.team === 'home' ? -22 : 22);
      p.y = PITCH.y + PITCH.h / 2;
    }
  }
}

/**
 * Generates animated stadium spectators along top, bottom, and end stands.
 */
export function createCrowd(seed = 7) {
  const rng = createRng(seed);
  const spectators = [];
  const paletteHome = ['#e03e36', '#ffd166', '#ffffff', '#f97316'];
  const paletteAway = ['#1d8cf8', '#a5f3fc', '#ffffff', '#38bdf8'];

  const addRow = (x0, x1, y, count, side) => {
    for (let i = 0; i < count; i++) {
      const t = i / Math.max(1, count - 1);
      const x = x0 + t * (x1 - x0) + (rng() - 0.5) * 8;
      const isHome = side === 'left' || (side !== 'right' && t < 0.52);
      const pal = isHome ? paletteHome : paletteAway;
      spectators.push({
        x,
        y: y + (rng() - 0.5) * 4,
        color: pal[Math.floor(rng() * pal.length)],
        phase: rng() * Math.PI * 2,
        size: 3.4 + rng() * 1.4,
        teamBias: isHome ? 'home' : 'away',
      });
    }
  };

  // Top & bottom stands
  for (let row = 0; row < 3; row++) {
    addRow(PITCH.x - 10, PITCH.x + PITCH.w + 10, 22 + row * 16, 62, 'mix');
    addRow(PITCH.x - 10, PITCH.x + PITCH.w + 10, PITCH.y + PITCH.h + 22 + row * 15, 62, 'mix');
  }
  // Left & right end stands
  for (let col = 0; col < 2; col++) {
    for (let i = 0; i < 18; i++) {
      const y = PITCH.y + 18 + (i / 17) * (PITCH.h - 36);
      spectators.push({
        x: 24 + col * 18 + (rng() - 0.5) * 4,
        y,
        color: paletteHome[Math.floor(rng() * paletteHome.length)],
        phase: rng() * Math.PI * 2,
        size: 3.5 + rng() * 1.3,
        teamBias: 'home',
      });
      spectators.push({
        x: PITCH.x + PITCH.w + 68 + col * 18 + (rng() - 0.5) * 4,
        y,
        color: paletteAway[Math.floor(rng() * paletteAway.length)],
        phase: rng() * Math.PI * 2,
        size: 3.5 + rng() * 1.3,
        teamBias: 'away',
      });
    }
  }
  return spectators;
}
