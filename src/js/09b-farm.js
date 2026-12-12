import {CFG} from './00-settings.js';
import {$, GOLD, S, esc, fmt, gain, money, onNextFrame, randomInt, save} from './01-basics.js';
import {AREAS} from './01c-areas.js';
import {WORLD} from './01d-world.js';
import {M, buzz} from './02-mine.js';
import {SLIMES} from './05-mine-helpers.js';
import {renderInventory, shopNeeds, shopReady} from './06-upgrades-inventory-shop.js';
import {FOREST, groundTile} from './08-forest.js';
import {FWORLD} from './08d-forest-world.js';
import {FARM} from './09-pond-tools-equipment.js';
import {clock, iconSize, itemOf, popUp} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {CREATURE_PICS, CREATURE_SIZE, RANCH, itemPic} from './12e-finds-places.js';
import {BONUS} from './12h-bonus.js';
import {SLIMEPEN} from './12t-slime-pen.js';
import {SKILLS} from './13-skills-offline.js';
// ===== FARMING (the Farm screen, see CFG.farm) =====
// Forest-like ground seen from above (thick grass, paths of short grass, flowers and pebbles), made fresh each
// time the screen's size changes, with fenced areas of plots on farm dirt. Each area opens at a Farming level.
// A plot: tap it while empty to plant a seed (a little window lists your seeds); it grows for the seed's time
// (a progress bar shows), then shows its crop: tap to harvest (the crops pop out, bounce, and are picked up
// with a "+1"). The plot is then left messy: tap it once more to clear it, ready for the next seed.
// Saved: S.farm.plots['area:col:row'] = {seed, crop, end (when it's ready), ms, water, manure} or {dirty: true}.
// Seasons (the game's clock, WORLD.season): crops in season grow faster and come out Prime more often; in winter
// only hardy ones grow at normal speed. A growing plot can be watered and given manure (tap it). A harvest may give
// Prime crops and a seed back. Golden seeds (from raids) grow a crop in season, all Prime.
// Below the plots: the animal pens (see RANCH), bought once, with the animals walking about in them. Tap an animal
// to pet it (now and then), anywhere else in a pen for its window (feed, collect, buy). The last pen is the slime
// pen (SLIMEPEN): slimes caught in the Dungeon live there and make gel.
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
    const all = [...F.areas.map((a, k) => ({k})), ...CFG.ranch.animals.map(A => ({pen: A.id})), {pen: 'slime'}], n = all.length;   // (the plots' areas, a pen for each animal, the slime pen)
    const per = Math.max(1, Math.floor((w - gap) / (ow + gap))), lines = Math.ceil(n / per);
    const step = Math.ceil((oh + gap) / T) * T, h = Math.max(viewH, 56 + lines * step + 40);   // (step: one line of areas, whole tiles)   // (taller than the screen: it scrolls)
    this.scale = px * dpr;
    this.canvas.width = Math.round(w * this.scale); this.canvas.height = Math.round(h * this.scale);
    this.canvas.style.height = h * px + 'px';
    if(w === this.w && h === this.h && this.ground) return;
    this.w = w; this.h = h;
    // Where the areas go (snapped to the tile grid), centred, from the top (below the counters).
    this.areas = all.map((a, k) => {
      const line = Math.floor(k / per), inLine = Math.min(per, n - line * per), col = k % per;
      const left = Math.round((w - inLine * ow - (inLine - 1) * gap) / 2) + col * (ow + gap) + 12;
      return {...a, tx: Math.round(left / T), ty: Math.round((60 + line * step + 15) / T)};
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
    for(const a of this.areas) for(let r = -1; r <= F.rows * 2 - 1; r++) for(let c = -1; c <= F.cols * 2 - 1; c++) if(kind[a.ty + r]?.[a.tx + c] !== undefined) kind[a.ty + r][a.tx + c] = a.pen ? 1 : 2;   // (one tile more all round: under the fence; pens are short grass)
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
    FWORLD.seasonGround(g, ground.width, ground.height);     // (autumn warmer, winter snowy)
    this.ground = ground; this.groundSeason = WORLD.season().id;
  },

  // Where plot (col i, row j) of area a is, in art pixels (its top left), and which plot is at (x, y).
  plotAt(a, i, j){ return {x: (a.tx + i * 2) * 16, y: (a.ty + j * 2) * 16}; },
  hitPlot(x, y){
    for(const a of this.areas) if(!a.pen) for(let i = 0; i < CFG.farm.cols; i++) for(let j = 0; j < CFG.farm.rows; j++){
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
    const pen = this.hitPen(x, y);
    if(pen) return this.tapPen(pen, x, y);
    const hit = this.hitPlot(x, y);
    if(!hit) return;
    if(!this.areaOpen(hit.a.k)) return;
    const st = this.state(hit.key), anchor = this.anchorFor(hit);
    if(st === 'empty') return this.seedList(hit.key, anchor);
    if(st === 'growing'){ this.plotAnchor = anchor; return this.growingPop(hit.key); }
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
  // ----- Seasons -----
  season: () => WORLD.season().id,
  inSeason(cropId){ return !!CFG.crops.find(c => c.id === cropId)?.seasons?.includes(this.season()); },
  // How much faster (over 1) or slower (under 1) a crop grows now.
  seasonSpeed(cropId){
    const S2 = CFG.farm.season;
    if(this.inSeason(cropId)) return S2.fast;
    return this.season() === 'winter' ? 1 / S2.winterSlow : 1;
  },
  growMs(seed, cropId = seed.crop){ return Math.round(seed.grow * 1000 / BONUS.mult('crops') / (seed.golden ? 1 : this.seasonSpeed(cropId))); },   // (faster with the collection book's Crops set)
  seasonNote(cropId){ return this.inSeason(cropId) ? '<span class="good">in season</span>' : this.season() === 'winter' ? '<span class="bad">slow in winter</span>' : 'out of season'; },
  seedList(key, anchor){
    const have = [...CFG.seeds, ...CFG.farmGoods.filter(g => g.golden)].filter(s => S.inv[s.id] > 0);
    SLOTPOP.custom(anchor, 'Plant', `<div class="poplist popin">${have.map(s => `<button class="poprow" data-plant="${key}|${s.id}"><img alt="" src="${s.icon}"${iconSize(s, true)}><span class="rtext"><b>${esc(s.name)} ×${fmt(S.inv[s.id])}</b><small>${s.golden ? `A crop in season, all Prime, in ${clock(this.growMs(s) / 1000)}` : `${esc(itemOf(s.crop).name)} in ${clock(this.growMs(s) / 1000)} · ${this.seasonNote(s.crop)}`}</small></span></button>`).join('')
      || '<div class="stub">No seeds yet. Bird\'s nests from trees have them.</div>'}</div>`);
  },
  plant(key, id){
    const seed = itemOf(id);
    if(!seed || !(S.inv[id] > 0) || this.plots()[key]) return;
    S.inv[id]--;
    const pool = CFG.crops.filter(c => this.inSeason(c.id)), crop = seed.golden ? (pool.length ? pool : CFG.crops)[randomInt((pool.length ? pool : CFG.crops).length)].id : seed.crop;
    const ms = this.growMs(seed, crop);
    this.plots()[key] = {seed: id, crop, end: Date.now() + ms, ms};
    SLOTPOP.close(); renderInventory(); save();
  },
  cropOf(p){ return p.crop || itemOf(p.seed)?.crop; },
  // A growing plot's little window: its time left (counting down), and buttons to water it or give it manure.
  growingPop(key){
    const p = this.plots()[key], seed = itemOf(p.seed), crop = itemOf(this.cropOf(p)), F = CFG.farm, man = S.inv.manure || 0;
    this.watching = key;                                     // (its time left counts down in the window)
    SLOTPOP.custom(this.plotAnchor, seed.name, `<div class="poplist"><div class="poprow"><img alt="" src="${crop.icon}"${iconSize(crop, true)}><span class="rtext"><b>${esc(crop.name)}${seed.golden ? ' (Prime)' : ''}</b><small id="farmLeft">${clock((p.end - Date.now()) / 1000)} left</small><small>${seed.golden ? '' : this.seasonNote(crop.id)}</small></span></div>
      <div class="phrow"><button class="sell" data-farmcare="${key}|water"${p.water ? ' disabled' : ''}>${p.water ? 'Watered' : 'Water'}</button><button class="sell" data-farmcare="${key}|manure"${p.manure || !man ? ' disabled' : ''}>${p.manure ? 'Manured' : `Manure ×${fmt(man)}`}</button></div>
      <p class="sockinfo"><small>Water: ${Math.round((1 - F.waterTime) * 100)}% less time left. Manure (from the pens): ${Math.round(F.manureYield * 100)}% more crops. Both: more Prime.</small></p></div>`);
  },
  care(v){
    const [key, what] = v.split('|'), p = this.plots()[key];
    if(!p || this.state(key) !== 'growing') return;
    if(what === 'water' && !p.water){ const now = Date.now(); p.end = now + (p.end - now) * CFG.farm.waterTime; p.water = 1; buzz(10); }
    if(what === 'manure' && !p.manure && S.inv.manure > 0){ S.inv.manure--; p.manure = 1; renderInventory(); buzz(10); }
    save(); this.growingPop(key);
  },
  primeChance(p){
    const P = CFG.farm.prime;
    return P.chance + P.perLevel * Math.min(P.maxLevel, SKILLS.level('farming')) + (this.inSeason(this.cropOf(p)) ? P.inSeason : 0) + (p.water ? P.watered : 0) + (p.manure ? P.manured : 0);
  },
  // Harvest: the crops pop out of the plot (picked up when they've landed), Farming xp, and the plot is left messy.
  // (Some may be Prime; manure: more of them; now and then a seed back.)
  harvest(hit){
    const p = this.plots()[hit.key], seed = itemOf(p.seed), F = CFG.farm, crop = this.cropOf(p);
    let n = seed.yield[0] + randomInt(seed.yield[1] - seed.yield[0] + 1);
    if(p.manure) n += Math.max(1, Math.round(n * F.manureYield));
    const prime = seed.golden ? 1 : this.primeChance(p), items = [];
    for(let k = 0; k < n; k++) items.push(Math.random() < prime ? crop + 'Prime' : crop);
    if(!seed.golden && Math.random() < (this.inSeason(crop) ? F.seedBackInSeason : F.seedBack)) items.push(seed.id);
    items.forEach((item, k) => {
      const angle = Math.random() * Math.PI * 2, d = 8 + Math.random() * 10;
      this.drops.push({item, sx: hit.x + 8, sy: hit.y + 6, x: hit.x + 8 + Math.cos(angle) * d, y: hit.y + 12 + Math.sin(angle) * d * 0.6, t: -k * 0.08});
    });
    SKILLS.add('farming', seed.xp);
    this.plots()[hit.key] = {dirty: true};
    buzz(20, 'drop'); save();
  },

  // Every frame while the Farm is open: crops flying out and being picked up; then the picture.
  step(dt){
    if(!FARM.open()) return;
    if(!this.ground) this.resize();
    else if(this.groundSeason !== WORLD.season().id) this.makeGround();   // (a new season: the ground changes)
    this.stepHerds(dt);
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
    this.drawSeason(g);
    for(const a of this.areas){
      const ix = a.tx * 16, iy = a.ty * 16, iw = (F.cols * 2 - 1) * 16, ih = (F.rows * 2 - 1) * 16;
      if(a.pen){ this.drawPen(g, a, ix, iy, iw, ih, now); continue; }
      for(let i = 0; i < F.cols; i++) for(let j = 0; j < F.rows; j++){
        const {x, y} = this.plotAt(a, i, j), key = `${a.k}:${i}:${j}`, st = this.state(key), p = this.plots()[key];
        g.drawImage(this.pics.plot, x, y);
        if(p?.water && st === 'growing'){ g.fillStyle = '#2a140844'; g.fillRect(x + 2, y + 2, 12, 12); }   // (watered: darker soil)
        if(p?.manure && st === 'growing'){ g.fillStyle = '#3e2a14'; for(const [dx, dy] of [[3, 12], [12, 4], [11, 12]]) g.fillRect(x + dx, y + dy, 2, 1); }
        if(st === 'growing'){                                // a sprout, bigger as it grows; its bar over it
          const done = 1 - (p.end - now) / (p.ms || itemOf(p.seed).grow * 1000);
          g.fillStyle = '#2e6a24'; g.fillRect(x + 8, y + 9 - Math.round(done * 4), 1, 2 + Math.round(done * 4));
          g.fillStyle = '#3fa34a'; g.fillRect(x + 6, y + 8 - Math.round(done * 3), 2, 1); g.fillRect(x + 9, y + 7 - Math.round(done * 3), 2, 1);
          bars.push([x, y, done]);
        } else if(st === 'ready'){                           // its crop, bobbing
          const crop = itemOf(this.cropOf(p) + (itemOf(p.seed)?.golden ? 'Prime' : '')), bob = Math.round(Math.sin(now / 250 + i + j) * 1);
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
    for(const h of this.hearts || []){                       // petted: hearts floating up
      g.globalAlpha = Math.max(0, 1 - h.t / 1.2); this.heart(g, Math.round(h.x), Math.round(h.y - h.t * 14)); g.globalAlpha = 1;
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
    const cache = this.iconPics ||= new Map();               // (by picture: a Prime crop's is made a moment after the start)
    let img = cache.get(item.icon); if(!img){ img = Object.assign(new Image(), {src: item.icon}); cache.set(item.icon, img); }
    if(img.complete && img.naturalWidth) g.drawImage(img, x, y);
  },
  // A little heart (5×4), for happiness and petting.
  heart(g, x, y, col = '#ff4a6e'){
    g.fillStyle = col;
    for(const [dx, dy, w] of [[0, 0, 2], [3, 0, 2], [0, 1, 5], [1, 2, 3], [2, 3, 1]]) g.fillRect(x + dx, y + dy, w, 1);
  },
  // The season, over the plots: its name and the crops in season now.
  drawSeason(g){
    const s = WORLD.season(), list = CFG.crops.filter(c => c.seasons?.includes(s.id));
    g.font = '8px SmallFont, monospace'; g.textBaseline = 'middle'; g.textAlign = 'left';
    const label = s.name + ':', tw = Math.ceil(g.measureText(label).width), y0 = 50;
    const w = tw + 2 + list.reduce((n, c) => n + (c.iconW || 11) + 1, 0), x0 = Math.round((this.w - w) / 2), hi = Math.max(12, ...list.map(c => c.iconH || 12));
    g.fillStyle = '#0008'; g.fillRect(x0 - 3, y0 - Math.ceil(hi / 2) - 2, w + 6, hi + 4);
    g.fillStyle = '#fff'; g.fillText(label, x0, y0);
    let x = x0 + tw + 3; for(const c of list){ this.icon(c, g, x, Math.round(y0 - (c.iconH || 12) / 2)); x += (c.iconW || 11) + 1; }   // (each picture at its own size)
  },

  // ----- The pens (see RANCH) -----
  FACE: {chicken: -1, cow: 1, sheep: 1},                     // (which way each animal's picture looks)
  animalPic(id){ return this.pics['a_' + id] ||= Object.assign(new Image(), {src: CREATURE_PICS[id]}); },
  penBox(a){ const F = CFG.farm; return {ix: a.tx * 16, iy: a.ty * 16, iw: (F.cols * 2 - 1) * 16, ih: (F.rows * 2 - 1) * 16}; },
  hitPen(x, y){
    for(const a of this.areas || []) if(a.pen){
      const {ix, iy, iw, ih} = this.penBox(a);
      if(x >= ix - 12 && x < ix + iw + 12 && y >= iy - 15 && y < iy + ih + 15) return a;
    }
    return null;
  },
  // Each pen's animals walking about: {x, y (their feet, inside the pen), tx, ty (where to), wait, dir}.
  // (The slime pen's "herd" is its slimes: m.type is each one's kind.)
  herdSize: id => id === 'slime' ? [19, 11] : CREATURE_SIZE[id],
  herd(id){
    const H = this.herds ||= {}, slimes = id === 'slime' ? SLIMEPEN.pen() : null, n = !RANCH.owned() ? 0 : slimes ? slimes.length : RANCH.pen(id).n;
    const list = H[id] ||= [], a = this.areas?.find(r => r.pen === id);
    if(!a) return list;
    const {iw, ih} = this.penBox(a), [w, h] = this.herdSize(id);
    while(list.length < n) list.push({x: w / 2 + 2 + Math.random() * (iw - w - 4), y: h + 2 + Math.random() * (ih - h - 4), wait: Math.random() * 2, dir: 1});
    list.length = n;
    if(slimes) list.forEach((m, k) => { m.type = slimes[k].type; });
    for(const m of list) Object.assign(m, {minX: w / 2 + 1, maxX: iw - w / 2 - 1, minY: h + 1, maxY: ih - 2});
    return list;
  },
  herdChanged(id){ this.herd(id); },
  stepHerds(dt){
    for(const A of [...CFG.ranch.animals, {id: 'slime'}]) for(const m of this.herd(A.id)){
      if(m.wait > 0){ m.wait -= dt; continue; }
      if(m.tx == null){ m.tx = m.minX + Math.random() * (m.maxX - m.minX); m.ty = m.minY + Math.random() * (m.maxY - m.minY); }
      const dx = m.tx - m.x, dy = m.ty - m.y, d = Math.hypot(dx, dy), step = ({chicken: 9, slime: 4}[A.id] || 5) * dt;
      if(dx) m.dir = Math.sign(dx);
      if(d <= step){ m.x = m.tx; m.y = m.ty; m.tx = null; m.wait = 1 + Math.random() * 4; }
      else { m.x += dx / d * step; m.y += dy / d * step; }
    }
    for(const h of this.hearts || []) h.t += dt;
    this.hearts = (this.hearts || []).filter(h => h.t < 1.2);
  },
  drawPen(g, a, ix, iy, iw, ih, now){
    if(a.pen === 'slime') return this.drawSlimePen(g, a, ix, iy, iw, ih, now);
    const A = RANCH.animal(a.pen), owned = RANCH.owned(), P = owned ? RANCH.pen(A.id) : null, img = this.animalPic(A.id), [w, h] = CREATURE_SIZE[A.id];
    // The trough (bottom left), with the food it's eating next; the products waiting (bottom right).
    const food = owned && P.n ? RANCH.nextFood(A, P) : null;
    g.fillStyle = '#000'; g.fillRect(ix + 2, iy + ih - 7, 16, 6); g.fillStyle = '#8a5a2a'; g.fillRect(ix + 3, iy + ih - 6, 14, 4);
    if(food){ const c = itemOf(itemOf(food).prime || food).colors; g.fillStyle = c?.[1] || '#d9b44a'; g.fillRect(ix + 4, iy + ih - 6, 12, 2); }
    else if(owned && P.n){ g.fillStyle = '#ff5a4a'; g.fillRect(ix + 9, iy + ih - 16, 2, 5); g.fillRect(ix + 9, iy + ih - 10, 2, 2); }   // (nothing to eat: a red "!")
    if(owned){ let k = 0; for(const id of [A.golden, A.product, 'manure']) for(let n = Math.min(P.goods[id] || 0, 3); n > 0 && k < 6; n--, k++) this.icon(itemOf(id), g, ix + iw - 13 - k * 5, iy + ih - 13); }
    // The animals (furthest back first), each facing the way it walks.
    const herd = this.herd(A.id).slice().sort((p, q) => p.y - q.y);
    if(img.complete) for(const m of herd){
      const x = Math.round(ix + m.x - w / 2), y = Math.round(iy + m.y - h), flip = m.dir !== this.FACE[A.id];
      if(flip){ g.save(); g.translate(x + w, y); g.scale(-1, 1); g.drawImage(img, 0, 0); g.restore(); } else g.drawImage(img, x, y);
    }
    if(owned && P.n && RANCH.canPet(P) && herd[0]) this.heart(g, Math.round(ix + herd[0].x - 2), Math.round(iy + herd[0].y - h - 6 + Math.sin(now / 300))); // (it wants petting)
    this.fence(g, ix, iy, iw, ih);
    g.font = '8px SmallFont, monospace'; g.textBaseline = 'middle';
    if(owned && P.n){                                        // happiness: a heart and a bar, top right
      const bx = ix + iw - 24; this.heart(g, bx - 7, iy + 2);
      g.fillStyle = '#000'; g.fillRect(bx - 1, iy + 2, 24, 4); g.fillStyle = P.happy >= 70 ? '#5fd36a' : P.happy >= 35 ? '#f2c43a' : '#ff5a4a'; g.fillRect(bx, iy + 3, Math.round(22 * P.happy / 100), 2);
    }
    if(!owned || !P.n){                                      // no animals: a faint one, and what to do
      g.globalAlpha = 0.35; if(img.complete) g.drawImage(img, Math.round(ix + iw / 2 - w / 2), Math.round(iy + ih / 2 - h - 2)); g.globalAlpha = 1;
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(owned ? `Buy ${A.name.toLowerCase()}` : A.name, ix + iw / 2, iy + ih / 2 + 8);
    }
    if(!owned && a === this.areas.find(r => r.pen)){          // locked (the first pen says how to open them)
      const pens = this.areas.filter(r => r.pen);
      for(const r of pens){ const b = this.penBox(r); g.fillStyle = '#000a'; g.fillRect(b.ix - 12, b.iy - 15, b.iw + 24, b.ih + 30); }
    }
    if(!owned){ g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(a === this.areas.find(r => r.pen) ? 'Animal pens' : A.name, ix + iw / 2, iy + ih / 2 - 4);
      if(a === this.areas.find(r => r.pen)) g.fillText(money(CFG.ranch.unlock.cost) + ' gold', ix + iw / 2, iy + ih / 2 + 8); }
  },
  // The slime pen: its slimes (each kind in its own colours) and the gel waiting.
  drawSlimePen(g, a, ix, iy, iw, ih, now){
    const owned = RANCH.owned(), [w, h] = this.herdSize('slime');
    if(owned){ const gel = itemOf('slimeGel'); for(let k = 0, n = Math.min(SLIMEPEN.stock(), 6); k < n; k++) this.icon(gel, g, ix + iw - 13 - k * 5, iy + ih - 13); }
    for(const m of this.herd('slime').slice().sort((p, q) => p.y - q.y)){
      const src = SLIMES.look(m.type, 'ground'), cache = this.iconPics ||= new Map();
      let img = cache.get(src); if(!img){ img = Object.assign(new Image(), {src}); cache.set(src, img); }
      const squash = Math.round(Math.sin(now / 200 + m.x) * 0.6);    // (a little wobble)
      if(img.complete) g.drawImage(img, Math.round(ix + m.x - w / 2), Math.round(iy + m.y - h) + squash, w, h - squash);
    }
    this.fence(g, ix, iy, iw, ih);
    g.font = '8px SmallFont, monospace'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillStyle = '#fff';
    if(owned && !SLIMEPEN.pen().length){ g.fillText('Slime pen', ix + iw / 2, iy + ih / 2 - 4); g.fillText('(catch some in the Dungeon)', ix + iw / 2, iy + ih / 2 + 8); }
    if(!owned) g.fillText('Slime pen', ix + iw / 2, iy + ih / 2 - 4);
  },
  // A tap in a pen: buy the pens; pet the animal tapped (when it wants it); otherwise the pen's window.
  tapPen(a, x, y){
    const {ix, iy} = this.penBox(a), anchor = this.anchorFor({x: ix + 32, y: iy + 8});
    if(!RANCH.owned()) return this.unlockPop(anchor);
    if(a.pen === 'slime'){ this.penAnchor = {id: 'slime', anchor}; return this.openPen('slime'); }
    const id = a.pen, [w, h] = CREATURE_SIZE[id];
    const m = this.herd(id).find(m => Math.abs(ix + m.x - x) <= w / 2 + 2 && y >= iy + m.y - h - 2 && y <= iy + m.y + 2);
    if(m && RANCH.pet(id)){
      (this.hearts ||= []).push({x: ix + m.x - 2, y: iy + m.y - h - 4, t: 0}, {x: ix + m.x - 6, y: iy + m.y - h, t: -0.2}, {x: ix + m.x + 2, y: iy + m.y - h - 1, t: -0.35});
      return;
    }
    this.penAnchor = {id, anchor}; this.openPen(id);
  },
  unlockPop(anchor){
    const U = CFG.ranch.unlock, ready = shopReady(U), needs = shopNeeds(U);
    SLOTPOP.custom(anchor, 'Animal pens', `<div class="poplist popin"><p class="sockinfo">Pens for chickens, cows and sheep, beside your plots. They eat your crops and give eggs, milk and wool.</p>
      ${ready ? '' : `<p class="sockinfo bad">${esc(needs).replace(/\n/g, '<br>')}</p>`}
      <div class="phrow"><span></span><button class="buy" data-ranchunlock="1"${ready && S.gold >= U.cost ? '' : ' disabled'}><span>${money(U.cost)}${GOLD()}</span></button></div></div>`);
  },
  reopenPen(id){ if(this.penAnchor?.id === id && SLOTPOP.el && SLOTPOP.anchor === this.penAnchor.anchor) this.openPen(id); },
  // A pen's window: happiness and petting, what they like and eat, the products waiting (Collect), buy one more.
  openPen(id){
    if(id === 'slime') return SLOTPOP.custom(this.penAnchor.anchor, `Slime pen ${SLIMEPEN.pen().length}/${CFG.slimePen.max}`, `<div class="poplist popin">${SLIMEPEN.html()}</div>`);
    const A = RANCH.animal(id), P = RANCH.pen(id), K = CFG.ranch.care, price = RANCH.price(A), winter = WORLD.season().id === 'winter';
    RANCH.update();
    const petIn = Math.max(0, (P.pet || 0) + K.petHours * 3600000 - Date.now()) / 1000;
    const goods = Object.entries(P.goods).filter(([, n]) => n > 0).map(([item, n]) => itemPic(item, n)).join(' ');
    const crops = [...CFG.crops, ...CFG.primeCrops].filter(c => S.inv[c.id] > 0);
    const feed = `<button class="sell${!P.feed ? ' sellall' : ''}" data-ranchfeed="${id}|">Auto</button>` + crops.map(c => `<button class="sell${P.feed === c.id ? ' sellall' : ''}" data-ranchfeed="${id}|${c.id}">${itemPic(c.id, S.inv[c.id])}</button>`).join('');
    SLOTPOP.custom(this.penAnchor.anchor, `${A.name} ${P.n}/${A.max}`, `<div class="poplist popin">
      ${P.n ? `<p class="sockinfo">Happiness <b>${Math.round(P.happy)}%</b> · ${petIn ? `pet again in ${clock(petIn)}` : 'tap one to pet it'}</p>
      <p class="sockinfo"><small>${itemPic(A.product)} every ${clock(A.every / RANCH.speed(P))} each · eats ${winter ? K.winterEat + ' crops (winter)' : '1 crop'}${A.id === 'sheep' && WORLD.season().id === 'spring' ? ` · ${K.springWool} wool (spring)` : ''}${P.happy > K.goldenFrom ? ` · sometimes ${itemPic(A.golden)}` : ''}</small></p>` : ''}
      <p class="placenote">Likes ${A.likes.map(c => itemPic(c)).join(' ')}</p>
      <p class="sockinfo"><small>Feed (favourites make them happier; happy animals are faster and give golden goods):</small></p>
      <div class="placenote">${feed}</div>
      <div class="phrow"><span>${goods || '<span class="sockinfo">Nothing waiting</span>'}</span><button class="buy" data-ranchcollect="${id}"${goods ? '' : ' disabled'}><span>Collect</span></button></div>
      <div class="phrow"><span class="sockinfo">${RANCH.cropCount() ? '' : 'No crops: grow some!'}</span><button class="buy" data-ranchbuy="${id}"${P.n >= A.max || S.gold < price ? ' disabled' : ''}><span>${P.n >= A.max ? 'Full' : money(price) + GOLD()}</span><small>${P.n >= A.max ? '' : esc(A.one.toLowerCase())}</small></button></div></div>`);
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
