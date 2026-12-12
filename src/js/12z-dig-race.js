import {CFG, SPRITES} from './00-settings.js';
import {$, S, esc, fmt, gain, save} from './01-basics.js';
import {buzz} from './02-mine.js';
import {drawCounters} from './04-movement.js';
import {renderInventory, screenBody} from './06-upgrades-inventory-shop.js';
import {SCREEN} from './07-windows.js';
import {UI} from './07a-ui-kit.js';
import {pixelIcon} from './10-items-pictures.js';
import {INBOX} from './12i-inbox.js';
import {DGROOM} from './12l-dungeon-room.js';
import {ONLINE} from './12u-online.js';
import {ACCOUNT} from './12v-account.js';
import {coinsOut} from './12y-mine-extras.js';
// ===== THE WEEKLY DIG RACE (the side menu's Dig race button) =====
// A shaft that's the same for every player all week: its blocks come from the week's number (a new shaft every
// Monday, UTC), not from chance. Dig as deep as you can before the time runs out. Every tap does 1 damage, whatever
// your upgrades, so it's fair: what counts is speed and luck with the special blocks (gold: more time; dynamite:
// the whole line goes; stone: tough). Like the mine, a line has to be cleared to go down.
// Your best run of the week goes on the race's leaderboard (Firestore: races/w<week>/runs/<your id>
// {name, depth, updated}; rules in firebase/firestore.rules), friends in gold. The first run each day gives a
// treasure chest and coins. Playing works offline too; the leaderboard needs you signed in with a name.
export const RACE = {
  C: () => CFG.race,
  run: null, rows: null, rank: null, busy: false, error: '', pics: {},
  week(){ return Math.floor((Date.now() / 86400000 + 3) / 7); },   // (weeks start on Monday, UTC)
  endsIn(){ const end = (this.week() + 1) * 7 - 3, h = Math.max(0, (end * 86400000 - Date.now()) / 3600000); return h >= 24 ? `${Math.floor(h / 24)}d ${Math.floor(h % 24)}h` : `${Math.floor(h)}h ${Math.floor(h * 60 % 60)}m`; },
  data(){ const R = S.race ||= {}; if(R.week !== this.week()){ R.week = this.week(); R.best = 0; R.sent = 0; } return R; },
  today(){ return Math.floor(Date.now() / 86400000); },
  // The same "random" number for the same week, line, column and question, on every phone.
  rnd(row, col, k){
    let h = Math.imul(this.week() ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(row + 1, 0xc2b2ae35) ^ Math.imul(col * 7 + k + 3, 0x27d4eb2f);
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  },
  block(row, col){
    const C = this.C(), r = this.rnd(row, col, 1), more = Math.floor(row / C.hpEvery);
    if(row >= 3){
      if(r < C.dynamite) return {kind: 'dynamite', hp: 1, max: 1};
      if(r < C.dynamite + C.gold) return {kind: 'gold', hp: 2 + more, max: 2 + more};
      if(r < C.dynamite + C.gold + C.stone) return {kind: 'stone', hp: C.stoneHp + more, max: C.stoneHp + more};
    }
    const hp = C.hp[0] + Math.floor(this.rnd(row, col, 2) * (C.hp[1] - C.hp[0] + 1)) + more;
    return {kind: 'dirt', hp, max: hp, look: Math.floor(this.rnd(row, col, 3) * 8)};
  },
  line(row){ return Array.from({length: CFG.cols}, (_, c) => this.block(row, c)); },

  // ---- The window ----
  open(){
    SCREEN.panel('Dig race', ''); SCREEN.current = 'race';   // (not compact: the shaft wants the room)
    this.run = null; this.rows = null; this.error = ''; this.fill(); this.board();
  },
  fill(){
    if(SCREEN.current !== 'race') return;
    const R = this.data(), C = this.C(), D = ONLINE.data(), off = this.busy;
    if(this.run) return;                                     // (while racing, the canvas is all there is)
    const daily = R.day !== this.today();
    const intro = UI.list(`Week ${this.week() % 100}: ends in ${this.endsIn()}`, [
      `<div class="brow noico"><span class="rtext"><small>The same shaft for everyone this week. Dig as deep as you can in ${C.seconds / 60} minutes: every tap does 1 damage, whatever your upgrades. Gold blocks add time, dynamite clears the line, stone is tough.</small></span></div>`,
      UI.row({name: 'Your best this week', right: `<b>${fmt(R.best || 0)} m</b>`}),
      `<div class="brow noico">${UI.buy('racego', 'Start digging!', {wide: true, note: daily ? "Today's first run: a treasure chest and coins" : undefined})}</div>`]);
    const last = this.last ? `<div class="note racelast">${esc(this.last)}</div>` : '';
    const need = !ACCOUNT.signedIn() ? 'Sign in to be on the leaderboard.' : !D.name ? 'Pick a name in Settings → Online to be on the leaderboard.' : '';
    const list = need ? `<div class="stub">${need}</div>` : !this.rows ? `<div class="stub">${off ? 'Loading…' : ''}</div>`
      : !this.rows.length ? '<div class="stub">No runs yet this week. Be the first!</div>'
      : UI.list('This week', [...this.rows.map((r, i) => UI.row({name: `#${i + 1} ${esc(r.name || '?')}`, right: `<b>${fmt(r.depth)} m</b>`,
          cls: r.uid === D.uid ? 'lbme' : (D.friends || []).includes(r.uid) ? 'racefriend' : ''})), this.rank ? UI.row({name: `#${fmt(this.rank)} You`, right: `<b>${fmt(R.best)} m</b>`, cls: 'lbme'}) : '']);
    screenBody().innerHTML = `<div class="furnace racewin">${last}${intro}${this.error ? `<div class="note lberr">${esc(this.error)}</div>` : ''}${list}</div>`;
  },
  // The leaderboard: this week's top runs, and your place if you're not in it.
  async board(){
    const D = ONLINE.data(); if(!ACCOUNT.signedIn() || !D.name || this.busy) return;
    this.busy = true; this.fill();
    try{
      await this.send();
      const parent = `${ONLINE.docs()}/races/w${this.week()}`, from = [{collectionId: 'runs'}];
      const res = await ONLINE.call(`${parent}:runQuery`, {structuredQuery: {from, orderBy: [{field: {fieldPath: 'depth'}, direction: 'DESCENDING'}], limit: this.C().top}}, {auth: false});
      this.rows = res.filter(x => x.document).map(x => ({uid: x.document.name.split('/').pop(), ...ONLINE.decode(x.document.fields)}));
      this.rank = null;
      const best = this.data().best || 0;
      if(best && !this.rows.some(r => r.uid === D.uid)){
        const n = await ONLINE.call(`${parent}:runAggregationQuery`, {structuredAggregationQuery: {structuredQuery: {from, where: {fieldFilter: {field: {fieldPath: 'depth'}, op: 'GREATER_THAN', value: {integerValue: String(best)}}}},
          aggregations: [{alias: 'n', count: {}}]}}, {auth: false});
        this.rank = +(n[0]?.result?.aggregateFields?.n?.integerValue || 0) + 1;
      }
      this.error = '';
    } catch(e){ this.error = ONLINE.say(e); }
    this.busy = false; this.fill();
  },
  // Your best of the week to the leaderboard (if it's better than what's there).
  async send(){
    const R = this.data(), D = ONLINE.data();
    if(!ACCOUNT.signedIn() || !D.name || !(R.best > (R.sent || 0))) return;
    await ONLINE.write(`races/w${this.week()}/runs/${D.uid}`, ONLINE.encode({name: D.name, depth: R.best}));
    R.sent = R.best; save();
  },

  // ---- Racing ----
  start(){
    const C = this.C();
    this.run = {row: 0, line: this.line(0), t: C.seconds, col: Math.floor(CFG.cols / 2), shake: 0, pops: [], last: performance.now(), taps: 0, hitAt: 0};
    screenBody().innerHTML = `<div class="racerun"><div class="racehud"><span id="raceTime"></span><span id="raceDepth"></span></div><canvas id="raceCanvas" width="204" height="260"></canvas></div>`;
    const cv = $('raceCanvas');
    cv.addEventListener('pointerdown', e => { e.preventDefault(); const b = cv.getBoundingClientRect(); this.tap((e.clientX - b.left) / b.width * cv.width); });
    requestAnimationFrame(t => this.frame(t));
  },
  tap(x){
    const run = this.run; if(!run || run.t <= 0) return;
    let c = Math.max(0, Math.min(CFG.cols - 1, Math.floor((x - 6) / 32)));
    if(!(run.line[c].hp > 0)){ let best = -1; for(let k = 0; k < CFG.cols; k++) if(run.line[k].hp > 0 && (best < 0 || Math.abs(k - c) < Math.abs(best - c))) best = k; if(best < 0) return; c = best; }
    const b = run.line[c]; run.col = c; run.taps++; run.hitAt = performance.now();
    b.hp--; buzz(6, 'tap');
    if(b.hp <= 0){
      if(b.kind === 'gold'){ run.t += this.C().goldSeconds; run.pops.push({text: `+${this.C().goldSeconds}S`, color: '#ffd84a', x: 6 + c * 32 + 16, t: 0}); buzz([20, 20, 20], 'drop'); }
      if(b.kind === 'dynamite'){ for(const o of run.line) o.hp = 0; run.shake = 0.3; run.pops.push({text: 'BOOM', color: '#ff6a3a', x: 102, t: 0}); buzz(80, 'drop'); }
    }
    if(run.line.every(o => o.hp <= 0)){ run.row++; run.line = this.line(run.row); }
  },
  frame(now){
    const run = this.run; if(!run || SCREEN.current !== 'race'){ if(run) this.finish(); return; }
    const dt = Math.min(0.1, (now - run.last) / 1000); run.last = now;
    run.t = Math.max(0, run.t - dt); run.shake = Math.max(0, run.shake - dt);
    for(const p of run.pops) p.t += dt; run.pops = run.pops.filter(p => p.t < 0.9);
    this.draw(now);
    if(run.t <= 0) return this.finish();
    requestAnimationFrame(t => this.frame(t));
  },
  img(src){ const p = this.pics[src] ||= Object.assign(new Image(), {src}); return p.complete && p.naturalWidth ? p : null; },
  draw(now){
    const run = this.run, cv = $('raceCanvas'); if(!cv) return;
    const g = cv.getContext('2d'), W = cv.width, H = cv.height, top = 96, jit = run.shake > 0 ? Math.round((Math.random() - 0.5) * 4) : 0;
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#1a120c'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#2a1e14'; g.fillRect(0, 0, 6, H); g.fillRect(W - 6, 0, 6, H);
    // (the line being dug and the ones under it)
    for(let k = 0; k < 6; k++){
      const row = run.row + k, line = k === 0 ? run.line : this.line(row), y = top + k * 32 + jit;
      for(let c = 0; c < CFG.cols; c++){
        const b = line[c]; if(!(b.hp > 0)) continue;
        const x = 6 + c * 32 + jit, set = k === 0 ? SPRITES.blocksTop : k <= 2 ? SPRITES.blocksUnder : SPRITES.blocksDeep, pic = this.img(set[(b.look || c) % set.length]);
        if(pic) g.drawImage(pic, x, y, 32, 32); else { g.fillStyle = '#6a4a2a'; g.fillRect(x, y, 32, 32); }
        if(b.kind === 'stone'){ g.fillStyle = 'rgba(70,70,80,.6)'; g.fillRect(x, y, 32, 32); }
        if(b.kind === 'gold'){ g.fillStyle = 'rgba(255,200,40,.45)'; g.fillRect(x, y, 32, 32); const coin = this.img(SPRITES.coin); if(coin) g.drawImage(coin, x + 12, y + 12); }
        if(b.kind === 'dynamite'){ g.fillStyle = 'rgba(220,40,30,.45)'; g.fillRect(x, y, 32, 32); const bomb = this.img(SPRITES.bombFrames[0]); if(bomb) g.drawImage(bomb, x + 10, y + 10); }
        if(k === 0 && b.hp < b.max){ const u = 1 - b.hp / b.max; g.fillStyle = 'rgba(0,0,0,.55)'; for(let n = 0; n < Math.round(u * 10); n++){ const a = this.rnd(row, c, 10 + n); g.fillRect(x + 4 + Math.floor(a * 24), y + 4 + Math.floor(this.rnd(row, c, 30 + n) * 24), 2, 1 + Math.floor(a * 4)); } }
      }
    }
    // (the miner over the column last hit, a little hop as it hits)
    const me = this.img(SPRITES.workerStand), hop = now - run.hitAt < 90 ? 2 : 0;
    if(me) g.drawImage(me, 6 + run.col * 32 + 16 - me.width / 2, top - me.height - hop + jit);
    for(const p of run.pops){ const pic = DGROOM.popPic(p.text, p.color); if(pic){ g.globalAlpha = 1 - p.t / 0.9; g.drawImage(pic, Math.round(p.x - pic.width / 2), Math.round(top - 40 - p.t * 30)); g.globalAlpha = 1; } }
    const sec = Math.ceil(run.t), tm = $('raceTime'), dp = $('raceDepth');
    if(tm) tm.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    if(dp) dp.textContent = `${run.row} m`;
    tm?.classList.toggle('low', run.t < 10);
  },
  finish(){
    const run = this.run; if(!run) return;
    this.run = null;
    const R = this.data(), depth = run.row, better = depth > (R.best || 0);
    if(better) R.best = depth;
    let reward = '';
    if(R.day !== this.today() && depth > 0){
      R.day = this.today();
      const gold = coinsOut(depth * this.C().coinsPerLine, null);
      gain('chest', 1); renderInventory(); drawCounters();
      reward = ` Today's reward: +${fmt(gold)} gold and a treasure chest.`;
      INBOX.add('Dig race', `${depth} m.${reward}`);
    }
    this.last = `${depth} m!${better ? ' A new best this week.' : ''}${reward}`;
    save(); buzz([60, 40, 60], 'drop');
    if(SCREEN.current === 'race'){ this.fill(); this.board(); } else this.send().catch(() => {});
  },
};

$('raceBtn').addEventListener('click', () => RACE.open());
// The side menu button's picture: a stopwatch (drawn here, in the meantime).
$('raceIcon').src = pixelIcon(['....OOO....', '.....O.....', '...OOOOO...', '..OWWWWWO..', '.OWWWKWWWO.', '.OWWWKWWWO.', '.OWWWKKKWO.', '.OWWWWWWWO.', '..OWWWWWO..', '...OOOOO...'],
  {O: '#000', W: '#f4eee0', K: '#d42335'}, true);
Object.assign($('raceIcon').style, {width: 'calc(11*var(--sp))', height: 'calc(10*var(--sp))', left: 'calc(7.5*var(--sp))', top: 'calc(7*var(--sp))'});
$('raceBtn').style.backgroundImage = `url(${SPRITES.equipButton})`;
