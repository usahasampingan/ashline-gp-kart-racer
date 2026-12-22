// items.js — 12 evacuation-grade items. item_box_roll is position-weighted
// (classic rubber-band): leaders draw defence, the tail draws comebacks.
// Every item has a real effect in race_director and a readable counter.
export const ITEMS = [
  { id: 'coolant',   name: 'Coolant Can',    icon: '❄', color: '#37c8e8', kind: 'self',
    desc: 'Dump 45°C instantly. Counter: none — pure survival.' },
  { id: 'mine',      name: 'Seismic Mine',   icon: '✸', color: '#e8641e', kind: 'drop',
    desc: 'Drops behind you; spins the next kart over it. Counter: Blast Shield.' },
  { id: 'ashscreen', name: 'Ash Screen',     icon: '≋', color: '#9aa3ad', kind: 'drop',
    desc: 'Ash cloud blinds + slows chasers for 3s. Counter: drive around it.' },
  { id: 'hook',      name: 'Magma Hook',     icon: '⚓', color: '#ff5a00', kind: 'target',
    desc: 'Grapples the kart ahead, slingshots you past. Counter: heavy karts resist.' },
  { id: 'shield',    name: 'Blast Shield',   icon: '⬢', color: '#37e8a8', kind: 'self',
    desc: 'Blocks one hit — mine, bomb or purge. Counter: wait it out (8s).' },
  { id: 'overdrive', name: 'Overdrive Core', icon: '⚡', color: '#ffd92a', kind: 'self',
    desc: '+35% top speed for 4s, but +18°C. Counter: purge after.' },
  { id: 'ventcharge',name: 'Vent Charge',    icon: '◎', color: '#bfe6ff', kind: 'self',
    desc: 'Next Vent Purge is double-strength, no cooldown. Counter: keep distance.' },
  { id: 'ram',       name: 'Basalt Ram',     icon: '▲', color: '#8c6a4a', kind: 'self',
    desc: '5s of bumper plating: contacts shove rivals aside. Counter: stay clear.' },
  { id: 'bomb',      name: 'Sulfur Bomb',    icon: '●', color: '#f2d13a', kind: 'throw',
    desc: 'Lobbed ahead; blast spins karts in radius. Counter: Blast Shield.' },
  { id: 'sail',      name: 'Slipstream Sail',icon: '⛵', color: '#e8f6ff', kind: 'self',
    desc: 'Slipstream works from 3x range for 8s. Counter: break the line.' },
  { id: 'siphon',    name: 'Heat Siphon',    icon: '⇄', color: '#c83ae8', kind: 'target',
    desc: 'Steal 25°C from the kart ahead, cooling you. Counter: purge first.' },
  { id: 'phoenix',   name: 'Phoenix Feather',icon: '♨', color: '#ff8c2a', kind: 'self',
    desc: 'Auto-revives a thermal stall / fall at full speed. Counter: none.' },
];

// weights[band] where band 0 = leading, 1 = midfield, 2 = tail
const WEIGHTS = {
  coolant:    [10, 8, 6],  mine:       [14, 8, 3],  ashscreen: [12, 8, 4],
  hook:       [0, 6, 14],  shield:     [14, 10, 6], overdrive: [2, 8, 14],
  ventcharge: [6, 8, 8],   ram:        [8, 9, 7],   bomb:      [4, 9, 10],
  sail:       [0, 7, 12],  siphon:     [2, 8, 10],  phoenix:   [8, 6, 6],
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
