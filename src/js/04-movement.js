import {CFG} from './00-settings.js';
import {$, S, esc, fmt, owned, randomInt, setTransform} from './01-basics.js';
import {COINS, M, dig, freshLine, makeLine, rand, removeBlock, sizeBar, standingBlocks} from './02-mine.js';
import {BOSS} from './03-boss.js';
import {DRILLS, ENCOUNTER, SLIMES, WORKERS} from './05-mine-helpers.js';
import {minerOf} from './06-upgrades-inventory-shop.js';
import {SCREEN} from './07-windows.js';
import {EQUIP} from './09-pond-tools-equipment.js';
// AUTO MINE: the miner digs by itself, once every interval seconds.
export const AUTO = {
  timer: 0,
  wait: 0,             // seconds left before Auto mine may dig again (set by each of your taps)
  // Seconds between digs at a level: auto.first at level 1, evenly down to auto.last at the max level.
  // (With 10s, 1s and max 10: 10, 9, 8 ... 1.)
  interval(level){
    const m = minerOf('auto'), a = m.auto;
    if(level <= 1 || m.max <= 1) return a.first;
    return Math.round((a.first + (a.last - a.first) * (Math.min(level, m.max) - 1) / (m.max - 1)) * 100) / 100;
  },
  step(dt){
    const level = owned(minerOf('auto').id);
    if(!level){ this.timer = 0; return; }
    const every = this.interval(level) / (BOSS.active() ? CFG.boss.autoFaster : 1) / EQUIP.pace('miner');   // (twice as fast in a boss fight; faster with speed from sockets)
    if(this.wait > 0){                                       // you're tapping: keep the next dig ready, but hold it
      this.wait -= dt;                                       // so the miner's hops don't get in the way of your taps
      this.timer = Math.min(this.timer + dt, every);
      return;
    }
    this.timer += dt;
    if(this.timer >= every){
      this.timer -= every;
      if(ENCOUNTER.active){ if(!MOVE.hop.air) ENCOUNTER.minerHit(); }   // (an encounter: Auto mine goes for the slimes)
      else if(!MOVE.hop.air && !BOSS.lost && !(SLIMES.minerDown > 0)){
        // Pick the block (the same one if it still stands, else a random one) and hop onto it in an arc.
        if(!S.line) S.line = freshLine(S.depth);
        const standing = standingBlocks();
        const col = S.line[S.col] > 0 ? S.col : standing[randomInt(standing.length)];
        MOVE.jump(6 + col * M.cell + (M.cell - M.minerSize) / 2, () => dig(true, col));   // dig as it lands
      }
    }
  },
};

// ===== THE GROUND =====
// Characters always stand on the first solid pixel below them. To know where that is, the code reads
// each block picture once and remembers, for every pixel column, the first non-transparent row.

const MASKS = new Map();   // picture -> 32 numbers: the first solid row in each column (32 = the column is empty)

function loadMask(picture){
  if(!picture || MASKS.has(picture)) return;
  MASKS.set(picture, null);                                  // reserved; filled in once the picture has loaded
  const img = new Image();
  img.onload = () => {
    try{
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 32;
      const g = canvas.getContext('2d');
      g.drawImage(img, 0, 0, 32, 32);
      const pixels = g.getImageData(0, 0, 32, 32).data;      // 4 numbers per pixel: red, green, blue, alpha
      const top = new Uint8Array(32).fill(32);
      for(let x = 0; x < 32; x++) for(let y = 0; y < 32; y++)
        if(pixels[(y * 32 + x) * 4 + 3] > 0){ top[x] = y; break; }
      MASKS.set(picture, top);
    }catch(_){}
  };
  img.src = picture;
}
for(const layer of CFG.layers) layer.sprites.forEach(loadMask);
for(const frames of Object.values(CFG.mineTiles)) frames.forEach(loadMask);

// The height (in the world) of the first solid pixel in the screen column x.
export function surfaceAt(x){
  const c  = Math.min(CFG.cols - 1, Math.max(0, Math.floor((x - 6) / M.cell)));   // which block column
  const fx = Math.min(31, Math.max(0, Math.floor((x - 6 - c * M.cell) * 32 / M.cell)));   // which pixel inside it
  for(let r = S.depth; r <= S.depth + 3; r++){               // look down a few lines
    const el = M.rows.get(r)?.[c];
    if(!el) break;
    if(el.classList.contains('gone')) continue;
    const mask = MASKS.get(M.sprite.get(el));
    const top = mask ? mask[fx] : 0;                         // no mask (yet): treat the block as solid
    if(top >= 32) continue;                                  // this pixel column is empty: look further down
    return (r + 1) * M.cell + top * M.px;
  }
  return (S.depth + 2) * M.cell;
}

// Keep something width wide inside the shaft, between the walls (x in the mine's own coordinates).
export const inShaft = (x, width) => Math.min(6 + M.cell * CFG.cols - width, Math.max(6, x));
// Where things sit on screen, kept instead of measured every frame (measuring makes the phone lay the page out
// again): the mine's own coordinates (they move with the camera) and the gold counter. Measured again after a
// resize (see layout).
export const ONSCREEN = {
  base: null, gold: null,
  world(){
    if(!this.base){ const r = $('world').getBoundingClientRect(); this.base = {left: r.left, top: r.top - snapPx(MOVE.world.y)}; }
    return {left: this.base.left, top: this.base.top + snapPx(MOVE.world.y)};
  },
  goldBox(){ return this.gold ||= $('gold').closest('.goldc').getBoundingClientRect(); },
  forget(){ this.base = this.gold = null; },
};
// The same for a drop on screen (coins and ores fly in screen coordinates).
export function inShaftOnScreen(x, width){
  const left = ONSCREEN.world().left;
  return left + inShaft(x - left, width);
}

// The highest ground under something spanning from x to x + width: that's where it stands.
export function groundUnder(x, width){
  let y = Infinity;
  for(let px = Math.round(x), end = Math.round(x) + width; px < end; px++) y = Math.min(y, surfaceAt(px));
  return y;
}

// The miner stands on the ground under its middle third, so it drops right into holes
// (its sides may overlap the blocks beside it).
function minerGround(x){
  const w = Math.max(1, Math.round(M.minerSize / 3));
  return groundUnder(x + Math.round((M.minerSize - w) / 2), w);
}

// Move y towards the ground: fall smoothly, but never sink in (step straight up if the ground rises).
export function settle(y, ground, dt){
  if(ground <= y) return ground;
  const next = y + (ground - y) * Math.min(1, dt * MOVE.speed.fall);
  return ground - next < 0.5 ? ground : next;
}

// Round a position to whole art pixels, so things move in whole art-pixel steps.
export const snapPx = v => Math.round(v / M.px) * M.px;

// ===== MOVEMENT OF THE MINER AND THE VIEW =====
// Both glide towards a target position each frame.
export const MOVE = {
  miner: {x: 0, y: 0, tx: 0, ty: 0},     // where it is (x, y) and where it's heading (tx, ty)
  world: {y: 0, ty: 0},                  // how far the shaft has scrolled
  hop: {air: false, y: 0, vy: 0, t: 0, time: 0, x0: 0, x1: 0, shake: 0, then: null},
       // the miner's Auto mine hop: y = height above the ground, from x0 to x1 over "time" seconds; and its shake
  speed: {slide: 30, fall: 14, view: 10},   // higher = faster

  // Jump straight to the targets (after a resize or loading).
  snap(){
    this.miner.x = this.miner.tx; this.miner.y = this.miner.ty;
    this.world.y = this.world.ty;
  },

  // Called every frame.
  step(dt){
    const m = this.miner, w = this.world;
    const glide = (v, target, k) => Math.abs(target - v) < 0.5 ? target : v + (target - v) * Math.min(1, dt * k);
    m.x = glide(m.x, m.tx, this.speed.slide);
    m.ty = minerGround(m.x) - M.minerSize;   // stand on whatever is below
    m.y = settle(m.y, m.ty, dt);
    if(CAM.panning){                                         // panning up after coming back: smooth start and stop
      CAM.t += dt;
      const p = Math.min(1, CAM.t / (CAM.dur || CFG.returnView.panTime)), e = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
      w.y = CAM.from + (w.ty - CAM.from) * e;                // (towards wherever the line is now, even if it moved meanwhile)
      if(p >= 1){ w.y = w.ty; CAM.panning = false; CAM.dur = 0; CAM.wasExtra = CAM.extra; layout(); }   // (done: the lines up there can go now)
    } else w.y = glide(w.y, w.ty, this.speed.view);
    if(m.y === m.ty) M.miner.classList.remove('fall');
    // The hop: rise and fall back to the ground, then dig.
    const h = this.hop;
    h.shake -= dt;
    if(h.air){
      h.t += dt;
      const p = Math.min(1, h.t / h.time), y1 = minerGround(h.x1) - M.minerSize;
      m.x = m.tx = h.x0 + (h.x1 - h.x0) * p;                 // move across while in the air...
      m.y = h.y0 + (y1 - h.y0) * p;                          // ...from the start height to the landing height (the arc goes on top)
      h.y += h.vy * dt;
      h.vy += CFG.minerJump.gravity * M.px * dt;
      if(h.vy > 0 && h.y >= 0){
        h.y = 0; h.air = false; m.x = h.x1; m.y = minerGround(h.x1) - M.minerSize;
        const then = h.then; h.then = null;
        if(then) then();
      }
    }
    this.draw();
  },

  // Thrown (by a boss's slam or wave): up "height" and "sideways" across, landing wherever that is (no dig).
  fling(sideways, height){
    const g = CFG.minerJump.gravity * M.px, up = Math.sqrt(2 * g * height);
    const x1 = inShaft(this.miner.x + sideways, M.minerSize);
    Object.assign(this.hop, {air: true, y: Math.min(0, this.hop.y), vy: -up, t: 0, time: 2 * up / g, x0: this.miner.x, x1, y0: this.miner.y, then: null});
  },
  // Hop in an arc to screen position x; "then" runs when the miner lands (Auto mine digs then).
  jump(x, then){
    const J = CFG.minerJump, up = Math.sqrt(2 * J.gravity * J.height) * M.px;
    const time = 2 * up / (J.gravity * M.px);                // how long until it's back down
    Object.assign(this.hop, {air: true, y: 0, vy: -up, t: 0, time, x0: this.miner.x, x1: x, y0: this.miner.y, then});
  },

  draw(){
    const J = CFG.minerJump, h = this.hop;
    const jitter = h.shake > 0 ? Math.round(Math.sin(h.shake * 70)) * J.shakeAmp * M.px : 0;   // the shake
    setTransform(M.miner, `translate(${snapPx(this.miner.x + jitter)}px,${snapPx(this.miner.y + h.y)}px)` + (SLIMES.minerDown > 0 ? ' rotate(90deg)' : ''));   // (knocked out: on its side)
    setTransform(M.world, `translateY(${snapPx(this.world.y)}px)`);
    BG.draw(this.world.y);
  },
};

// ===== BACKGROUND (parallax) =====
// Drawn on a canvas the size of the 6 block columns. It only redraws when something it shows
// changed: the scroll position, the darkness, or the screen size.
const BG = {
  canvas: $('bg'),
  images: CFG.background.tiles.map(src => {
    const img = new Image();
    img.onload = () => { BG.last = ''; BG.draw(MOVE.world.y); };   // draw again once a tile has loaded
    img.src = src;
    return img;
  }),
  last: '',   // what was drawn last time, to skip drawing the same picture again

  // Called from layout(): match the canvas to the 6 columns and the screen height.
  size(height){
    const dpr = window.devicePixelRatio || 1, c = this.canvas;
    c.style.width = M.cell * CFG.cols + 'px';
    c.style.height = height + 'px';
    c.width = Math.round(M.cell * CFG.cols * dpr);            // real screen pixels, so the art stays sharp
    c.height = Math.round(height * dpr);
    this.last = '';
  },

  // How dark it is at the current depth: one step darker every darkerEvery levels.
  darkness(){
    const B = CFG.background;
    return Math.min(B.maxDarkness, B.darkness + Math.floor(S.depth / B.darkerEvery) * B.darkerBy);
  },

  draw(worldY){
    const c = this.canvas, ctx = c.getContext('2d');
    const tile = Math.round(32 * M.px * (window.devicePixelRatio || 1));   // one tile in real pixels
    const artPx = tile / 32;
    if(!tile) return;
    // The scroll, slowed down by parallax and rounded to whole art pixels (so the tiles stay crisp).
    const offset = Math.round(worldY * (window.devicePixelRatio || 1) * CFG.background.parallax / artPx) * artPx;
    const dark = this.darkness();
    const key = offset + '|' + dark + '|' + c.width + 'x' + c.height;
    if(key === this.last) return;
    this.last = key;

    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, c.width, c.height);
    const firstRow = Math.floor(-offset / tile), rows = Math.ceil(c.height / tile) + 1;
    for(let r = firstRow; r < firstRow + rows; r++){
      for(let col = 0; col < CFG.cols; col++){
        const img = this.images[Math.floor(rand(r, col, 7) * this.images.length)];   // same tile every time for this spot
        if(img.complete && img.naturalWidth) ctx.drawImage(img, col * tile, r * tile + offset, tile, tile);
      }
    }
    ctx.globalAlpha = dark;                                    // the see-through black on top
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.globalAlpha = 1;
  },
};

// ===== LAYOUT =====
// Works out sizes from the screen size and places everything. Runs at the start, after every dug-out
// line, and whenever the screen size changes.
// The view just after coming back to the game: moved up the shaft (see CFG.returnView), then panned down.
export const CAM = {
  extra: 0,            // lines further down than usual (losing a boss fight pans down), and what it was before a pan
  wasExtra: 0,
  dur: 0,              // how long the pan going on takes (0 = returnView.panTime)
  // Pan smoothly so the view is "lines" lines lower than usual, in "seconds".
  pan(lines, seconds){
    this.wasExtra = this.extra; this.extra = lines;          // (lines from both stay on the page during the pan)
    this.panning = true; this.from = MOVE.world.y; this.t = 0; this.dur = seconds;
    layout();
  },
  lowered: false,      // looking somewhere else than usual (further up the shaft), just after coming back
  panning: false,      // gliding back to the line being dug
  timer: 0,
  lower(){ this.lowered = true; this.panning = false; clearTimeout(this.timer); layout(true); },
  // Glide back to the line being dug.
  raise(){
    clearTimeout(this.timer);
    if(!this.lowered) return;
    this.lowered = false; this.panning = true;
    this.from = MOVE.world.y; this.t = 0;                    // (the pan starts from where the view is now)
    layout();
  },
  // After catching up: if the Welcome back window is up, wait for it to close (SCREEN.close calls raise);
  // otherwise go up after panWait seconds.
  afterCatchUp(){
    if(!this.lowered) return;
    if(!(SCREEN.message && !$('screen').hidden)) this.timer = setTimeout(() => this.raise(), CFG.returnView.panWait * 1000);
  },
};

// snap = the size may have changed (a resize, the start): measure the play area again. Otherwise (after every
// dug block) the size measured last time is used, so digging never makes the page lay itself out again.
export function layout(snap){
  if(snap || !M.viewW){ const stage = $('tap'); M.viewW = stage.clientWidth; M.viewH = stage.clientHeight; BOSS.hudTop = null; ONSCREEN.forget(); }
  const W = M.viewW, H = M.viewH;                           // (kept, so nothing measures the play area every frame)
  const dpr = window.devicePixelRatio || 1;                  // real screen pixels per screen unit

  // The art-pixel size: as big as fits 6 blocks across, but always a whole number of real pixels.
  const fit = Math.min((W - 28) / CFG.cols, H / 4.2);
  M.px = Math.max(1, Math.floor(fit * dpr / 32)) / dpr;
  M.cell = 32 * M.px;
  const cell = M.cell;

  // If the block size changed (resize, zoom, turning the phone), scale everyone's position with it.
  if(M.lastCell && M.lastCell !== cell){
    const k = cell / M.lastCell, scaleX = v => 6 + (v - 6) * k;
    for(const w of WORKERS.list){ w.x = scaleX(w.x); w.tx = scaleX(w.tx); w.y *= k; if(w.vy) w.vy *= k; }
    for(const d of DRILLS.list){ d.x = scaleX(d.x); d.y *= k; d.vx *= k; d.vy *= k; }
  }
  M.lastCell = cell;

  // Tell the CSS the new art-pixel and font-pixel sizes. The font pixel is the same as the art pixel,
  // but at most 2 screen units, so the menu text stays a sensible size on big screens.
  document.documentElement.style.setProperty('--sp', M.px + 'px');
  document.documentElement.style.setProperty('--fp', Math.min(M.px, Math.max(1, Math.round(2 * dpr)) / dpr) + 'px');

  // The shaft: 6 blocks plus a 6-unit edge on each side, with the background behind the blocks.
  $('shaft').style.width = cell * CFG.cols + 12 + 'px';
  BG.size(H);

  // Make sure every line that could be on screen exists, and remove lines that scrolled off the top.
  // (just after coming back: looking further up, the line being dug just below the bottom of the screen;
  // drop is negative = the view is moved up)
  const away = -(H * (1 - CFG.viewY) + cell * CFG.returnView.extraLines);
  const drop = (CAM.lowered ? away : 0) + CAM.extra * cell;   // (extra: lines further down, e.g. after losing a boss fight)
  // (the lines up there stay on the page while the view pans back down, so the walls show all the way)
  const keep = CAM.lowered || CAM.panning ? away : 0;
  const linesBelow = Math.ceil((H * (1 - CFG.viewY) + Math.max(0, drop, CAM.wasExtra * cell)) / cell) + 2;
  const linesAbove = Math.ceil((H * CFG.viewY - Math.min(0, keep, drop, CAM.wasExtra * cell)) / cell) + 1;
  const top = S.layerTop || 0;                               // (a new layer: nothing above where it starts)
  for(let r = Math.max(top, S.depth - linesAbove); r <= S.depth + linesBelow; r++) if(!M.rows.has(r)) makeLine(r);
  for(const [r, blocks] of M.rows){
    if(r < S.depth - linesAbove || r < top){ blocks.forEach(removeBlock); M.rows.delete(r); continue; }
    blocks.forEach((el, c) => Object.assign(el.style, {
      left: 6 + c * cell + 'px', top: (r + 1) * cell + 'px', width: cell + 'px', height: cell + 'px',
    }));
    blocks.forEach(el => el._bar && sizeBar(el._bar));
  }

  // The miner: 26×26 art pixels, centred on its block, standing on the ground.
  M.minerSize = 26 * M.px;
  Object.assign(M.miner.style, {width: M.minerSize + 'px', height: M.minerSize + 'px'});
  MOVE.miner.tx = 6 + S.col * cell + (cell - M.minerSize) / 2;
  MOVE.miner.ty = minerGround(MOVE.miner.tx) - M.minerSize;

  // Scroll so the line being dug sits at viewY of the screen height.
  MOVE.world.ty = snapPx(H * CFG.viewY - (S.depth + 1) * cell - drop);
  if(snap || matchMedia('(prefers-reduced-motion: reduce)').matches) MOVE.snap();
  MOVE.draw();

  drawCounters();
}

// The depth and gold numbers. Placed in their bars on whole art pixels: the depth number centred and
// then moved left by depthShift; the gold number starting in the same column, kept inside its bar.
export function drawCounters(){
  BOSS.drawFood();
  // Shows text in el (rolling in like a slot machine when it changes) at the art-pixel column left(width).
  const put = (el, text, left) => {
    const was = el.dataset.shown;
    el.textContent = text;                                   // (first plainly, to measure its width)
    const x = left(Math.round(el.getBoundingClientRect().width / M.px));
    el.style.left = x * M.px + 'px';
    el.dataset.shown = text;
    if(was !== undefined && was !== text) slotRoll(el, was, text, 350);
    return x;
  };
  const left = put($('depth'), String(S.depth), w => 5 + Math.max(0, Math.floor((43 - w) / 2) - CFG.depthShift));
  // The gold shown leaves out coins still flying to the counter (see COINS).
  put($('gold'), fmt(Math.max(0, S.gold - COINS.pending)), w => Math.max(5, Math.min(left, 40 - w)));
}

// Roll el from the text "from" to "to" like a slot machine: each digit that changes is a reel that rolls
// forward to its new digit; other characters (".", "K") just stand. Takes ms milliseconds.
function slotRoll(el, from, to, ms){
  const w = Math.max(from.length, to.length), a = from.padStart(w, ' '), b = to.padStart(w, ' ');
  const h = Math.round(parseFloat(getComputedStyle(el).lineHeight)) || 12;   // one digit's height, in whole pixels
  const isDigit = ch => ch >= '0' && ch <= '9';
  const parts = [];
  for(let i = 0; i < w; i++){
    if(b[i] === ' ') continue;
    if(!isDigit(b[i]) || a[i] === b[i]){ parts.push(`<span class="reel" style="height:${h}px;line-height:${h}px">${esc(b[i])}</span>`); continue; }
    const start = isDigit(a[i]) ? +a[i] : 0, rolls = (+b[i] - start + 10) % 10 || 10;
    const digits = [];
    for(let k = 0; k <= rolls; k++) digits.push((start + k) % 10);
    parts.push(`<span class="reel" style="height:${h}px;line-height:${h}px"><span class="strip" data-rolls="${rolls}">${
      digits.map(d => `<span style="height:${h}px;line-height:${h}px">${d}</span>`).join('')}</span></span>`);
  }
  el.innerHTML = parts.join('');
  for(const strip of el.querySelectorAll('.strip'))
    strip.animate([{transform: 'translateY(0)'}, {transform: `translateY(-${strip.dataset.rolls * h}px)`}],
      {duration: ms, easing: 'cubic-bezier(.2,.6,.3,1)', fill: 'forwards'});
}

// ===== WORKERS =====
// Each worker wanders along the line being dug. Every hitEvery seconds it walks to a random block,
// hops, and hits it as it lands.
