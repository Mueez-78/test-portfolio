/* Particle figure for the Events section: an idle-only port of the 21st.dev
   "Particle Agent" (faceless bust made of particles, head follows the cursor,
   particles part around it). Plain WebGL, no dependencies. Only the idle look
   is kept: no other states, eyes, rings, arms or controls.

   Differences from the reference, for a decorative use:
   - transparent canvas, drawn in the theme's accent ink instead of white
   - about a third of the particles, and no per-frame CPU simulation: the
     arrival and the idle drift both run in the vertex shader from static
     buffers, so a frame costs one draw call
   - runs only while on screen and on desktop; no canvas at all on touch or
     narrow screens, and nothing is drawn if WebGL is unavailable
   - reduced motion draws one still frame */
(function () {
  'use strict';
  var host = document.querySelector('.evt-fig');
  if (!host) return;

  var mqDesktop = matchMedia('(min-width: 62.01rem)');
  var mqMotion = matchMedia('(prefers-reduced-motion: reduce)');
  var root = document.documentElement;
  var COUNT = 24000;

  /* ---------- the bust: a point cloud with normals ---------- */
  function mulberry(seed) {
    var a = seed;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp01(x) { return Math.min(1, Math.max(0, x)); }
  function smooth(a, b, x) { var t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); }
  function smoothMax(a, b, k) { var h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; }
  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }

  var BUST_TOP = 1, BUST_BOTTOM = -1.1, BUST_LIFT = 0.05, NECK = 0.16, SHOULDER = 1.0, COLLAR = -0.1;

  function section(y) {
    var t = (y - 0.5) / 0.5, hx = 0, hz = 0;
    if (Math.abs(t) < 1) {
      var c = Math.sqrt(1 - t * t);
      hx = 0.37 * c * (1 + 0.3 * t);
      hz = 0.42 * c * (1 + 0.2 * t);
    }
    var bx = 0, bz = 0;
    if (y < 0.3) {
      var slope = NECK + (COLLAR - y) * 1.9;
      bx = -smoothMax(-smoothMax(NECK, slope, 0.16), -SHOULDER, 0.3);
      bz = NECK + 0.14 * smooth(COLLAR, COLLAR - 0.5, y);
    }
    return {
      rx: smoothMax(hx, bx, 0.03),
      rz: smoothMax(hz, bz, 0.03),
      cz: -0.03 + 0.07 * smooth(-0.1, 0.25, y),
      n: 2 + 0.6 * smooth(COLLAR - 0.05, COLLAR - 0.55, y)
    };
  }
  function bustPoint(y, theta) {
    var s = section(y), c = Math.cos(theta), sn = Math.sin(theta), e = 2 / s.n;
    return [s.rx * Math.sign(c) * Math.pow(Math.abs(c), e), y, s.cz + s.rz * Math.sign(sn) * Math.pow(Math.abs(sn), e)];
  }
  function buildBust(count) {
    var rand = mulberry(7), STEPS = 600, dy = (BUST_TOP - BUST_BOTTOM) / STEPS;
    var cdf = new Float32Array(STEPS), total = 0, i;
    for (i = 0; i < STEPS; i++) {
      var a = section(BUST_TOP - i * dy), b = section(BUST_TOP - (i + 1) * dy);
      var girth = a.rx + a.rz + b.rx + b.rz;
      var slope = Math.hypot(dy, (b.rx + b.rz - a.rx - a.rz) / 2);
      total += girth * slope;
      cdf[i] = total;
    }
    var pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), EPS = 0.004;
    for (i = 0; i < count; i++) {
      var pick = rand() * total, lo = 0, hi = STEPS - 1;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (cdf[mid] < pick) lo = mid + 1; else hi = mid; }
      var y = BUST_TOP - (lo + rand()) * dy;
      var s = section(y), big = Math.max(s.rx, s.rz) || 1, theta = 0;
      for (var tries = 0; tries < 12; tries++) {
        theta = rand() * Math.PI * 2;
        if (rand() * big <= Math.hypot(s.rx * Math.sin(theta), s.rz * Math.cos(theta))) break;
      }
      var p = bustPoint(y, theta);
      var pa = bustPoint(y, theta + EPS), pb = bustPoint(y, theta - EPS), pc = bustPoint(y + EPS, theta), pd = bustPoint(y - EPS, theta);
      var tu = [pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]], tv = [pc[0] - pd[0], pc[1] - pd[1], pc[2] - pd[2]];
      var n = norm([tu[1] * tv[2] - tu[2] * tv[1], tu[2] * tv[0] - tu[0] * tv[2], tu[0] * tv[1] - tu[1] * tv[0]]);
      var out = p[0] * n[0] + (Math.max(0, y - 0.5) + 0.05) * n[1] + (p[2] - s.cz) * n[2];
      if (out < 0) n = [-n[0], -n[1], -n[2]];
      p[1] += BUST_LIFT;
      pos.set(p, i * 3); nor.set(n, i * 3);
    }
    return { pos: pos, nor: nor };
  }

  /* ---------- shaders (idle look only) ---------- */
  var VERT = [
    'attribute vec3 aPos; attribute vec3 aNor; attribute vec3 aSeed;',
    'uniform vec2 uCenter; uniform vec2 uScale; uniform float uSize; uniform float uTime; uniform float uArrive;',
    'uniform vec2 uBody; uniform vec2 uHead; uniform vec3 uPointer;',
    'varying float vAlpha;',
    'const float CAMERA = 5.0;',
    'const float CHIN = ' + BUST_LIFT.toFixed(3) + ';',
    'vec3 turn(vec3 v, vec2 by) {',
    '  float cy = cos(by.x), sy = sin(by.x), cp = cos(by.y), sp = sin(by.y);',
    '  vec3 a = vec3(cy * v.x + sy * v.z, v.y, -sy * v.x + cy * v.z);',
    '  return vec3(a.x, cp * a.y - sp * a.z, sp * a.y + cp * a.z);',
    '}',
    'void main() {',
    '  vec3 n0 = normalize(aNor + 0.0001);',
    '  float hy = aPos.y - CHIN;',
    /* arrival: loose dust settles into the figure, each particle on its own turn */
    '  float k = clamp(uArrive * 1.6 - aSeed.x * 0.6, 0.0, 1.0); k = k * k * (3.0 - 2.0 * k);',
    '  vec3 home = mix((aSeed - 0.5) * 6.0, aPos, k);',
    /* idle drift: a hair of wander so it is never perfectly still */
    '  vec3 drift = vec3(sin(uTime * (0.5 + aSeed.x) + aSeed.y * 6.283), cos(uTime * (0.4 + aSeed.y) + aSeed.z * 6.283), sin(uTime * (0.45 + aSeed.z) + aSeed.x * 6.283));',
    '  vec3 p = home + drift * 0.007;',
    /* pose: the head turns about the base of the neck, then the body a little */
    '  float bend = smoothstep(-0.05, 0.3, hy);',
    '  vec3 pivot = vec3(0.0, CHIN + 0.02, 0.0);',
    '  p = turn(p - pivot, uHead * bend) + pivot;',
    '  vec3 n = turn(n0, uHead * bend);',
    '  p = turn(p, uBody); n = turn(n, uBody);',
    '  float persp = CAMERA / (CAMERA - p.z);',
    '  vec2 screen = p.xy * persp;',
    /* the pointer parts the particles around it */
    '  vec2 away = screen - uPointer.xy;',
    '  float near = exp(-dot(away, away) * 14.0) * uPointer.z;',
    '  screen += normalize(away + 0.0001) * near * 0.09;',
    '  gl_Position = vec4(uCenter + screen * uScale, 0.0, 1.0);',
    /* lighting: faint where the surface faces the viewer, strong along the rim */
    '  vec3 toCamera = normalize(vec3(-p.xy, CAMERA - p.z));',
    '  float facing = dot(n, toCamera);',
    '  float rim = pow(1.0 - clamp(abs(facing), 0.0, 1.0), 2.4);',
    '  float key = max(dot(n, normalize(vec3(-0.5, 0.8, 0.55))), 0.0);',
    '  float bounce = max(dot(n, normalize(vec3(0.0, -0.85, 0.5))), 0.0);',
    '  float light = 0.07 + 0.45 * key * key + 1.1 * rim + 0.7 * pow(bounce, 3.0);',
    '  light += near * 0.45;',
    '  light *= mix(0.1, 1.0, smoothstep(-0.2, 0.15, facing));',
    '  light *= smoothstep(-1.0, -0.3, aPos.y);',
    '  light *= 0.85 + 0.15 * sin(uTime * 1.3 + aSeed.x * 40.0);',
    '  gl_PointSize = max(1.0, uSize * (0.8 + 0.7 * light) * persp * (0.75 + 0.5 * aSeed.y));',
    '  vAlpha = clamp(light * 1.7 + 0.04, 0.0, 1.0) * k;',
    '}'
  ].join('\n');
  var FRAG = [
    'precision mediump float; varying float vAlpha; uniform vec3 uColor;',
    'void main() {',
    '  float a = smoothstep(0.5, 0.25, length(gl_PointCoord - 0.5)) * vAlpha;',
    '  gl_FragColor = vec4(uColor * a, a);',
    '}'
  ].join('\n');

  function compile(gl, type, src) {
    var s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src); gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  }
  function parseColor(str) {
    str = (str || '').trim();
    var m = /^#([0-9a-f]{6})$/i.exec(str);
    if (m) return [parseInt(m[1].slice(0, 2), 16) / 255, parseInt(m[1].slice(2, 4), 16) / 255, parseInt(m[1].slice(4), 16) / 255];
    return [0.04, 0.48, 0.33];
  }
  var clamp = function (x, lo, hi) { return Math.min(hi, Math.max(lo, x)); };

  /* ---------- instance ---------- */
  var inst = null;

  function create() {
    var canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.className = 'evt-canvas';
    var gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true });
    if (!gl) return null;
    var vs = compile(gl, gl.VERTEX_SHADER, VERT), fs = compile(gl, gl.FRAGMENT_SHADER, FRAG), prog = gl.createProgram();
    if (!vs || !fs || !prog) return null;
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);

    var bust = buildBust(COUNT), rand = mulberry(11), seed = new Float32Array(COUNT * 3);
    for (var i = 0; i < seed.length; i++) seed[i] = rand();
    var buffers = [];
    function attr(name, data) {
      var b = gl.createBuffer(), loc = gl.getAttribLocation(prog, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
      buffers.push(b);
    }
    attr('aPos', bust.pos); attr('aNor', bust.nor); attr('aSeed', seed);
    var U = {};
    ['uCenter', 'uScale', 'uSize', 'uTime', 'uArrive', 'uBody', 'uHead', 'uPointer', 'uColor'].forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
    host.appendChild(canvas);

    var reduced = mqMotion.matches;
    var w = 0, h = 0, dpr = 1, unit = 100, cx = 0, cy = 0;
    var time = 0, arrive = reduced ? 1 : 0, lookX = 0, lookY = 0, px = 0, py = 0, presence = 0, on = false, mx = 0, my = 0;
    var raf = 0, last = 0, visible = false, dead = false;
    var color = [0.04, 0.48, 0.33];

    function readColor() {
      /* the section's own ink for the active theme; nudged darker for contrast on the light band */
      var cs = getComputedStyle(host), a = parseColor(cs.getPropertyValue('--accent-ink')), d = parseColor(cs.getPropertyValue('--light-ink'));
      color = [a[0] * 0.45 + d[0] * 0.55, a[1] * 0.45 + d[1] * 0.55, a[2] * 0.45 + d[2] * 0.55];
    }
    function resize() {
      var r = host.getBoundingClientRect();
      if (!r.width || !r.height) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width; h = r.height;
      var cw = Math.round(w * dpr), ch = Math.round(h * dpr);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; gl.viewport(0, 0, cw, ch); }
      cx = w / 2; cy = h / 2; unit = (h * 0.96) / 2.25; /* the bust is about 2.1 units tall */
      if (!raf) draw();
    }
    function draw() {
      if (!w) return;
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(U.uCenter, (cx / w) * 2 - 1, 1 - (cy / h) * 2);
      gl.uniform2f(U.uScale, (unit * 2) / w, (unit * 2) / h);
      gl.uniform1f(U.uSize, Math.max(1, unit * 0.0085) * dpr);
      gl.uniform1f(U.uTime, time);
      gl.uniform1f(U.uArrive, arrive);
      gl.uniform2f(U.uHead, lookX * 0.5, lookY * 0.24);
      gl.uniform2f(U.uBody, lookX * 0.12 + Math.sin(time * 0.4) * 0.05, lookY * 0.05 + Math.sin(time * 0.31) * 0.02);
      gl.uniform3f(U.uPointer, px, py, presence);
      gl.uniform3f(U.uColor, color[0], color[1], color[2]);
      gl.drawArrays(gl.POINTS, 0, COUNT);
    }
    function tick(now) {
      raf = requestAnimationFrame(tick);
      var dt = Math.min(0.033, (now - last) / 1000); last = now;
      time += dt; arrive = Math.min(1, arrive + dt / 2.2);
      /* the pointer, in shape units around the figure's centre (read each frame: the page scrolls) */
      var r = canvas.getBoundingClientRect(), ux = (mx - r.left - cx) / unit, uy = -(my - r.top - cy) / unit;
      presence += ((on ? 1 : 0) - presence) * Math.min(1, dt * 5);
      if (on) { var q = Math.min(1, dt * 12); px += (ux - px) * q; py += (uy - py) * q; }
      var lazy = Math.min(1, dt * 3);
      lookX += ((on ? clamp(ux / 3.5, -1, 1) : 0) - lookX) * lazy;
      lookY += ((on ? clamp(-uy / 3, -1, 1) : 0) - lookY) * lazy;
      draw();
    }
    function run() { if (!raf && visible && !reduced && !dead && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick); } }
    function halt() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }

    var io = new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) run(); else halt(); });
    io.observe(host);
    var ro = new ResizeObserver(resize); ro.observe(host);
    var onMove = function (e) { if (e.pointerType === 'touch') return; mx = e.clientX; my = e.clientY; on = true; };
    var onLeave = function () { on = false; };
    var onVis = function () { if (document.hidden) halt(); else run(); };
    var onLost = function (e) { e.preventDefault(); dead = true; halt(); canvas.style.display = 'none'; };
    document.addEventListener('pointermove', onMove, { passive: true });
    root.addEventListener('mouseleave', onLeave, { passive: true });
    document.addEventListener('visibilitychange', onVis);
    canvas.addEventListener('webglcontextlost', onLost);
    /* the accent changes with the theme; a still frame needs a manual redraw */
    var mo = new MutationObserver(function () { readColor(); if (!raf) draw(); });
    mo.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    readColor(); resize();

    return {
      destroy: function () {
        dead = true; halt();
        io.disconnect(); ro.disconnect(); mo.disconnect();
        document.removeEventListener('pointermove', onMove);
        root.removeEventListener('mouseleave', onLeave);
        document.removeEventListener('visibilitychange', onVis);
        canvas.removeEventListener('webglcontextlost', onLost);
        buffers.forEach(function (b) { gl.deleteBuffer(b); });
        gl.deleteProgram(prog); gl.deleteShader(vs); gl.deleteShader(fs);
        var ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext();
        if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      }
    };
  }

  function sync() {
    if (mqDesktop.matches) { if (!inst) inst = create(); }
    else if (inst) { inst.destroy(); inst = null; }
  }
  sync();
  var listen = function (mq) { if (mq.addEventListener) mq.addEventListener('change', function () { if (inst) { inst.destroy(); inst = null; } sync(); }); };
  listen(mqDesktop); listen(mqMotion);
  addEventListener('pagehide', function () { if (inst) { inst.destroy(); inst = null; } });
})();
