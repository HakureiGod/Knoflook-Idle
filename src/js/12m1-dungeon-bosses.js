import {CFG} from './00-settings.js';
import {fmt, randomInt} from './01-basics.js';
import {itemOf, pixelIcon} from './10-items-pictures.js';
import {DGROOM} from './12l-dungeon-room.js';
import {DUNGEON} from './12m-dungeon.js';
import {MSG} from './13a-messages.js';
// ----- DUNGEON BOSSES (CFG.dungeon.bosses): a boss for each floor theme -----
// Each theme names its boss (CFG.dungeon.themes' "boss"). A boss is one big enemy (see DUNGEON.enemiesFor) with its
// id on it (bossId); every slamEvery-th of its attacks is its own special move (special), and beating it puts its
// own material in the bag (beaten), for the boss gear recipes at the Anvil. A run saved mid-fight before bosses had
// ids gets the boss of its floor's theme.

// Pictures (placeholders, until you draw them): each boss's hat, and each boss material.
const HATS = {
  crown:  [['O.O.O.O', 'OYOYOYO', 'OYYYYYO', 'ORYRYRO', 'OOOOOOO'], {Y: '#ffd84a', R: '#d83a3a'}],
  leaves: [['...O...', '..OCO..', '.OCLCO.', 'OCCOCCO', 'OLCOCLO', '.OOOOO.'], {L: '#c4ec9a'}],
  icicle: [['OOOOOOOOO', 'OLCCLCCLO', '.OCO.OCO.', '.OCO..O..', '..O......'], {L: '#f0faff'}],
  horns:  [['O.......O', 'OO.....OO', 'OWO...OWO', '.OWOOOWO.', '.OCCCCCO.', '..OOOOO..'], {W: '#f2ecda'}],
  hood:   [['..OOOOO..', '.OCCCCCO.', 'OCCDDDCCO', 'OCD...DCO', 'OCD...DCO'], {D: '#2a1a4a'}],
  prism:  [['...O...', '..OLO..', '.OLCCO.', 'OLCCCCO', '.OCCCO.', '..OOO..'], {L: '#e8fffa'}],
  tophat: [['..OOOOO..', '..OKKKO..', '..OKKKO..', '..OCCCO..', 'OOOOOOOOO'], {K: '#2a2a30'}],
};
const DROP_PICS = {
  kingJelly:     [['...OOOO...', '..OCCCCO..', '.OCLLCCCO.', 'OCCLCCCCCO', 'OCCCCCCCCO', '.OOOOOOOO.'], {C: '#5fe0d0', L: '#e8fffa'}],
  mossHeart:     [['.OO...OO.', 'OCCO.OCCO', 'OCLCOCCCO', 'OCCCCCCCO', '.OCCCCCO.', '..OCCCO..', '...OCO...', '....O....'], {C: '#6fb04f', L: '#c4ec9a'}],
  frostCore:     [['....O....', '...OLO...', '..OLCCO..', '.OLCCCCO.', 'OCCCWCCCO', '.OCCCCCO.', '..OCCCO..', '...OCO...', '....O....'], {C: '#9fd8ff', L: '#e8f8ff', W: '#fff'}],
  magmaCore:     [['..OOOOO..', '.ODCCCDO.', 'ODCYYCCDO', 'OCCYCCCCO', 'ODCCCCCDO', '.ODCCCDO.', '..OOOOO..'], {C: '#ff6a2a', D: '#7a1a0a', Y: '#ffd08a'}],
  shadowEssence: [['...O.O...', '..OCOCO..', '.OCCCCCO.', 'OCCLCCCCO', 'OCCCCCCCO', '.OCCCCCO.', '..OOOOO..'], {C: '#8a6ad0', L: '#d8c4ff'}],
  golemShard:    [['...OO...', '..OLCO..', '..OLCO..', '.OLCCCO.', '.OLCCCO.', 'OLCCCCCO', 'OOOOOOOO'], {C: '#5fe0d0', L: '#e8fffa'}],
  vaultCoin:     [['..OOOOO..', '.OYYYYYO.', 'OYYDDDYYO', 'OYDYYYDYO', 'OYYDDDYYO', 'OYYYYYYYO', '.OYYYYYO.', '..OOOOO..'], {Y: '#ffc83a', D: '#8a5a08'}],
};
(() => {
  for(const [id, [rows, pal]] of Object.entries(DROP_PICS)){
    const it = itemOf(id); if(!it) continue;
    Object.assign(it, {icon: pixelIcon(rows, {O: '#000', ...pal}, true), iconW: rows[0].length, iconH: rows.length});
  }
})();

export const DGBOSS = {
  C: () => CFG.dungeon,
  list(){ return this.C().bosses; },
  get(id){ return this.list().find(b => b.id === id) || null; },
  // The boss waiting on floor f: its theme's (a theme without one: the first boss).
  of(floor){ return this.get(DUNGEON.theme(floor).boss) || this.list()[0]; },
  // The boss an enemy is (a boss saved before ids: the one of the run's floor).
  forEnemy(e){ return this.get(e?.bossId) || this.of(DUNGEON.run?.floor || 1); },
  // The boss of the run's floor now (for its name in the log).
  now(){ const R = DUNGEON.run, e = R?.enemies.find(x => x.boss); return e ? this.forEnemy(e) : this.of(R?.floor || 1); },
  name(){ return this.now().name; },
  // A boss enemy for floor f (hp and damage worked out by DUNGEON.enemiesFor).
  make(floor, hp, dmg){ const B = this.of(floor); return {type: B.slime ?? 0, hp: Math.round(hp), max: Math.round(hp), dmg, boss: true, bossId: B.id}; },

  // ----- Its special move (every slamEvery-th attack; alive: the party still standing) -----
  special(R, e, alive){
    const B = this.forEnemy(e), D = DUNGEON, C = this.C();
    const slam = (share = C.boss.slam) => { DGROOM.slam(e); for(const m of alive) D.hurt(m, e.dmg * share); };
    if(B.move === 'sprout'){
      const kinds = D.theme(R.floor).slimes, hp = Math.max(1, Math.round(e.max * B.sproutHp)), fresh = [];
      for(let k = 0; k < B.sprouts; k++) fresh.push({type: kinds[randomInt(kinds.length)], hp, max: hp, dmg: e.dmg * 0.4, sprout: true});
      R.enemies.push(...fresh); DGROOM.walkIn(fresh, false);
      R.log = `The ${B.name} grows slimes!`;
    } else if(B.move === 'freeze'){
      const front = alive.filter(m => m.row !== 'back'), hit = front.length ? front : alive;
      DGROOM.slam(e);
      for(const m of hit){ D.hurt(m, e.dmg * B.hit); if(D.hp(m) > 0){ R.frozen[m.who] = true; DGROOM.pop(m, 'FROZEN', 'block'); } }
      R.log = `The ${B.name} freezes the front row!`;
    } else if(B.move === 'carpet'){
      DGROOM.slam(e); R.burnHot = B.burn;
      for(const m of alive){ R.burn[m.who] = B.turns; DGROOM.pop(m, 'BURN', 'hurt'); }
      R.log = 'The carpet is on fire!';
    } else if(B.move === 'shards'){
      for(let k = 0; k < B.shards; k++){ const up = alive.filter(m => D.hp(m) > 0), m = up[randomInt(up.length)]; if(m){ DGROOM.rock(m); D.hurt(m, e.dmg * B.hit); } }
      R.log = `The ${B.name} fires crystal shards!`;
    } else if(B.move === 'steal'){
      slam();
      const n = Math.floor(R.bag.gold * B.steal); R.bag.gold -= n; R.stolen = (R.stolen || 0) + n;
      R.log = n ? `The ${B.name} grabs ${fmt(n)} gold!` : `The ${B.name} slams everyone!`;
    } else { slam(); R.log = `The ${B.name} slams everyone!`; }
  },
  // A boss was hit: the Umbral Shade splits in two (once) when it gets low.
  hurt(R, e){
    const B = this.forEnemy(e);
    if(B.move !== 'split' || R.split || e.hp <= 0 || e.hp > e.max * B.at) return;
    R.split = true;
    const half = Math.max(1, Math.round(e.hp / 2)), twin = {...e, hp: half, twin: true};
    e.hp = half; e.twin = true;
    R.enemies.push(twin); DGROOM.walkIn([twin], false);
    R.log = `The ${B.name} splits in two!`;
  },
  // Beaten: its own material in the bag (and stolen gold back, doubled).
  beaten(R){
    if(R.bossDone) return; R.bossDone = true;
    const B = this.of(R.floor), [a, b] = this.C().bossDrops, n = a + randomInt(b - a + 1) + Math.floor(R.floor / 50);
    MSG.win(`Boss of floor ${R.floor}`, B.name, B.drop ? {[B.drop]: n} : null, R.stolen ? 'It drops the gold it stole, twice over' : '', DUNGEON.open());
    if(B.drop) R.bag.items[B.drop] = (R.bag.items[B.drop] || 0) + n;
    if(R.stolen){ R.bag.gold += R.stolen * 2; R.stolen = 0; }
    (DUNGEON.data().bosses ||= {})[B.id] = (DUNGEON.data().bosses[B.id] || 0) + 1;   // (how often each was beaten)
  },

  // ----- Drawing -----
  hats: {},
  hat(e){
    const B = this.forEnemy(e), key = B.hat + (B.tint || '');
    if(!this.hats[key]){ const [rows, pal] = HATS[B.hat] || HATS.crown; this.hats[key] = {src: pixelIcon(rows, {O: '#000', C: B.tint || '#ffd84a', ...pal}, true), w: rows[0].length, h: rows.length}; }
    return this.hats[key];
  },
  big: e => e.boss && !e.twin,     // (drawn twice the size; the two halves of a split boss are normal size)
};
