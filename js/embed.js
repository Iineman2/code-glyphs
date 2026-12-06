// Code Glyphs · embed mode: ?embed=1 shows the editor alone, to sit inside another site's frame (a course page).
// Runs in <head>, before the page is drawn, so Home and the menus never flash. It only sets a class and a flag:
// it listens to nothing from the host page and sends nothing to it.
(function () {
  'use strict';
  let on = false;
  try {
    const q = new URLSearchParams(location.search);
    on = q.get('embed') === '1';
    if (!on && !/^#[se]=/.test(location.hash) && (q.has('pz') || q.has('p'))) {
      if (q.has('pz')) document.documentElement.classList.add('puzzle-loading');
      const link = document.createElement('link');
      link.id = 'puzzleStyle'; link.rel = 'stylesheet'; link.href = 'puzzle.css';
      document.head.appendChild(link);
    }
  } catch (e) { on = false; }
  if (!on) return;
  document.documentElement.classList.add('embed');
  (window.CG = window.CG || {}).embed = true;
})();
