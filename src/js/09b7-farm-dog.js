import {CFG} from './00-settings.js';
import {GOLD, S, esc, fmt, money, save} from './01-basics.js';
import {buzz} from './02-mine.js';
import {drawCounters} from './04-movement.js';
import {renderInventory} from './06-upgrades-inventory-shop.js';
import {UI} from './07a-ui-kit.js';
import {FARMING} from './09b-farm.js';
import {FARMBOOK} from './09b4-farm-book.js';
import {WOLF} from './09c2-farm-wolves.js';
import {pixelIcon} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {RANCH} from './12e-finds-places.js';
import {AWAY} from './12j-away-daily-ascension.js';
import {SKILLS} from './13-skills-offline.js';
// ===== THE FARM DOG (see CFG.farm.dog) =====
// Bought once in the Farm book. While you watch it trots from pen to pen, herds the animals together and brings you what
// they made. The rest goes by the clock, also while you're away (up to the time-away limit): a pen that fills up is
// emptied for you, and herded animals get a little happier (see RANCH.update).
// Saved: S.farm.dog = {name, coat, seen (when the game last ran), brought (how many things so far)}.
const ROWS = {
  stand: ['..........OOO..', 'OO.......OBBBO.', 'OBO......OBWOBO', '.OBOOOOOOBBWWNO', '..OBBBBBBBWWOO.', '..OBBBBBWWWO...', '..OWWWWWWWO....', '..OBOBO.OWOWO..', '..OOOOO.OOOOO..'],
  run:   ['..........OOO..', '.........OBBBO.', 'OOO......OBWOBO', 'OBBOOOOOOBBWWNO', '.OOBBBBBBBWWOO.', '..OBBBBBWWWO...', '.OBWWWWWWWOWO..', 'OBO.OBO.OWOOWO.', 'OO...OO..OO.OO.'],
};
export const DOG = {
  C: () => CFG.farm.dog,
  data: () => S.farm?.dog || null,
  owned(){ return !!this.data(); },
  can(){ return RANCH.owned() && SKILLS.level('farming') >= this.C().level && S.gold >= this.C().cost; },
  buy(){
    if(this.owned() || !this.can()) return;
    S.gold -= this.C().cost; S.farm.dog = {name: this.C().names[Math.floor(Math.random() * this.C().names.length)], coat: 0, seen: Date.now(), brought: 0};
    this.at = null; drawCounters(); save(); buzz(40, 'drop'); FARMING.say(`${S.farm.dog.name} joins the Farm!`);
  },
  // By the clock: was it at work at this moment? (While you're away only up to the time-away limit.)
  works(at){ const D = this.data(); return !!D && at <= (D.seen || 0) + AWAY.maxHours() * 3600000; },
  seen(){ const D = this.data(); if(D) D.seen = Date.now(); },
  fetch(id){ const n = RANCH.take(id); if(n) this.data().brought = (this.data().brought || 0) + n; return n; },

  // ---- On the Farm while you watch: at = {x, y, dir, pen (where it's going), t (herding for so long), wait} ----
  at: null,
  home(){ const b = FARMING.penBox(FARMING.areas.find(a => a.pen)); return {x: b.ix + b.iw + 16, y: b.iy - 18}; },   // (on the path above the pens)
  step(dt){
    if(!this.owned() || !RANCH.owned() || !FARMING.areas) return;
    const h = this.home(), D = this.at ||= {...h, dir: 1, pen: null, t: 0, wait: 2, last: {}};
    let go = h, box = null;
    if(!D.pen && (D.wait -= dt) <= 0) D.pen = this.next(D);
    if(D.pen){
      const a = FARMING.areas.find(r => r.pen === D.pen); if(!a){ D.pen = null; return; }
      box = FARMING.penBox(a); const mx = box.ix + box.iw / 2, my = box.iy + box.ih / 2 + 4;
      if(D.t > 0 || Math.hypot(D.x - mx, D.y - my) < 26){                // there: a few rounds, close behind the animals
        D.t += dt; const w = D.t * 2.6; go = {x: mx + Math.cos(w) * box.iw * 0.36, y: my + Math.sin(w) * box.ih * 0.3};
        this.herd(D, box);
        if(D.t > this.C().herds){
          const n = this.fetch(D.pen); if(n){ FARMING.words = [...FARMING.words || [], {x: D.x, y: D.y, text: '+' + fmt(n), t: 0}]; renderInventory(); save(); FARMING.mapT = 0; }
          D.last[D.pen] = Date.now(); D.pen = null; D.t = 0; D.wait = this.next(D) ? 1 : 4;
        }
      } else go = {x: mx, y: my};
    }
    const w = WOLF.at?.by === 'dog' && WOLF.at.phase === 'come' ? WOLF.at : null; if(w) go = w;   // (a wolf it noticed: after it)
    const dx = go.x - D.x, dy = go.y - D.y, d = Math.hypot(dx, dy), s = this.C().speed * (w ? 1.6 : 1) * dt;
    D.moving = d > 1; if(Math.abs(dx) > 1) D.dir = Math.sign(dx);
    if(d <= s){ D.x = go.x; D.y = go.y; } else { D.x += dx / d * s; D.y += dy / d * s; }
  },
  // The pen to go to: one with the most waiting, otherwise one it hasn't herded for a while.
  next(D){
    const pens = RANCH.pens().filter(id => FARMING.herd(id).length), now = Date.now();
    return pens.filter(id => RANCH.ready(id) > 0).sort((a, b) => RANCH.ready(b) - RANCH.ready(a))[0]
      || pens.find(id => id !== 'slime' && now - (D.last[id] || 0) > this.C().round * 1000) || null;
  },
  // Animals near it trot away from it, towards the middle of their pen.
  herd(D, box){
    for(const m of FARMING.herd(D.pen)){
      const x = D.x - box.ix, y = D.y - box.iy; if(Math.hypot(m.x - x, m.y - y) > 24) continue;
      m.tx = Math.max(m.minX, Math.min(m.maxX, box.iw / 2 + (m.x - x) * 0.5)); m.ty = Math.max(m.minY, Math.min(m.maxY, box.ih / 2 + 4 + (m.y - y) * 0.5)); m.wait = 0; m.run = 1.2;
    }
  },
  pics: {},
  pic(){
    const D = this.data(), frame = this.at?.moving && Math.floor(performance.now() / 110) % 2 ? 'run' : 'stand', coat = this.C().coats[D.coat || 0], key = coat.id + frame;
    return this.pics[key] ||= pixelIcon(ROWS[frame], {O: '#000', N: '#1a1010', ...coat.pal}, true);
  },
  draw(add){
    if(!this.owned() || !RANCH.owned() || !this.at) return;
    const D = this.at, z = D.moving ? Math.abs(Math.sin(performance.now() / 110)) * 1.5 + FARMING.overFence(D.x, D.y) : 0;
    add(D.x, D.y, z, FARMING.pic(this.pic()), {flip: D.dir < 0, animal: {id: 'dog', m: D}});
  },

  // ---- Tapping it: a pat, and its window ----
  tap(){
    const D = this.at; (FARMING.hearts ||= []).push({x: D.x, y: D.y, h: 11, t: 0}, {x: D.x + 5, y: D.y, h: 10, t: -0.25});
    FARMING.words = [...FARMING.words || [], {x: D.x, y: D.y, text: 'Woof!', t: 0}]; buzz(15); this.anchor = FARMING.anchorFor({x: D.x - 8, y: D.y - 8}); this.open();
  },
  open(){
    const D = this.data(), coat = this.C().coats[D.coat || 0];
    SLOTPOP.custom(this.anchor, 'Farm dog', `<div class="poplist popin herdpage">
      <div class="poprow"><img alt="" src="${pixelIcon(ROWS.stand, {O: '#000', N: '#1a1010', ...coat.pal}, true)}" style="width:calc(15*var(--sp));height:calc(9*var(--sp))"><span class="rtext"><b>${esc(D.name)}</b><small>Brought you ${fmt(D.brought || 0)} thing${D.brought === 1 ? '' : 's'} so far</small></span></div>
      <p class="sockinfo"><small>Herds the animals, which makes them happier, and brings what they make. Also while you're away, for up to ${AWAY.maxHours()} hours.</small></p>
      <div class="lbjoin herdname"><input id="dogName" maxlength="12" autocomplete="off" value="${esc(D.name)}" aria-label="Name">${UI.buy('dog', 'Rename', {value: 'name'})}</div>
      ${UI.buy('dog', 'Coat: ' + coat.name, {value: 'coat', wide: true, note: 'tap to change'})}</div>`);
  },
  act(what){
    if(what === 'buy'){ this.buy(); return FARMBOOK.open(); }
    const D = this.data(); if(!D) return;
    if(what === 'name'){ const n = document.getElementById('dogName')?.value.trim().slice(0, 12); if(n) D.name = n; }
    if(what === 'coat') D.coat = ((D.coat || 0) + 1) % this.C().coats.length;
    save(); this.open();
  },
  // Its row in the Farm book (Fields tab).
  html(){
    const C = this.C(), D = this.data(); if(!RANCH.owned()) return '';
    return `<p class="lhead">Farm dog</p><div class="stallrow"><div class="poprow"><span class="rtext"><b>${D ? esc(D.name) : 'Farm dog'}</b><small>${D ? `Brought you ${fmt(D.brought || 0)} so far` : SKILLS.level('farming') < C.level ? `From Farming Lv ${C.level}` : 'Herds the animals and brings what they make'}</small></span></div>${D ? '<small class="good">Yours</small>' : UI.buy('dog', money(C.cost) + GOLD(), {value: 'buy', off: !this.can()})}</div>`;
  },
};
