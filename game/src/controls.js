import { CANVAS_HEIGHT, CANVAS_WIDTH, PHYSICS, PITCH } from './constants.js';
import { findBestPassTarget, steerPlayer, triggerTackle } from './ai.js';
import { kickBall } from './physics.js';

/**
 * Keyboard and mouse controller for the active human-controlled player.
 */
export class InputController {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = { x: CANVAS_WIDTH * 0.7, y: CANVAS_HEIGHT * 0.5, active: false };
    this.shotCharge = 0;
    this.chargingShot = false;
    this.justPressed = new Set();
    this.onAction = null;

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) {
        e.preventDefault();
      }
      if (!this.keys.has(e.code)) this.justPressed.add(e.code);
      this.keys.add(e.code);
      if (e.code === 'Space') this.chargingShot = true;
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'Space' && this.chargingShot) {
        this.chargingShot = false;
        if (this.onAction) this.onAction('release_shot', this.shotCharge);
        this.shotCharge = 0;
      }
    });

    canvas.addEventListener('mousemove', (e) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = ((e.clientX - rect.left) / rect.width) * CANVAS_WIDTH;
      this.mouse.y = ((e.clientY - rect.top) / rect.height) * CANVAS_HEIGHT;
      this.mouse.active = true;
    });

    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        this.chargingShot = true;
      } else if (e.button === 2) {
        this.justPressed.add('MouseRight');
      }
    });

    canvas.addEventListener('mouseup', (e) => {
      if (e.button === 0 && this.chargingShot) {
        this.chargingShot = false;
        if (this.onAction) this.onAction('release_shot', this.shotCharge);
        this.shotCharge = 0;
      }
    });

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  consumePress(code) {
    if (this.justPressed.has(code)) {
      this.justPressed.delete(code);
      return true;
    }
    return false;
  }

  updateActivePlayer(player, players, ball, dt, callbacks) {
    if (!player) return;
    player.tackleTimer = Math.max(0, player.tackleTimer - dt);
    player.tackleCooldown = Math.max(0, player.tackleCooldown - dt);
    player.stunTimer = Math.max(0, player.stunTimer - dt);
    player.kickTimer = Math.max(0, player.kickTimer - dt);

    if (this.chargingShot) {
      this.shotCharge = Math.min(1, this.shotCharge + dt * 1.45);
    }

    if (player.stunTimer > 0) {
      player.vx *= 0.85;
      player.vy *= 0.85;
      player.x += player.vx * dt;
      player.y += player.vy * dt;
      return;
    }

    let moveX = 0;
    let moveY = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveY -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveY += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;

    const wantSprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const hasBall = ball.ownerId === player.id;

    if (moveX !== 0 || moveY !== 0) {
      const len = Math.hypot(moveX, moveY);
      steerPlayer(player, player.x + (moveX / len) * 60, player.y + (moveY / len) * 60, wantSprint, dt, hasBall);
    } else {
      // Decelerate and recover stamina
      player.vx *= Math.pow(PHYSICS.playerFriction, dt * 60);
      player.vy *= Math.pow(PHYSICS.playerFriction, dt * 60);
      player.stamina = Math.min(100, player.stamina + PHYSICS.staminaRecoverPerSec * dt);
      if (this.mouse.active && hasBall) {
        player.facing = Math.atan2(this.mouse.y - player.y, this.mouse.x - player.x);
      }
    }

    // Pass (E or Right Click)
    if ((this.consumePress('KeyE') || this.consumePress('MouseRight')) && hasBall) {
      const target = findBestPassTarget(player, players);
      let dx = Math.cos(player.facing);
      let dy = Math.sin(player.facing);
      let speed = PHYSICS.passMinSpeed;
      if (target) {
        dx = target.x + target.vx * 0.2 - player.x;
        dy = target.y + target.vy * 0.2 - player.y;
        const d = Math.hypot(dx, dy);
        speed = Math.min(PHYSICS.passMaxSpeed, Math.max(PHYSICS.passMinSpeed, d * 1.9));
      }
      kickBall(ball, player, dx, dy, speed, 18);
      if (callbacks?.onPass) callbacks.onPass('home', target?.id);
      if (callbacks?.onKick) callbacks.onKick(0.5);
    }

    // Through-ball / Press Tackle (F)
    if (this.consumePress('KeyF')) {
      if (hasBall) {
        const dx = this.mouse.active ? this.mouse.x - player.x : Math.cos(player.facing);
        const dy = this.mouse.active ? this.mouse.y - player.y : Math.sin(player.facing);
        kickBall(ball, player, dx, dy, PHYSICS.passMaxSpeed, 65);
        if (callbacks?.onPass) callbacks.onPass('home', null);
        if (callbacks?.onKick) callbacks.onKick(0.6);
      } else if (player.tackleCooldown <= 0) {
        const dx = moveX !== 0 || moveY !== 0 ? moveX : ball.x - player.x;
        const dy = moveX !== 0 || moveY !== 0 ? moveY : ball.y - player.y;
        triggerTackle(player, dx, dy);
      }
    }
  }

  fireShot(player, ball, charge, callbacks) {
    if (!player || ball.ownerId !== player.id) return false;
    const goalX = PITCH.x + PITCH.w;
    const goalY = PITCH.y + PITCH.h / 2;
    let dx = this.mouse.active ? this.mouse.x - player.x : goalX - player.x;
    let dy = this.mouse.active ? this.mouse.y - player.y : goalY - player.y;
    if (Math.hypot(dx, dy) < 10) {
      dx = Math.cos(player.facing);
      dy = Math.sin(player.facing);
    }
    const c = Math.max(0.15, Math.min(1, charge));
    const speed = PHYSICS.shotMinSpeed + (PHYSICS.shotMaxSpeed - PHYSICS.shotMinSpeed) * c;
    const loft = 75 + PHYSICS.shotMaxLoft * c;
    kickBall(ball, player, dx, dy, speed, loft);
    if (callbacks?.onShot) callbacks.onShot('home');
    if (callbacks?.onKick) callbacks.onKick(0.7 + c * 0.3);
    return true;
  }
}
