// EMBER ISLE — deterministic seeded random numbers. The same seed always grows
// the same island, so a screenshot scene can be replayed exactly.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A tiny 2D value-noise field built from one seed: smooth, repeatable hills.
export function makeNoise(seed) {
  const rand = mulberry32(seed);
  const grid = new Float32Array(16 * 16);
  for (let i = 0; i < grid.length; i += 1) grid[i] = rand();
  const smooth = (t) => t * t * (3 - 2 * t);
  return function noise(x, z) {
    const gx = x * 0.09 + 8;
    const gz = z * 0.09 + 8;
    const x0 = Math.floor(gx);
    const z0 = Math.floor(gz);
    const fx = smooth(gx - x0);
    const fz = smooth(gz - z0);
    const at = (ix, iz) => grid[((iz % 16 + 16) % 16) * 16 + ((ix % 16 + 16) % 16)];
    const a = at(x0, z0);
    const b = at(x0 + 1, z0);
    const c = at(x0, z0 + 1);
    const d = at(x0 + 1, z0 + 1);
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  };
}

export function pick(rand, array) {
  return array[Math.floor(rand() * array.length)];
}

export function range(rand, min, max) {
  return min + rand() * (max - min);
}
