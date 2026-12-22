import {CFG, spriteCut, spriteReady} from './00-settings.js';
import {$, ROSTER, S, TALLY_HOOKS, esc, faceOf, fmt, gain, randomInt, save, tally} from './01-basics.js';
import {AREAS} from './01c-areas.js';
import {M, buzz, tapDamage} from './02-mine.js';
import {BOSS} from './03-boss.js';
import {drawCounters} from './04-movement.js';
import {renderInventory, screenBody, woodcuttingUnlocked} from './06-upgrades-inventory-shop.js';
import {FULL, SCREEN} from './07-windows.js';
import {UI} from './07a-ui-kit.js';
import {FOREST} from './08-forest.js';
import {POND} from './08c-pond.js';
import {fwArt} from './08d-forest-world.js';
import {EQUIP, PLACES} from './09-pond-tools-equipment.js';
import {clock, iconSize, itemOf, make} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {WORKERINFO} from './12-workers.js';
import {WTRAITS} from './12a2-traits.js';
import {HEALTH} from './12d-health-layers-goals-collection.js';
import {ROLES, STATS} from './12f-combat.js';
import {INBOX} from './12i-inbox.js';
import {DGROOM} from './12l-dungeon-room.js';
import {DUNGEON} from './12m-dungeon.js';
import {DGHALL} from './12o-dungeon-hall.js';
import {HUNT, HUNT_PICS} from './12p-hunt.js';
import {OFFLINE, SKILLS, minerHp} from './13-skills-offline.js';
import {MSG} from './13a-messages.js';
import {SHEET} from './14-ui-loop.js';
// ===== RAIDS (CFG.raid): EVERY WORKER AGAINST ONE MASSIVE BOSS =====
// The raid horn fills slowly from everything you do (mining, chopping, dungeon floors, hunts, bosses...). Once
// it's full, summon a raid boss from the RAID window: it has a huge amount of health and stays a day. Every crew
// fights it by itself, also while you're away (at awayRate): the Mine crew (the miner and the mine's Workers), the
// Forest crew, the Dungeon party and the Hunter, each hitting with their own gear and stats; tap it to add your own
// hits. Every few seconds it slams one crew; a crew knocked out stays out until you heal it with cooked food.
// At 75%, 50% and 25% health it changes for a while (see CFG.raid.phases), so every area matters.
// Beaten: rewards by each crew's share of the damage (ore, logs, hides, boss gear, gold) and tokens for the raid
// shop; the first win of each tier also gives ascension points and hangs a raid banner in the Dungeon's hallway.
// Saved in S.raid: {horn, tier, tokens, shop: {id: 1}, kills: [{tier, t}], best, last, t,
//   boss: {tier, name, hp, max, until, phase, phaseUntil, done: {phase ids}, adds: [hp], dmg: {crew: damage}, crews: {crew: health}}}.
// Worker roles count (CFG.raid.roles: Guards soak slams, Medics heal, Fighters hit harder in phases, Miners dig at
// a burrowed boss), and a supply chest (S.raid.chest = {item: how many}, CFG.raid.supplies) feeds crews, throws
// bombs and pours potions by itself, also while away. The show: the boss rises when summoned, every crew attacks in
// its own way (pickaxes, axes, arrows, swords flying at it), it cracks a little more at each phase, and the final
// blow freezes the screen before it falls.
// The boss, its minions, the crown, the cracks and the flying weapons are placeholder pictures (see RAID_PICS)
// until you draw them.

const RAID_PICS = (() => {
  const P = {O: '#14101a', S: '#6a6478', L: '#8f88a0', D: '#4a4458', E: '#ff4a3a', H: '#d8c8a0', M: '#2a2430'};
  const boss = fwArt([
    '.....HH..........HH.....',
    '....HHO..........OHH....',
    '....HO............OH....',
    '...OOOOOOOOOOOOOOOOOO...',
    '..OLLLLLLLLLLLLLLLLLLO..',
    '..OLSSSSSSSSSSSSSSSSLO..',
    '..OLSSEESSSSSSSSEESSLO..',
    '..OLSSEESSSSSSSSEESSLO..',
    '..OLSSSSSSSSSSSSSSSSLO..',
    '..OLSSSMMMMMMMMMMSSSLO..',
    '..OLSSSMHMHMHMHMMSSSLO..',
    '...OSSSSSSSSSSSSSSSSO...',
    'OOOOOSSSSSSSSSSSSSSOOOOO',
    'OLLLOSSSSSDDDDSSSSSOLLLO',
    'OLSSOSSSSDDDDDDSSSSOSSLO',
    'OLSSOSSSSSDDDDSSSSSOSSLO',
    'OLSSOSSSSSSSSSSSSSSOSSLO',
    'OSSSOSSSSSSSSSSSSSSOSSSO',
    'OOOOOSSSSSSSSSSSSSSOOOOO',
    '....OSSSSSSOOSSSSSSO....',
    '....OSSSSSO..OSSSSSO....',
    '....OLSSSSO..OSSSSLO....',
    '...OOLLLLLO..OLLLLLOO...',
    '...OOOOOOOO..OOOOOOOO...'], P);
  const add = fwArt(['..O.O..', '.OSSSO.', 'OSESESO', 'OSSSSSO', '.OSSSO.', '.O...O.'], P);
  // What each crew throws at it (pointing right; turned in quarter turns, so the pixels stay on the grid).
  const W = {O: '#14101a', S: '#c8ccd4', H: '#9a5a2a', R: '#d83a3a', Y: '#e8d8a0'};
  const shots = {
    pick:  fwArt(['..OOOO.', '.OSSSSO', '..OOHOO', '...OHO.', '..OHO..', '.OHO...', 'OHO....', 'OO.....'], W),
    axe:   fwArt(['..OOO..', '.OSSSO.', 'OSSSHO.', '.OOOHO.', '...OHO.', '...OHO.', '...OHO.', '...OO..'], W),
    arrow: fwArt(['R.......O.', 'RRHHHHHHSO', 'R.......O.'], W),
    sword: fwArt(['.........O.', 'OO.....OOSO', 'OHOOOOOSSSO', 'OO.....OOSO', '.........O.'], W),
  };
  // The boss with n cracks (one more for each phase it has been through): dark lines across it, a light edge.
  const cracks = [[[9, 4], [10, 6], [9, 7], [11, 9], [10, 11]], [[16, 12], [15, 14], [17, 15], [16, 17], [18, 19]], [[5, 13], [7, 14], [6, 16], [8, 18], [7, 20]], [[19, 5], [18, 7], [19, 9], [17, 10]]];
  const cracked = [boss];
  for(let n = 1; n <= 3; n++){
    const c = document.createElement('canvas'); c.width = boss.width; c.height = boss.height; const g = c.getContext('2d'); g.drawImage(boss, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height), px = d.data, at = (x, y) => (y * c.width + x) * 4;
    const set = (x, y, r, gg, b) => { const i = at(x, y); if(x < 0 || y < 0 || x >= c.width || y >= c.height || !px[i + 3]) return; px[i] = r; px[i + 1] = gg; px[i + 2] = b; };
    const lines = n === 3 ? cracks : cracks.slice(0, n);
    for(const line of lines) for(let k = 1; k < line.length; k++){
      let [x0, y0] = line[k - 1]; const [x1, y1] = line[k], steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for(let s = 0; s <= steps; s++){ const x = Math.round(x0 + (x1 - x0) * s / steps), y = Math.round(y0 + (y1 - y0) * s / steps); set(x + 1, y, 0xb8, 0xb0, 0xc8); set(x, y, 0x14, 0x10, 0x1a); }
    }
    g.putImageData(d, 0, 0); cracked.push(c);
  }
  // A picture turned k quarter turns clockwise (and kept, so it's made once).
  const turned = new Map();
  const turn = (pic, k) => { k = ((k % 4) + 4) % 4; if(!k) return pic; const key = pic; let a = turned.get(key); if(!a) turned.set(key, a = []); if(a[k]) return a[k];
    const c = document.createElement('canvas'); c.width = k % 2 ? pic.height : pic.width; c.height = k % 2 ? pic.width : pic.height; const g = c.getContext('2d');
    g.translate(c.width / 2, c.height / 2); g.rotate(k * Math.PI / 2); g.drawImage(pic, -pic.width / 2, -pic.height / 2); return a[k] = c; };
  return {boss, add, shots, cracked, turn};
})();

export const RAID = {
  W: 184, H: 150, size0: {W: 184, H: 150},
  camBack: 120, camEye: 58, camPitch: 0.42, camF: 150,
  canvas: null, g: null, img: null, pops: [], hits: [], shake: 0, slamAt: null, clock: 0,

  C: () => CFG.raid,
  data(){ const R = S.raid ||= {horn: 0, tier: 1, tokens: 0, shop: {}, kills: [], best: 0, boss: null, t: Date.now()}; R.shop ||= {}; R.kills ||= []; R.chest ||= {}; return R; },
  boss(){ return this.data().boss; },
  owns(id){ return !!S.raid?.shop?.[id]; },
  shopBonus(kind){ return this.C().shop.filter(x => x[kind] && this.owns(x.id)).reduce((n, x) => n + x[kind], 0); },
  open(){ return SCREEN.current === 'raid'; },

  // ----- The horn -----
  feed(what, n){
    if(!S.shop?.raid) return;
    const w = this.C().horn.from[what]; if(!w) return;
    const R = this.data(); if(R.boss) return;
    R.horn = Math.min(this.C().horn.need, R.horn + w * n * (1 + this.shopBonus('horn')));
  },
  full(){ return this.data().horn >= this.C().horn.need; },

  // ----- The crews -----
  // Who's in each crew now (only crews you have): [{id, name, members: [{kind, look, wi}], hit (one member's hit, average)}].
  crews(){
    const out = [], tap = tapDamage(), drums = 1 + this.shopBonus('hit');
    for(const G of this.C().groups){
      let members = [], hit = 0;
      if(G.id === 'mine'){
        members = [{kind: 'miner'}, ...ROSTER.list('mine').map((w, i) => ({kind: 'worker', look: w.look, wi: i, id: w.id, role: w.role || 'miner'}))];
        hit = members.reduce((n, m) => n + tap * EQUIP.attack(m.kind === 'miner' ? 'miner' : m.wi) * (m.kind === 'miner' ? 1 : G.worker), 0) / members.length;
      } else if(G.id === 'forest'){
        if(!woodcuttingUnlocked()) continue;
        members = ROSTER.list('forest').map((w, i) => ({kind: 'worker', look: w.look, wi: i, id: w.id, role: w.role || 'miner', axe: true}));
        if(!members.length) continue;
        hit = members.reduce((n, m) => n + tap * (WORKERINFO.forestAxe(m.wi)?.chop || 0.5) * Math.max(0.2, 1 + (STATS.of('forest', m.wi, 'power') + STATS.of('forest', m.wi, 'speed')) / 100), 0) / members.length;
      } else if(G.id === 'dungeon'){
        if(!S.shop?.dungeon) continue;
        const D = DUNGEON.data(), n = DUNGEON.partySize();
        members = [{kind: 'miner'}, ...ROSTER.list('mine').slice(0, n - 1).map((w, i) => ({kind: 'worker', look: w.look, wi: i, id: w.id, role: w.role || 'miner', sword: true}))];
        hit = tap * (0.6 + (D.best || 0) / 25) * (1 + DUNGEON.mod('atk'));
      } else if(G.id === 'hunt'){
        if(!S.shop?.hunting) continue;
        const lv = SKILLS.level('combat'), grounds = CFG.hunt.grounds.filter(g => lv >= g.level).length;
        members = [{kind: 'miner', bow: true}];
        hit = HUNT.avgHit() * (1 + 0.25 * (grounds - 1));
      }
      const roles = {}; for(const m of members) if(m.role) roles[m.role] = (roles[m.role] || 0) + 1;
      out.push({id: G.id, name: G.name, members, roles, hit: hit * G.share * drums});
    }
    return out;
  },
  crew(id){ return this.crews().find(c => c.id === id); },
  // A crew's full health: its members' (the miner's, each Worker's fight health).
  crewHp(c){ return c.members.reduce((n, m) => n + (m.kind === 'miner' ? minerHp() : BOSS.wHp(m.wi != null && c.id === 'mine' ? {wi: m.wi} : null)), 0); },
  crewDef(c){ return c.id === 'mine' || c.id === 'dungeon' || c.id === 'hunt' ? EQUIP.defence('miner') : 0; },
  hpOf(c){ const B = this.boss(), full = this.crewHp(c); return Math.min(full, B?.crews?.[c.id] ?? full); },
  up(c){ return this.hpOf(c) > 0; },
  // How hard a crew hits right now (× the phase: burrowed, only the Mine crew; in the thicket, the Forest crew double).
  mult(c){
    const ph = this.boss()?.phase;
    if(ph === 'burrow') return c.id === 'mine' ? 1.5 : 0;
    if(ph === 'thicket') return c.id === 'forest' ? 2 : 1;
    return 1;
  },
  // Its roles and the supplies on top of that: Fighters in a phase, Miners against a burrowed boss, a potion.
  roleMult(c){
    const B = this.boss(), Rl = this.C().roles, share = r => (c.roles?.[r] || 0) / Math.max(1, c.members.length);
    let f = 1;
    if(B?.phase) f *= 1 + Rl.fighter.phase * share('fighter');
    if(B?.phase === 'burrow' && c.id === 'mine') f *= 1 + Rl.miner.burrow * share('miner');
    if(this.potionOn()) f *= 1 + this.C().supplies.potionHit;
    if(this.fedOn()) f *= 1 + this.C().fed.hit;
    return f;
  },
  boost(c){ return this.mult(c) * this.roleMult(c); },
  potionOn(){ return (S.raid?.potionUntil || 0) > Date.now(); },
  // Well fed: a farm meal with "fed" (CFG.cooking) eaten from the supply chest, one after another.
  fedOn(){ return (S.raid?.fedUntil || 0) > Date.now(); },
  fedMeals(){ return CFG.cooking.filter(d => d.fed); },
  // How much a slam on this crew is cut by its Guards.
  guardCut(c){ const G = this.C().roles.guard; return Math.min(G.most, (c.roles?.guard || 0) * G.slamCut); },

  // ----- Summoning, fighting, winning -----
  maxHp(tier){ return Math.round(this.C().hits * tapDamage() * this.C().growth ** (tier - 1)); },
  summon(){
    const R = this.data(); if(R.boss || !this.full()) return;
    const max = this.maxHp(R.tier), names = this.C().bosses;
    R.boss = {tier: R.tier, name: names[(R.tier - 1) % names.length], hp: max, max, until: Date.now() + this.C().time * 1000, phase: null, phaseUntil: 0, done: {}, adds: [], dmg: {}, crews: {}};
    R.horn = 0; R.t = Date.now(); this.slamT = this.C().slamEvery; this.intro = {t: 0}; this.shots = []; buzz?.(60, 'drop'); save(); this.fill();
  },
  // Damage to the boss from a crew (or you: who = 'you'): minions first (while there are any), else the boss.
  hurt(who, n){
    const B = this.boss(); if(!B || n <= 0) return 0;
    if(B.adds.length){
      const a = B.adds.findIndex(h => h > 0); if(a >= 0){ const k = who === 'dungeon' ? 3 : 1; B.adds[a] -= n * k; if(B.adds[a] <= 0) B.adds.splice(a, 1); if(!B.adds.length) this.endPhase(); return n * k; }
    }
    const before = B.hp / B.max;
    B.hp = Math.max(0, B.hp - n); B.dmg[who] = (B.dmg[who] || 0) + n;
    for(const P of this.C().phases) if(!B.done[P.id] && before > P.at && B.hp / B.max <= P.at) this.startPhase(P);
    if(B.hp <= 0) this.win();
    return n;
  },
  startPhase(P){
    const B = this.boss(); B.done[P.id] = 1; B.phase = P.id; B.phaseUntil = Date.now() + this.C().phaseTime * 1000;
    if(P.adds) B.adds = Array.from({length: P.adds}, () => Math.round(B.max * P.addHp));
    if(this.open()) BOSS.note(P.name, P.text);
  },
  endPhase(){ const B = this.boss(); if(B){ B.phase = null; B.phaseUntil = 0; } },
  win(){
    const R = this.data(), B = R.boss, W = this.C().rewards, f = W.growth ** (B.tier - 1), got = [], loot = {}, extra = [];   // (loot, extra: for the message)
    const total = Object.values(B.dmg).reduce((a, b) => a + b, 0) || 1, share = id => (B.dmg[id] || 0) / total;
    const give = (id, n) => { n = Math.round(n); if(n > 0){ gain(id, n); loot[id] = (loot[id] || 0) + n; got.push(`${fmt(n)} ${itemOf(id)?.name || id}`); } };
    // The Mine crew: your best ore; the Forest crew: your best logs; the Hunter: hides, meat and bone; the
    // Dungeon party: boss gear (a piece, more likely the more they did); everyone: gold.
    const lvM = SKILLS.level('mining'), ore = [...CFG.ores].filter(o => (o.level || 1) <= lvM).pop();
    if(ore) give(ore.id, W.ore * f * (share('mine') + share('you') * 0.5));
    const lvW = SKILLS.level('woodcutting'), tree = [...CFG.trees].filter(t => t.level <= lvW).pop();
    if(tree && share('forest')) give(tree.log, W.logs * f * share('forest'));
    if(share('hunt')) for(const id of ['leather', 'meat', 'bone']) give(id, W.hide * f * share('hunt'));
    if(share('dungeon') && Math.random() < Math.min(1, share('dungeon') * 2 + 0.25)){
      const P = DUNGEON.C().gear.pieces, p = P[randomInt(P.length)], D = DUNGEON.data(); (D.gear ||= {})[p.id] = (D.gear[p.id] || 0) + W.gear; got.push(p.name); extra.push(`Boss gear: ${p.name}`);
    }
    const gold = Math.round(W.gold * f); S.gold += gold; loot.gold = gold; got.push(`${fmt(gold)} gold`);
    const [g0, g1] = this.C().goldenSeeds; give('goldenSeed', (g0 + randomInt(g1 - g0 + 1)) * f);   // (for the Farm)
    const tokens = W.tokens * B.tier; R.tokens += tokens; got.push(`${tokens} raid token${tokens > 1 ? 's' : ''}`); extra.push(got.at(-1));
    let first = false;
    if(B.tier > (R.best || 0)){ first = true; R.best = B.tier; R.kills.push({tier: B.tier, name: B.name, t: Date.now()}); const A = S.asc ||= {count: 0, points: 0, perks: {}}; A.points = (A.points || 0) + W.ascPoints; got.push(`${W.ascPoints} ascension points`); extra[extra.length - 1] += `, ${got.at(-1)}`; DGHALL.raidBanners = null; }
    R.last = {won: true, name: B.name, tier: B.tier, got, first, t: Date.now()};
    if(this.open()){ const S2 = this.C().show; this.stop = S2.hitStop; this.outro = {t: 0, pic: RAID_PICS.cracked[3]}; this.shake = 0.7; buzz?.(120, 'drop'); }   // (the final blow: a freeze, then it falls)
    R.tier = B.tier + 1; R.boss = null; tally('raids');
    INBOX.add?.(`Raid won: ${B.name}`, got.join(', '));
    MSG.win(first ? `First win, tier ${B.tier}` : `Raid won, tier ${B.tier}`, B.name, loot, extra, this.open());
    drawCounters(); renderInventory(); save(); if(!this.outro) this.fill();   // (falling: the results once it's down, see draw)
  },
  lose(){
    const R = this.data(), B = R.boss; if(!B) return;
    R.last = {won: false, name: B.name, tier: B.tier, got: [], t: Date.now()};
    R.boss = null; R.horn = Math.round(this.C().horn.need / 2);   // (it got away: the horn is still half full)
    INBOX.add?.(`Raid lost: ${B.name}`, 'It got away. The horn is still half full.');
    save(); this.fill();
  },
  // A crew slammed (the boss's attack): their defence blocks some.
  slam(){
    const B = this.boss(); if(!B) return;
    const up = this.crews().filter(c => this.up(c)); if(!up.length) return;
    const c = up[randomInt(up.length)], crew = (c.members || []).map(m => m.id && ROSTER.byId(m.id)).filter(Boolean);
    const n = Math.max(1, Math.round(this.C().slam * this.C().slamGrowth ** (B.tier - 1) * (1 - this.crewDef(c)) * (1 - this.guardCut(c)) * Math.max(0.5, 1 + crew.reduce((a, w) => a + WTRAITS.effect(w, 'slam'), 0))));   // (Shield wall: less, at most half off)
    for(const w of crew) if(w.role === 'guard') WTRAITS.count(w, 'slams');   // (see Shield wall)
    (B.crews ||= {})[c.id] = Math.max(0, this.hpOf(c) - n);
    this.slamAt = {id: c.id, t: 0, n};
    if(!B.crews[c.id] && this.open()) MSG.tip(`${c.name} knocked out`, 'Heal them with cooked food', {icon: 'cookedFish'});
    if(c.roles?.guard && this.open()) this.pop(c.id, 'Guarded', '#8ab8ff', true);
  },

  // ----- Medics and the supply chest -----
  // Every "every" seconds: each Medic in a crew still standing heals the most hurt crew (one knocked out too).
  medics(){
    const B = this.boss(); if(!B) return;
    const M2 = this.C().roles.medic, crews = this.crews(), n = crews.filter(c => this.up(c)).reduce((a, c) => a + (c.roles.medic || 0), 0); if(!n) return;
    const hurt = crews.filter(c => this.hpOf(c) < this.crewHp(c)).sort((a, b) => this.hpOf(a) / this.crewHp(a) - this.hpOf(b) / this.crewHp(b))[0]; if(!hurt) return;
    const full = this.crewHp(hurt), add = Math.max(1, Math.round(full * M2.heal * n));
    (B.crews ||= {})[hurt.id] = Math.min(full, this.hpOf(hurt) + add);
    if(this.open()) this.pop(hurt.id, '+' + add, '#7fe07f', true);
  },
  // The chest's food into a crew until it has "upTo" of its health (cheapest first). How many were eaten.
  chestFeed(c, upTo){
    const B = this.boss(), ch = this.data().chest, full = this.crewHp(c), heal = CFG.boss.heal; let hp = this.hpOf(c), ate = 0;
    for(const id of Object.keys(heal).sort((a, b) => heal[a] - heal[b])) while(ch[id] > 0 && hp < full * upTo){ ch[id]--; hp += heal[id]; ate++; }
    if(ate) (B.crews ||= {})[c.id] = Math.min(full, hp);
    return ate;
  },
  supplyItems(){ return [...Object.keys(CFG.boss.heal), ...CFG.boosts.map(b => b.id), 'bomb'].map(id => itemOf(id)).filter(Boolean); },
  potionIds(){ return CFG.boosts.map(b => b.id); },
  // Live: food for crews that are low, a bomb now and then, a potion when the last one has worn off.
  supplies(dt){
    const B = this.boss(), R = this.data(), ch = R.chest, Sp = this.C().supplies; if(!B) return;
    if((this.eatT = (this.eatT ?? Sp.eatGap) - dt) <= 0){ this.eatT = Sp.eatGap;
      for(const c of this.crews()) if(this.hpOf(c) < this.crewHp(c) * Sp.eatBelow && this.chestFeed(c, 1) && this.open()) this.pop(c.id, 'Ate', '#ffd08a', true); }
    if(!this.fedOn()){ const d = this.fedMeals().find(m => ch[m.id] > 0);
      if(d){ ch[d.id]--; R.fedUntil = Date.now() + d.fed * 1000; if(this.open()) this.pop(0, 'Well fed!', '#ffd08a'); } }
    if(!this.potionOn()){ const id = this.potionIds().find(p => ch[p] > 0);
      if(id){ ch[id]--; R.potionUntil = Date.now() + Sp.potionSeconds * 1000; if(this.open()) this.pop(0, 'Brew!', '#7fe07f'); } }
    if((this.bombT = (this.bombT ?? Sp.bombEvery) - dt) <= 0){ this.bombT = Sp.bombEvery;
      if(ch.bomb > 0){ ch.bomb--; const n = B.max * Sp.bomb * (B.adds.length ? Sp.bombAdds : 1);
        if(this.open()) (this.shots ||= []).push({kind: 'bomb', t: 0, dur: 0.8, from: {x: (Math.random() - 0.5) * 40, y: 20}, n});
        this.hurt('you', n); } }
  },
  // The supply chest's window: what's in it, what you have, and buttons to put things in or take them back.
  openSupplies(anchor){
    this.supAnchor = anchor;
    const ch = this.data().chest, Sp = this.C().supplies, items = this.supplyItems().filter(it => S.inv[it.id] > 0 || ch[it.id] > 0);
    const rows = items.map(it => `<div class="poprow rsup"><img alt="" src="${it.icon}"${iconSize(it, true)}><span class="rtext"><b>${esc(it.name)}</b><small>In chest ${fmt(ch[it.id] || 0)} · have ${fmt(S.inv[it.id] || 0)}</small></span>
      <span class="rsupbtns"><button class="sell" data-raidstock="${it.id}:10"${S.inv[it.id] > 0 && (ch[it.id] || 0) < Sp.cap ? '' : ' disabled'}>+10</button><button class="sell" data-raidstock="${it.id}:all"${S.inv[it.id] > 0 && (ch[it.id] || 0) < Sp.cap ? '' : ' disabled'}>All</button><button class="sell" data-raidtake="${it.id}"${ch[it.id] > 0 ? '' : ' disabled'}>Back</button></span></div>`).join('');
    SLOTPOP.custom(anchor, 'Supply chest', `<div class="poplist popin"><p class="placenote">Used by itself, also while you're away. Food heals a crew that's low (or knocked out), a bomb is thrown every ${Sp.bombEvery} seconds, and a potion makes every crew hit ${Math.round(Sp.potionHit * 100)}% harder for ${Sp.potionSeconds} seconds. A farmhouse breakfast or prize pie leaves every crew Well fed: ${Math.round(this.C().fed.hit * 100)}% harder.</p>
      ${rows || '<div class="stub">Cook food, brew potions or find bombs to stock it.</div>'}</div>`);
  },
  stock(v){
    const [id, amt] = v.split(':'), ch = this.data().chest, cap = this.C().supplies.cap;
    const n = Math.min(amt === 'all' ? S.inv[id] || 0 : Math.min(+amt, S.inv[id] || 0), cap - (ch[id] || 0)); if(n <= 0) return;
    S.inv[id] -= n; ch[id] = (ch[id] || 0) + n; renderInventory(); save(); this.openSupplies(this.supAnchor); this.hud();
  },
  take(id){
    const ch = this.data().chest, n = ch[id] || 0; if(!n) return;
    delete ch[id]; gain(id, n); renderInventory(); save(); this.openSupplies(this.supAnchor); this.hud();
  },
  // Who's in each crew and their roles: tap a Worker for their window (pick a role there).
  openCrews(anchor){
    this.crewAnchor = anchor;
    const Rl = this.C().roles;
    const legend = [['guard', `Guards take ${Math.round(Rl.guard.slamCut * 100)}% of a slam each`], ['medic', 'Medics heal the most hurt crew'], ['fighter', 'Fighters hit harder in phases'], ['miner', "Miners dig at it while it's burrowed"]]
      .map(([r, text]) => `<p class="rlegend">${ROLES.pic(r)}<span>${esc(text)}</span></p>`).join('');
    const crews = this.crews().map(c => `<p class="rtitle">${esc(c.name)}</p><div class="rwho">${c.members.map(m => m.kind === 'miner'
      ? `<span class="rmember">${esc('You')}</span>`
      : `<button class="rmember" data-raidwho="${m.id}">${ROLES.pic(m.role)}${esc(ROSTER.byId(m.id)?.name || '')}</button>`).join('')}</div>`).join('');
    SLOTPOP.custom(anchor, 'Raid crews', `<div class="poplist popin">${legend}${crews || '<div class="stub">No crews yet.</div>'}<p class="placenote">A role is picked in a Worker's window and counts everywhere they work.</p></div>`);
  },
  heal(id){
    const B = this.boss(), c = this.crew(id); if(!B || !c) return;
    const full = this.crewHp(c); let hp = this.hpOf(c), ate = 0;
    for(const [food, n] of HEALTH.foods()) while(S.inv[food] > 0 && hp < full){ S.inv[food]--; hp += n; ate++; }
    if(!ate) return MSG.tip('No cooked food', 'Cook fish or meat to heal', {icon: 'cookedFish'});
    (B.crews ||= {})[id] = Math.min(full, hp); renderInventory(); save(); this.fill();
  },
  // Your tap on the boss (or a minion).
  tap(){
    const B = this.boss(); if(!B || this.intro) return;
    const n = tapDamage() * EQUIP.attack('miner') * EQUIP.crit('miner') * (1 + this.shopBonus('hit'));
    if(B.phase === 'burrow') return this.pop(0, 'Burrowed', '#aaa');
    this.hurt('you', n); this.pop(0, fmt(Math.max(1, Math.round(n))) + (EQUIP.critNow ? '!' : ''), EQUIP.critNow ? '#ffd84a' : '#fff');
    this.shake = 0.1; buzz?.(8);
  },

  // ----- Every frame (in every window), and catching up after being away -----
  hitT: 0, slamT: 8,
  step(dt){
    const R = S.raid; if(!R?.boss) { if(this.open()) this.draw(dt); return; }
    const now = Date.now();
    if(now - (R.t || now) > 5000){ this.update(); if(!R.boss) return; }   // (back after a while away: catch up first)
    const B = R.boss;
    if(now >= B.until) return this.lose();
    if(B.phase && B.phase !== 'adds' && now >= B.phaseUntil) this.endPhase();
    if(this.intro){ this.intro.t += dt; if(this.intro.t >= this.C().show.introTime) this.intro = null; R.t = now; if(this.open()) this.draw(dt); return; }   // (rising: the crews wait)
    if((this.medT = (this.medT ?? this.C().roles.medic.every) - dt) <= 0){ this.medT = this.C().roles.medic.every; this.medics(); }
    this.supplies(dt); if(!R.boss) return;
    this.hitT += dt;
    while(this.hitT >= this.C().hitEvery && R.boss){
      this.hitT -= this.C().hitEvery;
      for(const c of this.crews()){
        if(!this.up(c) || !R.boss) continue;
        const m = this.boost(c); if(!m) continue;
        const n = this.hurt(c.id, c.hit * c.members.length * m);
        if(this.open() && n){ this.pop(c.id, fmt(Math.max(1, Math.round(n))), '#cfe8ff'); this.shoot(c); }
      }
    }
    if(R.boss && (this.slamT -= dt) <= 0){ this.slamT = this.C().slamEvery; this.slam(); }
    R.t = now;
    if(this.open()) this.draw(dt);
  },
  // Away (the game closed): the crews kept going at awayRate (no phases or slams while away).
  update(){
    const R = S.raid; if(!R?.boss) return;
    const now = Date.now(), away = Math.min(now, R.boss.until) - (R.t || now);
    if(away > 5000){
      const from = R.t || now, B = R.boss, ch = this.data().chest, Sp = this.C().supplies, note = [];
      R.t = now;
      // Back up: one Medic in a crew still standing gets every crew up; otherwise the chest's food does.
      const crews0 = this.crews(), medic = crews0.some(c => this.up(c) && c.roles.medic);
      for(const c of crews0) if(!this.up(c) || medic){ if(medic) (B.crews ||= {})[c.id] = this.crewHp(c); else if(this.chestFeed(c, 1)) note.push(c.name + ' ate'); }
      // Potions: one after another for as long as they last; bombs: one every bombAwayEvery seconds.
      const sec = away / 1000, left = Math.max(0, ((R.potionUntil || 0) - from) / 1000);
      let brews = 0; while(left + brews * Sp.potionSeconds < sec){ const id = this.potionIds().find(p => ch[p] > 0); if(!id) break; ch[id]--; brews++; }
      const covered = Math.min(sec, left + brews * Sp.potionSeconds); if(brews) R.potionUntil = from + covered * 1000;
      let fedS = Math.max(0, ((R.fedUntil || 0) - from) / 1000), meals = 0;   // (Well fed: farm meals one after another too)
      while(fedS < sec){ const d = this.fedMeals().find(m => ch[m.id] > 0); if(!d) break; ch[d.id]--; fedS += d.fed; meals++; }
      const fedCovered = Math.min(sec, fedS); if(meals) R.fedUntil = from + fedS * 1000;
      const bombs = Math.min(ch.bomb || 0, Math.floor(sec / Sp.bombAwayEvery));
      if(bombs){ ch.bomb -= bombs; const b = bombs * B.max * Sp.bomb; B.dmg.you = (B.dmg.you || 0) + b; B.hp = Math.max(0, B.hp - b); }
      if(meals) note.push(meals + ' farm meal' + (meals > 1 ? 's' : '')); if(brews) note.push(brews + ' potion' + (brews > 1 ? 's' : '')); if(bombs) note.push(bombs + ' bomb' + (bombs > 1 ? 's' : ''));
      if(note.length) this.awayNote = {text: 'While away: ' + note.join(', '), until: now + 15000};
      if(B.hp <= 0) return this.win();
      let n = 0; for(const c of this.crews()) if(this.up(c)) n += c.hit * c.members.length * (c.id === 'mine' || !R.boss.phase ? 1 : 0.5);
      const dmg = n / this.C().hitEvery * (away / 1000) * this.C().awayRate * (1 + Sp.potionHit * covered / sec) * (1 + this.C().fed.hit * fedCovered / sec);
      if(dmg > 0){ for(const c of this.crews()) if(this.up(c)) R.boss.dmg[c.id] = (R.boss.dmg[c.id] || 0) + dmg * c.hit * c.members.length / n; R.boss.hp = Math.max(0, R.boss.hp - dmg); if(R.boss.hp <= 0) return this.win(); }
    }
    if(now >= R.boss.until) this.lose();
    if(this.open()) this.hud();
  },

  // ----- The window -----
  show(){
    if(SHEET.phone.matches) SHEET.setOpen(false);
    FOREST.hide(); POND.hide(); for(const p of PLACES) p.hide();
    SCREEN.panel('Raid', ''); SCREEN.current = 'raid'; $('screen').classList.add('compact');
    this.outro = null; this.stop = 0; this.update(); this.fill(); FULL.button(); this.fit(false);
  },
  hide(){ if(this.open()) SCREEN.close(); },
  fill(){
    if(!this.open()) return;
    const R = this.data(), B = R.boss, C = this.C();
    const last = R.last && !B ? `<p>${R.last.won ? `Beat ${esc(R.last.name)} (tier ${R.last.tier}): ${esc(R.last.got.join(', '))}` : `${esc(R.last.name)} got away.`}</p>` : '';
    const idle = B ? '' : `<div class="rhorn"><p class="rtitle">Raid horn · Tier ${R.tier}</p>
        <span class="cbar"><i style="width:${R.horn / C.horn.need * 100}%"></i></span>
        <p>${this.full() ? 'The horn is full: call the raid boss!' : 'Fills from everything you do: mining, chopping, the Dungeon, hunting, bosses.'}</p>
        ${UI.buy('raid', 'Summon', {value: 'summon', off: !(this.full()), wide: true, note: `${this.full() ? esc(C.bosses[(R.tier - 1) % C.bosses.length]) : Math.floor(R.horn / C.horn.need * 100) + '%'}`})}${last}</div>`;
    screenBody().innerHTML = `<div class="furnace forestwin raidwin"><div class="fview rview">
      <div class="rtop" id="raidTop"></div>
      ${idle}
      <div class="rcrews" id="raidCrews"></div>
      <div class="rbtns"><button class="buy rshop" data-raidcrews><span>Crews</span><small>roles</small></button><button class="buy rshop" data-raidsup><span>Chest</span><small id="raidSupN">${this.chestCount()}</small></button><button class="buy rshop" data-raid="shop"><span>Shop</span><small>${R.tokens} tok.</small></button></div>
    </div></div>`;
    screenBody().querySelector('.fview').prepend(this.view());
    this.hud();
  },
  chestCount(){ const n = Object.values(this.data().chest).reduce((a, b) => a + b, 0); return n ? fmt(n) + ' in' : 'empty'; },
  hud(){
    const top = $('raidTop'), list = $('raidCrews'); if(!top) return;
    const supN = $('raidSupN'), sn = this.chestCount(); if(supN && supN.textContent !== sn) supN.textContent = sn;
    const B = this.boss();
    const phase = B?.phase ? this.C().phases.find(p => p.id === B.phase) : null;
    const t = B ? `<p class="rtitle">${esc(B.name)} · Tier ${B.tier}</p><span class="cbar"><i style="width:${B.hp / B.max * 100}%"></i></span>
      <p class="rline">${fmt(Math.ceil(B.hp))} / ${fmt(B.max)} · ${clock(Math.max(0, Math.round((B.until - Date.now()) / 1000)))} left</p>
      ${phase ? `<p class="rphase">${esc(phase.name)}: ${esc(phase.text)}${B.adds.length ? ` (${B.adds.length} left)` : ''}</p>` : ''}
      ${this.fedOn() ? `<p class="rline">Well fed: crews hit ${Math.round(this.C().fed.hit * 100)}% harder · ${clock(Math.ceil((S.raid.fedUntil - Date.now()) / 1000))}</p>` : ''}
      ${this.potionOn() ? `<p class="rline">Potion: crews hit ${Math.round(this.C().supplies.potionHit * 100)}% harder · ${clock(Math.ceil((S.raid.potionUntil - Date.now()) / 1000))}</p>` : ''}
      ${this.awayNote?.until > Date.now() ? `<p class="rline">${esc(this.awayNote.text)}</p>` : ''}` : '';
    if(top.dataset.h !== t){ top.dataset.h = t; top.innerHTML = t; }
    const total = B ? Object.values(B.dmg).reduce((a, b) => a + b, 0) || 1 : 1;
    const l = B ? this.crews().map(c => { const hp = this.hpOf(c), full = this.crewHp(c);
      return `<div class="rcrew${hp ? '' : ' down'}"><b>${esc(c.name.replace(' crew', '').replace(' party', ''))}</b><span class="cbar"><i style="width:${hp / full * 100}%"></i></span>
        <small>${Math.round((B.dmg[c.id] || 0) / total * 100)}%${this.boost(c) !== 1 ? ` · ×${Math.round(this.boost(c) * 10) / 10}` : ''}</small><span class="rroles">${['guard', 'medic', 'fighter'].filter(r => c.roles[r]).map(r => ROLES.pic(r) + (c.roles[r] > 1 ? c.roles[r] : '')).join('')}</span>${hp < full ? `<button class="rheal" data-raidheal="${c.id}"${HEALTH.hasFood() ? '' : ' disabled'}>Heal</button>` : ''}</div>`; }).join('') : '';
    if(list.dataset.h !== l){ list.dataset.h = l; list.innerHTML = l; }
  },
  openShop(anchor){
    const R = this.data();
    SLOTPOP.custom(anchor, `Raid shop · ${R.tokens} tokens`, `<div class="poplist popin">${this.C().shop.map(x => `<button class="poprow${this.owns(x.id) ? ' on' : ''}" data-raidbuy="${x.id}"${this.owns(x.id) || R.tokens < x.price ? ' disabled' : ''}>
      <span class="rtext"><b>${esc(x.name)}</b><small>${esc(x.text)}</small></span><span class="rcost">${this.owns(x.id) ? 'Owned' : x.price + ' tokens'}</span></button>`).join('')}
      ${R.kills.length ? `<p class="placenote">Raid trophies: ${R.kills.map(k => esc(k.name) + ' (tier ' + k.tier + ')').join(', ')}</p>` : ''}</div>`);
  },
  buy(id){
    const R = this.data(), x = this.C().shop.find(s => s.id === id); if(!x || this.owns(id) || R.tokens < x.price) return;
    R.tokens -= x.price; R.shop[id] = 1; save(); SLOTPOP.close(); this.fill();
  },

  // ----- Drawing: the boss far ahead, the crews in a half circle in front of it -----
  fit(full){
    let {W, H} = this.size0;
    if(full){ const r = screenBody().getBoundingClientRect(); W = Math.max(W, Math.floor(r.width / M.px)); H = Math.max(100, Math.floor(r.height / M.px)); }
    this.camF = 150 * W / this.size0.W; this.cy = H - 57 * W / this.size0.W;   // (bigger: zoomed in to fill the width, the crews near the bottom)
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
    c.addEventListener('pointerdown', e => { e.preventDefault();
      const b = c.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * this.W, y = (e.clientY - b.top) / b.height * this.H, h = this.bossBox;
      if(h && x >= h.x0 && x <= h.x1 && y >= h.y0 && y <= h.y1) this.tap(); });
    return c;
  },
  proj(x, y, h = 0){
    const sp = Math.sin(this.camPitch), cp = Math.cos(this.camPitch), rx = x, ry = h - this.camEye, rz = this.camBack - y;
    const yc = ry * cp + rz * sp, zc = -ry * sp + rz * cp; if(zc <= 1) return null;
    const k = this.camF / zc; return {x: this.W / 2 + rx * k, y: (this.cy ?? 93) - yc * k, d: zc, k};
  },
  tile(){
    if(this.tilePx) return this.tilePx;
    const src = FOREST.pics.thick; if(!src?.complete || !src.naturalWidth) return null;
    const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'); x.drawImage(src, 0, 0);
    x.globalCompositeOperation = 'multiply'; x.fillStyle = '#8a7a6a'; x.fillRect(0, 0, 16, 16);
    return this.tilePx = new Uint32Array(x.getImageData(0, 0, 16, 16).data.buffer);
  },
  // A crew member's picture (Workers keep their own pixel size): the miner, or a Worker in their colours.
  // (Their own face; knocked out, closed eyes.)
  memberPic(m, down){
    if(m.kind === 'miner') return (this.owns('crown') ? HUNT_PICS.crowned : HUNT_PICS.miner)[0];
    const fi = down ? CFG.workerSprite.downFace : faceOf(ROSTER.byId(m.id));
    const key = 'm' + m.look + (m.axe ? 'a' + (WORKERINFO.forestAxe(m.wi)?.id || '') : '') + 'f' + fi, cache = this.mpics ||= {};
    if(cache[key]) return cache[key];
    const S2 = CFG.workerSprite, body = FOREST.pics['w_stand' + (m.look ?? 0)], face = FOREST.pics.faces?.[fi];
    if(!body?.complete || !face?.complete) return null;
    const c = document.createElement('canvas'); c.width = S2.w + 12; c.height = S2.h + 4; const g = c.getContext('2d');
    g.drawImage(body, 6, 4); const [fx, fy] = S2.faceAt.stand; g.drawImage(face, 6 + fx, 4 + fy);
    if(m.axe){ const axe = WORKERINFO.forestAxe(m.wi); if(axe) try { FOREST.drawHeld(g, axe, 6, 4, S2.w, S2.h, 'right'); } catch(e){ return null; } }   // (their own axe; not loaded yet: next frame)
    return cache[key] = c;
  },
  pop(crew, text, color, over = false){ this.pops.push({crew, text, color, t: 0, dx: (Math.random() - 0.5) * 20, over}); },
  // A crew's weapon flying at the boss: the Mine crew's pickaxes and the Forest crew's axes spin, the Hunter's
  // arrows and the Dungeon party's swords point where they fly.
  shoot(c){
    const kind = {mine: 'pick', forest: 'axe', hunt: 'arrow', dungeon: 'sword'}[c.id], s = this.spots?.[c.id]; if(!kind || !s) return;
    (this.shots ||= []).push({kind, t: 0, dur: kind === 'arrow' ? 0.35 : 0.5, from: {x: s.x + (Math.random() - 0.5) * 16, y: s.y}});
    if(this.shots.length > 30) this.shots.shift();
  },
  draw(dt){
    if(!this.canvas?.isConnected || OFFLINE.quiet) return;
    const frozen = this.stop > 0; if(frozen){ this.stop -= dt; dt = 0; }   // (the final blow: everything stands still for a moment)
    this.clock += dt;
    const W = this.W, H = this.H, px = new Uint32Array(this.img.data.buffer), tile = this.tile(), sp = Math.sin(this.camPitch), cp = Math.cos(this.camPitch), f = this.camF;
    const sky = 0xff2a1e1a;
    for(let y = 0; y < H; y++){
      const dyc = ((this.cy ?? 93) - y) / f, vy = dyc * cp - sp, row = y * W;
      if(vy >= -1e-4 || !tile){ for(let x = 0; x < W; x++) px[row + x] = sky; continue; }
      const t = this.camEye / -vy, gy = this.camBack - (dyc * sp + cp) * t, fog = Math.min(1, Math.max(0, (t - 180) / 160)), ty = ((Math.floor(gy) % 16) + 16) % 16;
      for(let x = 0; x < W; x++){
        const gx = (x - W / 2) / f * t, p = tile[ty * 16 + (((Math.floor(gx) % 16) + 16) % 16)];
        if(!fog){ px[row + x] = p; continue; }
        const r = p & 255, g = p >> 8 & 255, b = p >> 16 & 255;
        px[row + x] = (0xff000000 | (b + (26 - b) * fog) << 16 | (g + (30 - g) * fog) << 8 | (r + (42 - r) * fog)) >>> 0;
      }
    }
    const g = this.g; g.putImageData(this.img, 0, 0); g.imageSmoothingEnabled = false;
    const B = this.boss(), list = [];
    // The boss (or, with none, its empty spot), huge; minions in front of it.
    this.bossBox = null;
    const SH = this.C().show, intro = B && this.intro ? Math.min(1, this.intro.t / SH.introTime) : 1;
    if(B){
      const rising = intro < 1, shake = this.shake > 0 || rising ? Math.round(Math.sin(this.clock * (rising ? 60 : 90))) : 0; this.shake = Math.max(0, this.shake - dt);
      const burrow = B.phase === 'burrow', pic = RAID_PICS.cracked[Math.min(3, Object.keys(B.done).length)], ease = 1 - (1 - intro) ** 3;
      const p = this.proj(shake, -60, burrow ? -30 : -70 * (1 - ease));
      if(p) list.push({p, pic, scale: 3.2, boss: true, alpha: burrow ? 0.5 : Math.min(1, 0.2 + intro * 1.2), tint: B.phase === 'thicket'});
      B.adds.forEach((h, k) => { const q = this.proj((k - (B.adds.length - 1) / 2) * 26, -20, Math.abs(Math.sin(this.clock * 4 + k)) * 3); if(q) list.push({p: q, pic: RAID_PICS.add, scale: 1.4}); });
    } else if(this.outro){   // beaten: it shudders, sinks into the ground and fades
      const O = this.outro; O.t += dt; const u = Math.min(1, O.t / SH.outroTime), shake = Math.round(Math.sin(this.clock * 70) * (1 - u) * 2);
      const p = this.proj(shake, -60, -60 * u * u); if(p) list.push({p, pic: O.pic, scale: 3.2, alpha: 1 - u});
      if(u >= 1){ this.outro = null; this.fill(); }
    }
    // The crews: in a half circle in front of the boss, each one together.
    const crews = this.crews(), spots = [];
    crews.forEach((c, ci) => {
      const a0 = Math.PI * (0.15 + 0.7 * ci / Math.max(1, crews.length)), a1 = Math.PI * (0.15 + 0.7 * (ci + 1) / Math.max(1, crews.length)), shown = c.members.slice(0, 6);
      const down = B && !this.up(c);
      shown.forEach((m, k) => {
        const a = a0 + (a1 - a0) * (k + 0.5) / shown.length, x = Math.cos(a) * 88, y = -60 + Math.sin(a) * 66, pic = this.memberPic(m, down);
        const cheer = this.outro ? Math.max(0, Math.sin(this.clock * 10 + k * 1.3 + ci)) * 8 : 0;   // (beaten: everyone jumps for joy)
        const hop = cheer || (B && !down && !this.intro ? Math.max(0, Math.sin(this.clock * 6 + k + ci * 2)) * 2 : 0), p = this.proj(x, y, hop);
        if(p && pic) list.push({p, pic, member: true, alpha: down ? 0.4 : 1, slam: this.slamAt?.id === c.id && this.slamAt.t < 0.3});
      });
      const mid = (a0 + a1) / 2; spots[c.id] = {x: Math.cos(mid) * 88, y: -60 + Math.sin(mid) * 66};
    });
    this.spots = spots;
    list.sort((a, b) => b.p.d - a.p.d);
    for(const o of list){
      const {p, pic} = o, k = o.member ? 1 : p.k * (o.scale || 1), sw = Math.round(pic.width * k), sh = Math.round(pic.height * k), x0 = Math.round(p.x - sw / 2), y0 = Math.round(p.y - sh);
      g.globalAlpha = o.alpha ?? 1;
      const fx = o.slam ? 'brightness(2) sepia(1) hue-rotate(-50deg) saturate(4)' : o.tint ? 'hue-rotate(80deg)' : null;   // (only set when needed: a filter is slow to set)
      if(fx && 'filter' in g) g.filter = fx;
      g.drawImage(pic, x0, y0, sw, sh);
      if(fx && 'filter' in g) g.filter = 'none'; g.globalAlpha = 1;
      if(o.boss) this.bossBox = {x0, y0, x1: x0 + sw, y1: y0 + sh};
    }
    // The slam: a shockwave line towards the crew it hit.
    if(this.slamAt){ this.slamAt.t += dt; const s = spots[this.slamAt.id];
      if(s && this.slamAt.t < 0.5){ const a = this.proj(0, -60), b = this.proj(s.x, s.y); if(a && b){ g.strokeStyle = 'rgba(255,90,58,' + (1 - this.slamAt.t * 2) + ')'; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }
        if(b && this.slamAt.t < 0.02) this.pops.push({crew: this.slamAt.id, text: '-' + this.slamAt.n, color: '#ff5a5a', t: 0, dx: 0, at: s}); } }
    // The crews' weapons and the supply bombs, flying at the boss (each at its own pixel size).
    for(const s of this.shots ||= []) s.t += dt;
    for(const s of this.shots){
      const u = Math.min(1, s.t / s.dur), arc = s.kind === 'arrow' ? 8 : s.kind === 'bomb' ? 70 : 28, at = u2 => this.proj(s.from.x * (1 - u2), s.from.y + (-60 - s.from.y) * u2, 8 + 32 * u2 + Math.sin(Math.PI * u2) * arc);
      const p = at(u); if(!p) continue;
      if(s.kind === 'bomb'){ const img = this.bombImg ||= Object.assign(new Image(), {src: CFG.bomb.frames[0]}); if(img.complete) g.drawImage(img, Math.round(p.x - 6), Math.round(p.y - 6)); }
      else {
        const base = RAID_PICS.shots[s.kind], q = at(Math.min(1, u + 0.05)), spin = s.kind === 'pick' || s.kind === 'axe';
        const k = spin ? Math.floor(this.clock * 14) : q ? Math.round(Math.atan2(q.y - p.y, q.x - p.x) / (Math.PI / 2)) : 0, pic = RAID_PICS.turn(base, k);
        g.drawImage(pic, Math.round(p.x - pic.width / 2), Math.round(p.y - pic.height / 2));
      }
      if(u >= 1 && s.kind === 'bomb' && !s.boom){ s.boom = 1; this.shake = 0.3; this.pops.push({text: 'BOOM', color: '#ffa03a', t: 0, dx: s.from.x * 0.2}); buzz?.(30, 'drop'); }
    }
    this.shots = this.shots.filter(s => s.t < s.dur);
    // Damage numbers (over the boss; a slam's, a heal's and a meal's over the crew).
    for(const q of this.pops) q.t += dt; this.pops = this.pops.filter(q => q.t < 0.8).slice(-24);
    for(const q of this.pops){
      if(q.over && !q.at && this.spots?.[q.crew]) q.at = this.spots[q.crew];
      const at = q.at ? this.proj(q.at.x, q.at.y, 26 + q.t * 14) : this.proj(q.dx, -60, 70 + q.t * 20), pic = at && DGROOM.popPic(q.text, q.color); if(!pic) continue;
      g.globalAlpha = q.t > 0.5 ? 1 - (q.t - 0.5) / 0.3 : 1; g.drawImage(pic, Math.round(at.x - pic.width / 2), Math.round(at.y - pic.height)); g.globalAlpha = 1;
    }
    // Summoned: the screen darkens while it rises, its name over it. The final blow: a white flash.
    if(B && this.intro){ g.fillStyle = `rgba(0,0,0,${0.55 * (1 - intro)})`; g.fillRect(0, 0, W, H);
      const name = DGROOM.popPic(B.name, '#ff6a4a'), sub = DGROOM.popPic('answers the horn', '#ffd8a0');
      const ty = Math.round(H * 0.42);   // (under the boss's name bar, over the crews)
      if(name){ g.globalAlpha = Math.min(1, intro * 3); g.drawImage(name, Math.round(W / 2 - name.width / 2), ty); if(sub) g.drawImage(sub, Math.round(W / 2 - sub.width / 2), ty + 2 + name.height); g.globalAlpha = 1; } }
    if(frozen){ g.fillStyle = `rgba(255,255,255,${Math.min(0.8, this.stop / this.C().show.hitStop)})`; g.fillRect(0, 0, W, H); }
    if((this.hudT = (this.hudT || 0) - dt) <= 0 || frozen){ this.hudT = 0.3; this.hud(); }
  },
};
TALLY_HOOKS.push((what, n) => RAID.feed(what, n));

// Raid banners in the Dungeon's hallway: one for each raid tier you've beaten (your 1st place banner, in red,
// with the tier on it), hung on the walls between the pillars.
DGHALL.raidBannerPics = function(){
  if(this.raidBanners) return this.raidBanners;
  const K = S.raid?.kills || []; if(!K.length || !spriteReady('dungeonIcons')) return [];
  return this.raidBanners = K.map(k => {
    const c = document.createElement('canvas'); c.width = 17; c.height = 25; const g = c.getContext('2d');
    g.filter = 'hue-rotate(-50deg) saturate(1.6)'; g.drawImage(spriteCut('dungeonIcons', 0, 16, 17, 25), 0, 0); g.filter = 'none';
    return this.banner(c, 'R' + String(k.tier).slice(0, 2));
  });
};

// ===== THE RAID IN THE LIST OF AREAS (see AREAS) =====
AREAS.add({id: 'raid', station: 'raid', show: () => RAID.show(), step: dt => RAID.step(dt), update: () => RAID.update()});   // (update: the crews' damage while away)
