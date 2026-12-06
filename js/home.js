// Code Glyphs · home: the first screen. Lessons, puzzles with their stars, and free building.
(function () {
  'use strict';
  const CG = window.CG;
  if (typeof document === 'undefined' || !CG.api) return;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // Optional usage events. Nothing leaves the page unless window.CG_TRACK is set to a function by the host page.
  CG.events = [];
  CG.track = (name, data) => { const e = Object.assign({ name, at: Date.now() }, data || {}); CG.events.push(e); try { if (typeof window.CG_TRACK === 'function') window.CG_TRACK(e); } catch (err) { /* never break the editor */ } };

  const SITE = window.CG_SITE || {};
  const HERO = 'function collatz(n) {\n  let steps = 0;\n  while (n !== 1) {\n    if (n % 2 === 0) {\n      n = n / 2;\n    } else {\n      n = 3 * n + 1;\n    }\n    steps += 1;\n  }\n  return steps;\n}\n';
  function show(note) {   // note: a line shown at the top, e.g. why a share link could not be opened
    if (CG.embed) return;   // inside a frame there is no Home: the frame shows one shape or puzzle
    // Nothing goes on playing, or waiting at a fork, behind Home, and no lesson page starts a run by itself there.
    if (CG.api.playing()) CG.api.clear();
    if (CG.lessons.rest) CG.lessons.rest();
    const L = CG.lessons.LESSONS, EX = CG.practice.EX, lp = CG.lessons.progress(), pp = CG.practice.progress();
    const nextLesson = L.findIndex((l) => !lp.done[l.id]), lessonsDone = L.filter((l) => lp.done[l.id]).length;
    // where the learner last was, if that lesson is not finished; otherwise the first unfinished lesson
    const atI = lp.at ? L.findIndex((l) => l.id === lp.at.l) : -1;
    const resume = atI >= 0 && !lp.done[L[atI].id] ? atI : nextLesson;
    // a saved page past the end of its lesson (the lesson has lost a page since) is its last page, not its first
    const page = resume >= 0 && resume === atI ? Math.min(lp.at.p, L[resume].pages.length - 1) : 0;
    const starCount = EX.reduce((a, x) => a + (pp[x.id] || 0), 0), starMax = EX.reduce((a, x) => a + (x.kind === 'read' ? 1 : 3), 0);
    let hero = '';
    try { hero = CG.miniSVG(CG.parse(HERO).functions[0], 150); } catch (e) { hero = ''; }
    let h = `<div class="hbox"><button id="hClose" title="Close">×</button>` + (typeof note === 'string' && note ? `<p class="hnote">${esc(note)}</p>` : '')
      + `<div class="hhero"><div>${hero}</div><div><h1>Code Glyphs</h1><p class="htag">Programs you can see. Build them by placing shapes, run them, and watch where they go.</p>`
      + `<div class="hbtns"><button id="hStart" class="primary">${resume === 0 && !page && !lessonsDone ? 'Start with lesson 1' : resume < 0 ? 'Go to the puzzles' : 'Continue: lesson ' + (resume + 1)}</button><button id="hFree">Build freely</button><button id="hBank">Puzzles (1,080)</button></div></div></div>`
      + `<h2>Lessons <span>${lessonsDone} of ${L.length} done</span></h2><div class="hgrid">`
      + L.map((l, i) => `<button class="htile${lp.done[l.id] ? ' done' : ''}" data-l="${i}"><b>${i + 1}</b><span>${esc(l.title)}</span><i>${lp.done[l.id] ? '✓' : ''}</i></button>`).join('') + `</div>`
      + `<h2>Puzzles <span>${starCount} of ${starMax} stars</span></h2>`;
    let stage = '';
    EX.forEach((x, i) => {
      if (x.stage !== stage) { if (stage) h += '</div>'; stage = x.stage; h += `<h3>${esc(stage)}</h3><div class="hgrid">`; }
      const s = pp[x.id] || 0, max = x.kind === 'read' ? 1 : 3;
      h += `<button class="htile${s ? ' done' : ''}" data-p="${i}"><b>${i + 1}</b><span>${esc(x.title)}</span><i><em>${'★'.repeat(s)}</em>${'★'.repeat(max - s)}</i></button>`;
    });
    h += '</div><p class="hfoot">Stars: one for solving a puzzle, one for using no more pieces than par, one for taking no more steps than par. Your progress is kept in this browser.</p>'
      + (SITE.feedback ? '<p class="hfoot">Something confusing or broken? <a href="' + esc(SITE.feedback) + '" target="_blank" rel="noopener">Tell me what happened</a>.' + (SITE.counting ? ' This page counts which lessons and puzzles are opened and finished. It does not know who you are. Open it with #toggle-goatcounter to stop that on this site in this browser; frames of it on other sites follow your browser\'s Do Not Track or Global Privacy Control setting.' : '') + '</p>' : '') + '</div>';
    const el = $('#home'); el.innerHTML = h; el.hidden = false;
    if (SITE.sampler) {
      el.querySelector('.hbtns').insertAdjacentHTML('afterend', '<p><button id="hHard">Try a hard one</button> <small>8 free hard puzzles · Full bank $15 once</small></p>');
      $('#hHard').onclick = () => CG.openTeaser(3);
    }
    $('#hClose').onclick = hide;
    $('#hStart').onclick = () => { if (resume < 0) CG.practice.open(Math.max(0, EX.findIndex((x) => !pp[x.id]))); else CG.lessons.open(resume, page); };
    $('#hFree').onclick = () => { hide(); const s = $('#examples'); const nums = [...s.options].map((x) => x.value).filter((v) => /^\d+$/.test(v)); s.value = s.querySelector('option[value="last"]') ? 'last' : nums[nums.length - 1]; s.dispatchEvent(new Event('change')); };   // your last build if there is one, otherwise a blank shape
    $('#hBank').onclick = () => { if (CG.openBrowse) CG.openBrowse(); };
    el.querySelectorAll('[data-l]').forEach((b) => { b.onclick = () => CG.lessons.open(+b.dataset.l); });
    el.querySelectorAll('[data-p]').forEach((b) => { b.onclick = () => CG.practice.open(+b.dataset.p); });
  }
  function hide() { $('#home').hidden = true; }
  // The page opens on Home unless its address asks for something of ours: a lesson, a puzzle, a bank puzzle or an example. Anything else
  // in the address changes nothing: itch.io adds ?v=… to the page it embeds, and links from elsewhere add ?utm_source=… or ?fbclid=….
  // ?embed=1 (a page shown inside another site's frame) never shows Home either.
  // ?make=1 opens Make puzzle instead (player.js).
  const asked = () => { const q = new URLSearchParams(location.search); return ['l', 'p', 'ex', 'pz'].some((k) => q.has(k)) || q.get('embed') === '1' || q.get('make') === '1'; };
  CG.home = { show, hide, asked };
  $('#homeBtn').onclick = show;
  $('#examples').addEventListener('change', hide);
  // Coming back is counted by distinct calendar days (UTC), not by tabs: cg_days_v1 = { v: 1, days: ['YYYY-MM-DD', ...], d7 }.
  // The first page of a new day sends visit-1, visit-2 or visit-3 (on the 1st, 2nd and 3rd day with a visit), and once a
  // visit comes 7 or more days after the first, visit-d7. A second tab, or a reload, the same day sends nothing. Unreadable
  // storage starts again, and a stored day that is not a real calendar day from 2020 to 2100, or is after today, is dropped
  // (so 0000-00-00 or 2026-02-31 never makes a first visit look like a second). Frames (?embed=1) are counted as embeds
  // instead (player.js).
  if (!CG.embed) try {
    const K = 'cg_days_v1', today = new Date().toISOString().slice(0, 10), D = /^(\d{4})-(\d{2})-(\d{2})$/;
    const real = (d) => { const m = typeof d === 'string' && D.exec(d); if (!m) return false; const y = +m[1], mo = +m[2], dd = +m[3], t = new Date(Date.UTC(y, mo - 1, dd));
      return y >= 2020 && y <= 2100 && t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === dd && d <= today; };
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
  // A share link (#s=…) is opened by share.js, which loads next: it shows the shape, or, if the link cannot be opened and
  // nothing else was asked for, Home with the reason. Home is not put up first only to be taken away again.
  // An exercise link (#e=…) is opened the same way, by player.js.
  if (!asked() && !/^#[se]=/.test(location.hash)) show(SITE.counterToggled ? 'Counting is now ' + SITE.counterToggled + ' for this site in this browser.' + (SITE.counterToggled === 'off' ? ' Frames of it on other sites follow your browser\'s Do Not Track or Global Privacy Control setting instead.' : '') : '');
})();
