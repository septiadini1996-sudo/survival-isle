// EMBER ISLE — the HUD: DOM overlays with big quantified text, so every
// screenshot reads at a glance even shrunk to a contact-sheet cell. The canvas
// draws the world; this file draws the information.
import { CRAFT, SCORE, CLOCK } from './config.js';
import { missionOf, formatClock, clockOf, scoreBreakdown } from './survival.js';

function el(tag, cls, parent) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (parent) parent.appendChild(node);
  return node;
}

function barFill(bar, frac, label) {
  bar.style.width = `${Math.max(0, Math.min(100, frac * 100))}%`;
  bar.textContent = label;
}

export function buildHud(root) {
  const hud = el('div', 'hud', root);

  const top = el('div', 'topbar', hud);
  const day = el('div', 'day', top);
  const clock = el('div', 'clock', top);
  const score = el('div', 'score', top);

  const stats = el('div', 'stats', hud);
  const statRow = (name, cls) => {
    const row = el('div', `stat ${cls}`, stats);
    el('div', 'stat-name', row).textContent = name;
    const track = el('div', 'track', row);
    const fill = el('div', 'fill', track);
    return fill;
  };
  const hp = statRow('❤ HEALTH', 'hp');
  const hunger = statRow('🍖 HUNGER', 'hunger');
  const stamina = statRow('⚡ STAMINA', 'stamina');

  const inv = el('div', 'inventory', hud);
  const chips = {};
  for (const [key, label] of [['wood', '🪵 WOOD'], ['stone', '🪨 STONE'], ['berries', '🫐 BERRIES']]) {
    const chip = el('div', 'chip', inv);
    chip.innerHTML = `<span class="chip-label">${label}</span> <span class="chip-num" data-k="${key}">0</span>`;
    chips[key] = chip.querySelector('.chip-num');
  }

  const mission = el('div', 'mission', hud);
  el('div', 'mission-title', mission).textContent = '🎯 MISSION — GET RESCUED';
  const missionList = el('div', 'mission-list', mission);

  const threat = el('div', 'threat hidden', hud);
  const feed = el('div', 'feed', hud);
  const prompt = el('div', 'prompt hidden', hud);
  const hint = el('div', 'hint', hud);
  hint.innerHTML = 'WASD move · SHIFT sprint · E gather · Q eat berry · 1/2/3 craft · drag mouse to look';

  const craftBar = el('div', 'craftbar', hud);
  const craftBtns = {};
  for (const kind of ['campfire', 'shelter', 'signal']) {
    const recipe = CRAFT[kind];
    const btn = el('button', 'craft-btn', craftBar);
    btn.dataset.kind = kind;
    btn.innerHTML = `<b>[${recipe.key}] ${recipe.name}</b><span>${recipe.wood}🪵 ${recipe.stone}🪨</span>`;
    craftBtns[kind] = btn;
  }

  // Touch controls: a joystick on the left, action buttons on the right.
  const touch = el('div', 'touch hidden', hud);
  const stick = el('div', 'stick', touch);
  const knob = el('div', 'knob', stick);
  const actBtns = {};
  for (const [key, label] of [['gather', '⛏ GATHER'], ['eat', '🫐 EAT'], ['craft', '🔥 CRAFT']]) {
    const b = el('button', 'act-btn', touch);
    b.textContent = label;
    b.dataset.act = key;
    actBtns[key] = b;
  }
  if ('ontouchstart' in window) touch.classList.remove('hidden');

  // Title / end overlays.
  const overlay = el('div', 'overlay', root);
  const card = el('div', 'card', overlay);
  const title = el('h1', 'game-title', card);
  const sub = el('p', 'game-sub', card);
  const brief = el('div', 'brief', card);
  const big = el('button', 'big-btn', card);
  const scores = el('div', 'scores hidden', card);

  return {
    hud, day, clock, score, hp, hunger, stamina, chips, missionList, threat,
    feed, prompt, craftBtns, touch, stick, knob, actBtns, overlay, card, title,
    sub, brief, big, scores,
  };
}

export function showTitle(ui, best) {
  const u = ui;
  u.overlay.classList.remove('hidden');
  u.title.textContent = 'EMBER ISLE';
  u.sub.textContent = 'Washed ashore. Survive 3 nights. Build the signal. Get rescued.';
  u.brief.innerHTML = `
    <div>🌲 Chop trees → <b>WOOD</b> &nbsp; 🪨 Mine rocks → <b>STONE</b> &nbsp; 🫐 Pick bushes → <b>BERRIES</b></div>
    <div>🔥 <b>[1] CAMPFIRE</b> 6🪵 3🪨 — warmth, light, wolves keep away</div>
    <div>⛺ <b>[2] SHELTER</b> 10🪵 — rest, hunger drains half as fast</div>
    <div>🚨 <b>[3] SIGNAL FIRE</b> 12🪵 6🪨 — light it, survive to dawn of day 4</div>
    <div>🐺 Wolves hunt at night. Cold bites away from fire. Hunger kills.</div>
    ${best > 0 ? `<div class="best">BEST SCORE: <b>${best.toLocaleString()}</b></div>` : ''}`;
  u.big.textContent = '▶ CLICK TO PLAY';
  u.scores.classList.add('hidden');
}

export function showEnd(ui, game, won) {
  const u = ui;
  u.overlay.classList.remove('hidden');
  const b = scoreBreakdown(game);
  u.title.textContent = won ? '🏝 RESCUED!' : '💀 DID NOT SURVIVE';
  u.sub.textContent = won
    ? `The signal fire was seen. A boat comes at dawn of day ${game.day}.`
    : `The isle kept you on night ${game.day}.`;
  u.brief.innerHTML = won
    ? 'You lived, you built, you were seen. The isle is behind you now.'
    : 'Chop more, craft earlier, stay by the fire after dark.';
  u.big.textContent = '↻ PLAY AGAIN';
  u.scores.classList.remove('hidden');
  u.scores.innerHTML = `
    <div class="score-row"><span>Nights survived</span><b>${b.nights.toLocaleString()}</b></div>
    <div class="score-row"><span>Gathered (${game.gathered})</span><b>${b.gathered.toLocaleString()}</b></div>
    <div class="score-row"><span>Built (${game.crafted})</span><b>${b.crafted.toLocaleString()}</b></div>
    <div class="score-row"><span>Wolves outwitted (${game.wolvesEvaded})</span><b>${b.wolves.toLocaleString()}</b></div>
    <div class="score-row total"><span>SCORE</span><b>${b.total.toLocaleString()}</b></div>`;
}

export function updateHud(ui, game, player) {
  const u = ui;
  const c = clockOf(game);
  u.day.textContent = `DAY ${game.day} / ${CLOCK.nightsToWin + 1}`;
  u.clock.textContent = `${c.label === 'NIGHT' ? '🌙' : '☀️'} ${formatClock(game)}`;
  u.score.textContent = `SCORE ${Math.floor(game.score).toLocaleString()}`;
  barFill(u.hp, game.health / 100, `${Math.ceil(game.health)}`);
  barFill(u.hunger, game.hunger / 100, `${Math.ceil(game.hunger)}`);
  barFill(u.stamina, game.stamina / 100, `${Math.ceil(game.stamina)}`);
  for (const k of ['wood', 'stone', 'berries']) u.chips[k].textContent = game.inventory[k];

  // Mission panel: live progress, checkmarks when done.
  const missions = missionOf(game);
  u.missionList.innerHTML = missions.map((m) => (
    `<div class="mission-row ${m.done ? 'done' : ''}"><span>${m.done ? '✅' : '⬜'}</span><span>${m.text}</span><b>${m.progress}</b></div>`
  )).join('');

  // Threat banner (wolves, cold, starving) — 6 seconds, then it fades.
  if (game.threat) {
    u.threat.textContent = game.threat.text;
    u.threat.classList.remove('hidden');
  } else {
    u.threat.classList.add('hidden');
  }

  // Event feed.
  u.feed.innerHTML = game.feed.map((f) => `<div>${f}</div>`).join('');

  // Gather prompt: what E does right now.
  if (game.target && game.screen === 'play') {
    const names = { tree: 'CHOP TREE', rock: 'MINE ROCK', bush: 'PICK BERRIES' };
    u.prompt.textContent = `[E] ${names[game.target.kind]} — ${game.target.hitsLeft} hit${game.target.hitsLeft > 1 ? 's' : ''} left`;
    u.prompt.classList.remove('hidden');
  } else {
    u.prompt.classList.add('hidden');
  }

  // Craft buttons: show cost, grey out what the player cannot afford.
  for (const kind of ['campfire', 'shelter', 'signal']) {
    const recipe = CRAFT[kind];
    const afford = game.inventory.wood >= recipe.wood && game.inventory.stone >= recipe.stone;
    u.craftBtns[kind].classList.toggle('afford', afford);
    u.craftBtns[kind].classList.toggle('cant', !afford);
  }

  // Night vignette on the HUD so the frame reads "night" even at thumbnail size.
  u.hud.classList.toggle('night', game.isNight);
  void player;
  void SCORE;
}
