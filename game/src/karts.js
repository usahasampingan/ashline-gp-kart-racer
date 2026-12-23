// karts.js — 12 evacuation karts with genuinely different stat lines, each with
// 3 upgrade lines (engine / tires / vent) x 3 tiers that move real numbers:
// top speed, acceleration, grip, heat capacity and purge power.
export const KARTS = [
  { id: 'slag-buggy',   name: 'Slag-Buggy',   color: '#e8641e', accent: '#ffd9a0', speed: 6, accel: 7, grip: 6, heat_cap: 6, weight: 5,
    blurb: 'Balanced yard buggy. Forgives mistakes, punishes nobody.' },
  { id: 'heat-tank',    name: 'Heat-Tank',    color: '#8c1a1a', accent: '#ffb02a', speed: 7, accel: 4, grip: 5, heat_cap: 10, weight: 10,
    blurb: 'Armoured furnace. Runs at 99°C all day, purge hits like a truck.' },
  { id: 'cryo-trike',   name: 'Cryo-Trike',   color: '#37c8e8', accent: '#e8f6ff', speed: 6, accel: 8, grip: 8, heat_cap: 4, weight: 3,
    blurb: 'Liquid-nitrogen trike. Cool-headed, fragile, corners on rails.' },
  { id: 'drill-kart',   name: 'Drill-Kart',   color: '#c8a83a', accent: '#3a2c10', speed: 7, accel: 6, grip: 5, heat_cap: 7, weight: 8,
    blurb: 'Bore-head nose chews through ash banks and rival bumpers.' },
  { id: 'ash-runner',   name: 'Ash Runner',   color: '#9aa3ad', accent: '#e8641e', speed: 8, accel: 7, grip: 6, heat_cap: 5, weight: 4,
    blurb: 'Courier kart built for the last ferry out. Quick everywhere.' },
  { id: 'vent-sled',    name: 'Vent Sled',    color: '#37e8a8', accent: '#0d3a2a', speed: 6, accel: 9, grip: 7, heat_cap: 8, weight: 4,
    blurb: 'Rides its own exhaust. Purge recharges almost instantly.' },
  { id: 'obsidian-dart',name: 'Obsidian Dart',color: '#5a2a8c', accent: '#e8c8ff', speed: 10, accel: 5, grip: 4, heat_cap: 5, weight: 3,
    blurb: 'Glass-blade sprinter. Fastest thing on the rim, hates corners.' },
  { id: 'magma-hauler', name: 'Magma Hauler', color: '#3a3a42', accent: '#ff5a00', speed: 8, accel: 4, grip: 7, heat_cap: 9, weight: 9,
    blurb: 'Ore hauler with a racing heart. Unshakeable at full heat.' },
  { id: 'glacier-skiff',name: 'Glacier Skiff',color: '#bfe6ff', accent: '#1a5c8c', speed: 7, accel: 6, grip: 9, heat_cap: 3, weight: 3,
    blurb: 'Ice-runner skiff. Drift grip no rival matches, melts if pushed.' },
  { id: 'foundry-mule', name: 'Foundry Mule', color: '#6d4a2a', accent: '#ffb02a', speed: 6, accel: 3, grip: 8, heat_cap: 9, weight: 10,
    blurb: 'Smelter tug. Slowest launch, immovable once rolling at 99°C.' },
  { id: 'storm-kite',   name: 'Storm Kite',   color: '#f2d13a', accent: '#2e1e5c', speed: 9, accel: 9, grip: 3, heat_cap: 4, weight: 2,
    blurb: 'Lightning-rod kite kart. Explosive launch, slides everywhere.' },
  { id: 'pumice-floater',name: 'Pumice Floater',color: '#37c8c8', accent: '#f4ead8', speed: 7, accel: 8, grip: 5, heat_cap: 7, weight: 2,
    blurb: 'Floats over ash banks and pumice: off-track barely slows it.' },
];

export const UPGRADE_LINES = [
  { id: 'engine', name: 'Engine', tiers: ['Stock block', 'Turbo slag-injector', 'Caldera V8', 'Phoenix core'] },
  { id: 'tires',  name: 'Tires',  tiers: ['Yard rubber', 'Basalt tread', 'Obsidian studs', 'Magma slicks'] },
  { id: 'vent',   name: 'Vent',   tiers: ['Stock vent', 'Twin stacks', 'Shockwave manifold', 'Eruption valve'] },
];

// upgrades: {engine:0..3, tires:0..3, vent:0..3} -> concrete physics numbers
export function kart_physics(kart, upgrades = { engine: 0, tires: 0, vent: 0 }) {
  const e = upgrades.engine | 0, t = upgrades.tires | 0, v = upgrades.vent | 0;
  return {
    top_speed: 11800 + kart.speed * 620 + e * 520,        // world units / s
    accel: 2600 + kart.accel * 340 + e * 300,
    grip: 0.62 + kart.grip * 0.055 + t * 0.05,            // steering authority 0..1.3
    drift_grip: 0.5 + t * 0.09 + kart.grip * 0.02 + (kart.id === 'glacier-skiff' ? 0.18 : 0),
    heat_capacity: 100 + (kart.heat_cap - 5) * 6 + v * 7, // °C before stall line moves
    heat_rate: 1.15 - v * 0.09 - (kart.heat_cap - 5) * 0.03,
    purge_power: 0.8 + v * 0.22 + kart.weight * 0.045,    // shockwave strength
    purge_cooldown: Math.max(1.6, 4.2 - v * 0.7 - (kart.id === 'vent-sled' ? 1.2 : 0)),
    weight: kart.weight,
    // off-track drag multiplier: drill chews banks, pumice floater skims them
    offroad: kart.id === 'pumice-floater' ? 0.6 : kart.id === 'drill-kart' ? 0.85 : 1,
  };
}
