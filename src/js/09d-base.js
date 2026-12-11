import {CFG} from './00-settings.js';
import {$, GOLD, S, esc, fmt, money, save, setText} from './01-basics.js';
import {buzz} from './02-mine.js';
import {BOSS} from './03-boss.js';
import {WORKERS} from './05-mine-helpers.js';
import {renderInventory} from './06-upgrades-inventory-shop.js';
import {BASE} from './09-pond-tools-equipment.js';
import {BENCH} from './09c-bench.js';
import {clock, iconSize, itemOf} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {EXPED} from './12-workers-expeditions.js';
import {CREW} from './12a-crew.js';
import {WTRAITS} from './12a2-traits.js';
import {BONUS} from './12h-bonus.js';
import {INBOX} from './12i-inbox.js';
import {SKILLS} from './13-skills-offline.js';
import {render} from './14-ui-loop.js';
// ===== BUILDING THE BASE (CFG.base) =====
// The Base screen: the Base's parts, one after another. The part being worked on: its levels, then what it
// needs (Deliver puts in what you have), then its builders (Workers, paid wages by rarity) and how far along
// it is. Finished parts list their bonus. S.base = {part: how many are finished, delivered: {item: n},
// work: hours of work done, builders: [Worker id, ...], last: when the work was last added up}.
Object.assign(BASE, {
  // ---- Rules ----
  st(){ return S.base ||= {part: 0, delivered: {}, work: 0, builders: [], last: Date.now()}; },
  parts: () => CFG.base.parts,
  built(id){ const k = CFG.base.parts.findIndex(p => p.id === id); return k >= 0 && (S.base?.part || 0) > k; },
  current(){ return CFG.base.parts[this.st().part] || null; },
  levelsMet: part => Object.entries(part.levels).every(([skill, lv]) => SKILLS.level(skill) >= lv),
  left(part, id){ return part.needs[id] - (this.st().delivered[id] || 0); },
  allDelivered(part){ return Object.keys(part.needs).every(id => this.left(part, id) <= 0); },
  // Put in what you have of each thing the part still needs.
  deliver(){
    const part = this.current(); if(!part || !this.levelsMet(part)) return;
    const d = this.st().delivered;
    for(const id of Object.keys(part.needs)){ const n = Math.min(S.inv[id] || 0, this.left(part, id)); if(n > 0){ S.inv[id] -= n; d[id] = (d[id] || 0) + n; } }
    save(); renderInventory(); this.plan(true);
  },
  // Builders: who (by id; as {area, i}: where they are now), their wage an hour (by rarity), and all the wages an
  // hour together.
  builders(){ return this.st().builders.map(id => ({...CREW.where(id), key: id})).filter(b => b.area && b.i >= 0); },
  wage: (area, i) => { const r = EXPED.rec(i, area); return Math.round((CFG.base.wages[r.perks?.rarity] ?? CFG.base.wages.plain) * WTRAITS.mult(r, 'wage')); },   // (Greedy: more)
  wagesPerHour(){ return this.builders().reduce((n, b) => n + this.wage(b.area, b.i), 0); },
  toggleBuilder(area, i){
    const st = this.st(), key = CREW.at(area, i)?.id, k = st.builders.indexOf(key);
    if(key == null) return;
    this.work(Date.now());                                 // (the work so far counts with the builders it had)
    if(k >= 0) st.builders.splice(k, 1);
    else if(st.builders.length < CFG.base.maxBuilders && !CREW.busy(area).has(i)) st.builders.push(key);
    CREW.memo.clear(); WORKERS.colorKey = null; save(); render(); this.pickBuilders(this.pickAnchor); this.plan(true);
  },
  // Add up the work since last time (also after the game was closed): each builder does an hour of work an
  // hour, while there's gold for their wages. Done: the part is finished, its builders go back to work.
  work(now){
    const st = this.st(), part = this.current();
    const hours = Math.max(0, (now - (st.last || now)) / 3.6e6);
    st.last = now;
    if(!part || !this.allDelivered(part) || !hours) return;
    const team = this.builders(); if(!team.length) return;
    const wage = this.wagesPerHour(), paid = wage > 0 ? Math.min(hours, S.gold / wage) : hours;
    if(wage > 0) S.gold = Math.max(0, S.gold - wage * paid);
    st.work += paid * team.length;
    if(st.work >= part.hours){
      Object.assign(st, {part: st.part + 1, delivered: {}, work: 0, builders: []});
      CREW.memo.clear(); WORKERS.colorKey = null;
      BOSS.note(`${part.name} built!`, BONUS.text(part.bonus)); INBOX.add(part.name + ' built', BONUS.text(part.bonus)); buzz(60, 'drop');
      save(); this.plan(true);
    }
  },

  // ---- The screen ----
  // The plan, drawn again when something in it changed (force: now); the progress bar and time are updated in place.
  plan(force){
    const box = $('basePlan'); if(!box || !this.open()) return;
    const st = this.st(), part = this.current();
    const key = [st.part, JSON.stringify(st.delivered), st.builders.join(), part && Object.keys(part.needs).map(id => S.inv[id] || 0).join(), part && this.levelsMet(part)].join('|');
    if(force || box.dataset.key !== key){
      box.dataset.key = key;
      const done = CFG.base.parts.slice(0, st.part).map(p => `<div class="bpart built"><b>${esc(p.name)}</b><small>Built · ${esc(BONUS.text(p.bonus))}</small></div>`).join('');
      const later = CFG.base.parts.slice(st.part + 1).map(p => `<div class="bpart later"><b>${esc(p.name)}</b><small>${this.levelsText(p)}</small></div>`).join('');
      box.innerHTML = `<p class="sockinfo wcap"><b>Base</b> ${st.part}/${CFG.base.parts.length} built</p>${done}${part ? this.partHtml(part) : '<div class="stub">The Base is finished!</div>'}${later}`;
    }
    this.live();
  },
  levelsText(part){ return Object.entries(part.levels).map(([skill, lv]) => `<span class="${SKILLS.level(skill) >= lv ? 'ok' : 'no'}">${esc(CFG.skills[skill].name)} ${lv}</span>`).join(' · '); },
  partHtml(part){
    const ready = this.levelsMet(part), delivered = this.allDelivered(part);
    const needs = Object.entries(part.needs).map(([id, n]) => { const it = itemOf(id), got = n - this.left(part, id);
      return `<div class="bneed${got >= n ? ' done' : ''}"><img alt="" src="${it.icon}"${iconSize(it)}><span>${esc(it.name)}</span><small>${fmt(got)}/${fmt(n)}${got < n ? ` · have ${fmt(S.inv[id] || 0)}` : ''}</small></div>`; }).join('');
    const team = this.builders();
    return `<div class="bpart now"><b>${esc(part.name)}</b><small>${esc(BONUS.text(part.bonus))}</small><small>Needs ${this.levelsText(part)}</small>
      ${delivered ? `<div class="bbuild"><div class="cbar"><i id="baseBar"></i></div><small id="baseTime"></small>
        <div class="bteam">${team.map(b => EXPED.icon(b.i, b.area)).join('') || '<small>No builders yet</small>'}</div>
        <button class="buy" data-basebuilders><span>Builders ${team.length}/${CFG.base.maxBuilders}</span></button><small>Wages: ${money(this.wagesPerHour())}${GOLD()} an hour</small></div>`
      : `<div class="bneeds">${needs}</div><button class="buy wide" data-basedeliver${ready ? '' : ' disabled'}><span>${ready ? 'Deliver' : 'Locked'}</span></button>`}</div>`;
  },
  live(){
    const part = this.current(), bar = $('baseBar'); if(!part || !bar) return;
    const st = this.st(), team = this.builders().length, wage = this.wagesPerHour();
    bar.style.width = Math.min(100, st.work / part.hours * 100) + '%';
    const left = team ? (part.hours - st.work) / team * 3600 : 0;
    setText($('baseTime'), !team ? 'Pick builders to start' : wage > S.gold ? 'Waiting for gold for wages' : clock(left) + ' left');
  },
  // Pick builders: every Worker (busy ones can't), with their wage; tap to add or take off.
  pickBuilders(anchor){
    if(!anchor) return;
    this.pickAnchor = anchor;
    const keys = this.st().builders;
    const rows = ['mine', 'forest', 'bench'].map(a => { const n = CREW.count(a); if(!n) return '';
      return `<p class="sockinfo">${esc(BENCH.areaName(a))}</p>` + EXPED.byBuffs(a, n).sort((x, y) => this.wage(a, x) - this.wage(a, y)).map(i => {
        const on = keys.includes(CREW.at(a, i).id), doing = !on && CREW.doing(a, i), w = this.wage(a, i);
        return `<button class="poprow${on ? ' on' : ''}${EXPED.rarityClass(i, a)}" data-basebuilder="${a}:${i}"${doing ? ' disabled' : ''}>${EXPED.icon(i, a)}<span class="rtext"><b>${esc(EXPED.name(a, i))}</b><small>${doing || (w ? money(w) + ' gold an hour' : 'Works for free')}</small></span></button>`;
      }).join(''); }).join('');
    SLOTPOP.custom(anchor, 'Builders', `<div class="poplist popin">${rows}</div>`);
  },
});
{ const showScreen = BASE.show;   // (showing it as a play screen; then the plan)
  BASE.show = () => { showScreen(); BASE.work(Date.now()); BASE.plan(true); }; }
