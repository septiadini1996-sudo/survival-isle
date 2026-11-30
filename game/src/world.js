// EMBER ISLE — the island itself: terrain height, and where every tree, rock
// and berry bush grows. Pure data + placement; rendering lives in render.js.
import { WORLD, GATHER } from './config.js';
import { makeNoise, mulberry32, range } from './random.js';

export const TREE = 'tree';
export const ROCK = 'rock';
export const BUSH = 'bush';

const noiseA = makeNoise(1337);
const noiseB = makeNoise(9021);

// Height of the ground at (x, z). A smooth island: high in the middle, falling
// to a beach ring, then under the sea. Deterministic — no random calls here.
export function heightAt(x, z) {
  const r = Math.hypot(x, z);
  const falloff = Math.max(0, 1 - Math.pow(r / (WORLD.shore + 14), 2.4));
  const hills = noiseA(x, z) * 3.4 + noiseB(x * 0.6, z * 0.6) * 1.8;
  const beach = r > WORLD.shore - 6 ? -0.4 : 0;
  return 0.4 + hills * falloff + beach * Math.min(1, (r - (WORLD.shore - 6)) / 6) - 1.1 * Math.max(0, r - WORLD.shore) * 0.35;
}

export function isLand(x, z) {
  return heightAt(x, z) > WORLD.seaLevel + 0.05;
}

function scatter(rand, count, minR, maxR, minGap, placed) {
  const out = [];
  let guard = 0;
  while (out.length < count && guard < count * 60) {
    guard += 1;
    const angle = rand() * Math.PI * 2;
    const radius = range(rand, minR, maxR);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (Math.hypot(x, z) < WORLD.clearRadius) continue;
    if (!isLand(x, z)) continue;
    let ok = true;
    for (const p of placed) {
      if (Math.hypot(p.x - x, p.z - z) < minGap) { ok = false; break; }
    }
    if (!ok) continue;
    const node = { x, z, y: heightAt(x, z), scale: range(rand, 0.8, 1.35), seed: rand() };
    out.push(node);
    placed.push(node);
  }
  return out;
}

// Build a fresh island from one seed. Returns the world state the game mutates.
export function createWorld(seed) {
  const rand = mulberry32(seed);
  const placed = [];
  const trees = scatter(rand, WORLD.trees, 6, WORLD.shore - 3, 2.6, placed).map((t) => ({
    ...t, kind: TREE, hitsLeft: GATHER.treeHits, alive: true,
  }));
  const rocks = scatter(rand, WORLD.rocks, 6, WORLD.shore - 2, 2.4, placed).map((t) => ({
    ...t, kind: ROCK, hitsLeft: GATHER.rockHits, alive: true,
  }));
  const bushes = scatter(rand, WORLD.bushes, 6, WORLD.shore - 3, 3.2, placed).map((t) => ({
    ...t, kind: BUSH, hitsLeft: 1, alive: true, regrowAt: 0,
  }));
  return {
    seed,
    trees,
    rocks,
    bushes,
    campfires: [], // {x, z, y, lit, builtAt}
    shelters: [], // {x, z, y, builtAt}
    signals: [], // {x, z, y, lit, builtAt}
    wolves: [], // {x, z, y, hp, state, attackAt, id}
    nextWolfId: 1,
  };
}

// The nearest living resource of any kind within range of a point, or null.
export function nearestResource(world, x, z, rangeMax) {
  let best = null;
  let bestD = rangeMax;
  const consider = (list) => {
    for (const node of list) {
      if (!node.alive) continue;
      const d = Math.hypot(node.x - x, node.z - z);
      if (d < bestD) { bestD = d; best = node; }
    }
  };
  consider(world.trees);
  consider(world.rocks);
  consider(world.bushes);
  return best;
}

// Count of each resource still standing (for the HUD and the mission panel).
export function resourceCounts(world) {
  return {
    trees: world.trees.filter((t) => t.alive).length,
    rocks: world.rocks.filter((t) => t.alive).length,
    bushes: world.bushes.filter((t) => t.alive).length,
  };
}
