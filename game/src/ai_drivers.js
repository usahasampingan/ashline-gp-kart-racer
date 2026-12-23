// ai_drivers.js — 8 rival personalities. Each drives the racing line with a
// different temperament: where they place the kart, when they drift, how hot
// they dare run, when they spend items. Rubber-banding is gentle and capped
// so a clean player lap always beats it.
import { clamp } from './rng.js';

export const AI_DRIVERS = [
  { id: 'rammer',       name: 'BRUNO',  title: 'The Rammer',       kart: 9, skill: 0.90, aggression: 0.95, heat_dare: 0.75, drift_love: 0.35, item_patience: 0.3, line_offset: 0.0 },
  { id: 'apex',         name: 'KEIKO',  title: 'Apex-Drifter',     kart: 8, skill: 0.97, aggression: 0.45, heat_dare: 0.8,  drift_love: 0.95, item_patience: 0.6, line_offset: 0.0 },
  { id: 'hoarder',      name: 'IGNIS',  title: 'Heat-Hoarder',     kart: 1, skill: 0.93, aggression: 0.5,  heat_dare: 0.99, drift_love: 0.6,  item_patience: 0.8, line_offset: 0.1 },
  { id: 'sniper',       name: 'VERA',   title: 'Item-Sniper',      kart: 4, skill: 0.92, aggression: 0.7,  heat_dare: 0.65, drift_love: 0.45, item_patience: 0.95, line_offset: -0.15 },
  { id: 'blocker',      name: 'OTTO',   title: 'The Blocker',      kart: 3, skill: 0.89, aggression: 0.8,  heat_dare: 0.6,  drift_love: 0.3,  item_patience: 0.5, line_offset: 0.0 },
  { id: 'slipstreamer', name: 'NIA',    title: 'Slipstreamer',     kart: 11, skill: 0.94, aggression: 0.4,  heat_dare: 0.7,  drift_love: 0.55, item_patience: 0.55, line_offset: 0.05 },
  { id: 'risktaker',    name: 'RUE',    title: 'Risk-Taker',       kart: 10, skill: 0.91, aggression: 0.85, heat_dare: 0.92, drift_love: 0.8,  item_patience: 0.25, line_offset: -0.05 },
  { id: 'steady',       name: 'MOSS',   title: 'Steady Eddie',     kart: 0, skill: 0.95, aggression: 0.3,  heat_dare: 0.55, drift_love: 0.5,  item_patience: 0.7, line_offset: 0.12 },
];

// Produce this tick's driving input for an AI kart.
// ctx: {track, field, dropped, rng, segment_ahead, corner_ahead, shortcut}
export function ai_drive_input(kart, dt, ctx) {
  const d = kart.driver;
  const seg = ctx.segment_ahead(kart.z, 9);
  const seg_far = ctx.segment_ahead(kart.z, 22);
  // named-corner data drives braking/drift: the callout corner's severity
  // sets how early this driver lifts and how eagerly they drift it
  const corner_ahead = ctx.corner_ahead ? ctx.corner_ahead(kart) : null;
  // racing line: hug the inside of the coming bend
  let target_x = clamp(-seg_far.curve * 0.16, -0.72, 0.72) + d.line_offset;
  if (corner_ahead && corner_ahead.distance < 16000) {
    target_x = clamp(-corner_ahead.direction * 0.18 * corner_ahead.severity, -0.78, 0.78) + d.line_offset;
  }
  // heat-gate shortcut: hot, daring drivers aim for the cracked gate
  if (ctx.shortcut && kart.temp >= 88 && d.heat_dare > 0.6) {
    const L = ctx.track.length;
    const lap_z = ((kart.z % L) + L) % L;
    const to_gate = ctx.shortcut.entry_z - lap_z;
    if (to_gate > 0 && to_gate < 20000) target_x = ctx.shortcut.gate_x;
  }
  // personality flavour: rammer/blocker hunt the kart just ahead
  if (d.aggression > 0.75) {
    const prey = ctx.field.find(o => o !== kart && o.z > kart.z && o.z - kart.z < 4200);
    if (prey) target_x = clamp(prey.x, -0.85, 0.85);
  }
  // avoid mines / ash clouds sitting on the line
  for (const hz of ctx.dropped) {
    const dz = hz.z - kart.z;
    if (dz > 0 && dz < 5200 && Math.abs(hz.x - kart.x) < 0.4) {
      target_x = clamp(kart.x + (kart.x >= hz.x ? 0.75 : -0.75), -0.9, 0.9);
    }
  }
  const steer = clamp((target_x - kart.x) * 2.4, -1, 1);
  const corner = Math.abs(seg.curve);
  const named_severity = corner_ahead && corner_ahead.distance < 9000 ? corner_ahead.severity : 0;
  const wants_drift = (corner > 2.1 || named_severity >= 4) && kart.speed > kart.phys.top_speed * 0.55 &&
    (kart.drifting || ctx.rng() < d.drift_love * dt * (2.2 + named_severity * 0.35));
  // heat management: purge near their dare limit if someone is behind to hit,
  // otherwise lift off briefly instead of stalling
  let purge = false, brake = false;
  const dare_temp = 62 + d.heat_dare * 36;
  if (kart.temp > dare_temp && kart.purge_cd <= 0) {
    const victim_behind = ctx.field.some(o => o !== kart && kart.z - o.z > 0 && kart.z - o.z < 7000);
    if (victim_behind || kart.temp > 94) purge = true;
    else if (kart.temp > 96) brake = true;
  }
  if (corner > 4.2 && kart.speed > kart.phys.top_speed * (0.72 + d.skill * 0.2)) brake = true;
  // brake earlier for severe named corners, scaled by driver skill
  if (named_severity >= 5 && corner_ahead.distance < 7000 &&
      kart.speed > kart.phys.top_speed * (0.66 + d.skill * 0.22)) brake = true;
  // item use: snipers wait for a clean shot, impatient drivers fire at once
  let use_item = false;
  if (kart.item && kart.item_age > 1.2) {
    const kind = kart.item.kind;
    const ahead = ctx.field.some(o => o !== kart && o.z - kart.z > 0 && o.z - kart.z < 9000);
    const behind = ctx.field.some(o => o !== kart && kart.z - o.z > 0 && kart.z - o.z < 6000);
    const ready = kind === 'self' ? kart.item_age > 2 + d.item_patience * 5
      : kind === 'drop' ? behind
      : ahead;
    if (ready && ctx.rng() < dt * (1.6 - d.item_patience)) use_item = true;
    if (kart.item_age > 14) use_item = true;              // never hoard forever
  }
  return { steer, gas: !brake, brake, drift: wants_drift, purge, use_item };
}

// gentle rubber-band: +-4.5% top speed based on gap to the leader
export function rubber_band_factor(kart, leader_z) {
  const gap = leader_z - kart.z;
  return clamp(1 + gap / 900000, 0.955, 1.045);
}
