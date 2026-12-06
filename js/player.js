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
  // A bank puzzle still loading (?pz=) is dropped by any of them: when its chunk arrives it changes nothing (loadSeq).
  const away = () => { if (!opening) { drop(); leave(); leaveBank(); } };
  CG.practice.open = function (i, fresh) { away(); return prevOpen.call(this, i, fresh); };
  $('#practice').addEventListener('change', away);
  $('#examples').addEventListener('change', away);
  const hb = $('#homeBtn'); if (hb) hb.addEventListener('click', () => { if (!opening) drop(); });

  function open(got) {
    const ex = got.ex, fp = got.fp, puzzle = X.toPuzzle(ex, fp, got.src), ctx = 'e:' + fp;
    drop(); opening = true;
    try {
      if (api.flush) api.flush();
      leave(true);   // exercise B replaces A: B's #e= in the address stays
      leaveBank();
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

  // ---- a puzzle of the rated bank, opened by ?pz=<id> (also inside a frame: ?embed=1&pz=<id>). Unrated: it is judged here
  // and its stars are kept like a link's ("z:<id>"), never in the course's. Build and Fix are judged as the course's puzzles
  // are; Read asks for the result, the number of turns, or a call at each pause, in the order the run reaches them, and is
  // judged against the published shape run here (no answer is shipped). Leaving it (a lesson, a course puzzle, an example,
  // a #e= or #s= link) takes ?pz= out of the address.
  let bz = null, lk = null;   // bz: { id, pz, ans, said, phase, answered, failed, nn, labelsWas }; lk: the locked marker on show
  const PZ = /^[PFB]-[a-z2-7]{6}$/;
  // loadSeq: each open (a bank puzzle, or anything else) takes a new number; a bank load that comes back to find the number
  // moved on was overtaken, and touches neither the page nor the address. A dropped load's ?pz= leaves the address too.
  let loadSeq = 0, pending = false;
  function drop() { loadSeq++; if (pending) { pending = false; setPz(null); } }
  function setPz(id) { try { const u = new URL(location.href); if (id) u.searchParams.set('pz', id); else u.searchParams.delete('pz'); if (id) u.hash = ''; if (u.href !== location.href) history.replaceState(null, '', u.href); } catch (e) { /* file:// in an old browser: the address stays */ } }
  function leaveBank(keepAddress) {
    if (lk) { lk = null; delete $('#practiceCard').dataset.locked; if (!keepAddress) setPz(null); }
    if (!bz) return;
    const was = bz; bz = null;
    if (api.hold && api.hold.bank) { api.hold = null; if (st.hold != null) api.clear(); }
    if (api.runLock && api.runLock.bank) api.runLock = null;
    const lab = $('#labels'); lab.disabled = false;
    if (was.nn && was.labelsWas && !lab.checked) { lab.checked = true; lab.dispatchEvent(new Event('change')); }
    $('#codeCard').classList.remove('locked');
    if (!keepAddress) setPz(null);
  }
  const sameArgs = (a, b) => Array.isArray(a) && a.length === b.length && a.every((x, i) => String(x) === String(b[i]));
  // the pauses of this run, worked out once per run, and only while the shape and its Run values are the puzzle's own
  let stopsFor = { t: null, s: null };
  function armStops() {
    const hold = { bank: true, msg: 'Call the gate first: yes or no?',
      then: () => { if (bz) { bz.phase = 'call'; drawBank(); } },
      when: (e) => {
        if (!bz || bz.pz.ask !== 'branch' || bz.said.length >= bz.pz.at.length || !st.trace) return false;
        if (stopsFor.t !== st.trace) stopsFor = { t: st.trace, s: CG.gen(st.program) === bz.gen && sameArgs(st.given, bz.pz.args) ? CG.bank.stops(bz.pz, st.program, st.trace) : null };
        const s = stopsFor.s && stopsFor.s[bz.said.length];
        return !!s && st.trace.events[st.ti] === e && st.ti === s.i;
      } };
    api.hold = hold;
  }
  async function openBank(id) {
    if (typeof id !== 'string' || !PZ.test(id)) throw Error('no puzzle');
    const seq = ++loadSeq; pending = true;
    let rec; try { rec = await CG.bank.get(id); } catch (e) { if (seq !== loadSeq) return null; pending = false; throw e; }
    if (seq !== loadSeq) return null;   // overtaken while it loaded: nothing on the page or in the address changes
    pending = false;
    if (rec && rec.locked === true) { showLocked(rec); return rec; }
    const pz = rec && CG.bank.toPuzzle(rec);
    if (!pz) throw Error('that puzzle cannot be read');
    opening = true;
    try {
      if (api.flush) api.flush();
      leave(); leaveBank(true);
      if (CG.lessons && CG.lessons.close) CG.lessons.close();
      prevOpen(-1); if (CG.home) CG.home.hide();
      $('#examples').value = '';
      const read = pz.kind === 'read', ctx = read ? null : 'z:' + id, inputs = {};
      inputs[pz.fn] = (read ? pz.args : pz.cases[0]).slice();
      let kept = ctx ? api.saved(ctx) : null;
      if (kept) { const g = CG.parse(kept.src).functions.find((f) => f.name === pz.fn); if (!g || g.params.length !== pz.params.length) { kept = null; api.forget(ctx); } }
      bz = { id, pz, ans: read ? CG.bank.answer(pz) : null, said: [], phase: 'ask', answered: false, failed: null, nn: !pz.names, labelsWas: $('#labels').checked, gen: CG.gen(CG.parse(pz.src)) };
      api.load(kept ? kept.src : pz.src, inputs, pz.fn, ctx, read ? { from: { read: id } } : null);
      const code = $('#codeCard'), lab = $('#labels');
      if (bz.nn) { if (lab.checked) { lab.checked = false; lab.dispatchEvent(new Event('change')); } lab.disabled = true; }
      code.classList.toggle('shut', read || bz.nn || !st.codeBad); code.classList.toggle('locked', read || bz.nn);
      const lock = () => (bz && !bz.answered ? 'Read the shape and answer first. Then it will run.' : ''); lock.bank = true;
      api.runLock = read && pz.ask !== 'branch' ? lock : null;
      if (pz.ask === 'branch') armStops();
      setPz(id); drawBank();
    } finally { opening = false; }
    if (CG.track) CG.track('open_bank', { id });
    if (CG.bank.isTeaser(id)) {
      if (CG.track) CG.track('teaser_open', { id });
    } else if (CG.bank.prefetch) CG.bank.prefetch(pz.tier);
    return pz;
  }
  function drawBank(result) {
    if (!bz) return;
    const pz = bz.pz, card = $('#practiceCard'), K = { build: 'Build', fix: 'Fix', read: 'Read' }[pz.kind], par = (CG.PAR || {})[pz.id], n = best('z:' + pz.id);
    const call = (r) => esc(pz.fn) + '(' + r.map(esc).join(', ') + ')';
    let h = `<div class="cardhead">${K} puzzle <span class="hint">tier ${pz.tier} · unrated</span></div>`
      + `<div class="ptitle"><span class="pk ${pz.kind}">${K}</span> <span id="zTitle">${esc(pz.title)}</span>${n ? ' <span class="stars">' + stars(n) + '</span>' : ''}</div>`
      + `<p class="task" id="zTask">${esc(pz.task)}</p>`
      + (pz.kind === 'fix' && pz.mv ? '<div class="parline" id="zMoves"><b>Move-only fix:</b> drag strokes into place without adding, deleting, or editing pieces.</div>' : '')
      + (bz.nn ? '<div class="parline">Names are off for this puzzle: read the marks by their shapes.</div>' : '');
    if (pz.kind !== 'read') {
      h += `<div class="xcases"><div class="xhead">The shape is named <b>${esc(pz.fn)}</b>. It should give:</div>`
        + pz.cases.map((r, i) => `<div class="xcase"><code>${call(r)}</code> → <code>${esc(CG.exercise.lit((CG.WANT[pz.id] || [])[i]))}</code></div>`).join('')
        + `<div class="xmore">and ${pz.hidden.length} more cases you are not shown.</div></div>`
        + `<div class="prow"><button id="zCheck" class="primary">Check my shape</button><button id="zHint">Hint</button><button id="zReset">Start over</button></div>`
        + (par ? `<div class="parline">Three stars: solve it, use at most ${par.p} pieces, take at most ${par.s} steps.</div>` : '');
    } else if (pz.ask === 'branch') {
      const k = bz.said.length, all = pz.at.length;
      h += bz.phase === 'call' ? `<div class="prow"><span>Pause ${k + 1} of ${all}: which way?</span> <button id="zNo">No</button><button id="zYes" class="primary">Yes</button></div>`
        : bz.answered ? '' : `<div class="prow"><button id="zRun" class="primary">${k ? 'Go on' : 'Run'}</button> <span class="hint">The run stops ${all === 1 ? 'once' : all + ' times'} ${new Set(pz.at.map((s) => s.g)).size > 1 ? 'at ' + new Set(pz.at.map((s) => s.g)).size + ' different gates' : 'at a gate'}${k ? ' (' + k + ' called)' : ''}.</span></div>`;
    } else if (Array.isArray(pz.o) && !bz.answered) {
      h += '<div class="prow">' + pz.o.map((o, i) => `<button class="zopt" data-o="${i}">${esc(o)}</button>`).join('') + '</div>';
    } else if (!bz.answered) {
      h += `<div class="prow"><input type="text" id="zAnswer" placeholder="your answer" spellcheck="false"><button id="zCheck" class="primary">Check</button></div>`;
    }
    const sampling = CG.bank.isTeaser(pz.id) && CG.bank.locked();
    h += `<div id="zResult">${result || ''}</div><div class="prow nav"><button id="zPrev"${sampling && pz.tier === 3 ? ' disabled' : ''}>‹ Previous</button><button id="zNext"${sampling && pz.tier === 10 ? ' disabled' : ''}>Next ›</button></div>`;
    if (!CG.embed && n && sampling) {
      h += '<div class="prow"><span>Want more challenges like this?</span><button id="zMore">See the full bank · $15 once</button></div>';
    }
    card.innerHTML = h; card.hidden = false; card.dataset.pz = pz.id; delete card.dataset.ex; delete card.dataset.locked;
    const on = (s, f) => { const el = $(s); if (el) el.onclick = f; };
    on('#zCheck', pz.kind === 'read' ? () => readIs($('#zAnswer').value) : checkBank);
    on('#zHint', () => { $('#zResult').innerHTML = `<span class="hintline">${esc(pz.hint)}</span>`; });
    on('#zReset', () => { api.forget('z:' + pz.id); openBank(pz.id); });
    on('#zRun', () => api.play());
    on('#zYes', () => pick(true)); on('#zNo', () => pick(false));
    on('#zWatch', () => api.watch(pz.fn, bz.failed));
    on('#zPrev', () => step(-1)); on('#zNext', () => step(1));
    on('#zMore', () => CG.openBrowse());
    card.querySelectorAll('.zopt').forEach((b) => { b.onclick = () => readIs(pz.o[+b.dataset.o]); });
    const a = $('#zAnswer'); if (a) a.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') readIs(a.value); };
  }
  function step(d) {
    if (CG.bank.isTeaser(bz.id) && CG.bank.locked()) return CG.openTeaser(bz.pz.tier + d);
    const L = CG.bank.entries(), i = L.findIndex((q) => q.id === bz.id), q = L[i + d];
    if (q) openBank(q.id).catch((e) => api.say(String(e.message)));
  }
  function solved(n, msg) { keep('z:' + bz.pz.id, n); markSolved(bz.pz.id); if (CG.track) CG.track('bank_solved', { id: bz.pz.id, stars: n }); return msg; }
  // solved bank puzzles, for the ticks in the puzzle bank: cg_solved_v1 = [id, ...] (anything unreadable starts again)
  const SOLVED = 'cg_solved_v1';
  function solvedIds() { try { const a = JSON.parse(localStorage.getItem(SOLVED) || '[]'); return new Set(Array.isArray(a) ? a.filter((x) => typeof x === 'string' && PZ.test(x)) : []); } catch (e) { return new Set(); } }
  function markSolved(id) { try { const s = solvedIds(); if (!s.has(id)) { s.add(id); localStorage.setItem(SOLVED, JSON.stringify([...s].slice(-2000))); } } catch (e) { /* the solve still counts on screen */ } }
  // ---- a locked puzzle (tiers 3-10 on the public site): its title, tier and mode, the unlock, and a way into a free one
  const MODE = { P: 'Predict', F: 'Fix', B: 'Build' };
  const DEFAULT_SITE = 'https://iineman2.github.io/code-glyphs/', DEFAULT_EMAIL = 'aryasingh080202@gmail.com';
  function isItchHost(h) { return /(?:^|\.)itch\.zone$/i.test(String(h || '')); }
  function isItch() { return typeof CG.ITCH_HOST === 'boolean' ? CG.ITCH_HOST : isItchHost(location.hostname); }
  function canonicalSite() { const u = (window.CG_SITE || {}).siteUrl || ''; return /^https:\/\/[^\s"'<>]+$/.test(u) ? u.replace(/\/?$/, '/') : DEFAULT_SITE; }
  function siteLabel(u) { try { return new URL(u || canonicalSite()).hostname; } catch (e) { return 'the main site'; } }
  function contactEmail() { const e = (window.CG_SITE || {}).contactEmail || ''; return /^[^\s@"'<>]+@[^\s@"'<>]+\.[^\s@"'<>]+$/.test(e) ? e : DEFAULT_EMAIL; }
  function cohortHtml() { const e = contactEmail(); return `<p class="lknote cohort">Teaching a class? <a class="cohortLink" href="mailto:${esc(e)}?subject=${encodeURIComponent('Code Glyphs cohort key')}">Email for a cohort key</a>.</p>`; }
  function wireCohort(root) { const a = root && root.querySelector('.cohortLink'); if (a) a.onclick = () => { if (CG.track) CG.track('cohort_click'); }; }
  function unlockUrl() { const u = CG.UNLOCK_URL || (window.CG_SITE || {}).unlockUrl || ''; return /^https:\/\/[^\s"'<>]+$/.test(u) ? u : ''; }
  // the $15 button, wherever it is: counted (unlock_click-t<tier>), then the checkout if there is one, or an honest note if not.
  // On itch.io (shared html-classic.itch.zone origin), buyers are sent to the main site to unlock and redeem so keys never touch shared storage.
  function buy(tier, out, pzId) {
    if (CG.track) CG.track('unlock_click', { id: 't' + tier });
    if (isItch()) {
      const dest = canonicalSite() + (pzId && PZ.test(pzId) ? '?pz=' + encodeURIComponent(pzId) : '');
      window.open(dest, '_blank', 'noopener');
      if (out) out.innerHTML = `<p class="lknote">Unlocking and license keys happen on <a href="${esc(dest)}" target="_blank" rel="noopener">${esc(siteLabel(dest))}</a> (itch.io shares browser storage across games).</p>`;
      return true;
    }
    const u = unlockUrl(); if (u) { window.open(u, '_blank', 'noopener'); return true; }
    const fb = (window.CG_SITE || {}).feedback;
    if (out) out.innerHTML = '<p class="lknote">Checkout is not open yet. Your click was counted (no name, no account), and it tells me to open it sooner. Tiers 1–2 stay free.' + (fb ? ' <a href="' + esc(fb) + '" target="_blank" rel="noopener">Ask to hear when it opens</a>.' : '') + '</p>';
    return false;
  }
  function freePick(m) { const s = solvedIds(), L = CG.bank.list({ m }); return (L.find((q) => !s.has(q.id)) || L[0] || {}).id; }
  function showLocked(rec) {
    opening = true;
    try {
      if (api.flush) api.flush();
      leave(); leaveBank(true);
      if (CG.lessons && CG.lessons.close) CG.lessons.close();
      prevOpen(-1); if (CG.home) CG.home.hide();
      $('#examples').value = '';
      lk = rec; setPz(rec.id);
      const card = $('#practiceCard'), m = MODE[rec.mode] || 'Puzzle', itch = isItch();
      if (itch) {
        const dest = canonicalSite() + '?pz=' + encodeURIComponent(rec.id), host = siteLabel(dest);
        card.innerHTML = `<div class="cardhead">Locked puzzle <span class="hint">tier ${rec.tier} · tiers 3–10</span></div>`
          + `<div class="ptitle"><span class="pk ${rec.mode === 'P' ? 'read' : m.toLowerCase()}">${m}</span> <span id="zTitle">${esc(rec.title)}</span></div>`
          + `<p class="task">Tiers 3–10 take the help away: 100 puzzles with the names hidden, fixes with two bugs at once, binary search, bracket matching, and grouping records. $15 once: no account, no subscription, 14-day refund. Unlocking and license keys work on <b>${esc(host)}</b> — itch.io shares browser storage across games, so keys are never stored here.</p>`
          + `<div class="prow"><a id="lkItch" class="btn primary" href="${esc(dest)}" target="_blank" rel="noopener">Unlock or redeem on ${esc(host)} ↗</a></div>`
          + `<div class="prow"><button id="lkFree">Play a free ${m} puzzle</button></div>${cohortHtml()}<div id="lkMsg"></div>`;
        card.hidden = false; card.dataset.pz = rec.id; card.dataset.locked = '1'; delete card.dataset.ex;
        $('#lkItch').onclick = () => { if (CG.track) CG.track('unlock_click', { id: 't' + rec.tier }); };
        $('#lkFree').onclick = () => { const id = freePick(rec.mode); if (id) openBank(id).catch((e) => api.say(String(e.message))); };
        wireCohort(card);
      } else {
        card.innerHTML = `<div class="cardhead">Locked puzzle <span class="hint">tier ${rec.tier} · tiers 3–10</span></div>`
          + `<div class="ptitle"><span class="pk ${rec.mode === 'P' ? 'read' : m.toLowerCase()}">${m}</span> <span id="zTitle">${esc(rec.title)}</span></div>`
          + '<p class="task">Tiers 3–10 take the help away: 100 puzzles with the names hidden, fixes with two bugs at once, binary search, bracket matching, and grouping records. $15 once: no account, no subscription, 14-day refund.</p>'
          + '<div class="prow"><button id="lkBuy" class="primary">Unlock Tiers 3–10 (' + (CG.bank.teaser(3) ? 856 : 864) + ' puzzles) — $15 once</button></div>'
          + `<div class="prow"><button id="lkFree">Play a free ${m} puzzle</button><button id="lkKey">Have a license key?</button></div>${cohortHtml()}<div id="lkMsg"></div>`;
        card.hidden = false; card.dataset.pz = rec.id; card.dataset.locked = '1'; delete card.dataset.ex;
        $('#lkBuy').onclick = () => buy(rec.tier, $('#lkMsg'), rec.id);
        $('#lkFree').onclick = () => { const id = freePick(rec.mode); if (id) openBank(id).catch((e) => api.say(String(e.message))); };
        $('#lkKey').onclick = () => CG.openBrowse({ key: true });
        wireCohort(card);
      }
    } finally { opening = false; }
    if (CG.track) CG.track('open_locked', { id: rec.id });
    api.say('This puzzle is in the paid tiers. Tiers 1–2 are free.');
  }
  function checkBank() {
    if (!bz) return;
    if (!api.ready()) { drawBank('<span class="bad">The JavaScript pane has a mistake, so the shape is not what is written there. Fix it first, then check again.</span>'); return; }
    const r = CG.practice.checkProgram(bz.pz, st.program);
    if (r.ok) {
      solved(r.stars);
      const score = r.par ? `<div class="score"><span class="stars">${stars(r.stars)}</span><span class="dimstars">${'★'.repeat(3 - r.stars)}</span> Your shape: <b class="${r.pieces <= r.par.p ? 'ok' : ''}">${r.pieces} pieces</b> (par ${r.par.p}), <b class="${r.steps <= r.par.s ? 'ok' : ''}">${r.steps} steps</b> (par ${r.par.s}).</div>` : '';
      drawBank(`<span class="ok">${esc(r.msg)}</span>${score}`); return;
    }
    if (r.hidden) { bz.failed = null; drawBank('<span class="bad">Passed all shown cases, but failed a hidden check.</span>'); return; }
    bz.failed = r.show || null; if (bz.failed) api.showCase(bz.pz.fn, bz.failed);
    drawBank(`<span class="bad">${esc(r.msg)}</span>` + (r.show ? ' <button id="zWatch">Watch this case</button>' : ''));
  }
  // a result or a number of turns: judged against the published shape, then the run is shown
  function readIs(raw) {
    if (!bz || bz.answered || typeof raw !== 'string' || !raw.trim()) return;
    const pz = bz.pz, actual = bz.ans; raw = raw.trim();
    let mine; try { mine = CG.value(raw); } catch (e) { mine = raw; }
    const right = actual !== null && (CG.same(mine, actual) || raw.toLowerCase() === String(CG.show(actual)).toLowerCase());
    bz.answered = true; $('#codeCard').classList.toggle('locked', bz.nn);
    if (right) solved(1);
    const what = pz.ask === 'turns' ? 'It goes round ' + actual + (actual === 1 ? ' time' : ' times') : 'It leaves with ' + CG.show(actual);
    drawBank(right ? `<span class="ok">Right. ${esc(what)}. Watch it run.</span>` : `<span class="bad">Not this time. ${esc(what)}. Watch the run and find where your reading went another way.</span>`);
    const inputs = {}; inputs[pz.fn] = pz.args.slice(); opening = true; try { api.load(pz.src, inputs, pz.fn, null); } finally { opening = false; }
    api.play();
  }
  // a call at a pause: kept, and the run goes on to the next pause (or its end)
  function pick(yes) {
    if (!bz || bz.phase !== 'call') return;
    bz.said.push(yes); bz.phase = 'ask';
    const all = bz.pz.at.length;
    if (bz.said.length < all) { drawBank(); api.resume(); return; }
    const right = Array.isArray(bz.ans) && bz.said.every((x, i) => x === bz.ans[i]);
    bz.answered = true; $('#codeCard').classList.toggle('locked', bz.nn);
    if (right) solved(1);
    const said = (a) => a.map((x) => (x ? 'yes' : 'no')).join(', ');
    drawBank(right ? `<span class="ok">Right: ${said(bz.ans)}. Watch the rest of the run.</span>` : `<span class="bad">Not this time. You called ${said(bz.said)}; the gate${all > 1 ? 's' : ''} answered ${said(bz.ans || [])}.</span>`);
    api.resume();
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
  CG.player = { open: (hash) => { const got = X.decode(hash); if (got && got.ok) open(got); return got; }, current: () => cur && { fp: cur.fp, ex: cur.ex }, leave,
    openBank, bank: () => bz && { id: bz.id, kind: bz.pz.kind, ask: bz.pz.ask || null, phase: bz.phase, said: bz.said.slice(), answered: bz.answered }, leaveBank,
    locked: () => lk && { id: lk.id, tier: lk.tier, mode: lk.mode, title: lk.title }, buy, solvedIds, freePick, MODE,
    isItchHost, isItch, canonicalSite, siteLabel, contactEmail, cohortHtml, wireCohort };
  window.addEventListener('hashchange', () => openFromHash(false));   // a link pasted into this same tab

  // what a frame shows, as a short name for counting: the exercise's fingerprint, the bank puzzle, or the course page asked for
  const q0 = new URLSearchParams(location.search), clean = (s) => String(s).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48);
  // (a bank puzzle asked for by ?pz= is named by its id from the start, before it has loaded)
  const fpNow = () => clean(cur ? cur.fp : bz ? bz.id : lk ? lk.id : PZ.test(q0.get('pz') || '') ? q0.get('pz') : ['p', 'l', 'ex'].map((k) => (q0.has(k) ? k + q0.get(k) : '')).join('')) || 'shape';
  // In a frame, "Open in Code Glyphs" opens the same thing on the page itself, in a new tab: the same address without
  // embed=1, so ?p=, ?l=, ?ex=, #e= and #s= all come along, with from=embed-<fp> so the visit can be counted there.
  // "Embed a lab" opens Make puzzle on the page itself (?make=1), for whoever wants a lab like this on their own page.
  const attr = $('#embedAttr'), mk = $('#embedMake');
  let repoint = () => {};   // set again whenever what the frame shows is known (a bank puzzle, free or locked, once loaded)
  if (attr) {
    const point = repoint = () => {
      const from = 'embed-' + fpNow();
      try { const u = new URL(location.href); u.searchParams.delete('embed'); u.searchParams.set('from', from); attr.href = u.toString(); }
      catch (e) { attr.href = location.href.replace(/[?#].*$/, '') + '?from=' + from; }
      if (mk) mk.href = location.href.replace(/[?#].*$/, '') + '?make=1&from=' + from;
    };
    for (const a of [attr, mk]) if (a) for (const ev of ['pointerdown', 'focus', 'click']) a.addEventListener(ev, point);
    point();
  }
  // Scripts that are not part of a plain page load (Make puzzle, js/maker.js, and the puzzle bank, js/browse.js) are fetched
  // the first time they are asked for, with a plain <script src> (so it works the same over http(s) and from file://). Asks
  // made while one is on its way share it; a load that fails takes its tag away again, so the next ask tries afresh.
  const fetching = {};
  function fetchJs(src, ready, name) {
    if (ready()) return Promise.resolve(ready());
    return fetching[src] || (fetching[src] = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      const failed = (why) => { s.remove(); delete fetching[src]; reject(new Error(why)); };
      s.src = src; s.async = true; s.dataset.lazy = src.slice(3, -3);
      s.onload = () => { if (ready()) { delete fetching[src]; resolve(ready()); } else failed(name + ' did not start'); };
      s.onerror = () => failed(name + ' could not be loaded');
      document.head.appendChild(s);
    }));
  }
  // When it arrives, js/maker.js puts the real CG.maker in place of this stand-in and takes the button over itself.
  if (!CG.maker && $('#makerBtn')) {
    const load = () => fetchJs('js/maker.js', () => (CG.maker && CG.maker !== lazy ? CG.maker : null), 'Make puzzle');
    let asked = null;    // presses made while it loads open the dialog once
    const lazy = {
      show: () => asked || (asked = load().then((m) => { asked = null; m.show(); }, (e) => { asked = null; api.say(e.message + '. Try again.'); })),
      hide: () => {},
      build: () => load().then((m) => m.build()),
      load, last: null,
    };
    CG.maker = lazy;
    $('#makerBtn').onclick = () => { lazy.show(); };
  }
  // The bank's loader (js/bank.js) is fetched the same way, by ?pz= or the puzzle bank panel. Until it arrives CG.bank is a
  // stand-in: its loading calls fetch js/bank.js and hand over to the real one (which replaces it); the others know nothing yet.
  // The unlock settings (setUnlock, unlock, canUnlock, keyOk) work in the stand-in already, by the same rules as in js/bank.js
  // and in the same place (localStorage cg_unlock_v1), so a key saved before js/bank.js arrives is kept, and found by it.
  if (!CG.bank) {
    const stub = {}, real = () => fetchJs('js/bank.js', () => (CG.bank && CG.bank !== stub ? CG.bank : null), 'The puzzle bank');
    for (const k of ['ready', 'loadIndex', 'load', 'loadChunk', 'get']) stub[k] = (...a) => real().then((b) => b[k](...a));
    stub.upgrade = (...a) => (isItch() ? Promise.reject(new Error('locked')) : real().then((b) => b.upgrade(...a)));
    for (const k of ['peek', 'meta', 'title', 'toPuzzle', 'answer', 'stops']) stub[k] = () => null;
    for (const k of ['entries', 'list', 'tiers']) stub[k] = () => [];
    for (const k of ['prefetch', 'locked']) stub[k] = () => false;
    const UKEY = 'cg_unlock_v1', plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o) && Object.getPrototypeOf(o) === Object.prototype;
    const keyOk = (k) => typeof k === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{7,127}$/.test(k);
    const baseOk = (u) => {
      if (typeof u !== 'string' || !u) return null;
      try {
        const x = new URL(u, location.href), p = x.protocol, h = x.hostname;
        if (x.username || x.password || x.search || x.hash) return null;
        if (!(p === 'https:' || (p === 'http:' && (h === 'localhost' || h === '127.0.0.1')))) return null;
        return x.href.replace(/\/?$/, '/');
      } catch (e) { return null; }
    };
    const saved = () => { if (isItch()) return {}; try { const o = JSON.parse(localStorage.getItem(UKEY) || 'null'); return plain(o) ? o : {}; } catch (e) { return {}; } };
    const unlock = () => { if (isItch()) return { key: null, base: null }; const o = saved(); return { key: keyOk(o.key) ? o.key : null, base: baseOk(o.base) || baseOk((window.CG_SITE || {}).paidBase) || null }; };
    stub.setUnlock = (o) => {
      if (isItch()) return false;
      o = o && typeof o === 'object' && !Array.isArray(o) ? o : {}; const s = saved(), n = {};
      if (o.key != null && !keyOk(o.key)) return false;
      if (o.baseUrl != null && !baseOk(o.baseUrl)) return false;
      const k = 'key' in o ? o.key : s.key, b = 'baseUrl' in o ? (o.baseUrl == null ? null : baseOk(o.baseUrl)) : s.base;
      if (keyOk(k)) n.key = k; if (baseOk(b)) n.base = baseOk(b);
      try { if (n.key || n.base) localStorage.setItem(UKEY, JSON.stringify(n)); else localStorage.removeItem(UKEY); } catch (e) { return false; }
      return true;
    };
    stub.unlock = unlock; stub.keyOk = keyOk; stub.canUnlock = () => { const u = unlock(); return !!(u.key && u.base); };
    stub.real = real; CG.bank = stub;
  }
  // the puzzle bank panel (js/browse.js): opened by the Puzzles buttons, on Home and in the header
  // (the bank's index starts loading at once, beside the panel's script; the panel says so itself if the index cannot load)
  CG.openBrowse = (o) => { CG.bank.ready().catch(() => {}); return fetchJs('js/browse.js', () => CG.browse || null, 'The puzzle bank panel').then((b) => b.show(o), (e) => api.say(e.message + '. Try again.')); };
  CG.openTeaser = async (tier) => {
    try {
      await CG.bank.ready();
      const id = CG.bank.teaser(tier);
      if (id) await openBank(id);
    } catch (e) { api.say(e.message + '. Try again.'); }
  };
  const bb = $('#browseBtn'); if (bb) bb.onclick = () => CG.openBrowse();
  // counting: a frame says what it shows (embed_open-<fp>), once, and which site it sits in (embed_host-<host>, when that is
  // another site); every solve inside it is also an embed_solved-<fp>. Outside a frame, a visit that came from a frame's
  // links is an embed_clickthrough-<fp>. Nothing is sent unless js/count.js is counting (see there).
  if (CG.track) {
    const t0 = CG.track;
    if (CG.embed) {
      let said = false;
      CG.embedOpen = () => { if (said) return; said = true; t0('embed_open', { id: fpNow() });
        let h = ''; try { const r = document.referrer && new URL(document.referrer); if (r && r.host !== location.host) h = r.hostname.toLowerCase().replace(/[^a-z0-9.-]/g, '').slice(0, 64); } catch (e) { h = ''; }
        if (h) t0('embed_host', { id: h }); };
      CG.track = (name, data) => { t0(name, data); if (/_solved$/.test(name)) t0('embed_solved', { id: fpNow() }); };
    }
    const from = q0.get('from');
    if (!CG.embed && from && /^embed-[A-Za-z0-9_-]{1,64}$/.test(from)) CG.track('embed_clickthrough', { id: from.slice(6) });
  }
  // ?make=1 (from "Embed a lab"): Make puzzle opens over the page, with no Home in front of it; from= and make= then leave the
  // address, so a reload neither counts the visit again nor opens the dialog again
  if (!CG.embed && (q0.get('make') === '1' || /^embed-/.test(q0.get('from') || ''))) {
    if (q0.get('make') === '1' && CG.maker) CG.maker.show();
    try { const u = new URL(location.href); u.searchParams.delete('make'); u.searchParams.delete('from'); if (u.href !== location.href) history.replaceState(null, '', u.href); } catch (e) { /* the address stays */ }
  }
  openFromHash(true);
  // ?pz=<id>: a share or exercise link in the same address is opened instead (it is what was sent); otherwise the puzzle
  // loads, and if it cannot be opened, the page says why (Home, outside a frame)
  const want = q0.get('pz');
  if (want !== null && !/^#[se]=/.test(location.hash)) {
    openBank(want).then(() => { repoint(); if (CG.embedOpen) CG.embedOpen(); }, (e) => {
      setPz(null); repoint();
      const msg = 'That bank puzzle could not be opened: ' + (e && e.message ? e.message : 'unknown') + '.';
      if (CG.home && !CG.embed) CG.home.show(msg); else api.say(msg);
      if (CG.embedOpen) CG.embedOpen();
    });
  } else if (CG.embedOpen) CG.embedOpen();
})();
