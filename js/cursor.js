/* Halftone trail cursor effect.

   Port of the 21st.dev "HalftoneTrail" component (aayush-duhan/halftone-trail) to
   plain JavaScript. The engine below follows the component's own implementation:
   one WebGL canvas, a 512x512 ping-pong trail texture that decays each frame and is
   stamped with an elongated blob at the pointer, then drawn as a halftone dot grid.
   The shaders and the per-frame maths are the component's own. What changed is the
   host: no React, one full-viewport fixed overlay, window-level pointer tracking,
   colour from the theme accent, and the loop sleeps when nothing is moving.

   TEXT-SAFE WITHOUT MASKS. The canvas sits behind the page (z-index -1, above only
   the root background), so opaque panels, cards, the hero photo and the light
   editorial bands cover it naturally and all text is painted in front of it. No
   rectangle of the page is ever cut out of the trail. Text is protected by pointer
   logic instead: while the pointer is over text, links, buttons, media, the logo
   marquee or a light band, nothing new is stamped; existing marks just decay.

   The native pointer is never touched. The canvas has pointer-events:none, never
   calls preventDefault or stopPropagation, and exists only on fine-pointer devices
   without reduced motion. */
(function () {
  'use strict';

  /* the component's props, set for a quiet background trail (the reference demo is decay .965, brush .045, opacity 1, speed 38) */
  var CFG = {
    cellSize: 10, decay: 0.94, brushSize: 0.03, hoverBrushSize: 0.012,
    opacity: 0.68, hoverOpacity: 0.14, speedScale: 34.0,
    hoverSelector: 'a, button, [data-hover]'
  };
  var STAMP_MS = 180;  /* the pointer stamps only while it is actually moving */
  var SLEEP_MS = 3500; /* ~0.965^210: the trail is gone, so the loop can stop */

  var VS = 'attribute vec2 position; varying vec2 vUv; void main() { vUv = position * 0.5 + 0.5; gl_Position = vec4(position, 0.0, 1.0); }';
  var TRAIL_FS = [
    'precision mediump float;',
    'uniform sampler2D uPrevTrail; uniform vec2 uMouse; uniform vec2 uMouseDir; uniform float uVelocity; uniform float uDecay; uniform float uBrushSize; uniform float uAspect; uniform float uReveal;',
    'varying vec2 vUv;',
    'void main() {',
    '  float prev = texture2D(uPrevTrail, vUv).r * uDecay;',
    '  vec2 delta = vUv - uMouse; delta.x *= uAspect;',
    '  vec2 dir = length(uMouseDir) > 0.001 ? uMouseDir : vec2(0.0, 1.0);',
    '  float along = dot(delta, dir);',
    '  float perp = length(delta - along * dir);',
    '  float elongation = 1.0 + uVelocity * 2.0;',
    '  float blobDist = sqrt(along * along / elongation + perp * perp);',
    '  float blob = exp(-blobDist * blobDist / (uBrushSize * uBrushSize)) * uReveal;',
    '  gl_FragColor = vec4(min(prev + blob, 1.0), 0.0, 0.0, 1.0);',
    '}'
  ].join('\n');
  var HALF_FS = [
    '#extension GL_OES_standard_derivatives : enable',
    'precision highp float;',
    'uniform sampler2D uTrailTexture; uniform vec2 uResolution; uniform float uCellSize; uniform vec3 uColor; uniform float uOpacity;',
    'varying vec2 vUv;',
    'void main() {',
    '  vec2 pixel = vUv * uResolution;',
    '  vec2 cellCoord = floor(pixel / uCellSize);',
    '  vec2 cellCenter = (cellCoord + 0.5) * uCellSize;',
    '  vec2 cellCenterUv = cellCenter / uResolution;',
    '  float density = texture2D(uTrailTexture, cellCenterUv).r;',
    '  float dist = length(fract(pixel / uCellSize) - 0.5);',
    '  float radius = density * 0.47;',
    '  float aa = fwidth(dist);',
    '  float inDot = 1.0 - smoothstep(radius - aa, radius, dist);',
    '  float alpha = inDot * smoothstep(0.05, 0.2, density);',
    '  gl_FragColor = vec4(uColor, alpha * uOpacity);',
    '}'
  ].join('\n');

  var mqPointer = matchMedia('(hover: hover) and (pointer: fine)');
  var mqMotion = matchMedia('(prefers-reduced-motion: reduce)');
  var root = document.documentElement;

  function lerp(a, b, t) { return a + (b - a) * t; }
  function shader(gl, type, src) {
    var s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src); gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  }
  function program(gl, vs, fs) {
    var v = shader(gl, gl.VERTEX_SHADER, vs), f = shader(gl, gl.FRAGMENT_SHADER, fs), p = gl.createProgram();
    if (!v || !f || !p) return null;
    gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
    return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
  }
  function fbo(gl, w, h) {
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    var fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { fb: fb, texture: tex };
  }

  var inst = null;

  function create() {
    var canvas = document.createElement('canvas');
    canvas.className = 'htrail';
    canvas.setAttribute('aria-hidden', 'true');
    var gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: false });
    if (!gl) return null;
    gl.getExtension('OES_standard_derivatives');
    var tp = program(gl, VS, TRAIL_FS), hp = program(gl, VS, HALF_FS);
    if (!tp || !hp) return null;

    var U = function (p, n) { return gl.getUniformLocation(p, n); };
    var L = {
      tPos: gl.getAttribLocation(tp, 'position'), tPrev: U(tp, 'uPrevTrail'), tMouse: U(tp, 'uMouse'), tDir: U(tp, 'uMouseDir'),
      tVel: U(tp, 'uVelocity'), tDecay: U(tp, 'uDecay'), tBrush: U(tp, 'uBrushSize'), tAspect: U(tp, 'uAspect'), tReveal: U(tp, 'uReveal'),
      hPos: gl.getAttribLocation(hp, 'position'), hTrail: U(hp, 'uTrailTexture'), hRes: U(hp, 'uResolution'),
      hCell: U(hp, 'uCellSize'), hColor: U(hp, 'uColor'), hOpacity: U(hp, 'uOpacity')
    };
    var A = fbo(gl, 512, 512), B = fbo(gl, 512, 512);
    gl.bindFramebuffer(gl.FRAMEBUFFER, A.fb); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, B.fb); gl.clear(gl.COLOR_BUFFER_BIT);
    var quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);

    /* the trail is a 2D canvas colour read from the theme: canvas { color: var(--accent) } */
    var rgb = [0.2, 0.88, 0.63];
    var readColor = function () {
      var m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(getComputedStyle(canvas).color);
      if (m) rgb = [m[1] / 255, m[2] / 255, m[3] / 255];
    };

    var w = 0, h = 0;
    var mouseX = 0.5, mouseY = 0.5, prevX = 0.5, prevY = 0.5, dirX = 0, dirY = 1, velocity = 0;
    var hovering = false, reveal = 0, brush = CFG.brushSize, opac = CFG.opacity;
    var on = false, lastMove = 0, raf = 0, dead = false, protectedHere = false;

    function resize() {
      w = window.innerWidth; h = window.innerHeight;
      var d = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(w * d)); canvas.height = Math.max(1, Math.round(h * d));
    }

    function onMove(e) {
      if (e.pointerType === 'touch') return;
      var now = performance.now();
      if (!on) { /* re-entering the window: start here, do not streak from the last position */
        on = true;
        mouseX = prevX = e.clientX / w; mouseY = prevY = 1 - e.clientY / h; velocity = 0;
      } else {
        prevX = mouseX; prevY = mouseY;
        mouseX = e.clientX / w; mouseY = 1 - e.clientY / h;
        var dx = (mouseX - prevX) * (w / h || 1), dy = mouseY - prevY, len = Math.sqrt(dx * dx + dy * dy);
        velocity = Math.min(CFG.speedScale * len, 1);
        if (len > 1e-4) { dirX = dx / len; dirY = dy / len; }
      }
      var t = document.elementFromPoint(e.clientX, e.clientY);
      hovering = !!(t && t.closest && t.closest(CFG.hoverSelector));
      protectedHere = isProtected(t);
      lastMove = now;
      run();
    }
    /* pointer-aware suppression: no stamping over readable or interactive content */
    var TEXTY = 'h1, h2, h3, h4, h5, h6, p, li, dt, dd, label, figcaption, a, button, input, textarea, select, summary, img, svg, video, figure, nav, .btn, .mono, .tag, b, strong, small, dialog';
    var OFF = '#stack, #contact';
    function isProtected(t) {
      if (!t || !t.closest) return false;
      if (t.closest(OFF) || (t.closest('#about') && !t.closest('#about .band.dark'))) return true;
      if (t.closest(TEXTY)) return true;
      for (var n = t.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && /\S/.test(n.nodeValue)) return true; /* any element holding its own text */
      return false;
    }
    function onLeave() { on = false; }

    function tick(now) {
      raf = requestAnimationFrame(tick);
      if (now - lastMove > SLEEP_MS) { sleep(); return; }
      var d = Math.min(window.devicePixelRatio || 1, 2);
      var stamping = on && now - lastMove < STAMP_MS && !protectedHere;
      reveal = lerp(reveal, 1, 0.04);
      brush = lerp(brush, hovering ? CFG.hoverBrushSize : CFG.brushSize, 0.08);
      opac = lerp(opac, hovering ? CFG.hoverOpacity : CFG.opacity, 0.08);
      velocity *= 0.9;

      gl.bindFramebuffer(gl.FRAMEBUFFER, B.fb);
      gl.viewport(0, 0, 512, 512);
      gl.useProgram(tp);
      gl.enableVertexAttribArray(L.tPos); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.vertexAttribPointer(L.tPos, 2, gl.FLOAT, false, 0, 0);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, A.texture); gl.uniform1i(L.tPrev, 0);
      gl.uniform2f(L.tMouse, mouseX, mouseY); gl.uniform2f(L.tDir, dirX, dirY);
      gl.uniform1f(L.tVel, velocity); gl.uniform1f(L.tDecay, CFG.decay); gl.uniform1f(L.tBrush, brush);
      gl.uniform1f(L.tAspect, w / h || 1); gl.uniform1f(L.tReveal, stamping ? reveal : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      var t = A; A = B; B = t;

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(hp);
      gl.enableVertexAttribArray(L.hPos); gl.vertexAttribPointer(L.hPos, 2, gl.FLOAT, false, 0, 0);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, A.texture); gl.uniform1i(L.hTrail, 0);
      gl.uniform2f(L.hRes, canvas.width, canvas.height); gl.uniform1f(L.hCell, CFG.cellSize);
      gl.uniform3f(L.hColor, rgb[0], rgb[1], rgb[2]); gl.uniform1f(L.hOpacity, opac);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    function run() { if (!raf && !dead && !document.hidden) { readColor(); raf = requestAnimationFrame(tick); } }
    function sleep() {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    }
    function onVis() { if (document.hidden) sleep(); }
    function onLost(e) { e.preventDefault(); dead = true; sleep(); canvas.style.display = 'none'; }

    document.body.appendChild(canvas);
    resize(); readColor();

    var themeMo = new MutationObserver(function () { readColor(); });
    themeMo.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('blur', onLeave);
    root.addEventListener('mouseleave', onLeave, { passive: true });
    document.addEventListener('visibilitychange', onVis);
    canvas.addEventListener('webglcontextlost', onLost);

    return {
      destroy: function () {
        dead = true; sleep();
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('resize', resize);
        window.removeEventListener('blur', onLeave);
        root.removeEventListener('mouseleave', onLeave);
        document.removeEventListener('visibilitychange', onVis);
        canvas.removeEventListener('webglcontextlost', onLost);
        themeMo.disconnect();
        gl.deleteFramebuffer(A.fb); gl.deleteFramebuffer(B.fb); gl.deleteTexture(A.texture); gl.deleteTexture(B.texture);
        gl.deleteBuffer(quad); gl.deleteProgram(tp); gl.deleteProgram(hp);
        var ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext();
        if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      }
    };
  }

  function sync() {
    var want = mqPointer.matches && !mqMotion.matches;
    if (want && !inst) inst = create();
    else if (!want && inst) { inst.destroy(); inst = null; }
  }
  sync();
  var listen = function (mq) { if (mq.addEventListener) mq.addEventListener('change', sync); else if (mq.addListener) mq.addListener(sync); };
  listen(mqPointer); listen(mqMotion);
  addEventListener('pagehide', function () { if (inst) { inst.destroy(); inst = null; } });
})();
