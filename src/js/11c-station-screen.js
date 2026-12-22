import {CFG, SPRITES} from './00-settings.js';
import {$, S, esc, fmt, save, setHTML, setText} from './01-basics.js';
import {SCREEN} from './07-windows.js';
import {UI} from './07a-ui-kit.js';
import {EQUIP} from './09-pond-tools-equipment.js';
import {clock, iconSize, itemOf} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {STATIONUP} from './11e-station-upgrades.js';
import {SOCKET} from './12-sockets.js';
import {WORKERINFO} from './12-workers.js';
import {CREW} from './12a-crew.js';
import {CRAFTERS, SKILLS} from './13-skills-offline.js';
// ===== A STATION'S SCREEN =====
// One window for everything: who runs it, the slots, the recipes and how many to make. (The rules: 11b-stations.js.)
//   Slots: a free one can be tapped to use it for the next start; a busy one opens a little window (SLOTPOP) with its
//     time, Repeat, Make more and Cancel.
//   Recipes: tap one to pick it (it unfolds: what it's for). Things several recipes make (Cooked fish) are one
//     entry; what to make it from is picked inside it.
//   Under them: how many (1, 10, Max, Repeat), one slot or all free ones, and the start button.
// What was picked last is remembered per station: S.stationPicks[station] = {rec, amount, all, filter, can, made: {what
// it makes: the recipe picked for it}, n (a number filled in from an order or FIND: amount 'n', until it's started), last:
// {id, amount, all, n} (what the start button last started: Restart does that again)}.
const AMOUNTS = {1: '1', 10: '10', max: 'Max', repeat: 'Repeat'};
// Fill el, only when what it should hold changes (so a button isn't replaced under a finger).
const setKeyed = (el, html) => { if(el.keyed !== html){ el.keyed = html; el.innerHTML = html; } };
const outOf = rec => rec.gives || rec.id;                    // what a recipe makes
// The Anvil's filters. (Boss gear: made from a Dungeon boss's material, with its own colours.)
const SMITH_KIND = rec => rec.extra ? 'boss' : CFG.equipment.shapes[rec.shape] ? (CFG.equipment.shapes[rec.shape].slot === 'hand' ? 'weapon' : 'armor') : 'tool';
const FILTERS = {anvil: [['', 'All'], ['weapon', 'Weapons'], ['armor', 'Armor'], ['tool', 'Tools'], ['boss', 'Boss']]};

// What a made thing is for, in a line of HTML: its stats and the level to use it, what it heals or does, or where
// it's needed next.
function itemUse(rec){
  const id = outOf(rec), heal = CFG.boss.heal[id], boost = CFG.boosts.find(b => b.id === id);
  const lv = (skill, n, own) => n > 1 ? ` · <span class="${own >= n ? '' : 'short'}">${skill} Lv ${n}</span>` : '';
  if(CFG.equipment.shapes[rec.shape]) return EQUIP.statsHtml(rec) + lv('Combat', EQUIP.needs(rec), EQUIP.combat('miner'));
  if(rec.chop) return `Chops ${rec.chop}× as fast` + lv('Woodcutting', rec.wcLevel, SKILLS.level('woodcutting'));
  if(rec.drill) return `Drills hit ${rec.drill}× as often, for ${fmt(rec.lasts)} passes`;
  if(rec.cut) return `Hits quarry rocks ${rec.cut}× as hard` + lv('Quarrying', rec.qLevel, SKILLS.level('quarrying'));
  if(rec.fish) return `Fishing rod: fills the catch bar ${rec.fish}× as fast`;
  if(rec.lure) return `Lure for ${esc(rec.lure.fish.map(f => itemOf(f)?.name || f).join(', '))}`;
  if(boost) return `${esc(boost.desc.replace('{m}', boost.mult))} for ${clock(boost.seconds)}`;
  if(heal) return `Heals ${heal} health${rec.fed ? ', and leaves a raid crew Well fed' : ''}`;
  const at = CFG.stations.filter(st => CRAFTERS[st.id]?.recipes().some(r => id in (r.inputs || {[r.input || r.ore]: 1}))).map(st => st.name);
  return at.length ? `Used at: ${esc(at.join(', '))}` : `Sells for ${fmt(itemOf(id)?.value || 0)} gold`;
}

// The station that makes an item (or undefined).
export const makerOf = id => Object.values(CRAFTERS).find(c => c.recipes().some(r => outOf(r) === id));

export function stationScreen(o){
  return {
    fresh: false,        // just opened: the picked recipe is scrolled into view once
    slot: -1,            // the free slot tapped for the next start (-1: the first free one)
    picks(){ return (S.stationPicks ||= {})[o.station] ||= {}; },
    amount(){ const {amount: a, n} = this.picks(); return a === 'n' && n > 0 || a in AMOUNTS ? a : '1'; },
    // How many an amount is, for this recipe (repeat: 1 at a time).
    count(rec, {amount, n}){ return amount === 'max' ? this.canMake(rec) : amount === 'n' ? n || 1 : +amount || 1; },

    // ---- The recipes shown ----
    // One entry per thing made: [[recipe, ...]] (nearly always one; Cooked fish: one per fish).
    entries(){
      const by = new Map();
      for(const rec of o.recipes()){ const id = outOf(rec); by.has(id) ? by.get(id).push(rec) : by.set(id, [rec]); }
      return [...by.values()];
    },
    // The recipe an entry stands for: the one picked in it, or else the one you can make the most of.
    chosen(list){
      const id = this.picks().made?.[outOf(list[0])], most = list.length > 1 ? list.reduce((a, b) => this.canMake(b) > this.canMake(a) ? b : a) : list[0];
      const own = id && list.find(r => r.id === id);
      return own && (this.canMake(own) > 0 || this.canMake(most) < 1) ? own : most;
    },
    // The recipe the start button makes: the last one picked, or else the first you can make.
    current(){
      const E = this.entries(), out = this.picks().rec, list = E.find(l => outOf(l[0]) === out) || E.find(l => this.canMake(this.chosen(l)) > 0) || E[0];
      return this.chosen(list);
    },
    filterHtml(){
      const P = this.picks(), F = FILTERS[o.station] || [];
      if(this.entries().length <= 8) return '';              // (a short list needs none)
      return `<div class="crow">${F.map(([id, name]) => `<button class="cchip${(P.filter || '') === id ? ' on' : ''}" data-crfilter="${o.station}:${id}">${name}</button>`).join('')}
        <button class="cchip${P.can ? ' on' : ''}" data-crcan="${o.station}">Can make</button></div>`;
    },
    listHtml(){
      const P = this.picks(), F = FILTERS[o.station] && P.filter;
      const shown = this.entries().map(list => ({list, can: this.canMake(this.chosen(list)) > 0}))
        .filter(e => (!F || SMITH_KIND(e.list[0]) === F) && (!P.can || e.can)).sort((a, b) => b.can - a.can);   // (what you can make now first)
      return shown.map(({list}) => { const rec = list[0], out = outOf(rec);
        return `<div class="brow crec" role="button" tabindex="0" data-crpick="${o.station}:${out}"><span class="lico"><img alt="" src="${rec.icon}"${iconSize(rec, true)}></span>
          <span class="rtext"><b>${esc(rec.name)}</b><small class="needs"></small><small class="cuse" hidden></small><span class="cvars cfind" hidden></span>${list.length > 1 ? '<span class="cvars" hidden></span>' : ''}</span><span class="lright"></span></div>`; }).join('')
        || `<div class="stub">${P.can ? 'Nothing you can make right now.' : 'Nothing here yet.'}</div>`;
    },
    // What it takes, as "have/need" with each one's picture (red: too few), and how long.
    needsHtml(rec){
      return Object.entries(this.needs(rec)).map(([id, n]) => { const it = itemOf(id) || {name: id}, have = S.inv[id] || 0;
        return `<span class="need${have < n ? ' short' : ''}">${fmt(have)}/${fmt(n)}<img alt="${esc(it.name)}" src="${it.icon || ''}"${iconSize(it, true)}></span>`; }).join('') + `<span>${clock(this.ms(rec) / 1000)}</span>`;
    },
    // Which one to make it from (Cooked fish: each fish you have).
    variantsHtml(list, cur){
      const some = list.filter(r => r === cur || this.canMake(r) > 0);
      return some.length < 2 ? '' : some.map(r => { const ids = Object.keys(this.needs(r));
        return `<button class="cchip${r === cur ? ' on' : ''}" data-crvar="${o.station}:${r.id}" aria-label="${esc(ids.map(id => itemOf(id)?.name || id).join(', '))}">${ids.map(id => { const it = itemOf(id); return `<img alt="" src="${it.icon}"${iconSize(it, true)}>`; }).join('')}${fmt(Math.min(...ids.map(id => S.inv[id] || 0)))}</button>`; }).join('');
    },

    // ---- The window ----
    html(){
      const slots = [...Array(this.slots()).keys()].map(i => `
        <div class="cslotwrap"><button class="cslot" id="${o.station}-slot-${i}" data-cslot="${o.station}:${i}" aria-label="Slot ${i + 1}" style="background-image:url(${SPRITES.equipButton})"><img alt="" hidden></button>
        <div class="cbar"><i></i></div></div>`).join('');
      const fuelItem = o.fuel && itemOf(o.fuel().item);
      // Cooking: the fire (tap it to put a log on), and Auto fuel next to it.
      const fire = o.fuel ? `
        <div class="cfire"><div class="cslotwrap"><button class="cslot" data-fuel="${o.station}:1" aria-label="Add a ${esc(fuelItem.name.toLowerCase())}" style="background-image:url(${SPRITES.equipButton})">
          <img alt="" src="${fuelItem.icon}"${iconSize(fuelItem)}></button>
        <div class="cbar fire"><i id="${o.station}-firebar"></i></div></div>
        <div class="cauto"><small>Fire: <span id="${o.station}-fire"></span></small><div class="crow"><button class="cchip" data-fireauto="${o.station}"></button><button class="cchip" data-fireleave="${o.station}"></button></div></div></div>` : '';
      const tabs = o.station === 'anvil' && SOCKET.open() ? SOCKET.tabs() : '';   // (the Anvil: Forge / Socket)
      if(tabs && SOCKET.tab === 'socket') return `<div class="furnace">${tabs}${SOCKET.html()}</div>`;
      this.slot = -1; this.fresh = true;
      return `<div class="furnace station">${tabs}<div class="chead"><div class="skillline" id="${o.station}-skill">${SKILLS.html(o.skill)}</div>${this.operatorHtml()}</div>
        ${fire}<div class="cslots">${slots}</div><div class="crow"><button class="cchip cup" data-upshow="${o.station}"></button></div><p class="sockinfo cwait" id="${o.station}-wait" hidden></p>
        <div id="${o.station}-filters">${this.filterHtml()}</div><div class="ledger crecs" id="${o.station}-recs">${this.listHtml()}</div>
        <div class="crow camount">${Object.entries(AMOUNTS).map(([id, name]) => `<button class="cchip" data-cramount="${o.station}:${id}">${name}</button>`).join('')}<button class="cchip" data-cramount="${o.station}:n" hidden></button><button class="cchip call" data-crall="${o.station}">All slots</button></div>
        ${UI.buy('crstart', o.verb, {value: o.station, wide: true, note: ''})}</div>`;
    },
    // Who runs it (their picture, name and what they add), or a call for one.
    operatorHtml(){
      const who = this.operator(), sp = Math.round(CREW.speed(who) * 100);
      return `<button class="buy opbtn${who ? '' : ' need'}" data-oppick="${o.station}">${who ? `${WORKERINFO.icon(who.i, who.area)}<span>${esc(who.area === 'mine' ? WORKERINFO.label(who.i) : WORKERINFO.name(who.area, who.i))}</span>${sp ? `<small>+${sp}%</small>` : ''}` : '<span>Pick a worker</span>'}</button>`;
    },
    // The list again (another filter), with the rest of the window as it was.
    refill(){ setHTML($(o.station + '-filters'), this.filterHtml()); const box = $(o.station + '-recs'); if(box){ box.innerHTML = this.listHtml(); box.scrollTop = 0; } this.render(); },

    // ---- Taps ----
    pick(out){ const P = this.picks(); if(P.rec !== out && P.amount === 'n'){ P.amount = '1'; delete P.n; } P.rec = out; save(); this.render(); },
    variant(id){ const rec = this.recipe(id), P = this.picks(); if(!rec) return; (P.made ||= {})[outOf(rec)] = id; P.rec = outOf(rec); save(); this.render(); },
    // Ready to make n of something: picked, the number filled in, and nothing filtered away.
    prepare(out, n){ if(o.station === 'anvil') SOCKET.tab = 'make'; Object.assign(this.picks(), {rec: out, amount: 'n', n, filter: '', can: false}); save(); },
    // The last thing started here ({id, amount, all, n}; from before that was kept: what's picked), and starting it again.
    last(){ const P = this.picks(), L = P.last; if(L && this.recipe(L.id)) return L; return P.rec && this.entries().some(l => outOf(l[0]) === P.rec) ? {id: this.current().id, amount: this.amount(), all: !!P.all, n: P.n} : null; },
    canRestart(){ const L = this.last(); return !!L && this.canMake(this.recipe(L.id)) > 0; },
    restart(){ const L = this.last(); return !!L && this.start(L.id, {all: !!L.all, repeat: L.amount === 'repeat', n: this.count(this.recipe(L.id), L)}); },
    setAmount(a){ this.picks().amount = a; save(); this.render(); },
    toggleAll(){ const P = this.picks(); P.all = !P.all; save(); this.render(); },
    setFilter(f){ this.picks().filter = f; save(); this.refill(); },
    toggleCan(){ const P = this.picks(); P.can = !P.can; save(); this.refill(); },
    tapSlot(k, el){ if(this.at(k)) return SLOTPOP.toggle(o.station, k, el); SLOTPOP.close(); this.slot = this.slot === k ? -1 : k; this.render(); },
    startPicked(){
      const rec = this.current(), a = this.amount(), P = this.picks(), last = {id: rec.id, amount: a, all: !!P.all, ...(a === 'n' ? {n: P.n} : {})};
      P.rec = outOf(rec);
      const slot = this.slot; this.slot = -1;
      if(!this.start(rec.id, {slot, all: last.all, repeat: a === 'repeat', n: this.count(rec, last)})) return;
      P.last = last;
      if(a === 'n'){ P.amount = '1'; delete P.n; }           // (that many are on their way: not again by accident)
      save(); this.render();
    },

    // ---- Ten times a second while it's open: progress, what there is, the start button ----
    render(){
      if(SCREEN.current !== o.station) return;
      const skillHtml = SKILLS.html(o.skill), skillEl = $(o.station + '-skill');
      if(!skillEl) return;                                   // (the Anvil's Socket tab)
      setHTML(skillEl, skillHtml);
      const now = this.now(), waits = [], cold = o.fuel && S.cookFuel <= 0, free = this.freeSlots();
      if(o.fuel){                                            // the fire: how long it lasts (its bar: up to 10 logs' worth)
        const F = o.fuel(), have = S.inv[F.item] || 0;
        setText($(o.station + '-fire'), S.cookFuel > 0 ? clock(S.cookFuel) : 'out');
        $(o.station + '-firebar').style.width = Math.min(100, S.cookFuel / (this.fuelSeconds(F) * 10) * 100) + '%';
        const button = document.querySelector(`[data-fuel^="${o.station}:"]`);
        if(button){ button.disabled = have < 1; button.classList.toggle('lit', S.cookFuel > 0); }
        const A = this.auto(), auto = document.querySelector(`[data-fireauto="${o.station}"]`), leave = document.querySelector(`[data-fireleave="${o.station}"]`);
        if(auto){ setText(auto, `Auto fuel: ${A.on ? 'on' : 'off'}`); auto.classList.toggle('on', A.on); setText(leave, `Leave ${A.leave}`); leave.hidden = !A.on; }
      }
      if(!free.includes(this.slot)) this.slot = -1;
      for(let i = 0; i < this.slots(); i++){
        const el = $(o.station + '-slot-' + i), job = this.at(i), rec = job && this.recipe(job.id);
        if(!el) continue;
        const img = el.querySelector('img'), bar = el.parentElement.querySelector('.cbar');
        img.hidden = !rec; bar.classList.toggle('off', !rec);
        el.classList.toggle('next', !rec && this.slot === i);
        el.classList.toggle('repeat', !!job?.repeat);
        el.classList.toggle('waiting', !!job?.waiting || (!!rec && cold));
        if(!rec){ el.title = 'Free'; continue; }
        if(job.waiting){ const need = this.shortText(rec); if(need) waits.push(`${rec.name}: needs ${need}`); }
        if(img.getAttribute('src') !== rec.icon){
          img.src = rec.icon;
          img.style.width = `calc(${rec.iconW || 11}*var(--sp))`;    // (each picture at its own size)
          img.style.height = `calc(${rec.iconH || 12}*var(--sp))`;
        }
        bar.firstElementChild.style.width = job.waiting ? '0%' : Math.min(100, (now - job.start) / (job.end - job.start) * 100) + '%';
        el.title = rec.name + (job.waiting ? ' (waiting for ingredients)' : cold ? ' (needs fire)' : ' · ' + clock((job.end - now) / 1000) + ' left');
      }
      const wait = $(o.station + '-wait');                   // (under the slots: what the waiting jobs are short of)
      wait.hidden = !waits.length; setText(wait, [...new Set(waits)].join('\n'));
      if(SLOTPOP.station === o.station) SLOTPOP.live();
      const up = STATIONUP.button(o.station); if(up){ setText(up, STATIONUP.label(o.station)); up.classList.toggle('on', STATIONUP.can(o.station)); }   // (gold: it can be bought now)
      STATIONUP.live();
      this.renderList(); this.renderStart(free);
    },
    renderList(){
      const by = new Map(this.entries().map(l => [outOf(l[0]), l])), cur = outOf(this.current());
      for(const row of document.querySelectorAll(`#${o.station}-recs [data-crpick]`)){
        const out = row.dataset.crpick.split(':')[1], list = by.get(out), rec = this.chosen(list), on = out === cur, own = S.inv[out] || 0;
        row.classList.toggle('on', on); row.classList.toggle('eqoff', this.canMake(rec) < 1);
        setHTML(row.querySelector('.needs'), this.needsHtml(rec));
        setText(row.querySelector('.lright'), own ? '×' + fmt(own) : '');
        const use = row.querySelector('.cuse'), vars = row.querySelector('.cvars:not(.cfind)'), find = row.querySelector('.cfind'), miss = on ? this.short(rec) : [];
        use.hidden = !on; if(on) setHTML(use, itemUse(rec));
        find.hidden = !miss.length;                          // (short of something: where to get it)
        setKeyed(find, miss.map(([id]) => `<button class="cchip" data-crfind="${o.station}:${rec.id}:${id}">Find ${esc((itemOf(id)?.name || id).toLowerCase())}</button>`).join(''));
        if(vars){ vars.hidden = !on; if(on) setHTML(vars, this.variantsHtml(list, rec)); }
      }
      if(this.fresh){ this.fresh = false; const box = $(o.station + '-recs'), row = box.querySelector('.on'); if(row) box.scrollTop = Math.max(0, row.offsetTop - box.offsetTop - box.clientHeight / 3); }
    },
    // How many, one slot or all, and the button: it says exactly what it will do, or why it can't.
    renderStart(free){
      const rec = this.current(), a = this.amount(), all = !!this.picks().all, can = this.canMake(rec), repeat = a === 'repeat', n = this.count(rec, {amount: a, n: this.picks().n});
      const own = document.querySelector(`[data-cramount="${o.station}:n"]`); if(own){ own.hidden = !(this.picks().n > 0); setText(own, '×' + fmt(this.picks().n || 0)); }   // (a number filled in)
      for(const b of document.querySelectorAll(`[data-cramount^="${o.station}:"]`)) b.classList.toggle('on', b.dataset.cramount.split(':')[1] === a);
      document.querySelector(`[data-crall="${o.station}"]`)?.classList.toggle('on', all);
      const button = document.querySelector(`[data-crstart="${o.station}"]`); if(!button) return;
      const name = rec.name.toLowerCase(), slots = this.spread(free, n, repeat, all).length;
      const why = !this.operator() ? 'Needs a worker to run' : !free.length ? 'All slots are busy' : can < 1 ? 'Needs ' + this.shortText(rec) : '';
      setText(button.firstChild, why ? `${o.verb} ${name}` : repeat ? `Keep making ${name}` : `${o.verb} ${n > 1 ? fmt(n) + ' × ' : ''}${name}`);
      setText(button.lastChild, why || (!repeat && n > can ? `enough for ${fmt(can)} now, then it waits` : slots > 1 ? `in ${slots} slots` : ''));
      button.disabled = !!why;
    },
  };
}
