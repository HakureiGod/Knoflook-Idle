import {CFG} from './00-settings.js';
import {$, ROSTER, S, esc} from './01-basics.js';
import {buzz} from './02-mine.js';
import {FWORLD} from './08d-forest-world.js';
import {itemOf} from './10-items-pictures.js';
import {WTRAITS} from './12a2-traits.js';
import {COMBAT, STAT_NAMES} from './12f-combat.js';
import {BONUS} from './12h-bonus.js';
import {DUNGEON} from './12m-dungeon.js';
import {DGBOSS} from './12m1-dungeon-bosses.js';
import {DGMOVES} from './12m3-dungeon-moves.js';
import {QUARRY} from './12s-quarry.js';
// ===== HOLD FOR DETAILS =====
// Hold anything with a data-info key (a stat, a role, a rarity, Rested and the other effects at the bottom, the
// crew chip, the side menu buttons) for a moment: a little box says what it is (and, for stats,
// where everyone's bonus comes from). Letting go after it shows doesn't count as a tap. The next touch closes it.
const INFO = {
  hold: 450,           // milliseconds to hold
  // What each key says: [title, text].
  text(key){
    const [kind, id] = key.split(':'), C = CFG.away;
    if(kind === 'stat'){
      const what = {atk: 'More damage in fights.', def: `Less damage taken (at most ${CFG.equipment.defMax}%).`, hp: 'More health in fights.',
                    speed: 'Faster digging and fighting.', power: 'More mining damage with every hit.'}[id] || '';
      const src = BONUS.from(id).map(([name, n]) => `${name} +${n}${id === 'hp' ? '' : '%'}`).join(', ');
      return [STAT_NAMES[id][0].toUpperCase() + STAT_NAMES[id].slice(1), what + (src ? ` Everyone gets: ${src}.` : '')];
    }
    if(kind === 'wtrait') return WTRAITS.info(id);
    if(kind === 'role'){ const r = COMBAT().roles[id]; return r ? [r.name, r.does] : null; }
    if(kind === 'boost'){ const b = CFG.boosts.find(x => x.id === id); return b ? [b.name, b.desc.replace('{m}', b.mult)] : null; }
    if(kind === 'dgroom'){ const r = CFG.dungeon.rooms[id]; return r ? [r.name, r.desc] : null; }
    if(kind === 'dgboss'){ const b = DGBOSS.get(id); return b ? [b.name, `${b.desc}. Beat it for its own material (${itemOf(b.drop)?.name || b.drop}), used for boss gear at the Anvil.`] : null; }
    if(kind === 'dgmove') return DGMOVES.info(id);
    if(kind === 'dgauto') return ['Auto moves', `${DUNGEON.data().autoMoves === false ? 'Off' : 'On'}. On: each Worker uses their fight move on their own turn when it helps. Off: only when you tap their head. Tap to switch.`];
    if(kind === 'charm'){ const c = DUNGEON.charm(id); return c ? [c.name, `${c.desc} (Dungeon only)`] : null; }
    if(kind === 'fsky') return FWORLD.skyInfo();
    if(kind === 'htrap') return ['Traps', `They catch something every ${Math.round(CFG.hunt.trap.trapEvery / 60)} minutes, also while you're away. Tap a trap in the field to walk over and empty them.`];
    if(kind === 'qcrew') return ['Quarry crew', `Workers you send here cut a stone every ${CFG.quarry.crew.every >= 120 ? `${Math.round(CFG.quarry.crew.every / 60)} minutes` : `${CFG.quarry.crew.every} seconds`} (faster with more power) into the cart, also while you're away. Their stone fills the boss bar too, and they help fight the boss. Tap the cart to empty it.`];
    if(kind === 'qpick'){ const p = QUARRY.pick(); return ['Quarry pick', p ? `${p.name}: hits rocks ${p.cut}× as hard. The best pick you have is used by itself.` : 'No quarry pick yet: make one at the Anvil. Better picks break rocks faster.']; }
    if(kind === 'hsneak') return ['Sneak', 'Walk slower, but creatures notice you from half as far. Standing still helps too.'];
    if(kind === 'fboss') return FWORLD.bossInfo();
    if(kind === 'fcamp'){ const L = CFG.forestWorld.camp.levels, lv = FWORLD.level(); return ['Camp', lv ? `${L.slice(0, lv).map(l => l.name).join(', ')} built. Tap to build more.` : 'Tap to build a camp for your forest Workers.']; }
    if(kind === 'dgmark'){
      const m = DUNGEON.run?.party.find(x => String(x.who) === id) || {who: id === 'miner' ? 'miner' : +id, name: id === 'miner' ? 'Miner' : ROSTER.byId(+id)?.name}, Mk = CFG.dungeon.marks, md = DUNGEON.medals(m), sc = DUNGEON.scars(m);
      return [m.name || 'Party', `${DUNGEON.run ? 'Tap between floors' : 'On the stage, tap'}: front row (hits harder, gets hit most) or back row.${DGMOVES.line(m)}${md ? ` Medals ${md}: +${Math.round(md * Mk.medalAtk * 100)}% damage.` : ''}${sc ? ` Scars ${sc}: +${Math.round(sc * Mk.scarCrit * 100)}% crit, ${Math.round(sc * Mk.scarHurt * 100)}% more damage taken.` : ''}${md || sc ? '' : ` Get out alive from floor ${Mk.medalFloor}+ for a medal.`}`];
    }
    if(kind === 'hazard'){ const h = CFG.dungeon.hazards.kinds[id]; return h ? [h.name, h.desc + '.'] : null; }
    if(kind === 'dgsecret') return ['Cracked wall', `The miner breaks it open (${Math.round(CFG.dungeon.secret.cost * 100)}% of his health) for a hidden treasure room.`];
    if(kind === 'syn'){ const s = CFG.dungeon.synergies.find(x => x.id === id); return s ? [s.name, s.desc + '. Change rows by tapping the party.'] : null; }
    if(kind === 'trait'){ const t = CFG.dungeon.traits[id]; return t ? [t.name + ' slimes', t.desc + '.'] : null; }
    if(kind === 'dgbarr'){ const B = CFG.dungeon.links.barricade; return ['Barricade', `${B.logs} logs from the forest's yard: ${Math.round(B.def * 100)}% less damage taken for the next run. The logs go when you enter.`]; }
    if(kind === 'dgdaily'){ const d = DUNGEON.today(); return ['Daily challenge', `One floor a day: floor ${d.floor} with ${d.curses.map(c => DUNGEON.curse(c).name).join(' and ')}. Clear it for an epic ticket, 2 chests and gold.`]; }
    if(kind === 'curse'){ const c = DUNGEON.curse(id); return c ? [c.name, `${c.desc}. Loot +${Math.round(c.loot * 100)}%. Tap to pick it for the next run.`] : null; }
    if(kind === 'bless'){ const b = DUNGEON.blessing(id); return b ? [b.name, `${b.desc}, for the rest of this run`] : null; }
    if(kind === 'item'){ const it = itemOf(id); return it ? [it.name, CFG.boss.heal[id] && !DUNGEON.run ? `Heals ${CFG.boss.heal[id]} health.` : CFG.boss.heal[id] ? `Tap to heal whoever of the party is worst off (+${CFG.boss.heal[id]} health).` : it.desc || ''] : null; }
    if(kind === 'rarity') return [id[0].toUpperCase() + id.slice(1), 'How rare this is. Rarer Workers and gems have stronger buffs.'];
    return {
      rested: ['Rested', `From time away. While it lasts, coins from blocks and all xp ×${C.rested.mult}. Only runs down while you play.`],
      rumor: ['Rumor', S.rumor ? `${S.rumor.text} at depth ${S.rumor.depth}. Reach it before the time runs out.` : 'A tip from time away.'],
      vein: ['Golden vein', 'From a treasure map. Every block breaks with coins and ore, and gems are likelier. Break as many as you can!'],
      dive: ['Bonus layer', 'From a treasure map. Every block gives one of your best ores, and gems are likelier, until the count runs out.'],
      dgspeed: ['Speed', `${DUNGEON.speedNames[DUNGEON.data().speed || 0]} (x${DUNGEON.speed()}). Tap to switch: normal, fast (x2), super fast (x4).`],
      dgbag: ['Loot', 'What the bag holds so far. You only keep it if you leave with it.'],
      dgrow: ['Party', 'Health and rarity. Tap someone between floors to move them to the front row (hits harder, gets hit most) or the back row.'],
      dgmap: ['Map', 'The floors so far and the way to the next boss. Tap to open it.'],
      crew: ['Crew', 'Workers here and how many fit. Red: someone is hurt or worn out. Tap for the Crew list.'],
      inbox: ['Inbox', 'Rewards waiting for a tap (daily reward, chests, crates, maps), and what happened lately.'],
      asc: ['Ascension', `From depth ${CFG.ascension.from}: start over for points to spend on lasting perks.`],
    }[key] || null;
  },
  // Holding: a timer; moving or letting go first cancels it.
  down(e){
    this.close();
    const el = e.target.closest?.('[data-info]'); if(!el) return;
    const x = e.clientX, y = e.clientY;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.show(el), this.hold);
    this.from = [x, y];
  },
  move(e){ if(this.timer && this.from && Math.hypot(e.clientX - this.from[0], e.clientY - this.from[1]) > 10){ clearTimeout(this.timer); this.timer = null; } },
  up(){ clearTimeout(this.timer); this.timer = null; },
  show(el){
    this.timer = null;
    if(!el.isConnected) el = document.querySelector(`[data-info="${el.dataset.info}"]`) || el;   // (drawn again meanwhile, e.g. a timer ticking)
    const t = this.text(el.dataset.info); if(!t) return;
    const tip = this.tip ||= Object.assign(document.createElement('div'), {className: 'infotip', id: 'infoTip'});
    tip.innerHTML = `<b>${esc(t[0])}</b><span>${esc(t[1])}</span>`;
    document.body.appendChild(tip);
    const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    const left = Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2));
    const top = r.top - h - 8 > 6 ? r.top - h - 8 : Math.min(innerHeight - h - 6, r.bottom + 8);   // (above it, or under it if there's no room)
    tip.style.left = left + 'px'; tip.style.top = top + 'px';
    this.swallow = performance.now() + 700;                  // (letting go now isn't a tap)
    buzz(15);
  },
  close(){ this.tip?.remove(); },
};
document.addEventListener('pointerdown', e => INFO.down(e), true);
document.addEventListener('pointermove', e => INFO.move(e), true);
document.addEventListener('pointerup', () => INFO.up(), true);
document.addEventListener('pointercancel', () => INFO.up(), true);
document.addEventListener('click', e => { if(performance.now() < (INFO.swallow || 0)){ e.stopPropagation(); e.preventDefault(); INFO.swallow = 0; } }, true);
document.addEventListener('contextmenu', e => { if(e.target.closest?.('[data-info]')) e.preventDefault(); });   // (no phone menu on a long press)
// The crew chip and the side menu buttons get their keys here. (Not the counters at the top: taps go through them
// to the mine.)
for(const [id, key] of [['crewChip', 'crew'], ['inboxBtn', 'inbox'], ['ascBtn', 'asc']]) $(id) && ($(id).dataset.info = key);
