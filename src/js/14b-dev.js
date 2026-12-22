import {CFG} from './00-settings.js';
import {DEVMODE} from './00c-dev-mode.js';
import {$, ROSTER, S, esc, fmt, freshState, gain, money, save} from './01-basics.js';
import {AREAS} from './01c-areas.js';
import {WORLD} from './01d-world.js';
import {resetShaft, tierCache} from './02-mine.js';
import {BOSS} from './03-boss.js';
import {drawCounters} from './04-movement.js';
import {LAYER, WORKERS} from './05-mine-helpers.js';
import {renderInventory} from './06-upgrades-inventory-shop.js';
import {SCREEN} from './07-windows.js';
import {FOREST} from './08-forest.js';
import {REGION} from './08b-forest-life.js';
import {POND} from './08c-pond.js';
import {FWORLD} from './08d-forest-world.js';
import {BASE, PLACES} from './09-pond-tools-equipment.js';
import {HERD} from './09b6-farm-animals.js';
import {itemOf} from './10-items-pictures.js';
import {CREW} from './12a-crew.js';
import {WTRAITS} from './12a2-traits.js';
import {HEALTH, LAYERRULE} from './12d-health-layers-goals-collection.js';
import {RANCH} from './12e-finds-places.js';
import {ASC} from './12j-away-daily-ascension.js';
import {DUNGEON} from './12m-dungeon.js';
import {DGBOSS} from './12m1-dungeon-bosses.js';
import {HUNT} from './12p-hunt.js';
import {RAID} from './12q-raid.js';
import {QUARRY} from './12s-quarry.js';
import {SHORE} from './12s2-shore.js';
import {OFFLINE, SKILLS, minerHp} from './13-skills-offline.js';
import {render} from './14-ui-loop.js';
// ===== DEV TOOLS (Settings → Developer, behind a password) =====
// For trying out any part of the game at any time without playing up to it: unlock things, jump to an area, a
// forest region, a quarry ledge, a Dungeon floor or boss, give items and gold, add Workers and change their traits,
// set the time, weather and season, skip time, change how fast the game runs, change any number in CFG, and switch
// features on and off.
//
// Safety: every tool except the Mode tab only works in dev mode, which plays on its own save slot (see DEVMODE in
// 00c-dev-mode.js), so your real save is never touched. Turning dev mode off goes back to your real save as you left it.

// SHA-256 (hex) of a text, in plain JavaScript (crypto.subtle is missing where the page isn't on https, like a file
// opened straight from the phone).
function sha256(text){
  const primes = []; for(let n = 2; primes.length < 64; n++) if(primes.every(p => n % p)) primes.push(n);
  const frac = x => ((x - Math.floor(x)) * 0x100000000) >>> 0;
  const K = primes.map(p => frac(Math.cbrt(p))), H = primes.slice(0, 8).map(p => frac(Math.sqrt(p)));
  const bytes = [...new TextEncoder().encode(text)], bits = bytes.length * 8;
  bytes.push(0x80); while(bytes.length % 64 !== 56) bytes.push(0);
  for(let i = 7; i >= 0; i--) bytes.push(i > 3 ? 0 : (bits >>> (i * 8)) & 255);
  const rot = (x, n) => (x >>> n) | (x << (32 - n)), w = new Array(64);
  for(let o = 0; o < bytes.length; o += 64){
    for(let i = 0; i < 16; i++) w[i] = (bytes[o + i * 4] << 24) | (bytes[o + i * 4 + 1] << 16) | (bytes[o + i * 4 + 2] << 8) | bytes[o + i * 4 + 3];
    for(let i = 16; i < 64; i++){
      const s0 = rot(w[i - 15], 7) ^ rot(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = rot(w[i - 2], 17) ^ rot(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for(let i = 0; i < 64; i++){
      const t1 = (h + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    [a, b, c, d, e, f, g, h].forEach((v, i) => { H[i] = (H[i] + v) >>> 0; });
  }
  return H.map(v => v.toString(16).padStart(8, '0')).join('');
}

const DEV = {
  tab: 'mode',
  items: 'ores',      // the item group shown in the Items tab
  cfg: '',            // where the settings browser is (a path in CFG, e.g. 'dungeon.timer')
  note: '',           // a line under the tabs: what the last tool did
  TABS: [['mode', 'Mode'], ['unlock', 'Unlock'], ['go', 'Go to'], ['items', 'Items'], ['crew', 'Crew'], ['world', 'World'], ['tweaks', 'Tweaks'], ['toggles', 'Toggles']],
  ITEM_GROUPS: ['ores', 'gems', 'bars', 'wood', 'lumber', 'stone', 'fishItems', 'cooking', 'crops', 'primeCrops', 'seeds', 'farmGoods', 'animalItems',
    'meatItems', 'slimeItems', 'forage', 'fuels', 'specials', 'boosts', 'smithing', 'crafting', 'treasures', 'eliteLoot', 'oddItems'],
  // Feature switches (dev mode only; remembered in DEVMODE.st.toggles).
  TOGGLES: [
    ['god', 'Nobody gets hurt', 'The miner and every Worker stay at full health (mine, bosses, hunting, quarry, Dungeon).'],
    ['noMineBoss', 'No mine bosses', 'Boss lines in the mine are dug like any other line.'],
    ['noTimer', 'No Dungeon fight timer', 'Fights in the Dungeon never run out of time.'],
    ['stopClock', 'Stop the clock', 'The time of day stands still.'],
    ['keepWeather', 'Keep the weather', 'The weather stays as it is (set it in World).'],
    ['noLayerRules', 'No layer rules', 'The mine\'s layer rules (lava, slimes everywhere...) are off.'],
    ['fps', 'Show frames per second', 'A small counter next to the DEV badge.'],
  ],
  // Numbers worth changing, at the top of the Tweaks tab (the settings browser below has all of them).
  KEY_NUMBERS: [
    ['levels.firstXp', 'Xp for level 2'], ['levels.growth', 'Xp growth per level'], ['offline.maxHours', 'Away: hours counted'],
    ['boss.hp', 'Mine boss health'], ['boss.time', 'Mine boss time (s)'], ['health.regenEvery', 'Health back every (s)'],
    ['health.injuredSeconds', 'Injured for (s)'], ['dungeon.timer.normal', 'Dungeon fight time (s)'], ['dungeon.timer.boss', 'Dungeon boss time (s)'],
    ['dungeon.party', 'Dungeon party size'], ['quarry.perLevel', 'Quarry strike per level'], ['quarry.barPer', 'Quarry boss bar per rock'],
    ['raid.horn.need', 'Raid horn needs'], ['workerTicket.cost', 'Worker ticket cost'], ['invCap', 'Most of one item'],
  ],

  ok: () => DEVMODE.on,
  btn: (label, act, v = '', cls = '') => `<button class="ghost devb${cls ? ' ' + cls : ''}" data-dev="${act}" data-v="${esc(v)}">${label}</button>`,
  num: (id, value, w = '') => `<input class="devin${w}" type="number" id="dev-${id}" value="${esc(value)}">`,
  val: id => $('dev-' + id)?.value,
  row: (label, inner, small = '') => `<div class="devrow"><span class="devname"><b>${label}</b>${small ? `<small>${small}</small>` : ''}</span><span class="devctl">${inner}</span></div>`,

  // ----- The Developer box in Settings -----
  settingsBox(){
    let box = $('devBox');
    if(!box){
      box = document.createElement('div'); box.className = 'box'; box.id = 'devBox';
      $('wipe').closest('.box').before(box);
      box.addEventListener('click', e => {
        if(e.target.closest('#devGo')) this.unlock();
        if(e.target.closest('#devOpen')) this.open();
      });
      box.addEventListener('keydown', e => { if(e.key === 'Enter' && e.target.id === 'devPass') this.unlock(); });
    }
    box.innerHTML = DEVMODE.st.unlocked
      ? `<h2>Developer</h2><p>${DEVMODE.on ? '<b class="devwarn">Dev mode is on:</b> you\'re playing on the dev save. Your real save is safe.' : 'Dev tools are unlocked. Dev mode is off: you\'re playing your real save.'}</p>
         <div class="btns"><button class="ghost" id="devOpen">Open Dev tools</button></div>`
      : `<h2>Developer</h2><p>Dev tools need a password.</p>
         <div class="btns"><input class="devin devpass" type="password" id="devPass" autocomplete="off" placeholder="Password"><button class="ghost" id="devGo">Unlock</button></div><div class="note" id="devPassNote"></div>`;
  },
  unlock(){
    const input = $('devPass'); if(!input) return;
    if(sha256(DEVMODE.salt + input.value) !== DEVMODE.hash){ input.value = ''; $('devPassNote').textContent = 'Wrong password.'; return; }
    DEVMODE.set('unlocked', true);
    this.settingsBox(); this.open();
  },

  // ----- The Dev tools window -----
  open(){
    if(!DEVMODE.st.unlocked) return;
    SCREEN.present('Dev tools', '<div id="devWin"></div>', {current: 'dev'});
    this.fill();
  },
  fill(){
    const win = $('devWin'); if(!win) return;
    const body = $('screenBody'), top = body?.scrollTop || 0;
    const tabs = `<div class="devtabs">${this.TABS.map(([id, name]) => `<button class="ghost devb${id === this.tab ? ' on' : ''}" data-dev="tab" data-v="${id}">${name}</button>`).join('')}</div>`;
    const status = DEVMODE.on ? '<p class="devstatus devwarn">DEV MODE: dev save slot</p>' : '<p class="devstatus">Dev mode off: real save</p>';
    let inner;
    try{ inner = this.tab !== 'mode' && !this.ok() ? `<div class="stub">Turn dev mode on first (Mode tab). The tools only work on the dev save, so your real save is never changed.</div>` : this['tab_' + this.tab](); }
    catch(err){ inner = `<div class="stub">This tab hit a problem: ${esc(err.message)}</div>`; }
    win.innerHTML = status + tabs + (this.note ? `<p class="devnote">${esc(this.note)}</p>` : '') + inner;
    if(body) body.scrollTop = top;
  },
  done(note){
    this.note = note || '';
    if(this.ok()) save();
    renderInventory(); render(); this.fill();
  },

  // ----- Mode: dev mode on and off -----
  tab_mode(){
    const has = (() => { try{ return !!localStorage.getItem(DEVMODE.slot); }catch(_){ return false; } })();
    const parts = DEVMODE.on ? [
      `<p>You're playing on the <b>dev save</b>. Nothing here changes your real save.</p>`,
      `<div class="btns">${this.btn('Turn dev mode off', 'modeOff')}</div><p class="devsmall">Goes back to your real save, as you left it. The dev save stays for next time.</p>`,
      `<div class="btns">${this.btn('Copy my real save in again', 'modeOn', 'copy')}${this.btn('Start a new dev game', 'modeOn', 'fresh')}</div><p class="devsmall">Replaces the dev save.</p>`,
    ] : [
      `<p>Dev mode plays on its own save slot. Your real save is kept as it is, and comes back when you turn dev mode off.</p>`,
      `<div class="btns">${this.btn('Dev mode with a copy of my save', 'modeOn', 'copy')}${this.btn('Dev mode with a new game', 'modeOn', 'fresh')}${has ? this.btn('Dev mode with the dev save', 'modeOn', 'keep') : ''}</div>`,
    ];
    return `<div class="box">${parts.join('')}</div>
      <div class="box"><h2>Lock</h2><p class="devsmall">Hides the Dev tools again (the password is needed next time).</p><div class="btns">${this.btn('Lock the Dev tools', 'lock')}</div></div>`;
  },
  // Switch the save slot: the page reloads on the other save.
  mode(on, how){
    try{
      if(on){
        if(DEVMODE.on && how === 'copy'){ save(); localStorage.setItem(DEVMODE.slot, localStorage.getItem(DEVMODE.realKey) || JSON.stringify(freshState())); }
        else if(!DEVMODE.on){ save(); if(how === 'copy') localStorage.setItem(DEVMODE.slot, localStorage.getItem(DEVMODE.realKey) || JSON.stringify(freshState())); }
        if(how === 'fresh') localStorage.setItem(DEVMODE.slot, JSON.stringify(freshState()));
      } else save();
    }catch(_){ this.note = 'Could not switch: the browser\'s storage is not available.'; return this.fill(); }
    DEVMODE.set('on', on);
    this.reload();
  },
  // (reloading: nothing may save the old game over the other slot on the way out)
  reload(){ DEVMODE.leaving = true; location.reload(); },

  // ----- Unlock -----
  tab_unlock(){
    const shop = CFG.shop.map(s => [s.id, s.name]), places = CFG.stations.filter(s => s.cost).map(s => [s.id, s.name]);
    const onOff = (id, name, on, act = 'own') => this.row(esc(name), this.btn(on ? 'On' : 'Off', act, id, on ? 'on' : ''));
    const skills = Object.entries(CFG.skills).map(([id, k]) => this.row(esc(k.name), `${this.num('sk-' + id, SKILLS.level(id), ' devs')}${this.btn('Set', 'skill', id)}`, 'Lv ' + SKILLS.level(id))).join('');
    const animals = CFG.ranch.animals.map(A => this.row(esc(A.name), `${this.num('an-' + A.id, RANCH.pen(A.id).list.length, ' devs')}${this.btn('Set', 'animals', A.id)}`, `at most ${A.max}`)).join('');
    const shore = SHORE.IDS.map(id => this.row(id[0].toUpperCase() + id.slice(1), [0, 1, 2, 3].map(n => this.btn(n, 'shore', id + ':' + n, SHORE.lvl(id) === n ? 'on' : '')).join(''))).join('');
    return `<div class="box"><h2>Everything</h2><p class="devsmall">Every shop item and play area, the Farm's pens, the boat, every skill at 99, every forest region, quarry ledge and hunting ground, Dungeon floor 200 as best.</p>
        <div class="btns">${this.btn('Unlock everything', 'all')}</div></div>
      <div class="box"><h2>Shop</h2>${shop.map(([id, n]) => onOff(id, n, !!S.shop[id])).join('')}</div>
      <div class="box"><h2>Play areas</h2><p class="devsmall">Off hides an area again.</p>${places.map(([id, n]) => onOff(id, n, !!S.shop[id])).join('')}
        ${onOff('ranch', 'Farm pens', !!S.shop.ranch)}${onOff('fishBoat', 'Your boat (lake)', !!S.fishBoat, 'boat')}</div>
      <div class="box"><h2>Mine</h2>${this.row('Depth', `${this.num('depth', S.depth)}${this.btn('Go', 'depth')}`, `${fmt(S.bossesBeaten || 0)} bosses beaten · ${esc(LAYER.name ? LAYER.name(S.layer || 1) : 'layer ' + (S.layer || 1))}`)}
        <div class="btns">${this.btn('Next boss', 'depth', 'boss')}${[100, 500, 1000, 1500].map(d => this.btn(d + ' m', 'depth', d)).join('')}</div></div>
      <div class="box"><h2>Skills</h2><div class="btns">${[1, 10, 25, 50, 99].map(n => this.btn('All ' + n, 'skills', n)).join('')}</div>${skills}</div>
      <div class="box"><h2>Farm pens</h2>${animals}</div>
      <div class="box"><h2>Lake shore</h2>${shore}</div>
      <div class="box"><h2>Base</h2>${this.row('Parts built', `${this.num('base', BASE.st().part, ' devs')}${this.btn('Set', 'base')}`, `of ${CFG.base.parts.length}`)}</div>
      <div class="box"><h2>Ascension</h2>${this.row('Points', `${this.num('asc', 10, ' devs')}${this.btn('Give', 'asc')}`, `have ${fmt(ASC.data().points || 0)} · ascended ${ASC.data().count || 0}×`)}</div>`;
  },
  // Skill id to level n (straight to it, no level-up notes).
  setLevel(id, n){
    n = Math.max(1, Math.min(CFG.levels.max, Math.floor(n) || 1));
    let xp = 0; for(let l = 1; l < n; l++) xp += SKILLS.need(l, id);
    (S.xp ||= {})[id] = xp;
  },
  atLeast(id, n){ if(SKILLS.level(id) < n) this.setLevel(id, n); },
  // The mine at depth d, with every boss above it beaten (and those below not).
  goDepth(d){
    const B = CFG.boss; d = Math.max(0, Math.floor(d) || 0);
    const n = d > B.startDepth ? Math.floor((d - 1 - B.startDepth) / B.every) + 1 : 0;
    Object.assign(S, {depth: d, line: null, below: null, deeper: {}, boss: null, bossesBeaten: n, bossBeaten: n ? B.startDepth + (n - 1) * B.every : 0, layer: 1 + n});
    S.layerTop = n ? S.bossBeaten + 1 : 0; delete S.layerPending;
    if(d > (S.fishDeepest || 0)) S.fishDeepest = d;
    tierCache.clear(); BOSS.hpMiner = null; resetShaft();
  },
  unlockAll(){
    for(const s of CFG.shop) S.shop[s.id] = true;
    for(const s of CFG.stations) if(s.cost) S.shop[s.id] = true;
    S.shop.ranch = true; S.fishBoat = S.fishBoat || true;
    for(const id of Object.keys(CFG.skills)) this.atLeast(id, 99);
    const need = Math.max(...[...CFG.shop, ...CFG.stations].map(s => s.req?.depth || 0), CFG.ranch.unlock.req?.depth || 0);
    if(S.depth < need || (S.bossesBeaten || 0) < 3) this.goDepth(Math.max(S.depth, need, CFG.boss.startDepth * 3 + 1));
    const FW = FWORLD.data(); for(const r of CFG.forestLife.regions) if(FWORLD.bossOf(r.id)) FW.bosses[r.id] = FW.bosses[r.id] || 1;
    const Q = QUARRY.data(); for(const L of QUARRY.ledges()) if(!Q.beaten.includes(L.id)) Q.beaten.push(L.id);
    const D = DUNGEON.data(); D.best = Math.max(D.best || 0, 200);
    S.fishDeepest = Math.max(S.fishDeepest || 0, 1000);
  },

  // ----- Go to -----
  tab_go(){
    const areas = AREAS.list.filter(a => a.station && a.show).map(a => { const st = CFG.stations.find(s => s.id === a.station); return this.btn(esc(st?.label || st?.name || a.id), 'area', a.station); }).join('');
    const L = CFG.forestLife.regions, cur = REGION.current().id;
    const regions = L.map(r => { const b = FWORLD.bossOf(r.id);
      return this.row(esc(r.name), this.btn('Go', 'region', r.id, r.id === cur ? 'on' : '') + (b ? this.btn('Boss', 'regionBoss', r.id) : ''), `Woodcutting ${r.level}${b ? ' · ' + esc(b.name) : ''}`); }).join('');
    const ledges = QUARRY.ledges().map(Lg => this.row(esc(Lg.name), this.btn('Go', 'ledge', Lg.id, Lg.id === QUARRY.ledge().id ? 'on' : '') + this.btn('Boss', 'ledgeBoss', Lg.id), `Quarrying ${Lg.level}`)).join('');
    const grounds = CFG.hunt.grounds.map(g => this.row(esc(g.name), this.btn('Go', 'ground', g.id, g.id === HUNT.ground().id ? 'on' : ''), `Combat ${g.level}`)).join('');
    const waters = POND.waters().map(w => this.row(esc(w.name || w.id), this.btn('Go', 'water', w.id, w.id === POND.waterId() ? 'on' : ''))).join('');
    // Every Dungeon boss: the first floor it guards.
    const every = CFG.dungeon.boss.every, seen = new Set(), bosses = [];
    for(let f = every; f <= every * 60 && seen.size < CFG.dungeon.bosses.length; f += every){ const b = DGBOSS.of(f); if(!seen.has(b.id)){ seen.add(b.id); bosses.push([f, b]); } }
    const R = RAID.data();
    return `<div class="box"><h2>Play areas</h2><p class="devsmall">Buys the area if needed and opens it.</p><div class="btns">${areas}</div></div>
      <div class="box"><h2>Dungeon</h2>${this.row('Start a run on floor', `${this.num('floor', Math.max(1, DUNGEON.data().best || 1))}${this.btn('Start', 'floor')}`, `boss every ${every} floors · best ${DUNGEON.data().best || 0}`)}
        ${bosses.map(([f, b]) => this.row(esc(b.name), this.btn('Fight', 'floor', f), 'floor ' + f)).join('')}
        <p class="devsmall">A run going is dropped first. Floor themes past the milestones you've reached repeat the ones you have.</p></div>
      <div class="box"><h2>Forest regions</h2>${regions}</div>
      <div class="box"><h2>Quarry ledges</h2>${ledges}</div>
      <div class="box"><h2>Hunting grounds</h2>${grounds}</div>
      <div class="box"><h2>Fishing waters</h2>${waters}</div>
      <div class="box"><h2>Raid</h2>${this.row('Horn', this.btn('Fill', 'horn') + this.btn('Summon', 'raidGo'), `${fmt(R.horn)}/${fmt(CFG.raid.horn.need)} · tier ${R.tier}`)}
        ${this.row('Tier', `${this.num('tier', R.tier, ' devs')}${this.btn('Set', 'tier')}`)}</div>`;
  },
  openArea(station){
    const st = CFG.stations.find(s => s.id === station); if(!st) return;
    if(st.cost) S.shop[st.id] = true;
    for(const id of st.req?.shop || []) S.shop[id] = true;
    if(station === 'woodcutting') S.shop.surface = true;
    for(const [id, n] of Object.entries(st.req?.levels || {})) this.atLeast(id, n);
    if(S.depth < (st.req?.depth || 0)) this.goDepth(st.req.depth);
    save(); render();
    SCREEN.close(); FOREST.hide(); POND.hide(); for(const p of PLACES) p.hide();   // (back to the mine first, like Escape)
    SCREEN.open(station);
  },

  // ----- Items -----
  tab_items(){
    const group = CFG[this.items] || [];
    const list = group.map(it => this.row(`<img class="devicon" alt="" src="${it.icon || ''}"> ${esc(it.name || it.id)}`, [1, 10, 100, 1000].map(n => this.btn('+' + fmt(n), 'give', it.id + ':' + n)).join(''), 'have ' + fmt(S.inv[it.id] || 0))).join('');
    return `<div class="box"><h2>Gold</h2>${this.row('Gold', `${this.num('gold', 1000000)}${this.btn('Give', 'gold')}`, money(S.gold))}
        <div class="btns">${[1e4, 1e6, 1e9, 1e12].map(n => this.btn('+' + fmt(n), 'gold', n)).join('')}${this.btn('Set to 0', 'gold', 'zero')}</div></div>
      <div class="box"><h2>Items</h2><div class="btns">${this.ITEM_GROUPS.filter(g => CFG[g]?.length).map(g => this.btn(g, 'group', g, g === this.items ? 'on' : '')).join('')}</div>
        <div class="btns">${this.btn('+100 of each', 'giveAll', 100)}${this.btn('+1000 of each', 'giveAll', 1000)}${this.btn('None of these', 'giveAll', 0)}</div>${list}</div>`;
  },

  // ----- Crew -----
  tab_crew(){
    const T = CFG.workerTraits, R = CFG.workerTicket.rarities;
    const opt = (list, cur) => list.map(t => `<option value="${t.id}"${t.id === cur ? ' selected' : ''}>${esc(t.name)}${t.rare ? ' (rare)' : ''}</option>`).join('');
    const workers = ROSTER.all().map(w => {
      const earned = w.traits?.earned || [];
      return `<div class="devrow devworker"><span class="devname"><b>${esc(w.name)}</b><small>${esc(w.job)} · ${esc(w.perks?.rarity || 'plain')} · up ${w.up || 0}</small></span>
        <span class="devctl"><select class="devsel" data-devsel="born" data-v="${w.id}">${opt([...T.born, ...T.rare], w.traits?.born)}</select>
        ${earned.map(id => this.btn(esc(WTRAITS.get(id)?.name || id) + ' ×', 'unearn', w.id + ':' + id)).join('')}
        ${earned.length < 2 ? `<select class="devsel" data-devsel="earn" data-v="${w.id}"><option value="">+ earned trait</option>${opt(T.earned.filter(t => !earned.includes(t.id)))}</select>` : ''}
        ${this.btn('Max up', 'maxUp', w.id)}</span></div>`; }).join('');
    return `<div class="box"><h2>New Worker</h2>
        ${this.row('Where', `<select class="devsel" id="dev-wArea"><option value="mine">Mine</option><option value="forest">Forest</option><option value="bench">Bench</option></select>`)}
        ${this.row('Rarity', `<select class="devsel" id="dev-wRarity"><option value="">Plain</option>${R.map(r => `<option value="${r.id}">${esc(r.id)}</option>`).join('')}</select>`)}
        ${this.row('Born trait', `<select class="devsel" id="dev-wTrait"><option value="">Random</option>${opt([...T.born, ...T.rare])}</select>`)}
        <div class="btns">${this.btn('Add', 'worker', 1)}${this.btn('Add 5', 'worker', 5)}</div></div>
      <div class="box"><h2>Everyone</h2><div class="btns">${this.btn('Heal everyone', 'heal')}${this.btn('Max up everyone', 'maxUp', 'all')}</div></div>
      <div class="box"><h2>Workers (${ROSTER.all().length})</h2>${workers || '<div class="stub">No Workers yet.</div>'}</div>`;
  },
  addWorker(){
    const area = this.val('wArea') || 'mine', rarity = this.val('wRarity'), trait = this.val('wTrait');
    let perks = null;
    if(rarity){
      const T = CFG.workerTicket, Rr = T.rarities.find(r => r.id === rarity), mods = {};
      for(const st of Object.keys(T.stats).sort(() => Math.random() - 0.5).slice(0, Rr.mods)){ const [a, b] = T.stats[st]; mods[st] = Math.max(1, Math.round((a + Math.random() * (b - a)) * Rr.power)); }
      perks = {rarity, mods};
    }
    const rec = {perks}; if(trait) rec.traits = {born: trait};
    return CREW.add(area, {rec});
  },
  heal(){
    HEALTH.data().miner = null; if(BOSS.hpMiner != null) BOSS.hpMiner = minerHp();
    for(const w of ROSTER.all()){ w.injured = 0; w.hp = null; }
    const R = DUNGEON.run; if(R) for(const m of R.party) DUNGEON.setHp(m, DUNGEON.full(m));
    CREW.memo.clear(); WORKERS.colorKey = null;
  },

  // ----- World -----
  tab_world(){
    const C = CFG.forestWorld, season = DEVMODE.st.season || '', sp = DEVMODE.speed(), xp = DEVMODE.xp();
    return `<div class="box"><h2>Time of day</h2><p class="devsmall">Now: ${WORLD.phase()}</p><div class="btns">${['Dawn', 'Day', 'Dusk', 'Night'].map(p => this.btn(p, 'time', p)).join('')}</div></div>
      <div class="box"><h2>Weather</h2><p class="devsmall">Now: ${esc(WORLD.weather())}</p><div class="btns">${Object.keys(C.weather).map(k => this.btn(k, 'weather', k, WORLD.weather() === k ? 'on' : '')).join('')}</div></div>
      <div class="box"><h2>Season</h2><p class="devsmall">Now: ${esc(WORLD.season().name)}</p><div class="btns">${this.btn('By the date', 'season', '', season ? '' : 'on')}${C.seasons.map(s => this.btn(s.name, 'season', s.id, season === s.id ? 'on' : '')).join('')}</div></div>
      <div class="box"><h2>Skip time</h2><p class="devsmall">As if the game was closed that long: crops, smelting, carts, traps and the mine all catch up (the away limit still counts: Tweaks, offline.maxHours).</p>
        <div class="btns">${[[600, '10 min'], [3600, '1 h'], [4 * 3600, '4 h'], [8 * 3600, '8 h'], [86400, '24 h']].map(([s, n]) => this.btn(n, 'skip', s)).join('')}</div></div>
      <div class="box"><h2>Game speed</h2><p class="devsmall">Everything that moves on screen (fights, walking, the clock). Things timed by the real clock (crops, smelting): Skip time.</p>
        <div class="btns">${[0.5, 1, 2, 4, 8].map(n => this.btn('×' + n, 'speed', n, sp === n ? 'on' : '')).join('')}</div></div>
      <div class="box"><h2>Xp</h2><div class="btns">${[1, 2, 5, 10, 100].map(n => this.btn('×' + n, 'xp', n, xp === n ? 'on' : '')).join('')}</div></div>`;
  },
  setTime(phase){
    const C = CFG.forestWorld, [d0, d1, n1, n0] = C.dusk, D = WORLD.data();
    const p = {Dawn: (n1 + n0) / 2, Day: d0 / 2, Dusk: (d0 + d1) / 2, Night: (d1 + n1) / 2}[phase];
    D.time = Math.floor(D.time / C.day) * C.day + p * C.day;
  },
  // Skip time: every time in the save is moved back by s seconds (so whatever waits on the clock is that much
  // closer), then the away catch-up runs as if the game had been closed.
  skip(s){
    const ms = s * 1000, now = Date.now(), lo = 1e12, hi = now + 400 * 86400000;
    const walk = o => { for(const k in o){ const v = o[k]; if(typeof v === 'number'){ if(v > lo && v < hi && k !== 'uid' && k !== 'id') o[k] = v - ms; } else if(v && typeof v === 'object') walk(v); } };
    walk(S);
    OFFLINE.remember(); OFFLINE.catchUp(s);
  },

  // ----- Tweaks: any number in CFG -----
  tab_tweaks(){
    const T = DEVMODE.st.tweaks || {};
    const field = (path, label) => { const v = DEVMODE.get(path);
      if(typeof v === 'boolean') return this.row(label, this.btn(v ? 'true' : 'false', 'cfgFlip', path, path in T ? 'on' : ''), path);
      return this.row(label, `<input class="devin${path in T ? ' devchanged' : ''}" type="number" step="any" data-devcfg="${esc(path)}" value="${v}">${path in T ? this.btn('↺', 'cfgReset', path) : ''}`, path in T ? `${esc(path)} · game: ${DEVMODE.st.originals?.[path]}` : esc(path)); };
    const keyNums = this.KEY_NUMBERS.filter(([p]) => typeof DEVMODE.get(p) === 'number').map(([p, l]) => field(p, esc(l))).join('');
    const changed = Object.keys(T).map(p => field(p, esc(p))).join('');
    // The browser: what's at this.cfg.
    const here = this.cfg ? DEVMODE.get(this.cfg) : CFG, crumbs = ['CFG', ...(this.cfg ? this.cfg.split('.') : [])];
    const crumbHtml = crumbs.map((c, k) => this.btn(esc(c), 'cfgGo', crumbs.slice(1, k + 1).join('.'), k === crumbs.length - 1 ? 'on' : '')).join('<span class="devsep">›</span>');
    const entries = here && typeof here === 'object' ? Object.entries(here) : [];
    const list = entries.map(([k, v]) => {
      const path = this.cfg ? this.cfg + '.' + k : k, name = Array.isArray(here) ? `${k}${v?.id ? ': ' + v.id : v?.name ? ': ' + v.name : ''}` : k;
      if(v && typeof v === 'object') return this.row(esc(name), this.btn(Array.isArray(v) ? `[${v.length}] ›` : '{…} ›', 'cfgGo', path));
      if(typeof v === 'number' || typeof v === 'boolean') return field(path, esc(name));
      if(typeof v === 'string') return this.row(esc(name), `<span class="devstr">${v.startsWith('data:') ? '(picture)' : esc(v.length > 40 ? v.slice(0, 40) + '…' : v)}</span>`);
      return this.row(esc(name), `<span class="devstr">${esc(typeof v)}</span>`);
    }).join('');
    return `<div class="box"><h2>Key numbers</h2>${keyNums}</div>
      <div class="box"><h2>Changed (${Object.keys(T).length})</h2>${changed || '<p class="devsmall">Nothing changed yet.</p>'}
        <div class="btns">${this.btn('Put all back', 'cfgReset', '')}${this.btn('Reload the game', 'reload')}</div>
        <p class="devsmall">Changes count straight away for most things; some are read once at the start and need a reload. They're kept in dev mode only, never in a save.</p></div>
      <div class="box"><h2>All settings</h2><div class="devcrumbs">${crumbHtml}</div>${list || '<p class="devsmall">Nothing here.</p>'}</div>`;
  },

  // ----- Toggles -----
  tab_toggles(){
    const on = DEVMODE.st.toggles || {};
    return `<div class="box"><h2>Switches</h2>${this.TOGGLES.map(([id, name, desc]) => this.row(esc(name), this.btn(on[id] ? 'On' : 'Off', 'toggle', id, on[id] ? 'on' : ''), esc(desc))).join('')}</div>`;
  },

  // ----- Taps -----
  act(a, v, el){
    if(a === 'tab'){ this.tab = v; this.note = ''; return this.fill(); }
    if(a === 'modeOn') return this.mode(true, v);
    if(a === 'modeOff') return this.mode(false);
    if(a === 'lock'){ const was = DEVMODE.on; DEVMODE.st.unlocked = false; DEVMODE.set('on', false); if(was){ save(); return this.reload(); } SCREEN.close(); return this.settingsBox(); }
    if(a === 'reload'){ save(); return this.reload(); }
    if(!this.ok()) return;
    const n = parseFloat(v), [id, x] = String(v).split(':');
    switch(a){
      // Unlock
      case 'all': this.unlockAll(); return this.done('Everything unlocked.');
      case 'own': S.shop[v] = !S.shop[v]; return this.done();
      case 'boat': S.fishBoat = S.fishBoat ? 0 : true; return this.done();
      case 'depth': this.goDepth(v === 'boss' ? BOSS.next() : v ? n : parseFloat(this.val('depth'))); return this.done('Depth ' + fmt(S.depth) + '.');
      case 'skills': for(const k of Object.keys(CFG.skills)) this.setLevel(k, n); return this.done('Every skill Lv ' + n + '.');
      case 'skill': this.setLevel(v, parseFloat(this.val('sk-' + v))); return this.done();
      case 'animals': { const A = RANCH.animal(v); const L = RANCH.pen(v).list, n = Math.max(0, Math.min(A.max, Math.floor(parseFloat(this.val('an-' + v))) || 0)); while(L.length < n) L.push(HERD.make(v)); L.length = n; S.shop.ranch = true; return this.done(); }
      case 'shore': SHORE.st()[id] = +x; return this.done();
      case 'base': BASE.st().part = Math.max(0, Math.min(CFG.base.parts.length, Math.floor(parseFloat(this.val('base'))) || 0)); return this.done();
      case 'asc': ASC.data().points = (ASC.data().points || 0) + (parseFloat(this.val('asc')) || 0); return this.done();
      // Go to
      case 'area': return this.openArea(v);
      case 'region': {
        const L = CFG.forestLife.regions, k = L.findIndex(r => r.id === v), FW = FWORLD.data();
        for(const r of L.slice(0, k)) if(FWORLD.bossOf(r.id)) FW.bosses[r.id] ||= 1;
        this.atLeast('woodcutting', L[k].level); S.forestRegion = v; FOREST.forage = [];
        this.openArea('woodcutting'); FOREST.newArea?.(); REGION.label(); return;
      }
      case 'regionBoss': {
        const b = FWORLD.bossOf(v); if(!b) return;
        this.act('region', v); const FW = FWORLD.data(); delete FW.bosses[v]; FW.bossBar[v] = b.trees; save(); return;
      }
      case 'ledge': case 'ledgeBoss': {
        const Ls = QUARRY.ledges(), k = Ls.findIndex(L => L.id === v), Q = QUARRY.data();
        for(const L of Ls.slice(0, k)) if(!Q.beaten.includes(L.id)) Q.beaten.push(L.id);
        this.atLeast('quarrying', Ls[k].level); Q.ledge = v;
        if(a === 'ledgeBoss') Q.bar[v] = 1;
        return this.openArea('quarry');
      }
      case 'ground': { const g = CFG.hunt.grounds.find(x => x.id === v); this.atLeast('combat', g.level); HUNT.data().ground = v; return this.openArea('hunting'); }
      case 'water': {
        const w = POND.waters().find(x => x.id === v), U = w.unlock || {};
        if(U.level) this.atLeast('fishing', U.level); if(U.depth) S.fishDeepest = Math.max(S.fishDeepest || 0, U.depth);
        S.fishWater = v; Object.assign(POND, {_mapKey: null, _mapCfg: null, _map: null, scenery: null, me: null, line: null, fish: [], respawn: []});
        return this.openArea('fishing');
      }
      case 'floor': {
        const f = Math.max(1, Math.floor(v ? n : parseFloat(this.val('floor'))) || 1);
        if(DUNGEON.run){ DUNGEON.run = null; }
        this.heal(); this.openArea('dungeon'); DUNGEON.enter(false, f); return;
      }
      case 'horn': RAID.data().horn = CFG.raid.horn.need; return this.done('The raid horn is full.');
      case 'raidGo': RAID.data().horn = CFG.raid.horn.need; this.openArea('raid'); RAID.summon(); return;
      case 'tier': RAID.data().tier = Math.max(1, Math.floor(parseFloat(this.val('tier'))) || 1); return this.done();
      // Items
      case 'gold': S.gold = v === 'zero' ? 0 : Math.floor(S.gold + (v ? n : parseFloat(this.val('gold')) || 0)); drawCounters(); return this.done();
      case 'group': this.items = v; return this.fill();
      case 'give': gain(id, +x); return this.done(`+${fmt(+x)} ${itemOf(id)?.name || id}.`);
      case 'giveAll': for(const it of CFG[this.items] || []){ if(n) gain(it.id, n); else delete S.inv[it.id]; } return this.done();
      // Crew
      case 'worker': for(let k = 0; k < n; k++) this.addWorker(); return this.done(`${n} new Worker${n > 1 ? 's' : ''}.`);
      case 'unearn': { const w = ROSTER.byId(+id); if(w?.traits?.earned) w.traits.earned = w.traits.earned.filter(t => t !== x); return this.done(); }
      case 'maxUp': { const max = CFG.crew.upgrade.max; for(const w of v === 'all' ? ROSTER.all() : [ROSTER.byId(+v)]) if(w) w.up = max; CREW.memo.clear(); return this.done(); }
      case 'heal': this.heal(); return this.done('Everyone healed.');
      // World
      case 'time': this.setTime(v); return this.done();
      case 'weather': { const W = WORLD.data().weather; W.kind = v; W.left = 600; return this.done(); }
      case 'season': DEVMODE.set('season', v); return this.done();
      case 'skip': this.skip(n); return this.done(`Skipped ${fmt(n / 3600)} h.`);
      case 'speed': DEVMODE.set('speed', n); return this.fill();
      case 'xp': DEVMODE.set('xp', n); return this.fill();
      // Tweaks
      case 'cfgGo': this.cfg = v; return this.fill();
      case 'cfgFlip': DEVMODE.tweak(v, !DEVMODE.get(v)); return this.done();
      case 'cfgReset': DEVMODE.untweak(v || null); return this.done();
      // Toggles
      case 'toggle': { const T = DEVMODE.st.toggles ||= {}; T[v] = !T[v]; DEVMODE.write(); this.applyToggles(); return this.fill(); }
    }
  },
  change(el){
    if(!this.ok()) return;
    if(el.dataset.devcfg != null){ const ok = DEVMODE.tweak(el.dataset.devcfg, parseFloat(el.value)); this.note = ok ? '' : 'That number did not work.'; return this.done(this.note); }
    const w = ROSTER.byId(+el.dataset.v); if(!w) return;
    if(el.dataset.devsel === 'born'){ w.traits = {...(w.traits || {}), born: el.value}; }
    if(el.dataset.devsel === 'earn' && el.value){ const t = w.traits ||= {}; t.earned = [...(t.earned || []), el.value].slice(0, 2); }
    CREW.memo.clear(); this.done();
  },

  // ----- Switches and speeds hooked into the game (dev mode only) -----
  hooked: false,
  hook(){
    if(this.hooked || !DEVMODE.on) return; this.hooked = true;
    const wrap = (obj, name, f) => { const old = obj[name]; obj[name] = function(...args){ return f.call(this, old, args); }; };
    wrap(BOSS, 'active', function(old, args){ return DEVMODE.flag('noMineBoss') ? false : old.apply(this, args); });
    wrap(DUNGEON, 'timeFor', function(old, args){ return DEVMODE.flag('noTimer') ? 5999 : old.apply(this, args); });
    wrap(LAYERRULE, 'rule', function(old, args){ return DEVMODE.flag('noLayerRules') ? {} : old.apply(this, args); });
    wrap(WORLD, 'season', function(old, args){ const id = DEVMODE.st.season; return id && CFG.forestWorld.seasons.find(s => s.id === id) || old.apply(this, args); });
    wrap(WORLD, 'step', function(old, args){ const D = this.data(), t = D.time; old.apply(this, args); if(DEVMODE.flag('stopClock')) D.time = t; if(DEVMODE.flag('keepWeather')) D.weather.left = Math.max(D.weather.left, 60); });
    wrap(SKILLS, 'add', function(old, [id, n, ...rest]){ return old.call(this, id, n * DEVMODE.xp(), ...rest); });
    // Every frame: health kept full, the frames counter.
    let frames = 0, since = performance.now();
    const tick = now => {
      requestAnimationFrame(tick);
      if(DEVMODE.flag('god')){ const H = HEALTH.data(); if(H.miner != null) H.miner = null; if(BOSS.hpMiner != null) BOSS.hpMiner = minerHp();
        for(const w of ROSTER.all()){ if(w.hp != null) w.hp = null; if(w.injured) w.injured = 0; }
        const R = DUNGEON.run; if(R) for(const m of R.party) if(DUNGEON.hp(m) < DUNGEON.full(m) && DUNGEON.hp(m) > 0) DUNGEON.setHp(m, DUNGEON.full(m)); }
      frames++;
      if(now - since > 500){ const fps = $('devFps'); if(fps) fps.textContent = DEVMODE.flag('fps') ? Math.round(frames * 1000 / (now - since)) + ' fps' : ''; frames = 0; since = now; }
    };
    requestAnimationFrame(tick);
  },
  applyToggles(){ const f = $('devFps'); if(f && !DEVMODE.flag('fps')) f.textContent = ''; },
  // The DEV badge in the corner while dev mode is on (tap: the Dev tools).
  badge(){
    if(!DEVMODE.on) return;
    const b = document.createElement('button'); b.id = 'devBadge'; b.innerHTML = 'DEV <span id="devFps"></span>'; b.setAttribute('aria-label', 'Dev tools');
    b.addEventListener('click', () => this.open());
    document.body.appendChild(b);
  },
};

// Taps and changes inside the Dev tools window.
document.addEventListener('click', e => { const el = e.target.closest('[data-dev]'); if(el && el.closest('#devWin')) DEV.act(el.dataset.dev, el.dataset.v, el); });
document.addEventListener('change', e => { const el = e.target.closest('[data-devcfg], [data-devsel]'); if(el?.closest('#devWin') && (el.dataset.devcfg != null || el.dataset.v)) DEV.change(el); });
DEV.settingsBox();
DEV.hook();
DEV.badge();
