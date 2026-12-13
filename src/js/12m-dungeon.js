import {CFG, SPRITES} from './00-settings.js';
import {$, ROSTER, S, esc, faceOf, fmt, gain, money, randomInt, save, seededRng, tally} from './01-basics.js';
import {AREAS} from './01c-areas.js';
import {M, buzz, tapDamage} from './02-mine.js';
import {BOSS} from './03-boss.js';
import {drawCounters} from './04-movement.js';
import {renderInventory, screenBody} from './06-upgrades-inventory-shop.js';
import {FULL, SCREEN} from './07-windows.js';
import {UI} from './07a-ui-kit.js';
import {FWORLD, fwArt} from './08d-forest-world.js';
import {EQUIP} from './09-pond-tools-equipment.js';
import {iconSize, itemOf, pixelIcon} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {DROPS, SPARKLE} from './12-chests.js';
import {workerPicture} from './12-gacha.js';
import {WORKERINFO} from './12-workers.js';
import {CREW} from './12a-crew.js';
import {WTRAITS} from './12a2-traits.js';
import {HEALTH} from './12d-health-layers-goals-collection.js';
import {FINDS, RELICS, itemPic} from './12e-finds-places.js';
import {ASC} from './12j-away-daily-ascension.js';
import {DGROOM} from './12l-dungeon-room.js';
import {DGBOSS} from './12m1-dungeon-bosses.js';
import {DGEVENT} from './12m2-dungeon-events.js';
import {DGMOVES} from './12m3-dungeon-moves.js';
import {DGMAP} from './12n-dungeon-map.js';
import {DGHALL} from './12o-dungeon-hall.js';
// ----- DUNGEON (see CFG.dungeon; the room itself is drawn by DGROOM) -----
// A window (not a place of its own). A run is saved (S.dungeonRun): closing the window only pauses it, and it waits
// there, even when the game is closed, until everyone is down (the bag is lost) or you leave with the loot.
// A run: {floor, room (the kind of floor), party: [{who: 'miner' or a Worker's id, name, row: 'front' / 'back'}],
//   enemies: [{type, hp, max, dmg, boss?}], bag: {gold, items, relics, charms}, phase ('fight', 'cleared': enemies
//   beaten, 'event': a room without a fight, 'lost'), doors (the two doorways to pick from next), bless (shrine
//   blessings), offer (a shrine's blessing / the merchant's charm), blocked (who's used their shield charm this
//   floor), slams (the boss's attacks so far), side / next (whose go it is), t, log}.
// The Workers in it are busy (see CREW.busy). Outside a run (S.dungeon): best floor, speed, charms (owned), worn
// (the charm slots), rows (who stands at the back).

// Pictures for the charms (placeholders, until you draw them).
(() => {
  const pic = {
    whetstone:   [['..OOOOOO...', '.OSSSSSSO..', 'OSLLSSSSSO.', 'OSSSSSSSSO.', '.OSSSSSSO..', '..OOOOOO...'], {S: '#8a8f99', L: '#d6dae2'}],
    ward:        [['...OOOO...', '..OBBBBO..', '.OBBWWBBO.', '.OBWWWWBO.', '.OBBWWBBO.', '..OBBBBO..', '...OBBO...', '....OO....'], {B: '#3f6fd8', W: '#bfe0ff'}],
    lantern:     [['...OOO...', '..O...O..', '.OOOOOOO.', '.OYFFFYO.', '.OYFWFYO.', '.OYFFFYO.', '.OOOOOOO.'], {Y: '#9a6a2a', F: '#ffb43a', W: '#fff6c0'}],
    bandage:     [['.OOOOOOOO.', 'OWWWWWWWWO', 'OWWRRWWWWO', 'OWRRRRWWWO', 'OWWRRWWWWO', 'OWWWWWWWWO', '.OOOOOOOO.'], {W: '#f2ece0', R: '#d83a3a'}],
    luckyCoin:   [['..OOOO..', '.OYYYYO.', 'OYYLYYYO', 'OYLLLYYO', 'OYYLYYYO', '.OYYYYO.', '..OOOO..'], {Y: '#e8b23a', L: '#fff0a0'}],
    shieldCharm: [['OOOOOOOO', 'OSSSSSSO', 'OSWSSSSO', 'OSSSSSSO', '.OSSSSO.', '..OSSO..', '...OO...'], {S: '#9aa3ae', W: '#e8edf2'}],
  };
  for(const c of CFG.dungeon.charms){ const p = pic[c.id]; if(p){ c.icon = pixelIcon(p[0], {O: '#000', ...p[1]}, true); c.iconW = p[0][0].length; c.iconH = p[0].length; } }
})();

export const DUNGEON = {
  get run(){
    const R = S.dungeonRun; if(!R) return null;
    // (A run saved before floor choices, charms and blessings: fill in what it's missing.)
    R.room ||= 'fight'; R.curses ||= []; R.moved ||= {}; R.frozen ||= {}; R.burn ||= {}; if(R.phase === 'fight') R.left ??= this.timeFor(R.room); R.path ||= Array(R.floor).fill('fight'); R.bless ||= []; R.blocked ||= {}; R.slams ||= 0; R.bag.charms ||= [];
    if(R.phase === 'cleared' && !R.doors && !R.daily) R.doors = this.doorsFor(R.floor + 1, R);
    return R;
  },
  set run(r){ S.dungeonRun = r; CREW.memo.clear(); },
  open(){ return SCREEN.current === 'dungeon'; },
  show(){ SCREEN.panel('Dungeon', ''); SCREEN.current = 'dungeon'; $('screen').classList.add('compact', 'dgtitle'); this.shown = null; DGHALL.look(null); this.fill(); FULL.button(); this.fit(false); },
  // Full screen (see FULL): the room (or the start screen's hallway) as wide as the window's inside and as tall
  // as the room left by everything under it; or back to their own sizes.
  fit(full){
    const body = screenBody();
    for(const [R, W0, H0, sel] of [[DGROOM, 184, 162, '.dscene'], [DGHALL, 184, 112, '.dhall']]){
      let W = W0, H = H0;
      const box = body.querySelector(sel);
      if(full && box && box.contains(R.canvas)){
        const r = body.getBoundingClientRect(), win = body.firstElementChild, other = (win ? win.getBoundingClientRect().height : body.scrollHeight) - R.canvas.getBoundingClientRect().height;
        W = Math.max(W0, Math.floor(r.width / M.px)); H = Math.max(H0, Math.floor((r.height - other) / M.px) - 1);
      }
      R.resize(W, H);
    }
    DGROOM.zoom = 1.12 * Math.min(2.2, Math.max(1, Math.min(DGROOM.W / 184, DGROOM.H / 162)));   // (a bigger room in a bigger view)
  },
  // The window's title (in the middle of the bar): the floor you're on during a run, else "Dungeon".
  title(){ const R = this.run, t = R ? `${R.daily ? 'Daily · ' : ''}Floor ${R.floor}` : 'Dungeon'; if($('screenTitle').textContent !== t) $('screenTitle').textContent = t; },
  busy: 0,   // (until when the fight waits: someone is still walking in; see DGROOM)
  data(){
    const D = S.dungeon ||= {best: 0}; D.charms ||= {}; D.worn ||= []; D.rows ||= {}; D.curses ||= []; D.miles ||= {};
    for(const m of this.C().milestones) if(D.best >= m.floor) D.miles[m.floor] = true;   // (reached before milestones existed)
    return D;
  },
  C(){ return CFG.dungeon; },

  // ----- What helps: charms worn and shrine blessings -----
  charm(id){ return this.C().charms.find(c => c.id === id); },
  blessing(id){ return this.C().blessings.find(b => b.id === id); },
  // A bonus added up (atk, def, gold, crit, heal, block) from the charms worn and this run's blessings.
  mod(kind){
    const worn = this.data().worn.map(id => this.charm(id)), blessed = (this.run?.bless || []).map(id => this.blessing(id));
    return [...worn, ...blessed, ...this.synergies(this.run?.party), ...this.gearMods(), this.run?.rally].reduce((n, x) => n + (x?.[kind] || 0), 0)
      + (kind === 'atk' ? ASC.value('dgAtk') / 100 : 0);
  },
  // ----- Gear from bosses -----
  gearOf(id){ return this.data().gear?.[id] || 0; },
  gearMods(){
    const G = this.C().gear, D = this.data(), have = G.pieces.filter(p => D.gear?.[p.id]);
    const out = have.map(p => Object.fromEntries(['atk', 'def', 'crit', 'gold', 'heal'].filter(k => p[k]).map(k => [k, p[k] * D.gear[p.id]])));
    if(have.length >= 3) out.push(G.set3); if(have.length >= 5) out.push(G.set5);
    return out;
  },
  // A gear piece's picture (a placeholder, until you draw them): a little shape in its colour.
  gearIcon(p){
    const c = this.gearIcons ||= {}; if(c[p.id]) return c[p.id];
    if(p.id === 'crown' && SPRITES.slimeCrown) return c[p.id] = SPRITES.slimeCrown;   // (your sprite)
    const rows = {crown: ['...........', '.O...O...O.', '.OCO.OCO.OC', '.OCCOCCCOCO', '.OCCCCCCCCO', '.OCWCCCWCCO', '.OCCCCCCCCO', '..OOOOOOOO.'],
      ring: ['....OOO....', '...OWWCO...', '....OCO....', '..OO...OO..', '.OC.....CO.', '.OC.....CO.', '.OC.....CO.', '..OC...CO..', '...OOOOO...'],
      cape: ['..OOOOOOO..', '.OCCCCCCCO.', '.OCCWCCCCO.', 'OCCCCCCCCCO', 'OCCCCCCCCCO', 'OCCCCCCCCCO', 'OCCCCCCCCCO', 'OCOCCOCCOCO', '.O.OO.OO.O.'],
      boots: ['.OOO...OOO.', '.OCO...OCO.', '.OCO...OCO.', '.OCO...OCO.', '.OCCO..OCCO', 'OCCWCO.OCCW', 'OCCCCO.OCCC', 'OOOOOO.OOOO'],
      amulet: ['.O.......O.', '..O.....O..', '...O...O...', '....OOO....', '...OCWCO...', '..OCCCCCO..', '..OCCCCCO..', '...OCCCO...', '....OOO....']}[p.id];
    const cv = fwArt(rows, {O: '#1a1410', C: p.color, W: '#fff'});
    return c[p.id] = cv.toDataURL();
  },
  openGear(anchor){
    const G = this.C().gear, D = this.data(), n = G.pieces.filter(p => D.gear?.[p.id]).length;
    SLOTPOP.custom(anchor, 'Boss gear', `<div class="poplist popin">${G.pieces.map(p => { const lv = this.gearOf(p.id);
      return `<div class="poprow${lv ? ' on' : ''}"><span class="tpic"><img alt="" src="${this.gearIcon(p)}" style="width:calc(11*var(--sp));height:auto;image-rendering:pixelated${lv ? '' : ';opacity:.3'}"></span><span class="rtext"><b>${esc(p.name)}${lv ? ` Lv ${lv}` : ''}</b><small>${lv ? esc(p.desc) + ' per level' : 'Beat a boss for a piece'}</small></span></div>`; }).join('')}
      <p class="placenote">${n >= 3 ? '✓' : '·'} ${esc(G.set3.name)}<br>${n >= 5 ? '✓' : '·'} ${esc(G.set5.name)}</p></div>`);
  },
  // ----- Medals and scars -----
  marks(m){ if(m.who === 'miner'){ const D = this.data(); return D.minerMarks ||= {medals: 0, scars: 0}; } return ROSTER.byId(m.who) || {}; },
  medals(m){ return this.marks(m).medals || 0; },
  scars(m){ return this.marks(m).scars || 0; },
  // ----- Floor hazards (after every round) -----
  hazard(){ const R = this.run; return R?.hazard ? {id: R.hazard, ...this.C().hazards.kinds[R.hazard]} : null; },
  hazardRound(R){
    const H = this.C().hazards, up = R.party.filter(m => this.hp(m) > 0);
    const hurt = (m, f) => { const n = Math.max(1, Math.round(this.full(m) * f)); this.setHp(m, Math.max(0, this.hp(m) - n)); DGROOM.pop(m, fmt(n), 'hurt'); };
    if(R.hazard === 'spikes') up.filter(m => m.row !== 'back').forEach(m => hurt(m, H.hurt));
    if(R.hazard === 'poison') up.filter(m => m.row === 'back').forEach(m => hurt(m, H.hurt));
    if(R.hazard === 'rocks'){
      const all = [...up, ...R.enemies.filter(e => e.hp > 0)], who = all[randomInt(all.length)]; if(!who) return;
      DGROOM.rock(who);
      if(R.enemies.includes(who)){ const n = Math.max(1, Math.round(who.max * H.rock)); who.hp -= n; DGROOM.pop(who, fmt(n), 'hit'); } else hurt(who, H.rock);
    }
  },
  // ----- Secret rooms -----
  openSecret(){
    const R = this.run, C = this.C().secret; if(!R || R.secret !== 'closed' || this.moving()) return;
    const miner = R.party.find(m => m.who === 'miner'); if(!miner || this.hp(miner) <= this.full(miner) * C.cost) return BOSS.note('The miner is too hurt', 'He needs more health to break it');
    this.setHp(miner, Math.round(this.hp(miner) - this.full(miner) * C.cost));
    R.secret = 'open'; DGROOM.shakeT = DGROOM.clock;
    for(let k = 0; k < C.loot; k++) this.loot();
    R.log = 'A secret room: treasure!'; buzz?.(40, 'drop'); save(); this.fill();
  },
  // ----- Party synergies: which are on for this party (who's in it, and their rows) -----
  synergies(party){
    if(!party?.length) return [];
    const workers = party.filter(m => m.who !== 'miner'), rar = workers.map(m => ROSTER.byId(m.who)?.perks?.rarity).filter(Boolean);
    const back = party.filter(m => m.row === 'back'), miner = party.find(m => m.who === 'miner');
    const on = {
      pair: rar.length >= 2 && new Set(rar).size < rar.length,
      vanguard: party.length >= 2 && !back.length,
      guard: workers.length >= 1 && miner?.row !== 'back' && workers.every(m => m.row === 'back'),
      backline: back.length >= 2,
      full: party.length >= 3,
    };
    return this.C().synergies.filter(s => on[s.id]);
  },
  synLine(party){ const s = this.synergies(party); return s.length ? s.map(x => `<span class="dsyn" data-info="syn:${x.id}">${esc(x.name)}</span>`).join(' ') : '<span class="dsyn none">None</span>'; },
  // ----- Slime variants (by the floor's theme) -----
  trait(floor){ return this.C().traits[this.theme(floor).trait] ? {id: this.theme(floor).trait, ...this.C().traits[this.theme(floor).trait]} : null; },
  is(id){ return this.trait()?.id === id; },
  theme(floor = this.run?.floor || 1){ const T = this.themes(); return T[Math.floor((floor - 1) / this.C().themeEvery) % T.length]; },
  themes(){ return [...this.C().themes, ...this.gifts('theme').map(m => m.theme)]; },

  // ----- Floor milestones -----
  gifts(kind){ const D = this.data(); return this.C().milestones.filter(m => m.gift === kind && D.miles[m.floor]); },
  slots(){ return this.C().charmSlots + this.gifts('charmSlot').length; },
  royal(){ return this.gifts('carpet').length > 0; },
  nextMile(){ const D = this.data(); return this.C().milestones.find(m => !D.miles[m.floor]) || null; },
  // Cleared floor f: a milestone reached for the first time?
  milestone(R){
    const D = this.data(), m = this.C().milestones.find(x => x.floor === R.floor && !D.miles[x.floor]); if(!m) return;
    D.miles[m.floor] = true; R.bag.items.epicTicket = (R.bag.items.epicTicket || 0) + 1;
    R.log = `Milestone! ${m.name}`; BOSS.note(`Floor ${m.floor} milestone!`, m.name); DGHALL.tiles = null;
  },
  openMiles(anchor){
    const D = this.data();
    SLOTPOP.custom(anchor, 'Milestones', `<div class="poplist popin">${this.C().milestones.map(m => `<div class="poprow dmile${D.miles[m.floor] ? ' on' : ''}"><span class="rtext"><b>Floor ${m.floor}</b><small>${esc(m.name)}${D.miles[m.floor] ? ' (yours)' : ''}</small></span></div>`).join('')}</div>`);
  },

  // ----- The start screen's tiles: charms and curses in little windows (gear: openGear) -----
  tileEl(kind){ return screenBody()?.querySelector(`[data-dg${kind}]`); },
  openCharms(anchor = this.tileEl('charms')){
    if(!anchor) return;
    const D = this.data(), slots = Array.from({length: this.slots()}, (_, k) => { const c = this.charm(D.worn[k]);
      return `<button class="dcharm" data-dgcharm="${k}"${c ? ` data-info="charm:${c.id}"` : ''}>${c ? `<img alt="${esc(c.name)}" src="${c.icon}"${iconSize(c)}>` : ''}</button>`; }).join('');
    const owned = Object.keys(D.charms).length;
    SLOTPOP.custom(anchor, 'Charms', `<div class="poplist popin"><div class="dcharms">${slots}</div>
      <p class="placenote">${owned ? 'Tap a slot to wear a charm (Dungeon only).' : 'Find charms in treasure rooms, from bosses and at merchants.'}</p></div>`);
  },
  openCurses(anchor = this.tileEl('curses')){
    if(!anchor) return;
    const D = this.data(), bonus = this.cursed('loot');
    SLOTPOP.custom(anchor, 'Curses', `<div class="poplist popin"><div class="dcurses">${this.C().curses.map(c => `<button class="dcurse${D.curses.includes(c.id) ? ' on' : ''}" data-dgcurse="${c.id}" data-info="curse:${c.id}">${esc(c.name)}</button>`).join('')}</div>
      <p class="placenote">Harder runs, more loot${bonus ? `: <b>loot +${Math.round(bonus * 100)}%</b>` : '. Tap to pick them for the next run.'}</p></div>`);
  },
  // The Curses tile's picture (a placeholder): a little skull.
  skullIcon(){ return this.skull ||= pixelIcon(['.OOOOO.', 'OWWWWWO', 'OWOWOWO', 'OWWWWWO', '.OWOWO.', '..OOO..'], {O: '#000', W: '#e8e0d0'}, true); },

  // ----- Run modifiers (curses) -----
  curse(id){ return this.C().curses.find(c => c.id === id); },
  // A curse effect added up (this run's, or the ones picked for the next run).
  cursed(kind){ return (this.run?.curses || this.data().cursesNow || this.data().curses).reduce((n, id) => n + (this.curse(id)?.[kind] || 0), 0); },
  toggleCurse(id){ const D = this.data(); if(this.run || !this.curse(id)) return; D.curses = D.curses.includes(id) ? D.curses.filter(x => x !== id) : [...D.curses, id]; save(); this.fill(); if(SLOTPOP.el) this.openCurses(); },   // (its window stays open, redrawn)
  bagMult(floor = this.run?.floor || 1){ return 1 + this.C().bagGrowth * (floor - 1); },
  isBoss(floor){ return floor % this.C().boss.every === 0; },

  // ----- Enemies and doorways -----
  enemiesFor(floor, room = 'fight'){
    const C = this.C(), R = C.rooms[room] || {}, kinds = this.theme(floor).slimes, rnd = this.rnd || Math.random, randomInt = n => Math.floor(rnd() * n);
    const hp = C.hp * C.hpGrowth ** (floor - 1) * (1 + this.cursed('hp')) * (1 + (this.trait(floor)?.hp || 0)) * (1 + ASC.value('dgHp') / 100), dmg = C.damage * C.damageGrowth ** (floor - 1) * (1 + this.cursed('dmg'));
    const one = (h, d, extra) => ({type: kinds[randomInt(kinds.length)], hp: Math.round(h), max: Math.round(h), dmg: d, ...extra});
    if(room === 'boss') return [DGBOSS.make(floor, hp * C.boss.hp, dmg * C.boss.dmg)];   // (the floor theme's own boss, see DGBOSS)
    if(room === 'mimic') return [one(hp * R.hp, dmg * R.dmg, {mimic: true})];
    if(room === 'treasure') return [one(hp * R.hp, dmg * R.dmg)];
    const n = C.enemies[0] + randomInt(C.enemies[1] - C.enemies[0] + 1) + this.cursed('more');
    return Array.from({length: n}, () => one(hp * (R.hp || 1), dmg * (R.dmg || 1)));
  },
  // The two doorways after a floor (just the boss before a boss floor).
  // The room's layout on floor f (see CFG.dungeon.layouts): the boss's, the one leading up to it, or a regular one
  // (some with two ways out).
  layoutFor(f){
    const C = this.C();
    if(this.isBoss(f)) return 'boss';
    if(this.isBoss(f + 1)) return 'lead';
    return Math.random() < C.branchChance ? 'branch' : C.regular[randomInt(C.regular.length)];
  },
  // The run's room now (an old run without one: what fits it).
  layout(R = this.run){
    if(!R) return 'hall';
    if(!R.layout || !this.C().layouts[R.layout]) R.layout = R.doors?.length > 1 ? 'branch' : this.isBoss(R.floor) ? 'boss' : this.isBoss(R.floor + 1) ? 'lead' : 'hall';
    return R.layout;
  },
  // How many ways out the room has (its openings in the top row).
  exits(id){ return DGROOM.openings(this.C().layouts[id][0]).length; },
  doorsFor(floor, R = this.run){
    if(this.isBoss(floor)) return ['boss'];
    const rooms = Object.entries(this.C().rooms).filter(([id, r]) => r.weight > 0 && DGEVENT.allowed(R, id, floor)), pick = [], n = Math.min(2, Math.max(1, this.exits(this.layout(R))));
    while(pick.length < n){
      let roll = Math.random() * rooms.reduce((n, [id, r]) => n + (pick.includes(id) ? 0 : r.weight), 0);
      for(const [id, r] of rooms){ if(pick.includes(id)) continue; if((roll -= r.weight) <= 0){ pick.push(id); break; } }
    }
    return pick;
  },
  fights(room){ return ['fight', 'elite', 'treasure', 'boss'].includes(room); },

  // ----- The party -----
  // A party member's place among the mine Workers ('miner' for the miner; -1: they're not in the mine any more).
  at(m){ if(m.who === 'miner') return 'miner'; const w = ROSTER.byId(m.who); return w && w.job === 'mine' ? CREW.index(w) : -1; },
  // Workers in a run (ids), for CREW.busy.
  ids(){ return (this.run?.party || []).filter(m => m.who !== 'miner').map(m => m.who); },
  partyFor(){
    const ok = CREW.free('mine').filter(i => HEALTH.now(i) > 0), rows = this.data().rows, picks = this.prep?.party;
    // (getting ready: the Workers picked there; otherwise the first free ones)
    const free = picks ? picks.map(id => ok.find(i => CREW.at('mine', i).id === id)).filter(i => i != null).slice(0, this.partySize() - 1) : ok.slice(0, this.partySize() - 1);
    return [{who: 'miner', name: 'Miner'}, ...free.map(i => ({who: CREW.at('mine', i).id, name: WORKERINFO.name('mine', i)}))].map(m => ({...m, row: rows[m.who] || 'front'}));
  },
  partySize(){ return this.C().party + (ASC.has('party4') ? 1 : 0); },   // (Bigger party: an ascension unlock)
  hp(m){ const i = this.at(m); return i === -1 ? 0 : HEALTH.now(i); },
  full(m){ const i = this.at(m); return i === -1 ? 1 : HEALTH.full(i); },
  setHp(m, v){ if(m.who === 'miner') BOSS.hpMiner = v; else { const w = ROSTER.byId(m.who); if(w) w.hp = v; } },
  heal(m, n){ if(this.hp(m) <= 0) return 0; const before = this.hp(m); this.setHp(m, Math.min(this.full(m), before + n)); return this.hp(m) - before; },
  // Front or back (tap someone in the party): only between floors, not mid-fight.
  swapRow(who){
    const D = this.data(), R = this.run;
    if(R && R.phase === 'fight') return DGMOVES.use(who);   // (in a fight: their fight move)
    D.rows[who] = D.rows[who] === 'back' ? 'front' : 'back';
    const m = R?.party.find(x => x.who === who); if(m) m.row = D.rows[who];
    save(); this.fill();
  },

  // ----- The daily challenge -----
  // Today's: a key (the date), its floor, its curses and its own random numbers (the same all day).
  today(){
    const d = new Date(), key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`, C = this.C().daily;
    const rnd = seededRng([...key].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619), 2166136261) >>> 0);
    let floor = C.floors[0] + Math.floor(rnd() * (C.floors[1] - C.floors[0] + 1)); if(this.isBoss(floor)) floor++;   // (not a boss floor)
    const ids = this.C().curses.map(c => c.id), curses = [];
    while(curses.length < C.curses){ const id = ids[Math.floor(rnd() * ids.length)]; if(!curses.includes(id) && id !== 'hungry') curses.push(id); }
    return {key, floor, curses, rnd};
  },
  // Cleared the daily floor: its reward in the bag (done for today).
  dailyDone(R){
    const C = this.C().daily, D = this.data(); if(D.daily === R.daily) return;
    D.daily = R.daily;
    for(const [id, n] of Object.entries(C.reward)) R.bag.items[id] = (R.bag.items[id] || 0) + n;
    R.bag.gold += Math.round(this.C().gold * this.C().goldGrowth ** (R.floor - 1) * C.gold);
    R.doors = []; R.log = 'Daily challenge done!';
  },

  // ----- The hall of fame: the best runs (deepest first), as banners in the hallway -----
  remember(R, lost){
    if(R.daily) return;
    const D = this.data(), F = D.fame ||= [];
    F.push({floor: R.floor, party: R.party.map(m => m.who === 'miner' ? 'miner' : (ROSTER.byId(m.who)?.look ?? 0)), names: R.party.map(m => m.name), curses: R.curses.length, lost, t: Date.now()});
    F.sort((a, b) => b.floor - a.floor || b.t - a.t); F.length = Math.min(F.length, this.C().fame.keep);
    DGHALL.banners = null;
  },
  // The FAME button: the hallway camera goes to the best run's banner (arrows: the next / previous), or back to
  // walking. (No runs yet: a note.)
  toggleFame(anchor){
    if(!(this.data().fame || []).length) return this.openFame(anchor);
    DGHALL.look(DGHALL.fame ? null : 0); this.fill();
  },
  fameStep(d){ if(DGHALL.fame){ DGHALL.look(DGHALL.fame.place + +d); this.fill(); } },
  openFame(anchor){
    const F = this.data().fame || [];
    SLOTPOP.custom(anchor, 'Hall of fame', `<div class="poplist popin">${F.length ? F.map((r, k) => `<div class="poprow"><span class="rtext"><b>${k + 1}. Floor ${r.floor}${r.lost ? ' (fell)' : ''}</b><small>${esc(r.names.join(', '))}${r.curses ? ` · ${r.curses} curse${r.curses > 1 ? 's' : ''}` : ''}</small></span></div>`).join('') : '<div class="stub">Your best runs will hang here.</div>'}</div>`);
  },

  // ----- Links with the other areas -----
  // Logs from the forest's yard: a barricade (pick it on the start screen; the logs go when you enter): the
  // party takes less damage for the whole run.
  barricadeOn(){ return !!this.data().barricade; },
  canBarricade(){ const B = this.C().links.barricade; return (S.inv[B.log] || 0) >= B.logs; },
  useBarricade(){ const B = this.C().links.barricade; if(!this.barricadeOn() || !this.canBarricade()) return false; S.inv[B.log] -= B.logs; renderInventory(); return true; },
  toggleBarricade(){ const D = this.data(); D.barricade = !D.barricade; save(); this.fill(); },

  // ----- The fight timer -----
  timeFor(room){ const T = this.C().timer; return room === 'boss' ? T.boss : T.normal; },
  // The timer on the screen (set straight on its element every frame, so the window isn't redrawn for it).
  showTimer(){
    const el = screenBody()?.querySelector('.dtimer'), R = this.run; if(!el) return;
    const on = R && R.phase === 'fight' && R.left != null, s = on ? Math.max(0, Math.ceil(R.left)) : 0;
    const txt = on ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '';
    if(el.textContent !== txt) el.textContent = txt;
    el.classList.toggle('low', on && s <= this.C().timer.warn);
  },

  // ----- A run -----
  // (from: the floor to start on; only the Dev tools start anywhere but floor 1)
  // ----- Getting ready (Enter / Daily open it; Start begins the run): who comes along, the charms and gear, and
  // which food to take (no more than prep.food bits). S.dungeonRun.food: the food taken along; what's left comes
  // back when the run ends. -----
  prep: null,          // {daily, party: [Worker ids], food: {id: n}}
  foodCap(){ return this.C().prep.food; },
  foodTaken(){ return Object.values(this.prep?.food || {}).reduce((a, b) => a + b, 0); },
  prepare(daily = false){
    if(this.run) return;
    SLOTPOP.close(); DGHALL.look(null);
    if(HEALTH.now('miner') <= 0) return BOSS.note('The miner is too hurt', 'Heal up first');
    if(daily && this.data().daily === this.today().key) return;
    this.prep = null; const party = this.partyFor().slice(1).map(m => m.who);   // (to start with: the first free Workers)
    this.prep = {daily, party, food: {}};
    // (and the best food you have, up to the cap)
    const foods = Object.keys(CFG.boss.heal).filter(id => S.inv[id] > 0).sort((a, b) => CFG.boss.heal[b] - CFG.boss.heal[a]);
    for(const id of foods){ const n = Math.min(S.inv[id], this.foodCap() - this.foodTaken()); if(n > 0) this.prep.food[id] = n; }
    this.fill();
  },
  // A Worker in or out of the party (only as many as there's room for).
  prepPick(id){
    const P = this.prep; if(!P) return;
    if(P.party.includes(id)) P.party = P.party.filter(x => x !== id);
    else if(P.party.length < this.partySize() - 1) P.party.push(id);
    else return BOSS.note('The party is full', 'Tap someone to leave them home');
    this.fill();
  },
  // One more (n = 1) or one less (n = -1) of a food.
  prepFood(v){
    const P = this.prep; if(!P) return; const [id, d] = v.split(':'), n = +d, have = P.food[id] || 0;
    if(n > 0 && (this.foodTaken() >= this.foodCap() || have >= (S.inv[id] || 0))) return BOSS.note(this.foodTaken() >= this.foodCap() ? `Only ${this.foodCap()} bits of food` : 'No more of that', '');
    P.food[id] = Math.max(0, have + n); if(!P.food[id]) delete P.food[id];
    this.fill();
  },
  prepStart(){
    const P = this.prep; if(!P) return;
    this.enter(P.daily, 1, true);
  },
  prepBack(){ this.prep = null; this.fill(); },
  enter(daily = false, from = 1, prepped = false){
    if(this.run) return;
    SLOTPOP.close(); DGHALL.look(null);
    if(HEALTH.now('miner') <= 0) return BOSS.note('The miner is too hurt', 'Heal up first');
    const day = daily ? this.today() : null; if(daily && this.data().daily === day.key) return;
    const floor = daily ? day.floor : Math.max(1, Math.floor(from) || 1), first = !daily && this.isBoss(floor) ? 'boss' : 'fight', curses = daily ? day.curses : [...this.data().curses];
    this.data().cursesNow = curses;   // (so the enemies below are made with them)
    if(daily) this.rnd = day.rnd;
    const enemies = this.enemiesFor(floor, first);
    this.rnd = null; delete this.data().cursesNow;
    this.run = {floor, room: first, path: Array(floor).fill('fight'), party: this.partyFor(), enemies, bag: {gold: 0, items: {}, relics: [], charms: []},
                phase: 'fight', t: 0, left: this.timeFor(first), log: daily ? 'The daily challenge!' : first === 'boss' ? `The ${DGBOSS.of(floor).name}!` : 'Enemies!', bless: [], blocked: {}, frozen: {}, burn: {}, slams: 0, curses, daily: daily ? day.key : null,
                barricade: !daily && this.useBarricade(), layout: this.layoutFor(floor)};
    if(prepped){   // (the food picked while getting ready comes out of the Inventory into the run)
      const F = this.run.food = {}; for(const [id, n] of Object.entries(this.prep.food)){ const k = Math.min(n, S.inv[id] || 0); if(k > 0){ S.inv[id] -= k; F[id] = k; } }
      renderInventory();
    }
    this.prep = null;
    if(this.gifts('blessing').length){ const B = this.C().blessings, b = B[randomInt(B.length)]; this.run.bless.push(b.id); this.run.log = `Blessed: ${b.name}`; }
    // The first room comes in like the later ones (fading in, turning into place), then everyone walks in.
    DGROOM.swap = {t0: DGROOM.clock - DGROOM.swapTime * 500};
    const at = DGROOM.clock + DGROOM.swapTime * 500;
    this.busy = Math.max(DGROOM.walkIn(this.run.party, true, at), DGROOM.walkIn(this.run.enemies, false, at));
    save(); this.fill();
  },
  // Through one of the doorways to the next floor.
  go(room){
    const R = this.run; if(!R || !['cleared', 'event'].includes(R.phase) || !R.doors?.includes(room) || this.moving()) return;
    const C = this.C(), info = C.rooms[room], chest = R.phase === 'cleared';
    DGMAP.moved(R.floor, chest ? DGROOM.goneTime * 1000 : 0);   // (the map's marker hops on as the party walks out)
    R.exitAt = Math.max(0, R.doors.indexOf(room));   // (which way out the party takes)
    R.floor++; R.layout = this.layoutFor(R.floor); R.room = room; R.path[R.floor - 1] = room; R.doors = null; R.offer = null; R.blocked = {}; R.frozen = {}; R.burn = {}; R.slams = 0; R.secret = null; R.gearDone = false;
    R.burnHot = null; R.split = false; R.bossDone = false; R.stolen = 0; R.event = null; DGMOVES.newFloor(R);   // (bosses, event rooms and fight moves: see DGBOSS, DGEVENT, DGMOVES)
    R.hazard = ['fight', 'elite'].includes(room) && Math.random() < this.C().hazards.chance ? Object.keys(this.C().hazards.kinds)[randomInt(3)] : null; R.side = 'party'; R.next = 0;
    R.enemies = this.fights(room) ? this.enemiesFor(R.floor, room) : [];
    if(this.fights(room)){ R.phase = 'fight'; R.left = this.timeFor(room); R.log = room === 'boss' ? `The ${DGBOSS.of(R.floor).name}!` : room === 'fight' ? 'Enemies!' : `${info.name}!`; }
    else {
      // A room without a fight: what happens there.
      R.phase = 'event'; R.doors = this.doorsFor(R.floor + 1, R);
      const up = R.party.filter(m => this.hp(m) > 0);
      if(room === 'rest' && this.cursed('noRest')) R.log = 'Restless: no healing here';
      else if(room === 'rest'){ up.forEach(m => this.heal(m, Math.ceil(this.full(m) * info.heal))); R.log = 'Everyone rests and heals'; }
      if(room === 'trap'){
        up.forEach(m => this.setHp(m, Math.max(1, this.hp(m) - Math.ceil(this.full(m) * info.hurt))));
        R.bag.gold = Math.round(R.bag.gold * info.bag); R.log = 'Spikes! But the bag grows';
      }
      if(room === 'shrine'){ const left = C.blessings.filter(b => !R.bless.includes(b.id)); R.offer = left.length ? left[randomInt(left.length)].id : null; R.log = R.offer ? 'A blessing is offered' : 'It\'s quiet'; }
      if(room === 'merchant'){ const left = C.charms.filter(c => !this.data().charms[c.id] && !R.bag.charms.includes(c.id)); R.offer = left.length ? left[randomInt(left.length)].id : null; R.log = 'A merchant!'; }
      DGEVENT.enter(R, room);   // (puzzle and event rooms)
    }
    this.busy = DGROOM.nextFloor(R, chest);
    save(); this.fill();
  },
  leave(){
    const R = this.run; if(!R || R.phase === 'fight') return;
    if(R.phase !== 'lost'){
      S.gold += R.bag.gold; drawCounters();
      for(const [id, n] of Object.entries(R.bag.items)) gain(id, n);
      for(const id of R.bag.relics) RELICS.give(id);
      for(const id of R.bag.charms || []) this.data().charms[id] = true;
      DGEVENT.home(R);   // (a lost miner who came along joins you)
      const G = this.data().gear ||= {}; for(const id of R.bag.gear || []) G[id] = Math.min(this.C().gear.maxLevel, (G[id] || 0) + 1);   // (boss gear: new, or a level up)
      const Mk = this.C().marks;
      if(R.floor >= Mk.medalFloor) for(const m of R.party) if(this.hp(m) > 0){ const k = this.marks(m); k.medals = Math.min(Mk.medals, (k.medals || 0) + 1); }   // (got out alive, deep: a medal)
      const D = this.data(); if(!R.daily) D.best = Math.max(D.best, R.floor);
      this.remember(R, false);
      // The window shows them coming home with it (see homeFill): who's still standing, each carrying a chest,
      // and the loot shared out over the chests.
      const people = R.party.filter(m => this.hp(m) > 0).map(m => ({who: m.who, look: ROSTER.byId(m.who)?.look ?? 0, face: faceOf(ROSTER.byId(m.who))}));
      const loot = [{gold: R.bag.gold}, ...Object.entries(R.bag.items).map(([id, n]) => ({id, n})), ...R.bag.relics.map(relic => ({relic})), ...(R.bag.charms || []).map(charm => ({charm})), ...(R.bag.gear || []).map(gear => ({gear}))];
      const chests = people.map(() => []);
      loot.forEach((x, i) => chests[i % chests.length].push(x));
      this.home = {floor: R.floor, people, chests, started: false};
    }
    this.finish(); renderInventory(); save();
  },
  // The run's over: the Workers who fell are injured; a fallen miner gets up with 1 health.
  finish(){
    const R = this.run; if(!R) return;
    for(const m of R.party) if(this.hp(m) <= 0){ const i = this.at(m); if(i === 'miner') BOSS.hpMiner = 1; else if(i >= 0) HEALTH.injure(i); }
    for(const [id, n] of Object.entries(R.food || {})) if(n > 0) gain(id, n);   // (food not eaten comes back)
    this.run = null; renderInventory(); save(); this.fill();
  },
  // A floor's loot into the bag: gold × the risk multiplier (deeper = more) × gold bonuses; the item rolls once,
  // twice for an elite room or a boss. A boss also leaves a relic / charm / epic ticket; a treasure room a charm.
  loot(){
    const C = this.C(), R = this.run, B = R.bag, f = R.floor, add = (id, n = 1) => { B.items[id] = (B.items[id] || 0) + n; };
    const times = R.room === 'elite' ? C.rooms.elite.loot : R.room === 'boss' ? 2 : 1, more = 1 + this.cursed('loot');
    const roll = p => Math.random() < Math.min(0.95, p * more);   // (curses: every item more likely)
    B.gold += Math.round(C.gold * C.goldGrowth ** (f - 1) * this.bagMult(f) * (1 + this.mod('gold') + this.gifts('gold').reduce((n, m) => n + m.gold, 0) + (this.trait(f)?.gold || 0) + ASC.value('dgGold') / 100) * times * more);
    if(R.room === 'boss' && !R.gearDone){ const P = this.C().gear.pieces; (B.gear ||= []).push(P[randomInt(P.length)].id); R.gearDone = true; }   // (boss gear)
    if(R.room === 'boss') DGBOSS.beaten(R);   // (its own material)
    for(let k = 0; k < times; k++){
      if(roll(C.gemChance)) add(FINDS.gem().id);
      if(roll(C.gemChance / 2)) add(FINDS.gem().id);
      if(roll(C.geodeChance)) add('geode');
      if(roll(C.ticketChance)) add('workerTicket');
      if(roll(C.chestChance)) add('chest');
      for(const [id, n] of DROPS.roll('dungeon', roll)) add(id, n);   // (bombs, fish tickets: CFG.drops)
      if(f >= C.meteoriteFloor && roll(0.3)) add('meteorite');
      if(f >= C.relicFloor && roll(C.relicChance)) this.relic();
    }
    const newCharm = () => { const left = C.charms.filter(c => !this.data().charms[c.id] && !B.charms.includes(c.id)); if(!left.length) return false; B.charms.push(left[randomInt(left.length)].id); return true; };
    if(R.room === 'boss' && !this.relic() && !newCharm()) add('epicTicket');
    // (A beaten mimic: like a treasure room's guard.)
    if((R.room === 'treasure' || (R.room === 'mimic' && R.event?.state === 'fight')) && !newCharm()){ B.gold += Math.round(C.gold * C.goldGrowth ** (f - 1) * this.bagMult(f)); add(FINDS.gem().id); }
  },
  relic(){ const B = this.run.bag, left = RELICS.unfound().filter(r => !B.relics.includes(r.id)); if(!left.length) return false; B.relics.push(left[randomInt(left.length)].id); return true; },

  // ----- Between floors: the shrine, the merchant, food -----
  bless(yes){
    const R = this.run; if(!R || R.room !== 'shrine' || !R.offer) return;
    if(yes){ R.bag.gold -= Math.floor(R.bag.gold * this.C().rooms.shrine.cost); R.bless.push(R.offer); R.log = `Blessed: ${this.blessing(R.offer).name}`; }
    R.offer = null; save(); this.fill();
  },
  price(kind, id){ const M = this.C().merchant, f = 1 + M.priceGrowth * ((this.run?.floor || 1) - 1); return Math.round((kind === 'charm' ? M.charm : M.food[id]) * f); },
  buy(what){
    const R = this.run; if(!R || R.room !== 'merchant') return;
    const [kind, id] = what.split(':'), cost = this.price(kind, id);
    if(R.bag.gold < cost || (kind === 'charm' && R.offer !== id)) return;
    R.bag.gold -= cost;
    if(kind === 'charm'){ R.bag.charms.push(id); R.offer = null; } else if(R.food) R.food[id] = (R.food[id] || 0) + 1; else gain(id, 1);   // (food: into the run's food)
    renderInventory(); save(); this.fill();
  },
  // Tap a food in a run: it heals whoever of the party is worst off (still standing).
  eat(id){
    const R = this.run, heal = CFG.boss.heal[id], F = R?.food || S.inv; if(!R || !heal || this.cursed('noFood') || !(F[id] > 0)) return;   // (the food taken along; a run from before: the Inventory)
    const up = R.party.filter(m => this.hp(m) > 0 && this.hp(m) < this.full(m)); if(!up.length) return;
    const m = up.sort((a, b) => this.hp(a) / this.full(a) - this.hp(b) / this.full(b))[0];
    F[id]--; const got = this.heal(m, heal); DGROOM.pop(m, '+' + got, 'heal');
    renderInventory(); save(); this.fill();
  },

  // ----- Charms (worn outside a run) -----
  pickCharm(anchor, slot){
    const D = this.data(), now = D.worn[slot] || null;
    const owned = this.C().charms.filter(c => D.charms[c.id] && (c.id === now || !D.worn.includes(c.id)));
    const row = (c) => `<button class="poprow${(c?.id || null) === now ? ' on' : ''}" data-dgcharmset="${slot}:${c ? c.id : ''}"${(c?.id || null) === now ? ' disabled' : ''}>${c ? `<img alt="" src="${c.icon}"${iconSize(c)}>` : '<span class="noimg"></span>'}<span class="rtext"><b>${c ? esc(c.name) : 'No charm'}</b><small>${c ? esc(c.desc) : 'An empty slot'}</small></span></button>`;
    SLOTPOP.custom(anchor, 'Charm', `<div class="poplist popin">${row(null)}${owned.map(row).join('')}
      ${owned.length ? '' : '<div class="stub">Find charms in treasure rooms, from bosses and at merchants.</div>'}</div>`);
  },
  setCharm(v){ const [slot, id] = v.split(':'); if(this.run) return; this.data().worn[+slot] = id || null; SLOTPOP.close(); save(); this.fill(); this.openCharms(); },   // (back to the charm slots)

  // ----- The fight -----
  // A fight goes on only while the window is open (closed: paused, right where it was). One attack at a time,
  // every CFG.dungeon.tick seconds: first each of the party in turn (at a random enemy), then each enemy in turn
  // (mostly at the front row); each attack is a dash at the target (see DGROOM). The fast-forward button speeds
  // it all up (the fight and its animations).
  speeds: [1, 2, 4], speedNames: ['Normal', 'Fast', 'Super fast'],
  speed(){ return this.speeds[this.data().speed || 0] || 1; },
  moving(){ return DGROOM.clock < (this.busy || 0); },   // (walking between rooms)
  faster(){ const D = this.data(); D.speed = ((D.speed || 0) + 1) % this.speeds.length; save(); this.fill(); },
  step(dt){
    if(!this.open()) return;
    DGROOM.clock += dt * 1000 * this.speed();
    DGROOM.draw(); DGMAP.draw(); DGHALL.draw();
    const R = this.run;
    if(this.hidDoors && !this.moving()){ this.hidDoors = false; this.fill(); }   // (walked into the new room: now the choices)
    this.showTimer();
    if(!R || R.phase !== 'fight' || DGROOM.clock < this.busy || this.decide(R)) return;
    // The fight's timer runs down (once everyone has walked in); out of time, the party is beaten.
    if((R.left -= dt * this.speed()) <= 0){ R.left = 0; this.remember(R, true); R.phase = 'lost'; R.log = 'Out of time: the bag is lost'; BOSS.note('Out of time in the Dungeon', 'The loot is lost'); save(); this.fill(); return; }
    if((R.t -= dt * this.speed()) > 0) return;
    R.t = this.C().tick;
    // Whose go it is: the next one still standing on this side; nobody left on it, the other side's turn.
    const party = R.side !== 'foes', list = party ? R.party : R.enemies, up = a => party ? this.hp(a) > 0 : a.hp > 0;
    let k = R.next || 0;
    while(k < list.length && !up(list[k])) k++;
    if(k >= list.length){
      R.side = party ? 'foes' : 'party'; R.next = 0; R.t = 0;
      if(!party && R.hazard){ this.hazardRound(R); this.scarCheck(R); this.decide(R); this.fill(); }   // (a round over: the floor's hazard)
      return;
    }
    R.next = k + 1;
    if(party){
      const m = list[k];
      if(R.burn[m.who] > 0){ R.burn[m.who]--; const n = Math.max(1, Math.round(this.full(m) * (R.burnHot || this.C().traits.burn.burn))); this.setHp(m, Math.max(0, this.hp(m) - n)); DGROOM.pop(m, fmt(n), 'hurt'); }   // (burnHot: a burning carpet)
      if(R.frozen[m.who]){ delete R.frozen[m.who]; DGROOM.pop(m, 'FROZEN', 'block'); }
      else if(this.hp(m) > 0 && !DGMOVES.auto(R, m)) this.hit(m);   // (Auto moves: their fight move on their go, when it helps)
    } else {
      const e = list[k];
      if(e.dazed){ e.dazed = false; DGROOM.pop(e, 'DAZED', 'block'); this.decide(R); this.fill(); return; }   // (a fight move dazed it: it skips this go)
      if(this.is('regen') && e.hp < e.max){ const n = Math.round(e.max * this.trait().heal); e.hp = Math.min(e.max, e.hp + n); if(n) DGROOM.pop(e, '+' + fmt(n), 'heal'); }
      this.attack(e);
    }
    this.scarCheck(R);
    this.decide(R);
    this.fill();
  },
  // Anyone in the party who has just fallen: a scar (once a run each).
  scarCheck(R){
    const Mk = this.C().marks; R.scarred ||= {};
    for(const m of R.party) if(this.hp(m) <= 0 && !R.scarred[m.who]){ R.scarred[m.who] = true; const k = this.marks(m); k.scars = Math.min(Mk.scars, (k.scars || 0) + 1); }
  },
  // One of the party hits a random enemy (front row harder; a crit: more damage, a longer dash, a shake).
  hit(m){
    const R = this.run, left = R.enemies.filter(x => x.hp > 0), e = left[randomInt(left.length)]; if(!e) return;
    const i = this.at(m), Cc = CFG.combat.crit, Mk = this.C().marks, crit = Math.random() < Cc.chance + this.mod('crit') + this.scars(m) * Mk.scarCrit;
    const base = i === 'miner' ? tapDamage() * EQUIP.attack('miner') : EQUIP.attack(i);
    if(this.is('dodge') && Math.random() < this.trait().chance){ DGROOM.dash(m, e); return DGROOM.pop(e, 'MISS', 'block'); }   // (shadow slimes)
    const dmg = base * (1 + this.mod('atk') + this.medals(m) * Mk.medalAtk) * (m.row === 'back' ? 1 : this.C().rows.frontDamage) * (crit ? Cc.mult : 1) * (this.is('armored') ? 1 - this.trait().less : 1);
    const was = e.hp;
    e.hp -= dmg; DGROOM.dash(m, e, crit); DGROOM.pop(e, fmt(Math.max(1, Math.round(dmg))) + (crit ? '!' : ''), crit ? 'crit' : 'hit');
    if(e.boss) DGBOSS.hurt(R, e);   // (a boss may split)
    if(was > 0 && e.hp <= 0 && this.is('shards')){   // (a crystal slime bursts)
      const up = R.party.filter(x => this.hp(x) > 0), who = up[randomInt(up.length)];
      if(who) this.hurt(who, e.dmg * this.trait().hit);
    }
  },
  // An enemy hits one of the party (the front row more often), or the boss slams everyone now and then.
  attack(e){
    const R = this.run, C = this.C(), alive = R.party.filter(m => this.hp(m) > 0); if(!alive.length) return;
    if(e.boss && ++R.slams % C.boss.slamEvery === 0) return DGBOSS.special(R, e, alive);   // (its own special move)
    const front = alive.filter(m => m.row !== 'back'), w = m => front.length && m.row !== 'back' ? C.rows.frontHit : 1;
    let roll = Math.random() * alive.reduce((n, m) => n + w(m), 0), m = alive[0];
    for(const x of alive){ if((roll -= w(x)) <= 0){ m = x; break; } }
    m = DGMOVES.taunted(R, m);   // (someone taunting: they take it)
    DGROOM.dash(e, m);
    this.hurt(m, e.dmg);
    if(this.hp(m) > 0 && this.is('chill') && Math.random() < this.trait().chance) R.frozen[m.who] = true;
    if(this.hp(m) > 0 && this.is('burn')) R.burn[m.who] = this.trait().turns;
  },
  hurt(m, raw){
    const R = this.run, i = this.at(m);
    if(this.mod('block') && !R.blocked[m.who]){ R.blocked[m.who] = true; return DGROOM.pop(m, 'BLOCK', 'block'); }   // (the shield charm)
    if(R.shield?.[m.who]){ delete R.shield[m.who]; return DGROOM.pop(m, 'BLOCK', 'block'); }   // (a Shield wall move)
    const n = Math.max(1, Math.round(raw * DGMOVES.cut(R, m) * (1 + this.scars(m) * this.C().marks.scarHurt) * (1 - EQUIP.defence(i)) * (1 - Math.min(0.8, this.mod('def') + (R.barricade ? this.C().links.barricade.def : 0)))));
    this.setHp(m, Math.max(0, this.hp(m) - n)); DGROOM.pop(m, fmt(n), 'hurt');
    if(this.hp(m) > 0) BOSS.eat(i === 'miner' ? 'miner' : {get hp(){ return DUNGEON.hp(m); }, set hp(v){ DUNGEON.setHp(m, v); }}, this.full(m));
  },
  // Is the fight over? (All enemies down: cleared, loot in the bag, the next doorways. All the party down: lost.)
  decide(R){
    if(!R.enemies.some(e => e.hp > 0)){
      R.phase = 'cleared'; DGROOM.chestT = DGROOM.clock; DGROOM.sparks = []; this.loot();
      for(const id of this.ids()) WTRAITS.count(ROSTER.byId(id), 'floors');   // (see Dungeon diver)
      const h = this.mod('heal'); if(h) R.party.forEach(m => this.heal(m, Math.ceil(this.full(m) * h)));   // (the bandage charm)
      R.doors = this.doorsFor(R.floor + 1, R);
      R.log = R.room === 'boss' ? `The ${DGBOSS.name()} is beaten!` : R.room === 'mimic' ? 'The mimic is beaten!' : 'Cleared!';
      // (The forest camp's campfire: a hot meal after each boss.)
      if(R.room === 'boss' && FWORLD.level() >= 2){ const h = this.C().links.meal; R.party.forEach(m => this.heal(m, Math.ceil(this.full(m) * h))); R.log += ' A hot meal from the camp!'; }
      if(R.daily) this.dailyDone(R);
      else { this.milestone(R); const D = this.data(); D.best = Math.max(D.best, R.floor); D.runBest = Math.max(D.runBest || 0, R.floor); }
      if(!R.daily && ['fight', 'elite'].includes(R.room) && this.C().layouts[this.layout(R)][2][0] === '#' && Math.random() < this.C().secret.chance){ R.secret = 'closed'; R.log += ' A wall looks cracked...'; }
      tally('dungeonFloors'); buzz(30, 'drop'); save();
    }
    else if(!R.party.some(m => this.hp(m) > 0)){ this.remember(R, true); R.phase = 'lost'; R.log = 'Everyone is down: the bag is lost'; BOSS.note('Defeated in the Dungeon', 'The loot is lost'); save(); }
    else return false;
    this.fill(); return true;
  },

  // ----- The window -----
  fill(){
    if(!this.open()) return;
    this.title();
    const R = this.run, D = this.data(), C = this.C();
    const bar = (hp, max) => `<span class="cbar"><i style="width:${Math.max(0, hp / max * 100)}%"></i></span>`;
    const face = m => { const i = this.at(m); return i === 'miner' ? '<span class="dminer"></span>' : i >= 0 ? WORKERINFO.icon(i) : '<span class="noimg"></span>'; };
    // A party member's head on the room (bottom right): their picture, rarity and health. Tap one between floors
    // to move them to the front / back row (the back row sits a little lower).
    // In a fight, a Worker whose fight move is ready glows: tap to use it (see DGMOVES).
    const head = m => { const ready = DGMOVES.ready(R, m); return `<button class="dhd${this.hp(m) <= 0 ? ' down' : ''}${m.row === 'back' ? ' back' : ''}${ready ? ' ready' : ''}" data-dgrow="${m.who}" data-info="dgmark:${m.who}"${R?.phase === 'fight' && !ready ? ' disabled' : ''}>${face(m)}${bar(this.hp(m), this.full(m))}${this.medals(m) ? `<i class="dmedal">${this.medals(m)}</i>` : ''}</button>`; };
    // (The window's text is only redrawn when it changes; the room is one canvas that stays, see DGROOM.)
    const put = html => {
      if(html !== this.shown || !screenBody().querySelector('.dungeonwin')){ screenBody().innerHTML = html; this.shown = html; }
      for(const [sel, view] of [['.dscene', DGROOM.view()], ['.dhall', DGHALL.view()]]){
        const box = screenBody().querySelector(sel);
        if(box && !box.contains(view)) box.prepend(view);
      }
    };
    if(FULL.on) FULL.fit();   // (full screen: the room fits what's under it now)
    if(!R && this.home) return this.homeFill(put);
    if(!R){
      // The start screen (compact): the hallway, then one row of loadout tiles (charms, boss gear, curses: each
      // opens its own little window; the barricade switches on / off), the synergies, and Enter / Daily.
      // The hallway's top: the best floor and the next milestone (tap it for them all), or (looking at the hall of
      // fame) that run, with arrows either side.
      const FR = DGHALL.fame && (D.fame || [])[DGHALL.fame.place], next = this.nextMile();
      const fame = FR ? `<p class="dhead">#${DGHALL.fame.place + 1} · Floor ${FR.floor}${FR.lost ? ' (fell)' : ''}</p>
          <p class="dfameinfo">${esc(FR.names.join(', '))}${FR.curses ? `<br>${FR.curses} curse${FR.curses > 1 ? 's' : ''}` : ''}</p>
          <button class="darrow left" data-dgfame="-1" aria-label="Previous">&lt;</button><button class="darrow right" data-dgfame="1" aria-label="Next">&gt;</button>`
        : `<p class="dhead">Best floor ${D.best}</p><button class="dmile" data-dgmiles="1">${next ? `Next: F${next.floor} ${esc(next.name)}` : 'Every milestone reached'}</button>`;
      const bonus = this.cursed('loot'), day = this.today(), done = D.daily === day.key, B = C.links.barricade;
      const worn = D.worn.slice(0, this.slots()).map(id => this.charm(id)).filter(Boolean), gear = C.gear.pieces.filter(p => this.gearOf(p.id));
      const pic = (src, w = 9) => `<img alt="" src="${src}" style="width:calc(${w}*var(--sp))">`;
      const tile = (attrs, on, icons, label, badge = '') => `<button class="dtile${on ? ' on' : ''}" ${attrs}>${badge ? `<i class="dtbadge">${badge}</i>` : ''}<span class="dtic">${icons}</span><span>${label}</span></button>`;
      if(this.prep) return this.prepFill(put, tile, pic, worn, gear, bonus, B);
      put(`<div class="furnace dungeonwin">
        <div class="dhall">${fame}<button class="dfame${DGHALL.fame ? ' on' : ''}" data-dungeon="fame" aria-label="Hall of fame">FAME</button></div>
        <p class="sockinfo dsynline">Tap Enter to get ready: pick who comes, charms, gear and food.</p>
        <div class="ddoors">${UI.buy('dungeon', 'Enter', {value: 'enter', off: !(HEALTH.now('miner') > 0)})}
        <button class="buy" data-dungeon="daily" data-info="dgdaily"${HEALTH.now('miner') > 0 && !done ? '' : ' disabled'}><span>${done ? 'Daily done' : `Daily: F${day.floor}`}</span></button></div></div>`);
      return;
    }
    const coin = `<img class="coin" alt="gold" src="${CFG.coins.at(-1).icon || CFG.coins.at(-1).img}">`;
    const F = R.food || S.inv, foods = this.cursed('noFood') ? '' : Object.keys(CFG.boss.heal).filter(id => F[id] > 0)
      .map(id => `<button class="dfood" data-dgeat="${id}" data-info="item:${id}">${itemPic(id, F[id])}</button>`).join('');
    // Between floors: what the room offers and the two doorways (or leave).
    let between = '';
    // (Not while the party is still walking out and into the next room: tapping fast through the doorways
    // would show the next choices before the room is there.)
    this.hidDoors = (R.phase === 'cleared' || R.phase === 'event') && this.moving();
    if((R.phase === 'cleared' || R.phase === 'event') && !this.hidDoors){
      if(R.room === 'shrine' && R.offer){ const b = this.blessing(R.offer);
        between += `<p class="sockinfo">Blessing: <b>${esc(b.name)}</b> (${esc(b.desc)}) for ${money(Math.floor(R.bag.gold * C.rooms.shrine.cost))} gold</p>
          <div class="nestbtns">${UI.buy('dgbless', 'Accept', {value: 'yes'})}${UI.buy('dgbless', 'No', {value: 'no'})}</div>`; }
      if(R.room === 'merchant'){
        const offers = Object.keys(C.merchant.food).map(id => ['food', id, itemOf(id)?.name || id, itemPic(id, 1)]);
        if(R.offer){ const c = this.charm(R.offer); offers.push(['charm', R.offer, c.name, `<span class="tpic"><img alt="" src="${c.icon}"${iconSize(c, true)}></span>`]); }
        between += `<div class="dshop">${offers.map(([kind, id, name, pic]) => { const cost = this.price(kind, id);
          return `<button class="buy dbuy" data-dgbuy="${kind}:${id}"${R.bag.gold < cost ? ' disabled' : ''} data-info="${kind === 'charm' ? 'charm' : 'item'}:${id}" aria-label="${esc(name)}">${pic}<small>${coin}${money(cost)}</small></button>`; }).join('')}</div>`;
      }
      between += DGEVENT.html(R);   // (puzzle and event rooms)
      if(R.secret === 'closed') between += `<button class="buy wide dsecret" data-dgsecret="1" data-info="dgsecret"><span>Break the cracked wall</span></button>`;
      between += `<div class="ddoors">${(R.doors || []).map(id => `<button class="buy ddoor${id === 'boss' ? ' bossdoor' : ''}" data-dgdoor="${id}" data-info="dgroom:${id}"><span>${esc(C.rooms[id].name)}</span></button>`).join('')}</div>
        ${UI.buy('dungeon', 'Leave', {value: 'leave', wide: true})}`;
    }
    const sp = D.speed || 0;
    // The room, with on it: Map and speed (top corners), the floor (top), what's happening (bottom left), the
    // party's heads and the loot chest (bottom right).
    put(`<div class="furnace dungeonwin">
      <div class="dscene">
        <p class="dhead">${R.daily ? 'Daily<br>' : ''}${esc(this.theme().name)}${this.trait() ? ` <span data-info="trait:${this.trait().id}">(${esc(this.trait().name)})</span>` : ''}${this.hazard() ? `<br><span class="dhazard" data-info="hazard:${R.hazard}">${esc(this.hazard().name)}!</span>` : ''}${R.room === 'boss' ? `<br><span class="dbossname" data-info="dgboss:${DGBOSS.now().id}">${esc(DGBOSS.now().name)}</span>` : ''}<br><span class="dtimer"></span></p>
        ${R.daily ? '' : '<button class="dmapbtn" data-dgmap="1" data-info="dgmap">MAP</button>'}<button class="dspeed" data-dgspeed="1" data-info="dgspeed" aria-label="Speed: ${this.speedNames[sp]}">x${this.speeds[sp]}</button>
        ${R.party.some(m => DGMOVES.of(m)) ? `<button class="dauto${DGMOVES.autoOn() ? ' on' : ''}" data-dgmoves="1" data-info="dgauto" aria-label="Auto moves">AUTO</button>` : ''}
        <div class="dbottom"><p class="dlog">${esc(R.log)}</p><div class="dheads">${R.party.map(head).join('')}</div>
          <button class="dbag" data-dgbag="1" data-info="dgbag" aria-label="Loot"><img alt="" src="${SPRITES.chestClosed}"></button></div>
      </div>
      ${foods ? `<div class="dfoods">${foods}</div>` : ''}
      ${R.phase === 'lost' ? UI.buy('dungeon', 'Back out', {value: 'out', wide: true}) : between}</div>`);
  },
  // The getting-ready screen: a little stage with the party on it (the miner and the Workers picked, hopping), the
  // Workers to pick from, the loadout tiles (charms, boss gear, curses, barricade), the food to take, and Start.
  prepFill(put, tile, pic, worn, gear, bonus, B){
    const P = this.prep, D = this.data(), C = this.C(), party = this.partyFor(), size = this.partySize() - 1;
    const bar = (hp, max) => `<span class="cbar"><i style="width:${Math.max(0, hp / max * 100)}%"></i></span>`;
    const fig = (m, i) => { const w = m.who === 'miner' ? null : ROSTER.byId(m.who);
      return `<div class="dpf" style="--x:${(i + 1) / (party.length + 1) * 100}%;--d:${(i * 0.37) % 1.3}s">${w ? `<img class="dworker" alt="" data-look="${w.look ?? 0}" data-face="${faceOf(w)}">` : '<span class="dminer small"></span>'}<i class="dpshadow"></i></div>`; };
    const all = CREW.free('mine');
    const picks = all.map(i => { const w = CREW.at('mine', i), on = P.party.includes(w.id), down = HEALTH.now(i) <= 0;
      return `<button class="dpick${on ? ' on' : ''}" data-dgpick="${w.id}"${down ? ' disabled' : ''} aria-label="${esc(WORKERINFO.name('mine', i))}">${WORKERINFO.icon(i)}<small>${esc(WORKERINFO.name('mine', i))}</small>${bar(HEALTH.now(i), HEALTH.full(i))}</button>`; }).join('');
    const foods = Object.keys(CFG.boss.heal).filter(id => S.inv[id] > 0).sort((a, b) => CFG.boss.heal[b] - CFG.boss.heal[a]);
    const foodHtml = foods.map(id => { const n = P.food[id] || 0;
      return `<span class="dpfood${n ? ' on' : ''}"><span data-info="item:${id}">${itemPic(id, n)}</span><small>+${CFG.boss.heal[id]} hp · ${fmt(S.inv[id])}</small>
        <span class="dpfbtns"><button class="buy" data-dgfood="${id}:-1"${n ? '' : ' disabled'} aria-label="One less">-</button><button class="buy" data-dgfood="${id}:1"${n < S.inv[id] && this.foodTaken() < this.foodCap() ? '' : ' disabled'} aria-label="One more">+</button></span></span>`; }).join('');
    const day = P.daily ? this.today() : null;
    put(`<div class="furnace dungeonwin dprepwin">
      <p class="sockinfo wcap"><b>${P.daily ? `Daily challenge: floor ${day.floor}` : 'Get ready'}</b></p>
      <div class="dprep">${party.map(fig).join('')}</div>
      <p class="lhead">Workers ${party.length - 1}/${size}</p>
      ${all.length ? `<div class="dpicks">${picks}</div>` : '<p class="placenote">No free mine Workers: the miner goes alone</p>'}
      <p class="lhead">Gear</p>
      <div class="dtiles">
        ${tile('data-dgcharms="1" aria-label="Charms"', worn.length, worn.map(c => pic(c.icon)).join('') || '<span class="dtnone">-</span>', `Charms ${worn.length}/${this.slots()}`)}
        ${tile('data-dggear="1" aria-label="Boss gear"', gear.length, gear.slice(0, 3).map(p => pic(this.gearIcon(p))).join('') || '<span class="dtnone">-</span>', `Gear ${gear.length}/${C.gear.pieces.length}`)}
        ${tile('data-dgcurses="1" aria-label="Curses"', D.curses.length, pic(this.skullIcon(), 9) + (D.curses.length ? `<b>${D.curses.length}</b>` : ''), 'Curses', bonus ? `+${Math.round(bonus * 100)}%` : '')}
        ${tile(`data-dgbarr="1" data-info="dgbarr"${this.canBarricade() || D.barricade ? '' : ' disabled'}`, D.barricade, pic(itemOf(B.log)?.icon || ''), 'Barricade', D.barricade ? 'ON' : '')}
      </div>
      <p class="lhead">Food ${this.foodTaken()}/${this.foodCap()}</p>
      ${foods.length ? `<div class="dpfoods">${foodHtml}</div>` : '<p class="placenote">No cooked food: cook some to heal in the dungeon</p>'}
      <p class="sockinfo dsynline">Synergies: ${this.synLine(party)}</p>
      <div class="ddoors">${UI.buy('dungeon', 'Start', {value: 'start'})}${UI.buy('dungeon', 'Back', {value: 'back'})}</div></div>`);
    for(const img of screenBody().querySelectorAll('.dprep .dworker:not([src])')) workerPicture(+img.dataset.look, +img.dataset.face || 0).then(src => { img.src = src; });
  },
  // The chest on the room: what's in the bag so far (and this run's blessings), in a little window.
  openBag(anchor){
    const R = this.run; if(!R) return;
    const coin = `<img class="coin" alt="gold" src="${CFG.coins.at(-1).icon || CFG.coins.at(-1).img}">`;
    const items = Object.entries(R.bag.items).map(([id, n]) => itemPic(id, n)).join('')
      + R.bag.relics.map(id => { const r = CFG.relics.find(x => x.id === id); return r ? `<span class="tpic" title="${esc(r.name)}"><img alt="${esc(r.name)}" src="${r.icon}"${iconSize(r, true)}></span>` : ''; }).join('')
      + (R.bag.charms || []).map(id => { const c = this.charm(id); return `<span class="tpic" data-info="charm:${id}"><img alt="${esc(c.name)}" src="${c.icon}"${iconSize(c, true)}></span>`; }).join('');
    const blessed = R.bless.map(id => `<span class="dbless" data-info="bless:${id}">${esc(this.blessing(id).name)}</span>`).join('');
    SLOTPOP.custom(anchor, 'Loot', `<div class="dbagwin">
      <p class="placenote">Bag ×${this.bagMult().toFixed(1)} · ${coin} ${money(R.bag.gold)}</p>
      ${items ? `<div class="dbagitems">${items}</div>` : '<p class="placenote">Nothing else yet</p>'}
      ${blessed ? `<p class="placenote">Blessings: ${blessed}</p>` : ''}
      <p class="placenote">Synergies: ${this.synLine(R.party)}</p>${(R.bag.gear || []).length ? `<p class="placenote">Boss gear: ${R.bag.gear.map(id => esc(this.C().gear.pieces.find(p => p.id === id)?.name || id)).join(', ')}</p>` : ''}${R.barricade ? '<p class="placenote">Barricade: less damage this run</p>' : ''}
      ${R.curses.length ? `<p class="placenote">Curses: ${R.curses.map(id => esc(this.curse(id)?.name || id)).join(', ')} (loot +${Math.round(this.cursed('loot') * 100)}%)</p>` : ''}</div>`);
  },
  // Back home with the loot: the miner and the Workers still standing walk in (hopping) with a chest on top of
  // them and stop in the middle, evenly spaced. Then the chests open one by one, each showing its share of the
  // loot below, item by item. (The loot is already yours: closing the window early skips to the end.)
  home: null,
  homeFill(put){
    const H = this.home, n = H.people.length, coin = CFG.coins.at(-1).icon || CFG.coins.at(-1).img;
    const lootPic = x => x.gold != null ? `<span class="tpic"><img class="coin" alt="gold" src="${coin}"><small>${money(x.gold)}</small></span>`
      : x.relic ? (r => r ? `<span class="tpic" title="${esc(r.name)}"><img alt="${esc(r.name)}" src="${r.icon}"${iconSize(r, true)}></span>` : '')(CFG.relics.find(r => r.id === x.relic))
      : x.charm ? (c => c ? `<span class="tpic" title="${esc(c.name)}"><img alt="${esc(c.name)}" src="${c.icon}"${iconSize(c, true)}></span>` : '')(this.charm(x.charm))
      : x.gear ? (p => p ? `<span class="tpic" title="${esc(p.name)}"><img alt="${esc(p.name)}" src="${this.gearIcon(p)}" style="width:calc(11*var(--sp));height:auto;image-rendering:pixelated"></span>` : '')(this.C().gear.pieces.find(p => p.id === x.gear))
      : itemPic(x.id, x.n);
    const person = (p, i) => `<div class="dret" style="--x:${(i + 1) / (n + 1) * 100}%;--d:${i * 0.25}s">
        <div class="dbody"><img class="dchest" alt="" src="${SPRITES.chestClosed}">${p.who === 'miner' ? '<span class="dminer small"></span>' : `<img class="dworker" alt="" data-look="${p.look}" data-face="${p.face ?? 0}">`}</div>
        <div class="dloot">${H.chests[i].map(x => `<span class="dl">${lootPic(x)}</span>`).join('')}</div></div>`;
    put(`<div class="furnace dungeonwin"><p class="sockinfo wcap"><b>Back from floor ${H.floor}</b></p>
      <div class="dhome" style="height:calc(${62 + Math.max(...H.chests.map(c => c.length), 1) * 15}*var(--sp))">${H.people.map(person).join('')}</div>
      ${UI.buy('dungeon', 'Done', {value: 'done', wide: true})}</div>`);
    const box = screenBody().querySelector('.dhome');
    if(!box || box.dataset.on) return;
    box.dataset.on = 1;
    for(const img of box.querySelectorAll('.dworker')) workerPicture(+img.dataset.look, +img.dataset.face || 0).then(src => { img.src = src; });
    const rets = [...box.querySelectorAll('.dret')];
    const opened = r => { const c = r.querySelector('.dchest'); c.src = SPRITES.chestOpen; c.classList.add('open'); return c; };
    if(H.started){   // (seen before: straight to the end)
      box.classList.add('go', 'still');
      for(const r of rets){ opened(r); r.querySelectorAll('.dl').forEach(l => l.classList.add('on')); }
      return;
    }
    H.started = true;
    requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('go')));   // (walk in)
    const later = (s, f) => setTimeout(() => { if(box.isConnected) f(); }, s * 1000);
    let t = 1.7 + (n - 1) * 0.25 + 0.3;   // everyone in place
    rets.forEach(r => {
      later(t, () => { opened(r).classList.add('opening'); buzz(20, 'drop'); SPARKLE.on(r.querySelector('.dchest'), r.querySelector('.dbody')); });
      t += 0.45;
      r.querySelectorAll('.dl').forEach(l => { later(t, () => l.classList.add('on')); t += 0.3; });
      t += 0.2;
    });
  },
  done(){ this.home = null; this.fill(); },
  // The Map button: the whole map in a little window (see DGMAP).
  openMap(anchor){
    if(!this.run) return;
    SLOTPOP.custom(anchor, 'Map', '<div class="dmapbox"></div>');
    SLOTPOP.el?.querySelector('.dmapbox')?.appendChild(DGMAP.view());
    DGMAP.draw(); SLOTPOP.place();   // (sized again, now that the map is in it)
  },
};

// ===== THE DUNGEON IN THE LIST OF AREAS (see AREAS) =====
AREAS.add({id: 'dungeon', station: 'dungeon', show: () => DUNGEON.show(), step: dt => DUNGEON.step(dt)});
