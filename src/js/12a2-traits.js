import {CFG} from './00-settings.js';
import {S, esc, randomInt} from './01-basics.js';
import {pixelIcon, statHtml} from './10-items-pictures.js';
import {STAT_NAMES} from './12f-combat.js';
// ===== WORKER TRAITS (CFG.workerTraits; the plan is docs/worker-traits.md) =====
// Every Worker is born with one trait, kept in their record as traits.born (see ROSTER) and picked at random when
// they join. It's a trade-off that changes their five stats: everywhere (mods) or only in one area (where).
// STATS.own adds it, so it counts wherever their stats do: the mine (with their gear, see EQUIP.sum), the forest,
// stations, expeditions and fights.
export const WTRAITS = {
  C: () => CFG.workerTraits,
  get(id){ return this.C().born.find(t => t.id === id) || null; },
  of(w){ return this.get(w?.traits?.born); },
  // A new Worker's traits.
  roll(){ const B = this.C().born; return {born: B[randomInt(B.length)].id}; },
  // What their trait adds to one stat in an area ('mine', 'forest', 'bench').
  stat(w, area, stat){ const t = this.of(w); return t ? (t.mods?.[stat] || 0) + (t.where?.[area]?.[stat] || 0) : 0; },
  // Old saves (and a Worker whose trait is no longer in the settings): a trait each. Run on every load; it only
  // touches Workers without one.
  migrate(){ for(const w of S.workers || []) if(!this.of(w)) w.traits = {...(w.traits || {}), ...this.roll()}; },

  // What a trait does, in words (for holding it): "+2 HP, −10% speed, +15% mining power in the mine".
  effects(t){
    const one = (m, area) => Object.entries(m || {}).map(([k, v]) => `${v > 0 ? '+' : '−'}${Math.abs(v)}${k === 'hp' ? ' ' : '% '}${STAT_NAMES[k]}${area ? ' in the ' + area : ''}`);
    return [...one(t.mods), ...Object.entries(t.where || {}).flatMap(([area, m]) => one(m, area))].join(', ');
  },
  // Their little pictures (drawn placeholders, 7×7 like the role pictures, until there are sprites): a heart, a
  // lightning bolt, a flame, a stone, a lantern and a tree.
  pics: Object.fromEntries(Object.entries({
    stout:      [['.OO.OO.', 'ORROROO', 'ORRRRRO', 'ORRRRRO', '.ORRRO.', '..ORO..', '...O...'], {R: '#e0303a'}],
    quickHands: [['..OOOO.', '..OYYO.', '.OYYO..', 'OYYYYYO', 'OOOYYO.', '..OYO..', '..OO...'], {Y: '#ffd84a'}],
    brave:      [['...O...', '..ORO..', '.ORYRO.', '.ORYRO.', 'ORYYYRO', 'ORYYYRO', '.OOOOO.'], {R: '#e8641a', Y: '#ffc94a'}],
    steady:     [['.OOOOO.', 'OLLLGGO', 'OLGGGGO', 'OGGGGDO', 'OGGGDDO', 'OGDDDDO', '.OOOOO.'], {L: '#d8dce4', G: '#a0a4ac', D: '#6a6e78'}],
    mineRat:    [['...O...', '..OYO..', '.OOOOO.', '.OYWYO.', '.OYYYO.', '.OOOOO.', '..OOO..'], {Y: '#ffc94a', W: '#fff'}],
    treeHugger: [['..OOO..', '.OGGGO.', 'OGGLGGO', 'OGGGGGO', '.OOBOO.', '..OBO..', '..OOO..'], {G: '#3a9a3a', L: '#7ad06a', B: '#8a5a2a'}],
  }).map(([id, [rows, pal]]) => [id, pixelIcon(rows, {O: '#000', ...pal}, true)])),
  pic(t){ const src = this.pics[t.id]; return src ? `<img class="rolepic" alt="" src="${src}" style="width:calc(7*var(--sp));height:calc(7*var(--sp))">` : ''; },
  // Their trait as a line for their window and the recruit window: picture, name and the stats it changes (in
  // stat pictures; an area's changes after the area's name). Hold it: what it does, in words.
  html(w){
    const t = this.of(w); if(!t) return '';
    const stats = m => Object.entries(m || {}).map(([k, v]) => statHtml(k, v)).join('');
    const where = Object.entries(t.where || {}).map(([area, m]) => `<span class="stat"><small>${area === 'mine' ? 'Mine' : 'Forest'}</small></span>${stats(m)}`).join('');
    return `<div class="wtrait" data-info="wtrait:${t.id}">${this.pic(t)}<b>${esc(t.name)}</b><span class="stats">${stats(t.mods)}${where}</span></div>`;
  },
};
