import {CFG} from './00-settings.js';
// ===== DEV MODE: the switch, its own save slot and the settings tweaks =====
// The Dev tools (see DEV, 14b-dev.js) are opened from Settings with a password. Only a SHA-256 hash of the password
// (with a salt in front) is in the game, never the password itself.
//
// Dev mode plays on its own save slot (CFG.saveKey becomes 'knoflook-idle-dev'), so nothing done with the Dev tools
// can touch your real save: turning dev mode on copies your save into the slot (or starts a new game there), and
// turning it off goes back to your real save as you left it. Switching reloads the page, so everything starts
// cleanly on the other save.
//
// Everything the Dev tools remember (unlocked, on, tweaks, toggles, speeds) is kept in localStorage 'knoflook-dev',
// never in a save. Settings tweaks (CFG numbers changed) are put in here, before anything else reads them, and only
// in dev mode.
export const DEVMODE = {
  key: 'knoflook-dev',              // what the Dev tools remember (localStorage)
  slot: 'knoflook-idle-dev',        // the dev save slot
  realKey: CFG.saveKey,             // your real save
  salt: 'knoflook-dev|',
  hash: '2872dae60777c72190f090d2fab2f4edd2d5b492fcd64af72b7df18cf2213098',   // SHA-256 of salt + password
  st: {},                           // {unlocked, on, tweaks: {'boss.hp': 100}, toggles: {god: true}, speed, xp}
  on: false,                        // dev mode is on for this page (fixed until the page reloads)
  leaving: false,                   // switching slots: the page reloads, and nothing may be saved on the way out
  read(){ try{ this.st = JSON.parse(localStorage.getItem(this.key) || '{}') || {}; }catch(_){ this.st = {}; } return this.st; },
  write(){ try{ localStorage.setItem(this.key, JSON.stringify(this.st)); }catch(_){} },
  set(k, v){ this.st[k] = v; this.write(); },
  // A toggle (dev mode only).
  flag(id){ return this.on && !!this.st.toggles?.[id]; },
  // How fast the game runs (the game loop's seconds are multiplied by this) and the xp multiplier.
  speed(){ return this.on ? Math.min(8, Math.max(0.1, +this.st.speed || 1)) : 1; },
  xp(){ return this.on ? Math.max(0, +this.st.xp || 1) : 1; },

  // ----- CFG tweaks: 'boss.hp' -> CFG.boss.hp -----
  walk(path){
    const keys = path.split('.'); let o = CFG;
    for(const k of keys.slice(0, -1)){ if(o == null || typeof o !== 'object') return null; o = o[k]; }
    return o != null && typeof o === 'object' ? [o, keys[keys.length - 1]] : null;
  },
  get(path){ const w = this.walk(path); return w ? w[0][w[1]] : undefined; },
  // Change one setting (only a number or true/false, to the same kind). The first time, its own value is kept.
  tweak(path, v){
    const w = this.walk(path); if(!w) return false;
    const [o, k] = w, was = o[k];
    if(typeof was !== typeof v || !['number', 'boolean'].includes(typeof v) || (typeof v === 'number' && !isFinite(v))) return false;
    const T = this.st.tweaks ||= {}, O = this.st.originals ||= {};
    if(!(path in O)) O[path] = was;
    o[k] = v;
    if(v === O[path]){ delete T[path]; delete O[path]; } else T[path] = v;
    this.write(); return true;
  },
  // Put one setting (or every one) back as the game has it.
  untweak(path){
    const O = this.st.originals || {}, T = this.st.tweaks || {};
    for(const p of path ? [path] : Object.keys(T)){ const w = this.walk(p); if(w && p in O) w[0][w[1]] = O[p]; delete T[p]; delete O[p]; }
    this.write();
  },

  // At the start: dev mode on? Then the dev save slot and the tweaks.
  start(){
    this.read();
    this.on = !!(this.st.unlocked && this.st.on);
    if(!this.on) return;
    CFG.saveKey = this.slot;
    CFG.oldSaveKeys = [];           // (an empty dev slot must never take over a save kept under an old name)
    const T = this.st.tweaks || {}, O = this.st.originals ||= {};
    for(const [p, v] of Object.entries(T)){
      const w = this.walk(p);
      if(!w || typeof w[0][w[1]] !== typeof v){ delete T[p]; delete O[p]; continue; }   // (the setting is gone or changed kind)
      O[p] = w[0][w[1]];            // (the game's own value, as this version has it)
      w[0][w[1]] = v;
    }
  },
};
DEVMODE.start();
