// drift_physics.js — hold drift through a corner to charge mini-turbo tiers
// (blue -> orange -> white sparks), release for the boost. Slipstream rewards
// sitting in a rival's wake. Both feed Core Heat, so style is also risk.
import { clamp } from './rng.js';

export const DRIFT_TIERS = [
  { tier: 0, charge: 0,    boost: 0,    spark: null,      label: '' },
  { tier: 1, charge: 0.55, boost: 0.7,  spark: '#37c8e8', label: 'BLUE BOOST' },
  { tier: 2, charge: 1.25, boost: 1.25, spark: '#ff8c2a', label: 'ORANGE BOOST' },
  { tier: 3, charge: 2.1,  boost: 2.0,  spark: '#ffffff', label: 'WHITE BOOST' },
];

export function drift_boost_tier(charge_seconds) {
  let best = DRIFT_TIERS[0];
  for (const t of DRIFT_TIERS) if (charge_seconds >= t.charge) best = t;
  return best;
}

// per-tick drift state; input: {steer:-1..1, drift:bool}
export function update_drift(kart, dt, input) {
  const ev = [];
  const fast_enough = kart.speed > kart.phys.top_speed * 0.42;
  if (input.drift && Math.abs(input.steer) > 0.25 && fast_enough && kart.spin_time <= 0) {
    if (!kart.drifting) { kart.drifting = true; kart.drift_dir = Math.sign(input.steer); kart.drift_charge = 0; }
    if (Math.sign(input.steer) === kart.drift_dir) kart.drift_charge += dt * (0.8 + kart.phys.drift_grip * 0.45);
    kart.steer_visual = kart.drift_dir * 0.85;
  } else if (kart.drifting) {
    kart.drifting = false;
    const tier = drift_boost_tier(kart.drift_charge);
    if (tier.tier > 0) {
      kart.boost_time = Math.max(kart.boost_time, tier.boost);
      kart.boost_tier = tier.tier;
      kart.temp = clamp(kart.temp + tier.tier * 3.5, 18, 118);
      ev.push('drift_boost_' + tier.tier);
    }
    kart.drift_charge = 0;
  }
  return ev;
}

// slipstream: find the best wake to sit in; returns 0..1 strength
export function slipstream_strength(kart, field) {
  const range = kart.sail_time > 0 ? 15000 : 5200;
  let best = 0;
  for (const other of field) {
    if (other === kart || other.finished) continue;
    const dz = other.z - kart.z;
    if (dz <= 600 || dz > range) continue;
    const dx = Math.abs(other.x - kart.x);
    if (dx > 0.42) continue;
    best = Math.max(best, (1 - dz / range) * (1 - dx / 0.42));
  }
  return best;
}
