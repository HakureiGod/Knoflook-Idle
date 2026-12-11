import {CFG} from './00-settings.js';
import {$, S, esc, fmt, gain, onNextFrame, randomInt, save} from './01-basics.js';
import {AREAS} from './01c-areas.js';
import {M, buzz} from './02-mine.js';
import {renderInventory} from './06-upgrades-inventory-shop.js';
import {FOREST, groundTile} from './08-forest.js';
import {FARM} from './09-pond-tools-equipment.js';
import {clock, iconSize, itemOf, popUp} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {BONUS} from './12h-bonus.js';
import {SKILLS} from './13-skills-offline.js';
// ===== FARMING (the Farm screen, see CFG.farm) =====
// Forest-like ground seen from above (thick grass, paths of short grass, flowers and pebbles), made fresh each
// time the screen's size changes, with fenced areas of plots on farm dirt. Each area opens at a Farming level.
// A plot: tap it while empty to plant a seed (a little window lists your seeds); it grows for the seed's time
// (a progress bar shows), then shows its crop: tap to harvest (the crops pop out, bounce, and are picked up
// with a "+1"). The plot is then left messy: tap it once more to clear it, ready for the next seed.
// Saved: S.farm.plots['area:col:row'] = {seed, end (when it's ready)} or {dirty: true}.
export const FARMING = {
  canvas: $('farmCanvas'),
  pics: {},
  drops: [],           // crops in the air or on the ground: {item, sx, sy, x, y, t}
  w: 0, h: 0,

  plots(){ return (S.farm ||= {plots: {}}).plots; },
  areaOpen: k => SKILLS.level('farming') >= CFG.farm.areas[k].level,

  // Fit the play area; a new layout and ground when the size changed.
  resize(){
    const stage = document.querySelector('.stage'), px = M.px, dpr = window.devicePixelRatio || 1;
    const w = Math.floor(stage.clientWidth / px), viewH = Math.floor(stage.clientHeight / px);
    if(w < 48 || viewH < 96) return;
    const F = CFG.farm, T = 16, iw = (F.cols * 2 - 1) * T, ih = (F.rows * 2 - 1) * T;   // an area's inside (plots and the ground between)
    const ow = iw + 24, oh = ih + 30, gap = T;               // with its fence around it
    const per = Math.max(1, Math.floor((w - gap) / (ow + gap))), lines = Math.ceil(F.areas.length / per);
    const h = Math.max(viewH, 40 + lines * (oh + gap) + 40);   // (taller than the screen: it scrolls)
    this.scale = px * dpr;
    this.canvas.width = Math.round(w * this.scale); this.canvas.height = Math.round(h * this.scale);
    this.canvas.style.height = h * px + 'px';
    if(w === this.w && h === this.h && this.ground) return;
    this.w = w; this.h = h;
    // Where the areas go (snapped to the tile grid), centred, from the top (below the counters).
    this.areas = F.areas.map((a, k) => {
      const line = Math.floor(k / per), inLine = Math.min(per, F.areas.length - line * per), col = k % per;
      const left = Math.round((w - inLine * ow - (inLine - 1) * gap) / 2) + col * (ow + gap) + 12;
      return {k, tx: Math.round(left / T), ty: Math.round((44 + line * (oh + gap) + 15) / T)};
    });
    this.makeGround();
  },

  // The ground: thick grass, farm dirt under each area's plots, a couple of short-grass paths that keep clear of
  // the areas, and decorations on the thick grass.
  makeGround(){
    const T = 16, F = CFG.farm, cols = Math.ceil(this.w / T), rows = Math.ceil(this.h / T);
    const kind = [...Array(rows)].map(() => Array(cols).fill(0));   // 0 thick grass, 1 short grass, 2 farm dirt
    const near = (r, c) => this.areas.some(a => r >= a.ty - 3 && r <= a.ty + F.rows * 2 && c >= a.tx - 2 && c <= a.tx + F.cols * 2);
    for(let p = 0, n = 1 + randomInt(2); p < n; p++){        // winding paths, 2 tiles wide, top to bottom or side to side
      const down = Math.random() < 0.5;
      let r = down ? 0 : randomInt(rows), c = down ? randomInt(cols) : 0;
      for(let steps = 0; steps < rows * cols && r < rows && c < cols; steps++){
        for(const [dr, dc] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if(r + dr < rows && c + dc < cols && !near(r + dr, c + dc)) kind[r + dr][c + dc] = 1;
        if(Math.random() < 0.7){ if(down) r++; else c++; } else { if(down) c += Math.random() < 0.5 ? -1 : 1; else r += Math.random() < 0.5 ? -1 : 1; }
        r = Math.max(0, r); c = Math.max(0, c);
      }
    }
    for(const a of this.areas) for(let r = -1; r <= F.rows * 2 - 1; r++) for(let c = -1; c <= F.cols * 2 - 1; c++) if(kind[a.ty + r]?.[a.tx + c] !== undefined) kind[a.ty + r][a.tx + c] = 2;   // (one tile more all round: under the fence)
    const decor = kind.map((row, r) => row.map((k, c) => !k && !near(r, c) && Math.random() < CFG.forest.decorChance ? randomInt(CFG.forest.decorCount) : -1));
    const P = FOREST.pics;
    if(![P.path, P.thick, P.decor, P.corners, this.pics.ground].every(i => i.complete)){ setTimeout(() => this.makeGround(), 50); return; }
    const ground = document.createElement('canvas'); ground.width = cols * T; ground.height = rows * T;
    const g = ground.getContext('2d');
    const is = k => (r, c) => r < 0 || r >= rows || c < 0 || c >= cols ? true : kind[r][c] === k;
    for(let r = 0; r < rows; r++) for(let c = 0; c < cols; c++){
      if(kind[r][c] === 1) groundTile(g, P.path, 0, is(1), r, c, P.corners);
      else if(kind[r][c] === 2){
        const inside = (rr, cc) => kind[rr]?.[cc] === 2;          // (farm dirt: its edges against anything else)
        groundTile(g, this.pics.ground, 1, inside, r, c, P.corners);
      } else if(decor[r][c] >= 0) g.drawImage(P.decor, (decor[r][c] % 3) * 17, Math.floor(decor[r][c] / 3) * 17, T, T, c * T, r * T, T, T);
      else g.drawImage(P.thick, c * T, r * T);
    }
    this.ground = ground;
  },

  // Where plot (col i, row j) of area a is, in art pixels (its top left), and which plot is at (x, y).
  plotAt(a, i, j){ return {x: (a.tx + i * 2) * 16, y: (a.ty + j * 2) * 16}; },
  hitPlot(x, y){
    for(const a of this.areas) for(let i = 0; i < CFG.farm.cols; i++) for(let j = 0; j < CFG.farm.rows; j++){
      const p = this.plotAt(a, i, j);
      if(x >= p.x - 2 && x < p.x + 18 && y >= p.y - 2 && y < p.y + 18) return {a, i, j, key: `${a.k}:${i}:${j}`, ...p};
    }
    return null;
  },
  state(key){
    const p = this.plots()[key];
    return !p ? 'empty' : p.dirty ? 'dirty' : Date.now() >= p.end ? 'ready' : 'growing';
  },

  // A tap on the farm.
  tap(clientX, clientY){
    const box = this.canvas.getBoundingClientRect(), x = (clientX - box.left) / M.px, y = (clientY - box.top) / M.px;
    const hit = this.hitPlot(x, y);
    if(!hit) return;
    if(!this.areaOpen(hit.a.k)) return;
    const st = this.state(hit.key), anchor = this.anchorFor(hit);
    if(st === 'empty') return this.seedList(hit.key, anchor);
    if(st === 'growing'){
      const p = this.plots()[hit.key], seed = itemOf(p.seed);
      this.watching = hit.key;                               // (its time left counts down in the window)
      return SLOTPOP.custom(anchor, seed.name, `<div class="poplist"><div class="poprow"><img alt="" src="${itemOf(seed.crop).icon}"${iconSize(itemOf(seed.crop), true)}><span class="rtext"><b>${esc(itemOf(seed.crop).name)}</b><small id="farmLeft">${clock((p.end - Date.now()) / 1000)} left</small></span></div></div>`);
    }
    if(st === 'ready') return this.harvest(hit);
    if(st === 'dirty'){ delete this.plots()[hit.key]; (this.puffs ||= []).push({x: hit.x + 8, y: hit.y + 8, t: 0}); save(); }   // cleared: ready for a new seed
  },
  // A little window's anchor: the plot's place on screen.
  anchorFor(hit){
    const box = this.canvas.getBoundingClientRect(), px = M.px;
    const rect = {left: box.left + hit.x * px, top: box.top + hit.y * px, width: 16 * px, height: 16 * px};
    rect.right = rect.left + rect.width; rect.bottom = rect.top + rect.height;
    return {getBoundingClientRect: () => rect, contains: () => false, closest: () => null};
  },
  growMs(seed){ return Math.round(seed.grow * 1000 / BONUS.mult('crops')); },   // (faster with the collection book's Crops set)
  seedList(key, anchor){
    const have = CFG.seeds.filter(s => S.inv[s.id] > 0);
    SLOTPOP.custom(anchor, 'Plant', `<div class="poplist popin">${have.map(s => `<button class="poprow" data-plant="${key}|${s.id}"><img alt="" src="${s.icon}"${iconSize(s, true)}><span class="rtext"><b>${esc(s.name)} ×${fmt(S.inv[s.id])}</b><small>${esc(itemOf(s.crop).name)} in ${clock(this.growMs(s) / 1000)}</small></span></button>`).join('')
      || '<div class="stub">No seeds yet. Bird\'s nests from trees have them.</div>'}</div>`);
  },
  plant(key, id){
    const seed = itemOf(id);
    if(!seed || !(S.inv[id] > 0) || this.plots()[key]) return;
    S.inv[id]--;
    const ms = this.growMs(seed);
    this.plots()[key] = {seed: id, end: Date.now() + ms, ms};
    SLOTPOP.close(); renderInventory(); save();
  },
  // Harvest: the crops pop out of the plot (picked up when they've landed), Farming xp, and the plot is left messy.
  harvest(hit){
    const p = this.plots()[hit.key], seed = itemOf(p.seed), n = seed.yield[0] + randomInt(seed.yield[1] - seed.yield[0] + 1);
    for(let k = 0; k < n; k++){
      const angle = Math.random() * Math.PI * 2, d = 8 + Math.random() * 10;
      this.drops.push({item: seed.crop, sx: hit.x + 8, sy: hit.y + 6, x: hit.x + 8 + Math.cos(angle) * d, y: hit.y + 12 + Math.sin(angle) * d * 0.6, t: -k * 0.08});
    }
    SKILLS.add('farming', seed.xp);
    this.plots()[hit.key] = {dirty: true};
    buzz(20, 'drop'); save();
  },

  // Every frame while the Farm is open: crops flying out and being picked up; then the picture.
  step(dt){
    if(!FARM.open()) return;
    if(!this.ground) this.resize();
    const fly = 0.45, bounce = 0.2, rest = 0.4;
    for(const d of this.drops){
      d.t += dt;
      if(d.t >= fly + bounce + rest && !d.got){
        d.got = true; gain(d.item, 1);
        popUp(this.canvas, d.x, d.y - 8, itemOf(d.item));
      }
    }
    if(this.drops.some(d => d.got)){ this.drops = this.drops.filter(d => !d.got); renderInventory(); save(); }
    for(const p of this.puffs || []) p.t += dt;
    this.puffs = (this.puffs || []).filter(p => p.t < 0.4);
    const left = $('farmLeft'), watched = this.plots()[this.watching];   // (a growing plot's little window: its time left)
    if(left && watched?.end) left.textContent = Date.now() < watched.end ? clock((watched.end - Date.now()) / 1000) + ' left' : 'Ready!';
    this.draw(fly, bounce);
  },

  draw(fly, bounce){
    const g = this.canvas.getContext('2d'), F = CFG.farm;
    if(!this.ground) return;
    g.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    g.imageSmoothingEnabled = false;
    g.drawImage(this.ground, 0, 0);
    const P = CFG.progressBar, now = Date.now(), bars = [];
    for(const a of this.areas){
      const ix = a.tx * 16, iy = a.ty * 16, iw = (F.cols * 2 - 1) * 16, ih = (F.rows * 2 - 1) * 16;
      for(let i = 0; i < F.cols; i++) for(let j = 0; j < F.rows; j++){
        const {x, y} = this.plotAt(a, i, j), key = `${a.k}:${i}:${j}`, st = this.state(key), p = this.plots()[key];
        g.drawImage(this.pics.plot, x, y);
        if(st === 'growing'){                                // a sprout, bigger as it grows; its bar over it
          const done = 1 - (p.end - now) / (p.ms || itemOf(p.seed).grow * 1000);
          g.fillStyle = '#2e6a24'; g.fillRect(x + 8, y + 9 - Math.round(done * 4), 1, 2 + Math.round(done * 4));
          g.fillStyle = '#3fa34a'; g.fillRect(x + 6, y + 8 - Math.round(done * 3), 2, 1); g.fillRect(x + 9, y + 7 - Math.round(done * 3), 2, 1);
          bars.push([x, y, done]);
        } else if(st === 'ready'){                           // its crop, bobbing
          const crop = itemOf(itemOf(p.seed).crop), bob = Math.round(Math.sin(now / 250 + i + j) * 1);
          this.icon(crop, g, x + 3, y + 2 + bob);
        } else if(st === 'dirty'){                           // left over stalks
          g.fillStyle = '#6a4826';
          for(const [dx, dy] of [[4, 6], [9, 4], [12, 9], [6, 11], [10, 12]]) g.fillRect(x + dx, y + dy, 1, 2);
        }
      }
      this.fence(g, ix, iy, iw, ih);
      if(!this.areaOpen(a.k)){                               // locked: dimmed, with the level it needs
        g.fillStyle = '#000a'; g.fillRect(ix - 12, iy - 15, iw + 24, ih + 30);
        g.fillStyle = '#fff'; g.font = '8px SmallFont, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(`Farming Lv ${F.areas[a.k].level}`, ix + iw / 2, iy + ih / 2);
      }
    }
    if(FOREST.pics.bar?.complete && FOREST.pics.barFull?.complete) for(const [x, y, done] of bars){        // growing plots' bars (over the fence)
      const segs = Math.round(Math.max(0, Math.min(1, done)) * P.segments), bx = x + 8 - Math.round(P.width / 2), by = y - P.height;
      g.drawImage(FOREST.pics.bar, bx, by, P.width, P.height);
      const bw = segs ? P.first + P.pitch * segs : 0;
      if(bw) g.drawImage(FOREST.pics.barFull, 0, 0, bw, FOREST.pics.barFull.naturalHeight, bx, by, bw, P.height);
    }
    for(const p of this.puffs || []){                        // a cleared plot: a little puff of dust
      g.globalAlpha = 1 - p.t / 0.4; g.fillStyle = '#d6ac7a';
      for(let k = 0; k < 6; k++){ const a = k / 6 * Math.PI * 2, d = 3 + p.t * 20; g.fillRect(Math.round(p.x + Math.cos(a) * d), Math.round(p.y + Math.sin(a) * d * 0.6), 2, 2); }
      g.globalAlpha = 1;
    }
    for(const d of this.drops){                              // crops: flying out in an arc, a little bounce, then lying there
      if(d.t < 0) continue;
      let x = d.x, y = d.y;
      if(d.t < fly){ const k = d.t / fly; x = d.sx + (d.x - d.sx) * k; y = d.sy + (d.y - d.sy) * k - Math.sin(k * Math.PI) * 14; }
      else if(d.t < fly + bounce){ const k = (d.t - fly) / bounce; y = d.y - Math.sin(k * Math.PI) * 3; }
      this.icon(itemOf(d.item), g, Math.round(x - 5), Math.round(y - 10));
    }
  },
  // An item's picture drawn at (x, y) (pictures loaded once and kept).
  icon(item, g, x, y){
    const img = this.pics['i_' + item.id] ||= Object.assign(new Image(), {src: item.icon});
    if(img.complete && img.naturalWidth) g.drawImage(img, x, y);
  },
  // The fence around an area's inside (ix, iy, iw × ih): its corners, then the top and bottom rails and the
  // sides repeated along (the last piece cut to fit). Pieces: corners 12×15, rails 16×15, sides 12×14.
  fence(g, ix, iy, iw, ih){
    const img = this.pics.fence; if(!img.complete) return;
    const piece = (sx, sy, w, h, x, y) => g.drawImage(img, sx, sy, w, h, x, y, w, h);
    for(let x = 0; x < iw; x += 16){ const w = Math.min(16, iw - x); piece(13, 0, w, 15, ix + x, iy - 15); piece(13, 31, w, 15, ix + x, iy + ih); }
    for(let y = 0; y < ih; y += 14){ const h = Math.min(14, ih - y); piece(0, 16, 12, h, ix - 12, iy + y); piece(30, 16, 12, h, ix + iw, iy + y); }
    piece(0, 0, 12, 15, ix - 12, iy - 15); piece(30, 0, 12, 15, ix + iw, iy - 15);
    piece(0, 31, 12, 15, ix - 12, iy + ih); piece(30, 31, 12, 15, ix + iw, iy + ih);
  },
};
for(const [name, src] of Object.entries({plot: CFG.farm.plot, fence: CFG.farm.fence, ground: CFG.farm.ground})){
  const img = new Image(); img.src = src; FARMING.pics[name] = img;
}
// Showing the Farm screen fits it to the play area; taps on it go to the plots.
const showFarm = FARM.show.bind(FARM);
FARM.show = () => { showFarm(); FARMING.resize(); };
FARMING.canvas.addEventListener('pointerdown', e => { e.preventDefault(); FARMING.tap(e.clientX, e.clientY); });
new ResizeObserver(onNextFrame(() => { if(FARM.open()) FARMING.resize(); })).observe($('farm'));

// ===== THE FARM IN THE LIST OF AREAS (see AREAS) =====
AREAS.add({id: 'farm', station: 'farm', show: () => FARM.show(), step: dt => FARMING.step(dt)});
