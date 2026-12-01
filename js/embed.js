// Code Glyphs · embed mode: ?embed=1 shows the editor alone, to sit inside another site's frame (a course page).
// Runs in <head>, before the page is drawn, so Home and the menus never flash. It only sets a class and a flag:
// it listens to nothing from the host page and sends nothing to it.
(function () {
  'use strict';
  let on = false;
  try { on = new URLSearchParams(location.search).get('embed') === '1'; } catch (e) { on = false; }
  if (!on) return;
  document.documentElement.classList.add('embed');
  (window.CG = window.CG || {}).embed = true;
})();
