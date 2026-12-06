// Templates for the puzzle bank. Loaded only when opening a bank puzzle.
(function () {
  'use strict';
  const CG = window.CG;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const modeName = { read: 'Predict', build: 'Build', fix: 'Fix' };
  function heading(kind, title, context, stars) {
    return `<div class="cardhead"><span class="pk ${kind}">${modeName[kind]}</span><span class="hint">${context}</span></div>`
      + `<h1 id="zTitle" class="ptitle" tabindex="-1">${esc(title)}</h1>`
      + (stars ? `<div class="stars earned" aria-label="${stars} stars earned">${'★'.repeat(stars)}</div>` : '');
  }
  function answers(bz) {
    const pz = bz.pz;
    if (bz.answered) return '';
    if (pz.ask === 'branch') {
      const k = bz.said.length, all = pz.at.length;
      return bz.phase === 'call'
        ? `<div class="answerLabel">Pause ${k + 1} of ${all} · Which way will the gate go?</div><div class="prow"><button id="zNo">No</button><button id="zYes" class="primary">Yes</button></div>`
        : `<div class="prow"><button id="zRun" class="primary">${k ? 'Continue to next gate' : 'Run to first gate'}</button></div>`;
    }
    if (Array.isArray(pz.o)) return '<div class="prow options" role="group" aria-label="Choose your prediction">'
      + pz.o.map((o, i) => `<button class="zopt" data-o="${i}">${esc(o)}</button>`).join('') + '</div>';
    return '<label for="zAnswer" class="answerLabel">Your prediction</label><div class="prow"><input type="text" id="zAnswer" placeholder="Enter an answer" spellcheck="false"><button id="zCheck" class="primary">Check answer</button></div>';
  }
  function puzzle(bz, result, n) {
    const pz = bz.pz, par = (CG.PAR || {})[pz.id], sample = CG.bank.isTeaser(pz.id) && CG.bank.locked();
    const label = sample ? `Sample ${pz.tier - 2} of 8` : `Tier ${pz.tier}`;
    let h = heading(pz.kind, pz.title, label, n) + `<p class="task" id="zTask">${esc(pz.task)}</p>`;
    if (pz.kind === 'fix' && pz.mv) h += '<p class="parline" id="zMoves"><b>Move-only fix:</b> drag strokes into place without adding, deleting, or editing pieces.</p>';
    if (bz.nn) h += '<p class="parline">Names are hidden. Follow the shapes and colours.</p>';
    h += pz.kind === 'read' ? CG.puzzleView.inlineBoard + answers(bz)
      : `<div class="prow">${CG.puzzleView.editButton(pz.kind)}<button id="zCheck">Check my shape</button></div>`;
    h += `<div id="zResult" role="status" tabindex="-1">${result || ''}</div>`;
    if (pz.kind !== 'read') {
      h += '<div class="prow secondary"><button id="zHint">Hint</button><button id="zReset">Start over</button></div>'
        + '<details class="caseDetails"><summary>Examples and scoring</summary><div class="xcases">'
        + pz.cases.map((r, i) => `<div class="xcase"><code>${esc(pz.fn)}(${r.map(esc).join(', ')})</code> → <code>${esc(CG.exercise.lit((CG.WANT[pz.id] || [])[i]))}</code></div>`).join('')
        + '</div>'
        + (par ? `<p class="parline">Three stars · At most ${par.p} pieces and ${par.s} steps.</p>` : '') + '</details>';
    }
    if (!CG.embed && n && sample) h += '<div class="prow"><button id="zMore">Unlock 856 more puzzles · $15 once</button><button id="zShare">Copy challenge link</button></div><p id="zShareStatus" role="status"></p>';
    const entries = CG.bank.entries();
    const first = sample ? pz.tier === 3 : entries[0]?.id === bz.id;
    const last = sample ? pz.tier === 10 : entries[entries.length - 1]?.id === bz.id;
    return h + `<div class="prow nav"><button id="zPrev"${first ? ' disabled' : ''}>‹ Previous</button><button id="zNext"${last ? ' disabled' : ''}>Next ${sample ? 'sample' : 'puzzle'} ›</button></div>`;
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
  CG.bankView = { puzzle, locked };
})();
