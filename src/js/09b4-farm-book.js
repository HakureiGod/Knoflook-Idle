import {CFG, SPRITES} from './00-settings.js';
import {$, GOLD, S, esc, fmt, gain, money, randomInt, save} from './01-basics.js';
import {buzz} from './02-mine.js';
import {drawCounters} from './04-movement.js';
import {renderInventory} from './06-upgrades-inventory-shop.js';
import {UI} from './07a-ui-kit.js';
import {FARMING} from './09b-farm.js';
import {GROW} from './09b3-farm-grow.js';
import {DECOR} from './09b5-farm-decor.js';
import {HERD} from './09b6-farm-animals.js';
import {DOG} from './09b7-farm-dog.js';
import {CROSS} from './09b8-farm-hybrids.js';
import {GIANT} from './09b9-farm-giants.js';
import {FARMWX} from './09c-farm-weather.js';
import {FAIR} from './09c4-farm-fair.js';
import {clock, iconSize, itemOf, pixelIcon} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {RANCH, itemPic} from './12e-finds-places.js';
import {BONUS} from './12h-bonus.js';
import {SKILLS} from './13-skills-offline.js';
// ===== THE FARM BOOK (the book button on the Farm) =====
// One window with four tabs: Orders (from the neighbours), Fields (everything GROW sells), the Farm log and Decor
// (see DECOR).
//
// Farm orders (CFG.farm.orders): the neighbours ask for crops, Prime crops and what your animals make, for gold and
// Farming xp, sometimes with something extra. S.farm.orders = {slots: [order or null, ...], next: when the next one
// comes}. An order: {who, item, n, gold, xp, extra (an item, or none)}. One you don't want can be skipped.
export const FARMORDERS = {
  C: () => CFG.farm.orders,
  data(){ return GROW.data().orders ||= {slots: Array(this.C().slots).fill(null), next: Date.now()}; },
  make(){
    const C = this.C(), fields = CFG.farm.areas.filter((a, k) => GROW.open(k)).length, busy = this.data().slots.filter(Boolean).map(o => o.item);
    const pool = [
      ...CROSS.crops().flatMap(c => Array(FARMING.inSeason(c.id) ? C.inSeason : 1).fill({id: c.id, n: C.crops, more: fields / 3})),
      ...(SKILLS.level('farming') >= C.primeLevel ? CROSS.crops().filter(c => FARMING.inSeason(c.id)).map(c => ({id: c.id + 'Prime', n: C.prime, more: 1})) : []),
      ...(RANCH.owned() ? CFG.ranch.animals.filter(A => RANCH.pen(A.id).list.length > 0).flatMap(A => Array(3).fill({id: A.product, n: C.goods, more: 1})) : []),
    ].filter(p => !busy.includes(p.id));
    const p = pool[randomInt(pool.length)], n = Math.max(1, Math.round((p.n[0] + randomInt(p.n[1] - p.n[0] + 1)) * p.more));
    return {who: C.who[randomInt(C.who.length)], item: p.id, n, gold: Math.ceil(itemOf(p.id).value * n * C.pay), xp: Math.ceil(n * C.xp),
      extra: Math.random() < C.extraChance ? C.extras[randomInt(C.extras.length)] : null};
  },
  // Every second or so: a new order where it's time (several after being away).
  tick(){
    if(!S.shop.farm) return;
    const D = this.data(), now = Date.now(), every = this.C().every * 60000; let came = false;
    while(D.next <= now){
      const k = D.slots.indexOf(null); if(k < 0){ D.next = now + every; break; }
      D.slots[k] = this.make(); D.next += every; came = true;
    }
    if(came && FARMBOOK.showing('orders')) FARMBOOK.open();
  },
  ready(o){ return !!o && (S.inv[o.item] || 0) >= o.n; },
  free(k){ const D = this.data(); if(!D.slots.includes(null)) D.next = Date.now() + this.C().every * 60000; D.slots[k] = null; },   // (it was full: the clock starts now)
  deliver(k){
    const o = this.data().slots[k]; if(!this.ready(o)) return;
    S.inv[o.item] -= o.n; S.gold += o.gold; if(o.extra) gain(o.extra, 1);
    SKILLS.add('farming', o.xp); this.free(k);
    drawCounters(); renderInventory(); save(); buzz(40, 'drop');
  },
  dismiss(k){ if(!this.data().slots[k]) return; this.free(k); save(); },
  html(){
    const D = this.data();
    return D.slots.map((o, k) => {
      if(!o) return '<div class="stub">Empty</div>';
      const it = itemOf(o.item), have = S.inv[o.item] || 0;
      return `<div class="stallrow"><div class="poprow"><img alt="" src="${it.icon}"${iconSize(it, true)}><span class="rtext"><b>${fmt(o.n)}× ${esc(it.name)}</b><small>For ${esc(o.who)} · you have ${fmt(have)}</small><small>${money(o.gold)}${GOLD()} · ${fmt(o.xp)} xp${o.extra ? ' · ' + itemPic(o.extra) : ''}</small></span></div>
        <div class="ordbtns">${UI.buy('farmorder', 'Deliver', {value: k, off: !this.ready(o)})}${UI.buy('farmordergo', 'Skip', {value: k})}</div></div>`;
    }).join('') + `<p class="sockinfo"><small>${D.slots.includes(null) ? `Next order in <span id="farmNextOrder">${clock(Math.max(0, (D.next - Date.now()) / 1000))}</span>` : 'All full. A new one comes after you deliver or skip one.'}</small></p>`;
  },
};

// The Farm log (CFG.farm.log): every crop and its Prime version you've ever had (the game's own list, S.found), and
// every color of animal (see HERD).
// Rewards at so many of them, taken in order: S.farm.logTaken = how many were. Some give a lasting bonus.
export const FARMLOG = {
  list: () => [...CFG.crops, ...CFG.primeCrops],
  has: id => !!S.found?.[id],
  count(){ return this.list().filter(c => this.has(c.id)).length + HERD.all().filter(c => HERD.has(c.id)).length; },
  total(){ return this.list().length + HERD.all().length; },
  taken(){ return S.farm?.logTaken || 0; },
  next(){ return CFG.farm.log[this.taken()]; },
  ready(){ const n = this.next(); return !!n && this.count() >= n.at; },
  gives: r => [r.gold ? money(r.gold) + GOLD() : '', ...Object.entries(r.items || {}).map(([id, n]) => itemPic(id, n)), r.bonus ? BONUS.text(r.bonus) : ''].filter(Boolean).join(' · '),
  claim(){
    if(!this.ready()) return;
    const r = this.next(); S.gold += r.gold || 0; for(const [id, n] of Object.entries(r.items || {})) gain(id, n);
    GROW.data().logTaken = this.taken() + 1;
    drawCounters(); renderInventory(); save(); buzz(40, 'drop');
  },
  bonus(kind){ return BONUS.sum(CFG.farm.log.slice(0, this.taken()), kind, () => true); },   // (see BONUS)
  html(){
    const r = this.next(), n = this.count();
    return `<p class="sockinfo">${n} of ${this.total()} found</p>
      ${r ? `<div class="stallrow"><div class="poprow"><span class="rtext"><b>Reward at ${r.at}</b><small>${this.gives(r)}</small></span></div>${UI.buy('farmlog', 'Claim', {off: !this.ready()})}</div>` : '<p class="sockinfo good">Every reward claimed!</p>'}
      <p class="lhead">Animals</p>${HERD.logHtml()}<p class="lhead">Crops</p>
      ${CFG.crops.map(c => { const P = itemOf(c.id + 'Prime'), pic = it => `<img alt="${esc(it.name)}" title="${esc(it.name)}" src="${it.icon}"${iconSize(it, true)}${this.has(it.id) ? '' : ' class="unfound"'}>`;
        return `<div class="poprow logrow${GROW.mastered(c.id) ? ' gold' : ''}">${pic(c)}${pic(P)}<span class="rtext"><b>${this.has(c.id) ? esc(c.name) : '???'}</b><small>${CROSS.known(c) ? GROW.masteryText(c.id) + (GIANT.count(c.id) ? ` · ${GIANT.count(c.id)} giant` : '') : CROSS.hint(c)}</small></span></div>`; }).join('')}
      <p class="sockinfo"><small>Mastery goes up as you harvest a crop. Each level: ${Math.round(CFG.farm.mastery.chance * 100)}% more chance of an extra one.</small></p>`;
  },
};

export const FARMBOOK = {
  tab: 'orders',
  TABS: [['orders', 'Orders'], ['fields', 'Fields'], ['log', 'Log'], ['decor', 'Decor'], ['fair', 'Fair']],
  showing(tab){ return !!SLOTPOP.el?.querySelector('.farmbook') && this.tab === tab; },
  ready(){ return FARMORDERS.data().slots.some(o => FARMORDERS.ready(o)) || FARMLOG.ready() || FAIR.ready(); },
  open(tab = this.tab){
    const scroll = this.showing(tab) ? SLOTPOP.el.querySelector('.farmbook').scrollTop : 0;
    this.tab = tab;
    const html = {orders: () => FARMORDERS.html(), fields: () => this.fields(), log: () => FARMLOG.html(), decor: () => DECOR.html(), fair: () => FAIR.html()}[tab]();
    const inside = `<div class="seg farmtabs">${this.TABS.map(([id, name]) => `<button data-farmbook="${id}" class="${id === tab ? 'on' : ''}">${name}</button>`).join('')}</div><div class="poplist popin farmbook">${html}</div>`;
    if(SLOTPOP.el?.querySelector('.farmbook')){              // (open already: only what's in it changes, so it doesn't pop up again)
      SLOTPOP.el.querySelector('.farmtabs').remove(); SLOTPOP.el.querySelector('.farmbook').remove(); SLOTPOP.el.insertAdjacentHTML('beforeend', inside); SLOTPOP.place();
    } else SLOTPOP.custom($('farmBook'), 'Farm book', inside);
    SLOTPOP.el.querySelector('.farmbook').scrollTop = scroll;
  },
  // A button in the book: do it, then show the book again (what: 'field|3', 'soil|0', 'tool|water', ...).
  buy(v){
    const [what, k] = v.split('|');
    if(what === 'field') return GROW.buyField(+k);            // (the camera goes to the new field)
    if(what === 'soil') GROW.buySoil(+k); if(what === 'sprinkler') GROW.buySprinkler(+k); if(what === 'tool') GROW.buyTool(k);
    if(what === 'fence') GROW.buyFence(); if(what === 'covers' || what === 'hives' || what === 'glass') GROW.buyFor(what, +k);
    this.open();
  },
  // The Fields tab: the next field, the tools, and each field's soil and sprinklers.
  fields(){
    const F = CFG.farm, row = (name, sub, next, value) => `<div class="stallrow"><div class="poprow"><span class="rtext"><b>${name}</b><small>${sub}</small></span></div>${next ? UI.buy('farmgrow', GROW.price(next), {value, off: !GROW.can(next)}) : '<small class="good">Best</small>'}</div>`;
    const k = GROW.free() + (GROW.data().more || 0), A = F.areas[k], pct = n => Math.round(n * 100) + '%';
    const field = !A ? '' : GROW.forSale(k) ? row(`Field ${k + 1}`, `${F.cols * F.rows} more plots`, A, `field|${k}`)
      : `<div class="stub">Field ${k + 1} is for sale from Farming Lv ${A.level}</div>`;
    const tools = Object.entries(F.tools).map(([t, T]) => row(T.name, GROW.tool(t) ? `Does ${T.does[GROW.tool(t)]}` + (GROW.nextTool(t) ? ` (next: ${T.does[GROW.tool(t) + 1]})` : '') : `Does ${T.does[0]} (next: ${T.does[1]})`, GROW.nextTool(t), `tool|${t}`)).join('');
    const once = (name, sub, has, price, value) => has ? row(name, sub, null).replace('>Best<', '>Yours<') : row(name, sub, price, value);
    const extras = n => (FARMWX.glass(n) ? '' : once('Covers', 'Roll out by themselves in storms and frost', S.farm?.covers?.[n], F.covers, `covers|${n}`))
      + once('Beehive', `Honey, more crops and ${F.hive.cross}× as many hybrids`, GROW.hive(n), F.hive, `hives|${n}`)
      + once('Greenhouse', 'Every crop in season, whatever the weather', FARMWX.glass(n), GROW.glassPrice(), `glass|${n}`);
    const fence = !RANCH.owned() ? '' : row(`Fences ${S.farm?.fence || 0}/${F.wolf.fences.length}`, S.farm?.fence ? `Keep out ${pct(F.wolf.fences[S.farm.fence - 1].keeps)} of the wolves` : 'Keep wolves out at night', GROW.nextFence(), 'fence|');
    const own = F.areas.map((a, n) => { if(!GROW.open(n)) return '';
      const lv = GROW.soil(n), now = GROW.soilGives(lv), next = GROW.nextSoil(n), sp = GROW.sprinklers(n);
      return `<p class="lhead">Field ${n + 1}</p>${row(`Soil ${lv}/${F.soil.length}`, lv ? `${now.speed}% faster, ${pct(now.prime)} more Prime` : `Next: ${next.speed}% faster, ${pct(next.prime)} more Prime`, next, `soil|${n}`)}${row(`Sprinklers ${sp}/${F.sprinkler.length}`, sp ? `Water${sp > 1 ? '' : 's'} ${Math.min(F.cols, sp + 1) * F.rows} plots by themselves` : 'Waters 4 plots as you plant', GROW.nextSprinkler(n), `sprinkler|${n}`)}${extras(n)}`; }).join('');
    return `${field}${DOG.html()}${fence}<p class="lhead">Tools</p>${tools}${own}<p class="sockinfo"><small>Crop rotation: plant another crop than last time and the plot gives one more.</small></p>`;
  },
  // Every second or so on the Farm: the button's red blip, and the time to the next order.
  update(){
    $('farmBook').classList.toggle('blip', this.ready());
    const el = $('farmNextOrder'); if(el) el.textContent = clock(Math.max(0, (FARMORDERS.data().next - Date.now()) / 1000));
  },
};
$('farmBook').style.backgroundImage = `url(${SPRITES.equipButton})`;
// The button's picture: a book with a leaf on it (a placeholder).
$('farmBookIcon').src = pixelIcon(['.OOOOOOOOO.', 'OGGGGGGGGGO', 'OgGGGGGLGGO', 'OgGGGLLLGGO', 'OgGGLLLLGGO', 'OgGGLLLGGGO', 'OgGGWGGGGGO', 'OgGGGGGGGGO', 'OgOOOOOOOOO', 'OgWWWWWWWWO', '.OOOOOOOOO.'], {O: '#000', G: '#a8482a', g: '#7a2e18', L: '#8fdc5e', W: '#f4eee0'}, true);
$('farmBook').addEventListener('click', () => FARMBOOK.open());
