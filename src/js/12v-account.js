import {CFG} from './00-settings.js';
import {DEVMODE} from './00c-dev-mode.js';
import {$, S, esc, save} from './01-basics.js';
import {UI} from './07a-ui-kit.js';
import {ONLINE} from './12u-online.js';
import {LAKE} from './12x-lake.js';
// ===== ACCOUNT: SIGNING IN (GOOGLE OR GUEST) AND THE SAVE ONLINE =====
// Starting the game without an account shows the sign-in window: Continue with Google, or Play as guest (an
// automatic Firebase account). Offline, "Play offline for now" lets you in and it asks again next time.
// Signed in, your save is kept online too (Firestore, saves/<account id>, zipped): sent every few minutes while
// playing and when you leave the game.
//   - A guest's save online can only be got back on the same phone (the account lives in this phone's save).
//     Signing in with Google later adds Google to the same account, so nothing is lost.
//   - With Google, signing in on another phone finds your save. When the save online is a different one from this
//     phone's (played on another phone since), the window asks which to keep: the other one is replaced.
// How it knows: every save sent remembers when (S.online.cloudAt, also inside the save) and which phone
// (localStorage "knoflook-device"). Online and here the same "when", or sent from this phone: they're the same game.
// Google sign-in uses Google's own button (accounts.google.com/gsi/client, loaded only when the window shows), then
// Firebase's signInWithIdp. Dev mode never sends or loads saves online.
export const ACCOUNT = {
  C: () => CFG.online,
  D: () => ONLINE.data(),
  mode: null, extra: null, err: '', note: '', busy: false, offline: false,
  synced: false, syncing: false, uploading: false, upAt: 0, sure: false,
  signedIn(){ return !!this.D().refresh; },
  kind(){ return this.D().google ? 'google' : this.signedIn() ? 'guest' : null; },
  device(){
    try{ let d = localStorage.getItem('knoflook-device'); if(!d){ d = Math.random().toString(36).slice(2, 10); localStorage.setItem('knoflook-device', d); } return d; }
    catch(_){ return 'unknown'; }
  },
  ago(t){ const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.floor(m / 60) + ' h ago' : Math.floor(m / 1440) + ' days ago'; },

  // ---- The window: "start" (Google or guest), "link" (a guest adding Google; can say Not now), "pick" (which save) ----
  show(mode, extra = null){ this.mode = mode; this.extra = extra; this.err = ''; $('signScreen').hidden = false; this.fill(); },
  hide(){ $('signScreen').hidden = true; this.mode = null; },
  fill(){
    const m = this.mode, off = this.busy;
    if(!m) return;
    if(m === 'pick'){
      const c = this.extra;
      $('signTitle').textContent = 'TWO SAVES';
      $('signBody').innerHTML = `<p class="ds">Your save online is different from the one on this phone. Which one do you want to play?</p>
        <div class="pick">${UI.buy('acctload', 'The save online', {off, note: `Depth ${c.depth} · saved ${this.ago(c.at)}`})}
        ${UI.buy('acctkeep', "This phone's save", {off, note: `Depth ${Math.floor(S.depth || 0)}`})}</div>
        <small>The other one is replaced.</small>${this.err ? `<small class="signerr">${esc(this.err)}</small>` : ''}`;
      return;
    }
    if(!navigator.onLine) this.offline = true;
    const google = !!this.C().googleClientId;
    $('signTitle').textContent = m === 'link' ? 'SIGN IN WITH GOOGLE' : 'SIGN IN';
    $('signBody').innerHTML = `<p class="ds">${m === 'link' ? 'Keep your game safe, and play it on other phones too.' : 'Sign in to keep your game saved online, so you can carry on on another phone.'}</p>
      <div class="gbtn" id="gBtn">${google ? '' : "<small>Google sign-in isn't set up yet.</small>"}</div>
      ${m === 'link' ? UI.buy('acctclose', 'Not now', {off}) : UI.buy('acctguest', 'Play as guest', {off, note: 'Only this phone can get it back'})}
      ${m === 'start' && this.offline ? UI.buy('acctoffline', 'Play offline for now', {off, note: 'Asks again next time'}) : ''}
      ${this.busy ? '<small>Signing in…</small>' : ''}${this.err ? `<small class="signerr">${esc(this.err)}</small>` : ''}
      <small>Signing in keeps your save and an account id in the game's Firebase database. With Google, your email is used to sign you in.</small>`;
    if(google && !this.busy) this.googleButton($('gBtn'));
  },
  // Google's own button (their script, loaded once).
  gis(){
    return this.gisLoad ||= new Promise((ok, no) => {
      const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = () => window.google?.accounts?.id ? ok(window.google) : no(new Error('no Google'));
      s.onerror = () => { this.gisLoad = null; s.remove(); no(new TypeError('offline')); };
      document.head.append(s);
    });
  },
  async googleButton(el){
    try{
      const g = await this.gis();
      if(!this.gisReady){ g.accounts.id.initialize({client_id: this.C().googleClientId, callback: r => this.google(r.credential), use_fedcm_for_button: true, itp_support: true}); this.gisReady = true; }
      if(el.isConnected) g.accounts.id.renderButton(el, {theme: 'filled_black', size: 'large', shape: 'pill', text: 'continue_with', width: 240});
    } catch(_){ if(el.isConnected) el.innerHTML = "<small>Can't reach Google. Are you online?</small>"; }
  },

  // ---- Signing in ----
  // Google's answer (a sign-in token from Google) → a Firebase account. A guest gets Google added to their own
  // account; if that Google account already has one (made on another phone), that one is used instead.
  async google(credential){
    if(this.busy) return;
    this.busy = true; this.err = ''; this.fill();
    const D = this.D(), url = `https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=${this.C().firebase.apiKey}`;
    const body = {postBody: `id_token=${encodeURIComponent(credential)}&providerId=google.com`, returnSecureToken: true,
                  requestUri: /^https?:/.test(location.href) ? location.origin + location.pathname : 'http://localhost'};
    try{
      let r = null;
      if(D.refresh && !D.google) try{ r = await ONLINE.call(url, {...body, idToken: await ONLINE.idToken()}, {auth: false}); }
        catch(e){ if(e instanceof TypeError || !/ALREADY_LINKED|EMAIL_EXISTS|CREDENTIAL|ID_TOKEN|TOKEN_EXPIRED|USER_NOT_FOUND/.test(e.message)) throw e; }
      r ||= await ONLINE.call(url, body, {auth: false});
      if(r.localId !== D.uid){ D.cloudAt = D.name = D.code = D.profileName = D.friends = D.sentKey = null; D.board = false; D.sentAt = 0; this.synced = false; }   // (another account: its own save, name and friends)
      D.uid = r.localId; D.refresh = r.refreshToken; D.google = r.email || 'Google';
      ONLINE.token = r.idToken; ONLINE.tokenUntil = Date.now() + (+r.expiresIn - 120) * 1000;
      save(); this.busy = false; this.hide(); this.paint(); this.sync();
    } catch(e){ this.busy = false; this.err = ONLINE.say(e); if(e instanceof TypeError) this.offline = true; this.fill(); }
  },
  async guest(){
    if(this.busy) return;
    this.busy = true; this.err = ''; this.fill();
    try{ await ONLINE.idToken(); save(); this.busy = false; this.hide(); this.paint(); this.sync(); }
    catch(e){ this.busy = false; this.err = ONLINE.say(e); if(e instanceof TypeError) this.offline = true; this.fill(); }
  },
  playOffline(){ this.hide(); },
  // Sign out (Google only; tap twice): the save goes online first, then the sign-in window. The game stays on this phone.
  async signOut(){
    if(!this.sure){ this.sure = true; this.paint(); return; }
    this.sure = false; await this.upload(true);
    LAKE.leave(); const D = this.D(); D.refresh = D.uid = D.google = D.cloudAt = D.name = D.code = D.profileName = D.friends = D.sentKey = null; D.board = false; D.sentAt = 0;
    ONLINE.token = null; this.synced = false; this.upAt = 0; save(); this.paint(); this.show('start');
  },

  // ---- The save online ----
  async zip(text){
    const raw = new TextEncoder().encode(text);
    const bytes = typeof CompressionStream === 'function' ? new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()) : raw;
    let bin = ''; for(let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  },
  async unzip(b64){
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    if(bytes[0] !== 0x1f || bytes[1] !== 0x8b) return new TextDecoder().decode(bytes);           // (sent unzipped)
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  },
  async fetchSave(){
    try{ return ONLINE.decode((await ONLINE.call(`${ONLINE.docs()}/saves/${this.D().uid}`, undefined, {method: 'GET'})).fields); }
    catch(e){ if(e.status === 404) return null; throw e; }
  },
  // After signing in, and when the game starts: is the save online the same game? Then keep it up to date; if
  // not, ask which one to keep.
  async sync(){
    if(!this.signedIn() || this.syncing || this.synced || DEVMODE.on || this.mode === 'pick') return;
    this.syncing = true;
    try{
      const c = await this.fetchSave(), D = this.D();
      if(c && c.at !== D.cloudAt && c.device !== this.device()){ this.syncing = false; return this.show('pick', c); }
      this.synced = true; this.syncing = false; await this.upload(true);
    } catch(e){ this.note = ONLINE.say(e); }
    this.syncing = false; this.paint();
  },
  // Play the save online: it replaces this phone's and the game starts again with it (time away counts as usual).
  async useOnline(){
    if(this.busy) return;
    this.busy = true; this.err = ''; this.fill();
    try{
      const c = this.extra, data = JSON.parse(await this.unzip(c.data)), D = this.D();
      if(typeof data?.depth !== 'number') throw new Error('that save online is damaged');
      data.online = {...data.online, uid: D.uid, refresh: D.refresh, google: D.google, cloudAt: c.at};   // (this phone stays signed in)
      DEVMODE.leaving = true;                                 // (nothing may be saved over it while the page reloads)
      localStorage.setItem(CFG.saveKey, JSON.stringify(data));
      location.reload();
    } catch(e){ DEVMODE.leaving = false; this.busy = false; this.err = e.message; this.fill(); }
  },
  keepThis(){ this.synced = true; this.hide(); this.upload(true); },
  // Send the save. now: soon after the last (cloudGap); otherwise only every cloudEvery seconds.
  async upload(now = false){
    if(!this.synced || this.uploading || !this.signedIn() || DEVMODE.on) return;
    if(Date.now() - this.upAt < (now ? this.C().cloudGap : this.C().cloudEvery) * 1000) return;
    this.uploading = true;
    const D = this.D(), was = D.cloudAt;
    try{
      D.cloudAt = Date.now(); save();                       // (when: in the save itself too)
      const data = await this.zip(JSON.stringify(S)), at = D.cloudAt;
      await ONLINE.idToken();
      await ONLINE.call(`${ONLINE.docs()}:commit`, {writes: [{update: {name: `projects/${this.C().firebase.projectId}/databases/(default)/documents/saves/${D.uid}`,
        fields: {data: {bytesValue: data}, at: {integerValue: String(at)}, depth: {integerValue: String(Math.floor(S.depth || 0))}, device: {stringValue: this.device()}}},
        updateTransforms: [{fieldPath: 'updated', setToServerValue: 'REQUEST_TIME'}]}]});
      this.upAt = Date.now(); this.note = '';
    } catch(e){ D.cloudAt = was; this.note = ONLINE.say(e); }
    save(); this.uploading = false; this.paint();
  },

  // ---- Settings → Account ----
  paint(){
    if($('settingsScreen').hidden) return;
    const k = this.kind(), D = this.D();
    $('acctTxt').textContent = k === 'google' ? `Signed in with Google (${D.google}). Your game is saved online.`
      : k === 'guest' ? 'Playing as a guest: saved online, but only this phone can get it back. Sign in with Google to keep it safe.'
      : 'Not signed in: your game is only saved on this phone.';
    $('acctBtns').innerHTML = (k === 'google' ? '' : `<button class="ghost" data-acctgoogle>${k ? 'Sign in with Google' : 'Sign in'}</button>`)
      + (k ? '<button class="ghost" data-acctsave>Save online now</button>' : '')
      + (k === 'google' ? `<button class="ghost${this.sure ? ' danger' : ''}" data-acctsignout>${this.sure ? 'Tap again' : 'Sign out'}</button>` : '');
    $('acctNote').textContent = this.note || (this.uploading ? 'Saving online…' : this.upAt ? `Saved online ${this.ago(this.upAt)}.` : '');
  },
  saveNow(){ if(Date.now() - this.upAt < this.C().cloudGap * 1000){ this.note = 'Saved online a moment ago.'; this.paint(); this.note = ''; return; } this.synced ? this.upload(true) : this.sync(); },

  // ---- Starting up ----
  start(){
    if(DEVMODE.on || (navigator.webdriver && !window.__signinTest)) return;   // (dev mode, and the automatic checks in tests/)
    if(this.signedIn()) this.sync(); else this.show('start');
  },
};

addEventListener('click', e => { if(ACCOUNT.sure && !e.target.closest('[data-acctsignout]')){ ACCOUNT.sure = false; ACCOUNT.paint(); } }, true);
$('settingsBtn').addEventListener('click', () => setTimeout(() => ACCOUNT.paint()));
// Keep the save online up to date, and try again after being offline.
const tick = () => { if(!navigator.onLine) return; if(!ACCOUNT.synced) ACCOUNT.sync(); else ACCOUNT.upload(); };
setInterval(tick, 30000);
addEventListener('online', tick);
addEventListener('visibilitychange', () => { if(document.hidden && navigator.onLine) ACCOUNT.upload(true); });
setTimeout(() => ACCOUNT.start());
