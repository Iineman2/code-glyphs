// Code Glyphs · the puzzle bank panel. Not part of a plain page load: player.js fetches this file the first time a
// "Puzzles (1,080)" button is pressed (CG.openBrowse). Tiers that are open (1-2 on the public site, all ten here while
// developing or after an unlock) list their puzzles, filtered by tier and mode, with a tick on each one solved
// (cg_solved_v1); a puzzle opens in the page as ?pz=<id>. Locked tiers show only their counts and a few titles from the
// public index, beside one unlock card: the $15 button (CG.player.buy: counted, then the checkout, or an honest note
// while checkout is not open) and a licence key field (kept by CG.bank.setUnlock in cg_unlock_v1).
(function () {
  'use strict';
  const CG = window.CG;
  if (typeof document === 'undefined' || !CG.bank || !CG.player) return;
  const $ = (s) => document.querySelector(s), box = $('#browse'), api = CG.api, P = CG.player, MODE = P.MODE;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (n) => n.toLocaleString('en-US');
  let tier = 1, mode = '', keyOpen = false, lastFocus = null, note = '', seq = 0, visit = 0, redeemId = null, checkingKey = false;
  // the panel's own look comes with it (style.css, part of every page load, holds only the frame of #browse)
  const css = document.createElement('style');
  css.textContent = '.bwbox{position:relative;max-width:860px;margin:0 auto;background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:16px 20px 18px}'
    + '.bwbox h2{font-size:17px;margin:0 34px 6px 0;outline:0}.bwbox h2 span{color:var(--dim);font-weight:400;font-size:13px;margin-left:8px}'
    + '.bwbox h3{font-size:11px;text-transform:uppercase;letter-spacing:1px;color:var(--dim);font-weight:600;margin:16px 0 8px}'
    + '#bwClose{position:absolute;right:10px;top:8px;border:0;background:none;color:var(--dim);font-size:22px;min-width:44px;min-height:44px}'
    + '.bwnote{color:var(--dim);margin:8px 0}.bwfilters{display:flex;flex-wrap:wrap;gap:8px 14px;margin-bottom:10px}.bwseg{display:flex;flex-wrap:wrap;gap:4px}'
    + '.bwseg button{min-height:36px}.bwseg button[aria-pressed=true]{background:var(--val);color:#06251c;border-color:var(--val);font-weight:600}'
    + '.bwlist{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:6px;max-height:46vh;overflow-y:auto;padding:2px}'
    + '.bwitem{display:grid;grid-template-columns:18px 1fr auto;gap:6px;align-items:center;text-align:left;min-height:44px;padding:6px 9px}.bwitem i{font-style:normal;color:var(--val);font-weight:700}'
    + '.bwitem span{font-size:13px;overflow:hidden;text-overflow:ellipsis}.bwitem.done{border-color:#3e6f63}.bwitem .pk{margin:0}'
    + '.bwtiers{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:6px}.bwtier{background:var(--panel2);border:1px solid var(--line);border-radius:10px;padding:7px 10px;display:flex;flex-direction:column;gap:2px;opacity:.8}'
    + '.bwtier span{font-size:12px;color:var(--dim)}.bwtier em{font-style:normal;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
    + '.bwunlock{margin-top:12px;border:1px solid var(--eff);border-radius:12px;padding:10px 12px}.bwunlock p{margin:0 0 8px}.bwunlock .prow{gap:8px}.bwunlock button,.bwunlock a.btn{min-height:44px}.bwunlock a.btn{display:inline-flex;align-items:center;justify-content:center;text-decoration:none;border-radius:8px;padding:5px 11px}.bwunlock a.btn.primary{background:var(--val);color:#06251c;border:1px solid var(--val);font-weight:600}.bwunlock .cohort{margin:8px 0 0;font-size:12px}'
    + '#bwKeyRow{margin-top:8px}#bwKeyRow[hidden]{display:none}#bwKeyRow label{color:var(--dim);font-size:12px}#bwKey{min-height:40px;font:14px Consolas,monospace}#bwMsg{margin-top:8px;min-height:18px}#bwMsg .ok{color:var(--val)}#bwMsg .bad{color:var(--bad)}'
    + '@media (max-width:600px){.bwbox{padding:14px 12px}.bwlist{max-height:none}.bwunlock .prow button,.bwunlock .prow a.btn{flex:1 1 100%}}';
  css.textContent += '.bwProgress{color:var(--dim);font-variant-numeric:tabular-nums}.bwlist .bwitem,.bwtiers .bwtier{background:transparent;border:0;border-radius:0}.bwlist .bwitem:hover,.bwlist .bwitem:focus-visible{background:var(--panel2);border-radius:10px}.bwlist .bwitem i:empty{width:7px;height:7px;border:1px solid var(--dim);transform:rotate(45deg)}';
  document.head.appendChild(css);
  css.textContent += '.bwbox .bwsummary{display:flex;align-items:center;gap:10px;cursor:pointer;min-height:44px;color:var(--val);font-weight:600}.bwsummary:before{content:"▸"}.bwsamples[open] .bwsummary:before{content:"▾"}.bwsamples{margin:12px 0;border-block:1px solid var(--line)}.bwsamplegrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:6px;padding:0 0 12px}.bwsamplegrid button{display:grid;text-align:left;gap:2px;min-height:48px}.bwsamplegrid small{color:var(--dim)}.bwseg button{min-height:44px}';

  async function show(o) {
    o = o || {};
    if (o.key) keyOpen = true;
    redeemId = o.key ? P.locked()?.id : null;
    const currentVisit = ++visit;
    lastFocus = document.activeElement; box.hidden = false;
    box.innerHTML = '<div class="bwbox"><button id="bwClose" aria-label="Close puzzle bank">×</button><h2 id="bwLoading" tabindex="-1">Puzzle bank</h2><p class="bwnote" role="status">Loading puzzles…</p></div>';
    box.setAttribute('aria-labelledby', 'bwLoading'); $('#bwClose').onclick = hide; $('#bwLoading').focus();
    try { await CG.bank.ready(); } catch (e) {
      if (currentVisit !== visit) return;
      box.querySelector('.bwnote').textContent = 'The puzzle list could not be loaded. Close it and try again.';
      return;
    }
    if (currentVisit !== visit) return;
    if (o.offer && CG.bank.locked() && CG.bank.canUnlock()) {
      await CG.bank.upgrade().catch(() => {});
      if (currentVisit !== visit) return;
    }
    const open = CG.bank.tiers().filter((t) => !t.locked).map((t) => t.tier);
    if (!open.includes(tier)) tier = open[0] || 1;
    await draw(!!o.samples, !!(o.offer || o.key));
    if (currentVisit !== visit) return;
    const f = (keyOpen && o.key && $('#bwKey')) || (o.offer && ($('#bwBuy') || $('#bwItch'))) || $('#bwHead');
    if (f) f.focus();
    if (o.offer && CG.bank.locked() && CG.track) CG.track('unlock_offer');
    if (CG.track) CG.track('browse_open', { id: CG.bank.locked() ? 'free' : 'all' });
  }
  function hide() { visit++; box.hidden = true; box.innerHTML = ''; if (lastFocus && lastFocus.focus && document.contains(lastFocus)) try { lastFocus.focus(); } catch (e) { /* gone */ } }

  async function draw(samplesOpen = !!box.querySelector('.bwsamples[open]'), offerFirst = false) {
    const my = ++seq, T = CG.bank.tiers(), open = T.filter((t) => !t.locked), shut = T.filter((t) => t.locked), all = T.reduce((a, t) => a + t.n, 0);
    // the titles of an open tier live in its chunk: load it first (once; from memory after that)
    try { await CG.bank.loadChunk(tier); } catch (e) { note = 'Tier ' + tier + ' could not be loaded. Try again in a moment.'; }
    if (my !== seq || box.hidden) return;
    const solved = P.solvedIds(), pool = CG.bank.list({ tier }), L = pool.filter((q) => !mode || q.m === mode);
    const nOpen = open.reduce((a, t) => a + t.n, 0), nShut = shut.reduce((a, t) => a + t.n, 0), span = (ts) => ts.length ? 'Tier' + (ts.length > 1 ? 's ' + ts[0].tier + '–' + ts[ts.length - 1].tier : ' ' + ts[0].tier) : '';
    const done = CG.bank.list({ locked: true }).filter((q) => solved.has(q.id)).length;
    const samples = shut.filter((t) => CG.bank.teaser(t.tier)).length;
    const daily = CG.bank.daily ? CG.bank.daily() : null;
    let h = `<div class="bwbox"><button id="bwClose" title="Close (Esc)">×</button>`
      + `<h2 id="bwHead" tabindex="-1">Puzzle bank <span>${num(all)} puzzles · ${done} solved</span></h2>`
      + '<div class="prow" style="margin-bottom:8px;gap:8px;flex-wrap:wrap">'
      + (daily ? `<button id="bwDaily">Daily trace #${daily.dayNum}${solved.has(daily.id) ? ' · ✓ Solved' : ''}</button>` : '')
      + (shut.length ? '<button id="bwUnlockLink">View unlock options · $15 once</button>' : '')
      + '</div>'
      + (samples ? `<details class="bwsamples"${samplesOpen ? ' open' : ''}><summary class="bwsummary">${samples} free hard puzzles</summary><div class="bwsamplegrid">` + shut.map((t) => {
        const id = CG.bank.teaser(t.tier);
        return id ? `<button data-teaser="${t.tier}"><small>Tier ${t.tier} · ${MODE[id[0]]}${solved.has(id) ? ' · Solved' : ''}</small>${esc(CG.bank.title(id) || id)}</button>` : '';
      }).join('') + '</div></details>' : '')
      + `<h3>${span(open)} · ${num(nOpen)} ${shut.length ? 'free ' : ''}puzzles</h3>`
      + `<div class="bwfilters"><div class="bwseg" role="group" aria-label="Tier">${open.map((t) => `<button data-tier="${t.tier}" aria-pressed="${t.tier === tier}">Tier ${t.tier}</button>`).join('')}</div>`
      + `<div class="bwseg" role="group" aria-label="Mode">${[['', 'All'], ['P', 'Predict'], ['F', 'Fix'], ['B', 'Build']].map(([m, w]) => `<button data-mode="${m}" aria-pressed="${m === mode}">${w}</button>`).join('')}</div></div>`
      + (note ? `<p class="bwnote">${esc(note)}</p>` : '')
      + `<p class="bwProgress" role="status">Tier ${tier} &nbsp; ${pool.filter(q=>solved.has(q.id)).length} / ${pool.length} solved</p><div class="bwlist" id="bwList">` + L.map((q) => { const s = solved.has(q.id), t = CG.bank.title(q.id) || q.id;
        return `<button class="bwitem${s ? ' done' : ''}" data-id="${q.id}" aria-label="${esc(t)}, ${MODE[q.m]}, tier ${q.tier}${s ? ', solved' : ''}"><i>${s ? '✓' : ''}</i><span>${esc(t)}</span><b class="pk ${q.m === 'P' ? 'read' : MODE[q.m].toLowerCase()}">${MODE[q.m]}</b></button>`; }).join('')
      + (L.length ? '' : '<p class="bwnote">No puzzles here.</p>') + `</div>`;
    if (shut.length) {
      const itch = P.isItch && P.isItch(), cohort = P.cohortHtml ? P.cohortHtml() : '';
      const benefits = `${samples ? 99 : 100} more puzzles without names, plus harder Fix and Build challenges. No subscription. 14-day refund if you open fewer than 3 paid tiers.`;
      h += `<h3>${span(shut)} · ${num(nShut - samples)} locked${samples ? ' · ' + samples + ' free samples' : ''}</h3><div class="bwtiers">`
        + shut.map((t) => `<div class="bwtier"><b>Tier ${t.tier}</b><span>${t.n} puzzles · ${t.modes.P} Predict, ${t.modes.F} Fix, ${t.modes.B} Build</span><em>${t.sample.map(esc).join(' · ')}</em></div>`).join('') + `</div>`;
      if (itch) {
        const dest = P.itchDestination('unlock=1'), host = P.siteLabel(dest);
        h += `<div class="bwunlock"><p>${benefits}</p><p>${num(nShut - samples)} more puzzles · $15 once. Redeem keys on <b>${esc(host)}</b> to keep them out of shared itch.io storage.</p>`
          + `<div class="prow"><a id="bwItch" class="btn primary" href="${esc(dest)}" target="_blank" rel="noopener">Unlock or redeem on ${esc(host)} ↗</a></div>${cohort}<div id="bwMsg" role="status"></div></div>`;
      } else {
        h += `<div class="bwunlock"><p>${benefits}</p>`
          + `<div class="prow"><button id="bwBuy" class="primary">Unlock ${span(shut)} (${num(nShut - samples)} puzzles) — $15 once</button><button id="bwKeyToggle" aria-expanded="${keyOpen}" aria-controls="bwKeyRow">Have a license key?</button></div>`
          + `<div id="bwKeyRow"${keyOpen ? '' : ' hidden'} class="prow"><label for="bwKey">License key</label><input type="text" id="bwKey" spellcheck="false" autocomplete="off" maxlength="128" placeholder="the key from your receipt" value="${esc(CG.bank.unlock().key || '')}"><button id="bwKeySave">Save key</button></div>`
          + `${cohort}<div id="bwMsg" role="status"></div></div>`;
      }
    }
    h += '</div>';
    box.innerHTML = h; note = '';
    box.setAttribute('aria-labelledby', 'bwHead');
    // A direct purchase or redemption request should not land under a long puzzle list.
    if (offerFirst && shut.length) {
      $('#bwHead').after(box.querySelector('.bwunlock'));
      $('#bwUnlockLink').hidden = true;
      box.scrollTop = 0;
    }
    $('#bwClose').onclick = hide;
    box.querySelectorAll('[data-tier]').forEach((b) => { b.onclick = () => { tier = +b.dataset.tier; draw().then(() => focusOn('[data-tier="' + tier + '"]')); }; });
    box.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => { mode = b.dataset.mode; draw().then(() => focusOn('[data-mode="' + mode + '"]')); }; });
    box.querySelectorAll('[data-id]').forEach((b) => { b.onclick = () => { const id = b.dataset.id; hide(); P.openBank(id).catch(P.bankError); }; });
    box.querySelectorAll('[data-teaser]').forEach((b) => { b.onclick = () => { hide(); CG.openTeaser(+b.dataset.teaser); }; });
    const offerShown = () => { if (CG.track) CG.track('unlock_offer'); };
    const buy = $('#bwBuy'); if (buy) buy.onclick = () => { offerShown(); P.buy(shut[0].tier, $('#bwMsg')); };
    const bwDaily = $('#bwDaily'); if (bwDaily) bwDaily.onclick = () => { hide(); if (CG.openDaily) CG.openDaily(); };
    const unlockLink = $('#bwUnlockLink'); if (unlockLink) unlockLink.onclick = () => { offerShown(); const target = buy || $('#bwItch'); target.focus(); target.scrollIntoView({ block: 'center' }); };
    const bi = $('#bwItch'); if (bi) bi.onclick = () => { offerShown(); if (CG.track) CG.track('itch_checkout_link', { id: 't' + shut[0].tier }); };
    const kt = $('#bwKeyToggle'); if (kt) kt.onclick = () => { keyOpen = !keyOpen; $('#bwKeyRow').hidden = !keyOpen; kt.setAttribute('aria-expanded', String(keyOpen)); if (keyOpen) $('#bwKey').focus(); };
    const ks = $('#bwKeySave'); if (ks) { ks.onclick = saveKey; $('#bwKey').onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') saveKey(); }; }
    if (P.wireCohort) P.wireCohort(box);
  }
  const focusOn = (s) => { const b = box.querySelector(s); if (b) b.focus(); };
  async function saveKey() {
    if ((P.isItch && P.isItch()) || checkingKey) return;
    const field = $('#bwKey'), button = $('#bwKeySave'), v = field.value.trim(), msg = $('#bwMsg');
    if (!CG.bank.keyOk(v)) { msg.innerHTML = '<span class="bad">That does not look like a license key: 8 to 128 letters, digits and dashes, as on your receipt.</span>'; return; }
    const previous = CG.bank.unlock().key;
    if (!CG.bank.setUnlock({ key: v })) { msg.innerHTML = '<span class="bad">This browser would not keep the key (storage is off). Try again in a normal window.</span>'; return; }
    if (CG.track) CG.track('unlock_key_saved');
    if (!CG.bank.canUnlock()) { msg.innerHTML = '<span class="ok">Key saved in this browser.</span> Tiers 3–10 open here as soon as unlocking goes live; you will not need to enter it again.'; return; }
    checkingKey = field.disabled = button.disabled = true;
    msg.textContent = 'Checking the key…';
    const currentVisit = visit;
    try {
      await CG.bank.upgrade();
    } catch (err) {
      if (CG.bank.unlock().key === v && previous !== v) CG.bank.setUnlock({ key: previous });
      if (currentVisit === visit && $('#bwMsg')) $('#bwMsg').innerHTML = '<span class="bad">That key could not be verified.</span> Check it against your receipt and try again.';
      return;
    } finally {
      checkingKey = field.disabled = button.disabled = false;
    }
    if (CG.track) CG.track('unlock_verified');
    if (currentVisit !== visit) return;
    if (redeemId && P.locked()?.id === redeemId) { hide(); P.openBank(redeemId).catch(P.bankError); return; }
    note = 'Unlocked: every tier is open.'; draw().then(() => focusOn('#bwHead'));
  }
  // Esc closes; Tab stays inside the panel (caught first, on the window, so it holds wherever the focus is while it is open).
  // Other keys reach what has the focus inside the panel (Enter in the key field), and never the editor behind it.
  window.addEventListener('keydown', (e) => {
    if (box.hidden) return;
    if (!box.contains(e.target) || e.key === 'Escape' || e.key === 'Tab') e.stopPropagation();
    if (e.key === 'Escape') { hide(); return; }
    if (e.key === 'Tab') {
      const f = [...box.querySelectorAll('button, input, summary, a[href], [tabindex="0"]')].filter((x) => !x.disabled && x.offsetParent !== null && x.getClientRects().length);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  }, true);
  box.addEventListener('keydown', (e) => e.stopPropagation());
  box.addEventListener('click', (e) => { if (e.target === box) hide(); });
  // The course directory is only needed when the player chooses Explore.
  css.textContent += `
.hbox h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 1.2px; margin: 24px 0 8px; }
.hbox h2 span { color: var(--play-muted); font-weight: 400; text-transform: none; letter-spacing: 0; margin-left: 8px; }
.hbox h3 { font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: var(--play-muted); font-weight: 600; margin: 12px 0 6px; }
.hgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 180px), 1fr)); gap: 7px; }
.htile { display: grid; grid-template-columns: 22px 1fr; grid-template-rows: auto auto; gap: 0 6px; text-align: left; padding: 8px 10px; border-radius: 8px;  }
.htile b { grid-row: 1 / 3; color: var(--play-muted); font-weight: 600; align-self: center; }
.htile span { font-size: 13px; }
.htile i { font-style: normal; font-size: 11px; color: var(--play-muted); letter-spacing: 1px; min-height: 14px; }
.htile i em, .htile.done i em { font-style: normal; color: var(--eff); }
.htile.done { border-color: #3e6f63; }
.htile.done i { color: var(--play-action); }
`;
  function catalog(el) {
    const L = CG.lessons.LESSONS, EX = CG.practice.EX, lp = CG.lessons.progress(), pp = CG.practice.progress();
    const lessonsDone = L.filter(l => lp.done[l.id]).length;
    const starCount = EX.reduce((a, x) => a + (pp[x.id] || 0), 0), starMax = EX.reduce((a, x) => a + (x.kind === 'read' ? 1 : 3), 0);
    let h = `        <h2>Lessons <span>${lessonsDone} of ${L.length} done</span></h2><div class="hgrid">`
      + L.map((l, i) => `<button class="htile${lp.done[l.id] ? ' done' : ''}" data-l="${i}"><b>${i + 1}</b><span>${esc(l.title)}</span><i>${lp.done[l.id] ? '✓' : ''}</i></button>`).join('') + `</div>`
      + `<h2>Puzzles <span>${starCount} of ${starMax} stars</span></h2>`;
    let stage = '';
    EX.forEach((x, i) => {
      if (x.stage !== stage) { if (stage) h += '</div>'; stage = x.stage; h += `<h3>${esc(stage)}</h3><div class="hgrid">`; }
      const s = pp[x.id] || 0, max = x.kind === 'read' ? 1 : 3;
      h += `<button class="htile${s ? ' done' : ''}" data-p="${i}"><b>${i + 1}</b><span>${esc(x.title)}</span><i><em>${'★'.repeat(s)}</em>${'★'.repeat(max - s)}</i></button>`;
    });
    const site = window.CG_SITE || {};
    el.innerHTML = '<div class="hbtns">' + (site.sampler ? '<button id="hHard">Try a hard puzzle</button>' : '') + '<button id="hFree">Open editor</button></div>'
      + h + '</div>' + (site.feedback ? '<p class="hfoot"><a href="' + esc(site.feedback) + '" target="_blank" rel="noopener">Report a problem</a></p>' : '');
    if (site.sampler) el.querySelector('#hHard').onclick = () => CG.openTeaser(3);
    el.querySelector('#hFree').onclick = () => { CG.home.hide(); const s = $('#examples'); const nums = [...s.options].map((x) => x.value).filter((v) => /^\d+$/.test(v)); s.value = s.querySelector('option[value="last"]') ? 'last' : nums[nums.length - 1]; s.dispatchEvent(new Event('change')); };   // your last build if there is one, otherwise a blank shape

    el.querySelectorAll('[data-l]').forEach((b) => { b.onclick = () => CG.lessons.open(+b.dataset.l); });
    el.querySelectorAll('[data-p]').forEach((b) => { b.onclick = () => CG.practice.open(+b.dataset.p); });
  }
  CG.browse = { catalog, show, hide, state: () => ({ open: !box.hidden, tier, mode, keyOpen }) };
})();
