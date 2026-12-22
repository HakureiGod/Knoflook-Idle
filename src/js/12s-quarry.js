import {CFG, SPRITES} from './00-settings.js';
import {$, S, esc, faceOf, fmt, gain, money, randomInt, save, tally} from './01-basics.js';
import {AREAS} from './01c-areas.js';
import {WORLD} from './01d-world.js';
import {M, buzz} from './02-mine.js';
import {BOSS} from './03-boss.js';
import {drawCounters} from './04-movement.js';
import {WORKERS} from './05-mine-helpers.js';
import {renderInventory, screenBody} from './06-upgrades-inventory-shop.js';
import {FULL, SCREEN} from './07-windows.js';
import {UI} from './07a-ui-kit.js';
import {FOREST} from './08-forest.js';
import {POND} from './08c-pond.js';
import {FWORLD, fwArt} from './08d-forest-world.js';
import {EQUIP, PLACES} from './09-pond-tools-equipment.js';
import {BENCH} from './09c-bench.js';
import {iconSize, itemOf, make} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {DROPS} from './12-chests.js';
import {workerPicture} from './12-gacha.js';
import {WORKERINFO} from './12-workers.js';
import {CREW} from './12a-crew.js';
import {STATS} from './12f-combat.js';
import {INBOX} from './12i-inbox.js';
import {DGROOM} from './12l-dungeon-room.js';
import {RAID} from './12q-raid.js';
import {BLOB3D} from './12r-lowpoly-blob.js';
import {VIEW3D} from './12r0-view3d.js';
import {OFFLINE, SKILLS, minerHp} from './13-skills-offline.js';
import {MSG} from './13a-messages.js';
import {SHEET, render} from './14-ui-loop.js';
// ===== THE MOUNTAIN QUARRY (CFG.quarry): A 3D LEDGE IN A WINDOW =====
// Like the Hunting grounds: the miner (the low-poly blob) on a ledge of the mountain, seen from behind and above,
// with the peaks on the skyline. Rocks stand about: tap one to walk over and break it (strikes by themselves once
// close; every tap is one more strike). Broken rocks drop stone (and, from veins, minerals) that hops out and flies
// to the miner, give Quarrying xp and fill the ledge's boss bar. A full bar: summon the ledge's boss; beat it to
// open the next ledge up. The quarry crew (Workers sent here from the mine or forest) cut stone into the cart by
// themselves, also while you're away; tap the cart to empty it.
// The quarry has its own health (the miner's full health; the mine's fights don't touch it): only the boss hurts it,
// and it comes back by itself out of fights. The crew's stone fills the boss bar too.
// Saved: S.quarry = {ledge, beaten: [ledge ids], bar: {ledge id: 0-1}, crew: [Worker ids], cart, cartClock, cartPart,
// hp (null: full), hpAt (when it was last hurt or the fight ended), blast (charges), blastPart, yard: {building: level}}.
// The quarry yard (CFG.quarry.yard): a rail line, crane, blasting shed and bunkhouse beside the cart, built up with
// stone (Yard button, or tap one): a bigger cart, a faster crew, more blasts, more crew.
// Active play (CFG.quarry.weak/blast/slam): tap a rock's glint (its weak spot) for big hits and a combo, finish it
// there for a clean cut (more drops); breaking rocks fills blasting charges (break everything in view); the boss
// winds up its slams (a red ring) so you can tap the ground to step out.
// Rocks, the cart, the bosses and the card are placeholder pixel art drawn here (QUARRY_PICS), until you draw them.

const QUARRY_PICS = (() => {
  const O = '#1a1410';
  // Rows padded to the widest one (so a shape can be typed loosely).
  const art = (rows, pal) => { const w = Math.max(...rows.map(r => r.length)); return fwArt(rows.map(r => r.padEnd(w, '.')), pal); };
  const boulder = ['.....OOOOO......', '...OOLLLMMOO....', '..OLLLMMMMMDO...', '.OLLMMMMMMMDDO..', '.OLMMMMMMMMDDOO.', 'OLMMMMMMMMDDDDDO',
    'OMMMMMMMMDDDDDDO', 'OMMMMMMMDDDDDDDO', 'ODMMMMDDDDDDDDDO', '.ODDDDDDDDDDDDO.', '..OOOOOOOOOOOO..'];
  const block = ['...OOOOOOOOOOO..', '..OLLLLLLLLLLLO.', '.OLLLLLLLLLLLOMO', 'OOOOOOOOOOOOOMMO', 'OMMMMMMMMMMMODMO', 'OMMMMDMMMMMMODDO',
    'OMMMMMMMMMDMODDO', 'OMMDMMMMMMMMODDO', 'OMMMMMMMMMMMODDO', 'OMMMMMMMDMMMODO.', 'OMMMMMMMMMMMOO..', 'OOOOOOOOOOOOO...'];
  // A vein: the boulder with the mineral's crystals poking out (A, B, C: its light, main and dark).
  const vein = ['.....OOOOO......', '...OOLLLMMOO....', '..OLLAOMMMMDO...', '.OLLABOMMOMDDO..', '.OLMOCOMMOAODOO.', 'OLMMMMMMOABODDDO',
    'OMMOOMMMOBCODDDO', 'OMOAOMMMMOODDDDO', 'ODOBCODDDDDDDDDO', '.ODOODDDDDDDDDO.', '..OOOOOOOOOOOO..'];
  const rocks = {};
  for(const k of CFG.quarry.rocks){
    const st = CFG.stone.find(x => x.id === k.stone), [dark, main, light] = st.colors;
    const pal = {O, L: light, M: main, D: dark};
    let pic;
    if(k.vein){ const [md, mm, ml] = CFG.stone.find(x => x.id === k.vein).colors; pic = art(vein, {...pal, A: ml, B: mm, C: md}); }
    else pic = art(k.id === 'boulder' ? boulder : block, pal);
    // The same rock cracked (once it's down to half its health): dark zigzags from the top.
    const cracked = document.createElement('canvas'); cracked.width = pic.width; cracked.height = pic.height;
    const g = cracked.getContext('2d'); g.drawImage(pic, 0, 0); g.fillStyle = O;
    for(const [x, y] of [[6, 1], [7, 2], [7, 3], [6, 4], [6, 5], [7, 6], [8, 7], [11, 3], [12, 4], [11, 5], [12, 6]]) g.fillRect(x, y, 1, 1);
    rocks[k.id] = [pic, cracked];
  }
  // The stone cart (empty, and with stones in it).
  const cartRows = ['OOOOOOOOOOOOOOOO', 'OWWWWWWWWWWWWWWO', 'OWBWWWWWWWWWWBWO', 'OWWWWWWWWWWWWWWO', '.OOOOOOOOOOOOOO.', '..OKO......OKO..', '...O........O...'];
  const cartPal = {O, W: '#8a5a2a', B: '#c8ccd4', K: '#5a5f69', S: '#9a8682', L: '#c8b4ae'};
  const cart = art(['................', '................', '................', ...cartRows], cartPal);
  const cartFull = art(['.....OOO.OO.....', '...OOSLSOSLOO...', '..OSSSSSSSSSSO..', ...cartRows], cartPal);
  // A boss: a big stone golem, in the boss's colours ([dark, main, light, eyes]).
  const golemRows = ['......OOOOOOOOO', '.....OLLLLMMMMDO', '....OLLMMMMMMMDDO', '....OLMEEMMEEMMDO', '....OLMEEMMEEMDDO', '....OMMMMMMMMMDDO',
    '.....OMMOOOOMMDO', '..OOOOOMMMMMMDOOOOO', '.OLLLOOMMMMMMDOOMMDO', 'OLLMMDOMMMMMMMDOMMDDO', 'OLMMMDOLMMMMMMDOMMDDO', 'OLMMMDOLMMMMMMDOMMDDO',
    'OMMMDDOLMMMMMMDOMDDDO', '.OMMDO.OLMMMMMDO.OMDO', '.OMMDO.OMMMMMMDO.OMDO', '.ODDDO.OMMMMMDDO.ODDO', '..OOO..OMMMDDDDO..OO', '.......OMMOOMMDO',
    '......OLMDO.OMMDO', '......OMMDO.OMMDO', '.....OOMDDO.OMDDOO', '.....OOOOOO.OOOOOO'];
  const golem = ([D, M, L, E]) => art(golemRows, {O, D, M, L, E});
  // A small quarry pick for the crew to swing.
  const pick = art(['.OOOOO.', 'OLMMMDO', 'OO.H.OO', '...H...', '...H...', '...H...'], {O, L: '#d3d9df', M: '#9aa3ad', D: '#4d545c', H: '#8a5a2a'});
  // The card on the Surface tab (15 × 24): a snowy peak with a pick in front.
  const card = art(['...............', '...............', '...............', '.......O.......', '......OWO......', '.....OWWWO.....', '....OWWSWWO....',
    '....OSWSSSO..O.', '...OSMSMMSMOOWO', '...OMMMMMMMOWWO', '..OMMMDMMMMOSMO', '..OMMDDDMMMMOMO', '.OMMDDDDDMMMMOO', '.OMDDDDDDDMMMMO', 'OMMDDDDDDDDMMMO',
    'OMDDDDDDDDDDMMO', 'ODDDDDDDDDDDDDO', 'OOOOOOOOOOOOOOO', ...Array(6).fill('')], {O: '#000', W: '#ffffff', S: '#c8d4e4', M: '#8a8a96', D: '#5a5a66'});
  // The quarry yard's buildings: a crane, the blasting shed, the bunkhouse, and a rail tie (laid in a line).
  const wood = {O, W: '#a8703f', w: '#7a4b26', S: '#5a5f69', R: '#d9c9a0', K: '#9aa3ad'};
  const crane = art(['..........OOOOOOOOOOOOOO', '..........OWWWWWWWWWWWWO', '..........OwwwwwwwwwwwwO', '..........OOWOOOOOOOOROO', '...........OWO......R', '...........OWO......R',
    '...........OWO......R', '...........OWO.....OKO', '...........OWO.....OKKO', '...........OWO......OO', '...........OWO', '..........OWWWO', '.........OWOWOWO', '........OWO.OWO.WO',
    '.......OWO..OWO..WO', '......OOOOOOOOOOOOOO', '......OSSSSSSSSSSSSO', '......OOOOOOOOOOOOOO'], wood);
  const shed = art(['....OOOOOOOOOOOO', '...ORRRRRRRRRRRRO', '..ORRRRRRRRRRRRRRO', '.ORRRRRRRRRRRRRRRRO', 'OOOOOOOOOOOOOOOOOOOO', '.OWWWWWWWWWWWWWWWWO',
    '.OWwWWOOOOOOWWWwWWO', '.OWWWWODDDDOWWWWWWO', '.OWwWWODDDDOWOOOOWO', '.OWWWWODDDDOWOTTOWO', '.OWWWWODDKDOWOTTOWO', '.OWWWWODDDDOWOOOOWO', '.OOOOOOOOOOOOOOOOOO'],
    {O, R: '#b83a2a', W: '#a8703f', w: '#7a4b26', D: '#4a2c14', K: '#ffd84a', T: '#ff4a2a'});
  const bunk = art(['..............OO', '.....OOOOOOOOOOSO', '....OGGGGGGGGGGSGO', '...OGGGGGGGGGGGGGGO', '..OGGGGGGGGGGGGGGGGO', '.OGGGGGGGGGGGGGGGGGGO',
    'OOOOOOOOOOOOOOOOOOOOOO', '.OLLLLLLLLLLLLLLLLLLO', '.OllllllllllllllllllO', '.OLLOOOOLLLLLLOOOOLLO', '.OllOYYOllOOOllOYYOlO', '.OLLOYYOLLODDOLOYYOLO',
    '.OllOOOOllODDOlOOOOlO', '.OLLLLLLLLODDOLLLLLLO', '.OOOOOOOOOOOOOOOOOOOO'], {O, G: '#5a4a3a', S: '#7a7f89', L: '#a8703f', l: '#7a4b26', Y: '#ffd86a', D: '#4a2c14'});
  const tie = art(['OOOOOOOOOOOOOO', 'OKOWWWWWWWWOKO', 'OOOOOOOOOOOOOO'], wood);
  return {rocks, cart, cartFull, golem, pick, card, crane, shed, bunk, tie};
})();
// The Quarry's card on the Surface tab.
{ const st = CFG.stations.find(x => x.id === 'quarry'); if(st) st.icon = QUARRY_PICS.card.toDataURL(); }

export const QUARRY = {
  W: 184, H: 150, size0: {W: 184, H: 150}, T: 16,
  camBack: 100, camEye: 58, camPitch: 0.36, camF: 150, fog: 20 * 16,
  canvas: null, g: null, img: null, cam: null,
  me: {x: 0, y: 40, walk: 0, z: 0, face: Math.PI, faceTo: Math.PI, lunge: 0},
  goal: null, target: null, rocks: [], drops: [], pops: [], hits: [], combo: 0, comboAt: 0, msg: null, spawnT: 0, strikeT: 0, crewT: 0, tapAt: 0, boss: null,
  pics: {}, workerImgs: new Map(),
  cartAt: {x: -52, y: 30},

  C: () => CFG.quarry,
  owns: () => !!S.shop.quarry,
  data(){
    const D = S.quarry ||= {};
    D.ledge ||= 'foothills'; D.beaten ||= []; D.bar ||= {}; D.crew ||= []; D.cart ??= 0; D.cartClock ??= Date.now(); D.cartPart ??= 0; D.hp ??= null; D.hpAt ??= Date.now(); D.blast ??= 0; D.blastPart ??= 0; D.yard ||= {};
    return D;
  },
  ledges: () => CFG.quarry.ledges,
  // A ledge is open at its Quarrying level, once the boss of the ledge below is beaten.
  ledgeOpen(L){ const k = this.ledges().indexOf(L); return SKILLS.level('quarrying') >= L.level && (k <= 0 || this.data().beaten.includes(this.ledges()[k - 1].id)); },
  ledge(){ const L = this.ledges().find(x => x.id === this.data().ledge); return L && this.ledgeOpen(L) ? L : this.ledges()[0]; },
  rockKind(id){ return this.C().rocks.find(k => k.id === id); },
  // The quarry's health: back by heal × full a second since it was last hurt (not during a fight).
  fullHp: () => minerHp(),
  hp(){
    const D = this.data(), full = this.fullHp(); if(D.hp == null) return full;
    if(this.boss) return D.hp;
    const v = D.hp + Math.max(0, Date.now() - D.hpAt) / 1000 * this.C().heal * full;
    if(v >= full){ D.hp = null; return full; }
    return v;
  },
  // Not yet back to full health: the boss can't be called (rocks can always be broken).
  hurt(){ return this.hp() < this.fullHp(); },
  open(){ return SCREEN.current === 'quarry'; },
  // The best quarry pick you have and may use (or none).
  pick(){ const lv = SKILLS.level('quarrying'); return CFG.smithing.filter(t => t.shape === 'pick' && S.inv[t.id] > 0 && (t.qLevel || 1) <= lv).sort((a, b) => b.cut - a.cut)[0] || null; },
  // One strike: (1 + Quarrying level × perLevel) × the pick's cut.
  strikeDmg(){ return (1 + SKILLS.level('quarrying') * this.C().perLevel) * (this.pick()?.cut || 1); },

  // ----- The quarry yard (CFG.quarry.yard) -----
  Y: () => CFG.quarry.yard,
  ylv(id){ return this.data().yard[id] || 0; },
  yNext(id){ return this.Y()[id].levels[this.ylv(id)] || null; },
  canBuild(id){ const L = this.yNext(id); return !!L && SKILLS.level('quarrying') >= L.level && Object.entries(L.needs).every(([it, n]) => (S.inv[it] || 0) >= n); },
  railsMax(){ return this.ylv('rails') >= this.Y().rails.levels.length; },
  maxCrew(){ return this.C().crew.max + this.ylv('bunk') * this.Y().bunk.per; },
  blastMax(){ return this.C().blast.max + this.ylv('shed') * this.Y().shed.per; },
  blastEvery(){ return Math.max(1, this.C().blast.every - this.ylv('shed') * this.Y().shed.drop); },
  // What a building does at level lv, in a few words.
  yardText(id, lv){
    const Y = this.Y(), B = Y[id]; if(!lv) return B.says;
    if(id === 'rails') return `the cart holds ${Math.round((1 + lv * B.per) * 100)}%` + (lv >= B.levels.length ? ', empties itself when full' : '');
    if(id === 'crane') return `the crew cuts ${Math.round(lv * B.per * 100)}% faster`;
    if(id === 'shed') return `+${lv * B.per} blasting charge${lv * B.per === 1 ? '' : 's'}, one every ${Math.max(1, this.C().blast.every - lv * B.drop)} rocks`;
    return `+${lv * B.per} crew (${this.C().crew.max + lv * B.per} in all)`;
  },
  needsHtml(L){ return Object.entries(L.needs).map(([id, n]) => { const it = itemOf(id), have = S.inv[id] || 0;
    return `<div class="bneed${have >= n ? ' done' : ''}"><img alt="" src="${it?.icon || ''}"${it ? iconSize(it) : ''}><span>${esc(it?.name || id)}</span><small>${fmt(Math.min(have, n))}/${fmt(n)}</small></div>`; }).join(''); },
  openYard(anchor){
    if(!anchor) return; this.yardAnchor = anchor;
    const lvq = SKILLS.level('quarrying');
    const parts = Object.entries(this.Y()).map(([id, B]) => {
      const lv = this.ylv(id), L = this.yNext(id), max = B.levels.length;
      const now = lv ? `<small>Now: ${esc(this.yardText(id, lv))}</small>` : `<small>${esc(B.says)}</small>`;
      const nxt = L ? `<small>${lv ? 'Next' : 'Built'}: ${esc(this.yardText(id, lv + 1))}</small>` : '';
      const body = !L ? '<small>Fully built</small>' : `<small>Needs <span class="${lvq >= L.level ? 'ok' : 'no'}">Quarrying ${L.level}</span></small><div class="bneeds">${this.needsHtml(L)}</div>`
        + UI.buy('qyardbuild', lv ? `Build level ${lv + 1}` : 'Build', {value: id, off: !this.canBuild(id), wide: true});
      return `<div class="bpart${!L ? ' built' : ' now'}"><b>${esc(B.name)} <small>${lv}/${max}</small></b>${now}${nxt}${body}</div>`;
    }).join('');
    SLOTPOP.custom(anchor, 'Quarry yard', `<div class="poplist popin">${parts}</div>`);
  },
  build(id){
    const B = this.Y()[id]; if(!B || !this.canBuild(id)) return;
    this.cartUpdate();                                       // (what was cut so far counts at the old speed)
    const L = this.yNext(id);
    for(const [it, n] of Object.entries(L.needs)) S.inv[it] -= n;
    const D = this.data(); D.yard[id] = this.ylv(id) + 1;
    const lv = D.yard[id];
    BOSS.note(`${B.name} ${lv > 1 ? 'level ' + lv : 'built'}!`, this.yardText(id, lv));
    INBOX.add(`${B.name} ${lv > 1 ? 'level ' + lv : 'built'}`, this.yardText(id, lv));
    buzz(60, 'drop'); save(); renderInventory(); this.hud(); this.openYard(this.yardAnchor);
  },

  // ----- The crew (Workers sent here: busy everywhere else, see CREW.busy) -----
  ids(){ return S.quarry?.crew || []; },
  crew(){ return this.ids().map(id => ({id, ...CREW.where(id)})).filter(c => c.area && c.i >= 0); },
  forget(id){ if(S.quarry?.crew) S.quarry.crew = S.quarry.crew.filter(x => x !== id); },
  cartCap(){ return Math.round(this.crew().length * this.C().crew.cap * (1 + this.ylv('rails') * this.Y().rails.per)); },
  // Time passing (also while away): each crew Worker cuts a stone every "every" seconds (faster with power).
  cartUpdate(){
    if(!this.owns() || !S.quarry) return;
    const D = this.data(), now = Date.now(), team = this.crew(), C = this.C().crew;
    const secs = Math.max(0, (now - D.cartClock) / 1000); D.cartClock = now;
    const auto = this.railsMax();                            // (the last rail level: the cart empties itself when full)
    if(!team.length || (!auto && D.cart >= this.cartCap())){ D.cartPart = 0; return; }   // (nobody cutting, or the cart is full)
    const crane = 1 + this.ylv('crane') * this.Y().crane.per;
    const rate = team.reduce((n, c) => n + (1 + Math.max(-50, STATS.of(c.area, c.i, 'power')) / 100) / C.every, 0) * crane;
    D.cartPart += secs * rate;
    const whole = Math.floor(D.cartPart);
    if(whole > 0){
      const n = auto ? whole : Math.min(this.cartCap(), D.cart + whole) - D.cart; D.cart += n; D.cartPart -= whole;
      const L = this.ledge(); D.bar[L.id] = Math.min(1, (D.bar[L.id] || 0) + n * C.barPer);   // (their stone fills the boss bar too)
    }
    if(auto && D.cart >= this.cartCap()) this.collect(true);
    else if(D.cart >= this.cartCap()) D.cartPart = 0;
  },
  // Empty the cart: each stone is cut from one of the ledge's rocks (a vein's mineral half the time), with xp.
  collect(auto = false){
    if(!auto) this.cartUpdate();
    const D = this.data(), n = D.cart; if(!n) return;
    const L = this.ledge(), got = {};
    let xp = 0;
    for(let k = 0; k < n; k++){
      const R = this.rockKind(this.roll(L));
      const id = R.vein && Math.random() < 0.5 ? R.vein : R.stone;
      got[id] = (got[id] || 0) + 1; xp += R.xp * this.C().crew.xp;
    }
    for(const [id, m] of Object.entries(got)) gain(id, m);
    D.cart = 0; SKILLS.add('quarrying', xp); tally('quarry', n);
    renderInventory(); save();
    if(auto){ if(this.open()) this.say('CART EMPTIED', '#c8b4ae'); this.hud(); return; }
    buzz(25, 'drop');
    MSG.tip('Cart emptied', Object.entries(got).map(([id, m]) => `${m} ${itemOf(id).name}`).join(', '), {good: true});
    this.hud(); SLOTPOP.close();
  },
  roll(L){ const total = L.rocks.reduce((n, [, w]) => n + w, 0); let r = Math.random() * total; for(const [id, w] of L.rocks){ if((r -= w) < 0) return id; } return L.rocks[0][0]; },
  openCrew(anchor){
    if(!anchor) return;
    this.crewAnchor = anchor; this.cartUpdate();
    const D = this.data(), team = this.crew(), ids = this.ids();
    const rows = ['mine', 'forest'].map(a => { const n = CREW.count(a); if(!n) return '';
      return `<p class="sockinfo">${esc(BENCH.areaName(a))}</p>` + WORKERINFO.byBuffs(a, n).map(i => {
        const on = ids.includes(CREW.at(a, i).id), doing = !on && CREW.doing(a, i), full = !on && team.length >= this.maxCrew();
        return `<button class="poprow${on ? ' on' : ''}${WORKERINFO.rarityClass(i, a)}" data-qcrewpick="${a}:${i}"${doing || full ? ' disabled' : ''}>${WORKERINFO.icon(i, a)}<span class="rtext"><b>${esc(WORKERINFO.name(a, i))}</b><small>${on ? 'At the quarry' : doing || `Power ${fmt(Math.round(STATS.of(a, i, 'power')))}%`}</small></span></button>`;
      }).join(''); }).join('');
    const note = team.length ? `${team.length}/${this.maxCrew()} Workers cutting stone. The cart holds ${fmt(D.cart)}/${fmt(this.cartCap())}.` : `Send up to ${this.maxCrew()} Workers here: they cut stone into the cart by themselves, even while you're away (and help against the boss).`;
    SLOTPOP.custom(anchor, 'Quarry crew', `<div class="popin fwinfo"><p class="placenote">${note}</p>
      ${UI.buy('qcollect', `Collect ${fmt(D.cart)}`, {off: !(D.cart), wide: true})}</div><div class="poplist popin">${rows || '<div class="stub">No Workers yet.</div>'}</div>`);
  },
  toggleCrew(area, i){
    const w = CREW.at(area, i); if(!w) return;
    this.cartUpdate();                                       // (what was cut so far counts with the crew it had)
    const D = this.data(), k = D.crew.indexOf(w.id);
    if(k >= 0) D.crew.splice(k, 1);
    else if(this.crew().length < this.maxCrew() && !CREW.busy(area).has(i)) D.crew.push(w.id);
    CREW.memo.clear(); WORKERS.colorKey = null;
    save(); render(); this.openCrew(this.crewAnchor); this.hud();
  },

  // ----- The window -----
  show(){
    if(!this.owns()) return;
    if(SHEET.phone.matches) SHEET.setOpen(false);
    FOREST.hide(); POND.hide(); for(const p of PLACES) p.hide();
    SCREEN.panel('Mountain quarry', ''); SCREEN.current = 'quarry'; $('screen').classList.add('compact');
    this.reset(); this.cartUpdate();
    this.fill(); FULL.button(); this.fit(false);
  },
  hide(){ if(this.open()) SCREEN.close(); },
  reset(){ this.me = {x: 0, y: 40, walk: 0, z: 0, face: Math.PI, faceTo: Math.PI, lunge: 0}; this.cam = null; this.goal = null; this.target = null; this.rocks = []; this.drops = []; this.pops = []; this.boss = null; this.spawnT = 0;
    for(let k = 0; k < 3; k++) this.spawn(); },
  fill(){
    if(!this.open()) return;
    screenBody().innerHTML = `<div class="furnace forestwin huntwin quarrywin"><div class="fview hview qview">
      <button class="buy regionbtn" data-qledge="1"><span>${esc(this.ledge().name)}</span></button>
      <div class="hhp" id="qHp"></div>
      <div class="qboss" id="qBoss"></div>
      <button class="equipbtn htrapbtn qcartbtn" data-qcrew="1" data-info="qcrew" aria-label="Quarry crew" style="background-image:url(${SPRITES.equipButton})"><img alt="" src="${QUARRY_PICS.cartFull.toDataURL()}"><b id="qCart"></b></button>
      <button class="equipbtn htrapbtn qyardbtn" data-qyard="1" aria-label="Quarry yard" style="background-image:url(${SPRITES.equipButton})"><img alt="" src="${QUARRY_PICS.crane.toDataURL()}"></button>
      <span class="qpick" id="qPick" data-info="qpick"></span>
      <span class="qcombo" id="qCombo"></span><span class="qmsg" id="qMsg"></span>
      <button class="buy qblastbtn" id="qBlast" data-qblast="1"></button>
    </div></div>`;
    screenBody().querySelector('.fview').prepend(this.view());
    this.hud();
  },
  // The health (top right), the boss bar or button, the cart's count and your pick: updated as they change.
  hud(){
    const el = $('qHp'); if(!el) return;
    const full = this.fullHp(), hp = Math.min(full, Math.ceil(this.hp())), D = this.data(), L = this.ledge(), bar = D.bar[L.id] || 0, B = this.boss;
    const html = `<span>${fmt(hp)}/${fmt(full)}</span><span class="cbar"><i style="width:${hp / full * 100}%"></i></span>`;
    if(el.dataset.h !== html){ el.dataset.h = html; el.innerHTML = html; }
    const bh = B ? `<small>${esc(L.boss.name)}</small><span class="cbar qbosshp"><i style="width:${Math.max(0, B.hp / B.max * 100)}%"></i></span>`
      : bar >= 1 ? `<button class="buy qbossbtn" data-qboss="1"${this.hurt() ? ' disabled' : ''}><span>BOSS</span></button>`
      : `<small>${D.beaten.includes(L.id) ? 'Rematch' : 'Boss'}</small><span class="cbar"><i style="width:${bar * 100}%"></i></span>`;
    const be = $('qBoss'); if(be && be.dataset.h !== bh){ be.dataset.h = bh; be.innerHTML = bh; }
    this.cartUpdate();
    const t = $('qCart'), tx = this.crew().length ? `${D.cart}` : '';
    if(t && t.textContent !== tx) t.textContent = tx;
    const bm = this.blastMax(), bl = `<span>BLAST ${D.blast}/${bm}</span><i style="width:${D.blast >= bm ? 100 : D.blastPart * 100}%"></i>`, be2 = $('qBlast');
    if(be2 && be2.dataset.h !== bl){ be2.dataset.h = bl; be2.innerHTML = bl; be2.disabled = D.blast < 1; }
    const p = this.pick(), ph = p ? `<img alt="" src="${p.icon}"${iconSize(p, true)}>` : '<small>No pick</small>', pe = $('qPick');
    if(pe && pe.dataset.h !== ph){ pe.dataset.h = ph; pe.innerHTML = ph; }
  },
  fit(full){
    let {W, H} = this.size0;
    if(full){ const r = screenBody().getBoundingClientRect(); W = Math.max(W, Math.floor(r.width / M.px)); H = Math.max(100, Math.floor(r.height / M.px)); }
    if(W === this.W && H === this.H) return;
    this.W = W; this.H = H;
    const c = this.canvas; if(!c) return;
    c.width = W; c.height = H; c.style.width = `calc(${W}*var(--sp))`; c.style.height = `calc(${H}*var(--sp))`;
    this.img = this.g.createImageData(W, H);
  },
  view(){
    if(this.canvas) return this.canvas;
    const c = this.canvas = make('canvas', 'fcanvas', {width: this.W, height: this.H});
    c.style.width = `calc(${this.W}*var(--sp))`; c.style.height = `calc(${this.H}*var(--sp))`;
    this.g = c.getContext('2d'); this.img = this.g.createImageData(this.W, this.H);
    c.addEventListener('pointerdown', e => { e.preventDefault(); this.tap(e.clientX, e.clientY); });
    return c;
  },

  // ----- Ledges -----
  openLedges(anchor){
    const cur = this.ledge().id, D = this.data();
    SLOTPOP.custom(anchor, 'Ledges', `<div class="poplist popin">${this.ledges().map((L, k) => { const ok = this.ledgeOpen(L), below = this.ledges()[k - 1];
      const why = SKILLS.level('quarrying') < L.level ? `Quarrying ${L.level}` : `Beat the ${below?.boss.name}`;
      return `<button class="poprow${L.id === cur ? ' on' : ''}" data-qledgepick="${L.id}"${ok ? '' : ' disabled'}><span class="rtext"><b>${esc(L.name)}${D.beaten.includes(L.id) ? ' ✓' : ''}</b>
      <small>${ok ? [...new Set(L.rocks.map(([id]) => this.rockKind(id)).flatMap(R => [R.stone, R.vein].filter(Boolean)))].map(id => itemOf(id).name).join(', ') : why}</small></span></button>`; }).join('')}</div>`);
  },
  pickLedge(id){
    const L = this.ledges().find(x => x.id === id); if(!L || !this.ledgeOpen(L) || this.boss) return;
    this.data().ledge = id; save(); SLOTPOP.close(); this.reset(); this.fill();
  },

  // ----- Weak spots, combos, messages -----
  newWeak: () => ({u: 0.28 + Math.random() * 0.44, v: 0.3 + Math.random() * 0.4}),
  comboNow(){ if(this.combo && performance.now() - this.comboAt > this.C().weak.comboTime * 1000) this.combo = 0; return this.combo; },
  // A short line in the middle of the view (Clean cut!, Dodged!, Blast!).
  say(text, color = '#ffd84a'){ this.msg = {text, color, t: performance.now()}; const el = $('qMsg'); if(el){ el.textContent = text; el.style.color = color; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); } },
  comboHud(){
    const el = $('qCombo'); if(!el) return;
    const c = this.comboNow(), tx = c ? `COMBO ×${(1 + c * this.C().weak.combo).toFixed(1)}` : '';
    if(el.textContent !== tx) el.textContent = tx;
  },

  railLength(){ return [0, 50, 80, 110][this.ylv('rails')] ?? 110; },

  // ----- Rocks -----
  spawn(){
    const L = this.ledge(), R = this.rockKind(this.roll(L)), m = this.me;
    for(let tries = 0; tries < 8; tries++){
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, d = (3 + Math.random() * 8) * this.T;
      const x = m.x + Math.cos(a) * d * 1.3, y = m.y + Math.sin(a) * d;
      if(this.rocks.some(r => Math.hypot(r.x - x, r.y - y) < 22) || Math.hypot(x - this.cartAt.x, y - this.cartAt.y) < 40) continue;
      if(Object.entries(this.Y()).some(([id, B]) => this.ylv(id) && id !== 'rails' && Math.hypot(x - B.at[0], y - B.at[1]) < 34)) continue;
      if(this.ylv('rails') && Math.abs(x - this.cartAt.x) < 16 && y < this.cartAt.y && y > this.cartAt.y - this.railLength()) continue;
      const hp = Math.round(R.hp * L.hp);
      this.rocks.push({k: R, x, y, hp, max: hp, flash: 0, shake: 0, weak: this.newWeak()});
      return;
    }
  },
  // One strike (weak: a tap right on the weak spot: harder, builds the combo, moves the spot).
  strike(r, weak = false){
    if(!r || r.dead) return;
    const Wk = this.C().weak;
    let dmg = this.strikeDmg() * EQUIP.crit('miner'); const crit = EQUIP.critNow;
    if(weak){ dmg *= Wk.mult * (1 + this.comboNow() * Wk.combo); this.combo = Math.min(Wk.comboMax, this.combo + 1); this.comboAt = performance.now(); r.weak = this.newWeak(); }
    r.hp -= dmg; r.flash = 0.12; r.shake = weak ? 0.25 : 0.15; this.me.z = 2; this.me.lunge = 0.2;
    this.pops.push({x: r.x + (Math.random() - 0.5) * 8, y: r.y, h: r === this.boss ? 40 : 16, text: fmt(Math.max(1, Math.round(dmg))) + (crit || weak ? '!' : ''), color: weak ? '#7affff' : crit ? '#ffd84a' : '#fff', t: 0});
    buzz?.(weak ? 18 : 10); this.comboHud();
    if(r.hp > 0) return;
    if(r === this.boss) return this.win();
    if(weak) this.say('CLEAN CUT!', '#7affff');
    this.breakRock(r, weak ? Wk.clean : 1);
  },
  // A rock broken: its drops (× more), xp, the boss bar and the blasting charge (not from a blast).
  breakRock(r, more = 1, blast = false){
    r.dead = true; this.rocks = this.rocks.filter(x => x !== r); if(this.target === r) this.target = null;
    const L = this.ledge(), D = this.data();
    SKILLS.add('quarrying', r.k.xp); tally('quarry');
    if(!blast && D.blast < this.blastMax()){ D.blastPart += 1 / this.blastEvery(); if(D.blastPart >= 1 - 1e-9){ D.blastPart = 0; D.blast++; if(D.blast === 1) this.say('BLAST READY!', '#ff9a4a'); } }
    for(const [id, a, b] of r.k.drops){
      const n = Math.round((a + randomInt(b - a + 1)) * L.drops * more); if(n <= 0) continue;
      for(let k = 0; k < Math.min(n, 4); k++) this.drops.push({id, n: k === 0 ? n - Math.min(n, 4) + 1 : 1, x: r.x + (Math.random() - 0.5) * 14, y: r.y + (Math.random() - 0.5) * 8, t: -k * 0.08, vz: 40 + Math.random() * 20, z: 4});
    }
    for(const [id, n] of DROPS.roll('rubble')) this.drops.push({id, n, x: r.x, y: r.y, t: 0, vz: 50, z: 4});   // (now and then a bomb in the rubble: CFG.drops)
    const before = D.bar[L.id] || 0; D.bar[L.id] = Math.min(1, before + this.C().barPer);
    if(before < 1 && D.bar[L.id] >= 1) BOSS.note(`The ${L.boss.name} stirs`, 'Tap BOSS to fight it');
    save(); this.hud();
  },

  // A blasting charge: every rock in view breaks (or the boss takes a big hit).
  blast(){
    const D = this.data(), Bc = this.C().blast; if(D.blast < 1) return;
    if(!this.boss && !this.rocks.length) return;
    D.blast--; this.shakeT = 0.45; buzz(50, 'drop'); this.say('BLAST!', '#ff9a4a');
    if(this.boss){ const B = this.boss, dmg = this.strikeDmg() * Bc.boss; B.hp -= dmg; B.flash = 0.2; B.shake = 0.4;
      this.pops.push({x: B.x, y: B.y, h: 46, text: fmt(Math.round(dmg)) + '!', color: '#ff9a4a', t: 0});
      if(B.hp <= 0) this.win(); }
    else for(const r of [...this.rocks]){ this.pops.push({x: r.x, y: r.y, h: 16, text: fmt(Math.round(r.hp)), color: '#ff9a4a', t: 0}); this.breakRock(r, 1, true); }
    save(); this.hud();
  },

  // ----- The ledge's boss -----
  summon(){
    const L = this.ledge(), D = this.data();
    if(this.boss || (D.bar[L.id] || 0) < 1 || this.hurt()) return;
    const hp = Math.round(L.boss.hp * L.hp + this.strikeDmg() * 6);
    const D2 = this.data(); D2.hp = this.hp(); D2.hpAt = Date.now();   // (health stays where it is during the fight)
    this.boss = {boss: true, x: this.me.x, y: this.me.y - 4 * this.T, hp, max: hp, slamT: L.boss.slamEvery * 1.5, flash: 0, shake: 0, h: 0, rise: 0, weak: this.newWeak(), wind: null};
    this.target = this.boss; this.goal = null; SLOTPOP.close();
    buzz(40); this.hud();
  },
  // The boss beaten: the next ledge opens (the first time, with its reward); the bar starts over for a rematch.
  win(){
    const L = this.ledge(), D = this.data(), first = !D.beaten.includes(L.id), B = this.boss;
    this.boss = null; this.target = null; D.bar[L.id] = 0; D.hpAt = Date.now();
    SKILLS.add('quarrying', Math.round(L.boss.hp / 8)); tally('quarryBoss');
    const share = first ? 1 : 0.2, got = [], loot = {};
    for(const [id, n] of Object.entries(L.reward)){
      const m = loot[id] = Math.max(1, Math.round(n * share));
      if(id === 'gold'){ S.gold += m; got.push(money(m) + ' gold'); } else { gain(id, m); got.push(`${m} ${itemOf(id).name}`); }
    }
    if(first) D.beaten.push(L.id);
    for(let k = 0; k < 4; k++) this.drops.push({id: L.rocks.map(([id]) => this.rockKind(id)).find(R => R.vein)?.vein || 'rock', n: 1, x: B.x + (Math.random() - 0.5) * 20, y: B.y + (Math.random() - 0.5) * 10, t: -k * 0.1, vz: 50, z: 8});
    const next = this.ledges()[this.ledges().indexOf(L) + 1];
    const sub = first && next ? (this.ledgeOpen(next) ? `${next.name} is open!` : `${next.name} opens at Quarrying ${next.level}`) : '';
    MSG.win('Boss beaten', L.boss.name, loot, sub, this.open());
    INBOX.add(`${L.boss.name} beaten`, got.join(', '));
    buzz(60, 'drop'); drawCounters(); renderInventory(); save(); this.hud();
    if(first && next && this.ledgeOpen(next)) setTimeout(() => this.open() && !this.boss && this.fill(), 50);
  },
  stepBoss(dt){
    const B = this.boss; if(!B) return;
    const L = this.ledge(), m = this.me, d = Math.hypot(B.x - m.x, B.y - m.y);
    B.rise = Math.min(1, B.rise + dt * 1.5); if(B.flash > 0) B.flash -= dt; B.shake = Math.max(0, B.shake - dt);
    const D = this.data();
    if(D.hp != null && D.hp <= 0){ D.hp = 0; D.hpAt = Date.now(); this.boss = null; this.target = null; BOSS.note(`The ${L.boss.name} wins`, 'Catch your breath and try again'); save(); this.hud(); return; }
    const Sl = this.C().slam;
    if(!B.wind && d > this.C().reach * 1.1){ const sp = 18 * dt; B.x += (m.x - B.x) / d * sp; B.y += (m.y - B.y) / d * sp; B.h = Math.abs(Math.sin(performance.now() / 160)) * 2; }
    else {
      B.slamT -= dt;
      if(!B.wind && B.slamT <= Sl.windup) B.wind = {x: m.x, y: m.y};   // winding up: a red ring where the miner stands
      B.h = B.wind ? 10 * (1 - Math.max(0, B.slamT) / Sl.windup) : Math.max(0, B.h - dt * 10);
      if(B.slamT <= 0){                                     // the slam: the ground shakes; in the ring, the miner is hurt
        const out = B.wind && Math.hypot(m.x - B.wind.x, m.y - B.wind.y) > Sl.radius;
        B.slamT = L.boss.slamEvery + Sl.windup * 0.5; B.h = 0; B.wind = null; this.shakeT = 0.25;
        if(out){ this.say('DODGED!', '#9fff7a'); buzz(15); }
        else {
          const n = Math.max(1, Math.round(L.boss.damage * L.hp * (1 - EQUIP.defence('miner'))));
          D.hp = Math.max(0, this.hp() - n); D.hpAt = Date.now();
          this.pops.push({x: m.x, y: m.y, h: 26, text: '-' + fmt(n), color: '#ff5a5a', t: 0}); m.z = 3; buzz(30);
        }
      }
    }
    // The crew joins in: each hits for a share of your strike now and then.
    if((this.crewT -= dt) <= 0){
      this.crewT = this.C().strikeEvery;
      const team = this.crew().length;
      if(team){ const dmg = this.strikeDmg() * this.C().crew.crewHit * team; B.hp -= dmg; B.flash = 0.08;
        this.pops.push({x: B.x + (Math.random() - 0.5) * 16, y: B.y, h: 30, text: fmt(Math.max(1, Math.round(dmg))), color: '#9fe0ff', t: 0});
        if(B.hp <= 0) this.win(); }
    }
  },

  // ----- Tapping -----
  tap(cx, cy){
    const box = this.canvas.getBoundingClientRect(), sx = (cx - box.left) / box.width * this.W, sy = (cy - box.top) / box.height * this.H;
    const hit = this.hits.filter(h => sx >= h.x0 && sx <= h.x1 && sy >= h.y0 && sy <= h.y1).sort((a, b) => a.d - b.d)[0];
    if(hit?.r){
      const r = hit.r, weak = Math.hypot(sx - hit.wx, sy - hit.wy) <= hit.wr; this.target = r; this.goal = null;
      if(Math.hypot(r.x - this.me.x, r.y - this.me.y) <= this.C().reach * (r === this.boss ? 1.2 : 1) && performance.now() - this.tapAt > this.C().tapGap * 1000){ this.tapAt = performance.now(); this.strike(r, weak); this.strikeT = this.C().strikeEvery; }
      return;
    }
    if(hit?.yard){ if(!this.boss) this.openYard(this.canvas.parentElement.querySelector('.qyardbtn') || this.canvas); return; }
    if(hit?.cart){ if(this.boss) return; this.target = null; this.goal = {x: this.cartAt.x + 14, y: this.cartAt.y + 8, cart: true}; return; }
    const g = this.unproject(sx, sy);
    if(g && this.boss) this.goal = g;                       // (in a fight: step aside, then back at the boss)
    else if(g){ this.target = null; this.goal = g; }
  },
  unproject(sx, sy){ return VIEW3D.unproject(this, sx, sy); },

  // ----- Every frame -----
  step(dt){
    if(!this.open()) return;
    const Q = this.C(), m = this.me;
    if(!this.boss && (this.spawnT -= dt) <= 0 && this.rocks.length < Q.max){ this.spawnT = Q.spawnEvery * (0.7 + Math.random() * 0.6); this.spawn(); }
    let to = null;
    if(this.target && this.target !== this.boss && !this.rocks.includes(this.target)) this.target = null;
    if(this.boss && this.goal) to = this.goal;
    else if(this.target){
      const r = this.target, d = Math.hypot(r.x - m.x, r.y - m.y), reach = r === this.boss ? Q.reach * 1.2 : Q.reach;
      if(d > reach * 0.85) to = r; else { m.faceTo = Math.atan2(r.x - m.x, m.y - r.y); if((this.strikeT -= dt) <= 0){ this.strikeT = Q.strikeEvery; this.strike(r); } }
    } else if(this.goal) to = this.goal;
    if(to){
      const dx = to.x - m.x, dy = to.y - m.y, d = Math.hypot(dx, dy), s = Math.min(d, Q.walk * dt);
      if(d > 1){ m.x += dx / d * s; m.y += dy / d * s; m.walk += dt; m.faceTo = Math.atan2(dx, -dy); }
      if(this.goal && to === this.goal && d <= 2){ if(this.goal.cart) this.collect(); this.goal = null; }
    }
    m.z = Math.max(0, m.z - dt * 10); m.lunge = Math.max(0, m.lunge - dt);
    m.face += Math.atan2(Math.sin(m.faceTo - m.face), Math.cos(m.faceTo - m.face)) * Math.min(1, dt * 10);
    this.stepBoss(dt);
    for(const r of this.rocks){ if(r.flash > 0) r.flash -= dt; r.shake = Math.max(0, r.shake - dt); }
    this.rocks = this.rocks.filter(r => Math.hypot(r.x - m.x, r.y - m.y) < 26 * this.T);
    for(const p of this.pops) p.t += dt; this.pops = this.pops.filter(p => p.t < 0.8);
    for(const d of [...this.drops]){
      d.t += dt; if(d.t < 0) continue;
      if(d.t < 0.6){ d.vz -= 160 * dt; d.z = Math.max(0, d.z + d.vz * dt); }
      else { const k = Math.min(1, (d.t - 0.6) / 0.35); d.x += (m.x - d.x) * k; d.y += (m.y - d.y) * k; d.z += (12 - d.z) * k;
        if(d.t >= 0.95){ gain(d.id, d.n); this.drops = this.drops.filter(x => x !== d); renderInventory(); } }
    }
    this.shakeT = Math.max(0, (this.shakeT || 0) - dt);
    const C = this.cam ||= {x: m.x, y: m.y + this.camBack}, k = Math.min(1, dt * 5);
    C.x += (m.x - C.x) * k; C.y += (m.y + this.camBack - C.y) * k;
    if((this.hudT = (this.hudT || 0) - dt) <= 0){ this.hudT = 0.25; this.hud(); this.comboHud(); }
    this.draw();
  },

  // ----- Drawing -----
  proj(x, y, h = 0){ return VIEW3D.proj(this, x, y, h); },
  // The ground: gravel (made here, the same every time), in the ledge's colour; snowy up high.
  tile(){
    const L = this.ledge(), key = 'tile_' + L.id; if(this.pics[key]) return this.pics[key];
    const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d');
    const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), [r0, g0, b0] = hex(L.tint);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for(let j = 0; j < 16; j++) for(let i = 0; i < 16; i++){
      const v = 0.84 + rnd() * 0.18 + (rnd() < 0.08 ? -0.22 : 0) + (rnd() < 0.05 ? 0.15 : 0);
      x.fillStyle = `rgb(${Math.min(255, r0 * v)},${Math.min(255, g0 * v)},${Math.min(255, b0 * v)})`; x.fillRect(i, j, 1, 1);
    }
    // a few pebbles
    for(const [i, j] of [[3, 4], [11, 9], [6, 13], [13, 2]]){ x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(i, j + 1, 2, 1); x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(i, j, 2, 1); }
    return this.pics[key] = new Uint32Array(x.getImageData(0, 0, 16, 16).data.buffer);
  },
  hash(a, b){ let h = Math.imul(a, 374761393) + Math.imul(b, 668265263) + this.ledges().indexOf(this.ledge()) * 7919; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; },
  standing(tx, ty){ const r = this.hash(tx, ty), L = this.ledge(); if(tx * this.T > -152 && tx * this.T < -12 && ty * this.T > -124 && ty * this.T < 60) return null;   // (the yard by the cart stays clear)
    return r < 0.02 && L.tree ? 'tree' : r < 0.08 && !L.snow ? 'grass' : null; },   // (no loose rocks: every rock here can be broken)
  // The skyline: two ridges of peaks (the far one snow-capped), drifting a little as you walk.
  sky(px, W, horizon){
    const L = this.ledge(), snow = L.snow, top = snow ? [150, 176, 214] : [120, 170, 226], low = snow ? [222, 230, 238] : [196, 218, 236];
    const col = (r, g, b) => (0xff000000 | b << 16 | g << 8 | r) >>> 0;
    const far = snow ? [176, 186, 206] : [128, 140, 170], near = snow ? [146, 156, 176] : [96, 106, 128];
    const off = (this.cam?.x || 0) * 0.04, ridge = (x, s, a) => Math.sin(x * 0.045 * s + 1.3) * 0.5 + Math.sin(x * 0.11 * s + 4) * 0.3 + Math.abs(Math.sin(x * 0.023 * s)) * a;
    for(let x = 0; x < W; x++){
      const hf = Math.round(horizon - 8 - ridge(x + off * 0.5, 1, 1.2) * 14), hn = Math.round(horizon - 2 - ridge(x + off + 200, 1.6, 0.6) * 8);
      for(let y = 0; y < horizon && y < this.H; y++){
        const k = y / Math.max(1, horizon);
        let c = col(top[0] + (low[0] - top[0]) * k, top[1] + (low[1] - top[1]) * k, top[2] + (low[2] - top[2]) * k);
        if(y >= hf) c = y < hf + 3 ? col(240, 244, 250) : col(...far);
        if(y >= hn) c = col(...near);
        px[y * W + x] = c;
      }
    }
  },
  img_(key, src){ const i = this.pics[key] ||= Object.assign(new Image(), {src}); return i.complete && i.naturalWidth ? i : null; },
  workerImg(look, face = 0){ const key = look + ':' + face; if(!this.workerImgs.has(key)){ const i = new Image(); this.workerImgs.set(key, i); workerPicture(look, face).then(src => { i.src = src; }); } const i = this.workerImgs.get(key); return i.complete && i.naturalWidth ? i : null; },
  bossPic(){ const L = this.ledge(), key = 'boss_' + L.id; return this.pics[key] ||= QUARRY_PICS.golem(L.boss.colors); },
  draw(){
    if(!this.canvas?.isConnected || !this.cam || OFFLINE.quiet) return;
    const W = this.W, H = this.H, C = this.cam, px = new Uint32Array(this.img.data.buffer), tile = this.tile();
    const f = this.camF, fog = this.fog;
    const horizon = Math.max(0, Math.round(H / 2 - Math.tan(this.camPitch) * f));
    const haze = this.ledge().snow ? [222, 230, 238] : [196, 218, 236];
    this.sky(px, W, horizon);
    VIEW3D.ground(this, px, tile, {haze, fog, fadeFrom: 0.5, from: horizon});
    const g = this.g, shake = this.shakeT > 0 ? Math.round(Math.sin(performance.now() / 20) * 2) : 0;
    g.putImageData(this.img, shake, 0); g.imageSmoothingEnabled = false;
    const list = [], T = this.T, L = this.ledge();
    const add = (x, y, h, pic, o = {}) => { if(!pic) return; const p = this.proj(x, y, h); if(!p || p.d > fog || Math.abs(p.x - W / 2) > W) return; list.push({p, pic, ...o}); };
    const tx0 = Math.floor(C.x / T), ty0 = Math.floor(C.y / T);
    for(let ty = ty0 - 24; ty <= ty0; ty++) for(let tx = tx0 - 14; tx <= tx0 + 14; tx++){
      const s = this.standing(tx, ty); if(!s) continue;
      const x = tx * T + 8 + (this.hash(ty, tx) - 0.5) * 8, y = ty * T + 10;
      const pic = s === 'tree' ? FWORLD.seasonPic(FOREST.pics['tree_' + L.tree] || FOREST.pics.tree, true, L.snow ? 'winter' : undefined) : FOREST.bit(s);
      if(y < this.me.y - 4) add(x, y, 0, pic);   // (nothing in front of the miner: it would hide them)
    }
    // The quarry yard: the rail line running back from the cart, and the buildings that are up (bigger each level).
    const D = this.data();
    if(this.ylv('rails')) for(let k = 8; k < this.railLength(); k += 9) add(this.cartAt.x, this.cartAt.y - k, 0, QUARRY_PICS.tie, {scale: 1.3});
    for(const id of ['crane', 'shed', 'bunk']){ const lv = this.ylv(id); if(!lv) continue; const [x, y] = this.Y()[id].at;
      add(x, y, 0, QUARRY_PICS[id], {yard: id, scale: 1.3 + lv * 0.15}); }
    // The cart, with the crew swinging their picks beside it.
    add(this.cartAt.x, this.cartAt.y, 0, D.cart ? QUARRY_PICS.cartFull : QUARRY_PICS.cart, {cart: true, scale: 1.4});
    this.crew().forEach((c, k) => { const w = CREW.at(c.area, c.i), pic = this.workerImg(w?.look ?? 0, faceOf(w)), now = performance.now() / 1000 + k * 0.37;
      const sx = this.cartAt.x - 6 + (k % 2) * 18, sy = this.cartAt.y - 22 - Math.floor(k / 2) * 14;   // (behind the cart)
      add(sx, sy, Math.abs(Math.sin(now * 3)) * 2, pic, {keep: true, fixed: true});
      add(sx + 9, sy + 1, 6 + Math.round(Math.sin(now * 6) * 3), QUARRY_PICS.pick, {keep: true, fixed: true, flip: Math.sin(now * 6) < 0}); });
    for(const r of this.rocks){ const [whole, cracked] = QUARRY_PICS.rocks[r.k.id]; add(r.x + (r.shake > 0 ? Math.round(Math.sin(r.shake * 90)) : 0), r.y, 0, r.hp < r.max / 2 ? cracked : whole, {r, scale: 1.4, flash: r.flash > 0}); }
    if(this.boss){ const B = this.boss; add(B.x + (B.shake > 0 ? Math.round(Math.sin(B.shake * 90)) : 0), B.y, B.h - (1 - B.rise) * 30, this.bossPic(), {r: B, scale: 1.8, flash: B.flash > 0}); }
    for(const d of this.drops){ if(d.t < 0) continue; add(d.x, d.y, d.z, FOREST.itemPic(d.id), {scale: 1, keep: true}); }
    const m = this.me, walking = !!(this.goal || this.target) && Math.hypot((this.target || this.goal).x - m.x, (this.target || this.goal).y - m.y) > 3;
    const hop = walking ? Math.abs(Math.sin(m.walk * 7)) : 0, lunge = m.lunge / 0.2;
    add(m.x, m.y, m.z, BLOB3D.pic(Math.PI - m.face, {hop, squash: walking ? 1 - 0.1 * (1 - hop) : 1 + 0.03 * Math.sin(performance.now() / 500), lean: lunge * 0.4, crown: RAID.owns('crown')}), {miner: true, fixed: true});
    // The boss's slam ring (red, filling in as it winds up).
    if(this.boss?.wind){ const w = this.boss.wind, k = 1 - Math.max(0, this.boss.slamT) / this.C().slam.windup, R = this.C().slam.radius;
      const ring = (rr, n, size) => { for(let a = 0; a < n; a++){ const p = this.proj(w.x + Math.cos(a / n * Math.PI * 2) * rr, w.y + Math.sin(a / n * Math.PI * 2) * rr); if(p) g.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, size, size); } };
      g.fillStyle = `rgba(255,50,30,${0.55 + 0.35 * k})`; ring(R, 64, 2);
      g.fillStyle = `rgba(255,120,60,${0.4 + 0.4 * k})`; ring(R * k, 36, 2); }
    this.hits = [];
    const tw = performance.now() / 1000;
    VIEW3D.sprites(g, list, {fog, shake, each: (o, {x0, y0, sw, sh}) => {
      const p = o.p;
      if(o.r){
        const wk = o.r.weak, wx = x0 + wk.u * sw, wy = y0 + wk.v * sh, wr = Math.max(5, sw * 0.2);
        this.hits.push({r: o.r, x0: x0 - 4, y0: y0 - 4, x1: x0 + sw + 4, y1: y0 + sh + 4, d: p.d, wx, wy, wr});
        // the weak spot: a twinkling glint
        const s = 1 + Math.round((Math.sin(tw * 8 + wk.u * 20) + 1) * 0.75), X = Math.round(wx), Y = Math.round(wy);
        g.fillStyle = '#000'; g.fillRect(X - s - 1, Y - 1, s * 2 + 3, 3); g.fillRect(X - 1, Y - s - 1, 3, s * 2 + 3);
        g.fillStyle = '#7affff'; g.fillRect(X - s, Y, s * 2 + 1, 1); g.fillRect(X, Y - s, 1, s * 2 + 1); g.fillStyle = '#fff'; g.fillRect(X, Y, 1, 1);
        if(o.r.hp < o.r.max && !o.r.boss){ const bw = Math.max(10, Math.round(sw * 0.8)), bx = Math.round(p.x - bw / 2), by = y0 - 4;
          g.fillStyle = '#000'; g.fillRect(bx - 1, by - 1, bw + 2, 4); g.fillStyle = '#3a3020'; g.fillRect(bx, by, bw, 2); g.fillStyle = '#ffd84a'; g.fillRect(bx, by, Math.max(0, Math.round(bw * o.r.hp / o.r.max)), 2); }
      }
      if(o.yard) this.hits.push({yard: o.yard, x0, y0, x1: x0 + sw, y1: y0 + sh, d: p.d});
      if(o.cart) this.hits.push({cart: true, x0: x0 - 6, y0: y0 - 10, x1: x0 + sw + 30, y1: y0 + sh + 4, d: p.d});
    }});
    // The world's time of day and weather (see VIEW3D, WORLD); up high it snows.
    VIEW3D.light(g, W, H); VIEW3D.weather(g, W, H, WORLD.time(), {snow: !!this.ledge().snow || WORLD.season().id === 'winter'}); VIEW3D.veil(g, W, H);
    if(this.goal){ const p = this.proj(this.goal.x, this.goal.y); if(p){ g.fillStyle = '#fff'; g.fillRect(Math.round(p.x) - 2, Math.round(p.y), 5, 1); g.fillRect(Math.round(p.x), Math.round(p.y) - 2, 1, 5); } }
    for(const q of this.pops){ const at = this.proj(q.x, q.y, q.h + q.t * 14), pic = at && DGROOM.popPic(q.text, q.color); if(!pic) continue; g.globalAlpha = q.t > 0.5 ? 1 - (q.t - 0.5) / 0.3 : 1; g.drawImage(pic, Math.round(at.x - pic.width / 2), Math.round(at.y - pic.height)); g.globalAlpha = 1; }
  },
};

// ===== THE QUARRY IN THE LIST OF AREAS (see AREAS) =====
AREAS.add({id: 'quarry', station: 'quarry', show: () => QUARRY.show(), step: dt => QUARRY.step(dt), update: () => QUARRY.cartUpdate()});   // (update: the crew's cart fills by the clock)
