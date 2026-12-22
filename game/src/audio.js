// audio.js — procedural WebAudio foley: engine hum pitched by speed/heat,
// drift screech, vent-purge boom, item chime, countdown beeps. No assets.
let ctx = null, master = null, engine_osc = null, engine_gain = null, muted = false;

export function audio_init() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    engine_osc = ctx.createOscillator(); engine_osc.type = 'sawtooth';
    const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 900;
    engine_gain = ctx.createGain(); engine_gain.gain.value = 0;
    engine_osc.connect(filt).connect(engine_gain).connect(master);
    engine_osc.start();
  } catch (e) { ctx = null; }
}
export function audio_mute_toggle() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5; return muted; }
export const audio_muted = () => muted;

export function audio_engine(speed_frac, temp, racing) {
  if (!ctx || !engine_osc) return;
  const t = ctx.currentTime;
  engine_osc.frequency.setTargetAtTime(55 + speed_frac * 165 + Math.max(0, temp - 80) * 1.4, t, 0.06);
  engine_gain.gain.setTargetAtTime(racing ? 0.045 + speed_frac * 0.05 : 0, t, 0.1);
}

function blip(freq, dur, type = 'sine', vol = 0.16, slide = 0) {
  if (!ctx) return;
  const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function noise_burst(dur, vol, lowpass) {
  if (!ctx) return;
  const t = ctx.currentTime, len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lowpass;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(f).connect(g).connect(master); src.start(t);
}

export const sfx = {
  countdown: final => blip(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.12),
  item_box: () => { blip(990, 0.12, 'sine', 0.14); setTimeout(() => blip(1320, 0.16, 'sine', 0.14), 70); },
  item_use: () => blip(660, 0.18, 'triangle', 0.15, 440),
  purge: () => { noise_burst(0.55, 0.5, 700); blip(90, 0.5, 'sine', 0.4, -50); },
  drift_boost: tier => blip(520 + tier * 220, 0.3, 'sawtooth', 0.1, 600),
  spin: () => blip(700, 0.45, 'square', 0.1, -560),
  stall: () => { noise_burst(0.4, 0.3, 400); blip(160, 0.5, 'sawtooth', 0.14, -110); },
  shield: () => blip(1180, 0.2, 'sine', 0.13, -300),
  finish: () => [660, 880, 1100, 1320].forEach((f, i) => setTimeout(() => blip(f, 0.32, 'triangle', 0.16), i * 130)),
  click: () => blip(740, 0.07, 'triangle', 0.1),
};
