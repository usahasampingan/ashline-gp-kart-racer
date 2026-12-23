// render.js — pseudo-3D chase camera over the segment road: gradient volcanic
// sky, pyroclastic cloud wall, lava-edged rumble strips, procedural kart
// sprites drawn from behind, drift sparks and the Vent Purge shockwave ring.
import { SEG_LEN, ROAD_W } from './tracks.js';
import { clamp, lerp, make_rng } from './rng.js';

const CAM_DEPTH = 0.86, CAM_HEIGHT = 1150, CAM_BACK = 2550, DRAW_SEGS = 95;
const ash_rng = make_rng(4242);
const ASH = Array.from({ length: 90 }, () => ({ x: ash_rng(), y: ash_rng(), s: 0.4 + ash_rng(), v: 0.008 + ash_rng() * 0.02 }));

function project(cam_x, cam_y, cam_z, wx, wy, wz, W, H) {
  const dz = Math.max(1, wz - cam_z);
  const scale = CAM_DEPTH / dz;
  return {
    x: W / 2 + scale * (wx - cam_x) * (W / 2),
    y: H / 2 - scale * (wy - cam_y) * (H / 2),
    w: scale * ROAD_W * (W / 2),
    scale,
  };
}

export function draw_backdrop(ctx, W, H, track, sky_offset, cloud_grow, time) {
  const p = track.palette;
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  g.addColorStop(0, p.sky_top); g.addColorStop(0.55, p.sky_mid); g.addColorStop(1, p.sky_low);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H * 0.62);
  // below the horizon is scorched ground, never sky colour — the road ribbon
  // paints over the middle of this, the warm ash flanks make it read dark
  ctx.fillStyle = p.ground; ctx.fillRect(0, H * 0.62, W, H * 0.38);
  // low sun through the ash
  const sun_x = W * 0.72 - (sky_offset % W) * 0.12, sun_y = H * 0.30;
  const sg = ctx.createRadialGradient(sun_x, sun_y, 4, sun_x, sun_y, H * 0.24);
  sg.addColorStop(0, p.sun); sg.addColorStop(0.25, p.sky_low + 'cc'); sg.addColorStop(1, 'transparent');
  ctx.fillStyle = sg; ctx.fillRect(0, 0, W, H * 0.65);
  ctx.fillStyle = p.sun;
  ctx.beginPath(); ctx.arc(sun_x, sun_y, H * 0.045, 0, 7); ctx.fill();
  // volcano cone + eruption column
  const vx = W * 0.30 - (sky_offset % W) * 0.2, base = H * 0.60, peak = H * 0.16;
  ctx.fillStyle = p.far;
  ctx.beginPath();
  ctx.moveTo(vx - W * 0.34, base); ctx.lineTo(vx - W * 0.045, peak); ctx.lineTo(vx + W * 0.045, peak);
  ctx.lineTo(vx + W * 0.36, base); ctx.closePath(); ctx.fill();
  // lava rivulets down the cone
  ctx.strokeStyle = p.lava; ctx.lineWidth = Math.max(2, H * 0.006); ctx.globalAlpha = 0.9;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(vx + i * W * 0.016, peak + 4);
    ctx.quadraticCurveTo(vx + i * W * 0.07, H * 0.40, vx + i * W * 0.13, base);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // pyroclastic cloud wall — the monster behind every race
  draw_pyro_cloud(ctx, W, H, vx, peak, cloud_grow, time, p);
  // near ridge silhouette, kept low so the road vanishing point stays clear
  ctx.fillStyle = p.near;
  ctx.beginPath(); ctx.moveTo(0, H * 0.64);
  for (let x = 0; x <= W; x += W / 14) {
    const hgt = H * (0.585 + 0.035 * Math.sin(x * 0.011 + sky_offset * 0.002));
    ctx.lineTo(x, hgt);
  }
  ctx.lineTo(W, H * 0.64); ctx.closePath(); ctx.fill();
}

function draw_pyro_cloud(ctx, W, H, vx, peak, grow, time, p) {
  // billowing orange-black wall; `grow` 0..1 scales it (survival / cover)
  const rng = make_rng(97);
  const base_r = H * (0.065 + grow * 0.095);
  for (let i = 0; i < 46; i++) {
    const t = i / 46;
    const cx = vx + (rng() - 0.5) * W * (0.30 + grow * 0.44) + Math.sin(time * 0.4 + i) * 6;
    const cy = peak - t * H * (0.08 + grow * 0.10) + (rng() - 0.5) * H * 0.05;
    const r = base_r * (0.45 + rng() * 0.85) * (1 - t * 0.35);
    const hot = rng();
    const grad = ctx.createRadialGradient(cx, cy + r * 0.35, r * 0.1, cx, cy, r);
    if (hot > 0.55) { grad.addColorStop(0, '#ffb02a'); grad.addColorStop(0.45, '#e8641e'); grad.addColorStop(1, 'rgba(40,14,10,0)'); }
    else { grad.addColorStop(0, '#4a2c28'); grad.addColorStop(0.6, '#241216'); grad.addColorStop(1, 'rgba(20,8,10,0)'); }
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
  }
  // glowing core at the crater mouth
  const cg = ctx.createRadialGradient(vx, peak, 2, vx, peak, H * 0.13);
  cg.addColorStop(0, '#fff3c8'); cg.addColorStop(0.4, '#ff8c2a'); cg.addColorStop(1, 'transparent');
  ctx.fillStyle = cg; ctx.fillRect(vx - H * 0.15, peak - H * 0.15, H * 0.3, H * 0.3);
}

function poly(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

// procedural kart seen from behind; w = on-screen width
export function draw_kart(ctx, cx, cy, w, kart_def, opts = {}) {
  const h = w * 0.62;
  ctx.save();
  ctx.translate(cx, cy);
  if (opts.tilt) ctx.rotate(opts.tilt);
  if (opts.spin) ctx.rotate(Math.sin(opts.spin * 22) * 0.5);
  // ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath(); ctx.ellipse(0, h * 0.06, w * 0.52, h * 0.13, 0, 0, 7); ctx.fill();
  const body = kart_def.color, accent = kart_def.accent;
  // rear wheels (big, chunky, wider than the body so the kart reads at once)
  for (const s of [-1, 1]) {
    const wx = s * w * 0.42, wy = -h * 0.15, ww = w * 0.24, wh = h * 0.58;
    ctx.fillStyle = '#100e12';
    round_rect(ctx, wx - ww / 2, wy - wh / 2, ww, wh, ww * 0.30); ctx.fill();
    ctx.fillStyle = '#2e2a33';
    round_rect(ctx, wx - ww * 0.34, wy - wh * 0.36, ww * 0.68, wh * 0.72, ww * 0.2); ctx.fill();
    // tread blocks + hub
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    for (let t = -1; t <= 1; t++) ctx.fillRect(wx - ww * 0.34, wy + t * wh * 0.24 - wh * 0.045, ww * 0.68, wh * 0.09);
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(wx, wy, ww * 0.19, 0, 7); ctx.fill();
    ctx.fillStyle = '#141216';
    ctx.beginPath(); ctx.arc(wx, wy, ww * 0.08, 0, 7); ctx.fill();
    // front wheels peeking out ahead of the side pods
    ctx.fillStyle = '#100e12';
    round_rect(ctx, s * w * 0.455 - w * 0.065, -h * 0.54, w * 0.13, h * 0.34, w * 0.045); ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(s * w * 0.455, -h * 0.37, w * 0.032, 0, 7); ctx.fill();
  }
  // chassis / body shell
  const bg = ctx.createLinearGradient(0, -h, 0, 0);
  bg.addColorStop(0, shade(body, 38)); bg.addColorStop(0.55, body); bg.addColorStop(1, shade(body, -42));
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(-w * 0.40, -h * 0.10);
  ctx.quadraticCurveTo(-w * 0.44, -h * 0.52, -w * 0.26, -h * 0.60);
  ctx.lineTo(w * 0.26, -h * 0.60);
  ctx.quadraticCurveTo(w * 0.44, -h * 0.52, w * 0.40, -h * 0.10);
  ctx.quadraticCurveTo(0, h * 0.04, -w * 0.40, -h * 0.10);
  ctx.closePath(); ctx.fill();
  // side pods over the rear axle + dark rear bumper line
  for (const s of [-1, 1]) {
    ctx.fillStyle = shade(body, -26);
    round_rect(ctx, s * w * 0.30 - w * 0.11, -h * 0.46, w * 0.22, h * 0.30, w * 0.05); ctx.fill();
    ctx.fillStyle = accent;
    ctx.fillRect(s * w * 0.30 - w * 0.11, -h * 0.46, w * 0.22, h * 0.055);
  }
  ctx.fillStyle = 'rgba(10,8,12,0.75)';
  ctx.fillRect(-w * 0.34, -h * 0.145, w * 0.68, h * 0.07);
  // twin racing stripes + number roundel on the rear deck
  ctx.fillStyle = accent;
  ctx.fillRect(-w * 0.085, -h * 0.60, w * 0.05, h * 0.50);
  ctx.fillRect(w * 0.035, -h * 0.60, w * 0.05, h * 0.50);
  ctx.beginPath(); ctx.arc(0, -h * 0.31, w * 0.105, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(10,8,12,0.6)'; ctx.lineWidth = Math.max(1.5, w * 0.012); ctx.stroke();
  ctx.fillStyle = '#1a1216';
  ctx.font = `900 ${Math.max(8, w * 0.14)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(opts.number ?? 7), 0, -h * 0.305);
  // seat + driver torso + helmet (helmet clearly the highest point)
  ctx.fillStyle = '#241d24';
  round_rect(ctx, -w * 0.16, -h * 0.84, w * 0.32, h * 0.32, w * 0.06); ctx.fill();
  ctx.fillStyle = shade(body, -18);
  round_rect(ctx, -w * 0.125, -h * 0.92, w * 0.25, h * 0.28, w * 0.07); ctx.fill();
  // arms reaching forward to the wheel
  ctx.strokeStyle = shade(body, -34); ctx.lineWidth = w * 0.055; ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(s * w * 0.11, -h * 0.84);
    ctx.quadraticCurveTo(s * w * 0.20, -h * 0.74, s * w * 0.17, -h * 0.63); ctx.stroke();
  }
  const hg = ctx.createRadialGradient(-w * 0.045, -h * 1.10, w * 0.02, 0, -h * 1.02, w * 0.17);
  hg.addColorStop(0, '#ffffff'); hg.addColorStop(0.35, accent); hg.addColorStop(1, shade(accent, -55));
  ctx.fillStyle = hg;
  ctx.beginPath(); ctx.arc(0, -h * 1.02, w * 0.155, 0, 7); ctx.fill();
  ctx.fillStyle = body;
  ctx.fillRect(-w * 0.032, -h * 1.175, w * 0.064, h * 0.31); // helmet stripe
  ctx.fillStyle = 'rgba(10,8,12,0.55)';
  ctx.fillRect(-w * 0.155, -h * 0.925, w * 0.31, h * 0.045); // helmet rim shadow
  // rear wing: narrower than the tyres, below the helmet, on visible struts
  // with endplates — a wing, not a brim
  ctx.fillStyle = '#1c171e';
  ctx.fillRect(-w * 0.155, -h * 0.78, w * 0.04, h * 0.24);
  ctx.fillRect(w * 0.115, -h * 0.78, w * 0.04, h * 0.24);
  const sg2 = ctx.createLinearGradient(0, -h * 0.86, 0, -h * 0.72);
  sg2.addColorStop(0, shade(body, 34)); sg2.addColorStop(1, shade(body, -34));
  ctx.fillStyle = sg2;
  round_rect(ctx, -w * 0.33, -h * 0.86, w * 0.66, h * 0.135, w * 0.035); ctx.fill();
  ctx.fillStyle = accent;
  ctx.fillRect(-w * 0.33, -h * 0.86, w * 0.66, h * 0.04);
  for (const s of [-1, 1]) { // endplates
    ctx.fillStyle = shade(body, -18);
    round_rect(ctx, s * w * 0.33 - w * 0.018, -h * 0.94, w * 0.036, h * 0.24, w * 0.014); ctx.fill();
    ctx.fillStyle = accent;
    ctx.fillRect(s * w * 0.33 - w * 0.018, -h * 0.94, w * 0.036, h * 0.04);
  }
  // exhaust stacks + flame
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#3a343c';
    round_rect(ctx, s * w * 0.24 - w * 0.045, -h * 0.30, w * 0.09, h * 0.24, w * 0.03); ctx.fill();
    if (opts.flame > 0) {
      const fl = h * (0.16 + opts.flame * 0.42) * (0.8 + Math.random() * 0.45);
      const fg = ctx.createLinearGradient(0, -h * 0.06, 0, fl);
      fg.addColorStop(0, '#bfe6ff'); fg.addColorStop(0.35, '#37c8e8'); fg.addColorStop(0.7, '#ff8c2a'); fg.addColorStop(1, 'transparent');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(s * w * 0.24 - w * 0.055, -h * 0.06);
      ctx.lineTo(s * w * 0.24, fl);
      ctx.lineTo(s * w * 0.24 + w * 0.055, -h * 0.06);
      ctx.closePath(); ctx.fill();
    }
  }
  if (opts.shield) {
    ctx.strokeStyle = 'rgba(55,232,168,0.85)'; ctx.lineWidth = Math.max(2, w * 0.02);
    ctx.beginPath(); ctx.ellipse(0, -h * 0.52, w * 0.58, h * 0.78, 0, 0, 7); ctx.stroke();
  }
  ctx.restore();
}

export function round_rect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255), g = clamp(((n >> 8) & 255) + amt, 0, 255), b = clamp((n & 255) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}

// main chase view into viewport rect {x,y,w,h}; camera follows `focus` racer
export function draw_race_view(ctx, vp, state, focus, time, fx) {
  const { track } = state, p = track.palette;
  ctx.save();
  ctx.beginPath(); ctx.rect(vp.x, vp.y, vp.w, vp.h); ctx.clip();
  ctx.translate(vp.x, vp.y);
  const W = vp.w, H = vp.h;
  const cloud_grow = state.mode === 'survival'
    ? clamp(1 - (focus.z - state.cloud_z) / 42000, 0.25, 1)
    : (fx.cloud_grow ?? 0.55);
  draw_backdrop(ctx, W, H, track, fx.sky_offset || 0, cloud_grow, time);

  const cam_z = focus.z - CAM_BACK;
  const base_idx = Math.floor(cam_z / SEG_LEN);
  const cam_seg = track.segments[((base_idx % track.seg_count) + track.seg_count) % track.seg_count];
  const cam_y = cam_seg.y + CAM_HEIGHT;
  const cam_x = focus.x * ROAD_W * 0.82;

  // project segments near -> far accumulating curve offset
  const proj = [];
  let x_off = 0, dx = 0;
  for (let n = 0; n <= DRAW_SEGS; n++) {
    const idx = (((base_idx + n) % track.seg_count) + track.seg_count) % track.seg_count;
    const seg = track.segments[idx];
    const wz = (base_idx + n) * SEG_LEN;
    const pr = project(cam_x, cam_y, cam_z, x_off, seg.y, wz, W, H);
    proj.push({ seg, idx, ...pr, wz, clip: H });
    x_off += dx; dx += seg.curve;
  }
  // sprite clip line: a sprite is hidden when a nearer crest rises above its
  // base, i.e. clip = highest (smallest y) road point nearer than the sprite
  let crest_y = H;
  for (let n = 0; n <= DRAW_SEGS; n++) {
    proj[n].clip = crest_y;
    crest_y = Math.min(crest_y, proj[n].y);
  }
  // painter far -> near: nearer opaque bands overpaint farther ones, which
  // is exactly the hill occlusion we want. (The old max_y gate shrank to the
  // horizon and skipped every near segment, leaving bare sky below it.)
  for (let n = DRAW_SEGS; n > 0; n--) {
    const a = proj[n - 1], b = proj[n];
    if (b.y > H + 60) continue;              // whole band below the screen
    if (a.y < -80 && b.y < -80) continue;    // whole band above the screen
    const alt = (a.idx % 2 === 0);
    // ground band (warm ash flanks; dark basalt road pops against them)
    ctx.fillStyle = alt ? p.ground : p.ground_alt;
    ctx.fillRect(0, Math.min(b.y, a.y), W, Math.abs(a.y - b.y) + 1);
    const r1 = a.w * 1.13, r2 = b.w * 1.13;
    // lava channel glowing outside the rumble, crust lip between the two
    poly(ctx, a.x - r1 * 1.34, a.y, a.x - r1, a.y, b.x - r2, b.y, b.x - r2 * 1.34, b.y, p.lava);
    poly(ctx, a.x + r1, a.y, a.x + r1 * 1.34, a.y, b.x + r2 * 1.34, b.y, b.x + r2, b.y, p.lava);
    // rumble strips
    const rum = (Math.floor(a.idx / 3) % 2 === 0) ? p.rumble : p.rumble_alt;
    poly(ctx, a.x - r1, a.y, a.x - a.w, a.y, b.x - b.w, b.y, b.x - r2, b.y, rum);
    poly(ctx, a.x + a.w, a.y, a.x + r1, a.y, b.x + r2, b.y, b.x + b.w, b.y, rum);
    // dark basalt asphalt, banded per segment so speed reads
    poly(ctx, a.x - a.w, a.y, a.x + a.w, a.y, b.x + b.w, b.y, b.x - b.w, b.y, alt ? p.road : p.road_alt);
    // pale edge lines just inside the rumble — the thumbnail-readable frame
    for (const s of [-1, 1]) {
      poly(ctx, a.x + s * a.w * 0.965, a.y, a.x + s * a.w * 0.905, a.y,
        b.x + s * b.w * 0.905, b.y, b.x + s * b.w * 0.965, b.y, 'rgba(244,234,216,0.9)');
    }
    // centre dashes
    if (Math.floor(a.idx / 3) % 2 === 0) {
      const lw1 = a.w * 0.045, lw2 = b.w * 0.045;
      poly(ctx, a.x - lw1, a.y, a.x + lw1, a.y, b.x + lw2, b.y, b.x - lw2, b.y, 'rgba(244,234,216,0.85)');
    }
    // start/finish checker band
    if (a.idx === 0) {
      for (let c = 0; c < 8; c++) {
        const fx1 = a.x - a.w + (2 * a.w * c) / 8, fx2 = a.x - a.w + (2 * a.w * (c + 1)) / 8;
        const gx1 = b.x - b.w + (2 * b.w * c) / 8, gx2 = b.x - b.w + (2 * b.w * (c + 1)) / 8;
        poly(ctx, fx1, a.y, fx2, a.y, gx2, b.y, gx1, b.y, c % 2 ? '#141216' : '#f4ead8');
      }
    }
  }

  // sprites far -> near: roadside, boxes, hazards, dropped, rival karts
  const sprite_at = (z, x) => {
    const rel = z - cam_z;
    if (rel < 300 || rel > DRAW_SEGS * SEG_LEN) return null;
    const n = clamp(Math.floor(rel / SEG_LEN), 0, DRAW_SEGS - 1);
    const a = proj[n], b = proj[n + 1] || a;
    const t = (rel - n * SEG_LEN) / SEG_LEN;
    return {
      x: lerp(a.x, b.x, t) + x * lerp(a.w, b.w, t),
      y: lerp(a.y, b.y, t),
      w: lerp(a.w, b.w, t),
      clip: a.clip,
    };
  };
  const draw_list = [];
  for (let n = DRAW_SEGS - 1; n >= 0; n--) {
    const { seg, idx } = proj[n];
    const seg_z = (base_idx + n) * SEG_LEN;
    for (const sp of seg.sprites) draw_list.push({ z: seg_z, kind: sp.kind, x: sp.x });
    for (const box of seg.boxes) if (box.taken <= 0) draw_list.push({ z: seg_z + 100, kind: 'itembox', x: box.x });
    for (const hz of seg.hazards) draw_list.push({ z: seg_z + 100, kind: 'hazard', x: hz.x, hz });
    void idx;
  }
  for (const hz of state.dropped) draw_list.push({ z: hz.z, kind: hz.kind, x: hz.x });
  // heat-gate shortcut arch, wrapped into the focus lap window
  if (track.shortcut) {
    let gate_z = Math.floor(focus.z / track.length) * track.length + track.shortcut.entry_z;
    if (gate_z < focus.z - track.length / 2) gate_z += track.length;
    draw_list.push({ z: gate_z, kind: 'heatgate', x: track.shortcut.gate_x });
  }
  // racer z is cumulative progress; wrap it into the focus racer's lap window
  // so lapped traffic physically ahead still renders ahead (and vice versa)
  const lap_len = track.length;
  for (const r of state.racers) {
    if (r === focus) continue;
    let rz = r.z;
    if (rz < focus.z - lap_len / 2) rz += lap_len;
    else if (rz > focus.z + lap_len / 2) rz -= lap_len;
    draw_list.push({ z: rz, kind: 'kart', x: r.x, racer: r });
  }
  if (state.ghost && state.mode === 'timetrial') draw_list.push({ z: state.ghost_z, kind: 'ghost', x: 0 });
  draw_list.sort((a, b) => b.z - a.z);

  for (const item of draw_list) {
    const s = sprite_at(item.z, item.x);
    if (!s || s.y > s.clip + 4) continue;
    if (item.kind === 'kart' || item.kind === 'ghost') {
      const r = item.racer;
      const kw = s.w * 0.54;
      if (kw < 4) continue;
      if (item.kind === 'ghost') ctx.globalAlpha = 0.45;
      draw_kart(ctx, s.x, s.y, kw, r ? r.kart_def : focus.kart_def, {
        tilt: r ? r.steer_visual * 0.16 : 0, spin: r && r.spin_time > 0 ? time : 0,
        flame: r && r.boost_time > 0 ? 1 : 0.25, shield: r && r.shield_time > 0,
        number: r ? r.position : 1,
      });
      ctx.globalAlpha = 1;
      if (r && kw > 46 && kw < 210) { // name plate over mid-distance rivals
        ctx.font = `800 ${Math.max(11, kw * 0.16)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(10,6,10,0.55)';
        const tw = ctx.measureText(r.name).width + 12;
        round_rect(ctx, s.x - tw / 2, s.y - kw * 0.95, tw, kw * 0.24, 6); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillText(r.name, s.x, s.y - kw * 0.83);
      }
    } else if (item.kind === 'itembox') {
      const bw = s.w * 0.36, bob = Math.sin(time * 3.2 + item.z * 0.01) * bw * 0.14;
      if (bw < 3) continue;
      // glow halo + ground shadow so the floating box reads over dark basalt
      const halo = ctx.createRadialGradient(s.x, s.y - bw * 0.95 + bob, bw * 0.1, s.x, s.y - bw * 0.95 + bob, bw * 1.15);
      halo.addColorStop(0, 'rgba(255,201,74,0.55)'); halo.addColorStop(1, 'transparent');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(s.x, s.y - bw * 0.95 + bob, bw * 1.15, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath(); ctx.ellipse(s.x, s.y, bw * 0.42, bw * 0.12, 0, 0, 7); ctx.fill();
      ctx.save(); ctx.translate(s.x, s.y - bw * 0.95 + bob); ctx.rotate(Math.sin(time * 2.4 + item.z) * 0.22);
      const bg2 = ctx.createLinearGradient(0, -bw / 2, 0, bw / 2);
      bg2.addColorStop(0, '#ffe9a8'); bg2.addColorStop(0.5, '#ffb02a'); bg2.addColorStop(1, '#e8641e');
      ctx.fillStyle = bg2; round_rect(ctx, -bw / 2, -bw / 2, bw, bw, bw * 0.18); ctx.fill();
      ctx.strokeStyle = '#fff3c8'; ctx.lineWidth = Math.max(1.5, bw * 0.05); ctx.stroke();
      ctx.fillStyle = '#5c2408'; ctx.font = `900 ${bw * 0.72}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('?', 0, bw * 0.04);
      ctx.restore();
    } else if (item.kind === 'hazard') {
      draw_hazard(ctx, s, item.hz, time, state);
    } else if (item.kind === 'mine') {
      const mw = s.w * 0.2; if (mw < 3) continue;
      ctx.fillStyle = '#241d24'; ctx.beginPath(); ctx.arc(s.x, s.y - mw * 0.3, mw * 0.5, 0, 7); ctx.fill();
      ctx.fillStyle = (Math.sin(time * 9) > 0 ? '#ff3a2a' : '#7a1408');
      ctx.beginPath(); ctx.arc(s.x, s.y - mw * 0.55, mw * 0.16, 0, 7); ctx.fill();
    } else if (item.kind === 'anchor') {
      const aw = s.w * 0.3; if (aw < 3) continue;
      ctx.strokeStyle = '#5c8ce8'; ctx.lineWidth = Math.max(2, aw * 0.14);
      ctx.beginPath(); ctx.moveTo(s.x, s.y - aw * 1.1); ctx.lineTo(s.x, s.y - aw * 0.15);
      ctx.moveTo(s.x - aw * 0.4, s.y - aw * 0.85); ctx.lineTo(s.x + aw * 0.4, s.y - aw * 0.85);
      ctx.moveTo(s.x - aw * 0.55, s.y - aw * 0.45); ctx.quadraticCurveTo(s.x, s.y + aw * 0.1, s.x + aw * 0.55, s.y - aw * 0.45);
      ctx.stroke();
    } else if (item.kind === 'ashscreen') {
      const aw = s.w * 1.1; if (aw < 6) continue;
      ctx.fillStyle = 'rgba(154,163,173,0.5)';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(s.x + (i - 2) * aw * 0.22, s.y - aw * 0.22 - (i % 2) * aw * 0.14, aw * 0.26, 0, 7); ctx.fill();
      }
    } else if (item.kind === 'heatgate') {
      // cracked shortcut arch: glows open-green at >=85°C, sealed red below
      const gw = s.w * 0.62;
      if (gw < 6) continue;
      const open = focus.temp >= 85;
      const glow = open ? '#37e8a8' : '#ff5a3a';
      ctx.fillStyle = '#241a20';
      ctx.fillRect(s.x - gw * 0.52, s.y - gw * 1.25, gw * 0.16, gw * 1.25);
      ctx.fillRect(s.x + gw * 0.36, s.y - gw * 1.25, gw * 0.16, gw * 1.25);
      ctx.fillRect(s.x - gw * 0.52, s.y - gw * 1.42, gw * 1.04, gw * 0.2);
      ctx.strokeStyle = glow; ctx.lineWidth = Math.max(2, gw * 0.045);
      ctx.strokeRect(s.x - gw * 0.36, s.y - gw * 1.22, gw * 0.72, gw * 1.22);
      ctx.beginPath(); // crack zigzag across the lintel
      ctx.moveTo(s.x - gw * 0.4, s.y - gw * 1.32); ctx.lineTo(s.x - gw * 0.12, s.y - gw * 1.22);
      ctx.lineTo(s.x + gw * 0.08, s.y - gw * 1.36); ctx.lineTo(s.x + gw * 0.4, s.y - gw * 1.26);
      ctx.stroke();
      if (gw > 70) {
        ctx.font = `900 ${Math.max(13, gw * 0.17)}px system-ui, sans-serif`;
        ctx.textAlign = 'center'; ctx.fillStyle = glow;
        ctx.fillText(open ? '85°C OPEN' : '85°C', s.x, s.y - gw * 1.58);
      }
    } else if (item.kind === 'shard' || item.kind === 'lamp') {
      const sw = s.w * (item.kind === 'lamp' ? 0.16 : 0.5);
      if (sw < 3) continue;
      if (item.kind === 'lamp') {
        ctx.strokeStyle = '#241d24'; ctx.lineWidth = Math.max(2, sw * 0.14);
        ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x, s.y - sw * 3.4); ctx.stroke();
        const lg = ctx.createRadialGradient(s.x, s.y - sw * 3.5, 1, s.x, s.y - sw * 3.5, sw * 1.5);
        lg.addColorStop(0, '#fff3c8'); lg.addColorStop(1, 'transparent');
        ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(s.x, s.y - sw * 3.5, sw * 1.5, 0, 7); ctx.fill();
      } else {
        ctx.fillStyle = p.near;
        ctx.beginPath();
        ctx.moveTo(s.x - sw * 0.5, s.y); ctx.lineTo(s.x - sw * 0.08, s.y - sw * 1.9);
        ctx.lineTo(s.x + sw * 0.22, s.y - sw * 1.1); ctx.lineTo(s.x + sw * 0.5, s.y);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = p.lava; ctx.lineWidth = Math.max(1, sw * 0.035);
        ctx.beginPath(); ctx.moveTo(s.x - sw * 0.08, s.y - sw * 1.9); ctx.lineTo(s.x + sw * 0.05, s.y); ctx.stroke();
      }
    }
  }

  // survival cloud wall looming behind the camera: hot glow low at the frame
  // edges plus dark billows rolling in at the bottom corners — the road and
  // rivals in the middle stay readable
  if (state.mode === 'survival' && cloud_grow > 0.55) {
    const a = (cloud_grow - 0.55) * 0.55;
    const cg2 = ctx.createLinearGradient(0, H, 0, H * 0.55);
    cg2.addColorStop(0, `rgba(232,100,30,${a})`); cg2.addColorStop(1, 'transparent');
    ctx.fillStyle = cg2; ctx.fillRect(0, H * 0.55, W, H * 0.45);
    const rng = make_rng(31337);
    for (let i = 0; i < 22; i++) {
      const side = i % 2 ? 1 : -1;
      const cx = side < 0 ? rng() * W * 0.20 : W - rng() * W * 0.20;
      const cy = H - rng() * H * 0.30 * cloud_grow;
      const r = H * (0.05 + rng() * 0.085) * cloud_grow;
      const grad = ctx.createRadialGradient(cx, cy + r * 0.3, r * 0.1, cx, cy, r);
      if (rng() > 0.5) { grad.addColorStop(0, 'rgba(255,140,42,0.75)'); grad.addColorStop(0.5, 'rgba(190,70,20,0.45)'); }
      else { grad.addColorStop(0, 'rgba(58,32,28,0.85)'); grad.addColorStop(0.6, 'rgba(30,16,18,0.55)'); }
      grad.addColorStop(1, 'transparent');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
    }
  }

  // --- weather overlay: fog/ash/cryo/storm by visibility, hero stays clear
  draw_weather_overlay(ctx, W, H, state, time);

  // --- hero kart (the focus racer), whole inside the frame at bottom centre
  const hero_w = W * 0.245;
  const hero_x = W / 2 + (focus.x - focus.x * 0.82) * W * 0.16;
  const bounce = Math.abs(Math.sin(time * 17)) * (focus.speed / focus.phys.top_speed) * H * 0.006;
  const hero_y = H * 0.962 - bounce;
  // vent purge shockwave ring
  if (focus.purge_anim > 0) {
    const t = 1 - focus.purge_anim / 0.55;
    ctx.save();
    ctx.globalAlpha = (1 - t) * 0.95;
    ctx.strokeStyle = '#bfe6ff'; ctx.lineWidth = 6 + t * 26;
    ctx.beginPath(); ctx.ellipse(hero_x, hero_y - hero_w * 0.22, hero_w * (0.5 + t * 2.6), hero_w * (0.16 + t * 0.85), 0, 0, 7); ctx.stroke();
    ctx.strokeStyle = '#37c8e8'; ctx.lineWidth = 3 + t * 12;
    ctx.beginPath(); ctx.ellipse(hero_x, hero_y - hero_w * 0.22, hero_w * (0.42 + t * 2.2), hero_w * (0.13 + t * 0.7), 0, 0, 7); ctx.stroke();
    ctx.restore();
  }
  // drift sparks
  if (focus.drifting || fx.force_sparks) {
    const tier = fx.spark_tier ?? (focus.drift_charge > 2.1 ? 3 : focus.drift_charge > 1.25 ? 2 : 1);
    const colors = ['#37c8e8', '#ff8c2a', '#ffffff'];
    const rng = make_rng(Math.floor(time * 24) + 5);
    for (let i = 0; i < 42; i++) {
      const side = i % 2 ? 1 : -1;
      const sx = hero_x + side * hero_w * 0.42 + (rng() - 0.5) * hero_w * 0.2;
      const sy = hero_y - rng() * hero_w * 0.1;
      ctx.strokeStyle = colors[tier - 1]; ctx.lineWidth = 2 + rng() * 3;
      ctx.beginPath(); ctx.moveTo(sx, sy);
      ctx.lineTo(sx - side * (14 + rng() * 46), sy + 6 + rng() * 26); ctx.stroke();
    }
  }
  draw_kart(ctx, hero_x, hero_y, hero_w, focus.kart_def, {
    tilt: focus.steer_visual * 0.20 + (focus.drifting ? focus.drift_dir * 0.10 : 0),
    spin: focus.spin_time > 0 ? time : 0,
    flame: focus.boost_time > 0 ? 1 : focus.speed > focus.phys.top_speed * 0.7 ? 0.45 : 0.12,
    shield: focus.shield_time > 0, number: focus.position,
  });
  // slipstream wind lines
  if (focus.slip > 0.25) {
    ctx.strokeStyle = `rgba(191,230,255,${focus.slip * 0.55})`; ctx.lineWidth = 3;
    const rng = make_rng(Math.floor(time * 18));
    for (let i = 0; i < 9; i++) {
      const y = H * (0.25 + rng() * 0.6), x = rng() * W;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 40 + rng() * 70); ctx.stroke();
    }
  }
  // falling ash
  ctx.fillStyle = 'rgba(240,230,220,0.55)';
  for (const a of ASH) {
    const ax = ((a.x + time * 0.012 * a.s) % 1) * W;
    const ay = ((a.y + time * a.v) % 1) * H;
    ctx.fillRect(ax, ay, 2.2 * a.s, 2.2 * a.s);
  }
  // heat vignette when running near the stall line
  if (focus.temp > 88) {
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.34, W / 2, H / 2, H * 0.85);
    vg.addColorStop(0, 'transparent');
    vg.addColorStop(1, `rgba(255,60,10,${clamp((focus.temp - 88) / 30, 0, 0.5)})`);
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

// Weather sight-lines: visibility < 1 lays fog over the far road; each of
// the 6 weathers also throws its own particles (ash, embers, snow, static).
function draw_weather_overlay(ctx, W, H, state, time) {
  const vis = state.visibility ?? 1;
  const id = state.weather ? state.weather.id : 'clear-ash';
  if (vis < 0.98) {
    const fog_colors = { ashfall: '109,98,90', 'sulfur-fog': '180,160,60',
      'ember-rain': '120,70,40', 'cryo-squall': '200,230,244', 'storm-static': '90,80,140' };
    const rgb = fog_colors[id] || '120,110,110';
    const g = ctx.createLinearGradient(0, H * 0.18, 0, H * 0.78);
    g.addColorStop(0, `rgba(${rgb},${(1 - vis) * 0.85})`);
    g.addColorStop(0.55, `rgba(${rgb},${(1 - vis) * 0.42})`);
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  const rng = make_rng(Math.floor(time * 14) + 77);
  if (id === 'ashfall' || id === 'sulfur-fog') {
    ctx.fillStyle = id === 'ashfall' ? 'rgba(230,220,205,0.8)' : 'rgba(242,209,58,0.55)';
    for (let i = 0; i < 130; i++) ctx.fillRect(rng() * W, rng() * H, 3.4, 3.4);
  } else if (id === 'ember-rain') {
    ctx.strokeStyle = 'rgba(255,140,42,0.85)'; ctx.lineWidth = 2.4;
    for (let i = 0; i < 60; i++) {
      const x = rng() * W, y = rng() * H;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 7, y + 22 + rng() * 18); ctx.stroke();
    }
  } else if (id === 'cryo-squall') {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 110; i++) {
      ctx.beginPath(); ctx.arc(rng() * W, rng() * H, 2 + rng() * 2.6, 0, 7); ctx.fill();
    }
  } else if (id === 'storm-static') {
    if (Math.sin(time * 2.7) > 0.93) { // lightning flash frames
      ctx.fillStyle = 'rgba(220,210,255,0.28)'; ctx.fillRect(0, 0, W, H);
    }
    ctx.strokeStyle = 'rgba(200,168,255,0.7)'; ctx.lineWidth = 2;
    for (let i = 0; i < 26; i++) {
      const x = rng() * W, y = rng() * H * 0.6;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 8, y + 16); ctx.lineTo(x - 4, y + 30); ctx.stroke();
    }
  }
}

function draw_hazard(ctx, s, hz, time, state) {
  const cycle = (state.time * 0.14 + hz.phase) % 1;
  const active = cycle < 0.55;
  const w = s.w * 0.34;
  if (w < 3) return;
  if (hz.kind === 'rockfall' || hz.kind === 'crate') {
    ctx.fillStyle = hz.kind === 'crate' ? '#8c6a4a' : '#3a343c';
    if (hz.kind === 'crate') { ctx.fillRect(s.x - w / 2, s.y - w, w, w); ctx.strokeStyle = '#5c4630'; ctx.lineWidth = Math.max(1.5, w * 0.06); ctx.strokeRect(s.x - w / 2, s.y - w, w, w); }
    else { ctx.beginPath(); ctx.arc(s.x, s.y - w * 0.42, w * 0.52, 0, 7); ctx.fill(); ctx.fillStyle = '#554c58'; ctx.beginPath(); ctx.arc(s.x - w * 0.14, s.y - w * 0.6, w * 0.2, 0, 7); ctx.fill(); }
  } else if (hz.kind === 'crusher') {
    // foundry piston: gantry + block that slams on the hazard cycle
    const drop = active ? 0 : w * 0.9;
    ctx.fillStyle = '#4a3428';
    ctx.fillRect(s.x - w * 0.7, s.y - w * 1.9, w * 0.16, w * 1.9);
    ctx.fillRect(s.x + w * 0.54, s.y - w * 1.9, w * 0.16, w * 1.9);
    ctx.fillRect(s.x - w * 0.7, s.y - w * 1.9, w * 1.4, w * 0.18);
    ctx.fillStyle = '#8c6a4a'; ctx.fillRect(s.x - w * 0.5, s.y - w * 1.72 + drop, w, w * 0.72);
    ctx.fillStyle = '#ffb02a'; ctx.fillRect(s.x - w * 0.5, s.y - w * 1.1 + drop, w, w * 0.1);
  } else if (hz.kind === 'tidal') {
    ctx.fillStyle = active ? 'rgba(55,200,200,0.75)' : 'rgba(55,200,200,0.3)';
    ctx.beginPath(); ctx.ellipse(s.x, s.y - w * 0.08, w * 0.95, w * 0.22, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#e8f6ff'; ctx.lineWidth = Math.max(1.5, w * 0.05);
    ctx.beginPath(); ctx.ellipse(s.x, s.y - w * 0.14, w * 0.6, w * 0.13, 0, Math.PI, 7); ctx.stroke();
  } else if (hz.kind === 'iceslick') {
    ctx.fillStyle = 'rgba(191,230,255,0.8)';
    ctx.beginPath(); ctx.ellipse(s.x, s.y - w * 0.05, w * 0.9, w * 0.2, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, w * 0.04);
    ctx.beginPath(); ctx.moveTo(s.x - w * 0.6, s.y - w * 0.08); ctx.lineTo(s.x + w * 0.1, s.y - w * 0.16);
    ctx.lineTo(s.x + w * 0.65, s.y - w * 0.06); ctx.stroke();
  } else if (hz.kind === 'lightning') {
    if (active) {
      ctx.strokeStyle = '#f2d13a'; ctx.lineWidth = Math.max(2, w * 0.09); ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(s.x + w * 0.15, s.y - w * 2.2); ctx.lineTo(s.x - w * 0.25, s.y - w * 1.1);
      ctx.lineTo(s.x + w * 0.05, s.y - w * 1.05); ctx.lineTo(s.x - w * 0.1, s.y);
      ctx.stroke();
    } else { // charge ring telegraphs the strike
      ctx.strokeStyle = 'rgba(242,209,58,0.8)'; ctx.lineWidth = Math.max(1.5, w * 0.05);
      ctx.beginPath(); ctx.ellipse(s.x, s.y - w * 0.05, w * 0.55, w * 0.14, 0, 0, 7); ctx.stroke();
    }
  } else if (hz.kind === 'crack') {
    ctx.strokeStyle = '#c83ae8'; ctx.lineWidth = Math.max(2, w * 0.07);
    ctx.beginPath();
    ctx.moveTo(s.x - w * 0.8, s.y); ctx.lineTo(s.x - w * 0.2, s.y - w * 0.16);
    ctx.lineTo(s.x + w * 0.25, s.y - w * 0.05); ctx.lineTo(s.x + w * 0.85, s.y - w * 0.2);
    ctx.stroke();
  } else if (active) { // vent jet / gas / lava splash column
    const colors = { ventjet: '#bfe6ff', gasvent: '#f2d13a', lavasplash: '#ff7a1a' };
    const hgt = w * (1.6 + Math.sin(time * 7 + hz.phase * 9) * 0.35);
    const grad = ctx.createLinearGradient(0, s.y, 0, s.y - hgt);
    grad.addColorStop(0, colors[hz.kind]); grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(s.x - w * 0.3, s.y); ctx.lineTo(s.x, s.y - hgt); ctx.lineTo(s.x + w * 0.3, s.y);
    ctx.closePath(); ctx.fill();
  }
}
