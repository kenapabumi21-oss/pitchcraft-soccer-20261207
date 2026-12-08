import { PHYSICS, PITCH } from './constants.js';

/**
 * Steps 3D ball physics, goal post/crossbar collisions, net ripple, and pitch bounds.
 * Returns { goalScored: 'home' | 'away' | null, hitPost: boolean }.
 */
export function updateBallPhysics(ball, players, dt, netImpulse) {
  let hitPost = false;

  if (ball.ownerId) {
    const owner = players.find((p) => p.id === ball.ownerId);
    if (owner && owner.stunTimer <= 0) {
      const dribbleDist = PHYSICS.playerRadius + PHYSICS.ballRadius + 2;
      const targetX = owner.x + Math.cos(owner.facing) * dribbleDist;
      const targetY = owner.y + Math.sin(owner.facing) * dribbleDist;
      ball.x += (targetX - ball.x) * Math.min(1, dt * 22);
      ball.y += (targetY - ball.y) * Math.min(1, dt * 22);
      ball.z = 0;
      ball.vx = owner.vx;
      ball.vy = owner.vy;
      ball.vz = 0;
      ball.angle += Math.hypot(owner.vx, owner.vy) * dt * 0.08;
      recordTrail(ball);
      return { goalScored: null, hitPost: false };
    }
    ball.ownerId = null;
  }

  // Integrate velocity
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;

  // Vertical gravity & ground bounce
  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= PHYSICS.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (Math.abs(ball.vz) > 45) {
        ball.vz = -ball.vz * PHYSICS.bounceRestitution;
      } else {
        ball.vz = 0;
      }
    }
  }

  // Horizontal drag
  const drag = ball.z > 2 ? Math.pow(PHYSICS.airDrag, dt * 60) : Math.pow(PHYSICS.groundFriction, dt * 60);
  ball.vx *= drag;
  ball.vy *= drag;
  ball.angle += Math.hypot(ball.vx, ball.vy) * dt * 0.08;

  if (Math.hypot(ball.vx, ball.vy) < 4 && ball.z <= 0.5) {
    ball.vx = 0;
    ball.vy = 0;
  }

  // Goal mouth Y-span
  const goalTop = PITCH.y + PITCH.h / 2 - PITCH.goalWidth / 2;
  const goalBottom = PITCH.y + PITCH.h / 2 + PITCH.goalWidth / 2;
  const inGoalMouthY = ball.y > goalTop + PHYSICS.ballRadius * 0.5 && ball.y < goalBottom - PHYSICS.ballRadius * 0.5;
  const underCrossbar = ball.z <= PITCH.goalHeight;

  // Goalpost & crossbar collisions (4 posts)
  const posts = [
    { x: PITCH.x, y: goalTop },
    { x: PITCH.x, y: goalBottom },
    { x: PITCH.x + PITCH.w, y: goalTop },
    { x: PITCH.x + PITCH.w, y: goalBottom },
  ];
  for (const post of posts) {
    const dx = ball.x - post.x;
    const dy = ball.y - post.y;
    const dist = Math.hypot(dx, dy);
    const minDist = PHYSICS.ballRadius + 5;
    if (dist < minDist && dist > 0.001 && ball.z <= PITCH.goalHeight + 5) {
      const nx = dx / dist;
      const ny = dy / dist;
      ball.x = post.x + nx * minDist;
      ball.y = post.y + ny * minDist;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx -= 1.75 * dot * nx;
        ball.vy -= 1.75 * dot * ny;
        hitPost = true;
      }
    }
  }

  // Check goal scored (left goal = away scores, right goal = home scores)
  if (inGoalMouthY && underCrossbar) {
    if (ball.x < PITCH.x - PHYSICS.ballRadius * 0.35) {
      netImpulse.left = Math.min(1, Math.hypot(ball.vx, ball.vy) / 550);
      ball.vx *= 0.25;
      ball.vy *= 0.35;
      ball.x = Math.max(PITCH.x - PITCH.goalDepth + PHYSICS.ballRadius, ball.x);
      recordTrail(ball);
      return { goalScored: 'away', hitPost };
    }
    if (ball.x > PITCH.x + PITCH.w + PHYSICS.ballRadius * 0.35) {
      netImpulse.right = Math.min(1, Math.hypot(ball.vx, ball.vy) / 550);
      ball.vx *= 0.25;
      ball.vy *= 0.35;
      ball.x = Math.min(PITCH.x + PITCH.w + PITCH.goalDepth - PHYSICS.ballRadius, ball.x);
      recordTrail(ball);
      return { goalScored: 'home', hitPost };
    }
  }

  // Crossbar bounce if ball is above goalHeight right over goal line
  if (inGoalMouthY && !underCrossbar && ball.z < PITCH.goalHeight + PHYSICS.ballRadius) {
    if (Math.abs(ball.x - PITCH.x) < PHYSICS.ballRadius + 4 || Math.abs(ball.x - (PITCH.x + PITCH.w)) < PHYSICS.ballRadius + 4) {
      ball.vx = -ball.vx * 0.7;
      ball.vz = Math.abs(ball.vz) * 0.55;
      hitPost = true;
    }
  }

  // Keep ball in playable arena (crisp arcade cushion on endlines/touchlines outside goal)
  if (ball.y < PITCH.y + PHYSICS.ballRadius) {
    ball.y = PITCH.y + PHYSICS.ballRadius;
    ball.vy = Math.abs(ball.vy) * 0.72;
  } else if (ball.y > PITCH.y + PITCH.h - PHYSICS.ballRadius) {
    ball.y = PITCH.y + PITCH.h - PHYSICS.ballRadius;
    ball.vy = -Math.abs(ball.vy) * 0.72;
  }

  if (!inGoalMouthY || !underCrossbar) {
    if (ball.x < PITCH.x + PHYSICS.ballRadius) {
      ball.x = PITCH.x + PHYSICS.ballRadius;
      ball.vx = Math.abs(ball.vx) * 0.68;
    } else if (ball.x > PITCH.x + PITCH.w - PHYSICS.ballRadius) {
      ball.x = PITCH.x + PITCH.w - PHYSICS.ballRadius;
      ball.vx = -Math.abs(ball.vx) * 0.68;
    }
  }

  recordTrail(ball);
  return { goalScored: null, hitPost };
}

function recordTrail(ball) {
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 260) {
    ball.trail.push({ x: ball.x, y: ball.y, z: ball.z, alpha: 0.65 });
    if (ball.trail.length > 10) ball.trail.shift();
  } else if (ball.trail.length > 0) {
    ball.trail.shift();
  }
  for (const pt of ball.trail) pt.alpha *= 0.86;
}

/**
 * Resolves player-player separation and ball pickup / tackling.
 */
export function resolvePlayerCollisions(players, ball, onSteal) {
  // Player-to-player soft separation
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minD = PHYSICS.playerRadius * 2;
      if (dist < minD && dist > 0.001) {
        const push = (minD - dist) * 0.5;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }

  // Ball pickup / tackle steal (only when ball is below chest height)
  if (ball.z > 28) return;
  const currentOwner = ball.ownerId ? players.find((p) => p.id === ball.ownerId) : null;

  for (const p of players) {
    if (p.stunTimer > 0 || p.kickTimer > 0) continue;
    const dist = Math.hypot(ball.x - p.x, ball.y - p.y);
    const reach = p.tackleTimer > 0 ? PHYSICS.playerRadius + PHYSICS.ballRadius + 10 : PHYSICS.playerRadius + PHYSICS.ballRadius + 4;
    if (dist <= reach) {
      if (!currentOwner) {
        ball.ownerId = p.id;
        ball.lastTouchTeam = p.team;
        ball.lastTouchPlayerId = p.id;
        return;
      }
      if (currentOwner.team !== p.team && (p.tackleTimer > 0 || Math.random() < 0.09)) {
        currentOwner.stunTimer = p.tackleTimer > 0 ? 0.55 : 0.25;
        ball.ownerId = p.id;
        ball.lastTouchTeam = p.team;
        ball.lastTouchPlayerId = p.id;
        if (onSteal) onSteal(p);
        return;
      }
    }
  }
}

/**
 * Kicks the ball with directional velocity and optional loft (z-velocity).
 */
export function kickBall(ball, player, dirX, dirY, speed, loft = 0) {
  const len = Math.hypot(dirX, dirY) || 1;
  const nx = dirX / len;
  const ny = dirY / len;
  ball.ownerId = null;
  ball.vx = nx * speed;
  ball.vy = ny * speed;
  ball.vz = loft;
  ball.lastTouchTeam = player.team;
  ball.lastTouchPlayerId = player.id;
  player.facing = Math.atan2(ny, nx);
  player.kickTimer = 0.18;
}
