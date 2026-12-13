import {CFG, SPRITES} from './00-settings.js';
import {$, ROSTER, S, WORKER, esc, fmt, money, owned, save} from './01-basics.js';
import {M} from './02-mine.js';
import {BOSS} from './03-boss.js';
import {MOVE} from './04-movement.js';
import {ENCOUNTER, WORKERS} from './05-mine-helpers.js';
import {INVUI, fitInvNames, invGlide, renderInventory, screenBody, tintOf} from './06-upgrades-inventory-shop.js';
import {SCREEN, WIN} from './07-windows.js';
import {UI} from './07a-ui-kit.js';
import {FOREST} from './08-forest.js';
import {AXEWEAR} from './08b-forest-life.js';
import {POND} from './08c-pond.js';
import {GEAR, iconSize, itemOf, make, rarityPic, statHtml} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {WORKERINFO} from './12-workers.js';
import {CREW} from './12a-crew.js';
import {ROLES, STATS} from './12f-combat.js';
import {LEVELUP, SKILLS} from './13-skills-offline.js';
import {SHEET, render} from './14-ui-loop.js';

// ===== TOOLS: FISHING RODS AND DRILL BITS (and the list of axes) =====
// Rods are bought at the fishing shop (or made at Crafting), bits and axes at the Anvil. The best rod you have is
// used: a rod makes each tap fill the catch bar more ("fish").
// Axes are for forest Workers only (see the Axes window below).
// o: name ('Rod'), key (where the pick is saved, S.rod), list (the tools), stat (which number it boosts),
//    verb ('chops'), button (its button's id), where (the hint when you have none); optional: info(tool) (its
//    line in the window instead of "chops 2× as fast"), changed(tool) (run when the tool in use changes).
function makeTool(o){
  return {
    list: o.list,                                            // every kind of this tool
    // The tool in use, if you still have it (sold them all: back to none).
    current(){
      if(o.auto) return o.list().filter(t => S.inv[t.id] > 0 && this.ok(t)).at(-1) || null;   // (the best one you have)
      if(S[o.key] && !(S.inv[S[o.key]] > 0)) S[o.key] = null;
      const t = S[o.key] ? o.list().find(t => t.id === S[o.key]) : null;
      return t && this.ok(t) ? t : null;                     // (not yet allowed: as if none)
    },
    ok: t => !o.level || o.level(t) <= 0,                    // allowed now? (o.level(t): how many levels still missing)
    speed(){ return this.current()?.[o.stat] || o.bare || 1; },   // (bare: how fast with none)

    // The picking window (in the station window): "No ...", then every one you have.
    open(){ SCREEN.present(o.name, '', {current: o.key}); this.fill(); },
    fill(){
      const now = this.current()?.id || 'none';
      const owned = o.list().filter(t => S.inv[t.id] > 0);
      const row = (id, tool, name, info, locked) => `
        <div class="recipe${id === now ? ' on' : ''}${locked ? ' locked' : ''}">
          ${tool ? `<img alt="" src="${tool.icon}"${iconSize(tool)}>` : '<span class="noimg"></span>'}
          <div class="rtext"><b>${esc(name)}</b><small>${esc(info)}</small></div>
          <button class="buy" data-tool="${o.key}:${id}" ${id === now || locked ? 'disabled' : ''}><span>${id === now ? 'In use' : locked ? 'Locked' : 'Use'}</span><small></small></button>
        </div>`;
      screenBody().innerHTML = `<div class="furnace tools">
        ${row('none', '', 'No ' + o.name.toLowerCase(), 'normal speed')}
        ${owned.map(t => this.ok(t) ? row(t.id, t, t.name, `${o.info ? o.info(t) : `${o.verb} ${t[o.stat]}× as fast`} · have ${fmt(S.inv[t.id])}`)
                                    : row(t.id, t, t.name, o.need(t), true)).join('')}
        ${owned.length ? '' : `<div class="stub">${esc(o.where)}</div>`}
      </div>`;
    },
    pick(id){
      const t = o.list().find(x => x.id === id);
      if(t && !this.ok(t)) return;
      S[o.key] = id === 'none' ? null : id;
      save(); this.fill(); this.update();
    },
    // The button shows the tool in use (nothing inside: none).
    update(){
      const img = $(o.button)?.querySelector('img'), tool = this.current();   // (the Bit button only exists while a Drill's window is open)
      if(img) img.hidden = !tool;
      if(img && tool && img.getAttribute('src') !== tool.icon){
        img.src = tool.icon;
        // Its own size (the drawn sprites are bigger than 11×12), kept centred where the 11×12 one sits.
        const w = tool.iconW || 11, h = tool.iconH || 12;
        Object.assign(img.style, {width: `calc(${w}*var(--sp))`, height: `calc(${h}*var(--sp))`,
          left: `calc(${17.5 - w / 2}*var(--sp))`, top: `calc(${12 - h / 2}*var(--sp))`});
      }
      if(o.changed && this.shown !== (tool?.id || null)){ this.shown = tool?.id || null; o.changed(tool); }
    },
  };
}
// The axes (forest Workers chop with them): every kind, and whether your Woodcutting level allows it yet.
export const AXE = {list: () => CFG.smithing.filter(t => t.shape === 'axe'), ok: t => (t.wcLevel || 1) <= SKILLS.level('woodcutting')};
// Rods: no picking any more: the best one you have is used (buy them at the fishing shop, or make them at Crafting).
export const ROD = makeTool({name: 'Rod', key: 'rod', list: () => CFG.crafting.filter(t => t.shape === 'rod'), stat: 'fish',
                      verb: 'catches', auto: true, where: 'Buy rods at the fishing shop.'});
// Drill bits: the kind picked goes on as many Drills as you have of it, one bit per Drill (the rest have none).
// Those Drills look like it (the Drill's card too, while any have one).
export const BIT = makeTool({name: 'Bit', key: 'bit', list: () => CFG.smithing.filter(t => t.shape === 'bit'), stat: 'drill',
                      button: 'bitBtn', where: 'Make drill bits at the Anvil in the Workshop.',
                      info: t => `${t.drill}× as many hits · lasts ${t.lasts} passes`,
                      changed: t => {
                        const card = document.querySelector('#m-drill .cardicon');
                        if(card) card.src = t?.drillImg || SPRITES.drill;
                      }});
// (Each Drill wears its own bit: see DRILLS.bits.)
export const TOOLS = {rod: ROD, bit: BIT};

// ===== EQUIPMENT =====
// The sword button (top right, once the Workshop is bought) opens the Equipment window: a page for the miner
// and one for the Workers, each with six slots (head, necklace, torso, weapon, legs, feet). Tap a slot and the
// Inventory opens showing only what fits it. Like axes and rods, worn items stay in your inventory.
// The Workers page: what's picked for a slot goes on as many Workers as you have of it, one each, never more
// than you have Workers (if the miner wears the same kind, the miner's one is counted first).
// During a boss fight the miner and the Workers hold their weapon.
export const EQUIP = {
  tab: 'miner',        // the page showing: 'miner' or 'workers'
  choosing: null,      // the slot being chosen for in the Inventory (e.g. 'hand'), or null
  minerSide: 'right',  // which side the miner holds its weapon (the way it last moved)
  showing: false,      // were the weapons showing last frame?
  wi: 0,               // which Worker's page is showing (their number)
  // The miner's gear (each Worker's is in their record: see ROSTER).
  data(){ return S.equip ||= {miner: {}}; },
  // A page's slots: the miner's, or the shown Worker's (who = a Worker's number, default the one shown).
  set(page, who = this.wi){
    if(page === 'miner') return this.data().miner;
    const w = CREW.at('mine', who);
    return w ? (w.equip ||= {}) : {};                        // (nobody there: nothing worn, and nothing kept)
  },
  slot: id => CFG.equipment.slots.find(sl => sl.id === id),
  // Everything that fits a slot, and whether an item is equipment at all.
  fits: slot => GEAR().filter(it => CFG.equipment.shapes[it.shape]?.slot === slot),
  isGear: item => !!CFG.equipment.shapes[item?.shape],
  // An item's numbers, the five stats (see CFG.combat): atk and def from its shape and metal, and a socket's.
  stats(item){
    const shape = CFG.equipment.shapes[item.shape] || {}, tier = CFG.equipment.tiers[item.metal] || 1;
    const mods = item.socket?.mods || {};                    // (a socketed weapon: plus or minus what its gem gave)
    const out = {atk: Math.round((shape.atk || 0) * tier), def: Math.round((shape.def || 0) * tier), hp: 0, speed: 0, power: 0};
    for(const [k, v] of [...Object.entries(item.extra || {}), ...Object.entries(mods)]) out[k] = (out[k] || 0) + v;   // (boss gear: its extra stats)
    return out;
  },
  // Its numbers in pictures: its own (+ATK / +DEF), then a socket's changes with their arrows (and its rarity).
  statsHtml(item){
    const shape = CFG.equipment.shapes[item.shape] || {}, tier = CFG.equipment.tiers[item.metal] || 1, mods = item.socket?.mods || {};
    const own = statHtml('atk', Math.round((shape.atk || 0) * tier) + (item.extra?.atk || 0)) + statHtml('def', Math.round((shape.def || 0) * tier) + (item.extra?.def || 0))
      + Object.entries(item.extra || {}).filter(([k]) => k !== 'atk' && k !== 'def').map(([k, v]) => statHtml(k, v)).join('');
    const extra = Object.entries(mods).map(([k, v]) => statHtml(k, v, true)).join('');
    return `<span class="stats">${rarityPic(item.socket?.rarity)}${own}${extra}</span>`;
  },
  // A critical hit? (CFG.combat.crit: the same small chance for everyone): the hit is × this. critNow says whether
  // the last one was (for its damage number).
  critNow: false,
  crit(who){ const C = CFG.combat.crit; this.critNow = Math.random() < C.chance; return this.critNow ? C.mult : 1; },
  // How much faster they work (digging and fighting): their speed, at least 0.2×.
  pace(who){ return Math.max(0.2, 1 + this.total(who, 'speed') / 100); },
  // The item picked on a page ('miner' or 'workers') for a slot, if you still have any.
  picked(page, slot, who = this.wi){
    const id = this.set(page, who)[slot];
    return id && S.inv[id] > 0 ? GEAR().find(it => it.id === id) || null : null;
  },
  // What someone wears in a slot. who = 'miner', or a Worker's number (0, 1, 2 ...). Nothing if their Combat
  // level is too low for it, or if more are wearing that item than you have (the miner first, then the Workers
  // in order).
  worn(who, slot){
    const page = who === 'miner' ? 'miner' : 'workers';
    if(page === 'workers' && !(who >= 0)) return null;
    const item = this.picked(page, slot, who);
    if(!item || !this.canWear(page, item)) return null;
    let before = this.picked('miner', slot)?.id === item.id && page !== 'miner' ? 1 : 0;
    if(page === 'workers') for(let i = 0; i < who; i++) if(this.set('workers', i)[slot] === item.id) before++;
    return before < S.inv[item.id] ? item : null;
  },
  // Combat: the skill for a page, its level, the level an item needs, and whether that page can wear it.
  skill: page => page === 'miner' ? 'combat' : 'workerCombat',
  combat(page){ return SKILLS.level(this.skill(page)); },
  needs: item => CFG.equipment.levels[item.metal] || 1,
  canWear(page, item){ return this.combat(page) >= this.needs(item); },
  xp(page, damage){ SKILLS.add(this.skill(page), damage * CFG.equipment.xpPerDamage); },
  // Every metal tier ({id, name, level, icon}), and the ones that unlock at a level (for level-up notes).
  tiers(){
    return Object.entries(CFG.equipment.levels).map(([id, level]) => {
      const bar = CFG.bars.find(b => b.id === id);
      return {id, level, name: bar ? bar.name.replace(/ bar$/i, '') : id, icon: bar?.icon};
    }).filter(t => t.icon);
  },
  tiersAt(level){ return this.tiers().filter(t => t.level === level && level > 1); },
  // (worked out at most once per frame for each Worker and stat: asked for many times a frame)
  memo: new Map(),
  total(who, stat){
    const key = who + ':' + stat;
    if(!this.memo.has(key)) this.memo.set(key, this.sum(who, stat));
    return this.memo.get(key);
  },
  // One of the five stats (see CFG.combat) for the miner or a mine Worker: everyone's (trophies, collection sets),
  // the miner's Level up tokens, or a Worker's own (ticket buffs, upgrades) and their role; and all their gear.
  sum(who, stat){
    let own = STATS.team(stat);
    if(who === 'miner') own += LEVELUP.bonus('mine', stat);
    else if(who >= 0) own += STATS.own('mine', who, stat) + ROLES.mod(who, stat);
    return own + CFG.equipment.slots.reduce((sum, sl) => { const it = this.worn(who, sl.id); return sum + (it ? this.stats(it)[stat] || 0 : 0); }, 0);
  },
  attack(who){ return 1 + this.total(who, 'atk') / 100; },                              // boss damage × this
  defence(who){ return Math.min(CFG.equipment.defMax, this.total(who, 'def')) / 100; },  // the share of a boss hit blocked

  // ---- The window ----
  open(){
    SCREEN.panel('Equipment', '');
    SCREEN.current = 'equip';
    this.fill();
  },
  fill(){
    if(SCREEN.current !== 'equip') return;
    const E = CFG.equipment, workers = owned('worker');
    if(this.tab === 'workers' && !workers) this.tab = 'miner';   // (no Workers: their page is greyed out)
    const page = this.tab;
    const slots = E.slots.map(sl => {
      const item = this.picked(page, sl.id), w = item?.iconW || 11, h = item?.iconH || 12;
      const pic = item ? `<span class="eqfill"></span><img alt="${esc(item.name)}" src="${item.icon}" style="width:calc(${w}*var(--sp));height:calc(${h}*var(--sp));left:calc(${Math.floor((18 - w) / 2)}*var(--sp));top:calc(${Math.floor((18 - h) / 2)}*var(--sp))">` : '';
      const off = item && !this.worn(page === 'miner' ? 'miner' : this.wi, sl.id) ? ' eqoff' : '';   // (picked, but not worn: too few of it, or the level's too low)
      return `<button class="eqslot${off}" data-eqslot="${sl.id}" aria-label="${esc(sl.name)}" style="left:calc(${sl.x}*var(--sp));top:calc(${sl.y}*var(--sp))">${pic}</button>`;
    }).join('');
    // The page's numbers (the miner's, or the shown Worker's).
    const who = page === 'miner' ? 'miner' : this.wi;
    if(page === 'workers' && this.wi >= workers) this.wi = 0;
    const totals = STATS.ids.map(k => statHtml(k, k === 'def' ? Math.min(E.defMax, this.total(who, k)) : this.total(who, k))).join('');
    screenBody().innerHTML = `<div class="equip">
      <div class="seg"><button data-eqtab="miner" class="${page === 'miner' ? 'on' : ''}">Miner</button><button data-eqtab="workers" class="${page === 'workers' ? 'on' : ''}" aria-label="Workers"${workers ? '' : ' disabled'}>${WORKER()}</button></div>
      <button class="eqlevel skill" data-eqtiers>${SKILLS.html(this.skill(page))}</button>   <!-- tap: which metals unlock when -->
      <div class="eqgrid" style="background-image:url(${SPRITES.equipSlots})">${slots}</div>
      <p class="eqstats"><span class="stats">${totals || '&nbsp;'}</span></p>
      ${page === 'workers' ? `<p class="eqnote">${WORKERINFO.icon(this.wi)} ${esc(WORKERINFO.label(this.wi))}</p>` : ''}
      <div class="nestbtns">${page === 'workers' ? UI.buy('eqworkers', 'Change worker') : ''}${UI.buy('eqbest', 'Equip best')}</div>
    </div>`;
  },
  setTab(page){ this.tab = page; this.fill(); },
  // Equip best: in every slot, the strongest piece (attack + defence) they may wear at their Combat level, of
  // those you have to spare (not worn by the miner, or by another Worker).
  best(page, who = page === 'miner' ? 'miner' : this.wi){
    const set = this.set(page, who), mine = page === 'miner';
    const spare = (id, slot) => (S.inv[id] || 0) - (mine ? 0 : (this.set('miner')[slot] === id ? 1 : 0)
      + ROSTER.list('mine').filter((w, i) => i !== who && w.equip?.[slot] === id).length);
    for(const sl of CFG.equipment.slots){
      const score = it => { const st = this.stats(it); return st.atk + st.def + st.hp * 2 + (st.speed + st.power) / 2; };
      const best = this.fits(sl.id).filter(it => this.canWear(page, it) && spare(it.id, sl.id) > 0).sort((a, b) => score(b) - score(a))[0];
      if(best) set[sl.id] = best.id;
    }
    this.memo.clear(); save(); render(); this.fill();
  },
  // Change worker: a little window with your Workers side by side (scroll left and right). Tap one for their
  // numbers; Confirm shows their equipment.
  workerPicker(anchor){
    this.pickWi = this.wi;
    const n = owned('worker');
    SLOTPOP.custom(anchor, 'Workers', `<div class="wscroll">${WORKERINFO.byBuffs('mine', n).map(i => {
      const weapon = this.worn(i, 'hand');
      return `<button class="wcard${i === this.wi ? ' on' : ''}${WORKERINFO.rarityClass(i)}" data-wpick="${i}">${WORKERINFO.icon(i)}<span>${esc(WORKERINFO.name('mine', i))}</span>${weapon ? `<img alt="" src="${weapon.icon}"${iconSize(weapon)}>` : ''}</button>`;
    }).join('')}</div><div class="wstats" id="wstats"></div>${UI.buy('wconfirm', 'Confirm', {wide: true})}`);
    this.showWorker(this.wi);
    SLOTPOP.el.querySelector('.wcard.on')?.scrollIntoView({inline: 'center', block: 'nearest'});
  },
  showWorker(i){
    this.pickWi = i;
    for(const c of SLOTPOP.el?.querySelectorAll('.wcard') || []) c.classList.toggle('on', +c.dataset.wpick === i);
    const st = STATS.ids.map(k => statHtml(k, this.total(i, k))).join('');
    const gear = CFG.equipment.slots.map(sl => this.worn(i, sl.id)).filter(Boolean);
    $('wstats').innerHTML = `<b>${esc(WORKERINFO.label(i))}</b>${rarityPic(WORKERINFO.perks(i)?.rarity)}<span class="stats">${st || 'No gear yet'}</span><span class="wgear">${gear.map(it => `<img alt="${esc(it.name)}" src="${it.icon}"${iconSize(it)}>`).join('')}</span>`;
  },
  confirmWorker(){ this.wi = this.pickWi ?? this.wi; SLOTPOP.close(); this.fill(); },
  // The Combat level tapped: every metal tier, the level it needs and the equipment made of it (in place of the
  // slots, with a Back button).
  showTiers(){
    const page = this.tab, level = this.combat(page);
    const rows = this.tiers().map(t => {
      const gear = CFG.smithing.filter(it => it.metal === t.id && this.isGear(it));
      const open = level >= t.level;
      return `<div class="eqtier${open ? '' : ' locked'}">
        <img alt="" src="${t.icon}" style="width:calc(11*var(--sp));height:calc(6*var(--sp))">
        <span class="eqtname">${esc(t.name)}</span>
        <span class="eqtgear">${gear.map(it => `<img alt="${esc(it.name)}" src="${it.icon}"${iconSize(it)}>`).join('')}</span>
        <span class="eqtlv">${open ? 'Unlocked' : 'Combat ' + t.level}</span>
      </div>`;
    }).join('');
    screenBody().innerHTML = `<div class="equip">
      <div class="invfor"><span>${page === 'miner' ? 'Miner' : 'Workers'}: Combat Lv ${level}</span>${UI.buy('eqback', 'Back')}</div>
      <div class="eqtiers">${rows}</div>
    </div>`;
  },

  // A slot tapped: the Inventory opens (the menu slides up on phones) showing only what fits it.
  choose(slot){
    this.choosing = slot; INVUI.for = 'equip'; INVUI.pick = this.picked(this.tab, slot)?.id || null;
    for(const t of document.querySelectorAll('[role=tab]')) t.setAttribute('aria-selected', t.dataset.t === 'inv');
    for(const panel of document.querySelectorAll('.panel')) panel.hidden = panel.id !== 'p-inv';
    if(SHEET.phone.matches) SHEET.setOpen(true);
    renderInventory(); fitInvNames();
  },
  // Equip picked in the Inventory (id, or 'none' = take it off): back to the Equipment window.
  pick(id){
    const item = GEAR().find(it => it.id === id);
    if(item && !this.canWear(this.tab, item)) return;        // (too low a Combat level)
    if(this.choosing) this.set(this.tab)[this.choosing] = id === 'none' ? null : id;   // (the miner's, or the shown Worker's)
    this.choosing = null; INVUI.for = null; INVUI.pick = null; renderInventory();
    save();
    if(SHEET.phone.matches) SHEET.setOpen(false);            // (slide the menu down so the window shows)
    if(SCREEN.current !== 'equip') this.open(); else this.fill();
  },
  // Cancel while choosing: nothing changes, back to the Equipment window.
  cancel(){
    this.choosing = null; INVUI.for = null; INVUI.pick = null; renderInventory();
    if(SHEET.phone.matches) SHEET.setOpen(false);
    if(SCREEN.current !== 'equip') this.open();
  },
  // The Inventory while choosing: only what fits the slot. Opening one shows its numbers and an Equip button.
  renderPick(list, before){
    const slot = this.slot(this.choosing), page = this.tab;
    if(!slot){ INVUI.for = null; return renderInventory(); }
    const now = this.picked(page, slot.id), fits = this.fits(slot.id);
    const have = fits.filter(it => S.inv[it.id] > 0)
      .sort((a, b) => (this.canWear(page, b) - this.canWear(page, a)) || a.value - b.value);   // (what they can wear first)
    const header = `<div class="invfor"><span>${esc(slot.name)}: ${page === 'miner' ? 'Miner' : esc(WORKERINFO.name('mine', this.wi))}</span>
      ${now ? UI.buy('equip', 'Remove', {value: 'none'}) : ''}${UI.buy('invcancel', 'Cancel')}</div>`;
    if(!have.length){
      INVUI.pick = null;
      list.innerHTML = header + `<div class="empty">${fits.length ? 'You have nothing for this slot. Make it at the Anvil.' : 'Nothing fits this slot yet.'}</div>`;
      return;
    }
    if(INVUI.pick && !have.some(it => it.id === INVUI.pick)) INVUI.pick = null;
    list.innerHTML = header + `<div class="invgrid">${have.map(it => {
      const open = it.id === INVUI.pick, on = now?.id === it.id, locked = !this.canWear(page, it);
      const reach = '';
      return `
      <div class="slot${open ? ' open wide' : ''}${locked ? ' eqlocked' : ''}${tintOf(it)}" data-invpick="${it.id}">
        <div class="mwin-title"><span>${esc(it.name)}</span></div>
        <div class="item"><span class="pic"><img alt="${esc(it.name)}" src="${it.icon}"${iconSize(it)}><span class="samt">×${money(S.inv[it.id])}</span></span></div>
        ${open ? `<div class="recipe">
          <img alt="" src="${it.icon}"${iconSize(it)}>
          <div class="rtext"><b>${this.statsHtml(it)}</b><small>${locked ? `Needs Combat level ${this.needs(it)}` : (on ? 'Equipped' : 'Not equipped') + reach}</small></div>
          ${UI.buy('equip', `${locked ? 'Locked' : on ? 'Equipped' : 'Equip'}`, {value: `${it.id}`, off: on || locked, note: ''})}
        </div>` : ''}
      </div>`;
    }).join('')}</div>`;
    fitInvNames();
    if(before) invGlide(before);
  },

  // ---- Battle mode (a boss fight or an enemy encounter) ----
  // Everyone shows everything they wear: the weapon in the hand on the side they last moved towards, the
  // offhand on the other side, and the rest on their head, neck, body, legs and feet. Out of battle it all goes.
  battle: () => (BOSS.active() && BOSS.watching()) || ENCOUNTER.active,
  step(){
    const show = this.battle();
    if(!show && !this.showing) return;                       // (nothing showing and nothing to show)
    if(show && this.showing && (this.tick = (this.tick || 0) + 1) % 5) return;   // (in battle: a few times a second is plenty)
    this.showing = show;
    const m = MOVE.miner, hop = MOVE.hop, dx = hop.air ? hop.x1 - hop.x0 : m.tx - m.x;
    if(Math.abs(dx) > 1) this.minerSide = dx < 0 ? 'left' : 'right';
    const all = (who, el, side, w, h, down) => {
      this.hold(el, show && !down && this.worn(who, 'hand'), side, w, h);
      // (Workers: a helmet and chestplate with a worn picture are drawn on them instead: see armour)
      for(const slot of ['head', 'neck', 'torso', 'legs', 'feet', 'offhand']){ const it = show && !down && this.worn(who, slot); this.gear(el, slot, it && !(who !== 'miner' && this.armourArt(it)) && it, side, w, h); }
    };
    all('miner', M.miner, this.minerSide, M.minerSize, M.minerSize, false);
    WORKERS.list.forEach(w => {
      if(Math.abs(w.tx - w.x) > 1) w.side = w.tx < w.x ? 'left' : 'right';
      all(w.wi ?? 0, w.el, w.side || 'right', WORKERS.width(), WORKERS.height(), w.ko > 0);
    });
  },
  // Worn armour on a Worker (SPRITES.armour): the picture for this helmet or chestplate's metal, or null.
  armourArt(item){ const part = {head: 'helmet', torso: 'chest'}[CFG.equipment.slots.find(s => this.fits(s.id).includes(item))?.id]; return part ? SPRITES.armour?.[item.metal]?.[part] || null : null; },
  // A Worker's helmet and chestplate, drawn over them in battle mode, the way they're facing (body).
  armour(w, body){
    const show = this.battle() && !(w.ko > 0), px = M.px;
    const parts = show ? ['torso', 'head'].map(slot => this.worn(w.wi ?? 0, slot)).filter(Boolean).map(it => this.armourArt(it)?.[body]).filter(Boolean) : [];
    const key = parts.join('|') + px;
    if(w.armourKey === key) return;
    w.armourKey = key;
    let el = w.el.querySelector('.armour');
    if(!parts.length){ if(el) el.hidden = true; return; }
    el ||= make('div', 'armour', {}, w.el);
    el.hidden = false;
    const W = CFG.workerSprite.w + 4;                        // (2 art pixels wider on each side than the Worker)
    Object.assign(el.style, {left: -2 * px + 'px', top: '0', width: W * px + 'px', height: CFG.workerSprite.h * px + 'px',
      backgroundImage: parts.reverse().map(p => `url(${p})`).join(', '), backgroundSize: '100% 100%'});   // (the helmet over the chestplate)
  },
  // One worn item (not the weapon) on someone (el, width × height on screen), where it's worn. (The pictures are
  // the items' icons for now: proper worn pictures can replace them later.)
  gear(el, slot, item, side, width, height){
    let img = el.querySelector('.g-' + slot);
    if(!item){ if(img) img.hidden = true; return; }
    img ||= make('img', 'held g-' + slot, {alt: ''}, el);
    img.hidden = false;
    const px = M.px, key = item.id + side + px + width + height;
    if(img.dataset.key === key) return;
    img.dataset.key = key; img.src = item.icon;
    const w = item.iconW || 11, h = item.iconH || 12, W = width / px, H = height / px;
    const at = {head: [(W - w) / 2, -h * 0.55], neck: [(W - w) / 2, H * 0.3 - h / 2], torso: [(W - w) / 2, H * 0.55 - h / 2],
                legs: [(W - w) / 2, H * 0.8 - h / 2], feet: [(W - w) / 2, H - h * 0.6],
                offhand: [side === 'left' ? W - 3 : -(w - 3), H * 0.6 - h / 2]}[slot];   // (the offhand on the other side from the weapon)
    Object.assign(img.style, {width: w * px + 'px', height: h * px + 'px', left: Math.round(at[0]) * px + 'px', top: Math.round(at[1]) * px + 'px'});
  },
  // The weapon picture inside someone (el, width × height on screen): its handle at their side, about 3/4 down;
  // on the left side it's mirrored.
  hold(el, item, side, width, height){
    let img = el.querySelector('.held');
    if(!item){ if(img) img.hidden = true; return; }
    img ||= make('img', 'held', {alt: ''}, el);
    img.hidden = false;
    const px = M.px, key = item.id + side + px + width + height;
    if(img.dataset.key === key) return;                      // (nothing changed)
    img.dataset.key = key; img.src = item.icon;
    const w = item.iconW || 11, h = item.iconH || 12, grip = 3;   // (grip: how far the handle overlaps them, art pixels)
    const top = Math.round(height / px * 0.75) - h;
    const left = side === 'left' ? -(w - grip) : Math.round(width / px) - grip;
    Object.assign(img.style, {width: w * px + 'px', height: h * px + 'px', left: left * px + 'px', top: top * px + 'px',
                              transform: side === 'left' ? 'scaleX(-1)' : 'none'});
  },
};

// ===== THE BASE =====
// Bought in the shop (needs Surface and the Workshop). The Base button under Settings opens its
// own play area, blank for now; the menu's tabs and lists are blank while you're there.
// A blank play area (the Base, the Farm): the screen with that id, open once its shop item is bought.
// Screens over the mine like the Base, the Farm and the Bench (owns(): may it open). Showing one hides every
// other play screen.
export const PLACES = [];
export const blankArea = (id, owns = () => S.shop[id]) => { const area = {
  show(){
    if(!owns()) return;
    SCREEN.close(); WIN.closeBig($('settingsScreen'), true);
    if(SHEET.phone.matches) SHEET.setOpen(false);            // on phones, slide the menu down so it shows
    FOREST.hide(); POND.hide(); for(const p of PLACES) if(p !== area) p.hide();
    $(id).hidden = false;
    document.body.classList.add('atbase');                   // blanks the tabs and lists (see the CSS)
    render();
  },
  hide(){
    if($(id).hidden) return;
    $(id).hidden = true;
    document.body.classList.remove('atbase');
    render();
  },
  open(){ return !$(id).hidden; },
}; PLACES.push(area); return area; };
export const FARM = blankArea('farm');
$('farmBack').addEventListener('click', () => FARM.hide());
// Away from the mine (in the forest, at the pond, the Base or the Farm): the mine keeps going, unseen.
export const awayFromMine = () => POND.open() || PLACES.some(p => p.open());   // (the forest is a window: the mine stays in view)
export const BASE = {
  ...blankArea('base'),

  // Called by render(): the Base button only shows once Base is bought, and not away from the mine (or in a boss fight,
  // where the food counter is under the gold).
  update(){
    const button = $('baseBtn');
    button.hidden = !S.shop.base || awayFromMine();
    if(this.open() && !S.shop.base) this.hide();             // e.g. after a wipe
  },
};
$('baseBtn').addEventListener('click', () => BASE.show());
$('baseBack').addEventListener('click', () => BASE.hide());

// Each play screen has its own upgrades: the Upgrades tab shows the list for the screen you're on.
export function upgradeList(){
  const screen = FOREST.open() ? 'forest' : POND.open() ? 'pond' : 'mine';
  $('genList').hidden = screen !== 'mine'; $('buyBar').hidden = screen === 'pond';
  $('woodList').hidden = screen !== 'forest';
  $('fishList').hidden = screen !== 'pond';
  render();
}

// ===== ITEMS, SMELTING, COOKING, SMITHING AND CRAFTING (the Furnace, Cooking, Anvil and Crafting screens) =====
// Recipes turn 50 ores into a bar over some time. Up to CFG.smeltSlots smelts at once; each can be
// set to repeat. Times are real clock times, so smelts carry on while the game is closed.

// ===== THE EQUIPMENT BUTTON, PER PLAY AREA =====
// In the mine (and the Base and Bench) it's the sword: the Equipment window. In the forest an axe: the Axes
// window (each forest Worker's axe). At the pond it's Equipment, as in the mine. On the Farm there's
// nothing to equip, so it's hidden.
export const AREATOOL = {
  area: () => FOREST.open() ? 'forest' : POND.open() ? 'pond' : FARM.open() ? 'farm' : 'mine',
  icon(area){
    const id = {mine: 'ironSword', forest: 'ironAxe', pond: null}[area];
    return id ? itemOf(id) : ROD.list()[0];
  },
  update(){
    const btn = $('equipBtn'), area = this.area() === 'pond' ? 'mine' : this.area();   // (at the pond: Equipment, as in the mine: the best rod is used by itself)
    btn.hidden = !S.shop.furnace || area === 'farm';
    if(btn.hidden || btn.dataset.area === area) return;
    btn.dataset.area = area;
    const it = this.icon(area), img = $('equipIcon'), w = it?.iconW || 11, h = it?.iconH || 12;
    if(!it) return;
    img.src = it.icon;
    Object.assign(img.style, {width: `calc(${w}*var(--sp))`, height: `calc(${h}*var(--sp))`,
      left: `calc(${Math.floor((26 - w) / 2)}*var(--sp))`, top: `calc(${Math.floor((25 - h) / 2)}*var(--sp))`});
    btn.setAttribute('aria-label', {mine: 'Equipment', forest: 'Axes', pond: 'Fishing rod'}[area]);
  },
  open(){ if(this.area() === 'forest') AXES.open(); else EQUIP.open(); },
};

// The Axes window (the Equipment button in the forest): every forest Worker's axe, with Change buttons; Equip
// best gives the best axes you may use to the Workers, in order.
export const AXES = {
  open(){ SCREEN.panel('Axes', ''); SCREEN.current = 'axes'; $('screen').classList.add('compact'); this.fill(); },
  fill(){
    if(SCREEN.current !== 'axes') return;
    const pic = t => t ? `<img alt="" src="${t.icon}"${iconSize(t)}>` : '<span class="noimg"></span>';
    const rows = [...Array(owned('woodWorker')).keys()].map(i => { const t = WORKERINFO.forestAxe(i);
      return `<div class="brow">${WORKERINFO.icon(i, 'forest')}<span class="rtext"><b>${esc(WORKERINFO.name('forest', i))}</b><small>${t ? `${pic(t)} ${esc(t.name)} (${t.chop}×) · ${AXEWEAR.left(i)} trees left` : 'No axe: not working'}</small></span>
        <span class="bbtns">${UI.buy('axepick', 'Change', {value: `${i}`})}</span></div>`; }).join('');
    screenBody().innerHTML = `<div class="furnace axeswin">${UI.list('', rows) || '<div class="stub">No Workers in the forest yet: move some there in the Crew window.</div>'}
      ${AXE.list().some(t => S.inv[t.id] > 0) ? '' : '<div class="stub">Make axes at the Anvil.</div>'}
      ${UI.buy('axebest', 'Equip best', {wide: true})}</div>`;
  },
  best(){
    const ok = AXE.list().filter(t => AXE.ok(t) && S.inv[t.id] > 0).sort((a, b) => b.chop - a.chop), left = Object.fromEntries(ok.map(t => [t.id, S.inv[t.id]]));
    const take = () => { const t = ok.find(t => left[t.id] > 0); if(t) left[t.id]--; return t || null; };
    for(let i = 0; i < owned('woodWorker'); i++) WORKERINFO.rec(i, 'forest').axe = take()?.id || null;
    save(); render(); this.fill();
  },
};
