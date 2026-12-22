import {CFG} from './00-settings.js';
import {$, S, esc, gain} from './01-basics.js';
import {AREAS} from './01c-areas.js';
import {buzz} from './02-mine.js';
import {drawCounters} from './04-movement.js';
import {UI} from './07a-ui-kit.js';
import {POND} from './08c-pond.js';
import {BONUS} from './12h-bonus.js';
import {INBOX} from './12i-inbox.js';
import {SKILLS} from './13-skills-offline.js';
import {MSG} from './13a-messages.js';
// ===== BOSS FISH: ONE FOR EACH WATER (CFG.fishing.waters[].boss) =====
// Fishing's path from water to water, like the forest's regions and the quarry's ledges: your catches at a water fill
// its boss bar (each fish's xp ÷ the boss's barXp). Full, the BOSS button (top of the lake's screen) calls the boss: a
// huge named fish that turns up far out (or near the shore if you have no boat of your own) and fights with the boss's
// power. Land it: its reward (gold, fish tickets, treasure chests and, the first time, a lasting bonus) and the next
// water in the list opens (it still needs its own Fishing level). Lose it (the line snaps, it gets away, you leave):
// the bar stays full, call it again. Beaten, the bar fills again for a rematch (a smaller reward).
// Saved: S.fishBoss = {bar: {water: 0..1}, beaten: {water: kg}, open: {water: 1} (open before bosses came: old saves)}.
export const FISHBOSS = {
  st(){ const s = S.fishBoss ||= {}; s.bar ||= {}; s.beaten ||= {}; s.open ||= {}; return s; },
  waters: () => CFG.fishing.waters,
  def(id){ return this.waters().find(w => w.id === id)?.boss || null; },
  beaten(id){ return !!S.fishBoss?.beaten?.[id]; },
  bar(id){ return Math.min(1, S.fishBoss?.bar?.[id] || 0); },
  // The water before this one in the list (whose boss opens it), or null for the first.
  before(w){ const L = this.waters(), k = L.indexOf(w); return k > 0 ? L[k - 1] : null; },
  // Is the way to water w open (its previous boss beaten, or it was open before bosses came)?
  gateOpen(w){ const b = this.before(w); return !b || !b.boss || this.beaten(b.id) || !!S.fishBoss?.open?.[w.id]; },
  gateText(w){ const b = this.before(w); return b && !this.gateOpen(w) ? `land ${b.boss.name} at ${b.name}` : ''; },
  // A save from before boss fish: every water it could already go to stays open (the waters there were then).
  keepOpen(){
    const st = this.st();
    for(const w of this.waters().filter(x => ['river', 'cave', 'mountain'].includes(x.id))){ const U = w.unlock; if(U && SKILLS.level('fishing') >= (U.level || 0) && (!U.depth || (S.fishDeepest || 0) >= U.depth)) st.open[w.id] = 1; }
  },

  // ---- The bar and the boss ----
  here(){ return POND.waterId(); },
  present(){ return (POND.fish || []).find(f => f.trophy?.boss) || null; },
  // A catch at this water (not the boss itself): its xp fills the boss bar.
  fill(k){
    const id = this.here(), B = this.def(id); if(!B || this.present()) return;
    const st = this.st(), was = st.bar[id] || 0; st.bar[id] = Math.min(1, was + k.xp / B.barXp);
    if(was < 1 && st.bar[id] >= 1){ POND.hint(`${B.name} has noticed you... tap BOSS`); buzz(POND.P().buzz.trophy, 'drop'); }
  },
  // Call the boss: a huge shadow, far out (a boat reaches it) or within casting reach of the shore.
  summon(){
    const id = this.here(), B = this.def(id); if(!B || this.bar(id) < 1 || this.present() || !POND.open()) return;
    const kind = CFG.fishItems.find(k => k.id === B.fish); if(!kind) return;
    const P = POND.P(), max = POND.map().max, near = P.lake.near;
    const band = POND.hasBoat() && !POND.winter() ? [max * 0.45, max] : [near, Math.max(near + 12, Math.min(max, near + P.shoreReach * 0.7))];
    const at = POND.spotIn(band);
    POND.fish.push({x: at.x, d: at.d, vx: 6, vd: 0, kind, band, target: null, shake: 0, trophy: {...B, boss: id}});
    POND.hint(`${B.name} rises! Cast at the huge shadow`); buzz(P.buzz.trophy, 'drop'); this.hud();
  },
  // The boss landed: its reward, the bar empties, the next water opens.
  landed(f, kg, lines){
    const id = f.trophy.boss, B = this.def(id), st = this.st(), first = !st.beaten[id], R = B.reward, m = first ? 1 : CFG.fishing.bossRematch;
    st.beaten[id] = Math.max(st.beaten[id] || 0, kg); st.bar[id] = 0;
    const gold = Math.round(R.gold * m), tickets = Math.max(1, Math.round(R.tickets * m)), chests = Math.max(first ? 1 : 0, Math.round((R.chest || 0) * m));
    S.gold += gold; if(chests) gain('chest', chests); POND.giveTickets(tickets, 'boss');
    const more = [first && R.bonus && `${BONUS.text(R.bonus)}, for good`];
    const next = this.waters()[this.waters().indexOf(POND.water_()) + 1];
    if(first && next){ const ok = POND.waterOpen(next); more.push(ok ? `${next.name} is open: go there from the fish log` : `${next.name} opens at Fishing Lv ${next.unlock?.level || 1}`); }
    if(first) INBOX.add(`Boss fish: ${B.name}`, `${kg} kg · ${next ? next.name + ' is next' : 'every water beaten!'}`, f.kind);
    f.win = () => MSG.win('Boss landed', B.name, {gold, chest: chests, fishTicket: tickets}, more, POND.open());   // (once it's been shown off, with the catch card)
    drawCounters(); this.hud();
  },
  // Lasting bonuses: each boss's bonus, the first time it was landed.
  bonus(kind){ return this.waters().reduce((n, w) => n + (w.boss?.reward.bonus?.[kind] && this.beaten(w.id) ? w.boss.reward.bonus[kind] : 0), 0); },

  // ---- The boss bar (top of the lake's screen) and, once it's full, the BOSS button (bottom middle, above the
  // row of buttons) ----
  hud(){
    const el = $('pondBoss'), btn = $('pondBossBtn'); if(!el || !btn) return;
    const id = this.here(), B = this.def(id), f = this.present(), bar = this.bar(id), ready = !!B && bar >= 1 && !f;
    const html = !B ? '' : f ? `<small>${esc(B.name)} is here!</small>`
      : `<small>${ready ? esc(B.name) + ': ready' : this.beaten(id) ? 'Rematch' : 'Boss'}</small><span class="cbar"><i style="width:${Math.min(1, bar) * 100}%"></i></span>`;
    if(el.dataset.h !== html){ el.dataset.h = html; el.innerHTML = html; }
    const bh = ready ? UI.buy('fishboss', 'BOSS', {note: esc(B.name)}) : '';
    if(btn.dataset.h !== bh){ btn.dataset.h = bh; btn.innerHTML = bh; btn.hidden = !ready; }
  },
  update(){ if(POND.open?.()) this.hud(); },
  // A line for the fish log's Waters list: this water's boss and how its bar is doing.
  logText(w){ const B = w.boss; if(!B) return ''; return this.beaten(w.id) ? `Boss: ${B.name} landed (${S.fishBoss.beaten[w.id]} kg)` : `Boss: ${B.name}, ${Math.round(this.bar(w.id) * 100)}%`; },
};

BONUS.add('Boss fish', kind => FISHBOSS.bonus(kind));
AREAS.add({id: 'fishBoss', update: () => FISHBOSS.update()});   // (the lake's boss bar, kept up to date)
