// rng.js — deterministic seeded random (mulberry32) so shot scenes and the
// headless verifier replay the exact same race every run.
export function make_rng(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function rng_range(rng, lo, hi) { return lo + rng() * (hi - lo); }
export function rng_pick(rng, arr) { return arr[Math.floor(rng() * arr.length) % arr.length]; }
export const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
export const lerp = (a, b, t) => a + (b - a) * t;
