// Templates and Predict interaction handlers for the puzzle bank. Loaded on demand.
(function () {
  'use strict';
  const CG = window.CG;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const modeName = { read: 'Predict', build: 'Build', fix: 'Fix' };

  function heading(kind, title, context, stars) {
    return `<div class="cardhead"><span class="pk ${kind}">${modeName[kind]}</span><span class="hint">${context}</span></div>`
      + `<h1 id="zTitle" class="ptitle" tabindex="-1">${esc(title)}</h1>`
      + (stars ? `<div class="stars earned" aria-label="${stars} stars earned">${'★'.repeat(stars)}</div>` : '');
  }
  function isRightVal(raw, actual) {
    let mine; try { mine = CG.value(raw); } catch (e) { mine = raw; }
    const right = actual !== null && (CG.same(mine, actual) || raw.toLowerCase() === String(CG.show(actual)).toLowerCase());
    return { mine, right };
  }
  function answers(bz) {
    const pz = bz.pz;
    if (pz.ask === 'branch') {
      if (bz.answered) return '';
      const k = bz.said.length, all = pz.at.length;
      return bz.phase === 'call'
        ? `<div class="answerLabel">Pause ${k + 1} of ${all} · Which way will the gate go?</div><div class="prow"><button id="zNo">No</button><button id="zYes" class="primary">Yes</button></div>`
        : `<div class="prow"><button id="zRun" class="primary">${k ? 'Continue to next gate' : 'Run to first gate'}</button></div>`;
    }
    const opts = bz.curOpts;
    if (Array.isArray(opts)) {
      const done = bz.answered || bz.revealed;
      return '<div class="prow options" role="group" aria-label="Choose your prediction">'
        + opts.map((o, i) => {
          const missed = bz.missed.includes(o);
          const right = done && isRightVal(o, bz.ans).right;
          const cls = (opts.length <= 4 && opts.every(v => String(v).length <= 3) ? 'zopt shortOption' : 'zopt') + (right ? ' correct' : missed ? ' missed' : '');
          return `<button class="${cls}" data-o="${i}"${done || missed ? ' disabled' : ''}${missed && !done ? ' aria-label="' + esc(o) + ', already tried"' : ''}>${esc(o)}</button>`;
        }).join('') + '</div>';
    }
    if (bz.answered || bz.revealed) return '';
    return '<label for="zAnswer" class="answerLabel">Your prediction</label><div class="prow"><input type="text" id="zAnswer" placeholder="Enter an answer" spellcheck="false" value="' + esc(bz.lastTyped || '') + '"><button id="zCheck" class="primary">Check answer</button></div>';
  }
  function shareCardText(bz, n, dailyInfo) {
    const pz = bz.pz, isDaily = !!(dailyInfo && dailyInfo.id === bz.id);
    const url = new URL(CG.player.canonicalSite());
    if (isDaily) url.searchParams.set('daily', '1');
    else url.searchParams.set('pz', pz.id);
    url.searchParams.set('utm_source', 'share');
    const head = isDaily
      ? `Code Glyphs Daily #${dailyInfo.dayNum} · Tier ${pz.tier} · ${modeName[pz.kind]}`
      : `Code Glyphs · Tier ${pz.tier} · ${modeName[pz.kind]}`;
    let line;
    if (pz.kind === 'read') {
      const tries = (bz.missed ? bz.missed.length : 0) + 1;
      const badge = tries === 1 ? '🟩' : tries === 2 ? '🟧' : '🟨';
      line = `${badge} Solved in ${tries} ${tries === 1 ? 'try' : 'tries'}`;
    } else {
      const stars = Math.max(1, Math.min(3, n || 1));
      const badge = stars === 3 ? '🟩' : stars === 2 ? '🟨' : '🟦';
      line = `${badge} ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} Solved`;
    }
    return `${head}\n${line}\nCan you trace it? ${url.href}`;
  }
  function puzzle(bz, result, n) {
    const pz = bz.pz, par = (CG.PAR || {})[pz.id], sample = CG.bank.isTeaser(pz.id) && CG.bank.locked();
    const dailyInfo = CG.bank.daily ? CG.bank.daily() : null;
    const isDaily = !!(dailyInfo && dailyInfo.id === bz.id);
    const label = sample ? `Sample ${pz.tier - 2} of 8` : (isDaily ? `Daily #${dailyInfo.dayNum} · Tier ${pz.tier}` : `Tier ${pz.tier}`);
    const PR = !CG.embed && CG.predict;
    const isRead = pz.kind === 'read';
    const prompt = isRead && PR ? PR.taskText(pz, bz.curArgs, bz.freshRound > 0) : pz.task;
    const indexed = isRead && PR ? PR.indexedHtml(pz, bz.curArgs) : '';
    const progress = sample ? `${pz.tier - 2}/8` : label;
    let h = indexed
      ? `<div class="cardhead predictMeta"><span>Predict</span><span class="hint" aria-label="${label}">${progress}</span></div>`
        + `<h1 id="zTitle" class="ptitle" tabindex="-1"><span id="zTask">${esc(prompt)}</span></h1>`
        + (n ? `<div class="stars earned" aria-label="${n} stars earned">${'★'.repeat(n)}</div>` : '')
        + indexed
      : heading(pz.kind, pz.title, label, n) + `<p class="task" id="zTask">${esc(prompt)}</p>`;
    if (isRead && PR && !bz.answered && !bz.revealed) h += PR.workedExampleHtml(pz, bz.curArgs, bz.exStep, bz.exOpen);
    if (pz.kind === 'fix' && pz.mv) h += '<p class="parline" id="zMoves"><b>Move-only fix:</b> drag strokes into place without adding, deleting, or editing pieces.</p>';
    if (bz.nn) h += '<p class="parline">Names are hidden. Follow the shapes and colours.</p>';
    if (isRead) {
      h += CG.puzzleView.inlineBoard + answers(bz);
    } else {
      h += `<div class="prow">${CG.puzzleView.editButton(pz.kind)}<button id="zCheck">Check my shape</button></div>`;
    }
    h += `<div id="zResult" role="status" tabindex="-1">${result || ''}</div>`;
    if (!isRead) {
      h += '<div class="prow secondary"><button id="zHint">Hint</button><button id="zReset">Start over</button></div>'
        + '<details class="caseDetails"><summary>Examples and scoring</summary><div class="xcases">'
        + pz.cases.map((r, i) => `<div class="xcase"><code>${esc(pz.fn)}(${r.map(esc).join(', ')})</code> → <code>${esc(CG.exercise.lit((CG.WANT[pz.id] || [])[i]))}</code></div>`).join('')
        + '</div>'
        + (par ? `<p class="parline">Three stars · At most ${par.p} pieces and ${par.s} steps.</p>` : '') + '</details>';
    }
    const entries = CG.bank.entries();
    const first = sample ? pz.tier === 3 : entries[0]?.id === bz.id;
    const last = sample ? pz.tier === 10 : entries[entries.length - 1]?.id === bz.id;
    bz.lastStars = n || 0;
    const solvedNow = !!(n || bz.answered);
    if (solvedNow && !last) {
      h += `<div class="prow nextRow"><button id="zPrev"${first ? ' disabled' : ''}>‹ Previous</button><button id="zNext" class="primary">Next ${sample ? 'sample' : 'puzzle'} ›</button></div>`;
    } else {
      h += `<div class="prow nav"><button id="zPrev"${first ? ' disabled' : ''}>‹ Previous</button><button id="zNext"${last ? ' disabled' : ''}>Next ${sample ? 'sample' : 'puzzle'} ›</button></div>`;
    }
    if (!CG.embed && n) {
      if (sample) {
        h += '<div class="prow afterSecondary"><button id="zMore">Unlock 856 more puzzles · $15 once</button><button id="zShare">Copy challenge link</button><button id="zShareCard">Copy result card</button></div>'
          + '<p class="parline">One-time unlock (₹449 in India) · 14-day instant refund · no account.</p><p id="zShareStatus" role="status"></p>';
      } else if (CG.bank.locked()) {
        const bankDone = CG.player.solvedIds ? CG.player.solvedIds().size : 0;
        const courseDone = CG.practice && CG.practice.progress ? Object.keys(CG.practice.progress()).filter((k) => CG.practice.progress()[k]).length : 0;
        const nextT = CG.bank.nextTeaser ? CG.bank.nextTeaser(CG.player.solvedIds ? CG.player.solvedIds() : null) : null;
        if (bankDone + courseDone >= 2) {
          if (nextT) {
            h += `<div class="prow afterSecondary"><button id="zEscalate" class="primary" data-tier="${nextT.tier}">Try a hard Tier ${nextT.tier} challenge →</button><button id="zShareCard">Copy result card</button></div><p id="zShareStatus" role="status"></p>`;
          } else {
            h += '<div class="prow afterSecondary"><button id="zMore" class="primary">Unlock 856 more puzzles · $15 once</button><button id="zShareCard">Copy result card</button></div><p id="zShareStatus" role="status"></p>';
          }
        } else {
          h += '<div class="prow afterSecondary"><button id="zShareCard">Copy result card</button></div><p id="zShareStatus" role="status"></p>';
        }
      } else {
        h += '<div class="prow afterSecondary"><button id="zShareCard">Copy result card</button></div><p id="zShareStatus" role="status"></p>';
      }
    }
    return h;
  }
  function wire(ctx) {
    const { bz, card, draw, checkBank, solved, step, api, loadKeep, bankError } = ctx;
    const pz = bz.pz, PR = !CG.embed && CG.predict;
    const on = (s, f) => { const el = $(s); if (el) el.onclick = f; };
    if (PR && pz.kind === 'read') {
      PR.applyExampleSpots(pz, bz.curArgs, bz.exStep, bz.exOpen && !bz.answered && !bz.revealed);
      if ((bz.answered || bz.revealed) && pz.ask !== 'branch') {
        PR.setTraceControls({
          stepId: 'zStep',
          replayId: 'zReplay',
          onStep: () => { if (!api.st.trace) ensureLoaded(); api.step(); },
          onReplay: () => { api.clear(); ensureLoaded(); api.play(); },
        });
      } else {
        PR.setTraceControls(null);
      }
    }
    function ensureLoaded() {
      const inputs = {}; inputs[pz.fn] = (bz.curArgs || pz.args).slice();
      loadKeep(pz.src, inputs, pz.fn, null);
    }
    function explainText() {
      if (PR) return PR.explain(pz, bz.curArgs || pz.args, bz.ans);
      return pz.ask === 'turns' ? 'It goes round ' + bz.ans + (bz.ans === 1 ? ' time' : ' times') + '.' : 'It leaves with ' + CG.show(bz.ans) + '.';
    }
    function readIs(raw) {
      if (!bz || bz.answered || bz.revealed || typeof raw !== 'string' || !raw.trim()) return;
      raw = raw.trim();
      if (Array.isArray(bz.curOpts) && bz.missed.includes(raw)) return;
      if (CG.bank.isTeaser(pz.id) && !bz.attempted) {
        bz.attempted = true;
        CG.track('sample_attempt', { id: pz.id });
      }
      const { mine, right } = isRightVal(raw, bz.ans);
      if (!right) {
        bz.lastTyped = raw;
        if (Array.isArray(bz.curOpts) && !bz.missed.includes(raw)) bz.missed.push(raw);
        const hint = PR ? PR.missHint(pz, bz.curArgs || pz.args, bz.ans, mine, raw) : (pz.hint || 'Try another answer.');
        draw(`<span class="bad">Not this time.</span> <span class="hintline">${esc(hint)}</span>`
          + `<div class="prow fbActs"><button type="button" id="zExplain">Show why</button></div>`);
        return;
      }
      bz.answered = true; bz.exOpen = false;
      if (PR) PR.clearSpots();
      $('#codeCard').classList.toggle('locked', bz.nn);
      solved(1);
      draw(`<span class="ok">Right. ${esc(explainText())}</span>`);
      ensureLoaded();
      api.play();
    }
    function reveal() {
      if (!bz || bz.answered || bz.revealed) return;
      bz.revealed = true; bz.exOpen = false;
      if (PR) PR.clearSpots();
      $('#codeCard').classList.toggle('locked', bz.nn);
      const next = PR ? PR.freshInput(pz, bz.curArgs || pz.args, bz.ans, bz.freshRound) : null;
      bz.nextFresh = next;
      const shown = pz.ask === 'turns' ? bz.ans + (bz.ans === 1 ? ' time' : ' times') : CG.show(bz.ans);
      const ext = PR ? PR.isExtremePos(pz) : null;
      const freshNoun = ext ? ext.param : 'input';
      const freshBtn = next ? `<div class="prow fbActs"><button type="button" id="zFresh" class="primary">Try fresh ${esc(freshNoun)}</button></div>` : '';
      draw(`<span class="hintline">Answer: <b>${esc(shown)}</b>. ${esc(explainText())}</span>${freshBtn}`);
      ensureLoaded();
      if (CG.embed) api.play();
    }
    function startFresh() {
      const next = bz.nextFresh || (PR && PR.freshInput(pz, bz.curArgs || pz.args, bz.ans, bz.freshRound));
      if (!next) return;
      bz.curArgs = next.args; bz.ans = next.ans;
      if (next.opts) bz.curOpts = next.opts;
      bz.revealed = false; bz.missed = []; bz.lastTyped = ''; bz.nextFresh = null; bz.freshRound++;
      api.clear();
      if (PR) { PR.setCaption(''); PR.setTraceControls(null); }
      ensureLoaded();
      $('#codeCard').classList.add('locked');
      draw('', { keepFocus: true });
      window.scrollTo(0, 0);
      if (PR) PR.focusLater('.zopt:not(:disabled), #zAnswer, #zTitle');
    }
    function pick(yes) {
      if (!bz || bz.phase !== 'call') return;
      bz.said.push(yes); bz.phase = 'ask';
      const all = bz.pz.at.length;
      if (bz.said.length < all) { draw(); api.resume(); return; }
      const right = Array.isArray(bz.ans) && bz.said.every((x, i) => x === bz.ans[i]);
      bz.answered = true; $('#codeCard').classList.toggle('locked', bz.nn);
      if (right) solved(1);
      const said = (a) => a.map((x) => (x ? 'yes' : 'no')).join(', ');
      draw(right ? `<span class="ok">Right: ${said(bz.ans)}. Watch the rest of the run.</span>` : `<span class="bad">Not this time. You called ${said(bz.said)}; the gate${all > 1 ? 's' : ''} answered ${said(bz.ans || [])}.</span>`);
      api.resume();
    }
    on('#zCheck', pz.kind === 'read' ? () => readIs($('#zAnswer').value) : checkBank);
    on('#zHint', () => { $('#zResult').innerHTML = `<span class="hintline">${esc(pz.hint)}</span>`; });
    on('#zReset', () => { api.forget('z:' + pz.id); CG.player.openBank(pz.id).catch(bankError); });
    on('#zRun', () => api.play());
    on('#zYes', () => pick(true)); on('#zNo', () => pick(false));
    on('#zWatch', () => api.watch(pz.fn, bz.failed));
    on('#zPrev', () => step(-1)); on('#zNext', () => step(1));
    on('#zMore', () => CG.openBrowse({ offer: true, samples: true }));
    on('#zEscalate', () => {
      const btn = $('#zEscalate'), t = btn ? +btn.dataset.tier : 3;
      if (CG.track) CG.track('escalator_sample_click', { id: 't' + t });
      CG.openTeaser(t);
    });
    on('#zExplain', reveal);
    on('#zFresh', startFresh);
    if (PR) PR.wireExample(card, bz, (focusSel) => { draw(bz.lastResult, { keepFocus: true }); PR.focusLater(focusSel); });
    on('#zShare', async () => {
      const url = new URL(CG.player.canonicalSite());
      url.searchParams.set('pz', pz.id);
      url.searchParams.set('utm_source', 'share');
      const status = $('#zShareStatus');
      if (await CG.share.copy(url.href)) {
        status.textContent = 'Challenge link copied.';
        if (CG.track) CG.track('challenge_shared');
      } else {
        window.prompt('Copy this challenge link:', url.href);
      }
    });
    on('#zShareCard', async () => {
      const dailyInfo = CG.bank.daily ? CG.bank.daily() : null;
      const text = shareCardText(bz, bz.lastStars || 1, dailyInfo);
      const status = $('#zShareStatus');
      if (await CG.share.copy(text)) {
        status.textContent = 'Spoiler-free result card copied.';
        if (CG.track) CG.track('share_result', { id: dailyInfo && dailyInfo.id === bz.id ? 'daily' : pz.id });
      } else {
        window.prompt('Copy your result card:', text);
      }
    });
    if ($('#zMore') && CG.track) CG.track('unlock_offer');
    card.querySelectorAll('.zopt').forEach((b) => { b.onclick = () => readIs(bz.curOpts[+b.dataset.o]); });
    const a = $('#zAnswer'); if (a) a.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') readIs(a.value); };
  }
  function locked(rec) {
    const P = CG.player, m = P.MODE[rec.mode];
    let h = heading(rec.mode === 'P' ? 'read' : m.toLowerCase(), rec.title, 'Locked puzzle · tier ' + rec.tier, 0)
      + '<p class="task">This puzzle is part of the full bank. Unlock all ten tiers for $15 once, or play a free puzzle.</p>';
    if (P.isItch()) {
      const dest = P.itchDestination('pz=' + encodeURIComponent(rec.id)), host = esc(P.siteLabel(dest));
      h += `<div class="prow"><a id="lkItch" class="btn primary" href="${esc(dest)}" target="_blank" rel="noopener">Unlock or redeem on ${host} ↗</a></div>`
        + `<p class="parline">License keys are redeemed on ${host} because itch.io shares storage across games.</p>`;
    } else {
      h += `<div class="prow"><button id="lkBuy" class="primary">Unlock Tiers 3–10 (${CG.bank.teaser(3) ? 856 : 864} puzzles) — $15 once</button><button id="lkKey">Have a license key?</button></div>`;
    }
    return h + `<div id="lkMsg" role="status"></div><div class="prow"><button id="lkFree">Play a free ${m} puzzle</button></div><p class="parline">No account or subscription required. 14-day refund.</p>${P.cohortHtml()}`;
  }
  CG.bankView = { puzzle, wire, locked };
})();
