import {S} from './01-basics.js';
import {ERRLOG} from './01c-areas.js';
// ===== THE LAKE ON THE GRAPHICS CHIP (WebGL2) =====
// The lake's ground, water, bank walls, bridges, distant hills and sky used to be worked out pixel by pixel in
// JavaScript every frame (POND.drawHills), which is too slow on phones. PONDGL does the very same thing on the
// graphics chip: a WebGL2 canvas under the lake's 2D canvas, one small program run for every pixel, walking out
// from the camera step by step (the same steps, POND.zSteps) until it meets the ground, then colouring it the same
// way (the same pictures: grass, water, the pit wall, the path and decor squares; the same waves, glints, shore
// shading, bridge shadows, haze, stars and night light). The 2D canvas on top keeps everything else (trees, boats,
// you, the hut, ripples, rain...), and JavaScript still works out, without any colours, how high the ground reaches
// in each column (POND.horizon) so hills can hide what's behind them.
// No WebGL2 (an old phone): PONDGL.ok stays false and the old way is used.

export const PONDGL = {
  ok: false, maxH: 0, gl: null, canvas: null, prog: null, u: {}, tex: {}, mapRef: null, ftRef: null, tileRef: {}, failed: false,
  // Set up once (the canvas sits right under the 2D one, the same size). False if it can't be done here.
  init(under){
    if(this.ok || this.failed) return this.ok;
    try {
      const c = document.createElement('canvas'); c.id = 'pondGL'; c.className = 'fcanvas pondgl';
      const gl = c.getContext('webgl2', {antialias: false, depth: false, stencil: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance'});
      if(!gl) throw new Error('no webgl2');
      const prog = this.program(gl, VERT, FRAG); if(!prog) throw new Error('shader');
      under.parentNode.insertBefore(c, under);
      Object.assign(this, {gl, canvas: c, prog, ok: true});
      gl.useProgram(prog);
      const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
      for(let i = 0; i < n; i++){ const a = gl.getActiveUniform(prog, i), name = a.name.replace(/\[0\]$/, ''); this.u[name] = gl.getUniformLocation(prog, a.name); }
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'pos'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      // (the phone took the graphics chip back, e.g. after switching apps: the old way from then on)
      c.addEventListener('webglcontextlost', e => { e.preventDefault(); this.ok = false; this.failed = true; c.remove(); ERRLOG.add('the graphics chip was taken back (switched to the old drawing)', 'lake'); });
      return true;
    } catch(e){ this.failed = true; ERRLOG.add(e, 'lake graphics chip'); return false; }
  },
  program(gl, vs, fs){
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if(!gl.getShaderParameter(s, gl.COMPILE_STATUS)){ console.warn(gl.getShaderInfoLog(s)); return null; } return s; };
    const v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, fs); if(!v || !f) return null;
    const p = gl.createProgram(); gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
    if(!gl.getProgramParameter(p, gl.LINK_STATUS)){ console.warn(gl.getProgramInfoLog(p)); return null; }
    return p;
  },
  // A texture from data: unit (which slot), w×h, float (one or four floats a pixel) or bytes (RGBA).
  texture(name, unit, w, h, data, kind){
    const gl = this.gl; let t = this.tex[name]; if(!t){ t = this.tex[name] = gl.createTexture(); }
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    if(kind === 'r32f') gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, w, h, 0, gl.RED, gl.FLOAT, data);
    else if(kind === 'rgba32f') gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, data);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    for(const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v);
    gl.uniform1i(this.u[name], unit);
  },
  bytes(px){ return new Uint8Array(px.buffer, px.byteOffset, px.byteLength); },   // (the game's packed pixels are already R, G, B, A in order)
  // The map's squares (what each is, how far from the shore, bridge decks, light), its heights, and its path and
  // decor squares' pictures (each different one once, side by side): sent again only when they change.
  sendMap(Mp, FT){
    if(this.mapRef !== Mp || this.mapLight !== Mp.light){
      const n = Mp.cols * Mp.rows, cell = new Float32Array(n * 4), maxD = Mp.max || 1;
      for(let i = 0; i < n; i++){ cell[i * 4] = Mp.grid[i]; cell[i * 4 + 1] = Math.min(1, (Mp.dist?.[i] || 0) / maxD); cell[i * 4 + 2] = Mp.deck?.[i] || 0; cell[i * 4 + 3] = Mp.light ? Mp.light[i] : 1; }
      this.texture('cellTex', 0, Mp.cols, Mp.rows, cell, 'rgba32f');
      const VC = Mp.VC || Mp.cols + 1, lift = Mp.lift && Mp.hilly ? Float32Array.from(Mp.lift) : new Float32Array(VC * (Mp.rows + 1));
      this.texture('liftTex', 1, VC, Math.max(1, Math.floor(lift.length / VC)), lift, 'r32f');
      let mx = 0; for(let i = 0; i < lift.length; i++) if(lift[i] > mx) mx = lift[i]; this.maxH = mx;   // (the highest ground: for stopping early in the sky)
      this.mapRef = Mp; this.mapLight = Mp.light; this.ftRef = null;
    }
    if(this.ftRef !== FT){
      const n = Mp.cols * Mp.rows, idx = new Float32Array(n).fill(-1), uniq = new Map();
      if(FT) for(let i = 0; i < n; i++){ const t = FT[i]; if(!t) continue; if(!uniq.has(t)) uniq.set(t, uniq.size); idx[i] = uniq.get(t); }
      this.texture('ftIdx', 2, Mp.cols, Mp.rows, idx, 'r32f');
      const per = 16, cnt = Math.max(1, uniq.size), aw = per * 16, ah = Math.ceil(cnt / per) * 16, atlas = new Uint8Array(aw * ah * 4);
      for(const [t, k] of uniq){ const ox = (k % per) * 16, oy = Math.floor(k / per) * 16, b = this.bytes(t);
        for(let y = 0; y < 16; y++) atlas.set(b.subarray(y * 64, y * 64 + 64), ((oy + y) * aw + ox) * 4); }
      this.texture('ftAtlas', 3, aw, ah, atlas);
      this.ftRef = FT;
    }
  },
  sendTile(name, unit, px, w, h){
    if(this.tileRef[name] === px) return; this.tileRef[name] = px;
    this.texture(name, unit, w, h, px ? this.bytes(px) : new Uint8Array(w * h * 4));
  },
  // ---- How much the phone can manage (Settings → Graphics: Auto, High, Low) ----
  // Auto steps down when frames come too slowly (the graphics chip's picture a little smaller each step, then 30
  // frames a second) and back up when there's room again, waiting longer each time it had to come back down.
  LEVELS: [{q: 1}, {q: 0.85}, {q: 0.7}, {q: 0.6}, {q: 0.6, cap: true}],
  level: 0, sum: 0, n: 0, since: 0, goodFor: 0, upWait: 4, downs: 0,
  mode(){ return S.gfx || 'auto'; },
  quality(){ const m = this.mode(); return m === 'high' ? this.LEVELS[0] : m === 'low' ? this.LEVELS[4] : this.LEVELS[this.level]; },
  frame(ms){
    if(this.mode() !== 'auto' || !(ms > 0) || ms > 250) return;   // (a hiccup or a pause: not counted)
    this.sum += ms; this.n++; this.since += ms;
    if(this.since < 1500) return;
    const avg = this.sum / this.n; this.sum = 0; this.n = 0; this.since = 0;
    if(avg > 21 && this.level < this.LEVELS.length - 1){ this.level++; this.goodFor = 0; if(this.upTried){ this.upWait = Math.min(60, this.upWait * 2); this.upTried = false; } }
    else if(avg < 17.6 && this.level > 0){ this.goodFor += 1.5; if(this.goodFor >= this.upWait){ this.level--; this.goodFor = 0; this.upTried = true; } }
    else { this.goodFor = 0; this.upTried = false; }
  },
  // Draw this frame's ground and sky: o has everything the shader needs (see POND.draw).
  render(o){
    const gl = this.gl, c = this.canvas, u = this.u;
    const q = o.q || 1, GW = Math.max(1, Math.round(o.W * q)), GH = Math.max(1, Math.round(o.H * q));
    if(c.width !== GW || c.height !== GH){ c.width = GW; c.height = GH; }
    if(c.style.width !== o.cssW){ c.style.width = o.cssW; c.style.height = o.cssH; }
    const L = o.under.offsetLeft + 'px', T = o.under.offsetTop + 'px'; if(c.style.left !== L || c.style.top !== T){ c.style.left = L; c.style.top = T; }   // (right under the 2D canvas)
    gl.viewport(0, 0, GW, GH); gl.useProgram(this.prog);
    this.sendMap(o.Mp, o.FT);
    this.sendTile('grassTex', 4, o.grass, 16, 16); this.sendTile('waterTex', 5, o.water, 16, 16); this.sendTile('wallTex', 6, o.wall, 16, 8);
    const f1 = (n, v) => u[n] && gl.uniform1f(u[n], v), f2 = (n, a, b) => u[n] && gl.uniform2f(u[n], a, b), f3 = (n, a) => u[n] && gl.uniform3f(u[n], a[0] / 255, a[1] / 255, a[2] / 255), i1 = (n, v) => u[n] && gl.uniform1i(u[n], v);
    f2('uSize', o.W, o.H); f2('uGL', GW, GH); f1('uQ', GW / o.W); f1('uMaxH', this.maxH); f2('uCam', o.C.x, o.C.y); f2('uYaw', Math.sin(o.Y), Math.cos(o.Y)); f2('uPitch', Math.sin(o.pitch), Math.cos(o.pitch));
    f1('uYawA', o.Y); f1('uF', o.f); f1('uEye', o.eye); f1('uAlt', o.alt); f1('uD', o.D); f1('uFog', o.fog); f1('uInv', 1 / o.Mp.cell);
    i1('uCols', o.Mp.cols); i1('uRows', o.Mp.rows); i1('uVC', o.Mp.VC || o.Mp.cols + 1); i1('uN', o.N);
    f3('uHaze', o.haze); f3('uSkyTop', o.skyTop); f3('uLight', o.light); i1('uStars', o.stars ? 1 : 0); i1('uWinter', o.winter ? 1 : 0);
    f1('uT', o.t); f1('uWob', o.wob); f1('uWvA', o.wvA); f1('uWvT', o.wvT); f2('uShadow', o.SHX, o.SHD); i1('uHasFT', o.FT ? 1 : 0); i1('uHasWall', o.wall ? 1 : 0); i1('uHasGrass', o.grass ? 1 : 0); i1('uHasWater', o.water ? 1 : 0);
    if(u.uLip) gl.uniform1iv(u.uLip, o.lip);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  },
};

const VERT = `#version 300 es
in vec2 pos; void main(){ gl_Position = vec4(pos, 0.0, 1.0); }`;

// The shader: for its pixel (x across, y down), the same walk as POND.drawHills's column walk.
const FRAG = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform vec2 uSize, uCam, uYaw, uPitch, uShadow;
uniform float uF, uEye, uAlt, uD, uFog, uInv, uT, uWob, uWvA, uWvT, uYawA, uQ, uMaxH;
uniform vec2 uGL;
uniform int uCols, uRows, uVC, uN, uStars, uWinter, uHasFT, uHasWall, uHasGrass, uHasWater;
uniform vec3 uHaze, uSkyTop, uLight;
uniform int uLip[16];
uniform sampler2D cellTex, liftTex, ftIdx, ftAtlas, grassTex, waterTex, wallTex;
out vec4 outC;

vec3 tile(sampler2D t, int x, int y){ return texelFetch(t, ivec2(x, y), 0).rgb; }
int wrap(float v, float n){ return int(mod(floor(v), n)); }
vec3 shade(vec3 p, float m, vec3 c){ return p + (c - p) * m; }
vec3 lit(vec3 p, float l){ return min(vec3(1.0), p * l); }
int cellOf(float X, float d){ int c = int(floor(X * uInv)), r = uRows - 1 - int(floor(d * uInv)); return (c < 0 || r < 0 || c >= uCols || r >= uRows) ? -1 : r * uCols + c; }
vec4 cellAt(int ci){ return texelFetch(cellTex, ivec2(ci % uCols, ci / uCols), 0); }
float liftAt(float X, float d){
  float u = clamp(X * uInv, 0.0, float(uCols)), v = clamp(float(uRows) - d * uInv, 0.0, float(uRows));
  int c = min(int(u), uCols - 1), r = min(int(v), uRows - 1); float fu = u - float(c), fv = v - float(r);
  float a = texelFetch(liftTex, ivec2(c, r), 0).r, b = texelFetch(liftTex, ivec2(c + 1, r), 0).r, e = texelFetch(liftTex, ivec2(c, r + 1), 0).r, g = texelFetch(liftTex, ivec2(c + 1, r + 1), 0).r;
  return (a + (b - a) * fu) * (1.0 - fv) + (e + (g - e) * fu) * fv;
}
// A bit of water now: ripples, waves, shore shading, glints (or ice), a bridge's shadow.
vec3 waterPx(float X, float Yw, int ci, float rz){
  float wv = uWvA > 0.0 ? (sin(X * 0.055 + Yw * 0.035 + uWvT * 1.25) + sin(X * -0.03 + Yw * 0.07 + uWvT * 0.85) * 0.7) * uWvA : 0.0;
  float sx = X + sin(Yw * 0.15 + uWob) * 1.5 + wv * 2.2, sy = Yw + uWob * 0.6 + wv * 1.6, deep = cellAt(ci).g;
  vec3 p = uHasWater == 1 ? tile(waterTex, wrap(sx, 16.0), wrap(sy, 16.0)) : vec3(0.165, 0.353, 0.541);
  p = uWinter == 1 ? shade(p, 0.62 + 0.1 * deep, vec3(222.0, 238.0, 246.0) / 255.0) : shade(p, deep * 0.45, vec3(14.0, 38.0, 66.0) / 255.0);
  if(wv > 0.45) p = shade(p, min(0.3, (wv - 0.45) * 0.24), vec3(214.0, 238.0, 252.0) / 255.0); else if(wv < -0.45) p = shade(p, min(0.26, (-wv - 0.45) * 0.2), vec3(10.0, 34.0, 64.0) / 255.0);
  if(uWinter == 0 && rz > 45.0 && mod(abs(floor(X * 0.7) * 73.0 + floor(Yw * 0.9) * 37.0 + floor(uT * 2.0)), 97.0) < 0.5) p = vec3(0.878, 0.941, 0.957);
  if(uWinter == 1 && rz > 35.0 && mod(abs(floor(X) * 13.0 + floor(Yw) * 7.0), 53.0) < 0.5) p = vec3(0.659, 0.722, 0.784);
  int s = cellOf(X + uShadow.x, -Yw + uShadow.y); if(s >= 0 && cellAt(s).b > 0.5) p = shade(p, 0.45, vec3(4.0, 10.0, 20.0) / 255.0);
  return p;
}
// A pixel of a bank's wall (see POND.wallPx).
vec3 wallPx(float f, int v, int u){
  int r = int(floor(f * 16.0)), lip = uLip[u];
  if(uHasGrass == 1 && r < lip) return tile(grassTex, u, r & 15);
  if(r == lip) return (u % 3) != 0 ? vec3(0x24, 0x52, 0x3b) / 255.0 : vec3(0x23, 0x67, 0x4e) / 255.0;
  return uHasWall == 1 ? tile(wallTex, u, v & 7) : vec3(0x4a, 0x3a, 0x2a) / 255.0;
}
void main(){
  // (this pixel of the lake's picture: the graphics chip's canvas can be smaller, uQ of it, when the phone needs it)
  float W = uSize.x, H = uSize.y, x = min(W - 1.0, floor((floor(gl_FragCoord.x) + 0.5) / uQ)), y = min(H - 1.0, floor((uGL.y - 1.0 - floor(gl_FragCoord.y) + 0.5) / uQ));
  float sp = uPitch.x, cp = uPitch.y, sY = uYaw.x, cY = uYaw.y, ax = (x - W * 0.5) / uF;
  // (a pixel looking up: once its ray is higher than the highest ground could be, nothing further can be in it)
  float dyc = (H * 0.5 - y) / uF, rise = dyc * cp - sp, fwd = dyc * sp + cp, climb = (rise > 0.0 && fwd > 0.0) ? rise / fwd : -1.0;
  float ybuf = H, lastH = 0.0, z = 1.0; bool hasLast = false;
  vec3 col = vec3(-1.0);
  for(int k = 0; k < 2048; k++){
    if(k >= uN) break;
    float rz = z, zcp = rz * cp, zsp = rz * sp;
    if(climb > 0.0 && uAlt + rz * climb > uMaxH + 2.0) break;
    float ryG = (hasLast ? lastH : -uEye) - uAlt, rx = ax * (zcp - ryG * sp);
    float X = uCam.x + sY * rz + cY * rx, Yw = uCam.y - cY * rz + sY * rx, d = -Yw;
    int ci = cellOf(X, d); vec4 cell = ci >= 0 ? cellAt(ci) : vec4(0.0); int code = int(cell.r + 0.5);
    float h = code == 2 ? -uD : liftAt(X, d), ry = h - uAlt, zc = -ry * sp + zcp;
    z += max(0.4, z * 0.018);
    if(zc <= 0.5){ lastH = h; hasLast = true; continue; }
    float sy = H * 0.5 - (ry * cp + zsp) * uF / zc, top = max(0.0, ceil(sy));
    if(top < ybuf){
      if(y >= top){
        float faceEnd = top, syP = sy;
        if(hasLast && h - lastH > 1.5){ float ryP = lastH - uAlt, zcP = -ryP * sp + zcp; if(zcP > 0.5){ syP = H * 0.5 - (ryP * cp + zsp) * uF / zcP; faceEnd = min(ybuf, ceil(syP)); } }
        float mixH = clamp((rz - uFog * 0.55) / (uFog * 0.45), 0.0, 1.0);
        vec3 p;
        if(code == 3){ float lx = X * uInv - floor(X * uInv); int plank = int(mod(floor(-Yw * 0.5), 3.0));
          p = (lx < 0.08 || lx > 0.92) ? vec3(0x4a, 0x2a, 0x10) / 255.0 : plank == 0 ? vec3(0x5a, 0x3a, 0x1a) / 255.0 : (mod(floor(-Yw * 0.5), 7.0) < 0.5 ? vec3(0x86, 0x5a, 0x2e) / 255.0 : vec3(0x9a, 0x6a, 0x38) / 255.0); p = lit(p, cell.a); }
        else if(code == 2) p = waterPx(X, Yw, ci, rz);
        else {
          float fi = (uHasFT == 1 && code >= 5 && ci >= 0) ? texelFetch(ftIdx, ivec2(ci % uCols, ci / uCols), 0).r : -1.0;
          if(fi >= 0.0){ int k2 = int(fi + 0.5); float u = X * uInv, v = d * uInv; int tx = int((u - floor(u)) * 16.0), ty = min(15, int((1.0 - (v - floor(v))) * 16.0));
            p = texelFetch(ftAtlas, ivec2((k2 % 16) * 16 + tx, (k2 / 16) * 16 + ty), 0).rgb; }
          else p = uHasGrass == 1 ? tile(grassTex, wrap(X, 16.0), wrap(Yw, 16.0)) : vec3(0.36, 0.69, 0.55);
          if(ci >= 0) p = lit(p, cell.a);
        }
        if(mixH > 0.0) p = shade(p, mixH, uHaze);
        float faceTo = min(faceEnd, ybuf);
        col = p;
        if(y < faceTo){
          if(code == 3 && ci >= 0 && cell.b > 0.5){
            vec3 under = shade(waterPx(X, Yw, ci, rz), 0.62, vec3(4.0, 10.0, 20.0) / 255.0); float edge = max(1.0, floor((faceTo - top) * 0.12 + 0.5));
            col = y - top < edge ? vec3(0x4a, 0x30, 0x16) / 255.0 : under; if(mixH > 0.0) col = shade(col, mixH, uHaze);
          } else if(!(hasLast && lastH <= -uD + 0.01)) col = lit(p, 0.86);
          else {
            int u = int(mod(floor(X - Yw), 16.0)); float span = max(1e-3, syP - sy), tall = h - lastH, below = (y - sy) / span * tall;
            vec3 w0 = wallPx(below / uD, int(mod(floor(below), 8.0)), u); float dk = 1.0 - 0.3 * min(1.0, below / max(uD, tall));
            col = w0 * dk; if(mixH > 0.0) col = shade(col, mixH, uHaze);
          }
        }
        break;
      }
      ybuf = top;
    }
    lastH = h; hasLast = true;
    if(ybuf <= 0.0) break;
  }
  if(col.r < 0.0){
    // Above the ground: haze below the horizon; above it the distant hills, the sky and the stars.
    float vy = (H * 0.5 - y) / uF * cp - sp;
    if(vy >= -1e-4){
      float a = uYawA + atan((x - W * 0.5) / uF), hx = a * 60.0, hill = (sin(hx * 0.11) * 0.5 + sin(hx * 0.31 + 1.7) * 0.25 + 0.9) * 0.022;
      float up = clamp(vy * 6.0, 0.0, 1.0);
      if(vy < hill) col = shade(vec3(0x5a, 0x8a, 0x6a) / 255.0, min(1.0, 0.35 + vy * 12.0), uHaze);
      else { int ang = int(floor(a * 180.0)); bool star = uStars == 1 && (abs(ang * 73 + int(y) * 151) % 211) == 0; col = star ? vec3(1.0) : shade(uSkyTop, 1.0 - up, uHaze); }
    } else col = uHaze;
  }
  outC = vec4(col * uLight, 1.0);
}`;
