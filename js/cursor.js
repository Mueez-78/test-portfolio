/* Orbit dots cursor: a centre dot that follows the pointer with two small dots
   orbiting it. Decorative only: pointer-events: none, no click handlers, no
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

  /* size in px, orbit radius in px, orbit speed in turns per second */
  var STATE = {
    idle: { dot: 7, r: 14, v: 1 / 3 },
    hover: { dot: 9, r: 17, v: 1 / 2 },
    down: { dot: 5, r: 11, v: 1 / 3 }
  };

  var el, dotEl, sat, active = false, raf = 0, shown = false, native = false, hover = false, down = false;
  var px = 0, py = 0, started = false;
  var dot = 7, rad = 14, spd = 1 / 3, ang = 0, last = 0;

  var frame = function (now) {
    raf = requestAnimationFrame(frame);
    var dt = last ? Math.min(now - last, 64) / 1000 : 0; last = now;
    var t = down ? STATE.down : hover ? STATE.hover : STATE.idle;
    var k = 1 - Math.pow(0.0001, dt); /* frame-rate independent easing, about 90 ms to settle */
    dot += (t.dot - dot) * k; rad += (t.r - rad) * k; spd += (t.v - spd) * k;
    ang += spd * dt * Math.PI * 2;
    el.style.transform = 'translate3d(' + px + 'px,' + py + 'px,0)';
    dotEl.style.transform = 'scale(' + (dot / 7).toFixed(3) + ')';
    var cx = Math.cos(ang) * rad, cy = Math.sin(ang) * rad;
    sat[0].style.transform = 'translate3d(' + cx.toFixed(2) + 'px,' + cy.toFixed(2) + 'px,0)';
    sat[1].style.transform = 'translate3d(' + (-cx).toFixed(2) + 'px,' + (-cy).toFixed(2) + 'px,0)';
  };
  var run = function () { if (!raf && active) { last = 0; raf = requestAnimationFrame(frame); } };
  var halt = function () { if (raf) { cancelAnimationFrame(raf); raf = 0; } };

  var setShown = function (v) {
    if (v === shown || !el) return;
    shown = v; el.classList.toggle('show', v);
    if (v) run(); else halt();
  };

  var onMove = function (e) {
    px = e.clientX; py = e.clientY; started = true;
    if (!shown && !native) setShown(true);
  };
  var onOver = function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    native = !!t.closest(FIELDS); /* editable fields keep the native I-beam */
    hover = !native && !!t.closest(INTERACTIVE);
    setShown(!native && started);
  };
  var onOut = function (e) { if (!e.relatedTarget) setShown(false); };
  var onLeave = function () { setShown(false); };
  var onDown = function () { down = true; };
  var onUp = function () { down = false; };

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
    el.innerHTML = '<i class="cs"></i><i class="cs"></i><i class="cd"></i>';
    sat = [el.children[0], el.children[1]]; dotEl = el.children[2];
    if ('showPopover' in el) el.setAttribute('popover', 'manual');
    document.body.appendChild(el);
    promote();
    root.classList.add('cur-on');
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
    root.classList.remove('cur-on');
    if (el && el.parentNode) el.parentNode.removeChild(el);
    el = dotEl = sat = null; shown = native = hover = down = started = false;
    dot = 7; rad = 14; spd = 1 / 3;
  };
  var sync = function () { if (mqPointer.matches && !mqMotion.matches) enable(); else disable(); };

  sync();
  var listen = function (mq) { if (mq.addEventListener) mq.addEventListener('change', sync); else if (mq.addListener) mq.addListener(sync); };
  listen(mqPointer); listen(mqMotion);
  addEventListener('pagehide', disable);
})();
