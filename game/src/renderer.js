import { CANVAS_HEIGHT, CANVAS_WIDTH, MATCH, PHYSICS, PITCH, TACTICS, TEAMS } from './constants.js';

/**
 * Renders the floodlit stadium, crowd, pitch markings, 3D goals, players, ball, and broadcast HUD.
 */
export class PitchRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  render(state) {
    const ctx = this.ctx;
    ctx.save();

    // Subtle camera shake on goals and post clangs
    if (state.shake > 0.2) {
      const sx = (Math.random() - 0.5) * state.shake;
      const sy = (Math.random() - 0.5) * state.shake;
      ctx.translate(sx, sy);
    }

    this.drawStadium(ctx, state);
    this.drawPitch(ctx);
    this.drawGoal(ctx, 'left', state.netImpulse.left, state.time);
    this.drawGoal(ctx, 'right', state.netImpulse.right, state.time);
    this.drawPassAndShotGuides(ctx, state);
    this.drawEntities(ctx, state);
    this.drawFloodlights(ctx);
    this.drawConfetti(ctx, state.confetti);
    this.drawScoreboard(ctx, state);
    this.drawOverlays(ctx, state);

    ctx.restore();
  }

  drawStadium(ctx, state) {
    // Dark stadium bowl
    ctx.fillStyle = '#09131f';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Concrete track / apron around pitch
    ctx.fillStyle = '#142233';
    roundRect(ctx, PITCH.x - 46, PITCH.y - 24, PITCH.w + 92, PITCH.h + 48, 18);
    ctx.fill();

    // Perimeter advertising boards (original fictional sponsors)
    ctx.fillStyle = '#0c1828';
    ctx.fillRect(PITCH.x, PITCH.y - 14, PITCH.w, 10);
    ctx.fillRect(PITCH.x, PITCH.y + PITCH.h + 4, PITCH.w, 10);

    const boards = ['PITCHCRAFT CUP', 'SOLARIS ENERGY', 'TIDEWATER PORT', 'FLOODLIGHT ARENA', 'APEX BOOTS'];
    ctx.font = '700 8px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 8; i++) {
      const bx = PITCH.x + (i + 0.5) * (PITCH.w / 8);
      ctx.fillStyle = i % 2 === 0 ? '#1e3a5f' : '#2a1c2e';
      ctx.fillRect(PITCH.x + i * (PITCH.w / 8) + 2, PITCH.y - 13, PITCH.w / 8 - 4, 8);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(boards[i % boards.length], bx, PITCH.y - 9);
    }

    // Animated crowd spectators
    const excitement = state.crowdExcitement;
    for (const s of state.crowd) {
      const bounce = Math.sin(state.time * (3.5 + excitement * 9) + s.phase) * (0.8 + excitement * 4.5);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y - Math.max(0, bounce), s.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.arc(s.x - 0.8, s.y - Math.max(0, bounce) - 0.8, s.size * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawPitch(ctx) {
    // Mowed grass alternating stripes
    const stripes = 12;
    const stripeW = PITCH.w / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#1b6e39' : '#1f7a40';
      ctx.fillRect(PITCH.x + i * stripeW, PITCH.y, stripeW + 0.5, PITCH.h);
    }

    // Subtle pitch border grass
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.86)';
    ctx.lineWidth = 2.4;

    // Outer boundary
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);

    // Halfway line & center circle
    const midX = PITCH.x + PITCH.w / 2;
    const midY = PITCH.y + PITCH.h / 2;
    ctx.beginPath();
    ctx.moveTo(midX, PITCH.y);
    ctx.lineTo(midX, PITCH.y + PITCH.h);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(midX, midY, PITCH.centerRadius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(midX, midY, 4, 0, Math.PI * 2);
    ctx.fill();

    // Left & Right penalty areas + 6-yard boxes + penalty spots + arcs
    for (const side of [-1, 1]) {
      const isLeft = side === -1;
      const gx = isLeft ? PITCH.x : PITCH.x + PITCH.w;
      const dir = isLeft ? 1 : -1;

      // Penalty box
      ctx.strokeRect(isLeft ? gx : gx - PITCH.penaltyW, midY - PITCH.penaltyH / 2, PITCH.penaltyW, PITCH.penaltyH);
      // Six-yard box
      ctx.strokeRect(isLeft ? gx : gx - PITCH.sixYardW, midY - PITCH.sixYardH / 2, PITCH.sixYardW, PITCH.sixYardH);

      // Penalty spot
      const spotX = gx + dir * PITCH.penaltySpotDist;
      ctx.beginPath();
      ctx.arc(spotX, midY, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Penalty arc
      ctx.beginPath();
      if (isLeft) {
        ctx.arc(spotX, midY, 64, -0.68, 0.68);
      } else {
        ctx.arc(spotX, midY, 64, Math.PI - 0.68, Math.PI + 0.68);
      }
      ctx.stroke();
    }

    // Corner arcs & flags
    const corners = [
      { x: PITCH.x, y: PITCH.y, a0: 0, a1: Math.PI / 2 },
      { x: PITCH.x + PITCH.w, y: PITCH.y, a0: Math.PI / 2, a1: Math.PI },
      { x: PITCH.x + PITCH.w, y: PITCH.y + PITCH.h, a0: Math.PI, a1: Math.PI * 1.5 },
      { x: PITCH.x, y: PITCH.y + PITCH.h, a0: Math.PI * 1.5, a1: Math.PI * 2 },
    ];
    for (const c of corners) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, PITCH.cornerRadius, c.a0, c.a1);
      ctx.stroke();

      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(c.x, c.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawGoal(ctx, side, ripple, time) {
    const isLeft = side === 'left';
    const xLine = isLeft ? PITCH.x : PITCH.x + PITCH.w;
    const xBack = isLeft ? xLine - PITCH.goalDepth : xLine + PITCH.goalDepth;
    const yTop = PITCH.y + PITCH.h / 2 - PITCH.goalWidth / 2;
    const yBot = PITCH.y + PITCH.h / 2 + PITCH.goalWidth / 2;
    const wave = ripple > 0.01 ? Math.sin(time * 26) * ripple * 7 : 0;

    ctx.save();
    // Net background
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.beginPath();
    ctx.moveTo(xLine, yTop);
    ctx.lineTo(xBack + wave, yTop + 6);
    ctx.lineTo(xBack + wave, yBot - 6);
    ctx.lineTo(xLine, yBot);
    ctx.closePath();
    ctx.fill();

    // Net mesh lines
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 5; i++) {
      const t = i / 6;
      const ny = yTop + t * PITCH.goalWidth;
      ctx.beginPath();
      ctx.moveTo(xLine, ny);
      ctx.lineTo(xBack + wave, ny);
      ctx.stroke();
    }
    for (let i = 1; i <= 3; i++) {
      const t = i / 4;
      const nx = xLine + (xBack + wave - xLine) * t;
      ctx.beginPath();
      ctx.moveTo(nx, yTop + t * 6);
      ctx.lineTo(nx, yBot - t * 6);
      ctx.stroke();
    }

    // Goal frame & posts
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(xLine, yTop);
    ctx.lineTo(xBack + wave, yTop + 6);
    ctx.lineTo(xBack + wave, yBot - 6);
    ctx.lineTo(xLine, yBot);
    ctx.stroke();

    for (const py of [yTop, yBot]) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(xLine, py, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawPassAndShotGuides(ctx, state) {
    const active = state.players.find((p) => p.id === state.activePlayerId);
    if (!active) return;

    // Active player ring
    ctx.save();
    ctx.strokeStyle = state.ball.ownerId === active.id ? '#ffd166' : '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(active.x, active.y, PHYSICS.playerRadius + 7, 0, Math.PI * 2);
    ctx.stroke();

    // Pass target reticle & shot power arc when active player holds ball
    if (state.ball.ownerId === active.id) {
      const charge = state.shotCharge;
      if (charge > 0.02) {
        ctx.strokeStyle = charge > 0.7 ? '#ef4444' : '#facc15';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(active.x, active.y, PHYSICS.playerRadius + 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge);
        ctx.stroke();
      }
      if (state.passTargetId) {
        const mate = state.players.find((p) => p.id === state.passTargetId);
        if (mate) {
          ctx.setLineDash([5, 5]);
          ctx.strokeStyle = 'rgba(255, 209, 102, 0.5)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(active.x, active.y);
          ctx.lineTo(mate.x, mate.y);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.strokeStyle = 'rgba(255, 209, 102, 0.85)';
          ctx.beginPath();
          ctx.arc(mate.x, mate.y, PHYSICS.playerRadius + 5, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  drawEntities(ctx, state) {
    // Draw players sorted by Y for clean overlap
    const sorted = [...state.players].sort((a, b) => a.y - b.y);
    for (const p of sorted) {
      this.drawPlayer(ctx, p, p.id === state.activePlayerId);
    }
    this.drawBall(ctx, state.ball);
  }

  drawPlayer(ctx, p, isActive) {
    const kit = TEAMS[p.team];
    const primary = p.role === 'GK' ? kit.gkPrimary : kit.primary;
    const secondary = p.role === 'GK' ? kit.gkSecondary : kit.secondary;

    ctx.save();
    ctx.translate(p.x, p.y);

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 10, PHYSICS.playerRadius * 0.95, PHYSICS.playerRadius * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();

    // Animated boots/stride
    const stride = Math.sin(p.stridePhase) * 4.5;
    ctx.save();
    ctx.rotate(p.facing);
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.ellipse(stride + 3, -6, 5, 3, 0, 0, Math.PI * 2);
    ctx.ellipse(-stride + 3, 6, 5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Jersey body
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.arc(0, 0, PHYSICS.playerRadius, 0, Math.PI * 2);
    ctx.fill();

    // Kit sash / trim
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, PHYSICS.playerRadius - 2, -0.8, 0.8);
    ctx.stroke();

    ctx.strokeStyle = p.stunTimer > 0 ? '#94a3b8' : '#0f172a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, PHYSICS.playerRadius, 0, Math.PI * 2);
    ctx.stroke();

    // Jersey number
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 11px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), 0, 0.5);

    // Stamina mini-bar for active player
    if (isActive) {
      const bw = 28;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(-bw / 2, -PHYSICS.playerRadius - 10, bw, 4);
      ctx.fillStyle = p.stamina > 35 ? '#22c55e' : '#ef4444';
      ctx.fillRect(-bw / 2, -PHYSICS.playerRadius - 10, bw * (p.stamina / 100), 4);
    }

    ctx.restore();
  }

  drawBall(ctx, ball) {
    // Speed trail
    for (let i = 0; i < ball.trail.length; i++) {
      const pt = ball.trail[i];
      const r = PHYSICS.ballRadius * (0.55 + (i / ball.trail.length) * 0.45);
      ctx.fillStyle = `rgba(255, 235, 130, ${pt.alpha * 0.65})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y - pt.z * 0.55, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ground shadow offset by height z
    const shadowScale = Math.max(0.45, 1 - ball.z / 220);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(ball.x + ball.z * 0.14, ball.y + 4 + ball.z * 0.08, PHYSICS.ballRadius * shadowScale, PHYSICS.ballRadius * 0.6 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Elevated ball position & perspective scale
    const drawY = ball.y - ball.z * 0.55;
    const r = PHYSICS.ballRadius * (1 + Math.min(0.45, ball.z / 220));

    ctx.save();
    ctx.translate(ball.x, drawY);
    ctx.rotate(ball.angle);

    // White leather sphere
    const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.75, '#e2e8f0');
    grad.addColorStop(1, '#94a3b8');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Classic pentagon panels so spin & speed read clearly
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
    for (let k = 0; k < 5; k++) {
      const a = (k * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72, r * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  drawFloodlights(ctx) {
    const corners = [
      [0, 0],
      [CANVAS_WIDTH, 0],
      [0, CANVAS_HEIGHT],
      [CANVAS_WIDTH, CANVAS_HEIGHT],
    ];
    for (const [cx, cy] of corners) {
      const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, 340);
      g.addColorStop(0, 'rgba(224, 242, 254, 0.14)');
      g.addColorStop(1, 'rgba(224, 242, 254, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    }
  }

  drawConfetti(ctx, confetti) {
    for (const c of confetti) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }
  }

  drawScoreboard(ctx, state) {
    const cx = CANVAS_WIDTH / 2;
    const y = 14;
    const w = 520;
    const h = 42;

    ctx.save();
    ctx.fillStyle = 'rgba(10, 17, 29, 0.92)';
    roundRect(ctx, cx - w / 2, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Home badge
    ctx.fillStyle = TEAMS.home.primary;
    roundRect(ctx, cx - w / 2 + 8, y + 7, 132, 28, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 13px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(TEAMS.home.name, cx - w / 2 + 74, y + 21);

    // Away badge
    ctx.fillStyle = TEAMS.away.primary;
    roundRect(ctx, cx + w / 2 - 140, y + 7, 132, 28, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(TEAMS.away.name, cx + w / 2 - 74, y + 21);

    // Score
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 22px "Segoe UI", sans-serif';
    ctx.fillText(`${state.score.home}  -  ${state.score.away}`, cx - 44, y + 22);

    // Match Clock & Half
    const totalSec = Math.min(90 * 60, Math.floor((state.matchClock / (MATCH.halfDurationSec * 2)) * 90 * 60));
    const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const secs = String(totalSec % 60).padStart(2, '0');
    const halfLabel = state.phase === 'fulltime' ? 'FULL TIME' : state.half === 1 ? '1ST HALF' : '2ND HALF';

    ctx.fillStyle = '#1e293b';
    roundRect(ctx, cx + 18, y + 6, 94, 30, 6);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.font = '800 14px "Segoe UI", sans-serif';
    ctx.fillText(`${mins}:${secs}`, cx + 65, y + 16);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 8px "Segoe UI", sans-serif';
    ctx.fillText(halfLabel, cx + 65, y + 29);

    // Tactic pill on left
    const tactic = TACTICS[state.tacticIndex] ?? TACTICS[0];
    ctx.fillStyle = 'rgba(10, 17, 29, 0.88)';
    roundRect(ctx, PITCH.x, y + 4, 150, 32, 8);
    ctx.fill();
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 9px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('TACTIC [1-3]', PITCH.x + 12, y + 14);
    ctx.fillStyle = '#38bdf8';
    ctx.font = '800 11px "Segoe UI", sans-serif';
    ctx.fillText(tactic.label, PITCH.x + 12, y + 27);

    // Possession pill on right
    const totalPoss = Math.max(1, state.stats.homePoss + state.stats.awayPoss);
    const homePct = Math.round((state.stats.homePoss / totalPoss) * 100);
    ctx.fillStyle = 'rgba(10, 17, 29, 0.88)';
    roundRect(ctx, PITCH.x + PITCH.w - 170, y + 4, 170, 32, 8);
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 10px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`POSSESSION  ${homePct}% - ${100 - homePct}%`, PITCH.x + PITCH.w - 85, y + 20);

    ctx.restore();
  }

  drawOverlays(ctx, state) {
    const cx = CANVAS_WIDTH / 2;
    const cy = CANVAS_HEIGHT / 2;

    if (state.phase === 'goal') {
      const team = TEAMS[state.lastScorerTeam] ?? TEAMS.home;
      ctx.save();
      ctx.fillStyle = 'rgba(8, 15, 28, 0.86)';
      roundRect(ctx, cx - 230, cy - 68, 460, 136, 16);
      ctx.fill();
      ctx.strokeStyle = team.primary;
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = '#ffd166';
      ctx.font = '900 44px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GOAL!', cx, cy - 12);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 18px "Segoe UI", sans-serif';
      ctx.fillText(`${team.name} SCORES!`, cx, cy + 28);
      ctx.restore();
    } else if (state.phase === 'halftime') {
      ctx.save();
      ctx.fillStyle = 'rgba(8, 15, 28, 0.84)';
      roundRect(ctx, cx - 190, cy - 52, 380, 104, 14);
      ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.font = '900 28px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('HALF TIME', cx, cy - 6);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '700 15px "Segoe UI", sans-serif';
      ctx.fillText(`${TEAMS.home.short} ${state.score.home} - ${state.score.away} ${TEAMS.away.short}`, cx, cy + 26);
      ctx.restore();
    } else if (state.phase === 'fulltime') {
      this.drawFullTimeModal(ctx, state, cx, cy);
    } else if (state.phase === 'menu') {
      this.drawMenuModal(ctx, cx, cy);
    }
  }

  drawMenuModal(ctx, cx, cy) {
    ctx.save();
    ctx.fillStyle = 'rgba(6, 12, 22, 0.82)';
    roundRect(ctx, cx - 260, cy - 120, 520, 240, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = '900 34px "Segoe UI", sans-serif';
    ctx.fillText('PITCHCRAFT: FLOODLIGHT CUP', cx, cy - 56);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 15px "Segoe UI", sans-serif';
    ctx.fillText('5v5 Tactical Arcade Soccer  |  Solaris FC vs Tidewater', cx, cy - 20);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 13px "Segoe UI", sans-serif';
    ctx.fillText('Shape attacks with passes (E), through-balls (F), and lofted shots (Space / Click)', cx, cy + 14);

    ctx.fillStyle = '#e03e36';
    roundRect(ctx, cx - 120, cy + 44, 240, 44, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 16px "Segoe UI", sans-serif';
    ctx.fillText('PRESS ENTER OR CLICK TO KICK OFF', cx, cy + 71);
    ctx.restore();
  }

  drawFullTimeModal(ctx, state, cx, cy) {
    const winner =
      state.score.home > state.score.away
        ? `${TEAMS.home.name} WINS!`
        : state.score.away > state.score.home
          ? `${TEAMS.away.name} WINS!`
          : 'DRAW AFTER FULL TIME';

    const totalPoss = Math.max(1, state.stats.homePoss + state.stats.awayPoss);
    const homePoss = Math.round((state.stats.homePoss / totalPoss) * 100);

    ctx.save();
    ctx.fillStyle = 'rgba(7, 13, 24, 0.92)';
    roundRect(ctx, cx - 240, cy - 150, 480, 300, 18);
    ctx.fill();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = '900 28px "Segoe UI", sans-serif';
    ctx.fillText('FULL TIME', cx, cy - 110);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 20px "Segoe UI", sans-serif';
    ctx.fillText(`${TEAMS.home.name}  ${state.score.home} - ${state.score.away}  ${TEAMS.away.name}`, cx, cy - 72);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 14px "Segoe UI", sans-serif';
    ctx.fillText(winner, cx, cy - 44);

    const rows = [
      ['POSSESSION', `${homePoss}%`, `${100 - homePoss}%`],
      ['SHOTS', String(state.stats.homeShots), String(state.stats.awayShots)],
      ['PASSES', String(state.stats.homePasses), String(state.stats.awayPasses)],
    ];
    ctx.font = '700 14px "Segoe UI", sans-serif';
    rows.forEach(([label, hv, av], idx) => {
      const ry = cy - 4 + idx * 32;
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(hv, cx - 120, ry);
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(label, cx, ry);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(av, cx + 120, ry);
    });

    ctx.fillStyle = '#16a34a';
    roundRect(ctx, cx - 150, cy + 92, 300, 40, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 14px "Segoe UI", sans-serif';
    ctx.fillText('PRESS ENTER / CLICK TO PLAY AGAIN', cx, cy + 117);
    ctx.restore();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
