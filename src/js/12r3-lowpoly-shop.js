// ===== THE LOW-POLY SHOP (the fishing shop's hut in real 3D) =====
// The fishing shop's picture (POND.shopPic) built as a small low-poly model: a plank hut with a red shingled roof,
// the fish sign over the door, two windows, the door with its gold knob (all on the front), a window on each end.
// It's drawn as real 3D into the lake's picture every frame (each face's picture laid onto it, flat-shaded by the
// sun, outlined), so it turns smoothly as you walk round it.
// SHOP3D.draw(g, toCam, toScreen, opt): toCam(x, y, z) takes a model point (units; y up, the door's side +z) to
// the camera's space ([across, up, ahead]); toScreen([across, up, ahead]) to the screen ({x, y} or null); opt.world
// turns a model direction to the lake's (for the sun's shading); opt.glow: only the windows, lit (drawn over the
// darkness after dark), at opt.alpha. Gives back the box it covers on screen.
// SHOP3D.UNIT: how many lake units one model unit is (the sprite is 32 units wide at its old scale).

// ---- Shared: building a model's faces (each with its picture) and drawing it in real 3D ----
const RES = 2;   // (texture pixels to a model unit)
const LIT = {glass: '#8ac8e8', lit: '#ffd88c', litMid: '#ffe8a8', line: '#2a1608'};
  // A face's picture: paint(u, v) over u0..u1, v0..v1 (v up), RES pixels to a unit; and its lit windows (any
  // window-glass pixel, warm), if it has windows.
const texture = (paint, u0, u1, v0, v1) => {
    const w = Math.max(1, Math.round((u1 - u0) * RES)), h = Math.max(1, Math.round((v1 - v0) * RES));
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    const gl = document.createElement('canvas'); gl.width = w; gl.height = h; const gg = gl.getContext('2d'); let lit = false;
    const at = (x, y) => paint(u0 + (x + 0.5) / RES, v1 - (y + 0.5) / RES);
    for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){
      const col = at(x, y); g.fillStyle = col; g.fillRect(x, y, 1, 1);
      if(col === LIT.glass){ lit = true; gg.fillStyle = at(x - 1, y) === LIT.glass && at(x + 1, y) === LIT.glass && at(x, y - 1) === LIT.glass && at(x, y + 1) === LIT.glass ? LIT.litMid : LIT.lit; gg.fillRect(x, y, 1, 1); }
    }
    return {c, glow: lit ? gl : null, u0, v1};
  };
const SUN = (() => { const v = [-0.45, 0.8, 0.45], l = Math.hypot(...v); return v.map(x => x / l); })();
  // One triangle of a face's picture onto the screen: the picture turned and stretched to fit (no smoothing: crisp
  // pixels), cut to the triangle (a hair bigger, so neighbours meet without gaps).
const tri = (g, img, s, t) => {
    const [a, b, c] = s, [ta, tb, tc] = t, cx = (a.x + b.x + c.x) / 3, cy = (a.y + b.y + c.y) / 3, grow = q => { const dx = q.x - cx, dy = q.y - cy, l = Math.hypot(dx, dy) || 1; return [q.x + dx / l * 0.6, q.y + dy / l * 0.6]; };
    const den = (tb[0] - ta[0]) * (tc[1] - ta[1]) - (tc[0] - ta[0]) * (tb[1] - ta[1]); if(Math.abs(den) < 1e-9) return;
    const m11 = ((b.x - a.x) * (tc[1] - ta[1]) - (c.x - a.x) * (tb[1] - ta[1])) / den, m12 = ((c.x - a.x) * (tb[0] - ta[0]) - (b.x - a.x) * (tc[0] - ta[0])) / den;
    const m21 = ((b.y - a.y) * (tc[1] - ta[1]) - (c.y - a.y) * (tb[1] - ta[1])) / den, m22 = ((c.y - a.y) * (tb[0] - ta[0]) - (b.y - a.y) * (tc[0] - ta[0])) / den;
    g.save(); g.beginPath(); const A = grow(a), B = grow(b), C = grow(c); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.lineTo(C[0], C[1]); g.closePath(); g.clip();
    g.transform(m11, m21, m12, m22, a.x - m11 * ta[0] - m12 * ta[1], a.y - m21 * ta[0] - m22 * ta[1]);
    g.drawImage(img, 0, 0); g.restore();
  };
// A face cut into n × n pieces (a quad; a triangle into n² smaller triangles), each corner put on the screen afresh,
// so each piece's stretch is nearly right.
const pieces = (g, img, pts, tp, toCam, toScreen, n) => {
  const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  if(pts.length === 4){
    const P = [], T = [];
    for(let j = 0; j <= n; j++) for(let i = 0; i <= n; i++){ const u = i / n, v = j / n;
      P.push(lerp(lerp(pts[0], pts[1], u), lerp(pts[3], pts[2], u), v)); T.push(lerp(lerp(tp[0], tp[1], u), lerp(tp[3], tp[2], u), v)); }
    const S = P.map(q => toScreen(toCam(...q))), at = (i, j) => j * (n + 1) + i;
    for(let j = 0; j < n; j++) for(let i = 0; i < n; i++){
      const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1); if(!S[a] || !S[b] || !S[c] || !S[d]) continue;
      tri(g, img, [S[a], S[b], S[c]], [T[a], T[b], T[c]]); tri(g, img, [S[a], S[c], S[d]], [T[a], T[c], T[d]]); }
  } else {
    // (a triangle: rows of small triangles between its sides)
    const pt = (i, j) => { const u = i / n, v = j / n; return [pts[0].map((x, k) => x + (pts[1][k] - x) * u + (pts[2][k] - x) * v), tp[0].map((x, k) => x + (tp[1][k] - x) * u + (tp[2][k] - x) * v)]; };
    const cache = new Map(), get = (i, j) => { const k = i * 64 + j; let r = cache.get(k); if(!r){ const [q, t] = pt(i, j); r = [toScreen(toCam(...q)), t]; cache.set(k, r); } return r; };
    for(let j = 0; j < n; j++) for(let i = 0; i < n - j; i++){
      const A = get(i, j), B = get(i + 1, j), C = get(i, j + 1); if(A[0] && B[0] && C[0]) tri(g, img, [A[0], B[0], C[0]], [A[1], B[1], C[1]]);
      if(i + j < n - 1){ const D = get(i + 1, j + 1); if(B[0] && D[0] && C[0]) tri(g, img, [B[0], D[0], C[0]], [B[1], D[1], C[1]]); } }
  }
};
// A model from its faces ({pts, uvs, tex, out}): draw(g, toCam, toScreen, opt) as described above; opt.sort: faces
// back to front (for models of several parts; the hut's faces are drawn in their own order).
function makeModel(faces, UNIT, sortFaces = false){
  return {
    UNIT, faces,
    draw(g, toCam, toScreen, opt = {}){
      const was = g.imageSmoothingEnabled, alpha = g.globalAlpha; g.imageSmoothingEnabled = false;
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      const o = toCam(0, 0, 0);
      const list = sortFaces ? faces.map(f => [f, f.pts.reduce((m, q) => m + toCam(...q)[2], 0) / f.pts.length]).sort((x, y) => y[1] - x[1]).map(x => x[0]) : faces;
      for(const f of list){
        if(opt.glow && !f.tex.glow) continue;
        const cam = f.pts.map(p => toCam(...p)), scr = cam.map(toScreen); if(scr.some(q => !q)) continue;
        // (facing away from the camera: hidden)
        const n0 = toCam(...f.out), n = [n0[0] - o[0], n0[1] - o[1], n0[2] - o[2]], mid = cam.reduce((m, q) => [m[0] + q[0] / cam.length, m[1] + q[1] / cam.length, m[2] + q[2] / cam.length], [0, 0, 0]);
        if(n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] >= 0) continue;
        const T = f.tex, tp = f.uvs.map(([u, v]) => [(u - T.u0) * RES, (T.v1 - v) * RES]), img = opt.glow ? T.glow : T.c;
        if(opt.glow) g.globalAlpha = opt.alpha ?? 1;
        // (the 2D canvas can only stretch a picture evenly, which bends it wrongly when a face is close or seen at a
        // slant: so such a face is cut into smaller pieces, each stretched on its own, more of them the more it'd bend)
        const zs = cam.map(q => q[2]), ratio = Math.max(...zs) / Math.max(1e-3, Math.min(...zs)), span = Math.max(...scr.map(q => q.x)) - Math.min(...scr.map(q => q.x)) + Math.max(...scr.map(q => q.y)) - Math.min(...scr.map(q => q.y));
        const cuts = span < 14 ? 1 : Math.min(6, Math.max(1, Math.ceil((ratio - 1) * 10 + span / 90)));
        if(cuts === 1){ tri(g, img, [scr[0], scr[1], scr[2]], [tp[0], tp[1], tp[2]]); if(scr[3]) tri(g, img, [scr[0], scr[2], scr[3]], [tp[0], tp[2], tp[3]]); }
        else pieces(g, img, f.pts, tp, toCam, toScreen, cuts);
        if(!opt.glow){
          // (flat shading by the sun (turning with the hut), then the edges outlined)
          const wn = opt.world ? opt.world(f.out) : f.out, lum = wn[0] * SUN[0] + wn[1] * SUN[1] + wn[2] * SUN[2];
          g.beginPath(); g.moveTo(scr[0].x, scr[0].y); for(let i = 1; i < scr.length; i++) g.lineTo(scr[i].x, scr[i].y); g.closePath();
          if(lum < 0.55){ g.fillStyle = `rgba(20,10,4,${Math.min(0.42, (0.55 - lum) * 0.42)})`; g.fill(); } else if(lum > 0.75){ g.fillStyle = `rgba(255,236,200,${Math.min(0.12, (lum - 0.75) * 0.4)})`; g.fill(); }
          g.strokeStyle = LIT.line; g.lineWidth = 1; g.stroke();
        }
        for(const q of scr){ if(q.x < x0) x0 = q.x; if(q.y < y0) y0 = q.y; if(q.x > x1) x1 = q.x; if(q.y > y1) y1 = q.y; }
      }
      g.imageSmoothingEnabled = was; g.globalAlpha = alpha;
      return x1 < x0 ? null : {x0: Math.floor(x0), y0: Math.floor(y0), x1: Math.ceil(x1), y1: Math.ceil(y1)};
    },
  };
}

export const SHOP3D = (() => {
  const UNIT = 2.4;
  const P = {O: '#2a1608', R: '#8a3a2a', r: '#74301f', W: '#9a6a38', w: '#86592e', Y: '#e8d8a0', B: '#3a8ad8', F: '#e8a820', G: '#8ac8e8', D: '#5a3a1a', K: '#ffd84a', post: '#6a4420', lit: '#ffd88c', litMid: '#ffe8a8'};
  // The hut: walls x -14..14, z -9..9, 17 high; a gable roof over it, overhanging a little.
  const X = 14, Z = 9, HW = 17, EAVE = 16.4, RIDGE = 24, OX = 15.6, OZ = 10.4;
  const inRect = (u, v, x0, x1, y0, y1) => u >= x0 && u < x1 && v >= y0 && v < y1;
  const framed = (u, v, x0, x1, y0, y1, inner) => inRect(u, v, x0, x1, y0, y1) ? (inRect(u, v, x0 + 0.8, x1 - 0.8, y0 + 0.8, y1 - 0.8) ? inner : P.O) : null;
  const planks = (u, v) => Math.floor(v / 2) % 2 ? P.w : P.W;
  const front = (u, v) => {
    if(inRect(u, v, -2.6, 2.6, 0, 8.6)){ if(!inRect(u, v, -1.8, 1.8, 0, 7.8)) return P.O; return inRect(u, v, 0.6, 1.4, 3.6, 4.6) ? P.K : P.D; }
    const win = framed(u, v, -11.5, -6.5, 4.5, 9.5, P.G) || framed(u, v, 6.5, 11.5, 4.5, 9.5, P.G); if(win) return win;
    if(inRect(u, v, -5.5, 5.5, 9.4, 14.6)){
      if(!inRect(u, v, -4.7, 4.7, 10.2, 13.8)) return P.Y;
      const fx = (u + 0.6) / 2.8, fy = (v - 12) / 1.3, body = fx * fx + fy * fy < 1, tail = u > 1.8 && u < 3.6 && Math.abs(v - 12) < (u - 1.8) * 0.75;
      return body || tail ? P.F : P.B; }
    return Math.abs(u) > X - 0.8 ? P.post : planks(u, v);
  };
  const side = (u, v) => framed(u, v, -3, 3, 5, 10, P.G) || (Math.abs(u) > Z - 0.8 && v < HW ? P.post : planks(u, v));
  const back = (u, v) => Math.abs(u) > X - 0.8 ? P.post : planks(u, v);
  const shingles = (u, v) => Math.floor(v / 1.6) % 2 ? P.r : P.R;
  // The faces: corners (model points, in order round the face), each corner's (u, v) on the face's picture, the
  // picture, and which way is out. Drawn in this order (walls, then the roof over them).
  const faces = [], face = (pts, uvs, tex, out) => faces.push({pts, uvs, tex, out});
  { const t = texture(front, -X, X, 0, HW); face([[-X, 0, Z], [X, 0, Z], [X, HW, Z], [-X, HW, Z]], [[-X, 0], [X, 0], [X, HW], [-X, HW]], t, [0, 0, 1]); }
  { const t = texture(back, -X, X, 0, HW); face([[X, 0, -Z], [-X, 0, -Z], [-X, HW, -Z], [X, HW, -Z]], [[X, 0], [-X, 0], [-X, HW], [X, HW]], t, [0, 0, -1]); }
  for(const s of [-1, 1]){ const t = texture(side, -Z, Z, 0, RIDGE);   // (an end wall with its gable: the wall, then the triangle up to the ridge)
    face([[s * X, 0, -s * Z], [s * X, 0, s * Z], [s * X, HW, s * Z], [s * X, HW, -s * Z]], [[-Z, 0], [Z, 0], [Z, HW], [-Z, HW]], t, [s, 0, 0]);
    face([[s * X, HW, -s * Z], [s * X, HW, s * Z], [s * X, RIDGE - 0.6, 0]], [[-Z, HW], [Z, HW], [0, RIDGE - 0.6]], t, [s, 0, 0]); }
  const slope = Math.hypot(RIDGE - EAVE, OZ), roofT = texture(shingles, -OX, OX, 0, slope), edgeT = texture(() => P.r, 0, 1, 0, 1), underT = texture(() => P.D, 0, 1, 0, 1);
  for(const s of [-1, 1]){
    const ny = OZ / slope, nz = (RIDGE - EAVE) / slope;
    face([[-OX, EAVE - 0.9, s * OZ], [OX, EAVE - 0.9, s * OZ], [OX, RIDGE - 0.9, 0], [-OX, RIDGE - 0.9, 0]], [[0, 0], [1, 0], [1, 1], [0, 1]], underT, [0, -ny, -s * nz]);   // (underneath)
    face([[-OX, EAVE - 0.9, s * OZ], [OX, EAVE - 0.9, s * OZ], [OX, EAVE, s * OZ], [-OX, EAVE, s * OZ]], [[0, 0], [1, 0], [1, 1], [0, 1]], edgeT, [0, 0, s]);   // (the eave's edge)
    face([[-OX, EAVE, s * OZ], [OX, EAVE, s * OZ], [OX, RIDGE, 0], [-OX, RIDGE, 0]], [[-OX, 0], [OX, 0], [OX, slope], [-OX, slope]], roofT, [0, ny, s * nz]);   // (the top)
  }
  return makeModel(faces, UNIT);
})();

// ===== THE LOW-POLY BENCH (the bench by the water, in real 3D like the hut) =====
// A wooden park bench: three seat planks, two back planks on posts, four legs; its front (+z) faces the water.
// Drawn the same way as the hut (BENCH3D.draw), its parts sorted back to front.
export const BENCH3D = (() => {
  const UNIT = 1.6, P = {W: '#9a6a38', w: '#86592e', L: '#b8844a', D: '#6a4420'};
  const faces = [];
  const grain = (a, b) => (u, v) => (Math.floor(u * 1.5) % 5 === 0 ? b : a);
  // A box from (x0, y0, z0) to (x1, y1, z1), every side but the bottom; paint: its colour pattern.
  const box = (x0, x1, y0, y1, z0, z1, paint) => {
    const t = texture(paint, 0, Math.max(x1 - x0, z1 - z0, 1), 0, Math.max(y1 - y0, z1 - z0, 1)), W = x1 - x0, H = y1 - y0, Dp = z1 - z0;
    const F = (pts, uvs, out) => faces.push({pts, uvs, tex: t, out});
    F([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [[0, 0], [W, 0], [W, H], [0, H]], [0, 0, 1]);
    F([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [[0, 0], [W, 0], [W, H], [0, H]], [0, 0, -1]);
    F([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [[0, 0], [Dp, 0], [Dp, H], [0, H]], [1, 0, 0]);
    F([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [[0, 0], [Dp, 0], [Dp, H], [0, H]], [-1, 0, 0]);
    F([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [[0, 0], [W, 0], [W, Dp], [0, Dp]], [0, 1, 0]);
  };
  // (legs, then the seat's planks with gaps, the back's posts and planks)
  for(const x of [-7, 6]) for(const z of [-2.2, 1.6]) box(x, x + 1, 0, 4.6, z, z + 0.8, () => P.D);
  for(const [z0, z1] of [[-2.4, -0.9], [-0.7, 0.8], [1, 2.5]]) box(-8.5, 8.5, 4.6, 5.4, z0, z1, grain(P.L, P.W));
  for(const x of [-7, 6]) box(x, x + 1, 5.4, 11, -2.6, -1.8, () => P.D);
  for(const [y0, y1] of [[6.6, 8], [8.6, 10]]) box(-8.5, 8.5, y0, y1, -2.4, -1.7, grain(P.W, P.w));
  return makeModel(faces, UNIT, true);
})();
