import {CFG, SPRITES} from './00-settings.js';
import {$, GOLD, S, esc, fmt, gain, money, randomInt, save, tally} from './01-basics.js';
import {AREAS} from './01c-areas.js';
import {M, buzz, tapDamage} from './02-mine.js';
import {BOSS} from './03-boss.js';
import {drawCounters} from './04-movement.js';
import {renderInventory, screenBody} from './06-upgrades-inventory-shop.js';
import {FULL, SCREEN} from './07-windows.js';
import {FOREST} from './08-forest.js';
import {POND} from './08c-pond.js';
import {FWORLD, FW_PICS, fwArt} from './08d-forest-world.js';
import {EQUIP, PLACES} from './09-pond-tools-equipment.js';
import {clock, make} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {HEALTH} from './12d-health-layers-goals-collection.js';
import {CREATURE_PICS} from './12e-finds-places.js';
import {DGROOM} from './12l-dungeon-room.js';
import {RAID} from './12q-raid.js';
import {BLOB3D} from './12r-lowpoly-blob.js';
import {OFFLINE, SKILLS, minerHp} from './13-skills-offline.js';
import {SHEET} from './14-ui-loop.js';
// ===== THE HUNTING GROUNDS (CFG.hunt): A 3D FIELD IN A WINDOW =====
// Like the forest: an endless field (grass tiles on the ground; bushes, rocks, trees and grass as flat pictures
// standing up), seen from behind and above the miner. Tap the ground to walk there, a creature (or its tracks)
// to go after it; once close, the miner strikes it now and then by himself, and every tap is one more strike.
// Creatures: timid ones run when they notice you (sneak up on them), defensive ones charge once hit, aggressive
// ones charge as soon as they notice you. What they drop hops out and flies to the miner. Traps stand near where
// you start: they fill up by themselves (also while away), walk over to empty them.
// The hunter is the low-poly blob (BLOB3D: a 3D take on the blue Worker sprite), turning to face where it goes;
// the traps and the tracks are placeholder pictures (see HUNT_PICS), until you draw them.

export const HUNT_PICS = (() => {
  const O = '#1a1410', pal = {O, H: '#6a4a2a', S: '#f0c8a0', K: '#000', T: '#4f8a3a', B: '#8a5a2a', L: '#3a2a1a'};
  const miner = legs => fwArt(['...OOOOO...', '..OHHHHHO..', '.OOOOOOOOO.', '...OSSSO...', '...OSKSO...', '...OSSSO...', '..OOTTTOO..', '.OTTTTTTTO.',
    'OSOTTTTTOSO', 'OSOTTTTTOSO', '.O.OBBBO.O.', '...OTTTO...', ...legs], pal);
  return {
    miner: [miner(['...OL.LO...', '...OL.LO...', '...OO.OO...']), miner(['..OL...LO..', '..OL...LO..', '..OO...OO..'])],
    trap: fwArt(['.O.O.O.O.O.', 'OSOSOSOSOSO', 'OOOOOOOOOOO', 'OMMMMMMMMMO', 'OOOOOOOOOOO'], {O, S: '#c8ccd4', M: '#8a8f99'}),
    trapFull: fwArt(['....OO.....', '...ORRO....', '....OO.....', '....O......', '.O.OOO.O.O.', 'OSOSOSOSOSO', 'OOOOOOOOOOO', 'OMMMMMMMMMO', 'OOOOOOOOOOO'], {O, S: '#c8ccd4', M: '#8a8f99', R: '#e83a3a'}),
    track: fwArt(['.O.O.', 'O.O.O', '.OOO.', '.OOO.'], {O: '#4a3a24'}),
  };
})();

// The miner with the raid crown on (see RAID's shop).
HUNT_PICS.crowned = HUNT_PICS.miner.map(p => { const c = document.createElement('canvas'); c.width = p.width; c.height = p.height + 3; const g = c.getContext('2d');
  g.drawImage(p, 0, 3); const C = fwArt(['O.O.O', 'YOYOY', 'YYYYY'], {O: '#1a1410', Y: '#ffd84a'}); g.drawImage(C, Math.round((p.width - 5) / 2), 0); return c; });

export const HUNT = {
  W: 184, H: 150, size0: {W: 184, H: 150}, T: 16,
  camBack: 104, camEye: 64, camPitch: 0.54, camF: 150, fog: 22 * 16,
  canvas: null, g: null, img: null, cam: null,
  miner: {x: 0, y: 40, walk: 0, flip: false, z: 0, face: Math.PI, faceTo: Math.PI, lunge: 0},   // (face: which way, 0 = away from the camera)
  goal: null, target: null, list: [], tracks: [], drops: [], pops: [], spawnT: 0, strikeT: 0, tapAt: 0, sneak: false, hits: [],
  pics: {},

  C: () => CFG.hunt,
  data(){ const D = S.hunt ||= {traps: 0, trapClock: Date.now()}; D.stock ??= 0; D.ground ||= 'meadow'; return D; },
  ground(){ const L = this.C().grounds, g = L.find(x => x.id === this.data().ground); return g && SKILLS.level('combat') >= g.level ? g : L[0]; },
  kinds(){ const g = this.ground(), lv = SKILLS.level('combat'); return this.C().creatures.filter(k => g.kinds.includes(k.id) && lv >= k.level); },
  kind(id){ return this.C().creatures.find(k => k.id === id); },
  hurt(){ return HEALTH.now('miner') <= 0; },
  open(){ return SCREEN.current === 'hunting'; },
  // One of the miner's hits (tap damage × weapon), without the crit roll.
  avgHit(){ return tapDamage() * EQUIP.attack('miner'); },
  // A creature's health here: its own (× the ground's) plus about half its "taps" of your hits, so it never
  // falls to one tap, and a better weapon still brings it down sooner.
  hpFor(k){ return Math.round(k.hp * this.ground().hp + this.avgHit() * k.taps * 0.5); },

  // ----- The window -----
  show(){
    if(SHEET.phone.matches) SHEET.setOpen(false);
    FOREST.hide(); POND.hide(); for(const p of PLACES) p.hide();
    SCREEN.panel('Hunting grounds', ''); SCREEN.current = 'hunting'; $('screen').classList.add('compact');
    this.reset();
    this.fill(); FULL.button(); this.fit(false);
  },
  hide(){ if(this.open()) SCREEN.close(); },
  reset(){ this.miner = {x: 0, y: 40, walk: 0, flip: false, z: 0, face: Math.PI, faceTo: Math.PI, lunge: 0}; this.cam = null; this.goal = null; this.target = null; this.list = []; this.tracks = []; this.drops = []; this.pops = []; this.spawnT = 0.5; },
  fill(){
    if(!this.open()) return;
    screenBody().innerHTML = `<div class="furnace forestwin huntwin"><div class="fview hview">
      <button class="buy regionbtn" data-hground="1"><span>${esc(this.ground().name)}</span></button>
      <div class="hhp" id="huntHp"></div>
      <button class="equipbtn htrapbtn" data-htrap="1" data-info="htrap" aria-label="Traps" style="background-image:url(${SPRITES.equipButton})"><img alt="" src="${HUNT_PICS.trap.toDataURL()}"><b id="huntTraps"></b></button>
      <button class="buy hsneak${this.sneak ? ' on' : ''}" data-hsneak="1" data-info="hsneak"><span>Sneak</span></button>
    </div></div>`;
    screenBody().querySelector('.fview').prepend(this.view());
    this.hud();
  },
  // The miner's health (top right) and the traps (bottom left): updated as they change.
  hud(){
    const el = $('huntHp'); if(!el) return;
    const hp = HEALTH.now('miner'), full = HEALTH.full('miner'), D = this.data();
    const html = `<span>${fmt(hp)}/${fmt(full)}</span><span class="cbar"><i style="width:${hp / full * 100}%"></i></span>${hp < full ? `<button class="buy" data-heal="miner"${HEALTH.hasFood() ? '' : ' disabled'}><span>Heal</span></button>` : ''}`;
    if(el.dataset.h !== html){ el.dataset.h = html; el.innerHTML = html; }
    const t = $('huntTraps'), tx = D.traps ? `${D.stock}` : '';
    if(t && t.textContent !== tx) t.textContent = tx;
  },
  fit(full){
    let {W, H} = this.size0;
    if(full){ const r = screenBody().getBoundingClientRect(); W = Math.max(W, Math.floor(r.width / M.px)); H = Math.max(100, Math.floor(r.height / M.px)); }
    this.camPitch = Math.max(0.54, Math.atan((H / 2 + 8) / this.camF));
    if(W === this.W && H === this.H) return;
    this.W = W; this.H = H;
    const c = this.canvas; if(!c) return;
    c.width = W; c.height = H; c.style.width = `calc(${W}*var(--sp))`; c.style.height = `calc(${H}*var(--sp))`;
    this.img = this.g.createImageData(W, H);
  },
  view(){
    if(this.canvas) return this.canvas;
    const c = this.canvas = make('canvas', 'fcanvas', {width: this.W, height: this.H});
    c.style.width = `calc(${this.W}*var(--sp))`; c.style.height = `calc(${this.H}*var(--sp))`;
    this.g = c.getContext('2d'); this.img = this.g.createImageData(this.W, this.H);
    c.addEventListener('pointerdown', e => { e.preventDefault(); this.tap(e.clientX, e.clientY); });
    return c;
  },

  // ----- Picking a ground, traps, sneaking -----
  openGrounds(anchor){
    const lv = SKILLS.level('combat'), cur = this.ground().id;
    SLOTPOP.custom(anchor, 'Grounds', `<div class="poplist popin">${this.C().grounds.map(g => `<button class="poprow${g.id === cur ? ' on' : ''}" data-hgroundpick="${g.id}"${lv >= g.level ? '' : ' disabled'}><span class="rtext"><b>${esc(g.name)}</b>
      <small>${lv >= g.level ? g.kinds.map(id => this.kind(id).name).join(', ') : 'Combat ' + g.level}</small></span></button>`).join('')}</div>`);
  },
  pickGround(id){
    const g = this.C().grounds.find(x => x.id === id); if(!g || SKILLS.level('combat') < g.level) return;
    this.data().ground = id; save(); SLOTPOP.close(); this.reset(); this.fill();
  },
  trapPrice(){ const T = this.C().trap; return Math.ceil(T.price * T.growth ** this.data().traps); },
  openTraps(anchor){
    const T = this.C().trap, D = this.data(), price = this.trapPrice(), next = D.traps ? Math.max(0, Math.ceil((D.trapClock + T.trapEvery * 1000 - Date.now()) / 1000)) : 0;
    SLOTPOP.custom(anchor, 'Traps', `<div class="popin fwinfo"><p class="placenote">${D.traps ? `${D.traps} trap${D.traps > 1 ? 's' : ''} by where you start: ${D.stock} catch${D.stock === 1 ? '' : 'es'} waiting${D.traps ? `, next in ${clock(next)}` : ''}. Walk over (tap one) to empty them.` : 'Traps catch something by themselves every few minutes, even while you\'re away.'}</p>
      <button class="buy wide" data-buytrap${D.traps >= T.max || S.gold < price ? ' disabled' : ''}><span>${D.traps >= T.max ? 'Max' : money(price) + GOLD()}</span><small>${D.traps >= T.max ? '' : 'a trap'}</small></button></div>`);
  },
  buyTrap(){
    const T = this.C().trap, D = this.data(), price = this.trapPrice();
    if(D.traps >= T.max || S.gold < price) return;
    S.gold -= price; if(!D.traps) D.trapClock = Date.now(); D.traps++;
    drawCounters(); save(); SLOTPOP.close(); this.hud();
  },
  // The traps catching (also while away): every trapEvery seconds each catches one (at most trapCap each waiting).
  traps(){
    const T = this.C().trap, D = this.data();
    if(!D.traps) return;
    const turns = Math.floor((Date.now() - D.trapClock) / (T.trapEvery * 1000)); if(turns <= 0) return;
    D.trapClock += turns * T.trapEvery * 1000;
    D.stock = Math.min(D.traps * T.trapCap, D.stock + turns * D.traps * (RAID.owns('jaws') ? 2 : 1));   // (Iron-jaw traps: two each)
    save();
  },
  trapSpots(){ return Array.from({length: this.data().traps}, (_, k) => ({x: (k % 5 - 2) * 26 + (k >= 5 ? 13 : 0), y: 4 - Math.floor(k / 5) * 22, k})); },
  emptyTraps(){
    const D = this.data(); if(!D.stock) return;
    const kinds = this.kinds(), got = D.stock;
    for(let k = 0; k < got; k++) this.loot(kinds[randomInt(kinds.length)], null);
    D.stock = 0; tally('hunts', got); renderInventory(); save();
    BOSS.note('Traps emptied', `${got} catch${got === 1 ? '' : 'es'}`); this.hud();
  },
  toggleSneak(){ this.sneak = !this.sneak; this.fill(); },

  // ----- Loot -----
  // A creature's drops: into the Inventory (from a trap), or (where: on the field) hopping out to fly to the miner.
  loot(kind, where){
    const mult = this.ground().drops;
    if(!where && Math.random() < CFG.bombItem.trapChance) gain('bomb');   // (a trap now and then holds a bomb)
    if(!where && Math.random() < CFG.fishTicketItem.trapChance) gain('fishTicket');   // (or a fish ticket)
    for(const [id, a, b] of kind.drops){
      const n = Math.round((a + randomInt(b - a + 1)) * mult); if(n <= 0) continue;
      if(!where){ gain(id, n); continue; }
      for(let k = 0; k < Math.min(n, 4); k++) this.drops.push({id, n: k === 0 ? n - Math.min(n, 4) + 1 : 1, x: where.x + (Math.random() - 0.5) * 14, y: where.y + (Math.random() - 0.5) * 8, t: -k * 0.08, vz: 40 + Math.random() * 20, z: 4});
    }
  },

  // ----- Creatures -----
  spawn(){
    const kinds = this.kinds(); if(!kinds.length) return;
    const k = kinds[randomInt(kinds.length)], m = this.miner, a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, d = (11 + Math.random() * 6) * this.T;
    const n = k.pack ? k.pack[0] + randomInt(k.pack[1] - k.pack[0] + 1) : 1;
    for(let i = 0; i < n; i++){
      const x = m.x + Math.cos(a) * d + (i ? (Math.random() - 0.5) * 30 : 0), y = m.y + Math.sin(a) * d * 1.2 + (i ? (Math.random() - 0.5) * 20 : 0), hp = this.hpFor(k);
      const c = {k, x, y, hp, max: hp, mode: 'wander', dir: Math.random() * 6.3, go: 0, t: 0, atk: this.C().attackEvery, flip: false, h: 0, flash: 0};
      this.list.push(c);
      if(i === 0) this.trail(c);
    }
  },
  // Tracks: a line of prints from a few tiles ahead of the miner towards a creature (tap one to go after it).
  trail(c){
    const m = this.miner, dx = c.x - m.x, dy = c.y - m.y, d = Math.hypot(dx, dy) || 1;
    for(let k = 0; k < 4; k++){ const f = (3 + k * 1.5) * this.T / d; if(f >= 0.9) break; this.tracks.push({x: m.x + dx * f + (k % 2 ? 4 : -4), y: m.y + dy * f, c, t: 0}); }
  },
  noticed(c){
    const m = this.miner, moving = !!this.goal || !!this.target;
    const r = c.k.sense * (this.sneak ? 0.5 : 1) * (moving ? 1 : 0.6) * (c.mode === 'wander' ? 1 : 1.6);
    return Math.hypot(c.x - m.x, c.y - m.y) < r;
  },
  stepCreatures(dt){
    const H = this.C(), m = this.miner, hurt = this.hurt(), hit = this.ground().hit;
    for(const c of [...this.list]){
      c.t += dt; if(c.flash > 0) c.flash -= dt;
      const B = c.k.behaviour, d = Math.hypot(c.x - m.x, c.y - m.y), seen = !hurt && this.noticed(c);
      if(c.mode === 'wander' && seen) c.mode = B === 'timid' ? 'flee' : B === 'aggressive' ? 'charge' : 'alert';
      if(hurt && (c.mode === 'charge' || c.mode === 'alert')) c.mode = 'wander';
      let vx = 0, vy = 0, sp = c.k.speed;
      if(c.mode === 'wander'){
        if((c.go -= dt) <= 0){ c.go = 1 + Math.random() * 2.5; c.dir = Math.random() < 0.35 ? null : Math.random() * 6.3; }
        if(c.dir != null){ vx = Math.cos(c.dir); vy = Math.sin(c.dir) * 0.8; }
      } else if(c.mode === 'flee'){ sp = c.k.run; vx = (c.x - m.x) / (d || 1); vy = (c.y - m.y) / (d || 1); if(d > 24 * this.T){ this.remove(c); continue; } }
      else if(c.mode === 'alert'){ c.flip = m.x > c.x; if(!seen && d > c.k.sense * 2) c.mode = 'wander'; }
      else if(c.mode === 'charge'){
        if(d > H.reach * 0.8){ sp = c.k.run; vx = (m.x - c.x) / d; vy = (m.y - c.y) / d; }
        else if((c.atk -= dt) <= 0 && c.k.damage){   // biting
          c.atk = H.attackEvery;
          const n = Math.max(1, Math.round(c.k.damage * hit * (1 - EQUIP.defence('miner'))));
          BOSS.hpMiner = Math.max(0, HEALTH.now('miner') - n); BOSS.eat('miner', minerHp());
          this.pops.push({x: m.x, y: m.y, h: 26, text: '-' + fmt(n), color: '#ff5a5a', t: 0}); m.z = 3; c.h = 3;
          if(this.hurt()){ for(const x of this.list) if(x.mode === 'charge') x.mode = 'wander'; this.target = null; BOSS.note('The miner is too hurt', 'Heal up to hunt again'); }
        }
      }
      if(vx || vy){ c.x += vx * sp * dt; c.y += vy * sp * dt; if(Math.abs(vx) > 0.05) c.flip = vx > 0; }
      c.h = Math.max(0, c.h - dt * 12) + (sp > c.k.speed && (vx || vy) ? Math.abs(Math.sin(c.t * 12)) * 1.5 : 0);
      if(d > 30 * this.T) this.remove(c);
    }
  },
  remove(c){ this.list = this.list.filter(x => x !== c); this.tracks = this.tracks.filter(t => t.c !== c); if(this.target === c) this.target = null; },
  strike(c){
    if(c.dead || this.hurt()) return;
    const dmg = tapDamage() * EQUIP.attack('miner') * EQUIP.crit('miner'), crit = EQUIP.critNow;
    c.hp -= dmg; c.flash = 0.12; this.miner.z = 2; this.miner.lunge = 0.2;
    if(c.k.behaviour !== 'timid') c.mode = 'charge'; else c.mode = 'flee';
    this.pops.push({x: c.x + (Math.random() - 0.5) * 8, y: c.y, h: 18, text: fmt(Math.max(1, Math.round(dmg))) + (crit ? '!' : ''), color: crit ? '#ffd84a' : '#fff', t: 0});
    buzz?.(10);
    if(c.hp <= 0){
      c.dead = true; this.remove(c);
      SKILLS.add('combat', c.k.xp); tally('hunts');
      this.loot(c.k, {x: c.x, y: c.y});
      save();
    }
  },

  // ----- Tapping -----
  tap(cx, cy){
    const box = this.canvas.getBoundingClientRect(), sx = (cx - box.left) / box.width * this.W, sy = (cy - box.top) / box.height * this.H;
    const hit = this.hits.filter(h => sx >= h.x0 && sx <= h.x1 && sy >= h.y0 && sy <= h.y1).sort((a, b) => a.d - b.d)[0];
    if(hit?.c){
      if(this.hurt()) return BOSS.note('Too hurt to hunt', 'Heal up first');
      const c = hit.c; this.target = c; this.goal = null;
      if(Math.hypot(c.x - this.miner.x, c.y - this.miner.y) <= this.C().reach && performance.now() - this.tapAt > this.C().tapGap * 1000){ this.tapAt = performance.now(); this.strike(c); this.strikeT = this.C().strikeEvery; }
      return;
    }
    if(hit?.track){ const c = hit.track.c; if(this.list.includes(c)){ this.target = c; this.goal = null; } return; }
    if(hit?.trap){ this.target = null; this.goal = {x: hit.trap.x, y: hit.trap.y + 8, trap: true}; return; }
    // The ground: walk there.
    const g = this.unproject(sx, sy); if(g){ this.target = null; this.goal = g; }
  },
  // A point on the screen back on the ground.
  unproject(sx, sy){
    const sp = Math.sin(this.camPitch), cp = Math.cos(this.camPitch), C = this.cam; if(!C) return null;
    const dyc = (this.H / 2 - sy) / this.camF, vy = dyc * cp - sp; if(vy >= -1e-4) return null;
    const t = this.camEye / -vy, fwd = (dyc * sp + cp) * t, dx = (sx - this.W / 2) / this.camF * t;
    return {x: C.x + dx, y: C.y - fwd};
  },

  // ----- Every frame -----
  step(dt){
    if(!this.open()) return;
    const H = this.C(), m = this.miner;
    this.traps();
    if((this.spawnT -= dt) <= 0 && this.list.length < H.max){ this.spawnT = H.spawnEvery * (0.7 + Math.random() * 0.6); this.spawn(); }
    // The miner: walking to a spot, after a creature, or standing.
    const speed = this.sneak ? H.sneakWalk : H.walk;
    let to = null;
    if(this.target && !this.list.includes(this.target)) this.target = null;
    if(this.target){
      const c = this.target, d = Math.hypot(c.x - m.x, c.y - m.y);
      if(d > H.reach * 0.85) to = c; else { m.flip = c.x > m.x; m.faceTo = Math.atan2(c.x - m.x, m.y - c.y); if((this.strikeT -= dt) <= 0){ this.strikeT = H.strikeEvery; this.strike(c); } }
    } else if(this.goal){ to = this.goal; }
    if(to){
      const dx = to.x - m.x, dy = to.y - m.y, d = Math.hypot(dx, dy), s = Math.min(d, speed * dt);
      if(d > 1){ m.x += dx / d * s; m.y += dy / d * s; m.walk += dt; if(Math.abs(dx) > 0.5) m.flip = dx > 0; m.faceTo = Math.atan2(dx, -dy); }
      if(this.goal && d <= 2){ if(this.goal.trap) this.emptyTraps(); this.goal = null; }
    }
    m.z = Math.max(0, m.z - dt * 10); m.lunge = Math.max(0, (m.lunge || 0) - dt);
    // Turning smoothly to face where it's going (the short way round).
    m.face ??= Math.PI; m.face += Math.atan2(Math.sin(m.faceTo - m.face), Math.cos(m.faceTo - m.face)) * Math.min(1, dt * 10);
    this.stepCreatures(dt);
    for(const t of this.tracks) t.t += dt;
    this.tracks = this.tracks.filter(t => t.t < 25 && this.list.includes(t.c));
    for(const p of this.pops) p.t += dt; this.pops = this.pops.filter(p => p.t < 0.8);
    // Drops: hop out, then fly to the miner and into the Inventory.
    for(const d of [...this.drops]){
      d.t += dt; if(d.t < 0) continue;
      if(d.t < 0.6){ d.vz -= 160 * dt; d.z = Math.max(0, d.z + d.vz * dt); }
      else { const k = Math.min(1, (d.t - 0.6) / 0.35); d.x += (m.x - d.x) * k; d.y += (m.y - d.y) * k; d.z += (12 - d.z) * k;
        if(d.t >= 0.95){ gain(d.id, d.n); this.drops = this.drops.filter(x => x !== d); renderInventory(); } }
    }
    // The camera: behind the miner.
    const C = this.cam ||= {x: m.x, y: m.y + this.camBack}, k = Math.min(1, dt * 5);
    C.x += (m.x - C.x) * k; C.y += (m.y + this.camBack - C.y) * k;
    if((this.hudT = (this.hudT || 0) - dt) <= 0){ this.hudT = 0.25; this.hud(); }
    this.draw();
  },

  // ----- Drawing -----
  proj(x, y, h = 0){
    const C = this.cam, sp = Math.sin(this.camPitch), cp = Math.cos(this.camPitch);
    const rx = x - C.x, ry = h - this.camEye, rz = C.y - y, yc = ry * cp + rz * sp, zc = -ry * sp + rz * cp;
    if(zc <= 1) return null;
    const k = this.camF / zc; return {x: this.W / 2 + rx * k, y: this.H / 2 - yc * k, d: zc, k};
  },
  // The ground's tile (your thick grass, in the ground's colour; snowy for the hills), as pixels (made once each).
  tile(){
    const g = this.ground(), key = 'tile_' + g.id; if(this.pics[key]) return this.pics[key];
    const src = FOREST.pics.thick; if(!src?.complete || !src.naturalWidth) return null;
    const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'); x.drawImage(src, 0, 0);
    if(g.tint){ x.globalCompositeOperation = 'multiply'; x.globalAlpha = g.snow ? 1 : 0.45; x.fillStyle = g.tint; x.fillRect(0, 0, 16, 16); }
    if(g.snow){ x.globalCompositeOperation = 'source-over'; x.globalAlpha = 0.7; x.fillStyle = '#f2f6fa'; x.fillRect(0, 0, 16, 16); }
    return this.pics[key] = new Uint32Array(x.getImageData(0, 0, 16, 16).data.buffer);
  },
  hash(a, b){ let h = Math.imul(a, 374761393) + Math.imul(b, 668265263) + this.ground().level * 7919; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; },
  // What stands on a tile (the same every time): a tree, a bush, a rock, a tuft of grass, or nothing.
  standing(tx, ty){
    const r = this.hash(tx, ty);
    return r < 0.025 ? 'tree' : r < 0.065 ? 'bush' : r < 0.085 ? 'rock' : r < 0.26 ? 'grass' : null;
  },
  img_(key, src){ const i = this.pics[key] ||= Object.assign(new Image(), {src}); return i.complete && i.naturalWidth ? i : null; },
  creaturePic(c){ return c.k.id === 'rabbit' ? FW_PICS.rabbit : c.k.id === 'deer' ? FW_PICS.deer : this.img_('cr_' + c.k.id, CREATURE_PICS[c.k.id]); },
  draw(){
    if(!this.canvas?.isConnected || !this.cam || OFFLINE.quiet) return;
    const W = this.W, H = this.H, T = this.T, C = this.cam, px = new Uint32Array(this.img.data.buffer), tile = this.tile();
    const sp = Math.sin(this.camPitch), cp = Math.cos(this.camPitch), f = this.camF, eye = this.camEye, fog = this.fog;
    const haze = this.ground().snow ? [222, 230, 238] : [190, 214, 222], hz = (0xff000000 | haze[2] << 16 | haze[1] << 8 | haze[0]) >>> 0;
    for(let y = 0; y < H; y++){
      const dyc = (H / 2 - y) / f, vy = dyc * cp - sp, row = y * W;
      if(vy >= -1e-4 || !tile){ for(let x = 0; x < W; x++) px[row + x] = hz; continue; }
      const t = eye / -vy, fwd = (dyc * sp + cp) * t, gy = C.y - fwd, mix = Math.min(1, Math.max(0, (t - fog * 0.55) / (fog * 0.45)));
      const ty = ((Math.floor(gy) % 16) + 16) % 16;
      for(let x = 0; x < W; x++){
        const gx = C.x + (x - W / 2) / f * t, p = tile[ty * 16 + (((Math.floor(gx) % 16) + 16) % 16)];
        if(mix <= 0){ px[row + x] = p; continue; }
        const r = p & 255, g = p >> 8 & 255, b = p >> 16 & 255;
        px[row + x] = (0xff000000 | (b + (haze[2] - b) * mix) << 16 | (g + (haze[1] - g) * mix) << 8 | (r + (haze[0] - r) * mix)) >>> 0;
      }
    }
    const g = this.g; g.putImageData(this.img, 0, 0); g.imageSmoothingEnabled = false;
    // Awareness rings (while sneaking): how near each creature you can get before it notices you (it turns red
    // once it has). Dotted on the ground.
    if(this.sneak) for(const c of this.list){
      const r = c.k.sense * 0.5 * (this.goal || this.target ? 1 : 0.6), on = c.mode !== 'wander';
      if(Math.hypot(c.x - this.miner.x, c.y - this.miner.y) > r * 3) continue;
      g.fillStyle = on ? '#ff5a5a' : '#ffe08a';
      for(let k = 0; k < 36; k++){ const a = k / 36 * Math.PI * 2, p = this.proj(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r); if(p && p.x >= 0 && p.x < W) g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1); }
    }
    // Things standing up, farthest first.
    const list = [];
    const add = (x, y, h, pic, o = {}) => { if(!pic) return; const p = this.proj(x, y, h); if(!p || p.d > fog || Math.abs(p.x - W / 2) > W) return; list.push({p, pic, ...o}); };
    const tx0 = Math.floor(C.x / T), ty0 = Math.floor(C.y / T);
    for(let ty = ty0 - 26; ty <= ty0; ty++) for(let tx = tx0 - 14; tx <= tx0 + 14; tx++){
      const s = this.standing(tx, ty); if(!s) continue;
      const x = tx * T + 8 + (this.hash(ty, tx) - 0.5) * 8, y = ty * T + 10;
      const G = this.ground(), pic = s === 'tree' ? FWORLD.seasonPic(FOREST.pics['tree_' + G.tree] || FOREST.pics.tree, true, G.season) : s === 'bush' || s === 'grass' ? FWORLD.seasonPic(FOREST.bit(s), true, G.season) : FOREST.bit(s);
      add(x, y, 0, pic);
    }
    for(const s of this.trapSpots()) add(s.x, s.y, 0, this.data().stock ? HUNT_PICS.trapFull : HUNT_PICS.trap, {trap: s, scale: 1.3, keep: true});
    for(const t of this.tracks) add(t.x, t.y, 0, HUNT_PICS.track, {track: t, scale: 1.5, alpha: Math.min(1, (25 - t.t) / 3), keep: true});
    for(const c of this.list) add(c.x, c.y, c.h, this.creaturePic(c), {c, scale: 1.5, flip: c.flip, flash: c.flash > 0});
    for(const d of this.drops){ if(d.t < 0) continue; const it = FOREST.itemPic(d.id); add(d.x, d.y, d.z, it, {scale: 1, keep: true}); }
    // The hunter: the low-poly blob, facing its way (as the camera sees it), hopping as it walks, lunging to strike.
    const m = this.miner, walking = (this.goal || this.target) && Math.hypot((this.target || this.goal).x - m.x, (this.target || this.goal).y - m.y) > 3;
    const hop = walking ? Math.abs(Math.sin(m.walk * 7)) : 0, lunge = (m.lunge || 0) / 0.2;
    const mp = BLOB3D.pic(Math.PI - (m.face ?? Math.PI), {hop, squash: walking ? 1 - 0.1 * (1 - hop) : 1 + 0.03 * Math.sin(performance.now() / 500), lean: lunge * 0.4, crown: RAID.owns('crown')});
    add(m.x, m.y, m.z, mp, {miner: true});
    list.sort((a, b) => b.p.d - a.p.d);
    this.hits = [];
    for(const o of list){
      const {p, pic} = o, w = pic.naturalWidth || pic.width, h = pic.naturalHeight || pic.height, k = o.miner ? 1 : p.k * (o.scale || 1);
      const sw = Math.max(1, Math.round(w * k)), sh = Math.max(1, Math.round(h * k)), x0 = Math.round(p.x - sw / 2), y0 = Math.round(p.y - sh);
      g.globalAlpha = (o.alpha ?? 1) * Math.min(1, Math.max(0, (fog - p.d) / (fog * 0.3)));
      if('filter' in g) g.filter = o.flash ? 'brightness(2.4)' : 'none';
      if(o.flip){ g.save(); g.translate(x0 + sw, y0); g.scale(-1, 1); g.drawImage(pic, 0, 0, sw, sh); g.restore(); } else g.drawImage(pic, x0, y0, sw, sh);
      if('filter' in g) g.filter = 'none';
      g.globalAlpha = 1;
      if(o.c){
        this.hits.push({c: o.c, x0: x0 - 4, y0: y0 - 4, x1: x0 + sw + 4, y1: y0 + sh + 4, d: p.d});
        if(o.c.hp < o.c.max){ const bw = Math.max(10, Math.round(sw * 0.8)), bx = Math.round(p.x - bw / 2), by = y0 - 4;   // (its health bar)
          g.fillStyle = '#000'; g.fillRect(bx - 1, by - 1, bw + 2, 4); g.fillStyle = '#5a1a1a'; g.fillRect(bx, by, bw, 2); g.fillStyle = '#ff5a5a'; g.fillRect(bx, by, Math.max(0, Math.round(bw * o.c.hp / o.c.max)), 2); }
      }
      if(o.track) this.hits.push({track: o.track, x0: x0 - 6, y0: y0 - 6, x1: x0 + sw + 6, y1: y0 + sh + 6, d: p.d + 50});
      if(o.trap) this.hits.push({trap: o.trap, x0: x0 - 4, y0: y0 - 4, x1: x0 + sw + 4, y1: y0 + sh + 4, d: p.d});
    }
    // Where you're walking to: a little cross on the ground.
    if(this.goal){ const p = this.proj(this.goal.x, this.goal.y); if(p){ g.fillStyle = '#fff'; g.fillRect(Math.round(p.x) - 2, Math.round(p.y), 5, 1); g.fillRect(Math.round(p.x), Math.round(p.y) - 2, 1, 5); } }
    // Damage numbers (BiggerNumbers, like the Dungeon's).
    for(const q of this.pops){ const at = this.proj(q.x, q.y, q.h + q.t * 14), pic = at && DGROOM.popPic(q.text, q.color); if(!pic) continue; g.globalAlpha = q.t > 0.5 ? 1 - (q.t - 0.5) / 0.3 : 1; g.drawImage(pic, Math.round(at.x - pic.width / 2), Math.round(at.y - pic.height)); g.globalAlpha = 1; }
    // Sneaking: the edges darken a little.
    if(this.sneak){ g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 0, W, 3); g.fillRect(0, H - 3, W, 3); g.fillRect(0, 0, 3, H); g.fillRect(W - 3, 0, 3, H); }
  },
};

// ===== THE HUNTING GROUNDS IN THE LIST OF AREAS (see AREAS) =====
AREAS.add({id: 'hunting', station: 'hunting', show: () => HUNT.show(), step: dt => HUNT.step(dt), update: () => HUNT.traps()});   // (update: the traps catch by the clock)
