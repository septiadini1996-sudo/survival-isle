// EMBER ISLE — the survival rules: the clock, hunger and cold, wolves,
// gathering, crafting, and the win/lose conditions. No rendering here.
import { CLOCK, STATS, GATHER, CRAFT, WOLF, SCORE, PLAYER } from './config.js';
import { createWorld, nearestResource, heightAt, isLand } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

export function createGame(seed) {
  return {
    seed,
    world: createWorld(seed),
    screen: SCREEN_TITLE,
    day: 1,
    cycleTime: 8, // seconds into the current day (start just after sunrise)
    isNight: false,
    nightColdAt: 0, // seconds spent cold this night
    health: STATS.maxHealth,
    hunger: STATS.maxHunger,
    stamina: STATS.maxStamina,
    inventory: { wood: 0, stone: 0, berries: 3 },
    gathered: 0,
    crafted: 0,
    eaten: 0,
    wolvesEvaded: 0,
    wolvesSpawnedTonight: 0,
    signalLit: false,
    score: 0,
    feed: [], // last actions, newest first (max 5)
    threat: null, // {text, at} — the banner the HUD shows
    target: null, // resource the player can gather right now
    startedAt: 0,
    endedAt: 0,
  };
}

export function cycleLength() {
  return CLOCK.daySeconds + CLOCK.nightSeconds;
}

// 0..1 through the current day (sun) or night (moon); also the clock the HUD shows.
export function clockOf(game) {
  if (!game.isNight) {
    const frac = game.cycleTime / CLOCK.daySeconds;
    return { hour: CLOCK.dawnHour + frac * (CLOCK.duskHour - CLOCK.dawnHour), frac, label: 'DAY' };
  }
  const frac = (game.cycleTime - CLOCK.daySeconds) / CLOCK.nightSeconds;
  return { hour: CLOCK.duskHour + frac * 12, frac, label: 'NIGHT' };
}

export function formatClock(game) {
  const c = clockOf(game);
  let hour = Math.floor(c.hour) % 24;
  const min = Math.floor((c.hour % 1) * 60);
  const hh = String(hour).padStart(2, '0');
  const mm = String(min).padStart(2, '0');
  return `${hh}:${mm}`;
}

// Light for the renderer, from the clock: sun arc, sky, fog, and how dark it is.
export function lightOf(game) {
  const c = clockOf(game);
  if (!game.isNight) {
    const a = Math.PI * (0.08 + c.frac * 0.84); // sun rises east, sets west
    const sunDir = [Math.cos(a), Math.sin(a) * 0.9 + 0.15, 0.25];
    const warmth = Math.abs(c.frac - 0.5) * 2; // golden at dawn and dusk, white at noon
    const sky = [0.45 + warmth * 0.25, 0.68 - warmth * 0.12, 0.92 - warmth * 0.25];
    return {
      sunDir,
      sunCol: [1.0, 0.95 - warmth * 0.1, 0.85 - warmth * 0.2],
      amb: [0.42, 0.44, 0.48],
      sky,
      fog: sky,
      night: 0,
    };
  }
  const a = Math.PI * (0.08 + c.frac * 0.84);
  const moonDir = [Math.cos(a), Math.sin(a) * 0.8 + 0.2, -0.2];
  return {
    sunDir: moonDir,
    sunCol: [0.35, 0.4, 0.6],
    amb: [0.16, 0.17, 0.24],
    sky: [0.05, 0.07, 0.14],
    fog: [0.05, 0.07, 0.14],
    night: 1,
  };
}

function addFeed(game, text) {
  game.feed.unshift(text);
  if (game.feed.length > 5) game.feed.length = 5;
}

function nearFire(game, x, z) {
  for (const f of game.world.campfires) {
    if (f.lit && Math.hypot(f.x - x, f.z - z) < CRAFT.fireWarmRadius) return true;
  }
  return false;
}

function nearShelter(game, x, z) {
  for (const s of game.world.shelters) {
    if (Math.hypot(s.x - x, s.z - z) < CRAFT.shelterRadius) return true;
  }
  return false;
}

function spawnWolves(game, player) {
  const count = WOLF.countPerNight[Math.min(game.day, 3)] || 0;
  game.wolvesSpawnedTonight = count;
  for (let i = 0; i < count; i += 1) {
    const angle = (i / Math.max(1, count)) * Math.PI * 2 + game.day;
    let x = player.x + Math.cos(angle) * WOLF.spawnDistance;
    let z = player.z + Math.sin(angle) * WOLF.spawnDistance;
    // Wolves hunt on land: walk the spawn point back toward the player until dry.
    for (let step = 0; step < 20 && !isLand(x, z); step += 1) {
      x += (player.x - x) * 0.12;
      z += (player.z - z) * 0.12;
    }
    game.world.wolves.push({
      id: game.world.nextWolfId,
      x, z, y: heightAt(x, z),
      yaw: Math.atan2(player.x - x, player.z - z),
      attackAt: 0,
    });
    game.world.nextWolfId += 1;
  }
  if (count > 0) {
    game.threat = { text: `⚠ ${count} WOLF${count > 1 ? 'VES' : ''} IN THE DARK — STAY NEAR FIRE`, at: game.cycleTime };
    addFeed(game, `${count} wolves howl in the dark`);
  }
}

function dawnBreaks(game, player) {
  // Wolves that never caught the player are outwitted: score for each one.
  const fled = game.world.wolves.length;
  game.wolvesEvaded += fled;
  game.score += fled * WOLF.evadeScore;
  game.world.wolves.length = 0;
  game.threat = null;
  if (fled > 0) addFeed(game, `${fled} wolf${fled > 1 ? 'ves' : ''} fled at dawn (+${fled * WOLF.evadeScore})`);
  if (game.day > CLOCK.nightsToWin) {
    // Dawn after the third night: rescue, but only with the signal burning.
    if (game.signalLit) {
      game.screen = SCREEN_WIN;
      game.score += game.day * SCORE.perNight;
      game.endedAt = game.cycleTime;
      addFeed(game, 'RESCUED — the signal fire was seen!');
    } else {
      addFeed(game, 'Dawn of day 4 — build and light the SIGNAL FIRE');
    }
  }
}

export function startGame(game) {
  game.screen = SCREEN_PLAY;
  game.startedAt = 0;
  addFeed(game, 'Washed ashore — survive 3 nights, light the signal');
}

// One fixed step of the rules. `player` is mutated by stepPlayer first.
export function stepGame(game, player, dt) {
  if (game.screen !== SCREEN_PLAY) return;
  game.cycleTime += dt;
  const wasNight = game.isNight;
  if (!wasNight && game.cycleTime >= CLOCK.daySeconds) {
    game.isNight = true;
    game.nightColdAt = 0;
    spawnWolves(game, player);
    addFeed(game, `Night ${game.day} falls — it is cold away from fire`);
  }
  if (wasNight && game.cycleTime >= cycleLength()) {
    game.cycleTime = 0;
    game.isNight = false;
    game.day += 1;
    game.score += SCORE.perNight;
    dawnBreaks(game, player);
    if (game.screen !== SCREEN_PLAY) return;
    addFeed(game, `Day ${game.day} — the sun is up`);
  }

  // Hunger always drains; half as fast by a shelter.
  const sheltered = nearShelter(game, player.x, player.z);
  game.hunger = Math.max(0, game.hunger - (sheltered ? STATS.shelterHungerDrain : STATS.hungerDrain) * dt);
  if (game.hunger <= 0) {
    game.health -= STATS.starveDamage * dt;
    if (game.threat === null) game.threat = { text: '⚠ STARVING — EAT BERRIES (Q)', at: game.cycleTime };
  }
  // Cold nights: health drains away from fire, after a short grace.
  if (game.isNight && !nearFire(game, player.x, player.z)) {
    game.nightColdAt += dt;
    if (game.nightColdAt > STATS.coldGrace) {
      game.health -= STATS.coldDamage * dt;
      game.threat = { text: '🥶 FREEZING — GET TO A CAMPFIRE', at: game.cycleTime };
    }
  } else if (game.isNight) {
    game.nightColdAt = 0;
    if (game.hunger > 0) game.health = Math.min(STATS.maxHealth, game.health + STATS.fireHeal * dt);
  }
  // Stamina: sprint spends it, rest restores it (faster by a shelter).
  if (player.sprinting) {
    game.stamina = Math.max(0, game.stamina - PLAYER.sprintDrain * dt);
  } else {
    const regen = sheltered ? PLAYER.shelterRegen : PLAYER.staminaRegen;
    game.stamina = Math.min(STATS.maxStamina, game.stamina + regen * dt);
  }
  if (game.health <= 0) {
    game.health = 0;
    game.screen = SCREEN_OVER;
    game.endedAt = game.cycleTime;
    addFeed(game, `Did not survive night ${game.day}`);
    return;
  }

  // Wolves: chase the player, keep out of campfire light, bite when close.
  const fire = game.world.campfires.find((f) => f.lit);
  for (const w of game.world.wolves) {
    const dx = player.x - w.x;
    const dz = player.z - w.z;
    const d = Math.hypot(dx, dz) || 1;
    const nearFireNow = fire && Math.hypot(w.x - fire.x, w.z - fire.z) < CRAFT.fireWolfRadius;
    if (!nearFireNow) {
      const step = Math.min(WOLF.speed * dt, d - 0.4);
      if (step > 0) {
        w.x += (dx / d) * step;
        w.z += (dz / d) * step;
      }
      w.yaw = Math.atan2(dx, dz);
    } else {
      // Circle the firelight, waiting — the fire keeps the player safe.
      w.yaw = Math.atan2(dx, dz) + dt * 0.8;
      const a = Math.atan2(w.z - fire.z, w.x - fire.x) + dt * 0.25;
      w.x = fire.x + Math.cos(a) * (CRAFT.fireWolfRadius + 0.5);
      w.z = fire.z + Math.sin(a) * (CRAFT.fireWolfRadius + 0.5);
    }
    w.y = heightAt(w.x, w.z);
    if (d < WOLF.attackRange && game.cycleTime - w.attackAt > WOLF.attackCooldown) {
      w.attackAt = game.cycleTime;
      game.health = Math.max(0, game.health - WOLF.attackDamage);
      game.threat = { text: '🐺 WOLF BITE! −12 HEALTH', at: game.cycleTime };
      addFeed(game, 'A wolf bites you! −12 health');
    }
  }

  // Berry bushes fruit again after their regrow time.
  for (const b of game.world.bushes) {
    if (!b.alive && game.cycleTime >= b.regrowAt) {
      b.alive = true;
      b.hitsLeft = 1;
    }
  }

  // What can the player gather right now?
  game.target = nearestResource(game.world, player.x, player.z, PLAYER.interactRange);
  if (game.threat && game.cycleTime - game.threat.at > 6) game.threat = null;
}

// Swing at the resource in front of the player. Returns a sound key or null.
export function gather(game, player) {
  if (game.screen !== SCREEN_PLAY || player.swingAt > 0) return null;
  if (!game.target) return null;
  const node = game.target;
  player.swingAt = 0.45;
  game.stamina = Math.max(0, game.stamina - PLAYER.chopStamina);
  node.hitsLeft -= 1;
  if (node.hitsLeft > 0) return 'chop';
  node.alive = false;
  if (node.kind === 'tree') {
    game.inventory.wood += GATHER.treeWood;
    game.gathered += GATHER.treeWood;
    game.score += GATHER.treeWood * SCORE.perGather;
    addFeed(game, `+${GATHER.treeWood} WOOD — tree felled`);
    return 'fell';
  }
  if (node.kind === 'rock') {
    game.inventory.stone += GATHER.rockStone;
    game.gathered += GATHER.rockStone;
    game.score += GATHER.rockStone * SCORE.perGather;
    addFeed(game, `+${GATHER.rockStone} STONE — rock cracked`);
    return 'mine';
  }
  game.inventory.berries += GATHER.bushBerries;
  game.gathered += GATHER.bushBerries;
  game.score += GATHER.bushBerries * SCORE.perGather;
  node.regrowAt = game.cycleTime + GATHER.bushRegrow;
  addFeed(game, `+${GATHER.bushBerries} BERRIES — bush picked`);
  return 'pick';
}

// Eat one berry. Returns a sound key or null.
export function eatBerry(game, player) {
  if (game.screen !== SCREEN_PLAY || player.eatAt > 0) return null;
  if (game.inventory.berries <= 0) return null;
  player.eatAt = PLAYER.eatCooldown;
  game.inventory.berries -= 1;
  game.hunger = Math.min(STATS.maxHunger, game.hunger + STATS.berryHunger);
  game.health = Math.min(STATS.maxHealth, game.health + STATS.berryHealth);
  game.eaten += 1;
  game.score += SCORE.perBerryEaten;
  addFeed(game, `Ate a berry (+${STATS.berryHunger} hunger)`);
  return 'eat';
}

// Try to build a structure in front of the player. Returns a sound key or null.
export function craft(game, player, kind) {
  if (game.screen !== SCREEN_PLAY) return null;
  const recipe = CRAFT[kind];
  if (!recipe) return null;
  if (game.inventory.wood < recipe.wood || game.inventory.stone < recipe.stone) return null;
  const fx = Math.sin(player.yaw);
  const fz = Math.cos(player.yaw);
  const x = player.x + fx * 2.2;
  const z = player.z + fz * 2.2;
  const y = heightAt(x, z);
  game.inventory.wood -= recipe.wood;
  game.inventory.stone -= recipe.stone;
  game.crafted += 1;
  game.score += SCORE.perCraft;
  if (kind === 'campfire') {
    game.world.campfires.push({ x, z, y, lit: true, builtAt: game.cycleTime });
    addFeed(game, 'CAMPFIRE built — warmth and light, wolves keep away');
    return 'craft';
  }
  if (kind === 'shelter') {
    game.world.shelters.push({ x, z, y, builtAt: game.cycleTime });
    addFeed(game, 'SHELTER built — rest here, hunger drains slower');
    return 'craft';
  }
  game.world.signals.push({ x, z, y, lit: true, builtAt: game.cycleTime });
  game.signalLit = true;
  addFeed(game, 'SIGNAL FIRE LIT — now survive to dawn of day 4!');
  return 'signal';
}

// Mission objectives with live progress, for the HUD and the title screen.
export function missionOf(game) {
  const nightsDone = Math.min(game.day - 1, CLOCK.nightsToWin);
  const signal = game.world.signals[0];
  return [
    { text: `Survive ${CLOCK.nightsToWin} nights`, done: game.day > CLOCK.nightsToWin, progress: `${nightsDone}/${CLOCK.nightsToWin} nights` },
    { text: 'Build + light the SIGNAL FIRE', done: game.signalLit, progress: signal ? 'LIT 🔥' : `${game.inventory.wood}/${CRAFT.signal.wood} wood · ${game.inventory.stone}/${CRAFT.signal.stone} stone` },
    { text: 'Gather & craft to stay alive', done: game.crafted >= 2, progress: `${game.gathered} gathered · ${game.crafted} built` },
  ];
}

// Final score breakdown for the end screens.
export function scoreBreakdown(game) {
  return {
    nights: (game.day - 1) * SCORE.perNight,
    gathered: game.gathered * SCORE.perGather,
    crafted: game.crafted * SCORE.perCraft,
    wolves: game.wolvesEvaded * WOLF.evadeScore,
    eaten: game.eaten * SCORE.perBerryEaten,
    total: game.score,
  };
}
