import {CFG} from './00-settings.js';
import {GOLD, S, esc, money, randomInt, save} from './01-basics.js';
import {buzz} from './02-mine.js';
import {drawCounters} from './04-movement.js';
import {renderInventory} from './06-upgrades-inventory-shop.js';
import {UI} from './07a-ui-kit.js';
import {FARMING} from './09b-farm.js';
import {clock, itemOf, pixelIcon} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {CREATURE_ROWS, RANCH, itemPic} from './12e-finds-places.js';
// ===== THE FARM'S ANIMALS, ONE BY ONE (see CFG.ranch and RANCH) =====
// Every animal is its own: S.ranch[kind].list = [{name, color, stars, happy, pet, born, rest}, ...].
//   color  one of its kind's colors (CFG.ranch.animals[].colors)     stars  its quality, 1 to 5
//   happy  0 to 100      pet  when last petted      born  when it was born (young ones make nothing until they've grown)
//   rest   until when it can't breed again
// Breeding (CFG.ranch.breed): two happy grown ones of a pen have a young one, for some of their favourite food. It gets
// the color of one of them, or a new one if the two mix; and about their quality, sometimes a star more.
// Colors you've had: S.farm.colors = {'chicken:white': 1} (they count in the Farm log, see FARMLOG).
const YOUNG = {                                              // the young ones' own little pictures (placeholders, same letters as the grown ones')
  chicken: ['..OOO..', '.OWWWO.', 'YOWWWWO', '.OWWWWO', '.OWWWO.', '..O.O..'],
  cow:     ['.O...O......', '.OOOOOOOOO..', 'OWWKWWWKWWO.', 'OWWWWWKKWWWO', '.OOWWWWWWWO.', '..OOOOOOOO..', '..OWO..OWO..'],
  pig:     ['.......O.O.', '..OOOOOPOPO', 'OOPPPPPPPPO', '.OPDPPPPEPN', '.OPPPPPPPPN', '..OPOOPOPO.', '..OOOOOOOO.'],
  sheep:   ['..OOOOO...', '.OWWWWWOO.', 'OWWWWWOKKO', 'OWWWWWOKWO', '.OOOOOOOO.', '..OK.OK...'],
};
const STAR = pixelIcon(['...O...', '..OYO..', 'OOYWYOO', 'OYYYYYO', '.OYYYO.', 'OYYOYYO', 'OOO.OOO'], {O: '#000', Y: '#f2c43a', W: '#fff6c0'}, true);
export const HERD = {
  B: () => CFG.ranch.breed,
  list: id => RANCH.pen(id).list,
  color(id, a){ const L = RANCH.animal(id).colors; return L.find(c => c.id === a.color) || L[0]; },
  // An animal's picture: its kind's, in its own color.
  pics: new Map(),
  picOf(id, color, young = false){
    const key = `${id}:${color}:${young}`; if(this.pics.has(key)) return this.pics.get(key);
    const [rows, pal] = CREATURE_ROWS[id], src = pixelIcon(young ? YOUNG[id] : rows, {...pal, ...RANCH.animal(id).colors.find(c => c.id === color)?.pal}, true);
    this.pics.set(key, src); return src;
  },
  pic(id, a){ return this.picOf(id, a.color, !this.grown(id, a)); },
  img(id, color, young, cls = ''){ const r = young ? YOUNG[id] : CREATURE_ROWS[id][0]; return `<img alt="" src="${this.picOf(id, color, young)}"${cls ? ` class="${cls}"` : ''} style="width:calc(${r[0].length}*var(--sp));height:calc(${r.length}*var(--sp))">`; },
  stars: a => `<span class="stars" title="Quality ${a.stars} of 5">${`<img alt="" src="${STAR}">`.repeat(a.stars)}</span>`,

  // ---- A new animal ----
  make(id, from = {}){
    const A = RANCH.animal(id), shop = A.colors.filter(c => c.odds); let r = Math.random() * shop.reduce((n, c) => n + c.odds, 0);
    const a = {name: from.name || this.newName(), color: from.color || shop.find(c => (r -= c.odds) < 0)?.id || shop[0].id, stars: from.stars || 1, happy: from.happy ?? CFG.ranch.care.start, pet: from.pet || 0, born: from.born || 0, rest: 0};
    ((S.farm ||= {plots: {}}).colors ||= {})[`${id}:${a.color}`] = 1;
    return a;
  },
  newName(){
    const used = new Set(Object.values(S.ranch || {}).flatMap(P => (P.list || []).map(a => a.name))), free = CFG.ranch.names.filter(n => !used.has(n)), L = free.length ? free : CFG.ranch.names;
    return L[randomInt(L.length)];
  },
  growsUp: (id, a) => (a.born || 0) + RANCH.animal(id).grow * 60000,   // (when; long past for bought ones)
  grown(id, a, at = Date.now()){ return at >= this.growsUp(id, a); },
  canPet: a => Date.now() - (a.pet || 0) >= CFG.ranch.care.petHours * 3600000,
  pet(a){
    if(!this.canPet(a)) return false;
    a.pet = Date.now(); a.happy = Math.min(100, a.happy + CFG.ranch.care.pet); buzz(15); save(); return true;
  },

  // ---- Breeding ----
  // Why this one can't breed now ('': it can).
  why(id, a){
    const B = this.B();
    return !this.grown(id, a) ? 'Still young' : a.rest > Date.now() ? `Resting ${clock((a.rest - Date.now()) / 1000)}` : a.happy < B.happy ? `Needs ${B.happy}% happiness` : '';
  },
  // The favourite crop they'd eat for it (the one you have most of to spare), or null.
  food(id){ const B = this.B(); return RANCH.animal(id).likes.filter(c => RANCH.spare(c) >= B.food).sort((a, b) => RANCH.spare(b) - RANCH.spare(a))[0] || null; },
  room: id => RANCH.pen(id).list.length < RANCH.animal(id).max,
  mix(id, a, b){ return RANCH.animal(id).colors.find(c => c.mix && a.color !== b.color && c.mix.includes(a.color) && c.mix.includes(b.color)); },
  breed(id, i, j){
    const L = this.list(id), a = L[i], b = L[j], B = this.B(), food = this.food(id);
    if(!a || !b || a === b || this.why(id, a) || this.why(id, b) || !this.room(id) || !food) return null;
    S.inv[food] -= B.food; a.rest = b.rest = Date.now() + B.rest * 60000;
    const mixed = this.mix(id, a, b), color = mixed && Math.random() < B.mix ? mixed.id : (Math.random() < 0.5 ? a : b).color;
    const hi = Math.max(a.stars, b.stars), lo = Math.min(a.stars, b.stars), r = Math.random();
    const stars = Math.min(5, r < B.up ? hi + 1 : r < B.up + (1 - B.up) / 2 ? hi : lo), fresh = !S.farm.colors?.[`${id}:${color}`];
    const young = this.make(id, {color, stars, happy: 80, born: Date.now()});
    L.push(young); renderInventory(); save(); buzz(40, 'drop');
    FARMING.bornBeside(id, a, b);
    return {young, fresh};
  },
  // Finding one a new home: gold for it (more for its quality and a rare color).
  worth(id, a){ return Math.round(RANCH.animal(id).price * this.B().sell * a.stars * (this.color(id, a).worth || 1)); },

  // ---- The Farm log's part ----
  all: () => CFG.ranch.animals.flatMap(A => A.colors.map(c => ({id: `${A.id}:${c.id}`, A, c}))),
  has: key => !!S.farm?.colors?.[key],
  logHtml(){
    return CFG.ranch.animals.map(A => `<div class="poprow logrow herdlog"><span class="rtext"><b>${A.name}</b><span class="herdpics">${A.colors.map(c => this.img(A.id, c.id, false, this.has(`${A.id}:${c.id}`) ? '' : 'unfound')).join('')}</span><small>${this.hint(A)}</small></span></div>`).join('');
  },
  // How to get the next color of a kind.
  hint(A){
    const c = A.colors.find(x => !this.has(`${A.id}:${x.id}`)); if(!c) return 'Every color found!';
    const name = id => A.colors.find(x => x.id === id).name.toLowerCase();
    return c.mix ? `Next: breed ${name(c.mix[0])} with ${name(c.mix[1])}` : `Next: ${name(c.id)}. Buy one, the color is luck`;
  },

  // ---- The windows ----
  mood: a => a.happy >= 70 ? 'good' : a.happy >= 35 ? '' : 'bad',
  row(id, a, attrs, sub, off = false){
    return `<button class="poprow"${attrs}${off ? ' disabled' : ''}>${this.img(id, a.color, !this.grown(id, a))}<span class="rtext"><b>${esc(a.name)} ${this.stars(a)}</b><small>${sub}</small></span></button>`;
  },
  // A pen's animals, each a row to tap.
  rows(id){
    return this.list(id).map((a, k) => this.row(id, a, ` data-herd="open|${id}|${k}"`,
      `<span class="${this.mood(a)}">${Math.round(a.happy)}% happy</span>${!this.grown(id, a) ? ` · grows up in ${clock((this.growsUp(id, a) - Date.now()) / 1000)}` : this.canPet(a) ? ' · pet me!' : ''}`)).join('');
  },
  anchor: () => FARMING.penAnchor.anchor,
  // One animal's window. note: a line of good news on top.
  open(id, k, note = ''){
    const a = this.list(id)[k]; if(!a) return FARMING.openPen(id);
    const c = this.color(id, a), A = RANCH.animal(id), R = CFG.ranch.stars, young = !this.grown(id, a), why = this.why(id, a), v = what => `${what}|${id}|${k}`;
    const petIn = a.pet + CFG.ranch.care.petHours * 3600000 - Date.now();
    SLOTPOP.custom(this.anchor(), young ? 'Young ' + A.one.toLowerCase() : A.one, `<div class="poplist popin herdpage">
      ${note ? `<p class="sockinfo good">${note}</p>` : ''}
      <div class="poprow">${this.img(id, a.color, young)}<span class="rtext"><b>${esc(a.name)} ${this.stars(a)}</b><small>${c.name} · <span class="${this.mood(a)}">${Math.round(a.happy)}% happy</span></small></span></div>
      <p class="sockinfo"><small>${young ? `Grows up in ${clock((this.growsUp(id, a) - Date.now()) / 1000)}` : `${a.stars > 1 ? `${Math.round((a.stars - 1) * R.extra * 100)}% chance of ${A.extra}` : `With more stars: a chance of ${A.extra}`}${c.lucky ? `. Gives ${itemOf(A.golden).name.toLowerCase()} more often` : ''}`}</small></p>
      ${UI.buy('herd', 'Pet', {value: v('pet'), off: petIn > 0, wide: true, note: petIn > 0 ? 'again in ' + clock(petIn / 1000) : `+${CFG.ranch.care.pet}% happiness`})}
      ${UI.buy('herd', 'Breed', {value: v('pair'), off: !!why, wide: true, note: why || 'pick a partner'})}
      <div class="lbjoin herdname"><input id="herdName" maxlength="12" autocomplete="off" value="${esc(a.name)}" aria-label="Name">${UI.buy('herd', 'Rename', {value: v('name')})}</div>
      <div class="phrow">${UI.buy('herd', 'Back', {value: v('back')})}${young ? '' : UI.buy('herd', 'New home', {value: v('sell'), note: '+' + money(this.worth(id, a)) + GOLD()})}</div></div>`);
  },
  // Pick a partner: what the two could have, and what it takes.
  pair(id, k){
    const L = this.list(id), a = L[k], A = RANCH.animal(id), B = this.B(), food = this.food(id), full = !this.room(id);
    const rows = L.map((b, j) => { if(b === a) return '';
      const why = this.why(id, b), m = this.mix(id, a, b), up = Math.min(5, Math.max(a.stars, b.stars) + 1);
      return this.row(id, b, ` data-herd="breed|${id}|${k}|${j}"`, why || `${this.color(id, b).name}${m ? ` · <span class="good">${this.has(`${id}:${m.id}`) ? 'may turn out ' + m.name.toLowerCase() : 'may give a new color!'}</span>` : ''} · up to ${up} star${up > 1 ? 's' : ''}`, !!why || full || !food); }).join('');
    SLOTPOP.custom(this.anchor(), `Partner for ${a.name}`, `<div class="poplist popin herdpage">
      ${full ? `<p class="sockinfo bad">The pen is full. Find one a new home first.</p>` : ''}
      <p class="sockinfo${food ? '' : ' bad'}"><small>Takes ${A.likes.map(c => itemPic(food || c, B.food)).slice(0, food ? 1 : 9).join(' or ')} to spare. Both rest for ${B.rest / 60} hours after.</small></p>
      ${rows || '<div class="stub">It is the only one here</div>'}
      ${UI.buy('herd', 'Back', {value: `open|${id}|${k}`, wide: true})}</div>`);
  },
  // A button in these windows: 'what|kind|which|other'.
  act(v){
    const [what, id, i, j] = v.split('|'), k = +i, a = this.list(id)[k];
    if(what === 'back') return FARMING.openPen(id);
    if(!a) return;
    if(what === 'open') return this.open(id, k);
    if(what === 'pet'){ if(this.pet(a)) FARMING.loved(id, a); return this.open(id, k); }
    if(what === 'pair') return this.pair(id, k);
    if(what === 'breed'){
      const got = this.breed(id, k, +j); if(!got) return this.pair(id, k);
      const c = this.color(id, got.young).name.toLowerCase();
      return this.open(id, this.list(id).indexOf(got.young), got.fresh ? `A new color: ${c}! It's in the Farm log.` : 'A young one is born!');
    }
    if(what === 'name'){ const n = document.getElementById('herdName')?.value.trim().slice(0, 12); if(n){ a.name = n; save(); } return this.open(id, k); }
    if(what === 'sell') return SLOTPOP.custom(this.anchor(), `Goodbye, ${a.name}?`, `<div class="poplist popin herdpage"><p class="sockinfo">${esc(a.name)} moves to a neighbour's farm for good. You get ${money(this.worth(id, a))}${GOLD()}</p>
      <div class="phrow">${UI.buy('herd', 'Keep', {value: `open|${id}|${k}`})}${UI.buy('herd', 'New home', {value: `sold|${id}|${k}`})}</div></div>`);
    if(what === 'sold' && this.grown(id, a)){
      S.gold += this.worth(id, a); this.list(id).splice(k, 1);
      drawCounters(); save(); buzz(20); FARMING.herdChanged(id); FARMING.openPen(id);
    }
  },
};
