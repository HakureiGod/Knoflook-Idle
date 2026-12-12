import {CFG, SPRITES, spriteCut, spriteReady} from './00-settings.js';
import {randomInt} from './01-basics.js';
import {SLIMES} from './05-mine-helpers.js';
import {make} from './10-items-pictures.js';
import {DGROOM} from './12l-dungeon-room.js';
import {DUNGEON} from './12m-dungeon.js';
// ----- THE DUNGEON HALLWAY (the Dungeon window's start screen) -----
// A first-person walk down an endless hallway, built from your block pictures: the floor 8 tiles wide, walls on
// both sides 3 blocks high, and a pillar (also 3 blocks high) one tile in from each wall, with 3 tiles between one
// pillar and the next. The pillars are your pillar picture (3 stacked, a flat upright picture like the slimes);
// your carpet runs down the middle two tiles; the walls' bottom row is your wall tile, the rows above it your
// higher wall tile; a candle stands between each two pillars, a tile further in. It can't be turned; it just keeps walking. Drawn pixel by pixel at art-pixel size (a ray for
// each pixel finds the floor, a wall or a pillar), darker in the distance. Slimes of every kind sit about in it,
// hopping around now and then; the ones you walk past come back further ahead.
export const DGHALL = {
  W: 184, H: 112,                   // the drawing's size in art pixels
  T: 16,                            // a block (your pictures are 16×16)
  half: 4,                          // the floor: 4 tiles each side of the middle (8 wide)
  high: 3,                          // walls and pillars: 3 blocks high
  pillarIn: 1,                      // a pillar starts this many tiles in from the wall (one tile between)
  every: 4,                         // a pillar every 4 tiles (itself, then 3 tiles of floor)
  eye: 1.15,                        // eye height, in blocks
  speed: 1.6,                       // tiles a second
  fog: 11,                          // tiles: things this far away fade into the dark
  slimeCount: 5,                    // slimes in the hallway at a time (every kind turns up)
  canvas: null, g: null, img: null, tiles: null, candles: null, depth: null, slimes: null, slimePics: {}, last: 0,
  // The camera: how far down the hallway (zc), how far from the middle (camX) and turned (yaw: 0 = straight
  // ahead, + = to the right). Walking, it's straight down the middle; looking at the hall of fame (fame: which
  // banner, by place), it stops, glides over in front of that banner and turns to it.
  zc: 0, camX: 0, yaw: 0, fame: null, camAt: null,

  // A new size (full screen): the canvas and what's drawn into it.
  resize(W, H){
    if(W === this.W && H === this.H) return;
    this.W = W; this.H = H;
    const c = this.canvas; if(!c) return;
    c.width = W; c.height = H; c.style.width = `calc(${W}*var(--sp))`; c.style.height = `calc(${H}*var(--sp))`;
    this.img = this.g.createImageData(W, H); this.depth = new Float32Array(W * H);
  },
  view(){
    if(this.canvas) return this.canvas;
    const c = this.canvas = make('canvas', 'dhallc', {width: this.W, height: this.H});
    c.style.width = `calc(${this.W}*var(--sp))`; c.style.height = `calc(${this.H}*var(--sp))`;
    this.g = c.getContext('2d'); this.img = this.g.createImageData(this.W, this.H); this.depth = new Float32Array(this.W * this.H);
    return c;
  },
  // Your tiles as pixel lists (once the sheet has loaded): floor, carpet left / right, wall, higher wall.
  textures(){
    if(this.tiles && this.royal === DUNGEON.royal()) return true;
    const src = DGROOM.tex || (DGROOM.tex = Object.assign(new Image(), {src: SPRITES.dungeonBlock}));
    if(!src.complete || !src.naturalWidth) return false;
    const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
    const w = c.getContext('2d'); w.drawImage(src, 0, 0);
    const grab = (x, y) => new Uint32Array(w.getImageData(x, y, this.T, this.T).data.buffer.slice(0));
    this.tiles = {floor: grab(0, 0), carpetL: grab(17, 0), carpetR: grab(34, 0), wall: grab(0, 17), high: grab(17, 17)};
    // The royal carpet (a floor milestone): the carpet in deep red and gold.
    if((this.royal = DUNGEON.royal())) for(const t of [this.tiles.carpetL, this.tiles.carpetR]) for(let k = 0; k < t.length; k++){
      const p = t[k], r = p & 255, g = p >> 8 & 255, b = p >> 16 & 255, l = (r * 0.3 + g * 0.59 + b * 0.11) / 255;
      const [R, G, B] = l > 0.55 ? [255, 200 * l + 30, 60 * l] : [200 * l + 60, 30 * l, 40 * l];
      t[k] = (p & 0xff000000 | (Math.min(255, B) & 255) << 16 | (Math.min(255, G) & 255) << 8 | (Math.min(255, R) & 255)) >>> 0;
    }
    return true;
  },

  draw(){
    const c = this.canvas; if(!c || !c.isConnected || !this.textures()) return;
    const W = this.W, H = this.H, T = this.T, px = new Uint32Array(this.img.data.buffer);
    const wallX = this.half * T, top = this.high * T;
    const t = DGROOM.clock / 1000, dtc = Math.min(0.1, Math.max(0, t - (this.camAt ?? t))); this.camAt = t;
    this.moveCam(dtc);
    const zc = this.zc, cx = this.camX, cyw = Math.cos(this.yaw), syw = Math.sin(this.yaw);
    const eye = this.eye * T + (this.fame ? 0 : Math.sin(t * 7) * 0.6);   // (a little bob as you walk)
    const f = W * 0.62, hy = H * 0.42, fogD = this.fog * T, mod = (a, n) => ((a % n) + n) % n;
    const dark = 0xff100a0b;   // (the dark beyond: ABGR)
    const shadeOf = (col, k) => {   // a colour darkened by k (0 = black, 1 = as drawn)
      const q = Math.max(0, 1 - k), r = Math.min(255, (col & 255) * k + 11 * q), g = Math.min(255, (col >> 8 & 255) * k + 10 * q), b = Math.min(255, (col >> 16 & 255) * k + 16 * q);
      return (0xff000000 | b << 16 | g << 8 | r) >>> 0;
    };
    for(let y = 0; y < H; y++){
      const dy = (hy - y) / f;
      for(let x = 0; x < W; x++){
        // This pixel's ray (turned with the camera): rx across, rz down the hallway, per unit of depth.
        const dx = (x - W / 2) / f, rx = dx * cyw + syw, rz = -dx * syw + cyw;
        let best = Infinity, tex = null, u = 0, v = 0, light = 1;
        // The floor (looking down).
        if(dy < 0){ const d = eye / -dy; if(d < best){ const fx = cx + rx * d; best = d; tex = fx >= -T && fx < 0 ? this.tiles.carpetL : fx >= 0 && fx < T ? this.tiles.carpetR : this.tiles.floor; u = mod(fx, T); v = mod(zc + rz * d, T); light = 0.78; } }
        if(Math.abs(rx) > 1e-6){
          // The wall on that side.
          const dw = ((rx > 0 ? wallX : -wallX) - cx) / rx, yw = eye + dy * dw;
          if(dw > 0 && dw < best && yw >= 0 && yw < top){ best = dw; tex = yw < T ? this.tiles.wall : this.tiles.high; u = mod(zc + rz * dw, T); v = mod(top - yw, T); light = 0.72; }
        }
        let col = dark;
        if(tex){
          const k = light * Math.max(0, 1 - best / fogD);
          col = k > 0.02 ? shadeOf(tex[(Math.floor(v) & 15) * T + (Math.floor(u) & 15)], k) : dark;
        }
        px[y * W + x] = col; this.depth[y * W + x] = best;
      }
    }
    this.drawSlimes(px, zc, eye, f, hy, fogD, shadeOf);
    this.g.putImageData(this.img, 0, 0);
  },
  // A slime kind's picture as a pixel list (once it's loaded): {w, h, px}.
  slimePic(type){
    if(this.slimePics[type]) return this.slimePics[type];
    const img = DGROOM.img(SLIMES.look(type, 'ground')); if(!img) return null;
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const w = c.getContext('2d'); w.drawImage(img, 0, 0);
    return this.slimePics[type] = {w: img.width, h: img.height, px: new Uint32Array(w.getImageData(0, 0, img.width, img.height).data.buffer.slice(0))};
  },
  // The hall of fame's banners (as pixel lists, like slimePic): a rod, a cloth in the run's place colour (gold,
  // silver, bronze, then red and blue) with its floor in little white digits, and a notch at the bottom.
  // (Placeholders, until you draw banners.)
  banners: null,
  // The hall of fame banners: your banners (1st to 5th), each with its run's floor on it in white digits
  // (outlined black). Made once your sheet has loaded.
  bannerPics(){
    if(this.banners) return this.banners;
    if(!spriteReady('dungeonIcons')) return [];
    return this.banners = (DUNGEON.data().fame || []).map((r, k) => this.banner(spriteCut('dungeonIcons', 18 * Math.min(k, 4), 16, 17, 25), String(r.floor).slice(0, 3)));
  },
  // A banner picture (17 × 25) with text on it (digits, or R) in white, outlined black, as pixels.
  banner(c, str){
    const W = c.width, H = c.height, g = c.getContext('2d'), x0 = Math.round((W - (str.length * 4 - 1)) / 2), y0 = 8;
    const glyphs = {0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111', R: '111101110101101'};
    const dots = (dx, dy) => [...str].forEach((d, i) => { const m = glyphs[d]; for(let p = 0; p < 15; p++) if(m[p] === '1') g.fillRect(x0 + i * 4 + p % 3 + dx, y0 + Math.floor(p / 3) + dy, 1, 1); });
    g.fillStyle = '#000'; for(const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) dots(dx, dy);
    g.fillStyle = '#fff'; dots(0, 0);
    return {w: W, h: H, px: new Uint32Array(g.getImageData(0, 0, W, H).data.buffer.slice(0))};
  },
  // ----- The camera -----
  // Where banner "place" hangs next (ahead of where the camera is): its slot k (pillar pair) and side.
  bannerSlot(place){
    const n = (DUNGEON.data().fame || []).length, gap = this.every * this.T; if(!n) return null;
    for(let k = Math.floor(this.zc / gap) + 1; ; k++) for(const side of [-1, 1]) if(((k * 2 + (side > 0 ? 1 : 0)) % n + n) % n === place) return {k, side};
  },
  // Looking at the hall of fame (place: 0 = the best run), or (null) walking again.
  look(place){
    const n = (DUNGEON.data().fame || []).length;
    if(place == null || !n){ this.fame = null; return; }
    place = ((place % n) + n) % n;
    this.fame = {place, ...this.bannerSlot(place)};
  },
  moveCam(dt){
    const T = this.T;
    if(!this.fame){   // walking: straight down the middle (gliding back to it after looking at a banner)
      this.zc += this.speed * T * dt;
      const k = Math.min(1, dt * 3); this.camX -= this.camX * k; this.yaw -= this.yaw * k;
      return;
    }
    // A little way back from the banner, just off the middle, turned to look at it (far enough to see all of it;
    // anything very close to the camera is left out meanwhile, see drawSlimes).
    const F = this.fame, gap = this.every * T, pillarX = ((this.half - this.pillarIn - 1) + 0.5) * T, bz = F.k * gap + 0.5 * T - 1;
    const tz = bz - 2.6 * T, tx = -F.side * 0.6 * T, tyaw = Math.atan2(F.side * pillarX - tx, bz - tz);
    const k = Math.min(1, dt * 3.5);
    this.zc += (tz - this.zc) * k; this.camX += (tx - this.camX) * k; this.yaw += (tyaw - this.yaw) * k;
  },
  // Your pillar stacked 3 high (16×48) as a pixel list, like slimePic.
  pillarPic(){
    if(this.pillar) return this.pillar;
    const img = DGROOM.img(SPRITES.dungeonExtras); if(!img) return null;
    const T = this.T, h = this.high * T, c = document.createElement('canvas'); c.width = T; c.height = h;
    const w = c.getContext('2d'); for(let k = 0; k < this.high; k++) w.drawImage(img, 0, 0, T, T, 0, k * T, T, T);
    return this.pillar = {w: T, h, px: new Uint32Array(w.getImageData(0, 0, T, h).data.buffer.slice(0))};
  },
  // A candle frame (0-3) as a pixel list, like slimePic.
  candlePic(k){
    this.candles ||= [];
    if(this.candles[k]) return this.candles[k];
    const img = DGROOM.img(SPRITES.dungeonCandle); if(!img) return null;
    const c = document.createElement('canvas'); c.width = 11; c.height = 20;
    const w = c.getContext('2d'); w.drawImage(img, k * 12, 0, 11, 20, 0, 0, 11, 20);
    return this.candles[k] = {w: 11, h: 20, px: new Uint32Array(w.getImageData(0, 0, 11, 20).data.buffer.slice(0))};
  },
  // Somewhere on the floor (not in a pillar's column), "ahead" tiles in front of you.
  place(s, zc, ahead){
    const T = this.T, kinds = CFG.slime.kinds.length;
    s.type ??= randomInt(kinds);
    s.x = (Math.random() * 2 - 1) * (this.half - 0.6) * T;
    if(Math.abs(s.x) > (this.half - this.pillarIn - 1) * T - 4 && Math.abs(s.x) < (this.half - this.pillarIn) * T + 4) s.x = Math.sign(s.x) * (this.half - 0.5) * T;   // (out of the pillars' way)
    s.z = zc + ahead * T; s.hop = null; s.wait = Math.random() * 2;
  },
  // The slimes: each sits a while, then hops a little way (and lands); drawn as flat pictures standing on the
  // floor, behind whatever's in front of them, darker in the distance.
  drawSlimes(px, zc, eye, f, hy, fogD, shadeOf){
    const T = this.T, W = this.W, H = this.H, now = DGROOM.clock / 1000, dt = Math.min(0.1, now - (this.last || now)); this.last = now;
    if(!this.slimes){
      const kinds = CFG.slime.kinds.length;
      this.slimes = Array.from({length: this.slimeCount}, (_, k) => { const s = {type: k % kinds}; this.place(s, zc, 2 + Math.random() * (this.fog - 2)); return s; });
    }
    for(const s of this.slimes){
      if(s.z < zc + T * 0.6){ s.type = randomInt(CFG.slime.kinds.length); this.place(s, zc, this.fog - 1 + Math.random() * 2); }   // (walked past: back further ahead)
      if(s.hop){
        const t = (now - s.hop.t0) / s.hop.dur;
        if(t >= 1){ s.x = s.hop.x; s.z = s.hop.z; s.hop = null; s.wait = 0.4 + Math.random() * 1.8; s.y = 0; }
        else s.y = Math.sin(t * Math.PI) * s.hop.high;
      } else if((s.wait -= dt) <= 0){
        const lim = (this.half - 0.6) * T;
        s.hop = {t0: now, dur: 0.45 + Math.random() * 0.2, high: 5 + Math.random() * 6,
                 x: Math.max(-lim, Math.min(lim, s.x + (Math.random() * 2 - 1) * T * 0.8)), z: s.z + (Math.random() * 2 - 1) * T * 0.8, x0: s.x, z0: s.z};
      }
    }
    // The pillars (in their column) and the candles (between each two pillars, a tile further in), flickering.
    const gap = this.every * T, pillarX = ((this.half - this.pillarIn - 1) + 0.5) * T, px0 = pillarX - T, frame = Math.floor(now * 1000 / 140) % 4;
    const list = this.slimes.map(s => { const h = s.hop, t = h ? Math.min(1, (now - h.t0) / h.dur) : 0;
      return {pic: this.slimePic(s.type), x: h ? h.x0 + (h.x - h.x0) * t : s.x, z: (h ? h.z0 + (h.z - h.z0) * t : s.z) - zc, y: s.y || 0}; });
    const cpic = this.candlePic(frame);
    if(cpic) for(let k = Math.floor(zc / gap); k * gap < zc + this.fog * T + gap; k++)
      for(const side of [-1, 1]) list.push({pic: cpic, x: side * px0, z: k * gap + 2.5 * T - zc, y: 0, glow: true});
    // The hall of fame: a banner for each of your best runs hung on the front of the pillars (taking turns), a
    // little in front of the pillar so it's drawn over it.
    const bans = this.bannerPics();
    if(bans.length) for(let k = Math.floor(zc / gap) - 1; k * gap < zc + this.fog * T + gap; k++)
      for(const side of [-1, 1]){ const i = ((k * 2 + (side > 0 ? 1 : 0)) % bans.length + bans.length) % bans.length; list.push({pic: bans[i], x: side * pillarX, z: k * gap + 0.5 * T - zc - 1, y: 1.1 * T}); }
    // Raid banners (see RAID): on the wall side, between the pillars.
    const rb = this.raidBannerPics?.() || [];
    if(rb.length) for(let k = Math.floor(zc / gap) - 1; k * gap < zc + this.fog * T + gap; k++)
      for(const side of [-1, 1]){ const i = ((k * 2 + (side > 0 ? 1 : 0)) % rb.length + rb.length) % rb.length; list.push({pic: rb[i], x: side * (pillarX + T * 0.6), z: k * gap + 2.5 * T - zc, y: 1.2 * T}); }
    const ppic = this.pillarPic();
    if(ppic) for(let k = Math.floor(zc / gap) - 1; k * gap < zc + this.fog * T + gap; k++)
      for(const side of [-1, 1]) list.push({pic: ppic, x: side * pillarX, z: k * gap + 0.5 * T - zc, y: 0});
    // Seen from the camera (moved off the middle and turned, looking at the hall of fame), then farthest first,
    // so nearer ones cover them.
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    for(const o of list){ const xr = o.x - this.camX, zr = o.z; o.x = xr * cy - zr * sy; o.z = xr * sy + zr * cy; }
    const near = this.fame || Math.abs(this.yaw) > 0.05 ? 2.2 * T : 2;   // (looking at a banner: nothing right in front of the lens)
    const order = list.filter(o => o.z > near).sort((a, b) => b.z - a.z);
    for(const o of order){
      const pic = o.pic; if(!pic) continue;
      const k = f / o.z, sw = pic.w * k, sh = pic.h * k;                 // (its size on screen: nearer = bigger)
      const cx = W / 2 + o.x * k, bottom = hy + (eye - o.y) * k;
      const x0 = Math.round(cx - sw / 2), y0 = Math.round(bottom - sh), x1 = Math.round(cx + sw / 2), y1 = Math.round(bottom);
      const light = Math.max(0, 1 - o.z / fogD) * (o.glow ? 1.15 : 1); if(light < 0.03) continue;   // (candles a little brighter)
      for(let y = Math.max(0, y0); y < Math.min(H, y1); y++){
        const v = Math.min(pic.h - 1, Math.floor((y - y0) / (y1 - y0) * pic.h));
        for(let x = Math.max(0, x0); x < Math.min(W, x1); x++){
          if(this.depth[y * W + x] < o.z) continue;                     // (a pillar or wall in front)
          const col = pic.px[v * pic.w + Math.min(pic.w - 1, Math.floor((x - x0) / (x1 - x0) * pic.w))];
          if((col >>> 24) < 128) continue;                               // (see-through)
          px[y * W + x] = shadeOf(col, light);
        }
      }
    }
  },
};
