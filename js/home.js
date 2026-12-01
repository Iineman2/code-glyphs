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
      + `<div class="hbtns"><button id="hStart" class="primary">${resume === 0 && !page && !lessonsDone ? 'Start with lesson 1' : resume < 0 ? 'Go to the puzzles' : 'Continue: lesson ' + (resume + 1)}</button><button id="hFree">Build freely</button></div></div></div>`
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
      + (SITE.feedback ? '<p class="hfoot">Something confusing or broken? <a href="' + esc(SITE.feedback) + '" target="_blank" rel="noopener">Tell me what happened</a>.' + (SITE.counting ? ' This page counts which lessons and puzzles are opened and finished. It does not know who you are.' : '') + '</p>' : '') + '</div>';
    const el = $('#home'); el.innerHTML = h; el.hidden = false;
    $('#hClose').onclick = hide;
    $('#hStart').onclick = () => { if (resume < 0) CG.practice.open(Math.max(0, EX.findIndex((x) => !pp[x.id]))); else CG.lessons.open(resume, page); };
    $('#hFree').onclick = () => { hide(); const s = $('#examples'); const nums = [...s.options].map((x) => x.value).filter((v) => /^\d+$/.test(v)); s.value = s.querySelector('option[value="last"]') ? 'last' : nums[nums.length - 1]; s.dispatchEvent(new Event('change')); };   // your last build if there is one, otherwise a blank shape
    el.querySelectorAll('[data-l]').forEach((b) => { b.onclick = () => CG.lessons.open(+b.dataset.l); });
    el.querySelectorAll('[data-p]').forEach((b) => { b.onclick = () => CG.practice.open(+b.dataset.p); });
  }
  function hide() { $('#home').hidden = true; }
  // The page opens on Home unless its address asks for something of ours: a lesson, a puzzle or an example. Anything else
  // in the address changes nothing: itch.io adds ?v=… to the page it embeds, and links from elsewhere add ?utm_source=… or ?fbclid=….
  // ?embed=1 (a page shown inside another site's frame) never shows Home either.
  const asked = () => { const q = new URLSearchParams(location.search); return ['l', 'p', 'ex'].some((k) => q.has(k)) || q.get('embed') === '1'; };
  CG.home = { show, hide, asked };
  $('#homeBtn').onclick = show;
  $('#examples').addEventListener('change', hide);
  // one count per visit: a visit is a new browser tab session. "visit-2" and later mean someone came back.
  let visit = 0;
  try { if (!sessionStorage.getItem('codeglyphs.session')) { sessionStorage.setItem('codeglyphs.session', '1'); visit = (+localStorage.getItem('codeglyphs.visits') || 0) + 1; localStorage.setItem('codeglyphs.visits', String(visit)); } } catch (e) { visit = 0; }
  if (visit) CG.track('visit', { id: visit >= 3 ? '3plus' : String(visit) });
  // A share link (#s=…) is opened by share.js, which loads next: it shows the shape, or, if the link cannot be opened and
  // nothing else was asked for, Home with the reason. Home is not put up first only to be taken away again.
  // An exercise link (#e=…) is opened the same way, by player.js.
  if (!asked() && !/^#[se]=/.test(location.hash)) show();
})();
