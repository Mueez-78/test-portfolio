/* Runs before first paint. Decides whether the opening sequence plays (first visit
   in this browser session, motion allowed) and marks <html> so the hero headline
   starts hidden instead of flashing. A timer removes the mark if the main script
   never takes over, so content can never stay hidden. */
(function () {
  try {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (sessionStorage.getItem('intro-seen')) return;
    var h = document.documentElement;
    h.classList.add('intro-on');
    setTimeout(function () { h.classList.remove('intro-on'); }, 7000);
  } catch (e) {}
})();
