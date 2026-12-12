import {CFG} from './00-settings.js';
import {$, S, esc, fmt, gain, save, setText} from './01-basics.js';
import {AREAS} from './01c-areas.js';
import {buzz} from './02-mine.js';
import {BOSS} from './03-boss.js';
import {drawCounters} from './04-movement.js';
import {renderInventory, screenBody} from './06-upgrades-inventory-shop.js';
import {SCREEN} from './07-windows.js';
import {UI} from './07a-ui-kit.js';
import {POND} from './08c-pond.js';
import {fwArt} from './08d-forest-world.js';
import {clock, iconSize, itemOf} from './10-items-pictures.js';
import {BONUS} from './12h-bonus.js';
import {INBOX} from './12i-inbox.js';
import {SKILLS} from './13-skills-offline.js';
import {render} from './14-ui-loop.js';
// ===== BUILDING UP THE SHORE (CFG.fishing.shore) =====
// Four buildings at the lake, each built up three levels with forest logs and quarry stone:
//   Pier        the bridge grows out into the lake; you cast further from it, and at the top level the fish that
//               only a boat reaches bite there too
//   Boathouse   room for more boats (BONUS 'boatRoom', the Boat upgrade's limit), and boats catch faster
//   Lighthouse  night bites come sooner and night fish turn up more; you see fish further and the haze starts later
//   Smokery     racks that smoke a fish (and an oak log) into smoked fish: food that heals more than cooked fish,
//               for the raid's supply chest, boss fights and forest Workers
// The Shore window opens from the fishing shop or by tapping a building at the lake. The buildings stand on the
// grass near the shop (placeholder pictures drawn in code: SHORE.pics). Lake only: the other waters don't get them.
// Saved: S.shore = {pier, boathouse, lighthouse, smokery (levels, 0 = not built), racks: [{k: fish id, end: time} | null]}.
export const SHORE = {
  C: () => CFG.fishing.shore,
  IDS: ['pier', 'boathouse', 'lighthouse', 'smokery'],
  st(){ const s = S.shore ||= {}; for(const id of this.IDS) s[id] ||= 0; s.racks ||= []; return s; },
  lvl(id){ return S.shore?.[id] || 0; },
  // Effects at the lake (only the lake: other waters have none of it).
  atLake(){ return POND.waterId() === 'lake'; },
  onPier(){ const m = POND.me; return !!m && m.mode !== 'boat' && POND.at(m.x, m.d) === 3; },
  pierReach(){ return this.atLake() && this.onPier() ? this.lvl('pier') * this.C().pier.reach : 0; },
  deepFromPier(){ return this.atLake() && this.lvl('pier') >= this.C().pier.deep && this.onPier(); },
  boatTime(){ return Math.max(0.3, 1 - this.lvl('boathouse') * this.C().boathouse.faster); },
  nightBite(){ return this.atLake() ? 1 - this.lvl('lighthouse') * this.C().lighthouse.nightBite * POND.night() : 1; },
  nightWeight(k){ return k.time === 'night' && this.atLake() && POND.night() > 0.5 ? 1 + this.lvl('lighthouse') * this.C().lighthouse.nightFish : 1; },
  see(){ return this.atLake() ? this.lvl('lighthouse') * this.C().lighthouse.see : 0; },
  fog(){ return this.atLake() ? this.lvl('lighthouse') * this.C().lighthouse.fog : 0; },
  // Lasting bonuses (BONUS): the Boathouse's room for boats.
  bonus(kind){ return kind === 'boatRoom' ? this.lvl('boathouse') : 0; },

  // ---- The pier: the bridge's squares grown out into the water (called while the lake's map is made) ----
  // grid: the map's cells (3 = bridge, 2 = water); Mp: the map's settings (mooring). Gives the squares it turned into
  // bridge. The bridge nearest the mooring grows from its end that faces open water, as wide as it is.
  pierCells(grid, cols, rows, Mp){
    const n = this.lvl('pier') * this.C().pier.cells; if(!n) return [];
    const at = (c, r) => c >= 0 && r >= 0 && c < cols && r < rows ? grid[r * cols + c] : 0;
    // The bridges: groups of touching bridge squares; the one nearest the mooring.
    const seen = new Uint8Array(cols * rows), groups = [];
    for(let i = 0; i < grid.length; i++) if(grid[i] === 3 && !seen[i]){
      const g = [], q = [i]; seen[i] = 1;
      while(q.length){ const j = q.pop(), c = j % cols, r = (j - c) / cols; g.push([c, r]);
        for(const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if(at(c + a, r + b) === 3 && !seen[(r + b) * cols + c + a]){ seen[(r + b) * cols + c + a] = 1; q.push((r + b) * cols + c + a); } }
      groups.push(g); }
    if(!groups.length) return [];
    const [mc, mr] = (Mp.mooring || [0, 0]).map(Math.floor), near = g => Math.min(...g.map(([c, r]) => Math.hypot(c - mc, r - mr)));
    const g = groups.sort((a, b) => near(a) - near(b))[0];
    const c0 = Math.min(...g.map(p => p[0])), c1 = Math.max(...g.map(p => p[0])), r0 = Math.min(...g.map(p => p[1])), r1 = Math.max(...g.map(p => p[1]));
    // Each way it could grow: a row (or column) of squares past one end, then the next one out, and so on.
    const ways = [];
    if(r1 - r0 >= c1 - c0){ ways.push(k => Array.from({length: c1 - c0 + 1}, (_, j) => [c0 + j, r1 + k]), k => Array.from({length: c1 - c0 + 1}, (_, j) => [c0 + j, r0 - k])); }
    if(c1 - c0 >= r1 - r0){ ways.push(k => Array.from({length: r1 - r0 + 1}, (_, j) => [c1 + k, r0 + j]), k => Array.from({length: r1 - r0 + 1}, (_, j) => [c0 - k, r0 + j])); }
    const open = line => line.every(([c, r]) => at(c, r) === 2 && !(c === mc && r === mr));
    const room = way => { let k = 1; while(k < 60 && open(way(k))) k++; return k - 1; };   // (open water straight ahead)
    const best = ways.map(w => [w, room(w)]).sort((a, b) => b[1] - a[1])[0];
    if(!best || best[1] < 3) return [];
    const out = [], len = Math.min(n, best[1] - 2);   // (stops short of the far side: never across the lake)
    for(let k = 1; k <= len; k++) for(const [c, r] of best[0](k)){ grid[r * cols + c] = 3; out.push(r * cols + c); }
    return out;
  },
  // The pier's squares stand at the normal ground's height (on a map with hills; the lake bed is already worked out).
  pierFlat(cells, cols, lift){ const VC = cols + 1; for(const i of cells){ const c = i % cols, r = (i - c) / cols; for(const j of [r * VC + c, r * VC + c + 1, (r + 1) * VC + c, (r + 1) * VC + c + 1]) lift[j] = 0; } },
  // The lake's map again (after the pier grew): fish on new planks swim back into the water.
  remap(){
    POND._map = null; POND.scenery = null; POND._spots = null;
    if(POND.fish) for(const f of POND.fish) POND.keepIn(f);
  },

  // ---- Building ----
  next(id){ return this.C()[id].levels[this.lvl(id)] || null; },
  canBuild(id){ const L = this.next(id); return !!L && SKILLS.level('fishing') >= L.level && Object.entries(L.needs).every(([it, n]) => (S.inv[it] || 0) >= n); },
  build(id){
    if(!this.C()[id] || !this.canBuild(id)) return;
    const L = this.next(id), B = this.C()[id];
    for(const [it, n] of Object.entries(L.needs)) S.inv[it] -= n;
    this.st()[id]++;
    const lv = this.lvl(id);
    if(id === 'pier') this.remap();
    else POND.scenery = null;
    if(id === 'lighthouse' && POND.L) POND.layout();
    BOSS.note(`${B.name} ${lv > 1 ? 'level ' + lv : 'built'}!`, this.effectText(id, lv));
    INBOX.add(`${B.name} ${lv > 1 ? 'level ' + lv : 'built'}`, this.effectText(id, lv));
    buzz(60, 'drop'); save(); drawCounters(); renderInventory(); render(); this.fill();
  },
  // What a building does at level lv, in a few words.
  effectText(id, lv){
    const C = this.C(); if(!lv) return C[id].says;
    if(id === 'pier') return `${lv * C.pier.cells} squares out, cast +${lv * C.pier.reach} from it` + (lv >= C.pier.deep ? ', boat fish bite at the pier' : '');
    if(id === 'boathouse') return `+${lv} boat${lv === 1 ? '' : 's'}, boats catch ${Math.round(lv * C.boathouse.faster * 100)}% faster`;
    if(id === 'lighthouse') return `night bites up to ${Math.round(lv * C.lighthouse.nightBite * 100)}% sooner, night fish +${Math.round(lv * C.lighthouse.nightFish * 100)}%, see further`;
    return `${C.smokery.racks[lv - 1]} racks, ${this.rackClock(lv)} a fish`;
  },

  // ---- The Smokery: racks, each smoking one fish (and fuel oak logs) into smoked fish ----
  racks(){ const n = this.lvl('smokery') ? this.C().smokery.racks[this.lvl('smokery') - 1] : 0, R = this.st().racks; while(R.length < n) R.push(null); return R.slice(0, n); },
  rackSeconds(lv = this.lvl('smokery')){ const Sm = this.C().smokery; return Sm.seconds * Sm.faster ** Math.max(0, lv - 1); },
  rackClock(lv){ return clock(Math.round(this.rackSeconds(lv))); },
  smokedFrom(k){ const Sm = this.C().smokery; return Math.max(1, Math.min(Sm.most, Math.round(k.value / Sm.per))); },
  smokable(){ return CFG.fishItems.filter(k => S.inv[k.id] > 0); },
  // Put fish of kind id on every free rack (as many as you have, and logs for).
  smoke(id){
    const k = CFG.fishItems.find(x => x.id === id), Sm = this.C().smokery, R = this.st().racks; if(!k) return;
    let put = 0;
    this.racks().forEach((r, i) => { if(r || !(S.inv[id] > 0) || (S.inv.oakLog || 0) < Sm.fuel) return; S.inv[id]--; S.inv.oakLog -= Sm.fuel; R[i] = {k: id, end: Date.now() + this.rackSeconds() * 1000}; put++; });
    if(put){ save(); renderInventory(); this.fill(); buzz(20, 'tap'); }
  },
  // Finished racks give their smoked fish (by the clock: also after the game was closed).
  update(){
    const R = S.shore?.racks; if(!R?.length) return;
    const now = Date.now(); let got = 0;
    R.forEach((r, i) => { if(r && now >= r.end){ const k = CFG.fishItems.find(x => x.id === r.k); const n = k ? this.smokedFrom(k) : 1; gain('smokedFish', n); got += n; R[i] = null; } });
    if(got){ save(); renderInventory(); if(POND.open?.()) POND.pop?.(`+${got} smoked fish`, '#e0a050'); if(this.open()) this.fill(); }
    else if(this.open()) this.live();
  },

  // ---- The Shore window ----
  open(){ return SCREEN.current === 'shore'; },
  show(){ this.st(); SCREEN.panel('The shore', ''); SCREEN.current = 'shore'; $('screen').classList.add('compact'); this.fill(); },
  needsHtml(L){ return Object.entries(L.needs).map(([id, n]) => { const it = itemOf(id), have = S.inv[id] || 0;
    return `<div class="bneed${have >= n ? ' done' : ''}"><img alt="" src="${it?.icon || ''}"${it ? iconSize(it) : ''}><span>${esc(it?.name || id)}</span><small>${fmt(Math.min(have, n))}/${fmt(n)}</small></div>`; }).join(''); },
  buildingHtml(id){
    const B = this.C()[id], lv = this.lvl(id), L = this.next(id), max = B.levels.length, fl = SKILLS.level('fishing');
    const now = lv ? `<small>Now: ${esc(this.effectText(id, lv))}</small>` : `<small>${esc(B.says)}</small>`;
    const nxt = L ? `<small>${lv ? 'Next' : 'Built'}: ${esc(this.effectText(id, lv + 1))}</small>` : '';
    const body = !L ? '<small>Fully built</small>' : `<small>Needs <span class="${fl >= L.level ? 'ok' : 'no'}">Fishing ${L.level}</span></small><div class="bneeds">${this.needsHtml(L)}</div>`
      + UI.buy('shorebuild', lv ? `Build level ${lv + 1}` : 'Build', {value: id, off: !this.canBuild(id), wide: true});
    return `<div class="bpart${!L ? ' built' : ' now'}"><b>${esc(B.name)} <small>${lv}/${max}</small></b>${now}${nxt}${body}</div>`;
  },
  smokeryHtml(){
    if(!this.lvl('smokery')) return '';
    const R = this.racks(), Sm = this.C().smokery, logs = S.inv.oakLog || 0, sf = itemOf('smokedFish'), free = R.filter(r => !r).length;
    const racks = R.map((r, i) => { const k = r && CFG.fishItems.find(x => x.id === r.k);
      return `<div class="brow${r ? '' : ' eqoff'}">${k ? `<img alt="" src="${k.icon}"${iconSize(k)}>` : `<img alt="" src="${sf.icon}"${iconSize(sf)}>`}<span class="rtext"><b>Rack ${i + 1}${k ? ': ' + esc(k.name) : ''}</b><small id="shoreRack${i}">${r ? '' : 'Empty'}</small></span></div>`; }).join('');
    const fish = this.smokable().map(k => `<div class="brow"><img alt="" src="${k.icon}"${iconSize(k)}><span class="rtext"><b>${esc(k.name)}</b><small>You have ${fmt(S.inv[k.id])} · ${this.smokedFrom(k)} smoked each</small></span>
      <span class="bbtns">${UI.buy('shoresmoke', 'Smoke', {value: k.id, off: !free || logs < Sm.fuel})}</span></div>`).join('');
    return `<p class="lhead">Smokery</p><div class="stub"><img alt="" src="${sf.icon}"${iconSize(sf)}> Each rack takes a fish and ${Sm.fuel} oak log${Sm.fuel === 1 ? '' : 's'} (you have ${fmt(logs)}) and smokes it in ${this.rackClock(this.lvl('smokery'))}. Smoked fish heals in boss fights and the raid, and feeds forest Workers. You have ${fmt(S.inv.smokedFish || 0)}.</div>
      ${UI.list('', racks)}${UI.list('Fish to smoke', fish) || '<p class="lhead">Fish to smoke</p><div class="stub">Catch some fish first.</div>'}`;
  },
  fill(){
    if(!this.open()) return;
    const C = this.C(), built = this.IDS.reduce((n, id) => n + this.lvl(id), 0), all = this.IDS.reduce((n, id) => n + C[id].levels.length, 0);
    screenBody().innerHTML = `<div class="furnace baitwin"><p class="sockinfo wcap"><b>The shore</b> ${built}/${all} levels built</p>
      <div class="stub">Build up the lake with logs from the forest and stone from the quarry.</div>
      ${this.IDS.map(id => this.buildingHtml(id)).join('')}${this.smokeryHtml()}</div>`;
    this.live();
  },
  live(){ const now = Date.now(); this.racks().forEach((r, i) => { const el = $('shoreRack' + i); if(el && r) setText(el, clock(Math.max(0, Math.ceil((r.end - now) / 1000))) + ' left'); }); },

  // ---- At the lake: where the buildings stand, and their pictures ----
  // Spots on the grass near the shop, the same each time for a map: the boathouse by the water near the mooring, the
  // lighthouse on the bank looking out over the most water, the smokery near the shop.
  spots(){
    if(POND._spots) return POND._spots;
    const M = POND.map(), at = (c, r) => c >= 0 && r >= 0 && c < M.cols && r < M.rows ? M.grid[r * M.cols + c] : 0;
    const free = (c, r) => { const t = at(c, r); return (t === 1 || t >= 5) && !M.things[r * M.cols + c] && !M.block[r * M.cols + c]; };
    const byWater = (c, r) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => at(c + a, r + b) === 2);
    let sc = 0, sr = 0, n = 0; for(let r = 0; r < M.rows; r++) for(let c = 0; c < M.cols; c++) if(M.grid[r * M.cols + c] === 4){ sc += c; sr += r; n++; }
    const shop = n ? [sc / n, sr / n] : POND.mapCfg().porch, [mc, mr] = POND.mapCfg().mooring;
    const keep = [POND.mapCfg().start, POND.mapCfg().porch], taken = [];
    const ok = (c, r) => free(c, r) && keep.every(([a, b]) => Math.hypot(a - c, b - r) > 1.5) && taken.every(([a, b]) => Math.hypot(a - c, b - r) > 2.5);
    const pick = (score, within) => { let best = null, e = -1e9;
      for(let r = 0; r < M.rows; r++) for(let c = 0; c < M.cols; c++){ if(Math.hypot(c - shop[0], r - shop[1]) > within || !ok(c, r)) continue; const s = score(c, r); if(s > e){ e = s; best = [c, r]; } }
      if(best) taken.push(best); return best; };
    const wet = (c, r) => { let w = 0; for(let b = -4; b <= 4; b++) for(let a = -4; a <= 4; a++) if(at(c + a, r + b) === 2) w++; return w; };
    const out = {};
    out.boathouse = pick((c, r) => byWater(c, r) ? -Math.hypot(c - mc, r - mr) : -1e6, 16);
    out.lighthouse = pick((c, r) => byWater(c, r) ? wet(c, r) - Math.hypot(c - shop[0], r - shop[1]) * 0.5 : -1e6, 14);
    out.smokery = pick((c, r) => -Math.abs(Math.hypot(c - shop[0], r - shop[1]) - 4), 10);
    return POND._spots = out;
  },
  // The buildings to stand at the lake: {x, y, id} (the pier is part of the map).
  scenery(){
    if(!this.atLake()) return [];
    const sp = this.spots();
    return ['boathouse', 'lighthouse', 'smokery'].filter(id => this.lvl(id) && sp[id]).map(id => { const p = POND.center(...sp[id]); return {x: p.x, y: -p.d, kind: 'shore', id}; });
  },
  pic(id){
    if(id === 'lighthouse') return POND.night() > 0.4 ? this.pics.lighthouseLit : this.pics.lighthouse;
    if(id === 'smokery') return this.racks().some(Boolean) ? (Math.floor(performance.now() / 500) % 2 ? this.pics.smokeryA : this.pics.smokeryB) : this.pics.smokery;
    return this.pics[id];
  },
  get pics(){ return this._pics ||= SHORE_PICS(); },
};

// Placeholder pictures (until there's art): a boathouse with its door to the water, a striped lighthouse (its lamp lit
// at night) and a stone smokehouse with a chimney (smoking while a rack is busy).
function SHORE_PICS(){
  const O = '#1a1208';
  const boathouse = fwArt([
    '..........OOOO..........', '........OORRRROO........', '......OORRRRRRRROO......', '....OORRRRRRRRRRRROO....', '..OORRRRRRRRRRRRRRRROO..',
    'OOOOOOOOOOOOOOOOOOOOOOOO', '.OWWWWWWWWWWWWWWWWWWWWO.', '.OWwOOOOOOOOOOOOOOOOwWO.', '.OWwODDDDDDDDDDDDDDOwWO.', '.OWwODDDDDDDDDDDDDDOwWO.',
    '.OWwODDDDDDDDDDDDDDOwWO.', '.OWwODDDDDBBBBDDDDDOwWO.', '.OWwODDDDBBBBBBDDDDOwWO.', '.OWwODDDDDDDDDDDDDDOwWO.', '.OWwODDDDDDDDDDDDDDOwWO.', '.OOOOOOOOOOOOOOOOOOOOOO.'],
    {O, R: '#6a3a22', W: '#9a6a38', w: '#86592e', D: '#2a1a0e', B: '#c8a060'});
  const tower = lamp => fwArt([
    '....OO....', '...OLLO...', '..OOOOOO..', '..OGYYGO..', '..OGYYGO..', '.OOOOOOOO.', '..OWWWWO..', '..OWWWWO..', '..ORRRRO..', '..ORRRRO..',
    '..OWWWWO..', '..OWWWWO..', '..ORRRRO..', '..ORRRRO..', '.OWWWWWWO.', '.OWWWWWWO.', '.ORRRRRRO.', '.ORRRRRRO.', '.OWWDDWWO.', '.OWWDDWWO.',
    'OOOOOOOOOO', 'OSSSSSSSSO', 'OOOOOOOOOO'],
    {O, L: '#8a3a2a', G: '#3a4a5a', Y: lamp, W: '#eeeae0', R: '#c83a2a', D: '#3a2a1a', S: '#7a7a82'});
  const smoke = rows => fwArt([...rows,
    '.......OOO......', '......OSSSO.....', '......OSSSO.....', '..OOOOOSSSOOOO..', '.OTTTTTTTTTTTTO.', 'OTTTTTTTTTTTTTTO', 'OOOOOOOOOOOOOOOO',
    '.OSsSSsSSsSSsSO.', '.OSSSOOOOOSSsSO.', '.OsSSODDDOSsSSO.', '.OSSsODDDOSSSsO.', '.OSsSODKDOsSSSO.', '.OSSSODDDOSSsSO.', '.OOOOOOOOOOOOOO.'],
    {O, S: '#8a8a90', s: '#6a6a72', T: '#5a3a22', D: '#3a2412', K: '#ffb040', P: 'rgba(220,220,225,.75)'});
  return {
    boathouse, lighthouse: tower('#3a3a2a'), lighthouseLit: tower('#ffe066'),
    smokery: smoke(['................', '................', '................']),
    smokeryA: smoke(['.......PP.......', '........PP......', '.......PP.......']),
    smokeryB: smoke(['........PP......', '.......PP.......', '........P.......']),
  };
}

BONUS.add('Shore', kind => SHORE.bonus(kind));
AREAS.add({id: 'shore', update: () => SHORE.update()});   // (the Smokery's racks, by the clock)
