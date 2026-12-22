import {CFG, SPRITES} from './00-settings.js';
import {$, ROSTER, S, WORKER, esc, save} from './01-basics.js';
import {SCREEN} from './07-windows.js';
import {FOREST} from './08-forest.js';
import {AXE, AXES} from './09-pond-tools-equipment.js';
import {iconSize, rarityPic} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {CREW} from './12a-crew.js';
import {HEALTH, bandagePic} from './12d-health-layers-goals-collection.js';
import {CREWWIN} from './12g-crew-window.js';
// THE WORKERS WINDOW button, and the small helpers about a Worker used everywhere: their name, picture, rarity,
// buffs, axe and big picture. (The window itself is the Crew list: see CREWWIN.)
export const WORKERINFO = {
  name(area, i){ const w = CREW.at(area, i); return w ? (w.name ||= ROSTER.freshName()) : ''; },
  // The Workers button (the side menu): always there.
  render(){
    const btn = $('expBtn');
    btn.hidden = false;
    if(!btn.dataset.ready){ btn.dataset.ready = 1; btn.style.backgroundImage = `url(${SPRITES.equipButton})`;
      Object.assign($('expIcon').style, {width: 'calc(14*var(--sp))', height: 'calc(14*var(--sp))', left: 'calc(6*var(--sp))', top: 'calc(5*var(--sp))'}); $('expIcon').src = SPRITES.workerIcon; }
  },
  // The Workers window: the Crew list.
  open(){
    SCREEN.panel('Workers', '');
    SCREEN.current = 'workers';
    $('screen').classList.add('compact');
    CREWWIN.fill();
  },
  // A Worker's buffs, to put the best first: their ticket buffs and upgrades.
  buffs(i, area = 'mine'){ const r = this.rec(i, area), U = CFG.crew.upgrade; return Object.values(r.perks?.mods || {}).reduce((a, b) => a + b, 0) + (r.up || 0) * (U.speed + U.hp); },
  byBuffs(area, n){ return [...Array(n).keys()].sort((a, b) => this.buffs(b, area) - this.buffs(a, area) || a - b); },
  // A Worker's own things: their record in the roster (see ROSTER). (Nobody there: a blank one, not kept.)
  rec(i, area = 'mine'){ return CREW.at(area, i) || {look: 0, up: 0, perks: null, equip: {}, role: 'miner'}; },
  // A forest Worker's axe: the axes you have, how many are free, and which they may use at your Woodcutting level.
  axePicker(i, anchor){
    const r = this.rec(i, 'forest'), axes = AXE.list().filter(t => S.inv[t.id] > 0);
    SLOTPOP.custom(anchor, this.name('forest', i) + ': axe', `<div class="poplist popin">
      <button class="poprow" data-faxe="${i}:none"><span class="noimg"></span><span class="rtext"><b>No axe</b></span></button>
      ${axes.map(t => { const free = this.axesFree(t.id, i), ok = AXE.ok(t);
        return `<button class="poprow${r.axe === t.id ? ' on' : ''}" data-faxe="${i}:${t.id}"${ok && free > 0 ? '' : ' disabled'}><img alt="" src="${t.icon}"${iconSize(t)}><span class="rtext"><b>${esc(t.name)}</b>
          <small>${ok ? `chops ${t.chop}× as fast · ${free} free` : `Needs Woodcutting Lv ${t.wcLevel}`}</small></span></button>`; }).join('')}
      ${axes.length ? '' : '<div class="stub">Make axes at the Anvil.</div>'}</div>`);
  },
  // A forest Worker's axe, if they can use it: allowed at your Woodcutting level, and enough of that axe to go
  // round (the forest Workers in order).
  forestAxe(i){
    const id = this.rec(i, 'forest').axe, t = id && AXE.list().find(x => x.id === id);
    if(!t || !AXE.ok(t)) return null;
    const before = ROSTER.list('forest').slice(0, i).filter(c => c.axe === id).length;
    return (S.inv[id] || 0) > before ? t : null;
  },
  // How many of axe id are free for forest Worker i (not used by another forest Worker).
  axesFree(id, i){
    const used = ROSTER.list('forest').filter((c, j) => c.axe === id && j !== i).length;
    return Math.max(0, (S.inv[id] || 0) - used);
  },
  setForestAxe(i, id, anchor){
    const r = this.rec(i, 'forest');
    r.axe = id;                                              // ('none': they stay without; see FCREW.equip)
    save();
    if(SCREEN.current === 'axes'){ SLOTPOP.close(); AXES.fill(); }              // (from the Axes window: back to it;
    else if(FOREST.infoFor === r.id && FOREST.open()) FOREST.workerInfo(r.id);    //  tapped in the forest: their little window;
    else CREWWIN.reopen(r.id);                                                    //  else their window)
  },
  // A Worker's whole standing picture (colour look, face number), for their windows.
  bigPic(look, face = 0){
    const P = CFG.workerSprite, [fx, fy] = P.faceAt.stand;
    return `<div class="wbig" style="width:calc(${P.w}*var(--sp));height:calc(${P.h}*var(--sp));background-image:url(${P.faces[face]}), url(${P.colors[look].stand});
      background-position:calc(${fx}*var(--sp)) calc(${fy}*var(--sp)), 0 0;background-size:calc(${P.faceW}*var(--sp)) calc(${P.faceH}*var(--sp)), 100% 100%"></div>`;
  },
  // A mine Worker's colour (picked once, kept in the save), buffs from a ticket roll, name with "+level", and
  // its small picture with the "+level" on it.
  color(i){ return this.rec(i).look ?? 0; },
  perks(i){ return this.rec(i).perks || null; },
  label(i){ const lv = this.upLevel(i); return this.name('mine', i) + (lv ? ' +' + lv : ''); },
  icon(i, area = 'mine'){ const r = this.rec(i, area), lv = r.up || 0;   // (and a ticket Worker's rarity letter beside it)
    return `<span class="wiconrow">${r.perks ? rarityPic(r.perks.rarity, true) : ''}<span class="wiconbox">${WORKER(r.look)}${lv ? `<small class="wplus">+${lv}</small>` : ''}${HEALTH.injured(area, i) ? `<span class="wbandage">${bandagePic()}</span>` : ''}</span></span>`; },   // (a bandage: injured)   // (letter left, "+2" top right)
  rarityClass(i, area = 'mine'){ const p = this.rec(i, area).perks; return p ? ' r-' + p.rarity : ''; },
  // A Worker's own upgrade level and the price of the next one.
  upLevel(i){ return this.rec(i).up || 0; },
};
