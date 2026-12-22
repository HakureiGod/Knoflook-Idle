import {CFG} from './00-settings.js';
import {ROSTER, esc, save} from './01-basics.js';
import {screenBody} from './06-upgrades-inventory-shop.js';
import {UI} from './07a-ui-kit.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {DUNGEON} from './12m-dungeon.js';
import {DGPREP} from './12m4-dungeon-prep.js';
// ----- DUNGEON LOADOUTS (on the getting-ready screen, see DGPREP) -----
// A few whole setups you can save and switch between with one tap: S.dungeon.loadouts = [{name, party: [Worker ids],
// back: [who stands at the back], charms, food: {id: n}, curses, barricade}] (null: an empty place).
// The Daily has its own curses and no barricade, so using a loadout there leaves yours as they are.
export const DGSETS = {
  C(){ return CFG.dungeon.prep; },
  list(){ const L = DUNGEON.data().loadouts ||= []; return Array.from({length: this.C().loadouts}, (_, k) => L[k] || null); },
  // Your setup right now, as a loadout.
  now(){
    const P = DGPREP.plan, D = DUNGEON.data();
    return {party: [...P.party], back: ['miner', ...P.party].filter(who => D.rows[who] === 'back'), charms: D.worn.slice(0, DUNGEON.slots()).filter(Boolean), food: {...P.food}, curses: [...D.curses], barricade: !!D.barricade};
  },
  // The same setup? (The order you picked things in doesn't matter.)
  same(a, b, daily){
    const key = x => JSON.stringify([[...x.party].sort(), [...x.back].sort(), [...x.charms].sort(), Object.entries(x.food).filter(([, n]) => n > 0).sort(), ...(daily ? [] : [[...x.curses].sort(), x.barricade])]);
    return key(a) === key(b);
  },
  on(k){ const L = this.list()[k]; return !!L && this.same(L, this.now(), DGPREP.plan.daily); },
  save(k){
    if(!DGPREP.plan) return; const D = DUNGEON.data(), had = this.list()[k];
    this.list().forEach((x, i) => { D.loadouts[i] = x; });   // (no holes before it)
    D.loadouts[k] = {name: had?.name || `Set ${k + 1}`, ...this.now()};
    save(); DUNGEON.fill(); if(SLOTPOP.el) this.edit();
  },
  use(k){
    const L = this.list()[k], P = DGPREP.plan; if(!P) return; if(!L) return this.save(k);
    const D = DUNGEON.data();
    for(const who of ['miner', ...L.party]) D.rows[who] = L.back.includes(who) ? 'back' : 'front';
    D.worn = L.charms.filter(id => D.charms[id]).slice(0, DUNGEON.slots());
    if(!P.daily){ D.curses = L.curses.filter(id => DUNGEON.curse(id)); D.barricade = L.barricade; }
    P.party = [...L.party]; DGPREP.set('food', {...L.food}, 'party');
  },
  clear(k){ DUNGEON.data().loadouts[k] = null; save(); DUNGEON.fill(); this.edit(); },
  rename(k, name){ const L = this.list()[k]; if(!L) return; L.name = name.trim().slice(0, this.C().nameMax) || `Set ${k + 1}`; save(); DUNGEON.fill(); },

  // The row of them on the screen: tap one to use it, an empty one to save your setup in it.
  items(){
    return [...this.list().map((L, k) => ({key: k, html: `<button class="dset${this.on(k) ? ' on' : ''}${L ? '' : ' empty'}" data-dgset="${k}" aria-label="${L ? `Use ${esc(L.name)}` : 'Save this setup here'}">${L ? esc(L.name) : '+ Save'}</button>`})),
      ...(this.list().some(Boolean) ? [{key: 'edit', html: '<button class="dset edit" data-dgsetedit="1">Edit</button>'}] : [])];
  },
  // The Edit window: a name, what's in it, save your setup over it, or empty it.
  edit(anchor = screenBody().querySelector('[data-dgsetedit]')){
    if(!anchor) return SLOTPOP.close();
    const what = L => { const names = L.party.map(id => ROSTER.byId(id)).filter(Boolean).map(w => w.name).filter(Boolean);
      return [names.join(', ') || 'Miner alone', `${DGPREP.count(L.food)} food`, `${L.charms.length} charm${L.charms.length === 1 ? '' : 's'}`, L.curses.length && `${L.curses.length} curse${L.curses.length === 1 ? '' : 's'}`, L.barricade && 'barricade'].filter(Boolean).join(' · '); };
    SLOTPOP.custom(anchor, 'Loadouts', `<div class="poplist popin">${this.list().map((L, k) => `<div class="dsetrow">
      ${L ? `<input type="text" data-dgsetname="${k}" maxlength="${this.C().nameMax}" value="${esc(L.name)}" aria-label="Name"><small>${esc(what(L))}</small>` : `<b>Set ${k + 1}</b><small>Empty</small>`}
      <div class="dsetbtns">${UI.buy('dgsetsave', L ? 'Save over' : 'Save here', {value: k, off: !!L && this.on(k)})}${L ? UI.buy('dgsetclear', 'Clear', {value: k}) : ''}</div></div>`).join('')}</div>`);
  },
};
document.addEventListener('change', e => { const k = e.target.dataset?.dgsetname; if(k != null) DGSETS.rename(+k, e.target.value); });
document.addEventListener('keydown', e => { if(e.target.dataset?.dgsetname != null && e.key === 'Enter') e.target.blur(); });
