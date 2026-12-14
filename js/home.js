(function () {
  'use strict';
  const CG = window.CG;
  if (typeof document === 'undefined' || !CG.api) return;
  const $ = (s) => document.querySelector(s);

  const SITE = window.CG_SITE || {};
  const DAY = 'cg_daily_done', utc = () => new Date().toISOString().slice(0, 10);
  function dailyDone(id) {
    if (!CG.embed && CG.bank.daily()?.id === id) try { localStorage.setItem(DAY, utc()); } catch {}
  }
  let visit=0;
  function show(note, initial=false) {
    const turn=++visit;
    if (CG.embed) return;
    if (CG.api.playing()) CG.api.clear();
    CG.lessons?.rest?.();
    let lp=CG.lessons?.progress();
    if (!lp) {
      let saved;
      try { saved=JSON.parse(localStorage.getItem('codeglyphs.lessons.v1')); } catch {}
      lp={done:saved?.done||{},at:saved?.at};
    }
    const L = CG.lessons?.LESSONS || Array.from({length:9},(_,i)=>({id:'l'+(i+1)})), EX = CG.practice.EX, pp = CG.practice.progress();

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
    const el = $('#home');
    if (!el.firstElementChild) el.append($('#homeTemplate').content);
    document.documentElement.classList.add('at-home');
    el.hidden=false;
    el.querySelector('.hart').innerHTML=art;
    el.querySelector('.hhero').hidden=false;
    el.querySelector('h1').textContent=n || draft ? title : 'Follow the shape.';
    el.querySelector('.htag').textContent=n || draft ? n + '/' + EX.length + ' solved' : 'Predict the number that comes out.';
    const msg=el.querySelector('.hnote');
    msg.hidden=typeof note!=='string' || !note;
    msg.textContent=msg.hidden?'':note;
    $('#hPlay').textContent=draft ? 'Resume puzzle' : !n ? 'Play a puzzle' : next ? 'Next puzzle' : 'Replay course';
    $('#hStart').textContent=continuing ? 'Continue: lesson ' + (atI + 1) : 'Show me how';
    $('#hExplore').textContent='Explore';
    $('#hExplore').setAttribute('aria-expanded','false');
    $('#hLinks').hidden=!advanced;
    $('#catalog').replaceChildren();
    $('#catalog').hidden=true;
    const daily = $('#hDaily');
    try {
      if (localStorage.getItem(DAY) === utc()) {
        daily.textContent = '✓ Replay daily trace';
        daily.title = 'New puzzle at 00:00 UTC';
      }
    } catch {}
    const start = async fn => {
      if (!CG.startGame || CG.player) return fn();
      el.setAttribute('aria-busy','true');
      try { await CG.startGame(); }
      catch (e) { play.textContent = 'Reload to retry'; play.onclick = () => location.reload(); return; }
      finally { el.removeAttribute('aria-busy'); }
      if(turn===visit && !el.hidden) return fn();
    };
    daily.onclick = () => start(()=>CG.openDaily());
    $('#hClose').hidden = initial;
    $('#hClose').onclick = hide;
    const artSvg = el.querySelector('.hart svg'), bounds = artSvg.getBBox();
    if (bounds.width) artSvg.setAttribute('viewBox', [bounds.x-16,bounds.y-16,bounds.width+32,bounds.height+32].join(' '));
    const play = $('#hPlay'), explore = $('#hExplore'), catalog = $('#catalog');
    el.scrollTop = 0;
    explore.onclick = () => {
      if (catalog.hidden && !catalog.children.length) start(()=>CG.loadCatalog(catalog));
      catalog.hidden = !catalog.hidden;
      $('#hLinks').hidden = !advanced && catalog.hidden;
      $('.hhero').hidden = !catalog.hidden;
      explore.setAttribute('aria-expanded', String(!catalog.hidden));
      explore.textContent = catalog.hidden ? 'Explore' : 'My path';
      el.scrollTop = 0;
    };
    for (const e of document.querySelectorAll('header,main,#puzzleBar')) e.inert = true;
    play.focus({ preventScroll: true });
    const enter = demo => {
      if (el.hasAttribute('aria-busy')) return;
      CG.puzzleView.styles();
      const motion=CG.puzzleView.fade();
      const original = play.textContent;
      play.textContent = demo ? 'Starting example...' : 'Opening puzzle...';
      start(async () => {
        await motion;
        play.textContent = original;
        if (turn!==visit || el.hidden || !catalog.hidden) return;
        if (demo && continuing) CG.lessons.open(atI, lp.at.p);
        else if (demo && CG.predict) CG.predict.showDemo(i);
        else CG.practice.open(i);
      });
    };
    // Start fetching on contact. A cancelled gesture never opens a puzzle,
    // logs a start, or changes progress. Keyboard activation uses enter directly.
    play.onpointerdown = $('#hStart').onpointerdown = event => {
      if (event.button || !event.isPrimary || !CG.landing || CG.player) return;
      CG.puzzleView.styles();
      CG.puzzleView.fade();
      CG.startGame().catch(() => {});
    };
    play.onclick = () => enter(false);
    $('#hStart').onclick = () => enter(true);
    $('#hBank').onclick = () => start(()=>CG.openBrowse());
  }
  function hide() {
    ++visit;
    document.documentElement.classList.remove('at-home','prepared');
    $('#home').hidden = true;
    for (const e of document.querySelectorAll('header,main,#puzzleBar')) e.inert = false;
  }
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
  if (CG.landing) {
    window.addEventListener('hashchange',()=>{ if (!CG.player && /^#[se]=/.test(location.hash)) CG.startGame(); });
  }
  if (!asked() && !/^#[se]=/.test(location.hash)) show(SITE.counterToggled ? 'Counting is now ' + SITE.counterToggled + ' for this site in this browser.' + (SITE.counterToggled === 'off' ? ' Frames of it on other sites follow your browser\'s Do Not Track or Global Privacy Control setting instead.' : '') : '',true);
  if (CG.practice.prepareFirst && !CG.intent) CG.practice.prepareFirst();
  if (CG.intent) {
    const id=CG.intent;
    delete CG.intent;
    document.getElementById(id)?.click();
  }
})();
