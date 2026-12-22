import {CFG} from './00-settings.js';
import {$, S, esc, fmt, setText} from './01-basics.js';
import {shopNeeds, stationForSale, stationReady} from './06-upgrades-inventory-shop.js';
import {SCREEN} from './07-windows.js';
import {UI} from './07a-ui-kit.js';
import {iconSize, itemOf} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {makerOf} from './11c-station-screen.js';
import {STATIONUP} from './11e-station-upgrades.js';
import {CREW} from './12a-crew.js';
import {CRAFTERS} from './13-skills-offline.js';
import {SHEET, render} from './14-ui-loop.js';
// ===== THE WORKSHOP TAB: EVERY STATION AT A GLANCE =====
// The cards say how each station is doing (its state(), see makeCrafter) with a bar for what finishes first. Under
// them the board: Restart all, and a row for every station that needs something, with one button that fixes it:
//   nobody runs it → Pick best       ran out of ingredients → Find (see FIND)       the fire is out → fuel, or Find
//   nothing being made → Again (the last thing started there), or Find
const WORDS = {worker: 'Nobody', resting: 'Resting', fire: 'No fire', waiting: 'Waiting', running: 'Running', idle: 'Idle'};

export const WORKSHOP = {
  key: '',             // which rows and buttons are on the board now (only rebuilt when that changes, so a tap never lands on a button that was just replaced)
  open(){ return Object.values(CRAFTERS).filter(c => stationReady(CFG.stations.find(st => st.id === c.station))); },
  name: c => c.name(),
  again(){ return this.open().filter(c => c.state() === 'idle' && c.canRestart()); },
  restartAll(){ for(const c of this.again()) c.restart(); render(); },

  // What a station needs: {text, label, action, value} (the button), or null when it's running or was never used. (An upgrade
  // that can be bought shows when there's nothing else.)
  need(c){
    const state = c.state(), who = c.operator(), best = {label: 'Pick best', action: 'wsbest', value: c.station, off: !CREW.best(c.station)};
    const find = (rec, missing) => missing ? {label: 'Find', action: 'wsfind', value: `${c.station}:${rec?.id || ''}:${missing}`} : {label: 'Open', action: 'station', value: c.station};
    const upgrade = STATIONUP.can(c.station) ? {text: `Upgrade ready: ${STATIONUP.says(c.station, STATIONUP.next(c.station).gives)}`, label: 'Upgrade', action: 'upopen', value: c.station} : null;
    if(state === 'running') return upgrade;
    if(state === 'worker') return {text: best.off ? 'Nobody runs it, and no worker is free' : 'Nobody is running it', ...best};
    if(state === 'resting') return {text: `${CREW.name(who)} is hurt and resting`, ...best};
    if(state === 'fire'){
      const fuel = c.fuel(), A = c.auto();
      if(!(S.inv[fuel.item] > 0)) return {text: 'The fire is out, and there is no fuel', ...find(null, CFG.cookFuel.item)};
      return {text: A.on ? `The fire is out: Auto fuel leaves ${A.leave}` : 'The fire is out', label: 'Add fuel', action: 'wsfuel', value: c.station};
    }
    if(state === 'waiting'){ const rec = c.recipe(c.running()[0].id); return {text: `${rec.name} needs ${c.shortText(rec) || 'more'}`, ...find(rec, c.short(rec)[0]?.[0])}; }
    const last = c.last(), rec = last && c.recipe(last.id);
    if(!rec) return upgrade;                                    // (never used yet: its card says Idle, and opens it)
    if(!c.canRestart()) return {text: `${rec.name} needs ${c.shortText(rec)}`, ...find(rec, c.short(rec)[0]?.[0])};
    return {text: `Last: ${rec.name}${last.amount === 'repeat' ? ', on repeat' : last.amount === 'max' ? ', as many as you can' : c.count(rec, last) > 1 ? ' ×' + fmt(c.count(rec, last)) : ''}`, label: 'Again', action: 'wsagain', value: c.station};
  },

  // Ten times a second: the cards, and (while the tab shows) the board.
  update(){
    for(const c of Object.values(CRAFTERS)){
      const card = $('w-' + c.station), ready = card && stationReady(CFG.stations.find(st => st.id === c.station)); if(!card) continue;
      const pips = card.querySelector('.stpips'), lv = STATIONUP.level(c.station); if(pips && pips.childElementCount !== lv) pips.innerHTML = '<i></i>'.repeat(lv);   // (its upgrade level)
      const state = ready ? c.state() : '', word = card.querySelector('.stact'), bar = card.querySelector('.stbar');
      setText(word, WORDS[state] || ''); if(card.dataset.state !== state) card.dataset.state = state;
      if(bar){ bar.classList.toggle('off', state !== 'running'); bar.firstElementChild.style.width = state === 'running' ? c.progress() * 100 + '%' : '0%'; }
    }
    if(!$('p-work').hidden) this.board();
  },
  board(){
    const box = $('workBoard'); if(!box) return;
    const open = this.open(), rows = open.map(c => ({c, need: this.need(c)})).filter(r => r.need), again = this.again();
    const key = JSON.stringify([open.length, again.length > 0, rows.map(({c, need}) => [c.station, need.label, need.value, !!need.off])]);
    if(key !== this.key || !box.firstChild){
      this.key = key;
      box.innerHTML = (again.length ? UI.buy('wsall', 'Restart all', {wide: true, note: ''}) : '')
        + UI.list('', rows.map(({c, need}) => UI.row({name: esc(this.name(c)), sub: '&nbsp;', right: UI.buy(need.action, need.label, {value: esc(need.value), off: need.off}), attrs: ` data-wsrow="${c.station}"`})))
        + (!rows.length && open.length && open.every(c => c.state() === 'running') ? '<p class="sockinfo">Every station is running.</p>' : '');
    }
    for(const {c, need} of rows) setText(box.querySelector(`[data-wsrow="${c.station}"] small`), need.text);
    if(again.length) setText(box.querySelector('[data-wsall] small'), again.map(c => this.name(c)).join(', '));
  },
};

// ===== FIND: where an ingredient comes from =====
// A little window for something you're short of: how many you have, every place it comes from (worked out from the
// settings, so new fish, crops or rocks are in it by themselves), and a button to go to each.
export const FIND = {
  // Every way to get an item: [{text, make (a station that makes it) or go (a Surface place) or mine: true}].
  places(id){
    const out = [], add = (text, to) => out.push({text, ...to}), lv = (skill, n) => n > 1 ? ` (${CFG.skills[skill].name} Lv ${n})` : '', names = list => list.join(', ');
    const maker = makerOf(id); if(maker) add(`Made at the ${WORKSHOP.name(maker)}`, {make: maker.station});
    const ore = CFG.ores.find(o => o.id === id); if(ore) add(`Dig it up in the mine${lv('mining', ore.level)}${ore.minDepth ? `, from depth ${fmt(ore.minDepth)} down` : ''}`, {mine: true});
    for(const t of CFG.trees) if(t.log === id) add(`Chop ${t.name.toLowerCase()} trees${lv('woodcutting', t.level)}`, {go: 'woodcutting'});
    const woods = CFG.forestLife.regions.filter(r => r.forage?.includes(id)).map(r => r.name); if(woods.length) add(`Pick it in the forest: ${names(woods)}`, {go: 'woodcutting'});
    const fish = CFG.fishItems.find(k => k.id === id), waters = fish && CFG.fishing.waters.filter(w => (fish.waters || ['lake']).includes(w.id)).map(w => w.name);
    if(fish) add(`Catch it${waters.length ? ': ' + names(waters) : ''}${lv('fishing', fish.level)}${fish.winter ? ', in winter' : ''}${fish.time === 'night' ? ', at night' : ''}${fish.bait ? `, with ${itemOf(fish.bait)?.name.toLowerCase()} as bait` : ''}`, {go: 'fishing'});
    if(CFG.oddCatches.some(([k]) => k === id)) add('Turns up now and then while fishing', {go: 'fishing'});
    if(id === 'fishOil') add('From oily fish, like ' + names(CFG.fishItems.filter(k => k.oil).slice(0, 3).map(k => k.name)), {go: 'fishing'});
    const crop = CFG.crops.find(k => k.id === id); if(crop) add(`Grow it on the Farm${crop.seasons ? `, best in ${names(crop.seasons)}` : ''}`, {go: 'farm'});
    const prime = CFG.primeCrops.find(k => k.id === id); if(prime) add(`Now and then when you harvest ${itemOf(prime.prime).name.toLowerCase()}: water and manure help`, {go: 'farm'});
    for(const a of CFG.ranch.animals){ if(a.product === id) add(`From ${a.name.toLowerCase()} on the Farm`, {go: 'farm'}); if(a.golden === id) add(`Now and then from happy ${a.name.toLowerCase()} on the Farm`, {go: 'farm'}); }
    if(CFG.farm.mill.makes[id]) add('Ground by the windmill in the farmyard', {go: 'farm'});
    if(id === 'honey') add('From a Farm field with a beehive', {go: 'farm'});
    const prey = CFG.hunt.creatures.filter(k => k.drops?.some(([d]) => d === id)).map(k => k.name.toLowerCase()); if(prey.length) add(`Hunt for it: ${names(prey)}`, {go: 'hunting'});
    const rocks = CFG.quarry.rocks.filter(k => k.drops?.some(([d]) => d === id)).map(k => k.id), ledges = CFG.quarry.ledges.filter(l => l.rocks.some(([r]) => rocks.includes(r)));
    if(rocks.length) add(`Cut it in the quarry${ledges.length ? `: ${names(ledges.map(l => l.name))}` : ''}`, {go: 'quarry'});
    for(const b of CFG.dungeon.bosses) if(b.drop === id) add(`Beat the ${b.name} in the Dungeon`, {go: 'dungeon'});
    return out;
  },
  // The window. what: {name, n}: what it's for and how many that takes, if anything.
  show(id, anchor, what){
    const it = itemOf(id) || {name: id}, have = S.inv[id] || 0, needs = what?.n || 0;
    const rows = this.places(id).map(p => {
      const target = CFG.stations.find(st => st.id === (p.make || p.go)), ready = p.mine || stationReady(target), short = Math.max(1, needs - have);
      const button = p.mine ? UI.buy('findmine', 'Go') : p.make ? UI.buy('makethis', 'Make', {value: `${p.make}:${id}:${short}`, off: !ready}) : UI.buy('findgo', 'Go', {value: p.go, off: !ready});
      const why = ready ? '' : stationForSale(target) ? `<br>${esc(target.label || target.name)} is for sale on the Surface tab` : `<br>Not open yet. Needs: ${esc(shopNeeds(target)).replace(/\n/g, ', ') || 'Surface'}`;
      return UI.row({name: esc(p.text), sub: why.replace('<br>', ''), right: button, cls: ready ? '' : 'eqoff'});
    });
    SLOTPOP.custom(anchor, it.name, `<div class="popin findwin"><div class="poprow"><img alt="" src="${it.icon || ''}"${iconSize(it)}><span class="rtext"><b>You have ${fmt(have)}</b>${needs ? `<small>${esc(what.name)} takes ${fmt(needs)}</small>` : ''}</span></div>
      ${UI.list('', rows) || '<p class="sockinfo">Nobody knows where this comes from.</p>'}</div>`);
  },
  // "furnace:ironBar:iron": what a station's recipe is short of.
  from(v, anchor){ const [station, r, id] = v.split(':'), c = CRAFTERS[station], rec = c?.recipe(r); this.show(id, anchor, rec && {name: rec.name, n: c.needs(rec)[id] || 0}); },
  mine(){ SLOTPOP.close(); SCREEN.shut(); if(SHEET.phone.matches) SHEET.setOpen(false); },
  go(id){ SLOTPOP.close(); SCREEN.open(id); },
  // "anvil:ironSword:4": that station's window, with the recipe picked and the amount filled in.
  make(v){ const [station, id, n] = v.split(':'); SLOTPOP.close(); CRAFTERS[station].prepare(id, +n); SCREEN.open(station); },
};
