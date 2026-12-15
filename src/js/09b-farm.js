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
import {VIEW3D} from './12r0-view3d.js';
import {SLIMEPEN} from './12t-slime-pen.js';
import {SKILLS} from './13-skills-offline.js';
// ===== FARMING (the Farm screen, see CFG.farm) =====
// A 3D view like the Hunting grounds (VIEW3D): forest-like ground (thick grass, paths of short grass, flowers and
// pebbles) with fenced fields of plots on farm dirt (each opens at a Farming level), two by two, and the pens below
// them. The ground, plots and troughs are one flat picture (the map) the view lays on the ground; crops, animals
// and goods stand up on it, and the fences are flat panels standing on the ground (seen from either side). The camera snaps from one field or pen to the next (Prev / Next, a swipe, or a
// tap on another one), looking down at it at a slight angle; All shows the whole farm. Taps act on the one in view.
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
  w: 0, h: 0,          // (the farm's size on the ground; W and H: the view's, in art pixels)

  plots(){ return (S.farm ||= {plots: {}}).plots; },
  areaOpen: k => SKILLS.level('farming') >= CFG.farm.areas[k].level,

  // ----- The layout (fixed, in ground pixels): the fields two by two, then the pens two by two (FARMING.perRow) -----
  layout(){
    if(this.areas) return;
    const F = CFG.farm, T = 16, iw = (F.cols * 2 - 1) * T, ih = (F.rows * 2 - 1) * T, ow = iw + 24, oh = ih + 30, gap = T;   // (an area's inside; with its fence)
    const chunk = list => list.reduce((r, a, k) => (k % this.perRow ? r[r.length - 1].push(a) : r.push([a]), r), []);
    const rows = [...chunk(F.areas.map((a, k) => ({k}))), ...chunk([...CFG.ranch.animals.map(A => ({pen: A.id})), {pen: 'slime'}])];
    const cols = Math.max(...rows.map(r => r.length)), margin = 4 * T, step = Math.ceil((oh + gap) / T) * T;
    this.w = Math.ceil((cols * ow + (cols - 1) * gap + 2 * margin) / T) * T;
    this.h = Math.ceil((2 * margin + rows.length * step) / T) * T;
    this.areas = rows.flatMap((row, line) => row.map((a, col) => {
      const left = Math.round((this.w - row.length * ow - (row.length - 1) * gap) / 2) + col * (ow + gap) + 12;
      return {...a, tx: Math.round(left / T), ty: Math.round((margin + line * step + 15) / T)};
    }));
  },
  // Fit the view to the play area (the canvas is in art pixels, scaled up, like the other 3D views).
  resize(){
    const stage = document.querySelector('.stage'), W = Math.floor(stage.clientWidth / M.px), H = Math.floor(stage.clientHeight / M.px);
    if(W < 48 || H < 96) return;
    this.layout();
    if(!this.ground) this.makeGround();
    if(W === this.W && H === this.H) return;
    this.W = W; this.H = H;
    const c = this.canvas; c.width = W; c.height = H; c.style.width = `calc(${W}*var(--sp))`; c.style.height = `calc(${H}*var(--sp))`;
    this.g = c.getContext('2d'); this.img = this.g.createImageData(W, H);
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
    this.ground = ground; this.groundSeason = WORLD.season().id; this.mapT = 0;
    const t = Object.assign(document.createElement('canvas'), {width: 16, height: 16}), tg = t.getContext('2d');   // (beyond the farm: thick grass)
    tg.drawImage(P.thick, 0, 0); FWORLD.seasonGround(tg, 16, 16);
    this.outTile = new Uint32Array(tg.getImageData(0, 0, 16, 16).data.buffer);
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

  // ----- The camera -----
  perRow: 2,                                                 // (fields or pens side by side)
  sel: -1,                                                   // which field or pen it's on (-1: the whole farm)
  camF: 150,
  // Where the camera wants to be for area i (or the whole farm): looking at its middle, steeply for one area; the
  // whole farm from further off with a longer lens (f), so the near pens don't loom.
  // Isometric: turned an eighth of a way round (yaw), looking down at the isometric angle (pitch), with a long lens
  // (f) from far off, so it's nearly flat (no getting bigger up close): fields come out as diamonds.
  ISO: {yaw: Math.PI / 4, pitch: 0.615, f: 2400},
  aim(i){
    const W = this.W, H = this.H, a = this.areas?.[i], {yaw, pitch, f} = this.ISO, c = Math.cos(yaw), s = Math.sin(yaw);
    let x0, y0, x1, y1;
    if(!a){ x0 = 58; y0 = 58; x1 = this.w - 58; y1 = this.h - 58; }
    else { const b = this.penBox(a), o = this.FENCE.out + 4; x0 = b.ix - o; y0 = b.iy - o; x1 = b.ix + b.iw + o; y1 = b.iy + b.ih + o; }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = (x1 - x0) / 2, hh = (y1 - y0) / 2;
    const across = 2 * (hw * c + hh * s), deep = 2 * (hw * s + hh * c);   // (the box turned: how wide on screen, how deep on the ground)
    const D = Math.max(across * f / (W - 12), (deep * Math.sin(pitch) + this.FENCE.h) * f / (H - 44));
    return {x: cx - s * D * Math.cos(pitch), y: cy + c * D * Math.cos(pitch), eye: D * Math.sin(pitch), pitch, f};
  },
  select(i, now){
    const n = this.areas.length; this.sel = i < -1 ? n - 1 : i >= n ? -1 : i;
    SLOTPOP.close();
    if(now){ this.camS = this.aim(this.sel); this.moveCam(0); }
  },
  next(d){ this.select(this.sel + d); },
  moveCam(dt){
    const t = this.aim(this.sel), c = this.camS ||= {...t}, k = Math.min(1, dt * 6);
    for(const key of ['x', 'y', 'eye', 'pitch', 'f']) c[key] += (t[key] - c[key]) * k;
    this.cam = {x: c.x, y: c.y}; this.camEye = c.eye; this.camPitch = c.pitch; this.camF = c.f; this.camYaw = this.ISO.yaw;
  },
  proj(x, y, h = 0){ return VIEW3D.proj(this, x, y, h); },
  // Which area a spot on the ground is in (its index), or -1.
  areaAt(at){
    if(!at) return -1;
    return this.areas.findIndex(a => { const b = this.penBox(a); return at.x >= b.ix - 12 && at.x < b.ix + b.iw + 12 && at.y >= b.iy - 15 && at.y < b.iy + b.ih + 15; });
  },

  // A tap on the farm: another field or pen (the camera goes there), or the one in view: an animal (pet it), a pen
  // (its window) or a plot (plant, look after, harvest, clear).
  tap(clientX, clientY){
    if(!this.W || !this.cam) return;
    const box = this.canvas.getBoundingClientRect(), sx = (clientX - box.left) / box.width * this.W, sy = (clientY - box.top) / box.height * this.H;
    const at = VIEW3D.unproject(this, sx, sy);
    const animal = (this.hits || []).filter(h => sx >= h.x0 - 2 && sx <= h.x1 + 2 && sy >= h.y0 - 2 && sy <= h.y1 + 2).sort((a, b) => a.d - b.d)[0];
    const idx = animal ? this.areas.findIndex(a => a.pen === animal.id) : this.areaAt(at);
    if(idx < 0) return;
    if(idx !== this.sel) return this.select(idx);
    const a = this.areas[idx];
    if(a.pen) return this.tapPen(a, animal?.m);
    const hit = this.hitPlot(at.x, at.y);
    if(!hit || !this.areaOpen(hit.a.k)) return;
    const st = this.state(hit.key), anchor = this.anchorFor(hit);
    if(st === 'empty') return this.seedList(hit.key, anchor);
    if(st === 'growing'){ this.plotAnchor = anchor; return this.growingPop(hit.key); }
    if(st === 'ready') return this.harvest(hit);
    if(st === 'dirty'){ delete this.plots()[hit.key]; (this.puffs ||= []).push({x: hit.x + 8, y: hit.y + 8, t: 0}); this.mapT = 0; save(); }   // cleared: ready for a new seed
  },
  // A little window's anchor: a spot (its top left, 16 × 16 on the ground) where it is on screen now.
  anchorFor(hit){
    const box = this.canvas.getBoundingClientRect(), s = box.width / this.W, p = this.proj(hit.x + 8, hit.y + 8) || {x: this.W / 2, y: this.H / 2, k: 1};
    const half = 8 * (p.k || 1) * s, rect = {left: box.left + p.x * s - half, top: box.top + p.y * s - half, width: half * 2, height: half * 2};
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
  plant(key, id){ if(this.plantAt(key, id)) SLOTPOP.close(); },
  // (also the Farm Workers': see JOBCREW)
  plantAt(key, id){
    const seed = itemOf(id);
    if(!seed || !(S.inv[id] > 0) || this.plots()[key]) return false;
    S.inv[id]--;
    const pool = CFG.crops.filter(c => this.inSeason(c.id)), crop = seed.golden ? (pool.length ? pool : CFG.crops)[randomInt((pool.length ? pool : CFG.crops).length)].id : seed.crop;
    const ms = this.growMs(seed, crop);
    this.plots()[key] = {seed: id, crop, end: Date.now() + ms, ms};
    this.mapT = 0; renderInventory(); save();
    return true;
  },
  water(key){ const p = this.plots()[key]; if(!p || p.water || this.state(key) !== 'growing') return; const now = Date.now(); p.end = now + (p.end - now) * CFG.farm.waterTime; p.water = 1; this.mapT = 0; save(); },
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
    if(what === 'water' && !p.water){ this.water(key); buzz(10); }
    if(what === 'manure' && !p.manure && S.inv.manure > 0){ S.inv.manure--; p.manure = 1; renderInventory(); buzz(10); }
    save(); this.growingPop(key);
  },
  primeChance(p){
    const P = CFG.farm.prime;
    return P.chance + P.perLevel * Math.min(P.maxLevel, SKILLS.level('farming')) + (this.inSeason(this.cropOf(p)) ? P.inSeason : 0) + (p.water ? P.watered : 0) + (p.manure ? P.manured : 0);
  },
  // Harvest: the crops pop out of the plot (picked up when they've landed), Farming xp, and the plot is left messy.
  // (Some may be Prime; manure: more of them; now and then a seed back.)
  crops(p){
    const seed = itemOf(p.seed), F = CFG.farm, crop = this.cropOf(p);
    let n = seed.yield[0] + randomInt(seed.yield[1] - seed.yield[0] + 1);
    if(p.manure) n += Math.max(1, Math.round(n * F.manureYield));
    const prime = seed.golden ? 1 : this.primeChance(p), items = [];
    for(let k = 0; k < n; k++) items.push(Math.random() < prime ? crop + 'Prime' : crop);
    if(!seed.golden && Math.random() < (this.inSeason(crop) ? F.seedBackInSeason : F.seedBack)) items.push(seed.id);
    return items;
  },
  // A Farm Worker's harvest: the same, but with the Farm shut the crops go straight to you.
  autoHarvest(hit){
    if(FARM.open()) return this.harvest(hit, true);
    const p = this.plots()[hit.key]; if(!p || p.dirty) return;
    for(const item of this.crops(p)) gain(item, 1);
    SKILLS.add('farming', itemOf(p.seed).xp);
    this.plots()[hit.key] = {dirty: true};
    renderInventory(); save();
  },
  harvest(hit, quiet){
    const p = this.plots()[hit.key], seed = itemOf(p.seed), items = this.crops(p);
    items.forEach((item, k) => {
      const angle = Math.random() * Math.PI * 2, d = 8 + Math.random() * 10;
      this.drops.push({item, sx: hit.x + 8, sy: hit.y + 6, x: hit.x + 8 + Math.cos(angle) * d, y: hit.y + 12 + Math.sin(angle) * d * 0.6, t: -k * 0.08});
    });
    SKILLS.add('farming', seed.xp);
    this.plots()[hit.key] = {dirty: true}; this.mapT = 0;
    if(!quiet) buzz(20, 'drop');
    save();
  },

  // Every frame while the Farm is open: crops flying out and being picked up, the camera; then the picture.
  step(dt){
    if(!FARM.open()) return;
    if(!this.ground || !this.img) this.resize();
    else if(this.groundSeason !== WORLD.season().id) this.makeGround();   // (a new season: the ground changes)
    if(!this.ground || !this.img) return;
    this.stepHerds(dt);
    this.moveCam(dt);
    const fly = 0.45, bounce = 0.2, rest = 0.4;
    for(const d of this.drops){
      d.t += dt;
      if(d.t >= fly + bounce + rest && !d.got){
        d.got = true; gain(d.item, 1);
        const p = this.proj(d.x, d.y, 8); if(p) popUp(this.canvas, p.x, p.y, itemOf(d.item));
      }
    }
    if(this.drops.some(d => d.got)){ this.drops = this.drops.filter(d => !d.got); renderInventory(); save(); }
    for(const p of this.puffs || []) p.t += dt;
    this.puffs = (this.puffs || []).filter(p => p.t < 0.4);
    const left = $('farmLeft'), watched = this.plots()[this.watching];   // (a growing plot's little window: its time left)
    if(left && watched?.end) left.textContent = Date.now() < watched.end ? clock((watched.end - Date.now()) / 1000) + ' left' : 'Ready!';
    this.draw(fly, bounce);
  },

  // The flat picture of the farm the view lays on the ground (made again a few times a second): the ground, the
  // plots (sprouts, wet soil, manure, stalks), the troughs, the fences' shadows, and the dark over what's still locked.
  makeMap(now){
    const m = this.map ||= Object.assign(document.createElement('canvas'), {width: this.w, height: this.h});
    const g = this.mapG ||= m.getContext('2d', {willReadFrequently: true}), F = CFG.farm;
    g.imageSmoothingEnabled = false;
    g.drawImage(this.ground, 0, 0);
    const owned = RANCH.owned();
    for(const a of this.areas){
      const {ix, iy, iw, ih} = this.penBox(a);
      if(a.pen){
        if(a.pen !== 'slime'){                              // the trough (bottom left), with the food it's eating next
          const A = RANCH.animal(a.pen), P = owned ? RANCH.pen(A.id) : null, food = P?.n ? RANCH.nextFood(A, P) : null;
          g.fillStyle = '#000'; g.fillRect(ix + 2, iy + ih - 7, 16, 6); g.fillStyle = '#8a5a2a'; g.fillRect(ix + 3, iy + ih - 6, 14, 4);
          if(food){ const c = itemOf(itemOf(food).prime || food).colors; g.fillStyle = c?.[1] || '#d9b44a'; g.fillRect(ix + 4, iy + ih - 6, 12, 2); }
          else if(P?.n){ g.fillStyle = '#ff5a4a'; g.fillRect(ix + 9, iy + ih - 16, 2, 5); g.fillRect(ix + 9, iy + ih - 10, 2, 2); }   // (nothing to eat: a red "!")
        }
        this.fenceShadow(g, ix, iy, iw, ih);
        if(!owned){ g.fillStyle = '#000a'; g.fillRect(ix - 12, iy - 15, iw + 24, ih + 30); }
        continue;
      }
      for(let i = 0; i < F.cols; i++) for(let j = 0; j < F.rows; j++){
        const {x, y} = this.plotAt(a, i, j), key = `${a.k}:${i}:${j}`, st = this.state(key), p = this.plots()[key];
        g.drawImage(this.pics.plot, x, y);
        if(p?.water && st === 'growing'){ g.fillStyle = '#2a140844'; g.fillRect(x + 2, y + 2, 12, 12); }   // (watered: darker soil)
        if(p?.manure && st === 'growing'){ g.fillStyle = '#3e2a14'; for(const [dx, dy] of [[3, 12], [12, 4], [11, 12]]) g.fillRect(x + dx, y + dy, 2, 1); }
        if(st === 'growing'){                                // a sprout, bigger as it grows
          const done = 1 - (p.end - now) / (p.ms || itemOf(p.seed).grow * 1000);
          g.fillStyle = '#2e6a24'; g.fillRect(x + 8, y + 9 - Math.round(done * 4), 1, 2 + Math.round(done * 4));
          g.fillStyle = '#3fa34a'; g.fillRect(x + 6, y + 8 - Math.round(done * 3), 2, 1); g.fillRect(x + 9, y + 7 - Math.round(done * 3), 2, 1);
        } else if(st === 'dirty'){                           // left over stalks
          g.fillStyle = '#6a4826';
          for(const [dx, dy] of [[4, 6], [9, 4], [12, 9], [6, 11], [10, 12]]) g.fillRect(x + dx, y + dy, 1, 2);
        }
      }
      this.fenceShadow(g, ix, iy, iw, ih);
      if(!this.areaOpen(a.k)){ g.fillStyle = '#000a'; g.fillRect(ix - 12, iy - 15, iw + 24, ih + 30); }   // (locked: dimmed)
    }
    this.mapPx = {px: new Uint32Array(g.getImageData(0, 0, this.w, this.h).data.buffer), w: this.w, h: this.h};
  },
  pic(src){ const cache = this.iconPics ||= new Map(); let img = cache.get(src); if(!img){ img = Object.assign(new Image(), {src}); cache.set(src, img); } return img.complete && img.naturalWidth ? img : null; },

  draw(fly, bounce){
    const W = this.W, H = this.H, now = Date.now(), g = this.g, F = CFG.farm, P = CFG.progressBar, owned = RANCH.owned();
    if((this.mapT = (this.mapT || 0) - 1) <= 0){ this.mapT = 8; this.makeMap(now); }
    VIEW3D.ground(this, new Uint32Array(this.img.data.buffer), this.outTile, {haze: [96, 150, 80], fog: 1e5, map: this.mapPx});
    g.putImageData(this.img, 0, 0); g.imageSmoothingEnabled = false;
    // Things standing up: ready crops, crops flying out, the animals and slimes, the goods waiting in the pens.
    const list = [], add = (x, y, h, pic, o = {}) => { if(!pic) return; const p = this.proj(x, y, h); if(!p || p.x < -60 || p.x > W + 60 || p.y < -40 || p.y > H + 80) return; list.push({p, pic, ...o}); };
    const bars = [], labels = [], happy = [];
    for(const a of this.areas){
      const {ix, iy, iw, ih} = this.penBox(a), mid = [ix + iw / 2, iy + ih / 2];
      this.fences(list, ix, iy, iw, ih, a.pen ? !owned : !this.areaOpen(a.k));
      if(!a.pen){
        if(!this.areaOpen(a.k)){ labels.push([...mid, `Farming Lv ${F.areas[a.k].level}`]); continue; }
        for(let i = 0; i < F.cols; i++) for(let j = 0; j < F.rows; j++){
          const {x, y} = this.plotAt(a, i, j), key = `${a.k}:${i}:${j}`, st = this.state(key), p = this.plots()[key];
          if(st === 'growing') bars.push([x + 8, y + 2, 1 - (p.end - now) / (p.ms || itemOf(p.seed).grow * 1000)]);
          if(st === 'ready'){ const crop = itemOf(this.cropOf(p) + (itemOf(p.seed)?.golden ? 'Prime' : '')); add(x + 8, y + 12, 1 + Math.sin(now / 250 + i + j), this.pic(crop.icon)); }
        }
        continue;
      }
      const first = a === this.areas.find(r => r.pen);
      if(!owned){ labels.push([...mid, first ? 'Animal pens' : a.pen === 'slime' ? 'Slime pen' : RANCH.animal(a.pen).name]); if(first) labels.push([mid[0], mid[1] + 12, money(CFG.ranch.unlock.cost) + ' gold']); continue; }
      if(a.pen === 'slime'){
        const gel = itemOf('slimeGel');
        for(let k = 0, n = Math.min(SLIMEPEN.stock(), 6); k < n; k++) add(ix + iw - 8 - k * 5, iy + ih - 3, 0, this.pic(gel.icon));
        for(const m of this.herd('slime')) add(ix + m.x, iy + m.y, 0, this.pic(SLIMES.look(m.type, 'ground')), {scale: 1 + Math.sin(now / 200 + m.x) * 0.03});
        if(!SLIMEPEN.pen().length){ labels.push([...mid, 'Slime pen']); labels.push([mid[0], mid[1] + 12, '(catch some in the Dungeon)']); }
        continue;
      }
      const A = RANCH.animal(a.pen), Pn = RANCH.pen(A.id), img = this.pic(CREATURE_PICS[A.id]);
      let k = 0; for(const id of [A.golden, A.product, 'manure']) for(let n = Math.min(Pn.goods[id] || 0, 3); n > 0 && k < 6; n--, k++) add(ix + iw - 8 - k * 5, iy + ih - 3, 0, this.pic(itemOf(id).icon));
      for(const m of this.herd(A.id)) add(ix + m.x, iy + m.y, 0, img, {flip: m.dir !== this.FACE[A.id], animal: {id: A.id, m}});
      if(Pn.n){ happy.push([ix + iw - 14, iy + 3, Pn.happy, RANCH.canPet(Pn) ? A.id : null]); }
      else { add(...mid, 0, img, {alpha: 0.35}); labels.push([mid[0], mid[1] + 10, `Buy ${A.name.toLowerCase()}`]); }
    }
    for(const d of this.drops){                              // crops: flying out in an arc, a little bounce, then lying there
      if(d.t < 0) continue;
      let x = d.x, y = d.y, z = 0;
      if(d.t < fly){ const k = d.t / fly; x = d.sx + (d.x - d.sx) * k; y = d.sy + (d.y - d.sy) * k; z = Math.sin(k * Math.PI) * 14; }
      else if(d.t < fly + bounce){ z = Math.sin((d.t - fly) / bounce * Math.PI) * 3; }
      add(x, y, z, this.pic(itemOf(d.item).icon));
    }
    this.hits = []; const wants = {};
    VIEW3D.sprites(g, list, {fog: 1e5, each: (o, box) => {
      if(!o.animal) return;
      this.hits.push({...o.animal, ...box, d: o.p.d});
      if(!wants[o.animal.id]) wants[o.animal.id] = box;      // (one of each pen, for the "pet me" heart)
    }});
    // Over the picture: growing plots' bars, happiness, "pet me", hearts, dust, and words.
    if(FOREST.pics.bar?.complete && FOREST.pics.barFull?.complete) for(const [x, y, done] of bars){
      const p = this.proj(x, y); if(!p || p.k < 0.5) continue;
      const segs = Math.round(Math.max(0, Math.min(1, done)) * P.segments), bx = Math.round(p.x - P.width / 2), by = Math.round(p.y - P.height);
      g.drawImage(FOREST.pics.bar, bx, by, P.width, P.height);
      const bw = segs ? P.first + P.pitch * segs : 0;
      if(bw) g.drawImage(FOREST.pics.barFull, 0, 0, bw, FOREST.pics.barFull.naturalHeight, bx, by, bw, P.height);
    }
    for(const [x, y, h, petId] of happy){
      const p = this.proj(x, y); if(!p || p.k < 0.5) continue;
      const bx = Math.round(p.x - 11), by = Math.round(p.y);
      this.heart(g, bx - 7, by); g.fillStyle = '#000'; g.fillRect(bx - 1, by, 24, 4);
      g.fillStyle = h >= 70 ? '#5fd36a' : h >= 35 ? '#f2c43a' : '#ff5a4a'; g.fillRect(bx, by + 1, Math.round(22 * h / 100), 2);
      const b = petId && wants[petId]; if(b) this.heart(g, Math.round((b.x0 + b.x1) / 2 - 2), Math.round(b.y0 - 6 + Math.sin(now / 300)));
    }
    for(const h of this.hearts || []){                       // petted: hearts floating up
      const p = this.proj(h.x, h.y, h.h + Math.max(0, h.t) * 14); if(!p) continue;
      g.globalAlpha = Math.max(0, Math.min(1, 1 - h.t / 1.2)); this.heart(g, Math.round(p.x - 2), Math.round(p.y)); g.globalAlpha = 1;
    }
    for(const q of this.puffs || []){                        // a cleared plot: a little puff of dust
      g.globalAlpha = 1 - q.t / 0.4; g.fillStyle = '#d6ac7a';
      for(let k = 0; k < 6; k++){ const a = k / 6 * Math.PI * 2, d = 3 + q.t * 20, p = this.proj(q.x + Math.cos(a) * d, q.y + Math.sin(a) * d * 0.6); if(p) g.fillRect(Math.round(p.x), Math.round(p.y), 2, 2); }
      g.globalAlpha = 1;
    }
    for(const [x, y, text] of labels){
      const p = this.proj(x, y); if(!p || p.k < 0.6 || p.x < -40 || p.x > W + 40) continue;   // (not from far away: they'd overlap)
      const t = this.textPic(text); g.drawImage(t, Math.round(p.x - t.width / 2), Math.round(p.y - t.height / 2));
    }
    // The world's time of day and weather (see VIEW3D, WORLD); then the season and what's in view.
    VIEW3D.light(g, W, H); VIEW3D.weather(g, W, H, WORLD.time()); VIEW3D.veil(g, W, H);
    this.drawSeason(g);
    this.drawTitle(g);
  },
  // What the camera is on, under the season: the field or pen's name (and how to use it).
  drawTitle(g){
    const a = this.areas[this.sel], A = a?.pen && a.pen !== 'slime' ? RANCH.animal(a.pen) : null;
    const text = !a ? 'Tap a field or pen' : !a.pen ? `Field ${a.k + 1}` + (this.areaOpen(a.k) ? '' : `: Farming Lv ${CFG.farm.areas[a.k].level}`)
      : !RANCH.owned() ? 'Animal pens' : a.pen === 'slime' ? `Slime pen ${SLIMEPEN.pen().length} of ${CFG.slimePen.max}` : `${A.name} ${RANCH.pen(A.id).n} of ${A.max}`;   // ("of": the big font has no "/")
    const t = this.textPic(text, !!a), x = Math.round((this.W - t.width) / 2), y = 62;   // (one selected: in the biggest font)
    g.fillStyle = '#0008'; g.fillRect(x - 4, y - 2, t.width + 7, t.height + 3); g.drawImage(t, x, y);
  },
  // Words as a sharp pixel picture (kept): the game's pixel fonts (their own colours and outline), each at its
  // own size (SmallFont 9 px; big: BiggerNumbers 11 px, the biggest; a letter it lacks in SmallFont), with any
  // half-covered pixel made fully on or off, so nothing is blurred.
  TEXT: {small: {font: '9px SmallFont', base: 10, has: ' !+-./0123456789:?'}, big: {font: '11px BiggerNumbers', base: 12, has: ' !+,-.0123456789?'}},
  textPic(text, big = false){
    const cache = this.texts ||= new Map(), key = (big ? 'B' : 's') + text; let c = cache.get(key); if(c) return c;
    const T = this.TEXT, fits = (f, ch) => /[A-Za-z]/.test(ch) || f.has.includes(ch);
    const runs = []; for(const ch of text){ const f = big && fits(T.big, ch) ? T.big : T.small; if(runs.at(-1)?.f === f) runs.at(-1).s += ch; else runs.push({f, s: ch}); }
    const m = document.createElement('canvas').getContext('2d'); let w = 0;
    for(const r of runs){ m.font = r.f.font + ', monospace'; r.x = w; w += Math.ceil(m.measureText(r.s).width); }
    const base = big ? T.big.base : T.small.base, h = base + 3;
    const one = Object.assign(document.createElement('canvas'), {width: Math.max(1, w), height: h}), o = one.getContext('2d');
    o.textBaseline = 'alphabetic'; o.fillStyle = '#fff';
    for(const r of runs){ o.font = r.f.font + ', monospace'; o.fillText(r.s, r.x, base); }
    const id = o.getImageData(0, 0, one.width, h), d = id.data;
    for(let i = 3; i < d.length; i += 4) if(d[i] < 255){ const a = d[i] / 255; d[i] = a >= 0.45 ? 255 : 0; if(a) for(let k = 1; k <= 3; k++) d[i - k] = Math.min(255, Math.round(d[i - k] / a)); }
    o.putImageData(id, 0, 0); c = one;
    if(runs.every(r => document.fonts.check(r.f.font))) cache.set(key, c);   // (kept once the fonts have loaded)
    return c;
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
    const label = this.textPic(s.name + ':'), tw = label.width, y0 = 46;
    const w = tw + 2 + list.reduce((n, c) => n + (c.iconW || 11) + 1, 0), x0 = Math.round((this.W - w) / 2), hi = Math.max(12, ...list.map(c => c.iconH || 12));
    g.fillStyle = '#0008'; g.fillRect(x0 - 3, y0 - Math.ceil(hi / 2) - 2, w + 6, hi + 4);
    g.drawImage(label, x0, Math.round(y0 - label.height / 2));
    let x = x0 + tw + 3; for(const c of list){ this.icon(c, g, x, Math.round(y0 - (c.iconH || 12) / 2)); x += (c.iconW || 11) + 1; }   // (each picture at its own size)
  },

  // ----- The pens (see RANCH) -----
  FACE: {chicken: -1, cow: 1, sheep: 1},                     // (which way each animal's picture looks)
  penBox(a){ const F = CFG.farm; return {ix: a.tx * 16, iy: a.ty * 16, iw: (F.cols * 2 - 1) * 16, ih: (F.rows * 2 - 1) * 16}; },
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
  // A tap in the pen in view: buy the pens; pet the animal tapped (m, when it wants it); otherwise the pen's window.
  tapPen(a, m){
    const {ix, iy} = this.penBox(a), anchor = this.anchorFor({x: ix + 32, y: iy + 8});
    if(!RANCH.owned()) return this.unlockPop(anchor);
    if(a.pen === 'slime'){ this.penAnchor = {id: 'slime', anchor}; return this.openPen('slime'); }
    const id = a.pen, [, h] = CREATURE_SIZE[id];
    if(m && RANCH.pet(id)){
      (this.hearts ||= []).push({x: ix + m.x, y: iy + m.y, h: h + 2, t: 0}, {x: ix + m.x - 4, y: iy + m.y, h: h, t: -0.2}, {x: ix + m.x + 4, y: iy + m.y, h: h + 1, t: -0.35});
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
    this.mapT = 0;                                           // (what they eat shows in the trough)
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
  // The fences: flat panels standing on the ground around an area's inside (ix, iy, iw × ih), FENCE.out from it,
  // FENCE.h high. They stay where they are (they don't turn to the camera) and show from both sides. The picture
  // is the fence's straight piece (16 × 15, a post in the middle) repeated along, a post at each corner. Each
  // panel goes in the list of things standing up (side panels in short pieces), so animals sort in front or behind.
  FENCE: {out: 8, h: 15, piece: 8},
  fences(list, ix, iy, iw, ih, dark){
    const {out, piece} = this.FENCE, x0 = ix - out, x1 = ix + iw + out, y0 = iy - out, y1 = iy + ih + out;
    const across = this.fenceStrip(x1 - x0, dark), along = this.fenceStrip(y1 - y0, dark); if(!across || !along) return;
    // (seen isometrically every side goes off at a slant: each drawn in short pieces, a column of the picture at a time)
    for(const y of [y0, y1]) for(let x = x0; x < x1; x += piece){
      const p = this.proj(x + piece / 2, y); if(p) list.push({p, draw: g => this.panel(g, (u, h) => this.proj(x + u, y, h), Math.min(piece, x1 - x), x - x0, across)});
    }
    for(const x of [x0, x1]) for(let y = y0; y < y1; y += piece){
      const p = this.proj(x, y + piece / 2); if(p) list.push({p, draw: g => this.panel(g, (u, h) => this.proj(x, y + u, h), Math.min(piece, y1 - y), y - y0, along)});
    }
  },
  // A piece of fence n long (at(u, h): where the spot u along it, h up, is on screen), from u0 along its picture.
  panel(g, at, n, u0, strip){
    const H = this.FENCE.h;
    for(let u = 0; u < n; u++){
      const bot = at(u + 0.5, 0), top = at(u + 0.5, H), a = at(u, 0), b = at(u + 1, 0); if(!bot || !top || !a || !b) continue;
      const xl = Math.round(Math.min(a.x, b.x)), w = Math.max(1, Math.round(Math.max(a.x, b.x)) - xl), yt = Math.round(top.y), yb = Math.max(yt + 1, Math.round(bot.y));
      if(xl < -4 || xl > this.W + 4) continue;
      g.drawImage(strip, u0 + u, 0, 1, H, xl, yt, w, yb - yt);
    }
  },
  // The fence's picture made L long (kept): the straight piece over and over, starting and ending in the middle
  // of a post (lengths are whole pieces); dark: dimmed (still locked).
  fenceStrip(L, dark){
    const cache = this.strips ||= new Map(), key = L + (dark ? 'd' : '');
    let c = cache.get(key); if(c) return c;
    const img = this.pics.fence; if(!img.complete || !img.naturalWidth) return null;
    c = Object.assign(document.createElement('canvas'), {width: L, height: this.FENCE.h});
    const g = c.getContext('2d');
    for(let u = 0; u < L; u++) g.drawImage(img, 13 + (u + 8) % 16, 0, 1, 15, u, 0, 1, 15);
    if(dark){ g.globalCompositeOperation = 'source-atop'; g.fillStyle = '#000a'; g.fillRect(0, 0, L, 15); }
    cache.set(key, c); return c;
  },
  // Under the fences, on the ground picture: a soft dark line where the panels stand.
  fenceShadow(g, ix, iy, iw, ih){
    const o = this.FENCE.out, x0 = ix - o, y0 = iy - o, w = iw + o * 2, h = ih + o * 2;
    g.fillStyle = '#0003'; g.fillRect(x0 - 1, y0, w + 2, 2); g.fillRect(x0 - 1, y0 + h - 1, w + 2, 2); g.fillRect(x0 - 1, y0, 2, h); g.fillRect(x0 + w - 1, y0, 2, h);
  },
};
for(const [name, src] of Object.entries({plot: CFG.farm.plot, fence: CFG.farm.fence, ground: CFG.farm.ground})){
  const img = new Image(); img.src = src; FARMING.pics[name] = img;
}
// Showing the Farm screen fits it to the play area and shows the whole farm. A tap goes to the farm; a swipe
// sideways moves the camera to the next or previous field or pen; the buttons do the same.
const showFarm = FARM.show.bind(FARM);
FARM.show = () => { showFarm(); FARMING.resize(); if(FARMING.areas){ FARMING.sel = -1; FARMING.camS = null; } };
FARMING.canvas.addEventListener('pointerdown', e => { e.preventDefault(); FARMING.down = {x: e.clientX, y: e.clientY}; });
FARMING.canvas.addEventListener('pointerup', e => {
  const d = FARMING.down; FARMING.down = null; if(!d) return;
  const dx = e.clientX - d.x, dy = e.clientY - d.y;
  if(Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy)) return FARMING.next(dx < 0 ? 1 : -1);   // (a swipe left: the next one)
  FARMING.tap(d.x, d.y);
});
$('farmPrev').addEventListener('click', () => FARMING.next(-1));
$('farmNext').addEventListener('click', () => FARMING.next(1));
$('farmAll').addEventListener('click', () => FARMING.select(-1));
new ResizeObserver(onNextFrame(() => { if(FARM.open()) FARMING.resize(); })).observe($('farm'));

// ===== THE FARM IN THE LIST OF AREAS (see AREAS) =====
AREAS.add({id: 'farm', station: 'farm', show: () => FARM.show(), step: dt => FARMING.step(dt)});
