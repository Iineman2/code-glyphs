// Code Glyphs · optional anonymous counting. Does nothing unless the published page sets window.CG_SITE.counter
// (a GoatCounter site code) and is served over https. It sends event names such as "lesson_done-l2": no names, no accounts.
(function () {
  'use strict';
  const site = window.CG_SITE || {}, code = site.counter;
  if (!code || !/^[a-z0-9-]+$/i.test(code) || location.protocol !== 'https:') return;
  const queue = []; let ready = false;
  const send = (e) => { try { window.goatcounter.count({ path: e.name + (e.id ? '-' + e.id : ''), title: e.name, event: true }); } catch (err) { /* counting must never break the page */ } };
  window.CG_TRACK = (e) => { if (ready) send(e); else if (queue.length < 200) queue.push(e); };
  const s = document.createElement('script');
  s.async = true; s.src = 'https://gc.zgo.at/count.js'; s.setAttribute('data-goatcounter', 'https://' + code + '.goatcounter.com/count');
  s.onload = () => { ready = true; queue.splice(0).forEach(send); };
  document.head.appendChild(s);
  site.counting = true;
})();
