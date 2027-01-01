/* Variable 3D: a real N sided die that drops, bounces and settles on a table, a card deck that cuts,
   riffles and deals, and slot machine drums for random pick and random number.
   Registers the diceroll, carddeck, randompick and randomnumber controls with PL_MOTION (vartypes-motion.js).
   Everything is DOM and CSS 3D driven by the Web Animations API, no canvas, no library.
   If this file fails to load, vartypes.js draws its own dice, deck and text reel as before. */
(function () {
  const M = window.PL_MOTION;
  if (!M || !M.register) return;
  const { cfg, flash, reduced, clamp, esc, safe } = M;
  // See the RANDOMISER MOTION CONTRACT in vartypes-motion.js: results come from rand(), motion follows mode(), never the OS switch
  const rand = M.rand || (n => Math.floor(Math.random() * n));
  const mode = M.mode || (() => 'full');
  const modeButton = M.modeButton || (() => '');
  const CSS = [];

  // ---- vector helpers ----
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const len = a => Math.hypot(a[0], a[1], a[2]);
  const unit = a => mul(a, 1 / len(a));
  const f4 = n => (Math.round(n * 10000) / 10000);

  // ---- geometry: N face normals, then the solid is every plane n.x = 1 clipped by every other ----
  const PHI = (1 + Math.sqrt(5)) / 2;
  function signs3() { const o = []; [1, -1].forEach(x => [1, -1].forEach(y => [1, -1].forEach(z => o.push([x, y, z])))); return o; }
  function fibonacci(n) {
    const o = [], g = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) { const y = 1 - (2 * i + 1) / n, r = Math.sqrt(1 - y * y), t = i * g; o.push([Math.cos(t) * r, y, Math.sin(t) * r]); }
    return o;
  }
  function normalsFor(n) {
    if (n === 4) return [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map(unit);
    if (n === 6) return [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, -1, 0], [0, 1, 0]];
    if (n === 8) return signs3().map(unit);
    if (n === 12) { const o = []; [1, -1].forEach(a => [1, -1].forEach(b => { o.push([0, a, b * PHI], [a, b * PHI, 0], [b * PHI, 0, a]); })); return o.map(unit); }
    if (n === 20) {
      const o = signs3(); const q = 1 / PHI;
      [1, -1].forEach(a => [1, -1].forEach(b => { o.push([0, a * q, b * PHI], [a * q, b * PHI, 0], [b * PHI, 0, a * q]); }));
      return o.map(unit);
    }
    return fibonacci(n);
  }
  // Clip a polygon (3D points on one plane) to the half space n.x <= 1
  function clip(poly, n) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], sa = dot(n, a) - 1, sb = dot(n, b) - 1;
      if (sa <= 1e-9) out.push(a);
      if ((sa < -1e-9 && sb > 1e-9) || (sa > 1e-9 && sb < -1e-9)) { const t = sa / (sa - sb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); }
    }
    return out;
  }
  // Frame of a face: d is screen down inside the plane, u = d x n, so (u, d, n) is a proper rotation
  function frame(n) {
    let d = sub([0, 1, 0], mul(n, n[1]));
    if (len(d) < 0.25) d = sub([0, 0, 1], mul(n, n[2]));
    d = unit(d);
    return { u: cross(d, n), d, n };
  }
  const geoms = {};
  // Faces for N sides. Under 4 sides, or when the normals do not close, a cube with repeating labels
  function geom(N) {
    if (geoms[N]) return geoms[N];
    let ns = N >= 4 ? normalsFor(N) : normalsFor(6), cube = N < 4;
    let faces = build(ns);
    if (!faces) { ns = normalsFor(6); cube = true; faces = build(ns); }
    const count = ns.length;
    // opposite faces add up to N + 1 on the regular solids, like a real die
    const label = Array.from({ length: count }, (_, i) => i);
    if (!cube && (N === 6 || N === 8 || N === 12 || N === 20)) {
      const done = {}; let v = 0;
      for (let i = 0; i < count; i++) {
        if (done[i]) continue;
        let j = -1; for (let k = 0; k < count; k++) if (k !== i && dot(ns[i], ns[k]) < -0.999) { j = k; break; }
        label[i] = v; done[i] = 1;
        if (j >= 0) { label[j] = N - 1 - v; done[j] = 1; }
        v++;
      }
    } else if (cube) for (let i = 0; i < count; i++) label[i] = i % N;
    return (geoms[N] = { N, cube, count, faces, label });
  }
  function build(ns) {
    const faces = [];
    for (let i = 0; i < ns.length; i++) {
      const n = ns[i], fr = frame(n), B = 40;
      let poly = [[-B, -B], [B, -B], [B, B], [-B, B]].map(([a, b]) => [n[0] + fr.u[0] * a + fr.d[0] * b, n[1] + fr.u[1] * a + fr.d[1] * b, n[2] + fr.u[2] * a + fr.d[2] * b]);
      for (let j = 0; j < ns.length && poly.length; j++) if (j !== i) poly = clip(poly, ns[j]);
      if (poly.length < 3 || poly.some(p => len(p) > 9)) return null;
      const pts = poly.map(p => { const q = sub(p, n); return [dot(q, fr.u), dot(q, fr.d)]; });
      const c = [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
      let r = 9;
      for (let k = 0; k < pts.length; k++) {
        const a = pts[k], b = pts[(k + 1) % pts.length], ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey) || 1;
        r = Math.min(r, Math.abs((c[0] - a[0]) * ey - (c[1] - a[1]) * ex) / l);
      }
      faces.push({ n, fr, pts, c, r, ext: Math.max.apply(null, pts.map(p => Math.max(Math.abs(p[0]), Math.abs(p[1])))) });
    }
    return faces;
  }
  M.geom3d = geom;

  // ---- orientation: spin so a chosen face looks at the camera, text upright ----
  const TARGET = unit([0, 0.38, 1]);
  const YAW = -0.5;
  function facing(fr) {
    const nt = TARGET, dt = unit(sub([0, 1, 0], mul(nt, nt[1]))), ut = cross(dt, nt);
    const col = j => [ut[0] * fr.u[j] + dt[0] * fr.d[j] + nt[0] * fr.n[j], ut[1] * fr.u[j] + dt[1] * fr.d[j] + nt[1] * fr.n[j], ut[2] * fr.u[j] + dt[2] * fr.d[j] + nt[2] * fr.n[j]];
    // turn the pose about the face's own vertical edge so the landed die shows a side as well as its top: a straight-on face reads as a flat square
    const cy = Math.cos(YAW), sy = Math.sin(YAW), turn = v => { const k = cross(dt, v), a = dot(dt, v) * (1 - cy); return [v[0] * cy + k[0] * sy + dt[0] * a, v[1] * cy + k[1] * sy + dt[1] * a, v[2] * cy + k[2] * sy + dt[2] * a]; };
    const c0 = turn(col(0)), c1 = turn(col(1)), c2 = turn(col(2));
    return `matrix3d(${[c0[0], c0[1], c0[2], 0, c1[0], c1[1], c1[2], 0, c2[0], c2[1], c2[2], 0, 0, 0, 0, 1].map(f4).join(',')})`;
  }
  const IDLE = 'rotateX(-24deg) rotateY(-34deg)';

  // ---- solid die: a ray marched rounded cube drawn with WebGL, posed by the same CSS matrix the DOM faces use ----
  // The DOM faces stay in the page (they carry the pose, the winning face and the values) but are hidden while this draws.
  // One shared WebGL context renders every die and copies the picture into that die's own 2D canvas. No WebGL: the DOM faces show as before.
  const GLV = 'attribute vec2 aP;varying vec2 vP;void main(){gl_Position=vec4(aP,0.,1.);vP=aP*1.75;}';
  const GLF = `precision highp float;
varying vec2 vP;uniform float uCam,uWin;uniform mat3 uRot;uniform vec3 uBody,uInk,uAcc;uniform vec3 uN[6],uU[6],uD[6];uniform sampler2D uTex;
const float RR=0.3;
float sdf(vec3 p){vec3 q=abs(p)-vec3(1.-RR);return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-RR;}
void main(){
  vec3 C=vec3(0.,0.,uCam),pt=vec3(vP.x,-vP.y,0.),rd=normalize(pt-C);
  vec3 ro=C*uRot,rdo=rd*uRot;
  float t=uCam-1.9,tmax=uCam+1.9;bool hit=false;vec3 p=ro;
  for(int i=0;i<72;i++){p=ro+rdo*t;float d=sdf(p);if(d<0.0008){hit=true;break;}t+=d;if(t>tmax)break;}
  if(!hit){gl_FragColor=vec4(0.);return;}
  vec2 e=vec2(0.002,0.);
  vec3 no=normalize(vec3(sdf(p+e.xyy)-sdf(p-e.xyy),sdf(p+e.yxy)-sdf(p-e.yxy),sdf(p+e.yyx)-sdf(p-e.yyx)));
  vec3 n=uRot*no;
  float best=-2.,bk=0.;
  for(int k=0;k<6;k++){float s=dot(no,uN[k]);if(s>best){best=s;bk=float(k);}}
  vec3 fu=vec3(0.),fd=vec3(0.);
  for(int k=0;k<6;k++){if(float(k)==bk){fu=uU[k];fd=uD[k];}}
  vec2 uv=vec2(dot(p,fu),dot(p,fd));
  float plateau=smoothstep(0.9,0.99,best);
  vec2 tt=clamp(uv*.5+.5,.012,.988);
  vec2 tile=vec2(mod(bk,4.),floor(bk/4.));
  float ink=texture2D(uTex,(tile+tt)/vec2(4.,2.)).a*plateau;
  bool win=abs(bk-uWin)<.5;
  float ed=max(abs(uv.x),abs(uv.y));
  float rs=length(max(abs(uv)-.46,0.))-.22;float ring=win?(1.-smoothstep(.0,.035,abs(rs)))*plateau:0.;
  vec3 L=normalize(vec3(-.5,-.7,.55)),V=vec3(0.,0.,1.),H=normalize(L+V);
  vec3 alb=win?mix(uBody,vec3(1.),.4):uBody;
  float lit=mix(.6,1.1,dot(n,L)*.5+.5)+.07*max(-n.y,0.)-.1*max(n.y,0.);
  vec3 col=alb*lit;
  col+=pow(max(dot(n,H),0.),34.)*.42;
  float fr=1.-max(dot(n,V),0.);col*=1.-.2*fr*fr;
  col=mix(col,(win?uAcc:uInk)*(.8+.2*lit),ink);
  col=mix(col,uAcc,ring*.7);
  gl_FragColor=vec4(col,1.);
}`;
  const GL = { ok: null };
  function glInit() {
    if (GL.ok !== null) return GL.ok;
    GL.ok = false;
    try {
      const cv = document.createElement('canvas'), gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
      if (!gl) return false;
      const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
      const pr = gl.createProgram();
      gl.attachShader(pr, mk(gl.VERTEX_SHADER, GLV)); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, GLF)); gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
      gl.useProgram(pr);
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(pr, 'aP'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      const u = {}; ['uCam', 'uWin', 'uRot', 'uBody', 'uInk', 'uAcc', 'uN', 'uU', 'uD', 'uTex'].forEach(k => { u[k] = gl.getUniformLocation(pr, k); });
      const g6 = geom(6), N = [], U = [], D = [];
      g6.faces.forEach(f => { N.push(...f.fr.n); U.push(...f.fr.u); D.push(...f.fr.d); });
      gl.uniform3fv(u.uN, new Float32Array(N)); gl.uniform3fv(u.uU, new Float32Array(U)); gl.uniform3fv(u.uD, new Float32Array(D)); gl.uniform1i(u.uTex, 0);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      const probe = document.createElement('i'), cc = document.createElement('canvas').getContext('2d');
      cc.canvas.width = cc.canvas.height = 1;
      Object.assign(GL, { ok: true, cv, gl, u, probe, cc });
    } catch (err) { GL.ok = false; GL.err = String(err && err.message || err); try { console.warn('die gl', GL.err); } catch (_) {} }
    return GL.ok;
  }
  // a CSS colour (any syntax the page uses) as 0 to 1 red, green, blue
  function glColour(host, name, fallback) {
    try {
      const p = GL.probe; host.appendChild(p); p.style.cssText = `position:absolute;visibility:hidden;color:var(${name})`;
      const c = getComputedStyle(p).color; host.removeChild(p);
      GL.cc.clearRect(0, 0, 1, 1); GL.cc.fillStyle = '#808080'; GL.cc.fillStyle = c; GL.cc.fillRect(0, 0, 1, 1);
      const d = GL.cc.getImageData(0, 0, 1, 1).data;
      return [d[0] / 255, d[1] / 255, d[2] / 255];
    } catch (_) { return fallback; }
  }
  // draw each face's pips or words (read from the DOM face) into one 4 x 2 sheet of 256 px tiles; only the alpha is used
  function glSheet(cube, R) {
    const cv = cube._sheet || (cube._sheet = Object.assign(document.createElement('canvas'), { width: 1024, height: 512 })), c = cv.getContext('2d');
    c.clearRect(0, 0, 1024, 512); c.fillStyle = '#000'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const ff = getComputedStyle(document.documentElement).getPropertyValue('--ff-mono').trim() || 'monospace', k = 128 / R;
    cube.querySelectorAll('.vd3-f').forEach(f => {
      const i = +f.dataset.i, ox = (i % 4) * 256 + 128, oy = Math.floor(i / 4) * 256 + 128, h = (+f.getAttribute('width') || 0) / 2;
      f.querySelectorAll('circle').forEach(ci => { c.beginPath(); c.arc(ox + (+ci.getAttribute('cx') - h) * k, oy + (+ci.getAttribute('cy') - h) * k, +ci.getAttribute('r') * k, 0, 6.2832); c.fill(); });
      const tx = f.querySelector('text');
      if (tx) { c.font = `700 ${(+tx.getAttribute('font-size') || 12) * k}px ${ff}`; tx.querySelectorAll('tspan').forEach(ts => c.fillText(ts.textContent, ox + (+ts.getAttribute('x') - h) * k, oy + (+ts.getAttribute('y') - h) * k)); }
    });
    return cv;
  }
  function glPaint(cube, mx) {
    const cvs = cube.parentNode && cube.parentNode.querySelector('.vd3-gl');
    if (!cvs || !GL.ok) return;
    const t0 = performance.now(), { gl, u } = GL, R = +cube.dataset.r || 38, px = Math.round(3.5 * R * (GL.ss || 2));
    if (cvs.width !== px) { cvs.width = cvs.height = px; }
    if (GL.cv.width !== px) { GL.cv.width = GL.cv.height = px; }
    const faces = Array.from(cube.children), old = cube._kids;
    if (!old || old.length !== faces.length || faces.some((f, i) => f !== old[i])) {
      cube._kids = faces;
      if (!cube._tex) cube._tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cube._tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, glSheet(cube, R));
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    } else { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cube._tex); }
    // colours follow the theme: read again only when the page's theme classes change
    const th = document.documentElement.className + '|' + document.body.className + '|' + document.documentElement.getAttribute('data-theme');
    if (cube._th !== th || !cube._col) { cube._th = th; cube._col = [glColour(cube, '--surface-2', [.9, .88, .85]), glColour(cube, '--ink', [.07, .1, .17]), glColour(cube, '--accent', [.0, .4, .38])]; }
    const w = cube.querySelector('.vd3-f.win');
    gl.viewport(0, 0, px, px); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(u.uCam, 640 / R); gl.uniform1f(u.uWin, w ? +w.dataset.i : -1);
    gl.uniformMatrix3fv(u.uRot, false, new Float32Array([mx.m11, mx.m12, mx.m13, mx.m21, mx.m22, mx.m23, mx.m31, mx.m32, mx.m33]));
    gl.uniform3fv(u.uBody, cube._col[0]); gl.uniform3fv(u.uInk, cube._col[1]); gl.uniform3fv(u.uAcc, cube._col[2]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    const c2 = cvs.getContext('2d'); c2.clearRect(0, 0, px, px); c2.drawImage(GL.cv, 0, 0);
    // a PC without a graphics chip draws WebGL on the processor: when frames cost too much, draw smaller, and past that give the page back its flat faces
    const now = performance.now();
    // cost of a whole frame: every die painted in the same animation frame counts together
    const fk = document.timeline.currentTime;
    if (fk !== GL.fk) { if (GL.fk != null) { GL.ms = GL.ms == null ? GL.acc : GL.ms * 0.85 + GL.acc * 0.15; GL.n = (GL.n || 0) + 1; } GL.fk = fk; GL.acc = 0; }
    GL.acc += now - t0;
    if (GL.n > 24 && GL.ms > 11) {
      GL.n = 0; GL.ms = null;
      if ((GL.ss || 2) > 1) GL.ss = 1; else { GL.ok = false; document.querySelectorAll('.vd3-gl-on').forEach(x => x.classList.remove('vd3-gl-on')); }
    }
  }

  // ---- dice markup ----
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  const baseR = n => (n <= 8 ? 34 : n <= 20 ? 38 : n <= 50 ? 42 : 46);
  const ROWS = { 1: [1], 2: [2], 3: [3], 4: [2, 2], 5: [3, 2], 6: [3, 3] };
  const scaleFor = c => (c <= 2 ? 1 : c === 3 ? 0.9 : 0.8);
  // a d4 sits low with a corner pointing down, so its row is a little taller and the corner never touches the table's edge
  function dims(sides, count, R) {
    if (!R) R = Math.round(baseR(sides) * scaleFor(count) * 10) / 10;
    return { R, cw: Math.round(2.6 * R + 8), ch: Math.round((sides === 4 ? 5 : 4.2) * R), cy: (sides === 4 ? 3.05 : 2.45) * R, ty: (sides === 4 ? 3.7 : 3.45) * R };
  }
  const ROUND = 0.2;
  function faceSvg(g, i, text, R, pips) {
    const f = g.faces[i], W = Math.ceil(2 * f.ext * R) + 6, h = W / 2, rr = f.r * R;
    // rounded corners: the face is drawn inset and stroked with a round join, so every corner gets a radius of ROUND * R
    const sc = Math.max(0.3, (f.r - ROUND) / f.r), rw = f4(2 * ROUND * R);
    const poly = f.pts.map(p => f4(h + (f.c[0] + (p[0] - f.c[0]) * sc) * R) + ',' + f4(h + (f.c[1] + (p[1] - f.c[1]) * sc) * R)).join(' ');
    const L = unit([-0.5, -0.7, 0.55]), shade = clamp(0.07 * (1 - dot(f.n, L)), 0, 0.14).toFixed(3);
    const cx = h + f.c[0] * R, cy = h + f.c[1] * R;
    let body;
    if (pips) body = (PIPS[+text] || []).map(k => `<circle cx="${f4(cx + ((k % 3) - 1) * 0.5 * R)}" cy="${f4(cy + (Math.floor(k / 3) - 1) * 0.5 * R)}" r="${f4(0.125 * R)}"/>`).join('');
    else {
      const t = String(text == null ? '' : text).trim();
      // wrap onto up to three lines at spaces, with the largest type that fits the face
      const box = 1.5 * rr, wrapAt = n => { const out = []; let cur = ''; t.split(/\s+/).forEach(w => { if (cur && (cur + ' ' + w).length > n) { out.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w; }); if (cur) out.push(cur); return out; };
      let fs = Math.min(rr * 0.95, 22), lines = [t];
      for (; fs >= 7; fs -= 0.5) {
        const n = Math.max(1, Math.floor(box / (0.62 * fs))), l = wrapAt(n);
        if (l.length <= 3 && l.every(x => x.length <= n) && l.length * fs * 1.15 <= box) { lines = l; break; }
        if (fs <= 7.5) { lines = l.slice(0, 3).map(x => (x.length > n ? x.slice(0, Math.max(1, n - 1)) + '…' : x)); break; }
      }
      const y0 = cy - ((lines.length - 1) * fs * 1.15) / 2;
      body = `<text x="${f4(cx)}" text-anchor="middle" dominant-baseline="central" font-size="${f4(fs)}">${lines.map((x, i) => `<tspan x="${f4(cx)}" y="${f4(y0 + i * fs * 1.15)}">${esc(x)}</tspan>`).join('')}</text>`;
    }
    const m = f.fr, T = mul(f.n, R);
    const mat = `matrix3d(${[m.u[0], m.u[1], m.u[2], 0, m.d[0], m.d[1], m.d[2], 0, m.n[0], m.n[1], m.n[2], 0, T[0], T[1], T[2], 1].map(f4).join(',')})`;
    return `<svg class="vd3-f" data-i="${i}" data-n="${f.n.map(f4).join(',')}" width="${W}" height="${W}" viewBox="0 0 ${W} ${W}" style="left:${-h}px;top:${-h}px;transform:${mat}" aria-hidden="true"><polygon class="vd3-o" points="${poly}" style="stroke-width:${f4(2 * ROUND * R + 3)}px"/><polygon class="vd3-p" points="${poly}" style="stroke-width:${rw}px"/><polygon class="vd3-s" points="${poly}" style="stroke-width:${rw}px" opacity="${shade}"/><polygon class="vd3-h" points="${poly}" style="stroke-width:${rw}px" opacity="0"/>${body}</svg>`;
  }
  // labels: the text for each value index; pose: a transform string for the cube
  function cubeHtml(sides, labels, d, pose, pips) {
    const g = geom(sides);
    // a d4's corners reach three times its inner radius, so its body is drawn smaller to sit on the table like the others
    const R = sides === 4 ? d.R * 0.6 : d.R;
    const gl = sides === 6 && glInit();
    return `<div class="vd3-cube${gl ? ' vd3-gl-on' : ''}" data-r="${R}" data-faces="${g.count}" data-sides="${sides}" style="transform:${pose}">${g.faces.map((_, i) => faceSvg(g, i, labels[g.label[i] % Math.max(1, labels.length)], R, pips)).join('')}</div>${gl ? '<canvas class="vd3-gl" aria-hidden="true"></canvas>' : ''}`;
  }
  function cellHtml(sides, labels, d, k, pips) {
    return `<span class="vd-die vd3-cell" style="--k:${k};width:${d.cw}px;height:${d.ch}px;--cy:${f4(d.cy)}px;--ty:${f4(d.ty)}px;--R:${d.R}px"><i class="vd3-shadow"></i><span class="vd3-fly">${cubeHtml(sides, labels, d, IDLE, pips)}</span></span>`;
  }
  // How far a solid's corners reach from its centre, in R (a d4 is drawn at 0.6 R, see cubeHtml)
  const reaches = {};
  function reach(sides) {
    if (reaches[sides]) return reaches[sides];
    let m = 1;
    geom(sides).faces.forEach(f => f.pts.forEach(p => { m = Math.max(m, Math.hypot(1, p[0], p[1])); }));
    return (reaches[sides] = sides === 4 ? m * 0.6 : m);
  }
  // Widest a die of radius R can look side to side in any pose, corners nearer the camera drawn bigger (640px perspective)
  function span(sides, R) {
    const rho = reach(sides) * R;
    let v = 0;
    for (let i = 0; i <= 12; i++) { const t = i * Math.PI / 24; v = Math.max(v, rho * Math.cos(t) * 640 / (640 - rho * Math.sin(t))); }
    return 2 * v;
  }
  // Several dice: each one gets a lane wide enough to tumble in without touching its neighbour, and the row keeps room to
  // be swept sideways together. On a narrow table that means fewer dice per row (and more rows) before the dice shrink
  const GAP = 8;
  function layout(sides, count, W) {
    const base = baseR(sides) * scaleFor(count), cols0 = (ROWS[count] || [count])[0];
    if (count < 2 || !(W > 0)) return { R: Math.round(base * 10) / 10, rows: ROWS[count] || [count], lane: 0 };
    const unitSpan = span(sides, 1), travel = 0.8;
    const fit = c => (W - GAP * c) / (c * unitSpan + 2 * travel);
    let cols = 0, R = 0;
    for (let c = cols0; c >= 1; c--) { const r = Math.min(base, fit(c)); if (r >= base * 0.85 || c === 1) { cols = c; R = r; break; } }
    R = Math.floor(R * 10) / 10;
    const rows = [];
    for (let left = count; left > 0; left -= cols) rows.push(Math.min(cols, left));
    return { R, rows, lane: Math.ceil(span(sides, R) + GAP) };
  }
  function stageHtml(sides, labels, count, pips, W) {
    const L = layout(sides, count, W), d = dims(sides, count, L.R);
    if (L.lane > d.cw) d.cw = L.lane;
    let k = 0;
    // rows under the first get extra headroom, because each row's dice stay in their own band and never fly into the row above
    return `<div class="vd3-rows" data-layout="${L.rows.join('-')}@${L.R}">` + L.rows.map((n, r) => `<div class="vd3-row" style="height:${d.ch}px;--rowty:${f4(d.ty)}px${r ? `;margin-top:${f4(1.4 * d.R)}px` : ''}">${Array.from({ length: n }, () => cellHtml(sides, labels, d, k++, pips)).join('')}</div>`).join('') + '</div>';
  }

  // ---- dice control ----
  const PRESETS = [4, 6, 8, 10, 12, 20, 100];
  const MINUS = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 12h12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  const PLUS = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 12h12M12 6v12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  const isNum = s => /^-?\d+$/.test(String(s).trim());
  function resultText(picks) {
    const text = picks.join(', ');
    return picks.length > 1 && picks.every(isNum) ? text + ' (total ' + picks.reduce((a, b) => a + parseInt(b, 10), 0) + ')' : text;
  }
  function faceValues(g) {
    if (g.dataset.custom === '1') { try { return JSON.parse(g.dataset.opts || '[]'); } catch (_) { return []; } }
    return Array.from({ length: +g.dataset.sides }, (_, i) => String(i + 1));
  }
  const usePips = g => g.dataset.custom !== '1' && +g.dataset.sides === 6;
  function stepHtml(kind, label, value, less, more, lo, hi) {
    return `<div class="vd-step" data-vdk="${kind}"><span class="vd-lab">${label}</span><button type="button" data-vdstep="-1" aria-label="${less}"${value <= lo ? ' disabled' : ''}>${MINUS}</button><b>${value}</b><button type="button" data-vdstep="1" aria-label="${more}"${value >= hi ? ' disabled' : ''}>${PLUS}</button></div>`;
  }
  // one dice type per roll style: 'diceroll' is the tumble, each 'dice_<id>' always rolls its own way (see static/dice-rolls.js)
  const DICE_STYLES = ['tumble', 'drop', 'cup', 'spin', 'throw', 'tray', 'flip', 'float'];
  function diceHtml(v, m, val, style) {
    const opts = (m.options || []).map(o => String(o).trim()).filter(Boolean), custom = opts.length > 0;
    const sides = 6; // desktop: always a cube, a long option list is written onto the face that lands
    const labels = custom ? opts : Array.from({ length: sides }, (_, i) => String(i + 1));
    return `<div class="vd" data-vd="${esc(v)}"${style ? ` data-rollstyle="${style}"` : ''} data-custom="${custom ? 1 : 0}" data-sides="${sides}" data-count="1" data-opts="${esc(JSON.stringify(opts))}">
      <div class="vd-out"><output aria-live="polite">${esc(val || 'Ready to roll')}</output><button type="button" data-vdgo>Roll dice</button>${modeButton()}</div>
      <div class="vd-stage" aria-hidden="true">${stageHtml(sides, labels, 1, !custom && sides === 6)}</div>
      <div class="vd-ctl">
        ${custom ? '' : stepHtml('sides', 'Sides', sides, 'Fewer sides', 'More sides', 2, 100) + `<div class="vd-presets">${PRESETS.map(n => `<button type="button" class="vd-pre${n === sides ? ' on' : ''}" data-vdsides="${n}">${n}</button>`).join('')}</div>`}
        ${stepHtml('count', 'Dice', 1, 'Fewer dice', 'More dice', 1, 6)}
      </div>
      <input type="hidden" data-var="${esc(v)}" value="${esc(val)}"></div>`;
  }
  M.register('diceroll', (v, m, val) => diceHtml(v, m, val, ''));
  DICE_STYLES.forEach(id => M.register('dice_' + id, (v, m, val) => diceHtml(v, m, val, id)));
  function syncUi(g) {
    const sides = +g.dataset.sides, count = +g.dataset.count;
    g.querySelectorAll('[data-vdk]').forEach(s => {
      const kind = s.dataset.vdk, n = kind === 'sides' ? sides : count, lo = kind === 'sides' ? 2 : 1, hi = kind === 'sides' ? 100 : 6;
      s.querySelector('b').textContent = n;
      s.querySelector('[data-vdstep="-1"]').disabled = n <= lo;
      s.querySelector('[data-vdstep="1"]').disabled = n >= hi;
    });
    g.querySelectorAll('[data-vdsides]').forEach(b => b.classList.toggle('on', +b.dataset.vdsides === sides));
  }
  function redraw(g, quiet) {
    const st = g.querySelector('.vd-stage');
    st.innerHTML = stageHtml(+g.dataset.sides, faceValues(g), +g.dataset.count, usePips(g), st.clientWidth);
    if (!quiet) flash(st, 'vd-morph', 260);
  }
  // the table may have changed width since the dice were laid out (window resized, panel opened), so check before a throw
  function relayout(g) {
    const st = g.querySelector('.vd-stage'), box = st.querySelector('.vd3-rows'), n = +g.dataset.count;
    if (n < 2 || !box) return;
    const L = layout(+g.dataset.sides, n, st.clientWidth);
    if (box.dataset.layout !== `${L.rows.join('-')}@${L.R}`) redraw(g, true);
  }
  function setSides(g, n) { if (g.dataset.custom === '1') return; g.dataset.sides = clamp(n, 2, 100); syncUi(g); redraw(g); }
  function setCount(g, n) { g.dataset.count = clamp(n, 1, 6); syncUi(g); redraw(g); }

  // The room one die has on the table: how low it may touch down (L0), the top of its arc (Hm) and how far it may move
  // side to side (xmin, xmax). A die on a row with rows above or below keeps to its own row's band, so rows never meet
  function room(cell, sides) {
    const cs = getComputedStyle(cell), R = parseFloat(cs.getPropertyValue('--R')) || 34, cy = parseFloat(cs.getPropertyValue('--cy')) || 2.7 * R;
    const st = cell.closest('.vd-stage'), row = cell.closest('.vd3-row');
    const sr = st.getBoundingClientRect(), cr = cell.getBoundingClientRect();
    const prev = row && row.previousElementSibling, next = row && row.nextElementSibling;
    const top = prev ? prev.getBoundingClientRect().bottom - sr.top : 0, bot = next ? row.getBoundingClientRect().bottom - sr.top : sr.height;
    // corners nearer the camera look bigger (640px cell perspective, origin at 50% 30%), so test a corner tipped through 0 to 90 degrees
    const rho = reach(sides) * R, ox = cr.width / 2, oy = cr.height * 0.3, m = 3, ct = cr.top - sr.top, cl = cr.left - sr.left;
    const most = fn => { let v = -1e9; for (let i = 0; i <= 12; i++) { const t = i * Math.PI / 24; v = Math.max(v, fn(rho * Math.cos(t), 640 / (640 - rho * Math.sin(t)))); } return v; };
    // L0: how high a tumbling die must touch down so no corner dips under its band; Hm: top of the arc
    const L0 = Math.max(0, cy - oy + most((c, k) => c - (bot - ct - m - oy) / k));
    const Hm = Math.max(L0, Math.min(cy - oy - most((c, k) => (top + m - ct - oy) / k + c), L0 + 2.6 * R));
    const xmin = most((c, k) => (m - cl - ox) / k + c), xmax = -most((c, k) => c - (sr.width - cl - m - ox) / k);
    return { R, L0, Hm, xmin, xmax, row };
  }
  // How far each die is swept before the throw. Every die of one roll goes towards the same side, the one roll() picked,
  // and every die on a row by the same amount, so the row moves as one handful and no die catches up with its neighbour
  function sweeps(rooms, side, D) {
    const q = clamp(D / 1900, 0.4, 1), shake = Math.random() * 0.3;
    const rows = new Map();
    rooms.forEach(r => { if (!rows.has(r.row)) rows.set(r.row, []); rows.get(r.row).push(r); });
    const x = new Map();
    rows.forEach(rs => {
      const lo = Math.max(...rs.map(r => r.xmin)), hi = Math.min(...rs.map(r => r.xmax)), R = rs[0].R;
      let v = 0;
      if (lo <= hi) {
        const xE = side < 0 ? lo : hi, mag = Math.max(0, Math.min(Math.abs(xE), 2 * R) * q - shake * R);
        v = clamp(Math.sign(xE) * mag, lo, hi);
      }
      rs.forEach(r => x.set(r, v));
    });
    return rooms.map(r => x.get(r));
  }
  // One die: picked up off its resting spot and swept to one side, thrown in an arc, three bouncing hits with a held squash,
  // a short roll, then it rocks still on the chosen face. Heights and x come from the room the stage really has, so the whole
  // die stays in view in every frame, and the first frame is exactly the resting pose, so nothing jumps at the click
  function throwDie(cell, faceIdx, sides, delay, D, amp, rm, x0) {
    const g = geom(sides), cube = cell.querySelector('.vd3-cube'), fly = cell.querySelector('.vd3-fly'), sh = cell.querySelector('.vd3-shadow');
    const fin = facing(g.faces[faceIdx].fr), R = rm.R, L0 = rm.L0, Hm = rm.Hm, pk = Hm - L0;
    // hop heights above the touchdown line: the first two stay over 0.4 of the die's height on screen
    const b1 = Math.min(1.6 * R, 0.8 * pk), b2 = Math.min(1.25 * R, 0.62 * pk), b3 = Math.min(0.4 * R, 0.3 * pk);
    // spin axis leans into the screen so the tumble reads as rolling the way the die travels
    const dir = x0 > 0 ? -1 : 1;
    let A = unit([(Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.2, -0.9 * dir]);
    if (!isFinite(A[0])) A = [0, 0, 1];
    const spin = (1.5 + Math.random() * 0.6) * 2 * Math.PI * (0.6 + 0.4 * amp);
    // the first key must be the pose on screen now: rotate3d(A, spin) times M0 equals it, so M0 is the pose turned back by spin
    let now = getComputedStyle(cube).transform;
    if (!now || now === 'none') now = IDLE;
    let M0 = now;
    try { M0 = new DOMMatrix().rotateAxisAngle(A[0], A[1], A[2], -spin * 180 / Math.PI).multiply(new DOMMatrix(now)).toString(); } catch (_) {}
    // keys: time weight of the step before it (H is a held squash, about 80 ms), x share of x0, height, squash, share of the spin left, easing out
    const H = -1, FALL = 'cubic-bezier(.55,.085,.68,.53)', RISE = 'cubic-bezier(.25,.46,.45,.94)', LIFT = 'cubic-bezier(.4,0,.3,1)', THROW = 'cubic-bezier(.35,.4,.45,1)', HOLD = 'linear';
    const K = [
      [0, 0, 0, 0, 1, LIFT], [300, 1, L0 + 0.5 * pk, 0, 0.95, THROW], [180, 0.86, Hm, 0, 0.84, FALL],
      [240, 0.66, L0, 0.14, 0.62, HOLD], [H, 0.62, L0, 0.11, 0.57, RISE], [165, 0.5, L0 + b1, 0, 0.46, FALL],
      [165, 0.38, L0, 0.12, 0.35, HOLD], [H, 0.35, L0, 0.09, 0.31, RISE], [140, 0.27, L0 + b2, 0, 0.24, FALL],
      [140, 0.19, L0, 0.09, 0.17, HOLD], [H, 0.17, L0, 0.06, 0.15, RISE], [65, 0.13, L0 + b3, 0, 0.12, FALL],
      [65, 0.1, L0, 0.04, 0.09, 'cubic-bezier(.2,.6,.35,1)'], [170, 0, 0, 0, 0.008, 'ease-in-out'], [90, 0, 0, 0, -0.005, 'ease-in-out'], [40, 0, 0, 0, 0, 'linear']];
    // a held squash lasts 80 ms of this die's run at most 6% of it; the other steps share what is left
    const T = D + delay, hf = Math.min(0.06, 80 / T), holds = K.filter(k => k[0] === H).length;
    const free = K.reduce((s, k) => s + (k[0] > 0 ? k[0] : 0), 0), unitF = (1 - holds * hf) / free;
    let o = 0;
    const off = K.map((k, i) => (o = i ? Math.min(1, o + (k[0] === H ? hf : k[0] * unitF)) : 0));
    off[off.length - 1] = 1;
    const flyKf = K.map((k, i) => ({ offset: off[i], transform: `translate(${f4(x0 * k[1])}px,${f4(-k[2])}px) scale(${f4(1 + k[3])},${f4(1 - k[3])})`, easing: k[5] }));
    const shKf = K.map((k, i) => ({ offset: off[i], transform: `translateX(${f4(x0 * k[1])}px) scale(${f4(1 / (1 + k[2] / (2.2 * R)))})`, opacity: f4(0.5 / (1 + k[2] / (1.5 * R))), easing: k[5] }));
    const cubeKf = K.map((k, i) => ({ offset: off[i], transform: `rotate3d(${f4(A[0])},${f4(A[1])},${f4(A[2])},${f4(spin * k[4])}rad) ${i ? fin : M0}`, easing: i < 12 ? 'linear' : k[5] }));
    // all dice leave together at the click; a later die flies a little longer, so they still land one after another
    const opt = { duration: T, fill: 'both' };
    return [fly.animate(flyKf, opt), sh.animate(shKf, opt), cube.animate(cubeKf, opt)];
  }
  // Roll registry. A roll style is (cell, faceIdx, sides, delay, D, amp, rm, x0) and returns [flyAnim, shadowAnim, cubeAnim], each of
  // duration D + delay with fill 'both'; the first frame is the resting pose and the last frame is the cube facing faceIdx at rest.
  M.rolls = M.rolls || {};
  M.rolls.tumble = M.rolls.tumble || throwDie;
  M.dice = { geom, facing, IDLE, unit, f4, rand, clamp, room, sweeps };
  // ---- light: each face is shaded by where it points now, not where it points on the model, so the die reads as a solid ----
  const LIGHT = unit([-0.5, -0.7, 0.55]);
  function relight(cube) {
    let mx = null;
    try { const t = getComputedStyle(cube).transform; mx = new DOMMatrix(t && t !== 'none' ? t : IDLE); } catch (_) { return; }
    if (cube.classList.contains('vd3-gl-on')) { try { glPaint(cube, mx); } catch (err) { cube.classList.remove('vd3-gl-on'); try { console.warn('die paint', err && err.message); } catch (_) {} } }
    cube.querySelectorAll('.vd3-f').forEach(f => {
      if (!f._n) f._n = String(f.dataset.n || '0,0,1').split(',').map(Number);
      const p = mx.transformPoint({ x: f._n[0], y: f._n[1], z: f._n[2], w: 0 }), w = unit([p.x, p.y, p.z]), d = dot(w, LIGHT);
      const s = f.querySelector('.vd3-s'), h = f.querySelector('.vd3-h');
      if (s) s.setAttribute('opacity', clamp(0.26 * (1 - d), 0, 0.46).toFixed(3));
      if (h) h.setAttribute('opacity', clamp((d - 0.35) * 0.9, 0, 0.5).toFixed(3));
    });
  }
  const relightIn = root => root.querySelectorAll('.vd3-cube').forEach(relight);
  // while the dice move, follow every frame; stop when the stage settles
  function follow(st) {
    if (st._lit) return;
    const tick = () => { relightIn(st); if (st.isConnected && st.classList.contains('vd-rolling')) st._lit = requestAnimationFrame(tick); else { st._lit = 0; relightIn(st); } };
    st._lit = requestAnimationFrame(tick);
  }
  // dice drawn into the page by any route get their light on the next frame
  if (window.MutationObserver) {
    let queued = false;
    new MutationObserver(safe('dice-light', () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; document.querySelectorAll('.vd-stage').forEach(st => { if (!st.classList.contains('vd-rolling')) relightIn(st); }); });
    })).observe(document.documentElement, { childList: true, subtree: true });
  }
  function roll(g) {
    const vals = faceValues(g);
    if (!vals.length) return;
    relayout(g);
    // a new roll starts with no face marked as landed, so a stale highlight never stays behind
    g.querySelectorAll('.vd3-f.win').forEach(x => x.classList.remove('win'));
    const n = +g.dataset.count, sides = +g.dataset.sides, G = geom(sides), pips = usePips(g);
    // the result is chosen here, before any animation, so the motion never decides it
    const ks = Array.from({ length: n }, () => rand(vals.length));
    const picks = ks.map(k => vals[k]);
    // a cube has six faces: with more options than that, the face that lands is rewritten (never the one showing now)
    const cubes = Array.from(g.querySelectorAll('.vd3-cube')), many = vals.length > G.count, fIdx = ks.map(() => -1);
    if (many) cubes.forEach((cube, i) => {
      const shown = cube.querySelector('.win'), skip = shown ? +shown.dataset.i : -1, pool = [];
      for (let f = 0; f < G.count; f++) if (f !== skip) pool.push(f);
      const f = pool[rand(pool.length)], R = parseFloat(cube.closest('.vd3-cell').style.getPropertyValue('--R')) || 34;
      cube.querySelectorAll('.win').forEach(x => x.classList.remove('win'));
      cube.querySelector(`[data-i="${f}"]`).outerHTML = faceSvg(G, f, vals[ks[i]], R, false);
      fIdx[i] = f;
    });
    const faceOf = (k, i) => (many ? fIdx[i] : Math.max(0, G.label.indexOf(k)));
    const out = g.querySelector('output'), hidden = g.querySelector('input[data-var]'), go = g.querySelector('[data-vdgo]'), st = g.querySelector('.vd-stage');
    const settle = () => {
      st.querySelectorAll('.vd3-cell').forEach((cell, i) => {
        const cube = cell.querySelector('.vd3-cube');
        cube.style.transform = facing(G.faces[faceOf(ks[i], i)].fr);
        const f = cube.querySelector(`[data-i="${faceOf(ks[i], i)}"]`);
        if (f) f.classList.add('win');
      });
    };
    const finish = () => {
      settle();
      st.getAnimations({ subtree: true }).forEach(a => a.cancel());
      g._busy = false; go.disabled = false; st.classList.remove('vd-rolling');
      const text = resultText(picks);
      out.textContent = text; hidden.value = text;
      relightIn(st);
      if (window.PL_VARS && window.PL_VARS.onChange) window.PL_VARS.onChange(g.dataset.vd, text);
    };
    const md = mode();
    if (md === 'off') { finish(); st.classList.add('vd-fade'); setTimeout(() => st.classList.remove('vd-fade'), 160); return; }
    const c = cfg('diceroll'), D = (md === 'short' ? 950 : 1900) / c.speed;
    g._busy = true; go.disabled = true; out.textContent = '';
    st.classList.add('vd-rolling');
    st._side = Math.random() < 0.5 ? -1 : 1;
    let last = null;
    const rollFn = M.rolls[g.dataset.rollstyle] || M.rolls.tumble;
    const cells = Array.from(st.querySelectorAll('.vd3-cell')), rooms = cells.map(cell => room(cell, sides)), xs = sweeps(rooms, st._side, D);
    cells.forEach((cell, i) => {
      // each die is tossed in from the side, inside the stage from the first frame
      const a = rollFn(cell, faceOf(ks[i], i), sides, i * 110 / c.speed, D, md === 'short' ? c.intensity * 0.5 : c.intensity, rooms[i], xs[i]);
      last = a[0];
    });
    follow(st);
    let done = false;
    const end = () => { if (done) return; done = true; g._end = null; finish(); };
    g._end = end;
    if (last && last.finished) last.finished.then(end, end);
    setTimeout(end, D + n * 110 / c.speed + 900);
  }
  document.addEventListener('click', safe('dice3d', e => {
    const g = e.target.closest && e.target.closest('.vd');
    if (!g) return;
    // a tap on the table while the dice move skips straight to the result
    if (g._busy) { if (g._end && e.target.closest('.vd-stage')) { e.preventDefault(); g._end(); } return; }
    if (e.target.closest('[data-vdgo]')) return roll(g);
    const pre = e.target.closest('[data-vdsides]');
    if (pre) return setSides(g, +pre.dataset.vdsides);
    const st = e.target.closest('[data-vdstep]');
    if (!st) return;
    const dir = +st.dataset.vdstep;
    if (st.closest('[data-vdk]').dataset.vdk === 'sides') setSides(g, +g.dataset.sides + dir); else setCount(g, +g.dataset.count + dir);
  }));
  CSS.push(`
.vd{--vd-sh:rgba(80,58,32,.7);display:grid;gap:14px;padding-top:6px}
.vd-stage{order:1}
.vd-ctl{order:2}
.vd-out{order:3}
.vd-stage{display:flex;flex-direction:column;align-items:center;overflow:hidden;border-radius:var(--r-md);background:var(--surface)}
.vd3-rows{width:100%}
.vd3-row{position:relative;display:flex;justify-content:center;width:100%}
.vd3-row:first-child{margin-top:calc(var(--rowty,0px) * .15)}
.vd3-row::before{content:'';position:absolute;left:0;right:0;bottom:0;top:calc(var(--rowty,0px));background:var(--surface-3);border-top:1px solid var(--line)}
.vd3-cell{position:relative;display:block;flex:none;perspective:640px;perspective-origin:50% 30%}
.vd3-fly{position:absolute;inset:0;transform-style:preserve-3d;transform-origin:50% 75%}
.vd3-cube{position:absolute;left:50%;top:var(--cy);width:0;height:0;transform-style:preserve-3d}
.vd3-gl{position:absolute;left:50%;top:var(--cy);width:calc(var(--R) * 3.5);height:calc(var(--R) * 3.5);margin:calc(var(--R) * -1.75) 0 0 calc(var(--R) * -1.75);pointer-events:none}
.vd3-gl-on .vd3-f{visibility:hidden}
.vd-morph .vd3-gl{animation:vd-morph calc(.26s / var(--vm-s,1)) var(--ease) both}
.vd3-f{position:absolute;max-width:none;max-height:none;overflow:visible;backface-visibility:hidden;-webkit-backface-visibility:hidden}
.vd3-o{fill:none;stroke:var(--ink-2);stroke-linejoin:round}
.vd3-p{fill:url(#vd3-g);stroke:url(#vd3-g);stroke-linejoin:round}
.vd3-s{fill:var(--ink);stroke:var(--ink);stroke-linejoin:round}
.vd3-h{fill:oklch(99.5% .004 70);stroke:oklch(99.5% .004 70);stroke-linejoin:round}
.vd3-f text{fill:var(--ink);font-family:var(--ff-mono);font-weight:700}
.vd3-f circle{fill:var(--ink)}
.vd3-f.win .vd3-p{fill:var(--surface);stroke:var(--surface)}
.vd3-f.win .vd3-o{stroke:var(--accent)}
.vd3-f.win text{fill:var(--accent)}
.vd3-shadow{position:absolute;left:50%;top:var(--ty);width:calc(var(--R) * 2.4);height:calc(var(--R) * .5);margin:calc(var(--R) * -.1) 0 0 calc(var(--R) * -1.2);border-radius:50%;background:radial-gradient(ellipse at center,var(--vd-sh) 0,var(--vd-sh) 28%,transparent 70%);opacity:.4}
.vd-ctl{display:flex;flex-direction:column;gap:10px}
.vd-step{display:flex;align-items:center;gap:10px}
.vd-lab{flex:1;font:600 13px var(--ff-sans);color:var(--ink-3)}
.vd-step b{min-width:34px;text-align:center;font:700 16px var(--ff-mono);color:var(--ink)}
.vd-step button{display:flex;align-items:center;justify-content:center;width:44px;height:44px;border:0;border-radius:var(--r-md);background:var(--surface-3);color:var(--ink);box-shadow:var(--btn-rest);transition:transform var(--btn-spring),box-shadow .15s,background .15s}
.vd-step button:not(:disabled):hover{transform:translateY(var(--btn-lift));box-shadow:var(--btn-hover)}
.vd-step button:not(:disabled):active{transform:translateY(var(--btn-sink));box-shadow:var(--btn-down)}
.vd-step button:disabled{opacity:.4;box-shadow:none}
.vd-presets{display:flex;flex-wrap:wrap;gap:6px}
.vd-pre{min-width:40px;min-height:44px;padding:6px 8px;border:0;border-radius:999px;background:var(--surface-3);color:var(--ink-2);font:600 13px var(--ff-mono);box-shadow:var(--btn-rest);transition:transform var(--btn-spring),box-shadow .15s,background .15s}
.vd-pre:hover{transform:translateY(var(--btn-lift));box-shadow:var(--btn-hover)}
.vd-pre:active{transform:translateY(var(--btn-sink));box-shadow:var(--btn-down)}
.vd-pre.on{background:var(--accent);color:var(--on-accent);--rb-edge:color-mix(in oklch,var(--accent) 62%,black);box-shadow:inset 0 1px 0 color-mix(in oklch,white 32%,transparent),0 2px 0 var(--rb-edge)}
.vd-out{display:flex;flex-wrap:wrap;align-items:center;gap:10px}
.vd-out output{font-family:var(--ff-mono);flex:1;min-width:100px;padding:10px 14px;border:1px solid var(--line);border-radius:10px;font-weight:700}
.vd-out button{--rb-edge:color-mix(in oklch,var(--accent) 62%,black);min-height:44px;padding:8px 16px;border:0;border-radius:var(--r-md);background:var(--accent);color:var(--on-accent);font-weight:700}
.vd-out button:not(:disabled){box-shadow:inset 0 1px 0 color-mix(in oklch,white 32%,transparent),0 2px 0 var(--rb-edge),0 3px 6px -2px color-mix(in oklch,var(--ink) 28%,transparent);transition:transform var(--btn-spring),box-shadow .15s,background .15s,border-color .15s}
.vd-out button:not(:disabled):hover{transform:translateY(var(--btn-lift));box-shadow:inset 0 1px 0 color-mix(in oklch,white 38%,transparent),0 3px 0 var(--rb-edge),0 8px 12px -5px color-mix(in oklch,var(--ink) 35%,transparent)}
.vd-out button:not(:disabled):active{transform:translateY(var(--btn-sink));box-shadow:inset 0 1px 3px color-mix(in oklch,black 30%,transparent),0 0 0 var(--rb-edge)}
.vd-out button:disabled{opacity:.6;box-shadow:none}
.vd-morph .vd3-cube{animation:vd-morph calc(.26s / var(--vm-s,1)) var(--ease) both}
@keyframes vd-morph{0%{opacity:0;scale:.7}100%{opacity:1;scale:1}}
.vd-fade{animation:vd-fade .12s linear}
@keyframes vd-fade{0%{opacity:0}100%{opacity:1}}
@media (prefers-color-scheme:dark){.vd{--vd-sh:rgba(0,0,0,.8)}.vd3-h{fill:oklch(72% .01 70);stroke:oklch(72% .01 70)}}
@media (prefers-reduced-motion:reduce){.vd-morph .vd3-cube{animation:none!important}}
`);

  // ---- card deck: cut, riffle twice, square up, deal one card face up ----
  const DECK = 12;
  const DEAL = 1200;
  const CARDS = ['Ace', 'King', 'Queen', 'Jack', 'Ten'];
  // one deck type per shuffle: 'carddeck' follows the Settings choice, each 'deck_<id>' always uses its own shuffle
  const DECK_STYLES = ['overhand', 'riffle', 'hindu', 'strip', 'wash', 'faro', 'mongean', 'pile', 'charlier', 'cascade', 'cut', 'fan'];
  function deckHtml(v, m, val, style) {
    const opts = (m.options || []).map(o => String(o).split('|')[0].trim()).filter(Boolean), deck = opts.length ? opts : CARDS;
    return `<div class="vc${val ? ' drawn' : ''}" data-vc="${esc(v)}"${style ? ` data-shuffle="${style}"` : ''} data-options="${esc(JSON.stringify(deck))}"><div class="vc-table"><div class="vc-deck" aria-hidden="true">${Array.from({ length: DECK }, (_, i) => `<i class="vc-c" style="--i:${i}"></i>`).join('')}</div><div class="vc-slot"><div class="vc-card"><div class="vc-back"></div><div class="vc-face" data-vcface>${esc(val)}</div></div></div></div><div class="vc-row"><button type="button" data-vcdraw>Shuffle and draw</button><small data-vcleft>${deck.length} cards in the deck</small>${modeButton()}</div><input type="hidden" data-var="${esc(v)}" value="${esc(val)}"></div>`;
  }
  M.register('carddeck', (v, m, val) => deckHtml(v, m, val, ''));
  DECK_STYLES.forEach(id => M.register('deck_' + id, (v, m, val) => deckHtml(v, m, val, id)));
  // each card sits a little up and left of the one below it, so the stack shows its thickness
  const base = i => `translate(${f4(-i * 0.4)}px,${f4(-i * 1.4)}px)`;
  // a card at x, y from the deck's home spot, at height i in its pile, turned r degrees
  const at = (x, y, i, r) => `translate(${f4(x)}px,${f4(y)}px) ${base(i)} rotate(${f4(r || 0)}deg)`;
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  // Resolve when every animation has finished, never hang the control
  const all = (anims, cap) => Promise.race([Promise.all(anims.map(a => a.finished.catch(() => 0))), wait(cap)]);
  // leave a card resting at the end of a step, so the next step starts from a clean inline transform
  const lay = (c, t, z) => { c.style.transform = t; if (z != null) c.style.zIndex = z; c.getAnimations().forEach(a => a.cancel()); };
  // where the two halves and the gathered stack sit, measured on this table so they stay inside it
  function spots(g, amp) {
    const tb = g.querySelector('.vc-table'), dk = g.querySelector('.vc-deck');
    const W = tb.clientWidth || 310, home = dk.offsetLeft || 44, cw = dk.offsetWidth || 76;
    const mid = (W - cw) / 2 - home, spread = Math.max(40, Math.min((W - cw) / 2 - 14, 60 + 60 * amp));
    return { L: mid - spread, R: mid + spread, C: mid };
  }
  // One pass: cut into two halves, riffle them together one card at a time, square up with a tap.
  // The stack starts at x = from and ends gathered at the table centre P.C.
  // live(): false once the draw was skipped, so a stopped shuffle never starts its next step
  async function riffle(cards, S, amp, live, P, from) {
    const half = DECK / 2, order = cards.slice(), tilt = 9 * Math.min(amp, 1.4), lift = Math.max(10, 14 * Math.min(amp, 1.4));
    const sideX = left => (left ? P.L : P.R);
    // a half at its side, tilted towards the other half; j is the card's height in that half
    const sidePose = (left, j) => at(sideX(left), left ? 0 : -3, j, left ? tilt : -tilt);
    // cut: the upper half lifts off and swings right, the lower half slides left
    await all(order.map((c, i) => {
      const left = i < half, j = left ? i : i - half;
      const mx = from + (sideX(left) - from) * 0.5;
      return c.animate([
        { transform: at(from, 0, i, 0) },
        { transform: at(mx, left ? -4 : -lift, j, left ? tilt * 0.5 : -tilt * 0.5), offset: 0.45 },
        { transform: sidePose(left, j) }], { duration: 340 / S, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' });
    }), 340 / S + 600);
    if (!live()) return;
    order.forEach((c, i) => { const left = i < half; lay(c, sidePose(left, left ? i : i - half)); });
    // riffle: the top card of each half drops in turn, alternating sides, onto one stack in the centre
    const L = order.slice(0, half).reverse(), R = order.slice(half).reverse(), next = [];
    const startLeft = Math.random() < 0.5;
    for (let k = 0; k < DECK; k++) {
      const useLeft = (k % 2 === 0) === startLeft;
      const c = useLeft ? (L.length ? L.shift() : R.shift()) : (R.length ? R.shift() : L.shift());
      next.push(c);
    }
    // a small untidy landing, so the square up has something to tidy
    const jit = next.map(() => [(Math.random() - 0.5) * 7, (Math.random() - 0.5) * 6]);
    const anims = next.map((c, k) => {
      const i = order.indexOf(c), left = i < half, j = left ? i : i - half, x0 = sideX(left);
      const z = 100 + k;
      return c.animate([
        { transform: sidePose(left, j), zIndex: z },
        { transform: at(x0 + (P.C - x0) * 0.55, -lift, k, (left ? tilt : -tilt) * 0.3), zIndex: z, offset: 0.5, easing: 'ease-in' },
        { transform: at(P.C + jit[k][0], 0, k, jit[k][1]), zIndex: z }], { duration: 240 / S, delay: k * 80 / S, easing: 'ease-out', fill: 'forwards' });
    });
    await all(anims, (DECK * 80 + 240) / S + 600);
    if (!live()) return;
    next.forEach((c, k) => lay(c, at(P.C + jit[k][0], 0, k, jit[k][1]), k + 1));
    cards.length = 0; next.forEach(c => cards.push(c));
    // square up: the stack is tapped down on the table and every card lines up
    await all(cards.map((c, k) => c.animate([
      { transform: at(P.C + jit[k][0], 0, k, jit[k][1]) },
      { transform: at(P.C, 3, k, 0) + ' scale(1.03,.96)', offset: 0.5 },
      { transform: at(P.C, 0, k, 0) }], { duration: 220 / S, easing: 'ease-in-out', fill: 'forwards' })), 220 / S + 600);
    if (!live()) return;
    cards.forEach((c, k) => lay(c, at(P.C, 0, k, 0)));
  }
  // slide the squared stack from the table centre back to the deck's home spot
  async function gather(cards, S, live, from) {
    await all(cards.map((c, k) => c.animate([{ transform: at(from, 0, k, 0) }, { transform: at(0, 0, k, 0) }], { duration: 260 / S, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' })), 260 / S + 600);
    if (!live()) return;
    cards.forEach((c, k) => lay(c, base(k)));
  }
  // The dealt card grows to hold its text: wider first, then taller, and the table makes room for it
  function fitCard(g, text) {
    const tb = g.querySelector('.vc-table'), dk = g.querySelector('.vc-deck'), slot = g.querySelector('.vc-slot'), face = g.querySelector('[data-vcface]');
    if (!tb || !dk || !slot || !face) return;
    const left = dk.offsetLeft + dk.offsetWidth + 14, room = Math.max(76, Math.min(190, (tb.clientWidth || 310) - left - 12));
    const probe = face.cloneNode(false);
    probe.removeAttribute('data-vcface'); probe.textContent = text;
    probe.style.cssText = 'position:absolute;visibility:hidden;inset:auto;transform:none;height:auto;backface-visibility:visible;overflow:visible;overflow-wrap:normal';
    slot.appendChild(probe);
    // widest word sets the minimum width (min-content already includes padding and border), then the height follows
    probe.style.width = 'min-content';
    let w = Math.max(76, Math.min(room, Math.ceil(probe.getBoundingClientRect().width) + 6)), h = 106;
    probe.style.width = w + 'px';
    h = Math.max(106, Math.ceil(probe.getBoundingClientRect().height));
    // still taller than a card while there is room to widen: widen in steps
    while (h > 160 && w < room) { w = Math.min(room, w + 12); probe.style.width = w + 'px'; h = Math.max(106, Math.ceil(probe.getBoundingClientRect().height)); }
    probe.remove();
    w = Math.min(w, room);
    slot.style.width = w + 'px'; slot.style.height = h + 'px'; slot.style.left = 'auto'; slot.style.marginLeft = '0'; slot.style.right = '14px';
    tb.style.height = Math.max(164, 36 + h + 22) + 'px';
  }
  // ---- shuffle styles: riffle (default), overhand, fan and sweep; the setting lives in Settings, Randomiser motion ----
  // Shuffle registry. A shuffle is async (cards, S, amp, live, P, from): cards are the 12 .vc-c elements bottom to top (reorder the array
  // in place), the stack starts squared at x = from, and must end squared at the table centre P.C. fn.dur is its length in ms at speed 1.
  M.shuffles = M.shuffles || {};
  const SHUFFLES = ['riffle', 'overhand', 'fan'];
  function shuffleStyle() {
    let v = 'riffle';
    try { v = localStorage.getItem('pl.shuffleStyle') || 'riffle'; } catch (_) {}
    if (v === 'random') return SHUFFLES[rand(SHUFFLES.length)];
    return SHUFFLES.includes(v) ? v : 'riffle';
  }
  // Overhand: packets are peeled off the top and dropped in turn, so the order ends reversed by packet.
  // Same contract as riffle: the stack starts at x = from and ends squared at the table centre P.C.
  async function overhand(cards, S, amp, live, P, from) {
    const PK = 4, packets = [];
    for (let top = cards.length; top > 0; top -= PK) packets.push(cards.slice(Math.max(0, top - PK), top));
    const lift = Math.max(14, 20 * Math.min(amp, 1.4)), next = [].concat.apply([], packets);
    const jit = next.map(() => [(Math.random() - 0.5) * 6, (Math.random() - 0.5) * 5]);
    const anims = [];
    packets.forEach((pk, n) => {
      pk.forEach((c, j) => {
        const k = n * PK + j, i = cards.indexOf(c), z = 100 + k;
        anims.push(c.animate([
          { transform: at(from, 0, i, 0), zIndex: z },
          { transform: at(from + 34 * amp, -lift, i, 7), zIndex: z, offset: 0.4, easing: 'ease-in' },
          { transform: at(P.C + jit[k][0], 0, k, jit[k][1]), zIndex: z }], { duration: 260 / S, delay: n * 230 / S + j * 25 / S, easing: 'ease-out', fill: 'forwards' }));
      });
    });
    await all(anims, (packets.length * 230 + 260 + PK * 25) / S + 600);
    if (!live()) return;
    next.forEach((c, k) => lay(c, at(P.C + jit[k][0], 0, k, jit[k][1]), k + 1));
    cards.length = 0; next.forEach(c => cards.push(c));
    await all(cards.map((c, k) => c.animate([
      { transform: at(P.C + jit[k][0], 0, k, jit[k][1]) },
      { transform: at(P.C, 3, k, 0) + ' scale(1.03,.96)', offset: 0.5 },
      { transform: at(P.C, 0, k, 0) }], { duration: 220 / S, easing: 'ease-in-out', fill: 'forwards' })), 220 / S + 600);
    if (!live()) return;
    cards.forEach((c, k) => lay(c, at(P.C, 0, k, 0)));
  }
  // Fan and sweep: the deck spreads into an arc, the cards are mixed along it, then swept back into one stack
  async function fanSweep(cards, S, amp, live, P, from) {
    const n = cards.length, mid = (n - 1) / 2, reachX = Math.min(Math.max(30, (P.R - P.L) / 2 + 14), 74 + 10 * amp);
    const order = cards.slice(), next = cards.slice();
    for (let i = n - 1; i > 0; i--) { const j = rand(i + 1), t = next[i]; next[i] = next[j]; next[j] = t; }
    const arc = (k, spread) => at(P.C + ((k - mid) / mid) * reachX * spread, Math.abs(k - mid) * Math.abs(k - mid) * -0.32 * spread, k, ((k - mid) / mid) * 22 * spread);
    await all(order.map((c, i) => c.animate([
      { transform: at(from, 0, i, 0) },
      { transform: arc(i, 1) }], { duration: 300 / S, delay: i * 14 / S, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' })), (300 + n * 14) / S + 600);
    if (!live()) return;
    order.forEach((c, i) => lay(c, arc(i, 1)));
    // mix: every card slides to its new place in the arc, a little higher while it travels
    await all(next.map((c, k) => { const i = order.indexOf(c); return c.animate([
      { transform: arc(i, 1) },
      { transform: arc(Math.round((i + k) / 2), 1.05) + ' translateY(-14px)', offset: 0.5 },
      { transform: arc(k, 1) }], { duration: 420 / S, delay: k * 12 / S, easing: 'ease-in-out', fill: 'forwards' }); }), (420 + n * 12) / S + 600);
    if (!live()) return;
    next.forEach((c, k) => lay(c, arc(k, 1)));
    cards.length = 0; next.forEach(c => cards.push(c));
    // sweep: the arc closes into one squared stack, sideways first so the cards slap together
    await all(cards.map((c, k) => c.animate([
      { transform: arc(k, 1) },
      { transform: arc(k, 0.25), offset: 0.55 },
      { transform: at(P.C, 0, k, 0) }], { duration: 380 / S, delay: k * 10 / S, easing: 'ease-in-out', fill: 'forwards' })), (380 + n * 10) / S + 600);
    if (!live()) return;
    cards.forEach((c, k) => lay(c, at(P.C, 0, k, 0)));
  }
  riffle.dur = 1760; overhand.dur = 1300; fanSweep.dur = 1500;
  M.shuffles.riffle = M.shuffles.riffle || riffle; M.shuffles.overhand = M.shuffles.overhand || overhand; M.shuffles.fan = M.shuffles.fan || fanSweep;
  M.deck = { DECK, at, base, lay, all, wait, rand, f4, spots };
  async function drawCard(btn) {
    const g = btn.closest('[data-vc]');
    if (!g || g._busy) return;
    let all0 = [];
    try { all0 = JSON.parse(g.dataset.options || '[]'); } catch (_) {}
    if (!all0.length) return;
    if (!g._left || !g._left.length) g._left = all0.slice();
    const pick = g._left.splice(rand(g._left.length), 1)[0];
    const face = g.querySelector('[data-vcface]'), left = g.querySelector('[data-vcleft]'), hidden = g.querySelector('input[data-var]');
    const slotCard = g.querySelector('.vc-card');
    let valueSet = false, ended = false;
    const setValue = () => { if (valueSet) return; valueSet = true; face.textContent = pick; fitCard(g, pick); if (hidden) hidden.value = pick; if (window.PL_VARS && window.PL_VARS.onChange) window.PL_VARS.onChange(g.dataset.vc, pick); };
    const deckEl = g.querySelector('.vc-deck'), cards = Array.from(deckEl.querySelectorAll('.vc-c'));
    const done = () => {
      if (ended) return; ended = true;
      setValue();
      clearTimeout(g._watch); g._skip = null;
      // put every card back square, in its shuffled order, whatever step the motion stopped at
      [slotCard, deckEl].concat(cards).forEach(x => x.getAnimations().forEach(a => a.cancel()));
      cards.forEach((x, i) => { x.style.transform = base(i); x.style.zIndex = i + 1; });
      cards[cards.length - 1].style.visibility = 'hidden';
      g._busy = false; btn.disabled = false;
      g.classList.remove('shuffling', 'dealing'); g.classList.add('drawn');
      if (left) left.textContent = g._left.length ? g._left.length + ' card' + (g._left.length === 1 ? '' : 's') + ' left in the deck' : 'Deck empty, the next draw reshuffles';
    };
    const md = mode();
    if (md === 'off') return done();
    const style = g.dataset.shuffle || shuffleStyle();
    const c = cfg('carddeck'), S = c.speed * (md === 'short' ? 1.6 : 1), amp = 0.6 + c.intensity * 0.8;
    g._busy = true; btn.disabled = true;
    g.classList.remove('drawn', 'dealing'); g.classList.add('shuffling');
    cards.forEach(x => { x.style.visibility = ''; });
    // how long this draw should take: one pass is cut, riffle and square up, then the gather and the deal;
    // the watchdog waits half as long again plus a second, so it only ever lands a draw that has stalled
    const pass = (M.shuffles[style] || M.shuffles.riffle).dur || (340 + DECK * 80 + 240 + 220), plan = (md === 'full' ? pass + pass / 1.15 : pass) / S + (260 + DEAL) / S;
    // a tap on the table skips to the dealt card; the watchdog lands it if anything stalls
    let skipped = false;
    const live = () => !skipped;
    g._skip = () => { skipped = true; done(); };
    g._watch = setTimeout(done, Math.max(7000, plan * 1.5 + 1000));
    try {
      const P = spots(g, amp);
      const shuffle = M.shuffles[style] || M.shuffles.riffle;
      await shuffle(cards, S, amp, live, P, 0);
      if (skipped) return;
      if (md === 'full') { await shuffle(cards, S * 1.15, amp, live, P, P.C); if (skipped) return; }
      await gather(cards, S, live, P.C);
      if (skipped) return;
      // deal: the top card lifts off the deck, travels to the slot and turns face up
      setValue();
      const top = cards[cards.length - 1];
      const tr = top.getBoundingClientRect(), sr = slotCard.parentNode.getBoundingClientRect();
      const dx = tr.left - sr.left, dy = tr.top - sr.top;
      g.classList.remove('shuffling'); g.classList.add('dealing');
      top.style.visibility = 'hidden';
      const sh = slotCard.parentNode.querySelector('.vc-ds') || slotCard.parentNode.appendChild(Object.assign(document.createElement('i'), { className: 'vc-ds' })), T = DEAL / S;
      // anticipation (press down), arc up and across tilting, flip at the peak, drop with a squash, settle
      const e1 = 'cubic-bezier(.3,0,.2,1)', e2 = 'cubic-bezier(.4,0,.6,1)', e3 = 'cubic-bezier(.5,0,.9,.5)';
      await all([slotCard.animate([
        { transform: `translate(${f4(dx)}px,${f4(dy)}px) scale(1) rotateZ(0deg) rotateY(0deg)`, offset: 0, easing: 'ease-out' },
        { transform: `translate(${f4(dx)}px,${f4(dy + 4)}px) scale(.98) rotateZ(0deg) rotateY(0deg)`, offset: 0.1, easing: e1 },
        { transform: `translate(${f4(dx * 0.5)}px,${f4(dy * 0.5 - 19)}px) scale(1.1) rotateZ(-6deg) rotateY(0deg)`, offset: 0.34, easing: e2 },
        { transform: 'translate(0px,-18px) scale(1.1) rotateZ(3deg) rotateY(90deg)', offset: 0.6, easing: e2 },
        { transform: 'translate(0px,-10px) scale(1.06) rotateZ(-1deg) rotateY(165deg)', offset: 0.78, easing: e3 },
        { transform: 'translate(0px,0px) scale(1.04,.96) rotateZ(0deg) rotateY(180deg)', offset: 0.88, easing: 'ease-out' },
        { transform: 'translate(0px,0px) scale(.99,1.01) rotateZ(0deg) rotateY(180deg)', offset: 0.95, easing: 'ease-in-out' },
        { transform: 'translate(0px,0px) scale(1) rotateZ(0deg) rotateY(180deg)', offset: 1 }], { duration: T, fill: 'forwards' }),
      sh.animate([
        { transform: 'translate(0,4px) scale(.7,.5)', opacity: 0, offset: 0, easing: e1 },
        { transform: 'translate(0,11px) scale(.9,.8)', opacity: 0.2, offset: 0.34, easing: e2 },
        { transform: 'translate(0,18px) scale(.95,.9)', opacity: 0.26, offset: 0.6, easing: e3 },
        { transform: 'translate(0,3px) scale(1,.8)', opacity: 0.35, offset: 0.88, easing: 'ease-out' },
        { transform: 'translate(0,0) scale(1,.7)', opacity: 0, offset: 1 }], { duration: T, fill: 'both' })], T + 600);
    } catch (e) { /* fall through: the result still lands */ }
    done();
  }
  document.addEventListener('click', safe('deck3d', e => {
    const t = e.target.closest && e.target.closest('.vc-table');
    // the field is a <label>: preventDefault stops it forwarding this tap to the draw button and starting a new draw
    if (t) { const g = t.closest('[data-vc]'); if (g && g._busy && g._skip) { e.preventDefault(); return g._skip(); } }
    const b = e.target.closest && e.target.closest('[data-vcdraw]');
    if (b) drawCard(b);
  }));
  // Card backs are solid accent with a thin on accent frame; a light edge on each card shows the stack's thickness
  CSS.push(`
.vc{display:flex;flex-direction:column}
.vc-table{position:relative;height:164px;border-radius:var(--r-lg);background:var(--surface-3);border:1px solid var(--line-strong);box-shadow:inset 0 1px 3px oklch(18% 0.04 260 / .08);overflow:hidden}
.vc-deck,.vc-slot{position:absolute;top:36px;width:76px;height:106px}
.vc-deck{left:44px;z-index:1}
.vc-slot{left:min(202px,calc(100% - 90px));perspective:700px;z-index:2}
.vc.shuffling .vc-deck{z-index:3}
.vc-slot::before{content:'';position:absolute;inset:0;border:1.5px dashed var(--line-strong);border-radius:var(--r-lg);background:var(--surface-sunk);opacity:.9}
.vc-c{position:absolute;inset:0;box-sizing:border-box;border:1px solid var(--surface);border-radius:var(--r-lg);background:var(--accent);box-shadow:inset 0 0 0 5px var(--accent),inset 0 0 0 6px var(--on-accent),var(--shadow-sm);transform:translate(calc(var(--i) * -.4px),calc(var(--i) * -1.4px));z-index:calc(var(--i) + 1)}
.vc-c:first-child{box-shadow:inset 0 0 0 5px var(--accent),inset 0 0 0 6px var(--on-accent),var(--shadow-md)}
.vc-c,.vc-back{background-image:repeating-linear-gradient(45deg,color-mix(in oklch,var(--on-accent) 9%,transparent) 0 1px,transparent 1px 6px),repeating-linear-gradient(-45deg,color-mix(in oklch,var(--on-accent) 9%,transparent) 0 1px,transparent 1px 6px)}
.vc-c::after,.vc-back::after{content:'';position:absolute;inset:0;background:var(--on-accent);opacity:.8;-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Cpath d='M20 3 37 20 20 37 3 20Z' fill='none' stroke='black' stroke-width='1.6'/%3E%3Cpath d='M20 11 29 20 20 29 11 20Z' fill='black'/%3E%3C/svg%3E") center/46% no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Cpath d='M20 3 37 20 20 37 3 20Z' fill='none' stroke='black' stroke-width='1.6'/%3E%3Cpath d='M20 11 29 20 20 29 11 20Z' fill='black'/%3E%3C/svg%3E") center/46% no-repeat;pointer-events:none}
.vc-face::after{content:'';position:absolute;inset:0;background:var(--accent);-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'%3E%3Cpath d='M5 0 10 5 5 10 0 5Z'/%3E%3C/svg%3E") top 9px left 9px/8px 8px no-repeat,url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'%3E%3Cpath d='M5 0 10 5 5 10 0 5Z'/%3E%3C/svg%3E") bottom 9px right 9px/8px 8px no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'%3E%3Cpath d='M5 0 10 5 5 10 0 5Z'/%3E%3C/svg%3E") top 9px left 9px/8px 8px no-repeat,url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'%3E%3Cpath d='M5 0 10 5 5 10 0 5Z'/%3E%3C/svg%3E") bottom 9px right 9px/8px 8px no-repeat;pointer-events:none}
.vc-deck{transform-origin:50% 60%}
.vc-card{position:relative;width:100%;height:100%;opacity:0;transform-style:preserve-3d}
.vc-back,.vc-face{position:absolute;inset:0;box-sizing:border-box;display:flex;align-items:center;justify-content:center;border-radius:var(--r-lg);backface-visibility:hidden;-webkit-backface-visibility:hidden}
.vc-back{background:var(--accent);border:1px solid var(--surface);box-shadow:inset 0 0 0 5px var(--accent),inset 0 0 0 6px var(--on-accent)}
.vc-face{padding:12px 11px;background:var(--surface);border:2px solid var(--accent);box-shadow:var(--shadow-md);transform:rotateY(180deg);font:700 16px/1.25 var(--ff-sans);letter-spacing:-.005em;text-align:center;color:var(--ink);overflow:hidden;overflow-wrap:break-word;word-break:normal}
.vc-face::before{content:'';position:absolute;inset:4px;border:1px solid var(--accent-line);border-radius:calc(var(--r-lg) - 4px);pointer-events:none}
.vc-ds{position:absolute;left:8%;right:8%;bottom:-6px;height:14px;border-radius:50%;background:radial-gradient(ellipse at center,rgba(60,42,22,.6) 0,rgba(60,42,22,.25) 50%,transparent 72%);opacity:0;pointer-events:none;z-index:-1}
.vc.drawn .vc-card{opacity:1;transform:rotateY(180deg)}
.vc.dealing .vc-card{opacity:1}
.vc-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding-top:12px}
.vc-row button{--rb-edge:color-mix(in oklch,var(--accent) 62%,black);min-height:44px;padding:8px 14px;border:0;border-radius:var(--r-md);background:var(--accent);color:var(--on-accent);font-weight:700}
.vc-row button:not(:disabled){box-shadow:inset 0 1px 0 color-mix(in oklch,white 32%,transparent),0 2px 0 var(--rb-edge),0 3px 6px -2px color-mix(in oklch,var(--ink) 28%,transparent);transition:transform var(--btn-spring),box-shadow .15s,background .15s,border-color .15s}
.vc-row button:not(:disabled):hover{transform:translateY(var(--btn-lift));box-shadow:inset 0 1px 0 color-mix(in oklch,white 38%,transparent),0 3px 0 var(--rb-edge),0 8px 12px -5px color-mix(in oklch,var(--ink) 35%,transparent)}
.vc-row button:not(:disabled):active{transform:translateY(var(--btn-sink));box-shadow:inset 0 1px 3px color-mix(in oklch,black 30%,transparent),0 0 0 var(--rb-edge)}
.vc-row button:disabled{opacity:.6;box-shadow:none}
.vc-row small{color:var(--ink-3);font-size:var(--t-meta)}
`);
  // ---- random pick and random number: slot machine drums ----
  // Random pick is one 3D drum of option slats that winds back, spins and clunks onto the chosen option.
  // Random number is one drum per digit; every drum starts together and they stop left to right.
  // The result is chosen first with rand(); the drums only travel to it.
  const PICK_N = 16, PICK_H = 52, DIG_N = 10, DIG_H = 56, MAX_DIGITS = 9;
  const PICK_DEFAULT = ['Option A', 'Option B', 'Option C'];
  const radius = (n, h) => f4((h / 2) / Math.tan(Math.PI / n));
  const turn = deg => `rotateX(${f4(deg)}deg)`;
  const norm360 = d => ((d % 360) + 360) % 360;
  function drumHtml(n, h, labels, at, cls) {
    const a = 360 / n, r = radius(n, h);
    const faces = labels.map((t, i) => `<span class="vr-f" data-i="${i}" style="height:${h}px;margin-top:${-h / 2}px;transform:rotateX(${f4(-i * a)}deg) translateZ(${r}px)"><span class="vr-t">${esc(t)}</span></span>`).join('');
    return `<div class="vr-win ${cls}" style="--h:${h}px"><div class="vr-drum" data-at="${at}" style="transform:${turn(at * a)}">${faces}</div></div>`;
  }
  // Spin a drum down to face t: a short wind back, a fast spin that slows, a small overshoot, then the clunk
  function spinTo(drum, n, t, spins, dur, delay) {
    const a = 360 / n, cur = drum._ang != null ? drum._ang : (+drum.dataset.at || 0) * a, base = t * a;
    const k = Math.ceil((base - cur + spins * 360) / 360 - 1e-9), fin = base - 360 * k;
    drum._fin = norm360(base);
    return drum.animate([
      { transform: turn(cur), offset: 0, easing: 'ease-in-out' },
      { transform: turn(cur + a * 0.35), offset: 0.08, easing: 'cubic-bezier(.2,.7,.25,1)' },
      { transform: turn(fin - a * 0.3), offset: 0.86, easing: 'cubic-bezier(.3,0,.45,1)' },
      { transform: turn(fin), offset: 1 }], { duration: dur, delay, fill: 'forwards' });
  }
  function rest(drum, n, t) {
    if (drum._fin == null) drum._fin = norm360(t * 360 / n);
    drum.getAnimations().forEach(x => x.cancel());
    drum._ang = drum._fin; drum.dataset.at = t;
    drum.style.transform = turn(drum._fin);
  }
  const blur = (win, dur, delay) => win.animate([{ filter: 'blur(0)' }, { filter: 'blur(1.6px)', offset: 0.18 }, { filter: 'blur(1.2px)', offset: 0.55 }, { filter: 'blur(0)' }], { duration: dur, delay, easing: 'ease-out' });
  const clunk = el => el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.035,.94)', offset: 0.35 }, { transform: 'scale(1)' }], { duration: 220, easing: 'ease-out' });
  function report(g, value) {
    const hidden = g.querySelector('input[data-var]'), out = g.querySelector('.vr-out');
    if (out) out.textContent = value;
    if (hidden) hidden.value = value;
    if (window.PL_VARS && window.PL_VARS.onChange) window.PL_VARS.onChange(g.dataset.vr, value);
  }
  function numRange(m) {
    const o = m.options || [];
    let lo = parseInt(o[0], 10), hi = parseInt(o[1], 10);
    if (isNaN(lo)) lo = 1;
    if (isNaN(hi)) hi = 100;
    if (lo > hi) [lo, hi] = [hi, lo];
    return [lo, hi];
  }

  M.register('randompick', function (v, m, val) {
    const opts = (m.options || []).map(o => String(o).split('|')[0].trim()).filter(Boolean), list = opts.length ? opts : PICK_DEFAULT;
    // face 0 holds the current value; the slats below and above continue through the options in order
    const vi = list.indexOf(val), start = vi < 0 ? 0 : vi;
    const labels = Array.from({ length: PICK_N }, (_, i) => i === 0 ? (val || 'Ready to spin') : list[(start + (vi < 0 ? i - 1 : i) + list.length * PICK_N) % list.length]);
    return `<div class="vr vr-pick" data-vr="${esc(v)}" data-kind="randompick" data-options="${esc(JSON.stringify(list))}">
      <div class="vr-stage">${drumHtml(PICK_N, PICK_H, labels, 0, 'vr-pw')}<i class="vr-pay" aria-hidden="true"></i></div>
      <div class="vr-row"><button type="button" data-vrgo>Pick at random</button><small>${list.length} option${list.length === 1 ? '' : 's'}</small>${modeButton()}</div>
      <output class="vr-out" aria-live="polite">${esc(val)}</output><input type="hidden" data-var="${esc(v)}" value="${esc(val)}"></div>`;
  });
  M.register('randomnumber', function (v, m, val) {
    const [lo, hi] = numRange(m), D = Math.max(String(Math.abs(lo)).length, String(Math.abs(hi)).length);
    // very long numbers keep the host's own text reel
    if (D > MAX_DIGITS || hi - lo + 1 > 4294967295) return null;
    const n = parseInt(val, 10), has = !isNaN(n), digits = String(Math.abs(has ? n : 0)).padStart(D, '0').slice(-D).split('').map(Number);
    const nz = digits.findIndex(d => d !== 0), first = nz < 0 ? D - 1 : nz;
    const digitLabels = Array.from({ length: DIG_N }, (_, i) => String(i));
    return `<div class="vr vr-num${has ? '' : ' idle'}" data-vr="${esc(v)}" data-kind="randomnumber" data-lo="${lo}" data-hi="${hi}">
      <div class="vr-stage"><div class="vr-digits">${lo < 0 ? `<b class="vr-sign">${has && n < 0 ? '-' : ''}</b>` : ''}${digits.map((d, i) => drumHtml(DIG_N, DIG_H, digitLabels, d, 'vr-dw' + (has && i < first ? ' lead' : ''))).join('')}</div><i class="vr-pay" aria-hidden="true"></i></div>
      <div class="vr-row"><button type="button" data-vrgo>Generate number</button><small>${lo} to ${hi}</small>${modeButton()}</div>
      <output class="vr-out" aria-live="polite">${esc(val)}</output><input type="hidden" data-var="${esc(v)}" value="${esc(val)}"></div>`;
  });
  function markLeading(g) {
    const ws = Array.from(g.querySelectorAll('.vr-dw'));
    let lead = true;
    ws.forEach((w, i) => { const d = +w.querySelector('.vr-drum').dataset.at; if (d !== 0 || i === ws.length - 1) lead = false; w.classList.toggle('lead', lead); });
  }
  function spinDrums(g) {
    const kind = g.dataset.kind, md = mode(), stage = g.querySelector('.vr-stage'), go = g.querySelector('[data-vrgo]');
    let value = '', jobs = [];
    if (kind === 'randompick') {
      let list = [];
      try { list = JSON.parse(g.dataset.options || '[]'); } catch (_) {}
      if (!list.length) return report(g, 'No valid options');
      const pi = rand(list.length);
      value = list[pi];
      const drum = g.querySelector('.vr-drum'), a = 360 / PICK_N;
      const front = Math.round(norm360(drum._ang != null ? drum._ang : (+drum.dataset.at || 0) * a) / a) % PICK_N, t = (front + PICK_N / 2) % PICK_N;
      // relabel every slat out of sight; the chosen option sits on the far side and its neighbours follow the list
      drum.querySelectorAll('.vr-f').forEach((f, i) => {
        const fromFront = Math.min((i - front + PICK_N) % PICK_N, (front - i + PICK_N) % PICK_N);
        if (fromFront <= 2) return;
        const off = ((i - t + PICK_N + PICK_N / 2) % PICK_N) - PICK_N / 2;
        f.querySelector('.vr-t').textContent = list[((pi + off) % list.length + list.length) % list.length];
        f.classList.remove('win');
      });
      jobs.push({ drum, n: PICK_N, t, spins: md === 'short' ? 2 : 4, dur: md === 'short' ? 950 : 2000, delay: 0 });
    } else {
      const lo = +g.dataset.lo, hi = +g.dataset.hi, n = lo + rand(hi - lo + 1);
      value = String(n);
      const drums = Array.from(g.querySelectorAll('.vr-dw .vr-drum')), D = drums.length;
      const digits = String(Math.abs(n)).padStart(D, '0').slice(-D).split('').map(Number);
      drums.forEach((drum, j) => jobs.push({ drum, n: DIG_N, t: digits[j], spins: md === 'short' ? 1 : 2 + j, dur: md === 'short' ? 600 + j * 160 : 1050 + j * 380, delay: 0 }));
      g._sign = n < 0 ? '-' : '';
    }
    let ended = false;
    const land = () => {
      if (ended) return; ended = true;
      clearTimeout(g._watch); g._end = null;
      stage.getAnimations({ subtree: true }).forEach(x => x.cancel());
      jobs.forEach(j => {
        rest(j.drum, j.n, j.t);
        j.drum.querySelectorAll('.vr-f').forEach(f => f.classList.toggle('win', +f.dataset.i === j.t));
      });
      const sign = g.querySelector('.vr-sign');
      if (sign) sign.textContent = g._sign || '';
      if (kind === 'randomnumber') markLeading(g);
      g._busy = false; go.disabled = false;
      g.classList.remove('spinning', 'idle'); g.classList.add('landed');
      report(g, value);
      if (md !== 'off') stage.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.05)', offset: 0.4 }, { transform: 'scale(1)' }], { duration: 300, easing: 'cubic-bezier(.2,.9,.3,1.2)' });
    };
    if (md === 'off') return land();
    g._busy = true; go.disabled = true;
    g.classList.remove('landed', 'idle'); g.classList.add('spinning');
    g.querySelectorAll('.vr-f.win').forEach(f => f.classList.remove('win'));
    g.querySelectorAll('.vr-dw.lead').forEach(w => w.classList.remove('lead'));
    const sign = g.querySelector('.vr-sign');
    if (sign) sign.textContent = '';
    let longest = 0, lastAnim = null;
    jobs.forEach(j => {
      const an = spinTo(j.drum, j.n, j.t, j.spins, j.dur, j.delay), win = j.drum.parentNode;
      blur(win, j.dur * 0.9, j.delay);
      // each drum clunks as it stops, so a number lands digit by digit
      an.finished.then(() => { if (!ended) { rest(j.drum, j.n, j.t); clunk(win); } }, () => {});
      if (j.dur + j.delay >= longest) { longest = j.dur + j.delay; lastAnim = an; }
    });
    g._end = land;
    if (lastAnim) lastAnim.finished.then(() => setTimeout(land, 180), land);
    g._watch = setTimeout(land, longest + 1500);
  }
  document.addEventListener('click', safe('drums', e => {
    const g = e.target.closest && e.target.closest('.vr');
    if (!g) return;
    // a tap on the drums while they spin skips straight to the result; preventDefault keeps a host <label> from starting a new spin
    if (g._busy) { if (g._end && e.target.closest('.vr-stage')) { e.preventDefault(); g._end(); } return; }
    if (e.target.closest('[data-vrgo]')) spinDrums(g);
  }));
  CSS.push(`
.vr{display:flex;flex-direction:column;gap:10px;padding-top:6px}
.vr-stage{position:relative;display:flex;justify-content:center;padding:12px;border-radius:var(--r-md);background:var(--surface-3);border:1px solid var(--line);cursor:pointer;-webkit-tap-highlight-color:transparent}
.vr-win{position:relative;height:calc(var(--h) * 1.9);perspective:520px;overflow:hidden;border:1px solid var(--line);border-radius:10px;background:var(--surface);-webkit-mask-image:linear-gradient(transparent,#000 24%,#000 76%,transparent);mask-image:linear-gradient(transparent,#000 24%,#000 76%,transparent)}
.vr-pw{flex:1;max-width:320px}
.vr-drum{position:absolute;left:0;right:0;top:50%;height:0;transform-style:preserve-3d;will-change:transform}
.vr-f{position:absolute;left:0;right:0;top:0;display:flex;align-items:center;justify-content:center;box-sizing:border-box;padding:0 14px;background:var(--surface-2);border-top:1px solid var(--line);border-bottom:1px solid var(--line);backface-visibility:hidden;-webkit-backface-visibility:hidden}
.vr-t{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;text-align:center;font:700 15px/1.25 var(--ff-sans);color:var(--ink);overflow-wrap:anywhere}
.vr-f.win{background:var(--surface)}
.vr-f.win .vr-t{color:var(--accent)}
.vr-pay{position:absolute;left:4px;right:4px;top:50%;height:0;pointer-events:none}
.vr-pay::before,.vr-pay::after{content:'';position:absolute;top:-7px;border:7px solid transparent}
.vr-pay::before{left:0;border-left-color:var(--accent)}
.vr-pay::after{right:0;border-right-color:var(--accent)}
.vr-digits{display:flex;align-items:center;gap:6px}
.vr-dw{width:44px;flex:none}
.vr-dw .vr-f{padding:0}
.vr-dw .vr-t{font:700 30px/1 var(--ff-mono)}
.vr-dw.lead .vr-t,.vr-num.idle .vr-t{color:var(--ink-3);opacity:.45}
.vr-sign{min-width:18px;text-align:center;font:700 30px/1 var(--ff-mono);color:var(--accent)}
.vr-row{display:flex;flex-wrap:wrap;align-items:center;gap:12px}
.vr-row button[data-vrgo]{--rb-edge:color-mix(in oklch,var(--accent) 62%,black);min-height:44px;padding:8px 14px;border:0;border-radius:var(--r-md);background:var(--accent);color:var(--on-accent);font-weight:700}
.vr-row button[data-vrgo]:not(:disabled){box-shadow:inset 0 1px 0 color-mix(in oklch,white 32%,transparent),0 2px 0 var(--rb-edge),0 3px 6px -2px color-mix(in oklch,var(--ink) 28%,transparent);transition:transform var(--btn-spring),box-shadow .15s,background .15s,border-color .15s}
.vr-row button[data-vrgo]:not(:disabled):hover{transform:translateY(var(--btn-lift));box-shadow:inset 0 1px 0 color-mix(in oklch,white 38%,transparent),0 3px 0 var(--rb-edge),0 8px 12px -5px color-mix(in oklch,var(--ink) 35%,transparent)}
.vr-row button[data-vrgo]:not(:disabled):active{transform:translateY(var(--btn-sink));box-shadow:inset 0 1px 3px color-mix(in oklch,black 30%,transparent),0 0 0 var(--rb-edge)}
.vr-row button:disabled{opacity:.6;box-shadow:none}
@media (prefers-reduced-motion:reduce){.vd-step button,.vd-pre,.vd-out button,.vc-row button,.vr-row button[data-vrgo],.vm-rmode,.pl-rm-tab{transform:none!important}}
.vr-row small{color:var(--ink-3);font-size:var(--t-meta)}
.vr-out{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
`);
  const style = document.createElement('style');
  style.textContent = CSS.join('\n');
  document.head.appendChild(style);
  // one soft gradient shared by every die face: lighter at the top left, so each face reads as slightly domed
  if (!document.getElementById('vd3-defs')) {
    const d = document.createElement('div');
    d.id = 'vd3-defs'; d.setAttribute('aria-hidden', 'true'); d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    d.innerHTML = '<svg width="0" height="0"><defs><linearGradient id="vd3-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--surface)"/><stop offset="1" style="stop-color:var(--surface-3)"/></linearGradient></defs></svg>';
    (document.body || document.documentElement).appendChild(d);
  }
})();
