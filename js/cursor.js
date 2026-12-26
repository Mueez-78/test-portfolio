/* Orbit dots: three small decorative dots that orbit the native mouse pointer.
   The real pointer is never hidden or replaced. Decorative only: pointer-events: none, no click handlers, no
   preventDefault, no stopPropagation. Active only for a precise hover-capable
   pointer when reduced motion is not requested; otherwise the native cursor is
   left alone. Colour comes from the --accent CSS variable (both themes). */
(function () {
  'use strict';
  var mqPointer = matchMedia('(hover: hover) and (pointer: fine)');
  var mqMotion = matchMedia('(prefers-reduced-motion: reduce)');
  var root = document.documentElement;
  var INTERACTIVE = 'a[href], button, summary, [role="button"], [data-open], [data-close], [data-theme-toggle], .row, .win, .view';
  var FIELDS = 'input, textarea, select, [contenteditable=""], [contenteditable="true"]';

  /* Dot sizes and orbit radii in px. The satellites sit close to the centre dot
     while the pointer is still, then spread out and orbit as the pointer's
     speed (px/s) rises, up to MAXR. */
  var BASE = { idle: 9, hover: 9, down: 8 }; /* resting distance from the pointer hotspot */
  var OX = 5, OY = 9; /* orbit centre: the middle of the native arrow, relative to its hotspot */
  var MAXR = 17, V0 = 40, V1 = 1500, STILL = 200;

  var el, sat, active = false, raf = 0, shown = false, native = false, hover = false, down = false;
  var px = 0, py = 0, lx = 0, ly = 0, started = false, lastMove = 0;
  var rad = 9, spd = 0, vel = 0, ang = 0, last = 0;
  var TAU = Math.PI * 2;
  var clamp = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };

  var frame = function (now) {
    raf = requestAnimationFrame(frame);
    var dt = last ? Math.min(now - last, 64) / 1000 : 0; last = now;
    var key = down ? 'down' : hover ? 'hover' : 'idle';
    var moving = now - lastMove < STILL;
    /* pointer speed since the previous frame, smoothed to avoid jitter */
    var inst = dt ? Math.hypot(px - lx, py - ly) / dt : 0; lx = px; ly = py;
    vel += (inst - vel) * (1 - Math.pow(0.001, dt));
    var t = moving ? clamp((vel - V0) / (V1 - V0)) : 0;
    var base = BASE[key];
    var tr = base + (MAXR - base) * Math.sqrt(t);      /* target orbit radius */
    var tv = moving && t > 0 ? 0.35 + 1.25 * t : 0;     /* target turns per second */
    var k = 1 - Math.pow(moving ? 0.0005 : 0.0001, dt);  /* returns a little slower than it opens */
    rad += (tr - rad) * k; spd += (tv - spd) * k;
    ang += spd * dt * TAU;
    /* once still, ease the angle to the resting arrangement so the dots regroup the same way every time */
    var rest = Math.round(ang / TAU) * TAU;
    if (!moving) ang += (rest - ang) * (1 - Math.pow(0.002, dt));
    el.style.transform = 'translate3d(' + (px + OX) + 'px,' + (py + OY) + 'px,0)';
    for (var i = 0; i < 3; i++) {
      var a = ang + i * TAU / 3;
      sat[i].style.transform = 'translate3d(' + (Math.cos(a) * rad).toFixed(2) + 'px,' + (Math.sin(a) * rad).toFixed(2) + 'px,0)';
    }
    /* nothing left to animate: pause the loop until the next movement */
    if (!moving && spd < 0.003 && Math.abs(rad - base) < 0.05 && Math.abs(rest - ang) < 0.01) raf = (cancelAnimationFrame(raf), 0);
  };
  var run = function () { if (!raf && active) { last = 0; raf = requestAnimationFrame(frame); } };
  var halt = function () { if (raf) { cancelAnimationFrame(raf); raf = 0; } };

  var setShown = function (v) {
    if (v === shown || !el) return;
    shown = v; el.classList.toggle('show', v);
    if (v) run(); else halt();
  };

  var onMove = function (e) {
    px = e.clientX; py = e.clientY; lastMove = performance.now();
    if (!started) { started = true; lx = px; ly = py; }
    run();
    if (!shown && !native) setShown(true);
  };
  var onOver = function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    native = !!t.closest(FIELDS); /* editable fields keep the native I-beam */
    hover = !native && !!t.closest(INTERACTIVE);
    run();
    setShown(!native && started);
  };
  var onOut = function (e) { if (!e.relatedTarget) setShown(false); };
  var onLeave = function () { setShown(false); };
  var onDown = function () { down = true; run(); };
  var onUp = function () { down = false; run(); };

  /* Modal dialogs sit in the browser top layer, above any normal element, so the
     cursor is a manual popover to join it, and is re-promoted when a dialog opens. */
  var promote = function () {
    if (!el || !el.showPopover) return;
    try { if (el.matches(':popover-open')) el.hidePopover(); el.showPopover(); } catch (err) {}
  };

  var mo = null;
  var enable = function () {
    if (active) return;
    active = true;
    el = document.createElement('div');
    el.className = 'cur'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<i class="cs"></i><i class="cs"></i><i class="cs"></i>';
    sat = [el.children[0], el.children[1], el.children[2]];
    if ('showPopover' in el) el.setAttribute('popover', 'manual');
    document.body.appendChild(el);
    promote();
    document.addEventListener('mousemove', onMove, { passive: true });
    document.addEventListener('mouseover', onOver, { passive: true });
    document.addEventListener('mouseout', onOut, { passive: true });
    document.addEventListener('mousedown', onDown, { passive: true, capture: true });
    document.addEventListener('mouseup', onUp, { passive: true, capture: true });
    root.addEventListener('mouseleave', onLeave, { passive: true });
    window.addEventListener('blur', onLeave);
    mo = new MutationObserver(promote);
    Array.prototype.forEach.call(document.querySelectorAll('dialog'), function (d) { mo.observe(d, { attributes: true, attributeFilter: ['open'] }); });
  };
  var disable = function () {
    if (!active) return;
    active = false; halt();
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseover', onOver);
    document.removeEventListener('mouseout', onOut);
    document.removeEventListener('mousedown', onDown, true);
    document.removeEventListener('mouseup', onUp, true);
    root.removeEventListener('mouseleave', onLeave);
    window.removeEventListener('blur', onLeave);
    if (mo) { mo.disconnect(); mo = null; }
    if (el && el.parentNode) el.parentNode.removeChild(el);
    el = sat = null; shown = native = hover = down = started = false;
    rad = 9; spd = 0; vel = 0;
  };
  var sync = function () { if (mqPointer.matches && !mqMotion.matches) enable(); else disable(); };

  sync();
  var listen = function (mq) { if (mq.addEventListener) mq.addEventListener('change', sync); else if (mq.addListener) mq.addListener(sync); };
  listen(mqPointer); listen(mqMotion);
  addEventListener('pagehide', disable);
})();
