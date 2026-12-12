import {CFG} from './00-settings.js';
// ===== THE LOW-POLY BLOB (a 3D take on the blue Worker sprite) =====
// A small low-poly model of the round blue Worker (the pointed ear on the left, the curled antenna on top, two eyes
// and a mouth), drawn by a tiny renderer of its own: flat-shaded faces in the sprite's blues, a dark outline round
// it, one art pixel per pixel (so it keeps the same pixel size as all the other art). It turns to face any way and
// hops as it walks. Used for the hunter in the Hunting grounds.
// BLOB3D.pic(angle, pose) gives a canvas: angle is which way it faces as seen by the camera (0: facing you, π/2:
// facing right); pose: {hop: 0..1 (the hop's height), squash (1: none), lean (forward tilt), crown (the raid
// crown on), size (bigger, with more pixels: never scaled up, so its pixels stay the size of all the others),
// flat (one flat blue, no shading: the outline, eyes and antenna stay), tint (another colour instead of the blues: a
// name in BLOB3D.TINTS, e.g. the lake's boat rowers), face (which of the Workers' faces: CFG.workerSprite.faces;
// left out: the miner's own, open eyes and a smile)}.
// The face is your eyes and mouth: each of their pixels a little tile on the front of the body, in their colours
// (read from the face pictures once they've loaded). Pictures are kept, so each pose is drawn once.

export const BLOB3D = (() => {
  const W0 = 32, H0 = 34, PITCH = 0.3;   // (the canvas at size 1, its feet 2 pixels up from the bottom; seen from a little above)
  const C = {light: [86, 140, 232], base: [40, 92, 196], mid: [32, 76, 166], dark: [26, 62, 136], line: [20, 52, 100], gold: [255, 216, 74], goldD: [196, 140, 34]};
  const MINER_FACE = 1 * 6 + 0;   // (the miner's face: the 2nd eyes, the 1st mouth)
  // Other colours (tint): each the body's main colour; its lighter, darker and outline shades are worked out from it.
  const TINTS = {green: [52, 150, 70], red: [196, 56, 52], orange: [222, 120, 36], purple: [128, 72, 186], teal: [32, 150, 150], pink: [214, 92, 150], yellow: [214, 176, 40], brown: [140, 92, 52]};
  const shade = (c, m) => c.map(v => Math.max(0, Math.min(255, Math.round(v * m))));
  const palette = tint => { const b = TINTS[tint]; return b ? {...C, light: shade(b, 1.45), base: b, mid: shade(b, 0.82), dark: shade(b, 0.66), line: shade(b, 0.45)} : C; };

  // ---- The model (y up, the face toward +z; one unit is one art pixel) ----
  const tris = [];   // {p: [a, b, c], col: 'body' | 'gold' | [r, g, b] (a face pixel), two: two-sided}
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // A face, turned so it faces away from "inside" (and dropped if it has no size).
  const face = (a, b, c, col, inside, two = false) => {
    const n = cross(sub(b, a), sub(c, a)); if(Math.hypot(...n) < 1e-6) return;
    const mid = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
    tris.push({p: dot(n, sub(mid, inside)) < 0 ? [a, c, b] : [a, b, c], col, two});
  };
  // The body: rings from the top down (height, radius), every other ring turned half a step for the faceted look.
  // Widest a little below the middle, coming to a rounder point at the bottom, like the sprite.
  const rings = [[10.5, 0], [7.6, 6.4], [2.6, 9.4], [-3.4, 9.3], [-7.9, 5.9], [-10.5, 0]], SEG = 8;
  const ring = rings.map(([y, r], i) => Array.from({length: SEG}, (_, k) => { const a = (k + (i % 2) * 0.5) / SEG * Math.PI * 2; return [Math.sin(a) * r, y, Math.cos(a) * r * 0.92]; }));
  for(let i = 0; i < rings.length - 1; i++) for(let k = 0; k < SEG; k++){
    const a = ring[i][k], b = ring[i][(k + 1) % SEG], c = ring[i + 1][k], d = ring[i + 1][(k + 1) % SEG];
    face(a, c, d, 'body', [0, 0, 0]); face(a, d, b, 'body', [0, 0, 0]);
  }
  // Where the body's surface is in front, at (x, y): for putting the face on.
  const radiusAt = y => { for(let i = 0; i < rings.length - 1; i++){ const [y0, r0] = rings[i], [y1, r1] = rings[i + 1]; if(y <= y0 && y >= y1) return r0 + (r1 - r0) * (y0 - y) / (y0 - y1); } return 0; };
  const front = (x, y) => Math.sqrt(Math.max(0, radiusAt(y) ** 2 - x * x)) * 0.92 * 0.97 + 0.35;
  // The ear: a four-sided point sticking up and out on the left.
  { const tip = [-10.4, 10.6, 0.6], base = [-6.4, 5.6, 0.3], ax = sub(tip, base), l = Math.hypot(...ax), u = [-ax[1] / l * 2.4, ax[0] / l * 2.4, 0], w = [0, 0, 2.4];
    const cs = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([s, t]) => [base[0] + u[0] * s + w[0] * t, base[1] + u[1] * s + w[1] * t, base[2] + u[2] * s + w[2] * t]);
    for(let k = 0; k < 4; k++) face(tip, cs[k], cs[(k + 1) % 4], 'body', [base[0] + ax[0] * 0.3, base[1] + ax[1] * 0.3, 0]); }
  const body = tris.splice(0);   // (the body and ear: the same for everyone; each face is added to it, below)
  // A face (8 × 10, as on the sprite: eyes in rows 3-6, the mouth in rows 8-9), each pixel a little square just in
  // front of the surface: one unit (one art pixel, as on the sprite), row 0 at 3 up from the middle, so the eyes sit
  // just below the middle and the mouth under them; a little darker than on the sprite, so they still show on the lighter, shaded body. Kept per face; null
  // until its picture has loaded.
  const faces = new Map(), FACE_PX = 1, FACE_DARK = 0.6;
  const faceTris = n => {
    if(faces.has(n)) return faces.get(n);
    const src = CFG.workerSprite.faces[n]; if(!src) return [];
    const img = faceTris.imgs?.[n] || ((faceTris.imgs ||= {})[n] = Object.assign(new Image(), {src}));
    if(!img.complete || !img.naturalWidth) return null;
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data;
    for(let r = 0; r < c.height; r++) for(let k = 0; k < c.width; k++){
      const i = (r * c.width + k) * 4; if(!d[i + 3]) continue;
      const x0 = (k - c.width / 2) * FACE_PX, x1 = x0 + FACE_PX, y0 = 3 - r * FACE_PX, y1 = y0 - FACE_PX;
      const p = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => [x, y, front(x, y)]), col = shade([d[i], d[i + 1], d[i + 2]], FACE_DARK);
      face(p[0], p[1], p[2], col, [0, 0, 0]); face(p[0], p[2], p[3], col, [0, 0, 0]);
    }
    const out = tris.splice(0); faces.set(n, out); return out;
  };
  // The curled antenna on top (drawn as a line), rising from the back right and hooking over.
  const antenna = [[4.6, 7.4, -2.4], [6.4, 9.2, -2.6], [7.4, 11.2, -2.6], [7.2, 13, -2.2], [6, 14.1, -1.8], [4.6, 13.6, -1.4]];
  // The raid crown: a gold band with five points, sitting on top.
  const crown = []; { const R = 3.4, y0 = 9.3, y1 = 10.8, y2 = 12.8, N = 10;
    const at = (k, y, r = R) => { const a = k / N * Math.PI * 2; return [Math.sin(a) * r, y, Math.cos(a) * r * 0.92]; };
    for(let k = 0; k < N; k++){ crown.push({p: [at(k, y0), at(k + 1, y0), at(k + 1, y1)], col: 'gold'}, {p: [at(k, y0), at(k + 1, y1), at(k, y1)], col: 'gold'}); if(k % 2 === 0) crown.push({p: [at(k, y1), at(k + 1, y2, R * 0.9), at(k + 2, y1)], col: 'gold'}); } }

  // ---- The renderer: turn, tilt, flat-shade, depth-test, outline ----
  const L = (() => { const v = [-0.45, 0.8, 0.45], l = Math.hypot(...v); return v.map(x => x / l); })();   // (light from above, front left)
  const cache = new Map();
  function render(angle, pose){
    const {hop = 0, squash = 1, lean = 0, crown: crowned = false, size = 1, flat = false, tint = null, faceTris: ft = []} = pose, C = palette(tint);
    const W = Math.ceil(W0 * size), H = Math.ceil(H0 * size), CX = Math.round(W / 2), GROUND = H - 2;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), img = g.createImageData(W, H), px = img.data, zb = new Float32Array(W * H).fill(Infinity);
    const ca = Math.cos(angle), sa = Math.sin(angle), cl = Math.cos(lean), sl = Math.sin(lean), cp = Math.cos(PITCH), sp = Math.sin(PITCH), wide = 1 / Math.sqrt(squash);
    // Model to world: squash (from the feet), lean forward, turn. World to screen: seen from a little above.
    const toWorld = ([x, y, z]) => {
      y = ((y + 10.5) * squash - 10.5) * size; x *= wide * size; z *= wide * size;
      const y1 = y * cl - z * sl, z1 = y * sl + z * cl;               // (leaning: the top tips toward its face)
      return [x * ca + z1 * sa, y1, -x * sa + z1 * ca];
    };
    const feet = -10.5 * size * cp;
    const toScreen = ([x, y, z]) => [CX + x, GROUND - hop - ((y * cp - z * sp) - feet), -y * sp - z * cp];
    const view = [0, sp, cp];
    const put = (x, y, z, rgb) => { if(x < 0 || y < 0 || x >= W || y >= H) return; const i = y * W + x; if(z >= zb[i]) return; zb[i] = z; px[i * 4] = rgb[0]; px[i * 4 + 1] = rgb[1]; px[i * 4 + 2] = rgb[2]; px[i * 4 + 3] = 255; };
    for(const t of [...body, ...ft, ...(crowned ? crown : [])]){
      const w = t.p.map(toWorld), n0 = cross(sub(w[1], w[0]), sub(w[2], w[0])), nl = Math.hypot(...n0); if(nl < 1e-6) continue;
      let n = n0.map(v => v / nl);
      if(dot(n, view) <= 0){ if(!t.two && t.col !== 'gold') continue; n = n.map(v => -v); }   // (facing away: hidden)
      const isFace = Array.isArray(t.col), b = dot(n, L);
      const rgb = isFace ? t.col : t.col === 'gold' ? (flat || b > 0.3 ? C.gold : C.goldD) : flat ? C.base : b > 0.8 ? C.light : b > 0.2 ? C.base : b > -0.25 ? C.mid : C.dark;
      const s = w.map(toScreen), bias = isFace ? -0.3 : 0;
      const x0 = Math.max(0, Math.floor(Math.min(s[0][0], s[1][0], s[2][0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(s[0][0], s[1][0], s[2][0])));
      const y0 = Math.max(0, Math.floor(Math.min(s[0][1], s[1][1], s[2][1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(s[0][1], s[1][1], s[2][1])));
      const area = (s[1][0] - s[0][0]) * (s[2][1] - s[0][1]) - (s[2][0] - s[0][0]) * (s[1][1] - s[0][1]); if(Math.abs(area) < 1e-6) continue;
      for(let y = y0; y <= y1; y++) for(let x = x0; x <= x1; x++){
        const qx = x + 0.5, qy = y + 0.5;
        const w0 = ((s[1][0] - qx) * (s[2][1] - qy) - (s[2][0] - qx) * (s[1][1] - qy)) / area, w1 = ((s[2][0] - qx) * (s[0][1] - qy) - (s[0][0] - qx) * (s[2][1] - qy)) / area, w2 = 1 - w0 - w1;
        if(w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
        put(x, y, w0 * s[0][2] + w1 * s[1][2] + w2 * s[2][2] + bias, rgb);
      }
    }
    // The antenna: a line, one pixel wide, depth-tested like the rest.
    const as = antenna.map(toWorld).map(toScreen);
    for(let k = 1; k < as.length; k++){ const [a, b] = [as[k - 1], as[k]], n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]))));
      for(let j = 0; j <= n; j++){ const u = j / n, x = Math.floor(a[0] + (b[0] - a[0]) * u), y = Math.floor(a[1] + (b[1] - a[1]) * u), z = a[2] + (b[2] - a[2]) * u - 0.2;
        for(let tx = 0; tx < Math.max(1, Math.round(size)); tx++) put(x + tx, y, z, C.line); } }   // (thicker when bigger)
    // The outline: every empty pixel touching the model turns dark blue (like the sprite's edge).
    const solid = i => px[i * 4 + 3] === 255, edge = [];
    for(let y = 0; y < H; y++) for(let x = 0; x < W; x++){ const i = y * W + x; if(solid(i)) continue;
      if((x > 0 && solid(i - 1)) || (x < W - 1 && solid(i + 1)) || (y > 0 && solid(i - W)) || (y < H - 1 && solid(i + W))) edge.push(i); }
    for(const i of edge){ px[i * 4] = C.line[0]; px[i * 4 + 1] = C.line[1]; px[i * 4 + 2] = C.line[2]; px[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
    return cv;
  }
  const TURNS = 48;   // (how many ways it can face: kept pictures)
  return {
    W: W0, H: H0, TINTS: Object.keys(TINTS),
    pic(angle, pose = {}){
      const k = ((Math.round(angle / (Math.PI * 2) * TURNS) % TURNS) + TURNS) % TURNS;
      const size = Math.round((pose.size || 1) * 8) / 8;   // (in eighths, so few pictures are kept)
      const faceN = pose.face ?? MINER_FACE, ft = faceTris(faceN);   // (null: its face picture is still loading)
      const key = `${k}|${Math.round((pose.hop || 0) * 4)}|${Math.round((pose.squash || 1) * 20)}|${Math.round((pose.lean || 0) * 10)}|${pose.crown ? 1 : 0}|${size}|${pose.flat ? 1 : 0}|${pose.tint || ''}|${faceN}`;
      let c = cache.get(key);
      if(!c){ c = render(k / TURNS * Math.PI * 2, {...pose, size, faceTris: ft || [], hop: Math.round((pose.hop || 0) * 4) / 4 * 3 * size, squash: Math.round((pose.squash || 1) * 20) / 20, lean: Math.round((pose.lean || 0) * 10) / 10});
        if(ft) cache.set(key, c); }                          // (kept once it has its face)
      return c;
    },
  };
})();
