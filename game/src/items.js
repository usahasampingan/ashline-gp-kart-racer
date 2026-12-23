// items.js — 24 evacuation-grade items. item_box_roll is position-weighted
// (classic rubber-band): leaders draw defence, the tail draws comebacks.
// Every item has a real effect in race_director and a readable counter.
export const ITEMS = [
  { id: 'coolant',   name: 'Coolant Can',    short: 'COOLANT', icon: '❄', color: '#37c8e8', kind: 'self',
    desc: 'Dump 45°C instantly. Counter: none — pure survival.' },
  { id: 'mine',      name: 'Seismic Mine',   short: 'MINE',    icon: '✸', color: '#e8641e', kind: 'drop',
    desc: 'Drops behind you; spins the next kart over it. Counter: Blast Shield.' },
  { id: 'ashscreen', name: 'Ash Screen',     short: 'ASH',     icon: '≋', color: '#9aa3ad', kind: 'drop',
    desc: 'Ash cloud blinds + slows chasers for 3s. Counter: drive around it.' },
  { id: 'hook',      name: 'Magma Hook',     short: 'HOOK',    icon: '⚓', color: '#ff5a00', kind: 'target',
    desc: 'Grapples the kart ahead, slingshots you past. Counter: heavy karts resist.' },
  { id: 'shield',    name: 'Blast Shield',   short: 'SHIELD',  icon: '⬢', color: '#37e8a8', kind: 'self',
    desc: 'Blocks one hit — mine, bomb or purge. Counter: wait it out (8s).' },
  { id: 'overdrive', name: 'Overdrive Core', short: 'OVRDRV',  icon: '⚡', color: '#ffd92a', kind: 'self',
    desc: '+35% top speed for 4s, but +18°C. Counter: purge after.' },
  { id: 'ventcharge',name: 'Vent Charge',    short: 'VENT',    icon: '◎', color: '#bfe6ff', kind: 'self',
    desc: 'Next Vent Purge is double-strength, no cooldown. Counter: keep distance.' },
  { id: 'ram',       name: 'Basalt Ram',     short: 'RAM',     icon: '▲', color: '#8c6a4a', kind: 'self',
    desc: '5s of bumper plating: contacts shove rivals aside. Counter: stay clear.' },
  { id: 'bomb',      name: 'Sulfur Bomb',    short: 'BOMB',    icon: '●', color: '#f2d13a', kind: 'throw',
    desc: 'Lobbed ahead; blast spins karts in radius. Counter: Blast Shield.' },
  { id: 'sail',      name: 'Slipstream Sail',short: 'SAIL',    icon: '⛵', color: '#e8f6ff', kind: 'self',
    desc: 'Slipstream works from 3x range for 8s. Counter: break the line.' },
  { id: 'siphon',    name: 'Heat Siphon',    short: 'SIPHON',  icon: '⇄', color: '#c83ae8', kind: 'target',
    desc: 'Steal 25°C from the kart ahead, cooling you. Counter: purge first.' },
  { id: 'phoenix',   name: 'Phoenix Feather',short: 'PHOENIX', icon: '♨', color: '#ff8c2a', kind: 'self',
    desc: 'Auto-revives a thermal stall / fall at full speed. Counter: none.' },
  { id: 'cryogel',   name: 'Cryo Gel',       short: 'CRYO',    icon: '✻', color: '#8ce8ff', kind: 'self',
    desc: 'Freezes Core Heat for 6s and sheds 12°C. Counter: wait it out.' },
  { id: 'horn',      name: 'Seismic Horn',   short: 'HORN',    icon: '♪', color: '#ff5a8c', kind: 'target',
    desc: 'Sonic blast spins the kart ahead. Counter: Blast Shield / range.' },
  { id: 'anchor',    name: 'Anchor Chain',   short: 'ANCHOR',  icon: '⚖', color: '#5c8ce8', kind: 'drop',
    desc: 'Dropped anchor caps a chaser at 55% speed for 3s. Counter: Shield.' },
  { id: 'bellows',   name: 'Bellows Blast',  short: 'BELLOWS', icon: '≫', color: '#ffb02a', kind: 'self',
    desc: 'Instant boost burst, but stokes +10°C. Counter: none — heat is price.' },
  { id: 'mirror',    name: 'Obsidian Mirror',short: 'MIRROR',  icon: '◆', color: '#c8a8ff', kind: 'self',
    desc: 'Reflects the next Vent Purge back at its owner. Counter: purge twice.' },
  { id: 'magnet',    name: 'Magnet Coil',    short: 'MAGNET',  icon: '⊕', color: '#e83a3a', kind: 'target',
    desc: 'Steals the held item of the kart ahead. Counter: spend it first.' },
  { id: 'phase',     name: 'Phase Treads',   short: 'PHASE',   icon: '◐', color: '#a8ffd9', kind: 'self',
    desc: '4s ghosting through karts, mines and hazards. Counter: wait it out.' },
  { id: 'chrono',    name: 'Chrono Cinder',  short: 'CHRONO',  icon: '◷', color: '#ffd9f2', kind: 'throw',
    desc: 'Slows every rival 25% for 3s. Counter: Blast Shield eats it.' },
  { id: 'lavalance', name: 'Lava Lance',     short: 'LANCE',   icon: '➶', color: '#ff5a00', kind: 'target',
    desc: 'Piercing lance spins + heats the kart ahead. Counter: Blast Shield / Mirror.' },
  { id: 'umbrella',  name: 'Ash Umbrella',   short: 'UMBR',    icon: '☂', color: '#a8e8ff', kind: 'self',
    desc: '8s canopy negates weather grip/heat/visibility penalties. Counter: wait it out.' },
  { id: 'cornermagnet', name: 'Corner Magnet', short: 'APEX', icon: '🧲', color: '#37e8c8', kind: 'self',
    desc: '6s apex pull: +45% corner grip, centrifugal shove halved. Counter: straights.' },
  { id: 'secondwind', name: 'Second Wind',   short: '2NDWND',  icon: '↻', color: '#a8ffd9', kind: 'self',
    desc: 'Clears spin/stall, sheds 20°C, boosts 2s. Counter: none — pure recovery.' },
];

// weights[band] where band 0 = leading, 1 = midfield, 2 = tail
const WEIGHTS = {
  coolant:    [10, 8, 6],  mine:       [14, 8, 3],  ashscreen: [12, 8, 4],
  hook:       [0, 6, 14],  shield:     [14, 10, 6], overdrive: [2, 8, 14],
  ventcharge: [6, 8, 8],   ram:        [8, 9, 7],   bomb:      [4, 9, 10],
  sail:       [0, 7, 12],  siphon:     [2, 8, 10],  phoenix:   [8, 6, 6],
  cryogel:    [10, 7, 4],  horn:       [0, 5, 10],  anchor:    [12, 7, 3],
  bellows:    [3, 8, 11],  mirror:     [11, 7, 4],  magnet:    [0, 6, 11],
  phase:      [5, 7, 7],   chrono:     [0, 4, 9],
  lavalance:  [0, 6, 11],  umbrella:   [10, 8, 5],  cornermagnet: [4, 9, 9],
  secondwind: [6, 7, 10],
};

export function item_box_roll(position, field_size, rng) {
  const band = position <= 2 ? 0 : position >= field_size - 1 ? 2 : 1;
  let total = 0;
  for (const it of ITEMS) total += WEIGHTS[it.id][band];
  let roll = rng() * total;
  for (const it of ITEMS) {
    roll -= WEIGHTS[it.id][band];
    if (roll <= 0) return it;
  }
  return ITEMS[0];
}
export const item_by_id = id => ITEMS.find(i => i.id === id);
