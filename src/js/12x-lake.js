import {CFG} from './00-settings.js';
import {DEVMODE} from './00c-dev-mode.js';
import {$, S, save} from './01-basics.js';
import {POND} from './08c-pond.js';
import {DGROOM} from './12l-dungeon-room.js';
import {BLOB3D} from './12r-lowpoly-blob.js';
import {ONLINE} from './12u-online.js';
import {ACCOUNT} from './12v-account.js';
// ===== PLAYERS AT THE LAKE =====
// Signed in with a name (and "Players at the lake" on in Settings), you fish together with up to lakeMax players:
// you see them walk, row, cast and hold up their catches, with their name over them (friends in gold). Each keeps
// their own fish: the others are company. It works through Firebase's Realtime Database (rules:
// firebase/database.rules.json), over plain web requests:
//   lakes/<room>/<player id>  {n: name, x, d: where, h: facing, m: 'f' on foot / 'b' in the boat, mv: moving,
//                              k: colour, cx, cd: where their line is, f: the fish they're holding up, t: when}
//   stamps/<player id>        the server's clock (to tell who's still there, whatever this phone's clock says)
// A room is one water (lake~abc123). Going to the water, you join the room with the most friends in it that has
// space, else the fullest one with space, else a new one. You say where you are a few times a second while moving
// (every few seconds standing still) and hear the others live; someone not heard from in "gone" seconds isn't shown.
// Leaving the water (or the game) takes you out. Alone for a minute, it looks again for others.
export const LAKE = {
  C: () => CFG.online,
  room: null, raw: {}, mates: {}, es: null, offset: 0, sentAt: 0, lastSent: '', pickAt: 0, retryAt: 0, picking: false, sending: false,
  status: '', fishing: new Set(),
  on(){ return !S.noLakeMates; },
  ready(){ return this.on() && ACCOUNT.signedIn() && !!ONLINE.data().name && !DEVMODE.on && navigator.onLine; },
  uid(){ return ONLINE.data().uid; },
  now(){ return Date.now() + this.offset; },                  // (the server's clock)
  fresh(o){ return !!o && typeof o.t === 'number' && this.now() - o.t < this.C().gone * 1000; },
  look(id){ let h = 0; for(const ch of id || '') h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % BLOB3D.TINTS.length; },
  async rt(method, path, body){
    const t = await ONLINE.idToken();
    const r = await fetch(`${this.C().rtdb}/${path}.json?auth=${encodeURIComponent(t)}`, {method, keepalive: true,
      headers: body === undefined ? {} : {'Content-Type': 'application/json'}, body: body === undefined ? undefined : JSON.stringify(body)});
    const o = await r.json().catch(() => null);
    if(!r.ok){ const e = new Error(o?.error || 'HTTP ' + r.status); e.status = r.status; throw e; }
    return o;
  },
  async clock(){ const t = await this.rt('PUT', `stamps/${this.uid()}`, {'.sv': 'timestamp'}); if(typeof t === 'number') this.offset = t - Date.now(); },

  // ---- Joining a room ----
  async join(){
    this.picking = true;
    try{
      await this.clock();
      const water = POND.waterId(), me = this.uid(), all = await this.rt('GET', 'lakes') || {}, friends = new Set(ONLINE.data().friends || []), stale = [];
      let best = null;
      for(const [room, people] of Object.entries(all)){
        if(!room.startsWith(water + '~')) continue;
        let n = 0, f = 0;
        for(const [id, o] of Object.entries(people || {})){
          if(id === me) continue;
          if(this.fresh(o)){ n++; if(friends.has(id)) f++; } else if(this.now() - (o?.t || 0) > 120000) stale.push(`lakes/${room}/${id}`);
        }
        if(n === 0 || n >= this.C().lakeMax) continue;
        const score = f * 100 + n; if(!best || score > best.score) best = {room, score};
      }
      for(const path of stale.slice(0, 8)) this.rt('DELETE', path).catch(() => {});   // (tidying up after players long gone)
      if(!POND.open() || !this.ready()) return;
      this.room = best ? best.room : `${water}~${Math.random().toString(36).slice(2, 8)}`;
      this.raw = {}; this.mates = {}; this.sentAt = 0; this.lastSent = ''; this.pickAt = Date.now(); this.status = '';
      this.listen();
    } catch(e){ this.fail(e); }
    this.picking = false;
  },
  listen(){
    this.close();
    const room = this.room;
    ONLINE.idToken().then(t => {
      if(room !== this.room) return;
      const es = this.es = new EventSource(`${this.C().rtdb}/lakes/${room}.json?auth=${encodeURIComponent(t)}`);
      es.addEventListener('put', e => this.apply(JSON.parse(e.data), false));
      es.addEventListener('patch', e => this.apply(JSON.parse(e.data), true));
      for(const ev of ['auth_revoked', 'cancel']) es.addEventListener(ev, () => { ONLINE.token = null; setTimeout(() => { if(this.room === room) this.listen(); }, 500); });
    }).catch(e => this.fail(e));
  },
  // What the database says changed (path: '/', '/<id>' or '/<id>/<field>').
  apply({path, data}, merge){
    const parts = String(path).split('/').filter(Boolean), R = this.raw;
    if(!parts.length){ if(merge) Object.assign(R, data); else this.raw = data || {}; }
    else if(parts.length === 1){ if(data === null) delete R[parts[0]]; else R[parts[0]] = merge ? {...R[parts[0]], ...data} : data; }
    else { const o = R[parts[0]] ||= {}; if(data === null) delete o[parts[1]]; else o[parts[1]] = data; }
  },
  close(){ if(this.es){ this.es.close(); this.es = null; } },
  leave(){
    const room = this.room; this.close(); this.room = null; this.raw = {}; this.mates = {};
    if(room && this.uid()) this.rt('DELETE', `lakes/${room}/${this.uid()}`).catch(() => {});
  },
  fail(e){ this.close(); this.room = null; this.status = ONLINE.say(e); this.retryAt = Date.now() + 20000; },

  // ---- Every quarter second: join, say where you are, leave ----
  state(){
    const m = POND.me, c = POND.line, sc = POND.showcase, r = v => Math.round(v * 2) / 2;
    const o = {n: ONLINE.data().name, x: r(m.x), d: r(m.d), h: Math.round((m.heading || 0) * 20) / 20, m: m.mode === 'boat' ? 'b' : 'f', mv: m.moving ? 1 : 0, k: this.look(this.uid())};
    if(c && c.state !== 'fly'){ const at = c.state === 'reel' ? POND.reelAt(c) : c; o.cx = r(at.x); o.cd = r(at.d); }
    if(sc?.kind?.id) o.f = sc.kind.id;
    return o;
  },
  tick(){
    const want = POND.open() && POND.me && this.ready() && !document.hidden;
    if(!want){ if(this.room) this.leave(); return; }
    if(this.room && !this.room.startsWith(POND.waterId() + '~')) this.leave();   // (gone to another water)
    if(!this.room){ if(!this.picking && Date.now() > this.retryAt) this.join(); return; }
    const now = Date.now(), s = this.state(), key = JSON.stringify(s);
    if(!this.sending && ((key !== this.lastSent && now - this.sentAt > this.C().sendEvery * 1000) || now - this.sentAt > this.C().beat * 1000)){
      this.sending = true; this.sentAt = now; this.lastSent = key;
      this.rt('PUT', `lakes/${this.room}/${this.uid()}`, {...s, t: {'.sv': 'timestamp'}}).catch(e => this.fail(e)).finally(() => { this.sending = false; });
    }
    if(now - this.pickAt > 60000 && !Object.keys(this.mates).length){ this.pickAt = now; this.leave(); }   // (alone: look again)
  },
  // Who's fishing anywhere right now (for the Friends tab).
  async scan(){
    if(!this.on() || !ACCOUNT.signedIn()) return;
    await this.clock();
    const all = await this.rt('GET', 'lakes') || {}, out = new Set();
    for(const people of Object.values(all)) for(const [id, o] of Object.entries(people || {})) if(this.fresh(o)) out.add(id);
    this.fishing = out;
  },
  friendsHere(){ return new Set([...this.fishing, ...Object.keys(this.mates)]); },

  // ---- Drawing them (from POND.draw) ----
  // Each frame they glide towards where they last said they were.
  frame(){
    const t = performance.now(), dt = Math.min(0.2, (t - (this.lastFrame || t)) / 1000), me = this.uid(), seen = new Set();
    this.lastFrame = t;
    for(const [id, o] of Object.entries(this.raw)){
      if(id === me || !this.fresh(o) || typeof o.x !== 'number' || typeof o.d !== 'number') continue;
      if(seen.size >= this.C().lakeMax - 1) break;
      seen.add(id);
      const M = this.mates[id] ||= {x: o.x, d: o.d, h: o.h || 0, walk: 0}, k = Math.min(1, dt * 6), dx = o.x - M.x, dd = o.d - M.d;
      if(Math.hypot(dx, dd) > 80){ M.x = o.x; M.d = o.d; } else { M.x += dx * k; M.d += dd * k; }
      M.h += Math.atan2(Math.sin((o.h || 0) - M.h), Math.cos((o.h || 0) - M.h)) * k;
      M.o = o; if(o.mv) M.walk += dt;
    }
    for(const id in this.mates) if(!seen.has(id)) delete this.mates[id];
    return this.mates;
  },
  // Into the scene's list of things standing up (add: POND.draw's), as big as a Worker would be there.
  draw(add){
    if(!this.room) return;
    const P = POND, D = P.L.pitDepth, winter = P.winter(), friends = new Set(ONLINE.data().friends || []), now = performance.now();
    for(const [id, M] of Object.entries(this.frame())){
      const o = M.o, boat = o.m === 'b', look = Number.isInteger(o.k) ? o.k : this.look(id);
      const h = boat ? (winter ? -D : -D - 8 + Math.floor((now / 700 + look) % 2)) : P.at(M.x, M.d) === 2 ? -D : 0;
      const size = P.sizeAt(M.x, -M.d, h); if(!size) continue;
      const rel = Math.PI - (M.h - P.yaw), hop = !boat && o.mv ? Math.abs(Math.sin(M.walk * 7)) : 0;
      const pic = boat ? P.boatPic({look, size, angle: rel}) : BLOB3D.pic(rel, {hop, flat: true, size, tint: P.tintOf(look)});
      if(pic) add(M.x, -M.d, h, pic, {mate: {id, o, size, friend: friends.has(id)}, keep: true});
      if(o.f){ const k = CFG.fishItems.find(x => x.id === o.f); if(k){ const it = P.pic('fish_' + k.id, k.icon); if(it.complete) add(M.x, -M.d - 1, h + 22 * size, it, {keep: true}); } }
    }
  },
  // Their line and their name, once they're drawn (x0, y0, w: where).
  label(g, m, x0, y0, w){
    const P = POND, o = m.o;
    if(typeof o.cx === 'number' && typeof o.cd === 'number'){
      const end = P.proj(o.cx, -o.cd, -P.L.pitDepth);
      if(end){ const hand = {x: Math.round(x0 + w / 2 + 6 * m.size), y: Math.round(y0 + 6 * m.size)}; P.pixLine(g, hand, {x: end.x, y: end.y}, 'rgba(30,25,20,.6)', 2);
        g.fillStyle = '#e83a3a'; g.fillRect(Math.round(end.x), Math.round(end.y), 1, 1); }
    }
    if(m.size < 0.45) return;                               // (too far off for a name)
    const pic = DGROOM.popPic(String(o.n || '?').toUpperCase(), m.friend ? '#ffd84a' : '#ffffff'); if(!pic) return;
    g.drawImage(pic, Math.round(x0 + w / 2 - pic.width / 2), y0 - pic.height);
  },

  // ---- Settings → Online → Players at the lake ----
  paint(){ $('lakeBtn').textContent = this.on() ? 'On' : 'Off'; },
  toggle(){ S.noLakeMates = !S.noLakeMates; if(S.noLakeMates) this.leave(); this.paint(); save(); },
};

$('lakeBtn').addEventListener('click', () => LAKE.toggle());
LAKE.paint();
setInterval(() => LAKE.tick(), 250);
addEventListener('visibilitychange', () => { if(document.hidden && LAKE.room) LAKE.leave(); });
addEventListener('pagehide', () => { if(LAKE.room) LAKE.leave(); });
