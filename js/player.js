// Code Glyphs · the exercise card: opens an exercise link (#e=…) in the puzzle card and judges it with the same checker as
// the puzzles (CG.practice.checkProgram). Opening never runs anything. Attempts are kept as "e:<fp>" work, apart from free
// building, and stars go in codeglyphs.v2 (never in the course's own puzzle stars).
(function () {
  'use strict';
  const CG = window.CG;
  if (typeof document === 'undefined' || !document.querySelector || !CG.api || !CG.exercise || !CG.practice) return;
  const $ = (s) => document.querySelector(s), api = CG.api, st = api.st, X = CG.exercise;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const stars = (n) => '★'.repeat(n || 0);
  let cur = null, opening = false;   // cur: { ex, fp, puzzle, failed, starterWorks, labelsWas, nn }

  // ---- stars: codeglyphs.v2 { v: 2, x: { fp: [stars, day] } }. A save from a newer version is left as it is.
  const KEY = 'codeglyphs.v2', MAX_X = 200;
  function v2() {
    try {
      const o = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (o && typeof o === 'object' && !Array.isArray(o)) { if (o.v === 2) return o; if (typeof o.v === 'number' && o.v > 2) return null; }
    } catch (e) { /* unreadable: start again */ }
    return { v: 2 };
  }
  function best(fp) { const o = v2(), r = o && o.x && typeof o.x === 'object' ? o.x[fp] : null; return Array.isArray(r) && Number.isInteger(r[0]) ? Math.max(0, Math.min(3, r[0])) : 0; }
  // Each entry is [stars, day, at]: "at" orders the entries by when they were last written (never by key order: keys that
  // look like whole numbers, such as "38305755", always come first in an object). Over MAX_X, the oldest go, never fp itself.
  const atOf = (r) => (Array.isArray(r) ? (Number.isFinite(r[2]) ? r[2] : Number.isFinite(r[1]) ? r[1] * 864e5 : 0) : 0);
  function keep(fp, n) {
    try {
      const o = v2(); if (!o) return;
      const x = o.x && typeof o.x === 'object' && !Array.isArray(o.x) ? o.x : {};
      let at = Date.now(); for (const k in x) if (atOf(x[k]) >= at) at = atOf(x[k]) + 1;   // later than every entry, even if the clock went back
      x[fp] = [Math.max(n, best(fp)), Math.floor(Date.now() / 864e5), at];
      let ks = Object.keys(x);
      while (ks.length > MAX_X) {
        let old = null; for (const k of ks) if (k !== fp && (old === null || atOf(x[k]) < atOf(x[old]))) old = k;
        if (old === null) break;
        delete x[old]; ks = ks.filter((k) => k !== old);
      }
      o.x = x; localStorage.setItem(KEY, JSON.stringify(o));
    } catch (e) { /* storage unavailable: the solve still counts on screen */ }
  }

  function clearHash() { if (!/^#e=/.test(location.hash)) return; try { history.replaceState(null, '', location.href.replace(/#.*$/, '')); } catch (e) { location.hash = ''; } }
  // Leaving the exercise (anything else is opened): Names come back, and the link leaves the address so a reload does not
  // bring the exercise back over what is open now. keepHash: another exercise is replacing this one, and the address
  // already holds the new one's link, which must stay.
  function leave(keepHash) {
    if (!cur) return;
    const was = cur; cur = null;
    const lab = $('#labels'); lab.disabled = false;
    if (was.nn && was.labelsWas && !lab.checked) { lab.checked = true; lab.dispatchEvent(new Event('change')); }
    if (!keepHash) clearHash();
  }
  // Whatever opens something else goes through one of these. The hooks are chained, never replaced.
  const prevOpen = CG.practice.open;
  CG.practice.open = function (i, fresh) { if (!opening) leave(); return prevOpen.call(this, i, fresh); };
  $('#practice').addEventListener('change', () => { if (!opening) leave(); });
  $('#examples').addEventListener('change', () => { if (!opening) leave(); });

  function open(got) {
    const ex = got.ex, fp = got.fp, puzzle = X.toPuzzle(ex, fp, got.src), ctx = 'e:' + fp;
    opening = true;
    try {
      if (api.flush) api.flush();
      leave(true);   // exercise B replaces A: B's #e= in the address stays
      if (CG.lessons && CG.lessons.close) CG.lessons.close();
      prevOpen(-1);   // no course puzzle is open behind it
      if (CG.home) CG.home.hide();
      $('#examples').value = '';
      CG.WANT = CG.WANT || {}; CG.WANT[puzzle.id] = X.want(ex);
      CG.PAR = CG.PAR || {}; if (ex.par) CG.PAR[puzzle.id] = { p: ex.par.p, s: ex.par.s }; else delete CG.PAR[puzzle.id];
      // an unfinished attempt comes back as it was left, if it still fits
      let kept = api.saved(ctx);
      if (kept) { const g = CG.parse(kept.src).functions.find((f) => f.name === ex.fn); if (!g || g.params.length !== ex.a.length) { kept = null; api.forget(ctx); } }
      const inputs = {}; inputs[ex.fn] = ex.c[0].slice();
      let shown = ex.fn;
      if (kept) {
        const fns = CG.parse(kept.src).functions, vals = kept.inputs && typeof kept.inputs === 'object' ? kept.inputs : {};
        for (const g of fns) { const was = vals[g.name]; if (Array.isArray(was) && was.length === g.params.length && was.every((x) => typeof x === 'string')) inputs[g.name] = was.slice(); }
        if (fns.some((g) => g.name === kept.open)) shown = kept.open;
      }
      cur = { ex, fp, puzzle, failed: null, starterWorks: null, nn: !!ex.nn, labelsWas: $('#labels').checked };
      api.load(kept ? kept.src : puzzle.src, inputs, shown, ctx);
      const code = $('#codeCard');
      if (cur.nn) {   // names off: the marks show no names, and the JavaScript (which would name them) stays shut
        const lab = $('#labels'); if (lab.checked) { lab.checked = false; lab.dispatchEvent(new Event('change')); } lab.disabled = true;
        code.classList.add('shut', 'locked');
      } else { code.classList.toggle('shut', !st.codeBad); code.classList.remove('locked'); }
      draw();
    } finally { opening = false; }
    if (CG.track) CG.track('open_exercise', { id: fp });
    api.say('Opened a puzzle from a link. Build the shape, then press Check my shape.');
  }

  function draw(result) {
    const ex = cur.ex, card = $('#practiceCard'), n = best(cur.fp), par = ex.par;
    const call = (r) => esc(ex.fn) + '(' + r.map(esc).join(', ') + ')';
    let h = `<div class="cardhead">${ex.k === 'fix' ? 'Fix' : 'Build'} puzzle <span class="hint">from a link${ex.by ? ' · made by ' + esc(ex.by) : ''}</span></div>`
      + `<div class="ptitle"><span class="pk ${ex.k === 'fix' ? 'fix' : 'build'}">${ex.k === 'fix' ? 'Fix' : 'Build'}</span> <span id="xTitle">${esc(ex.t)}</span>${n ? ' <span class="stars">' + stars(n) + '</span>' : ''}</div>`
      + `<p class="task xtask" id="xTask">${esc(ex.p)}</p>`
      + `<div class="xcases"><div class="xhead">The shape is named <b>${esc(ex.fn)}</b>. It should give:</div>`
      + ex.c.map((r, i) => `<div class="xcase"><code>${call(r)}</code> → <code>${esc(ex.w[i])}</code></div>`).join('')
      + ((ex.h || []).length ? `<div class="xmore">and ${ex.h.length} more ${ex.h.length === 1 ? 'case' : 'cases'} you are not shown.</div>` : '') + '</div>'
      + (ex.nn ? '<div class="parline">Names are off for this puzzle: read the marks by their shapes.</div>' : '')
      + `<div class="prow"><button id="xCheck" class="primary">Check my shape</button><button id="xReset">Start over</button></div>`
      + (par ? `<div class="parline">Three stars: solve it, use at most ${par.p} pieces, take at most ${par.s} steps.</div>` : '')
      + `<div id="xResult">${result || ''}</div>`;
    card.innerHTML = h; card.hidden = false; card.dataset.ex = cur.fp;
    $('#xCheck').onclick = check;
    $('#xReset').onclick = () => { api.forget('e:' + cur.fp); const inputs = {}; inputs[ex.fn] = ex.c[0].slice(); opening = true; try { api.load(cur.puzzle.src, inputs, ex.fn, 'e:' + cur.fp); } finally { opening = false; } cur.failed = null; draw(); };
    const w = $('#xWatch'); if (w) w.onclick = () => api.watch(ex.fn, cur.failed);
  }
  // Check: the shape is run on every case, here and now. The starting shape is tried once too: if it already gives every
  // answer, the link is not a puzzle at all, and nothing is scored.
  function check() {
    if (!cur) return;
    if (!api.ready()) { draw('<span class="bad">The JavaScript pane has a mistake, so the shape is not what is written there. Fix it first, then check again.</span>'); return; }
    if (cur.starterWorks === null) { let w = false; try { w = CG.practice.checkProgram(cur.puzzle, CG.parse(cur.puzzle.src)).ok; } catch (e) { w = false; } cur.starterWorks = w; }
    if (cur.starterWorks) { draw('<span class="bad">This puzzle\'s starting shape already gives every answer, so there is nothing to solve and nothing is scored.</span>'); return; }
    const r = CG.practice.checkProgram(cur.puzzle, st.program);
    if (r.ok) {
      keep(cur.fp, r.stars);
      if (CG.track) CG.track('exercise_solved', { id: cur.fp, stars: r.stars });
      const score = r.par ? `<div class="score"><span class="stars">${stars(r.stars)}</span><span class="dimstars">${'★'.repeat(3 - r.stars)}</span> Your shape: <b class="${r.pieces <= r.par.p ? 'ok' : ''}">${r.pieces} pieces</b> (par ${r.par.p}), <b class="${r.steps <= r.par.s ? 'ok' : ''}">${r.steps} steps</b> (par ${r.par.s}).</div>` : '';
      draw(`<span class="ok">${esc(r.msg)}</span>${score}`); return;
    }
    // A hidden case stays hidden, as the maker promised its author: neither its values nor what it should give are said,
    // it is not offered to watch, and it is not put in the Run panel.
    if (r.hidden) { cur.failed = null; draw('<span class="bad">Passed all shown cases, but failed a hidden check.</span>'); return; }
    cur.failed = r.show || null;
    if (cur.failed) api.showCase(cur.ex.fn, cur.failed);
    draw(`<span class="bad">${esc(r.msg)}</span>` + (r.show ? ' <button id="xWatch">Watch this case</button>' : ''));
  }

  // atStart: the page was opened with this address. ?l= and ?p= waited (lessons.js, practice.js): they go ahead only if
  // the link cannot be opened.
  function openFromHash(atStart) {
    const got = X.decode(location.hash);
    if (!got) return;
    if (!got.ok) {
      clearHash();
      const msg = 'That puzzle link could not be opened: ' + got.why + '.';
      if (atStart === true) { if (CG.practice.boot) CG.practice.boot(); if (CG.lessons && CG.lessons.boot) CG.lessons.boot(); }
      if (CG.home && !CG.home.asked() && !CG.embed) CG.home.show(msg); else api.say(msg);
      return;
    }
    if (cur && cur.fp === got.fp) return;   // already open
    open(got);
  }
  CG.player = { open: (hash) => { const got = X.decode(hash); if (got && got.ok) open(got); return got; }, current: () => cur && { fp: cur.fp, ex: cur.ex }, leave };
  window.addEventListener('hashchange', () => openFromHash(false));   // a link pasted into this same tab

  // In a frame, "Open in Code Glyphs" opens the same thing on the page itself, in a new tab: the same address without
  // embed=1, so ?p=, ?l=, ?ex=, #e= and #s= all come along
  const attr = $('#embedAttr');
  if (attr) {
    const point = () => {
      try { const u = new URL(location.href); u.searchParams.delete('embed'); attr.href = u.toString(); }
      catch (e) { attr.href = location.href.replace(/[?#].*$/, ''); }
    };
    attr.addEventListener('pointerdown', point); attr.addEventListener('focus', point); attr.addEventListener('click', point); point();
  }
  openFromHash(true);
})();
