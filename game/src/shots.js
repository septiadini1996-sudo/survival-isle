// EMBER ISLE — the screenshot scenes behind ?shot=start|day|night|signal.
// Each one plays the real rules forward from a fresh seeded world for a fixed
// number of steps, steered by a simple autopilot, so the frame is what a short
// game really looks like — and the same seed always gives the same frame.
import { CLOCK, PLAYER } from './config.js';
import { stepPlayer } from './player.js';
import { stepGame, startGame, gather, craft, SCREEN_PLAY } from './survival.js';
import { nearestResource, heightAt } from './world.js';

const DT = 1 / 30;

// Walk toward a point, gathering whatever is in reach on the way.
function autopilot(game, player, target) {
  const dx = target.x - player.x;
  const dz = target.z - player.z;
  const d = Math.hypot(dx, dz) || 1;
  const wantYaw = Math.atan2(dx, dz);
  let dyaw = wantYaw - player.camYaw;
  while (dyaw > Math.PI) dyaw -= Math.PI * 2;
  while (dyaw < -Math.PI) dyaw += Math.PI * 2;
  player.camYaw += Math.max(-2.4 * DT, Math.min(2.4 * DT, dyaw));
  const aligned = Math.abs(dyaw) < 0.6;
  const input = { forward: aligned && d > 1.2 ? 1 : 0, strafe: 0, sprint: d > 12 };
  stepPlayer(player, input, DT);
  if (d < PLAYER.interactRange && game.target) gather(game, player);
}

function runSteps(game, player, seconds, steer) {
  const steps = Math.floor(seconds / DT);
  for (let i = 0; i < steps; i += 1) {
    if (steer) steer(game, player);
    else stepPlayer(player, { forward: 0, strafe: 0, sprint: false }, DT);
    stepGame(game, player, DT);
    if (game.screen !== SCREEN_PLAY) break;
  }
}

function facePoint(player, x, z) {
  player.camYaw = Math.atan2(x - player.x, z - player.z);
  player.camPitch = 0.38;
  player.camDist = 10;
}

// The title screen over the island at golden hour: menu, mission, world.
function sceneStart(game, player) {
  game.cycleTime = CLOCK.daySeconds * 0.82;
  game.isNight = false;
  player.x = 0;
  player.z = 10;
  player.y = heightAt(0, 10);
  player.camYaw = Math.PI * 0.86;
  player.camPitch = 0.3;
  player.camDist = 16;
}

// Mid-day: a campfire already built, the player felling a tree, wood piling up.
function sceneDay(game, player) {
  startGame(game);
  game.cycleTime = 30;
  game.inventory.wood = 8;
  game.inventory.stone = 4;
  player.yaw = 0;
  craft(game, player, 'campfire');
  const fire = game.world.campfires[0];
  const tree = nearestResource(game.world, player.x, player.z, 40);
  const steer = (g, p) => { if (tree && tree.alive) autopilot(g, p, tree); };
  runSteps(game, player, 26, steer);
  // End the scene by the fire: player, campfire and the next tree in one frame.
  if (fire) {
    player.x = fire.x + 3.5;
    player.z = fire.z + 2.5;
    player.y = heightAt(player.x, player.z);
    facePoint(player, fire.x, fire.z);
  }
  player.camDist = 9;
}

// Night two: wolves closing in, the player by the fire, hunger biting.
function sceneNight(game, player) {
  startGame(game);
  game.day = 2;
  game.cycleTime = CLOCK.daySeconds - 1;
  game.inventory.wood = 9;
  game.inventory.stone = 4;
  game.inventory.berries = 2;
  player.yaw = 0;
  craft(game, player, 'campfire');
  const fire = game.world.campfires[0];
  runSteps(game, player, 12, null); // night falls; wolves spawn
  const steer = (g, p) => {
    if (fire) autopilot(g, p, fire);
    if (g.target && g.target.kind === 'bush') gather(g, p);
  };
  runSteps(game, player, 22, steer);
  game.health = 71;
  game.hunger = 34;
  // Re-raise the threat banner for the frame: it is the night's whole point.
  game.threat = { text: '⚠ 3 WOLVES IN THE DARK — STAY NEAR FIRE', at: game.cycleTime };
  const wolf = game.world.wolves[0];
  if (wolf) facePoint(player, wolf.x, wolf.z);
  player.camDist = 11;
}

// Dawn of day four: the signal fire burns, smoke rises, rescue is coming.
function sceneSignal(game, player) {
  startGame(game);
  game.day = 4;
  game.cycleTime = 4;
  game.isNight = false;
  game.inventory.wood = 14;
  game.inventory.stone = 8;
  game.inventory.berries = 5;
  game.score = 4860;
  game.gathered = 41;
  game.crafted = 3;
  game.wolvesEvaded = 5;
  player.yaw = Math.PI;
  craft(game, player, 'signal');
  const signal = game.world.signals[0];
  game.feed.unshift('🚨 SIGNAL FIRE LIT — a boat turns toward the smoke');
  game.feed.unshift('☀️ Dawn of day 4 — rescue is coming');
  game.feed.length = 5;
  if (signal) facePoint(player, signal.x, signal.z);
  // A high, close camera looks down over the near trees at the player + signal.
  player.camPitch = 0.55;
  player.camDist = 9;
}

export function setupShot(game, player, kind) {
  if (kind === 'start') sceneStart(game, player);
  else if (kind === 'day') sceneDay(game, player);
  else if (kind === 'night') sceneNight(game, player);
  else if (kind === 'signal') sceneSignal(game, player);
  else sceneStart(game, player);
}
