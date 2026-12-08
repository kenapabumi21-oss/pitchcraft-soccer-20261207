import { SoundEngine } from './audio.js';
import { InputController } from './controls.js';
import { SoccerMatch } from './game.js';
import { PitchRenderer } from './renderer.js';

const canvas = document.getElementById('pitch-canvas');
const sound = new SoundEngine();
const input = new InputController(canvas);
const match = new SoccerMatch(sound, input);
const renderer = new PitchRenderer(canvas);

// Wire shot release callback
input.onAction = (type, charge) => {
  if (type !== 'release_shot' || match.phase !== 'playing') return;
  const active = match.players.find((p) => p.id === match.activePlayerId);
  input.fireShot(active, match.ball, charge, {
    onKick: (pwr) => sound.playKick(pwr),
    onShot: (team) => {
      if (team === 'home') match.stats.homeShots++;
      else match.stats.awayShots++;
      match.crowdExcitement = Math.max(match.crowdExcitement, 0.45);
    },
  });
};

// Click on canvas during menu or fulltime starts/restarts match
canvas.addEventListener('click', () => {
  sound.unlock();
  if (match.phase === 'menu' || match.phase === 'fulltime') {
    match.resetMatch(false);
    sound.playWhistle('short');
  }
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM') sound.toggleMute();
});

// Deterministic screenshot scenario hook (?shot=action|goal|loft|fulltime)
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  match.applyScenario(shot);
  renderer.render(match.getRenderState());
} else {
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    match.update(dt);
    renderer.render(match.getRenderState());
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
