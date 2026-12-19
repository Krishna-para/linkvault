// Runs before React loads so the page never flashes the wrong theme.
(function () {
  try {
    var saved = localStorage.getItem('lv_theme') || 'system';
    var dark = saved === 'dark' || (saved === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (dark) document.documentElement.classList.add('dark');
  } catch (e) { /* ignore */ }
})();
