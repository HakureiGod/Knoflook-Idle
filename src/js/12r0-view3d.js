import {CFG} from './00-settings.js';
import {WORLD} from './01d-world.js';
// ===== THE SHARED 3D VIEW =====
// The hunting grounds and the quarry are the same kind of view: a flat ground of tiles seen by a camera tilted down
// behind the miner, with upright pictures standing on it, fading into the haze far away. VIEW3D holds what they
// share; each area keeps what it puts in the view. The forest uses the weather part (rain, snow, leaves, fog).
//
// A view (v) is the area's own object, with: cam {x, y} (the camera's spot on the ground), camPitch (how far it looks
// down, radians), camEye (its height), camF (its focal length, in pixels), W and H (the canvas, in art pixels);
// camYaw (optional, radians: turned round, the Farm's isometric view; 0 or none: looking straight up the map, -y).
// The world's light (day, dusk, night) and weather come from WORLD; how strongly the light tints a view:
// CFG.view3d.light (0: never, 1: as dark as the forest gets).
export const VIEW3D = {
  C: () => CFG.view3d,

  // A point on the ground (h: height above it) on the screen: {x, y, d (distance), k (scale)}; null behind the camera.
  proj(v, x, y, h = 0){
    const C = v.cam, sp = Math.sin(v.camPitch), cp = Math.cos(v.camPitch), yaw = v.camYaw || 0;
    let rx = x - C.x, rz = C.y - y;
    if(yaw){ const c = Math.cos(yaw), s = Math.sin(yaw), a = rx * c - rz * s; rz = rx * s + rz * c; rx = a; }
    const ry = h - v.camEye, yc = ry * cp + rz * sp, zc = -ry * sp + rz * cp;
    if(zc <= 1) return null;
    const k = v.camF / zc; return {x: v.W / 2 + rx * k, y: v.H / 2 - yc * k, d: zc, k};
  },
  // A point on the screen back on the ground: {x, y}, or null (above the horizon).
  unproject(v, sx, sy){
    const sp = Math.sin(v.camPitch), cp = Math.cos(v.camPitch), C = v.cam; if(!C) return null;
    const dyc = (v.H / 2 - sy) / v.camF, vy = dyc * cp - sp; if(vy >= -1e-4) return null;
    const t = v.camEye / -vy, fwd = (dyc * sp + cp) * t, dx = (sx - v.W / 2) / v.camF * t, yaw = v.camYaw || 0;
    if(yaw){ const c = Math.cos(yaw), s = Math.sin(yaw); return {x: C.x + c * dx + s * fwd, y: C.y + s * dx - c * fwd}; }
    return {x: C.x + dx, y: C.y - fwd};
  },

  // The ground, into the pixels px (a Uint32Array over the canvas's ImageData): tile (16 × 16 pixels, repeated),
  // fading into haze ([r, g, b]) from fog × fadeFrom to fog. Rows above from (the horizon) are left alone; rows that
  // can't see the ground are haze. map ({px, w, h}, optional): a bigger picture laid on the ground from (0, 0) (the
  // Farm's fields and pens), with the tile all round it.
  // While nothing it depends on has changed (the camera standing still), last time's ground is copied instead.
  ground(v, px, tile, {haze, fog, fadeFrom = 0.5, from = 0, map = null}){
    const W = v.W, H = v.H, C = v.cam, sp = Math.sin(v.camPitch), cp = Math.cos(v.camPitch), f = v.camF, eye = v.camEye;
    const yaw = v.camYaw || 0, yc = Math.cos(yaw), ys = Math.sin(yaw);
    const key = [C.x, C.y, v.camPitch, yaw, f, eye, W, H, from, fog, fadeFrom, haze[0], haze[1], haze[2]].join(), K = v._groundKept;
    if(K && K.key === key && K.tile === tile && K.map === map && K.mapPx === map?.px){ px.set(K.px, from * W); return; }
    const hz = (0xff000000 | haze[2] << 16 | haze[1] << 8 | haze[0]) >>> 0, fade = fog * (1 - fadeFrom);
    for(let y = from; y < H; y++){
      const dyc = (H / 2 - y) / f, vy = dyc * cp - sp, row = y * W;
      if(vy >= -1e-4 || (!tile && !map)){ for(let x = 0; x < W; x++) px[row + x] = hz; continue; }
      const t = eye / -vy, fwd = (dyc * sp + cp) * t, gy = C.y - fwd, mix = Math.min(1, Math.max(0, (t - fog * fadeFrom) / fade));
      if(yaw){   // (turned round: each pixel's spot on the ground worked out on its own)
        for(let x = 0; x < W; x++){
          const dx = (x - W / 2) / f * t, gx = Math.floor(C.x + yc * dx + ys * fwd), gyy = Math.floor(C.y + ys * dx - yc * fwd);
          const p = map && gyy >= 0 && gyy < map.h && gx >= 0 && gx < map.w ? map.px[gyy * map.w + gx] : tile ? tile[(((gyy % 16) + 16) % 16) * 16 + (((gx % 16) + 16) % 16)] : hz;
          if(mix <= 0){ px[row + x] = p; continue; }
          const r = p & 255, g = p >> 8 & 255, b = p >> 16 & 255;
          px[row + x] = (0xff000000 | (b + (haze[2] - b) * mix) << 16 | (g + (haze[1] - g) * mix) << 8 | (r + (haze[0] - r) * mix)) >>> 0;
        }
        continue;
      }
      const gyi = Math.floor(gy), ty = ((gyi % 16) + 16) % 16, mrow = map && gyi >= 0 && gyi < map.h ? gyi * map.w : -1;
      for(let x = 0; x < W; x++){
        const gx = Math.floor(C.x + (x - W / 2) / f * t);
        const p = mrow >= 0 && gx >= 0 && gx < map.w ? map.px[mrow + gx] : tile ? tile[ty * 16 + (((gx % 16) + 16) % 16)] : hz;
        if(mix <= 0){ px[row + x] = p; continue; }
        const r = p & 255, g = p >> 8 & 255, b = p >> 16 & 255;
        px[row + x] = (0xff000000 | (b + (haze[2] - b) * mix) << 16 | (g + (haze[1] - g) * mix) << 8 | (r + (haze[0] - r) * mix)) >>> 0;
      }
    }
    const rows = px.subarray(from * W, H * W), kept = K?.px.length === rows.length ? K.px : new Uint32Array(rows.length); kept.set(rows);
    v._groundKept = {key, tile, map, mapPx: map?.px, px: kept};
  },

  // The upright pictures, farthest first, onto the canvas g. Each in list: {p (from proj), pic, scale, alpha, flip,
  // flash, fixed (keeps its own pixel size: Workers and the miner)}, or {p, draw(g)} (something that draws itself
  // at that distance: the Farm's fences). They fade out toward fog. each(o, box) is told
  // where each one was drawn ({x0, y0, x1, y1, sw, sh}), for taps and health bars. shake: pixels sideways.
  sprites(g, list, {fog, shake = 0, each}){
    list.sort((a, b) => b.p.d - a.p.d);
    if('filter' in g && g.filter !== 'none') g.filter = 'none';   // (a filter is slow to set, even to 'none': only the flashing ones get one)
    for(const o of list){
      if(o.draw){ g.globalAlpha = Math.min(1, Math.max(0, (fog - o.p.d) / (fog * 0.3))); o.draw(g); g.globalAlpha = 1; continue; }
      const {p, pic} = o, w = pic.naturalWidth || pic.width, h = pic.naturalHeight || pic.height, k = o.fixed ? 1 : p.k * (o.scale || 1);
      const sw = Math.max(1, Math.round(w * k)), sh = Math.max(1, Math.round(h * k)), x0 = Math.round(p.x - sw / 2) + shake, y0 = Math.round(p.y - sh);
      g.globalAlpha = (o.alpha ?? 1) * Math.min(1, Math.max(0, (fog - p.d) / (fog * 0.3)));
      if(o.flash && 'filter' in g) g.filter = 'brightness(2.4)';
      if(o.flip){ g.save(); g.translate(x0 + sw, y0); g.scale(-1, 1); g.drawImage(pic, 0, 0, sw, sh); g.restore(); } else g.drawImage(pic, x0, y0, sw, sh);
      if(o.flash && 'filter' in g) g.filter = 'none';
      g.globalAlpha = 1;
      each?.(o, {x0, y0, x1: x0 + sw, y1: y0 + sh, sw, sh});
    }
  },

  // The world's light over the whole view (day: nothing; dusk warm; night blue), CFG.view3d.light strong.
  light(g, W, H){
    const s = this.C().light; if(!(s > 0)) return;
    const L = WORLD.light(); if(L[0] > 250 && L[1] > 250 && L[2] > 250) return;
    const c = L.map(x => Math.round(255 - (255 - x) * s));
    g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
  },

  // The weather over a view (from WORLD): rain streaks slanting down (snow instead in winter, or when snow is set),
  // leaves blowing past in the wind, and a soft veil in fog. t: a clock in seconds (for the movement).
  weather(g, W, H, t, {snow = WORLD.season().id === 'winter'} = {}){
    const wx = WORLD.wx;
    if(wx.rain > 0.05 && snow){
      const flakes = Math.round(60 * wx.rain);
      g.fillStyle = 'rgba(245,250,255,.9)';
      for(let k = 0; k < flakes; k++){
        const x = ((k * 61.7 + t * 8 + Math.sin(t + k) * 6) % (W + 20)) - 10, y = ((k * 97.3 + t * (22 + (k % 5) * 4)) % (H + 10)) - 5;
        g.fillRect(Math.round(x), Math.round(y), k % 3 ? 1 : 2, 1);
      }
    } else if(wx.rain > 0.05){
      const drops = Math.round(70 * wx.rain);
      g.fillStyle = 'rgba(200,215,235,.55)';
      for(let k = 0; k < drops; k++){
        const x = ((k * 61.7 + t * 25) % (W + 20)) - 10, y = ((k * 97.3 + t * (170 + (k % 5) * 12)) % (H + 10)) - 5;
        g.fillRect(Math.round(x), Math.round(y), 1, 3); g.fillRect(Math.round(x) - 1, Math.round(y) + 3, 1, 1);
      }
    }
    if(wx.wind > 0.05){
      const leaves = Math.round(12 * wx.wind);
      for(let k = 0; k < leaves; k++){
        const x = ((k * 47.1 + t * (55 + k * 3)) % (W + 30)) - 15, y = (k * 31.7) % H + Math.sin(t * 2 + k) * 6;
        g.fillStyle = k % 3 ? '#4f8a3a' : '#c9a23a'; g.fillRect(Math.round(x), Math.round(y), 2, 1); g.fillRect(Math.round(x) + (Math.sin(t * 6 + k) > 0 ? 1 : 0), Math.round(y) + 1, 1, 1);
      }
    }
  },
  // Fog: a soft veil over everything.
  veil(g, W, H){ const f = WORLD.wx.fog; if(f > 0.05){ g.fillStyle = `rgba(215,220,226,${0.18 * f})`; g.fillRect(0, 0, W, H); } },
};
