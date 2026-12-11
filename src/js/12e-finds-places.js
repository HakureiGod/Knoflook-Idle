import {CFG, SPRITES, spriteSize} from './00-settings.js';
import {$, GOLD, S, esc, fmt, gain, money, randomInt, save, setHTML, tally} from './01-basics.js';
import {ORE_FLY, buzz} from './02-mine.js';
import {BOSS} from './03-boss.js';
import {drawCounters} from './04-movement.js';
import {renderInventory} from './06-upgrades-inventory-shop.js';
import {blankArea} from './09-pond-tools-equipment.js';
import {clock, iconSize, itemOf, pixelIcon} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {LAYERRULE} from './12d-health-layers-goals-collection.js';
import {BONUS} from './12h-bonus.js';
import {INBOX} from './12i-inbox.js';
import {DUNGEON} from './12m-dungeon.js';
import {HUNT} from './12p-hunt.js';
import {RAID} from './12q-raid.js';
import {QUARRY} from './12s-quarry.js';
import {render} from './14-ui-loop.js';
// ===== PLACEHOLDER PICTURES (until there are sprites) =====
// Drawn here, one letter per pixel (see pixelIcon): geodes, fossils, meteorite pieces, the ancient relics, animal
// goods, the omelette, and the Hunting grounds' creatures and Ranch animals. Replace them with your own sprites.
(() => {
  const set = (id, rows, pal) => { const it = itemOf(id) || CFG.relics.find(r => r.id === id); if(it) it.icon = pixelIcon(rows, {O: '#000', ...pal}); };
  set('geode', ['...OOOOO...', '..OGGGGGO..', '.OGGPPPGGO.', 'OGGPLLLPGGO', 'OGPLWLLPGGO', 'OGGPLLPGGO.', '.OGGPPGGO..', '..OOOOOO...'], {G: '#6f6a64', P: '#7a3fb0', L: '#b98af0', W: '#fff'});
  set('fossilShell', ['....OOO....', '..OOBBBOO..', '.OBBDBDBBO.', 'OBDBBDBBDBO', 'OBBDBDBDBBO', '.OBBBDBBBO.', '..OOOOOOO..'], {B: '#cfc2a4', D: '#8a7c5e'});
  set('fossilFish', ['...........', 'OOOO..OOOO.', 'OBBO.OBDBBO', '.OBBOBBDBDO', 'OBBO.OBDBBO', 'OOOO..OOOO.'], {B: '#cfc2a4', D: '#7a6c4e'});
  set('fossilTooth', ['..OOOOOO...', '.OBBBBBBO..', '.OBBDBBBO..', '..OBBBBO...', '..OBBBO....', '...OBBO....', '...OBO.....', '....O......'], {B: '#ece4cc', D: '#a89c7e'});
  { const it = itemOf('fossilSkull'); if(it && SPRITES.fossilSkull) Object.assign(it, {icon: SPRITES.fossilSkull, ...spriteSize('fossilSkull')}); }   // (your sprite)
  set('meteorite', ['...OOOO....', '..ODDMDO...', '.ODMDDDMO..', 'ODDDRDDDDO.', 'OMDDDDMDDO.', '.ODDMDDDO..', '..OOOOOO...'], {D: '#3a3446', M: '#6a6080', R: '#ff6a2a'});
  set('goldenCrown', ['...........', 'O..O..O..O.', 'OYOYOYOYOYO', 'OYYYYYYYYYO', 'OYRYYBYYGYO', 'OYYYYYYYYYO', '.OOOOOOOOO.'], {Y: '#f2c43a', R: '#d42335', B: '#2f63d8', G: '#22a54f'});
  set('ancientCoin', ['...OOOOO...', '..OYYYYYO..', '.OYDYYYDYO.', '.OYYDDDYYO.', '.OYDYYYDYO.', '..OYYYYYO..', '...OOOOO...'], {Y: '#e8b53a', D: '#9a6a12'});
  set('stoneIdol', ['...OOOOO...', '..OGGGGGO..', '..OGOGOGO..', '..OGGGGGO..', '..OGOOOGO..', '...OGGGO...', '..OGGGGGO..', '..OGGGGGO..', '..OOOOOOO..'], {G: '#8a8478'});
  set('jadeMask', ['..OOOOOOO..', '.OJJJJJJJO.', 'OJJOJJJOJJO', 'OJJJJJJJJJO', '.OJJJLJJJO.', '..OJJJJJO..', '...OOOOO...'], {J: '#3aa86a', L: '#9ff0b8'});
  set('crystalChalice', ['.OOOOOOOOO.', '.OCWCCCCCO.', '..OCCCCCO..', '...OCCCO...', '....OCO....', '....OCO....', '..OOOOOOO..'], {C: '#9fdcf0', W: '#fff'});
  set('leather', ['...........', '.OOOOOOOOO.', 'OBBBBBBBBBO', 'OBDBBBBBDBO', 'OBBBBBBBBBO', '.OBBBBBBBO.', '..OOOOOOO..'], {B: '#9a5a2a', D: '#6a3a14'});
  set('bone', ['OO.......OO', 'OWO.....OWO', '.OWOOOOOWO.', '..OWWWWWO..', '.OWOOOOOWO.', 'OWO.....OWO', 'OO.......OO'], {W: '#f2ecda'});
  set('egg', ['....OOO....', '...OWWWO...', '..OWWWWLO..', '..OWWWWWO..', '..OWWWWWO..', '...OWWWO...', '....OOO....'], {W: '#fbf3df', L: '#fff'});
  set('milk', ['...OOOO....', '...OWWO....', '..OBBBBO...', '..OWWWWO...', '..OWWWWO...', '..OWWWWO...', '..OOOOOO...'], {W: '#ffffff', B: '#4a86d8'});
  set('wool', ['...OOOOO...', '..OWWLWWO..', '.OWLWWWLWO.', '.OWWWLWWWO.', '.OWLWWWLWO.', '..OWWLWWO..', '...OOOOO...'], {W: '#f0ece2', L: '#cfc8b8'});
  set('omelette', ['...........', '...OOOOO...', '.OOYYYYYOO.', 'OYYYWYYYYYO', 'OYYYYYYWYYO', '.OOOOOOOOO.'], {Y: '#f2c84a', W: '#fff0a0'});
})();
// Creatures and animals (art pixels; drawn exactly that size).
const CREATURE_SIZE = {};   // (each one's size in art pixels: shown at exactly that, like every sprite)
export const CREATURE_PICS = (() => {
  const draw = (id, rows, pal) => { CREATURE_SIZE[id] = [rows[0].length, rows.length]; return pixelIcon(rows, pal, true); };
  const beast = (id, B, D) => draw(id, ['....OOOO.........', '...OBBBBOOOO.....', '..OBBBBBBBBBOOO..', '.OBBBBBBBBBBBBWO.', 'OBBBBBBBBBBBBBBNO', 'OBBBBBBBBBBBBBBBO', '.ODDDDDDDDDDDDDO.', '..OBO.OBO.OBO.OBO', '..OOO.OOO.OOO.OOO'], {O: '#000', B, D, W: '#fff', N: '#2a1a14'});
  return {
    boar: beast('boar', '#7a4a2a', '#4e2c16'), wolf: beast('wolf', '#8a8c94', '#55575e'), bear: beast('bear', '#5a3a22', '#3a2412'),
    beetle: draw('beetle', ['...O.....O...', '....O...O....', '...OOOOOOO...', '..OGGGOGGGO..', '.OGLGGOGGLGO.', '.OGGGGOGGGGO.', '.OGGGGOGGGGO.', '..OGGGOGGGO..', '.O.OOOOOOO.O.', 'O..O..O..O..O'], {O: '#000', G: '#2e5a2a', L: '#6abf5a'}),
    chicken: draw('chicken', ['...OO....', '..ORRO...', '.OWWWWO..', 'OYOWWWWOO', '.OWWWWWWO', '.OWWWWWWO', '..OWWWWO.', '...O..O..', '...O..O..'], {O: '#000', W: '#fbf6ea', R: '#d42335', Y: '#f2a83a'}),
    cow: draw('cow', ['O.........O.....', '.OOOOOOOOOO.....', '.OWWKWWWKWWOOO..', 'OWWWKKWWWWWWWWO.', 'OWWKKWWWWKKWWWO.', '.OWWWWWWWWKWWPO.', '..OOOOOOOOOOOO..', '..OWO.OWO.OWO.O.', '..OO..OO..OO....'], {O: '#000', W: '#f4f0e6', K: '#2a2a2a', P: '#f0a0b0'}),
    sheep: draw('sheep', ['..OOOOOOOO....', '.OWWWWWWWWOOO.', 'OWWWWWWWWWOKKO', 'OWWWWWWWWWOKWO', 'OWWWWWWWWWOKKO', '.OWWWWWWWWOO..', '..OKO.OKO.....', '..OOO.OOO.....'], {O: '#000', W: '#f0ece2', K: '#3a3430'}),
  };
})();

// ===== RELICS (see CFG.relics) =====
// Found ones: S.found[relic id]. Their bonuses count for good.
export const RELICS = {
  found: id => !!(S.found || {})[id],
  unfound: () => CFG.relics.filter(r => !RELICS.found(r.id)),
  // An ancient relic found (a random one you don't have yet, if none is given): its bonus from now on, and a note.
  give(id){
    const left = this.unfound(), r = id ? CFG.relics.find(x => x.id === id) : left[randomInt(left.length)];
    if(!r || this.found(r.id)){ const v = (r || CFG.relics[0]).value; S.gold += v; drawCounters(); BOSS.note('A relic you already have', `Sold for ${money(v)} gold`); return null; }
    (S.found ||= {})[r.id] = 1;
    BOSS.note('Ancient relic: ' + r.name + '!', BONUS.text(r.bonus)); INBOX.add('Ancient relic: ' + r.name, BONUS.text(r.bonus), itemOf(r.id) || r);
    buzz(80, 'drop'); save(); render();
    return r;
  },
};

// ===== FINDS WHILE DIGGING (see CFG.finds) =====
// A broken block may give a geode, a fossil, a meteorite piece (only in The Core) or, very rarely, an ancient relic.
export const FINDS = {
  fossils: () => CFG.treasures.filter(t => t.fossil),
  pick(list){ let r = Math.random() * list.reduce((n, x) => n + (x.odds || 1), 0); return list.find(x => (r -= (x.odds || 1)) < 0) || list[0]; },
  // A random gem (by odds; layer gems too, so geodes and the Dungeon can give any of them).
  gem(){ return this.pick(CFG.gems); },
  broke(r, c, el){
    const F = CFG.finds, layer = S.layer || 1, got = new Map(), add = id => { const it = itemOf(id); got.set(it, (got.get(it) || 0) + 1); };
    if(S.depth >= F.geodeDepth && Math.random() < F.geode) add('geode');
    if(layer >= F.fossilLayer && Math.random() < F.fossil) add(this.pick(this.fossils()).id);
    if(LAYERRULE.index() === 6 && Math.random() < F.meteorite) add('meteorite');
    if(layer >= F.relicLayer && RELICS.unfound().length && Math.random() < F.relic) RELICS.give();
    if(!got.size) return;
    for(const [it, n] of got) gain(it.id, n);
    if(el) ORE_FLY.drop(el, got);
    renderInventory();
  },
  // Geodes opened (one, or all of them): a gem each, or now and then a fossil or a meteorite piece.
  openGeode(anchor, all = false){
    const count = all ? S.inv.geode || 0 : Math.min(1, S.inv.geode || 0);
    if(!count) return;
    const rect = anchor.getBoundingClientRect();
    S.inv.geode -= count;
    const W = CFG.finds.geodeHolds, total = Object.values(W).reduce((a, b) => a + b, 0), got = {};
    for(let k = 0; k < count; k++){
      let roll = Math.random() * total, kind = 'gem';
      for(const [id, w] of Object.entries(W)) if((roll -= w) < 0){ kind = id; break; }
      const id = kind === 'fossil' ? this.pick(this.fossils()).id : kind === 'meteorite' ? 'meteorite' : this.gem().id;
      got[id] = (got[id] || 0) + 1;
    }
    for(const [id, n] of Object.entries(got)) gain(id, n);
    save(); renderInventory();
    const button = document.querySelector('[data-opengeode]') || {getBoundingClientRect: () => rect, contains: () => false, closest: () => null};
    const rows = Object.entries(got).sort((a, b) => b[1] - a[1]).map(([id, n]) => { const item = itemOf(id);
      return `<div class="poprow"><img alt="" src="${item.icon}"${iconSize(item, true)}><span class="rtext"><b>${n > 1 ? n + '× ' : ''}${esc(item.name)}</b></span></div>`; }).join('');
    SLOTPOP.custom(button, count > 1 ? `${count} geodes` : 'Geode', `<div class="poplist popin">${rows}</div>`);
    buzz(25, 'drop');
  },
};

// ===== THE NEW PLAY AREAS =====
// Each is a screen over the mine (which keeps going underneath), opened from its card on the Surface tab once
// bought, with a Back to mine button (see blankArea).
export const itemPic = (id, n) => { const it = itemOf(id); return it ? `<span class="tpic" title="${esc(it.name)}"><img alt="${esc(it.name)}" src="${it.icon}"${iconSize(it, true)}>${n != null ? `<small>${fmt(n)}</small>` : ''}</span>` : ''; };
const RANCH_AREA = blankArea('ranch');   // (the Hunting grounds, the Dungeon and Raids are windows: see HUNT, DUNGEON, RAID)

// (The Hunting grounds: a 3D window of their own, see HUNT.)

// ----- RANCH (see CFG.ranch) -----
export const RANCH = {
  ...RANCH_AREA,
  show(){ RANCH_AREA.show(); this.fill(); },
  data(){ return S.ranch ||= {}; },
  pen(id){ return this.data()[id] ||= {n: 0, clock: Date.now(), stock: 0}; },
  price(A){ return Math.ceil(A.price * A.growth ** this.pen(A.id).n); },
  crops(){ return CFG.crops.filter(c => S.inv[c.id] > 0).sort((a, b) => a.value - b.value); },
  cropCount(){ return CFG.crops.reduce((n, c) => n + (S.inv[c.id] || 0), 0); },
  // Time passing (also while away): each animal makes its product every "every" seconds, eating a crop each time.
  update(){
    const now = Date.now();
    for(const A of CFG.ranch.animals){
      const P = this.pen(A.id);
      if(!P.n){ P.clock = now; continue; }
      let cycles = Math.min(500, Math.floor((now - P.clock) / (A.every * 1000)));
      if(cycles <= 0) continue;
      P.clock += cycles * A.every * 1000;
      for(; cycles > 0; cycles--) for(let k = 0; k < P.n && P.stock < A.cap * P.n; k++){
        const crop = this.crops()[0];
        if(!crop){ cycles = 0; break; }
        S.inv[crop.id]--; P.stock++;
      }
    }
  },
  buy(id){ const A = CFG.ranch.animals.find(a => a.id === id), P = this.pen(id), price = this.price(A);
    if(!A || P.n >= A.max || S.gold < price) return;
    S.gold -= price; if(!P.n) P.clock = Date.now(); P.n++;
    drawCounters(); save(); this.fill(); },
  collect(id){ const A = CFG.ranch.animals.find(a => a.id === id), P = this.pen(id);
    if(!P.stock) return;
    gain(A.product, P.stock); P.stock = 0; tally('ranch');
    renderInventory(); save(); buzz(25, 'drop'); this.fill(); },
  fill(){
    if(!this.open()) return;
    this.update();
    const pens = CFG.ranch.animals.map(A => {
      const P = this.pen(A.id), price = this.price(A), next = P.n ? Math.max(0, Math.ceil((P.clock + A.every * 1000 - Date.now()) / 1000)) : 0;
      const herd = P.n ? Array.from({length: P.n}, () => `<img class="animal" alt="${esc(A.one)}" src="${CREATURE_PICS[A.id]}" style="width:calc(${CREATURE_SIZE[A.id][0]}*var(--sp));height:calc(${CREATURE_SIZE[A.id][1]}*var(--sp))">`).join('') : '<span class="sockinfo">None yet</span>';
      return `<div class="row mwin placewin"><div class="mwin-title"><span>${esc(A.name)}</span><small>${P.n}/${A.max}</small></div>
        <div class="herd">${herd}</div>
        <p class="sockinfo">${itemPic(A.product)} every ${clock(A.every)} each · eats 1 crop${P.n ? ` · next ${clock(next)}` : ''}</p>
        <div class="phrow"><span>${itemPic(A.product, P.stock)} ready</span>
          <button class="buy" data-ranchcollect="${A.id}"${P.stock ? '' : ' disabled'}><span>Collect</span></button>
          <button class="buy" data-ranchbuy="${A.id}"${P.n >= A.max || S.gold < price ? ' disabled' : ''}><span>${P.n >= A.max ? 'Full' : money(price) + GOLD()}</span><small>${P.n >= A.max ? '' : esc(A.one.toLowerCase())}</small></button></div></div>`; }).join('');
    setHTML($('ranchBody'), `<p class="placenote">Crops to feed them: <b>${fmt(this.cropCount())}</b>${this.cropCount() ? '' : ' (grow some on the Farm)'}</p>${pens}`);
  },
};

// (The Dungeon: see 12m-dungeon.js.)

// Every frame / every refresh: the fights, and time passing at the traps and the Ranch (also while you're not there).
export const PLACES2 = {
  step(dt){ HUNT.step(dt); DUNGEON.step(dt); RAID.step(dt); QUARRY.step(dt); },
  update(){
    HUNT.traps(); RANCH.update(); RAID.update(); QUARRY.cartUpdate();
    if(RANCH.open()) RANCH.fill();
  },
};
$('ranchBack').addEventListener('click', () => RANCH.hide());
