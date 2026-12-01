// Code Glyphs · exercise links: a puzzle someone else made, written after "#e=" in the address (Exercise v1).
// The link holds the words, the cases and what each case should give, as plain values. It never holds the maker's own
// shape (the answer), and opening one never runs anything: programs run only on Run, Step or Check.
(function () {
  'use strict';
  const CG = window.CG;
  const { toToken, fromToken, sealedIn, plain } = CG.share.codec;
  const LIMITS = { MAX_HASH: 16384, MAX_SRC: 12000, MAX_FNS: 24, MAX_T: 80, MAX_P: 600, MAX_BY: 40, MAX_NAME: 40, MAX_PARAMS: 6, MAX_VIS: 8, MAX_HID: 16, MAX_VALUE: 400, MAX_DEPTH: 8 };
  const L = LIMITS, NAME = /^[A-Za-z_$][\w$]*$/, TOKEN = /^[A-Za-z0-9_-]+$/;
  const ORDER = ['v', 'k', 't', 'p', 'by', 'fn', 'a', 's', 'need', 'c', 'h', 'w', 'par', 'nn'];
  // "predict" is part of the v1 schema, but this version has no player for it yet, so such a link is refused with a reason
  const KEYS = { build: ORDER, fix: ORDER };
  const WHY = {
    long: 'it is too long', damaged: 'it is damaged (maybe cut off when it was copied)', notOurs: 'it is not a Code Glyphs exercise',
    newer: 'it was made by a newer version of Code Glyphs', kind: 'this kind of exercise cannot be opened by this version of Code Glyphs',
    words: 'its title or words are damaged', names: 'it names its shape or its inlets with names shapes cannot use',
    cases: 'its cases are damaged', want: 'its expected results are damaged', par: 'its par is damaged', need: 'it asks for a shape it does not give',
  };
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  // control characters (a new line is fine in the words of the task only), direction overrides and a byte-order mark
  const CTRL = /[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069\uFEFF]/, CTRL_NL = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069\uFEFF]/;
  const textOk = (s, max, nl) => typeof s === 'string' && s.length >= 1 && s.length <= max && /\S/.test(s) && !(nl ? CTRL_NL : CTRL).test(s);
  const nameOk = (s) => typeof s === 'string' && s.length <= L.MAX_NAME && NAME.test(s) && !CG.RESERVED.has(s) && !CG.SEALED.has(s);
  const blank = (fn, a) => 'function ' + fn + '(' + a.join(', ') + ') {\n}\n';

  // lit(value) -> value text that CG.value reads back as the same value. Refuses what is not plain data.
  function lit(v) {
    const out = (function w(x, d) {
      if (x && typeof x === 'object' && d >= L.MAX_DEPTH) throw new Error('it is nested too deeply');   // d lists/parts already hold it
      if (x === undefined) return 'undefined';
      if (x === null) return 'null';
      if (typeof x === 'boolean') return String(x);
      if (typeof x === 'number') return Object.is(x, -0) ? '0' : String(x);   // NaN, Infinity and -Infinity are spelled out
      if (typeof x === 'string') return JSON.stringify(x).replace(/[\u2028\u2029]/g, (c) => '\\u' + c.charCodeAt(0).toString(16));
      if (Array.isArray(x)) { const p = []; for (let i = 0; i < x.length; i++) p.push(w(x[i], d + 1)); return '[' + p.join(', ') + ']'; }
      if (plain(x)) return '{' + Object.keys(x).map((k) => { if (CG.SEALED.has(k)) throw new Error('it has the part "' + k + '"'); return ' ' + JSON.stringify(k) + ': ' + w(x[k], d + 1); }).join(',') + (Object.keys(x).length ? ' ' : '') + '}';
      throw new Error('a ' + (typeof x === 'function' ? 'shape' : typeof x) + ' is not plain data');
    })(v, 0);
    if (out.length > L.MAX_VALUE) throw new Error('it is longer than ' + L.MAX_VALUE + ' characters');
    return out;
  }
  // fp(token) -> 8 hex characters (FNV-1a, 32 bit): which exercise this is, for saved work and counting, without its content
  function fp(token) { let h = 0x811c9dc5; for (let i = 0; i < token.length; i++) { h ^= token.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ('0000000' + h.toString(16)).slice(-8); }
  // the allowed keys only, in one fixed order: whatever else an object holds (the maker's own shape) never reaches a link
  function pick(ex) { const o = {}; const keys = KEYS[ex && ex.k] || ORDER; for (const k of ORDER) if (keys.includes(k) && ex[k] !== undefined) o[k] = ex[k]; return o; }
  const encode = (ex) => toToken(JSON.stringify(pick(ex)));

  // how many lists and parts are inside each other: [1] is 1, [[1]] is 2. Values (decode) and results (lit) share one limit, MAX_DEPTH.
  const depth = (v) => (v && typeof v === 'object' ? 1 + Object.keys(v).reduce((m, k) => Math.max(m, depth(v[k])), 0) : 0);
  function cellsOk(rows, n, min, max) {
    if (!Array.isArray(rows) || rows.length < min || rows.length > max) return false;
    for (const r of rows) {
      if (!Array.isArray(r) || r.length !== n) return false;
      for (const x of r) { if (typeof x !== 'string' || x.length > L.MAX_VALUE) return false; try { if (depth(CG.value(x)) > L.MAX_DEPTH) return false; } catch (e) { return false; } }   // read as data, never run
    }
    return true;
  }
  // decode(hash) -> null (not an exercise link), { ok: false, why }, or { ok: true, ex, fp, src }. Never runs anything.
  function decode(hash) {
    hash = String(hash || '');
    if (hash[0] === '#') hash = hash.slice(1);
    if (hash.slice(0, 2) !== 'e=') return null;
    const bad = (k, more) => ({ ok: false, why: WHY[k] + (more ? ': ' + more : '') }), token = hash.slice(2);
    if (hash.length > L.MAX_HASH) return bad('long');
    if (!token || !TOKEN.test(token) || token.length % 4 === 1) return bad('damaged');
    let x;
    try { x = JSON.parse(fromToken(token)); } catch (e) { return bad('damaged'); }
    if (!plain(x)) return bad('notOurs');
    if (typeof x.v === 'number' && x.v > 1 && own(x, 'v')) return bad('newer');
    if (x.v !== 1 || !own(x, 'v')) return bad('notOurs');
    if (!own(x, 'k') || typeof x.k !== 'string') return bad('notOurs');   // ["build"] would pass own(KEYS, …) as the text "build"
    if (x.k === 'predict') return bad('kind');
    if (!own(KEYS, x.k)) return bad('notOurs');
    if (Object.keys(x).some((k) => !KEYS[x.k].includes(k))) return bad('notOurs');   // an own "__proto__" from JSON is unknown too
    if (!textOk(x.t, L.MAX_T) || !textOk(x.p, L.MAX_P, true) || (own(x, 'by') && !textOk(x.by, L.MAX_BY))) return bad('words');
    if (!nameOk(x.fn) || !Array.isArray(x.a) || x.a.length > L.MAX_PARAMS || !x.a.every(nameOk) || new Set(x.a).size !== x.a.length) return bad('names');
    // the starting shape: required for fix, optional for build (a blank shape is given when it is missing or lacks fn)
    let src = blank(x.fn, x.a);
    if (own(x, 's') || x.k === 'fix') {
      if (typeof x.s !== 'string' || !/\S/.test(x.s) || x.s.length > L.MAX_SRC) return bad('notOurs', 'it has no starting shape');
      let prog;
      try { prog = CG.parse(x.s); } catch (e) { return { ok: false, why: 'its starting shape is not valid: ' + e.message }; }
      const decl = CG.declError(prog); if (decl) return { ok: false, why: 'its starting shape is not valid: ' + decl };
      if (!prog.functions.length || prog.functions.length > L.MAX_FNS) return bad('notOurs', 'it has no starting shape');
      const sealed = sealedIn(prog); if (sealed) return { ok: false, why: 'its starting shape uses "' + sealed + '", which shapes cannot use' };
      const f = prog.functions.find((g) => g.name === x.fn);
      if (f && f.params.length !== x.a.length) return { ok: false, why: 'its starting shape does not take the inlets the task names' };
      if (!f && x.k === 'fix') return { ok: false, why: 'its starting shape is missing the shape to fix' };
      if (own(x, 'need') && (!nameOk(x.need) || x.need === x.fn || !prog.functions.some((g) => g.name === x.need))) return bad('need');
      src = CG.gen(prog) + (f ? '' : '\n' + blank(x.fn, x.a));
      try { const all = CG.parse(src); if (CG.declError(all) || all.functions.length > L.MAX_FNS + 1) return bad('notOurs'); } catch (e) { return bad('notOurs'); }
    } else if (own(x, 'need')) return bad('need');
    if (!cellsOk(x.c, x.a.length, 1, L.MAX_VIS) || (own(x, 'h') && !cellsOk(x.h, x.a.length, 0, L.MAX_HID))) return bad('cases');
    const n = x.c.length + (x.h ? x.h.length : 0);
    if (!Array.isArray(x.w) || x.w.length !== n || !cellsOk([x.w], n, 1, 1)) return bad('want');
    if (own(x, 'par')) {
      const p = x.par, int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
      if (!plain(p) || Object.keys(p).length !== 2 || !own(p, 'p') || !own(p, 's') || !int(p.p, 1, 999) || !int(p.s, 1, 1000000)) return bad('par');
    }
    if (own(x, 'nn') && x.nn !== true) return bad('notOurs');
    const ex = pick(JSON.parse(JSON.stringify(x)));   // a clean copy, in the fixed key order
    return { ok: true, ex, fp: fp(token), src };
  }
  // make(ex) -> { ok: true, token, fp, ex } or { ok: false, why }: only a link that its reader can open is handed out
  function make(ex) {
    if (!ex || typeof ex !== 'object') return { ok: false, why: 'There is nothing to make a link from.' };
    let token;
    try { token = encode(Object.assign({ v: 1 }, ex)); } catch (e) { return { ok: false, why: 'It cannot be written into a link: ' + e.message + '.' }; }
    if (token.length + 2 > L.MAX_HASH) return { ok: false, why: 'It is too large for a link (' + (token.length + 2) + ' of ' + L.MAX_HASH + ' characters). Use fewer or shorter cases, or a shorter starting shape.' };
    const back = decode('#e=' + token);   // the very check the person opening it will make
    if (!back || !back.ok) return { ok: false, why: 'This link could not be opened: ' + (back ? back.why : 'it could not be read back') + '.' };
    if (JSON.stringify(back.ex) !== JSON.stringify(pick(Object.assign({ v: 1 }, ex)))) return { ok: false, why: 'This link does not read back the same.' };
    return { ok: true, token, fp: back.fp, ex: back.ex };
  }
  // the puzzle the checker (CG.practice.checkProgram) judges, under the id "e:<fp>"; its expected results are want(ex)
  function toPuzzle(ex, id, src) {
    return { id: 'e:' + id, kind: ex.k, fn: ex.fn, params: ex.a.slice(), cases: ex.c.map((r) => r.slice()), hidden: (ex.h || []).map((r) => r.slice()),
      src: src || (ex.s ? ex.s : blank(ex.fn, ex.a)), need: ex.need, title: ex.t, task: ex.p, by: ex.by, nn: !!ex.nn };
  }
  const want = (ex) => ex.w.map((s) => CG.value(s));
  CG.exercise = { KEYS, LIMITS, WHY, encode, decode, make, lit, fp, toPuzzle, want, textOk, nameOk, blank, depth };
})();
