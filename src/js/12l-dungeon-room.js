import {CFG, SPRITES, spriteCut} from './00-settings.js';
import {ROSTER, faceOf, randomInt} from './01-basics.js';
import {SLIMES} from './05-mine-helpers.js';
import {make} from './10-items-pictures.js';
import {workerPicture} from './12-gacha.js';
import {DUNGEON} from './12m-dungeon.js';
import {DGBOSS} from './12m1-dungeon-bosses.js';
import {DGEVENT} from './12m2-dungeon-events.js';
// ----- THE DUNGEON ROOM (drawn in the Dungeon window) -----
// A little blocky 3D room seen from above at an angle, laid out as your layouts say (see CFG.dungeon.layouts):
// walls are full blocks with your wall and floor tiles, the floor just its top, torches stand on their tiles,
// the carpet lies over its tiles. The openings in the top row are the ways out, the one in the bottom row the way in.
// The party comes in through the bottom doorway and stands on the lower floor row; the enemies come in through
// the top doorway and stand on the upper floor row. Everyone is a flat picture standing upright, with a health
// bar above it (the party: front row nearer the enemies, back row behind). An attack is a quick dash towards the
// target and back, with the damage popping up (a crit: a longer dash and a shake). Walking, they hop a little. Going deeper,
// the party walks out at the top, the room slides away for the next one, and everyone walks in again. A candle
// (torch) stands on each T tile, against the wall beside it.
// Drag on the room to turn it around (left / right) or tilt it (up / down; never below the floor).
export const DGROOM = {
  W: 184, H: 162,                   // the drawing's size in art pixels
  T: 16,                            // a block's size (your pictures are 16×16)
  zoom: 1.12,                       // the room drawn this much bigger (the people and numbers stay their own size)
  // The layout shown (see CFG.dungeon.layouts; it changes to the next room's halfway through the rooms swapping).
  mapId: 'hall',
  get map(){ return CFG.dungeon.layouts[this.mapId] || CFG.dungeon.layouts.hall; },
  get rows(){ return this.map.length; }, get mid(){ return this.map[0].length / 2; },   // (mid: the middle column)
  // The openings in a row (runs of not-wall, not-nothing): the middle of each, as a column (+0.5 = its middle).
  openings(row){ const out = []; let a = -1; [...row + '#'].forEach((ch, k) => { const open = ch !== '#' && ch !== ' '; if(open && a < 0) a = k; if(!open && a >= 0){ out.push({col: (a + k) / 2, from: a, to: k - 1, carpet: row[a] === 'R'}); a = -1; } }); return out; },
  exitsNow(){ return this.openings(this.map[0]); },
  entrance(){ return this.openings(this.map[this.rows - 1])[0]?.col ?? this.mid; },
  // The floor columns of row r (inside the walls).
  floorCols(r){ return [...this.map[r]].map((ch, k) => ch !== '#' && ch !== ' ' ? k : -1).filter(k => k >= 0); },
  // Showing the run's room (once the old one has slid away).
  syncMap(){ const R = DUNGEON.run; if(!R) return; if(!this.swap || this.clock - this.swap.t0 >= this.swapTime * 500) this.mapId = DUNGEON.layout(R); },
  chestT: 0,                        // when the chest fell (a floor cleared: it drops onto the middle, with a bounce)
  yaw: Math.PI / 4, pitch: 0.85,    // turned 45°, looking down at ~49° (changed by dragging)
  pitchMin: 0.26, pitchMax: 1.45,   // ~15° (never from below the floor) to ~83° (nearly straight down)
  walkTime: 1.4,                    // seconds to walk in (or out)
  swapTime: 0.9,                    // seconds for the room to slide away and the next one to slide in
  swapTurn: Math.PI / 2,            // how far each room turns as it goes / comes (a quarter turn)
  hopHeight: 3, hops: 5,            // walking: little hops (art pixels high; how many on the way)
  dashTime: 0.32,                   // seconds for an attack's dash, there and back
  clock: 0,                         // the room's own clock (ms): runs while the window is open, faster when fast-forwarding
  canvas: null, g: null, tex: null, pics: new Map(), walk: new WeakMap(), dashes: new WeakMap(), flashes: new WeakMap(), spot: new WeakMap(),

  // The canvas (made once, kept between redraws of the window), with dragging to turn it.
  // A new size (full screen): the canvas and what's drawn into it.
  resize(W, H){
    if(W === this.W && H === this.H) return;
    this.W = W; this.H = H;
    const c = this.canvas; if(!c) return;
    c.width = W; c.height = H; c.style.width = `calc(${W}*var(--sp))`; c.style.height = `calc(${H}*var(--sp))`;
  },
  view(){
    if(this.canvas) return this.canvas;
    const c = this.canvas = make('canvas', 'droom', {width: this.W, height: this.H});
    c.style.width = `calc(${this.W}*var(--sp))`; c.style.height = `calc(${this.H}*var(--sp))`;
    this.g = c.getContext('2d');
    this.tex = new Image(); this.tex.src = SPRITES.dungeonBlock;
    let drag = null;
    c.addEventListener('pointerdown', e => { drag = {x: e.clientX, y: e.clientY}; c.setPointerCapture(e.pointerId); e.preventDefault(); });
    c.addEventListener('pointermove', e => {
      if(!drag) return;
      const k = 3 / c.getBoundingClientRect().width;   // a drag across the whole room = about half a turn
      this.yaw -= (e.clientX - drag.x) * k;
      this.pitch = Math.min(this.pitchMax, Math.max(this.pitchMin, this.pitch + (e.clientY - drag.y) * k));
      drag = {x: e.clientX, y: e.clientY};
    });
    for(const ev of ['pointerup', 'pointercancel']) c.addEventListener(ev, () => { drag = null; });
    return c;
  },

  // A picture (data URL) as an image, loaded once.
  img(src){
    if(!src) return null;
    if(!this.pics.has(src)){ const i = new Image(); i.src = src; this.pics.set(src, i); }
    const i = this.pics.get(src); return i.complete && i.naturalWidth ? i : null;
  },
  // A Worker's standing picture (body and face), once it's been made.
  workerImg(look, face = 0){
    const key = 'w' + look + ':' + face;
    if(!this.pics.has(key)){ this.pics.set(key, null); workerPicture(look, face).then(src => { const i = new Image(); i.src = src; this.pics.set(key, i); }); }
    const i = this.pics.get(key); return i && i.complete && i.naturalWidth ? i : null;
  },

  // Where everyone stands, in grid cells (column, row; 0.5 = the middle of a cell): the last two floor rows for the
  // party (front row, then back row), row 1 for the enemies, spread over columns 1-5.
  spots(n){
    const cols = this.floorCols(Math.floor(this.rows / 2)), a = cols[0] ?? 1, w = cols.length || 5;
    if(w >= 5) return [[2], [1, 3], [1, 2, 3], [0, 1, 3, 4], [0, 1, 2, 3, 4]][Math.min(5, n) - 1].map(k => a + k + (w - 5) / 2);
    return Array.from({length: n}, (_, k) => a + w * (k + 0.5) / n - 0.5);   // (a narrow room: spread over its width)
  },
  home(list, i, party){
    if(!party) return {x: this.spots(list.length)[i] + 0.5, z: 1.5};
    // The party: the front row one floor row up from the back row (each row spread out on its own).
    const row = list[i].row === 'back' ? 'back' : 'front', same = list.filter(m => (m.row === 'back' ? 'back' : 'front') === row);
    return {x: this.spots(same.length)[same.indexOf(list[i])] + 0.5, z: this.rows - (row === 'back' ? 1.5 : 2.5)};
  },
  // Start a walk in (party: through the bottom doorway; else the enemies through the top one), now or at 'at'.
  // Returns when the last one is in place.
  walkIn(list, party, at = this.clock){
    list.forEach((a, i) => { const w = {t0: at + i * 180, party}, old = this.walk.get(a);
      if(old?.out) old.then = w; else this.walk.set(a, w); });   // (someone walking out first: in after that)
    return at + (list.length - 1) * 180 + this.walkTime * 1000;
  },
  // Going deeper: the party walks out through the top doorway, the room slides away and the next one slides in,
  // then the party walks in at the bottom and the new enemies at the top. Returns when everyone's in place.
  nextFloor(R, chest = true){
    const now = this.clock + (chest ? this.goneTime * 1000 : 0);   // (first the chest turns into sparkles, see gone())
    this.gone = chest ? {t0: this.clock, motes: null} : null;
    R.party.forEach((m, i) => this.walk.set(m, {t0: now + i * 180, party: true, out: true}));
    this.chestT = 0; this.sparks = [];
    const swap = now + (R.party.length - 1) * 180 + this.walkTime * 1000;
    this.swap = {t0: swap};
    const back = swap + this.swapTime * 1000;
    return Math.max(this.walkIn(R.party, true, back), this.walkIn(R.enemies, false, back));
  },
  swap: null,
  // Continuing: the chest quickly turns white, pops into a few sparkles that hover around it for a second, and
  // then they fly into the party (who flash as they arrive). Seconds: white, hovering, flying.
  // The chest going: white (goneTimes[0]), sparkles spreading out and hovering (goneTimes[1]), then flying to the
  // party one after another (goneStagger seconds apart, each taking goneTimes[2]). goneSpread: how far apart.
  goneTimes: [0.22, 1, 0.5], goneMotes: 7, goneStagger: 0.14, goneSpread: 24,
  get goneTime(){ return this.goneTimes.reduce((a, b) => a + b) + this.goneStagger * (this.goneMotes - 1) + 0.1; },
  gone: null, heads: new WeakMap(), white: null,   // (white: the chest as a white silhouette)
  dash(from, to, crit = false){
    this.dashes.set(from, {to, t0: this.clock, crit}); this.flashes.set(to, this.clock + this.dashTime * 500);
    if(crit) this.shakeT = this.clock + this.dashTime * 400;   // (a crit: the room shakes as it lands)
  },
  // The boss's slam: a dash into the middle of the party and a big shake.
  slam(boss){ const mid = {}; this.spot.set(mid, {x: this.entrance(), z: this.rows - 2.2}); this.dash(boss, mid, true); this.shakeT = this.clock + this.dashTime * 400; },
  shakeT: -1e9,
  // Numbers popping up over someone (damage, crits, heals, BLOCK), rising and fading: kind = hit / crit / hurt / heal / block.
  pops: [],
  pop(who, text, kind){ this.pops.push({who, text: String(text), kind, t0: this.clock + (kind === 'heal' ? 0 : this.dashTime * 400)}); },
  popColors: {hit: '#ffffff', crit: '#ffd84a', hurt: '#ff6a6a', heal: '#7dff7a', block: '#9fd8ff'},

  // Someone's spot right now (walking in, dashing, or standing at home).
  where(a, list, i, party, now){
    const home = this.home(list, i, party), w = this.walk.get(a);
    let p = home, alpha = 1, hop = 0;
    const lerp = (a, b, f) => ({x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f});
    const t = w && (now - w.t0) / (this.walkTime * 1000);
    if(w && t > 0 && t < 1) hop = Math.abs(Math.sin(t * Math.PI * this.hops)) * this.hopHeight;   // (little hops on the way)
    if(w?.out){
      // walking out: home → the top doorway → outside (then waiting there, unseen, to walk in again)
      const ex = this.exitsNow(), x = (ex[DUNGEON.run?.exitAt ?? 0] || ex[0])?.col ?? this.mid, door = {x, z: 0.5}, out = {x, z: -0.5};
      if(t >= 1){ if(w.then) this.walk.set(a, w.then); p = out; alpha = 0; }
      else { p = t <= 0 ? home : t < 0.5 ? lerp(home, door, t * 2) : lerp(door, out, (t - 0.5) * 2); alpha = Math.min(1, Math.max(0, (1 - t) * 3)); }
    } else if(w){
      if(t >= 1) this.walk.delete(a);
      else {
        // outside the doorway → in the doorway → home
        const x = party ? this.entrance() : this.exitsNow()[0]?.col ?? this.mid;
        const out = {x, z: party ? this.rows + 0.5 : -0.5}, door = {x, z: party ? this.rows - 0.5 : 0.5};
        p = t <= 0 ? out : t < 0.5 ? lerp(out, door, t * 2) : lerp(door, home, (t - 0.5) * 2);
        alpha = Math.min(1, Math.max(0, t * 3));
      }
    }
    const d = this.dashes.get(a);
    if(d){
      const t = (now - d.t0) / (this.dashTime * 1000);
      if(t >= 1) this.dashes.delete(a);
      else {
        const to = this.spot.get(d.to), f = (t < 0.4 ? t / 0.4 : 1 - (t - 0.4) / 0.6) * (d.crit ? 0.9 : 0.7);   // quick out (70% of the way; a crit 90%), slower back
        if(to) p = {x: p.x + (to.x - p.x) * f, z: p.z + (to.z - p.z) * f};
      }
    }
    this.spot.set(a, p);   // (for whoever dashes at them)
    return {p, alpha, hop};
  },

  // Draw the room (every frame while the window is open).
  draw(){
    const c = this.canvas; if(!c || !c.isConnected) return;
    const g = this.g, T = this.T, now = this.clock, R = DUNGEON.run;
    this.syncMap();
    g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false;
    g.fillStyle = '#0b0a10'; g.fillRect(0, 0, this.W, this.H);
    // Changing rooms: the old one slides down, turns and fades; the new one comes down from above, turning in
    // (a quarter turn each way, ending at the angle you had).
    let slide = 0, roomA = 1, spin = 0;
    if(this.swap){
      const f = (now - this.swap.t0) / (this.swapTime * 1000), ease = x => x * x * (3 - 2 * x), turn = this.swapTurn;
      if(f >= 1) this.swap = null;
      else if(f > 0){
        if(f < 0.5){ const e = ease(f * 2); slide = e * this.H * 0.6; roomA = 1 - e; spin = e * turn; }
        else { const e = ease((f - 0.5) * 2); slide = -(1 - e) * this.H * 0.6; roomA = e; spin = -(1 - e) * turn; }
      }
    }
    // The floor's theme (its block colours): the old room keeps its own until it's gone.
    const shown = R ? R.floor - (this.swap && now - this.swap.t0 < this.swapTime * 500 ? 1 : 0) : 1;
    const theme = DUNGEON.theme(Math.max(1, shown)), tex = this.texFor(theme), extras = this.texFor(theme, 'extras');
    // The camera: turned and tilted by dragging.
    this.SC = 1;
    const yaw = this.yaw, pitch = this.pitch, Z = this.zoom;
    const cy = Math.cos(yaw + spin), sy = Math.sin(yaw + spin), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const cell = (cx, cz) => ({x: cx * T - this.mid * T, z: cz * T - this.rows / 2 * T});   // a grid spot → room position (the middle at 0)
    const fx = 0, fy = 8;
    const shake = now < this.shakeT + 160 && now > this.shakeT - 90 ? () => randomInt(5) - 2 : () => 0;
    const ox = this.W / 2 + fx + shake(), oy = Math.round(this.H / 2 + fy + slide) + shake();
    // A point in the room (x, z across the floor, y up; the room's middle at 0) → on screen, and how near it is.
    const proj = (x, y, z) => { const xr = x * cy - z * sy, zr = x * sy + z * cy; return {x: ox + xr * Z, y: oy + (zr * sp - y * cp) * Z, d: zr * cp + y * sp}; };
    // One face: your 16×16 picture (sx, sy on the sheet) stretched onto the face from corner P along U and V,
    // then shaded (0 = as drawn, more = darker: the floor and the sides a bit darker than the tops, so you
    // can tell them apart).
    const face = (sx, sy2, P, U, V, shade = 0, src = tex) => {
      if(!src) return;
      const a = proj(...P), b = proj(P[0] + U[0], P[1] + U[1], P[2] + U[2]), d = proj(P[0] + V[0], P[1] + V[1], P[2] + V[2]);
      g.setTransform((b.x - a.x) / T, (b.y - a.y) / T, (d.x - a.x) / T, (d.y - a.y) / T, a.x, a.y);
      g.drawImage(src, sx, sy2, T, T, -0.3, -0.3, T + 0.6, T + 0.6);   // (a little bigger: no gaps between faces)
      if(shade){ g.fillStyle = `rgba(8,6,16,${shade})`; g.fillRect(-0.3, -0.3, T + 0.6, T + 0.6); }
      g.setTransform(1, 0, 0, 1, 0, 0);
    };
    const wall = (r, col) => this.map[r]?.[col] === '#';
    // The floor first (it's flat at the bottom: everything else is on top of it).
    g.globalAlpha = roomA;
    this.map.forEach((row, r) => [...row].forEach((ch, col) => {
      if(ch === '#' || ch === ' ') return; const {x, z} = cell(col, r);
      face(0, 0, [x, 0, z], [T, 0, 0], [0, 0, T], 0.3);   // (your floor tile)
    }));
    // The carpet: your rug over the R tiles (stretched to fit them all).
    const rt = []; this.map.forEach((row, r) => [...row].forEach((ch, col) => { if(ch === 'R') rt.push([col, r]); }));
    const rug = rt.length && this.rug(extras, Math.max(...rt.map(t => t[0])) - Math.min(...rt.map(t => t[0])) + 1, Math.max(...rt.map(t => t[1])) - Math.min(...rt.map(t => t[1])) + 1);
    if(rug){
      const tl = cell(Math.min(...rt.map(t => t[0])), Math.min(...rt.map(t => t[1]))), W2 = rug.width, H2 = rug.height;
      const a = proj(tl.x, 0, tl.z), b = proj(tl.x + W2, 0, tl.z), d = proj(tl.x, 0, tl.z + H2);
      g.setTransform((b.x - a.x) / W2, (b.y - a.y) / W2, (d.x - a.x) / H2, (d.y - a.y) / H2, a.x, a.y);
      g.drawImage(rug, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0);
    }
    // The floor's hazard, on the floor: spikes in front of the front row, green pools by the back row.
    const hz = R && R.phase === 'fight' && R.hazard;
    if(hz === 'spikes' || hz === 'poison'){
      const z = hz === 'spikes' ? this.rows - 2.5 : this.rows - 1.5;
      for(const col of this.floorCols(Math.floor(z))){
        const at = cell(col + 0.5, z + 0.35), p = proj(at.x, 0, at.z);
        if(hz === 'spikes'){ for(let k = -1; k <= 1; k++){ const x = Math.round(p.x + k * 4); g.fillStyle = '#1a1410'; g.fillRect(x - 1, p.y - 4, 3, 5); g.fillStyle = '#c8ccd4'; g.fillRect(x, p.y - 3, 1, 3); } }
        else { const wob = Math.sin(now / 300 + col) > 0 ? 1 : 0; g.fillStyle = '#1a3a1a'; g.fillRect(Math.round(p.x - 6), Math.round(p.y - 2), 12, 5); g.fillStyle = '#5ee05a'; g.fillRect(Math.round(p.x - 5), Math.round(p.y - 1), 10, 3); g.fillStyle = '#b8ffb0'; g.fillRect(Math.round(p.x - 3 + wob), Math.round(p.y - 1), 2, 1); }
      }
    }
    g.globalAlpha = 1;
    // Then the walls and the people, farthest first.
    const things = [];
    this.map.forEach((row, r) => [...row].forEach((ch, col) => {
      if(ch !== '#') return; const {x, z} = cell(col, r), mid = proj(x + T / 2, 0, z + T / 2);
      const near = mid.d > T * 0.6;   // (walls between you and the middle of the room: see-through, so they never hide anyone)
      things.push({d: mid.d, draw: () => {
        g.globalAlpha = (near ? 0.45 : 1) * roomA;
        // Sides: only the ones facing you, and not against another wall.
        const sides = [[0, 1, [x, T, z + T], [T, 0, 0]], [0, -1, [x + T, T, z], [-T, 0, 0]], [1, 0, [x + T, T, z + T], [0, 0, -T]], [-1, 0, [x, T, z], [0, 0, T]]];
        for(const [nx, nz, P, U] of sides){
          if(nx * sy + nz * cy <= 0 || wall(r + nz, col + nx)) continue;
          face(0, 17, P, U, [0, -T, 0], 0.12 + 0.2 * Math.abs(nx * cy - nz * sy));   // (your wall tile, lit from one side)
          if(R?.secret && col === 0 && r === 2 && nx === 1 && this.map[2][0] === '#') this.crackOn(proj, P, U, [0, -T, 0], R.secret);   // (a secret room's wall)
        }
        face(0, 17, [x, T, z], [T, 0, 0], [0, 0, T], 0, extras);   // the top (your wall-top tile)
        g.globalAlpha = 1;
      }});
    }));
    // The way out (top doorway): your mine door standing in it, its gate down while there's a fight on and
    // rising once it's won (or there's none), so the party can walk out.
    if(R){
      const want = R.phase === 'fight' && now >= (DUNGEON.busy || 0) ? 0 : 1, dt = Math.max(0, Math.min(200, now - (this.gateAt ?? now))) / 1000;
      this.gateAt = now; this.gate ??= 1;
      this.gate = want > this.gate ? Math.min(1, this.gate + dt / this.gateTime) : Math.max(0, this.gate - dt / (this.gateTime * 0.5));
      const pic = this.doorPic(this.gate);
      if(pic) for(const ex of this.exitsNow()){
        if(ex.carpet) continue;   // (the carpeted way into the boss's room: no door)
        const s = T / 18, w = pic.width * s, h = pic.height * s, at = cell(ex.col, 1), x0 = at.x - w / 2, z0 = at.z - 0.5;
        const a = proj(x0, h, z0), b = proj(x0 + w, h, z0), d = proj(x0, 0, z0), mid = proj(at.x, 0, z0);
        things.push({d: mid.d + 0.005, draw: () => {
          g.globalAlpha = roomA * (mid.d > T * 0.6 ? 0.45 : 1);
          g.setTransform((b.x - a.x) / pic.width, (b.y - a.y) / pic.width, (d.x - a.x) / pic.height, (d.y - a.y) / pic.height, a.x, a.y);
          g.drawImage(pic, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
        }});
      }
    }
    // A torch on each T tile, against the wall beside it (flat upright pictures, flickering).
    const candle = this.img(SPRITES.dungeonCandle), frame = Math.floor(now / 140) % 4, torches = [];
    this.map.forEach((row, r) => [...row].forEach((ch, col) => { if(ch === 'T') torches.push([col, r, row[col - 1] === '#' ? -0.25 : row[col + 1] === '#' ? 0.25 : 0]); }));
    if(candle) for(const [col, r, off] of torches){
      const at = cell(col + 0.5 + off, r + 0.5), foot = proj(at.x, 0, at.z);
      things.push({d: foot.d + 0.01, draw: () => { g.globalAlpha = roomA; const SC = this.SC; g.drawImage(candle, frame * 12, 0, 11, 20, Math.round(foot.x - 5.5 * SC), Math.round(foot.y - 19 * SC), 11 * SC, 20 * SC); g.globalAlpha = 1; }});
    }
    if(R){
      const add = (list, party) => list.forEach((a, i) => {
        const {p, alpha, hop} = this.where(a, list, i, party, now), at = cell(p.x, p.z), foot = proj(at.x, 0, at.z);
        things.push({d: foot.d + 0.01, draw: () => this.person(a, party, {x: foot.x, y: foot.y - Math.round(hop * this.SC)}, alpha, now)});
      });
      add(R.party, true); add(R.enemies, false);
      if(R.room === 'merchant' && R.phase === 'event'){   // the merchant (your picture), in the middle of the room where enemies would stand
        const at = cell(this.mid, 1.5), foot = proj(at.x, 0, at.z), pic = this.merchantPic ||= spriteCut('visitorSheet', 17, 0, 16, 21), SC = this.SC || 1;
        things.push({d: foot.d + 0.02, draw: () => { g.globalAlpha = roomA; g.drawImage(pic, Math.round(foot.x - 8 * SC), Math.round(foot.y - 21 * SC), 16 * SC, 21 * SC); g.globalAlpha = 1; }});
      }
      DGEVENT.things(R, {cell, proj, g, roomA, SC: this.SC || 1, now}, things);   // (puzzle and event rooms: torches, chests, a lost miner)
      if(R.phase === 'cleared' || this.gone){   // the chest, on the middle of the floor
        const foot = proj(0, 0, 0);
        things.push({d: foot.d + 0.02, draw: () => this.gone ? this.goneDraw(foot, now, R) : this.chest(foot, now)});
      }
    }
    things.sort((a, b) => a.d - b.d).forEach(t => t.draw());
    // Falling rocks: dropping onto the head, then crumbling.
    this.rocks = this.rocks.filter(r => now - r.t0 < 600);
    for(const r of this.rocks){
      const h = this.heads.get(r.who); if(!h) continue;
      const f = (now - r.t0) / 350;
      if(f < 1){ const y = h.y - 40 + 40 * f * f; g.fillStyle = '#1a1410'; g.fillRect(Math.round(h.x - 4), Math.round(y - 4), 9, 7); g.fillStyle = '#8a8f99'; g.fillRect(Math.round(h.x - 3), Math.round(y - 3), 7, 5); g.fillStyle = '#b8bcc6'; g.fillRect(Math.round(h.x - 2), Math.round(y - 3), 2, 1); }
      else { g.fillStyle = '#8a8f99'; for(let k = 0; k < 5; k++) g.fillRect(Math.round(h.x - 6 + k * 3), Math.round(h.y + (f - 1) * 12 + (k % 2) * 2), 2, 2); }
    }
    this.drawPops(now);
  },
  // The numbers: in BiggerNumbers (one font pixel = one art pixel), over the head, rising 10 pixels as they fade.
  drawPops(now){
    const g = this.g, life = 750;
    this.pops = this.pops.filter(p => now - p.t0 < life);
    for(const p of this.pops){
      const age = now - p.t0, h = this.heads.get(p.who); if(age < 0 || !h) continue;
      const pic = this.popPic(p.text, this.popColors[p.kind] || '#fff'); if(!pic) continue;
      g.globalAlpha = age > life * 0.6 ? 1 - (age - life * 0.6) / (life * 0.4) : 1;
      g.drawImage(pic, Math.round(h.x - pic.width / 2), Math.round(h.y - 12 - pic.height - age / life * 10));
    }
    g.globalAlpha = 1;
  },
  // A number as a little picture: BiggerNumbers keeps its own colours, so the light (fill) pixels are recoloured
  // here and the black outline stays. Made once per text and colour.
  popPics: new Map(),
  popPic(text, color){
    const key = text + color; if(this.popPics.has(key)) return this.popPics.get(key);
    if(!document.fonts.check('11px BiggerNumbers')) return null;
    const c = document.createElement('canvas'), w = c.getContext('2d');
    w.font = '11px BiggerNumbers'; c.width = Math.ceil(w.measureText(text).width) + 2; c.height = 13;
    w.font = '11px BiggerNumbers'; w.textBaseline = 'bottom'; w.fillStyle = '#fff'; w.fillText(text, 1, 12);
    const d = w.getImageData(0, 0, c.width, c.height), px = d.data, t = [1, 3, 5].map(k => parseInt(color.slice(k, k + 2), 16));
    for(let k = 0; k < px.length; k += 4){
      if(px[k + 3] < 100){ px[k + 3] = 0; continue; }                 // (crisp: no half see-through edges)
      px[k + 3] = 255;
      if(px[k] + px[k + 1] + px[k + 2] > 384) [px[k], px[k + 1], px[k + 2]] = t;   // light = the fill: recoloured
      else px[k] = px[k + 1] = px[k + 2] = 0;                          // dark = the outline: black
    }
    w.putImageData(d, 0, 0);
    this.popPics.set(key, c); return c;
  },
  // Your block sheet in a floor theme's colour (made once per theme; null colour = as drawn).
  themed: {},
  texFor(theme, which = 'tiles'){
    const src = which === 'extras' ? (this.extras ||= Object.assign(new Image(), {src: SPRITES.dungeonExtras})) : this.tex;
    if(!src.complete || !src.naturalWidth) return null;
    if(!theme?.tint) return src;
    const key = which + theme.tint;
    if(this.themed[key]) return this.themed[key];
    const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
    const w = c.getContext('2d'); w.drawImage(src, 0, 0);
    const d = w.getImageData(0, 0, c.width, c.height), px = d.data, t = [1, 3, 5].map(k => parseInt(theme.tint.slice(k, k + 2), 16));
    for(let k = 0; k < px.length; k += 4){
      const l = (px[k] * 0.3 + px[k + 1] * 0.59 + px[k + 2] * 0.11) / 255 * 1.3;   // (how light it is, times the colour)
      for(let j = 0; j < 3; j++) px[k + j] = Math.min(255, Math.round(t[j] * l));
    }
    w.putImageData(d, 0, 0);
    return this.themed[key] = c;
  },
  // The boss room's rug: your 9 pieces put together (corners, edges repeated, the middle repeated) into one picture,
  // the middle part "tiles" tiles across. Made once per sheet (theme colour).
  rugs: new Map(), rugTiles: 2,
  // Your rug (corners, edges and middle from your sheet) made to cover w × h tiles.
  rug(src, w = this.rugTiles, h = this.rugTiles){
    if(!src) return null;
    const mine = this.rugs.get(src) || new Map(), key = w + 'x' + h; this.rugs.set(src, mine); if(mine.has(key)) return mine.get(key);
    const T = this.T, cols = [[22, 9], [32, 16], [49, 9]], rows = [[7, 9], [17, 16], [34, 9]];
    const W = w * T, H = h * T, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const at = (k, size) => k === 0 ? [[0, 9]] : k === 2 ? [[size - 9, 9]] : Array.from({length: Math.ceil((size - 18) / 16)}, (_, i) => [9 + i * 16, Math.min(16, size - 9 - (9 + i * 16))]);
    for(let r = 0; r < 3; r++) for(let k = 0; k < 3; k++)
      for(const [y, hh] of at(r, H)) for(const [x, ww] of at(k, W)) g.drawImage(src, cols[k][0], rows[r][0], ww, hh, x, y, ww, hh);
    mine.set(key, c); return c;
  },
  // The loot chest (your picture, upright): it falls from above, lands, bounces once and settles.
  chest(foot, now){
    const img = this.img(SPRITES.chestClosed); if(!img) return;
    const t = this.chestT ? (now - this.chestT) / 1000 : 9, fall = 0.4, H0 = 70;
    let up = 0;
    if(t < fall) up = H0 * (1 - (t / fall) ** 2);                                   // falling, faster and faster
    else if(t < fall + 0.28){ const b = (t - fall) / 0.28; up = 6 * 4 * b * (1 - b); }   // one little bounce
    const SC = this.SC || 1, x = Math.round(foot.x - 8.5 * SC), y = Math.round(foot.y - (16 + up) * SC);
    this.g.globalAlpha = Math.min(1, t * 6);
    this.g.drawImage(img, x, y, 17 * SC, 17 * SC);
    this.g.globalAlpha = 1;
    // Sparkles (your 3 frames, falling a few pixels): a burst when it lands, then now and then.
    if(t >= fall){
      const C = CFG.sparkle;
      if(!this.sparks.burst){ this.sparks.burst = true; for(let k = 0; k < 6; k++) this.sparks.push({x: 2 + randomInt(13), y: 2 + randomInt(13), born: now + k * 60}); }
      if(now > (this.sparks.next || 0)){ this.sparks.next = now + 280; this.sparks.push({x: 1 + randomInt(15), y: 1 + randomInt(15), born: now}); }
      const life = C.frames.length * C.frameMs;
      this.sparks = Object.assign(this.sparks.filter(sp => now - sp.born < life), {burst: true, next: this.sparks.next});
      for(const sp of this.sparks){
        const age = now - sp.born; if(age < 0) continue;
        const f = this.img(C.frames[Math.min(C.frames.length - 1, Math.floor(age / C.frameMs))]);
        if(f) this.g.drawImage(f, x + (sp.x - 1) * SC, y + (sp.y - 1 + Math.floor(age / life * (C.fall + 1))) * SC, f.width * SC, f.height * SC);
      }
    }
  },
  sparks: [],
  // A secret room's wall face (corner P, along U and V): cracks drawn on it, or (opened) a dark hole.
  crackOn(proj, P, U, V, state){
    const g = this.g, T = this.T, a = proj(...P), b = proj(P[0] + U[0], P[1] + U[1], P[2] + U[2]), d = proj(P[0] + V[0], P[1] + V[1], P[2] + V[2]);
    g.setTransform((b.x - a.x) / T, (b.y - a.y) / T, (d.x - a.x) / T, (d.y - a.y) / T, a.x, a.y);
    if(state === 'open'){ g.fillStyle = '#05040a'; g.fillRect(4, 3, 8, 13); g.fillRect(3, 6, 10, 10); g.fillStyle = '#ffd84a'; if(Math.sin(this.clock / 200) > 0) g.fillRect(8, 12, 1, 1); }
    else {   // (a jagged crack, dark with a light edge, and a little dust falling)
      const crack = [[8, 1], [8, 2], [7, 3], [7, 4], [8, 5], [9, 6], [8, 7], [7, 8], [6, 9], [7, 10], [8, 11], [9, 12], [5, 10], [4, 11], [3, 12], [10, 6], [11, 5], [12, 4], [10, 13], [9, 14], [9, 15]];
      g.fillStyle = 'rgba(220,220,240,.55)'; for(const [x, y] of crack) g.fillRect(x + 1, y, 1, 1);
      g.fillStyle = '#05040a'; for(const [x, y] of crack) g.fillRect(x, y, 1, 1);
      g.fillStyle = '#8a8f99'; const dy = (this.clock / 60) % 14; g.fillRect(8, 2 + dy, 1, 1);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  },
  // A rock falling on someone (floor hazard): drawn over everything, above their head, for a moment.
  rocks: [],
  rock(who){ this.rocks.push({who, t0: this.clock}); },
  // The door at the way out: your mine door's frame and its gate (bars), the gate raised by "open" (0 = down,
  // 1 = all the way up, hidden in the frame), as one picture. (No dark behind it: you see through the doorway.)
  gateTime: 0.7,   // seconds for the gate to rise (it drops twice as fast)
  doorPic(open){
    const D = CFG.realms.door, frame = this.img(D.frame), bars = this.img(D.bars); if(!frame || !bars) return null;
    const c = this.doorCanvas ||= document.createElement('canvas'); c.width = 28; c.height = 38;
    const w = c.getContext('2d'); w.clearRect(0, 0, 28, 38);
    w.save(); w.beginPath(); w.rect(5, 4, 18, 34); w.clip(); w.drawImage(bars, 5, 4 - Math.round(34 * open)); w.restore();
    w.drawImage(frame, 0, 0);
    return c;
  },
  // The chest going (see gone): white → sparkles hovering → flying into the party.
  goneDraw(foot, now, R){
    const G = this.gone, [tw, th, tf] = this.goneTimes, t = (now - G.t0) / 1000, g = this.g, C = CFG.sparkle;
    const x = Math.round(foot.x - 8.5), y = Math.round(foot.y - 16);
    if(t < tw){
      const img = this.img(SPRITES.chestClosed); if(!img) return;
      if(!this.white){   // (your chest as a white silhouette, made once)
        const c = this.white = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        const w = c.getContext('2d'); w.drawImage(img, 0, 0); w.globalCompositeOperation = 'source-in'; w.fillStyle = '#fff'; w.fillRect(0, 0, c.width, c.height);
      }
      g.drawImage(img, x, y); g.globalAlpha = t / tw; g.drawImage(this.white, x, y); g.globalAlpha = 1;
      return;
    }
    if(!G.motes){
      const party = R.party.filter(m => DUNGEON.hp(m) > 0);
      // Each starts in the chest and spreads out to its own spot around it (spread evenly round, a bit jumbled).
      const n = this.goneMotes, cx = x + 8.5, cy = y + 8;
      G.motes = Array.from({length: n}, (_, k) => {
        const a = (k / n) * 6.283 + (Math.random() - 0.5) * 0.6, r = this.goneSpread * (0.6 + Math.random() * 0.4);
        return {x0: cx - 4 + randomInt(9), y0: cy - 4 + randomInt(9), x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * 0.6 - 4, ph: Math.random() * 6.3, sp: 3 + Math.random() * 3,
                to: party.length ? party[k % party.length] : null, hit: false};
      });
    }
    const fly0 = tw + th, stag = this.goneStagger;
    if(t > fly0 + tf + stag * (G.motes.length - 1) + 0.1){ this.gone = null; return; }
    G.motes.forEach((m, k) => {
      const age = t - tw, out = 1 - (1 - Math.min(1, age / 0.45)) ** 3;   // (spreading out quickly, slowing down)
      const hover = {x: m.x0 + (m.x - m.x0) * out + Math.sin(age * m.sp + m.ph) * 3, y: m.y0 + (m.y - m.y0) * out - age * 2 + Math.cos(age * m.sp * 0.8 + m.ph) * 2};
      let p = hover;
      const go = fly0 + k * stag;   // (one after another)
      if(t > go){
        const f = Math.min(1, (t - go) / tf), e = f * f, h = m.to && this.heads.get(m.to);   // (faster and faster)
        if(h) p = {x: hover.x + (h.x - hover.x) * e, y: hover.y + (h.y - hover.y) * e};
        if(f >= 1){ if(m.to && !m.hit){ m.hit = true; this.flashes.set(m.to, now); } return; }
      }
      const fr = this.img(C.frames[Math.floor(age * 1000 / C.frameMs + k) % C.frames.length]);
      if(fr) g.drawImage(fr, Math.round(p.x) - 1, Math.round(p.y) - 1);
    });
  },
  // A slime variant's look, over its picture (x, y, w × h): armored: a metal band; regrowing: leaves on top;
  // chilling: frost twinkling; burning: embers rising; shattering: crystal glints; golden: a shine sweeping
  // across. (Placeholders, drawn in pixels.)
  traitFx(id, a, x, y, w, h, now){
    const g = this.g, t = now / 1000, seed = (a.type || 0) * 7 + (a.max || 0) % 13, dot = (px, py, c) => { g.fillStyle = c; g.fillRect(Math.round(px), Math.round(py), 1, 1); };
    if(id === 'armored'){ g.fillStyle = '#c8ccd4'; g.fillRect(x + 4, y + 2, w - 8, 1); g.fillStyle = '#7a808c'; g.fillRect(x + 4, y + 3, w - 8, 1); }
    if(id === 'regen'){ const b = Math.sin(t * 3 + seed) > 0 ? 0 : 1; dot(x + w / 2 - 1, y - 1 + b, '#5ee05a'); dot(x + w / 2, y - 2 + b, '#5ee05a'); dot(x + w / 2 + 1, y - 1 + b, '#2a8a3a'); }
    if(id === 'chill') for(let k = 0; k < 4; k++){ const on = Math.sin(t * 4 + k * 1.7 + seed) > 0.4; if(on) dot(x + ((k * 5 + seed) % w), y + ((k * 3 + seed) % h), k % 2 ? '#e8f8ff' : '#9fd8ff'); }
    if(id === 'burn') for(let k = 0; k < 3; k++){ const up = (t * 8 + k * 3.3 + seed) % 8; dot(x + 4 + ((k * 6 + seed) % (w - 8)), y + 2 - up, up < 4 ? '#ffb43a' : '#ff5a2a'); }
    if(id === 'shards') for(let k = 0; k < 3; k++){ if(Math.sin(t * 5 + k * 2.1 + seed) > 0.5){ const px = x + ((k * 7 + seed) % w), py = y + 1 + ((k * 4) % (h - 2)); dot(px, py, '#e8fffa'); dot(px - 1, py, '#5fe0d0'); dot(px + 1, py, '#5fe0d0'); } }
    if(id === 'rich'){ const sx = x + ((t * 14 + seed) % (w + 10)) - 5; g.fillStyle = 'rgba(255,246,170,.85)'; for(let k = 0; k < h; k++) if(sx + k / 2 >= x && sx + k / 2 < x + w) g.fillRect(Math.round(sx + k / 2), y + k, 1, 1); }
  },
  // One person (a flat upright picture, feet on the floor) with a health bar above.
  person(a, party, foot, alpha, now){
    const g = this.g, D = DUNGEON;
    const hp = party ? D.hp(a) : a.hp, max = party ? D.full(a) : a.max, down = hp <= 0;
    let img = null, w = 12, h = 12;
    if(party){ if(a.who !== 'miner'){ const rec = ROSTER.byId(a.who); img = this.workerImg(rec?.look ?? 0, faceOf(rec)); w = 19; h = 21; } }   // (a Worker, even one who has since left the mine)
    else { img = this.img(SLIMES.look(a.type, 'ground')); w = 19; h = 11; }
    const SC = this.SC || 1, big = !party && DGBOSS.big(a) ? 2 : 1; w *= SC * big; h *= SC * big;   // (the close view: twice the size, whole pixels; a boss: twice again)
    const x = Math.round(foot.x - w / 2), y = Math.round(foot.y - h + 1);
    this.heads.set(a, {x: foot.x, y: y + h / 2});   // (where the chest's sparkles and the numbers go)
    // The boss: its own hat on top (placeholders until you draw the bosses; see DGBOSS).
    const hat = !party && a.boss && !down ? DGBOSS.hat(a) : null, hs = SC * big, hatPic = hat && this.img(hat.src);
    if(hatPic) g.drawImage(hatPic, Math.round(foot.x - hat.w * hs / 2), y - (hat.h - 1) * hs, hat.w * hs, hat.h * hs);
    g.globalAlpha = alpha * (down ? 0.3 : 1);
    const hit = this.flashes.get(a), flash = hit && now >= hit && now < hit + 150;   // (just hit: a bright flash)
    if(flash && 'filter' in g) g.filter = 'brightness(2.2)';   // (only when flashing: a filter is slow to set)
    const fx = !party && !down && DUNGEON.trait();   // (the floor's slime variant: see traitFx)
    if(fx?.id === 'dodge') g.globalAlpha *= 0.55 + 0.3 * Math.sin(now / 160 + a.type);   // (shadow slimes: flickering)
    if(img) g.drawImage(img, x, y, w, h);
    else { g.fillStyle = '#000'; g.fillRect(x - 1, y - 1, w + 2, h + 2); g.fillStyle = '#ffc94a'; g.fillRect(x, y, w, h); }   // the miner (a placeholder)
    if(fx) this.traitFx(fx.id, a, x, y, w, h, now);
    if(flash && 'filter' in g) g.filter = 'none';
    if(!down){   // the health bar: 14×3 with a black edge (the boss: 26 wide, higher up)
      const bw = (a.boss ? 26 : 14) * SC, u = SC, bx = Math.round(foot.x - bw / 2), by = y - (hat ? (hat.h - 1) * hs + 4 * SC : 5 * SC), f = Math.max(0, Math.min(1, hp / max));
      g.fillStyle = '#000'; g.fillRect(bx, by, bw, 3 * u);
      g.fillStyle = '#3a3a44'; g.fillRect(bx + u, by + u, bw - 2 * u, u);
      g.fillStyle = f > 0.5 ? '#5ee05a' : f > 0.25 ? '#ffc94a' : '#ff4a4a'; g.fillRect(bx + u, by + u, Math.max(u, Math.round((bw - 2 * u) * f)), u);
    }
    g.globalAlpha = 1;
  },
};
