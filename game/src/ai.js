import { PHYSICS, PITCH, TACTICS } from './constants.js';
import { kickBall } from './physics.js';

/**
 * Updates AI teammates and opponents with formation anchoring, pressing, passing, and shooting.
 */
export function updateAI(players, ball, activePlayerId, tacticIndex, dt, callbacks) {
  const tactic = TACTICS[tacticIndex] ?? TACTICS[0];
  const ballOwner = ball.ownerId ? players.find((p) => p.id === ball.ownerId) : null;

  // Choose one chaser per team to press the ball
  const chaserByTeam = {
    home: findNearestOutfield(players, 'home', ball.x, ball.y, activePlayerId),
    away: findNearestOutfield(players, 'away', ball.x, ball.y, null),
  };

  for (const p of players) {
    if (p.id === activePlayerId) continue;

    p.tackleTimer = Math.max(0, p.tackleTimer - dt);
    p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
    p.stunTimer = Math.max(0, p.stunTimer - dt);
    p.kickTimer = Math.max(0, p.kickTimer - dt);

    if (p.stunTimer > 0) {
      p.vx *= 0.85;
      p.vy *= 0.85;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      continue;
    }

    if (p.role === 'GK') {
      updateGoalkeeper(p, ball, ballOwner, dt, callbacks);
      continue;
    }

    // If this AI player has the ball, decide to pass, dribble, or shoot
    if (ball.ownerId === p.id) {
      handleAIBallCarrier(p, players, ball, dt, callbacks);
      continue;
    }

    // Off-ball movement: press if designated chaser, otherwise hold tactical shape
    const isChaser = chaserByTeam[p.team]?.id === p.id;
    let targetX = p.homeX;
    let targetY = p.homeY;
    let wantSprint = false;

    const attackDir = p.team === 'home' ? 1 : -1;
    const teamHasBall = ballOwner?.team === p.team;

    if (isChaser && (!ballOwner || ballOwner.team !== p.team)) {
      targetX = ball.x;
      targetY = ball.y;
      wantSprint = p.stamina > 30;
      const d = Math.hypot(ball.x - p.x, ball.y - p.y);
      if (d < 44 && ballOwner && p.tackleCooldown <= 0 && Math.random() < 0.04) {
        triggerTackle(p, ball.x - p.x, ball.y - p.y);
      }
    } else {
      const ballRelX = (ball.x - (PITCH.x + PITCH.w / 2)) / (PITCH.w / 2);
      const shiftX = ballRelX * 145 + (teamHasBall ? attackDir * 95 : attackDir * tactic.pressBias * 90);
      const pushX = teamHasBall ? attackDir * tactic.attackPush * 110 : 0;
      targetX = clamp(p.homeX + shiftX + pushX, PITCH.x + 48, PITCH.x + PITCH.w - 48);
      targetY = clamp(p.homeY + (ball.y - (PITCH.y + PITCH.h / 2)) * 0.28, PITCH.y + 36, PITCH.y + PITCH.h - 36);
    }

    steerPlayer(p, targetX, targetY, wantSprint, dt);
  }
}

function updateGoalkeeper(gk, ball, ballOwner, dt, callbacks) {
  const goalX = gk.team === 'home' ? PITCH.x + 26 : PITCH.x + PITCH.w - 26;
  const goalCenterY = PITCH.y + PITCH.h / 2;
  const targetY = clamp(ball.y, goalCenterY - PITCH.goalWidth * 0.42, goalCenterY + PITCH.goalWidth * 0.42);
  const targetX = goalX + (gk.team === 'home' ? 1 : -1) * Math.min(26, Math.abs(ball.x - goalX) * 0.06);

  if (ballOwner?.id === gk.id) {
    // Clear/pass upfield
    const dirX = gk.team === 'home' ? 1 : -1;
    const dirY = (Math.random() - 0.5) * 0.55;
    kickBall(ball, gk, dirX, dirY, 510, 140);
    if (callbacks?.onKick) callbacks.onKick(0.65);
    return;
  }

  // Dive/intercept if ball is close to penalty box
  const distToBall = Math.hypot(ball.x - gk.x, ball.y - gk.y);
  if (distToBall < 92 && (!ballOwner || ballOwner.team !== gk.team)) {
    steerPlayer(gk, ball.x, ball.y, true, dt);
  } else {
    steerPlayer(gk, targetX, targetY, distToBall < 180, dt);
  }
}

function handleAIBallCarrier(p, players, ball, dt, callbacks) {
  const goalX = p.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  const goalY = PITCH.y + PITCH.h / 2 + (Math.sin(p.stridePhase) * 28);
  const dxGoal = goalX - p.x;
  const dyGoal = goalY - p.y;
  const distGoal = Math.hypot(dxGoal, dyGoal);

  // Shoot when in range
  if (distGoal < 285 && Math.random() < 0.08) {
    const power = 610 + p.shotSkill * 170;
    const loft = 110 + Math.random() * 110;
    kickBall(ball, p, dxGoal, dyGoal, power, loft);
    if (callbacks?.onShot) callbacks.onShot(p.team);
    if (callbacks?.onKick) callbacks.onKick(0.9);
    return;
  }

  // Check if pressured by opponent
  const nearestOpp = players
    .filter((o) => o.team !== p.team)
    .reduce((best, o) => {
      const d = Math.hypot(o.x - p.x, o.y - p.y);
      return d < best.d ? { d, o } : best;
    }, { d: Infinity, o: null });

  if (nearestOpp.d < 62 && Math.random() < 0.07) {
    const mate = findBestPassTarget(p, players);
    if (mate) {
      const leadX = mate.x + mate.vx * 0.25 - p.x;
      const leadY = mate.y + mate.vy * 0.25 - p.y;
      kickBall(ball, p, leadX, leadY, 440, 25);
      if (callbacks?.onPass) callbacks.onPass(p.team);
      if (callbacks?.onKick) callbacks.onKick(0.5);
      return;
    }
  }

  steerPlayer(p, goalX, goalY, p.stamina > 45 && nearestOpp.d < 120, dt, true);
}

export function findBestPassTarget(passer, players) {
  const attackDir = passer.team === 'home' ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of players) {
    if (mate.team !== passer.team || mate.id === passer.id || mate.role === 'GK') continue;
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 30) continue;
    const forwardBonus = dx * attackDir * 0.8;
    const score = forwardBonus - Math.abs(dist - 190) * 0.45;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

export function triggerTackle(player, dirX, dirY) {
  const len = Math.hypot(dirX, dirY) || 1;
  player.vx = (dirX / len) * PHYSICS.tackleSpeed;
  player.vy = (dirY / len) * PHYSICS.tackleSpeed;
  player.facing = Math.atan2(dirY, dirX);
  player.tackleTimer = PHYSICS.tackleDuration;
  player.tackleCooldown = PHYSICS.tackleCooldown;
}

export function steerPlayer(p, targetX, targetY, wantSprint, dt, hasBall = false) {
  const dx = targetX - p.x;
  const dy = targetY - p.y;
  const dist = Math.hypot(dx, dy);

  const sprinting = wantSprint && p.stamina > 5 && dist > 16;
  if (sprinting) {
    p.stamina = Math.max(0, p.stamina - PHYSICS.staminaDrainPerSec * dt);
  } else {
    p.stamina = Math.min(100, p.stamina + PHYSICS.staminaRecoverPerSec * dt);
  }

  if (dist > 6) {
    const nx = dx / dist;
    const ny = dy / dist;
    p.vx += nx * PHYSICS.playerAccel * dt;
    p.vy += ny * PHYSICS.playerAccel * dt;
    p.facing = Math.atan2(ny, nx);
  }

  let maxSpd = PHYSICS.baseMaxSpeed * p.pace;
  if (sprinting) maxSpd *= PHYSICS.sprintMultiplier;
  if (hasBall) maxSpd *= PHYSICS.dribbleSpeedFactor;

  const fric = Math.pow(PHYSICS.playerFriction, dt * 60);
  p.vx *= fric;
  p.vy *= fric;

  const spd = Math.hypot(p.vx, p.vy);
  if (spd > maxSpd) {
    p.vx = (p.vx / spd) * maxSpd;
    p.vy = (p.vy / spd) * maxSpd;
  }

  p.x = clamp(p.x + p.vx * dt, PITCH.x - 8, PITCH.x + PITCH.w + 8);
  p.y = clamp(p.y + p.vy * dt, PITCH.y - 8, PITCH.y + PITCH.h + 8);
  p.stridePhase += spd * dt * 0.08;
}

function findNearestOutfield(players, team, x, y, excludeId) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p.team !== team || p.role === 'GK' || p.id === excludeId) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}
