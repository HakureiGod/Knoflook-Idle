import {CFG} from './00-settings.js';
import {S, dayNumber, esc, fmt, gain, randomInt, save, seededRng} from './01-basics.js';
import {AREAS} from './01c-areas.js';
import {buzz} from './02-mine.js';
import {renderInventory} from './06-upgrades-inventory-shop.js';
import {POND} from './08c-pond.js';
import {FWORLD} from './08d-forest-world.js';
import {BASE} from './09-pond-tools-equipment.js';
import {iconSize, itemOf} from './10-items-pictures.js';
import {BONUS} from './12h-bonus.js';
import {INBOX} from './12i-inbox.js';
import {SKILLS} from './13-skills-offline.js';
// ===== MORE FISHING (added to POND): the fish market, fish moods and the forecast, the aquarium, legendary fish
// quests, the bait bench, water events, and the fishing journal with its achievements =====
// Numbers are in CFG.fishing: market, moods, tank, quest, baitBench, events, journal, achievements.
// Saved: S.fishTank [kind ids], S.fishClues {trophy name: clues found}, S.fishStats {caught, night, released,
// event, bench, waters: {id: 1}, big: heaviest kg}, S.fishAch {achievement id: 1}; the log's best catch gets "at".

Object.assign(POND, {
  // ---- The fish market: today's hot kinds sell for more, a glut for less (the same all day) ----
  market(){
    const day = dayNumber(); if(this._mk?.day === day) return this._mk;
    const M = this.P().market, rng = seededRng(day * 7919 + 13), lv = Math.max(1, SKILLS.level('fishing'));
    const reach = k => (k.waters || ['lake']).some(id => this.waterOpen(this.waters().find(w => w.id === id) || {}));
    const pool = CFG.fishItems.filter(k => !k.rare && !k.bait && k.level <= lv && reach(k)), pick = () => pool.splice(Math.floor(rng() * pool.length), 1)[0].id;
    const hot = [], glut = []; for(let i = 0; i < M.hot && pool.length; i++) hot.push(pick()); for(let i = 0; i < M.glut && pool.length; i++) glut.push(pick());
    return this._mk = {day, hot, glut};
  },
  // × what a fish sells (and trades) for today (1 for anything that isn't a fish on today's list).
  marketMult(id){ const m = this.market(), M = this.P().market; return m.hot.includes(id) ? M.hotMult : m.glut.includes(id) ? M.glutMult : 1; },
  marketText(){ const m = this.market(), M = this.P().market, names = ids => ids.map(id => itemOf(id)?.name).filter(Boolean).join(' and ');
    return `Today's market: ${names(m.hot) || 'nothing'} sell${m.hot.length === 1 ? 's' : ''} for ${M.hotMult}×${m.glut.length ? `; ${names(m.glut)} for ${M.glutMult}× (too many about)` : ''}.`; },

  // ---- Fish moods: who bites better in which time and weather ----
  conditions(){
    const n = this.night(), wx = FWORLD.wx, dark = !!this.water_().dark, rain = this.rain() > 0.3, wind = !dark && wx.wind > 0.45, fog = !dark && wx.fog > 0.35;
    return {night: n > 0.5, day: n < 0.2, dawn: this.dusk(), rain, wind, fog, storm: rain && wind, calm: !dark && n < 0.2 && this.rain() < 0.1 && wx.wind < 0.25 && wx.fog < 0.15};
  },
  clueWhen: {night: 'at night', day: 'by day', dawn: 'at dawn and dusk', rain: 'in the rain', wind: 'when the wind blows', fog: 'in the fog', storm: 'in storms', calm: 'on calm, clear days'},
  moodNames: {night: 'night', day: 'day', dawn: 'dawn and dusk', rain: 'rain', wind: 'wind', fog: 'fog', storm: 'storms', calm: 'calm, clear days'},
  // × how often kind k bites right now (its mood).
  mood(k){ const m = this.P().moods[k.id]; if(!m) return 1; const c = this.conditions(); let v = 1; for(const w in m) if(c[w]) v *= m[w]; return v; },
  // The fish log's forecast: what the weather is now and who's biting well at this water.
  forecast(){
    const c = this.conditions(), now = Object.keys(c).filter(w => c[w]).map(w => this.moodNames[w]);
    const good = CFG.fishItems.filter(k => this.kindOk(k, null) || (k.bait && this.kindOk({...k, bait: null}, null))).map(k => [k, this.mood(k)]).filter(([, v]) => v > 1.05).sort((a, b) => b[1] - a[1]);
    return `Now: ${now.join(', ') || 'nothing special'}. ${good.length ? 'Biting well here: ' + good.slice(0, 4).map(([k, v]) => `${k.name} (×${Math.round(v * 10) / 10})`).join(', ') : 'Nothing is biting extra well here right now'}.`;
  },
  // Each kind's moods for the log: "loves rain and dawn and dusk".
  moodText(k){ const m = this.P().moods[k.id]; return m && Object.keys(m).length ? 'loves ' + Object.keys(m).map(w => this.moodNames[w]).join(' and ') : ''; },

  // ---- Water events: a short burst of something at the water you're at ----
  event(){ const e = this.ev; return e && e.left > 0 ? e : null; },
  stepEvents(dt){
    const E = this.P().events;
    if(this.ev){ if((this.ev.left -= dt) > 0) return;
      this.pop(`${this.ev.def.name} is over`, '#cfe8ff'); this.fish = this.fish.filter(f => !f.extra || f.target || this.line?.fish === f); this.ev = null; return; }   // (the extra fish swim off)
    if((this.evT = (this.evT ?? this.rnd(E.every)) - dt) > 0) return;
    this.evT = this.rnd(E.every);
    const here = this.waterId(), list = E.list.filter(d => !d.waters || d.waters.includes(here)); if(!list.length) return;
    const def = list[randomInt(list.length)]; this.ev = {def, left: def.seconds};
    for(let i = 0; i < (def.more || 0); i++) this.fish.push(Object.assign(this.newFish(), {extra: true}));
    this.hint(`${def.name}! ${def.says}`); this.pop(`${def.name}!`, '#ffd84a'); buzz?.([25, 40, 25], 'drop');
  },
  // × how often kind k bites during the event now; how many times sooner bites come.
  eventWeight(k){ const e = this.event(); return e ? (e.def.boost?.[k.id] || 1) * (k.rare ? e.def.rare || 1 : 1) : 1; },
  eventBite(){ return this.event()?.def.bite || 1; },

  // ---- The aquarium: live fish in a tank, each kind adding a lasting bonus while it's there ----
  tank(){ return S.fishTank ||= []; },
  tankSlots(){ return BASE.built('aquarium') ? this.P().tank.slots : 0; },
  tankBonus(kind){ const B = this.P().tank; let v = 0; for(const id of this.tank().slice(0, this.tankSlots())) v += (B.bonus[id] || B.other)[kind] || 0; return v; },
  tankClick(v){
    const [what, arg] = v.split(':');
    if(what === 'put'){ if(this.tank().length >= this.tankSlots() || !(S.inv[arg] > 0)) return; S.inv[arg]--; this.tank().push(arg); this.checkAch(); }
    else { const i = +arg, id = this.tank()[i]; if(!id) return; this.tank().splice(i, 1); gain(id); }
    renderInventory(); save(); this.showLog();
  },
  tankHtml(){
    const n = this.tankSlots(); if(!n) return '';
    const B = this.P().tank, T = this.tank(), pic = it => `<img alt="" src="${it.icon}"${iconSize(it)}>`;
    const rows = T.map((id, i) => { const it = itemOf(id); return `<div class="brow">${pic(it)}<span class="rtext"><b>${esc(it.name)}</b><small>${BONUS.text(B.bonus[id] || B.other)}</small></span><span class="bbtns"><button class="buy" data-ftank="take:${i}"><span>Take out</span></button></span></div>`; }).join('');
    const can = T.length < n ? CFG.fishItems.filter(k => S.inv[k.id] > 0 && !T.includes(k.id)) : [];
    const add = can.length ? `<div class="stub">Put one in: ${can.map(k => `<button class="buy" data-ftank="put:${k.id}" title="${esc(k.name)}: ${esc(BONUS.text(B.bonus[k.id] || B.other))}">${pic(k)}</button>`).join(' ')}</div>` : '';
    return `<p class="rtitle">Aquarium ${T.length}/${n}</p><canvas class="fcanvas aquarium" id="aquarium"></canvas>${rows}${add}<div class="stub">Each kind in the tank adds its bonus for as long as it lives there (one kind each). Taking one out puts it back in your inventory.</div>`;
  },

  // ---- Legendary fish quests: find a trophy's clues before it turns up ----
  clues(){ return S.fishClues ||= {}; },
  questReady(t){ return (this.clues()[t.name] || 0) >= this.P().quest.clues; },
  clueText(t, n){
    const k = CFG.fishItems.find(x => x.id === t.fish) || {}, P = this.P(), w = this.waters().find(x => x.id === (k.waters || ['lake'])[0]);
    const when = k.time === 'night' ? 'only after dark' : k.time === 'dawn' ? 'at dawn and dusk' : k.winter ? 'under the winter ice' : Object.keys(P.moods[k.id] || {}).length ? 'best ' + Object.keys(P.moods[k.id]).map(w => this.clueWhen[w]).join(' and ') : 'at any hour';
    return [`"${t.name} lives in ${(w?.name || 'the lake').replace(/^The /, 'the ')}..."`, `"...it feeds ${when}..."`, `"...it lurks ${k.likes ? 'by the ' + k.likes.map(h => P.habitats[h].toLowerCase()).join(' or ') : 'far out'}. ${k.boat ? 'Bring a boat.' : 'Cast well.'}"`][n - 1] || '';
  },
  // A clue found (from: what it was in): for the first unfinished trophy, one at the water you're at first.
  // Gives back a line for the catch card ('' if every trophy's clues are found).
  giveClue(from){
    const got = S.fishTrophies || {}, open = this.P().trophies.filter(t => !got[t.name] && !this.questReady(t)); if(!open.length) return '';
    const kindOf = t => CFG.fishItems.find(k => k.id === t.fish) || {}, t = open.find(x => this.inWater(kindOf(x))) || open[0];
    const C = this.clues(), n = C[t.name] = (C[t.name] || 0) + 1, all = n >= this.P().quest.clues;
    INBOX.add(`A clue about ${t.name} (${n}/${this.P().quest.clues})`, this.clueText(t, n) + (all ? ' It may turn up now!' : ''), itemOf(t.fish));
    this.pop(all ? `${t.name} may turn up now!` : `A clue about ${t.name}`, '#ffd84a'); save();
    return `${from} held a clue about ${t.name} (${n}/${this.P().quest.clues})${all ? ': it may turn up now!' : ''}`;
  },
  questHtml(){
    const got = S.fishTrophies || {}, Q = this.P().quest, C = this.clues();
    const L = this.P().trophies, known = L.filter(t => got[t.name] || C[t.name]), unknown = L.length - known.length;
    return `<p class="rtitle">Legendary fish ${Object.keys(got).length}/${L.length}</p><div class="stub">${known.map(t => { const n = Math.min(Q.clues, C[t.name] || 0);
      return got[t.name] ? `<b>${esc(t.name)}</b>: caught, ${got[t.name]} kg` : `<b>${esc(t.name)}</b> ${n}/${Q.clues}: ${esc(Array.from({length: n}, (_, i) => this.clueText(t, i + 1)).join(' '))}${n >= Q.clues ? ' <b>It may turn up now.</b>' : ''}`; }).join('<br>')}${unknown ? `${known.length ? '<br>' : ''}${unknown} more legend${unknown === 1 ? '' : 's'}: no clues yet.` : ''}
      <br><small>Clues turn up in bottles, old crates, your boats' catches and when you finish a day's tasks. With all ${Q.clues}, its huge shadow appears now and then.</small></div>`;
  },

  // ---- The bait bench (in the Tackle window) ----
  benchHtml(){
    const pic = it => `<img alt="" src="${it.icon}"${iconSize(it)}>`;
    return `<p class="rtitle">Bait bench</p>${this.P().baitBench.map(r => { const it = itemOf(r.item), b = CFG.bait.find(x => x.item === r.item), ok = Object.entries(r.inputs).every(([id, n]) => (S.inv[id] || 0) >= n);
      const need = Object.entries(r.inputs).map(([id, n]) => `${n} ${itemOf(id)?.name || id} (${fmt(S.inv[id] || 0)})`).join(', ');
      return `<div class="brow${ok ? '' : ' eqoff'}">${pic(it)}<span class="rtext"><b>${r.n} ${esc(it.name)}</b><small>${esc(b?.says || '')} · from ${esc(need)}</small></span><span class="bbtns"><button class="buy" data-fbench="${r.item}"${ok ? '' : ' disabled'}><span>Make</span></button></span></div>`; }).join('')}`;
  },
  benchMake(item){
    const r = this.P().baitBench.find(x => x.item === item); if(!r || !Object.entries(r.inputs).every(([id, n]) => (S.inv[id] || 0) >= n)) return;
    for(const [id, n] of Object.entries(r.inputs)) S.inv[id] -= n;
    gain(item, r.n); this.stats().bench = (this.stats().bench || 0) + 1; this.checkAch(); buzz?.(15, 'tap');
    renderInventory(); save(); this.pickBait();
  },

  // ---- The journal and achievements ----
  stats(){
    if(!S.fishStats){   // (an older save: what the fish log already knows)
      const L = this.log(), kinds = CFG.fishItems.filter(k => L[k.id]?.n);
      S.fishStats = {caught: kinds.reduce((n, k) => n + L[k.id].n, 0), big: Math.max(0, ...kinds.map(k => L[k.id].kg || 0)), waters: kinds.length ? {lake: 1} : {}, released: S.tally?.fishReleased || 0};
    }
    const st = S.fishStats; st.waters ||= {}; return st;
  },
  pageDone(k){ const e = this.log()[k.id]; return !!e && e.n >= this.P().journal.catches && this.medalFor(k, e.kg || 0) === 'gold'; },
  pagesDone(){ return CFG.fishItems.reduce((n, k) => n + (this.pageDone(k) ? 1 : 0), 0); },
  journalBonus(kind){ return (this.P().journal.pageBonus[kind] || 0) * this.pagesDone(); },
  // A kind's page in the log: how far along, and where its biggest was caught.
  pageText(k){ const e = this.log()[k.id], J = this.P().journal; if(!e?.n) return '';
    return `page ${this.pageDone(k) ? 'finished ✓' : `${Math.min(e.n, J.catches)}/${J.catches}${this.medalFor(k, e.kg || 0) === 'gold' ? ', gold ✓' : ', needs gold'}`}${e.at ? ' · biggest at ' + e.at : ''}`; },
  // After every catch of yours (from landed): the stats, where a record was caught, then the achievements.
  onCatch(k, kg, from){
    const st = this.stats(); st.caught = (st.caught || 0) + 1; if(this.night() > 0.5) st.night = (st.night || 0) + 1; if(this.event()) st.event = (st.event || 0) + 1;
    st.waters[this.waterId()] = 1; st.big = Math.max(st.big || 0, kg || 0);
    const e = this.log()[k.id]; if(e && kg && e.kg === kg) e.at = `${this.water_().name.replace(/^The /, 'the ')}${from && this.waterText(from.x, from.d) ? ', ' + this.waterText(from.x, from.d).split(',')[0].toLowerCase() : ''}`;
    this.checkAch();
  },
  statOf(a){ const st = this.stats();
    return a.stat === 'waters' ? Object.keys(st.waters).length : a.stat === 'trophies' ? Object.keys(S.fishTrophies || {}).length : a.stat === 'pages' ? this.pagesDone() : a.stat === 'tank' ? this.tank().length : st[a.stat] || 0; },
  checkAch(){
    const A = S.fishAch ||= {};
    for(const a of this.P().achievements) if(!A[a.id] && this.statOf(a) >= a.n){ A[a.id] = 1; gain('fishTicket', a.pay); this.pop(`Achievement: ${a.name}! +${a.pay} tickets`, '#ffd84a'); INBOX.add(`Fishing achievement: ${a.name}`, `${a.says}: +${a.pay} fish tickets`, itemOf('fishTicket')); }
  },
  achHtml(){ const A = S.fishAch || {}, L = this.P().achievements;
    return `<p class="rtitle">Achievements ${L.filter(a => A[a.id]).length}/${L.length}</p><div class="stub">${L.map(a => `${A[a.id] ? '✓' : '·'} <b>${esc(a.name)}</b>: ${esc(a.says)} (${A[a.id] ? 'done' : `${Math.floor(Math.min(this.statOf(a), a.n)).toLocaleString('en')}/${a.n.toLocaleString('en')}`}, ${a.pay} tickets)`).join('<br>')}
      <br><small>Journal: ${this.pagesDone()} page${this.pagesDone() === 1 ? '' : 's'} finished (${this.P().journal.catches} catches and a gold medal), each ${BONUS.text(this.P().journal.pageBonus)} for good.</small></div>`; },
});

// ===== THE LAKE IN THE LIST OF AREAS (see AREAS) =====
AREAS.add({id: 'lake', station: 'fishing', show: () => POND.show(), step: dt => POND.step(dt), away: seconds => POND.offline(seconds)});   // (away: the boats' catches)
