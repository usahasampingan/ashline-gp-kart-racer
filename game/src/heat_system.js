// heat_system.js — ASHLINE GP's core gamble. Speed and drifting pump Core
// Heat; heat itself is speed (the hotter, the faster) until the stall line.
// trigger_vent_purge dumps the heat as a 360° shockwave that shoves rivals
// behind you — cooling and weapon in one button. Balance rule the verifier
// enforces: a sane driver can always purge out of trouble (no stall-lock).
import { clamp } from './rng.js';

export const STALL_TEMP = 100;      // °C — cross it and the engine stalls
export const SWEET_SPOT = 92;       // °C — above this the heat bonus is maxed

export function heat_speed_bonus(temp) {
  // +0% cold -> +16% at the sweet spot, flat (and terrifying) beyond it
  return 1 + 0.16 * clamp((temp - 40) / (SWEET_SPOT - 40), 0, 1);
}

// advance one kart's temperature; returns events that fired this tick
export function update_core_heat(kart, dt, input) {
  const ev = [];
  const phys = kart.phys;
  const speed_frac = clamp(kart.speed / phys.top_speed, 0, 1.3);
  let rate = 0;
  rate += speed_frac * speed_frac * 6.1;                 // full throttle cooks
  if (kart.drifting) rate += 6.5;                        // drifting cooks faster
  if (kart.boost_time > 0) rate += 3.0;
  if (input.brake) rate -= 9;                            // lifting off cools
  rate -= 2.4;                                           // ambient radiator
  if (kart.heat_lock_time > 0) rate = Math.min(rate, -1.5); // Cryo Gel freeze
  if (kart.offtrack) rate -= 3.5;                        // ash banks smother heat
  kart.temp = clamp(kart.temp + rate * phys.heat_rate * dt, 18, 118);
  kart.purge_cd = Math.max(0, kart.purge_cd - dt);
  if (kart.temp >= STALL_TEMP + (phys.heat_capacity - 100) && kart.stall_time <= 0) {
    if (kart.phoenix) {
      kart.phoenix = false; kart.temp = 55; ev.push('phoenix_revive');
    } else {
      kart.stall_time = 1.6; kart.temp = 62; ev.push('thermal_stall');
    }
  }
  return ev;
}

// Vent Purge: dump heat, shockwave behind. Returns the wave descriptor the
// director applies to rivals (and the renderer draws as the blue-white ring).
export function trigger_vent_purge(kart) {
  if (kart.purge_cd > 0 || kart.stall_time > 0 || kart.spin_time > 0) return null;
  if (kart.temp < 45) return null;                        // need real heat to vent
  const charge = kart.vent_charge ? 2 : 1;
  kart.vent_charge = false;
  const dumped = kart.temp - 34;
  kart.temp = 34;
  kart.purge_cd = kart.phys.purge_cooldown;
  kart.purge_anim = 0.55;
  return {
    owner: kart, z: kart.z, x: kart.x,
    radius: (5200 + dumped * 55) * kart.phys.purge_power * charge,
    power: kart.phys.purge_power * charge * (0.55 + dumped / 90),
    dumped,
  };
}

// what a purge wave does to one victim (shield eats it, weight resists it)
export function apply_purge_wave(wave, victim) {
  if (victim === wave.owner || victim.finished) return null;
  const dz = victim.z - wave.z;                          // wave fires backwards
  if (dz > 400 || dz < -wave.radius) return null;
  if (Math.abs(victim.x - wave.x) > 1.5) return null;
  if (victim.reflect_time > 0) { // Obsidian Mirror bounces the purge home
    victim.reflect_time = 0;
    wave.owner.speed *= 0.55;
    wave.owner.temp = clamp(wave.owner.temp + 8, 18, 118);
    return 'reflected';
  }
  if (victim.shield_time > 0) { victim.shield_time = 0; return 'shield_block'; }
  const shove = wave.power * (1 - Math.abs(dz) / wave.radius) * (6 / victim.phys.weight);
  victim.speed *= clamp(1 - 0.42 * shove, 0.25, 1);
  victim.x += (victim.x >= wave.x ? 1 : -1) * 0.35 * shove;
  victim.temp = clamp(victim.temp + 9 * shove, 18, 118); // your heat becomes theirs
  if (shove > 0.85) victim.spin_time = Math.max(victim.spin_time, 0.9);
  return 'purged';
}
