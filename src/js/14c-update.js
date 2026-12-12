import {CFG} from './00-settings.js';
import {DEVMODE} from './00c-dev-mode.js';
import {$, save} from './01-basics.js';
// ===== NEW VERSION CHECK =====
// build.py puts a build id (a fingerprint of the whole game) in the page (<meta name="build">) and in version.json
// next to it. On a website the game asks for version.json every few minutes (CFG.update) and whenever you come back
// to the tab, always from the website itself (no kept copy: see app/sw.js too). A different id there means a newer
// game is online: the NEW VERSION DETECTED window offers Reload, which saves first and then loads the new game.
//
// Opened as a plain file, in the Android app, offline, or with no version.json: the check quietly does nothing.
// Later (or ×) hides it until the next new version: the id you said no to is remembered on this device, outside the
// save (so it isn't part of any save and old saves are untouched).
const UPDATE = {
  mine: document.querySelector('meta[name="build"]')?.content || '',   // this game's build id
  KEY: 'knoflook-idle-update-skip',                         // localStorage: the build id you said Later to
  newer: '',                                                // the build id online, when it differs
  busy: false, last: 0,
  on(){ return /^https?:$/.test(location.protocol) && /^[0-9a-f]{6,}$/.test(this.mine); },
  skipped(){ try{ return localStorage.getItem(this.KEY) || ''; }catch(_){ return ''; } },
  async check(){
    if(!this.on() || this.busy || DEVMODE.leaving) return;
    if(Date.now() - this.last < 5000) return;              // (coming back to the tab twice in a row: once is enough)
    this.busy = true; this.last = Date.now();
    try{
      const r = await fetch('version.json?t=' + Date.now(), {cache: 'no-store'});
      if(!r.ok) return;
      const id = String((await r.json())?.build || '');
      if(!/^[0-9a-f]{6,}$/.test(id) || id === this.mine) return;
      this.newer = id;
      if(id !== this.skipped()) this.show();
    }catch(_){                                               // offline, no file, not JSON: try again next time
    }finally{ this.busy = false; }
  },
  show(){ $('updateScreen').hidden = false; },
  later(){
    $('updateScreen').hidden = true;
    try{ localStorage.setItem(this.KEY, this.newer); }catch(_){}
  },
  // Save, then reload with the browser's (and the service worker's) kept copy of the page refreshed first, so the
  // reload really gets the new game and not the one already on the phone.
  async reload(){
    $('updateReload').disabled = true;
    save();
    try{
      const ask = fetch(location.href.split('#')[0], {cache: 'reload'});
      await Promise.race([ask, new Promise(ok => setTimeout(ok, 4000))]);
    }catch(_){}
    location.reload();
  },
};

$('updateReload').addEventListener('click', () => UPDATE.reload());
$('updateLater').addEventListener('click', () => UPDATE.later());
$('updateClose').addEventListener('click', () => UPDATE.later());
if(UPDATE.on()){
  setTimeout(() => UPDATE.check(), CFG.update.firstCheckSeconds * 1000);
  setInterval(() => { if(!document.hidden) UPDATE.check(); }, CFG.update.checkMinutes * 60000);
  document.addEventListener('visibilitychange', () => { if(!document.hidden) UPDATE.check(); });
  addEventListener('focus', () => UPDATE.check());
}
