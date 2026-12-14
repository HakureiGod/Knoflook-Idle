import {CFG, SPRITES} from './00-settings.js';
import {DEVMODE} from './00c-dev-mode.js';
import {$, S, esc, fmt, save} from './01-basics.js';
import {ERRLOG} from './01c-areas.js';
import {screenBody} from './06-upgrades-inventory-shop.js';
import {SCREEN} from './07-windows.js';
import {UI} from './07a-ui-kit.js';
import {pixelIcon} from './10-items-pictures.js';
import {ACCOUNT} from './12v-account.js';
import {FRIENDS} from './12w-friends.js';
import {SKILLS} from './13-skills-offline.js';
// ===== ONLINE: YOUR NAME, THE LEADERBOARDS AND THE ONLINE WINDOW (Settings → Online) =====
// Talks to Firebase over plain web requests (no Firebase code to load, so the game stays one file and still works
// offline: online parts just say they can't connect).
//   - The account: Firebase Authentication, Google or guest ("Anonymous"), made in the sign-in window (see ACCOUNT
//     in 12v-account.js); its key (S.online.refresh) is part of the save.
//   - The scores: one record per player in the Firestore database, scores/<account id>: name, depth, level, asc,
//     fish and when it was last updated. Anyone can read them; only you can write yours (firebase/firestore.rules).
//   - What's sent is your best ever (kept in S.online.best, which ascending keeps): deepest depth, highest total
//     level, times ascended, heaviest fish. Sent when you join, when you open the window, every few minutes while
//     a best has gone up, and when you leave the game.
// No scores are sent until you join; Leave deletes your record (the account stays: it holds your save online).
// Your player name (S.online.name) is shared by the leaderboards, friends (FRIENDS) and the lake (LAKE); being on the
// leaderboards is S.online.board. The window has two tabs: Leaderboard and Friends.
export const ONLINE = {
  C: () => CFG.online,
  data(){ const D = S.online ||= {}; if(D.name && D.board === undefined) D.board = !!D.sentKey; return D; },   // {uid, refresh, name, board, code, best, sentKey, sentAt, friends}
  joined(){ const D = this.data(); return !!(D.uid && D.name && D.board); },
  board: 'depth', tab: 'board', rows: null, rank: null, busy: false, error: '', token: null, tokenUntil: 0,

  // ---- Talking to Firebase ----
  async call(url, body, {method = 'POST', auth = true, form = false} = {}){
    const headers = {};
    if(body !== undefined) headers['Content-Type'] = form ? 'application/x-www-form-urlencoded' : 'application/json';
    if(auth) headers.Authorization = 'Bearer ' + await this.idToken();
    const data = body === undefined ? undefined : form ? new URLSearchParams(body).toString() : JSON.stringify(body);
    // (keepalive: still sent if the game is being closed; browsers only allow that for small requests)
    const r = await fetch(url, {method, headers, keepalive: !data || data.length < 60000, body: data});
    const out = await r.json().catch(() => ({}));
    if(!r.ok){ const e = new Error((Array.isArray(out) ? out[0] : out)?.error?.message || 'HTTP ' + r.status); e.status = r.status; throw e; }
    return out;
  },
  // A fresh sign-in key (good for an hour): from the account's lasting key, or a new account if there is none yet.
  idToken(){
    if(this.token && Date.now() < this.tokenUntil) return Promise.resolve(this.token);
    return this.signing ||= this.signIn().finally(() => { this.signing = null; });
  },
  async signIn(){
    const D = this.data(), key = this.C().firebase.apiKey;
    const keep = (token, seconds) => { this.token = token; this.tokenUntil = Date.now() + (+seconds - 120) * 1000; save(); return token; };
    if(D.refresh) try{
      const r = await this.call(`https://securetoken.googleapis.com/v1/token?key=${key}`, {grant_type: 'refresh_token', refresh_token: D.refresh}, {auth: false, form: true});
      D.uid = r.user_id; D.refresh = r.refresh_token; return keep(r.id_token, r.expires_in);
    } catch(e){
      if(!/TOKEN|USER_NOT_FOUND|USER_DISABLED|INVALID/.test(e.message)) throw e;   // (offline and such: try again later)
      D.refresh = D.uid = D.google = D.cloudAt = D.code = D.profileName = D.friends = null; D.sentKey = null;   // (the account is gone: make a new (guest) one)
    }
    const r = await this.call(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${key}`, {returnSecureToken: true}, {auth: false});
    D.uid = r.localId; D.refresh = r.refreshToken; return keep(r.idToken, r.expiresIn);
  },
  docs(){ return `https://firestore.googleapis.com/v1/projects/${this.C().firebase.projectId}/databases/(default)/documents`; },
  doc(path){ return `projects/${this.C().firebase.projectId}/databases/(default)/documents/${path}`; },   // (a document's full name)
  // One document (null if there isn't one).
  async get(path){
    try{ return this.decode((await this.call(`${this.docs()}/${path}`, undefined, {method: 'GET'})).fields); }
    catch(e){ if(e.status === 404) return null; throw e; }
  },
  // Write a whole document, its "updated" set to the server's clock (the rules check it).
  write(path, fields){ return this.call(`${this.docs()}:commit`, {writes: [{update: {name: this.doc(path), fields}, updateTransforms: [{fieldPath: 'updated', setToServerValue: 'REQUEST_TIME'}]}]}); },
  // Firestore wants every value labelled with its kind.
  encode(o){ return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? {stringValue: v} : Number.isInteger(v) ? {integerValue: String(v)} : {doubleValue: v}])); },
  decode(f = {}){ return Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.stringValue ?? (v.integerValue != null ? +v.integerValue : v.doubleValue ?? v.bytesValue ?? v.timestampValue ?? null)])); },
  // What went wrong, in words.
  say(e){
    if(e instanceof TypeError || !navigator.onLine) return "Can't reach the leaderboard. Are you online?";
    if(/PERMISSION_DENIED|Missing or insufficient/.test(e.message)) return 'The leaderboard refused that. Try again in a minute.';
    if(/NOT_FOUND|database .* does not exist/i.test(e.message)) return "The leaderboard isn't set up yet.";
    if(/ADMIN_ONLY_OPERATION|OPERATION_NOT_ALLOWED/.test(e.message)) return "Accounts aren't switched on in Firebase yet.";
    return 'Something went wrong: ' + e.message;
  },

  // ---- Your bests (only ever go up) ----
  best(){
    const B = this.data().best ||= {depth: 0, level: 0, asc: 0, fish: 0};
    B.depth = Math.max(B.depth, S.depth || 0, ...(S.asc?.history || []).map(h => h.depth || 0));
    B.level = Math.max(B.level, Object.keys(CFG.skills).reduce((n, id) => n + SKILLS.level(id), 0));
    B.asc = Math.max(B.asc, S.asc?.count || 0);
    B.fish = Math.max(B.fish, ...Object.values(S.fishLog || {}).map(e => Math.round((+e.kg || 0) * 10) / 10));
    return B;
  },

  // ---- Sending your scores ----
  // auto: the timer (waits "every" seconds); otherwise "minGap". Only when something changed since the last send.
  async send(auto = false){
    if(!this.data().name || !this.data().board || this.sending || DEVMODE.on) return;
    const D = this.data(), B = this.best(), key = JSON.stringify([D.name, B]);
    if(key === D.sentKey || Date.now() - (D.sentAt || 0) < (auto ? this.C().every : this.C().minGap) * 1000) return;
    this.sending = true;
    try{
      const fields = this.encode({name: D.name, depth: B.depth, level: B.level, asc: B.asc, fish: B.fish});
      if(Number.isInteger(B.fish)) fields.fish = {doubleValue: B.fish};          // (always a decimal number, so it sorts as one)
      await this.idToken();                                  // (first: a new account's id goes in the path)
      await this.write(`scores/${D.uid}`, fields);
      D.sentKey = key; D.sentAt = Date.now(); save();
    } finally { this.sending = false; }
  },

  // ---- Reading a board ----
  async fetchBoard(){
    const b = this.board, from = [{collectionId: 'scores'}];
    const res = await this.call(`${this.docs()}:runQuery`, {structuredQuery: {from, orderBy: [{field: {fieldPath: b}, direction: 'DESCENDING'}], limit: this.C().top}}, {auth: false});
    this.rows = res.filter(x => x.document).map(x => ({uid: x.document.name.split('/').pop(), ...this.decode(x.document.fields)}));
    this.rank = null;
    const D = this.data();
    if(this.joined() && !this.rows.some(r => r.uid === D.uid)){        // (not in the top: count who's ahead)
      const mine = this.encode({v: this.best()[b]}).v;
      const n = await this.call(`${this.docs()}:runAggregationQuery`, {structuredAggregationQuery: {structuredQuery: {from,
        where: {fieldFilter: {field: {fieldPath: b}, op: 'GREATER_THAN', value: mine}}}, aggregations: [{alias: 'n', count: {}}]}}, {auth: false});
      this.rank = +(n[0]?.result?.aggregateFields?.n?.integerValue || 0) + 1;
    }
  },

  // ---- The window ----
  open(){ SCREEN.panel('Online', ''); SCREEN.current = 'online'; $('screen').classList.add('compact'); this.rows = null; this.error = ''; this.fill(); this.refresh(); },
  async refresh(){
    if(this.busy) return;
    this.busy = true; this.error = ''; this.fill();
    try{
      if(ACCOUNT.signedIn()){ await FRIENDS.loadProfile(); if(this.data().name) await FRIENDS.ensureProfile(); }
      if(this.tab === 'friends'){ if(this.data().name) await FRIENDS.load(); }
      else { await this.send(); await this.fetchBoard(); }
    } catch(e){ this.error = this.say(e); }
    this.busy = false; this.fill();
  },
  pickTab(t){ if(t === this.tab || this.busy) return; this.tab = t; this.error = ''; this.refresh(); },
  pick(b){ if(b === this.board || this.busy) return; this.board = b; this.rows = null; this.refresh(); },
  // Your player name: set (or changed) here; the profile friends see and your leaderboard record get it too.
  async setName(){
    const C = this.C().name, name = ($('lbName')?.value || '').trim().replace(/\s+/g, ' ');
    if(name.length < C.min || name.length > C.max || !/^[A-Za-z0-9 _.-]+$/.test(name)){
      this.error = `A name of ${C.min} to ${C.max} letters or digits (spaces, _ . - are fine too).`; return this.fill(); }
    const D = this.data(), was = D.name; D.name = name; D.sentAt = 0; D.sentKey = null; save();
    this.busy = true; this.error = ''; this.fill();
    try{ await FRIENDS.ensureProfile(); await this.send(); this.renaming = false; if(this.tab === 'board') await this.fetchBoard(); else await FRIENDS.load(); }
    catch(e){ this.error = this.say(e); D.name = was || null; save(); }
    this.busy = false; this.fill();
  },
  async join(){
    const D = this.data(); D.board = true; D.sentAt = 0; D.sentKey = null; save();
    this.busy = true; this.error = ''; this.fill();
    try{ await this.send(); await this.fetchBoard(); } catch(e){ this.error = this.say(e); if(!D.sentKey) D.board = false; save(); }
    this.busy = false; this.fill();
  },
  rename(){ this.renaming = !this.renaming; this.error = ''; this.fill(); },
  // Leave: your record is deleted (asks first: tap twice). The account and your name stay.
  async leave(){
    if(!this.leaving){ this.leaving = true; this.fill(); return; }
    this.leaving = false; this.busy = true; this.error = ''; this.fill();
    const D = this.data();
    try{
      await this.call(`${this.docs()}/scores/${D.uid}`, undefined, {method: 'DELETE'});
      D.board = false; D.sentKey = null; D.sentAt = 0; save();
      await this.fetchBoard();
    } catch(e){ this.error = this.say(e); }
    this.busy = false; this.fill();
  },
  fill(){
    if(SCREEN.current !== 'online') return;
    const C = this.C(), D = this.data(), off = this.busy;
    const typed = $('lbName')?.value;                        // (what's being typed survives the window filling in again)
    const nameBox = label => `<div class="lbjoin"><input id="lbName" maxlength="${C.name.max}" autocomplete="off" placeholder="Your name" value="${esc(typed ?? D.name ?? '')}">${UI.buy('lbname', label, {off})}</div>`;
    const err = this.error ? `<div class="note lberr">${esc(this.error)}</div>` : '';
    if(!ACCOUNT.signedIn()){
      screenBody().innerHTML = `<div class="furnace lbwin">${UI.list('Online', [`<div class="brow noico"><span class="rtext"><small>Sign in to use the leaderboards, friends and the shared lake.</small></span></div>`,
        `<div class="brow noico">${UI.buy('acctgoogle', 'Sign in', {wide: true})}</div>`])}</div>`; return; }
    if(!D.name){
      screenBody().innerHTML = `<div class="furnace lbwin">${err}${UI.list('Your name', [`<div class="brow noico"><span class="rtext"><small>Pick the name other players see: on the leaderboards, in friends lists and over your head at the lake.</small></span></div>`,
        `<div class="brow noico">${nameBox('Save')}</div>`])}${this.busy ? '<div class="stub">Loading…</div>' : ''}</div>`; return; }
    const tabs = `<div class="seg lbtabs">${[['board', 'Scores'], ['friends', 'Friends']].map(([id, n]) => `<button class="${id === this.tab ? 'on' : ''}" data-ontab="${id}">${n}</button>`).join('')}</div>`;
    const you = UI.list('', [UI.row({name: esc(D.name), sub: D.code ? `Friend code: <b>${esc(D.code)}</b>` : '', right: UI.buy('lbrename', this.renaming ? 'Cancel' : 'Rename', {off})}),
      this.renaming ? `<div class="brow noico">${nameBox('Save')}</div>` : '']);
    screenBody().innerHTML = `<div class="furnace lbwin">${tabs}${err}${you}${this.tab === 'friends' ? FRIENDS.html() : this.boardHtml()}
      <div class="btns">${UI.buy('lbrefresh', this.busy ? 'Loading…' : 'Refresh', {off, wide: true})}</div></div>`;
  },
  boardHtml(){
    const C = this.C(), D = this.data(), off = this.busy, board = C.boards.find(b => b.id === this.board), unit = board.unit || '';
    const value = v => (board.id === 'fish' ? (+v || 0).toFixed(1) : fmt(v || 0)) + unit;
    const tabs = `<div class="seg lbtabs">${C.boards.map(b => `<button class="${b.id === this.board ? 'on' : ''}" data-lbboard="${b.id}">${b.name}</button>`).join('')}</div>`;
    const me = this.joined() ? UI.list('', [UI.row({name: 'You', sub: `${board.says}: ${value(this.best()[board.id])}${this.rank ? ` · #${fmt(this.rank)}` : ''}`}),
        `<div class="brow noico">${UI.buy('lbleave', this.leaving ? 'Tap again to leave' : 'Leave the leaderboard', {off, wide: true, note: this.leaving ? 'Deletes your scores online' : undefined})}</div>`])
      : UI.list('', [`<div class="brow noico"><span class="rtext"><small>Joining sends your name and your bests (depth, level, ascensions, heaviest fish) to the game's Firebase database, where other players can see them. Leave takes you off again.</small></span></div>`,
        `<div class="brow noico">${UI.buy('lbjoin', 'Join the leaderboard', {off, wide: true})}</div>`]);
    const list = !this.rows ? `<div class="stub">${this.busy ? 'Loading…' : ''}</div>`
      : !this.rows.length ? '<div class="stub">Nobody here yet. Be the first!</div>'
      : UI.list(board.says, this.rows.map((r, i) => UI.row({name: `#${i + 1} ${esc(r.name || '?')}`, right: `<b>${value(r[board.id])}</b>`, cls: r.uid === D.uid ? 'lbme' : ''})));
    return tabs + me + list;
  },
};

// Settings → Online → Online (the window). The side menu's two buttons open it on its Leaderboard or Friends tab.
$('lbBtn').addEventListener('click', () => ONLINE.open());
for(const [id, tab] of [['lbSideBtn', 'board'], ['friendsBtn', 'friends']]) $(id).addEventListener('click', () => { ONLINE.tab = tab; ONLINE.open(); });
// Their pictures (drawn here, in the meantime): a podium (gold in the middle, silver left, bronze right) and two Workers.
$('lbSideIcon').src = pixelIcon(['.....OOO.....', '.....OYO.....', '.....OYO.....', 'OOOOOOYOOOOOO', 'OSSSOYYYOBBBO', 'OSSSOYYYOBBBO', 'OSWSOYWYOBWBO', 'OSSSOYYYOBBBO', 'OOOOOOOOOOOOO'],
  {O: '#000', Y: '#ffd84a', S: '#c8d0dc', B: '#d0844a', W: '#fff'}, true);
$('friendsIcon').src = pixelIcon(['..OOO....OOO..', '.ORRRO..OGGGO.', 'ORRRRROOGGGGGO', 'ORKRKROOGKGKGO', 'ORRRRROOGGGGGO', '.ORRRO..OGGGO.', '..OOO....OOO..'],
  {O: '#000', R: '#e2603a', G: '#4ab84a', K: '#123'}, true);
Object.assign($('lbSideIcon').style, {width: 'calc(13*var(--sp))', height: 'calc(9*var(--sp))', left: 'calc(6.5*var(--sp))', top: 'calc(8*var(--sp))'});
Object.assign($('friendsIcon').style, {width: 'calc(14*var(--sp))', height: 'calc(7*var(--sp))', left: 'calc(6*var(--sp))', top: 'calc(9*var(--sp))'});
for(const id of ['lbSideBtn', 'friendsBtn']) $(id).style.backgroundImage = `url(${SPRITES.equipButton})`;

// ===== BUG REPORTS (Settings → Bug report) =====
// What the player wrote, with the version, build, device and depth, saved in the Firestore database as
// bugs/<account id>/reports/<time>. Nobody can read them in the game: you read them on the Firebase website
// (Firestore Database → bugs). One a minute at most.
const BUGREPORT = {
  gap: 60000, max: 1000,
  async send(){
    const txt = $('bugTxt'), note = $('bugNote'), errs = ERRLOG.text(), said = txt.value.trim(), text = (said + (errs ? '\n[errors]\n' + errs : '')).slice(0, this.max);   // (with the recent errors, if any)
    if(said.length < 5){ note.textContent = 'Write a little more about what went wrong.'; return; }
    if(Date.now() - (this.at || 0) < this.gap){ note.textContent = 'Thanks! Wait a minute before sending another.'; return; }
    note.textContent = 'Sending...'; $('bugSend').disabled = true;
    try{
      await ONLINE.idToken();
      const D = ONLINE.data(), build = document.querySelector('meta[name="build"]')?.content || '';
      await ONLINE.write(`bugs/${D.uid}/reports/${Date.now()}`, ONLINE.encode({text, version: CFG.version, build: build.slice(0, 20),
        device: navigator.userAgent.slice(0, 200), depth: Math.floor(S.depth || 0), name: (D.name || '').slice(0, 16)}));
      this.at = Date.now(); txt.value = ''; note.textContent = 'Sent. Thank you!';
    } catch(e){ note.textContent = ONLINE.say(e).replace('the leaderboard', 'the bug reports').replace('The leaderboard', 'The bug reports'); }
    $('bugSend').disabled = false;
  },
};
$('bugSend').addEventListener('click', () => BUGREPORT.send());
// While playing: an update every few minutes if a best went up, and one when you leave the game (or switch away).
setInterval(() => { if(navigator.onLine) ONLINE.send(true).catch(() => {}); }, 60000);
addEventListener('visibilitychange', () => { if(document.hidden && navigator.onLine) ONLINE.send().catch(() => {}); });
