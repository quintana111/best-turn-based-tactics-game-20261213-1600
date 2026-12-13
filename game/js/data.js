// Unit classes, the map layout and terrain rules for Emberfall Tactics.
// Everything here is original: ember wardens defending the last beacon
// against ash raiders. No names, art or levels are copied from any game.

export const GRID_W = 10;
export const GRID_H = 8;

export const TERRAIN = {
  PLAIN: 0,
  FOREST: 1,
  ROCK: 2,
  EMBER: 3,
  BEACON: 4,
};

// One signature ability per class, each on a 3-round cooldown.
export const CLASSES = {
  vanguard: {
    name: 'Vanguard', short: 'VAN', move: 3, range: 1, hp: 12, atk: 4,
    color: '#57b8ff', symbol: 'V',
    ability: { name: 'Bulwark', key: 'bulwark', desc: 'Brace: +3 defence until your next turn.' },
    blurb: 'A shield-bearer who holds the line. Hits hard up close.',
  },
  ranger: {
    name: 'Ranger', short: 'RNG', move: 3, range: 3, hp: 8, atk: 3,
    color: '#7fe0a8', symbol: 'R',
    ability: { name: 'Deadeye', key: 'deadeye', desc: 'Next shot cannot miss and deals +2 damage.' },
    blurb: 'A longbow scout. Fragile, but reaches across the field.',
  },
  medic: {
    name: 'Medic', short: 'MED', move: 3, range: 2, hp: 9, atk: 2,
    color: '#ffd166', symbol: 'M',
    ability: { name: 'Rally', key: 'rally', desc: 'Heal every adjacent ally for 3 HP.' },
    blurb: 'A field chirurgeon. Her staff mends and, in a pinch, stings.',
  },
  sapper: {
    name: 'Sapper', short: 'SAP', move: 2, range: 2, hp: 10, atk: 3,
    color: '#ff9f5a', symbol: 'S',
    ability: { name: 'Ember Trap', key: 'trap', desc: 'Arm a trap on an adjacent tile: 4 damage to the first enemy that steps on it.' },
    blurb: 'A tinkerer of black powder and live coals. Splashes every foe beside the blast.',
  },
  raider: {
    name: 'Ash Raider', short: 'RAI', move: 3, range: 1, hp: 10, atk: 3,
    color: '#ff5a5a', symbol: 'X',
    ability: null,
    blurb: 'A scavenger of the ash wastes. Swarms the weakest warden.',
  },
  raiderArcher: {
    name: 'Ash Bowman', short: 'BOW', move: 2, range: 3, hp: 7, atk: 3,
    color: '#ff8a8a', symbol: 'A',
    ability: null,
    blurb: 'Keeps its distance and looses burning arrows at the exposed.',
  },
};

// Map rows, one character per tile:
//  . plain   F forest   # rock   ~ ember (burns 2 at turn start)   B beacon
const MAP_ROWS = [
  '....F....#',
  '..F...F...',
  '.#....~..F',
  '....B.....',
  '.....~...#',
  'F..~....F.',
  '...F..F...',
  '#....F....',
];

export function buildTerrain() {
  const grid = [];
  for (let y = 0; y < GRID_H; y++) {
    const row = [];
    for (let x = 0; x < GRID_W; x++) {
      const ch = MAP_ROWS[y][x];
      row.push(
        ch === 'F' ? TERRAIN.FOREST
        : ch === '#' ? TERRAIN.ROCK
        : ch === '~' ? TERRAIN.EMBER
        : ch === 'B' ? TERRAIN.BEACON
        : TERRAIN.PLAIN,
      );
    }
    grid.push(row);
  }
  return grid;
}

export function beaconTile() {
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      if (MAP_ROWS[y][x] === 'B') return { x, y };
    }
  }
  return { x: 4, y: 3 };
}

// Starting squads. Allies enter from the south, raiders from the north.
export function startingUnits() {
  return [
    { id: 'w1', side: 'ally', cls: 'vanguard', name: 'Bram', x: 3, y: 6 },
    { id: 'w2', side: 'ally', cls: 'ranger', name: 'Sella', x: 5, y: 6 },
    { id: 'w3', side: 'ally', cls: 'medic', name: 'Ilsa', x: 4, y: 7 },
    { id: 'w4', side: 'ally', cls: 'sapper', name: 'Dorin', x: 6, y: 7 },
    { id: 'e1', side: 'enemy', cls: 'raider', name: 'Grak', x: 2, y: 1 },
    { id: 'e2', side: 'enemy', cls: 'raider', name: 'Mok', x: 5, y: 1 },
    { id: 'e3', side: 'enemy', cls: 'raider', name: 'Tess', x: 7, y: 0 },
    { id: 'e4', side: 'enemy', cls: 'raiderArcher', name: 'Vex', x: 4, y: 0 },
    { id: 'e5', side: 'enemy', cls: 'raiderArcher', name: 'Nix', x: 8, y: 1 },
  ];
}
