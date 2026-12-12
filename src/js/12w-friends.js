import {CFG} from './00-settings.js';
import {$, esc, save} from './01-basics.js';
import {UI} from './07a-ui-kit.js';
import {ONLINE} from './12u-online.js';
import {LAKE} from './12x-lake.js';
// ===== FRIENDS (the Online window's Friends tab) =====
// Everyone with a name gets a friend code (6 letters and digits). Adding someone's code sends them a request; once
// they accept (or add your code too) you're friends: both lists have each other. Friends get first pick of your
// lake (see LAKE), and the list shows who's fishing right now.
// In Firestore (the rules are in firebase/firestore.rules):
//   profiles/<id>        {name, code, depth}  your name, code and deepest depth (anyone signed in can read it)
//   codes/<code>         {uid}            which player a code belongs to (made once, never changed)
//   friends/<id>/list/<friend id> {name}  who you've added (yours to change; others can only check one entry)
//   requests/<id>/from/<their id> {name, code}  asking to be friends (they make it; you accept or decline)
// The ids of your friends (both ways) are kept in S.online.friends, for the lake.
export const FRIENDS = {
  list: null, requests: null, sure: null,
  D: () => ONLINE.data(),
  doc(path){ return `projects/${CFG.online.firebase.projectId}/databases/(default)/documents/${path}`; },
  url(path){ return `${ONLINE.docs()}/${path}`; },
  newCode(){ const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let c = ''; for(let k = 0; k < 6; k++) c += A[Math.floor(Math.random() * A.length)]; return c; },
  async get(path){ try{ const d = await ONLINE.call(this.url(path), undefined, {method: 'GET'}); return ONLINE.decode(d.fields); } catch(e){ if(e.status === 404) return null; throw e; } },
  async docsIn(path){ const r = await ONLINE.call(this.url(path) + '?pageSize=300', undefined, {method: 'GET'}); return (r.documents || []).map(d => ({id: d.name.split('/').pop(), ...ONLINE.decode(d.fields)})); },
  commit(writes){ return ONLINE.call(`${ONLINE.docs()}:commit`, {writes}); },

  // ---- Your profile and code ----
  // An account that already has a profile (made on another phone): take its code, and its name if you have none.
  async loadProfile(){
    const D = this.D(); if(D.code) return;
    const p = await this.get(`profiles/${D.uid}`); if(!p) return;
    D.code = p.code; D.profileName = p.name; if(!D.name) D.name = p.name; save();
  },
  // Make sure your profile has your name (and you have a code: a new one is tried again if it's taken).
  // force: write it anyway (your deepest depth has grown: see FLAGS).
  async ensureProfile(force = false){
    const D = this.D(); if(!D.name || (!force && D.code && D.profileName === D.name)) return;
    for(let tries = 0; ; tries++){
      const code = D.code || this.newCode(), writes = [];
      if(!D.code) writes.push({update: {name: this.doc('codes/' + code), fields: ONLINE.encode({uid: D.uid})}, currentDocument: {exists: false}});
      writes.push({update: {name: this.doc('profiles/' + D.uid), fields: ONLINE.encode({name: D.name, code, depth: Math.floor(ONLINE.best().depth)})}});   // (depth: your deepest, for friends' flags)
      try{ await this.commit(writes); D.code = code; D.profileName = D.name; save(); return; }
      catch(e){ if(D.code || tries >= 3 || e instanceof TypeError) throw e; }
    }
  },

  // ---- The lists ----
  async load(){
    const D = this.D(), me = D.uid;
    const [mine, asked] = await Promise.all([this.docsIn(`friends/${me}/list`), this.docsIn(`requests/${me}/from`), LAKE.scan().catch(() => {})]);
    const ids = mine.map(f => f.id), names = [...ids.map(f => this.doc(`friends/${f}/list/${me}`)), ...ids.map(f => this.doc(`profiles/${f}`))];
    const got = names.length ? await ONLINE.call(`${ONLINE.docs()}:batchGet`, {documents: names}) : [];
    const found = new Set(got.filter(r => r.found).map(r => r.found.name)), prof = {};
    for(const r of got) if(r.found?.name.includes('/profiles/')) prof[r.found.name.split('/').pop()] = ONLINE.decode(r.found.fields);
    this.list = mine.map(f => ({uid: f.id, name: prof[f.id]?.name || f.name, mutual: found.has(this.doc(`friends/${f.id}/list/${me}`))}))
      .sort((a, b) => b.mutual - a.mutual || a.name.localeCompare(b.name));
    // (a request from someone you've added already: you're friends now, it can go)
    const done = asked.filter(r => ids.includes(r.id));
    if(done.length) await this.commit(done.map(r => ({delete: this.doc(`requests/${me}/from/${r.id}`)}))).catch(() => {});
    this.requests = asked.filter(r => !ids.includes(r.id));
    D.friends = this.list.filter(f => f.mutual).map(f => f.uid); save();
  },
  // Add a friend by their code (or accept them, if they asked you first).
  async add(){
    const D = this.D(), code = ($('frCode')?.value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const fail = text => { ONLINE.error = text; ONLINE.fill(); };
    if(code.length !== 6) return fail('A friend code has 6 letters and digits.');
    if(code === D.code) return fail("That's your own code.");
    ONLINE.busy = true; ONLINE.error = ''; ONLINE.fill();
    try{
      const c = await this.get(`codes/${code}`);
      if(!c) throw new Error('No player has that code.');
      if(this.list?.some(f => f.uid === c.uid)) throw new Error("You've added them already.");
      if(this.requests?.some(r => r.id === c.uid)){ ONLINE.busy = false; return this.accept(c.uid); }
      const p = await this.get(`profiles/${c.uid}`);
      await this.commit([{update: {name: this.doc(`friends/${D.uid}/list/${c.uid}`), fields: ONLINE.encode({name: p?.name || '?'})}},
                         {update: {name: this.doc(`requests/${c.uid}/from/${D.uid}`), fields: ONLINE.encode({name: D.name, code: D.code})}}]);
      if($('frCode')) $('frCode').value = '';
      await this.load();
    } catch(e){ ONLINE.error = e.status || e instanceof TypeError ? ONLINE.say(e) : e.message; }
    ONLINE.busy = false; ONLINE.fill();
  },
  async act(fn){
    if(ONLINE.busy) return;
    ONLINE.busy = true; ONLINE.error = ''; ONLINE.fill();
    try{ await fn(); await this.load(); } catch(e){ ONLINE.error = ONLINE.say(e); }
    ONLINE.busy = false; ONLINE.fill();
  },
  accept(id){ const D = this.D(), r = this.requests?.find(x => x.id === id);
    return this.act(() => this.commit([{update: {name: this.doc(`friends/${D.uid}/list/${id}`), fields: ONLINE.encode({name: r?.name || '?'})}}, {delete: this.doc(`requests/${D.uid}/from/${id}`)}])); },
  decline(id){ return this.act(() => this.commit([{delete: this.doc(`requests/${this.D().uid}/from/${id}`)}])); },
  // Remove (tap twice): off your list, and your request to them goes too.
  remove(id){
    if(this.sure !== id){ this.sure = id; return ONLINE.fill(); }
    this.sure = null; const me = this.D().uid;
    return this.act(() => this.commit([{delete: this.doc(`friends/${me}/list/${id}`)}, {delete: this.doc(`requests/${id}/from/${me}`)}]));
  },
  // Your code, to send to someone (the phone's share menu, or copied).
  async share(){
    const code = this.D().code; if(!code) return;
    const text = `Add me in Knoflook Idle! My friend code: ${code}`;
    try{ if(navigator.share) await navigator.share({text}); else { await navigator.clipboard.writeText(code); ONLINE.error = 'Code copied.'; ONLINE.fill(); } } catch(_){}
  },

  // ---- The tab ----
  html(){
    const off = ONLINE.busy, D = this.D(), here = LAKE.friendsHere();
    const add = UI.list('Add a friend', [`<div class="brow noico"><div class="lbjoin"><input id="frCode" maxlength="7" autocomplete="off" autocapitalize="characters" placeholder="Their code">${UI.buy('fradd', 'Add', {off})}</div></div>`,
      D.code ? `<div class="brow noico">${UI.buy('frshare', `Share your code: ${esc(D.code)}`, {off, wide: true})}</div>` : '']);
    const reqs = (this.requests || []).map(r => UI.row({name: esc(r.name || '?'), sub: 'Wants to be friends', right: UI.buy('fryes', 'Accept', {value: r.id, off}) + UI.buy('frno', 'No', {value: r.id, off})}));
    const rows = (this.list || []).map(f => UI.row({name: esc(f.name), sub: !f.mutual ? 'Waiting for them to accept' : here.has(f.uid) ? 'Fishing right now' : 'Friends',
      right: UI.buy('frdel', this.sure === f.uid ? 'Sure?' : 'Remove', {value: f.uid, off}), cls: f.mutual && here.has(f.uid) ? 'lbme' : ''}));
    return add + (reqs.length ? UI.list('Asking you', reqs) : '')
      + (!this.list ? `<div class="stub">${off ? 'Loading…' : ''}</div>` : rows.length ? UI.list('Friends', rows) : '<p class="lhead">Friends</p><div class="stub">No friends yet. Share your code!</div>');
  },
};

addEventListener('click', e => { if(FRIENDS.sure && !e.target.closest('[data-frdel]')){ FRIENDS.sure = null; ONLINE.fill(); } }, true);
