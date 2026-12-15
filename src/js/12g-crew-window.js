import {CFG, SPRITES} from './00-settings.js';
import {$, GOLD, ROSTER, S, WORKER, esc, faceOf, fmt, money, owned, save} from './01-basics.js';
import {BOSS} from './03-boss.js';
import {drawCounters} from './04-movement.js';
import {capOf, minerOf, nextCap, roomFor, screenBody, woodcuttingUnlocked} from './06-upgrades-inventory-shop.js';
import {SCREEN} from './07-windows.js';
import {UI} from './07a-ui-kit.js';
import {FOREST} from './08-forest.js';
import {AXEWEAR, STAMINA} from './08b-forest-life.js';
import {EQUIP, awayFromMine} from './09-pond-tools-equipment.js';
import {BENCH} from './09c-bench.js';
import {iconSize, rarityPic, statHtml} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {WORKERINFO} from './12-workers.js';
import {CREW} from './12a-crew.js';
import {WTRAITS} from './12a2-traits.js';
import {JOBCREW} from './12a3-job-workers.js';
import {HEALTH, bandagePic} from './12d-health-layers-goals-collection.js';
import {COMBAT, ROLES, STATS} from './12f-combat.js';
import {BONUS} from './12h-bonus.js';
import {SKILLS} from './13-skills-offline.js';
import {render} from './14-ui-loop.js';
// ===== THE CREW WINDOW =====
// All your Workers in one list (the Worker side of the Workers window): everyone, or those in the mine, the forest
// or on the bench (the tabs on top), each with their role and what they're doing. Tap one for their window
// (CREWWIN.detail): the same window wherever they work, with their stats, role, gear (mine) or axe (forest), and
// buttons to move them, upgrade them or retire them. Everything here goes by a Worker's id (see ROSTER), so the
// window always shows the same Worker, even if someone else leaves meanwhile.
export const CREWWIN = {
  filter: 'all',       // the tab: 'all', 'mine', 'forest' or 'bench'
  armed: null,         // the Worker (id) whose Retire was tapped once (tap again: gone)

  // ---- Rules ----
  jobs(){ return ['mine', ...(woodcuttingUnlocked() ? ['forest'] : []), ...(S.shop.farm ? ['farm'] : []), ...(S.shop.fishing ? ['fish'] : []), 'bench']; },
  jobName: job => ({mine: 'Mine', forest: 'Forest', bench: 'Bench', farm: 'Farm', fish: 'Fishing'})[job] || job,
  cap(job){ return job === 'bench' ? BENCH.max() : JOBCREW.jobs.includes(job) ? JOBCREW.cap(job) : capOf(minerOf(CREW.miner(job))); },
  room(job){ return job === 'bench' ? BENCH.room() : JOBCREW.jobs.includes(job) ? JOBCREW.cap(job) - CREW.count(job) : roomFor(minerOf(CREW.miner(job))); },
  upCost(w){ const U = CFG.crew.upgrade; return Math.round(U.cost * U.growth ** (w.up || 0) * (1 - BONUS.of('upgradeCost') / 100)); },
  // One of a Worker's five stats where they are (in the mine with their gear and role; elsewhere without).
  stat(w, k){ const i = CREW.index(w); return w.job === 'mine' ? EQUIP.total(i, k) : STATS.of(w.job, i, k); },

  // ---- The list ----
  fill(){
    const jobs = this.jobs();
    if(this.filter !== 'all' && !jobs.includes(this.filter)) this.filter = 'all';
    const tabs = `<div class="seg anviltabs crewtabs">${['all', ...jobs].map(j => `<button data-cwfilter="${j}" class="${this.filter === j ? 'on' : ''}">${j === 'all' ? 'All' : this.jobName(j)} ${j === 'all' ? ROSTER.all().length : CREW.count(j)}</button>`).join('')}</div>`;
    const sections = (this.filter === 'all' ? jobs : [this.filter]).map(job => {
      const n = CREW.count(job), busy = CREW.busy(job), step = job === 'mine' && nextCap(minerOf('worker'));
      const cards = WORKERINFO.byBuffs(job, n).map(i => this.card(job, i, busy.has(i))).join('');
      return `<p class="sockinfo wcap"><b>${this.jobName(job)}</b> ${WORKER()} ${n}/${this.cap(job)}${step ? ` <small>(Mining Lv ${step[0]}: ${step[1]})</small>` : ''}</p>
        ${JOBCREW.jobs.includes(job) && this.filter === job ? JOBCREW.tabHtml(job) : ''}
        ${n ? `<div class="wscroll wgrid">${cards}</div>` : `<div class="stub">${JOBCREW.jobs.includes(job) ? 'Nobody here yet. Move Workers here from the mine (tap one, then Manage).' : 'Nobody here yet.'}</div>`}`;
    }).join('');
    const tools = (this.filter === 'all' || this.filter === 'mine') && CREW.count('mine') ? `<div class="wbtns crewtools">${UI.buy('healall', 'Heal all')}${UI.buy('bestgear', 'Best gear')}</div>` : '';
    screenBody().innerHTML = `<div class="furnace">${tabs}${tools}${sections}
      <button class="buy wbenchbtn" data-benchopen><span>Bench screen</span><small>${CREW.count('bench')}/${BENCH.max()}</small></button>
      <div class="skillline wcombat">${SKILLS.html('workerCombat')}</div></div>`;   // (Worker combat: bottom right)
  },
  // A Worker's card: their picture, name, role and what they're doing (or where they are). Busy ones are dimmed.
  card(job, i, busy){
    const w = CREW.at(job, i), weapon = job === 'mine' && EQUIP.worn(i, 'hand'), doing = CREW.doing(job, i);
    return `<button class="wcard${busy ? ' away' : ''}${WORKERINFO.rarityClass(i, job)}" data-cwdetail="${w.id}">${WORKERINFO.icon(i, job)}<span>${esc(w.name)}</span>
      <small class="wjob">${ROLES.pic(w.role || 'miner')}<em>${esc(doing ? doing.split(':')[0] : this.filter === 'all' ? this.jobName(job) : COMBAT().roles[w.role || 'miner'].name)}</em></small>
      ${weapon ? `<img alt="" src="${weapon.icon}"${iconSize(weapon)}>` : ''}</button>`;
  },
  // The list again (if it's showing), and the Bench screen's list.
  refresh(){ if(SCREEN.current === 'workers') this.fill(); BENCH.list(); },

  // ---- A Worker's window ----
  // Tabs, so it stays small: Worker (their picture and rarity, their gear under it; on the right their level, health
  // or condition, buffs and the Heal or Change axe button), Traits, Role, and Manage (upgrade, move, retire).
  tab: 'main',         // the tab showing (back to Worker each time a Worker's window is opened)
  tabs: [['main', 'Worker'], ['traits', 'Traits'], ['role', 'Role'], ['manage', 'Manage']],
  detail(id, anchor = SLOTPOP.anchor){
    FOREST.infoFor = null;                                   // (their full window now, not the forest's little one)
    const w = ROSTER.byId(id);
    if(!w) return SLOTPOP.close();
    this.shown = id;
    const job = w.job, i = CREW.index(w), busy = CREW.busy(job).has(i), doing = CREW.doing(job, i), U = CFG.crew.upgrade;
    const lv = w.up || 0, cost = this.upCost(w), maxed = lv >= U.max;
    const tabs = `<div class="seg wtabs">${this.tabs.map(([t, name]) => `<button data-cwtab="${t}" class="${this.tab === t ? 'on' : ''}">${name}</button>`).join('')}</div>`;
    let body = '';
    if(this.tab === 'main'){
      const st = STATS.ids.map(k => statHtml(k, k === 'def' ? Math.min(CFG.equipment.defMax, this.stat(w, k)) : this.stat(w, k))).join('');
      // Under their picture: their gear in the mine (tap: their page in Equipment, once it's open), their axe in the forest.
      let gear = '', bar = '', button = '';
      if(job === 'mine'){
        const slots = CFG.equipment.slots.map(sl => {
          const item = EQUIP.worn(i, sl.id), iw = item?.iconW || 11, ih = item?.iconH || 12;
          return `<span class="eqslot" style="left:calc(${sl.x}*var(--sp));top:calc(${sl.y}*var(--sp))">${item ? `<span class="eqfill"></span><img alt="${esc(item.name)}" src="${item.icon}" style="width:calc(${iw}*var(--sp));height:calc(${ih}*var(--sp));left:calc(${Math.floor((18 - iw) / 2)}*var(--sp));top:calc(${Math.floor((18 - ih) / 2)}*var(--sp))">` : ''}</span>`;
        }).join('');
        gear = S.shop.furnace ? `<button class="eqgrid eqgo" data-wequip="${i}" aria-label="Equipment" style="background-image:url(${SPRITES.equipSlots})">${slots}</button>`
                              : `<div class="eqgrid" style="background-image:url(${SPRITES.equipSlots})">${slots}</div>`;
        const hp = HEALTH.now(i), full = HEALTH.full(i);
        bar = `<p class="wbarline">${HEALTH.injured(job, i) ? bandagePic() + ' ' : ''}HP ${fmt(hp)}/${fmt(full)}</p><span class="cbar whp"><i style="width:${full ? hp / full * 100 : 0}%"></i></span>`;
        button = `<button class="buy healbtn" data-cwheal="${id}"${hp < full && HEALTH.hasFood() ? '' : ' disabled'}><span>Heal</span><small>cooked food</small></button>`;
      } else if(job === 'forest'){
        const axe = WORKERINFO.forestAxe(i);
        gear = `<p class="faxe">${axe ? `<img alt="" src="${axe.icon}"${iconSize(axe)}><small>${AXEWEAR.left(i)} trees</small>` : '<small>No axe</small>'}</p>`;
        bar = STAMINA.html(i);
        button = UI.buy('faxelist', 'Change axe', {value: `${i}`});
      } else if(JOBCREW.jobs.includes(job)){   // (the Farm and the boats: their food meter, and Feed)
        gear = `<p class="faxe"><small>${esc(JOBCREW.doing(w))}</small></p>`;
        bar = JOBCREW.foodHtml(w);
        button = `<button class="buy healbtn" data-cwfeed="${id}"${JOBCREW.canFeed(w) ? '' : ' disabled'}><span>Feed</span><small>cooked food</small></button>`;
      }
      body = `<div class="wmain"><div class="wleft"><div class="wmid">${WORKERINFO.bigPic(w.look || 0, faceOf(w))}${w.perks ? rarityPic(w.perks.rarity) : ''}</div>${gear}</div>
        <div class="wtext"><p>Level ${lv}/${U.max}</p>${bar}<span class="stats wbuffs">${st || '<small>No buffs yet</small>'}</span>${button}</div></div>`;
    } else if(this.tab === 'traits'){
      body = `${WTRAITS.html(w)}${w.medals || w.scars ? `<p class="sockinfo">Dungeon: ${w.medals || 0} medal${w.medals === 1 ? '' : 's'}, ${w.scars || 0} scar${w.scars === 1 ? '' : 's'}</p>` : ''}`;
    } else if(this.tab === 'role'){
      body = ROLES.html(w);
    } else {
      const where = HEALTH.injured(job, i) ? bandagePic() + ' ' + esc(doing) : esc(this.jobName(job)) + (doing ? ': ' + esc(doing) : '');
      const moves = this.jobs().filter(j => j !== job).map(j => { const full = this.room(j) <= 0;
        return `<button class="buy" data-cwmove="${id}:${j}"${busy || full ? ' disabled' : ''}><span>${this.jobName(j)}</span>${full ? '<small>full</small>' : ''}</button>`; }).join('');
      body = `<p class="sockinfo">${where}</p>${maxed ? '' : `<p class="sockinfo"><small>Next level: +${U.hp} HP, +${U.speed}% speed${w.perks ? `, buffs +${Math.round(U.perks * 100)}%` : ''}</small></p>`}
        <div class="wbtns">${UI.buy('cwup', `${maxed ? 'Max' : money(cost) + GOLD()}`, {value: `${id}`, off: maxed || S.gold < cost, note: `${maxed ? '' : 'upgrade'}`})}
          ${job === 'forest' ? UI.buy('fview', 'View', {value: `${id}`}) : ''}</div>
        <p class="sockinfo cwlabel">${busy ? 'Busy: can\'t move now' : 'Move to'}</p><div class="wbtns">${moves}</div>
        <div class="wbtns"><button class="buy fire" data-cwretire="${id}"${busy ? ' disabled' : ''}><span>${this.armed === id ? 'Sure?' : 'Retire'}</span></button></div>`;
    }
    SLOTPOP.custom(anchor, w.name + (lv ? ' +' + lv : ''), `<div class="popin wwin">${tabs}${body}</div>`);
  },
  showTab(t){ if(!this.tabs.some(([k]) => k === t)) return; this.tab = t; if(this.shown != null) this.detail(this.shown); },
  // Their window again, next to their card if it's showing (it's drawn again with the list).
  // (Only if a window is open: with none, there's nothing to reopen or place it by.)
  reopen(id){ this.refresh(); const at = document.querySelector(`[data-cwdetail="${id}"]`) || SLOTPOP.anchor;
    if(SLOTPOP.el && at?.isConnected !== false && at) this.detail(id, at); },

  // ---- What the buttons do ----
  move(id, to){
    const w = ROSTER.byId(id); if(!w || w.job === to) return;
    const from = w.job, i = CREW.index(w);
    if(CREW.busy(from).has(i)) return BOSS.note('Busy', CREW.doing(from, i));
    if(this.room(to) <= 0) return BOSS.note(`${this.jobName(to)} is full`, to === 'bench' ? '' : 'More room at a higher level');
    CREW.add(to, CREW.remove(from, i));                      // (the same Worker, now somewhere else)
    this.armed = null; save(); render(); this.reopen(id);
  },
  upgrade(id){
    const w = ROSTER.byId(id), U = CFG.crew.upgrade; if(!w) return;
    const cost = this.upCost(w);
    if((w.up || 0) >= U.max || S.gold < cost) return;
    S.gold -= cost; w.up = (w.up || 0) + 1;
    if(w.hp > 0) w.hp += U.hp;                               // (more health at once)
    EQUIP.memo.clear(); drawCounters(); save(); render();
    this.armed = null; this.reopen(id);
  },
  retire(id){
    const w = ROSTER.byId(id); if(!w) return;
    if(this.armed !== id){ this.armed = id; return this.detail(id); }
    this.armed = null;
    CREW.retire(w.job, CREW.index(w));
    SLOTPOP.close(); this.refresh();
  },
  role(id, role){
    const w = ROSTER.byId(id); if(!w || !COMBAT().roles[role]) return;
    w.role = role; EQUIP.memo.clear(); save(); this.reopen(id);
  },
  heal(id){ const w = ROSTER.byId(id); if(!w || w.job !== 'mine') return; HEALTH.feed(CREW.index(w)); this.reopen(id); },
  feed(id){ const w = ROSTER.byId(id); if(!w || !JOBCREW.jobs.includes(w.job)) return; JOBCREW.feed(w); this.reopen(id); },
};

// ===== THE CREW BUTTON (lower left, in the mine and the forest) =====
// The same little button in every place that has Workers: a Worker, how many are here and how many fit. Red when
// someone needs looking after (hurt in the mine, worn out in the forest). Tap: the Crew list, on this place's tab.
export const CREWCHIP = {
  job: () => FOREST.open() ? 'forest' : awayFromMine() ? null : 'mine',
  update(){
    const el = $('crewChip'), job = this.job(), n = job ? CREW.count(job) : 0;
    const warn = job === 'mine' ? [...Array(n).keys()].some(i => HEALTH.injured('mine', i)) : job === 'forest' ? [...Array(n).keys()].some(i => STAMINA.of(i) <= 0) : false;
    const key = job ? `${job}${n}/${CREWWIN.cap(job)}${warn}` : '';
    if(key === this.key) return; this.key = key;
    el.hidden = !job || (!n && !S.shop.furnace && job === 'mine' && owned('worker') === 0);
    if(!job) return;
    el.classList.toggle('warn', warn);
    el.style.backgroundImage = `url(${SPRITES.equipButton})`;
    el.innerHTML = `<img alt="" src="${SPRITES.workerIcon}"><b>${n}/${CREWWIN.cap(job)}</b>`;
    el.setAttribute('aria-label', `${CREWWIN.jobName(job)} crew: ${n} of ${CREWWIN.cap(job)}`);
  },
  open(){ const job = this.job(); if(!job) return; CREWWIN.filter = job; WORKERINFO.open(); },
};
