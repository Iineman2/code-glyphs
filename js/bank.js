// Code Glyphs · rated puzzle bank: the public index and free chunks load on demand, by <script>; the paid ones by fetch().
// Nothing reaches the live bank until the whole index, or a whole chunk, has been checked: a file that is damaged, foreign
// or half right changes nothing, and a damaged index already on the page is set aside so a fresh one can load.
// The public site ships tiers 1-2 only. Its index marks chunks c03..c10 { n, lock: 1 } and lists their puzzles in "lk" as
// [id, rating, chunk, title] (no task, cases, starter or answer). A locked puzzle is never requested: get() resolves to
// { locked: true, id, tier, mode, title } unless an unlock (CG.bank.setUnlock: a paid base URL and a licence key, kept in
// localStorage cg_unlock_v1) is set. Then the full index (index.json) and the paid chunks (c03.json..c10.json) are fetched
// from that base as plain JSON: the key goes in an Authorization header (never in an address, so never in a server log, a
// script error or a message here), the answer is parsed with JSON.parse (nothing from the paid base is ever run), and it is
// checked exactly as above. The full index must also be the whole public catalogue (see fits), or nothing changes.
(function () {
  'use strict';
  const CG = (window.CG = window.CG || {}), RE = /^c\d{2}[a-z]?$/, ID = /^[PFB]-[a-z2-7]{6}$/, recs = {}, done = {}, wait = {}, bad = {}, E = Error;
  const doc = window.document, me = doc && doc.currentScript;
  const base = me && me.src ? me.src.replace(/[^/]*$/, '') : 'js/', pad = (t) => 'c' + String(t).padStart(2, '0');
  let ix = null, byId = null, ixP = null, upP = null;
  const titles = Object.create(null), paid = Object.create(null);   // titles of locked puzzles (kept after an unlock); chunks served by the paid base
  const teasers = new Map();
  const inject = (url) => new Promise((ok, no) => {
    const s = doc.createElement('script'), t = setTimeout(() => end(no, E('timeout ' + url)), 15e3), end = (f, x) => { clearTimeout(t); s.remove(); f(x); };
    s.onload = () => end(ok); s.onerror = () => end(no, E('failed ' + url)); s.src = url; doc.head.appendChild(s);
  });
  const isId = (id) => typeof id === 'string' && ID.test(id);   // a primitive string only: no array or object is coerced
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o) && Object.getPrototypeOf(o) === Object.prototype;
  const int = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
  const strs = (a) => Array.isArray(a) && Array.from(a).every((x) => typeof x === 'string');   // a hole is not skipped
  const tierOf = (r) => Math.min(10, 1 + Math.floor((r - 600) / 160));
  function meta(id) {
    const e = isId(id) && byId && own(byId, id) ? byId[id] : null; if (!e) return null;
    const q = { id, r: e[1], tier: tierOf(e[1]), chunk: pad(e[2]), cc: e.lk ? 0 : e[3], m: id[0] };
    if (e.lk) { q.locked = true; q.t = e[3]; }
    return q;
  }
  // the whole index, checked before it is used: version, build, the ten chunks c01..c10 in order, one well-formed entry per
  // puzzle whose chunk is its own tier's (a rating of tier t lives in chunk t, never another), counts that add up
  function check(x) {
    if (!plain(x) || x.v !== 2 || typeof x.b !== 'string' || !/^[0-9a-f]{6,64}$/.test(x.b) || !plain(x.chunks) || !Array.isArray(x.e) || !(x.lk === undefined || Array.isArray(x.lk))) throw E('bad index');
    const names = Object.keys(x.chunks), per = {}, seen = Object.create(null), shut = (t) => x.chunks[pad(t)].lock === 1;
    if (names.length !== 10 || names.some((c, i) => c !== pad(i + 1) || !plain(x.chunks[c]) || !int(x.chunks[c].n, 0, 1e5) || !(x.chunks[c].lock === undefined || x.chunks[c].lock === 1))) throw E('bad index');
    // an entry of a locked chunk is in lk (its 4th field a title), every other one in e (its 4th field the concepts)
    for (const [L, lk] of [[x.e, false], [x.lk || [], true]]) for (const e of L) {
      if (!Array.isArray(e) || e.length !== 4 || !isId(e[0]) || seen[e[0]] || !int(e[1], 600, 2200) || e[2] !== tierOf(e[1]) || shut(e[2]) !== lk || (lk ? typeof e[3] !== 'string' || e[3].length > 200 : !int(e[3], 0, 127))) throw E('bad index');
      seen[e[0]] = 1; per[e[2]] = (per[e[2]] || 0) + 1;
    }
    if (names.some((c, i) => (per[i + 1] || 0) !== x.chunks[c].n)) throw E('bad index');
    if (x.daily !== undefined && !(Array.isArray(x.daily) && x.daily.every((d) => isId(d) && seen[d]))) throw E('bad index');
    if (x.teasers !== undefined && !(Array.isArray(x.teasers) && x.teasers.length === 8
      && x.teasers.every((s, i) => Array.isArray(s) && s.length === 2 && isId(s[0])
        && int(s[1], 0, 127) && (x.lk || []).some((e) => e[0] === s[0] && e[2] === i + 3)))) throw E('bad teasers');
    return x;
  }
  function adopt(raw) {
    const x = check(raw === undefined ? CG.bankIndex : raw), m = Object.create(null);
    for (const e of x.e) m[e[0]] = e;
    for (const e of x.lk || []) { const k = e.slice(); k.lk = 1; m[e[0]] = k; titles[e[0]] = e[3]; }
    for (const [i, [id, cc]] of (x.teasers || []).entries()) teasers.set(id, { tier: i + 3, cc });
    ix = x; byId = m; return x;   // published only now, all at once
  }
  // ---- the unlock: { key, base } kept in localStorage cg_unlock_v1 (the base may instead come from CG_SITE.paidBase)
  // On itch.io (shared html-classic.itch.zone origin), license storage and paid fetches are completely disabled so keys never touch shared storage.
  const UKEY = 'cg_unlock_v1', keyOk = (k) => typeof k === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{7,127}$/.test(k);
  const itchHost = () => (typeof CG.ITCH_HOST === 'boolean' ? CG.ITCH_HOST : /(?:^|\.)itch\.zone$/i.test((typeof location !== 'undefined' && location.hostname) || ''));
  // a base is https (or http on this machine only, for testing); no login, query or hash; ends in /
  // (the same rules, kept in step, are in js/player.js, so a key can be saved before this file is fetched)
  function baseOk(u) {
    if (typeof u !== 'string' || !u) return null;
    try {
      const x = new URL(u, location.href), p = x.protocol, h = x.hostname;
      if (x.username || x.password || x.search || x.hash) return null;
      if (!(p === 'https:' || (p === 'http:' && (h === 'localhost' || h === '127.0.0.1')))) return null;
      return x.href.replace(/\/?$/, '/');
    } catch (e) { return null; }
  }
  function saved() { if (itchHost()) return {}; try { const o = JSON.parse(localStorage.getItem(UKEY) || 'null'); return plain(o) ? o : {}; } catch (e) { return {}; } }
  function unlock() { if (itchHost()) return { key: null, base: null }; const o = saved(); return { key: keyOk(o.key) ? o.key : null, base: baseOk(o.base) || baseOk((window.CG_SITE || {}).paidBase) || null }; }
  // setUnlock({ baseUrl, key }): either may be left out (kept as it was) or null (forgotten); a malformed one changes nothing
  function setUnlock(o) {
    if (itchHost()) return false;
    o = o && typeof o === 'object' && !Array.isArray(o) ? o : {}; const s = saved(), n = {};
    if (o.key != null && !keyOk(o.key)) return false;
    if (o.baseUrl != null && !baseOk(o.baseUrl)) return false;
    const k = 'key' in o ? o.key : s.key, b = 'baseUrl' in o ? (o.baseUrl == null ? null : baseOk(o.baseUrl)) : s.base;
    if (keyOk(k)) n.key = k; if (baseOk(b)) n.base = baseOk(b);
    try { if (n.key || n.base) localStorage.setItem(UKEY, JSON.stringify(n)); else localStorage.removeItem(UKEY); } catch (e) { return false; }
    return true;
  }
  const canUnlock = () => { const u = unlock(); return !!(u.key && u.base); };
  // one paid file, as JSON: the key in a header, no cookies, never cached; the answer parsed, never run. An error names
  // the file and the status only (never the key, nor the address).
  function paidJson(u, name) {
    if (itchHost()) return Promise.reject(E('locked'));
    if (typeof fetch !== 'function') return Promise.reject(E('this browser cannot fetch the paid puzzles'));
    const ac = typeof AbortController === 'function' ? new AbortController() : null, t = ac && setTimeout(() => ac.abort(), 15e3);
    return fetch(u.base + name, { headers: { Authorization: 'Bearer ' + u.key }, cache: 'no-store', credentials: 'omit', redirect: 'error', signal: ac ? ac.signal : undefined })
      .then((r) => (r.ok ? r.text() : Promise.reject(E('the paid puzzles answered ' + (r.status | 0) + ' for ' + name))), (e) => Promise.reject(E('the paid puzzles could not be reached for ' + name)))
      .then((s) => { try { return JSON.parse(s); } catch (e) { throw E('the paid puzzles sent something unreadable for ' + name); } })
      .finally(() => { if (t) clearTimeout(t); });
  }
  // the full index must be the whole public catalogue and nothing less: the same build, nothing locked, every tier with the
  // count the public index gives it (a tier that was locked: not empty), and every puzzle the public index lists, free or
  // locked, with the same tier, mode (its id's letter) and rating (a free one exactly as it was), and no other
  function fits(x, pub) {
    if (x.b !== pub.b || (x.lk || []).length || x.e.length !== pub.e.length + (pub.lk || []).length) return false;
    for (let t = 1; t <= 10; t++) { const c = pad(t), n = pub.chunks[c].n; if (x.chunks[c].n !== n || x.chunks[c].lock || (pub.chunks[c].lock && n < 1)) return false; }
    const m = Object.create(null); for (const e of x.e) m[e[0]] = e;
    for (const e of pub.e) { const y = m[e[0]]; if (!y || y[1] !== e[1] || y[2] !== e[2] || y[3] !== e[3]) return false; }
    for (const e of pub.lk || []) { const y = m[e[0]]; if (!y || y[1] !== e[1] || y[2] !== e[2]) return false; }
    return true;
  }
  // the full index from the paid base: adopted all at once if it checks and fits, or the public index stays exactly as it was
  function upgrade() {
    if (itchHost()) return Promise.reject(E('locked'));
    if (!ix) return ready().then(upgrade);
    if (!(ix.lk || []).length) return Promise.resolve(ix);
    const u = unlock(); if (!u.key || !u.base) return Promise.reject(E('locked'));
    const pub = ix;
    return upP || (upP = paidJson(u, 'index.json').then((raw) => {
      let x = null; try { x = check(raw); } catch (e) { x = null; }
      if (!x || ix !== pub || !fits(x, pub)) throw E('the unlock was not accepted');
      for (const c of Object.keys(pub.chunks)) if (pub.chunks[c].lock) paid[c] = 1;
      adopt(x); CG.bankIndex = x; return ix;
    }).finally(() => { upP = null; }));
  }
  // one record, against its index entry and its chunk
  function good(r, cid, tier, sample) {
    const q = plain(r) && meta(r.id);
    if (!q || q.chunk !== cid || r.m !== q.m || r.tier !== tier || r.r !== q.r || r.cc !== (sample ? teasers.get(r.id)?.cc : q.cc)) return false;
    if (typeof r.t !== 'string' || typeof r.p !== 'string' || typeof r.hint !== 'string' || typeof r.fn !== 'string' || !/^[A-Za-z_$][\w$]*$/.test(r.fn) || !strs(r.params)) return false;
    if (r.src !== undefined && typeof r.src !== 'string') return false;
    if (r.names !== undefined && typeof r.names !== 'boolean') return false;
    if (r.m === 'P') {
      if (typeof r.src !== 'string' || !['result', 'turns', 'branch'].includes(r.ask) || !strs(r.args) || r.args.length !== r.params.length) return false;
      if (r.ask === 'branch' && !(Array.isArray(r.at) && r.at.length >= 1 && r.at.length <= 3 && r.at.every((s) => plain(s) && int(s.g, 0, 99) && int(s.n, 1, 1e4)))) return false;
      return r.o === undefined || strs(r.o);
    }
    if (!Array.isArray(r.cases) || !Array.isArray(r.hidden) || !Array.from(r.cases.concat(r.hidden)).every((c) => strs(c) && c.length === r.params.length)) return false;
    if (!strs(r.w) || r.w.length !== r.cases.length + r.hidden.length) return false;
    if (r.par !== undefined && !(plain(r.par) && int(r.par.p, 0, 1e4) && int(r.par.s, 0, 1e7))) return false;
    return r.m === 'B' || typeof r.src === 'string';
  }
  CG.bankPut = function (id, build, list) {
    try { if (!ix) adopt(); } catch (e) { return; }
    const sample = id === 'teasers';
    if (typeof id !== 'string' || (!sample && (!own(ix.chunks, id) || ix.chunks[id].lock)) || !Array.isArray(list)) return;
    const tier = +id.slice(1), exp = sample ? [...teasers.keys()] : ix.e.filter((e) => e[2] === tier).map((e) => e[0]);
    if (build !== ix.b) { bad[id] = 1; return; }
    // stage the whole chunk: exactly the ids the index gives this chunk, each once, in a list with no holes (a sparse
    // slot is not skipped: it fails), every record well formed. Until all of that holds, nothing is published.
    const seen = Object.create(null);
    if (list.length !== exp.length || (sample && !teasers.size)) return;
    for (let i = 0; i < list.length; i++) {
      const x = list[i], t = sample ? teasers.get(x?.id)?.tier : tier;
      if (!own(list, i) || !t || !good(x, sample ? pad(t) : id, t, sample) || seen[x.id]) return;
      seen[x.id] = 1;
    }
    if (!exp.every((id) => seen[id])) return;
    let want, par;
    try { want = list.map((x) => (x.w ? x.w.map(CG.value) : null)); par = list.map((x) => x.par || null); } catch (e) { return; }
    // then publish it, all at once
    CG.WANT = CG.WANT || {}; CG.PAR = CG.PAR || {};
    list.forEach((x, i) => { recs[x.id] = x; if (want[i]) CG.WANT[x.id] = want[i]; if (par[i]) CG.PAR[x.id] = par[i]; });
    done[id] = true;
  };
  function ready() {
    if (ix) return Promise.resolve(ix);
    if (CG.bankIndex) { try { return Promise.resolve(adopt()); } catch (e) { CG.bankIndex = undefined; } }   // damaged: set aside, load afresh
    return (ixP = ixP || inject(base + 'bank/index.js?v=' + (CG.APP_BUILD || 1)).then(adopt).catch((e) => { ixP = null; CG.bankIndex = undefined; throw e; }));
  }
  const load = (id) => (typeof id === 'string' && RE.test(id) ? ready().then(() => {
    if (!own(ix.chunks, id)) throw E('no chunk ' + id);
    if (done[id]) return;
    if (ix.chunks[id].lock) { if (!canUnlock()) throw E('locked ' + id); return upgrade().then(() => load(id)); }
    if (paid[id]) {   // a paid chunk: { id, b, recs } as JSON, put exactly as a chunk file would put itself
      const u = unlock(); if (!u.key || !u.base) throw E('locked ' + id);
      return wait[id] || (wait[id] = paidJson(u, id + '.json').then((o) => {
        if (!done[id] && plain(o) && o.id === id && Array.isArray(o.recs)) CG.bankPut(id, o.b, o.recs);
        if (!done[id]) throw E('bad chunk ' + id);
      }).finally(() => { delete wait[id]; }));
    }
    const at = base + 'bank/' + id + '.js?v=' + ix.b;
    const go = (q) => inject(at + q).then(() => {
      if (done[id]) return;
      if (bad[id] && !q) { delete bad[id]; return go('&r=' + Date.now()); }
      throw E('bad chunk ' + id);
    });
    return wait[id] || (wait[id] = go('').finally(() => { delete wait[id]; }));
  }) : Promise.reject(E('no chunk')));
  const KIND = { P: 'read', F: 'fix', B: 'build' };
  // EX-shaped; null if its shape does not read back cleanly
  function toPuzzle(x) {
    if (!plain(x) || !own(KIND, x.m)) return null;
    const src = x.src || 'function ' + x.fn + '(' + x.params.join(', ') + ') {\n}\n';
    try { if (CG.share.codec.sealedIn(CG.parse(src))) return null; } catch (e) { return null; }
    const p = { id: x.id, kind: KIND[x.m], m: x.m, title: x.t, task: x.p, q: x.p, hint: x.hint, fn: x.fn, params: x.params, src, names: x.names !== false };
    for (const k of ['need', 'tier', 'r', 'cc', 'arch', 'cases', 'hidden', 'args', 'ask', 'at', 'o', 'hl', 'edits', 'mv']) if (x[k] !== undefined) p[k] = x[k];
    if (x.mv && CG.practice) p.must = CG.practice.movesOnly;
    return p;
  }
  // ---- reading puzzles, answered from the published shape itself (no answer is shipped)
  // the gates a pause can stop at: every gate and every ring question, in the shape's own order
  function gatesOf(f) { const g = []; CG.walk(f.body, (x) => { if (x.type === 'If' || x.type === 'While' || (x.type === 'For' && x.test)) g.push(x); }); return g; }
  // where each pause of pz falls in run t of prog: the run is read once, forwards, so each pause comes after the one
  // before it (a pause listed out of time order is never reached, and the answer is null). [{ i: event index, taken }]
  function stops(pz, prog, t) {
    const f = prog.functions.find((x) => x.name === pz.fn); if (!f || !Array.isArray(pz.at)) return null;
    const gs = gatesOf(f), seen = [], out = []; let k = 0;
    for (let i = 0; i < t.events.length && k < pz.at.length; i++) {
      const e = t.events[i]; if (e.t !== 'val') continue;
      const gi = gs.findIndex((g) => g.test.id === e.id); if (gi < 0) continue;
      seen[gi] = (seen[gi] || 0) + 1;
      if (gi !== pz.at[k].g || seen[gi] !== pz.at[k].n) continue;
      let taken = null; for (let j = i + 1; j < t.events.length; j++) if (t.events[j].t === 'branch' && t.events[j].id === gs[gi].id) { taken = t.events[j].taken; break; }
      if (taken === null) return null;
      out.push({ i, taken }); k++;
    }
    return k === pz.at.length ? out : null;
  }
  function answer(pz) {
    let prog, t; try { prog = CG.parse(pz.src); t = CG.run(prog, pz.fn, pz.args.map(CG.value)); } catch (e) { return null; }
    if (t.error) return null;
    if (pz.ask === 'turns') return t.events.filter((e) => e.t === 'iter').length;
    if (pz.ask === 'result') return t.result;
    const s = stops(pz, prog, t); return s && s.map((x) => x.taken);
  }
  // the playable puzzles; { locked: true } adds the locked ones (marked locked, with their titles), all in rating order
  const list = (f) => { const { m, tier, minR = 0, maxR = 1e4, cc = 0, locked } = f || {}; return (ix ? (locked && ix.lk ? ix.e.concat(ix.lk).sort((a, b) => a[1] - b[1]) : ix.e) : []).map((e) => meta(e[0])).filter((q) => (!m || q.m === m) && (!tier || q.tier === tier) && q.r >= minR && q.r <= maxR && (q.cc & cc) === cc); };
  // a record; for a locked puzzle with no unlock set, the locked marker instead (and nothing is requested)
  const marker = (q) => Object.freeze({ locked: true, id: q.id, tier: q.tier, mode: q.m, title: q.t });
  function loadTeasers() {
    if (done.teasers) return Promise.resolve();
    return wait.teasers || (wait.teasers = inject(base + 'bank/teasers.js?v=' + (CG.APP_BUILD || ix.b)).then(() => {
      if (!done.teasers) throw E('bad sampler');
    }).finally(() => { delete wait.teasers; }));
  }
  const get = (id) => (isId(id) ? ready().then(async () => {
    const q = meta(id);
    if (!q) throw E('no puzzle ' + id);
    if (teasers.has(id)) {
      // A saved key can open the rest of the bank. A rejected key still leaves the free sampler playable.
      await Promise.all([loadTeasers(), q.locked && canUnlock() ? upgrade().catch(() => {}) : null]);
      return recs[id];
    }
    if (q.locked && !canUnlock()) return marker(q);
    await load(q.chunk);
    return recs[id];
  }) : Promise.reject(E('no puzzle')));
  // per tier: its count, its puzzles of each mode, whether it is locked, and up to three titles of a locked tier
  const tiers = () => { const out = []; for (let t = 1; ix && t <= 10; t++) { const all = list({ tier: t, locked: true }), modes = { P: 0, F: 0, B: 0 }; all.forEach((q) => { modes[q.m]++; }); out.push({ tier: t, n: ix.chunks[pad(t)].n, locked: !!ix.chunks[pad(t)].lock, modes, sample: all.filter((q) => q.locked).filter((q, i, a) => i % Math.max(1, Math.floor(a.length / 3)) === 0).slice(0, 3).map((q) => q.t) }); } return out; };
  // the tiers either side of t, when the browser is idle (or after half a second where it has no idle callback)
  const later = (fn) => (window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout: 500 }) : setTimeout(fn, 500));
  // A paid chunk counts toward the refund limit. Only warm public tiers.
  const prefetch = (t) => { for (const n of [t - 1, t + 1]) if (Number.isInteger(n) && n > 0 && n <= 2) later(() => load(pad(n)).catch(() => {})); };
  function daily(dateStr) {
    if (!ix || !Array.isArray(ix.daily) || !ix.daily.length) return null;
    const today = typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : new Date().toISOString().slice(0, 10);
    const ep = Date.parse(ix.epoch || '2026-12-01'), cur = Date.parse(today);
    const idx = Number.isFinite(ep) && Number.isFinite(cur) && cur >= ep ? Math.floor((cur - ep) / 864e5) : 0;
    return { id: ix.daily[idx % ix.daily.length], dayNum: idx + 1, date: today, total: ix.daily.length };
  }
  function nextTeaser(solvedSet) {
    const s = solvedSet && typeof solvedSet.has === 'function' ? solvedSet : new Set();
    for (let t = 3; t <= 10; t++) { const id = [...teasers.keys()][t - 3]; if (id && !s.has(id)) return { tier: t, id }; }
    return null;
  }
  CG.bank = { ready, loadIndex: ready, load, loadChunk: (t) => load(typeof t === 'number' ? pad(t) : t), get, peek: (id) => (isId(id) && own(recs, id) ? recs[id] : null), meta, entries: () => list(), list, toPuzzle, prefetch, stops, answer, daily,
    tiers, teaser: (tier) => [...teasers.keys()][tier - 3], nextTeaser, isTeaser: (id) => teasers.has(id), title: (id) => (isId(id) ? (own(recs, id) ? recs[id].t : titles[id] || null) : null), locked: () => !!(ix && (ix.lk || []).length), setUnlock, unlock, canUnlock, upgrade, keyOk,
    _reg: (id, items) => CG.bankPut(id, ix && ix.b, items) };
})();
