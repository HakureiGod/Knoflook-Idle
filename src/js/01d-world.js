import {CFG} from './00-settings.js';
import {S} from './01-basics.js';
// ===== THE WORLD'S CLOCK: TIME OF DAY, WEATHER AND SEASONS =====
// One clock for the whole game (numbers in CFG.forestWorld: day, dusk, weather, seasons, seasonDays). It runs every
// frame from the game loop, whichever window is open, and every area reads it: the forest, the lake (its fish moods
// and forecast), and the 3D views' light and haze. Saved in S.world (time: seconds into the game's days; weather:
// the kind now and how long it stays). Seasons follow the real date.
export const WORLD = {
  C: () => CFG.forestWorld,
  data(){
    // (a save from before the shared clock kept these in S.forestWorld)
    const W = S.world ||= {time: S.forestWorld?.time ?? 60, weather: S.forestWorld?.weather || {kind: 'clear', left: 90}};
    W.time ??= 60; W.weather ||= {kind: 'clear', left: 90}; return W;
  },
  wx: {rain: 0, wind: 0, fog: 0},   // how strong each weather is right now (0 to 1, changing smoothly)
  time(){ return this.data().time; },
  weather(){ return this.data().weather.kind; },   // 'clear', 'rain', 'wind', 'fog' or 'storm' (rain and wind together)

  // ----- Day and night -----
  // Where in the day it is: 0 to 1.
  dayPart(){ return (this.time() % this.C().day) / this.C().day; },
  // How dark it is: 0 (day) to 1 (night), with dusk and dawn in between.
  night(){
    const p = this.dayPart(), [d0, d1, n1, n0] = this.C().dusk;
    return p < d0 ? 0 : p < d1 ? (p - d0) / (d1 - d0) : p < n1 ? 1 : p < n0 ? 1 - (p - n1) / (n0 - n1) : 0;
  },
  // 'Day', 'Dusk', 'Night' or 'Dawn' (how dark it has to be to count as night: nightFrom; as dusk or dawn: duskFrom).
  phase(nightFrom = 0.8, duskFrom = 0.2){ const n = this.night(); return n > nightFrom ? 'Night' : n > duskFrom ? (this.dayPart() < 0.75 ? 'Dusk' : 'Dawn') : 'Day'; },
  // The colour everything is multiplied by: white by day, warm at dusk and dawn, blue at night; greyer in rain.
  light(){
    const n = this.night(), warm = Math.sin(Math.PI * n) * 0.55, N = [80, 92, 160], Wm = [255, 170, 120];
    let c = [0, 1, 2].map(k => 255 + (N[k] - 255) * n);
    c = c.map((v, k) => v + (Wm[k] - v) * warm * (1 - n * 0.5));
    const dim = 1 - this.wx.rain * 0.18 - this.wx.fog * 0.06;
    return c.map(v => Math.round(Math.max(0, Math.min(255, v * dim))));
  },
  // The colour of the distance (greyer in fog).
  haze(){ const f = this.wx.fog, H = [190, 214, 222], G = [205, 208, 212]; return H.map((v, k) => v + (G[k] - v) * f); },

  // ----- Seasons (by the real date: each lasts seasonDays days) -----
  season(){ const L = this.C().seasons; return L[Math.floor(Date.now() / (86400000 * this.C().seasonDays)) % L.length]; },

  // ----- Every frame -----
  step(dt){
    const D = this.data(), W = D.weather, C = this.C();
    D.time += dt;
    if((W.left -= dt) <= 0){
      const kinds = Object.entries(C.weather); let roll = Math.random() * kinds.reduce((n, [, w]) => n + w.weight, 0);
      const pick = kinds.find(([, w]) => (roll -= w.weight) < 0) || kinds[0];
      W.kind = pick[0]; W.left = pick[1].time[0] + Math.random() * (pick[1].time[1] - pick[1].time[0]);
    }
    for(const k of ['rain', 'wind', 'fog']){ const want = W.kind === k || (W.kind === 'storm' && k !== 'fog') ? 1 : 0; this.wx[k] += (want - this.wx[k]) * Math.min(1, dt / 4); }
  },
};
