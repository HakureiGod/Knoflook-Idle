import {CFG, SPRITES, spriteSize} from './00-settings.js';
import {S, esc, fmt, gain, money, randomInt, save, tally} from './01-basics.js';
import {AREAS} from './01c-areas.js';
import {WORLD} from './01d-world.js';
import {ORE_FLY, buzz} from './02-mine.js';
import {BOSS} from './03-boss.js';
import {drawCounters} from './04-movement.js';
import {renderInventory, shopReady} from './06-upgrades-inventory-shop.js';
import {FARMING} from './09b-farm.js';
import {HERD} from './09b6-farm-animals.js';
import {DOG} from './09b7-farm-dog.js';
import {FARMYARD} from './09c3-farm-yard.js';
import {FARMFEST} from './09c4-farm-fair.js';
import {iconSize, itemOf, pixelIcon} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {LAYERRULE} from './12d-health-layers-goals-collection.js';
import {BONUS} from './12h-bonus.js';
import {INBOX} from './12i-inbox.js';
import {SLIMEPEN} from './12t-slime-pen.js';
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
  // The Farm and its pens: manure, the golden products, the Golden seed, and the farm meals.
  set('manure', ['...........', '....OO.....', '...OBBO....', '..OBDBBO...', '.OBBBBDBO..', 'OBDBBBBBBO.', '.OOOOOOOO..'], {B: '#6a4826', D: '#3e2a14'});
  set('goldenEgg', ['....OOO....', '...OYYYO...', '..OYYYYWO..', '..OYYYYYO..', '..ODYYYYO..', '...ODDYO...', '....OOO....'], {Y: '#f2c43a', W: '#fff6c0', D: '#b07a10'});
  set('cream', ['...OOOO....', '...OWWO....', '..OPPPPO...', '..OWWWWO...', '..OWYWWO...', '..OWWWWO...', '..OOOOOO...'], {W: '#fff8ec', P: '#e8b53a', Y: '#fff0c0'});
  set('fineWool', ['...OOOOO...', '..OWWYWWO..', '.OWYWWWYWO.', '.OWWWYWWWO.', '.OWYWWWYWO.', '..OWWYWWO..', '...OOOOO...'], {W: '#fffaf0', Y: '#f2d46a'});
  set('truffle', ['...........', '...OOOOO...', '..OBBDBBO..', '.OBDBBBDBO.', '.OBBBDBBBO.', '.ODBBBBDBO.', '..OBDBBBO..', '...OOOOO...'], {B: '#5a4238', D: '#35261f'});
  set('goldenTruffle', ['...........', '...OOOOO...', '..OBBDWBO..', '.OBDBBBDBO.', '.OBBBDBBBO.', '.ODBBBBDBO.', '..OBDBBBO..', '...OOOOO...'], {B: '#f2c43a', D: '#b07a10', W: '#fff6c0'});
  set('honey', ['..OOOOOOO..', '..OPPPPPO..', '...OOOOO...', '..OYYYYYO..', '.OYWYYYYDO.', '.OYWYYYYDO.', '.OYYYYYYDO.', '..OYYYYDO..', '...OOOOO...'], {Y: '#f2a81e', W: '#ffe9a0', D: '#c07810', P: '#e8d8b0'});
  set('flour', ['...OO.OO...', '...OWOWO...', '....OOO....', '...OWWWO...', '..OWWWWWO..', '.OWWGGGWWO.', '.OWWWGWWWO.', '.OWWWWWWDO.', '..OOOOOOO..'], {W: '#f8f2e4', G: '#d9b44a', D: '#d0c4a8'});
  set('feed', ['..Y..Y.Y...', '.OYYOYYOYO.', '.OOOOOOOOO.', '.OBBBBBBBO.', '.OBBLLLBBO.', '.OBLBBBLBO.', '.OBBLLLBBO.', '.ODBBBBBDO.', '..OOOOOOO..'], {B: '#b0834a', L: '#f2d16b', D: '#8a6030', Y: '#f2d16b'});
  set('honeyCake', ['...........', '....YY.....', '..OOYYYOO..', '.OYYYYYYYO.', 'OCYCYYCYCCO', 'OCCCCCCCCCO', 'OWWWWWWWWWO', 'OCCCCCCCCCO', '.OOOOOOOOO.'], {Y: '#f2a81e', C: '#e0a860', W: '#fff4d8'});
  set('trufflePasta', ['...........', '....B..B...', '..OOYYYYO..', '.OYPYBYPYO.', 'OYYYPYYYPYO', 'OWWWWWWWWWO', '.OWWWWWWWO.', '..OOOOOOO..'], {Y: '#f0d890', P: '#d0a850', B: '#5a4238', W: '#f4eee0'});
  set('goldenSeed', ['.OOOOOOOO..', '.OWWWWWWO..', '.OWYYYYWO..', '.OWYWWYWO..', '.OWWWWWWO..', '.OPPPPPPO..', '.OPPPPPPO..', '.OOOOOOOO..'], {W: '#fff6c0', Y: '#f2c43a', P: '#e8b53a'});
  set('heirloomSeed', ['.OOOOOOOO..', '.OWWWWWWO..', '.OWYYYYWO..', '.OWYWWYWO..', '.OWWWWWWO..', '.OPPPPPPO..', '.OPPPPPPO..', '.OOOOOOOO..'], {W: '#f6e8ff', Y: '#b86ad8', P: '#8a4ab0'});
  set('bread', ['...........', '...OOOOO...', '..OLLLLLO..', '.OLMLMLMMO.', '.OMMMMMMDO.', '.ODDDDDDDO.', '..OOOOOOO..'], {L: '#f0c070', M: '#c88a3a', D: '#7a4a14'});
  set('cheese', ['...........', '......OO...', '....OOYYO..', '..OOYYYYYO.', '.OYYDYYYYO.', '.OYYYYYDYO.', '.OYDYYYYYO.', '.OOOOOOOOO.'], {Y: '#f2d04a', D: '#c8a020'});
  const bowl = (id, M, L) => set(id, ['...........', '..L.L.L....', '...L.L.L...', '.OOOOOOOOO.', 'OMMLMMMLMMO', 'OWWWWWWWWWO', '.OWWWWWWWO.', '..OOOOOOO..'], {M, L, W: '#f4eee0'});
  bowl('veggieStew', '#d0702a', '#e8e8e8'); bowl('berriesCream', '#ff4a6e', '#fff8f0');
  const pie = (id, F) => set(id, ['...........', '...OOOOO...', '.OOCFCFCOO.', 'OCFCFCFCFCO', 'OCCCCCCCCCO', '.ODDDDDDDO.', '..OOOOOOO..'], {C: '#f0c070', F, D: '#a0682a'});
  pie('pumpkinPie', '#ff9a1f'); pie('applePie', '#d42d2d'); pie('prizePie', '#ffe080');
  set('breakfast', ['...........', '..OOOOOOO..', '.OWWWWWWWO.', 'OWYYWWMMMWO', 'OWYYWBBWWWO', 'OWWWWBBWWWO', '.OWWWWWWWO.', '..OOOOOOO..'], {W: '#f4eee0', Y: '#f2c84a', M: '#c94a4a', B: '#c88a3a'});
  set('omelette', ['...........', '...OOOOO...', '.OOYYYYYOO.', 'OYYYWYYYYYO', 'OYYYYYYWYYO', '.OOOOOOOOO.'], {Y: '#f2c84a', W: '#fff0a0'});
})();
// Prime crops (from the Farm): the crop's own picture with a little gold star in its top right corner.
for(const pc of CFG.primeCrops){
  const crop = itemOf(pc.prime); Object.assign(pc, {icon: crop.icon, iconW: crop.iconW, iconH: crop.iconH});
  const img = new Image();
  img.onload = () => {
    const c = Object.assign(document.createElement('canvas'), {width: img.naturalWidth, height: img.naturalHeight}), g = c.getContext('2d'), x = c.width - 5;
    g.drawImage(img, 0, 0);
    ['..O..', '.OYO.', 'OYWYO', '.OYO.', '..O..'].forEach((row, y) => [...row].forEach((ch, dx) => { const col = {O: '#000', Y: '#f2c43a', W: '#fff6c0'}[ch]; if(col){ g.fillStyle = col; g.fillRect(x + dx, y, 1, 1); } }));
    pc.icon = c.toDataURL();
  };
  img.src = crop.icon;
}
// Creatures and animals (art pixels; drawn exactly that size).
export const CREATURE_ROWS = {};   // (each one's pixels and their colors: the Farm's animals come in more colors, see HERD)
export const CREATURE_SIZE = {};   // (each one's size in art pixels: shown at exactly that, like every sprite)
export const CREATURE_PICS = (() => {
  const draw = (id, rows, pal) => { CREATURE_SIZE[id] = [rows[0].length, rows.length]; CREATURE_ROWS[id] = [rows, pal]; return pixelIcon(rows, pal, true); };
  const beast = (id, B, D) => draw(id, ['....OOOO.........', '...OBBBBOOOO.....', '..OBBBBBBBBBOOO..', '.OBBBBBBBBBBBBWO.', 'OBBBBBBBBBBBBBBNO', 'OBBBBBBBBBBBBBBBO', '.ODDDDDDDDDDDDDO.', '..OBO.OBO.OBO.OBO', '..OOO.OOO.OOO.OOO'], {O: '#000', B, D, W: '#fff', N: '#2a1a14'});
  return {
    boar: beast('boar', '#7a4a2a', '#4e2c16'), wolf: beast('wolf', '#8a8c94', '#55575e'), bear: beast('bear', '#5a3a22', '#3a2412'),
    beetle: draw('beetle', ['...O.....O...', '....O...O....', '...OOOOOOO...', '..OGGGOGGGO..', '.OGLGGOGGLGO.', '.OGGGGOGGGGO.', '.OGGGGOGGGGO.', '..OGGGOGGGO..', '.O.OOOOOOO.O.', 'O..O..O..O..O'], {O: '#000', G: '#2e5a2a', L: '#6abf5a'}),
    chicken: draw('chicken', ['...OO....', '..ORRO...', '.OWWWWO..', 'OYOWWWWOO', '.OWWWWWWO', '.OWWWWWWO', '..OWWWWO.', '...O..O..', '...O..O..'], {O: '#000', W: '#fbf6ea', R: '#d42335', Y: '#f2a83a'}),
    cow: draw('cow', ['O.........O.....', '.OOOOOOOOOO.....', '.OWWKWWWKWWOOO..', 'OWWWKKWWWWWWWWO.', 'OWWKKWWWWKKWWWO.', '.OWWWWWWWWKWWPO.', '..OOOOOOOOOOOO..', '..OWO.OWO.OWO.O.', '..OO..OO..OO....'], {O: '#000', W: '#f4f0e6', K: '#2a2a2a', P: '#f0a0b0'}),
    pig: draw('pig', ['..........OO..OO', '...OOOOOOOOPOOPO', '.OOPPPPPPPPPPPPO', 'O.OPPDDPPPPPEPPO', '.OOPDDDPPPPPPNNN', '..OPPDPPPDDPPNEN', '..OPPPPPPDDPPNNN', '...OPOOPOOPOOPO.', '...OOOOOOOOOOOO.'], {O: '#000', P: '#f4a8b4', D: '#e8909e', N: '#ffc8d0', E: '#2a1a1e'}),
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
// (The Hunting grounds, the Dungeon and Raids are windows: see HUNT, DUNGEON, RAID. The Ranch is part of the Farm.)

// ----- THE FARM'S PENS (the Ranch, see CFG.ranch; drawn and tapped on the Farm, see FARMING) -----
// Saved: S.shop.ranch (the pens bought), S.ranch[kind] = {list: [each animal, see HERD], clock, goods: {item: how many}, feed}.
// feed: the crop they're given (none: their favourites first, then the cheapest crop).
export const RANCH = {
  C: () => CFG.ranch,
  owned: () => !!S.shop.ranch,
  data(){ return S.ranch ||= {}; },
  animal: id => CFG.ranch.animals.find(a => a.id === id),
  pen(id){
    const P = this.data()[id] ||= {list: [], clock: Date.now()};
    P.goods ||= {};
    if(!P.list){                                             // (older saves: only how many, with one happiness: each gets a name and a color of its own)
      P.list = []; for(let k = 0; k < (P.n || 0); k++) P.list.push(HERD.make(id, {happy: P.happy, pet: P.pet}));
      delete P.n; delete P.happy; delete P.pet;
    }
    if(P.stock){ const A = this.animal(id); P.goods[A.product] = (P.goods[A.product] || 0) + P.stock; }   // (older saves: one pile of products)
    delete P.stock;
    return P;
  },
  price(A){ return Math.ceil(A.price * A.growth ** this.pen(A.id).list.length); },
  waiting(A){ const G = this.pen(A.id).goods; return (G[A.product] || 0) + (G[A.golden] || 0); },   // (manure doesn't count towards the cap)
  happy(P){ return P.list.length ? P.list.reduce((n, a) => n + a.happy, 0) / P.list.length : 0; },   // (a pen's, on average)
  cap: A => Math.round(A.cap * FARMYARD.room()),                // (what waits for each animal at most: more with a barn)
  grown(A, at){ return this.pen(A.id).list.filter(a => HERD.grown(A.id, a, at)); },
  speed(P){ return 1 + this.C().care.happySpeed * this.happy(P) / 100; },
  // How many of a crop you keep for yourself (S.farm.keep): the animals leave that many alone.
  keep: id => S.farm?.keep?.[id] || 0,
  spare(id){ return Math.max(0, (S.inv[id] || 0) - this.keep(id)); },
  setKeep(v){ const [id, by] = v.split('|'), K = (S.farm ||= {plots: {}}).keep ||= {}; K[id] = Math.max(0, (K[id] || 0) + +by); save(); FARMING.openKeep(); },
  plain(){ return CFG.crops.filter(c => this.spare(c.id) > 0).sort((a, b) => a.value - b.value); },
  cropCount(){ return CFG.crops.reduce((n, c) => n + this.spare(c.id), 0); },
  // What a pen eats next: its chosen crop while there is some, otherwise a favourite, otherwise the cheapest.
  nextFood(A, P){
    if(!P.feed && S.inv.feed > 0) return 'feed';
    if(P.feed && this.spare(P.feed) > 0) return P.feed;
    const have = this.plain();
    return (have.find(c => A.likes.includes(c.id)) || have[0])?.id || null;
  },
  // One animal (a) eats a crop: happiness by what it was. False: nothing to eat.
  eat(A, P, a){
    const id = this.nextFood(A, P); if(!id) return false;
    const K = this.C().care, base = itemOf(id).prime || id, liked = base === 'feed' || A.likes.includes(base);
    S.inv[id]--;
    a.happy = Math.min(100, a.happy + (liked ? (itemOf(id).prime || base === 'feed' ? K.primeUp : K.favUp) : K.otherUp));
    return true;
  },
  // Time passing (also while away): each animal makes its product every "every" seconds (faster when happy),
  // eating a crop each time (more in winter); golden products and manure now and then. Young ones wait until they've
  // grown. The farm dog empties a full pen, and herding makes them a little happier (see DOG).
  update(now = Date.now()){
    const K = this.C().care, R = this.C().stars, season = WORLD.season().id, G = CFG.farm.dog;
    for(const A of this.C().animals){
      const P = this.pen(A.id);
      if(!P.list.length || !this.owned()){ P.clock = now; continue; }
      const ms = A.every * 1000 / this.speed(P);
      let cycles = Math.min(500, Math.floor((now - P.clock) / ms));
      if(cycles <= 0) continue;
      let at = P.clock; P.clock += cycles * ms;
      const eats = season === 'winter' ? K.winterEat : 1;
      for(; cycles > 0; cycles--){
        at += ms; const list = this.grown(A, at), dog = DOG.works(at);
        for(const a of list){
          if(this.waiting(A) >= this.cap(A) * list.length && !(dog && DOG.fetch(A.id))){ cycles = 0; break; }   // (full: they wait, and don't eat)
          let fed = true; for(let e = 0; e < eats && fed; e++) fed = this.eat(A, P, a);
          if(!fed){ a.happy = Math.max(0, a.happy - K.hungry); continue; }
          if(dog && a.happy < G.happyMax) a.happy = Math.min(G.happyMax, a.happy + G.happy);
          const lucky = a.happy > K.goldenFrom ? K.goldenChance * (1 + R.golden * (a.stars - 1)) * (a.happy - K.goldenFrom) / (100 - K.goldenFrom) + (HERD.color(A.id, a).lucky || 0) : 0, golden = Math.random() < lucky;
          const item = golden ? A.golden : A.product, n = (!golden && A.id === 'sheep' && season === 'spring' ? K.springWool : 1) + (Math.random() < R.extra * (a.stars - 1) ? 1 : 0);
          P.goods[item] = (P.goods[item] || 0) + n;
          if(A.manure && Math.random() < A.manure) P.goods.manure = (P.goods.manure || 0) + 1;
        }
      }
    }
  },
  unlock(){
    const U = this.C().unlock;
    if(this.owned() || !shopReady(U) || S.gold < U.cost) return;
    S.gold -= U.cost; S.shop.ranch = true;
    for(const [id, n] of Object.entries(U.req?.items || {})) S.inv[id] = Math.max(0, (S.inv[id] || 0) - n);   // (the beams for the pens)
    buzz(30, 'drop'); drawCounters(); save(); SLOTPOP.close(); FARMING.penAnchor = null;
  },
  buy(id){
    const A = this.animal(id), P = this.pen(id), price = this.price(A);
    if(!A || !this.owned() || P.list.length >= A.max || S.gold < price) return;
    S.gold -= price; if(!P.list.length) P.clock = Date.now(); P.list.push(HERD.make(id));
    drawCounters(); save(); FARMING.herdChanged(id); FARMING.reopenPen(id);
  },
  // What's waiting in a pen ('slime': the slime pen's gel): how much, whether it's worth a Farm Worker's trip (half
  // full), and taking it (returns how many things).
  ready(id){ return id === 'slime' ? SLIMEPEN.stock() : Object.values(this.pen(id).goods).reduce((n, k) => n + k, 0); },
  worthCollecting(id){
    if(id === 'yard') return false;
    if(id === 'slime') return SLIMEPEN.stock() > 0 && SLIMEPEN.stock() >= SLIMEPEN.pen().length * CFG.slimePen.cap / 2;
    const A = this.animal(id), n = this.grown(A).length; return n > 0 && this.waiting(A) >= this.cap(A) * n / 2;
  },
  take(id){
    const n = this.ready(id); if(!n) return 0;
    if(id === 'slime'){ for(const s of SLIMEPEN.pen()) s.stock = 0; gain('slimeGel', n); }
    else { const P = this.pen(id); for(const [item, k] of Object.entries(P.goods)) if(k > 0) gain(item, k); P.goods = {}; }
    if(id !== 'slime') FARMFEST.count('goods', n);
    tally('ranch'); return n;
  },
  pens: () => [...CFG.ranch.animals.map(A => A.id), 'slime'],
  readyAll(){ return this.owned() ? this.pens().reduce((n, id) => n + this.ready(id), 0) : 0; },
  collectAll(){
    const n = this.owned() ? this.pens().reduce((t, id) => t + this.take(id), 0) : 0;
    if(n){ renderInventory(); save(); buzz(25, 'drop'); }
    return n;
  },
  collect(id){
    if(!this.take(id)) return;
    renderInventory(); save(); buzz(25, 'drop'); FARMING.reopenPen(id);
  },
  setFeed(v){ const [id, crop] = v.split('|'), P = this.pen(id); P.feed = crop || null; save(); FARMING.reopenPen(id); },
};
// (The Dungeon: see 12m-dungeon.js.)

// The Farm's pens in the list of areas (see AREAS): time passing in them, also while you're not there.
AREAS.add({id: 'ranch', update(){ RANCH.update(); DOG.seen(); }});   // (no card of its own: its pens are drawn on the Farm)
