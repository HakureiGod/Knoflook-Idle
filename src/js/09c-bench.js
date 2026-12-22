import {CFG} from './00-settings.js';
import {$, WORKER, esc, faceOf, onNextFrame, randomInt, save, setHTML} from './01-basics.js';
import {M} from './02-mine.js';
import {woodcuttingUnlocked} from './06-upgrades-inventory-shop.js';
import {UI} from './07a-ui-kit.js';
import {FOREST} from './08-forest.js';
import {blankArea} from './09-pond-tools-equipment.js';
import {WORKERINFO} from './12-workers.js';
import {CREW} from './12a-crew.js';
import {CREWWIN} from './12g-crew-window.js';
import {BONUS} from './12h-bonus.js';
import {MSG} from './13a-messages.js';
import {render} from './14-ui-loop.js';
// ===== THE BENCH (CFG.bench) =====
// Workers who aren't working: the Mining-level cap only counts Workers in the mine and the forest, so instead of
// firing someone you put them on the bench (their window's Bench button) and bring them back when there's room.
// They keep everything (upgrades, buffs, gear). Benched Workers are a third Worker area ('bench', see CREW).
//
// The Bench screen (the Bench button at the bottom of the Workers window): a floor of blue blocks with the
// benched Workers walking about, hopping, and now and then two of them meeting for a chat (they face each other,
// each hops a few times in their own rhythm, then they wander off again); below it, the list of them with
// buttons to send them back to work or retire them.
export const BENCH = {
  ...blankArea('bench', () => true),
  canvas: $('benchCanvas'),
  people: [],          // on screen: {x, y (feet, art pixels), vy, tx, facing, face, faceT, mode, t, hops, partner}
  chatIn: 3,           // seconds until two of them may meet for a chat
  armed: null,         // the Worker whose Retire was tapped once (tap again: gone)

  // ---- Rules ----
  max: () => CFG.bench.max + BONUS.of('bench'),
  room(){ return this.max() - CREW.count('bench'); },
  areaName: area => CREWWIN.jobName(area),
  // Back to work from the bench (if that area has room). (Onto the bench: the Move buttons in a Worker's window.)
  takeOut(i, to){
    if(CREWWIN.room(to) <= 0) return MSG.tip(`${this.areaName(to)} is full`, 'More room at a higher level');
    const moved = CREW.remove('bench', i);
    if(to === 'mine') moved.rec.look ??= randomInt(CFG.workerSprite.colors.length);
    CREW.add(to, moved);
    this.armed = null; save(); render(); this.list();
  },
  retire(i){
    if(this.armed !== i){ this.armed = i; return this.list(); }
    this.armed = null; CREW.retire('bench', i); this.list();
  },

  // ---- The screen ----
  // The list under the floor: each benched Worker with their buffs and what to do with them.
  list(){
    const box = $('benchList'); if(!box || !this.open()) return;
    const n = CREW.count('bench'), forest = woodcuttingUnlocked();
    const rows = WORKERINFO.byBuffs('bench', n).map(i => { const r = WORKERINFO.rec(i, 'bench');
      const doing = CREW.doing('bench', i), off = !!doing;   // (running a station: they stay until someone else does)
      return `<div class="brow${WORKERINFO.rarityClass(i, 'bench')}"><button class="bwho" data-cwdetail="${r.id}">${WORKERINFO.icon(i, 'bench')}</button><span class="rtext"><b>${esc(WORKERINFO.name('bench', i))}</b>
        <small>${r.perks ? esc(r.perks.rarity) : 'Plain'}${r.role ? ' · ' + esc(CFG.combat.roles[r.role]?.name || '') : ''}${r.up ? ' · Lv ' + r.up : ''}${doing ? ' · ' + esc(doing) : ''}</small></span>
        <span class="bbtns">${UI.buy('bout', 'Mine', {value: `${i}:mine`, off})}${forest ? `${UI.buy('bout', 'Forest', {value: `${i}:forest`, off})}` : ''}
        <button class="buy fire" data-bretire="${i}"${off ? ' disabled' : ''}><span>${this.armed === i ? 'Sure?' : 'Retire'}</span></button></span></div>`; }).join('');
    setHTML(box, `<p class="sockinfo wcap"><b>Bench</b> ${WORKER()} ${n}/${this.max()}</p>${rows || '<div class="stub">Nobody on the bench. Use the Bench button in a worker\'s window.</div>'}`);
  },
  // The canvas: as wide as the play area, CFG.bench.height art pixels tall.
  resize(){
    const stage = document.querySelector('.stage'), px = M.px, dpr = window.devicePixelRatio || 1, B = CFG.bench;
    this.w = Math.max(48, Math.floor(stage.clientWidth / px)); this.h = B.height;
    this.canvas.width = Math.round(this.w * px * dpr); this.canvas.height = Math.round(this.h * px * dpr);
    // Just under the counters; the list under that, clear of the side menu's tab on the right.
    const gold = document.querySelector('.goldc'), top = gold.offsetTop + gold.offsetHeight + 4;
    Object.assign(this.canvas.style, {width: this.w * px + 'px', height: this.h * px + 'px', top: top + 'px'});
    const tab = $('sideTab'), listTop = top + this.h * px, clear = listTop >= $('sideMenu').offsetTop + tab.offsetTop + tab.offsetHeight;   // (below the tab: all the width)
    Object.assign($('benchList').style, {top: listTop + 'px', right: clear ? '8px' : tab.offsetWidth + 12 + 'px'});
    this.scale = px * dpr; this.tile = null;
    for(const p of this.people) p.x = Math.min(p.x, this.w - 10);
  },
  // One blue floor block, drawn once (16×16 art pixels: an outline, a lighter top edge, a darker bottom one).
  floorTile(){
    if(this.tile) return this.tile;
    const c = document.createElement('canvas'), g = c.getContext('2d'), F = CFG.bench.floor;
    c.width = c.height = 16;
    g.fillStyle = F.edge; g.fillRect(0, 0, 16, 16);
    g.fillStyle = F.dark; g.fillRect(1, 1, 14, 14);
    g.fillStyle = F.fill; g.fillRect(1, 1, 14, 12);
    g.fillStyle = F.light; g.fillRect(1, 1, 14, 2); g.fillRect(1, 1, 2, 10);
    return this.tile = c;
  },

  // ---- Every frame (only while the Bench is showing) ----
  step(dt){
    if(!this.open() || !this.w) return;
    const B = CFG.bench, home = CREW.home('bench'), n = home.length, floor = B.floorTop, range = ([a, b]) => a + Math.random() * (b - a);
    while(this.people.length < n) this.people.push({x: 10 + Math.random() * (this.w - 20), y: floor, vy: 0, tx: null, facing: 'stand', mode: 'idle', t: range([0.5, 2])});
    this.people.length = Math.min(this.people.length, n);
    this.people.forEach((p, i) => { const rec = WORKERINFO.rec(home[i], 'bench'); p.look = rec.look ?? 0; p.face = faceOf(rec); });   // (their colour and face)
    // Now and then two who are just standing about walk up to each other for a chat.
    if((this.chatIn -= dt) <= 0){
      this.chatIn = range(B.chatEvery);
      const free = this.people.filter(p => p.mode === 'idle' || p.mode === 'roam');
      if(free.length >= 2){
        const a = free.splice(randomInt(free.length), 1)[0], b = free[randomInt(free.length)];
        const mid = Math.max(16, Math.min(this.w - 16, (a.x + b.x) / 2)), left = a.x <= b.x ? a : b, right = left === a ? b : a;
        Object.assign(left, {mode: 'meet', tx: mid - 7, partner: right}); Object.assign(right, {mode: 'meet', tx: mid + 7, partner: left});
      }
    }
    for(const p of this.people){
      // Hopping (any time): up, and back down onto the floor.
      if(p.vy || p.y < floor){ p.vy += B.gravity * dt; p.y += p.vy * dt; if(p.y >= floor){ p.y = floor; p.vy = 0; } }
      const hop = () => { if(p.y >= floor) p.vy = -Math.sqrt(2 * B.gravity * B.hop); };
      if(p.mode === 'roam' || p.mode === 'meet'){                // walking to tx
        const dx = p.tx - p.x, step = B.speed * dt;
        p.facing = dx < 0 ? 'left' : 'right';
        if(Math.abs(dx) <= step){
          p.x = p.tx;
          if(p.mode === 'roam'){ p.mode = 'idle'; p.t = range([1, 3]); p.facing = 'stand'; }
          else if(p.partner?.mode === 'meet' && p.partner.x === p.partner.tx){   // both there: the chat starts
            for(const q of [p, p.partner]){ q.mode = 'talk'; q.t = range(B.talk); q.hops = [0, 1, 2].map(k => 0.3 + k * range([0.5, 0.9]) + Math.random() * 0.3); q.facing = q.x < q.partner.x ? 'right' : 'left'; }
          } else if(p.partner?.mode !== 'meet'){ p.mode = 'idle'; p.t = 1; p.partner = null; p.facing = 'stand'; }
        } else p.x += Math.sign(dx) * step;
      } else if(p.mode === 'talk'){                              // facing each other, a few hops each, in their own time
        p.t -= dt;
        for(let k = 0; k < p.hops.length; k++){ p.hops[k] -= dt; if(p.hops[k] <= 0 && p.hops[k] > -dt){ hop(); } }
        if(p.t <= 0){ p.mode = 'roam'; p.partner = null; p.tx = 10 + Math.random() * (this.w - 20); }
      } else {                                                   // standing about: now and then a hop, then off somewhere
        p.t -= dt;
        if(Math.random() < dt * 0.25) hop();
        if(p.t <= 0){ p.mode = 'roam'; p.tx = 10 + Math.random() * (this.w - 20); }
      }
    }
    this.draw();
  },
  draw(){
    const g = this.canvas.getContext('2d'), B = CFG.bench, P = CFG.workerSprite;
    g.setTransform(this.scale, 0, 0, this.scale, 0, 0); g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, this.w, this.h);
    const tile = this.floorTile();
    for(let x = 0; x < this.w; x += 16) g.drawImage(tile, x, B.floorTop);
    for(const p of [...this.people].sort((a, b) => a.y - b.y)){
      const body = FOREST.pics['w_' + p.facing + p.look], face = FOREST.pics.faces?.[p.face];
      if(!body?.complete) continue;
      const x = Math.round(p.x - P.w / 2), y = Math.round(p.y - P.h);
      g.drawImage(body, x, y);
      const [fx, fy] = P.faceAt[p.facing];
      if(face?.complete) g.drawImage(face, x + fx, y + fy);
      if(p.mode === 'talk' && p.t % 1.2 < 0.7) chatBubble(g, x, y, p.facing);   // chatting: a speech bubble
    }
  },
};
// A little speech bubble with dots over a chatting Worker (drawn at x, y: their top left; on the side they face).
// The bench and the forest both use it.
export function chatBubble(g, x, y, facing){
  const bx = x + (facing === 'right' ? CFG.workerSprite.w - 4 : -3), by = y - 7;
  g.fillStyle = '#000'; g.fillRect(bx, by, 9, 6); g.fillStyle = '#fff'; g.fillRect(bx + 1, by + 1, 7, 4);
  g.fillStyle = '#000'; for(let d = 0; d < 3; d++) g.fillRect(bx + 2 + d * 2, by + 3, 1, 1);
}
{ const showScreen = BENCH.show;   // (showing it as a play screen; then its canvas and list)
  BENCH.show = () => { showScreen(); BENCH.resize(); BENCH.list(); }; }
$('benchBack').addEventListener('click', () => BENCH.hide());
new ResizeObserver(onNextFrame(() => { if(BENCH.open()) BENCH.resize(); })).observe($('bench'));
