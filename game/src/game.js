import { MATCH, PITCH, TACTICS } from './constants.js';
import { createBall, createCrowd, createPlayers, resetPositionsForKickoff } from './entities.js';
import { resolvePlayerCollisions, updateBallPhysics } from './physics.js';
import { findBestPassTarget, updateAI } from './ai.js';

/**
 * Match state machine managing clock, phases, tactics, confetti, and screenshot scenarios.
 */
export class SoccerMatch {
  constructor(sound, input) {
    this.sound = sound;
    this.input = input;
    this.players = createPlayers();
    this.ball = createBall();
    this.crowd = createCrowd(7);
    this.confetti = [];
    this.netImpulse = { left: 0, right: 0 };
    this.resetMatch(true);
  }

  resetMatch(startMenu = false) {
    this.score = { home: 0, away: 0 };
    this.half = 1;
    this.matchClock = 0;
    this.phase = startMenu ? 'menu' : 'kickoff';
    this.phaseTimer = MATCH.kickoffPauseSec;
    this.time = 0;
    this.shake = 0;
    this.crowdExcitement = 0;
    this.tacticIndex = 0;
    this.lastScorerTeam = 'home';
    this.confetti = [];
    this.stats = { homePoss: 1, awayPoss: 1, homeShots: 0, awayShots: 0, homePasses: 0, awayPasses: 0 };
    resetPositionsForKickoff(this.players, this.ball, 'home');
    this.activePlayerId = 'home-4';
  }

  applyScenario(shotName) {
    this.resetMatch(false);
    if (shotName === 'action') {
      this.phase = 'playing';
      this.half = 2;
      this.matchClock = 128;
      this.score = { home: 2, away: 1 };
      this.stats = { homePoss: 58, awayPoss: 42, homeShots: 7, awayShots: 4, homePasses: 29, awayPasses: 19 };
      this.placeActionScene();
    } else if (shotName === 'goal') {
      this.phase = 'goal';
      this.half = 2;
      this.matchClock = 154;
      this.score = { home: 3, away: 1 };
      this.stats = { homePoss: 61, awayPoss: 39, homeShots: 9, awayShots: 5, homePasses: 34, awayPasses: 22 };
      this.lastScorerTeam = 'home';
      this.crowdExcitement = 1.0;
      this.netImpulse.right = 0.9;
      this.ball.x = PITCH.x + PITCH.w + 22;
      this.ball.y = PITCH.y + PITCH.h / 2 - 14;
      this.ball.z = 18;
      this.spawnConfetti('#ffd166', '#e03e36');
      this.placeGoalCelebrationScene();
    } else if (shotName === 'loft') {
      this.phase = 'playing';
      this.half = 1;
      this.matchClock = 64;
      this.score = { home: 1, away: 1 };
      this.tacticIndex = 1;
      this.stats = { homePoss: 52, awayPoss: 48, homeShots: 4, awayShots: 3, homePasses: 18, awayPasses: 16 };
      this.placeLoftedShotScene();
    } else if (shotName === 'fulltime') {
      this.phase = 'fulltime';
      this.half = 2;
      this.matchClock = MATCH.halfDurationSec * 2;
      this.score = { home: 3, away: 2 };
      this.stats = { homePoss: 56, awayPoss: 44, homeShots: 11, awayShots: 7, homePasses: 42, awayPasses: 31 };
      this.spawnConfetti('#ffd166', '#e03e36');
    }
  }

  placeActionScene() {
    const pos = {
      'home-0': [PITCH.x + 48, PITCH.y + 280],
      'home-1': [PITCH.x + 390, PITCH.y + 290],
      'home-2': [PITCH.x + 680, PITCH.y + 150],
      'home-3': [PITCH.x + 740, PITCH.y + 400],
      'home-4': [PITCH.x + 790, PITCH.y + 250],
      'away-0': [PITCH.x + PITCH.w - 42, PITCH.y + 275],
      'away-1': [PITCH.x + 835, PITCH.y + 265],
      'away-2': [PITCH.x + 690, PITCH.y + 210],
      'away-3': [PITCH.x + 710, PITCH.y + 345],
      'away-4': [PITCH.x + 560, PITCH.y + 270],
    };
    for (const p of this.players) {
      if (pos[p.id]) {
        p.x = pos[p.id][0];
        p.y = pos[p.id][1];
        p.facing = p.team === 'home' ? -0.15 : Math.PI;
      }
    }
    this.activePlayerId = 'home-4';
    this.ball.ownerId = 'home-4';
    this.ball.x = pos['home-4'][0] + 24;
    this.ball.y = pos['home-4'][1] - 4;
    this.input.shotCharge = 0.62;
  }

  placeGoalCelebrationScene() {
    this.placeActionScene();
    this.ball.ownerId = null;
    this.ball.x = PITCH.x + PITCH.w + 22;
    this.ball.y = PITCH.y + PITCH.h / 2 - 14;
    this.ball.z = 16;
  }

  placeLoftedShotScene() {
    this.placeActionScene();
    this.ball.ownerId = null;
    this.ball.x = PITCH.x + 905;
    this.ball.y = PITCH.y + 248;
    this.ball.z = 34;
    this.ball.vx = 520;
    this.ball.vy = 60;
    this.ball.trail = [
      { x: PITCH.x + 810, y: PITCH.y + 245, z: 6, alpha: 0.25 },
      { x: PITCH.x + 845, y: PITCH.y + 246, z: 18, alpha: 0.45 },
      { x: PITCH.x + 878, y: PITCH.y + 247, z: 28, alpha: 0.65 },
    ];
  }

  update(dt) {
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 18);
    this.crowdExcitement = Math.max(0, this.crowdExcitement - dt * 0.45);
    this.netImpulse.left *= Math.pow(0.9, dt * 60);
    this.netImpulse.right *= Math.pow(0.9, dt * 60);

    for (const c of this.confetti) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 120 * dt;
      c.rot += c.vRot * dt;
    }
    this.confetti = this.confetti.filter((c) => c.y < 760);

    if (this.input.consumePress('Digit1')) this.tacticIndex = 0;
    if (this.input.consumePress('Digit2')) this.tacticIndex = 1;
    if (this.input.consumePress('Digit3')) this.tacticIndex = 2;

    if (this.phase === 'menu' || this.phase === 'fulltime') {
      if (this.input.consumePress('Enter') || this.input.consumePress('Space')) {
        this.sound.unlock();
        this.resetMatch(false);
        this.sound.playWhistle('short');
      }
      return;
    }

    if (this.phase === 'kickoff') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.phase = 'playing';
        this.sound.playWhistle('short');
      }
      return;
    }

    if (this.phase === 'goal') {
      this.phaseTimer -= dt;
      updateBallPhysics(this.ball, this.players, dt, this.netImpulse);
      if (this.phaseTimer <= 0) {
        this.phase = 'kickoff';
        this.phaseTimer = MATCH.kickoffPauseSec;
        const nextKickoff = this.lastScorerTeam === 'home' ? 'away' : 'home';
        resetPositionsForKickoff(this.players, this.ball, nextKickoff);
        this.activePlayerId = 'home-4';
      }
      return;
    }

    if (this.phase === 'halftime') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.half = 2;
        this.phase = 'kickoff';
        this.phaseTimer = MATCH.kickoffPauseSec;
        resetPositionsForKickoff(this.players, this.ball, 'away');
        this.activePlayerId = 'home-4';
      }
      return;
    }

    // Playing phase
    this.matchClock += dt;
    if (this.half === 1 && this.matchClock >= MATCH.halfDurationSec) {
      this.phase = 'halftime';
      this.phaseTimer = MATCH.halftimePauseSec;
      this.sound.playWhistle('short');
      return;
    }
    if (this.half === 2 && this.matchClock >= MATCH.halfDurationSec * 2) {
      this.phase = 'fulltime';
      this.sound.playWhistle('fulltime');
      this.sound.playCrowdRoar(0.8);
      this.spawnConfetti('#ffd166', '#38bdf8');
      return;
    }

    if (this.input.consumePress('KeyQ') || this.input.consumePress('Tab')) {
      this.switchActivePlayer();
    }

    const active = this.players.find((p) => p.id === this.activePlayerId);
    const callbacks = {
      onKick: (pwr) => this.sound.playKick(pwr),
      onPass: (team, targetId) => {
        if (team === 'home') this.stats.homePasses++;
        else this.stats.awayPasses++;
        if (targetId) this.activePlayerId = targetId;
      },
      onShot: (team) => {
        if (team === 'home') this.stats.homeShots++;
        else this.stats.awayShots++;
        this.crowdExcitement = Math.max(this.crowdExcitement, 0.45);
      },
    };

    this.input.updateActivePlayer(active, this.players, this.ball, dt, callbacks);
    updateAI(this.players, this.ball, this.activePlayerId, this.tacticIndex, dt, callbacks);
    resolvePlayerCollisions(this.players, this.ball, (stealer) => {
      if (stealer.team === 'home' && stealer.role !== 'GK') this.activePlayerId = stealer.id;
    });

    const res = updateBallPhysics(this.ball, this.players, dt, this.netImpulse);
    if (res.hitPost) {
      this.shake = 6;
      this.sound.playPostClang();
      this.crowdExcitement = 0.7;
    }
    if (res.goalScored) {
      this.onGoal(res.goalScored);
    }

    // Possession tracking
    if (this.ball.lastTouchTeam === 'home') this.stats.homePoss += dt;
    else if (this.ball.lastTouchTeam === 'away') this.stats.awayPoss += dt;
  }

  onGoal(team) {
    this.score[team]++;
    this.lastScorerTeam = team;
    this.phase = 'goal';
    this.phaseTimer = MATCH.goalCelebrationSec;
    this.shake = 12;
    this.crowdExcitement = 1.0;
    this.sound.playWhistle('goal');
    this.sound.playCrowdRoar(1.0);
    this.spawnConfetti(team === 'home' ? '#ffd166' : '#38bdf8', team === 'home' ? '#e03e36' : '#1d8cf8');
  }

  switchActivePlayer() {
    let best = null;
    let bestD = Infinity;
    for (const p of this.players) {
      if (p.team !== 'home' || p.role === 'GK' || p.id === this.activePlayerId) continue;
      const d = Math.hypot(p.x - this.ball.x, p.y - this.ball.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best) this.activePlayerId = best.id;
  }

  spawnConfetti(c1, c2) {
    const colors = [c1, c2, '#ffffff', '#facc15'];
    for (let i = 0; i < 65; i++) {
      this.confetti.push({
        x: PITCH.x + Math.random() * PITCH.w,
        y: PITCH.y - 20 + Math.random() * 80,
        vx: (Math.random() - 0.5) * 180,
        vy: 60 + Math.random() * 140,
        w: 6 + Math.random() * 5,
        h: 4 + Math.random() * 4,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 8,
        color: colors[i % colors.length],
      });
    }
  }

  getRenderState() {
    const active = this.players.find((p) => p.id === this.activePlayerId);
    const passTarget = active && this.ball.ownerId === active.id ? findBestPassTarget(active, this.players) : null;
    return {
      players: this.players,
      ball: this.ball,
      crowd: this.crowd,
      confetti: this.confetti,
      netImpulse: this.netImpulse,
      activePlayerId: this.activePlayerId,
      passTargetId: passTarget?.id ?? null,
      shotCharge: this.input.shotCharge,
      score: this.score,
      half: this.half,
      matchClock: this.matchClock,
      phase: this.phase,
      tacticIndex: this.tacticIndex,
      stats: this.stats,
      lastScorerTeam: this.lastScorerTeam,
      crowdExcitement: this.crowdExcitement,
      shake: this.shake,
      time: this.time,
    };
  }
}
