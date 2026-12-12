import {CFG} from './00-settings.js';
import {$, GOLD, S, esc, gain, money, save, setHTML, tally} from './01-basics.js';
import {buzz} from './02-mine.js';
import {BOSS} from './03-boss.js';
import {drawCounters} from './04-movement.js';
import {SLIMES} from './05-mine-helpers.js';
import {renderInventory} from './06-upgrades-inventory-shop.js';
import {UI} from './07a-ui-kit.js';
import {clock, itemOf, pixelIcon} from './10-items-pictures.js';
import {RANCH, itemPic} from './12e-finds-places.js';
import {DUNGEON} from './12m-dungeon.js';
// ===== THE SLIME PEN (at the Ranch; numbers in CFG.slimePen) =====
// Slime nets are bought at the pen. With nets in the Inventory, a fight or elite floor cleared in the Dungeon (not
// the daily run) may leave a weakened slime behind: a net catches it and it rides in the bag. Leave with the bag and
// it moves into the pen; lose the bag and it's lost too. Penned slimes make Slime gel over time (stronger kinds
// faster), also while you're away; gel sells and is bait at the lake.
// Saved: S.slimePen = {slimes: [{type (its kind number in CFG.slime.kinds), clock (when its next gel started),
// stock (gel waiting)}]}; a run's catches: S.dungeonRun.bag.slimes = [kind numbers] (shown as Caught slime).
// This file adds itself around the Dungeon and the Ranch (DUNGEON.decide / leave, RANCH.update / fill) instead of
// changing them, so their own code stays as it was.

// Placeholder pictures (until there are sprites): a net, a slime in a net, a blob of gel.
(() => {
  const set = (id, rows, pal) => { const it = itemOf(id); if(it) it.icon = pixelIcon(rows, {O: '#000', ...pal}); };
  set('slimeNet',    ['.O.......O.', 'OBO.....OBO', '.OWOWOWOWO.', '.OW.W.W.WO.', '.OWWWWWWWO.', '..OW.W.WO..', '..OWWWWWO..', '...OOOOO...'], {B: '#8a5a2a', W: '#e8e0c8'});
  set('caughtSlime', ['....OOO....', '..OOGGGOO..', '.OGWGGGGGO.', 'OWGWWGWWGWO', 'OGWGGWGGWGO', 'OWWWWWWWWWO', '.OOOOOOOOO.'], {G: '#4ac0e8', W: '#e8e0c8'});
  set('slimeGel',    ['.....O.....', '....OGO....', '...OGLGO...', '..OGLGGGO..', '..OGGGGDO..', '...OGGDO...', '....OOO....'], {G: '#5ad06a', L: '#c8ffc8', D: '#2e8a3a'});
})();

export const SLIMEPEN = {
  C(){ return CFG.slimePen; },
  pen(){ return (S.slimePen ||= {slimes: []}).slimes; },
  kind(type){ return CFG.slime.kinds[type] || CFG.slime.kinds[0]; },
  every(type){ return this.C().every / (1 + this.C().kindSpeed * type); },   // (seconds per gel)
  ranchOwned(){ return !!S.shop?.ranch; },

  // Time passing (also while away): each slime adds gel to its own stock, up to cap.
  update(){
    const now = Date.now(), cap = this.C().cap;
    for(const s of this.pen()){
      const ms = this.every(s.type) * 1000;
      if(s.stock >= cap){ s.clock = now; continue; }
      const n = Math.floor((now - s.clock) / ms);
      if(n <= 0) continue;
      s.stock = Math.min(cap, s.stock + n);
      s.clock = s.stock >= cap ? now : s.clock + n * ms;
    }
  },
  stock(){ return this.pen().reduce((n, s) => n + s.stock, 0); },

  // The Dungeon: a floor just cleared. Maybe a weakened slime is left: a net catches it (into the bag).
  afterClear(R){
    const C = this.C(), B = R.bag;
    if(R.daily || !['fight', 'elite'].includes(R.room) || !this.ranchOwned()) return;
    for(let k = 0; k < C.perFloor && (S.inv.slimeNet || 0) > 0; k++){
      if(Math.random() >= C.catchChance) continue;
      const types = R.enemies.map(e => e.type).filter(t => t != null), type = types.length ? types[Math.floor(Math.random() * types.length)] : 0;
      S.inv.slimeNet--;
      (B.slimes ||= []).push(type);
      B.items.caughtSlime = (B.items.caughtSlime || 0) + 1;    // (shown in the bag)
      R.log = `${R.log || 'Cleared!'} A weakened ${this.kind(type).name.toLowerCase()} is caught in a net!`;
    }
  },
  // Leaving with the bag: its slimes move into the pen (the ones that don't fit are let go). They never go into the
  // Inventory: the bag's Caught slime count is taken out before the bag is shared out.
  takeHome(R){
    const B = R?.bag; if(!B) return;
    const caught = B.slimes || [];
    delete B.items.caughtSlime; B.slimes = [];
    if(R.phase === 'lost' || !caught.length) return;
    const room = Math.max(0, this.C().max - this.pen().length), kept = caught.slice(0, room);
    for(const type of kept) this.pen().push({type, clock: Date.now(), stock: 0});
    const freed = caught.length - kept.length;
    if(kept.length) BOSS.note(`${kept.length} slime${kept.length > 1 ? 's' : ''} to the Ranch`, freed ? `${freed} let go: the pen is full` : 'Safe in the slime pen');
    else BOSS.note('The slime pen is full', `${freed} slime${freed > 1 ? 's' : ''} let go`);
  },

  // The pen's buttons: buy a net, collect the gel, let the weakest slime go.
  tap(v){
    if(v === 'net'){ const p = this.C().netPrice; if(S.gold < p) return; S.gold -= p; gain('slimeNet', 1); drawCounters(); }
    else if(v === 'collect'){ const n = this.stock(); if(!n) return; for(const s of this.pen()) s.stock = 0; gain('slimeGel', n); tally('ranch'); buzz(25, 'drop'); }
    else if(v === 'free'){ const P = this.pen(); if(!P.length) return; let k = 0; P.forEach((s, i) => { if(s.type < P[k].type) k = i; }); gain('slimeGel', P[k].stock); P.splice(k, 1); }
    else return;
    renderInventory(); save(); this.fill();
  },

  // The pen's window, under the animals.
  fill(){
    if(!RANCH.open()) return;
    this.update();
    const C = this.C(), P = this.pen(), nets = S.inv.slimeNet || 0;
    const herd = P.length ? P.map(s => `<img class="animal" alt="${esc(this.kind(s.type).name)}" title="${esc(this.kind(s.type).name)}: gel every ${clock(this.every(s.type))}" src="${SLIMES.look(s.type, 'ground')}" style="width:calc(19*var(--sp));height:calc(11*var(--sp))">`).join('')
      : '<span class="sockinfo">None yet: catch weakened slimes in the Dungeon</span>';
    const next = P.filter(s => s.stock < C.cap).map(s => s.clock + this.every(s.type) * 1000 - Date.now());
    setHTML($('slimePenBody'), `<div class="row mwin placewin"><div class="mwin-title"><span>Slime pen</span><small>${P.length}/${C.max}</small></div>
      <div class="herd">${herd}</div>
      <p class="sockinfo">${itemPic('slimeGel')} from each slime, faster for stronger kinds · they don't eat${next.length ? ` · next ${clock(Math.max(0, Math.ceil(Math.min(...next) / 1000)))}` : ''}</p>
      <p class="sockinfo">${itemPic('slimeNet', nets)} Take nets into the Dungeon: a weakened slime is sometimes left after a fight (${Math.round(C.catchChance * 100)}% a floor).</p>
      <div class="phrow"><span>${itemPic('slimeGel', this.stock())} ready</span>
        ${UI.buy('slimepen', 'Collect', {value: 'collect', off: !this.stock()})}
        ${UI.buy('slimepen', `${money(C.netPrice)}${GOLD()}`, {value: 'net', off: S.gold < C.netPrice, note: 'slime net'})}
        ${UI.buy('slimepen', 'Let go', {value: 'free', off: !P.length, note: 'the weakest'})}</div></div>`);
  },
};

// Around the Dungeon: catching after a floor is cleared, the catches home when you leave.
const decide = DUNGEON.decide;
DUNGEON.decide = function(R){
  const fighting = R?.phase === 'fight', over = decide.call(this, R);
  if(fighting && R.phase === 'cleared'){ const before = R.log; SLIMEPEN.afterClear(R); if(R.log !== before){ save(); this.fill(); } }
  return over;
};
const leave = DUNGEON.leave;
DUNGEON.leave = function(){
  const R = this.run;
  if(R && R.phase !== 'fight') SLIMEPEN.takeHome(R);
  return leave.call(this);
};
// Around the Ranch: the pen's time passes with the animals', and its window is drawn after theirs.
const ranchUpdate = RANCH.update, ranchFill = RANCH.fill;
RANCH.update = function(){ ranchUpdate.call(this); SLIMEPEN.update(); };
RANCH.fill = function(){ ranchFill.call(this); SLIMEPEN.fill(); };
