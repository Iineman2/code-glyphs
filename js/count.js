// Code Glyphs · optional anonymous counting. Does nothing unless the published page sets window.CG_SITE.counter
// (a GoatCounter site code) and is served over https (never on localhost, 127.0.0.1 or a file). It sends event names such
// as "lesson_done-l2": no names, no accounts, and never the address of the page around a frame (every count sends an empty
// referrer, so GoatCounter's r= is left out). Inside a frame (?embed=1) GoatCounter is told it may count (allow_frame) but
// not to count the frame as a page view: the frame sends its own embed_* events instead.
// Opting out:
//  - #toggle-goatcounter (again to opt back in) is kept in this site's storage: it stops counting on this site in that
//    browser, and in frames of it on pages of this same site. A frame on another site's page may not see it (browsers keep
//    a separate storage for each site a frame sits in), so it is not promised there.
//  - a frame on another site's page honours what does reach it: the browser's Do Not Track or Global Privacy Control
//    setting, and ?notrack=1 in the frame's address (e.g. ?embed=1&notrack=1, for a host that wants no counting at all).
//    Both are honoured on this site's own pages too.
(function () {
  'use strict';
  const site = window.CG_SITE || {}, code = site.counter, L = location, N = window.navigator || {};
  if (!code || !/^[a-z0-9-]+$/i.test(code) || L.protocol !== 'https:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(L.hostname)) return;
  try {
    if (L.hash === '#toggle-goatcounter') { if (localStorage.getItem('skipgc') === 't') localStorage.removeItem('skipgc'); else localStorage.setItem('skipgc', 't'); site.counterToggled = localStorage.getItem('skipgc') === 't' ? 'off' : 'on'; return; }
    if (localStorage.getItem('skipgc') === 't') { site.optedOut = true; return; }
  } catch (e) { /* no storage: no opt-out to read */ }
  let no = false; try { no = new URLSearchParams(L.search).get('notrack') === '1'; } catch (e) { no = false; }
  if (no || N.doNotTrack === '1' || window.doNotTrack === '1' || N.globalPrivacyControl === true) { site.optedOut = true; return; }
  const queue = []; let ready = false;
  const send = (e) => { try { window.goatcounter.count({ path: e.name + (e.id ? '-' + e.id : ''), title: e.name, event: true, referrer: '' }); } catch (err) { /* counting must never break the page */ } };
  window.CG_TRACK = (e) => { if (ready) send(e); else if (queue.length < 200) queue.push(e); };
  const s = document.createElement('script');
  s.async = true; s.src = 'https://gc.zgo.at/count.js'; s.setAttribute('data-goatcounter', 'https://' + code + '.goatcounter.com/count');
  if ((window.CG || {}).embed) s.setAttribute('data-goatcounter-settings', '{"allow_frame":true,"no_onload":true}');
  s.onload = () => { ready = true; queue.splice(0).forEach(send); };
  document.head.appendChild(s);
  site.counting = true;
})();
