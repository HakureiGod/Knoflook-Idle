import {CFG} from './00-settings.js';
import {ROSTER, fmt, randomInt, save} from './01-basics.js';
import {EQUIP} from './09-pond-tools-equipment.js';
import {WTRAITS} from './12a2-traits.js';
import {DGROOM} from './12l-dungeon-room.js';
import {DUNGEON} from './12m-dungeon.js';
import {DGBOSS} from './12m1-dungeon-bosses.js';
// ----- WORKERS' FIGHT MOVES IN THE DUNGEON (CFG.dungeon.moves) -----
// Once per floor each Worker in the party can use their move: from their born trait (byTrait), or their role's
// (byRole) for a trait without one, "boost" × stronger when it suits their role. Tap a Worker's head in a fight to
// use it at once; with Auto moves on (S.dungeon.autoMoves, on unless switched off) they use it themselves, in place
// of a normal hit on their go, when it helps (wants). In the run: R.moved (who has used theirs this floor),
// R.taunt {who, left}, R.shield (who shrugs off their next hit), R.rally {atk} (all cleared on the next floor).
export const DGMOVES = {
  C: () => CFG.dungeon.moves,
  // A party member's move ({name, kind, ..., boost}), or null (the miner has none).
  of(m){
    if(!m || m.who === 'miner') return null;
    const w = ROSTER.byId(m.who); if(!w) return null;
    const C = this.C(), role = w.role || 'miner', mv = C.byTrait[w.traits?.born] || C.byRole[role] || C.byRole.miner;
    return {...mv, boost: (C.roles[role] || []).includes(mv.kind) ? C.boost : 1, fromRole: !C.byTrait[w.traits?.born]};
  },
  autoOn(){ return DUNGEON.data().autoMoves !== false; },
  toggleAuto(){ const D = DUNGEON.data(); D.autoMoves = !this.autoOn(); save(); DUNGEON.fill(); },
  newFloor(R){ R.moved = {}; R.taunt = null; R.shield = null; R.rally = null; },
  // Can they use it now? (In a fight, not used yet this floor, standing and not frozen.)
  ready(R, m){ return R?.phase === 'fight' && !(R.moved ||= {})[m.who] && !!this.of(m) && DUNGEON.hp(m) > 0 && !R.frozen?.[m.who]; },
  // Tapped their head in a fight.
  use(who){
    const R = DUNGEON.run, m = R?.party.find(x => String(x.who) === String(who));
    if(!m || !this.ready(R, m) || DUNGEON.moving()) return;
    this.act(R, m); DUNGEON.decide(R); save(); DUNGEON.fill();
  },
  // Their go, with Auto moves on: the move instead of a hit, if it helps now. (true: used.)
  auto(R, m){
    if(!this.autoOn() || !this.ready(R, m)) return false;
    const mv = this.of(m); if(!this.wants(R, m, mv)) return false;
    this.act(R, m); return true;
  },
  // Is now a good time? Heals when someone's hurt, taunts / shields / dazes against a boss or a crowd, hits when
  // there's enough left to hit (not on the last weak slime).
  wants(R, m, mv){
    const foes = R.enemies.filter(e => e.hp > 0), up = R.party.filter(x => DUNGEON.hp(x) > 0), left = foes.reduce((n, e) => n + e.hp, 0);
    const ratio = x => DUNGEON.hp(x) / DUNGEON.full(x), big = foes.some(e => e.boss) || foes.length >= 2;
    if(!foes.length) return false;
    if(mv.kind === 'heal') return mv.who === 'self' ? ratio(m) < 0.5 : mv.who === 'all' ? up.reduce((n, x) => n + ratio(x), 0) / up.length < 0.7 : up.some(x => ratio(x) < 0.5);
    if(['taunt', 'shield', 'daze'].includes(mv.kind)) return big;
    if(mv.kind === 'rally') return left > this.power(m) * 4;
    return left > this.power(m) * 1.5;
  },
  // One of their hits, before crits (as DUNGEON.hit works it out).
  power(m){
    const i = DUNGEON.at(m), Mk = CFG.dungeon.marks;
    return EQUIP.attack(i) * (1 + DUNGEON.mod('atk') + DUNGEON.medals(m) * Mk.medalAtk) * (m.row === 'back' ? 1 : CFG.dungeon.rows.frontDamage);
  },
  // The move itself.
  act(R, m){
    const mv = this.of(m); if(!mv) return;
    (R.moved ||= {})[m.who] = true;
    const foes = () => R.enemies.filter(e => e.hp > 0), up = R.party.filter(x => DUNGEON.hp(x) > 0), b = mv.boost;
    const strike = (e, mult) => {
      if(!e) return;
      const n = Math.max(1, this.power(m) * mult * b * (DUNGEON.is('armored') ? 1 - DUNGEON.trait().less : 1));
      e.hp -= n; DGROOM.dash(m, e, true); DGROOM.pop(e, fmt(Math.round(n)) + '!', 'crit');
      if(e.boss) DGBOSS.hurt(R, e);
    };
    const heal = (x, share) => { const got = DUNGEON.heal(x, Math.ceil(DUNGEON.full(x) * share * b)); if(got) DGROOM.pop(x, '+' + got, 'heal'); };
    DGROOM.pop(m, mv.name.toUpperCase().replace(/[^A-Z ]/g, ' '), 'block');
    if(mv.kind === 'strike'){
      const list = foes(), e = mv.target === 'strongest' ? list.reduce((a, x) => x.hp > a.hp ? x : a, list[0]) : list[randomInt(list.length)];
      strike(e, mv.mult);
      if(mv.gold){ const C = CFG.dungeon; R.bag.gold += Math.round(C.gold * C.goldGrowth ** (R.floor - 1) * mv.gold * b); }
    }
    if(mv.kind === 'flurry') for(let k = 0; k < mv.hits; k++){ const list = foes(); strike(list[randomInt(list.length)], mv.mult); }
    if(mv.kind === 'cleave'){ for(const e of foes()) strike(e, mv.mult); DGROOM.shakeT = DGROOM.clock; }
    if(mv.kind === 'heal') (mv.who === 'self' ? [m] : mv.who === 'all' ? up : [up.reduce((a, x) => DUNGEON.hp(x) / DUNGEON.full(x) < DUNGEON.hp(a) / DUNGEON.full(a) ? x : a, up[0])]).forEach(x => heal(x, mv.share));
    if(mv.kind === 'taunt') R.taunt = {who: m.who, left: Math.round(mv.turns * b), cut: Math.min(0.8, mv.cut * b)};
    if(mv.kind === 'shield'){ R.shield = {}; for(const x of up) R.shield[x.who] = true; }
    if(mv.kind === 'daze') for(const e of foes()){ e.dazed = true; DGROOM.pop(e, 'DAZED', 'block'); }
    if(mv.kind === 'rally'){ R.rally = {atk: (R.rally?.atk || 0) + mv.atk * b}; if(mv.heal) up.forEach(x => heal(x, mv.heal)); }
    WTRAITS.count(ROSTER.byId(m.who), 'moves');   // (counted, like floors and slams)
    R.log = `${m.name}: ${mv.name}!`;
  },
  // An enemy is about to hit m: someone taunting takes it instead (while their taunt lasts).
  taunted(R, m){
    const T = R.taunt; if(!T || T.left <= 0) return m;
    const t = R.party.find(x => x.who === T.who); if(!t || DUNGEON.hp(t) <= 0) return m;
    T.left--; return t;
  },
  // How much of a hit they take: less for whoever taunted this floor.
  cut(R, m){ return R.taunt?.who === m.who ? 1 - R.taunt.cut : 1; },
  // A line about their move (for holding their head).
  line(m){
    const mv = this.of(m); if(!mv) return '';
    const what = {strike: 'a big hit', flurry: 'a flurry of hits', cleave: 'hits every enemy', heal: mv.who === 'self' ? 'heals themself' : mv.who === 'all' ? 'heals everyone' : 'heals whoever is worst off',
      taunt: 'draws the enemies\' hits and takes less damage', shield: 'everyone blocks their next hit', daze: 'every enemy skips a go', rally: 'everyone hits harder this floor'}[mv.kind] || '';
    return ` Move: ${mv.name} (${what}), once a floor${mv.boost > 1 ? ', stronger for their role' : ''}. Tap them in a fight to use it.`;
  },
};
