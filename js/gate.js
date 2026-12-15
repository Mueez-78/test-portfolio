/* Runs before first paint. (1) Applies the saved colour theme so there is no flash
   of the wrong one. (2) Decides whether the opening sequence plays (first visit in
   this browser session, motion allowed) and marks <html> so the hero headline
   starts hidden instead of flashing. A timer removes that mark if the main script
   never takes over, so content can never stay hidden. */
(function () {
  var h = document.documentElement;
  try {
    if (localStorage.getItem('theme') === 'cyber') {
      h.setAttribute('data-theme', 'cyber');
      var m = document.querySelector('meta[name="theme-color"]');
      if (m) m.setAttribute('content', '#100f10');
    }
  } catch (e) {}
  try {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (sessionStorage.getItem('intro-seen')) return;
    h.classList.add('intro-on');
    setTimeout(function () { h.classList.remove('intro-on'); }, 7000);
  } catch (e) {}
})();
