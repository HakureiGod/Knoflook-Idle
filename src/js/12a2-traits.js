import {CFG} from './00-settings.js';
import {ROSTER, S, esc, fmt, randomInt, save} from './01-basics.js';
import {WORLD} from './01d-world.js';
import {BOSS} from './03-boss.js';
import {EQUIP} from './09-pond-tools-equipment.js';
import {pixelIcon, statHtml} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {EXPED} from './12-workers-expeditions.js';
import {CREW} from './12a-crew.js';
import {STAT_NAMES} from './12f-combat.js';
import {INBOX} from './12i-inbox.js';
import {DUNGEON} from './12m-dungeon.js';
import {OFFLINE} from './13-skills-offline.js';
import {render} from './14-ui-loop.js';
// ===== WORKER TRAITS (CFG.workerTraits; the plan is docs/worker-traits.md) =====
// Every Worker is born with one trait (traits.born in their record, see ROSTER), picked at random when they join;
// a Worker who rolls legendary on a ticket may get a rare one instead. On top of that they earn up to earnedMax
// traits (traits.earned) by doing one job a lot: each Worker counts what they've done (done in their record).
// A trait changes their five stats (everywhere, in one area, or only in a situation: night, the mine's layer, how
// big their crew is...) and maybe things that aren't stats (effects: expedition danger, axe wear, injuries, wages,
// bonus ore...). STATS.own adds the stats, so they count wherever their stats do: the mine (with their gear, see
// EQUIP.sum), the forest, stations, expeditions and fights. Effects are asked for where they matter (effect()).
export const WTRAITS = {
  C: () => CFG.workerTraits,
  hitter: null,        // (the Worker whose hit on a block is being dealt: see blockDrops)
  all(){ const C = this.C(); return this._all ||= [...C.born, ...C.rare, ...C.earned]; },
  get(id){ return this.all().find(t => t.id === id) || null; },
  of(w){ return this.get(w?.traits?.born); },
  // Every trait they have: born first, then earned.
  list(w){ const t = w?.traits; if(!t) return []; return [this.get(t.born), ...(t.earned || []).map(id => this.get(id))].filter(Boolean); },
  has(w, id){ return w?.traits?.born === id || !!w?.traits?.earned?.includes(id); },
  // A new Worker's traits. rarity: what they rolled on a ticket (legendary: maybe a rare trait).
  roll(rarity){
    const C = this.C(), B = rarity === 'legendary' && Math.random() < C.rareChance ? C.rare : C.born;
    return {born: B[randomInt(B.length)].id};
  },
  // Old saves (and a Worker whose trait is no longer in the settings): a trait each. Run on every load; it only
  // touches Workers without one. Earned traits no longer in the settings are dropped.
  migrate(){
    for(const w of S.workers || []){
      if(!this.of(w)) w.traits = {...(w.traits || {}), ...this.roll()};
      if(w.traits.earned) w.traits.earned = w.traits.earned.filter(id => this.C().earned.some(t => t.id === id));
      if(w.traits.offer && !this.get(w.traits.offer)) delete w.traits.offer;
    }
    S.traitClock ??= Date.now();
  },

  // ----- Where they are and who with -----
  // Worked out at most once per frame for everyone (STATS asks many times a frame): each Worker's place
  // ('mine', 'forest', 'bench', or a job: 'station', 'exped', 'dungeon', 'base', 'drill') and their crew (the ids
  // of everyone working with them, themself included).
  pretend: null,       // (while picking someone for a job: {place, n}, as if they were already there)
  groups(){
    let M = CREW.memo.get('wtraits'); if(M) return M;           // (kept with CREW's: for a frame, or until someone moves)
    M = new Map(); CREW.memo.set('wtraits', M); const put = (ids, place) => { const crew = ids.filter(id => !M.has(id) && ROSTER.byId(id)); for(const id of crew) M.set(id, {place, crew}); };
    for(const area of Object.keys(S.expeds || {})) for(const j of EXPED.jobs(area)) if(j) put(j.workers, 'exped');
    put(DUNGEON.ids(), 'dungeon');
    for(const id of Object.values(S.operators || {})) put([id], 'station');
    put(S.base?.builders || [], 'base');
    for(const id of S.riders || []) if(id != null) put([id], 'drill');
    for(const job of CREW.areas) put(ROSTER.list(job).filter(w => !w.injured || w.injured <= Date.now()).map(w => w.id), job);
    return M;
  },
  where(w){ return this.groups().get(w.id) || {place: w.job, crew: [w.id]}; },
  place(w){ return this.pretend?.place || this.where(w).place; },
  crewSize(w){ return this.pretend?.n || this.where(w).crew.length; },
  // Work out f() as if they were already at a job (place, crew size n): for the numbers shown when picking.
  as(place, n, f){
    this.pretend = {place, n}; EQUIP.memo.clear();
    try{ return f(); } finally { this.pretend = null; EQUIP.memo.clear(); }
  },
  night: () => WORLD.night() > 0.5,
  // Does a "when" situation hold for Worker w in area?
  fits(c, w, area){
    if(c.night != null && this.night() !== c.night) return false;
    if(c.area && c.area !== area) return false;
    if(c.place && this.place(w) !== c.place) return false;
    if((c.layerTo || c.layerFrom) && area !== 'mine') return false;
    if(c.layerTo && (S.layer || 1) > c.layerTo) return false;
    if(c.layerFrom && (S.layer || 1) < c.layerFrom) return false;
    if(c.alone && this.crewSize(w) > 1) return false;
    if(c.crewAtLeast && this.crewSize(w) < c.crewAtLeast) return false;
    if(c.rested && !((w.rested || 0) > Date.now())) return false;
    return true;
  },
  // One stat out of a set of changes ({atk: 10, all: 5}: all is attack, defence, speed and mining power).
  val: (m, stat) => m ? (m[stat] || 0) + (stat !== 'hp' ? m.all || 0 : 0) : 0,

  // What their traits add to one stat in an area ('mine', 'forest', 'bench'), right now.
  stat(w, area, stat){
    if(!w?.traits) return 0;
    let n = 0;
    for(const t of this.list(w)){
      n += this.val(t.mods, stat) + this.val(t.where?.[area], stat);
      if(t.when) for(const c of t.when) if(this.fits(c, w, area)) n += this.val(c.mods, stat);
      if(t.mates && stat !== 'hp') n += Math.min(t.mates.most, t.mates.each * (this.crewSize(w) - 1));
    }
    // A Born leader in their crew (not themself): everyone else works harder.
    if(stat !== 'hp' && !this.pretend) for(const id of this.where(w).crew) if(id !== w.id){ const o = ROSTER.byId(id); for(const t of this.list(o)) if(t.leads) n += t.leads; }
    return n;
  },
  // The total of one effect from their traits (a share: -0.4 = 40% less), e.g. effect(w, 'danger').
  effect(w, key){ let n = 0; for(const t of this.list(w)) n += t.effects?.[key] || 0; return n; },
  // The same, times: 1 + effect (never below 0).
  mult(w, key){ return Math.max(0, 1 + this.effect(w, key)); },

  // ----- Earned traits -----
  // Worker w did n more of "what" (blocks, trees, floors...): counted, and a trait earned when they reach one.
  count(w, what, n = 1){
    if(!w?.traits || !n) return;
    const D = w.done ||= {}; D[what] = (D[what] || 0) + n;
    for(const t of this.C().earned) if(t.count === what && D[what] >= t.at && !this.has(w, t.id) && !(w.traits.passed || []).includes(t.id) && w.traits.offer !== t.id) this.earn(w, t);
  },
  earn(w, t){
    const T = w.traits, E = T.earned ||= [];
    if(E.length < this.C().earnedMax){
      E.push(t.id);
      INBOX.add(`${w.name} has become: ${t.name}!`, `${t.desc}: ${this.effects(t)}.`, {icon: this.pics[t.id], iconW: 7, iconH: 7});
      if(!OFFLINE.quiet) BOSS.note(`${w.name}: ${t.name}!`, 'A new trait, earned');
    } else if(!T.offer){
      T.offer = t.id;                                         // (full: you choose, in the Inbox)
      INBOX.add(`${w.name} could become: ${t.name}`, `They already have ${this.C().earnedMax} earned traits. Choose in the Inbox.`, {icon: this.pics[t.id], iconW: 7, iconH: 7});
    }
    EQUIP.memo.clear(); save();
  },
  // Workers with an earned trait waiting for your choice (for the Inbox).
  offers(){ return ROSTER.all().filter(w => w.traits?.offer && this.get(w.traits.offer)); },
  // The choice: keep the new trait in place of one they have, or let it go. (Given up and let go: not offered again.)
  offerPop(id, anchor){
    const w = ROSTER.byId(+id), t = w && this.get(w.traits.offer); if(!t) return;
    const row = (v, title, note, pic = '') => `<button class="poprow" data-wtpick="${w.id}|${v}">${pic || '<span class="noimg"></span>'}<span class="rtext"><b>${esc(title)}</b><small>${esc(note)}</small></span></button>`;
    SLOTPOP.custom(anchor, `${w.name}: ${t.name}`, `<div class="poplist popin"><p class="sockinfo">${esc(t.desc)}: ${esc(this.effects(t))}.</p>
      ${(w.traits.earned || []).map(e => this.get(e)).filter(Boolean).map(e => row(e.id, 'Give up ' + e.name, this.effects(e), this.pic(e))).join('')}
      ${row('none', 'Let it go', 'Keep the traits they have')}</div>`);
  },
  decide(v){
    const [id, out] = v.split('|'), w = ROSTER.byId(+id), T = w?.traits; SLOTPOP.close();
    if(!T?.offer) return;
    const passed = T.passed ||= [];
    if(out === 'none') passed.push(T.offer);
    else { T.earned = (T.earned || []).map(e => e === out ? T.offer : e); passed.push(out); BOSS.note(`${w.name}: ${this.get(T.offer)?.name}!`, 'A new trait, kept'); }
    delete T.offer;
    EQUIP.memo.clear(); save(); INBOX.fill(); render();
  },
  // The earned trait they're closest to (not had, given up or waiting): [trait, how far, 0 to 1].
  next(w){
    const D = w.done || {}, T = w.traits || {};
    return this.C().earned.filter(t => !this.has(w, t.id) && !(T.passed || []).includes(t.id) && T.offer !== t.id)
      .map(t => [t, Math.min(1, (D[t.count] || 0) / t.at)]).sort((a, b) => b[1] - a[1])[0] || null;
  },
  countText(t, n){ const hours = /Sec$/.test(t.count); return `${fmt(Math.floor(hours ? n / 3600 : n))}/${fmt(hours ? t.at / 3600 : t.at)} ${this.C().counts[t.count]}`; },

  // Every second or so: time on the bench and running a station counts (the time away too, up to a day).
  tickT: 0,
  tick(dt){
    if((this.tickT += dt) < 1) return; this.tickT = 0;
    const now = Date.now(), sec = Math.min(86400, Math.max(0, (now - (S.traitClock || now)) / 1000)); S.traitClock = now;
    if(!sec) return;
    for(const w of ROSTER.list('bench')) this.count(w, 'benchSec', sec);
    for(const id of Object.values(S.operators || {})) this.count(ROSTER.byId(id), 'stationSec', sec);
  },
  // A Worker leaves the bench for work: Well rested counts from now.
  leftBench(w){ w.rested = Date.now() + this.C().restedHours * 3600000; },

  // ----- In words and pictures -----
  // What a trait does, in words (for holding it): "+2 HP, −10% speed, +15% mining power in the mine, at night...".
  effects(t){
    const name = k => k === 'all' ? 'all stats' : STAT_NAMES[k];
    const pct = v => `${v > 0 ? '+' : '−'}${Math.abs(v)}`;
    const one = (m, after = '') => Object.entries(m || {}).map(([k, v]) => `${pct(v)}${k === 'hp' ? ' ' : '% '}${name(k)}${after}`);
    const L = CFG.realms.names, when = c => [
      c.night === true ? ' at night' : c.night === false ? ' by day' : '',
      c.area ? ' in the ' + c.area : '',
      {station: ' running a station', exped: ' on an expedition', dungeon: ' in the Dungeon', base: ' building the Base'}[c.place] || '',
      c.layerTo ? ` in ${L.slice(0, c.layerTo).join(' and ')}` : '', c.layerFrom ? ` from ${L[c.layerFrom - 1]} down` : '',
      c.alone ? ' when alone' : '', c.crewAtLeast ? ` in a crew of ${c.crewAtLeast} or more` : '',
      c.rested ? ` for ${this.C().restedHours === 1 ? 'an hour' : this.C().restedHours + ' hours'} after the bench` : ''].join('');
    const fx = {danger: v => `expedition danger ${pct(Math.round(v * 100))}%`, axeWear: v => `axes wear ${Math.abs(Math.round(v * 100))}% ${v > 0 ? 'faster' : 'slower'}`,
                injury: v => `injury rest ${pct(Math.round(v * 100))}%`, wage: v => `Base wages ${pct(Math.round(v * 100))}%`,
                ore: v => `${Math.round(v * 100)}% chance of a bonus ore from each block`, luck: v => `chests and tickets from their blocks ${Math.round(v * 100)}% likelier`,
                heal: v => `heals ${Math.round(v * 100)}% more as a Medic`, slam: v => `raid slams on their crew ${pct(Math.round(v * 100))}%`};
    return [...one(t.mods), ...Object.entries(t.where || {}).flatMap(([area, m]) => one(m, ' in the ' + area)),
      ...(t.when || []).flatMap(c => one(c.mods, when(c))),
      ...(t.mates ? [`+${t.mates.each}% all stats for each other Worker in their crew (up to +${t.mates.most}%)`] : []),
      ...(t.leads ? [`+${t.leads}% all stats to everyone else in their crew`] : []),
      ...Object.entries(t.effects || {}).map(([k, v]) => fx[k]?.(v) || k)].join(', ');
  },
  // Hold a trait: what it is, what it does, and how it's earned.
  info(id){
    const t = this.get(id); if(!t) return null;
    const how = t.count ? ` Earned by ${fmt(/Sec$/.test(t.count) ? t.at / 3600 : t.at)} ${this.C().counts[t.count]}.` : t.rare ? ' A rare born trait.' : '';
    return [t.name, `${t.desc}: ${this.effects(t)}.${how}`];
  },
  // Their little pictures (drawn placeholders, 7×7 like the role pictures, until there are sprites).
  pics: Object.fromEntries(Object.entries({
    stout:       [['.OO.OO.', 'ORROROO', 'ORRRRRO', 'ORRRRRO', '.ORRRO.', '..ORO..', '...O...'], {R: '#e0303a'}],
    quickHands:  [['..OOOO.', '..OYYO.', '.OYYO..', 'OYYYYYO', 'OOOYYO.', '..OYO..', '..OO...'], {Y: '#ffd84a'}],
    brave:       [['...O...', '..ORO..', '.ORYRO.', '.ORYRO.', 'ORYYYRO', 'ORYYYRO', '.OOOOO.'], {R: '#e8641a', Y: '#ffc94a'}],
    steady:      [['.OOOOO.', 'OLLLGGO', 'OLGGGGO', 'OGGGGDO', 'OGGGDDO', 'OGDDDDO', '.OOOOO.'], {L: '#d8dce4', G: '#a0a4ac', D: '#6a6e78'}],
    mineRat:     [['...O...', '..OYO..', '.OOOOO.', '.OYWYO.', '.OYYYO.', '.OOOOO.', '..OOO..'], {Y: '#ffc94a', W: '#fff'}],
    treeHugger:  [['..OOO..', '.OGGGO.', 'OGGLGGO', 'OGGGGGO', '.OOBOO.', '..OBO..', '..OOO..'], {G: '#3a9a3a', L: '#7ad06a', B: '#8a5a2a'}],
    nightOwl:    [['..OOO..', '.OYYO..', 'OYYO...', 'OYYO...', 'OYYO...', '.OYYO..', '..OOO..'], {Y: '#f0e8a0'}],
    earlyBird:   [['...O...', '.O.Y.O.', '..YYY..', 'OYYYYYO', '..YYY..', '.O.Y.O.', '...O...'], {Y: '#ffb02a'}],
    careful:     [['.......', '.OOOOO.', 'OWWBWWO', 'OWBBBWO', 'OWWBWWO', '.OOOOO.', '.......'], {W: '#fff', B: '#3a6ad8'}],
    loner:       [['..OOO..', '..OSO..', '..OOO..', '.OSSSO.', '.OSSSO.', '..OSO..', '..O.O..'], {S: '#c8a07a'}],
    social:      [['.OOOOO.', 'OWWWWWO', 'OWOWOWO', 'OWWWWWO', '.OOOOO.', '..OO...', '..O....'], {W: '#fff'}],
    clumsy:      [['.OOOOO.', 'OGGOGGO', 'OGOGGGO', 'OGGOGGO', 'OGGGOGO', 'OGGOGGO', '.OOOOO.'], {G: '#d8dce4'}],
    hardy:       [['..OOO..', '..OGO..', 'OOOGOOO', 'OGGGGGO', 'OOOGOOO', '..OGO..', '..OOO..'], {G: '#5ac85a'}],
    greedy:      [['.OOOOO.', 'OYYYYYO', 'OYOOOYO', 'OYOYYYO', 'OYOOOYO', 'OYYYYYO', '.OOOOO.'], {Y: '#ffc94a'}],
    afraidDark:  [['...Y...', '..YRY..', '...O...', '..OWO..', '..OWO..', '..OWO..', '.OOOOO.'], {Y: '#ffe07a', R: '#e8641a', W: '#f4ecd8'}],
    goldenTouch: [['...O...', '..OYO..', 'OOOYOOO', 'OYYWYYO', '.OYYYO.', 'OYO.OYO', 'OO...OO'], {Y: '#ffc94a', W: '#fff6c0'}],
    lucky:       [['.OO.OO.', 'OGGOGGO', 'OGGGGGO', '.OGGGO.', 'OGGGGGO', 'OGGOGGO', '.OOBOO.'], {G: '#3ab04a', B: '#2a6a2a'}],
    bornLeader:  [['.......', 'O..O..O', 'OYOYOYO', 'OYYYYYO', 'OYRYRYO', 'OYYYYYO', 'OOOOOOO'], {Y: '#ffc94a', R: '#e0303a'}],
    oldHand:     [['OO...OO', 'OSO.OSO', '.OSOSO.', '..OWO..', '.OWOWO.', 'OWO.OWO', 'OO...OO'], {S: '#c8ccd4', W: '#9a5a2a'}],
    lumberjack:  [['.OOO...', 'OSSSO..', 'OSSWO..', '.OOWO..', '...OWO.', '....OWO', '.....OO'], {S: '#c8ccd4', W: '#9a5a2a'}],
    diver:       [['......O', '.....OO', '....OGO', '...OGGO', '..OGGGO', '.OGGGGO', 'OOOOOOO'], {G: '#8a8e98'}],
    survivor:    [['OO.....', 'ORRO...', 'ORRRO..', 'ORRO...', 'OO.....', 'O......', 'O......'], {R: '#e0303a'}],
    shieldWall:  [['OOOOOOO', 'OBBBBBO', 'OBLBBBO', 'OBBBBBO', '.OBBBO.', '..OBO..', '...O...'], {B: '#3a6ad8', L: '#8ab8ff'}],
    regular:     [['OOOOOOO', '.OYYYO.', '..OYO..', '...O...', '..OYO..', '.OYYYO.', 'OOOOOOO'], {Y: '#ffd84a'}],
    wellRested:  [['OOOOOOO', 'OBBBBBO', 'OOOOBOO', '..OBO..', 'OOBOOOO', 'OBBBBBO', 'OOOOOOO'], {B: '#8ab8ff'}],
    fieldMedic:  [['.OOOOO.', 'OWWGWWO', 'OWWGWWO', 'OGGGGGO', 'OWWGWWO', 'OWWGWWO', '.OOOOO.'], {W: '#fff', G: '#3ab04a'}],
  }).map(([id, [rows, pal]]) => [id, pixelIcon(rows, {O: '#000', ...pal}, true)])),
  pic(t){ const src = this.pics[t.id]; return src ? `<img class="rolepic" alt="" src="${src}" style="width:calc(7*var(--sp));height:calc(7*var(--sp))">` : ''; },
  // One trait as a chip: picture, name and the always-on stats it changes (in stat pictures; an area's after the
  // area's name). Hold it: everything it does, in words.
  chip(t){
    const stats = m => Object.entries(m || {}).filter(([k]) => STAT_NAMES[k]).map(([k, v]) => statHtml(k, v)).join('');
    const where = Object.entries(t.where || {}).map(([area, m]) => `<span class="stat"><small>${area === 'mine' ? 'Mine' : 'Forest'}</small></span>${stats(m)}`).join('');
    const s = stats(t.mods) + where;
    return `<div class="wtrait${t.rare ? ' rare' : ''}${t.count ? ' earned' : ''}" data-info="wtrait:${t.id}">${this.pic(t)}<b>${esc(t.name)}</b>${s ? `<span class="stats">${s}</span>` : ''}</div>`;
  },
  // Their traits for their window and the recruit window (full: with the earned ones and the next one to earn).
  html(w, full = true){
    const L = full ? this.list(w) : [this.of(w)].filter(Boolean); if(!L.length) return '';
    const nx = full && this.next(w);
    return L.map(t => this.chip(t)).join('') + (nx ? `<p class="wtnext" data-info="wtrait:${nx[0].id}">Next: ${esc(nx[0].name)} · ${this.countText(nx[0], (w.done || {})[nx[0].count] || 0)}</p>` : '');
  },
};
