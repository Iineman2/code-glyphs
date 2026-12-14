(function () {
  'use strict';
  const CG = window.CG;
  if (typeof document === 'undefined' || !CG.api) return;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const SITE = window.CG_SITE || {};
  const DAY = 'cg_daily_done', utc = () => new Date().toISOString().slice(0, 10);
  function dailyDone(id) {
    if (!CG.embed && CG.bank.daily()?.id === id) try { localStorage.setItem(DAY, utc()); } catch {}
  }
  function show(note) {
    if (CG.embed) return;
    if (CG.api.playing()) CG.api.clear();
    if (CG.lessons.rest) CG.lessons.rest();
    const L = CG.lessons.LESSONS, EX = CG.practice.EX, lp = CG.lessons.progress(), pp = CG.practice.progress();

    const atI = lp.at ? L.findIndex((l) => l.id === lp.at.l) : -1;

    const pending = EX.filter(x => !pp[x.id]), work = CG.api.work?.() || {};
    const draft = pending.find(x => work['p:' + x.id] && CG.api.saved('p:' + x.id));
    const next = draft || pending[0], n = EX.length - pending.length;
    const continuing = atI >= 0 && !lp.done[L[atI].id];
    const i = next ? EX.indexOf(next) : 0;
    const advanced = n >= 2 || Object.keys(lp.done).length >= 2;
    const title = next ? next.title : 'Course complete';
    const fn = CG.parse((EX.findLast(x => x.kind === 'read' && pp[x.id]) || EX[0]).src).functions[0];
    const scene = CG.layout(fn, {labels:true, res:CG.resolve(fn)}), b = scene.box;
    const art = `<svg viewBox="${b.x-12} ${b.y-12} ${b.w+24} ${b.h+24}">${CG.renderScene(scene,{})}</svg>`;
    const h = `<div class="hbox"><div class="hbar"><strong>Code Glyphs</strong><button id="hExplore" aria-controls="catalog" aria-expanded="false">Explore</button><button id="hClose" aria-label="Close Home">&times;</button></div>`
      + (typeof note === 'string' && note ? `<p class="hnote">${esc(note)}</p>` : '')
      + `<div class="hhero"><div class="hart" aria-hidden="true">${art}</div><div><h1>${n || draft ? esc(title) : 'Follow the shape.'}</h1>
        <p class="htag">${n || draft ? n + '/' + EX.length + ' solved' : 'Predict the number that comes out.'}</p>
        <div class="hbtns"><button id="hPlay" class="primary">${draft ? 'Resume puzzle' : !n ? 'Play a puzzle' : next ? 'Next puzzle' : 'Replay course'}</button>
        <button id="hStart">${continuing ? 'Continue: lesson ' + (atI + 1) : 'Show me how'}</button></div>
      </div></div>
      <div class="hbtns" id="hLinks"${advanced ? '' : ' hidden'}><button id="hDaily">Daily trace</button><button id="hBank">Puzzles (1,080)</button></div>
      <section id="catalog" hidden></section></div>`;
    const el = $('#home'); el.innerHTML = h; el.hidden = false;
    const daily = $('#hDaily');
    try {
      if (localStorage.getItem(DAY) === utc()) {
        daily.textContent = '✓ Replay daily trace';
        daily.title = 'New puzzle at 00:00 UTC';
      }
    } catch {}
    daily.onclick = () => CG.openDaily();
    $('#hClose').onclick = hide;
    const play = $('#hPlay'), explore = $('#hExplore'), catalog = $('#catalog');
    el.scrollTop = 0;
    explore.onclick = () => {
      if (catalog.hidden && !catalog.children.length) CG.loadCatalog(catalog);
      catalog.hidden = !catalog.hidden;
      $('#hLinks').hidden = !advanced && catalog.hidden;
      $('.hhero').hidden = !catalog.hidden;
      explore.setAttribute('aria-expanded', String(!catalog.hidden));
      explore.textContent = catalog.hidden ? 'Explore' : 'My path';
      el.scrollTop = 0;
    };
    if (note?.type) play.focus({ preventScroll: true });
    play.onclick = () => CG.practice.open(i);
    $('#hStart').onclick = () => {
      if (continuing) return CG.lessons.open(atI, lp.at.p);
      CG.puzzleView.fade().then(() => {
        if (play.isConnected && !el.hidden && catalog.hidden) {
          if (CG.predict) CG.predict.showDemo(i);
          else play.click();
        }
      });
    };
    $('#hBank').onclick = () => { if (CG.openBrowse) CG.openBrowse(); };
  }
  function hide() { $('#home').hidden = true; }
  const asked = () => { const q = new URLSearchParams(location.search); return ['l', 'p', 'ex', 'pz', 'daily'].some((k) => q.has(k)) || q.get('embed') === '1' || q.get('make') === '1'; };
  CG.home = { show, hide, asked, dailyDone };
  $('#homeBtn').onclick = show;
  $('#examples').addEventListener('change', hide);
  if (!CG.embed) try {
    const K = 'cg_days_v1', today = utc();
    const real = d => typeof d === 'string' && d >= '2020-01-01' && d <= today && /^\d{4}-\d\d-\d\d$/.test(d) && isFinite(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
    let o = null; try { o = JSON.parse(localStorage.getItem(K) || 'null'); } catch (e) { o = null; }
    const raw = o && Array.isArray(o.days) ? o.days : null;
    const days = [...new Set(raw ? raw.filter(real) : [])].sort(), d7 = !!(o && o.d7 === 1);
    if (!days.includes(today)) {
      days.push(today); days.sort();
      const n = days.length, late = (Date.parse(today) - Date.parse(days[0])) / 864e5 >= 7;
      localStorage.setItem(K, JSON.stringify({ v: 1, days: days.slice(0, 1).concat(days.slice(1).slice(-399)), d7: late || d7 ? 1 : 0 }));
      if (n <= 3) CG.track('visit', { id: String(n) });
      if (late && !d7) CG.track('visit', { id: 'd7' });
    } else if (!raw || raw.length !== days.length || raw.some((d, i) => d !== days[i])) {
      localStorage.setItem(K, JSON.stringify({ v: 1, days: days.slice(0, 1).concat(days.slice(1).slice(-399)), d7: d7 ? 1 : 0 }));
    }
  } catch (e) { /* no storage: nothing is counted */ }
  if (!asked() && !/^#[se]=/.test(location.hash)) show(SITE.counterToggled ? 'Counting is now ' + SITE.counterToggled + ' for this site in this browser.' + (SITE.counterToggled === 'off' ? ' Frames of it on other sites follow your browser\'s Do Not Track or Global Privacy Control setting instead.' : '') : '');
})();
