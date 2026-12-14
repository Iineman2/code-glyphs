// Code Glyphs · Make puzzle: the shape on screen becomes the answer to a puzzle. Its author writes the words and the cases;
// the answer is run here (only through CG.run) to work out what each case should give, and only those plain results go
// into the link. The shape itself never does: not in the link, not in the embed code.
(function () {
  'use strict';
  const CG = window.CG;
  // norm(g, stmts) -> the strokes as text, with every name the shape g gives (inlets, wells, loop marks) replaced by the
  // order it first appears in, and g's own name by "$self". Two runs of strokes that differ only in names read the same.
  function norm(g, stmts) {
    const res = CG.resolve(g), names = new Map();
    const nm = (k) => { if (!names.has(k)) names.set(k, '$' + names.size); return names.get(k); };
    const s = (n) => {
      if (Array.isArray(n)) return '[' + n.map(s).join(',') + ']';
      if (!n || typeof n !== 'object') return JSON.stringify(n === undefined ? null : n);
      let name = n.name;
      if (n.type === 'Ident') name = res.bind.has(n.id) ? nm(res.bind.get(n.id)) : (n.name === g.name ? '$self' : n.name);
      else if (n.type === 'Let') name = nm(n.id);
      else if (n.type === 'ForOf') name = nm(n.id + ':var');
      return '{' + Object.keys(n).filter((k) => k !== 'id').map((k) => JSON.stringify(k) + ':' + (k === 'name' ? JSON.stringify(name) : s(n[k]))).join(',') + '}';
    };
    return stmts.map(s).join('\n');
  }
  // leaked(prog, f, sp, cases, wants) -> the name of a shape in the starting shape sp that gives the answer away, or null:
  //  - its strokes (or any run of strokes inside it) are those of the answer f or of a shape f uses, whatever the names; or
  //  - run on every case (shown and hidden), it gives every expected result.
  // A shape f uses may come with the puzzle under its own name (the "give the shapes it uses" option): that is not a leak
  // by its strokes alone, but it still may not give every result by itself.
  function leaked(prog, f, sp, cases, wants) {
    const own = [...CG.reach(prog, f)].filter((h) => h.body.body.length).map((h) => ({ h, key: norm(h, h.body.body), len: h.body.body.length }));
    const helpers = new Set(own.filter((x) => x.h !== f).map((x) => x.h.name));
    for (const g of sp.functions) {
      for (const { h, key, len } of own) {
        if (h !== f && helpers.has(g.name)) continue;
        let hit = false;
        CG.walk(g, (n) => {
          if (hit || n.type !== 'Block') return;
          for (let i = 0; i + len <= n.body.length && !hit; i++) if (norm(g, n.body.slice(i, i + len)) === key) hit = true;
        });
        if (hit) return g.name;
      }
      if (g.params.length !== f.params.length || !g.body.body.length || CG.hasHole(g)) continue;
      let all = true;
      for (let i = 0; i < cases.length && all; i++) {
        let t; try { t = CG.run(sp, g.name, cases[i].map(CG.value)); } catch (e) { t = { error: String(e) }; }
        if (!t || t.error || !CG.same(t.result, wants[i])) all = false;
      }
      if (all) return g.name;
    }
    return null;
  }
  CG.makerCheck = { norm, leaked };   // needs no page: the tests call these directly
  if (typeof document === 'undefined' || !document.querySelector || !CG.api || !CG.exercise || !CG.practice) return;
  const makerStyle = document.createElement('style');
  makerStyle.textContent = `
.mkbox { position: relative; max-width: 760px; margin: 0 auto; background: var(--panel); border: 1px solid var(--line); border-radius: 16px; padding: 16px 20px 18px; }
.mkbox h2 { font-size: 17px; margin: 0 30px 4px 0; }
#mkClose { position: absolute; right: 12px; top: 10px; border: 0; background: none; color: var(--dim); font-size: 20px; }
.mknote { color: var(--dim); margin: 4px 0 10px; }
.mknote a { color: var(--val); }
.mkgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 12px; }
.mkgrid label, #mkOut label { display: flex; flex-direction: column; gap: 3px; color: var(--dim); font-size: 12px; min-width: 0; }
.mkgrid .wide, #mkOut .wide { grid-column: 1 / -1; }
.mkgrid textarea, #mkOut textarea { background: #0c1020; border: 1px solid var(--line); border-radius: 7px; padding: 5px 7px; color: var(--text); resize: vertical; min-width: 0; }
#mkStarter, #mkEmbed, #mkLink { font: 12px Consolas, monospace; }
.mkopts { display: flex; flex-direction: column; gap: 4px; justify-content: center; }
.mkopts .chk { flex-direction: row; }
.hint { opacity: .8; }
.mkcasehead { font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: var(--dim); font-weight: 600; margin: 14px 0 6px; }
.mkcasehead .hint { text-transform: none; letter-spacing: 0; font-weight: 400; margin-left: 6px; }
.mkscroll { overflow-x: auto; }
#mkCases { border-collapse: collapse; width: 100%; }
#mkCases th { text-align: left; font: 11px Consolas, monospace; color: var(--dim); padding: 2px 4px; }
#mkCases td { padding: 2px 4px; }
#mkCases .mkIn { width: 100%; min-width: 70px; font: 12px Consolas, monospace; }
#mkCases .mkOut { font: 12px Consolas, monospace; color: var(--val); white-space: nowrap; }
#mkCases .mkDel { padding: 2px 8px; }
#mkIssues { color: var(--bad); margin: 10px 0 0; padding-left: 18px; }
#mkIssues:empty { display: none; }
#mkOut { margin-top: 12px; display: grid; gap: 8px; }
#mkOut[hidden] { display: none; }
.mkrow { display: flex; gap: 6px; align-items: flex-start; }
.mkrow input, .mkrow textarea { flex: 1; min-width: 0; }
.mkrow button { flex: none; }
@media (max-width: 600px) { .mkgrid { grid-template-columns: 1fr; } .mkrow { flex-direction: column; align-items: stretch; } .mkbox { padding: 14px 12px; } }

`;
  document.head.appendChild(makerStyle);
  const $ = (s) => document.querySelector(s), api = CG.api, st = api.st, X = CG.exercise, L = X.LIMITS;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const MIN_CASES = 2, MAX_CASES = 6, MAX_STEPS = 20000, HEIGHT = 680;
  const base = () => location.href.replace(/[?#].*$/, '');   // the page itself, with nothing asked of it
  const box = $('#maker');
  let d = null;          // the draft: { fn, title, prompt, by, starter, starterEdited, helpers, nn, par, rows: [{ vals, hidden }] }
  let lastFocus = null;

  // the shapes the judged one uses (they can come with the puzzle, as they are)
  const helpersOf = (prog, f) => [...CG.reach(prog, f)].filter((g) => g !== f);
  function defaultStarter(prog, f, helpers) {
    const hs = helpers ? helpersOf(prog, f) : [];
    return CG.gen(CG.parse(hs.map(CG.genFunction).join('\n') + (hs.length ? '\n' : '') + X.blank(f.name, f.params)));
  }
  function fresh(f) {
    const vals = f.params.map((p, i) => { const v = (st.inputs[f.name] || [])[i]; return v == null ? '0' : String(v); });
    return { fn: f.name, title: '', prompt: '', by: '', starter: defaultStarter(st.program, f, false), starterEdited: false, helpers: false, nn: false, par: true,
      rows: [{ vals, hidden: false }, { vals: f.params.map(() => ''), hidden: false }] };
  }

  function show() {
    if (!api.ready()) return;
    const lock = (api.shareLock && api.shareLock()) || (api.runLock && api.runLock() && 'Answer the puzzle first. Then its shape can be made into a puzzle.');
    if (lock) { api.say(lock); return; }
    const f = st.program.functions[st.fi];   // the shape on screen; a draft for it (same name and inlets) is kept
    if (!d || d.fn !== f.name || d.rows[0].vals.length !== f.params.length) d = fresh(f);
    lastFocus = document.activeElement;
    draw(); box.hidden = false;
    const t = $('#mkTitle'); if (t) t.focus();
  }
  function hide() { box.hidden = true; if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch (e) { /* gone */ } }
  function read() {   // what the author has typed, into the draft
    if (box.hidden || !$('#mkTitle')) return;
    d.title = $('#mkTitle').value; d.prompt = $('#mkPrompt').value; d.by = $('#mkBy').value;
    const s = $('#mkStarter').value; if (s !== d.starter) { d.starter = s; d.starterEdited = true; }
    d.nn = $('#mkNoNames').checked; d.par = $('#mkPar').checked;
    const k = $('#mkKeepHelpers'); if (k) d.helpers = k.checked;
    box.querySelectorAll('.mkRow').forEach((tr, i) => { if (!d.rows[i]) return; d.rows[i].vals = [...tr.querySelectorAll('.mkIn')].map((x) => x.value); d.rows[i].hidden = tr.querySelector('.mkHid').checked; });
  }
  function draw(outs) {
    const prog = st.program, f = prog.functions.find((g) => g.name === d.fn), hs = helpersOf(prog, f);
    const opt = prog.functions.map((g) => `<option value="${esc(g.name)}"${g.name === d.fn ? ' selected' : ''}>${esc(g.name)}(${g.params.map(esc).join(', ')})</option>`).join('');
    let h = `<div class="mkbox"><button id="mkClose" title="Close (Esc)">×</button>`
      + `<h2 id="mkHead">Make a puzzle from your shape</h2>`
      + `<p class="mknote">Your shape on screen is the answer. It is run here to work out what each case should give, and only those results go into the link: never the shape itself.</p>`
      + `<div class="mkgrid"><label>Shape to judge <select id="mkFn">${opt}</select></label>`
      + `<label>Title <input type="text" id="mkTitle" maxlength="${L.MAX_T}" placeholder="Count the late trains" value="${esc(d.title)}"></label>`
      + `<label class="wide">Task <textarea id="mkPrompt" maxlength="${L.MAX_P}" rows="3" placeholder="Say what the shape should leave with, and give one example.">${esc(d.prompt)}</textarea></label>`
      + `<label>Made by <input type="text" id="mkBy" maxlength="${L.MAX_BY}" placeholder="optional" value="${esc(d.by)}"></label>`
      + `<div class="mkopts"><label class="chk"><input type="checkbox" id="mkPar"${d.par ? ' checked' : ''}> par stars (pieces and steps of your shape)</label>`
      + `<label class="chk"><input type="checkbox" id="mkNoNames"${d.nn ? ' checked' : ''}> names off (harder)</label>`
      + (hs.length ? `<label class="chk"><input type="checkbox" id="mkKeepHelpers"${d.helpers ? ' checked' : ''}> give the shapes it uses (${hs.map((g) => esc(g.name)).join(', ')})</label>` : '') + `</div>`
      + `<label class="wide">Starting shape <span class="hint">what the solver starts from; it must not already solve the puzzle</span><textarea id="mkStarter" rows="4" spellcheck="false">${esc(d.starter)}</textarea></label></div>`
      + `<div class="mkcasehead">Cases <span class="hint">${MIN_CASES} to ${MAX_CASES}. Hidden cases are checked but not shown to the solver.</span></div>`
      + `<div class="mkscroll"><table id="mkCases"><thead><tr>${f.params.map((p) => `<th>${esc(p)}</th>`).join('')}<th>hidden</th><th>gives</th><th></th></tr></thead><tbody>`
      + d.rows.map((r, i) => `<tr class="mkRow">${f.params.map((p, j) => `<td><input type="text" class="mkIn" spellcheck="false" aria-label="case ${i + 1}: ${esc(p)}" value="${esc(r.vals[j] == null ? '' : r.vals[j])}"></td>`).join('')}`
        + `<td><input type="checkbox" class="mkHid" aria-label="case ${i + 1} hidden"${r.hidden ? ' checked' : ''}></td><td class="mkOut">${outs && outs[i] != null ? outs[i] : ''}</td>`
        + `<td><button class="mkDel" data-i="${i}" title="Remove this case"${d.rows.length <= MIN_CASES ? ' disabled' : ''}>×</button></td></tr>`).join('')
      + `</tbody></table></div><div class="prow"><button id="mkAdd"${d.rows.length >= MAX_CASES ? ' disabled' : ''}>+ case</button><span class="grow"></span><button id="mkBuild" class="primary">Build links</button></div>`
      + `<ul id="mkIssues"></ul><div id="mkOut" hidden>`
      + `<label class="wide">Puzzle link <span class="hint">for a post, a chat or a challenge</span><span class="mkrow"><input type="text" id="mkLink" readonly><button id="mkCopyLink" class="primary">Copy puzzle link</button></span></label>`
      + `<label class="wide">Embed code <span class="hint">for a course page: the puzzle alone, inside a frame</span><span class="mkrow"><textarea id="mkEmbed" readonly rows="3"></textarea><button id="mkCopyEmbed">Copy &lt;iframe&gt; embed code</button></span></label>`
      + `<p class="mknote"><a id="mkTry" target="_blank" rel="noopener noreferrer">Try it in a new tab ↗</a> <span id="mkSize"></span></p></div></div>`;
    box.innerHTML = h;
    $('#mkClose').onclick = hide;
    $('#mkFn').onchange = (e) => { read(); const g = st.program.functions.find((x) => x.name === e.target.value); const keepWords = { title: d.title, prompt: d.prompt, by: d.by, nn: d.nn, par: d.par }; d = Object.assign(fresh(g), keepWords); draw(); };
    const k = $('#mkKeepHelpers');
    if (k) k.onchange = () => { read(); d.starter = defaultStarter(st.program, f, k.checked); d.starterEdited = false; draw(); };
    $('#mkAdd').onclick = () => { read(); if (d.rows.length < MAX_CASES) d.rows.push({ vals: f.params.map(() => ''), hidden: d.rows.length >= 2 }); draw(); };
    box.querySelectorAll('.mkDel').forEach((b) => { b.onclick = () => { read(); if (d.rows.length > MIN_CASES) d.rows.splice(+b.dataset.i, 1); draw(); }; });
    $('#mkBuild').onclick = build;
  }

  // Build: every check the person opening the link will make, plus the ones that keep a puzzle a puzzle
  function build() {
    read();
    const issues = [], say = (m) => issues.push(m), prog = CG.parse(CG.gen(st.program)), f = prog.functions.find((g) => g.name === d.fn);
    const outs = [];
    if (!f) { say('The shape "' + d.fn + '" is no longer on screen.'); return finish(issues, outs); }
    if (!f.params.length) say('The shape takes nothing in, so every case would give the same. Add an inlet first.');
    for (const g of CG.reach(prog, f)) if (CG.hasHole(g)) say(g === f ? 'Your shape still has empty sockets. Finish it first: it is the answer.' : 'The shape "' + g.name + '", which yours uses, still has an empty socket.');
    if (!f.body.body.length) say('Your shape is empty. Build the answer first.');
    if (CG.practice.dead(f.body)) say('Some strokes in your shape can never run (they come after an exit). Remove them.');
    const used = new Set(CG.resolve(f).bind.values());
    f.params.forEach((p, i) => { if (!used.has(f.id + ':p' + i)) say('The inlet "' + p + '" is never read by your shape. Remove it, or use it.'); });
    if (!X.textOk(d.title.trim(), L.MAX_T)) say('Give the puzzle a title (up to ' + L.MAX_T + ' characters, no special control characters).');
    if (!X.textOk(d.prompt.trim(), L.MAX_P, true)) say('Write the task (up to ' + L.MAX_P + ' characters): what should the shape leave with?');
    if (d.by.trim() && !X.textOk(d.by.trim(), L.MAX_BY)) say('"Made by" can be up to ' + L.MAX_BY + ' characters.');
    // the cases: read as plain data, then the answer is run on each, through the guarded interpreter only
    const vis = [], hid = [], w = [], wv = [], hw = [];
    if (d.rows.length < MIN_CASES || d.rows.length > MAX_CASES) say('Give ' + MIN_CASES + ' to ' + MAX_CASES + ' cases.');
    if (!d.rows.some((r) => !r.hidden)) say('Leave at least one case shown, so the solver has an example.');
    d.rows.forEach((r, i) => {
      const where = 'Case ' + (i + 1);
      let args = [];
      for (let j = 0; j < f.params.length; j++) {
        const v = String(r.vals[j] == null ? '' : r.vals[j]).trim();
        if (!v) { say(where + ': fill in "' + f.params[j] + '" (write undefined for nothing).'); return; }
        if (v.length > L.MAX_VALUE) { say(where + ': "' + f.params[j] + '" is longer than ' + L.MAX_VALUE + ' characters.'); return; }
        try { args.push(CG.value(v)); } catch (e) { say(where + ': "' + f.params[j] + '" is not a plain value: ' + e.message + '.'); return; }
      }
      const t = CG.run(prog, f.name, args);
      if (t.error) { say(where + ': your shape stops: ' + t.error + '.'); outs[i] = '<span class="bad">stops</span>'; return; }
      if ((t.steps || 0) > MAX_STEPS) { say(where + ': your shape takes ' + t.steps + ' steps. Keep each case under ' + MAX_STEPS + '.'); return; }
      let out;
      try { out = X.lit(t.result); if (!CG.same(CG.value(out), t.result)) throw new Error('it does not read back the same'); } catch (e) { say(where + ': what your shape leaves with cannot go in a link (' + e.message + ').'); return; }
      outs[i] = esc(out);
      const vals = r.vals.slice(0, f.params.length).map((x) => String(x).trim());
      if (r.hidden) { hid.push(vals); hw.push(out); } else { vis.push(vals); wv.push(out); }
      w.push(out);
    });
    if (issues.length) return finish(issues, outs);
    if (new Set(w).size < 2) say('Every case gives the same result (' + w[0] + '). Add a case that gives something else, so a shape that always leaves with ' + w[0] + ' does not pass.');
    const seen = new Set(); d.rows.forEach((r, i) => { const key = JSON.stringify(r.vals.map((x) => String(x).trim())); if (seen.has(key)) say('Case ' + (i + 1) + ' repeats an earlier case.'); seen.add(key); });
    // the starting shape: it must parse, keep the judged shape's inlets, and not already solve the puzzle
    let starter = d.starter.trim() ? d.starter : X.blank(f.name, f.params), sp = null;
    try { sp = CG.parse(starter); } catch (e) { say('The starting shape is not valid JavaScript: ' + e.message + '.'); }
    if (sp) { const g = sp.functions.find((x) => x.name === f.name); if (g && g.params.length !== f.params.length) say('In the starting shape, "' + f.name + '" must take ' + f.params.length + (f.params.length === 1 ? ' inlet.' : ' inlets.')); starter = CG.gen(sp); }
    if (issues.length) return finish(issues, outs);
    const ex = { v: 1, k: 'build', t: d.title.trim(), p: d.prompt.trim(), fn: f.name, a: f.params.slice(), c: vis, w: wv.concat(hw) };
    if (hid.length) ex.h = hid;
    if (starter !== X.blank(f.name, f.params)) ex.s = starter;
    if (d.by.trim()) ex.by = d.by.trim();
    if (d.nn) ex.nn = true;
    let made = X.make(ex);
    if (!made.ok) { say(made.why); return finish(issues, outs); }
    // self-test: the answer, judged exactly as a solver's shape will be, must pass; par comes from it
    const judge = (m, program) => {
      const got = X.decode('#e=' + m.token), pz = X.toPuzzle(got.ex, got.fp, got.src);
      const W = (CG.WANT = CG.WANT || {}), P = (CG.PAR = CG.PAR || {}), had = [W[pz.id], P[pz.id]];
      W[pz.id] = X.want(got.ex); if (got.ex.par) P[pz.id] = got.ex.par; else delete P[pz.id];
      try { return CG.practice.checkProgram(pz, program); } finally { if (had[0] === undefined) delete W[pz.id]; else W[pz.id] = had[0]; if (had[1] === undefined) delete P[pz.id]; else P[pz.id] = had[1]; }
    };
    let r = judge(made, prog);
    if (!r.ok) { say('Your own shape does not pass this puzzle: ' + r.msg); return finish(issues, outs); }
    if (d.par) {
      ex.par = { p: Math.max(1, Math.min(999, r.pieces)), s: Math.max(1, Math.min(1000000, r.steps)) };
      made = X.make(ex); if (!made.ok) { say(made.why); return finish(issues, outs); }
      r = judge(made, prog);
      if (!r.ok || r.stars !== 3) { say('Your own shape does not earn three stars on this puzzle.'); return finish(issues, outs); }
    }
    const back = X.decode('#e=' + made.token), sr = judge(made, CG.parse(back.src));
    if (sr.ok) say('The starting shape already solves the puzzle. Start from a blank shape, or change the cases.');
    // the answer itself must not be in what is published
    const body = CG.genFunction(f), text = JSON.stringify(back.ex);
    if (f.body.body.length && (text.includes(JSON.stringify(body).slice(1, -1)) || text.includes(body))) say('The starting shape holds your answer. Start from a blank shape.');
    else if (!sr.ok) {   // every shape in the starting shape, under any name: not the answer's strokes, and not one that gives every result
      const g = leaked(prog, f, CG.parse(back.src), back.ex.c.concat(back.ex.h || []), X.want(back.ex));
      if (g) say('The starting shape holds your answer (in "' + g + '"). Start from a blank shape.');
    }
    if (issues.length) return finish(issues, outs);
    const link = base() + '#e=' + made.token, src = base() + '?embed=1#e=' + made.token;
    const embed = `<iframe src="${esc(src)}" width="100%" height="${HEIGHT}" style="border:0;max-width:100%" allow="clipboard-write" loading="lazy" title="Code Glyphs puzzle: ${esc(ex.t)}"></iframe>`;
    finish([], outs, { link, embed, fp: made.fp, size: made.token.length + 3 });
  }
  function finish(issues, outs, done) {
    draw(outs);
    $('#mkIssues').innerHTML = issues.map((m) => `<li>${esc(m)}</li>`).join('');
    if (!done) { CG.maker.last = null; $('#mkBuild').focus(); return; }
    $('#mkOut').hidden = false; $('#mkLink').value = done.link; $('#mkEmbed').value = done.embed; $('#mkTry').href = done.link;
    $('#mkSize').textContent = 'The link is ' + done.size + ' characters.';
    CG.maker.last = { link: done.link, embed: done.embed, fp: done.fp };
    $('#mkCopyLink').onclick = () => copy(done.link, '#mkLink', 'Puzzle link copied.');
    $('#mkCopyEmbed').onclick = () => copy(done.embed, '#mkEmbed', 'Embed code copied.');
    if (CG.track) CG.track('make_exercise', { id: done.fp });
    api.say('Links ready. Your shape is not in them.');
    $('#mkCopyLink').focus();
  }
  function copy(text, field, msg) {
    const fallback = () => { let ok = false; try { const el = $(field); el.focus(); el.select(); ok = document.execCommand('copy'); } catch (e) { ok = false; } return ok; };
    const done = (ok) => { api.say(ok ? msg : 'Select the text in the box and copy it.'); if (!ok) { const el = $(field); el.focus(); el.select(); } };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') navigator.clipboard.writeText(text).then(() => done(true), () => done(fallback()));
    else done(fallback());
  }
  // keys typed in the dialog stay in it (Delete must not delete a stroke behind it); Esc closes it
  // (caught first, on the window, so it holds wherever the focus is while the dialog is open)
  window.addEventListener('keydown', (e) => { if (box.hidden) return; e.stopPropagation(); if (e.key === 'Escape') hide(); }, true);
  box.addEventListener('click', (e) => { if (e.target === box) hide(); });
  $('#makerBtn').onclick = show;
  CG.maker = { show, hide, build: () => build(), last: null };
})();
