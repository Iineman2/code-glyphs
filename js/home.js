(function () {
  'use strict';
  const CG = window.CG;
  if (typeof document === 'undefined' || !CG.api) return;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const SITE = window.CG_SITE || {};
  const HERO = 'function collatz(n) {\n  let steps = 0;\n  while (n !== 1) {\n    if (n % 2 === 0) {\n      n = n / 2;\n    } else {\n      n = 3 * n + 1;\n    }\n    steps += 1;\n  }\n  return steps;\n}\n';
  const DAY = 'cg_daily_done', utc = () => new Date().toISOString().slice(0, 10);
  function dailyDone(id) {
    if (!CG.embed && CG.bank.daily()?.id === id) try { localStorage.setItem(DAY, utc()); } catch {}
  }
  function show(note) {
    if (CG.embed) return;
    if (CG.api.playing()) CG.api.clear();
    if (CG.lessons.rest) CG.lessons.rest();
    const L = CG.lessons.LESSONS, EX = CG.practice.EX, lp = CG.lessons.progress(), pp = CG.practice.progress() || {};
    const nextLesson = L.findIndex((l) => !lp.done[l.id]), lessonsDone = L.filter((l) => lp.done[l.id]).length;
    const atI = lp.at ? L.findIndex((l) => l.id === lp.at.l) : -1;
    const resume = atI >= 0 && !lp.done[L[atI].id] ? atI : nextLesson;
    const page = resume >= 0 && resume === atI ? Math.min(lp.at.p, L[resume].pages.length - 1) : 0;
    const starCount = EX.reduce((a, x) => a + (pp[x.id] || 0), 0), starMax = EX.reduce((a, x) => a + (x.kind === 'read' ? 1 : 3), 0);
    let hero = '';
    try { hero = CG.miniSVG(CG.parse(HERO).functions[0], 150); } catch (e) { hero = ''; }
    let h = `<div class="hbox"><button id="hClose" title="Close">×</button>` + (typeof note === 'string' && note ? `<p class="hnote">${esc(note)}</p>` : '')
      + `<div class="hhero"><div><h1>Code Glyphs</h1><p class="htag">Read, fix, and build programs drawn as shapes.</p>`
      + `<div class="hbtns"><button id="hPlay" class="primary">Play a puzzle</button><button id="hStart">${resume === 0 && !page && !lessonsDone ? 'Start with lesson 1' : resume < 0 ? 'Review lessons' : 'Continue: lesson ' + (resume + 1)}</button></div>`
      + `<div class="hbtns hsecondary"><button id="hDaily">Daily trace</button>${SITE.sampler ? '<button id="hHard">Try a hard puzzle</button>' : ''}<button id="hBank">Puzzles (1,080)</button><button id="hFree">Open editor</button></div></div><div class="hart" aria-hidden="true">${hero}</div></div>`
      + `<h2>Lessons <span>${lessonsDone} of ${L.length} done</span></h2><div class="hgrid">`
      + L.map((l, i) => `<button class="htile${lp.done[l.id] ? ' done' : ''}" data-l="${i}"><b>${i + 1}</b><span>${esc(l.title)}</span><i>${lp.done[l.id] ? '✓' : ''}</i></button>`).join('') + `</div>`
      + `<h2>Puzzles <span>${starCount} of ${starMax} stars</span></h2>`;
    let stage = '';
    EX.forEach((x, i) => {
      if (x.stage !== stage) { if (stage) h += '</div>'; stage = x.stage; h += `<h3>${esc(stage)}</h3><div class="hgrid">`; }
      const s = pp[x.id] || 0, max = x.kind === 'read' ? 1 : 3;
      h += `<button class="htile${s ? ' done' : ''}" data-p="${i}"><b>${i + 1}</b><span>${esc(x.title)}</span><i><em>${'★'.repeat(s)}</em>${'★'.repeat(max - s)}</i></button>`;
    });
    h += '</div>' + (SITE.feedback ? '<p class="hfoot"><a href="' + esc(SITE.feedback) + '" target="_blank" rel="noopener">Report a problem</a></p>' : '') + '</div>';
    const el = $('#home'); el.innerHTML = h; el.hidden = false;
    const daily = $('#hDaily');
    try {
      if (localStorage.getItem(DAY) === utc()) {
        daily.textContent = '✓ Replay daily trace';
        daily.title = 'New puzzle at 00:00 UTC';
      }
    } catch {}
    daily.onclick = () => CG.openDaily();
    if (SITE.sampler) $('#hHard').onclick = () => CG.openTeaser(3);
    $('#hClose').onclick = hide;
    const pending = EX.filter(x => !pp[x.id]), play = $('#hPlay');
    const work = CG.api.work?.() || {};
    const draft = pending.find(x => work['p:' + x.id] && CG.api.saved('p:' + x.id));
    const next = draft || pending[0];
    if (draft || starCount) {
      $('.htag').textContent = next ? `Course ${EX.length - pending.length}/${EX.length} solved · ${next.title}` : 'All course puzzles solved.';
      play.textContent = draft ? 'Resume puzzle' : next ? 'Next puzzle' : 'Replay course';
    }
    play.onclick = () => CG.practice.open(next ? EX.indexOf(next) : 0);
    $('#hStart').onclick = () => CG.lessons.open(Math.max(0, resume), page);
    $('#hFree').onclick = () => { hide(); const s = $('#examples'); const nums = [...s.options].map((x) => x.value).filter((v) => /^\d+$/.test(v)); s.value = s.querySelector('option[value="last"]') ? 'last' : nums[nums.length - 1]; s.dispatchEvent(new Event('change')); };   // your last build if there is one, otherwise a blank shape
    $('#hBank').onclick = () => { if (CG.openBrowse) CG.openBrowse(); };
    el.querySelectorAll('[data-l]').forEach((b) => { b.onclick = () => CG.lessons.open(+b.dataset.l); });
    el.querySelectorAll('[data-p]').forEach((b) => { b.onclick = () => CG.practice.open(+b.dataset.p); });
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
