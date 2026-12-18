(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* scroll reveal: once only. An element is revealed the first time it enters
     the viewport and keeps that state. Anything the viewport has already moved
     past (fast scroll, menu jump, anchor link) is revealed too, so nothing is
     ever left hidden above the reader. */
  var pending = $$('.rv');
  function reveal(el) { el.classList.add('in'); }
  if ('IntersectionObserver' in window && !still) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { reveal(e.target); io.unobserve(e.target); } });
      pending = pending.filter(function (el) { return !el.classList.contains('in'); });
    }, { threshold: 0.12 });
    pending.forEach(function (el) { io.observe(el); });
    var queued = false;
    var sweep = function () {
      queued = false;
      pending = pending.filter(function (el) {
        if (el.classList.contains('in')) return false;
        if (el.getBoundingClientRect().bottom <= 0) { reveal(el); io.unobserve(el); return false; }
        return true;
      });
    };
    var queue = function () { if (!queued) { queued = true; requestAnimationFrame(sweep); } };
    addEventListener('scroll', queue, { passive: true });
    addEventListener('hashchange', queue);
    addEventListener('resize', queue);
    addEventListener('load', queue);
  } else { pending.forEach(reveal); }


  /* opening sequence (first visit per session): a terminal window "boots" with
     purely visual messages, the name types in, then the three headline lines rise
     in one after another. Nothing here is a real operation. Skippable with a
     click, key or scroll. js/gate.js has already hidden the headline. */
  var lead = 0, root = document.documentElement;
  var ov = $('#intro');
  if (ov && root.classList.contains('intro-on') && !still) {
    lead = 4400 * 1.3;
    try { sessionStorage.setItem('intro-seen', '1'); } catch (e) {}
    var body = $('.body', ov), nm = $('.nm', ov);
    var spans = $$('h1.big > span'), timers = [], over = false;
    var cur = document.createElement('i'); cur.className = 'caret';
    var at = function (ms, fn) { timers.push(setTimeout(fn, ms * 1.3)); };
    var typeInto = function (el, text, start, step) {
      for (var i = 1; i <= text.length; i++) (function (n) { at(start + n * step, function () { el.textContent = text.slice(0, n); }); })(i);
    };
    /* add a line at time `when`; the cursor follows the line being typed */
    var addLine = function (when, tag, text, cls, step) {
      var x = document.createElement('span');
      at(when, function () {
        var row = document.createElement('div'); row.className = 'tl ' + cls;
        var t = document.createElement('b'); t.textContent = tag;
        row.appendChild(t); row.appendChild(x); row.appendChild(cur); body.appendChild(row);
      });
      typeInto(x, text, when, step);
    };
    var onSkip = function () { finish(); };
    var evs = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
    var finish = function () {
      if (over) return; over = true;
      timers.forEach(clearTimeout);
      evs.forEach(function (ev) { document.removeEventListener(ev, onSkip, true); });
      ov.classList.add('off');
      spans.forEach(function (s, i) { at(i * 300, function () { s.classList.add('go'); if (cur.parentNode) cur.parentNode.removeChild(cur); s.appendChild(cur); }); });
      at(spans.length * 300 + 900, function () {
        if (cur.parentNode) cur.parentNode.removeChild(cur);
        root.classList.remove('intro-on');
      });
    };
    addLine(400, 'root@muiz:~$', './initialize.sh', 'cmd', 35);
    addLine(1150, '[ OK ]', 'Initializing portfolio environment...', 'ok', 9);
    addLine(1500, '[ OK ]', 'Loading developer profile...', 'ok', 9);
    addLine(1850, '[ OK ]', 'Preparing software projects...', 'ok', 9);
    addLine(2200, '[ OK ]', 'Loading IoT & embedded systems...', 'ok', 9);
    addLine(2550, '[ OK ]', 'Initializing security modules...', 'ok', 9);
    addLine(2950, '[ SUCCESS ]', 'Portfolio ready.', 'ok done', 20);
    addLine(3450, 'root@muiz:~$', '', 'cmd', 1);
    at(4000, function () { ov.classList.add('named'); });
    typeInto(nm, 'MUIZUDDIN', 4000, 45);
    at(4550, finish);
    evs.forEach(function (ev) { document.addEventListener(ev, onSkip, { passive: true, capture: true }); });
  }

  /* colour theme: Developer Mode (default) or Cyber Mode. Only the data-theme
     attribute changes; every colour comes from the tokens in css/style.css. */
  var tbtns = $$('[data-theme-toggle]');
  var paint = function () {
    var cyber = root.getAttribute('data-theme') === 'cyber';
    tbtns.forEach(function (b) {
      b.hidden = false;
      $('span', b).textContent = cyber ? 'Dev mode' : 'Cyber mode';
      b.setAttribute('aria-label', cyber ? 'Switch to Developer Mode (green theme)' : 'Switch to Cyber Mode (red theme)');
    });
    var m = $('meta[name="theme-color"]');
    if (m) m.setAttribute('content', cyber ? '#100f10' : '#0a0c0b');
  };
  paint();
  var applyTheme = function (cyber) {
    if (!still) { root.classList.add('theme-fade'); setTimeout(function () { root.classList.remove('theme-fade'); }, 350); }
    if (cyber) root.setAttribute('data-theme', 'cyber'); else root.removeAttribute('data-theme');
    try { localStorage.setItem('theme', cyber ? 'cyber' : 'dev'); } catch (e) {}
    paint();
  };
  /* Switching plays a short terminal animation first (visual only, no real
     operations). The theme and localStorage change only when it completes, so
     an interrupted animation never saves a half-switched state. */
  var ts = $('#ts'), tsBusy = false;
  var SCRIPTS = {
    cyber: { title: 'CYBER-TERMINAL // AUTHORIZATION', apply: 2750, end: 3150, lines: [
      [450, 'root@muiz:~$', './cyber_mode.sh', 'cmd', 30], [850, '[ INIT ]', 'Initializing cyber environment...', 'ok', 8],
      [1100, '[ LOAD ]', 'Loading security interface...', 'ok', 8], [1350, '[ AUTH ]', 'Verifying mode authorization...', 'ok', 8],
      [1650, '[ OK ]', 'Authorization accepted.', 'ok', 8], [1900, '[ ACCESS GRANTED ]', '', 'ok grant', 22], [2250, '[ OK ]', 'CYBER MODE ACTIVATED', 'ok', 18]] },
    dev: { title: 'DEV-TERMINAL // ENVIRONMENT', apply: 1750, end: 2150, lines: [
      [300, 'root@muiz:~$', './developer_mode.sh', 'cmd', 25], [700, '[ INIT ]', 'Restoring developer environment...', 'ok', 8],
      [1000, '[ OK ]', 'Developer interface restored.', 'ok', 8], [1250, '[ OK ]', 'DEVELOPER MODE ACTIVATED', 'ok', 18]] }
  };
  var runSwitch = function (toCyber) {
    var sc = SCRIPTS[toCyber ? 'cyber' : 'dev'], tb = [], cur = document.createElement('i'), done = false;
    var body = $('.body', ts);
    var SLOW = 1.75; /* stretch the whole script a little */
    var at = function (ms, fn) { tb.push(setTimeout(fn, ms * SLOW)); };
    var finish = function () {
      if (done) return; done = true;
      tb.forEach(clearTimeout);
      if (cur.parentNode) cur.parentNode.removeChild(cur);
      ts.classList.remove('on', 'out'); body.textContent = ''; tsBusy = false;
      if ((root.getAttribute('data-theme') === 'cyber') !== toCyber) applyTheme(toCyber);
    };
    try {
      ts.setAttribute('data-tone', toCyber ? 'cyber' : 'dev');
      $('.bar span', ts).textContent = sc.title;
      cur.className = 'caret'; body.textContent = '';
      ts.classList.remove('out'); ts.classList.add('on');
      sc.lines.forEach(function (L) {
        var x = document.createElement('span');
        at(L[0], function () {
          var row = document.createElement('div'); row.className = 'tl ' + L[3];
          if (L[1]) { var t = document.createElement('b'); t.textContent = L[1]; row.appendChild(t); }
          row.appendChild(x); row.appendChild(cur); body.appendChild(row);
        });
        for (var i = 1; i <= L[2].length; i++) (function (n) { at(L[0] + n * L[4], function () { x.textContent = L[2].slice(0, n); }); })(i);
      });
      at(sc.apply, function () { applyTheme(toCyber); ts.classList.add('out'); });
      at(sc.end, finish);
      at(6000, finish);
    } catch (e) { finish(); }
  };
  tbtns.forEach(function (b) {
    b.addEventListener('click', function () {
      if (tsBusy) return;
      var toCyber = root.getAttribute('data-theme') !== 'cyber';
      var dlg = b.closest('dialog');
      if (dlg && dlg.open) dlg.close();
      if (still || !ts) { applyTheme(toCyber); return; }
      tsBusy = true;
      runSwitch(toCyber);
    });
  });

  /* About stats: a short "system reading" before the real values settle in.
     The real text is in the HTML (no-JS, reduced motion and search engines see
     it). With motion allowed, the values are scrambled until the block first
     scrolls into view, then each card settles on its final text. Plays once. */
  var facts = $('.facts');
  if (facts && !still && 'IntersectionObserver' in window) {
    var cards = $$('div', facts).map(function (d) {
      var v = $('strong', d), t = $('span', d), sr = document.createElement('span');
      sr.className = 'sr-only'; sr.textContent = v.textContent + ' ' + t.textContent; d.appendChild(sr);
      v.setAttribute('aria-hidden', 'true'); t.setAttribute('aria-hidden', 'true');
      return { d: d, v: v, t: t, sr: sr, fv: v.textContent, ft: t.textContent };
    });
    var digit = function () { return String(Math.floor(Math.random() * 10)); };
    var letter = function () { return String.fromCharCode(65 + Math.floor(Math.random() * 26)); };
    var pick = function (a) { return a[Math.floor(Math.random() * a.length)]; };
    var gens = [
      { v: digit, t: ['counting projects', 'reading work log', 'indexing builds'] },
      { v: digit, t: ['detecting boards...', 'ESP32 · ESP8266', 'Pi · Pi Zero', 'loading hardware'] },
      { v: function () { return String(1000 + Math.floor(Math.random() * 2000)); }, t: ['reading showcase', 'FYP 2026', 'checking record'] },
      { v: function () { return letter() + letter() + ' · ' + letter() + letter(); }, t: ['reading languages', 'loading profile', 'language check'] }
    ];
    var ftimers = [], fdone = false;
    var scramble = function (i) { var c = cards[i], g = gens[i]; c.v.textContent = g.v(); c.t.textContent = pick(g.t); };
    cards.forEach(function (c, i) {
      c.d.style.height = c.d.offsetHeight + 'px'; c.d.style.overflow = 'hidden'; /* no layout shift while text changes */
      c.v.classList.add('scr'); c.t.classList.add('scr'); scramble(i);
    });
    var settle = function (i) {
      var c = cards[i];
      c.v.textContent = c.fv; c.t.textContent = c.ft;
      c.v.classList.remove('scr'); c.t.classList.remove('scr');
      c.v.removeAttribute('aria-hidden'); c.t.removeAttribute('aria-hidden');
      if (c.sr.parentNode) c.sr.parentNode.removeChild(c.sr);
      c.d.style.height = ''; c.d.style.overflow = '';
    };
    var run = function () {
      if (fdone) return; fdone = true;
      cards.forEach(function (c, i) {
        var stop = 1300 + i * 220, n = 0;
        var tick = setInterval(function () {
          n++; c.v.textContent = gens[i].v();
          if (n % 3 === 0) c.t.textContent = pick(gens[i].t);
        }, 70);
        ftimers.push(tick);
        ftimers.push(setTimeout(function () { clearInterval(tick); settle(i); }, stop));
      });
    };
    var fio = new IntersectionObserver(function (es) {
      if (es.some(function (e) { return e.isIntersecting; })) { fio.disconnect(); run(); }
    }, { threshold: 0.5 });
    fio.observe(facts);
    addEventListener('pagehide', function () { fio.disconnect(); ftimers.forEach(function (t) { clearInterval(t); clearTimeout(t); }); });
  }

  /* hero typewriter: the first phrase is already in the HTML, so reduced motion
     and no-JS keep a stable phrase. The loop runs on one timer and pauses while
     the tab is hidden. */
  var tw = $('#typed');
  if (tw && !still) {
    var words = ['Cybersecurity', 'Software Development', 'IoT Engineering', 'Network Security'];
    var wi = 0, ci = 0, del = false, tid = 0;
    tw.textContent = '';
    var tick = function () {
      var w = words[wi], wait;
      if (!del) {
        ci++; tw.textContent = w.slice(0, ci);
        if (ci === w.length) { del = true; wait = 1500; } else { wait = 75 + Math.random() * 25; }
      } else {
        ci--; tw.textContent = w.slice(0, ci);
        if (ci === 0) { del = false; wi = (wi + 1) % words.length; wait = 350; } else { wait = 40 + Math.random() * 15; }
      }
      tid = setTimeout(tick, wait);
    };
    tid = setTimeout(tick, 700 + lead);
    document.addEventListener('visibilitychange', function () {
      clearTimeout(tid);
      if (!document.hidden) tid = setTimeout(tick, 300);
    });
  }

  /* active section in sidebar */
  var links = $$('.side nav a');
  var secs = links.map(function (a) { return $(a.getAttribute('href')); });
  function spy() {
    var y = window.scrollY + window.innerHeight * 0.35, cur = -1;
    secs.forEach(function (s, i) { if (s && s.offsetTop <= y) cur = i; });
    links.forEach(function (a, i) { a.classList.toggle('on', i === cur); });
  }
  addEventListener('scroll', spy, { passive: true }); spy();

  /* dialogs: open, close, backdrop click */
  function closeDlg(d) { if (d.open) d.close(); }
  $$('[data-open]').forEach(function (b) {
    b.addEventListener('click', function () {
      var d = document.getElementById(b.dataset.open);
      if (d && d.showModal) { d.showModal(); hidePeek(); }
    });
  });
  $$('dialog').forEach(function (d) {
    d.addEventListener('click', function (e) { if (e.target === d) closeDlg(d); });
  });
  $$('[data-close]').forEach(function (b) {
    b.addEventListener('click', function () { closeDlg(b.closest('dialog')); });
  });

  /* hover preview that follows the cursor (fine pointers only) */
  var peek = $('#peek');
  function hidePeek() { peek.classList.remove('show'); }
  if (matchMedia('(hover: hover) and (pointer: fine)').matches && !still) {
    $$('.row').forEach(function (r) {
      r.addEventListener('mouseenter', function () {
        peek.style.backgroundImage = 'url(' + r.dataset.img + ')'; peek.classList.add('show');
      });
      r.addEventListener('mousemove', function (e) {
        peek.style.left = e.clientX + 'px'; peek.style.top = e.clientY - 20 + 'px';
      });
      r.addEventListener('mouseleave', hidePeek);
    });
  }

  /* project filter */
  var fb = $$('.filters button'), items = $$('.list > li');
  fb.forEach(function (b) {
    b.addEventListener('click', function () {
      fb.forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      items.forEach(function (li) {
        li.classList.toggle('hide', b.dataset.f !== 'all' && li.dataset.cat.split(' ').indexOf(b.dataset.f) < 0);
      });
    });
  });

  /* photo gallery */
  var imgs = $$('#gallery .stage img'), dots = $('#dots'), cap = $('#cap'), gi = 0, timer;
  imgs.forEach(function (_, i) {
    var b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', 'Photo ' + (i + 1));
    b.addEventListener('click', function () { show(i); restart(); }); dots.appendChild(b);
  });
  function show(i) {
    gi = (i + imgs.length) % imgs.length;
    imgs.forEach(function (im, k) { im.classList.toggle('on', k === gi); if (k === gi) im.loading = 'eager'; });
    $$('button', dots).forEach(function (b, k) { b.setAttribute('aria-current', String(k === gi)); });
    cap.textContent = imgs[gi].dataset.cap;
  }
  function restart() { clearInterval(timer); if (!still) timer = setInterval(function () { show(gi + 1); }, 5000); }
  show(0); restart();
  var g = $('#gallery'), sx = 0;
  g.addEventListener('mouseenter', function () { clearInterval(timer); });
  g.addEventListener('mouseleave', restart);
  g.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; }, { passive: true });
  g.addEventListener('touchend', function (e) {
    var d = e.changedTouches[0].clientX - sx;
    if (Math.abs(d) > 40) { show(gi + (d < 0 ? 1 : -1)); restart(); }
  });

  /* Kuala Lumpur clock */
  var full = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kuala_Lumpur', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  var clocks = $$('[data-clock]');
  (function tick() {
    var t = full.format(new Date());
    clocks.forEach(function (c) { c.textContent = c.closest('.side') ? t.slice(0, 5) + ' MYT' : t + ' MYT'; });
    setTimeout(tick, 1000);
  })();

  /* copy email */
  var copy = $('#copy');
  copy.addEventListener('click', function () {
    var done = function () { copy.textContent = 'Copied ✓'; setTimeout(function () { copy.textContent = 'Copy'; }, 1800); };
    if (navigator.clipboard) navigator.clipboard.writeText('muizudesu@gmail.com').then(done, function () { location.href = 'mailto:muizudesu@gmail.com'; });
    else location.href = 'mailto:muizudesu@gmail.com';
  });

})();
