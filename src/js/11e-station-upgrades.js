import {CFG} from './00-settings.js';
import {S, esc, fmt, save} from './01-basics.js';
import {buzz} from './02-mine.js';
import {renderInventory} from './06-upgrades-inventory-shop.js';
import {SCREEN} from './07-windows.js';
import {UI} from './07a-ui-kit.js';
import {iconSize, itemOf} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {STATIONS} from './11b-stations.js';
import {FIND} from './11d-workshop-tab.js';
import {CRAFTERS, SKILLS} from './13-skills-offline.js';
import {MSG} from './13a-messages.js';
import {render} from './14-ui-loop.js';
// ===== STATION UPGRADES =====
// Each Workshop station has five levels (CFG.stationUp), bought in its own window with gold and what the stations make:
// faster, one more slot, the station's own bonus, faster again, another slot. S.stationLv = {station: level} (kept
// through an ascension, like the stations). makeCrafter asks here for the extra slots, the speed and the bonus.
export const STATIONUP = {
  C: () => CFG.stationUp,
  level(st){ return Math.max(0, Math.min(this.C().levels.length, Math.floor(S.stationLv?.[st]) || 0)); },
  next(st){ return this.C().levels[this.level(st)] || null; },
  // How many of the levels it has give this ('slot', 'speed' or 'bonus').
  has(st, gives){ return this.C().levels.slice(0, this.level(st)).filter(l => l.gives === gives).length; },
  slots(st){ return this.has(st, 'slot'); },
  speed(st){ return this.has(st, 'speed') * this.C().speed; },
  // The station's own bonus ({kind, n}), once it has it: only if it's of this kind.
  bonus(st, kind){ const B = this.C().bonus[st]; return B?.kind === kind && this.has(st, 'bonus') ? B.n : 0; },
  says(st, gives){ return gives === 'speed' ? `${Math.round(this.C().speed * 100)}% faster` : gives === 'slot' ? 'One more slot' : this.C().bonus[st].says; },

  // What the next level still needs: {skill, gold, items: [[id, have, need]]}, and whether it can be bought.
  short(st){
    const L = this.next(st); if(!L) return null;
    return {skill: SKILLS.level(CRAFTERS[st].skill) < L.skill, gold: S.gold < L.gold, items: Object.entries(L.items).map(([id, n]) => [id, S.inv[id] || 0, n])};
  },
  can(st){ const s = this.short(st); return !!s && !s.skill && !s.gold && s.items.every(([, have, n]) => have >= n); },
  buy(st){
    if(!this.can(st)) return;
    const L = this.next(st);
    STATIONS.update(Date.now());                             // (the time so far counts as it was)
    if(!this.can(st)) return this.live();                    // (which may just have used the bars)
    S.gold -= L.gold; for(const [id, n] of Object.entries(L.items)) S.inv[id] -= n;
    (S.stationLv ||= {})[st] = this.level(st) + 1;
    buzz(30, 'drop'); save(); renderInventory();
    this.station = null;
    SCREEN.open(st);                                         // (its window again, with the new slot)
    MSG.tip(`${CRAFTERS[st].name()} is level ${this.level(st)}`, this.says(st, L.gives), {good: true});
    render(); this.show(st);
  },

  // ---- Its little window (over the station's): the five levels, and what the next one needs ----
  station: null, key: '',
  button: st => document.querySelector(`[data-upshow="${st}"]`),
  label(st){ const lv = this.level(st); return !this.next(st) ? `Level ${lv}: complete` : `Level ${lv} · Upgrade`; },
  state(st){ return JSON.stringify([this.level(st), this.short(st)]); },
  show(st){
    const anchor = this.button(st), L = this.next(st), lv = this.level(st), s = this.short(st); if(!anchor) return;
    const steps = this.C().levels.map((l, k) => `<div class="upstep${k < lv ? ' on' : k === lv ? ' next' : ''}"><b>${k + 1}</b><span>${esc(this.says(st, l.gives))}</span></div>`).join('');
    const row = (html, short, right = '') => `<div class="upneed${short ? ' short' : ''}"><span>${html}</span>${right}</div>`;
    const needs = !L ? '' : `<p class="lhead">Level ${lv + 1} needs</p>`
      + row(`${esc(CFG.skills[CRAFTERS[st].skill].name)} Lv ${L.skill}`, s.skill)
      + row(`${fmt(L.gold)} gold`, s.gold)
      + s.items.map(([id, have, n]) => { const it = itemOf(id); return row(`<img alt="" src="${it.icon}"${iconSize(it, true)}> ${fmt(have)}/${fmt(n)} ${esc(it.name)}`, have < n, have < n ? `<button class="cchip" data-upfind="${st}:${id}">Find</button>` : ''); }).join('');
    SLOTPOP.custom(anchor, `${CRAFTERS[st].name()} upgrades`, `<div class="popin upwin"><div class="upsteps">${steps}</div>${needs}</div>${L ? UI.buy('upbuy', 'Upgrade', {value: st, wide: true, off: !this.can(st)}) : ''}`);
    this.station = st; this.key = this.state(st); this.el = SLOTPOP.el;
  },
  // While it's open: filled again when what you have changes. (Called with the station's window.)
  live(){ if(this.station && SLOTPOP.el && SLOTPOP.el === this.el){ if(this.state(this.station) !== this.key) this.show(this.station); } else this.station = null; },
  find(v){ const [st, id] = v.split(':'), L = this.next(st); if(L) FIND.show(id, this.button(st), {name: `Level ${this.level(st) + 1}`, n: L.items[id] || 0}); },
  // From the Workshop tab: the station's window with this one over it.
  open(st){ SCREEN.open(st); this.show(st); },
};
