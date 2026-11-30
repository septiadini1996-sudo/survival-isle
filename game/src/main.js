// EMBER ISLE — boot, input and the game loop. The rules live in survival.js,
// the world in world.js, the drawing in render.js and ui.js; this file only
// wires them together and steps them at a fixed 60 Hz.
import { Renderer } from './render.js';
import { createPlayer, stepPlayer, cameraFor } from './player.js';
import {
  createGame, startGame, stepGame, gather, eatBerry, craft, lightOf,
  SCREEN_TITLE, SCREEN_PLAY, SCREEN_OVER, SCREEN_WIN,
} from './survival.js';
import { buildHud, showTitle, showEnd, updateHud } from './ui.js';
import { playSound, ensureAudio } from './audio.js';
import { setupShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || '7');
const shot = params.get('shot');

const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const game = createGame(seed);
const player = createPlayer();
const ui = buildHud(document.getElementById('app'));
const world = game.world;

let best = 0;
try { best = Number(localStorage.getItem('ember-isle-best') || '0'); } catch { best = 0; }

if (shot) {
  setupShot(game, player, shot);
  if (shot !== 'start') game.screen = SCREEN_PLAY;
  renderer.rebuildStatics(world, 0);
  updateHud(ui, game, player);
  if (shot === 'start') {
    // The cover keeps the title card: name + briefing + world behind it.
    showTitle(ui, 0);
  } else {
    ui.overlay.classList.add('hidden');
  }
  if (shot === 'signal') {
    // The rescue banner belongs on the signal frame, above the HUD.
    ui.threat.textContent = '🚨 SIGNAL LIT — RESCUE COMING AT DAWN';
    ui.threat.classList.remove('hidden');
  }
  window.__shotReady = true;
} else {
  showTitle(ui, best);
  renderer.rebuildStatics(world, 0);
}

let time = 0;
let last = performance.now();
let acc = 0;
const STEP = 1 / 60;
let needsRebuild = false;

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  time += dt;
  if (!shot) {
    acc += dt;
    let guard = 0;
    while (acc >= STEP && guard < 5) {
      acc -= STEP;
      guard += 1;
      const input = readKeys();
      stepPlayer(player, input, STEP);
      stepGame(game, player, STEP);
      if (needsRebuild) {
        renderer.rebuildStatics(world, time);
        needsRebuild = false;
      }
      if (game.screen === SCREEN_OVER || game.screen === SCREEN_WIN) {
        if (!frame.ended) {
          frame.ended = true;
          const won = game.screen === SCREEN_WIN;
          if (won && game.score > best) {
            best = Math.floor(game.score);
            try { localStorage.setItem('ember-isle-best', String(best)); } catch { /* private mode */ }
          }
          showEnd(ui, game, won);
          playSound(won ? 'win' : 'lose');
        }
        break;
      }
    }
    updateHud(ui, game, player);
  }
  const light = lightOf(game);
  renderer.render(cameraFor(player), light, world, player, time);
  requestAnimationFrame(frame);
}

// ---------- input: keyboard, mouse orbit, touch ----------
const keys = new Set();
let dragging = false;
let lastX = 0;
let lastY = 0;
let joy = null; // {x, y} in -1..1 from the touch joystick

function readKeys() {
  const f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  const s = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
  if (joy) return { forward: -joy.y, strafe: joy.x, sprint: false };
  return { forward: f, strafe: s, sprint };
}

function tryGather() {
  const sound = gather(game, player);
  if (sound) {
    playSound(sound);
    needsRebuild = true;
    if (sound === 'fell' || sound === 'mine' || sound === 'pick') updateHud(ui, game, player);
  }
}

function tryCraft(kind) {
  const sound = craft(game, player, kind);
  if (sound) {
    playSound(sound);
    needsRebuild = true;
  }
}

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  keys.add(e.code);
  if (game.screen !== SCREEN_PLAY) return;
  if (e.code === 'KeyE') tryGather();
  if (e.code === 'KeyQ') { const s = eatBerry(game, player); if (s) playSound(s); }
  if (e.code === 'Digit1') tryCraft('campfire');
  if (e.code === 'Digit2') tryCraft('shelter');
  if (e.code === 'Digit3') tryCraft('signal');
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

canvas.addEventListener('mousedown', (e) => {
  dragging = true;
  lastX = e.clientX;
  lastY = e.clientY;
  ensureAudio();
});
window.addEventListener('mousemove', (e) => {
  if (!dragging) return;
  player.camYaw -= (e.clientX - lastX) * 0.005;
  player.camPitch = Math.max(0.12, Math.min(1.1, player.camPitch + (e.clientY - lastY) * 0.004));
  lastX = e.clientX;
  lastY = e.clientY;
});
window.addEventListener('mouseup', (e) => {
  if (dragging && Math.abs(e.clientX - lastX) < 4 && Math.abs(e.clientY - lastY) < 4 && game.screen === SCREEN_PLAY) {
    tryGather();
  }
  dragging = false;
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  player.camDist = Math.max(6, Math.min(15, player.camDist + Math.sign(e.deltaY) * 1.2));
}, { passive: false });

ui.big.addEventListener('click', () => {
  ensureAudio();
  playSound('click');
  if (game.screen === SCREEN_TITLE) {
    startGame(game);
    ui.overlay.classList.add('hidden');
  } else {
    window.location.reload();
  }
});
for (const kind of ['campfire', 'shelter', 'signal']) {
  ui.craftBtns[kind].addEventListener('click', () => tryCraft(kind));
}
ui.prompt.addEventListener('click', tryGather);
ui.actBtns.gather.addEventListener('click', tryGather);
ui.actBtns.eat.addEventListener('click', () => { const s = eatBerry(game, player); if (s) playSound(s); });
ui.actBtns.craft.addEventListener('click', () => tryCraft('campfire'));

// Touch joystick: drag the knob, the player walks that way.
let stickId = null;
ui.stick.addEventListener('touchstart', (e) => {
  e.preventDefault();
  stickId = e.changedTouches[0].identifier;
}, { passive: false });
window.addEventListener('touchmove', (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier !== stickId) continue;
    const rect = ui.stick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = (t.clientX - cx) / (rect.width / 2);
    let dy = (t.clientY - cy) / (rect.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    joy = { x: dx, y: dy };
    ui.knob.style.transform = `translate(${dx * 28}px, ${dy * 28}px)`;
  }
}, { passive: false });
window.addEventListener('touchend', (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === stickId) {
      stickId = null;
      joy = null;
      ui.knob.style.transform = 'translate(0, 0)';
    }
  }
});

// Keep the canvas the size of the window.
function resize() {
  renderer.resize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', resize);
resize();

requestAnimationFrame(frame);
