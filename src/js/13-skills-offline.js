import {CFG, SPRITES} from './00-settings.js';
import {$, S, WORKER, esc, fmt, gain, money, owned, randomInt, save} from './01-basics.js';
import {blockDamage, dropPic, freshLine, hit, resetShaft, standingBlocks, tapDamage} from './02-mine.js';
import {BOSS} from './03-boss.js';
import {AUTO} from './04-movement.js';
import {DRILLS, LAYER} from './05-mine-helpers.js';
import {hitInterval, minerOf, renderInventory, screenBody, woodcuttingUnlocked} from './06-upgrades-inventory-shop.js';
import {SCREEN} from './07-windows.js';
import {FOREST} from './08-forest.js';
import {STAMINA, YARD} from './08b-forest-life.js';
import {POND} from './08c-pond.js';
import {AREATOOL, BASE, EQUIP, FARM} from './09-pond-tools-equipment.js';
import {BENCH} from './09c-bench.js';
import {ITEMS, LEVEL_SLOT_WAIT, clock, slotStill, welcomeShow} from './10-items-pictures.js';
import {BOMBS, MADE, makeCrafter} from './11-bombs-crafting.js';
import {EXPED} from './12-workers-expeditions.js';
import {CREW} from './12a-crew.js';
import {HEALTH, LAYERRULE} from './12d-health-layers-goals-collection.js';
import {BONUS} from './12h-bonus.js';
import {INBOX} from './12i-inbox.js';
import {AWAY} from './12j-away-daily-ascension.js';
import {render} from './14-ui-loop.js';
export const CRAFTERS = {
  furnace: makeCrafter({station: 'furnace', recipes: () => CFG.bars, slots: () => CFG.smeltSlots, key: 'smelts',
                        title: 'Smelting', verb: 'Smelt', activeWord: 'smelting', skill: 'smelting'}),
  cooking: makeCrafter({station: 'cooking', recipes: () => [...CFG.cooking, ...CFG.fishCooking], slots: () => CFG.cookSlots, key: 'cooks',
                        title: 'Cooking', verb: 'Cook', activeWord: 'cooking', skill: 'cooking', fuel: () => S.inv.charcoal > 0 ? CFG.charcoalFuel : CFG.cookFuel}),   // (charcoal first)
  anvil:   makeCrafter({station: 'anvil', recipes: () => CFG.smithing, slots: () => CFG.anvilSlots, key: 'smiths',
                        title: 'Smithing', verb: 'Forge', activeWord: 'smithing', skill: 'smithing'}),
  sawmill: makeCrafter({station: 'sawmill', recipes: () => CFG.sawmill, slots: () => CFG.sawSlots, key: 'saws',
                        title: 'Sawing', verb: 'Saw', activeWord: 'sawing', skill: 'crafting', prof: 'sawmill'}),   // (Crafting xp, its own proficiency)
  crafting: makeCrafter({station: 'crafting', recipes: () => CFG.crafting, slots: () => CFG.craftSlots, key: 'crafts',
                        title: 'Crafting', verb: 'Craft', activeWord: 'crafting', skill: 'crafting'}),
  herbalist: makeCrafter({station: 'herbalist', recipes: () => CFG.potions, slots: () => CFG.brewSlots, key: 'brews',
                        title: 'Brewing', verb: 'Brew', activeWord: 'brewing', skill: 'herblore'}),
};

// ===== LEVELS =====
// Each activity (CFG.skills) has a level, worked out from the xp collected in it (S.xp). SKILLS.add()
// gives xp and notices when a level goes up.
export const SKILLS = {
  // xp needed to go from level to level + 1 in skill id (plus that skill's extraXp, if it has one).
  need(level, id){ const L = CFG.levels; return Math.round(L.firstXp * L.growth ** (level - 1)) + (CFG.skills[id]?.extraXp || 0); },

  // The level of skill id, plus the xp so far towards the next level and how much that level needs.
  // (remembered per skill until its xp changes: asked for many times a second)
  memo: {},
  info(id){
    const total = Math.floor((S.xp || {})[id] || 0), m = this.memo[id];
    if(m && m.total === total) return m.info;
    let level = 1, xp = total;
    while(level < CFG.levels.max && xp >= this.need(level, id)){ xp -= this.need(level, id); level++; }
    const max = level >= CFG.levels.max, info = {level, have: max ? 0 : xp, need: max ? 0 : this.need(level, id), max};
    this.memo[id] = {total, info};
    return info;
  },
  level(id){ return this.info(id).level; },

  // Give n xp in skill id.
  add(id, n){
    if(!(n > 0) || !CFG.skills[id]) return;
    n *= BONUS.mult('xp') * AWAY.mult();                    // (the Jade mask, Rested: more)
    if(!S.xp) S.xp = {};
    const before = this.level(id);
    S.xp[id] = (S.xp[id] || 0) + n;
    const after = this.level(id);
    for(let level = before + 1; level <= after; level++) levelUp(id, level);
  },

  // A small "Mining" label with "Lv 3" and an xp bar under it (for the play area and station screens).
  html(id){
    const k = this.info(id), share = k.max ? 100 : Math.floor(k.have / k.need * 100);
    return `<b>${esc(CFG.skills[id].name)}</b><span class="xprow">Lv ${k.level} <span class="xpbar"><i style="width:${share}%"></i></span></span>`;
  },
};

// The Total Levels window (the button under the gold counter): every activity's level in a little box, and
// all of them added up underneath.
export function showLevels(){
  const ids = Object.keys(CFG.skills), boxes = ids.map(id => { const k = SKILLS.info(id), share = k.max ? 100 : Math.floor(k.have / k.need * 100);
    return `<div class="lvbox"><b>${esc(CFG.skills[id].name)}</b><span>Lv ${k.level}</span><span class="xpbar"><i style="width:${share}%"></i></span></div>`; }).join('');
  SCREEN.panel('Total Levels', `<div class="furnace"><div class="lvgrid">${boxes}</div>
    <p class="lvtotal">Total Level: ${fmt(ids.reduce((n, id) => n + SKILLS.level(id), 0))}</p></div>`);
  SCREEN.current = 'levels';
}
$('levelsBtn').style.backgroundImage = `url(${SPRITES.equipButton})`;
$('levelsIcon').src = SPRITES.totalLevels;

// ===== LEVEL UP (see CFG.levelUp) =====
// The Level up button in the side menu (a blank button for now): the window for the play area you're in. Every
// level of its skill gives a level token; spend them on its stats. Spent tokens: S.levelUp = {area: {stat: n}}.
export const LEVELUP = {
  C: area => CFG.levelUp[area],
  spent(area){ return Object.values(S.levelUp?.[area] || {}).reduce((n, k) => n + k, 0); },
  tokens(area){ const A = this.C(area); return A ? Math.max(0, SKILLS.level(A.skill) - 1 + (S.tokenBonus?.[area] || 0) - this.spent(area)) : 0; },   // (tokenBonus: from goals)
  // What a stat's tokens add (HP: health points; the others: %).
  bonus(area, stat){ const st = this.C(area)?.stats.find(s => s.id === stat); return st ? (S.levelUp?.[area]?.[stat] || 0) * st.per : 0; },
  spend(v){
    const [area, stat] = v.split(':');
    if(!this.tokens(area) || !this.C(area)?.stats.some(s => s.id === stat)) return;
    const L = (S.levelUp ||= {})[area] ||= {};
    L[stat] = (L[stat] || 0) + 1;
    if(area === 'mine' && stat === 'hp' && BOSS.hpMiner != null) BOSS.hpMiner += this.C(area).stats.find(s => s.id === 'hp').per;   // (the new health counts straight away)
    EQUIP.memo.clear(); save(); this.fill(); this.update();
  },
  open(){ SCREEN.panel('Level up', ''); SCREEN.current = 'levelup'; this.area = AREATOOL.area(); this.fill(); },
  // Each stat: its name, what it is now (with what the tokens add), and a + button to spend a token on it.
  fill(){
    if(SCREEN.current !== 'levelup') return;
    const area = this.area, A = this.C(area), n = this.tokens(area);
    this.shown = this.key(area);
    const value = st => {
      const add = this.bonus(area, st.id);
      if(area === 'mine' && st.id === 'hp') return `${fmt(CFG.boss.minerHp + add)}${add ? ` <small>(+${fmt(add)})</small>` : ''}`;
      if(area === 'mine' && (st.id === 'atk' || st.id === 'def')) return `+${fmt(EQUIP.total('miner', st.id))}%${add ? ` <small>(+${fmt(add)}%)</small>` : ''}`;
      return `+${fmt(add)}${st.unit}`;
    };
    const rows = A.stats.map(st => `<span class="lvupname">${esc(st.name)}</span><span class="lvupval">${value(st)}</span>
      <button class="buy lvupplus" data-lvup="${area}:${st.id}" aria-label="Spend a token on ${esc(st.name)}"${n ? '' : ' disabled'}>+</button>`).join('');
    screenBody().innerHTML = `<div class="furnace lvup">
      <div class="skillline">${SKILLS.html(A.skill)}</div>
      <div class="lvuptop">${area === 'mine' ? '<div class="lvminer"></div>' : ''}<p class="lvuptokens">Level tokens: <b>${fmt(n)}</b></p></div>
      ${area === 'mine' && HEALTH.now('miner') < HEALTH.full('miner') ? `<p class="lvuphp">Health ${fmt(HEALTH.now('miner'))}/${fmt(HEALTH.full('miner'))}
        <button class="buy healbtn" data-heal="miner"${HEALTH.hasFood() ? '' : ' disabled'}><span>Heal</span><small>cooked food</small></button></p>` : ''}
      ${rows ? `<div class="lvupgrid">${rows}</div>` : `<p class="stub">${esc(A.who)} stats are coming later. Your tokens are kept.</p>`}
    </div>`;
  },
  // (called on every refresh) The window follows a new level; the button glows while there are tokens to spend.
  update(){
    const area = AREATOOL.area(), A = this.C(area);
    $('lvupBtn').classList.toggle('ready', !!(A?.stats.length && this.tokens(area)));
    if(SCREEN.current === 'levelup' && this.shown !== this.key(this.area)) this.fill();
  },
  key(area){ return area + ':' + this.tokens(area) + ':' + SKILLS.level(this.C(area).skill) + ':' + HEALTH.now('miner') + ':' + HEALTH.hasFood();
  },
};
// The miner's health in boss fights and enemy encounters: the base plus Level up HP.
export const minerHp = () => CFG.boss.minerHp + Math.round(EQUIP.total('miner', 'hp'));   // (the HP stat: Level up tokens, gear, trophies, the collection book)
$('lvupBtn').style.backgroundImage = `url(${SPRITES.equipButton})`;   // (blank for now)

// Everything reaching this level of this skill unlocks, each {name, desc} (desc: a short line about it; html:
// shown after the name in the rewards window). Ores, block tiers, gems, more Workers, upgrades, sockets,
// expedition places and slots, equipment tiers, and any shop item or station that needs this level.
const workerCapAt = level => minerOf('worker').capLevels?.find(([lv]) => lv === level)?.[1] || 0;
function levelRewards(id, level){
  const out = [], add = (name, desc = '', html = '') => out.push({name, desc, html});
  if(id === 'mining'){
    for(const ore of CFG.ores) if(ore.level === level && level > 1) add(ore.name, 'Starts dropping from blocks' + (ore.minDepth ? `, from depth ${fmt(ore.minDepth)} down` : ''));
    CFG.tierLevels.forEach((lv, i) => { if(lv === level) add(`Tier ${i + 1} blocks`, 'Tougher blocks that drop more'); });
    if(level === CFG.gemLevel) add('Gems', 'A rare extra drop from any block');
    const cap = workerCapAt(level);
    if(cap && level > 1) add(`Up to ${cap} workers`, 'More workers can be bought or rolled', WORKER());
    for(const m of CFG.miners) if(m.minLevel === level) add(m.name, 'Can be bought in Upgrades');
    if(CFG.sockets.level === level) add('Sockets', 'Put gems into weapons (the Anvil)');
  }
  for(const [area, A] of Object.entries(CFG.expeditions.areas)) if(A.skill === id){
    for(const pl of A.places) if(pl.level === level && (level > 1 || id !== 'mining')) add(`Expedition: ${pl.name}`, `${clock(pl.minutes * 60)} away · ${A.name}`);
    EXPED.slotLevels(area).forEach((lv, k) => { if(k && lv === level) add(`Expedition slot ${k + 1}`, `${A.name}: one more expedition at a time`); });
  }
  if(id === 'farming') CFG.farm.areas.forEach((a, k) => { if(a.level === level) add(`Farm area ${k + 1}`, `${CFG.farm.cols * CFG.farm.rows} more plots`); });
  if(id === 'combat' || id === 'workerCombat') for(const t of EQUIP.tiersAt(level)) add(t.name + ' equipment', id === 'combat' ? 'The miner can wear it' : 'Workers can wear it');
  for(const x of [...CFG.shop, ...CFG.stations]) if(x.req?.levels?.[id] === level){
    const more = [x.req.depth && `depth ${fmt(x.req.depth)}`, ...Object.entries(x.req.levels).filter(([k]) => k !== id).map(([k, n]) => `${CFG.skills[k]?.name} ${n}`), (x.req.shop || []).map(k => CFG.shop.find(y => y.id === k)?.name).join(', ')].filter(Boolean);
    add(x.label || x.name, (CFG.shop.includes(x) ? 'In the Shop' : x.tab === 'work' ? 'In the Workshop' : 'On the Surface') + (more.length ? ' · also needs ' + more.join(', ') : ''));
  }
  return out;
}
// Just the names (for the level-up note).
const levelUnlocks = (id, level) => levelRewards(id, level).map(r => r.name);

// Level-up notes take turns: when another one comes while one is showing, the one showing leaves early
// (after at least CFG.levelNote.least seconds, with a quick fade) and the next one plays. The last one stays the full time.
export const LEVEL_NOTES = {
  queue: [],           // notes waiting their turn
  current: null,       // the note on screen: {el, shownAt, timer, leaving}
  add(note){ this.queue.push(note); this.next(); },
  next(){
    if(!this.queue.length) return;
    if(!this.current){ this.show(this.queue.shift()); return; }
    if(this.current.leaving) return;                         // (already on its way out; the next one follows)
    const cur = this.current; cur.leaving = true;
    const wait = Math.max(0, CFG.levelNote.least * 1000 - (performance.now() - cur.shownAt));
    clearTimeout(cur.timer);
    setTimeout(() => {
      cur.el.classList.add('leaving');                       // the quick fade (see .levelup.leaving in the CSS)
      setTimeout(() => this.done(cur), CFG.levelNote.leave * 1000);
    }, wait);
  },
  show(el){
    const cur = {el, shownAt: performance.now(), leaving: false};
    this.current = cur;
    document.querySelector('.stage').appendChild(el);
    cur.timer = setTimeout(() => this.done(cur), (+el.dataset.dur || 4) * 1000);   // (matches the .levelup CSS: 4s, longer with several unlocks)
    if(this.queue.length) this.next();
  },
  done(cur){
    cur.el.remove();
    if(this.current === cur){ this.current = null; this.next(); }
  },
};

function levelUp(id, level){
  if(OFFLINE.quiet) return;                                  // while catching up, the Welcome back window lists it instead
  const unlocks = levelUnlocks(id, level), name = CFG.skills[id].name;
  // Not the activity of the play area you're looking at (or a window is open over it): a small window at the
  // bottom left instead, like the stations' "+1" ones: "Mining Lv. 12", and what it unlocks under it.
  const here = id === areaSkill() && $('screen').hidden && $('settingsScreen').hidden;
  if(!here) return MADE.note('Level up!', [`${name} Lv. ${level}`, ...unlocks.map(u => u + ' unlocked')]);
  // A short "Mining level 3!" note at the top of the play area, each letter in its own span, a little later than
  // the one before, so the wave runs along the text. What it unlocks shows underneath, one thing after another
  // (each for unlockEach seconds; the note stays up long enough for all of them).
  const note = document.createElement('div');
  note.className = 'levelup';
  let i = 0;
  const wave = text => [...text].map(ch => `<span style="--i:${i++}">${ch === ' ' ? '&nbsp;' : esc(ch)}</span>`).join('');
  note.innerHTML = `<div>${wave(`${name} level ${level}!`)}</div>`
    + unlocks.map((u, k) => {
        // Its name: a red copy with a white copy on top that fades in and out (a smooth pulse).
        i = 0; const red = wave(u); i = 0; const white = wave(u); i = u.length;
        return `<div class="unlocks${k ? ' later' : ''}"><b class="what"><span class="red">${red}</span><span class="white">${white}</span></b>${wave(' unlocked!')}</div>`;
      }).join('');
  const each = CFG.levelNote.unlockEach, lines = [...note.querySelectorAll('.unlocks')];
  if(lines.length > 1){
    const dur = Math.max(4, 1 + lines.length * each + 0.6);
    note.style.animationDuration = dur + 's'; note.dataset.dur = dur;
    lines.forEach((el, k) => setTimeout(() => { lines.forEach(x => x.classList.add('later')); el.classList.remove('later'); }, 1000 * (0.4 + k * each)));
  }
  LEVEL_NOTES.add(note);
}

// Which skill belongs to the play area on screen (null on the Base screen).
// Tapping the level at the top of the play area: a window listing every level of that skill that unlocks
// something (from levelUnlocks), with the ones you've reached bright and the rest dimmed.
function showLevelRewards(id){
  if(!id) return;
  const now = SKILLS.level(id), rows = [];
  for(let level = 1; level <= CFG.levels.max; level++){
    const got = levelRewards(id, level);
    if(id === 'mining' && level === 1) got.unshift({name: `Up to ${workerCapAt(1)} workers`, desc: 'Bought in Upgrades', html: WORKER()});
    if(got.length) rows.push(rewardRow(`Lv ${level}`, level > now, got));
  }
  SCREEN.panel(CFG.skills[id].name + ' rewards', `<div class="rewards"><p class="now">Your level: ${now}</p>
    ${rows.join('') || '<div class="stub">No rewards yet.</div>'}</div>`);
}
// One row of a rewards window: where (a level or depth) and what, one per line, each with its short description.
const rewardRow = (at, todo, items) => `<div class="reward${todo ? ' todo' : ''}"><b>${at}</b><div class="rlist">${items.map(r =>
  `<div class="ritem"><span class="rname">${esc(r.name)}${r.html ? ' ' + r.html : ''}</span>${r.desc ? `<small>${esc(r.desc)}</small>` : ''}</div>`).join('')}</div></div>`;
$('skillHud').addEventListener('pointerdown', e => e.stopPropagation());   // (not a tap on the mine)
$('skillHud').addEventListener('click', e => { e.stopPropagation(); showLevelRewards(areaSkill()); });

// The depth counter tapped: everything that depends on how deep you are (unlocks, deep-only ores and blocks,
// bosses), by depth; what you haven't reached yet is greyed out.
function showDepthRewards(){
  const now = S.depth, list = [], add = (depth, name, desc) => list.push({depth, name, desc});
  for(const x of [...CFG.shop, ...CFG.stations]) if(x.req?.depth){
    const more = [...Object.entries(x.req.levels || {}).map(([id, n]) => `${CFG.skills[id]?.name || id} ${n}`), ...(x.req.shop || []).map(k => CFG.shop.find(y => y.id === k)?.name),
                  x.req.bosses && `${x.req.bosses} boss beaten`].filter(Boolean);
    add(x.req.depth, x.label || x.name, (CFG.shop.includes(x) ? 'In the Shop' : 'On the Surface') + (x.cost ? `, ${fmt(x.cost)} gold` : '') + (more.length ? ' · also ' + more.join(', ') : ''));
  }
  for(const ore of CFG.ores) if(ore.minDepth) add(ore.minDepth, ore.name, `Only this deep or deeper · also Mining ${ore.level}`);
  if(CFG.tier4?.minDepth) add(CFG.tier4.minDepth, 'Obsidian blocks', `Dark, tough blocks (${CFG.tier4.hpMult}× the hits) that drop Obsidian`);
  const B = CFG.boss, L = CFG.realms;                        // bosses (the ones passed and the next 3), and the layer after each
  for(let d = B.startDepth, n = 1, shown = 0; shown < 3; d += B.every, n++){
    add(d, `Boss ${n}`, `${fmt(Math.round(B.hp * B.hpGrowth ** (n - 1)))} health, ${B.time + B.timeGrowth * (n - 1)}s to beat it · drops a treasure chest`);
    add(d, `Layer ${n + 1}: ${LAYER.name(n + 1)}`, `${LAYERRULE.rule(n + 1).text} · blocks take ${Math.round((L.hpGrowth ** n - 1) * 100)}% more hits`);
    if(d > now) shown++;
  }
  const byDepth = new Map();
  for(const x of list.sort((a, b) => a.depth - b.depth)) byDepth.set(x.depth, [...(byDepth.get(x.depth) || []), x]);
  const rows = [...byDepth].map(([depth, items]) => rewardRow(money(depth), depth > now, items));
  SCREEN.panel('Depth rewards', `<div class="rewards"><p class="now">Your depth: ${money(now)}</p>${rows.join('')}</div>`);
}
document.querySelector('.depth').addEventListener('pointerdown', e => e.stopPropagation());   // (not a tap on the mine)
document.querySelector('.depth').addEventListener('click', e => { e.stopPropagation(); showDepthRewards(); });

export function areaSkill(){
  if(BASE.open() || BENCH.open()) return null;
  if(FARM.open()) return 'farming';
  return FOREST.open() ? 'woodcutting' : POND.open() ? 'fishing' : 'mining';
}

// ===== OFFLINE PROGRESS =====
// When you come back (opening the game, or returning to its tab), work out what Workers, Drills and
// Auto mine would have dug while you were away (at most CFG.offline.maxHours), using the same hits
// as normal but without drawing anything, then show a "Welcome back" summary.
export const OFFLINE = {
  quiet: false,        // true while catching up: hits skip all drawing and pop-ups
  hiddenAt: 0,         // when the page was hidden
  before: null,        // items and levels as the save was loaded (smelting, cooking and smithing that finished
                       // while the game was closed are added before catching up starts, so they count from here)

  // Remember the items and levels right now (at start-up, before anything moves on).
  remember(){
    this.before = {inv: {...S.inv}, levels: Object.fromEntries(Object.keys(CFG.skills).map(id => [id, SKILLS.level(id)]))};
  },

  catchUp(seconds){
    const O = CFG.offline, start = this.before;
    this.before = null;
    if(seconds > 0) HEALTH.catchUp(seconds);                 // (health came back meanwhile: see HEALTH)
    if(!(seconds >= O.minSeconds)) return;
    const maxHours = AWAY.maxHours(), awayFor = seconds, capped = seconds > maxHours * 3600;
    seconds = Math.min(seconds, maxHours * 3600);           // only this much counts (more with the Long nights perk)
    AWAY.reward(awayFor, seconds);                          // (Rested, night haul crates, treasure maps, a rumor)

    const worker = minerOf('worker'), drill = minerOf('drill');
    const auto = minerOf('auto');
    const perSecond = {                                      // how many of each happen per second
      worker: (owned('worker') - CREW.away('mine')) / worker.hitEvery * BONUS.mult('workers'),   // (on foot: not away or riding a Drill)
      drill: DRILLS.riding(true).length / hitInterval(drill),   // (only Drills with a rider work)
      auto: owned(auto.id) ? 1 / AUTO.interval(owned(auto.id)) : 0,
    };
    const invBefore = start?.inv || {...S.inv};
    const levelsBefore = start?.levels || Object.fromEntries(Object.keys(CFG.skills).map(id => [id, SKILLS.level(id)]));
    const crafted = Object.keys(S.inv).some(id => (S.inv[id] || 0) > (invBefore[id] || 0));   // something finished in a station
    const forestWork = woodcuttingUnlocked() && FOREST.ready && owned('woodWorker') > CREW.away('forest');   // (forest Workers there to chop)
    if(!perSecond.worker && !perSecond.drill && !perSecond.auto && !forestWork && !crafted) return;   // nothing happened by itself

    const depthBefore = S.depth, goldBefore = S.gold, due = {worker: 0, drill: 0, auto: 0};
    this.quiet = true;
    try{
      for(let t = 0; t < seconds; t++){                      // one second at a time, so the three take turns
        BOMBS.dropFloating();
        for(const k in due) due[k] += perSecond[k];
        for(; due.worker >= 1; due.worker--){                // a Worker hits a random block
          const standing = standingBlocks();
          hit(standing[randomInt(standing.length)]);
        }
        for(; due.drill >= 1; due.drill--){                  // a Drill fires: every column, rippling out
          const origin = randomInt(CFG.cols);
          const order = [...Array(CFG.cols).keys()].sort((a, b) => Math.abs(a - origin) - Math.abs(b - origin));
          const ridden = DRILLS.riders().map((r, k) => r == null ? -1 : k).filter(k => k >= 0), k = ridden[randomInt(ridden.length)];   // (one of the ridden Drills, with its own bit)
          const bit = DRILLS.bitOf(k);
          for(const c of order) DRILLS.fireColumn(drill, c, bit);
          if(bit) DRILLS.wearBit(k);
        }
        for(; due.auto >= 1; due.auto--){                    // Auto mine: the miner's block, or a random one
          if(!S.line) S.line = freshLine(S.depth);
          const standing = standingBlocks();
          S.col = S.line[S.col] > 0 ? S.col : standing[randomInt(standing.length)];
          const power = BOSS.active() ? tapDamage() * EQUIP.attack('miner') : blockDamage();
          if(BOSS.active()) EQUIP.xp('miner', power);
          hit(S.col, power);
        }
      }
      POND.offline(seconds);                                 // (pond boats: their catches)
      // The forest: playing out hours of walking and chopping step by step is slow on a phone, so play out
      // up to forestSample seconds, count the logs that gave, and add the same rate for the remaining time.
      // The rest is limited the same way as when you're there: food (forest Workers eat as they chop; with
      // too little for the whole time, the rest is done tired), axes wearing out, and the yard's caps.
      if(forestWork){
        const played = Math.min(seconds, O.forestSample), before = {...S.inv}, xpBefore = S.xp.woodcutting || 0, n = owned('woodWorker');
        STAMINA.drained = 0;
        for(let k = 0; k < played * 4; k++) FOREST.step(0.25);
        const scale = seconds / played - 1;
        // Logs: the same rate for the rest of the time, as far as the yard has room (each kind its cap).
        let could = 0, took = 0;
        for(const l of YARD.logs()){ const got = (S.inv[l.id] || 0) - (before[l.id] || 0); if(got > 0){ could += got * scale; took += YARD.add(l.id, Math.floor(got * scale)); } }
        const busy = could ? took / could : 0;                // how much of the rest of the time they actually had trees to chop
        // Food: the condition all that chopping takes, from what they have left and then food (the cheapest first).
        // Too little: the rest of it they're tired (slower), which shows as fewer logs, already capped above.
        const need = STAMINA.drained * scale * busy, crew = [...Array(n).keys()].map(i => EXPED.rec(i, 'forest'));
        let left = crew.reduce((t, r) => t + (r.stamina ?? CFG.forestLife.stamina.max), 0) - need;
        while(left < 0){ const f = STAMINA.foods()[0]; if(!f) break; S.inv[f.id]--; left += STAMINA.gives(f); }
        for(const r of crew) r.stamina = Math.max(0, Math.min(CFG.forestLife.stamina.max, left / Math.max(1, n)));
        SKILLS.add('woodcutting', Math.floor(((S.xp.woodcutting || 0) - xpBefore) * scale * busy));   // the xp too
        const rocks = (S.inv[CFG.forest.rockGives] || 0) - (before[CFG.forest.rockGives] || 0);
        if(rocks > 0) gain(CFG.forest.rockGives, Math.floor(rocks * scale * busy));
        // Axes: they wear with the condition that took (shared out).
        for(let i = 0; i < n; i++) STAMINA.wear(i, Math.min(need / Math.max(1, n), 5000 * CFG.forestLife.stamina.wearEvery));
      }
    } finally { this.quiet = false; }

    // Redraw everything once, save, and show what happened.
    resetShaft(); renderInventory(); render(); save();
    for(const crafter of Object.values(CRAFTERS)) crafter.update(Date.now());   // smelts and cooking that finished while away
    const levelsUp = Object.keys(CFG.skills).filter(id => SKILLS.level(id) > levelsBefore[id]);
    const gained = ITEMS().map(o => [o, (S.inv[o.id] || 0) - (invBefore[o.id] || 0)]).filter(([, n]) => n > 0);
    const hours = Math.floor(awayFor / 3600), minutes = Math.floor(awayFor % 3600 / 60);
    const away = (hours ? hours + 'h ' : '') + minutes + 'm';
    SCREEN.show('Welcome back', `
      <div class="away">
        <p>You were away for ${away}${capped ? ` (counted up to ${maxHours}h)` : ''}.</p>
        ${BOSS.active() ? '<p class="awayline bossalert"><span class="both"><span class="red">BOSS FIGHT!</span><span class="white">BOSS FIGHT!</span></span></p>' : ''}
        <p class="awayline"><span class="awayname">Depth:</span> <b class="slotnum" data-from="${depthBefore}" data-to="${S.depth}">${depthBefore}</b></p>
        ${levelsUp.map(id => `<p class="awayline"><span class="awayname">${esc(CFG.skills[id].name)} level:</span>
          <b class="slotnum" data-from="${levelsBefore[id]}" data-to="${SKILLS.level(id)}" data-wait="${LEVEL_SLOT_WAIT}">${levelsBefore[id]}</b></p>`).join('')}
        ${S.gold > goldBefore ? `<p class="awayore awayline"><img class="coin" alt="" src="${SPRITES.coin}"> <span class="awayname">Gold</span>
          <b class="count" data-to="${Math.floor(S.gold - goldBefore)}" data-pre="+">+0</b></p>` : ''}
        ${gained.map(([o, n]) => `<p class="awayore awayline"><img alt="" src="${dropPic(o)[0]}" style="width:calc(${dropPic(o)[1]}*var(--sp));height:calc(${dropPic(o)[2]}*var(--sp))"> <span class="awayname">${esc(o.id === 'gold' ? o.name : o.name.replace(/ ore$/i, ''))}</span>
          <b class="count" data-to="${n}" data-pre="+">+0</b></p>`).join('')
          || '<p class="awayline">No ores this time.</p>'}
      </div>`);
    for(const slot of $('screenBody').querySelectorAll('.slotnum')) slotStill(slot, slot.dataset.from);   // (the old depth and levels, in reels)
    welcomeShow();
    INBOX.away(away, depthBefore, Math.floor(S.gold - goldBefore), gained);   // (and kept in the Inbox)
  },
};

// ===== REFRESHING THE MENU =====
// render() updates the numbers and buttons in the menu. It runs 10 times a second and after
// every purchase, and is cheap because it only changes text.
