import {CFG, SPRITES} from './00-settings.js';
import {$, ROSTER, S, esc, faceOf, gain, owned, randomInt, save, seededRng} from './01-basics.js';
import {WORLD} from './01d-world.js';
import {M} from './02-mine.js';
import {renderInventory, screenBody, woodcuttingUnlocked} from './06-upgrades-inventory-shop.js';
import {FULL, SCREEN} from './07-windows.js';
import {UI} from './07a-ui-kit.js';
import {AXEWEAR, FORAGE, REGION, STAMINA, YARD, forestHud} from './08b-forest-life.js';
import {POND} from './08c-pond.js';
import {FWORLD, FW_PICS} from './08d-forest-world.js';
import {FCREW} from './08e-forest-crew.js';
import {FYOU} from './08f-forest-you.js';
import {PLACES, upgradeList} from './09-pond-tools-equipment.js';
import {chatBubble} from './09c-bench.js';
import {iconSize, itemOf, make, popUp} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {WORKERINFO} from './12-workers.js';
import {CREW} from './12a-crew.js';
import {WTRAITS} from './12a2-traits.js';
import {BOOSTS} from './12c-boosts.js';
import {STATS} from './12f-combat.js';
import {CREWWIN} from './12g-crew-window.js';
import {VIEW3D} from './12r0-view3d.js';
import {OFFLINE, SKILLS} from './13-skills-offline.js';
import {SHEET} from './14-ui-loop.js';
// ===== THE FOREST (Woodcutting) =====
// A window (like the Dungeon) looking at an endless field from behind and above, in the same style as the
// Dungeon's hallway: the ground is drawn pixel by pixel from your grass, path and water tiles, and the trees,
// rocks, flowers, pebbles, Workers, logs and finds stand on it as flat upright pictures.
// The world: tiles of 16×16 art pixels (x to the right, y towards you: "up" the field is further away),
// made in chunks of 16×16 tiles as they're needed, and forgotten again far away from everyone. Paths of
// short grass wind through thick grass (always at least 2 tiles wide), with puddles and lakes on the thick
// grass, decorations here and there, and trees and rocks (see newChunk).
// The Workers work as before: roam, walk to the nearest free tree, chop it, pick up the logs. When there's
// nothing left they can reach nearby, they all walk on ahead together (see moveOn), to fresh trees.
// The camera stays behind you (see FYOU), or behind the Worker you picked with View until you tap somewhere to go,
// always looking the same way.
// It keeps going whether or not the window is open (and while you're away: see OFFLINE).
export const FOREST = {
  T: 16, CH: 16,       // a tile (art pixels); a chunk (tiles each way)
  W: 184, H: 150,      // the view (art pixels)
  pics: {},            // the pictures, loaded below
  trees: [],           // trees and rocks: {x, y (the middle of its foot), stump (chopped / broken), rock?, kind, hits, by, chunk}
  ready: false,        // true once the forest is made (the first time Woodcutting is unlocked)
  moving: null,        // nothing left nearby: everyone walking on ahead, {x, y (where to), leader}
  doneBars: [],        // progress bars of trees just chopped: shown empty, with a shake, then fading out
  logs: [],            // logs on the ground: {x, y (where it lands), sx, sy (where it flew from), t (seconds since), by, item}
  chunks: new Map(),   // the chunks made so far (see chunk)
  cam: null,           // the camera: {x, y} (where it looks from, on the ground), and how it roams
  viewId: null,        // the Worker the camera follows (View in their window), or null: the first one
  canvas: null, g: null, img: null,

  // ----- The window -----
  show(){
    FORAGE.gather();                                         // (what gathered up to now)
    if(SHEET.phone.matches) SHEET.setOpen(false);
    POND.hide(); for(const p of PLACES) p.hide();
    SCREEN.panel('Forest', ''); SCREEN.current = 'forest'; $('screen').classList.add('compact');
    upgradeList();
    FYOU.arrive();
    this.fill(); FULL.button(); this.fit(false);
    if(SHEET.phone.matches) FULL.set(true);                  // (a phone: full screen straight away)
    FCREW.report();
    if(!CREW.count('forest')) this.say('TAP A TREE TO CHOP');
  },
  // View (in a forest Worker's window): the forest, following them.
  view(id){ this.viewId = id; this.pan = {x: 0, y: 0}; SLOTPOP.close(); if(this.open()) this.fill(); else this.show(); },
  hide(){ if(this.open()) SCREEN.close(); },
  open(){ return SCREEN.current === 'forest'; },
  fill(){
    if(!this.open()) return;
    screenBody().innerHTML = `<div class="furnace forestwin"><div class="fview">
      <button class="buy regionbtn" id="regionBtn"><span id="regionName">${esc(REGION.current().name)}</span></button>
      <button class="crewchip fcrew" id="forestCrew" data-fcrew="1" aria-label="Forest crew"><img alt="" src="${SPRITES.workerIcon}"><b>${CREW.count('forest')}/${CREWWIN.cap('forest')}</b></button>
      <button class="flevel skillc" id="forestLevel" data-flevel="1" aria-label="Woodcutting level"></button>
      <div class="fboss" id="forestBoss"></div>
      <span class="qmsg" id="forestMsg"></span>
      <button class="fsky" id="forestSky" data-info="fsky" aria-label="Time and weather"></button>
      <button class="equipbtn forestcamp" id="forestCamp" data-fcamp="1" data-info="fcamp" aria-label="Camp" style="background-image:url(${SPRITES.equipButton})"><img alt="" src="${FW_PICS.tent.toDataURL()}"><b id="basketCount"></b></button>
      <div class="fcrewbar"><div class="fcrewbtns">${UI.buy('ftrees', 'Trees')}<button class="buy forestfood" id="forestFood" data-fpantry="1" aria-label="Pantry"><img alt="" src="${itemOf('cookedFish').icon}"><span></span></button></div>
        <div class="fstatus" id="forestStatus"></div></div>
    </div></div>`;
    screenBody().querySelector('.fview').prepend(this.view3d());
    forestHud(); FWORLD.chip();
  },
  // A short line in the middle of the view (Good!).
  say(text, color = '#ffd84a'){ const el = $('forestMsg'); if(!el) return; el.textContent = text; el.style.color = color; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); },
  // Full screen (see FULL): the view as big as the window's inside (in art pixels), or back to its own size.
  size0: {W: 184, H: 150},
  fit(full){
    let {W, H} = this.size0;
    if(full){ const r = screenBody().getBoundingClientRect(); W = Math.max(W, Math.floor(r.width / M.px)); H = Math.max(100, Math.floor(r.height / M.px)); }
    // (Not full screen: no wider than the window can hold on this screen, its frame and padding taken off (about 30
    // art pixels): wider, its right side, with the buttons there, went under the window's edge.)
    else W = Math.max(120, Math.min(W, Math.floor(($('screen').parentElement.clientWidth || 9999) / M.px) - 30));
    // (A tall view looks down a little more, so the top is still ground and not a wall of haze.)
    this.camPitch = Math.max(0.52, Math.atan((H / 2 + 8) / this.camF));
    // (And from higher up and closer by, so you stand near the middle of it and not at the top.)
    [this.camBack, this.camEye] = H > W * 1.3 ? [90, 90] : [118, 70];
    this.resize(W, H);
  },
  resize(W, H){
    if(W === this.W && H === this.H) return;
    this.W = W; this.H = H;
    const c = this.canvas; if(!c) return;
    c.width = W; c.height = H; c.style.width = `calc(${W}*var(--sp))`; c.style.height = `calc(${H}*var(--sp))`;
    this.img = this.g.createImageData(W, H);
  },
  // The canvas (made once): one canvas pixel = one art pixel.
  view3d(){
    if(this.canvas) return this.canvas;
    const c = this.canvas = make('canvas', 'fcanvas', {width: this.W, height: this.H});
    c.style.width = `calc(${this.W}*var(--sp))`; c.style.height = `calc(${this.H}*var(--sp))`;
    this.g = c.getContext('2d'); this.img = this.g.createImageData(this.W, this.H);
    // Drag to look around (see pan); a tap without dragging taps what's there.
    let drag = null;
    c.addEventListener('pointerdown', e => { e.preventDefault(); FYOU.press(); drag = {x: e.clientX, y: e.clientY, moved: false}; this.held = true; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', e => {
      if(!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if(!drag.moved && Math.hypot(dx, dy) < 6) return;
      drag.moved = true; drag.x = e.clientX; drag.y = e.clientY;
      this.drag(dx / c.getBoundingClientRect().width * this.W, dy / c.getBoundingClientRect().height * this.H);
    });
    c.addEventListener('pointerup', e => { if(drag && !drag.moved) this.tap(e.clientX, e.clientY); drag = null; this.held = false; });
    c.addEventListener('pointercancel', () => { drag = null; this.held = false; });
    c.addEventListener('lostpointercapture', () => { drag = null; this.held = false; });   // (the finger lost some other way)
    return c;
  },

  // Clear the whole forest (used when Woodcutting is no longer unlocked, e.g. after a wipe).
  reset(){
    this.hide(); FYOU.leave();
    for(const t of this.trees) t.by = null;
    FWORLD.animals = []; FWORLD.sparks = []; FWORLD.camp = null; if(FWORLD.fight) FWORLD.bossEnd(false);
    this.ready = false; this.moving = null; this.trees = []; this.workers = []; this.doneBars = []; this.logs = []; this.chunks.clear(); this.cam = null;
  },
  // A new forest (the first time, and in a new region): a new field, everyone placed in it.
  newArea(){
    S.forestSeed = randomInt(1e9); FYOU.leave();
    this.chunks.clear(); this.trees = []; this.logs = []; this.doneBars = []; this.moving = null;
    this.cam = {x: 8, y: 8, t: 0}; this.pan = {x: 0, y: 0}; FWORLD.animals = []; FWORLD.sparks = []; FWORLD.camp = null; FWORLD.visitors = []; FWORLD.pets = [];
    for(const w of this.workers){ if(w.target) this.unclaim(w.target, w); Object.assign(w, {placed: false, target: null, log: null, route: null, mode: 'roam', t: 0}); }
    this.ready = true;
  },

  // ----- The world -----
  // A number from 0 to 1 for (a, b), the same every time (for this forest's seed).
  hash(a, b, salt = 0){
    let h = (S.forestSeed | 0) ^ Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(salt + 1, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1103515245); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  },
  // Smooth noise (0 to 1) over the tiles: random values on a grid "size" tiles apart, blended in between.
  noise(r, c, size, salt){
    const gr = Math.floor(r / size), gc = Math.floor(c / size), fr = r / size - gr, fc = c / size - gc;
    const s = t => t * t * (3 - 2 * t), a = s(fr), b = s(fc);
    const v = (i, j) => this.hash(gr + i, gc + j, salt);
    return (v(0, 0) * (1 - b) + v(0, 1) * b) * (1 - a) + (v(1, 0) * (1 - b) + v(1, 1) * b) * a;
  },
  // Paths: where either of two noises crosses the middle (thin winding lines), plus now and then a clearing;
  // each of those tiles makes a 2×2 block, so paths are always at least 2 tiles wide.
  line(r, c){
    return Math.abs(this.noise(r, c, 11, 1) - 0.5) < 0.035 || Math.abs(this.noise(r, c, 17, 2) - 0.5) < 0.028 || this.noise(r, c, 6, 3) > 0.86;
  },
  isPath(r, c){ return this.line(r, c) || this.line(r - 1, c) || this.line(r, c - 1) || this.line(r - 1, c - 1); },

  // The chunk holding tile (r, c) (made if it isn't there yet).
  chunkAt(r, c){ return this.chunk(Math.floor(c / this.CH), Math.floor(r / this.CH)); },
  key: (cx, cy) => (cx + 32768) * 65536 + (cy + 32768),
  chunk(cx, cy){
    const k = this.key(cx, cy);
    return this.chunks.get(k) || this.newChunk(cx, cy, k);
  },
  // A new chunk: its paths, water (puddles and lakes, each 2×2 blocks so their shore fits the tile sheet, with
  // at least one tile of thick grass around them and away from the chunk's edge), decorations, then its
  // trees and rocks. Its ground picture is made when it's first seen (see groundOf).
  newChunk(cx, cy, k){
    const N = this.CH, F = CFG.forest, r0 = cy * N, c0 = cx * N;
    const rnd = seededRng(Math.floor(this.hash(cx, cy, 9) * 4294967296));
    const ri = n => Math.floor(rnd() * n);
    const ch = {cx, cy, k, path: new Uint8Array(N * N), water: new Uint8Array(N * N), decor: new Int8Array(N * N).fill(-1), px: null, seen: 0};
    for(let r = 0; r < N; r++) for(let c = 0; c < N; c++) ch.path[r * N + c] = this.isPath(r0 + r, c0 + c) ? 1 : 0;
    const ponds = F.ponds[0] + ri(F.ponds[1] - F.ponds[0] + 1);
    for(let p = 0; p < ponds; p++){
      const lake = rnd() < 0.6;
      for(let tries = 0; tries < 60; tries++){
        const br0 = 3 + ri(N - 7), bc0 = 3 + ri(N - 7), blocks = [[br0, bc0]];
        if(lake && tries < 45) for(let n = 0; n < 2 + ri(3); n++){ const [br, bc] = blocks[ri(blocks.length)]; blocks.push([br + ri(3) - 1, bc + ri(3) - 1]); }
        const cells = [];
        for(const [br, bc] of blocks) for(const [dr, dc] of [[0,0],[0,1],[1,0],[1,1]]) cells.push([br + dr, bc + dc]);
        const fits = cells.every(([r, c]) => {
          for(let rr = r - 1; rr <= r + 1; rr++) for(let cc = c - 1; cc <= c + 1; cc++)
            if(rr < 2 || rr >= N - 2 || cc < 2 || cc >= N - 2 || ch.path[rr * N + cc]) return false;
          return true;
        });
        if(fits){ for(const [r, c] of cells) ch.water[r * N + c] = 1; break; }
      }
    }
    for(let i = 0; i < N * N; i++) if(!ch.path[i] && !ch.water[i] && rnd() < F.decorChance) ch.decor[i] = ri(F.decorCount);
    this.chunks.set(k, ch);
    // Its trees and rocks.
    const T = this.T, free = (r, c) => { const i = r * N + c; return !ch.path[i] && !ch.water[i] && ch.decor[i] < 0; };
    // (Bushes count as rocks for the Workers: they're hit, not chopped; a broken bush drops forest finds.)
    for(let n = 0; n < F.treesPerChunk + F.rocksPerChunk + F.bushesPerChunk; n++){
      const rock = n >= F.treesPerChunk, bush = n >= F.treesPerChunk + F.rocksPerChunk;
      for(let tries = 0; tries < 30; tries++){
        const r = 1 + ri(N - 3), c = 1 + ri(N - 2);
        if(!free(r, c) || ch.water[(r + 1) * N + c]) continue;   // (on plain thick grass, with dry ground in front to stand on)
        const x = (c0 + c) * T + 8 + (rock ? 0 : ri(7) - 3), y = (r0 + r) * T + 14;
        if(this.trees.some(t => Math.abs(t.x - x) < 20 && Math.abs(t.y - y) < 20)) continue;
        this.trees.push(rock ? {x, y, stump: false, rock: true, bush, hits: 0, chunk: k} : {x, y, stump: false, kind: this.pickKind(), chunk: k, big: Math.random() < CFG.forestWorld.bigTrees.chance || undefined});
        break;
      }
    }
    FWORLD.landmarkFor(ch, rnd, ri);   // (now and then a landmark)
    return ch;
  },
  tileOf(x, y){ return [Math.floor(y / 16), Math.floor(x / 16)]; },
  water(r, c){ const ch = this.chunkAt(r, c), N = this.CH; return !!ch.water[(r - ch.cy * N) * N + (c - ch.cx * N)]; },
  walkable(r, c){ return !this.water(r, c); },
  // Far from the camera and every Worker: forgotten (its trees too), and made again if anyone comes back.
  tidy(){
    const keep = new Set(), R = 2, around = (x, y) => {
      const cx = Math.floor(x / (this.T * this.CH)), cy = Math.floor(y / (this.T * this.CH));
      for(let i = -R; i <= R; i++) for(let j = -R; j <= R; j++) keep.add(this.key(cx + i, cy + j));
    };
    if(this.cam) around(this.cam.x, this.cam.y);
    for(const w of this.workers) if(w.placed) around(w.x, w.y);
    if(FYOU.here()) around(FYOU.me.x, FYOU.me.y);
    for(const k of [...this.chunks.keys()]) if(!keep.has(k)) this.chunks.delete(k);
    this.trees = this.trees.filter(t => this.chunks.has(t.chunk) || t.by);
  },

  // Which kind of tree grows here: by the region (see REGION).
  pickKind(){ return REGION.pickKind(); },
  kindOf: t => CFG.trees.find(k => k.id === t.kind) || CFG.trees[0],
  chopTime(t){ return this.kindOf(t).chop * (t.big ? CFG.forestWorld.bigTrees.chop : 1); },               // seconds to chop it down (before an axe)

  // Walk one step towards (x, y) in one of 8 directions (snapped to 45°). True when it's there.
  speedMult(){ return FWORLD.speedMult(); },
  walk(goalX, goalY, dt, c){
    const dx = goalX - c.x, dy = goalY - c.y, dist = Math.hypot(dx, dy);
    if(dist <= 1){ c.x = goalX; c.y = goalY; return true; }
    const sx = Math.abs(dx) > 0.5 ? Math.sign(dx) : 0, sy = Math.abs(dy) > 0.5 ? Math.sign(dy) : 0;
    const stepLen = Math.min(dist, CFG.forest.speed * this.speedMult() * dt) / (sx && sy ? Math.SQRT2 : 1);
    c.x += sx * Math.min(stepLen, Math.abs(dx));
    c.y += sy * Math.min(stepLen, Math.abs(dy));
    if(Math.abs(goalX - c.x) < 0.5 && Math.abs(goalY - c.y) < 0.5){ c.x = goalX; c.y = goalY; return true; }
    return false;
  },

  // ---- Getting around: Workers walk from tile to tile, never onto water ----
  // From tile (r0, c0): how many steps to every tile it can reach within "reachR" tiles (8 directions; no
  // cutting past water corners), and the tile each step came from, to trace a route back. map.at(r, c) =
  // the steps to (r, c) (Infinity: can't get there).
  reachR: 26,
  reach(r0, c0){
    const R = this.reachR, S2 = 2 * R + 1, dist = new Float32Array(S2 * S2).fill(Infinity), from = new Int32Array(S2 * S2).fill(-1);
    const idx = (r, c) => (r - r0 + R) * S2 + (c - c0 + R), inBox = (r, c) => Math.abs(r - r0) <= R && Math.abs(c - c0) <= R;
    const map = {r0, c0, dist, from, idx, inBox, at: (r, c) => inBox(r, c) ? dist[idx(r, c)] : Infinity};
    if(!this.walkable(r0, c0)) return map;
    const ok = new Int8Array(S2 * S2).fill(-1);               // (walkable, worked out once per tile)
    const walk = (r, c) => { const i = idx(r, c); if(ok[i] < 0) ok[i] = this.walkable(r, c) ? 1 : 0; return ok[i] === 1; };
    dist[idx(r0, c0)] = 0;
    const queue = [r0, c0];
    for(let q = 0; q < queue.length; q += 2){
      const r = queue[q], c = queue[q + 1], d = dist[idx(r, c)];
      for(const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]]){
        const nr = r + dr, nc = c + dc;
        if(!inBox(nr, nc) || dist[idx(nr, nc)] !== Infinity || !walk(nr, nc)) continue;
        if(dr && dc && (!inBox(r + dr, c) || !inBox(r, c + dc) || !walk(r + dr, c) || !walk(r, c + dc))) continue;
        dist[idx(nr, nc)] = d + 1; from[idx(nr, nc)] = idx(r, c);
        queue.push(nr, nc);
      }
    }
    return map;
  },
  // The route to (x, y): the middles of the tiles on the way, then the exact spot.
  routeTo(map, x, y){
    const [r, c] = this.tileOf(x, y), route = [{x, y}], S2 = 2 * this.reachR + 1;
    if(!map.inBox(r, c)) return route;
    for(let i = map.from[map.idx(r, c)]; i >= 0 && map.dist[i] > 0; i = map.from[i]){
      const rr = Math.floor(i / S2) - this.reachR + map.r0, cc = i % S2 - this.reachR + map.c0;
      route.unshift({x: cc * 16 + 8, y: rr * 16 + 8});
    }
    return route;
  },
  // The spot just in front of a tree where a Worker stands to chop it.
  chopSpot(t, second = false){ return {x: t.x + (t.big ? (second ? 9 : -9) : 0), y: t.y + 2 + CFG.forest.stand / 2}; },
  // Someone stops working on t (a big tree can have two: by and by2).
  unclaim(t, w){ if(!t) return; if(t.by === w){ t.by = t.by2 || null; t.by2 = null; } else if(t.by2 === w) t.by2 = null; },
  // A random dry tile someone at "near" can walk to, within "within" pixels of it (for appearing, wandering, finds).
  randomDry(near = this.focusSpot(), within = 8 * 16){
    const [r0, c0] = this.tileOf(near.x, near.y), map = this.reach(r0, c0), spots = [], n = Math.ceil(within / 16);
    for(let r = r0 - n; r <= r0 + n; r++) for(let c = c0 - n; c <= c0 + n; c++)
      if(map.at(r, c) < Infinity && Math.hypot(c * 16 + 8 - near.x, r * 16 + 8 - near.y) <= within) spots.push([r, c]);
    if(!spots.length){   // (somewhere in water: the nearest dry tile)
      for(let d = 1; d < 12; d++) for(let r = r0 - d; r <= r0 + d; r++) for(let c = c0 - d; c <= c0 + d; c++) if(this.walkable(r, c)) return {x: c * 16 + 8, y: r * 16 + 8};
      return {x: near.x, y: near.y};
    }
    const [r, c] = spots[randomInt(spots.length)];
    return {x: c * 16 + 8, y: r * 16 + 8};
  },
  // The crew's lead: the Worker picked with View, or the first.
  focus(){ return this.workers.find(w => w.placed && this.viewId && WORKERINFO.rec(w.wi, 'forest').id === this.viewId) || this.workers.find(w => w.placed) || null; },
  // Who the camera follows: the Worker picked with View, else you (while the Forest is open), else the lead.
  eye(){ return FYOU.here() && !this.viewId ? FYOU.me : this.focus(); },
  // Where the camera's looking (who it follows, or the middle of its roaming).
  focusSpot(){ const w = this.eye(), C = this.cam; return w ? {x: w.x, y: w.y} : C ? {x: (C.roamX ?? C.x) + Math.sin(C.t * 0.15) * 48, y: (C.roamY ?? C.y) - this.camBack} : {x: 8, y: 8}; },

  // Called every frame, whether or not the forest is on screen: woodcutting keeps going in the background.
  step(dt){
    if(!woodcuttingUnlocked()){                              // not unlocked (a new game, or after a wipe): nobody chops anything
      if(this.ready) this.reset();
      return;
    }
    if(!this.ready) this.newArea();
    const F = CFG.forest;
    for(const t of this.trees){ if(t.shake > 0) t.shake -= dt; if(t.big){ t.pair = t.seenNow || 0; t.seenNow = 0; } }   // (big trees: how many chopped it last frame)
    for(const b of this.doneBars) b.t += dt;
    this.doneBars = this.doneBars.filter(b => b.t < CFG.progressBar.hideAfter + 0.3);
    for(const l of this.logs) l.t += dt;
    // Logs near a Worker slide over to them (faster as they get close) and are picked up when they arrive.
    const people = this.workers.filter(w => w.placed), you = FYOU.here() ? FYOU.me : null, far = CFG.forestWorld.you.pull;   // (to you from further away)
    for(const l of [...this.logs]) if(this.landed(l)){
      let who = null, best = F.logPull, reach = F.logPull;
      for(const p of people){ const d = Math.hypot(p.x - l.x, p.y - l.y); if(d < best){ who = p; best = d; } }
      if(you){ const d = Math.hypot(you.x - l.x, you.y - l.y); if(d < (who ? best : far)){ who = you; best = d; reach = far; } }
      if(!who) continue;
      if(best < 3){ this.pickUp(l); continue; }
      const step = Math.min(best, dt * F.logPullSpeed * (1 + (reach - best) / reach));
      l.x += (who.x - l.x) / best * step;
      l.y += (who.y - l.y) / best * step;
    }
    FCREW.step(dt);
    this.stepWorkers(dt);
    FYOU.step(dt);
    FORAGE.step(dt);
    FWORLD.step(dt);
    if(this.moving?.arrived) this.moving = null;
    else if(!this.moving && this.nothingNear()) this.moveOn();
    if((this.tidyIn = (this.tidyIn || 0) - dt) <= 0){ this.tidyIn = 2; this.tidy(); }
    this.stepCam(dt);
    this.draw();
  },

  // Nothing left nearby: no tree or rock a Worker could get to (of a kind that isn't at its cap), nobody busy
  // with one, no logs lying around. (Every kind here at its cap: they wait instead.)
  nothingNear(){
    const crew = this.workers.filter(w => w.placed);
    if(!crew.length || FCREW.nothingWanted() || this.logs.length || crew.some(w => w.target || w.log || w.mode !== 'roam')) return false;
    const map = this.reach(...this.tileOf(crew[0].x, crew[0].y));
    return !this.trees.some(t => { if(t.stump || !(t.rock || FCREW.wants(this.kindOf(t)))) return false;
      const spot = this.chopSpot(t), [r, c] = this.tileOf(spot.x, spot.y); return map.at(r, c) < Infinity; });
  },
  // Everyone walks on ahead together (away from the camera, a good stretch) to where the trees are fresh.
  moveOn(){
    const lead = this.workers.find(w => w.placed); if(!lead) return;
    const [r0, c0] = this.tileOf(lead.x, lead.y), map = this.reach(r0, c0), ahead = 13;
    let pick = null, best = Infinity;
    for(let r = r0 - this.reachR; r <= r0 - ahead + 6; r++) for(let c = c0 - 8; c <= c0 + 8; c++){
      const steps = map.at(r, c); if(steps === Infinity) continue;
      const score = Math.abs(r - (r0 - ahead)) * 3 + Math.abs(c - c0) + steps * 0.2;
      if(score < best){ best = score; pick = [r, c]; }
    }
    if(!pick) pick = [r0 - 4, c0];
    const to = {x: pick[1] * 16 + 8, y: pick[0] * 16 + 8};
    this.moving = {...to, leader: lead};
    for(const w of this.workers){
      if(!w.placed) continue;
      if(w.target){ this.unclaim(w.target, w); w.target = null; }
      FWORLD.release(w); w.lm = null; w.fishAt = null;
      const spot = w === lead ? to : {x: to.x + randomInt(33) - 16, y: to.y + randomInt(17) - 8};
      w.mode = 'leave'; w.route = this.routeTo(this.reach(...this.tileOf(w.x, w.y)), spot.x, spot.y);
    }
  },

  // Walk along the route, one waypoint after another. True once at the end.
  follow(dt, c){
    while(c.route && c.route.length){
      if(!this.walk(c.route[0].x, c.route[0].y, dt, c)) return false;
      if(c.route.length === 1) return true;
      c.route.shift();
    }
    return true;
  },

  // ----- The camera -----
  // Behind (camBack pixels towards you) and above (camEye pixels) what it follows, looking down a little
  // (camPitch). Always the same way: it never turns.
  camBack: 118, camEye: 70, camPitch: 0.52, camF: 150, fogFar: 26 * 16,
  get fog(){ return this.fogFar * (1 - 0.45 * WORLD.wx.fog); },   // (how far you can see: less in fog)
  // Looking around: dragging moves the view over the ground (as far as the screen moved there), but never
  // further than panMax from the nearest Worker (with none, from where the camera's roaming).
  // After letting go, the view stays put for panWait seconds, then glides back to the Worker.
  pan: {x: 0, y: 0}, panMax: 10 * 16, panWait: 3, panIdle: 0, held: false,
  drag(sx, sy){
    this.panIdle = 0;
    // (Measured at the spot the camera looks at, which is always in view: not at the Worker, who can end up
    // behind the camera when you drag far ahead, which used to leave the view stuck there.)
    const C = this.cam, at = C && this.proj(C.x, C.y - this.camBack), ahead = C && this.proj(C.x, C.y - this.camBack - 16);
    if(!at || !ahead) return;
    const perX = at.k, perY = Math.max(0.2, (at.y - ahead.y) / 16);   // (screen pixels per ground pixel, across and ahead)
    this.pan.x -= sx / perX; this.pan.y -= sy / perY;
    this.clampPan();
  },
  clampPan(){
    const base = this.focusSpot(), P = {x: base.x + this.pan.x, y: base.y + this.pan.y};
    const ws = [...this.workers.filter(w => w.placed), ...(FYOU.here() ? [FYOU.me] : [])], near = ws.length ? ws.reduce((a, b) => Math.hypot(b.x - P.x, b.y - P.y) < Math.hypot(a.x - P.x, a.y - P.y) ? b : a) : base;
    const d = Math.hypot(P.x - near.x, P.y - near.y);
    if(d > this.panMax){ P.x = near.x + (P.x - near.x) * this.panMax / d; P.y = near.y + (P.y - near.y) * this.panMax / d; }
    this.pan = {x: P.x - base.x, y: P.y - base.y};
  },
  stepCam(dt){
    const C = this.cam ||= {x: 8, y: 8, t: 0}, w = this.eye();
    C.t += dt;
    this.clampPan();
    if(this.held) this.panIdle = 0;
    else if((this.panIdle += dt) > this.panWait){   // waited long enough: ease the view back home
      const k = Math.min(1, dt * 2.5);
      this.pan.x -= this.pan.x * k; this.pan.y -= this.pan.y * k;
      if(Math.hypot(this.pan.x, this.pan.y) < 0.5) this.pan = {x: 0, y: 0};
    }
    if(w){
      const k = Math.min(1, dt * 6), tx = w.x + this.pan.x, ty = w.y + this.camBack + this.pan.y;
      if(Math.hypot(tx - C.x, ty - C.y) > 400){ C.x = tx; C.y = ty; }   // (far away, e.g. a new region: straight there)
      C.x += (tx - C.x) * k; C.y += (ty - C.y) * k;
      C.roamX = C.x - this.pan.x; C.roamY = C.y - this.pan.y;
    } else {   // no Workers: drifting slowly over the field, swaying a little from side to side
      C.roamX ??= C.x; C.roamY ??= C.y;
      C.roamY -= 10 * dt;
      C.x = C.roamX + Math.sin(C.t * 0.15) * 48 + this.pan.x; C.y = C.roamY + this.pan.y;
    }
  },
  // A point on the ground (x, y), h pixels up, on the screen: {x, y, d (how far in front), k (pixels per pixel there)}.
  proj(x, y, h = 0){
    const C = this.cam, sp = Math.sin(this.camPitch), cp = Math.cos(this.camPitch);
    const rx = x - C.x, ry = h - this.camEye, rz = C.y - y;
    const yc = ry * cp + rz * sp, zc = -ry * sp + rz * cp;
    if(zc <= 1) return null;
    const k = this.camF / zc;
    return {x: this.W / 2 + rx * k, y: this.H / 2 - yc * k, d: zc, k};
  },

  // ----- Drawing -----
  // The ground picture of a chunk (made once, when it's first needed): thick grass, decorations that lie flat
  // (the grass tufts), paths with their borders (from the path tile sheet, so every edge gets the right
  // piece) and water with its shore, in the region's colour.
  groundOf(ch){
    if(ch.px && ch.season === WORLD.season().id) return ch.px;
    const P = this.pics;
    if(![P.path, P.thick, P.decor, P.water, P.corners].every(i => i.complete && i.naturalWidth)) return null;
    const N = this.CH, T = this.T, c = document.createElement('canvas'); c.width = c.height = N * T;
    const g = c.getContext('2d'), r0 = ch.cy * N, c0 = ch.cx * N;
    const isPath = (r, col) => this.isPath(r0 + r, c0 + col);
    const isWater = (r, col) => r >= 0 && r < N && col >= 0 && col < N && !!ch.water[r * N + col];
    for(let r = 0; r < N; r++) for(let col = 0; col < N; col++){
      const i = r * N + col;
      if(ch.water[i]){
        for(const dy of [0, 1]) for(const dx of [0, 1]){
          const side = isWater(r, col + (dx ? 1 : -1)), updown = isWater(r + (dy ? 1 : -1), col);
          const tx = side ? 1 : dx * 2, ty = updown ? 1 : dy * 2;
          g.drawImage(P.water, tx * 17 + dx * 8, ty * 17 + dy * 8, 8, 8, col * T + dx * 8, r * T + dy * 8, 8, 8);
        }
        continue;
      }
      if(ch.path[i]) groundTile(g, P.path, 0, isPath, r, col, P.corners);
      else if(this.flatDecor.includes(ch.decor[i])) g.drawImage(P.decor, (ch.decor[i] % 3) * 17, Math.floor(ch.decor[i] / 3) * 17, T, T, col * T, r * T, T, T);
      else g.drawImage(P.thick, col * T, r * T);
    }
    // Which pixels are water (your water colour, from the middle of the sheet): those lie down in the pit.
    {
      const d = g.getImageData(0, 0, c.width, c.height).data, wc = this.waterColour(), m = ch.pit = new Uint8Array(c.width * c.height);
      for(let k = 0, n = 0; n < m.length; k += 4, n++) if(d[k] === wc[0] && d[k + 1] === wc[1] && d[k + 2] === wc[2]) m[n] = 1;
    }
    const tint = REGION.current().tint;
    if(tint){ g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.45; g.fillStyle = tint; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
    FWORLD.seasonGround(g, c.width, c.height);   // (autumn: warmer; winter: snow)
    ch.season = WORLD.season().id;
    return ch.px = new Uint32Array(g.getImageData(0, 0, c.width, c.height).data.buffer);
  },
  waterColour(){
    if(this.pics.wc) return this.pics.wc;
    const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d'); g.drawImage(this.pics.water, 25, 25, 1, 1, 0, 0, 1, 1);
    return this.pics.wc = [...g.getImageData(0, 0, 1, 1).data];
  },
  // Is the ground at (x, y) down in a pond's pit (a water pixel)?
  pitAt(x, y){
    const T = this.T, N = this.CH, S = N * T, cx = Math.floor(x / S), cy = Math.floor(y / S), ch = this.chunk(cx, cy);
    if(!ch.pit && !this.groundOf(ch)) return false;
    return !!ch.pit?.[(Math.floor(y) - cy * S) * S + (Math.floor(x) - cx * S)];
  },
  flatDecor: [],   // decoration tiles that lie flat on the ground (none now: the grass tufts are your grass pictures, standing)
  // Your forest pieces (forestBits), each cut out once: bush, grass, rock, and two small bits of grass.
  bits: {bush: [0, 0, 16, 13], grass: [17, 6, 11, 7], rock: [29, 4, 16, 9], bitA: [46, 9, 12, 4], bitB: [59, 9, 5, 4]},
  bit(name){
    const key = 'bit_' + name; if(this.pics[key]) return this.pics[key];
    const src = this.pics.forestBits; if(!src?.complete || !src.naturalWidth) return null;
    const [x, y, w, h] = this.bits[name], c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(src, x, y, w, h, 0, 0, w, h);
    return this.pics[key] = c;
  },
  // A standing decoration as its own picture: the grass tufts (decorations 1 and 4) are your grass pictures;
  // flowers and pebbles are their tile with the plain grass taken out (made once each). r, c: its tile (which
  // bit of grass).
  decorPic(i, r = 0, col = 0){
    if(i === 1) return this.bit('grass');
    if(i === 4) return this.bit((r + col) % 2 ? 'bitA' : 'bitB');
    const key = 'decor' + i; if(this.pics[key]) return this.pics[key];
    const P = this.pics; if(!P.decor.complete || !P.thick.complete) return null;
    const c = document.createElement('canvas'); c.width = c.height = 16;
    const g = c.getContext('2d'); g.drawImage(P.decor, (i % 3) * 17, Math.floor(i / 3) * 17, 16, 16, 0, 0, 16, 16);
    const t = document.createElement('canvas'); t.width = t.height = 16; const tg = t.getContext('2d'); tg.drawImage(P.thick, 0, 0);
    const d = g.getImageData(0, 0, 16, 16), grass = tg.getImageData(0, 0, 16, 16).data, p = d.data;
    for(let k = 0; k < p.length; k += 4) if(p[k] === grass[k] && p[k + 1] === grass[k + 1] && p[k + 2] === grass[k + 2]) p[k + 3] = 0;
    g.putImageData(d, 0, 0);
    return this.pics[key] = c;
  },

  draw(){
    if(!this.open() || OFFLINE.quiet || !this.canvas?.isConnected || !this.cam) return;
    const W = this.W, H = this.H, T = this.T, N = this.CH, C = this.cam, px = new Uint32Array(this.img.data.buffer);
    const sp = Math.sin(this.camPitch), cp = Math.cos(this.camPitch), f = this.camF, eye = this.camEye, fog = this.fog;
    // The sky (above the far haze) and the haze everything fades into far away.
    const haze = WORLD.haze(), sky = y => { const k = y / H; return [110 + 80 * k, 160 + 54 * k, 220 + 2 * k]; };
    const pack = (r, g, b) => (0xff000000 | (b & 255) << 16 | (g & 255) << 8 | (r & 255)) >>> 0;
    let last = null, lastKey = -1, lastPit = null;
    const pit = this.pitPx(), hz = pack(...haze);
    for(let y = 0; y < H; y++){
      const dyc = (H / 2 - y) / f, vy = dyc * cp - sp, row = y * W;
      if(vy >= -1e-4){ const s = sky(y), col = pack(...s); for(let x = 0; x < W; x++) px[row + x] = col; continue; }
      const t = eye / -vy, fwd = (dyc * sp + cp) * t, gy = C.y - fwd, mix = Math.min(1, Math.max(0, (t - fog * 0.55) / (fog * 0.45)));
      if(mix >= 1){ for(let x = 0; x < W; x++) px[row + x] = hz; continue; }
      const r = Math.floor(gy / T);
      for(let x = 0; x < W; x++){
        const gx = C.x + (x - W / 2) / f * t, c = Math.floor(gx / T), cx = Math.floor(c / N), cy = Math.floor(r / N), k = this.key(cx, cy);
        if(k !== lastKey){ lastKey = k; const ch = this.chunk(cx, cy); last = this.groundOf(ch); lastPit = pit && ch.pit; }
        if(!last){ px[row + x] = hz; continue; }
        const lx = Math.floor(gx) - cx * N * T, ly = Math.floor(gy) - cy * N * T;
        let col = last[ly * N * T + lx];
        if(lastPit?.[ly * N * T + lx]) col = this.sunk(x, t, vy, dyc, gx, gy, pit);
        px[row + x] = mix ? pack((col & 255) * (1 - mix) + haze[0] * mix, (col >> 8 & 255) * (1 - mix) + haze[1] * mix, (col >> 16 & 255) * (1 - mix) + haze[2] * mix) : col;
      }
    }
    this.g.putImageData(this.img, 0, 0);
    this.drawThings();
    FWORLD.over(this.g);
  },

  // ----- Puddles and lakes, sunk into the ground -----
  // The water (the water-coloured pixels of your water tiles; the shore stays up on the ground) lies pitDepth
  // pixels down, with your pit wall picture (16 × 8) on the sides going down. A view ray that reaches the ground
  // over water goes on down: if it meets the far side's wall on the way, that's what it sees (the wall's pixel at
  // that depth); else the water down at the bottom.
  pitDepth: 8,
  pitPx(){
    if(this.pics.pitPx) return this.pics.pitPx;
    const i = this.pics.pitImg ||= Object.assign(new Image(), {src: SPRITES.pitWall}); if(!i.complete || !i.naturalWidth) return null;
    const c = document.createElement('canvas'); c.width = 16; c.height = 8; const g = c.getContext('2d'); g.drawImage(i, 0, 0);
    return this.pics.pitPx = new Uint32Array(g.getImageData(0, 0, 16, 8).data.buffer);
  },
  sunk(x, t0, vy, dyc, gx0, gy0, pit){
    const T = this.T, N = this.CH, D = this.pitDepth, ax = (x - this.W / 2) / this.camF, ay = this.camPitch, C = this.cam;
    const fy = dyc * Math.sin(ay) + Math.cos(ay), t1 = t0 + D / -vy;
    // (where the ray is at t: C.x + ax * t, C.y - fy * t; worked out in place, for every pixel of water)
    const steps = Math.min(32, Math.max(2, Math.ceil(Math.hypot(ax, fy) * (t1 - t0))));
    let py = Math.floor(gy0), ta = t0;
    for(let k = 1; k <= steps; k++){
      const tb = t0 + (t1 - t0) * k / steps, by = C.y - fy * tb;
      if(this.pitAt(C.x + ax * tb, by)){ py = Math.floor(by); ta = tb; continue; }
      // The wall: find where the ray meets it (a few halvings), then that pixel of your picture.
      let lo = ta, hi = tb;
      for(let n = 0; n < 4; n++){ const m = (lo + hi) / 2; if(this.pitAt(C.x + ax * m, C.y - fy * m)) lo = m; else hi = m; }
      const hx = C.x + ax * hi, hy = C.y - fy * hi, depth = (hi - t0) * -vy, v = Math.min(7, Math.max(0, Math.floor(depth / D * 8)));
      const u = Math.floor(hy) !== py ? Math.floor(hx) : Math.floor(hy), p = pit[v * 16 + ((u % 16) + 16) % 16];
      const dark = 1 - 0.25 * depth / D;   // (a little darker further down)
      return (0xff000000 | ((p >> 16 & 255) * dark) << 16 | ((p >> 8 & 255) * dark) << 8 | ((p & 255) * dark)) >>> 0;
    }
    // The water at the bottom.
    const wx = C.x + ax * t1, wy = C.y - fy * t1, cx = Math.floor(wx / T / N), cy = Math.floor(wy / T / N), ground = this.groundOf(this.chunk(cx, cy));
    if(!ground) return 0xff000000;
    return ground[(Math.floor(wy) - cy * N * T) * N * T + (Math.floor(wx) - cx * N * T)];
  },

  // Everything standing on the ground, farthest first: trees, rocks, flowers and pebbles, Workers, logs, finds.
  // Each is its picture, as big as it is that far away, its feet on the ground; things far away fade into the
  // haze. Then the progress bars over trees and rocks (at their own size). Remembers where Workers and finds
  // are on screen, for taps.
  drawThings(){
    const g = this.g, P = this.pics, F = CFG.forest, list = [], fog = this.fog;
    g.imageSmoothingEnabled = false;
    const add = (x, y, h, pic, w, ph, extra) => {   // pic (w × ph art pixels) standing at (x, y), h up
      const p = this.proj(x, y, h); if(!p || p.d > (extra?.far ? fog * 1.8 : fog) || Math.abs(p.x - this.W / 2) > this.W * (extra?.far ? 2 : 1)) return null;
      const o = {p, pic, w, ph, ...extra}; list.push(o); return o;
    };
    // Trees, stumps and rocks.
    for(const t of this.trees){
      if(t.rock && t.stump) continue;
      const pic = t.bush ? this.bit('bush') : t.rock ? this.bit('rock') : FWORLD.seasonPic(P[(t.stump ? 'stump_' : 'tree_') + (t.kind || 'oak')] || (t.stump ? P.stump : P.tree), !t.stump);
      const w = pic?.naturalWidth ?? pic?.width, h = pic?.naturalHeight ?? pic?.height;
      if(!w || pic.complete === false) continue;
      add(t.x + (t.shake > 0 ? (t.shake > 0.075 ? 1 : -1) : 0), t.y, 0, pic, w, h, {tree: t, scale: t.big ? CFG.forestWorld.bigTrees.scale : 1});
    }
    // Standing decorations (flowers and pebbles) on the chunks near the camera.
    const cam = this.cam, T = this.T, N = this.CH, cr = Math.floor(cam.y / T), cc = Math.floor(cam.x / T);
    for(let r = cr - 30; r <= cr - 1; r++) for(let c = cc - 20; c <= cc + 20; c++){
      const ch = this.chunks.get(this.key(Math.floor(c / N), Math.floor(r / N))); if(!ch) continue;
      const d = ch.decor[(r - ch.cy * N) * N + (c - ch.cx * N)];
      if(d < 0 || this.flatDecor.includes(d)) continue;
      const pic = this.decorPic(d, r, c); if(pic) add(c * T + 8, r * T + 13, 0, pic, pic.width, pic.height);
    }
    // Workers (drawn into a little picture of their own first: body, face, axe, chat bubble, "z").
    for(const w of this.workers) if(w.placed){ const pic = this.workerPic(w); add(w.x + (w.shake > 0 ? Math.round(Math.sin(w.shake * 80)) : 0), w.y, w.z || 0, pic, pic.width, pic.height, {worker: w}); }
    // Logs (flying in an arc out of the stump, then a little bounce) and finds (bobbing).
    for(const l of this.logs){
      const pic = this.itemPic(l.item || Object.keys(F.gives)[0]); if(!pic) continue;
      const p = Math.min(1, l.t / F.logFly), q = Math.min(1, Math.max(0, (l.t - F.logFly) / 0.2));
      add(l.sx + (l.x - l.sx) * p, l.sy + (l.y - l.sy) * p, Math.sin(Math.PI * p) * 12 + Math.sin(Math.PI * q) * 3, pic, pic.naturalWidth, pic.naturalHeight);
    }
    for(const f of this.forage || []){
      const pic = this.itemPic(f.item); if(!pic) continue;
      add(f.x, f.y, 1 + Math.sin(f.t * 3), pic, 9, 8, {find: f, alpha: Math.min(1, f.t / 0.3)});
    }
    FYOU.draw(add);
    FWORLD.things(add);   // (landmarks, the camp, animals, sparkles)
    list.sort((a, b) => b.p.d - a.p.d);
    this.hits = [];
    // Whoever the camera follows is never hidden: anything in front of them, over them on screen, is see-through.
    const fw = this.eye(), fp = fw && this.proj(fw.x, fw.y, 0), S2 = CFG.workerSprite;
    const front = fp && {x0: fp.x - S2.w / 2, x1: fp.x + S2.w / 2, y0: fp.y - S2.h, y1: fp.y}, sway = FWORLD.sway();
    for(const o of list){
      // Things scale with the distance (as big as they'd look from there); Workers always keep their own pixel
      // size, wherever they stand.
      const {p, pic, w, ph} = o, k = o.worker || o.fixed ? 1 : p.k * (o.scale || 1), sw = w * k, sh = ph * k, x0 = Math.round(p.x - sw / 2), y0 = Math.round(p.y - sh);
      const covers = front && !o.worker && !o.keep && p.d < fp.d - 6 && x0 < front.x1 && x0 + sw > front.x0 && y0 < front.y1 && y0 + sh > front.y0;
      // (Far away things fade into the haze; landmarks stay faintly there, further off than the rest.)
      const fade = Math.min(1, Math.max(0, (fog - p.d) / (fog * 0.3)));
      g.globalAlpha = (o.alpha ?? 1) * (covers ? 0.35 : 1) * (o.far ? Math.max(fade, 0.45 * Math.min(1, Math.max(0, (fog * 1.8 - p.d) / (fog * 0.5)))) : fade);
      const rw = Math.max(1, Math.round(sw)), rh = Math.max(1, Math.round(sh)), s = o.tree && !o.tree.rock && sway ? sway(o.tree) : 0;
      if(s) g.setTransform(1, 0, s, 1, -s * (y0 + rh), 0);   // (in the wind: the tree leans, its foot staying put)
      if(o.flip){ g.save(); g.translate(x0 + rw, y0); g.scale(-1, 1); g.drawImage(pic, 0, 0, rw, rh); g.restore(); }
      else g.drawImage(pic, x0, y0, rw, rh);
      if(s) g.setTransform(1, 0, 0, 1, 0, 0);
      if(o.tree && !o.tree.stump && g.globalAlpha > 0.2) this.hits.push({tree: o.tree, x0: x0 + sw * 0.1, y0, x1: x0 + sw * 0.9, y1: y0 + sh + 2, d: p.d});
      if(o.boss) this.hits.push({boss: true, x0, y0, x1: x0 + sw, y1: y0 + sh, d: p.d});
      if(o.tap) this.hits.push({tap: o.tap, far: o.far, x0: x0 - 2, y0: y0 - 2, x1: x0 + rw + 2, y1: y0 + rh + 2, d: p.d});
      if(o.worker) this.hits.push({worker: o.worker, x0, y0, x1: x0 + sw, y1: y0 + sh, d: p.d});
      if(o.find) this.hits.push({find: o.find, x0: x0 - 3, y0: y0 - 3, x1: x0 + sw + 3, y1: y0 + sh + 3, d: p.d});
    }
    g.globalAlpha = 1;
    // Progress bars (at their own size, over the top of the tree or rock).
    const Pb = CFG.progressBar, R = F.rockBar, barAt = (t, h) => this.proj(t.x, t.y, h);
    const busy = new Set(this.workers.filter(c => c.target && !c.target.rock && c.chop > 0).map(c => c.target)), mine = FYOU.here() && !FYOU.me.route && !FYOU.isBoss(FYOU.target) ? FYOU.target : null;
    if(mine && !mine.rock) busy.add(mine);
    if(P.bar?.complete && P.barFull?.complete) for(const t of busy){
      const at = barAt(t, F.treeH * (t.big ? CFG.forestWorld.bigTrees.scale : 1) + 2); if(!at) continue;
      const left = Pb.segments - Math.round(Math.min(1, this.chopped(t) / this.chopTime(t)) * Pb.segments);
      const x = Math.round(at.x - Pb.width / 2), y = Math.max(1, Math.round(at.y - Pb.height));   // (a tall tree close by: at the top of the view)
      if(t === mine) this.flashBar(g, x, y, Pb.width, Pb.height);
      g.drawImage(P.bar, x, y, Pb.width, Pb.height);
      const bw = left ? Pb.first + Pb.pitch * left : 0;
      if(bw) g.drawImage(P.barFull, 0, 0, bw, P.barFull.naturalHeight, x, y, bw, Pb.height);
    }
    if(P.rockBar?.complete && P.rockBarFull?.complete) for(const t of this.trees){
      if(!t.rock || t.stump || !(t.hits > 0 || this.workers.some(c => c.target === t && c.chop > 0) || t === mine)) continue;
      const at = barAt(t, 18); if(!at) continue;
      const left = F.rockHits - (t.hits || 0), x = Math.round(at.x - R.width / 2), y = Math.round(at.y - R.height);
      g.drawImage(P.rockBar, x, y);
      if(left) g.drawImage(P.rockBarFull, 0, 0, R.first + R.pitch * left, R.height, x, y, R.first + R.pitch * left, R.height);
    }
    for(const b of this.doneBars){
      const at = barAt(b, b.rock ? 18 : F.treeH * (b.big ? CFG.forestWorld.bigTrees.scale : 1) + 2); if(!at) continue;
      const shake = b.t < 0.35 ? [1, -1, 1, -1, 0][Math.floor(b.t / 0.07)] || 0 : 0;
      g.globalAlpha = b.t < Pb.hideAfter ? 1 : Math.max(0, 1 - (b.t - Pb.hideAfter) / 0.3);
      if(b.rock) g.drawImage(P.rockBar, Math.round(at.x - R.width / 2) + shake, Math.round(at.y - R.height));
      else g.drawImage(P.bar, Math.round(at.x - Pb.width / 2) + shake, Math.round(at.y - Pb.height), Pb.width, Pb.height);
      g.globalAlpha = 1;
    }
  },
  // The bar of what you're chopping: a gold glow round it while a tap is a strong one (see FYOU).
  flashBar(g, x, y, w, h){ if(!FYOU.flash()) return; g.fillStyle = '#fff6c0'; g.fillRect(x - 3, y - 3, w + 6, h + 6); g.fillStyle = '#ffb81a'; g.fillRect(x - 2, y - 2, w + 4, h + 4); },
  // How far a tree is chopped (seconds): a big one by everyone together, else by the Worker on it or by you.
  chopped(t){ return t.big ? t.prog || 0 : this.workers.reduce((n, w) => w.target === t ? Math.max(n, w.chop) : n, t.cut || 0); },
  itemPic(id){ const key = 'item_' + id; if(!this.pics[key]){ const it = itemOf(id); if(!it) return null; this.pics[key] = Object.assign(new Image(), {src: it.icon}); } const i = this.pics[key]; return i.complete && i.naturalWidth ? i : null; },
  // A Worker as one picture: their body and face (the same pictures as in the mine), the axe in their hand, a
  // chat bubble while chatting, and a little "z" when they're tired. Their feet at the bottom middle.
  workerPic(w){
    const S2 = CFG.workerSprite, padX = 12, padY = 10, c = w.pic ||= Object.assign(document.createElement('canvas'), {width: S2.w + padX * 2, height: S2.h + padY});
    const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); g.imageSmoothingEnabled = false;
    const rec = WORKERINFO.rec(w.wi ?? 0, 'forest'); w.color = rec.look ?? 0; w.face = faceOf(rec);   // (their colour and face)
    const body = this.pics['w_' + w.facing + w.color], face = this.pics.faces?.[w.face], x = padX, y = padY;
    if(body?.complete) g.drawImage(body, x, y);
    const [fx, fy] = S2.faceAt[w.facing] || S2.faceAt.stand;
    if(face?.complete) g.drawImage(face, x + fx, y + fy);
    if(w.mode === 'talk' && w.t % 1.2 < 0.7) chatBubble(g, x, y, w.facing);
    this.drawHeld(g, WORKERINFO.forestAxe(w.wi ?? 0), x, y, S2.w, S2.h, w.facing === 'left' ? 'left' : 'right');
    if(STAMINA.of(w.wi ?? 0) <= 0){
      const zy = y - 6 - Math.round((performance.now() / 300) % 3);
      g.fillStyle = '#9fc0ff'; g.fillRect(x + S2.w - 4, zy, 4, 1); g.fillRect(x + S2.w - 2, zy + 1, 1, 1); g.fillRect(x + S2.w - 3, zy + 2, 1, 1); g.fillRect(x + S2.w - 4, zy + 3, 4, 1);
    }
    return c;
  },
  // Where (x, y) on the ground is on screen (for the "+1" floating up), in art pixels of the view.
  popAt(x, y, item){
    if(!this.open() || !this.canvas?.isConnected) return;
    const p = this.proj(x, y, 12); if(!p) return;
    popUp(this.canvas, p.x, p.y, item);
  },

  // A tree is chopped down: it stays a stump, its bar empties and fades, and 1 to 4 logs fly out of it
  // and land nearby (on ground someone can walk to). They still have to be picked up (pickUp).
  // Now and then a bird's nest or (rarely) a treasure chest comes out too (CFG.nest).
  fell(t){
    const F = CFG.forest, kind = this.kindOf(t), N = CFG.nest;
    const B = CFG.forestWorld.bigTrees;
    t.stump = true; t.by = null; t.by2 = null;
    SKILLS.add('woodcutting', CFG.logXp * kind.xp * (t.big ? B.xp : 1));   // Woodcutting xp for chopping it down
    this.doneBars.push({x: t.x, y: t.y, t: 0, big: t.big});
    this.drop(t, t.big ? B.drops : F.logDrops, kind.log);
    FWORLD.felled();   // (the region boss's bar)
    if(Math.random() < N.nestChance) this.drop(t, [1], 'birdNest');
    if(Math.random() < N.chestChance) this.drop(t, [1], 'chest');
  },

  // How many a tree or rock gives: 1, 2, 3 … with these chances (out of their total).
  roll(drops){
    let roll = Math.random() * drops.reduce((a, b) => a + b, 0);
    for(let i = 0; i < drops.length; i++){ roll -= drops[i]; if(roll < 0) return i + 1; }
    return 1;
  },
  // Things fly out of t (a felled tree or a broken rock) and land nearby: 1, 2, 3 or 4 of them, with the
  // chances in "drops" (out of their total). item = what they are (the id, e.g. 'oakLog' or 'rock').
  // They're all called logs in the code, but each remembers its item.
  drop(t, drops, item){
    const n = this.roll(drops);
    for(let i = 0; i < n; i++){
      let spot = this.chopSpot(t);
      for(let tries = 0; tries < 12; tries++){               // somewhere 10-22 pixels away, on walkable ground
        const angle = Math.random() * Math.PI * 2, d = 10 + Math.random() * 12;
        const x = Math.round(t.x + Math.cos(angle) * d), y = Math.round(t.y + 2 + Math.sin(angle) * d * 0.7);
        if(this.walkable(...this.tileOf(x, y))){ spot = {x, y}; break; }
      }
      this.logs.push({x: spot.x, y: spot.y, sx: t.x, sy: t.y - 4, t: OFFLINE.quiet ? 9 : 0, by: null, item});
    }
  },
  // One frame of work by a Worker on t, a tree or a rock. True once it's down.
  // A tree: chopSeconds of chopping (times speed), a little shake per swing; then it's felled.
  // A rock: a hit every rockGap seconds, the rock and who shaking on each; the last hit breaks it.
  work(who, t, dt, speed = 1){
    const F = CFG.forest;
    if(t.rock){
      const before = Math.floor(who.chop / F.rockGap);
      who.chop += dt;
      const hits = Math.min(F.rockHits, Math.floor(who.chop / F.rockGap));
      if(hits > before){ who.shake = 0.15; return this.hitRock(t); }
      return false;
    }
    if(t.big){   // a big tree: chopped together (both Workers add to one bar), slow for one alone
      t.seenNow = (t.seenNow || 0) + 1;
      const add = dt * speed * (t.pair >= 2 ? 1 : CFG.forestWorld.bigTrees.alone), was = t.prog || 0;
      t.prog = was + add; who.chop = t.prog;
      if(Math.floor(was / 0.5) !== Math.floor(t.prog / 0.5)){ who.shake = 0.15; t.shake = 0.15; }
      if(t.prog >= this.chopTime(t)){ this.fell(t); return true; }
      return false;
    }
    if(!who.chop && t.cut) who.chop = t.cut;                 // (you started on it)
    who.chop += dt * speed;
    if(Math.floor((who.chop - dt * speed) / 0.5) !== Math.floor(who.chop / 0.5)) who.shake = 0.15;   // a little shake per swing
    if(who.chop >= this.chopTime(t)){ this.fell(t); return true; }   // it stays a stump; its logs fly out
    return false;
  },

  // One hit on a rock (by anyone, or your tap): it shakes, cracks on the 2nd hit and breaks on the last,
  // leaving its grass tile and dropping Rocks. True when it breaks.
  hitRock(t){
    const F = CFG.forest;
    t.shake = 0.15; t.hits = (t.hits || 0) + 1;
    if(t.hits < F.rockHits) return false;
    t.stump = true; t.by = null;
    this.doneBars.push({x: t.x, y: t.y, t: 0, rock: true});   // its bar: empty, a shake, then it fades
    if(t.bush){ const kinds = REGION.current().forage; this.drop(t, F.bushDrops, kinds[randomInt(kinds.length)]); }   // a bush: forest finds
    else this.drop(t, F.rockDrops, F.rockGives);
    return true;
  },

  landed: l => l.t >= CFG.forest.logFly + 0.2,              // done flying and bouncing: it can be picked up

  // The nearest log on the ground that nobody is fetching (any = even if someone is), that who can walk to (or null).
  nearestLog(who, any = false){
    const free = this.logs.filter(l => (any || !l.by) && this.landed(l));
    if(!free.length) return null;
    const map = this.reach(...this.tileOf(who.x, who.y));
    let best = null, bestD = Infinity;
    for(const l of free){ const [r, c] = this.tileOf(l.x, l.y), d = map.at(r, c); if(d < bestD){ best = l; bestD = d; } }
    return best && bestD < Infinity ? {log: best, map} : null;
  },

  // Someone picked up a log: it goes to the inventory, with a "+1" floating up (the xp came with chopping the tree).
  pickUp(log){
    this.logs = this.logs.filter(l => l !== log);
    const item = log.item || Object.keys(CFG.forest.gives)[0];   // (an oak log, or a Rock)
    if(CFG.wood.some(l => l.id === item)){ if(!YARD.add(item, 1)) return; }   // (logs: only up to their cap)
    else gain(item, CFG.forest.gives[item] || 1);
    if(OFFLINE.quiet) return;
    renderInventory(); save();
    this.popAt(log.x, log.y, itemOf(item));
  },

  // You tapped the forest: what you're working on (a hit: see FYOU), the boss (join in), a find (picked up), a Worker
  // (their little window), a landmark, animal or visitor (its window), a tree or rock (off to chop it), or the ground
  // (walk there).
  tap(clientX, clientY){
    if(!this.ready || !this.canvas) return;
    const box = this.canvas.getBoundingClientRect(), x = (clientX - box.left) / box.width * this.W, y = (clientY - box.top) / box.height * this.H;
    const all = (this.hits || []).filter(h => x >= h.x0 && x <= h.x1 && y >= h.y0 && y <= h.y1).sort((a, b) => a.d - b.d);   // (the nearest first)
    const you = FYOU.here(), on = you && FYOU.target, fight = FWORLD.fight, tree = you && all.find(h => h.tree);
    if(on && all.some(h => h.tree === on || (h.boss && on === fight))) return FYOU.hit();
    if(you && fight && all.some(h => h.boss)) return FYOU.work(fight);
    let hit = all.find(h => !h.tree && !h.boss);
    if(hit?.far && tree && tree.d < hit.d) hit = null;       // (a landmark behind a tree)
    if(hit?.find) return FORAGE.take(hit.find);
    if(hit?.tap){ const b = box, sx = b.width / this.W; return hit.tap(new DOMRect(b.left + hit.x0 * sx, b.top + hit.y0 * sx, (hit.x1 - hit.x0) * sx, (hit.y1 - hit.y0) * sx)); }
    if(hit?.worker) return this.workerInfo(WORKERINFO.rec(hit.worker.wi, 'forest').id);
    if(this.infoFor){ this.infoFor = null; return SLOTPOP.close(); }
    if(tree) return FYOU.work(tree.tree);
    const spot = you && VIEW3D.unproject(this, x, y); if(spot) FYOU.go(spot.x, spot.y);
  },
  // A forest Worker's little window (tap them): their name, condition and axe, a button to equip one, and View
  // (the camera follows them). It sits by them, wherever they walk to. (infoFor: whose it is.)
  infoFor: null,
  workerInfo(id){
    const rec = ROSTER.byId(id), i = rec ? CREW.index(rec) : -1;
    if(!rec || rec.job !== 'forest'){ this.infoFor = null; return SLOTPOP.close(); }
    this.infoFor = id;
    const axe = WORKERINFO.forestAxe(i), forest = this;
    const anchor = {                                         // (the window's "button": where the Worker is on screen now)
      getBoundingClientRect(){
        const b = forest.canvas.getBoundingClientRect(), sx = b.width / forest.W, h = (forest.hits || []).find(o => o.worker && WORKERINFO.rec(o.worker.wi, 'forest').id === id);
        return h ? new DOMRect(b.left + h.x0 * sx, b.top + h.y0 * sx, (h.x1 - h.x0) * sx, (h.y1 - h.y0) * sx) : new DOMRect(b.left + b.width / 2 - 10, b.top + b.height / 2, 20, 20);
      },
      contains: t => t === forest.canvas, closest: () => null, isConnected: true,
    };
    SLOTPOP.custom(anchor, WORKERINFO.name('forest', i), `<div class="popin fwinfo">${STAMINA.html(i)}
      <p class="faxe">${axe ? `<img alt="" src="${axe.icon}"${iconSize(axe)}> ${esc(axe.name)}: ${AXEWEAR.left(i)} trees left` : 'No axe: not working'}</p>
      <div class="nestbtns">${UI.buy('faxelist', `${axe ? 'Axe' : 'Equip axe'}`, {value: `${i}`})}${UI.buy('fview', 'View', {value: `${id}`, off: this.viewId === id})}</div></div>`);
  },

  // ---- Forest workers (the Worker upgrade in woodcutting) ----
  workers: [],         // {x, y (feet), z (hop), mode: 'roam' | 'chop' | 'log' | 'talk' | 'leave', t, route, target, chop, shake, face, faceT, facing}

  stepWorkers(dt){
    const info = CFG.woodUpgrades[0], want = owned(info.id) - CREW.away('forest');
    while(this.workers.length < want) this.workers.push({mode: 'roam', t: 0, placed: false, chop: 0, shake: 0,
                                                         facing: 'stand'});
    while(this.workers.length > want){ const w = this.workers.pop(); if(w.target) this.unclaim(w.target, w); if(w.log) w.log.by = null; }
    const home = CREW.home('forest');
    this.workers.forEach((w, k) => { w.wi = home[k] ?? k; });   // (which forest Worker each one is: for their axe)
    this.chats(dt);                                          // (idle ones close together: a chat)
    for(const w of this.workers){
      if(!w.placed){ const near = this.workers.find(o => o.placed); Object.assign(w, this.randomDry(near ? {x: near.x, y: near.y} : this.focusSpot(), 3 * 16), {placed: true, route: null}); }
      w.shake -= dt;
      w.chatCool = (w.chatCool || 0) - dt;
      if(w.vz || w.z > 0){ w.vz -= CFG.bench.gravity * dt; w.z = Math.max(0, (w.z || 0) + w.vz * dt); if(!w.z) w.vz = 0; }   // (a hop: up and back down)
      const x0 = w.x;
      FWORLD.regroup(w, dt);                                    // (wandered off too far from the others: back to them)
      if(w.mode === 'roam' && FWORLD.pick(w)){}                // (something else to do: see FWORLD.pick)
      if(['chase', 'fish', 'rest', 'visit', 'guide', 'fight', 'regroup'].includes(w.mode)){ if(FWORLD.act(w, dt)) continue; }
      else if(w.mode === 'leave'){                                // nothing left nearby: on ahead with the others (see moveOn)
        if(this.follow(dt, w)){ if(this.moving?.leader === w) this.moving.arrived = true; w.mode = 'roam'; w.route = null; w.t = 0; }
      } else if(w.mode === 'log'){                            // fetching a log
        if(!this.logs.includes(w.log)){ w.mode = 'roam'; w.log = null; w.route = null; }
        else if(this.follow(dt, w)){ this.pickUp(w.log); w.log = null; w.mode = 'roam'; w.route = null; }
      } else if(w.mode === 'talk'){                          // chatting: facing the others, a few hops, then back to it
        w.t -= dt;
        for(let k = 0; k < w.hops.length; k++){ w.hops[k] -= dt; if(w.hops[k] <= 0 && w.hops[k] > -dt) this.hop(w); }
        if(w.t <= 0){ w.mode = 'roam'; w.t = 0; w.pause = 0.5; w.route = null; }
        continue;                                            // (they keep facing each other)
      } else if(w.mode === 'roam' && !WORKERINFO.forestAxe(w.wi)){   // no working axe: idle (see idle)
        w.idle = true; this.idle(w, dt);
      } else if(w.mode === 'roam'){
        w.t += dt;
        const found = this.logs.length && this.nearestLog(w);   // a log on the ground: go and pick it up
        if(found){ w.log = found.log; w.log.by = w; w.mode = 'log'; w.route = this.routeTo(found.map, w.log.x, w.log.y); continue; }
        if(w.t >= info.roamSeconds){                         // done roaming: off to the nearest free tree
          const map = this.reach(...this.tileOf(w.x, w.y));
          let best = null, bestD = Infinity;
          for(const t of this.trees) if(!t.stump && (t.big || t !== FYOU.target) && (!t.by || (t.big && !t.by2 && t.by !== w)) && (t.rock || FCREW.wants(this.kindOf(t)))){
            const spot = this.chopSpot(t, !!t.by), [r, c] = this.tileOf(spot.x, spot.y), d = map.at(r, c) - (t.big && (t.by || t === FYOU.target) ? 8 : 0) + FCREW.apart(w, t);   // (a big tree someone's on: go and help)
            if(d < bestD){ best = t; bestD = d; }
          }
          if(best && bestD < Infinity){
            const second = !!best.by; if(second) best.by2 = w; else best.by = w;
            w.target = best; w.mode = 'chop'; w.chop = 0; w.idle = false;
            const spot = this.chopSpot(best, second); w.route = this.routeTo(map, spot.x, spot.y);
          } else { w.idle = true; w.t = 0; }                // (nothing to chop: idle, looking again now and then)
        }
        if(w.mode === 'roam' && w.idle) this.idle(w, dt);
        else if(w.mode === 'roam' && (!w.route || this.follow(dt, w))){   // wander to a random spot, then another
          const spot = this.randomDry(w), map = this.reach(...this.tileOf(w.x, w.y));
          w.route = this.routeTo(map, spot.x, spot.y);
        }
      } else if(w.target){
        if(w.target.stump){ w.mode = 'roam'; w.t = 0; w.target = null; continue; }
        const axe = WORKERINFO.forestAxe(w.wi), t = w.target;
        if(!axe && !t.rock){ this.unclaim(t, w); w.target = null; w.mode = 'roam'; w.route = null; continue; }   // (their axe broke: they stop)
        // There: chop (or hit the rock): faster with a better axe, their mining power and speed, and a
        // chop boost; slower when they're tired (chopping uses up their condition, and wears their axe: see STAMINA).
        if(this.follow(dt, w) && this.work(w, t, dt, (axe?.chop || 1) * Math.max(0.2, 1 + (STATS.of('forest', w.wi, 'power') + STATS.of('forest', w.wi, 'speed')) / 100) * BOOSTS.mult('chop') * FWORLD.chopMult() * (t.rock ? 1 : STAMINA.use(w.wi, dt, this.kindOf(t))))){
          if(!t.rock) WTRAITS.count(WORKERINFO.rec(w.wi, 'forest'), 'trees');   // (see Lumberjack)
          w.target = null; w.mode = 'roam'; w.t = 0; w.route = null;
        }
      } else { w.mode = 'roam'; w.t = 0; }
      // Which body picture: left/right while walking that way, standing otherwise. It only switches
      // after the new way has lasted a moment, so a brief pause at a corner doesn't make it flicker.
      if(w.x !== x0) FWORLD.passBy(w);
      const want = w.x < x0 - 0.01 ? 'left' : w.x > x0 + 0.01 ? 'right' : 'stand';
      if(want === w.facing) w.turn = 0;
      else if((w.turn = (w.turn || 0) + dt) > 0.12){ w.facing = want; w.turn = 0; }
    }
  },

  // ---- Idle Workers: strolls, hops and chats (see CFG.forestLife.idle) ----
  hop(w){ if(!(w.z > 0)) w.vz = Math.sqrt(2 * CFG.bench.gravity * CFG.bench.hop); },
  // Standing about for a moment (now and then a hop), then a short stroll to a dry spot nearby.
  idle(w, dt){
    const L = CFG.forestLife.idle;
    if(w.pause > 0){ w.pause -= dt; if(Math.random() < dt * L.hopChance) this.hop(w); return; }
    if(w.route && !this.follow(dt, w)) return;
    if(w.route){ w.route = null; w.pause = L.pause[0] + Math.random() * (L.pause[1] - L.pause[0]); return; }   // (there: a pause)
    const [r0, c0] = this.tileOf(w.x, w.y), map = this.reach(r0, c0), spots = [], n = Math.ceil(L.stroll / 16);
    for(let r = r0 - n; r <= r0 + n; r++) for(let c = c0 - n; c <= c0 + n; c++)
      if(map.at(r, c) < Infinity && Math.hypot(c * 16 + 8 - w.x, r * 16 + 8 - w.y) <= L.stroll) spots.push([r, c]);
    if(!spots.length){ w.pause = 1; return; }
    const [r, c] = spots[randomInt(spots.length)];
    w.route = this.routeTo(map, c * 16 + 8 + randomInt(9) - 4, r * 16 + 8 + randomInt(9) - 4);
  },
  // Now and then: idle Workers standing close together (2 or more) turn to each other and chat.
  chatIn: 3,
  chats(dt){
    const L = CFG.forestLife.idle, range = ([a, b]) => a + Math.random() * (b - a);
    if((this.chatIn -= dt) > 0) return;
    this.chatIn = range(L.chatEvery);
    const free = this.workers.filter(w => w.placed && w.mode === 'roam' && w.idle && !(w.chatCool > 0));
    for(const a of free){
      const group = free.filter(b => Math.hypot(b.x - a.x, b.y - a.y) <= L.near);
      if(group.length < 2) continue;
      const mid = group.reduce((s, b) => s + b.x, 0) / group.length, t = range(L.talk);
      group.forEach((b, k) => Object.assign(b, {mode: 'talk', t, route: null, chatCool: t + range(L.cooldown),
        facing: b.x < mid || (b.x === mid && k === 0) ? 'right' : 'left', hops: [0, 1, 2].map(n => 0.3 + n * range([0.5, 0.9]) + Math.random() * 0.3)}));
      return;
    }
  },

  // An axe in someone's hand, drawn like the weapons in a boss fight in the mine: its handle at their side about
  // 3/4 of the way down (they're w × h art pixels at x, y), mirrored on the left side.
  itemPics: {},
  drawHeld(g, item, x, y, w, h, side){
    if(!item) return;
    const img = this.itemPics[item.id] ||= Object.assign(new Image(), {src: item.icon});
    if(!img.complete) return;
    const iw = item.iconW || 11, ih = item.iconH || 12, grip = 3, top = y + Math.round(h * 0.75) - ih;
    if(side === 'left'){ g.save(); g.translate(x + grip, top); g.scale(-1, 1); g.drawImage(img, 0, 0, iw, ih); g.restore(); }
    else g.drawImage(img, x + w - grip, top, iw, ih);
  },

};
for(const [name, src] of Object.entries({tree: CFG.forest.tree, stump: CFG.forest.stump,
                                         rock: CFG.forest.rock, rockCracked: CFG.forest.rockCracked, rockGrass: CFG.forest.rockGrass,
                                         rockBar: CFG.forest.rockBar.empty, rockBarFull: CFG.forest.rockBar.full,
                                         path: CFG.forest.pathTiles, thick: CFG.forest.thickTile, decor: CFG.forest.decorTiles,
                                         water: CFG.forest.waterTiles, corners: SPRITES.groundCorners,
                                         bar: CFG.progressBar.empty, barFull: CFG.progressBar.full})){
  const img = new Image(); img.src = src; FOREST.pics[name] = img;
}
FOREST.pics.forestBits = Object.assign(new Image(), {src: SPRITES.forestBits});   // (your bush, grass, rock and grass bits)
for(const facing of ['stand', 'left', 'right']) CFG.workerSprite.colors.forEach((bodies, n) => {   // every colour
  const img = new Image(); img.src = bodies[facing]; FOREST.pics['w_' + facing + n] = img;
});
FOREST.pics.faces = CFG.workerSprite.faces.map(src => { const img = new Image(); img.src = src; return img; });
// One tile of a ground patch (short grass or farm dirt) at (r, c), in quarters, from its 3×3 sheet: each quarter
// picks the edge, corner or middle tile by its neighbours (is(r, c): the same ground there?). Where both
// neighbours are the same but the one between them (diagonally) isn't, that quarter is an inside corner,
// from the corner tiles (corners: row 0 short grass, row 1 farm dirt; one tile per corner TL, TR, BR, BL).
export function groundTile(g, sheet, row, is, r, c, corners){
  const T = 16, Q = 8;
  for(const dy of [0, 1]) for(const dx of [0, 1]){
    const sx = dx ? 1 : -1, sy = dy ? 1 : -1, side = is(r, c + sx), updown = is(r + sy, c);
    if(side && updown && !is(r + sy, c + sx) && corners){
      const k = [[0, 3], [1, 2]][dx][dy];                    // TL 0, TR 1, BR 2, BL 3
      g.drawImage(corners, k * 17 + dx * Q, row * 17 + dy * Q, Q, Q, c * T + dx * Q, r * T + dy * Q, Q, Q);
      continue;
    }
    const tx = side ? 1 : dx * 2, ty = updown ? 1 : dy * 2;  // which of the 3×3 tiles
    g.drawImage(sheet, tx * 17 + dx * Q, ty * 17 + dy * Q, Q, Q, c * T + dx * Q, r * T + dy * Q, Q, Q);   // 17 = 16 + the 1-pixel gap
  }
}

// Every kind of tree (and its stump) recoloured from the oak's pictures: the leaves (green) and the bark (brown).
function treePics(){
  const hsl = (r, g, b) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0, h = !d ? 0 : mx === r ? 60 * (((g - b) / d) % 6) : mx === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
    return [(h + 360) % 360, s, l]; };
  const rgb = (h, s, l) => { const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
    return [f(0), f(8), f(4)].map(v => Math.round(Math.max(0, Math.min(1, v)) * 255)); };
  for(const [name, img] of [['tree', FOREST.pics.tree], ['stump', FOREST.pics.stump]]){
    const make1 = () => CFG.trees.forEach(kind => {
      const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      if(kind.leaves || kind.bark !== 1){
        const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
        for(let i = 0; i < p.length; i += 4){
          if(!p[i + 3]) continue;
          let [h, s, l] = hsl(p[i] / 255, p[i + 1] / 255, p[i + 2] / 255);
          if(s < 0.12) continue;                              // (outlines and greys stay)
          if(h > 60 && h < 170){ if(!kind.leaves) continue; h = kind.leaves[0]; s = Math.min(1, s * kind.leaves[1]); l = Math.min(0.95, l * kind.leaves[2]); }   // leaves
          else l = Math.min(0.95, l * kind.bark);            // bark
          [p[i], p[i + 1], p[i + 2]] = rgb(h, s, l);
        }
        g.putImageData(d, 0, 0);
      }
      FOREST.pics[name + '_' + kind.id] = c;
    });
    img.complete && img.naturalWidth ? make1() : img.addEventListener('load', make1, {once: true});
  }
}
treePics();

// ===== FISHING (the pond screen) =====
// A pond seen from above with 3 to 7 fish (triangles) swimming around. Tap a fish to start catching
// it: its bar starts at 1 segment and drains if you stop tapping; keep tapping until it's full to catch
// it (+1 Fish in the inventory). Fishing only happens while you're here; the mine keeps going underneath.
