#!/usr/bin/env node
// Online check: builds the game, loads the v0.5 save and plays everything online against a pretend Firebase and a
// pretend Google button (the real ones are never contacted):
//   - signing in: the sign-in window at the start, playing as a guest, the save going online, adding Google later
//   - leaderboards: joining sends the bests, other players in order on every board, your rank outside the top,
//     renaming, the update timer, a lost account, being offline, leaving
//   - a second phone: Google finds the account, asks which save, loads the one online; back on the first phone it
//     asks again and keeping that phone's save sends it; signing out
// The pretend Firebase checks what's sent the way firebase/firestore.rules does. Fails on any error the game
// throws. Screenshots go to tests/out/.
//
//   node tests/online.js            build, then check
//   node tests/online.js --no-build check the index.html that is already there
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..'), GAME = path.join(ROOT, 'index.html'), PAGE = 'http://knoflook.test/';
const OUT = path.join(__dirname, 'out');
let failures = 0, current = '';
function expect(ok, why){ if(!ok){ failures++; console.log(`  FAIL ${current}: ${why}`); } else console.log(`  ok   ${current}: ${why}`); }

function hooked(){
  const html = fs.readFileSync(GAME, 'utf8'), at = html.indexOf('// ===== START =====');
  if(at < 0) throw new Error('index.html: "// ===== START =====" was not found');
  return html.slice(0, at) + 'window.__G = code => eval(code);\n' + html.slice(at);
}

// ---- The pretend Firebase ----
const FB = {
  users: {}, scores: {}, saves: {}, google: {}, n: 0, offline: false, log: [],
  value(v){ return v.stringValue ?? (v.integerValue != null ? +v.integerValue : v.doubleValue); },
  kind(v){ return 'stringValue' in v ? 'string' : 'integerValue' in v ? 'int' : 'doubleValue' in v ? 'float' : '?'; },
  enc(v){ return typeof v === 'string' ? {stringValue: v} : Number.isInteger(v) ? {integerValue: String(v)} : {doubleValue: v}; },
  doc(uid){ const d = this.scores[uid], fields = {}; for(const k in d) fields[k] = k === 'updated' ? {timestampValue: new Date(d.updated).toISOString()} : d.types[k] === 'float' ? {doubleValue: d[k]} : this.enc(d[k]); delete fields.types;
    return {name: `projects/knoflook-idle/databases/(default)/documents/scores/${uid}`, fields}; },
  who(req){ const t = (req.headers().authorization || '').replace('Bearer ', ''); return Object.keys(this.users).find(u => this.users[u].token === t && this.users[u].until > Date.now()); },
  // Like the rules: right shape, own record only, not within 20 s.
  allowed(uid, f, me){
    const keys = Object.keys(f).sort().join();
    if(keys !== 'asc,depth,fish,level,name') return 'keys ' + keys;
    if(!/^[A-Za-z0-9 _.-]{2,16}$/.test(this.value(f.name))) return 'name';
    for(const k of ['depth', 'level', 'asc']) if(this.kind(f[k]) !== 'int' || this.value(f[k]) < 0) return k + ' not an int';
    if(this.kind(f.fish) !== 'float') return 'fish not a decimal';
    if(uid !== me) return 'not yours';
    if(this.scores[uid] && Date.now() < this.scores[uid].updated + 20000) return 'too soon';
    return '';
  },
  async handle(route){
    const req = route.request(), u = new URL(req.url()), cors = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Methods': '*'};
    if(req.method() === 'OPTIONS') return route.fulfill({status: 204, headers: cors});
    if(this.offline) return route.abort('internetdisconnected');
    const reply = (status, body) => route.fulfill({status, headers: cors, contentType: 'application/json', body: JSON.stringify(body)});
    const no = (status, message) => reply(status, {error: {code: status, message}});
    const body = req.postData() || '', json = () => JSON.parse(body);
    const token = uid => { const t = 'tok' + (++this.n); this.users[uid].token = t; this.users[uid].until = Date.now() + 3600000; return t; };
    this.log.push(req.method() + ' ' + u.pathname);
    if(u.searchParams.get('key') !== undefined && u.host !== 'firestore.googleapis.com' && u.searchParams.get('key') !== 'AIzaSyDbeM01nJ-RvybSB8K-hjS7EUAt6PyIdS4') return no(400, 'API key not valid');
    if(u.pathname === '/v1/accounts:signUp'){ const uid = 'user' + (++this.n); this.users[uid] = {refresh: 'ref' + this.n};
      return reply(200, {localId: uid, idToken: token(uid), refreshToken: this.users[uid].refresh, expiresIn: '3600'}); }
    if(u.pathname === '/v1/accounts:signInWithIdp'){
      const b = json(), sub = new URLSearchParams(b.postBody).get('id_token').replace('gtok-', ''), linked = this.google[sub];
      if(!/^https?:\/\//.test(b.requestUri || '')) return no(400, 'INVALID_REQUEST_URI');
      let uid;
      if(b.idToken){ uid = Object.keys(this.users).find(x => this.users[x].token === b.idToken); if(!uid) return no(400, 'INVALID_ID_TOKEN');
        if(linked && linked !== uid) return no(400, 'FEDERATED_USER_ID_ALREADY_LINKED'); }
      else if(linked) uid = linked;
      else { uid = 'user' + (++this.n); this.users[uid] = {refresh: 'ref' + this.n}; }
      this.google[sub] = uid;
      return reply(200, {localId: uid, email: sub + '@example.com', idToken: token(uid), refreshToken: this.users[uid].refresh, expiresIn: '3600'}); }
    if(u.pathname === '/v1/token'){ const p = new URLSearchParams(body), uid = Object.keys(this.users).find(x => this.users[x].refresh === p.get('refresh_token'));
      if(!uid) return no(400, 'INVALID_REFRESH_TOKEN');
      return reply(200, {user_id: uid, id_token: token(uid), refresh_token: this.users[uid].refresh, expires_in: '3600'}); }
    if(u.pathname === '/v1/accounts:delete'){ const uid = Object.keys(this.users).find(x => this.users[x].token === json().idToken); if(!uid) return no(400, 'INVALID_ID_TOKEN'); delete this.users[uid]; return reply(200, {}); }
    const docs = '/v1/projects/knoflook-idle/databases/(default)/documents';
    if(u.pathname === docs + ':commit'){
      const me = this.who(req); if(!me) return no(401, 'UNAUTHENTICATED');
      const w = json().writes[0], uid = w.update.name.split('/').pop(), f = w.update.fields;
      if(w.update.name.includes('/saves/')){
        const keys = Object.keys(f).sort().join();
        if(keys !== 'at,data,depth,device' || this.kind(f.at) !== 'int' || this.kind(f.depth) !== 'int' || !f.data.bytesValue || uid !== me) return no(403, 'Missing or insufficient permissions. (save ' + keys + ')');
        if(this.saves[uid] && Date.now() < this.saves[uid].updated + 10000) return no(403, 'Missing or insufficient permissions. (save too soon)');
        this.saves[uid] = {data: f.data.bytesValue, at: +f.at.integerValue, depth: +f.depth.integerValue, device: f.device.stringValue, updated: Date.now()};
        return reply(200, {writeResults: [{}]}); }
      const why = this.allowed(uid, f, me);
      if(!w.updateTransforms?.some(t => t.fieldPath === 'updated' && t.setToServerValue === 'REQUEST_TIME')) return no(403, 'Missing or insufficient permissions. (no updated)');
      if(why) return no(403, 'Missing or insufficient permissions. (' + why + ')');
      const d = {types: {}}; for(const k in f){ d[k] = this.value(f[k]); d.types[k] = this.kind(f[k]); } d.updated = Date.now(); this.scores[uid] = d;
      return reply(200, {writeResults: [{}], commitTime: new Date().toISOString()}); }
    if(u.pathname === docs + ':runQuery'){
      const q = json().structuredQuery, by = q.orderBy[0].field.fieldPath;
      const list = Object.keys(this.scores).sort((a, b) => this.scores[b][by] - this.scores[a][by]).slice(0, q.limit);
      return reply(200, list.length ? list.map(uid => ({document: this.doc(uid), readTime: 'x'})) : [{readTime: 'x'}]); }
    if(u.pathname === docs + ':runAggregationQuery'){
      const f = json().structuredAggregationQuery.structuredQuery.where.fieldFilter, by = f.field.fieldPath, v = this.value(f.value);
      const n = Object.values(this.scores).filter(d => d[by] > v).length;
      return reply(200, [{result: {aggregateFields: {n: {integerValue: String(n)}}}, readTime: 'x'}]); }
    if(u.pathname.startsWith(docs + '/saves/') && req.method() === 'GET'){
      const uid = u.pathname.split('/').pop(), d = this.saves[uid]; if(this.who(req) !== uid) return no(403, 'Missing or insufficient permissions.');
      if(!d) return no(404, 'Document not found');
      return reply(200, {name: 'x', fields: {data: {bytesValue: d.data}, at: {integerValue: String(d.at)}, depth: {integerValue: String(d.depth)}, device: {stringValue: d.device}, updated: {timestampValue: new Date(d.updated).toISOString()}}}); }
    if(u.pathname.startsWith(docs + '/scores/') && req.method() === 'DELETE'){
      const uid = u.pathname.split('/').pop(); if(this.who(req) !== uid) return no(403, 'Missing or insufficient permissions.');
      delete this.scores[uid]; return reply(200, {}); }
    return no(404, 'not pretended: ' + req.method() + ' ' + u.pathname);
  },
  // Other players (n of them, with values going down from "top").
  seed(n, top){ for(let i = 0; i < n; i++) this.scores['other' + i] = {name: 'Player ' + i, depth: top - i * 10, level: 300 - i, asc: 9 - (i % 10), fish: 50.5 - i * 0.5, updated: 0,
    types: {name: 'string', depth: 'int', level: 'int', asc: 'int', fish: 'float'}}; },
};

(async () => {
  if(!process.argv.includes('--no-build')){
    console.log('Building…');
    execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['build.py'], {cwd: ROOT, stdio: 'inherit'});
  }
  fs.mkdirSync(OUT, {recursive: true});
  const html = hooked(), save = fs.readFileSync(path.join(__dirname, 'saves', 'v0.5.json'), 'utf8');
  const browser = await chromium.launch(), errors = [];
  // A phone: its own browser storage, the game, the pretend Firebase and Google.
  const GIS = `window.google = {accounts: {id: {initialize(o){ window.__gis = o; }, renderButton(el){ el.innerHTML = '<button id="fakeGoogle">Continue with Google</button>';
    el.querySelector('button').onclick = () => window.__gis.callback({credential: window.__gcred || 'gtok-alice'}); }}}};`;
  async function phone(){
    const context = await browser.newContext({viewport: {width: 420, height: 860}}), page = await context.newPage();
    page.on('pageerror', e => errors.push(current + ': ' + (e.stack || e.message)));
    await page.route(PAGE + '**', r => r.fulfill({contentType: 'text/html', body: html}));
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await page.route(/accounts\.google\.com\/gsi\/client/, r => r.fulfill({contentType: 'text/javascript', body: GIS}));
    await page.route(/(identitytoolkit|securetoken|firestore)\.googleapis\.com/, r => FB.handle(r));
    await page.addInitScript(s => { window.__signinTest = 1; if(!sessionStorage.seeded){ sessionStorage.seeded = 1; localStorage.clear(); localStorage.setItem('knoflook-idle-v1', s); } }, save);
    return page;
  }
  let page = await phone();
  const G = code => page.evaluate(c => window.__G(c), code);
  const text = () => page.textContent('#screenBody');
  const settle = () => page.waitForFunction(() => !window.__G('ONLINE.busy'), null, {timeout: 5000}).then(() => page.waitForTimeout(150));
  const shot = name => page.screenshot({path: path.join(OUT, 'online-' + name + '.png')});
  try{
    await page.goto(PAGE); await page.waitForFunction(() => window.__G, null, {timeout: 15000}); await page.waitForTimeout(1200);
    await G('SCREEN.message && SCREEN.close()');

    current = 'sign in';
    expect(FB.log.length === 0, 'nothing sent at start: ' + FB.log.join());
    expect(!(await page.isHidden('#signScreen')), 'the sign-in window shows at the start');
    await page.waitForSelector('#fakeGoogle', {timeout: 5000}).catch(() => {});
    expect(await page.$('#fakeGoogle') && /Play as guest/.test(await page.textContent('#signBody')), "Google's button and Play as guest");
    await page.waitForTimeout(600); await page.screenshot({path: path.join(OUT, 'online-0-signin.png')});
    await page.click('[data-acctguest]');
    await page.waitForFunction(() => window.__G('ACCOUNT.synced && !ACCOUNT.uploading'), null, {timeout: 5000});
    const guest = await G('S.online.uid');
    expect(guest && FB.users[guest] && await page.isHidden('#signScreen'), 'guest: an account, and the window goes');
    expect(FB.saves[guest]?.depth === await G('Math.floor(S.depth)'), 'the save went online');
    const back = await page.evaluate(async b => JSON.parse(await window.__G('ACCOUNT').unzip(b)), FB.saves[guest].data);
    expect(back.depth === await G('S.depth') && back.online?.cloudAt === FB.saves[guest].at, 'the save online unzips to this game');

    current = 'before joining';
    await G('SIDEMENU.set(true)'); await page.waitForTimeout(400);
    await page.click('#settingsBtn'); await page.waitForTimeout(400);
    await page.click('#lbBtn'); await settle();
    expect(await G("SCREEN.current") === 'leaderboard', 'the window opens');
    expect(/Nobody here yet/.test(await text()), 'empty board says so');
    expect(!FB.scores[guest], 'opening sends no scores');
    await page.waitForTimeout(700); await shot('1-join');

    current = 'join';
    await page.fill('#lbName', 'x'); await page.click('[data-lbjoin]'); await page.waitForTimeout(200);
    expect(/A name of 2 to 16/.test(await text()), 'too short a name is refused');
    await page.fill('#lbName', 'Dennis'); await page.click('[data-lbjoin]'); await settle();
    const uid = await G('S.online.uid');
    expect(uid === guest, 'joining uses the account');
    expect(FB.scores[uid]?.name === 'Dennis', 'the score record was written');
    const best = await G('ONLINE.best()');
    expect(FB.scores[uid].depth === best.depth && FB.scores[uid].level === best.level && best.depth > 0, `bests sent (depth ${best.depth}, level ${best.level}, fish ${best.fish})`);
    expect(/#1 Dennis/.test(await text()), 'you show as #1');
    expect(JSON.parse(await page.evaluate(() => localStorage.getItem('knoflook-idle-v1'))).online?.refresh, 'the account key is in the save');

    current = 'others';
    FB.seed(60, best.depth + 1000);
    await page.click('[data-lbrefresh]'); await settle();
    const t = await text();
    expect(/#1 Player 0/.test(t) && /#50 /.test(t) && !/#51 /.test(t), 'top 50 in order');
    expect(/#1 Player 0/.test(t) && await page.locator('.lbme').count() <= 1, 'board shows others');
    await shot('2-board');
    for(const b of ['level', 'asc', 'fish', 'depth']){ await page.click(`[data-lbboard="${b}"]`); await settle(); expect(!/went wrong|refused/.test(await text()), `board ${b} loads`); }
    await page.click('[data-lbboard="fish"]'); await settle(); expect(/50\.5 kg/.test(await text()), 'fish shows kg with a decimal');
    await page.click('[data-lbboard="depth"]'); await settle();
    const rank = await G('ONLINE.rank');
    expect(rank === 61, `your rank shows when outside the top (#${rank})`);
    expect(new RegExp(`#61`).test(await text()), 'rank is in the window');

    current = 'rename';
    await page.click('[data-lbrename]'); await page.waitForTimeout(150);
    await page.fill('#lbName', 'Dennis K'); await page.click('[data-lbjoin]'); await settle();
    expect(/refused/.test(await text()) && FB.scores[uid].name === 'Dennis', 'a rename within 20 s is refused (like the rules)');
    expect(await G('S.online.name') === 'Dennis', 'the name stays as it was after a refusal');
    await G('S.online.sentAt = 0'); FB.scores[uid].updated -= 30000;
    await page.click('[data-lbjoin]'); await settle();
    expect(FB.scores[uid].name === 'Dennis K' && await G('S.online.name') === 'Dennis K', 'renamed');

    current = 'timer';
    FB.scores[uid].updated -= 30000; await G('S.online.sentAt = Date.now() - 200000; S.depth += 5');
    const before = FB.scores[uid].depth; await G('ONLINE.send(true)'); await page.waitForTimeout(300);
    expect(FB.scores[uid].depth === before + 5 || FB.scores[uid].depth > before, 'the automatic update sends a new best');
    const writes = FB.log.filter(l => /commit/.test(l)).length; await G('ONLINE.send(true)'); await page.waitForTimeout(300);
    expect(FB.log.filter(l => /commit/.test(l)).length === writes, 'nothing sent when nothing changed');

    current = 'ascension keeps it';
    expect(await G("Object.keys(S).includes('online')"), 'S.online in the save');

    current = 'offline';
    FB.offline = true; await page.click('[data-lbrefresh]'); await settle();
    expect(/Are you online/.test(await text()), 'offline says so');
    FB.offline = false;

    current = 'lost account';
    delete FB.users[uid]; await G('ONLINE.token = null');
    await G('S.online.sentAt = 0; S.depth += 1'); await page.click('[data-lbrefresh]'); await settle();
    const uid2 = await G('S.online.uid');
    expect(uid2 && uid2 !== uid && FB.scores[uid2]?.name === 'Dennis K', 'a new account is made and the scores sent again');

    current = 'leave';
    await page.click('[data-lbleave]'); await page.waitForTimeout(150);
    expect(/Tap again/.test(await text()), 'asks first');
    await page.click('[data-lbleave]'); await settle();
    expect(!FB.scores[uid2] && FB.users[uid2] && await G('S.online.uid') === uid2, 'record deleted, account kept');
    expect(!(await G('ONLINE.joined()')) && /Join/.test(await text()), 'back to Join');
    await shot('3-left');

    current = 'add Google';
    await G('SCREEN.shut()'); await page.waitForTimeout(500);
    await G("CFG.online.googleClientId = 'test-client'");
    await G('SIDEMENU.set(true)'); await page.waitForTimeout(300);
    await page.click('#settingsBtn'); await page.waitForTimeout(400);
    expect(/guest/.test(await page.textContent('#acctTxt')), 'Settings says guest');
    await page.click('[data-acctgoogle]'); await page.waitForSelector('#fakeGoogle');
    await page.screenshot({path: path.join(OUT, 'online-4-link.png')});
    await G('ACCOUNT.upAt = 0; S.depth = 777'); if(FB.saves[uid2]) FB.saves[uid2].updated -= 20000;
    await page.click('#fakeGoogle');
    await page.waitForFunction(() => window.__G("S.online.google"), null, {timeout: 5000});
    expect(await G('S.online.uid') === uid2 && FB.google.alice === uid2, 'Google added to the same account');
    expect(/alice@example.com/.test(await page.textContent('#acctTxt')), 'Settings shows the email');
    await G('ACCOUNT.saveNow()'); await page.waitForTimeout(500);
    expect(FB.saves[uid2].depth === 777, 'saved online now');

    current = 'second phone';
    const first = page; page = await phone();
    await page.goto(PAGE); await page.waitForFunction(() => window.__G, null, {timeout: 15000}); await page.waitForTimeout(800);
    await G("CFG.online.googleClientId = 'test-client'; ACCOUNT.fill()"); await page.waitForSelector('#fakeGoogle');
    await page.click('#fakeGoogle');
    await page.waitForFunction(() => window.__G("ACCOUNT.mode === 'pick'"), null, {timeout: 5000});
    expect(await G('S.online.uid') === uid2, 'Google finds the same account');
    expect(/Depth 777/.test(await page.textContent('#signBody')), 'asks which save, showing the one online');
    await page.waitForTimeout(400); await page.screenshot({path: path.join(OUT, 'online-5-pick.png')});
    await Promise.all([page.waitForEvent('load'), page.click('[data-acctload]')]);
    await page.waitForFunction(() => window.__G, null, {timeout: 15000}); await page.waitForTimeout(1500);
    expect(await G('S.depth') === 777 && await G('S.online.uid') === uid2, 'the save online is loaded');
    expect(await page.isHidden('#signScreen') && await G('ACCOUNT.synced'), 'no question after loading it');
    await G('S.depth = 800; ACCOUNT.upAt = 0'); FB.saves[uid2].updated -= 20000; await G('ACCOUNT.upload(true)'); await page.waitForTimeout(500);
    expect(FB.saves[uid2].depth === 800, 'the second phone saves online');

    current = 'first phone again';
    await page.context().close(); page = first;
    await Promise.all([page.waitForEvent('load'), page.reload()]);
    await page.waitForFunction(() => window.__G, null, {timeout: 15000});
    await page.waitForFunction(() => window.__G("ACCOUNT.mode === 'pick'"), null, {timeout: 5000});
    expect(/Depth 800/.test(await page.textContent('#signBody')), 'asks again (played on the other phone since)');
    FB.saves[uid2].updated -= 20000; await G('ACCOUNT.upAt = 0');
    await page.click('[data-acctkeep]'); await page.waitForTimeout(600);
    expect(FB.saves[uid2].depth === await G('Math.floor(S.depth)') && FB.saves[uid2].depth !== 800, "keeping this phone's save sends it");

    current = 'sign out';
    await G('SCREEN.message && SCREEN.close()'); await G('SIDEMENU.set(true)'); await page.waitForTimeout(300);
    await page.click('#settingsBtn'); await page.waitForTimeout(400);
    await page.click('[data-acctsignout]'); expect(/Tap again/.test(await page.textContent('#acctBtns')), 'asks first');
    await page.click('[data-acctsignout]'); await page.waitForTimeout(500);
    expect(!(await G('S.online.refresh')) && !(await page.isHidden('#signScreen')), 'signed out: the sign-in window again');
  } catch(e){ failures++; console.log('  FAIL ' + current + ': ' + (e.stack || e.message)); }
  for(const e of errors){ failures++; console.log('  ERROR ' + e); }
  await browser.close();
  console.log(failures ? `${failures} problem(s).` : 'Online: all good.');
  process.exit(failures ? 1 : 0);
})();
