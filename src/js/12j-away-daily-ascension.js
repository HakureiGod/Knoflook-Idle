import {CFG, SPRITES} from './00-settings.js';
import {$, ROSTER, S, esc, fmt, freshState, gain, hslToRgb, randomInt, rgbToHsl, save, setHTML, setState, tally} from './01-basics.js';
import {buzz} from './02-mine.js';
import {BOSS} from './03-boss.js';
import {drawCounters} from './04-movement.js';
import {ENCOUNTER, LAYER} from './05-mine-helpers.js';
import {minerOf, renderInventory, roomFor, screenBody} from './06-upgrades-inventory-shop.js';
import {SCREEN} from './07-windows.js';
import {UI} from './07a-ui-kit.js';
import {FWORLD} from './08d-forest-world.js';
import {EQUIP, awayFromMine} from './09-pond-tools-equipment.js';
import {itemOf, pixelIcon} from './10-items-pictures.js';
import {WORKERINFO} from './12-workers.js';
import {CREW} from './12a-crew.js';
import {HEALTH} from './12d-health-layers-goals-collection.js';
import {CREWWIN} from './12g-crew-window.js';
import {BONUS} from './12h-bonus.js';
import {INBOX} from './12i-inbox.js';
import {OFFLINE, SKILLS} from './13-skills-offline.js';
import {MSG} from './13a-messages.js';
import {SHEET, render} from './14-ui-loop.js';
// ===== COMING BACK, DAILY REWARD, TREASURE MAPS, ASCENSION =====
//   DAILY  the daily reward (a 7-day cycle; a new day at 00:00 GMT+1), claimed from the Inbox
//   AWAY   what time away gives on top of what was mined: Rested, night haul crates, treasure maps, a rumor
//   MAPS   a treasure map used: a golden vein, a guardian, or a bonus layer
//   ASC    ascension: start over from depth 1500 for points to spend on lasting perks
// What's on right now (Rested, a map's event, a rumor) shows in the row at the bottom of the play area, next to
// the boosts (see BOOSTS.hud).

// The chest's pictures in night colours, for the night haul crate (made once the chest's pictures have loaded).
(() => {
  const crate = CFG.specials.find(it => it.id === 'nightCrate'), chest = CFG.specials.find(it => it.id === 'chest');
  const night = (src, done) => { const im = new Image(); im.onload = () => {
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
    for(let k = 0; k < p.length; k += 4){
      if(!p[k + 3]) continue;
      const [h, s, l] = rgbToHsl(p[k], p[k + 1], p[k + 2]);
      // Wood and gold go night blue and silver; black outlines stay black.
      const [r, gg, b] = s > 0.15 ? hslToRgb(h < 0.2 && l > 0.45 ? 0.55 : 0.64, Math.min(1, s * 0.9), l * (h < 0.2 && l > 0.45 ? 1.1 : 0.85)) : [p[k], p[k + 1], p[k + 2]];
      p[k] = r; p[k + 1] = gg; p[k + 2] = b;
    }
    g.putImageData(d, 0, 0); done(c.toDataURL());
  }; im.src = src; };
  crate.icon = chest.icon; crate.open = chest.open;          // (until the night ones are ready)
  night(chest.icon, url => { crate.icon = url; renderInventory?.(); });
  night(chest.open, url => { crate.open = url; });
  // The treasure map: rolled parchment with a red X (a drawn placeholder picture).
  CFG.specials.find(it => it.id === 'treasureMap').icon = pixelIcon(
    ['.OOOOOOOOO.', 'OPPPPPPPPPO', 'OPpPPPRPPPO', 'OPPpPRPRPPO', 'OPPPpPRPPPO', 'OPPPPpPpPPO', 'OPPPPPPPpPO', 'OPPPPPPPPPO', 'OOOOOOOOOOO', '.O.......O.'],
    {O: '#000', P: '#e8d39a', p: '#8a6a3a', R: '#d42335'}, true);
})();

// ---- The daily reward ----
export const DAILY = {
  C: () => CFG.daily,
  // Today's number (days since 1970, with the new day at 00:00 GMT+1).
  today(){ return Math.floor((Date.now() + this.C().utcOffset * 3600e3) / 86400e3); },
  data(){ return S.daily ||= {last: null, step: 0}; },     // last: the day last claimed; step: the next day of the cycle (0 to 6)
  ready(){ return this.data().last !== this.today(); },
  // Which day of the cycle today's is: the next one if you claimed yesterday; a day (or more) missed: back one step.
  stepNow(){ const d = this.data(); if(d.last == null) return 0; return this.today() - d.last <= 1 ? d.step : Math.max(0, d.step - 1); },
  // A day's reward, gold worked out ({gold, items...}).
  reward(step){ const C = this.C(), r = {...C.days[step]}; if(r.gold) r.gold = Math.round(r.gold * (C.goldUnit + C.goldPerDepth * S.depth)); return r; },
  text(r){ return Object.entries(r).map(([id, n]) => id === 'gold' ? `${fmt(n)} gold` : `${n} ${itemOf(id)?.name || id}`).join(', '); },
  claim(){
    if(!this.ready()) return;
    const d = this.data(), step = this.stepNow(), r = this.reward(step);
    for(const [id, n] of Object.entries(r)) id === 'gold' ? (S.gold += n) : gain(id, n);
    d.last = this.today(); d.step = (step + 1) % this.C().days.length;
    BOSS.note(`Daily reward: day ${step + 1}`, this.text(r));
    INBOX.add(`Daily reward: day ${step + 1}`, this.text(r));
    drawCounters(); renderInventory(); save(); render(); this.fill();
  },
  // The login rewards window: the week's 7 days (claimed, today's, still to come) and Claim. Opens by itself the
  // first time the game is open on a new day (once nothing else is showing: see maybeShow), and from the Inbox.
  show(){ SCREEN.panel('Login rewards', ''); SCREEN.current = 'daily'; $('screen').classList.add('compact'); this.fill(); },
  fill(){
    if(SCREEN.current !== 'daily') return;
    const now = this.stepNow(), ready = this.ready(), N = this.C().days.length;
    const days = this.C().days.map((_, i) => {
      const done = ready ? i < now : now === 0 || i < now, today = ready && i === now;   // (claimed today and back to day 1 next: the whole week is done)
      return `<div class="dday${done ? ' done' : ''}${today ? ' today' : ''}${i === N - 1 ? ' big' : ''}"><b>Day ${i + 1}</b><small>${esc(this.text(this.reward(i)))}</small>${done ? '<i>✓</i>' : ''}</div>`;
    }).join('');
    screenBody().innerHTML = `<div class="furnace dailywin">${UI.list('This week', `<div class="brow noico"><span class="rtext"><small>Come back every day: each day's reward is better, and day 7 is the big one. Miss a day and you go back a step.</small></span></div><div class="ddays">${days}</div>`)}
      <div class="btns">${ready ? UI.buy('daily', `Claim day ${now + 1}`, {wide: true}) : UI.buy('dailyclose', 'Come back tomorrow', {wide: true})}</div></div>`;
  },
  // The first time today with nothing else showing (no Welcome back, sign-in or other window, not away from the
  // mine): the window opens by itself, once a day. (Not for the automatic checks in tests/, unless they ask.)
  maybeShow(){
    const d = this.data();
    if(d.shown === this.today() || OFFLINE.quiet || (navigator.webdriver && !window.__dailyTest) || !$('screen').hidden || !$('signScreen').hidden || !$('settingsScreen').hidden || awayFromMine() || WORKERINFO.revealing) return;
    d.shown = this.today(); save();
    if(this.ready()) this.show();
  },
};
setInterval(() => DAILY.maybeShow(), 1500);

// ---- Coming back ----
export const AWAY = {
  C: () => CFG.away,
  // How many hours of time away count (more with the Long nights perk: see ASC).
  maxHours(){ return CFG.offline.maxHours + ASC.value('away'); },
  // Rested: seconds left (S.rested), the most you can have, and what it multiplies (coins from blocks, all xp).
  restedMax(){ return (this.C().rested.max + ASC.value('rested')) * 60; },
  mult(){ return (S.rested || 0) > 0 && !OFFLINE.quiet ? this.C().rested.mult : 1; },
  // Back after "seconds" away ("counted": the part that counts, up to the time-away limit): what it gives.
  reward(seconds, counted){
    const C = this.C(), hours = counted / 3600, got = [];
    if(seconds >= C.rested.fromMinutes * 60){
      const before = S.rested || 0;
      S.rested = Math.min(this.restedMax(), before + hours * C.rested.perHour * 60);
      if(S.rested > before + 30) got.push(`${Math.round(S.rested / 60)}m Rested`);
    }
    S.crateClock = (S.crateClock || 0) + counted;            // (the time left over counts towards the next crate)
    let crates = 0;
    while(S.crateClock >= C.crateEvery * 3600 && crates < C.crateMax){ S.crateClock -= C.crateEvery * 3600; crates++; }
    if(crates >= C.crateMax) S.crateClock = 0;
    if(crates){ gain('nightCrate', crates); got.push(crates > 1 ? `${crates} night haul crates` : 'a night haul crate'); }
    let maps = 0;
    for(let h = hours; h > 0; h--) if(Math.random() < C.mapChance * Math.min(1, h)) maps++;
    if(maps){ gain('treasureMap', maps); got.push(maps > 1 ? `${maps} treasure maps` : 'a treasure map'); }
    // (a rumor: once the time away has been played out, so it's below where you are now)
    if(seconds >= C.rumor.fromMinutes * 60 && !this.rumorOn()){ setTimeout(() => this.newRumor(), 0); got.push('a rumor'); }
    if(got.length){ INBOX.add('While you were away', got.join(', ')); setTimeout(() => BOSS.note('Welcome back!', got.join(', ')), 2500); }
    renderInventory(); save();
  },

  // A rumor: {text, depth (get there), until (time), kind (its number in CFG.away.rumor.kinds)}.
  rumorOn(){ return !!S.rumor && S.rumor.until > Date.now(); },
  newRumor(){
    const R = this.C().rumor, total = R.kinds.reduce((s, k) => s + k.weight, 0);
    let r = Math.random() * total, kind = R.kinds.findIndex(k => (r -= k.weight) < 0);
    if(kind < 0) kind = 0;
    const depth = S.depth + R.from + randomInt(R.to - R.from + 1);
    S.rumor = {kind, depth, until: Date.now() + R.minutes * 60e3, text: R.kinds[kind].text};
    INBOX.add('A rumor', `${R.kinds[kind].text} at depth ${depth}. Get there within ${R.minutes} minutes!`);
  },
  // The best ore your Mining level and depth can give.
  bestOre(){ const level = SKILLS.level('mining'); return CFG.ores.filter(o => level >= (o.level || 1) && S.depth >= (o.minDepth || 0)).sort((a, b) => b.value - a.value)[0]; },
  // Every frame: Rested runs down while you play; a rumor reached (or gone cold).
  tick(dt){
    if(OFFLINE.quiet) return;
    if(S.rested > 0 && document.visibilityState === 'visible'){ S.rested = Math.max(0, S.rested - dt); if(!S.rested) MSG.tip('Rested used up', 'Back to normal'); }
    const R = S.rumor;
    if(R){
      if(S.depth >= R.depth){
        const k = this.C().rumor.kinds[R.kind] || {}, got = {...(k.get || {})};
        if(k.vein){ const ore = this.bestOre(); if(ore) got[ore.id] = k.vein; }
        for(const [id, n] of Object.entries(got)) gain(id, n);
        const text = Object.entries(got).map(([id, n]) => `${n} ${itemOf(id)?.name || id}`).join(', ');
        BOSS.note('The rumor was true!', text); INBOX.add('The rumor was true', `${R.text}: ${text}`);
        S.rumor = null; renderInventory(); save();
      } else if(R.until <= Date.now()){ MSG.tip('The rumor went cold'); S.rumor = null; save(); }
    }
    MAPS.tick();
  },
  // In the side menu, above Settings: Rested and a rumor while they're on (hold one for what it is).
  side(){
    const el = $('sideEffects'), mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`, out = [];
    if(S.rested > 0) out.push([`Rested ×${this.C().rested.mult}`, mmss(S.rested), 'rested']);
    if(S.rumor) out.push([`Rumor ${S.rumor.depth}`, mmss(Math.max(0, (S.rumor.until - Date.now()) / 1000)), 'rumor']);
    el.hidden = !out.length;
    setHTML(el, out.map(([name, time, key]) => `<div class="boost" data-info="${key}"><span>${esc(name)}</span><span>${time}</span></div>`).join(''));
  },
  // For the row at the bottom of the play area: a map's event (each [text, info key]).
  hud(){
    const out = [];
    const E = S.mapEvent;
    if(MAPS.veinOn()) out.push([`Vein ${Math.ceil((E.until - Date.now()) / 1000)}s`, 'vein']);
    if(MAPS.diveOn()) out.push([`Bonus ${E.toDepth - S.depth} lines`, 'dive']);
    return out;
  },
};

// ---- Treasure maps ----
export const MAPS = {
  C: () => CFG.maps,
  veinOn(){ return S.mapEvent?.kind === 'vein' && S.mapEvent.until > Date.now(); },
  diveOn(){ return S.mapEvent?.kind === 'dive' && S.depth < S.mapEvent.toDepth; },
  // What the events change (see oreRoll, oreType, rollGem and blockDrops).
  oreAlways(){ return this.veinOn() || this.diveOn(); },
  coinsAlways(){ return this.veinOn(); },
  coinMult(){ return this.veinOn() ? this.C().vein.coins : 1; },
  gemMult(){ return this.veinOn() ? this.C().vein.gems : this.diveOn() ? this.C().dive.gems : 1; },
  // In a bonus layer: one of your most valuable ores (or null: as usual).
  diveOre(open){ if(!this.diveOn()) return null; const best = [...open].sort((a, b) => b.value - a.value).slice(0, this.C().dive.best); return best[randomInt(best.length)]; },
  use(){
    if(!(S.inv.treasureMap > 0)) return;
    if(awayFromMine()) return MSG.tip('Use it in the mine');
    if(this.veinOn() || this.diveOn() || ENCOUNTER.active || BOSS.active() || LAYER.busy) return MSG.tip('Not now', 'Something else is going on');
    const C = this.C(), kinds = Object.keys(C), total = kinds.reduce((s, k) => s + C[k].weight, 0);
    let r = Math.random() * total, kind = kinds.find(k => (r -= C[k].weight) < 0) || kinds[0];
    S.inv.treasureMap--;
    SCREEN.shut?.(); if(SHEET.phone.matches) SHEET.setOpen(false);   // (out of the way: the event is in the mine)
    if(kind === 'vein'){ S.mapEvent = {kind, until: Date.now() + C.vein.seconds * 1000}; BOSS.note('Golden vein!', `Break blocks fast: ${C.vein.seconds} seconds`); }
    else if(kind === 'dive'){ S.mapEvent = {kind, toDepth: S.depth + C.dive.lines}; BOSS.note('Bonus layer!', `The next ${C.dive.lines} lines are rich`); }
    else { S.mapEvent = null; ENCOUNTER.start({guardian: true}); }
    tally('maps'); renderInventory(); save(); render();
  },
  // An event over: gone, with a note. (The golden glow on the mine follows S.mapEvent.)
  tick(){
    const E = S.mapEvent;
    if(E && !this.veinOn() && !this.diveOn()){ S.mapEvent = null; MSG.tip(E.kind === 'vein' ? 'The vein ran dry' : 'Bonus layer done'); save(); }
    const glow = this.veinOn() ? 'vein' : this.diveOn() ? 'dive' : '';
    if(glow !== this.glow){ this.glow = glow; $('shaft').dataset.mapglow = glow; }
  },
};

// ---- Ascension ----
export const ASC = {
  C: () => CFG.ascension,
  data(){ return S.asc ||= {count: 0, points: 0, perks: {}}; },
  level(id){ return this.data().perks[id] || 0; },
  // A perk number added up over the levels you have (away, rested, gold), and a lasting bonus kind (see BONUS).
  value(key){ return this.C().perks.reduce((s, p) => s + (p[key] || 0) * this.level(p.id), 0) + (this.twist()?.[key] || 0); },
  bonus(kind){ return this.C().perks.reduce((s, p) => s + (p.bonus?.[kind] || 0) * this.level(p.id), 0) + (this.twist()?.bonus?.[kind] || 0); },
  has(id){ return this.level(id) > 0; },   // (a one-time unlock)
  cost(p){ return Math.round(p.cost * p.growth ** this.level(p.id)); },
  // The perk tree: what a perk needs first (another perk at a level), and whether that's met.
  open_(p){ return !p.needs || this.level(p.needs[0]) >= p.needs[1]; },
  // This run's twist (from ascension twistFrom on: taking turns down the list), or null.
  twistFor(n){ const C = this.C(); return n >= C.twistFrom ? C.twists[(n - C.twistFrom) % C.twists.length] : null; },
  twist(){ return this.twistFor(S.asc?.count || 0); },
  // Points for ascending now: the depth (0 above depth "from"), plus this run's Dungeon floors, forest bosses
  // and mine bosses.
  parts(){
    const C = this.C(), P = C.points;
    return [['Depth', S.depth >= C.from ? C.base + Math.floor((S.depth - C.from) / C.per) : 0],
            ['Dungeon floors', Math.floor((S.dungeon?.runBest || 0) / P.dungeonFloors)],
            ['Forest bosses', FWORLD.bossesThisRun() * P.forestBoss],
            ['Mine bosses', Math.floor((S.bossesBeaten || 0) / P.mineBosses)]];
  },
  earn(){ return this.can() ? this.parts().reduce((n, [, v]) => n + v, 0) : 0; },
  can(){ return S.depth >= this.C().from; },
  perkText(p){
    return p.unlock ? p.unlock : p.dgAtk ? `+${p.dgAtk}% Dungeon attack` : p.bonus ? BONUS.text(p.bonus) : p.away ? `+${p.away}h offline loot stash` : p.offline ? `+${p.offline}% offline speed` : p.rested ? `+${p.rested}m Rested` : p.gold ? `Start with ${fmt(p.gold)} gold`
      : p.friends ? `Bring ${p.friends} Worker into the next run` : '';
  },
  open(){ SCREEN.panel('Ascension', ''); SCREEN.current = 'asc'; $('screen').classList.add('compact'); this.armed = false; this.fill(); },
  // Old friends: how many Workers may come along, and which are picked (ids; at first the ones with the most buffs).
  friendsMax(){ return this.value('friends'); },
  friends(){
    const n = this.friendsMax(), all = ROSTER.all();
    this.picked = new Set([...(this.picked || [])].filter(id => all.some(w => w.id === id)));
    if(!this.pickedOnce && n){ this.pickedOnce = true;
      [...all].sort((a, b) => (b.perks?.mods ? Object.values(b.perks.mods).reduce((s, v) => s + v, 0) : 0) - (a.perks?.mods ? Object.values(a.perks.mods).reduce((s, v) => s + v, 0) : 0))
        .slice(0, n).forEach(w => this.picked.add(w.id)); }
    return this.picked;
  },
  pickFriend(id){
    const P = this.friends();
    if(P.has(id)) P.delete(id); else if(P.size < this.friendsMax()) P.add(id); else return MSG.tip(`Only ${this.friendsMax()} can come`, 'Tap one to swap');
    this.armed = false; this.fill();
  },
  // A new run: the Workers who came along join (in the mine, or on the bench if it's full).
  arrive(){
    const carry = S.asc?.carry; if(!carry?.length) return;
    for(const rec of carry) ROSTER.make(roomFor(minerOf('worker')) > 0 ? 'mine' : 'bench', rec);
    delete S.asc.carry; ROSTER.touch?.();
  },
  fill(){
    if(SCREEN.current !== 'asc') return;
    const A = this.data(), C = this.C();
    // The bar on top: points and ascensions, with what starts over and what's kept behind the ? button.
    const help = `<b>Starts over:</b> depth, gold, items, upgrades, equipment, Workers${this.friendsMax() ? ' (but the ones you bring along)' : ''}, Mining and combat levels, and the Base.<br>
      <b>Kept:</b> the collection book (with relics and trophies), your perks, the Workshop, Surface and the places bought there, your levels in them (smelting, smithing, cooking, crafting, herblore, woodcutting, fishing, farming, quarrying) and the stations open, fishing (log, boat, the Workers' boats on every water, lantern, tackle, rods, tickets, bosses, aquarium), the Farm and Ranch, the Dungeon's progress (best floor, charms, milestones, hall of fame) and the forest's camp and animal friends.`;
    const head = UI.top([`${A.points} pts`, `Ascended ${A.count}×`], help);
    const top = this.can()
      ? `<button class="buy wide asclaunch" data-ascend><span>${this.armed ? 'Tap again to ascend' : `Ascend for +${this.earn()} pts`}</span><small>${this.parts().filter(([, v]) => v).map(([k, v]) => `${esc(k)} ${v}`).join(', ')}</small></button>`
      : `<p class="sockinfo">Reach depth ${C.from} to ascend (now ${S.depth}).</p>`;
    const n = this.friendsMax(), P = n && this.can() ? this.friends() : null;
    const friends = P ? `<p class="lhead">Bring along ${P.size}/${n} <small>(tap to pick)</small></p>
      <div class="wscroll wgrid">${ROSTER.all().map(w => { const i = CREW.index(w);
        return `<button class="wcard${P.has(w.id) ? ' picked' : ' away'}${WORKERINFO.rarityClass(i, w.job)}" data-ascfriend="${w.id}">${WORKERINFO.icon(i, w.job)}<span>${esc(w.name)}</span></button>`; }).join('')}</div>` : '';
    // The perks: a list per branch; a perk that needs another is greyed (saying what it needs) until that's met.
    const perk = p => { const lv = this.level(p.id), max = lv >= p.max, cost = this.cost(p), open = this.open_(p), need = p.needs && C.perks.find(x => x.id === p.needs[0]);
      return UI.row({name: `${esc(p.name)}${p.unlock ? '' : ` <small class="alv">${lv}/${p.max}</small>`}`, cls: `aperk${open ? '' : ' locked'}${p.unlock ? ' unlock' : ''}`,
        sub: open ? `${esc(this.perkText(p))}${p.unlock ? '' : ' per level'}` : `Needs ${esc(need.name)} ${p.needs[1]}`,
        right: UI.buy('ascperk', `${max ? (p.unlock ? 'Yours' : 'Max') : cost + ' pts'}`, {value: `${p.id}`, off: max || !open || A.points < cost})}); };
    const tree = C.branches.map(b => UI.list(esc(b.name), C.perks.filter(p => p.branch === b.id).map(perk))).join('');
    const tw = this.twist(), next = this.twistFor(A.count + 1);
    const twist = tw || next ? UI.list('Twists', [tw && UI.row({name: `This run: ${esc(tw.name)}`, sub: esc(tw.desc)}), next && UI.row({name: `Next run: ${esc(next.name)}`, sub: esc(next.desc)})].filter(Boolean))
      : `<p class="sockinfo"><small>From ascension ${C.twistFrom}, every run has a twist.</small></p>`;
    const H = A.history || [], hours = ms => ms >= 3600000 ? `${Math.floor(ms / 3600000)}h ${Math.floor(ms / 60000) % 60}m` : `${Math.max(1, Math.floor(ms / 60000))}m`;
    const memorial = UI.list(H.length ? 'Past runs' : '', H.map(h => UI.row({name: `Run ${h.n}: depth ${fmt(h.depth)}`, right: `+${h.points} pts`,
      sub: `${hours(h.ms)}${h.dungeon ? ` · Dungeon floor ${h.dungeon}` : ''}${h.forest ? ` · ${h.forest} forest boss${h.forest > 1 ? 'es' : ''}` : ''}${h.twist ? ` · ${esc(h.twist)}` : ''}`})));
    screenBody().innerHTML = `<div class="furnace inboxwin ascwin">${head}${top}${friends}${tree}${twist}${memorial}</div>`;
  },
  buy(id){
    const p = this.C().perks.find(x => x.id === id), A = this.data(); if(!p) return;
    const cost = this.cost(p);
    if(this.level(id) >= p.max || A.points < cost || !this.open_(p)) return;
    A.points -= cost; A.perks[id] = this.level(id) + 1;
    EQUIP.memo.clear(); save(); this.fill(); render();
  },
  // Start over: the miner and Workers rise, a ray of light floods the screen (see rise), then a fresh game keeping
  // what ascension keeps, and the page loads again (everything starts clean): you drop in at the top and the
  // Ascension window opens before the game goes on (see intro).
  ascend(){
    if(!this.can()) return;
    if(!this.armed){ this.armed = true; this.fill(); return; }
    if(this.rising) return;
    this.rising = true; SCREEN.shut?.();
    this.rise(() => this.reset());
  },
  // Skills that start over (the mine's); the rest (the Workshop's and Surface's) are kept.
  resetSkills: ['mining', 'combat', 'workerCombat'],
  // The rise: everyone on screen floats up, a thin ray of light climbs from below, widens and turns the screen white.
  rise(done){
    const fx = document.createElement('div'); fx.className = 'ascfx'; fx.innerHTML = '<i class="ascray"></i>'; document.body.appendChild(fx);
    document.body.classList.add('ascending');
    buzz?.([30, 80, 30, 80, 200], 'drop');
    setTimeout(done, matchMedia('(prefers-reduced-motion: reduce)').matches ? 300 : 3600);
  },
  // After the page loads again: the white fades, the miner drops onto the ground, then the Ascension window
  // (the game waits until it's closed: see paused).
  paused: false,
  intro(){
    if(!S.ascIntro) return;
    delete S.ascIntro; this.paused = true;
    const fx = document.createElement('div'); fx.className = 'ascfx white out'; document.body.appendChild(fx);
    document.body.classList.add('ascdrop');
    setTimeout(() => fx.remove(), 1600);
    setTimeout(() => { document.body.classList.remove('ascdrop'); buzz?.(40, 'drop'); }, 1900);
    setTimeout(() => this.open(), 2300);
  },
  // (called every frame) the game goes on once the window after an ascension is closed.
  step(){ if(this.paused && performance.now() > 3000 && SCREEN.current !== 'asc' && !document.querySelector('.ascfx')) this.paused = false; },
  reset(){
    const A = this.data(), earned = this.earn();
    const carry = this.friendsMax() ? ROSTER.all().filter(w => this.friends().has(w.id)).slice(0, this.friendsMax())
      .map(w => ({name: w.name, look: w.look, perks: w.perks, traits: w.traits, done: w.done, role: w.role, medals: w.medals, scars: w.scars})) : [];   // (Old friends: who comes along, traits and what they've done, medals and scars too)
    // (The Workshop and Surface tabs, and the places bought on them, stay bought: no need to buy them again.)
    const kept = ['furnace', 'surface', 'ranch', ...(this.has('keepShop') ? ['base'] : []), ...CFG.stations.filter(st => st.cost && ['work', 'out'].includes(st.tab)).map(st => st.id)];
    const shop = Object.fromEntries(kept.filter(id => S.shop?.[id]).map(id => [id, S.shop[id]]));
    // (The Dungeon's progress stays: best floor, charms, milestones, the hall of fame, curse picks. A run in
    // progress doesn't. The forest keeps its camp and animal friends.)
    const dungeon = S.dungeon ? {...S.dungeon, runBest: 0} : undefined;
    const forestWorld = S.forestWorld ? {camp: S.forestWorld.camp || 0, friends: [...(S.forestWorld.friends || [])], tools: {...(S.forestWorld.tools || {})}, crew: {...(S.forestWorld.crew || {}), at: null, got: null}} : undefined;
    // The memorial: this run, remembered.
    const history = [{n: A.count + 1, depth: S.depth, points: earned, ms: Date.now() - (S.ascendedAt || S.started || Date.now()), at: Date.now(),
                      dungeon: S.dungeon?.runBest || 0, forest: FWORLD.bossesThisRun(), twist: this.twist()?.name || null}, ...(A.history || [])].slice(0, this.C().memorial);
    // (Raids: the horn, tier, tokens, shop and trophies stay; a raid going on doesn't.)
    const raid = S.raid ? {...S.raid, boss: null} : undefined;
    // (The quarry remembers its beaten bosses and keeps its yard; the crew and cart don't come along.)
    const quarry = S.quarry ? {ledge: S.quarry.ledge, beaten: [...(S.quarry.beaten || [])], yard: {...(S.quarry.yard || {})}} : undefined;
    // (The lake's shore keeps its buildings; the Smokery's racks are emptied.)
    const shore = S.shore ? {...S.shore, racks: []} : undefined;
    // (The Workshop's and Surface's progress: those levels, the stations open, fishing, the Farm and the Ranch.)
    const xp = Object.fromEntries(Object.entries(S.xp || {}).filter(([k]) => !this.resetSkills.includes(k)));
    const fishing = Object.fromEntries(Object.keys(S).filter(k => /^fish|^boat(Jobs|Traits)(At)?$|^tackle$|^lure$/.test(k)).map(k => [k, S[k]]));
    const tools = new Set(['fishTicket', ...CFG.crafting.filter(t => t.shape === 'rod' || t.shape === 'lure').map(t => t.id)]);
    const inv = Object.fromEntries(Object.entries(S.inv || {}).filter(([k, n]) => tools.has(k) && n > 0));
    // (the woodcutting and fishing Upgrades: the boats on every water, the forest's helpers)
    const surf = new Set([...CFG.woodUpgrades, ...CFG.fishUpgrades].map(m => m.id)), pick = o => Object.fromEntries(Object.entries(o || {}).filter(([k]) => surf.has(k)));
    const keep = {found: S.found, miners: pick(S.miners), bought: pick(S.bought), shop, dungeon, forestWorld, raid, quarry, shore, xp, inv, stOpen: {...(S.stOpen || {})}, farm: S.farm, ranch: S.ranch, ...fishing, ascIntro: 1,
                  asc: {count: A.count + 1, points: A.points + earned, perks: {...A.perks}, carry, history},
                  inbox: S.inbox, inboxNew: (S.inboxNew || 0) + 1, daily: S.daily, online: S.online, noLakeMates: S.noLakeMates, race: S.race, noVibrate: S.noVibrate, noDropVibrate: S.noDropVibrate, stationPicks: S.stationPicks, stationLv: S.stationLv, cookAuto: S.cookAuto,
                  started: S.started, ascendedAt: Date.now()};
    setState(Object.assign(freshState(), keep));
    S.gold = this.value('gold');
    if(this.has('maps')) S.inv.treasureMap = 3;   // (Treasure hunter)
    S.inbox = [{t: Date.now(), title: `Ascension ${A.count + 1}`, text: `+${earned} points to spend on perks`, icon: null, w: 9, h: 9}, ...(S.inbox || [])].slice(0, INBOX.max);
    save(); location.reload();
  },
  // The side menu button: shown once you can ascend (or have before); glows when you can, or a perk is affordable.
  render(){
    const btn = $('ascBtn'); if(!btn) return;
    const A = this.data(), show = this.can() || A.count > 0;
    btn.hidden = !show;
    if(!show) return;
    if(!btn.dataset.ready){ btn.dataset.ready = 1; btn.style.backgroundImage = `url(${SPRITES.equipButton})`; $('ascIcon').src = SPRITES.arrowUp;
      Object.assign($('ascIcon').style, {width: 'calc(9*var(--sp))', height: 'calc(13*var(--sp))', left: 'calc(8*var(--sp))', top: 'calc(6*var(--sp))'}); }
    btn.classList.toggle('ready', this.can() || this.C().perks.some(p => this.level(p.id) < p.max && A.points >= this.cost(p)));
  },
};

// ---- Crew shortcuts (in the Crew window) ----
export const CREWTOOLS = {
  // Heal every hurt mine Worker with cooked food (the most hurt first), as far as the food goes.
  healAll(){
    const hurt = [...Array(CREW.count('mine')).keys()].filter(i => HEALTH.now(i) < HEALTH.full(i)).sort((a, b) => HEALTH.now(a) / HEALTH.full(a) - HEALTH.now(b) / HEALTH.full(b));
    if(!hurt.length) return MSG.tip('Nobody is hurt');
    if(!HEALTH.hasFood()) return MSG.tip('No cooked food', 'Cook fish or meat to heal', {icon: 'cookedFish'});
    const was = BOSS.note; let healed = 0;
    BOSS.note = () => {};                                    // (one note at the end, not one per Worker)
    try{ for(const i of hurt){ if(!HEALTH.hasFood()) break; HEALTH.feed(i); healed++; } } finally { BOSS.note = was; }
    MSG.tip(`Healed ${healed} Worker${healed > 1 ? 's' : ''}`, HEALTH.hasFood() ? '' : 'Out of cooked food', {icon: 'cookedFish', good: true});
    CREWWIN.refresh();
  },
  // Every mine Worker: the best gear you have free for each slot (most stats in all, gear the miner wears left
  // alone), Workers with the most buffs first.
  bestGear(){
    const n = CREW.count('mine'); if(!n) return;
    const score = it => Object.values(EQUIP.stats(it)).reduce((s, v) => s + v, 0);
    const order = WORKERINFO.byBuffs('mine', n), used = {};
    for(const sl of CFG.equipment.slots){ const m = EQUIP.set('miner')[sl.id]; if(m) used[m] = 1; }
    for(const i of order) CREW.at('mine', i).equip = {};
    let changed = 0;
    for(const i of order){
      const w = CREW.at('mine', i);
      for(const sl of CFG.equipment.slots){
        const best = EQUIP.fits(sl.id).filter(it => (S.inv[it.id] || 0) - (used[it.id] || 0) > 0 && EQUIP.canWear('workers', it))
          .sort((a, b) => score(b) - score(a))[0];
        if(best){ w.equip[sl.id] = best.id; used[best.id] = (used[best.id] || 0) + 1; changed++; }
      }
    }
    EQUIP.memo.clear(); save(); render(); CREWWIN.refresh();
    MSG.tip(changed ? 'Best gear on' : 'No gear to hand out', changed ? `${changed} piece${changed > 1 ? 's' : ''} worn` : 'Make some at the Anvil', {good: !!changed});
  },
};
