// Code Glyphs · share links: the shape on screen, written after "#s=" in the address, and opened again from it.
// The link holds the JavaScript of the shape, which shape is open, and the Run values. Opening one never runs anything,
// and it never holds a puzzle's answers or its unseen cases.
(function () {
  'use strict';
  const CG = window.CG;
  const MAX_HASH = 16384, MAX_SRC = 12000, MAX_FNS = 24, MAX_ARGS = 16, MAX_VALUE = 400;
  const NAME = /^[A-Za-z_$][\w$]*$/, TOKEN = /^[A-Za-z0-9_-]+$/;
  const plain = (o) => !!o && typeof o === 'object' && Object.getPrototypeOf(o) === Object.prototype;
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  // ---- text <-> base64url, through UTF-8 so any text survives
  function toToken(text) {
    const bytes = new TextEncoder().encode(text); let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function fromToken(token) {
    const bin = atob(token.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((token.length + 3) % 4));
    const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }

  // every name and every part the program reaches for (a.b, a["b"], { b: ... }), so a link that reaches for JavaScript's
  // machinery is refused before it opens. Ordinary text such as "prototype" is only a value, and is fine: a part built
  // from text while running (a[k]) is refused by the interpreter itself.
  function sealedIn(prog) {
    let hit = '';
    const see = (s) => { if (!hit && typeof s === 'string' && CG.SEALED.has(s)) hit = s; };
    prog.functions.forEach((f) => { see(f.name); f.params.forEach(see); CG.walk(f, (n) => { see(n.name); see(n.prop); see(n.key); if (n.type === 'Index' && n.index && n.index.type === 'Str') see(n.index.value); }); });
    return hit;
  }

  // encode(program, open, inputs) -> the token that goes after "#s=". Run values go in for every shape that takes values
  // and has some set, blank ones included: a blank Run value means "nothing" (undefined), which is not the same as the 0
  // a shape gets when no value was ever set.
  function keptInputs(program, inputs) {
    const keep = {};
    if (inputs && typeof inputs === 'object') for (const f of program.functions) {
      const a = own(inputs, f.name) ? inputs[f.name] : null;
      if (f.params.length && Array.isArray(a) && a.length) keep[f.name] = a.slice(0, f.params.length).map((x) => (x == null ? '' : String(x)));
    }
    return keep;
  }
  function encode(program, open, inputs) {
    const src = CG.gen(program), names = program.functions.map((f) => f.name), out = { v: 1, s: src };
    if (names.length > 1 && names.includes(open)) out.o = open;
    const keep = keptInputs(program, inputs);
    if (Object.keys(keep).length) out.i = keep;
    return toToken(JSON.stringify(out));
  }
  // make(program, open, inputs) -> { ok: true, token } or { ok: false, why }: a link is only handed out if the person who
  // gets it can open it, so everything decode() checks is checked here first, and said in the sharer's words.
  function make(program, open, inputs) {
    const no = (why) => ({ ok: false, why });
    const fns = program.functions;
    if (!fns.length) return no('There is no shape to share.');
    if (fns.length > MAX_FNS) return no('This program has ' + fns.length + ' shapes. A link can hold at most ' + MAX_FNS + ', so it cannot be shared.');
    const sealed = sealedIn(program); if (sealed) return no('This program uses "' + sealed + '", which shapes cannot use, so it cannot be shared.');
    if (CG.gen(program).length > MAX_SRC) return no('This program is too large to fit in a link.');
    const keep = keptInputs(program, inputs);
    for (const name of Object.keys(keep)) {
      const f = fns.find((g) => g.name === name);
      if (keep[name].length > MAX_ARGS) return no('The shape "' + name + '" takes more than ' + MAX_ARGS + ' values, too many for a link.');
      for (let i = 0; i < keep[name].length; i++) {
        const x = keep[name][i], what = 'the Run value for "' + f.params[i] + '"' + (fns.length > 1 ? ' in "' + name + '"' : '');
        if (x.length > MAX_VALUE) return no('Shorten ' + what + ' before sharing: a link holds at most ' + MAX_VALUE + ' characters for one value.');
        try { CG.value(x); } catch (e) { return no('Fix ' + what + ' before sharing: ' + e.message + '.'); }
      }
    }
    const token = encode(program, open, inputs);
    if (token.length + 2 > MAX_HASH) return no('This program is too large to fit in a link.');
    const back = decode('#s=' + token);   // the very check the person opening it will make
    if (!back || !back.ok) return no('This shape cannot be shared as a link: ' + (back ? back.why : 'it could not be read back') + '.');
    return { ok: true, token };
  }

  // decode(hash) -> null (not a share link), { ok: false, why } (a broken one), or { ok: true, src, open, inputs }
  function decode(hash) {
    hash = String(hash || '');
    if (hash[0] === '#') hash = hash.slice(1);
    if (hash.slice(0, 2) !== 's=') return null;
    const bad = (why) => ({ ok: false, why });
    const token = hash.slice(2);
    if (hash.length > MAX_HASH) return bad('it is too long');
    if (!token || !TOKEN.test(token) || token.length % 4 === 1) return bad('it is damaged (maybe cut off when it was copied)');
    let data;
    try { data = JSON.parse(fromToken(token)); } catch (e) { return bad('it is damaged (maybe cut off when it was copied)'); }
    if (!plain(data) || Object.keys(data).some((k) => !['v', 's', 'o', 'i'].includes(k))) return bad('it is not a Code Glyphs shape');
    if (data.v !== 1) return bad('it was made by a newer version of Code Glyphs');
    if (typeof data.s !== 'string' || !data.s.trim() || data.s.length > MAX_SRC) return bad('it does not hold a shape');
    let prog;
    try { prog = CG.parse(data.s); } catch (e) { return bad('its shape is not valid: ' + e.message); }
    const decl = CG.declError(prog); if (decl) return bad('its shape is not valid: ' + decl);
    if (!prog.functions.length || prog.functions.length > MAX_FNS) return bad('it does not hold a shape');
    const sealed = sealedIn(prog); if (sealed) return bad('its shape uses "' + sealed + '", which shapes cannot use');
    const byName = {}; prog.functions.forEach((f) => { byName[f.name] = f; });
    let open = prog.functions[0].name;
    if (own(data, 'o')) { if (typeof data.o !== 'string' || !own(byName, data.o)) return bad('it names a shape it does not have'); open = data.o; }
    const inputs = {};
    if (own(data, 'i')) {
      if (!plain(data.i) || Object.keys(data.i).length > MAX_FNS) return bad('its Run values are damaged');
      for (const k of Object.keys(data.i)) {
        const a = data.i[k];
        if (!NAME.test(k) || CG.SEALED.has(k) || !own(byName, k) || !Array.isArray(a) || a.length > MAX_ARGS) return bad('its Run values are damaged');
        for (const x of a) {
          if (typeof x !== 'string' || x.length > MAX_VALUE) return bad('its Run values are damaged');
          try { CG.value(x); } catch (e) { return bad('a Run value in it is not plain data: ' + e.message); }   // read as data, never run
        }
        inputs[k] = a.slice();
      }
    }
    return { ok: true, src: CG.gen(prog), open, inputs };
  }
  CG.share = { encode, decode, make, MAX_HASH, codec: { toToken, fromToken, sealedIn, plain } };
  if (typeof document === 'undefined' || !document.querySelector || !CG.api) return;

  // ---------------------------------------------------------------- the button and opening a link
  const $ = (s) => document.querySelector(s), api = CG.api, st = api.st;
  const base = () => location.href.replace(/[?#].*$/, '');   // no ?p= or ?l=: a link opens the shape and nothing else
  let opening = false;
  function clearHash() {
    if (!/^#s=/.test(location.hash)) return;
    try { history.replaceState(null, '', location.href.replace(/#.*$/, '')); } catch (e) { location.hash = ''; }
  }
  // leaving the shared shape (opening anything else) or changing it takes the link out of the address,
  // so a reload later does not bring the original back over the learner's own work
  api.onChange = () => { if (!opening) clearHash(); };

  function copy(text) {
    const fallback = () => {
      let done = false;
      try { const t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); done = document.execCommand('copy'); t.remove(); } catch (e) { done = false; }
      return done;
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') return navigator.clipboard.writeText(text).then(() => true, () => fallback());
    return Promise.resolve(fallback());
  }
  CG.share.copy = copy;
  function share() {
    if (!api.ready()) return;   // the JavaScript pane has a mistake: the shape is not what is written there
    const lock = (api.shareLock && api.shareLock()) || (api.runLock && api.runLock() && 'Answer the puzzle first. Then its shape can be shared.');
    if (lock) { api.say(lock); return; }
    const free = st.ctx === 'free', within = st.ctx ? st.ctx[0] : '';   // 'p' puzzle, 'l' lesson task
    // Run values travel only from free building: inside a puzzle they may be one of its unseen check cases.
    const made = make(st.program, st.program.functions[st.fi].name, free ? st.inputs : null);
    if (!made.ok) { api.say(made.why); return; }   // nothing is copied: a link that cannot be opened is no use to anyone
    const url = base() + '#s=' + made.token;
    CG.share.last = url;
    if (CG.track) CG.track('share_link', { id: free ? 'free' : within === 'p' ? 'puzzle' : within === 'l' ? 'lesson' : 'other' });
    const note = free ? '' : ' It shares your shape on its own, without the puzzle or lesson around it.';
    copy(url).then((ok) => {
      if (ok) { api.say('Link copied.' + note); return; }
      try { window.prompt('Copy this link:', url); } catch (e) { /* no dialogs here */ }
      api.say('Copy the link from the box.' + note);
    });
  }
  $('#share').onclick = share;

  // atStart: the page was opened with this address. ?l= and ?p= waited for the link (lessons.js, practice.js), so a link
  // that opens never moves the saved lesson place; one that cannot be opened lets the usual start go ahead.
  function openFromHash(atStart) {
    const got = decode(location.hash);
    if (!got) return;
    if (!got.ok) {
      clearHash();
      const msg = 'That share link could not be opened: ' + got.why + '.';
      if (atStart === true) { if (CG.practice && CG.practice.boot) CG.practice.boot(); if (CG.lessons && CG.lessons.boot) CG.lessons.boot(); }
      if (CG.home && !CG.home.asked()) CG.home.show(msg); else api.say(msg);
      return;
    }
    opening = true;
    try {
      if (api.flush) api.flush();   // typing still waiting is applied to what was open until now, before anything else happens
      if (CG.lessons && CG.lessons.close) CG.lessons.close();
      if (CG.practice && CG.practice.open) CG.practice.open(-1);
      if (CG.home) CG.home.hide();
      $('#examples').value = '';
      // shared: no saved free work (or unfinished typing) is applied to it, and it is saved as free building only once changed
      api.load(got.src, got.inputs, got.open, 'free', { shared: true });
    } finally { opening = false; }
    if (CG.track) CG.track('open_shared');
    api.say('Opened a shared shape. Press Run to see it go.');
  }
  window.addEventListener('hashchange', () => openFromHash(false));   // a link pasted into this same tab
  openFromHash(true);
})();
