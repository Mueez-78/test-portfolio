(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* one soft reveal per content block */
  if ('IntersectionObserver' in window && !still) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { threshold: 0.08 });
    $$('.rv').forEach(function (el) { io.observe(el); });
  } else { $$('.rv').forEach(function (el) { el.classList.add('in'); }); }

  /* active section in sidebar */
  var links = $$('.side nav a');
  var secs = links.map(function (a) { return $(a.getAttribute('href')); });
  var ticking = false;
  function spy() {
    var y = window.scrollY + window.innerHeight * 0.35, cur = -1;
    secs.forEach(function (s, i) { if (s && s.offsetTop <= y) cur = i; });
    links.forEach(function (a, i) { a.classList.toggle('on', i === cur); });
    ticking = false;
  }
  addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(spy); } }, { passive: true });
  spy();

  /* dialogs */
  function hidePeek() { peek.classList.remove('show'); }
  $$('[data-open]').forEach(function (b) {
    b.addEventListener('click', function () {
      var d = document.getElementById(b.dataset.open);
      if (d && d.showModal) { d.showModal(); hidePeek(); }
    });
  });
  $$('dialog').forEach(function (d) {
    d.addEventListener('click', function (e) { if (e.target === d) d.close(); });
  });
  $$('[data-close]').forEach(function (b) {
    b.addEventListener('click', function () { b.closest('dialog').close(); });
  });

  /* cursor preview on project rows (fine pointers only, transform-driven) */
  var peek = $('#peek'), px = 0, py = 0, raf = 0;
  function place() { peek.style.transform = 'translate3d(' + (px + 24) + 'px,' + (py - 70) + 'px,0)'; raf = 0; }
  if (matchMedia('(hover: hover) and (pointer: fine)').matches && !still) {
    $$('.row').forEach(function (r) {
      r.addEventListener('mouseenter', function () { peek.style.backgroundImage = 'url(' + r.dataset.img + ')'; peek.classList.add('show'); });
      r.addEventListener('mousemove', function (e) { px = e.clientX; py = e.clientY; if (!raf) raf = requestAnimationFrame(place); });
      r.addEventListener('mouseleave', hidePeek);
    });
    addEventListener('scroll', hidePeek, { passive: true });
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

  /* photo gallery: autoplay with a progress line, pauses when hovered, focused,
     off-screen or in a background tab; arrows and swipe always work */
  var imgs = $$('#gallery .stage img'), cap = $('#cap'), count = $('#count'), bar = $('#bar');
  var gi = 0, timer = 0, DUR = 6000, paused = false, inView = true;
  function show(i) {
    gi = (i + imgs.length) % imgs.length;
    imgs.forEach(function (im, k) { im.classList.toggle('on', k === gi); if (k === gi) im.loading = 'eager'; });
    cap.textContent = imgs[gi].dataset.cap;
    count.textContent = '0' + (gi + 1);
  }
  function stop() { clearTimeout(timer); bar.classList.remove('run'); }
  function play() {
    stop();
    if (still || paused || !inView || document.hidden) return;
    void bar.offsetWidth;
    bar.style.setProperty('--dur', DUR + 'ms'); bar.classList.add('run');
    timer = setTimeout(function () { show(gi + 1); play(); }, DUR);
  }
  show(0); play();
  $('#prev').addEventListener('click', function () { show(gi - 1); play(); });
  $('#next').addEventListener('click', function () { show(gi + 1); play(); });
  var g = $('#gallery'), sx = 0;
  g.addEventListener('mouseenter', function () { paused = true; stop(); });
  g.addEventListener('mouseleave', function () { paused = false; play(); });
  g.addEventListener('focusin', function () { paused = true; stop(); });
  g.addEventListener('focusout', function () { paused = false; play(); });
  g.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') { show(gi - 1); play(); } else if (e.key === 'ArrowRight') { show(gi + 1); play(); }
  });
  g.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; }, { passive: true });
  g.addEventListener('touchend', function (e) {
    var d = e.changedTouches[0].clientX - sx;
    if (Math.abs(d) > 40) { show(gi + (d < 0 ? 1 : -1)); play(); }
  });
  document.addEventListener('visibilitychange', play);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { inView = es[0].isIntersecting; play(); }, { threshold: 0.3 }).observe(g);
  }

  /* Kuala Lumpur clock (sidebar shows hh:mm, strip shows seconds) */
  var fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kuala_Lumpur', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  var clocks = $$('[data-clock]');
  (function tick() {
    if (!document.hidden) {
      var t = fmt.format(new Date());
      clocks.forEach(function (c) { c.textContent = c.closest('.side') ? t.slice(0, 5) + ' MYT' : t + ' MYT'; });
    }
    setTimeout(tick, 1000);
  })();

  /* copy email */
  var copy = $('#copy'), addr = $('.mail a.big').textContent.trim();
  copy.addEventListener('click', function () {
    var done = function () { copy.textContent = 'Copied'; setTimeout(function () { copy.textContent = 'Copy'; }, 1800); };
    if (navigator.clipboard) navigator.clipboard.writeText(addr).then(done, function () { location.href = 'mailto:' + addr; });
    else location.href = 'mailto:' + addr;
  });

  /* latest GitHub push (public API; fails quietly to a plain link) */
  function ago(d) {
    var s = (Date.now() - new Date(d)) / 1000;
    if (s < 3600) return Math.max(1, Math.round(s / 60)) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' h ago';
    if (s < 2592000) return Math.round(s / 86400) + ' days ago';
    return Math.round(s / 2592000) + ' months ago';
  }
  var gh = $('#gh');
  function fallback() {
    gh.textContent = '';
    var a = document.createElement('a'); a.href = 'https://github.com/Mueez-78'; a.rel = 'noopener'; a.textContent = 'github.com/Mueez-78';
    gh.appendChild(a);
  }
  fetch('https://api.github.com/users/Mueez-78/repos?sort=pushed&per_page=1')
    .then(function (r) { if (!r.ok) throw 0; return r.json(); })
    .then(function (a) {
      if (!a.length) throw 0;
      var l = document.createElement('a'); l.href = a[0].html_url; l.rel = 'noopener'; l.textContent = a[0].name;
      gh.textContent = ''; gh.appendChild(l); gh.appendChild(document.createTextNode(' · pushed ' + ago(a[0].pushed_at)));
    })
    .catch(fallback);
})();
