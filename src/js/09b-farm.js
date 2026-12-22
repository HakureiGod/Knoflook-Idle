import {CFG, SPRITES} from './00-settings.js';
import {$, GOLD, ROSTER, S, esc, faceOf, fmt, gain, money, onNextFrame, randomInt, save} from './01-basics.js';
import {AREAS} from './01c-areas.js';
import {WORLD} from './01d-world.js';
import {M, buzz} from './02-mine.js';
import {drawCounters} from './04-movement.js';
import {SLIMES} from './05-mine-helpers.js';
import {renderInventory, shopNeeds, shopReady} from './06-upgrades-inventory-shop.js';
import {UI} from './07a-ui-kit.js';
import {FOREST, groundTile} from './08-forest.js';
import {FWORLD} from './08d-forest-world.js';
import {FARM} from './09-pond-tools-equipment.js';
import {CROPART} from './09a-farm-crops.js';
import {STALL} from './09b2-farm-stall.js';
import {GROW} from './09b3-farm-grow.js';
import {FARMBOOK, FARMORDERS} from './09b4-farm-book.js';
import {DECOR} from './09b5-farm-decor.js';
import {HERD} from './09b6-farm-animals.js';
import {DOG} from './09b7-farm-dog.js';
import {CROSS} from './09b8-farm-hybrids.js';
import {GIANT} from './09b9-farm-giants.js';
import {FARMWX} from './09c-farm-weather.js';
import {WOLF} from './09c2-farm-wolves.js';
import {FARMYARD} from './09c3-farm-yard.js';
import {FARMFEST} from './09c4-farm-fair.js';
import {clock, iconSize, itemOf, pixelIcon, popUp} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {workerPicture} from './12-gacha.js';
import {WORKERINFO} from './12-workers.js';
import {JOBCREW} from './12a3-job-workers.js';
import {CREATURE_PICS, CREATURE_SIZE, RANCH, itemPic} from './12e-finds-places.js';
import {CREWWIN} from './12g-crew-window.js';
import {BONUS} from './12h-bonus.js';
import {VIEW3D} from './12r0-view3d.js';
import {SLIMEPEN} from './12t-slime-pen.js';
import {SKILLS} from './13-skills-offline.js';
// ===== FARMING (the Farm screen, see CFG.farm) =====
// A 3D view like the Hunting grounds (VIEW3D): forest-like ground (thick grass, paths of short grass, flowers and
// pebbles) with fenced fields of plots on farm dirt (each opens at a Farming level), two by two, and the pens below
// them. The ground, plots and troughs are one flat picture (the map) the view lays on the ground; crops, animals
// and goods stand up on it, and the fences are flat panels standing on the ground (seen from either side; the near
// ones low, so they hide nothing). The camera snaps from one field or pen to the next (Prev / Next, or a tap on
// another one), looking down at it at a slight angle; All shows the whole farm. Taps act on the one in view.
// The tools (the bar at the bottom): pick one and slide a finger over the plots of the field in view, or tap one.
//   Hand     harvests ripe crops; a tap on an empty plot lists your seeds, on a growing one shows how it's doing
//   Seed     plants the seed in hand (S.farm.pick; tapped again: the seed stall, see STALL)
//   Water, Manure   look after growing plots
// Replant sows empty plots again with what grew there last (S.farm.last); the last button is the seed stall.
// Ripe plots harvested in one swipe build a combo: each one after the first has a better chance of Prime crops.
// A plot grows for the seed's time (its plants get bigger: see CROPART), then its crop is ripe. A harvest pops out,
// bounces and is picked up with a "+1", and the plot is ready for the next seed.
// Saved: S.farm.plots['area:col:row'] = {seed, crop, end (when it's ready), ms, water, manure, soil, rot (another crop
// than last time)}. More fields, better soil, sprinklers, wider tools: see GROW; orders, the log: FARMBOOK; DECOR.
// Seasons (the game's clock, WORLD.season): crops in season grow faster and come out Prime more often; in winter
// only hardy ones grow at normal speed. A harvest may give Prime crops. Golden seeds (from raids) grow a crop in
// season, all Prime; Heirloom seeds (some days at the stall) a big harvest of one.
// Below the plots: the animal pens (see RANCH), bought once, with the animals walking about in them. Tap an animal
// to pet it (now and then), anywhere else in a pen for its window (feed, collect, buy). The last pen is the slime
// pen (SLIMEPEN): slimes caught in the Dungeon live there and make gel.
export const FARMING = {
  canvas: $('farmCanvas'),
  pics: {},
  drops: [],           // crops in the air or on the ground: {item, sx, sy, x, y, t}
  w: 0, h: 0,          // (the farm's size on the ground; W and H: the view's, in art pixels)

  plots(){ return (S.farm ||= {plots: {}}).plots; },
  areaOpen: k => GROW.open(k),

  // ----- The layout (fixed, in ground pixels): the fields two by two, then the pens two by two (FARMING.perRow) -----
  layout(){
    if(this.areas) return;
    const F = CFG.farm, T = 16, iw = (F.cols * 2 - 1) * T, ih = (F.rows * 2 - 1) * T, ow = iw + 24, oh = ih + 30, gap = T;   // (an area's inside; with its fence)
    const chunk = list => list.reduce((r, a, k) => (k % this.perRow ? r[r.length - 1].push(a) : r.push([a]), r), []);
    const rows = [...chunk(F.areas.slice(0, GROW.shown()).map((a, k) => ({k}))), ...chunk(['chicken', 'cow', 'sheep', 'slime', 'pig', 'yard'].map(pen => ({pen})))];
    const cols = Math.max(...rows.map(r => r.length)), margin = 4 * T, step = Math.ceil((oh + gap) / T) * T;
    this.w = Math.ceil((cols * ow + (cols - 1) * gap + 2 * margin) / T) * T;
    this.h = Math.ceil((2 * margin + rows.length * step) / T) * T;
    this.areas = rows.flatMap((row, line) => row.map((a, col) => {
      const left = Math.round((this.w - cols * ow - (cols - 1) * gap) / 2) + col * (ow + gap) + 12;
      return {...a, tx: Math.round(left / T), ty: Math.round((margin + line * step + 15) / T)};
    }));
  },
  // A field was bought: laid out again, with the pens (and the decorations beside them) further down.
  relayout(){
    const pens = () => this.areas.find(a => a.pen).ty - 2, was = this.areas && pens();
    this.areas = this.ground = this.map = this.mapG = null; this.layout();
    if(was != null) DECOR.moved(was, pens() - was);
    JOBCREW.walks.clear(); this.camS = null; if(FARM.open()) this.resize();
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
  hitPlot(x, y, pad = 2){
    for(const a of this.areas) if(!a.pen) for(let i = 0; i < CFG.farm.cols; i++) for(let j = 0; j < CFG.farm.rows; j++){
      const p = this.plotAt(a, i, j);
      if(x >= p.x - pad && x < p.x + 16 + pad && y >= p.y - pad && y < p.y + 16 + pad) return {a, i, j, key: `${a.k}:${i}:${j}`, ...p};
    }
    return null;
  },
  at: null,                                                  // (the moment being caught up on after time away: see JOBCREW.catchUp)
  now(){ return this.at ?? Date.now(); },
  state(key){
    const p = this.plots()[key];
    if(!p && GIANT.at(key.split(':')[0])) return 'giant';
    return !p ? 'empty' : this.now() >= p.end ? 'ready' : 'growing';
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
    const Z = this.free, cx = (x0 + x1) / 2 + (Z?.x || 0), cy = (y0 + y1) / 2 + (Z?.y || 0), hw = (x1 - x0) / 2, hh = (y1 - y0) / 2;
    const across = 2 * (hw * c + hh * s), deep = 2 * (hw * s + hh * c);   // (the box turned: how wide on screen, how deep on the ground)
    const D = 1 / (Z?.z || 1) * Math.max(across * f / (W - 12), (deep * Math.sin(pitch) + this.FENCE.h) * f / (H - 44));
    const on = !a && this.low() ? (this.W < 150 ? 17 : 11) * D / (f * Math.sin(pitch)) : 0;     // (a short screen: the whole farm a little lower, clear of Prev and Next)
    return {x: cx + s * (on - D * Math.cos(pitch)), y: cy - c * (on - D * Math.cos(pitch)), eye: D * Math.sin(pitch), pitch, f};
  },
  select(i, now){
    const n = this.areas.length; this.sel = i < -1 ? n - 1 : i >= n ? -1 : i;
    SLOTPOP.close(); this.toast = null; this.free = null; this.drawBar();
    if(now){ this.camS = this.aim(this.sel); this.moveCam(0); }
  },
  next(d){ this.select(this.sel + d); },
  moveCam(dt){
    const t = this.aim(this.sel), c = this.camS ||= {...t}, k = Math.min(1, dt * 6);
    for(const key of ['x', 'y', 'eye', 'pitch', 'f']) c[key] += (t[key] - c[key]) * k;
    this.cam = {x: c.x, y: c.y}; this.camEye = c.eye; this.camPitch = c.pitch; this.camF = c.f; this.camYaw = this.ISO.yaw;
  },
  // Looking around freely: two fingers pinch and drag, the mouse wheel zooms and the right button drags. free: how
  // far it's moved from where the camera would be (x, y on the ground) and zoomed (z). Another field, or All, goes back.
  zoomTo(z){ const base = (this.free = {...this.free || {x: 0, y: 0}, z: 1}, this.scaleOf(this.aim(this.sel))), all = (() => { const f = this.free; this.free = null; const k = this.scaleOf(this.aim(-1)); this.free = f; return k; })();
    this.free.z = Math.max(all * 0.8, Math.min(4, base * z)) / base; },
  scaleOf: c => c.f * Math.sin(c.pitch) / c.eye,
  // Keep a spot of the ground (at) under a spot on the screen.
  hold(at, sx, sy){
    this.free ||= {x: 0, y: 0, z: 1}; this.camS = this.aim(this.sel); this.moveCam(0);
    const now = VIEW3D.unproject(this, sx, sy); if(!at || !now) return;
    const b = this.areas[this.sel] ? this.penBox(this.areas[this.sel]) : {ix: 0, iy: 0, iw: this.w, ih: this.h}, mx = b.ix + b.iw / 2, my = b.iy + b.ih / 2;
    this.free.x = Math.max(-mx, Math.min(this.w - mx, this.free.x + at.x - now.x)); this.free.y = Math.max(-my, Math.min(this.h - my, this.free.y + at.y - now.y));
    this.camS = this.aim(this.sel); this.moveCam(0);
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
    const [sx, sy] = this.onScreen(clientX, clientY), at = VIEW3D.unproject(this, sx, sy), B = this.seasonBox;
    if(B && (!this.low() || this.sel < 0) && sx >= B[0] && sx <= B[0] + B[2] && sy >= B[1] && sy <= B[1] + B[3]) return this.openSeason();
    if(DECOR.hand) return void DECOR.use(at);
    const field = this.areas[this.sel], open = field && !field.pen && this.areaOpen(field.k), G = open && GIANT.at(field.k) && this.giantBox;
    if(G && (this.areaAt(at) === this.sel || (sx >= G.x0 && sx <= G.x1 && sy >= G.y0 && sy <= G.y1))) return void GIANT.chop(field.k);
    const plot = open && at && this.hitPlot(at.x, at.y), crop = open && !(plot && plot.a === field) && (this.cropHits || []).find(h => h.a === field && sx >= h.x0 && sx <= h.x1 && sy >= h.y0 && sy <= h.y1);
    if(crop) return this.tapPlot(crop);                      // (the top of a tall crop: its own plot, not what's behind it)
    const animal = this.animalAt(sx, sy);
    if(animal?.id === 'wolf') return WOLF.tap();
    if(animal?.id === 'dog') return DOG.tap();
    const idx = animal ? this.areas.findIndex(a => a.pen === animal.id) : this.areaAt(at);
    if(idx < 0) return;
    if(idx !== this.sel) return this.select(idx);
    const a = this.areas[idx];
    if(a.pen) return this.tapPen(a, animal?.m);
    if(GROW.forSale(a.k)) return FARMBOOK.open('fields');
    const hit = this.hitPlot(at.x, at.y);
    if(!hit || !this.areaOpen(hit.a.k)) return;
    this.tapPlot(hit);
  },
  // The animal (or the dog) at a spot on the screen: the nearest to the camera. (The dog: only from close by.)
  animalsAt(sx, sy){ return (this.hits || []).filter(h => sx >= h.x0 - 2 && sx <= h.x1 + 2 && sy >= h.y0 - 2 && sy <= h.y1 + 2 && (h.id !== 'dog' || this.sel >= 0)).sort((a, b) => a.d - b.d); },
  animalAt(sx, sy){ return this.animalsAt(sx, sy)[0]; },
  // A tap on a plot of the field in view: a ripe one is harvested whatever's in hand; otherwise the tool, or (when
  // that has nothing to do here) the plot's little window.
  tapPlot(hit){
    const st = this.state(hit.key);
    if(st === 'giant') return void GIANT.chop(hit.a.k);
    if(st === 'ready'){ let n = 0; for(const h of GROW.reach('hand', hit)) if(this.state(h.key) === 'ready') this.harvest(h, false, n++); return; }
    if(this.useTool(hit)) return;
    if(st === 'empty') return this.seedList(hit.key, this.anchorFor(hit));
    this.digging = null; this.plotAnchor = this.anchorFor(hit); this.growingPop(hit.key);
  },
  onScreen(clientX, clientY){
    const box = this.canvas.getBoundingClientRect();
    return [(clientX - box.left) / box.width * this.W, (clientY - box.top) / box.height * this.H];
  },

  // ----- The tools -----
  tool: 'hand',
  HINTS: {hand: 'Swipe to harvest', seed: 'Swipe to plant', water: 'Swipe to water', manure: 'Swipe to add manure'},
  setTool(t){ this.tool = t; this.toast = null; if(this.low()) this.say(this.HINTS[t]); this.drawBar(); },   // (a short screen: the hint shows only a moment)
  // Use the tool in hand on a plot, and on those beside it with a wider one (stroke: the swipe it's part of). True if
  // it did something.
  useTool(hit, stroke){
    if(this.state(hit.key) === 'giant') return this.tool === 'hand' && GIANT.chop(hit.a.k);
    let did = false; for(const h of GROW.reach(this.tool, hit)) did = this.useOn(h, stroke) || did; return did;
  },
  useOn(hit, stroke){
    const st = this.state(hit.key), p = this.plots()[hit.key];
    if(this.tool === 'hand'){
      if(st !== 'ready') return false;
      this.harvest(hit, false, stroke ? stroke.combo++ : 0); return true;
    }
    if(this.tool === 'seed'){
      const id = STALL.data().pick;
      if(st !== 'empty' || !id) return false;
      if(this.plantAt(hit.key, id)){ buzz(10); return true; }
      if(stroke) this.say(`No ${itemOf(id).name.toLowerCase()} left`);
      return false;
    }
    if(st !== 'growing') return false;
    if(this.tool === 'water'){
      if(p.water) return false;
      this.water(hit.key); this.splash(hit, '#7cc8ff'); buzz(10); return true;
    }
    if(p.manure) return false;
    if(!(S.inv.manure > 0)){ if(stroke) this.say('No manure. It comes from the pens'); return false; }
    buzz(10); return this.manure(hit);
  },
  manure(hit){
    const p = this.plots()[hit.key]; if(!p || p.manure || !(S.inv.manure > 0)) return false;
    S.inv.manure--; p.manure = 1; this.mapT = 0; this.splash(hit, '#6a4826'); this.changed();
    return true;
  },
  // A finger sliding over the field in view: the tool on each plot it passes, once a swipe.
  stroke(d, clientX, clientY){
    if(DECOR.hand){
      const [sx, sy] = this.onScreen(clientX, clientY), at = VIEW3D.unproject(this, sx, sy), key = at && `${Math.floor(at.x / 16)}:${Math.floor(at.y / 16)}`;
      if(key && !d.seen.has(key)){ d.seen.add(key); DECOR.use(at, true); }
      return;
    }
    const a = this.areas?.[this.sel]; if(!a || !this.cam || (a.pen ? !RANCH.owned() || a.pen === 'slime' || a.pen === 'yard' : !this.areaOpen(a.k))) return;
    const dx = clientX - d.lastX, dy = clientY - d.lastY, steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 6));   // (a fast swipe skips no plot)
    if(a.pen){                                               // over the animals: pets each of them
      for(let k = 1; k <= steps; k++){
        for(const {id, m} of this.animalsAt(...this.onScreen(d.lastX + dx * k / steps, d.lastY + dy * k / steps))){
          if(id !== a.pen || d.seen.has(m.who)) continue;
          d.seen.add(m.who); if(HERD.pet(m.who)) this.loved(a.pen, m.who);
        }
      }
      d.lastX = clientX; d.lastY = clientY; return;
    }
    for(let k = 1; k <= steps; k++){
      const [sx, sy] = this.onScreen(d.lastX + dx * k / steps, d.lastY + dy * k / steps), at = VIEW3D.unproject(this, sx, sy), hit = at && this.hitPlot(at.x, at.y, 6);
      if(!hit || hit.a !== a || d.seen.has(hit.key)) continue;
      d.seen.add(hit.key); this.useTool(hit, d);
    }
    d.lastX = clientX; d.lastY = clientY;
  },
  // Something changed: shown and saved at once, or in the middle of a swipe when it ends.
  changed(){
    if(this.at != null) return;                              // (catching up on time away: once, at the end)
    if(this.down) return void (this.waiting = true);
    this.waiting = false; drawCounters(); renderInventory(); this.drawBar(); save();
  },
  say(text, secs = 2){ this.toast = {text, t: 2 - secs}; },
  // What the Farm Workers did while you were away (once).
  report(){ const D = STALL.data(); if(D.report) this.say(`Away: ${fmt(D.report)} harvested`, 5); delete D.report; },
  collectAll(){ const n = RANCH.collectAll(); this.mapT = 0; this.drawBar(); this.say(n ? `Collected ${fmt(n)}` : 'Nothing waiting'); },
  splash(hit, col){ if(FARM.open()) (this.puffs ||= []).push({x: hit.x + 8, y: hit.y + 8, t: 0, col}); },
  // Replant: every empty plot in view (from afar, or at a pen: every field) with what grew there last, or the seed in hand.
  replant(){
    const field = this.areas[this.sel], F = CFG.farm, D = STALL.data(); let n = 0, empty = 0, short = false;
    for(const a of this.areas) if(!a.pen && this.areaOpen(a.k) && (!field || field.pen || field === a)) for(let j = 0; j < F.rows; j++) for(let i = 0; i < F.cols; i++){
      const key = `${a.k}:${i}:${j}`; if(this.state(key) !== 'empty') continue;
      empty++;
      const id = D.last?.[key] || D.pick; if(!id) continue;
      if(this.plantAt(key, id, true)) n++; else short = true;
    }
    if(n){ buzz(20); this.changed(); }
    this.say(n ? `Planted ${n}` + (short ? ', then out of seeds' : '') : !empty ? 'No empty plots' : short ? 'No seeds left' : 'Pick a seed first');
    if(!n && empty) STALL.open();
  },
  // The tool bar: what's in hand is lit; the seed button shows what it grows and how many you have
  // (nothing: bought as you plant).
  // With no field in view the tools make way for Collect (every pen at once).
  drawBar(){
    const field = this.areas?.[this.sel] && !this.areas[this.sel].pen, ready = RANCH.readyAll();
    for(const b of document.querySelectorAll('[data-farmtool]')) b.hidden = !field;
    for(const id of ['farmReplant', 'farmStall', 'farmPrev', 'farmNext', 'farmCrew', 'farmBook']) $(id).hidden = !!DECOR.hand;   // (placing decorations: only Done)
    $('farmAll').textContent = DECOR.hand ? 'Done' : 'All'; FARMBOOK.update(); FARMWX.button();
    $('farmCollect').hidden = field || !!DECOR.hand || !RANCH.owned(); $('farmCollectCount').textContent = ready ? fmt(ready) : '';
    const crew = ROSTER.list('farm'); $('farmCrewCount').textContent = `${crew.length}/${JOBCREW.cap('farm')}`;
    $('farmCrew').classList.toggle('warn', crew.some(w => !JOBCREW.fed(w)));
    const id = STALL.data().pick, seed = id && itemOf(id), shown = seed && (seed.mystery ? seed : itemOf(seed.crop)), n = S.inv[id] || 0;
    for(const b of document.querySelectorAll('[data-farmtool]')) b.classList.toggle('on', b.dataset.farmtool === this.tool);
    const pic = (img, src, it) => { img.src = src; const [w, h] = it?.iconW ? [it.iconW, it.iconH] : [img.naturalWidth || 12, img.naturalHeight || 12], k = Math.min(1, 16 / w, 15 / h); Object.assign(img.style, {width: `calc(${Math.round(w * k)}*var(--sp))`, height: `calc(${Math.round(h * k)}*var(--sp))`}); };
    pic($('farmSeedIcon'), seed ? shown.icon : this.TOOL_PICS.seed, seed ? shown : {iconW: 11, iconH: 12});
    $('farmSeedCount').textContent = !seed || (!n && STALL.has(id)) ? '' : fmt(n);
    $('farmManureCount').textContent = fmt(S.inv.manure || 0);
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
  growMs(seed, cropId = seed.crop, k = null){ return Math.round(seed.grow * 1000 / BONUS.mult('crops') / (seed.mystery ? 1 : k != null && FARMWX.glass(k) ? CFG.farm.season.fast : this.seasonSpeed(cropId))); },   // (k: the field, a greenhouse is always in season)
     // (faster with the collection book's Crops set)
  seasonNote(cropId){ return this.inSeason(cropId) ? '<span class="good">in season</span>' : this.season() === 'winter' ? '<span class="bad">slow in winter</span>' : 'out of season'; },
  seedList(key, anchor){
    const have = [...CFG.seeds, ...CFG.farmGoods.filter(g => g.mystery)].filter(s => S.inv[s.id] > 0);
    SLOTPOP.custom(anchor, 'Plant', `<div class="poplist popin">${have.map(s => `<button class="poprow" data-plant="${key}|${s.id}"><img alt="" src="${s.icon}"${iconSize(s, true)}><span class="rtext"><b>${esc(s.name)} ×${fmt(S.inv[s.id])}</b><small>${s.golden ? `A crop in season, all Prime, in ${clock(this.growMs(s) / 1000)}` : s.mystery ? `A big harvest of a crop in season, in ${clock(this.growMs(s) / 1000)}` : `${esc(itemOf(s.crop).name)} in ${clock(this.growMs(s) / 1000)} · ${this.seasonNote(s.crop)}`}</small></span></button>`).join('')
      || '<div class="stub">No seeds yet.</div>'}${UI.buy('stallopen', 'Seed stall', {wide: true})}</div>`);
  },
  plant(key, id){ STALL.data().pick = id; if(this.plantAt(key, id)) SLOTPOP.close(); },   // (and that seed stays in hand)
  // (also the Farm Workers': see JOBCREW; quiet: the caller shows and saves)
  plantAt(key, id, quiet){
    const seed = itemOf(id);
    if(!seed || this.state(key) !== 'empty' || !STALL.take(id)) return false;
    const plain = CFG.crops.filter(c => !c.mix), now = plain.filter(c => this.inSeason(c.id)), pool = now.length ? now : plain, mixed = CROSS.roll(key, seed), crop = mixed ? mixed.id : seed.mystery ? pool[randomInt(pool.length)].id : seed.crop;
    const soil = GROW.soil(key.split(':')[0]), ms = Math.round(this.growMs(seed, crop, key.split(':')[0]) / (1 + GROW.soilGives(soil).speed / 100)), p = this.plots()[key] = {seed: id, crop, end: this.now() + ms, ms};
    if(soil) p.soil = soil;
    if(FARMWX.glass(key.split(':')[0])) p.glass = 1;
    if(mixed && this.at == null){ p.cross = 1; this.say('Something new is growing!', 4); }
    if(GROW.rotates(key, crop)) p.rot = 1;
    if(GROW.sprinkled(key)){ p.end = this.now() + ms * CFG.farm.waterTime; p.water = 1; }
    if(!seed.mystery) (STALL.data().last ||= {})[key] = id;   // (for Replant)
    this.mapT = 0; if(!quiet) this.changed();
    return true;
  },
  water(key){ const p = this.plots()[key]; if(!p || p.water || this.state(key) !== 'growing') return; const now = this.now(); p.end = now + (p.end - now) * CFG.farm.waterTime; p.water = 1; this.mapT = 0; this.changed(); },
  // A tree (an apple, cherry or orange sapling): after a harvest it stays, and fruits again a bit sooner.
  isTree: p => !!itemOf(p.seed)?.tree,
  // A plot was harvested: empty again, or its tree starts on the next fruit.
  cleared(key){
    const p = this.plots()[key]; this.mapT = 0; if(!this.isTree(p)) return void delete this.plots()[key];
    const soil = GROW.soil(key.split(':')[0]), ms = Math.round(this.growMs(itemOf(p.seed), this.cropOf(p), key.split(':')[0]) * CFG.farm.tree.again / (1 + GROW.soilGives(soil).speed / 100)), wet = GROW.sprinkled(key);
    this.plots()[key] = {seed: p.seed, crop: this.cropOf(p), end: this.now() + ms * (wet ? CFG.farm.waterTime : 1), ms, again: (p.again || 0) + 1, ...(soil && {soil}), ...(FARMWX.glass(key.split(':')[0]) && {glass: 1}), ...(wet && {water: 1})};
  },
  cropOf(p){ return p.crop || itemOf(p.seed)?.crop; },
  // A growing plot's little window: its time left (counting down), and buttons to water it or give it manure.
  growingPop(key){
    const p = this.plots()[key], seed = itemOf(p.seed), crop = itemOf(this.cropOf(p)), F = CFG.farm, man = S.inv.manure || 0, known = CROSS.known(crop), tree = this.isTree(p);
    this.watching = key;                                     // (its time left counts down in the window)
    SLOTPOP.custom(this.plotAnchor, tree ? `${crop.name} tree` : known ? (p.cross ? crop.name : seed.name) : 'Something new', `<div class="poplist popin"><div class="poprow"><img alt="" src="${crop.icon}"${iconSize(crop, true)}${known ? '' : ' class="unfound"'}><span class="rtext"><b>${known ? esc(crop.name) : '???'}${seed.golden ? ' (Prime)' : ''}</b><small id="farmLeft">${clock((p.end - Date.now()) / 1000)} left</small><small>${seed.mystery ? '' : p.glass ? '<span class="good">greenhouse</span>' : this.seasonNote(crop.id)}</small></span></div>
      <div class="phrow"><button class="sell" data-farmcare="${key}|water"${p.water ? ' disabled' : ''}>${p.water ? 'Watered' : 'Water'}</button><button class="sell" data-farmcare="${key}|manure"${p.manure || !man ? ' disabled' : ''}>${p.manure ? 'Manured' : `Manure ×${fmt(man)}`}</button></div>
      <p class="sockinfo"><small>Water: ${Math.round((1 - F.waterTime) * 100)}% less time left. Manure (from the pens): ${Math.round(F.manureYield * 100)}% more crops. Both: more Prime.${p.rot ? ' Crop rotation: one more.' : ''}</small></p><p class="sockinfo"><small>${seed.mystery || !known ? '' : GROW.masteryText(crop.id)}</small></p>
      ${tree ? `<p class="sockinfo"><small>It stays, and fruits again after each harvest.</small></p>${UI.buy('farmcare', this.digging === key ? 'Really? The tree is gone then' : 'Dig up', {value: key + '|dig', wide: true})}` : ''}</div>`);
  },
  care(v){
    const [key, what] = v.split('|'), p = this.plots()[key];
    if(!p || this.state(key) !== 'growing') return;
    if(what === 'dig' && this.isTree(p)){                    // (asks once more first)
      if(this.digging !== key){ this.digging = key; return this.growingPop(key); }
      this.digging = null; delete this.plots()[key]; this.mapT = 0; buzz(25); SLOTPOP.close(); return this.changed();
    }
    if(what === 'water' && !p.water){ this.water(key); buzz(10); }
    if(what === 'manure' && !p.manure && S.inv.manure > 0){ S.inv.manure--; p.manure = 1; this.mapT = 0; buzz(10); }
    this.changed(); this.growingPop(key);
  },
  primeChance(p){
    const P = CFG.farm.prime;
    return P.chance + P.perLevel * Math.min(P.maxLevel, SKILLS.level('farming')) + (p.glass || this.inSeason(this.cropOf(p)) ? P.inSeason : 0) + (p.water ? P.watered : 0) + (p.manure ? P.manured : 0) + GROW.soilGives(p.soil).prime;
  },
  // Harvest: the crops pop out of the plot (picked up when they've landed), Farming xp, and the plot is empty again.
  // (Some may be Prime, more often further on in a combo; manure: more of them.)
  crops(p, combo = 0){
    const seed = itemOf(p.seed), F = CFG.farm, crop = this.cropOf(p);
    let n = seed.yield[0] + randomInt(seed.yield[1] - seed.yield[0] + 1);
    if(p.manure) n += Math.max(1, Math.round(n * F.manureYield));
    n += (p.rot ? F.rotation : 0) + GROW.extra(crop);
    const prime = seed.golden ? 1 : this.primeChance(p) + Math.min(F.combo.max, combo * F.combo.prime), items = [];
    for(let k = 0; k < n; k++) items.push(Math.random() < prime ? crop + 'Prime' : crop);
    return items;
  },
  // A Farm Worker's harvest: the same, but with the Farm shut the crops go straight to you.
  autoHarvest(hit){
    if(FARM.open() && this.at == null) return this.harvest(hit, true);
    const p = this.plots()[hit.key]; if(!p) return;
    const items = this.crops(p); for(const item of items) gain(item, 1);
    FARMFEST.harvested(items, this.cropOf(p));
    SKILLS.add('farming', itemOf(p.seed).xp); GROW.harvested(hit.key, this.cropOf(p));
    this.cleared(hit.key);
    this.changed();
  },
  // (combo: how many plots this swipe harvested before this one)
  harvest(hit, quiet, combo = 0){
    const p = this.plots()[hit.key], seed = itemOf(p.seed), items = this.crops(p, combo), col = itemOf(this.cropOf(p)).colors;
    FARMFEST.harvested(items, this.cropOf(p));
    items.forEach((item, k) => {
      const angle = Math.random() * Math.PI * 2, d = 8 + Math.random() * 10;
      this.drops.push({item, sx: hit.x + 8, sy: hit.y + 6, x: hit.x + 8 + Math.cos(angle) * d, y: hit.y + 12 + Math.sin(angle) * d * 0.6, t: -k * 0.08});
    });
    SKILLS.add('farming', seed.xp); GROW.harvested(hit.key, this.cropOf(p));
    this.cleared(hit.key);
    (this.bits ||= []).push(...Array.from({length: 12}, (_, k) => ({x: hit.x + 8, y: hit.y + 8, t: 0, a: k / 12 * Math.PI * 2 + Math.random() * 0.4, v: 14 + Math.random() * 16, up: 26 + Math.random() * 22, col: k % 3 ? ['#4fae3f', '#8fdc5e'][k % 2] : col[1]})));
    if(combo) (this.words ||= []).push({x: hit.x + 8, y: hit.y + 8, t: 0, text: `Combo ${combo + 1}`});
    if(!quiet) buzz(20 + Math.min(20, combo * 4), 'drop');
    this.changed();
  },

  // Every frame while the Farm is open: crops flying out and being picked up, the camera; then the picture.
  step(dt){
    if(!FARM.open()) return;
    if(!this.ground || !this.img) this.resize();
    else if(this.groundSeason !== WORLD.season().id) this.makeGround();   // (a new season: the ground changes)
    if(!this.ground || !this.img) return;
    this.stepHerds(dt); WOLF.step(dt);
    this.moveCam(dt);
    if((this.barT = (this.barT || 0) - dt) <= 0){ this.barT = 1; this.drawBar(); }   // (what's waiting in the pens)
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
    for(const b of [...this.bits || [], ...this.words || []]) b.t += dt;
    this.bits = (this.bits || []).filter(b => b.t < 0.7); this.words = (this.words || []).filter(w => w.t < 0.9);
    if(this.toast && (this.toast.t += dt) > 2) this.toast = null;
    const left = $('farmLeft'), watched = this.plots()[this.watching];   // (a growing plot's little window: its time left)
    if(left && watched?.end) left.textContent = Date.now() < watched.end ? clock((watched.end - Date.now()) / 1000) + ' left' : 'Ready!';
    this.draw(fly, bounce);
  },

  // The flat picture of the farm the view lays on the ground (made again a few times a second): the ground, the
  // plots (wet soil, manure), the troughs, the fences' shadows, and the dark over what's still locked.
  makeMap(now){
    const m = this.map ||= Object.assign(document.createElement('canvas'), {width: this.w, height: this.h});
    const g = this.mapG ||= m.getContext('2d', {willReadFrequently: true}), F = CFG.farm;
    g.imageSmoothingEnabled = false;
    g.drawImage(this.ground, 0, 0); DECOR.drawFlat(g); if(DECOR.hand) DECOR.drawBlocked(g);
    const owned = RANCH.owned();
    for(const a of this.areas){
      const {ix, iy, iw, ih} = this.penBox(a);
      if(a.pen){
        if(a.pen !== 'slime' && a.pen !== 'yard'){                              // the trough (bottom left), with the food it's eating next
          const A = RANCH.animal(a.pen), P = owned ? RANCH.pen(A.id) : null, food = P?.list.length ? RANCH.nextFood(A, P) : null;
          g.fillStyle = '#000'; g.fillRect(ix + 2, iy + ih - 7, 16, 6); g.fillStyle = '#8a5a2a'; g.fillRect(ix + 3, iy + ih - 6, 14, 4);
          if(food){ const c = itemOf(itemOf(food).prime || food).colors; g.fillStyle = c?.[1] || '#d9b44a'; g.fillRect(ix + 4, iy + ih - 6, 12, 2); }
          else if(P?.list.length){ g.fillStyle = '#ff5a4a'; g.fillRect(ix + 9, iy + ih - 16, 2, 5); g.fillRect(ix + 9, iy + ih - 10, 2, 2); }   // (nothing to eat: a red "!")
        }
        this.fenceShadow(g, ix, iy, iw, ih);
        if(!owned){ g.fillStyle = '#000a'; g.fillRect(ix - 12, iy - 15, iw + 24, ih + 30); }
        continue;
      }
      for(let i = 0; i < F.cols; i++) for(let j = 0; j < F.rows; j++){
        const {x, y} = this.plotAt(a, i, j), key = `${a.k}:${i}:${j}`, st = this.state(key), p = this.plots()[key];
        if(GROW.soil(a.k)){ g.fillStyle = `rgba(50,24,8,${0.13 * GROW.soil(a.k)})`; g.fillRect(x - 8, y - 8, 32, 32); }   // (better soil: darker)
        g.drawImage(this.pics.plot, x, y);
        if(p?.water && st === 'growing'){ g.fillStyle = '#2a140844'; g.fillRect(x + 2, y + 2, 12, 12); }   // (watered: darker soil)
        if(p?.manure && st === 'growing'){ g.fillStyle = '#3e2a14'; for(const [dx, dy] of [[3, 12], [12, 4], [11, 12]]) g.fillRect(x + dx, y + dy, 2, 1); }
      }
      this.fenceShadow(g, ix, iy, iw, ih);
      if(!this.areaOpen(a.k)){ g.fillStyle = '#000a'; g.fillRect(ix - 12, iy - 15, iw + 24, ih + 30); }   // (locked: dimmed)
    }
    this.mapPx = {px: new Uint32Array(g.getImageData(0, 0, this.w, this.h).data.buffer), w: this.w, h: this.h};
  },
  pic(src){ const cache = this.iconPics ||= new Map(); let img = cache.get(src); if(!img){ img = Object.assign(new Image(), {src}); cache.set(src, img); } return img.complete && img.naturalWidth ? img : null; },

  draw(fly, bounce){
    const W = this.W, H = this.H, now = Date.now(), g = this.g, F = CFG.farm, P = CFG.progressBar, owned = RANCH.owned();
    if((this.mapT = (this.mapT || 0) - 1) <= 0){ this.mapT = this.sel < 0 ? 20 : 8; this.makeMap(now); }
    VIEW3D.ground(this, new Uint32Array(this.img.data.buffer), this.outTile, {haze: [96, 150, 80], fog: 1e5, map: this.mapPx});
    g.putImageData(this.img, 0, 0); g.imageSmoothingEnabled = false;
    // Things standing up: ready crops, crops flying out, the animals and slimes, the goods waiting in the pens.
    const list = [], add = (x, y, h, pic, o = {}) => { if(!pic) return; const p = this.proj(x, y, h); if(!p || p.x < -60 || p.x > W + 60 || p.y < -40 || p.y > H + 80) return; list.push({p, pic, ...o}); };
    const bars = [], labels = [], happy = [], twinkles = [], sprays = [], bees = [];
    for(const a of this.areas){
      const {ix, iy, iw, ih} = this.penBox(a), mid = [ix + iw / 2, iy + ih / 2];
      this.fences(list, ix, iy, iw, ih, a.pen ? !owned : !this.areaOpen(a.k));
      if(!a.pen){
        if(!this.areaOpen(a.k)){
          const sale = GROW.forSale(a.k); labels.push([...mid, sale ? 'For sale' : `Farming Lv ${F.areas[a.k].level}`]);
          if(sale) labels.push([...mid, `${money(F.areas[a.k].cost)} gold`, -14]);
          continue;
        }
        for(let s = 0; s < GROW.sprinklers(a.k); s++){       // the sprinklers, between the plots, now and then spraying
          const {x, y} = this.plotAt(a, s, 0), t = now / 1000 % 6 - s; add(x + 24, y + 26, 0, this.pic(this.TOOL_PICS.sprinkler));
          if(t > 0 && t < 1.6) sprays.push([x + 24, y + 26, t]);
        }
        const domes = FARMWX.bad() && !FARMWX.glass(a.k) && FARMWX.covered(a.k) ? FARMWX.dome() : null;   // (covered, while it's needed)
        for(let i = 0; i < F.cols; i++) for(let j = 0; j < F.rows; j++){
          const {x, y} = this.plotAt(a, i, j), key = `${a.k}:${i}:${j}`, st = this.state(key), p = this.plots()[key];
          if(!p) continue;
          const crop = itemOf(this.cropOf(p)), done = st === 'ready' ? 1 : 1 - (p.end - now) / (p.ms || itemOf(p.seed).grow * 1000), stage = Math.max(p.again ? 2 : 0, CROPART.stage(done)), at = this.proj(x + 8, y + 8); if(!at) continue;
          const k = at.k > 0.8 ? Math.max(1, Math.round(at.k)) : at.k;   // (up close in whole pixels; from afar scaled down)
          const pic = CROPART.pic(crop, stage, Math.sin(now / 520 + i * 0.9 + j * 1.7) > 0.35 ? 1 : 0);
          list.push({p: {...at, y: at.y + (CROPART.H - CROPART.BASE) * k, k}, pic, plot: {a, i, j, key, x, y}});
          if(st === 'growing') bars.push([at, done, p.water]);
          else twinkles.push([at, k, i * 2 + j, itemOf(p.seed).golden]);
          if(domes && st === 'growing') list.push({p: {...at, y: at.y + 6 * k, k, d: at.d - 1}, pic: domes});
        }
        GIANT.draw(a, list, bars); FARMWX.walls(list, a);
        if(GROW.hive(a.k)){
          const {x, y} = this.plotAt(a, F.cols - 1, 0); add(x + 8, y + 27, 0, this.pic(this.TOOL_PICS.hive));
          if(this.season() !== 'winter' && WORLD.night() < 0.5) for(let b = 0; b < 4; b++) bees.push([x + 8 + Math.sin(now / 700 + b * 1.9) * 26, y + 24 + Math.cos(now / 900 + b * 2.7) * 20, 12 + Math.sin(now / 240 + b) * 4]);
        }
        continue;
      }
      const first = a === this.areas.find(r => r.pen);
      if(!owned){ labels.push([...mid, first ? 'Animal pens' : a.pen === 'slime' ? 'Slime pen' : a.pen === 'yard' ? 'Farmyard' : RANCH.animal(a.pen).name]); if(first) labels.push([...mid, money(CFG.ranch.unlock.cost) + ' gold', -14]); continue; }
      if(a.pen === 'yard'){ FARMYARD.draw(a, add, labels, owned); continue; }
      if(a.pen === 'slime'){
        const gel = itemOf('slimeGel');
        for(let k = 0, n = Math.min(SLIMEPEN.stock(), 6); k < n; k++) add(ix + iw - 8 - k * 5, iy + ih - 3, 0, this.pic(gel.icon));
        for(const m of this.herd('slime')) add(ix + m.x, iy + m.y, 0, this.pic(SLIMES.look(m.type, 'ground')), {scale: 1 + Math.sin(now / 200 + m.x) * 0.03});
        if(!SLIMEPEN.pen().length){ labels.push([...mid, 'Slime pen']); labels.push([...mid, '(catch some in the Dungeon)', -14]); }
        continue;
      }
      const A = RANCH.animal(a.pen), Pn = RANCH.pen(A.id), img = this.pic(CREATURE_PICS[A.id]);   // (img: for an empty pen)
      let k = 0; for(const id of [A.golden, A.product, 'manure']) for(let n = Math.min(Pn.goods[id] || 0, 3); n > 0 && k < 6; n--, k++) add(ix + iw - 8 - k * 5, iy + ih - 3, 0, this.pic(itemOf(id).icon));
      for(const m of this.herd(A.id)) add(ix + m.x, iy + m.y, 0, this.pic(HERD.pic(A.id, m.who)), {flip: m.dir !== this.FACE[A.id], animal: {id: A.id, m}});
      if(Pn.list.length) happy.push([ix + iw - 14, iy + 3, RANCH.happy(Pn)]);
      else { add(...mid, 0, img, {alpha: 0.35}); labels.push([mid[0], mid[1] + 10, `Buy ${A.name.toLowerCase()}`]); }
    }
    DECOR.standing(add); DOG.draw(add); WOLF.draw(add);
    for(const d of this.drops){                              // crops: flying out in an arc, a little bounce, then lying there
      if(d.t < 0) continue;
      let x = d.x, y = d.y, z = 0;
      if(d.t < fly){ const k = d.t / fly; x = d.sx + (d.x - d.sx) * k; y = d.sy + (d.y - d.sy) * k; z = Math.sin(k * Math.PI) * 14; }
      else if(d.t < fly + bounce){ z = Math.sin((d.t - fly) / bounce * Math.PI) * 3; }
      add(x, y, z, this.pic(itemOf(d.item).icon));
    }
    // The Farm Workers: hopping along, over the fences, and busy at a plot.
    ROSTER.list('farm').forEach((w, n) => {
      const at = JOBCREW.walk(w, n), p = this.proj(at.x, at.y, at.moving ? Math.abs(Math.sin(now / 90 + n)) * 3 + this.overFence(at.x, at.y) : at.job ? Math.abs(Math.sin(now / 70)) * 2 : 0); if(!p) return;
      const k = p.k > 0.8 ? Math.max(1, Math.round(p.k)) : p.k;
      list.push({p: {...p, k}, pic: this.workerPic(w)});
      if(this.sel >= 0 && !JOBCREW.fed(w)) labels.push([at.x, at.y, 'Hungry', 27]);
    });
    this.hits = []; this.cropHits = []; const wants = [];
    VIEW3D.sprites(g, list, {fog: 1e5, each: (o, box) => {
      if(o.plot) this.cropHits.unshift({...o.plot, x0: o.p.x - 10 * o.p.k, x1: o.p.x + 10 * o.p.k, y0: box.y0 + 8 * o.p.k, y1: box.y1});   // (the nearest first)
      if(o.giant && o.giant === this.areas[this.sel]) this.giantBox = {...box};
      if(!o.animal) return;
      this.hits.push({...o.animal, ...box, d: o.p.d});
      if(o.p.k > 0.5 && o.animal.m.who && HERD.canPet(o.animal.m.who)) wants.push([box, o.animal.m.x]);   // (a little "pet me" heart over it)
    }});
    // Over the picture: growing plots' bars, happiness, "pet me", hearts, dust, and words.
    for(const [p, done, wet] of bars){                       // (slim, at the plot's near edge; blue once it's watered)
      if(p.k < 0.8) continue;
      const bx = Math.round(p.x - 8), by = Math.round(p.y + 7 * p.k);
      g.fillStyle = '#000'; g.fillRect(bx, by, 16, 4); g.fillStyle = wet ? '#4aa8f0' : '#5fd36a'; g.fillRect(bx + 1, by + 1, Math.round(14 * Math.max(0, Math.min(1, done))), 2);
    }
    for(const [p, k, n, gold] of twinkles){                  // ripe: now and then a glint (a golden seed's: often)
      const t = (now / 1000 + n * 0.37) % (gold ? 0.8 : 2.2); if(t > 0.4 || p.k < 0.8) continue;
      const tx = Math.round(p.x + ((n * 7) % 17 - 8) * k), ty = Math.round(p.y - (4 + n * 5 % 9) * k), r = t < 0.13 || t > 0.27 ? 1 : 2;
      g.fillStyle = gold ? '#ffe98a' : '#fff'; g.fillRect(tx - r, ty, r * 2 + 1, 1); g.fillRect(tx, ty - r, 1, r * 2 + 1);
    }
    for(const [x, y, h] of happy){
      const p = this.proj(x, y); if(!p || p.k < 0.5) continue;
      const bx = Math.round(p.x - 11), by = Math.round(p.y);
      this.heart(g, bx - 7, by); g.fillStyle = '#000'; g.fillRect(bx - 1, by, 24, 4);
      g.fillStyle = h >= 70 ? '#5fd36a' : h >= 35 ? '#f2c43a' : '#ff5a4a'; g.fillRect(bx, by + 1, Math.round(22 * h / 100), 2);
    }
    for(const [b, n] of wants) this.heart(g, Math.round((b.x0 + b.x1) / 2 - 2), Math.round(b.y0 - 6 + Math.sin(now / 300 + n)));
    for(const h of this.hearts || []){                       // petted: hearts floating up
      const p = this.proj(h.x, h.y, h.h + Math.max(0, h.t) * 14); if(!p) continue;
      g.globalAlpha = Math.max(0, Math.min(1, 1 - h.t / 1.2)); this.heart(g, Math.round(p.x - 2), Math.round(p.y)); g.globalAlpha = 1;
    }
    for(const q of this.puffs || []){                        // water or manure landing on a plot
      g.globalAlpha = 1 - q.t / 0.4; g.fillStyle = q.col;
      for(let k = 0; k < 6; k++){ const a = k / 6 * Math.PI * 2, d = 3 + q.t * 20, p = this.proj(q.x + Math.cos(a) * d, q.y + Math.sin(a) * d * 0.6); if(p) g.fillRect(Math.round(p.x), Math.round(p.y), 2, 2); }
      g.globalAlpha = 1;
    }
    g.fillStyle = '#a8dcff';
    for(const [x, y, t] of sprays) for(let k = 0; k < 14; k++){   // the sprinklers' drops, thrown out in arcs
      const u = (t * 1.6 + k * 0.37) % 1, a = k / 14 * Math.PI * 2 + t * 2, p = this.proj(x + Math.cos(a) * u * 24, y + Math.sin(a) * u * 24, 8 + Math.sin(u * Math.PI) * 9 - u * 8);
      if(p && p.k > 0.6) g.fillRect(Math.round(p.x), Math.round(p.y), 1, 2);
    }
    for(const [x, y, h] of bees){ const p = this.proj(x, y, h); if(p && p.k > 0.6){ const s = Math.max(1, Math.round(p.k)); g.fillStyle = '#1a1208'; g.fillRect(Math.round(p.x), Math.round(p.y), s, s); g.fillStyle = '#ffd23a'; g.fillRect(Math.round(p.x) + s, Math.round(p.y), s, s); } }
    for(const b of this.bits || []){                         // a harvest: bits of leaf thrown up
      const p = this.proj(b.x + Math.cos(b.a) * b.v * b.t, b.y + Math.sin(b.a) * b.v * b.t, Math.max(0, 6 + b.up * b.t - 70 * b.t * b.t)); if(!p) continue;
      g.globalAlpha = Math.min(1, (0.7 - b.t) * 4); g.fillStyle = b.col; g.fillRect(Math.round(p.x), Math.round(p.y), 2, 2); g.globalAlpha = 1;
    }
    for(const w of this.words || []){                        // the combo, floating up
      const p = this.proj(w.x, w.y, 18 + w.t * 16); if(!p) continue;
      const t = this.textPic(w.text); g.globalAlpha = Math.min(1, (0.9 - w.t) * 4); g.drawImage(t, Math.round(p.x - t.width / 2), Math.round(p.y - t.height)); g.globalAlpha = 1;
    }
    if(this.sel < 0 && !DECOR.hand) this.markers(g);
    if(!DECOR.hand) for(const [x, y, text, h = 0] of labels){
      const p = this.proj(x, y, h); if(!p || p.k < 0.6 || p.x < -40 || p.x > W + 40 || p.y < this.titleY() + 34) continue;   // (not from far away: they'd overlap; not behind the title either)
      const t = this.textPic(text); g.drawImage(t, Math.round(p.x - t.width / 2), Math.round(p.y - t.height / 2));
    }
    // The world's time of day and weather (see VIEW3D, WORLD); then the season and what's in view.
    VIEW3D.light(g, W, H); DECOR.glow(g); VIEW3D.weather(g, W, H, WORLD.time()); VIEW3D.veil(g, W, H); WOLF.sign(g);
    if(!this.low() || this.sel < 0) this.drawSeason(g);
    this.drawTitle(g);
  },
  workerPic(w){
    const kept = this.workerPics ||= new Map(), key = (w.look || 0) + ':' + faceOf(w);
    if(!kept.has(key)){ const i = new Image(); kept.set(key, i); workerPicture(w.look || 0, faceOf(w)).then(src => { i.src = src; }); }
    const i = kept.get(key); return i.complete && i.naturalWidth ? i : Object.assign(document.createElement('canvas'), {width: 1, height: 1});
  },
  // How high to hop here to clear a fence (0 away from them).
  overFence(x, y){
    const o = this.FENCE.out; let top = 0;
    for(const a of this.areas){
      const b = this.penBox(a), l = x - (b.ix - o), r = b.ix + b.iw + o - x, t = y - (b.iy - o), d = b.iy + b.ih + o - y, near = Math.min(l, r, t, d);   // (how far inside; under 0: outside)
      if(Math.abs(near) < 12) top = Math.max(top, 16 * Math.cos(near / 12 * Math.PI / 2));
    }
    return top;
  },
  // Over the whole farm: what each field or pen needs most, in a little sign with how many. A field: ripe, dry or
  // empty plots; a pen: hungry (red), or goods piling up.
  markers(g){
    const F = CFG.farm, owned = RANCH.owned();
    for(const a of this.areas){
      let pic = null, text = '', bad = false;
      if(a.pen){
        if(!owned) continue;
        const A = a.pen !== 'slime' && a.pen !== 'yard' && RANCH.animal(a.pen), P = A && RANCH.pen(a.pen);
        if(P && P.list.length && !RANCH.nextFood(A, P)){ pic = this.pic(itemOf(A.likes[0]).icon); text = '!'; bad = true; }
        else if(RANCH.worthCollecting(a.pen)){ pic = this.pic(itemOf(A ? A.product : 'slimeGel').icon); text = String(RANCH.ready(a.pen)); }
      } else if(this.areaOpen(a.k)){
        const n = {ready: 0, dry: 0, empty: 0, giant: 0};
        for(let i = 0; i < F.cols; i++) for(let j = 0; j < F.rows; j++){ const key = `${a.k}:${i}:${j}`, st = this.state(key); if(st === 'growing') n.dry += !this.plots()[key].water; else n[st]++; }
        const what = ['ready', 'dry', 'empty'].find(k => n[k]);
        if(n.giant){ pic = this.pic(itemOf(GIANT.at(a.k).crop).icon); text = '!'; }
        else if(what){ pic = this.pic(this.TOOL_PICS[{ready: 'hand', dry: 'water', empty: 'seed'}[what]]); text = this.W < 150 ? '' : String(n[what]); }   // (a narrow screen: no room for how many)
      }
      if(!pic) continue;
      const b = this.penBox(a), p = this.proj(b.ix + b.iw / 2, b.iy + b.ih / 2); if(!p) continue;
      const t = this.textPic(text), pw = pic.naturalWidth, ph = pic.naturalHeight, w = pw + t.width + 4, h = Math.max(ph, t.height) + 2, x = Math.round(p.x - w / 2), y = Math.round(p.y - h / 2);
      g.fillStyle = bad ? '#a01818' : '#000a'; g.fillRect(x, y, w, h);
      g.drawImage(pic, x + 1, y + Math.round((h - ph) / 2)); g.drawImage(t, x + pw + 3, y + Math.round((h - t.height) / 2));
    }
  },
  // ----- The season's window (tap the season at the top): the time left, its crops, and what comes next -----
  seasonLeft(){ const ms = 86400000 * WORLD.C().seasonDays, left = ms - Date.now() % ms, h = Math.floor(left / 3600000); return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : h ? `${h}h` : `${Math.ceil(left / 60000)}m`; },
  openSeason(){
    const L = WORLD.C().seasons, s = WORLD.season(), next = L[(L.findIndex(x => x.id === s.id) + 1) % L.length], pics = id => CROSS.crops().filter(c => c.seasons?.includes(id)).map(c => itemPic(c.id)).join(' ');
    const [x, y, w, h] = this.seasonBox, box = this.canvas.getBoundingClientRect(), k = box.width / this.W, rect = {left: box.left + x * k, top: box.top + y * k, width: w * k, height: h * k}; rect.right = rect.left + rect.width; rect.bottom = rect.top + rect.height;
    SLOTPOP.custom({getBoundingClientRect: () => rect, contains: () => false, closest: () => null}, s.name, `<div class="poplist popin"><p class="sockinfo">${this.seasonLeft()} left</p><p class="placenote">In season ${pics(s.id)}</p>
      <p class="lhead">Next: ${next.name}</p><p class="placenote">In season ${pics(next.id)}</p>${next.id === 'winter' ? '<p class="sockinfo"><small>Other crops grow half as fast in winter, and animals eat twice as much.</small></p>' : ''}</div>`);
  },
  low(){ return this.H < 260; },                             // (a short screen: no season over a field, so its plots stay in view)
  titleY(){ return this.low() && this.sel >= 0 ? 40 : 62; },
  // What the camera is on, under the season: the field or pen's name (and how to use it).
  drawTitle(g){
    const a = this.areas[this.sel], A = a?.pen && a.pen !== 'slime' && a.pen !== 'yard' ? RANCH.animal(a.pen) : null;
    const text = DECOR.hand ? DECOR.title() : !a ? (this.low() ? 'Pick a field' : 'Tap a field') : !a.pen ? `Field ${a.k + 1}`   /* (locked: its level is written on the field) */
      : !RANCH.owned() ? 'Animal pens' : a.pen === 'yard' ? 'Farmyard' : a.pen === 'slime' ? `Slime pen ${SLIMEPEN.pen().length} of ${CFG.slimePen.max}` : `${A.name} ${RANCH.pen(A.id).list.length} of ${A.max}`;   // ("of": the big font has no "/")
    const big = a && this.textPic(text, true).width <= this.W - 64;
    const t = this.textPic(big || !this.low() ? text : text.replace(/ \d+ of \d+$/, ''), big), x = Math.round((this.W - t.width) / 2), y = this.titleY();   // (one selected: in the biggest font, if it fits between Prev and Next)
    g.fillStyle = '#0008'; g.fillRect(x - 4, y - 2, t.width + 7, t.height + 3); g.drawImage(t, x, y);
    const under = this.toast?.text || (DECOR.hand ? (this.low() ? '' : 'Tap or swipe the grass') : (a && !a.pen && this.areaOpen(a.k) && !this.low() ? (GIANT.at(a.k) ? 'Swipe or tap to chop it' : this.HINTS[this.tool]) : ''));   // (what just happened, or what the tool does)
    if(under){ const u = this.textPic(under), ux = Math.round((this.W - u.width) / 2), uy = y + t.height + 4; g.fillStyle = '#0008'; g.fillRect(ux - 3, uy - 1, u.width + 5, u.height + 1); g.drawImage(u, ux, uy); }
    if(this.barW !== this.W){ this.barW = this.W; $('farm').classList.toggle('narrow', this.W < 150); }   // (smaller tools when they wouldn't fit)
    if(this.navY !== y){ this.navY = y; $('farmNav').style.top = `calc(${y - 3}*var(--sp))`; }   // (Prev and Next beside it)
  },
  // Words as a sharp pixel picture (kept): the game's pixel fonts (their own colours and outline), each at its
  // own size (ClearFont 9 px; big: BiggerNumbers 11 px, the biggest; a letter it lacks in ClearFont), with any
  // half-covered pixel made fully on or off, so nothing is blurred.
  TEXT: {small: {font: '9px ClearFont', base: 10, has: ' !+-./0123456789:?'}, big: {font: '11px BiggerNumbers', base: 12, has: ' !+,-.0123456789?'}},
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
    o.putImageData(id, 0, 0);
    // ClearFont has no outline of its own (the big one does): a dark one, 1 pixel round, so it reads on any ground.
    c = Object.assign(document.createElement('canvas'), {width: one.width + 2, height: h + 1}); const q = c.getContext('2d');
    if(!big){ for(let y = 0; y <= 2; y++) for(let x = 0; x <= 2; x++) q.drawImage(one, x, y); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#12201c'; q.fillRect(0, 0, c.width, c.height); q.globalCompositeOperation = 'source-over'; }
    q.drawImage(one, 1, 1);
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
    const s = WORLD.season(), list = CFG.crops.filter(c => !c.mix && c.seasons?.includes(s.id));
    const pics = list.reduce((n, c) => n + (c.iconW || 11) + 1, 0), left = this.textPic(`${s.name} ${this.seasonLeft().split(' ')[0]}:`);
    const label = left.width + pics + 8 <= this.W ? left : this.textPic(s.name + ':'), tw = label.width, y0 = 46;   // (no room for the time left: tap for it)
    const w = tw + 2 + pics, x0 = Math.round((this.W - w) / 2), hi = Math.max(12, ...list.map(c => c.iconH || 12));
    this.seasonBox = [x0 - 3, y0 - Math.ceil(hi / 2) - 2, w + 6, hi + 4];
    g.fillStyle = '#0008'; g.fillRect(...this.seasonBox);
    g.drawImage(label, x0, Math.round(y0 - label.height / 2));
    let x = x0 + tw + 3; for(const c of list){ this.icon(c, g, x, Math.round(y0 - (c.iconH || 12) / 2)); x += (c.iconW || 11) + 1; }   // (each picture at its own size)
  },

  // ----- The pens (see RANCH) -----
  FACE: {chicken: -1, cow: 1, sheep: 1, pig: 1},                     // (which way each animal's picture looks)
  penBox(a){ const F = CFG.farm; return {ix: a.tx * 16, iy: a.ty * 16, iw: (F.cols * 2 - 1) * 16, ih: (F.rows * 2 - 1) * 16}; },
  // Each pen's animals walking about: {x, y (their feet, inside the pen), tx, ty (where to), wait, dir}.
  // (who: which animal it is, see HERD. The slime pen's "herd" is its slimes: m.type is each one's kind.)
  herdSize: id => id === 'slime' ? [19, 11] : CREATURE_SIZE[id],
  herd(id){
    const H = this.herds ||= {}, slimes = id === 'slime' ? SLIMEPEN.pen() : null, n = !RANCH.owned() ? 0 : slimes ? slimes.length : RANCH.pen(id).list.length;
    let list = H[id] ||= []; const a = this.areas?.find(r => r.pen === id);
    if(!a) return list;
    const {iw, ih} = this.penBox(a), [w, h] = this.herdSize(id);
    while(list.length < n) list.push({x: w / 2 + 2 + Math.random() * (iw - w - 4), y: h + 2 + Math.random() * (ih - h - 4), wait: Math.random() * 2, dir: 1});
    if(!slimes && n){                                        // (each its own spot: whoever left leaves it, new ones get one)
      const who = RANCH.pen(id).list, free = list.filter(m => !who.includes(m.who)), kept = new Map(list.filter(m => who.includes(m.who)).map(m => [m.who, m]));
      if(free.length || kept.size !== n) list = H[id] = who.map(b => kept.get(b) || Object.assign(free.shift() || {...list[0]}, {who: b}));
    }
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
      const dx = m.tx - m.x, dy = m.ty - m.y, d = Math.hypot(dx, dy), step = ({chicken: 9, slime: 4}[A.id] || 5) * (m.run > 0 ? 4 : 1) * dt;   // (run: the dog's behind it)
      if(m.run > 0) m.run -= dt;
      if(dx) m.dir = Math.sign(dx);
      if(d <= step){ m.x = m.tx; m.y = m.ty; m.tx = null; m.wait = 1 + Math.random() * 4; }
      else { m.x += dx / d * step; m.y += dy / d * step; }
    }
    DOG.step(dt);
    for(const h of this.hearts || []) h.t += dt;
    this.hearts = (this.hearts || []).filter(h => h.t < 1.2);
  },
  // Hearts over an animal just petted; and a young one put beside its parents.
  loved(id, who){
    const a = this.areas?.find(r => r.pen === id), m = this.herd(id).find(x => x.who === who); if(!a || !m) return;
    const {ix, iy} = this.penBox(a), h = CREATURE_SIZE[id][1];
    (this.hearts ||= []).push({x: ix + m.x, y: iy + m.y, h: h + 2, t: 0}, {x: ix + m.x - 4, y: iy + m.y, h, t: -0.2}, {x: ix + m.x + 4, y: iy + m.y, h: h + 1, t: -0.35});
  },
  bornBeside(id, a, b){
    const L = this.herd(id), [p, q] = [a, b].map(w => L.find(m => m.who === w)), young = L.at(-1); if(!p || !q || !young) return;
    Object.assign(q, {x: Math.min(q.maxX, p.x + 12), y: p.y, tx: null, wait: 3}); Object.assign(p, {tx: null, wait: 3}); Object.assign(young, {x: p.x + 6, y: Math.min(young.maxY, p.y + 5), tx: null, wait: 2});
    this.loved(id, a); this.loved(id, b);
  },
  // A tap in the pen in view: buy the pens; an animal (m): pet it, or its window when it's been petted; otherwise the pen's window.
  tapPen(a, m){
    const {ix, iy} = this.penBox(a), anchor = this.anchorFor({x: ix + 32, y: iy + 8});
    if(!RANCH.owned()) return this.unlockPop(anchor);
    if(a.pen === 'yard') return FARMYARD.open();
    if(a.pen === 'slime'){ this.penAnchor = {id: 'slime', anchor}; return this.openPen('slime'); }
    const id = a.pen;
    if(m?.who && HERD.pet(m.who)) return this.loved(id, m.who);
    this.penAnchor = {id, anchor};
    if(m?.who) HERD.open(id, HERD.list(id).indexOf(m.who)); else this.openPen(id);
  },
  unlockPop(anchor){
    const U = CFG.ranch.unlock, ready = shopReady(U), needs = shopNeeds(U);
    SLOTPOP.custom(anchor, 'Animal pens', `<div class="poplist popin"><p class="sockinfo">Pens for chickens, cows and sheep, beside your plots. They eat your crops and give eggs, milk and wool.</p>
      ${ready ? '' : `<p class="sockinfo bad">${esc(needs).replace(/\n/g, '<br>')}</p>`}
      <div class="phrow"><span></span><button class="buy" data-ranchunlock="1"${ready && S.gold >= U.cost ? '' : ' disabled'}><span>${money(U.cost)}${GOLD()}</span></button></div></div>`);
  },
  reopenPen(id){ if(this.penAnchor?.id === id && SLOTPOP.el && SLOTPOP.anchor === this.penAnchor.anchor) this.openPen(id); },
  // A pen's window: the products waiting (Collect), each animal (tap: its own window, see HERD), buy one more, what they like and eat.
  openPen(id){
    if(id === 'slime') return SLOTPOP.custom(this.penAnchor.anchor, `Slime pen ${SLIMEPEN.pen().length}/${CFG.slimePen.max}`, `<div class="poplist popin">${SLIMEPEN.html()}</div>`);
    const A = RANCH.animal(id), P = RANCH.pen(id), K = CFG.ranch.care, price = RANCH.price(A), winter = WORLD.season().id === 'winter';
    RANCH.update();
    this.mapT = 0;                                           // (what they eat shows in the trough)
    const goods = Object.entries(P.goods).filter(([, n]) => n > 0).map(([item, n]) => itemPic(item, n)).join(' ');
    const crops = [itemOf('feed'), ...CFG.crops, ...CFG.primeCrops].filter(c => S.inv[c.id] > 0);
    const feed = `<button class="sell${!P.feed ? ' sellall' : ''}" data-ranchfeed="${id}|">Auto</button>` + crops.map(c => `<button class="sell${P.feed === c.id ? ' sellall' : ''}" data-ranchfeed="${id}|${c.id}">${itemPic(c.id, S.inv[c.id])}</button>`).join('');
    const n = P.list.length, happy = RANCH.happy(P);
    SLOTPOP.custom(this.penAnchor.anchor, `${A.name} ${n}/${A.max}`, `<div class="poplist popin">
      <div class="phrow"><span>${goods || '<span class="sockinfo">Nothing waiting</span>'}</span><button class="buy" data-ranchcollect="${id}"${goods ? '' : ' disabled'}><span>Collect</span></button></div>
      ${HERD.rows(id)}
      <div class="phrow"><span class="sockinfo">${n ? '' : `Buy your first ${A.one.toLowerCase()}`}</span><button class="buy" data-ranchbuy="${id}"${n >= A.max || S.gold < price ? ' disabled' : ''}><span>${n >= A.max ? 'Full' : money(price) + GOLD()}</span><small>${n >= A.max ? '' : esc(A.one.toLowerCase())}</small></button></div>
      ${n ? `<p class="sockinfo"><small>${itemPic(A.product)} every ${clock(A.every / RANCH.speed(P))} each · eats ${winter ? K.winterEat + ' crops (winter)' : '1 crop'}${A.id === 'sheep' && WORLD.season().id === 'spring' ? ` · ${K.springWool} wool (spring)` : ''}${happy > K.goldenFrom ? ` · sometimes ${itemPic(A.golden)}` : ''}</small></p>` : ''}
      <p class="placenote">Likes ${A.likes.map(c => itemPic(c)).join(' ')}</p>
      <p class="sockinfo"><small>Feed (favourites make them happier; happy animals are faster and give golden goods):</small></p>
      ${RANCH.cropCount() || S.inv.feed > 0 ? '' : '<p class="sockinfo bad">No crops: grow some!</p>'}
      <div class="placenote">${feed}</div>
      ${UI.buy('farmkeepopen', 'Keep some back', {wide: true, note: 'crops the animals leave alone'})}</div>`);
  },
  // Keep some back: how many of each crop the animals leave alone (S.farm.keep), whichever pen it's opened from.
  openKeep(){
    const anchor = this.penAnchor?.anchor || $('farmBack'), scroll = SLOTPOP.el?.querySelector('.keeps')?.scrollTop || 0;
    SLOTPOP.custom(anchor, 'Keep some back', `<div class="poplist popin keeps"><p class="sockinfo"><small>Animals leave this many of each crop alone.</small></p>${CROSS.crops().map(c => `<div class="stallrow"><div class="poprow"><img alt="" src="${c.icon}"${iconSize(c, true)}><span class="rtext"><b>${esc(c.name)}</b><small>You have ${fmt(S.inv[c.id] || 0)}</small></span></div>${UI.buy('farmkeep', '-10', {value: c.id + '|-10', off: !RANCH.keep(c.id)})}<b>${fmt(RANCH.keep(c.id))}</b>${UI.buy('farmkeep', '+10', {value: c.id + '|10'})}</div>`).join('')}</div>`);
    SLOTPOP.el.querySelector('.keeps').scrollTop = scroll;
  },
  // The fences: flat panels standing on the ground around an area's inside (ix, iy, iw × ih), FENCE.out from it,
  // FENCE.h high. They stay where they are (they don't turn to the camera) and show from both sides. The picture
  // is the fence's straight piece (16 × 15, a post in the middle) repeated along, a post at each corner. Each
  // panel goes in the list of things standing up (side panels in short pieces), so animals sort in front or behind.
  // The two sides nearest the camera are only low high (the top of the picture), so they don't hide the plots.
  FENCE: {out: 8, h: 15, low: 6, piece: 8},
  fences(list, ix, iy, iw, ih, dark){
    const {out, piece} = this.FENCE, x0 = ix - out, x1 = ix + iw + out, y0 = iy - out, y1 = iy + ih + out;
    const across = this.fenceStrip(x1 - x0, dark), along = this.fenceStrip(y1 - y0, dark); if(!across || !along) return;
    const mid = this.proj(ix + iw / 2, iy + ih / 2), high = (x, y) => this.proj(x, y)?.d < mid?.d ? this.FENCE.low : this.FENCE.h;
    // (seen isometrically every side goes off at a slant: each drawn in short pieces, a column of the picture at a time)
    for(const y of [y0, y1]) for(let x = x0, H = high(ix + iw / 2, y); x < x1; x += piece){
      const p = this.proj(x + piece / 2, y); if(p) list.push({p, draw: g => this.panel(g, (u, h) => this.proj(x + u, y, h), Math.min(piece, x1 - x), x - x0, across, H)});
    }
    for(const x of [x0, x1]) for(let y = y0, H = high(x, iy + ih / 2); y < y1; y += piece){
      const p = this.proj(x, y + piece / 2); if(p) list.push({p, draw: g => this.panel(g, (u, h) => this.proj(x, y + u, h), Math.min(piece, y1 - y), y - y0, along, H)});
    }
  },
  // A piece of fence n long (at(u, h): where the spot u along it, h up, is on screen), from u0 along its picture.
  panel(g, at, n, u0, strip, H){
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
// Showing the Farm screen fits it to the play area and shows the whole farm. A tap goes to the farm; a swipe over a
// field's plots uses the tool on them, any other swipe sideways moves the camera to the next or previous field or pen.
const showFarm = FARM.show.bind(FARM);
FARM.show = () => { showFarm(); FARMING.resize(); FARMING.tool = 'hand'; FARMING.free = null; DECOR.hand = null; FARMING.drawBar(); if(FARMING.areas){ FARMING.sel = -1; FARMING.camS = null; } FARMING.drawBar(); FARMING.report(); };
// Two fingers (or the mouse's right button; or one finger from afar once it's zoomed) move the camera instead.
const fingers = new Map();                                   // (every finger down: its spot on the canvas, in art pixels)
const middle = () => { const L = [...fingers.values()]; return [L.reduce((n, p) => n + p[0], 0) / L.length, L.reduce((n, p) => n + p[1], 0) / L.length, L.length > 1 ? Math.hypot(L[0][0] - L[1][0], L[0][1] - L[1][1]) : 0]; };
const grab = () => {                                         // start moving it: what's under the fingers now stays under them
  const [x, y, apart] = middle();
  FARMING.down = null; if(FARMING.waiting) FARMING.changed();
  SLOTPOP.close(); FARMING.look = {at: VIEW3D.unproject(FARMING, x, y), apart, z: FARMING.free?.z || 1};
};
FARMING.canvas.addEventListener('pointerdown', e => {
  if(!FARMING.cam) return;
  e.preventDefault(); FARMING.canvas.setPointerCapture?.(e.pointerId);
  if(e.isPrimary) fingers.clear();
  fingers.set(e.pointerId, FARMING.onScreen(e.clientX, e.clientY));
  if(fingers.size === 2 || e.button === 2) return grab();
  if(!e.isPrimary) return;
  FARMING.look = null;
  FARMING.down = {x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, seen: new Set(), combo: 0, moved: false};
});
FARMING.canvas.addEventListener('pointermove', e => {
  if(fingers.has(e.pointerId)) fingers.set(e.pointerId, FARMING.onScreen(e.clientX, e.clientY));
  const L = FARMING.look;
  if(L){
    if(!fingers.size) return;
    const [x, y, apart] = middle();
    if(L.apart > 4 && apart > 4) FARMING.zoomTo(L.z * apart / L.apart);
    return FARMING.hold(L.at, x, y);
  }
  const d = FARMING.down; if(!d || !e.isPrimary) return;
  if(!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) return;   // (a tap that wobbles isn't a swipe)
  if(FARMING.sel < 0 && FARMING.free && !DECOR.hand) return grab();
  if(!d.moved){ d.moved = true; FARMING.stroke(d, d.x, d.y); }
  FARMING.stroke(d, e.clientX, e.clientY);
});
const lift = e => { fingers.delete(e.pointerId); if(FARMING.look){ if(fingers.size) grab(); else FARMING.look = null; } };   // (one finger left: it goes on dragging)
FARMING.canvas.addEventListener('pointerup', e => {
  lift(e);
  const d = FARMING.down; if(!d || !e.isPrimary) return;
  FARMING.down = null;
  if(FARMING.waiting) FARMING.changed();
  if(!d.moved) return FARMING.tap(d.x, d.y);
  const dx = e.clientX - d.x, dy = e.clientY - d.y;
  if(!DECOR.hand && !d.seen.size && Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy)) FARMING.next(dx < 0 ? 1 : -1);   // (a swipe left that touched no plot: the next one)
});
FARMING.canvas.addEventListener('pointercancel', e => { lift(e); FARMING.down = null; if(FARMING.waiting) FARMING.changed(); });
FARMING.canvas.addEventListener('contextmenu', e => e.preventDefault());
FARMING.canvas.addEventListener('wheel', e => {
  if(!FARMING.cam) return;
  e.preventDefault();
  const [x, y] = FARMING.onScreen(e.clientX, e.clientY), at = VIEW3D.unproject(FARMING, x, y);
  SLOTPOP.close(); FARMING.zoomTo((FARMING.free?.z || 1) * Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) / 400)); FARMING.hold(at, x, y);
}, {passive: false});
// The tool bar's pictures (placeholders): a hand, a seed, a watering can, manure, Replant's round arrow, the stall.
FARMING.TOOL_PICS = {
  hand: pixelIcon(['...OO.OO....', '..OWWOWWO...', '..OWWOWWOO..', '..OWWOWWOWO.', 'OOOWWWWWWWO.', 'OWWOWWWWWWO.', '.OWWWWWWWWO.', '..OWWWWWWO..', '..OWWWWWWO..', '...OOOOOO...'], {O: '#000', W: '#ffe0b8'}, true),
  seed: pixelIcon(['.OOOOOOOO...', '.OWWWWWWO...', '.OWGGGGWO...', '.OWGGGGWO...', '.OWWWWWWO...', '.OPPPPPPO...', '.OPPPPPPO...', '.OOOOOOOO...'], {O: '#000', W: '#f4eee0', G: '#4fae3f', P: '#c9a35a'}, true),
  water: pixelIcon(['....OOOO.......', '...O....O......', '.OOOOOOOOO..OO.', '.OLBBBBBBO.OBO.', '.OLBBBBBBOOBO..', '.OLBBBBBBBBO...', '.OBBBBBBBOO....', '.OBBBBBBBO.....', '.ODDDDDDDO.....', '.OOOOOOOOO.....'], {O: '#000', B: '#4aa8f0', L: '#b8e4ff', D: '#2a6aa8'}, true),
  replant: pixelIcon(['...OOOOO..O.', '..OGGGGGOOGO', '.OGGOOOGGGGO', 'OGGO...OGGGO', 'OGO...OGGGGO', 'OGO....OOOO.', 'OGO.....OGO.', 'OGGO...OGGO.', '.OGGOOOGGO..', '..OGGGGGO...', '...OOOOO....'], {O: '#000', G: '#8fdc5e'}, true),
  collect: pixelIcon(['...OOOOOOO...', '..O.......O..', '.O..OO.OO..O.', '.O.OWWOWWO.O.', 'OOOOWWOWWOOOO', 'OBLBLBLBLBLBO', 'OLBLBLBLBLBLO', '.OBLBLBLBLBO.', '.OLBLBLBLBLO.', '..OOOOOOOOO..'], {O: '#000', W: '#fff4e0', B: '#9a6b3a', L: '#c9964f'}, true),
  sprinkler: pixelIcon(['.OOOOO.', 'OwOBOwO', '.OBLBO.', '..OSO..', '..OSO..', '..OSO..', '.OSSSO.', '.OOOOO.'], {O: '#000', w: '#8fd0ff', B: '#4aa8f0', L: '#b8e4ff', S: '#a8a8b0'}, true),
  hive: pixelIcon(['....OOOO....', '..OOYYYYOO..', '.OYYYYYYYYO.', '.ODDDDDDDDO.', 'OYYYYYYYYYYO', 'ODDDDDDDDDDO', 'OYYYYOOYYYYO', 'OYYYYOOYYYYO', 'ODDDDDDDDDDO', '.OOOOOOOOOO.', '..OO....OO..'], {O: '#000', Y: '#f2b83a', D: '#c8861e'}, true),
  stall: pixelIcon(['.OOOOOOOOOOOO.', 'ORRWWRRWWRRWWO', 'ORRWWRRWWRRWWO', 'ORRWWRRWWRRWWO', '.OOOOOOOOOOOO.', '..OB......BO..', '..OB.GG.Y.BO..', '..OBGGGYYYBO..', '.OPPPPPPPPPPO.', '.OPPPPPPPPPPO.', '.OOOOOOOOOOOO.'], {O: '#000', R: '#e0372f', W: '#fff', B: '#8a5a2a', G: '#4fae3f', Y: '#f2c43a', P: '#b07a42'}, true),
};
for(const b of document.querySelectorAll('.farmtool')) b.style.backgroundImage = `url(${SPRITES.equipButton})`;
for(const [id, pic, w, h] of [['farmHandIcon', 'hand', 12, 10], ['farmWaterIcon', 'water', 15, 10], ['farmReplantIcon', 'replant', 12, 11], ['farmStallIcon', 'stall', 14, 11], ['farmCollectIcon', 'collect', 13, 10], ['farmManureIcon', null, 11, 12]]){
  const img = $(id); if(pic) img.src = FARMING.TOOL_PICS[pic]; else setTimeout(() => { img.src = itemOf('manure').icon; });   // (made a little later in the start)
  Object.assign(img.style, {width: `calc(${w}*var(--sp))`, height: `calc(${h}*var(--sp))`});
}
for(const b of document.querySelectorAll('[data-farmtool]')) b.addEventListener('click', () => {
  const t = b.dataset.farmtool;
  if(t === 'seed' && (FARMING.tool === 'seed' || !STALL.data().pick)) return STALL.open();   // (in hand already, or none picked yet: choose one)
  FARMING.setTool(t);
});
$('farmCrewIcon').src = SPRITES.workerIcon;
$('farmCollect').addEventListener('click', () => FARMING.collectAll());
$('farmCrew').addEventListener('click', () => { CREWWIN.filter = 'farm'; WORKERINFO.open(); });
$('farmReplant').addEventListener('click', () => FARMING.replant());
$('farmStall').addEventListener('click', () => STALL.open());
$('farmPrev').addEventListener('click', () => FARMING.next(-1));
$('farmNext').addEventListener('click', () => FARMING.next(1));
$('farmAll').addEventListener('click', () => DECOR.hand ? DECOR.stop() : FARMING.select(-1));
new ResizeObserver(onNextFrame(() => { if(FARM.open()) FARMING.resize(); })).observe($('farm'));

// ===== THE FARM IN THE LIST OF AREAS (see AREAS) =====
AREAS.add({id: 'farm', station: 'farm', show: () => FARM.show(), step: dt => FARMING.step(dt), update(){ JOBCREW.catchUp(); GIANT.tick(); FARMORDERS.tick(); FARMWX.tick(); WOLF.tick(); FARMYARD.tick(); }});
