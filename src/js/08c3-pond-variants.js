import {CFG} from './00-settings.js';
import {S, fmt} from './01-basics.js';
import {POND} from './08c-pond.js';
import {INBOX} from './12i-inbox.js';
// ===== RARE FISH (added to POND): shiny and sparkling ones =====
// Every fish now and then comes up shiny (its colours turned a little round the colour wheel) or, rarer still,
// sparkling (the game's sparkles, CFG.sparkle, twinkling on it). Numbers: CFG.fishing.variants.
// Saved: S.fishVariants {shiny: {kind id: how many}, sparkle: {...}} (the fish itself goes to the Inventory as usual).

Object.assign(POND, {
  forceVariant: null,   // (tests: the next catch's look)
  variants(){ return this.P().variants; },
  variantCount(v, id){ return S.fishVariants?.[v]?.[id] || 0; },
  // A catch's look: null (as usual), 'shiny' or 'sparkle'. The rarest is tried first.
  rollVariant(){
    const V = this.variants(), f = this.forceVariant; this.forceVariant = null;
    if(f) return f;
    if(Math.random() < V.sparkle.chance) return 'sparkle';
    return Math.random() < V.shiny.chance ? 'shiny' : null;
  },
  // Caught one: counted, tickets, a line for the card and a letter in the Inbox.
  gotVariant(v, k){
    const V = this.variants()[v], all = (S.fishVariants ||= {})[v] ||= {}, first = !all[k.id];
    all[k.id] = (all[k.id] || 0) + 1;
    this.giveTickets(V.tickets, V.name.toLowerCase() + ' fish');
    INBOX.add(`${V.name} ${k.name}!`, `A very rare one (about 1 in ${fmt(Math.round(1 / V.chance))})${first ? ': new in your log' : ''}`, this.variantItem(k, v));
    return `${V.name}! A very rare ${k.name.toLowerCase()}${first ? ' (new in your log)' : ''}`;
  },
  // The shiny picture of kind k (a canvas; null until its picture has loaded): every pixel's colour turned hue
  // degrees round the colour wheel and made a little more colourful.
  shinyCanvas(k){
    const key = 'shiny_' + k.id; if(this.pics[key]) return this.pics[key];
    const img = this.pic('fish_' + k.id, k.icon); if(!img.complete || !img.naturalWidth) return null;
    const V = this.variants().shiny, w = img.naturalWidth, h = img.naturalHeight, c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, w, h), p = d.data;
    for(let i = 0; i < p.length; i += 4){ if(!p[i + 3]) continue; const [r, gg, b] = this.turnHue(p[i], p[i + 1], p[i + 2], V.hue, V.sat); p[i] = r; p[i + 1] = gg; p[i + 2] = b; }
    g.putImageData(d, 0, 0);
    return this.pics[key] = c;
  },
  turnHue(r, g, b, deg, sat){
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0;
    if(mx !== mn){ const dd = mx - mn; s = l > 0.5 ? dd / (2 - mx - mn) : dd / (mx + mn);
      h = mx === r ? (g - b) / dd + (g < b ? 6 : 0) : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4; h /= 6; }
    h = (h + deg / 360) % 1; s = Math.min(1, s * sat);
    if(!s) return [l * 255, l * 255, l * 255].map(Math.round);
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s, pp = 2 * l - q;
    const f = t => { t = (t + 1) % 1; return t < 1 / 6 ? pp + (q - pp) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? pp + (q - pp) * (2 / 3 - t) * 6 : pp; };
    return [f(h + 1 / 3), f(h), f(h - 1 / 3)].map(x => Math.round(x * 255));
  },
  // Kind k as an item for a window (its picture: the shiny one, or with sparkle: 1 for the sparkles).
  variantItem(k, v){
    if(v === 'sparkle') return {...k, sparkle: 1};
    const c = v === 'shiny' && this.shinyCanvas(k); if(!c) return k;
    return {...k, icon: this.pics['shinyUrl_' + k.id] ||= c.toDataURL()};
  },
  // Sparkles on a canvas picture (the showcase): one starts every CFG.sparkle.every seconds on a pixel of it, plays
  // its frames while falling, as in the windows. s keeps them; (x, y): the picture's corner, k: its pixel size.
  drawSparkles(g, s, img, x, y, k){
    const C = CFG.sparkle, now = performance.now(), life = C.frames.length * C.frameMs, frames = C.frames.map((src, i) => this.pic('spark' + i, src));
    if(!frames.every(f => f.complete)) return;
    if(!s.spots){ const c = document.createElement('canvas'), w = img.width, h = img.height; c.width = w; c.height = h; const cg = c.getContext('2d'); cg.drawImage(img, 0, 0);
      const d = cg.getImageData(0, 0, w, h).data; s.spots = []; for(let yy = 0; yy < h; yy++) for(let xx = 0; xx < w; xx++) if(d[(yy * w + xx) * 4 + 3]) s.spots.push([xx, yy]); s.sparks = []; s.nextSpark = 0; }
    if(!s.spots.length) return;
    if(now >= s.nextSpark){ s.nextSpark = now + C.every * 1000; s.sparks.push({p: s.spots[Math.floor(Math.random() * s.spots.length)], born: now}); }
    s.sparks = s.sparks.filter(sp => now - sp.born < life);
    for(const sp of s.sparks){ const t = now - sp.born, f = frames[Math.min(frames.length - 1, Math.floor(t / C.frameMs))], fall = Math.floor(t / life * (C.fall + 1));
      g.drawImage(f, Math.round(x + (sp.p[0] - (f.width >> 1)) * k), Math.round(y + (sp.p[1] - (f.height >> 1) + fall) * k), f.width * k, f.height * k); }
  },
  // The fish log: a kind's rare looks, for its page (seen: the picture and how many; not yet: a dark one).
  variantHtml(k){
    return Object.entries(this.variants()).map(([v, V]) => { const n = this.variantCount(v, k.id), it = n ? this.variantItem(k, v) : k;
      return `<span class="fpvar"><img alt="" class="${n ? '' : 'unseen'}${n && v === 'sparkle' ? ' fpspark' : ''}" src="${it.icon}" style="width:calc(${k.iconW || 11}*var(--sp));height:calc(${k.iconH || 11}*var(--sp))"><small>${n ? `${V.name} ×${fmt(n)}` : `${V.name}: ???`}</small></span>`; }).join('');
  },
  anyVariant(id){ return Object.keys(this.variants()).some(v => this.variantCount(v, id)); },
});
