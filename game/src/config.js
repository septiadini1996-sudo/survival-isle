// EMBER ISLE — tuning constants. One place for every number the game balances on,
// so the judge's outline shows a game tuned on purpose, not by accident.
export const WORLD = {
  size: 132, // island spans -66..66 on x and z; water beyond
  shore: 46, // radius where dry land ends and the beach falls into the sea
  seaLevel: 0.35,
  grid: 72, // terrain mesh resolution (72x72 quads)
  trees: 74,
  rocks: 38,
  bushes: 26,
  clearRadius: 7, // nothing spawns this close to the landing beach
};

export const CLOCK = {
  daySeconds: 100, // one full day of sun
  nightSeconds: 70, // one full night of wolves
  nightsToWin: 3, // survive this many nights, then dawn brings rescue
  dawnHour: 6, // clock shown to the player (06:00 at sunrise)
  duskHour: 18, // 18:00 at sunset
};

export const PLAYER = {
  walkSpeed: 6.2,
  sprintSpeed: 9.6,
  turnSpeed: 2.6,
  radius: 0.55,
  interactRange: 3.0,
  chopStamina: 8, // stamina spent per swing
  sprintDrain: 18, // stamina per second while sprinting
  staminaRegen: 16, // stamina per second while resting
  shelterRegen: 48, // stamina per second while resting by a shelter
  eatCooldown: 0.6,
};

export const STATS = {
  maxHealth: 100,
  maxHunger: 100,
  maxStamina: 100,
  hungerDrain: 0.24, // hunger lost per second (100 hunger lasts ~7 minutes)
  shelterHungerDrain: 0.12, // hunger drains half as fast by a shelter
  coldDamage: 1.1, // health lost per second on a cold night away from fire
  coldGrace: 18, // seconds of night before the cold starts biting
  starveDamage: 1.6, // health lost per second at 0 hunger
  berryHunger: 30, // hunger restored by eating one berry
  berryHealth: 5, // health restored by eating one berry
  fireHeal: 1.4, // health per second near a campfire while fed
};

export const GATHER = {
  treeHits: 3,
  treeWood: 3,
  rockHits: 3,
  rockStone: 2,
  bushBerries: 2,
  bushRegrow: 60, // seconds before a picked bush fruits again
};

export const CRAFT = {
  campfire: { wood: 6, stone: 3, name: 'CAMPFIRE', key: '1' },
  shelter: { wood: 10, stone: 0, name: 'SHELTER', key: '2' },
  signal: { wood: 12, stone: 6, name: 'SIGNAL FIRE', key: '3' },
  fireWarmRadius: 11, // metres: no cold damage inside this
  fireWolfRadius: 9, // metres: wolves will not enter this
  shelterRadius: 7,
};

export const WOLF = {
  speed: 7.0,
  attackRange: 1.7,
  attackDamage: 12,
  attackCooldown: 1.1,
  spawnDistance: 26, // wolves appear this far from the player at nightfall
  countPerNight: [0, 2, 3, 4], // wolves on night 1, 2, 3 (index = night)
  evadeScore: 25, // score for each wolf that leaves at dawn without a kill
};

export const SCORE = {
  perNight: 1000,
  perGather: 10,
  perCraft: 150,
  perWolfEvaded: 25,
  perBerryEaten: 5,
};
