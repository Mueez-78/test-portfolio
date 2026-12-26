/* Invert circle cursor: a decorative white circle with mix-blend-mode: difference.
   Only active for a precise hover-capable pointer and when reduced motion is not
   requested. It never handles clicks, never prevents defaults and has
   pointer-events: none, so every real event still reaches the page. */
(function () {
  'use strict';
  var mqPointer = matchMedia('(hover: hover) and (pointer: fine)');
  var mqMotion = matchMedia('(prefers-reduced-motion: reduce)');
  var root = document.documentElement;
  var BASE = 24, HOVER = 40, BIG = 48;
  var INTERACTIVE = 'a[href], button, summary, [role="button"], [data-open], [data-close], [data-theme-toggle], .row, .win, .view';
  var BIGGER = '.row';
  var FIELDS = 'input, textarea, select, [contenteditable=""], [contenteditable="true"]';

  var el, active = false, raf = 0, shown = false, native = false;
  var x = 0, y = 0, tx = 0, ty = 0, s = 1, ts = 1, started = false;
  var mo = null, dialogs = [];

  var frame = function () {
    raf = 0;
    x += (tx - x) * 0.4; y += (ty - y) * 0.4; s += (ts - s) * 0.22;
    el.style.transform = 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0) scale(' + s.toFixed(3) + ')';
    if (Math.abs(tx - x) > 0.05 || Math.abs(ty - y) > 0.05 || Math.abs(ts - s) > 0.002) raf = requestAnimationFrame(frame);
  };
  var kick = function () { if (!raf) raf = requestAnimationFrame(frame); };

  var setShown = function (v) {
    if (v === shown) return;
    shown = v; el.classList.toggle('show', v);
  };

  var onMove = function (e) {
    tx = e.clientX; ty = e.clientY;
    if (!started) { x = tx; y = ty; started = true; }
    setShown(!native);
    kick();
  };
  var onOver = function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    native = !!t.closest(FIELDS); /* editable fields keep the native I-beam */
    setShown(!native && started);
    var hit = !native && t.closest(INTERACTIVE);
    ts = hit ? (t.closest(BIGGER) ? BIG : HOVER) / BASE : 1;
    kick();
  };
  var onOut = function (e) { if (!e.relatedTarget) setShown(false); };
  var onLeave = function () { setShown(false); };

  /* The page's modal dialogs live in the browser top layer, which sits above
     any normal element. The cursor is a manual popover so it can join the top
     layer too, and it is re-promoted whenever a dialog opens so it stays on top. */
  var promote = function () {
    if (!el.showPopover) return;
    try { if (el.matches(':popover-open')) el.hidePopover(); el.showPopover(); } catch (err) {}
  };

  var enable = function () {
    if (active) return;
    active = true;
    el = document.createElement('div');
    el.className = 'cur'; el.setAttribute('aria-hidden', 'true');
    if ('showPopover' in el) el.setAttribute('popover', 'manual');
    document.body.appendChild(el);
    promote();
    root.classList.add('cur-on');
    document.addEventListener('mousemove', onMove, { passive: true });
    document.addEventListener('mouseover', onOver, { passive: true });
    document.addEventListener('mouseout', onOut, { passive: true });
    root.addEventListener('mouseleave', onLeave, { passive: true });
    window.addEventListener('blur', onLeave);
    dialogs = Array.prototype.slice.call(document.querySelectorAll('dialog'));
    mo = new MutationObserver(function () { promote(); });
    dialogs.forEach(function (d) { mo.observe(d, { attributes: true, attributeFilter: ['open'] }); });
  };
  var disable = function () {
    if (!active) return;
    active = false;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseover', onOver);
    document.removeEventListener('mouseout', onOut);
    root.removeEventListener('mouseleave', onLeave);
    window.removeEventListener('blur', onLeave);
    if (mo) { mo.disconnect(); mo = null; }
    root.classList.remove('cur-on');
    if (el && el.parentNode) el.parentNode.removeChild(el);
    el = null; shown = false; native = false; started = false; s = ts = 1;
  };
  var sync = function () { if (mqPointer.matches && !mqMotion.matches) enable(); else disable(); };

  sync();
  var listen = function (mq) { if (mq.addEventListener) mq.addEventListener('change', sync); else if (mq.addListener) mq.addListener(sync); };
  listen(mqPointer); listen(mqMotion);
  addEventListener('pagehide', disable);
})();
