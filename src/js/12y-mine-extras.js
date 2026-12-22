import {CFG} from './00-settings.js';
import {$, S, esc, fmt, gain, save} from './01-basics.js';
import {COINS, M, ORE_FLY, buzz, rollCoins} from './02-mine.js';
import {BOSS} from './03-boss.js';
import {drawCounters} from './04-movement.js';
import {LAYER} from './05-mine-helpers.js';
import {renderInventory, screenBody} from './06-upgrades-inventory-shop.js';
import {SCREEN} from './07-windows.js';
import {UI} from './07a-ui-kit.js';
import {awayFromMine} from './09-pond-tools-equipment.js';
import {itemOf, make} from './10-items-pictures.js';
import {FINDS} from './12e-finds-places.js';
import {INBOX} from './12i-inbox.js';
import {DGROOM} from './12l-dungeon-room.js';
import {ONLINE} from './12u-online.js';
import {ACCOUNT} from './12v-account.js';
import {FRIENDS} from './12w-friends.js';
import {OFFLINE} from './13-skills-offline.js';
import {MSG} from './13a-messages.js';
// ===== THE MINE'S EXTRAS: MYSTERY DOORS, MILESTONES, FRIENDS' FLAGS =====
// All three watch the depth from the game loop (MINEX.step) rather than changing how digging works.

// Coins worth n block-coins (a block's roll), and the coins that fly: the gold goes in straight away, the flying
// coins only show it landing (each worth its share, so the counter still adds up).
export function coinsOut(n, el){
  const got = rollCoins(Math.max(1, Math.round(n))), gold = got.reduce((a, c) => a + c.value, 0);
  S.gold += gold;
  if(el && !awayFromMine()){ const show = got.slice(0, 24), share = gold / show.length; COINS.drop(el, show.map(c => ({...c, value: share}))); }
  return gold;
}
const between = ([a, b]) => a + Math.floor(Math.random() * (b - a + 1));
const blockNow = () => M.rows.get(S.depth)?.[S.col || 0] || M.rows.get(S.depth)?.[0] || null;   // (the block under the miner: where loot bursts from)
const quietMine = () => OFFLINE.quiet || BOSS.active() || LAYER.busy;

// ---- Mystery doors ----
// The door (the mine door's frame and bars, as at a layer's end) stands on the line being dug when it appears,
// by the left or right wall, a "?" bobbing over it. It stays where it is as you dig on, so it scrolls up and away:
// tap it in time. Opening it raises the bars and shows its room: two choices (or walk away).
export const MYSTERY = {
  door: null,                 // {el, row, col, open (0-1), opening}
  room: null, result: null,
  C: () => CFG.mystery,
  maybe(){
    const C = this.C();
    if(this.door || S.depth < C.minDepth || S.depth - (S.doorLast || -1e9) < C.gap || Math.random() >= C.chance) return;
    S.doorLast = S.depth;
    this.spawn(S.depth, Math.random() < 0.5 ? 0 : CFG.cols - 1);
  },
  spawn(row, col){
    this.remove(); const D = CFG.realms.door;
    const el = make('div', 'door mdoor', {innerHTML: `<img alt="" class="dblack" src="${D.black}"><div class="dbars"><img alt="" src="${D.bars}"></div><img alt="" class="dframe" src="${D.frame}"><canvas class="mdq"></canvas>`}, M.world);
    this.door = {el, row, col, open: 0, px: 0};
    this.place();
    buzz([20, 40, 20], 'drop');
  },
  place(){
    const d = this.door; if(!d) return;
    const px = M.px, cell = M.cell, at = (x, y, w, h) => ({left: x * px + 'px', top: y * px + 'px', width: w * px + 'px', height: h * px + 'px'});
    if(d.px !== px){
      d.px = px;
      Object.assign(d.el.style, {left: 6 + d.col * cell + 2 * px + 'px', top: (d.row + 1) * cell - 38 * px + 'px', width: 28 * px + 'px', height: 38 * px + 'px'});
      Object.assign(d.el.querySelector('.dframe').style, at(0, 0, 28, 38));
      Object.assign(d.el.querySelector('.dblack').style, at(5, 5, 18, 33));
      Object.assign(d.el.querySelector('.dbars').style, at(5, 4, 18, 34));
      const q = d.el.querySelector('.mdq'), pic = DGROOM.popPic('?', '#ffd84a');
      if(pic){ q.width = pic.width; q.height = pic.height; q.getContext('2d').drawImage(pic, 0, 0); Object.assign(q.style, at(14 - pic.width / 2, -pic.height - 2, pic.width, pic.height)); }
      else d.px = 0;                                         // (the font isn't ready yet: try again next frame)
    }
    Object.assign(d.el.querySelector('.dbars img').style, at(0, -Math.round(34 * d.open), 18, 34));
  },
  remove(){ this.door?.el.remove(); this.door = null; },
  step(dt){
    const d = this.door; if(!d) return;
    if(d.row < S.depth - 9 || (S.layerTop || 0) > d.row){ this.remove(); return; }   // (scrolled away, or a new layer)
    if(d.opening){ d.open = Math.min(1, d.open + dt / 0.6); if(d.open >= 1 && !this.room){ this.show(); } }
    this.place();
  },
  // A tap on the play area: on the door? (from the mine's tap handler)
  tapAt(x, y){
    const d = this.door; if(!d || d.opening) return false;
    const r = d.el.getBoundingClientRect(), pad = 8;
    if(x < r.left - pad || x > r.right + pad || y < r.top - 20 || y > r.bottom + pad) return false;
    d.opening = true; buzz([10, 30, 10, 30, 60], 'tap');
    return true;
  },
  pick(){ const R = this.C().rooms; let w = Math.random() * R.reduce((a, r) => a + r.weight, 0); return R.find(r => (w -= r.weight) < 0) || R[0]; },
  show(){
    this.room = this.pick(); this.result = null; this.remove();   // (it's been gone through)
    SCREEN.panel('Mystery door', ''); SCREEN.current = 'mystery'; $('screen').classList.add('compact'); this.fill();
  },
  fill(){
    if(SCREEN.current !== 'mystery' || !this.room) return;
    const R = this.room;
    const body = this.result
      ? UI.list(R.name, [`<div class="brow noico"><span class="rtext"><b>${esc(this.result.title)}</b><small>${this.result.text}</small></span></div>`]) + `<div class="btns">${UI.buy('mdclose', 'Back to digging', {wide: true})}</div>`
      : UI.list(R.name, [`<div class="brow noico"><span class="rtext"><small>${esc(R.text)}</small></span></div>`,
          ...R.choices.map(c => `<div class="brow noico">${UI.buy('mdpick', c.label, {value: c.id, wide: true, note: c.note})}</div>`),
          `<div class="brow noico">${UI.buy('mdpick', 'Walk away', {value: 'away', wide: true})}</div>`]);
    screenBody().innerHTML = `<div class="furnace mdwin">${body}</div>`;
  },
  // A choice made: what happens.
  choose(id){
    const R = this.room; if(!R || this.result) return;
    const C = this.C(), coinsN = C.coins + C.perDepth * S.depth, el = blockNow(), got = [], fly = new Map();
    const give = (itemId, n) => { if(n > 0){ gain(itemId, n); got.push(`${n}× ${itemOf(itemId)?.name || itemId}`); fly.set(itemOf(itemId), (fly.get(itemOf(itemId)) || 0) + n); } };
    const boost = (effect, seconds) => { const B = S.boosts ||= {}; B[effect] = Math.max(Date.now(), B[effect] || 0) + seconds * 1000; };
    let title = '', text = '';
    if(id === 'away'){ title = 'You walk away'; text = 'The door creaks shut behind you.'; }
    else if(R.id === 'vault' && id === 'take'){ const g = coinsOut(coinsN, el); give('chest', C.vault.chests); title = 'Pockets full'; text = `+${fmt(g)} gold, ${got.join(', ')}`; }
    else if(R.id === 'vault' && id === 'dig'){
      if(Math.random() < C.vault.digWin){ const g = coinsOut(coinsN * C.vault.digCoins, el); give('chest', C.vault.digChests); for(let k = 0; k < C.vault.digGems; k++) give(FINDS.gem().id, 1);
        title = 'A FORTUNE!'; text = `+${fmt(g)} gold, ${got.join(', ')}`; buzz([30, 30, 30, 30, 120], 'drop'); }
      else { const lost = Math.floor(S.gold * C.vault.caveIn); S.gold -= lost; title = 'CAVE-IN!'; text = `Rocks come down and you run for it, dropping ${fmt(lost)} gold.`; buzz([200, 60, 200], 'drop'); }
    }
    else if(R.id === 'shrine' && id === 'bless'){ const lost = Math.floor(S.gold * C.shrine.cost); S.gold -= lost; boost('tap', C.shrine.seconds); boost('coins', C.shrine.seconds);
      title = 'The idol glows'; text = `Power taps and Gold rush for ${C.shrine.seconds / 60} minutes. It took ${fmt(lost)} gold.`; }
    else if(R.id === 'shrine' && id === 'offer'){ const lost = Math.floor(S.gold * C.shrine.offer); S.gold -= lost; boost('luck', C.shrine.offerSeconds);
      title = 'The idol smiles'; text = `Lucky strike for ${C.shrine.offerSeconds / 60} minutes, for ${fmt(lost)} gold.`; }
    else if(R.id === 'camp' && id === 'help'){ give('workerTicket', 1); title = 'Thank you!'; text = `The miner hands you ${got.join(', ')} and hurries up the shaft.`; }
    else if(R.id === 'camp' && id === 'loot'){ give('bomb', between(C.camp.bombs)); give('geode', between(C.camp.geodes)); title = 'Supplies'; text = `You found ${got.join(', ')}.`; }
    this.result = {title, text: esc(text)};
    if(fly.size && el && !awayFromMine()) ORE_FLY.drop(el, fly);   // (the items burst out of the ground and fly to you)
    this.remove(); renderInventory(); drawCounters(); save(); this.fill();
  },
  close(){ this.room = null; this.result = null; SCREEN.shut(); },
};

// ---- Milestones ----
// Every 500 m, once a run: a banner sweeps across (the depth, big, and the layer's name), and its rewards wait in
// the Inbox (S.msPending) until you claim them there.
export const MILESTONE = {
  C: () => CFG.milestone,
  check(){
    const every = this.C().every, m = Math.floor(S.depth / every) * every;
    if(S.milestone == null){ S.milestone = m; return; }      // (a save from before milestones: no catching up all at once)
    if(m < every || m <= S.milestone) return;
    S.milestone = m;
    this.celebrate(m);
  },
  celebrate(m){
    (S.msPending ||= []).includes(m) || S.msPending.push(m);   // (its rewards: in the Inbox, to claim)
    const layer = LAYER.name(S.layer || 1);
    if(!OFFLINE.quiet && !awayFromMine()){
      const R = this.rewards(m);
      MSG.band(`Milestone in ${layer}`, `${fmt(m)} m`, [{html: `<span class="mloot">${fmt(R.gold)} gold ${R.items.map(([id, k]) => MSG.pic(itemOf(id), true) + k).join(' ')}</span>`}, {text: 'Waiting in your Inbox'}]);
    }
    INBOX.render(); save();
  },
  // What milestone m gives: gold, chests (more every few milestones), geodes and bombs.
  rewards(m){ const C = this.C(), n = m / C.every; return {gold: Math.round(C.coins + C.perDepth * m), items: [['chest', C.chests[0] + Math.floor(n / C.chests[1])], ['geode', C.geodes], ['bomb', C.bombs]].filter(([, k]) => k > 0)}; },
  rewardText(m){ const R = this.rewards(m); return [`+${fmt(R.gold)} gold`, ...R.items.map(([id, k]) => `${k}× ${itemOf(id).name}`)].join(', '); },
  // Claimed in the Inbox: the gold and items, a note, and a line in Recent Loot.
  claim(m){
    const P = S.msPending || [], i = P.indexOf(m); if(i < 0) return;
    P.splice(i, 1);
    const R = this.rewards(m); S.gold += R.gold; for(const [id, k] of R.items) gain(id, k);
    INBOX.add(`${fmt(m)} m milestone`, this.rewardText(m)); BOSS.note(`${fmt(m)} m milestone`, this.rewardText(m));
    buzz?.(30, 'drop'); drawCounters(); renderInventory(); save(); INBOX.fill(); INBOX.render();
  },
};

// ---- Friends' flags ----
// Your friends' deepest depths (their profiles) as flags in the shaft, each with their name; passing one says so
// (once a run). Your own deepest depth goes to your profile now and then, for their flags of you.
const FLAGS = {
  els: new Map(),            // friend id -> their flag on the page
  C: () => CFG.flags,
  list(){ return ONLINE.data().flags || []; },
  async refresh(){
    const D = ONLINE.data(); if(!ACCOUNT.signedIn() || !D.name || !(D.friends || []).length){ D.flags = []; return; }
    const got = await ONLINE.call(`${ONLINE.docs()}:batchGet`, {documents: D.friends.map(f => ONLINE.doc('profiles/' + f))});
    D.flags = got.filter(r => r.found).map(r => ({uid: r.found.name.split('/').pop(), ...ONLINE.decode(r.found.fields)})).filter(f => f.depth > 0).map(f => ({uid: f.uid, name: f.name, depth: f.depth}));
    save();
  },
  // Your deepest depth to your profile (when it's grown enough since last time).
  async push(){
    const D = ONLINE.data(), best = ONLINE.best().depth;
    if(!ACCOUNT.signedIn() || !D.name || !D.code || best < (D.depthSent || 0) + this.C().step) return;
    await FRIENDS.ensureProfile(true); D.depthSent = best; save();
  },
  pic(name){
    const tag = DGROOM.popPic(String(name).toUpperCase(), '#ffd84a'); if(!tag) return null;
    const W = Math.max(14, tag.width + 2), c = document.createElement('canvas'); c.width = W; c.height = 30;
    const g = c.getContext('2d'); g.drawImage(tag, Math.round(W / 2 - tag.width / 2), 0);
    const x = Math.round(W / 2) - 4;
    g.fillStyle = '#3a2a1a'; g.fillRect(x, 14, 1, 16); g.fillStyle = '#8a6a4a'; g.fillRect(x + 1, 14, 1, 16);   // (the pole)
    for(let k = 0; k < 6; k++){ g.fillStyle = k === 0 || k === 5 ? '#a01818' : '#e83a3a'; g.fillRect(x + 2, 14 + k, Math.max(1, 7 - Math.abs(k - 2.5) * 2), 1); }   // (the pennant)
    return c;
  },
  step(){
    const px = M.px, cell = M.cell, want = new Set();
    for(const f of this.list()){
      if(f.depth < S.depth - 9 || f.depth > S.depth + 14 || f.depth < (S.layerTop || 0)) continue;
      want.add(f.uid);
      let el = this.els.get(f.uid);
      if(!el){ const pic = this.pic(f.name); if(!pic) continue; el = pic; el.className = 'fflag'; M.world.append(el); this.els.set(f.uid, el); }
      if(el.dataset.at !== `${f.depth}|${px}`){ el.dataset.at = `${f.depth}|${px}`;
        Object.assign(el.style, {left: 6 + CFG.cols * cell - (el.width - 4) * px + 'px', top: (f.depth + 1) * cell - el.height * px + 'px', width: el.width * px + 'px', height: el.height * px + 'px'}); }
    }
    for(const [id, el] of this.els) if(!want.has(id)){ el.remove(); this.els.delete(id); }
  },
  passed(from, to){
    const P = S.flagsPassed ||= {};
    for(const f of this.list()) if(from <= f.depth && to > f.depth && !P[f.uid]){ P[f.uid] = 1; BOSS.note(`Passed ${f.name}!`, `${f.name}'s deepest: ${fmt(f.depth)} m`); }
  },
};

// ---- From the game loop ----
export const MINEX = {
  last: null,
  step(dt){
    if(this.last === null) this.last = S.depth;
    if(S.depth !== this.last){
      const from = this.last; this.last = S.depth;
      if(S.depth > from){ if(!quietMine()) MYSTERY.maybe(); FLAGS.passed(from, S.depth); }
    }
    if(!BOSS.active() && !LAYER.busy) MILESTONE.check();
    MYSTERY.step(dt);
    FLAGS.step();
  },
};

// Friends' depths now and then (and yours to your profile).
const flagTick = () => { if(!navigator.onLine) return; FLAGS.push().catch(() => {}); FLAGS.refresh().catch(() => {}); };
setTimeout(flagTick, 8000);
setInterval(flagTick, CFG.flags.refresh * 1000);
