// hud.js — race HUD built to survive a 480px thumbnail: huge POS / LAP,
// a Core Heat gauge with the °C number, item slot, live minimap, standings,
// weather + route badge and the named-corner callout.
import { round_rect } from './render.js';
import { clamp } from './rng.js';
import { corner_callout, route_chip } from './tracks.js';

const FONT = 'system-ui, "Segoe UI", sans-serif';
function plate(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(12,7,14,${alpha})`;
  round_rect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,160,0.35)'; ctx.lineWidth = 2; ctx.stroke();
}
function big_text(ctx, text, x, y, size, color = '#fff', align = 'left', weight = 900) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size * 0.09); ctx.strokeStyle = 'rgba(10,5,10,0.85)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}

export function draw_hud(ctx, vp, state, focus, opts = {}) {
  const W = vp.w, H = vp.h, u = Math.min(W, H) / 800; // unit scale
  ctx.save(); ctx.translate(vp.x, vp.y);
  // POS + LAP top-left, thumbnail-first
  plate(ctx, 18 * u, 16 * u, 252 * u, 118 * u);
  big_text(ctx, `POS ${focus.position}/${state.racers.length}`, 38 * u, 56 * u, 54 * u,
    focus.position === 1 ? '#ffd92a' : '#ffffff');
  big_text(ctx, state.mode === 'survival' ? `ALIVE ${state.racers.filter(r => !r.finished).length}` :
    `LAP ${Math.min(focus.lap, state.laps)}/${state.laps}`, 38 * u, 108 * u, 38 * u, '#ffd9a0');
  // minimap top-right
  draw_minimap(ctx, W - 196 * u, 16 * u, 178 * u, 178 * u, state, focus);
  // weather + route badge, top centre — readable at thumbnail size
  if (state.weather) {
    const badge = `${state.weather.icon} ${state.weather.name.toUpperCase()} · ${route_chip(state.route)}`;
    ctx.font = `900 ${27 * u}px ${FONT}`;
    const bw = ctx.measureText(badge).width + 44 * u;
    plate(ctx, W / 2 - bw / 2, 16 * u, bw, 52 * u, 0.72);
    big_text(ctx, badge, W / 2, 43 * u, 27 * u, state.weather.color, 'center');
  }
  // named-corner callout: the next of the 120 corners, with its arrow
  const callout = state.corner_callout || corner_callout(state.track, focus.z);
  if (callout) {
    const label = `⚠ ${callout.label}`;
    ctx.font = `900 ${34 * u}px ${FONT}`;
    const cw = ctx.measureText(label).width + 48 * u;
    plate(ctx, W / 2 - cw / 2, 78 * u, cw, 58 * u, 0.66);
    big_text(ctx, label, W / 2, 108 * u, 34 * u, '#ffd92a', 'center');
  }
  // item slot bottom-left
  plate(ctx, 18 * u, H - 148 * u, 128 * u, 128 * u);
  if (focus.item) {
    big_text(ctx, focus.item.icon, 82 * u, H - 96 * u, 62 * u, focus.item.color, 'center');
    ctx.font = `800 ${19 * u}px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
    ctx.fillText(focus.item.name.split(' ')[0].toUpperCase(), 82 * u, H - 42 * u);
  } else {
    big_text(ctx, '?', 82 * u, H - 88 * u, 58 * u, 'rgba(255,255,255,0.35)', 'center');
    ctx.font = `800 ${18 * u}px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillText('NO ITEM', 82 * u, H - 42 * u);
  }
  // Core Heat gauge bottom-right: arc + huge °C + purge readiness
  draw_heat_gauge(ctx, W - 118 * u, H - 122 * u, 92 * u, focus);
  // speed above gauge
  const kmh = Math.round(focus.speed / 62);
  big_text(ctx, `${kmh}`, W - 118 * u, H - 248 * u, 52 * u, '#fff', 'center');
  ctx.font = `800 ${20 * u}px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = '#ffd9a0';
  ctx.fillText('km/h', W - 118 * u, H - 214 * u);
  // standings strip left, under POS (compact, names + gap)
  if (opts.standings && state.standings) {
    const rows = state.standings.slice(0, 8);
    plate(ctx, 18 * u, 146 * u, 196 * u, rows.length * 30 * u + 16 * u, 0.5);
    rows.forEach((r, i) => {
      const y = 146 * u + 24 * u + i * 30 * u;
      ctx.fillStyle = r.kart_def.color;
      ctx.fillRect(30 * u, y - 9 * u, 16 * u, 18 * u);
      ctx.font = `${r === focus ? 900 : 700} ${21 * u}px ${FONT}`;
      ctx.textAlign = 'left'; ctx.fillStyle = r === focus ? '#ffd92a' : '#f4ead8';
      ctx.fillText(`${i + 1} ${r.name}`, 54 * u, y);
      if (r.finished && !r.eliminated) { ctx.textAlign = 'right'; ctx.fillText('🏁', 202 * u, y); }
      if (r.eliminated) { ctx.textAlign = 'right'; ctx.fillText('🌋', 202 * u, y); }
    });
  }
  // centre announcements
  if (opts.announce) {
    big_text(ctx, opts.announce, W / 2, H * 0.30, 74 * u, opts.announce_color || '#ffd92a', 'center');
  }
  if (focus.spin_time > 0) big_text(ctx, 'SPUN OUT!', W / 2, H * 0.42, 52 * u, '#ff5a3a', 'center');
  if (focus.stall_time > 0) big_text(ctx, '🌡 THERMAL STALL!', W / 2, H * 0.42, 52 * u, '#ff3a2a', 'center');
  if (focus.blind_time > 0) {
    ctx.fillStyle = `rgba(120,118,120,${clamp(focus.blind_time / 3, 0, 0.55)})`;
    ctx.fillRect(0, 0, W, H);
    big_text(ctx, 'ASH SCREEN!', W / 2, H * 0.42, 48 * u, '#fff', 'center');
  }
  if (focus.drifting) {
    const tier = focus.drift_charge > 2.1 ? 3 : focus.drift_charge > 1.25 ? 2 : focus.drift_charge > 0.55 ? 1 : 0;
    if (tier) big_text(ctx, ['','BLUE BOOST','ORANGE BOOST','WHITE BOOST'][tier],
      W / 2, H * 0.80, 40 * u, ['','#37c8e8','#ff8c2a','#ffffff'][tier], 'center');
  }
  if (opts.countdown > 0) {
    const n = Math.ceil(opts.countdown);
    big_text(ctx, opts.countdown > 0.25 ? String(Math.min(3, n)) : 'GO!', W / 2, H * 0.38, 150 * u,
      opts.countdown > 0.25 ? '#fff' : '#37e8a8', 'center');
  }
  ctx.restore();
}

function draw_heat_gauge(ctx, cx, cy, r, focus) {
  const u = r / 92;
  ctx.fillStyle = 'rgba(12,7,14,0.62)';
  ctx.beginPath(); ctx.arc(cx, cy, r + 14 * u, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,160,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  const start = Math.PI * 0.78, sweep = Math.PI * 1.44;
  // track arc
  ctx.lineWidth = 17 * u; ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.arc(cx, cy, r - 12 * u, start, start + sweep); ctx.stroke();
  // heat arc, colour climbs blue -> orange -> red
  const frac = clamp(focus.temp / 110, 0, 1);
  const grad = ctx.createLinearGradient(cx - r, cy + r, cx + r, cy - r);
  grad.addColorStop(0, '#37c8e8'); grad.addColorStop(0.55, '#ffb02a'); grad.addColorStop(0.85, '#ff5a00'); grad.addColorStop(1, '#ff2a1a');
  ctx.strokeStyle = grad;
  ctx.beginPath(); ctx.arc(cx, cy, r - 12 * u, start, start + sweep * frac); ctx.stroke();
  // stall tick at 100
  const ta = start + sweep * (100 / 110);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 4 * u;
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(ta) * (r - 26 * u), cy + Math.sin(ta) * (r - 26 * u));
  ctx.lineTo(cx + Math.cos(ta) * (r + 2 * u), cy + Math.sin(ta) * (r + 2 * u));
  ctx.stroke();
  const hot = focus.temp >= 92;
  big_text(ctx, `${Math.round(focus.temp)}°C`, cx, cy - 8 * u, 52 * u, hot ? '#ff4a2a' : '#ffffff', 'center');
  ctx.font = `900 ${19 * u}px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillStyle = focus.purge_cd <= 0 && focus.temp >= 45 ? '#bfe6ff' : 'rgba(255,255,255,0.55)';
  ctx.fillText(focus.purge_cd <= 0 && focus.temp >= 45 ? 'V · VENT PURGE READY' : 'CORE HEAT', cx, cy + 34 * u);
}

function draw_minimap(ctx, x, y, w, h, state, focus) {
  const u = w / 178;
  plate(ctx, x, y, w, h, 0.55);
  const map = state.track.map, pad = 16 * u;
  const px = t => x + pad + t * (w - pad * 2), py = t => y + pad + t * (h - pad * 2);
  ctx.strokeStyle = 'rgba(244,234,216,0.85)'; ctx.lineWidth = 5 * u; ctx.lineJoin = 'round';
  ctx.beginPath();
  map.forEach(([mx, mz], i) => i === 0 ? ctx.moveTo(px(mx), py(mz)) : ctx.lineTo(px(mx), py(mz)));
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,122,26,0.8)'; ctx.lineWidth = 2 * u; ctx.stroke();
  const L = state.track.length;
  for (const r of state.racers) {
    const idx = Math.floor((((r.z % L) + L) % L) / L * map.length) % map.length;
    const [mx, mz] = map[idx];
    ctx.fillStyle = r === focus ? '#ffd92a' : r.kart_def.color;
    ctx.beginPath(); ctx.arc(px(mx), py(mz), (r === focus ? 7 : 5) * u, 0, 7); ctx.fill();
    ctx.strokeStyle = '#141216'; ctx.lineWidth = 1.6 * u; ctx.stroke();
  }
  ctx.font = `900 ${17 * u}px ${FONT}`; ctx.textAlign = 'left'; ctx.fillStyle = '#ffd9a0';
  ctx.fillText(state.track.name.toUpperCase(), x + 12 * u, y + h - 12 * u);
}
