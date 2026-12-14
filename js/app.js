// Code Glyphs · the editor: place strokes, fill sockets, run, and keep the JavaScript in step.
(function () {
  'use strict';
  const CG = window.CG, N = CG.N;
  // Direct puzzle and lesson links open before Home loads.
  CG.events = [];
  CG.track = (name, data) => {
    const event = { name, at: Date.now(), ...data };
    CG.events.push(event);
    try { window.CG_TRACK?.(event); } catch (err) { /* optional host */ }
  };
  const $ = (s) => document.querySelector(s);
  const NS = 'http://www.w3.org/2000/svg';
  const NAME = /^[A-Za-z_$][\w$]*$/;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const EXAMPLES = [
    { title: 'Three ways out (queue start)', open: 'start', inputs: { start: ['{ pending: null, allowed: true, wakeAgain: false, nextId: 1 }'] },
      src: `function start(queue) {\n  if (queue.pending !== null) {\n    queue.wakeAgain = true;\n    return queue.pending;\n  }\n  if (!queue.allowed) {\n    return "nothing to do";\n  }\n  const task = "task " + queue.nextId;\n  queue.pending = task;\n  queue.nextId += 1;\n  return task;\n}\n` },
    { title: 'A ring with a fork inside (collatz)', open: 'collatz', inputs: { collatz: ['6'] },
      src: `function collatz(n) {\n  let steps = 0;\n  while (n !== 1) {\n    if (n % 2 === 0) {\n      n = n / 2;\n    } else {\n      n = 3 * n + 1;\n    }\n    steps += 1;\n  }\n  return steps;\n}\n` },
    { title: 'An exit from inside a ring (find)', open: 'find', inputs: { find: ['[4, 8, 15, 16, 23]', '15'] },
      src: `function find(list, target) {\n  let i = 0;\n  for (const item of list) {\n    if (item === target) {\n      return i;\n    }\n    i += 1;\n  }\n  return -1;\n}\n` },
    { title: 'A shape inside a shape (primes)', open: 'countPrimes', inputs: { countPrimes: ['20'], isPrime: ['7'] },
      src: `function isPrime(n) {\n  if (n < 2) {\n    return false;\n  }\n  let d = 2;\n  while (d * d <= n) {\n    if (n % d === 0) {\n      return false;\n    }\n    d += 1;\n  }\n  return true;\n}\n\nfunction countPrimes(limit) {\n  let count = 0;\n  for (let k = 2; k <= limit; k += 1) {\n    if (isPrime(k)) {\n      count += 1;\n    }\n  }\n  return count;\n}\n` },
    { title: 'Blank: build your own', open: 'main', inputs: {}, src: `function main() {\n}\n` },
  ];

  const st = { program: null, fi: 0, sel: null, cur: null, labels: true, undo: [], inputs: {}, scene: null, view: null, userZoom: false, fitW: 0, idx: new Map(),
    prevIds: new Set(), nodeById: {}, badges: {}, ticks: {}, trace: null, ti: 0, token: null, hold: null, passed: -1 };
  const isRead = () => document.documentElement.dataset.puzzle === 'read';
  const fn = () => st.program.functions[st.fi];
  window.CGapp = st; // for inspection and tests

  // ---------------------------------------------------------------- small helpers
  let sayTimer;
  function say(msg) { const s = $('#status'); s.textContent = msg; s.classList.add('on'); clearTimeout(sayTimer); sayTimer = setTimeout(() => s.classList.remove('on'), 3200); }
  const icon = (node, size, box) => `<svg width="${size}" height="${size}" viewBox="${box || '-20 -20 40 40'}">${CG.glyph(Object.assign({ r: 11 }, node))}</svg>`;
  function button(html, onclick, title, cls) { const b = document.createElement('button'); b.innerHTML = html; b.onclick = onclick; if (title) b.title = title; if (cls) b.className = cls; return b; }
  function tool(svg, caption, onclick, title) { return button(svg + (caption ? `<small>${esc(caption)}</small>` : ''), onclick, title, 'tool'); }
  const isStmt = (n) => CG.STATEMENTS.has(n.type);
  function stmtOf(id) { let i = st.idx.get(id); while (i && !isStmt(i.node)) i = i.parent ? st.idx.get(i.parent.id) : null; return i || null; }
  function usedNames(f) { const s = new Set(f.params); CG.walk(f, (n) => { if (n.name && (n.type === 'Let' || n.type === 'ForOf' || n.type === 'Ident')) s.add(n.name); }); st.program.functions.forEach((x) => s.add(x.name)); return s; }
  function wells(f) { const out = []; const add = (x) => { if (!out.includes(x)) out.push(x); }; f.params.forEach(add); CG.walk(f, (n) => { if (n.type === 'Let' || n.type === 'ForOf') add(n.name); }); return out; }
  function fresh(f, base) { const used = usedNames(f); if (base) { let k = 1, nm = base; while (used.has(nm)) nm = base + ++k; return nm; } for (const c of 'abcdefghijkmnpqrstuvwxyz') if (!used.has(c)) return c; let k = 1; while (used.has('v' + k)) k++; return 'v' + k; }
  function firstHole(node) { let hole = null; (function scan(n) { if (!n || hole) return; if (n.type === 'Hole') { hole = n; return; } if (n.type === 'Block') return; for (const f of CG.FIELDS[n.type] || []) { const v = n[f]; if (Array.isArray(v)) v.forEach(scan); else if (v && typeof v === 'object') scan(v); } })(node); return hole; }
  const validName = (v) => NAME.test(v) && !CG.RESERVED.has(v);
  // the wells a socket can actually see: inlets, wells placed earlier in the blocks around it, the items of rings around it
  function visibleWells(f) {
    const res = CG.resolve(f), mk = (name, id) => ({ name, v: res.variant.get(id) || 0 });
    const info = st.sel && st.idx.get(st.sel);
    const found = [], hidden = new Set();   // hidden: a nearer well owns the name here but is not filled yet
    const known = (name) => hidden.has(name) || found.some((x) => x.name === name);
    const add = (name, id) => { if (!known(name)) found.push(mk(name, id)); };
    if (!info) CG.walk(f, (n) => { if (n.type === 'Let') add(n.name, n.id); else if (n.type === 'ForOf') add(n.name, n.id + ':var'); });
    else {
      let p = info.parent, key = info.key, idx = info.idx;
      while (p) {
        if (p.type === 'Block') {
          for (let k = idx - 1; k >= 0; k--) if (p.body[k].type === 'Let') add(p.body[k].name, p.body[k].id);
          for (let k = idx; k < p.body.length; k++) if (p.body[k].type === 'Let' && !known(p.body[k].name)) hidden.add(p.body[k].name);
        }
        if (p.type === 'ForOf') { if (key === 'body') add(p.name, p.id + ':var'); else if (!known(p.name)) hidden.add(p.name); }
        if (p.type === 'For' && p.init && p.init.type === 'Let') { if (key !== 'init') add(p.init.name, p.init.id); else if (!known(p.init.name)) hidden.add(p.init.name); }
        const pi = st.idx.get(p.id); key = pi.key; idx = pi.idx; p = pi.parent;
      }
    }
    const inlets = f.params.map((q, i) => mk(q, f.id + ':p' + i)).filter((x) => !known(x.name));
    return inlets.concat(found.reverse());
  }
  function refsTo(name, visit) { // every mark that means the shape of this name: calls, and the shape handed on as a value
    st.program.functions.forEach((g) => { const res = CG.resolve(g); CG.walk(g, (n) => { if (n.type === 'Ident' && n.name === name && !res.bind.has(n.id)) visit(n, g); }); });
  }
  function callsTo(name, visit) { // every use of a shape by name, skipping places where a well of that name hides it
    st.program.functions.forEach((g) => { const res = CG.resolve(g); CG.walk(g, (n) => { if (n.type === 'Call' && n.callee.type === 'Ident' && n.callee.name === name && !res.bind.has(n.callee.id)) visit(n, g); }); });
  }
  // ---- work in progress is kept per activity, so switching away never throws it out
  const WORK = 'codeglyphs.work.v1';
  function work() { try { const w = JSON.parse(localStorage.getItem(WORK) || '{}'); return w && typeof w === 'object' && !Array.isArray(w) ? w : {}; } catch (e) { return {}; } }
  // What is kept: the last correct shape, the Run values, the open shape, and whatever is typed in the JavaScript pane
  // when that is not simply the shape's own code (unfinished or broken typing must survive every other save).
  function persist() {
    if (!st.ctx) return;
    try { const w = work(), src = CG.gen(st.program), rec = { src, inputs: st.inputs, open: fn().name }, typed = $('#code').value; if (typed !== src) rec.draft = typed; w[st.ctx] = rec; localStorage.setItem(WORK, JSON.stringify(w)); } catch (e) { /* storage unavailable */ }
    st.fresh = false; lastBuild(); changed('edit');
  }
  function changed(kind) { if (CG.api && typeof CG.api.onChange === 'function') CG.api.onChange(kind); }   // the share link listens
  function saved(ctx) { const e = work()[ctx]; if (!e || typeof e !== 'object' || typeof e.src !== 'string') return null; try { CG.parse(e.src); return e; } catch (err) { return null; } }
  // JavaScript that does not parse yet is kept beside the last correct shape, so a reload does not lose the typing.
  // A shape opened from a link (st.fresh) has nothing saved yet: what is kept is that shape, never the earlier work.
  function keepDraft() { if (!st.ctx) return; try { const w = work(); const e = (!st.fresh && saved(st.ctx)) || { src: CG.gen(st.program), inputs: st.inputs, open: fn().name }; e.draft = $('#code').value; w[st.ctx] = e; localStorage.setItem(WORK, JSON.stringify(w)); st.fresh = false; } catch (e) { /* storage unavailable */ } }
  function forget(ctx) { try { const w = work(); delete w[ctx]; localStorage.setItem(WORK, JSON.stringify(w)); } catch (e) { /* storage unavailable */ } }
  function lastBuild() { const sel = $('#examples'); if (!sel) return; let o = sel.querySelector('option[value="last"]'); if (saved('free')) { if (!o) { o = document.createElement('option'); o.value = 'last'; o.textContent = 'Your last build'; sel.appendChild(o); } } else if (o) o.remove(); }
  function snapshot() { st.undo.push(JSON.stringify({ p: st.program, fi: st.fi, inputs: st.inputs })); if (st.undo.length > 200) st.undo.shift(); }
  function setChild(info, nv) { if (info.idx != null) info.parent[info.key][info.idx] = nv; else info.parent[info.key] = nv; }

  // ---------------------------------------------------------------- state changes
  function commit(mut, after) {
    flushCode();
    snapshot();
    mut();
    const bad = CG.declError(st.program);   // an edit must never leave wells JavaScript would refuse
    if (bad) { const o = JSON.parse(st.undo.pop()); st.program = o.p; st.fi = o.fi; if (o.inputs) st.inputs = o.inputs; CG.syncIds(st.program); refresh(); say(bad + '. Rename one of them first.'); return; }
    refresh({ after });
    persist();
  }
  function undo() {
    const s = st.undo.pop();
    if (!s) { say('Nothing to undo.'); return; }
    const o = JSON.parse(s); st.program = o.p; st.fi = o.fi; st.sel = null; st.cur = null;
    if (o.inputs) st.inputs = o.inputs;
    CG.syncIds(st.program); refresh(); persist();
  }
  function refresh(o) {
    o = o || {};
    stopRun(true);
    CG.sigilReset(); CG.sigilPlan(CG.names(st.program));   // marks depend only on the program, so the same program always looks the same
    st.idx = CG.index(st.program);
    if (st.fi >= st.program.functions.length) st.fi = 0;
    if (o.after) o.after();
    if (st.sel && !st.idx.has(st.sel) && !/:p\d+$/.test(st.sel)) st.sel = null;
    if (st.cur && !st.idx.has(st.cur.b)) st.cur = null;
    // Drafts and undo snapshots preserve the program but have no cursor.
    if (!CG.embed && st.ctx === 'p:b1' && !st.sel && !st.cur) {
      const stmt = fn().body.body.find(firstHole);
      if (stmt) focusStmt(stmt.id);
    }
    // An unfinished JavaScript edit is only replaced when the shape itself changes, never by a view change.
    if (!o.fromCode && !(st.codeBad && o.keepDraft)) { $('#code').value = CG.gen(st.program); codeMsg('', true); st.codeBad = false; }
    render(o.keepView);
    if (!isRead()) palette();
    if((isRead() || /^p:b[12]$/.test(st.ctx)) && st.program.functions.length===1) $('#lexicon').replaceChildren();
    else lexicon();
    if (!st.opening || !isRead()) runPanel();
    else $('#inputs').replaceChildren();
    if (!st.mounting) CG.predict?.guideBuild(true);
  }
  // ex: { src, inputs, open, ctx, shared, from }. shared: opened from a link, so nothing saved for ctx is applied to it and
  // nothing is written for it until the learner changes it. from: where the shape came from (a reading puzzle), for Share.
  function load(ex) {
    flushCode();   // typing still waiting belongs to what was open until now, and is kept there
    clearTimeout(codeTimer); codeTimer = null;
    // Preserve ids across repeat visits to the same untouched starting shape.
    // Each visit owns a new mutable tree, including on undo and reset.
    const frame = ex.mounting && st.opening;
    st.program = frame?.tree ? JSON.parse(frame.tree) : CG.parse(ex.src);
    if (frame && !frame.tree) frame.tree = JSON.stringify(st.program);
    st.inputs = {};   // Run values: a list of typed texts per shape; anything else (damaged saved work) is dropped
    const given = ex.inputs && typeof ex.inputs === 'object' ? ex.inputs : {};
    for (const k of Object.keys(given)) if (Array.isArray(given[k]) && given[k].every((x) => typeof x === 'string' || typeof x === 'number')) st.inputs[k] = given[k].map(String);
    st.fi = Math.max(0, st.program.functions.findIndex((f) => f.name === ex.open));
    st.sel = null; st.cur = null; st.undo = [];
    if (!ex.keepView) { st.view = null; st.userZoom = false; }
    st.prevIds = new Set(); st.ctx = ex.ctx || null; st.codeBad = false;
    st.fresh = !!ex.shared; st.from = ex.from || null;
    if (!fn().body.body.length) st.cur = { b: fn().body.id, i: 0 };
    st.mounting = !!ex.mounting;
    try { refresh({ keepView: !!ex.keepView }); } finally { st.mounting = false; }
    const e = st.ctx && !ex.shared ? work()[st.ctx] : null;   // typing that did not parse when it was left
    if (e && typeof e === 'object' && typeof e.draft === 'string' && e.src === ex.src) {
      $('#code').value = e.draft;
      try { CG.parse(e.draft); fromCode(); st.undo = []; } catch (err) { st.codeBad = true; codeMsg(err.message + '. The shape still shows the last correct version.'); $('#codeCard').classList.remove('shut'); }
    }
    changed('load');
  }
  function openShape(i) { flushCode(); st.fi = i; st.sel = null; st.cur = null; st.view = null; st.prevIds = new Set(); refresh({ keepDraft: true }); }
  function focusStmt(id) { // after a change: go to what still needs doing
    const info = st.idx.get(id); if (!info) return;
    const s = info.node, hole = firstHole(s);
    if (hole) { st.sel = hole.id; st.cur = null; return; }
    const blk = s.then || s.body;
    if (blk && blk.body.length === 0) { st.sel = null; st.cur = { b: blk.id, i: 0 }; return; }
    if (info.parent.type !== 'Block') { st.sel = s.id; st.cur = null; return; }
    st.sel = null;
    if (['Return', 'Break', 'Continue'].includes(s.type)) {
      const bi = st.idx.get(info.parent.id), owner = bi && bi.parent;
      if (owner && owner.type !== 'Function') { const oi = st.idx.get(owner.id); if (oi.parent.type === 'Block') { st.cur = { b: oi.parent.id, i: oi.idx + 1 }; return; } }
    }
    st.cur = { b: info.parent.id, i: info.idx + 1 };
  }

  // ---------------------------------------------------------------- drawing
  function render(keepView) {
    const frame = st.mounting && st.opening;
    if (frame?.scene) {
      st.scene = frame.scene;
      st.nodeById = frame.nodes;
      st.prevIds = frame.ids;
      $('#scene').replaceChildren(frame.svg.cloneNode(true));
      paintSel();
      return;
    }
    const f = fn(), fnByName = {}, minis = {};
    st.program.functions.forEach((x) => { fnByName[x.name] = x; });
    const S = (st.scene = CG.layout(f, { labels: st.labels, fnByName, res: CG.resolve(f) }));
    st.nodeById = {}; S.nodes.forEach((n) => { st.nodeById[n.id] = n; });
    $('#scene').innerHTML = CG.renderScene(S, {
      title: (n) => { const info = st.idx.get(n.id) || st.idx.get(n.sel); return info ? CG.genNode(info.node) : n.kind === 'param' ? 'inlet: ' + n.name : n.kind === 'itervar' ? n.name : ''; },
      mini: (name, size) => minis[name] || (minis[name] = CG.miniSVG(fnByName[name], size, `x="${-size / 2}" y="${-size / 2}"`)),
    });
    $('#overlay').innerHTML = ''; st.badges = {}; st.ticks = {};
    const ids = new Set();
    $('#scene').querySelectorAll('.nd').forEach((g) => { ids.add(g.dataset.id); if (st.prevIds.size && !st.prevIds.has(g.dataset.id)) g.classList.add('born'); });
    st.prevIds = ids;
    if (frame) {
      const svg = document.createDocumentFragment();
      svg.append(...$('#scene').cloneNode(true).childNodes);
      Object.assign(frame,{scene:S,nodes:st.nodeById,ids,svg});
    }
    if (st.mounting) { paintSel(); return; }
    const b = S.box, v = st.view;
    const chh = $('#canvas').clientHeight || 600, hid = v ? coachPad(chh) * (v.h / chh) : 0;  // part of the view under the lesson coach
    if (keepView && v) applyView();
    else if (!v || (!st.userZoom && (b.x < v.x || b.y < v.y || b.x + b.w > v.x + v.w || b.y + b.h > v.y + v.h - hid))) fit();
    else applyView();
    paintSel();
  }
  // Room the lesson coach takes over the bottom of the canvas. On narrow screens the coach sits below the canvas
  // (style.css), so it covers nothing there however tall its feedback grows.
  function coachPad(ch) {
    const pad = (CG.api && CG.api.padBottom) || 0;
    return pad && getComputedStyle($('#coach')).position === 'absolute' ? Math.min(pad, ch * 0.4) : 0;
  }
  function fit() {
    const svg = $('#canvas'), cw = svg.clientWidth || 900, ch = svg.clientHeight || 600, raw = st.scene.box;
    const bounds = !CG.embed && /^p:b[12]$/.test(st.ctx) && $('#scene').getBBox();
    const b = bounds?.width ? {x:bounds.x-16,y:bounds.y-14,w:bounds.width+32,h:bounds.height+28} : isRead() ? { x: raw.x + 8, y: raw.y + 4, w: Math.max(80, raw.w - 46), h: Math.max(80, raw.h - 14) } : raw;
    const pad = coachPad(ch);   // room for the lesson coach at the bottom
    const s = Math.min(cw / b.w, (ch - pad) / b.h, st.ctx === 'p:b1' ? 2 : 1.5), w = cw / s, h = ch / s;
    st.fitW = w; st.userZoom = false; svg.classList.remove('zoomed');
    st.view = { x: b.x + b.w / 2 - w / 2, y: b.y + b.h / 2 - (ch - pad) / s / 2, w, h }; applyView();
    CG.api.onView?.('fit');
  }
  function applyView() { const v = st.view; $('#canvas').setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`); }
  function zoom(k, p) {
    const v = st.view, w = Math.min(Math.max(v.w * k, 120), 12000), r = w / v.w;
    p = p || { x: v.x + v.w / 2, y: v.y + v.h / 2 };
    st.view = { x: p.x - (p.x - v.x) * r, y: p.y - (p.y - v.y) * r, w, h: v.h * r };
    st.userZoom = true;
    $('#canvas').classList.toggle('zoomed', !!st.fitW && w < st.fitW * 0.96);
    applyView();
    CG.api.onView?.('manual');
  }
  function paintSel() {
    const sc = $('#scene');
    sc.querySelectorAll('.sel,.cur').forEach((x) => x.classList.remove('sel', 'cur'));
    if (st.sel) sc.querySelectorAll('.nd').forEach((g) => { if (g.dataset.id === st.sel || g.dataset.sel === st.sel) g.classList.add('sel'); });
    if (st.cur) { const g = sc.querySelector(`.ins[data-b="${st.cur.b}"][data-i="${st.cur.i}"]`); if (g) g.classList.add('cur'); }
    if (isRead() || (st.opening && !fn().body.body.length)) return;
    if (['b1','b2','f1'].includes(document.documentElement.dataset.course)) { palVars(); return; }
    inspector(); palVars();
    $('#stage').style.setProperty('--insp', $('#inspector').offsetHeight + 'px');
  }

  // ---------------------------------------------------------------- palette
  function cursorTarget() {
    if (st.cur) return st.cur;
    if (st.sel) { const si = stmtOf(st.sel); if (si && si.parent.type === 'Block') return { b: si.parent.id, i: si.idx + 1 }; }
    const body = fn().body; return { b: body.id, i: body.body.length };
  }
  function makeStroke(kind) {
    const f = fn(), H = CG.hole;
    switch (kind) {
      case 'well': return N('Let', { kind: 'let', name: fresh(f), init: H() });
      case 'write': return N('Assign', { target: H('target'), op: '=', value: H() });
      case 'gate': return N('If', { test: H(), then: CG.block(), else: null });
      case 'fork': return N('If', { test: H(), then: CG.block(), else: CG.block() });
      case 'ring': return N('While', { test: H(), body: CG.block() });
      case 'walk': return N('ForOf', { kind: 'const', name: fresh(f, 'item'), iter: H(), body: CG.block() });
      case 'exit': return N('Return', { value: H() });
      case 'leave': return N('Break', {});
      case 'next': return N('Continue', {});
    }
  }
  function addStroke(kind) {
    if ((kind === 'leave' || kind === 'next')) {
      const t0 = cursorTarget(); let inRing = false, i = st.idx.get(t0.b);
      while (i) { if (['While', 'ForOf', 'For'].includes(i.node.type)) inRing = true; i = i.parent ? st.idx.get(i.parent.id) : null; }
      if (!inRing) { say('This stroke only has meaning inside a ring. Put the cursor inside one first.'); return; }
    }
    const t = cursorTarget(), s = makeStroke(kind);
    commit(() => st.idx.get(t.b).node.body.splice(t.i, 0, s), () => focusStmt(s.id));
  }
  function putValue(make, o) {
    o = o || {};
    let info = st.sel && st.idx.get(st.sel);
    if (info && isStmt(info.node)) { const h = firstHole(info.node); info = h ? st.idx.get(h.id) : null; }
    if (!info || ['Block', 'Function', 'Prop', 'Program'].includes(info.node.type)) {
      if (o.stmt) { const t = cursorTarget(), s = N('ExprStmt', { expr: make(null) }); commit(() => st.idx.get(t.b).node.body.splice(t.i, 0, s), () => focusStmt(s.id)); return; }
      say('Select an empty socket (a dashed ring) first, then pick what goes in it.'); return;
    }
    const node = info.node, nv = make(node.type === 'Hole' ? null : node);
    if (!nv) return;
    if (info.key === 'target' && !['Ident', 'Member', 'Index'].includes(nv.type)) { say('A write needs a well to write into: pick one of the name marks.'); return; }
    const si = stmtOf(node.id);
    commit(() => setChild(info, nv), () => { if (o.select) { st.sel = nv.id; st.cur = null; } else if (si) focusStmt(si.node.id); });
  }
  function opClick(op) {
    const info = st.sel && st.idx.get(st.sel);
    if (info && info.node.type === 'Binary') { commit(() => { info.node.op = op; }); return; }
    putValue((cur) => N('Binary', { op, left: cur || CG.hole(), right: CG.hole() }));
  }
  function initTools() {
    const strokes = [
      ['well', { kind: 'let', r: 15, name: null }, 'well', 'Well: make a new named value'],
      ['write', { kind: 'assign', r: 15, name: null, op: '=' }, 'write', 'Write: change what a well holds'],
      ['gate', { kind: 'gateicon', r: 16 }, 'gate', 'Gate: do the side path only when the answer is yes'],
      ['fork', { kind: 'forkicon', r: 16 }, 'fork', 'Fork: one path for yes, another for no'],
      ['ring', { kind: 'while', r: 17 }, 'ring', 'Ring: repeat while the answer is yes'],
      ['walk', { kind: 'forof', r: 17 }, 'walk', 'Walk: go round the ring once for each item of a collection'],
      ['exit', { kind: 'ret', r: 11 }, 'exit', 'Exit: leave the shape through its wall, carrying a value'],
      ['leave', { kind: 'brk', r: 11 }, 'leave', 'Leave the ring now'],
      ['next', { kind: 'cont', r: 11 }, 'next', 'Skip to the next turn of the ring'],
    ];
    const S = $('#strokes'); S.innerHTML = '';
    strokes.forEach(([k, node, cap, tip]) => S.appendChild(tool(icon(node, 40, k === 'fork' ? '-20 -20 40 40' : undefined) , cap, () => addStroke(k), tip)));
    const L = $('#lits'); L.innerHTML = '';
    const lit = (node, cap, make, tip, o) => L.appendChild(tool(icon(node, 34), cap, () => putValue(make, o), tip));
    lit({ kind: 'num', w: 22, text: '1' }, 'number', () => N('Num', { value: 0, raw: '0' }), 'A number (type its value above the canvas)', { select: true });
    lit({ kind: 'str', w: 26, text: '"a"' }, 'text', () => N('Str', { value: '' }), 'A piece of text', { select: true });
    lit({ kind: 'bool', r: 10, on: true }, 'yes', () => N('Bool', { value: true }), 'true');
    lit({ kind: 'bool', r: 10, on: false }, 'no', () => N('Bool', { value: false }), 'false');
    lit({ kind: 'null', r: 10 }, 'empty', () => N('Null', {}), 'null: deliberately nothing');
    lit({ kind: 'array', r: 11 }, 'list', () => N('Array', { items: [] }), 'A list. Add items from the bar above the canvas', { select: true });
    const P = $('#ops'); P.innerHTML = '';
    for (const op of ['+', '-', '*', '/', '%', '===', '!==', '<', '>', '<=', '>=', '&&', '||'])
      P.appendChild(tool(icon({ kind: 'op', sym: CG.SYM[op] }, 30, '-14 -14 28 28'), '', () => opClick(op), op));
    P.appendChild(tool(icon({ kind: 'not' }, 30, '-14 -14 28 28'), '', () => putValue((cur) => N('Unary', { op: '!', arg: cur || CG.hole() })), 'not'));
    P.appendChild(tool(icon({ kind: 'neg' }, 30, '-14 -14 28 28'), '', () => putValue((cur) => N('Unary', { op: '-', arg: cur || CG.hole() })), 'negative'));
    P.appendChild(tool(icon({ kind: 'prop', r: 9, name: null }, 30, '-14 -14 28 28'), '', () => putValue((cur) => N('Member', { object: cur || CG.hole(), prop: 'part' }), { select: true }), 'A named part of something (a.part)'));
    P.appendChild(tool(icon({ kind: 'index' }, 30, '-14 -14 28 28'), '', () => putValue((cur) => N('Index', { object: cur || CG.hole(), index: CG.hole() })), 'One item of a list, by position (a[i])'));
    P.appendChild(tool(icon({ kind: 'cond', r: 12 }, 30, '-14 -14 28 28'), '', () => putValue((cur) => N('Cond', { test: cur || CG.hole(), then: CG.hole(), else: CG.hole() })), 'Pick one of two values (test ? a : b)'));
    P.appendChild(tool(icon({ kind: 'call', r: 12 }, 30, '-14 -14 28 28'), '', () => putValue((cur) => N('Call', { callee: cur || CG.hole(), args: [] }), { select: true }), 'Call whatever is selected'));
  }
  function palette() {
    if (!$('#strokes').childElementCount) initTools();
    const C = $('#calls'); C.innerHTML = '';
    if (/^p:b[12]$/.test(st.ctx) && !CG.embed) return;
    st.program.functions.forEach((g) => C.appendChild(tool(CG.miniSVG(g, 34), g.name, () => putValue(() => N('Call', { callee: N('Ident', { name: g.name }), args: g.params.map(() => CG.hole()) }), { stmt: true }), 'Use the shape "' + g.name + '" here')));
  }

  function palVars() { // only the marks the selected socket can actually read
    const f = fn(), V = $('#vars'); V.innerHTML = '';
    const ws = visibleWells(f);
    ws.forEach(({ name, v }) => V.appendChild(tool(icon({ kind: 'ident', name, shadow: v }, 34), st.labels ? name : '', () => putValue(() => N('Ident', { name })), name)));
    if (!ws.length) V.innerHTML = '<div class="empty">No wells in reach here. Place a well stroke above this point, or add an inlet.</div>';
  }

  // ---------------------------------------------------------------- inspector (the bar above the canvas)
  function field(value, onchange, width, raw) {
    const i = document.createElement('input'); i.type = 'text'; i.value = value; if (width) i.style.width = width + 'px';
    let fired = false;
    const done = () => { if (fired) return; fired = true; onchange(raw ? i.value : i.value.trim()); };
    i.onchange = done;
    i.onkeydown = (e) => { if (e.key === 'Enter') done(); e.stopPropagation(); };  // Enter accepts, even when nothing was retyped
    return i;
  }
  function renameWell(f, declId, from, to) { // renames one well and exactly the marks that read it
    if (to === from) return true;
    if (!validName(to)) return false;
    if (usedNames(f).has(to)) { say('"' + to + '" is already used in this shape.'); return false; }
    const res = CG.resolve(f);
    CG.walk(f, (n) => {
      if (n.type === 'Ident' && res.bind.get(n.id) === declId) n.name = to;
      else if (n.type === 'Let' && n.id === declId) n.name = to;
      else if (n.type === 'ForOf' && n.id + ':var' === declId) n.name = to;
    });
    f.params = f.params.map((p, i) => (f.id + ':p' + i === declId ? to : p));
    return true;
  }
  function inspector() {
    const box = $('#inspector'); box.innerHTML = '';
    const add = (x) => { if (typeof x === 'string') { const s = document.createElement('span'); s.innerHTML = x; box.appendChild(s); } else box.appendChild(x); return x; };
    const f = fn();
    const info = st.sel && st.idx.get(st.sel);
    if (!info) { // the shape itself
      add('<b>Shape</b>');
      add(field(f.name, (v) => {
        const old = f.name;
        if (v === old) return;
        if (!validName(v) || st.program.functions.some((g) => g !== f && g.name === v)) { say('That name cannot be used.'); refresh(); return; }
        let clash = ''; refsTo(old, (n, g) => { if (wells(g).includes(v)) clash = clash || g.name; });
        if (clash) { say('The shape "' + clash + '" uses this one and already has a well named "' + v + '". Pick another name.'); refresh(); return; }
        commit(() => { refsTo(old, (n) => { n.name = v; }); if (st.inputs[old]) { st.inputs[v] = st.inputs[old]; delete st.inputs[old]; } f.name = v; });
      }, 120));
      add('inlets');
      f.params.forEach((p, i) => {
        const chip = document.createElement('span'); chip.className = 'chip';
        chip.appendChild(field(p, (v) => commit(() => { if (!renameWell(f, f.id + ':p' + i, p, v)) say('That name cannot be used.'); }), 70));
        chip.appendChild(button('×', () => {
          const res = CG.resolve(f); let used = 0; res.bind.forEach((d) => { if (d === f.id + ':p' + i) used++; });
          if (used) { say('This inlet is still read ' + used + (used === 1 ? ' time' : ' times') + ' inside the shape. Remove those marks first.'); return; }
          commit(() => { callsTo(f.name, (c) => { c.args.splice(i, 1); }); f.params.splice(i, 1); const a = st.inputs[f.name]; if (a) a.splice(i, 1); });
        }, 'Remove this inlet'));
        add(chip);
      });
      add(button('+ inlet', () => commit(() => { callsTo(f.name, (c) => { c.args.push(CG.hole()); }); f.params.push(fresh(f)); }), 'Add a value that comes in from outside'));
      if (st.program.functions.length > 1) add(button('Remove shape', () => commit(() => { st.program.functions.splice(st.fi, 1); st.fi = 0; st.view = null; })));
      if (st.cur) add('<span style="color:var(--val)">The glowing dot is where the next stroke lands.</span>');
      return;
    }
    const n = info.node, p = info.parent;
    add('<code>' + esc(CG.genNode(n)) + '</code>');
    if (n.type === 'Hole') { add(info.key === 'target' ? 'Pick the well to write into.' : 'Empty socket: pick a value or a combiner from the left.'); }
    if (n.type === 'Num') { const i = add(field(n.raw, (v) => { if (v === '' || isNaN(Number(v))) { say('That is not a number.'); refresh(); return; } commit(() => { const x = Number(v); if (x < 0 || Object.is(x, -0)) { const u = N('Unary', { op: '-', arg: CG.hole() }); setChild(st.idx.get(n.id), u); n.value = -x; n.raw = String(-x); u.arg = n; } else { n.value = x; n.raw = String(x); } }, () => { const si = stmtOf(n.id); if (si) focusStmt(si.node.id); }); }, 80)); setTimeout(() => { i.focus(); i.select(); }, 0); }
    if (n.type === 'Str') { const i = add(field(n.value, (v) => commit(() => { n.value = v; }, () => { const si = stmtOf(n.id); if (si) focusStmt(si.node.id); }), 150, true)); setTimeout(() => { i.focus(); i.select(); }, 0); }
    if (n.type === 'Member') { add('part name'); const i = add(field(n.prop, (v) => { if (!NAME.test(v)) { say('That name cannot be used.'); refresh(); return; } commit(() => { n.prop = v; }, () => { const si = stmtOf(n.id); if (si) focusStmt(si.node.id); }); }, 110)); if (n.prop === 'part') setTimeout(() => { i.focus(); i.select(); }, 0); }
    if (n.type === 'Call') add(button('+ input', () => { const h = CG.hole(); commit(() => n.args.push(h), () => { st.sel = h.id; }); }, 'Give the call one more value'));
    if (n.type === 'Array') add(button('+ item', () => { const h = CG.hole(); commit(() => n.items.push(h), () => { st.sel = h.id; }); }));
    if (n.type === 'Let') {
      add('name'); add(field(n.name, (v) => commit(() => { if (!renameWell(f, n.id, n.name, v)) say('That name cannot be used.'); }), 100));
      add(button(n.kind === 'const' ? 'sealed: cannot be rewritten' : 'open: can be rewritten', () => commit(() => { n.kind = n.kind === 'const' ? 'let' : 'const'; }), 'Switch between const and let'));
    }
    if (n.type === 'ForOf') {
      add('each item is called'); add(field(n.name, (v) => commit(() => { if (!renameWell(f, n.id + ':var', n.name, v)) say('That name cannot be used.'); }), 100));
      add(button(n.kind === 'const' ? 'sealed: cannot be rewritten' : 'open: can be rewritten', () => commit(() => { n.kind = n.kind === 'const' ? 'let' : 'const'; }), 'Switch between const and let'));
    }
    if (n.type === 'Assign') ['=', '+=', '-=', '*=', '/='].forEach((op) => { const b = add(button(op === '=' ? 'replace' : op[0] === '+' ? 'add to' : op[0] === '-' ? 'take from' : op[0] === '*' ? 'multiply' : 'divide', () => commit(() => { n.op = op; if (!n.value) n.value = CG.hole(); }), op)); if (n.op === op) b.style.borderColor = 'var(--eff)'; });
    if (n.type === 'If') add(n.else ? button('remove the "no" path', () => commit(() => { n.else = null; })) : button('+ a "no" path', () => commit(() => { n.else = CG.block(); }, () => { st.sel = null; st.cur = { b: n.else.id, i: 0 }; })));
    if (n.type === 'Return' && !n.value) add(button('+ carry a value', () => { const h = CG.hole(); commit(() => { n.value = h; }, () => { st.sel = h.id; }); }));
    if (isStmt(n) && p.type === 'Block') {
      add(button('↑', () => moveBy(info, -1), 'Earlier'));
      add(button('↓', () => moveBy(info, 1), 'Later'));
    }
    add(button('Delete', del, 'Delete (Del key)'));
    if (isStmt(n) && p.type === 'Block') add('<span>or drag it to another dot</span>');
  }
  function usedNamesLocal(g) { const s = new Set(g.params); CG.walk(g, (n) => { if (n.type === 'Let' || n.type === 'ForOf') s.add(n.name); }); return s; }
  function moveBy(info, d) {
    const j = info.idx + d, body = info.parent.body;
    if (j < 0 || j >= body.length) return;
    commit(() => { body.splice(info.idx, 1); body.splice(j, 0, info.node); });
  }
  function del() {
    const info = st.sel && st.idx.get(st.sel); if (!info) return;
    const { node, parent, key, idx } = info;
    if (node.type === 'Hole' && idx == null && !['Binary', 'Unary', 'Return'].includes(parent.type)) { say('This socket has to stay; delete the stroke it belongs to instead.'); return; }
    commit(() => {
      if (parent.type === 'Block') { parent.body.splice(idx, 1); st.sel = null; st.cur = { b: parent.id, i: idx }; }
      else if (parent.type === 'For' && (key === 'init' || key === 'update')) { parent[key] = null; st.sel = parent.id; }
      else if (idx != null) { parent[key].splice(idx, 1); st.sel = parent.type === 'Prop' ? null : parent.id; }
      else if (parent.type === 'Return') { parent.value = null; st.sel = parent.id; }
      else if (parent.type === 'ExprStmt') { const g = st.idx.get(parent.id); g.parent.body.splice(g.idx, 1); st.sel = null; st.cur = { b: g.parent.id, i: g.idx }; }
      else if (node.type === 'Hole' && parent.type === 'Binary') { const keep = key === 'left' ? parent.right : parent.left; setChild(st.idx.get(parent.id), keep); st.sel = keep.id; }
      else if (node.type === 'Hole' && parent.type === 'Unary') { const h = CG.hole(); setChild(st.idx.get(parent.id), h); st.sel = h.id; }
      else { const h = CG.hole(key === 'target' ? 'target' : 'expr'); parent[key] = h; st.sel = h.id; }
    });
  }
  function moveStmt(id, t) {
    const info = st.idx.get(id); if (!info || info.parent.type !== 'Block') return;
    let inside = false; CG.walk(info.node, (n) => { if (n.id === t.b) inside = true; });
    if (inside) { say('A stroke cannot be moved inside itself.'); return; }
    if (t.b === info.parent.id && (t.i === info.idx || t.i === info.idx + 1)) return;
    let loose = false;   // a "leave" or "next" that belongs to a ring outside the stroke being moved
    (function scan(n, d) { if (!n) return; if ((n.type === 'Break' || n.type === 'Continue') && d === 0) loose = true; else if (n.type === 'Block') n.body.forEach((x) => scan(x, d)); else if (n.type === 'If') { scan(n.then, d); scan(n.else, d); } else if (['While', 'ForOf', 'For'].includes(n.type)) scan(n.body, d + 1); })(info.node, 0);
    if (loose) { let ring = false, a = st.idx.get(t.b); while (a) { if (['While', 'ForOf', 'For'].includes(a.node.type)) ring = true; a = a.parent ? st.idx.get(a.parent.id) : null; } if (!ring) { say('That stroke only has meaning inside a ring, so it cannot go there.'); return; } }
    commit(() => { info.parent.body.splice(info.idx, 1); let i = t.i; if (t.b === info.parent.id && info.idx < i) i--; st.idx.get(t.b).node.body.splice(i, 0, info.node); }, () => { st.sel = id; st.cur = null; });
  }

  // ---------------------------------------------------------------- lexicon: every shape as its own miniature
  function lexicon() {
    const box = $('#lexicon'); box.innerHTML = '';
    st.program.functions.forEach((g, i) => box.appendChild(button(CG.miniSVG(g, 46) + `<small>${esc(g.name)}</small>`, () => openShape(i), 'Open ' + g.name, 'lex' + (i === st.fi ? ' on' : ''))));
    box.appendChild(button('+ new shape', () => { commit(() => { let k = 1; while (st.program.functions.some((g) => g.name === 'shape' + k)) k++; st.program.functions.push(N('Function', { name: 'shape' + k, params: [], body: CG.block() })); st.fi = st.program.functions.length - 1; st.view = null; st.sel = null; }, () => { st.cur = { b: fn().body.id, i: 0 }; }); }, 'Start another shape. Shapes can use each other.', 'lex add'));
  }

  // ---------------------------------------------------------------- running
  function runPanel() {
    const f = fn(), box = $('#inputs');
    const vals = (st.inputs[f.name] = st.inputs[f.name] || []);
    const frame = st.opening;
    if (frame?.fields) {
      frame.fields.forEach((row,i)=>row.querySelector('input').value=vals[i] ?? '0');
      box.replaceChildren(...frame.fields);
      return;
    }
    box.replaceChildren();
    f.params.forEach((p, i) => {
      if (vals[i] == null) vals[i] = '0';
      const row = document.createElement('div'); row.className = 'inrow';
      row.innerHTML = icon({ kind: 'ident', name: p }, 28, '-14 -14 28 28') + `<span>${esc(p)}</span>`;
      const inp = document.createElement('input'); inp.type = 'text'; inp.value = vals[i]; inp.spellcheck = false;
      inp.oninput = () => { st.inputs[fn().name][i] = inp.value; stopRun(true); };
      inp.onchange = () => persist();
      inp.onkeydown = (e) => { if (e.key === 'Enter') play(); e.stopPropagation(); };
      row.appendChild(inp); box.appendChild(row);
    });
    if (frame && f.params.length) frame.fields = [...box.children];
    if (!f.params.length) box.innerHTML = '<div class="empty" style="color:var(--dim)">This shape takes nothing in.</div>';
    $('#result').innerHTML = '';
  }
  // Run values are read as plain data (CG.value), never run as code: a shape opened from a link may carry them.
  function readArgs() { const f = fn(); return f.params.map((p, i) => { try { return CG.value(String((st.inputs[f.name] || [])[i] || '')); } catch (e) { throw new Error('the value for "' + p + '" is not valid: ' + e.message); } }); }
  // the shape on screen must be what the JavaScript pane says before anything is run or judged
  function ready() {
    flushCode();
    if (!st.codeBad) return true;
    stopRun(true); $('#codeCard').classList.remove('shut');
    say('The JavaScript pane has a mistake, so the shape has not changed. Fix it there first.');
    return false;
  }
  function prepare() {
    if (!ready()) return null;
    const f = fn();
    for (const g of CG.reach(st.program, f)) {
      const holes = []; CG.walk(g, (n) => { if (n.type === 'Hole') holes.push(n); });
      if (!holes.length) continue;
      if (g === f) { say('Fill the empty sockets first (the dashed rings).'); st.sel = holes[0].id; st.cur = null; paintSel(); }
      else say('The shape "' + g.name + '", which this one uses, still has an empty socket.');
      return null;
    }
    let args;
    try { args = readArgs(); } catch (e) { $('#result').innerHTML = `<span class="bad">${esc(e.message)}</span>`; return null; }
    // Only the guarded interpreter runs a shape. The JavaScript beside it is never run by the page itself: a shape can come
    // from a link, and JavaScript run directly could reach everything the page can.
    return CG.run(st.program, f.name, args);
  }
  // Whoever follows a run (a lesson that asks about it) is told at once, not on a timer: CG.api.onClear() when the run on
  // screen is thrown away without a new one taking its place, CG.api.onFinish() when a run has been shown to its end.
  // A mistake in a listener must never break the editor.
  function tell(what) { const f = CG.api && CG.api[what]; if (typeof f === 'function') { try { f(); } catch (e) { console.error(e); } } }
  // starting: the run is cleared only because the next one begins right now (begin), which is not told as a clearing
  function stopRun(clear, starting) {
    st.token = null;
    if (clear) {
      st.trace = null; st.ti = 0; st.hold = null; st.passed = -1; st.given = null;
      const c = $('#canvas'); c.classList.remove('ran', 'running', 'held');
      $('#scene').querySelectorAll('.lit,.now,.ask').forEach((x) => x.classList.remove('lit', 'now', 'ask', 'aim'));
      $('#overlay').innerHTML = ''; st.badges = {}; st.ticks = {};
      const r = $('#result'); if (r) r.innerHTML = '';
      if (!starting) tell('onClear');
    }
  }
  function begin() {
    stopRun(true, true); const t = prepare(); if (!t) return false;
    st.trace = t; st.ti = 0; $('#canvas').classList.add('running');
    st.given = fn().params.map((p, i) => { const v = (st.inputs[fn().name] || [])[i]; return v == null ? '' : String(v); });   // the Run values this run was made from
    if (t.error) $('#result').innerHTML = `<span class="bad">stopped: ${esc(t.error)}</span>\n<span class="dimmer">Showing how the run went.</span>`;   // say it now, not after the replay
    return true;
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // A lesson can have the replay stop just before one event: CG.api.hold = { when(event) -> yes or no, then(), msg }.
  // The shape stays lit as far as the run got (st.hold is the place) until CG.api.resume(), or until anything clears the run.
  function holdHere() {
    const h = CG.api.hold, e = st.trace.events[st.ti];
    if (!h || !e || st.passed === st.ti || !h.when(e)) return false;
    st.token = null; st.hold = st.ti; $('#canvas').classList.add('held'); h.then();
    return true;
  }
  // Run or Step while the replay waits: whoever asked for the stop says what to do. If nobody is asking any more, the run goes on.
  function waiting() {
    if (st.hold == null) return false;
    if (CG.api.hold) { say(CG.api.hold.msg); return true; }
    st.passed = st.hold; st.hold = null; $('#canvas').classList.remove('held');
    return false;
  }
  function resume() {
    if (st.hold == null) return Promise.resolve();
    st.passed = st.hold; st.hold = null; $('#canvas').classList.remove('held');
    return play();
  }
  async function play() {
    const lock = CG.api.runLock && CG.api.runLock(); if (lock) { say(lock); return; }
    if (!ready()) return;
    if (waiting()) return;
    if (!st.trace || st.ti >= st.trace.events.length) { if (!begin()) return; }
    const my = (st.token = {}), ev = st.trace.events;
    const scale = Math.min(1, 500 / Math.max(1, ev.length));
    while (st.ti < ev.length && st.token === my) {
      if (holdHere()) return;
      const speed = Number($('#speed').value) || 1;
      const d = apply(ev[st.ti++], true, scale / speed);
      if (d) await sleep(d * scale / speed);
    }
    if (st.token === my) finish();
  }
  function step() {
    const lock = CG.api.runLock && CG.api.runLock(); if (lock) { say(lock); return; }
    if (!ready()) return;
    if (waiting()) return;
    st.token = null;
    if (!st.trace || st.ti >= st.trace.events.length) { if (!begin()) return; }
    const ev = st.trace.events;
    while (st.ti < ev.length) { if (holdHere()) return; const e = ev[st.ti++]; apply(e, true, 1); const nx = ev[st.ti]; if (nx && nx.t === 'edge' && e.t !== 'edge') break; }
    if (st.ti >= ev.length) finish();
  }
  function finish() {
    const t = st.trace, c = $('#canvas'); c.classList.remove('running'); c.classList.add('ran'); st.token = null;
    $('#scene').querySelectorAll('.now').forEach((x) => x.classList.remove('now'));
    $('#result').innerHTML = t.error ? `<span class="bad">stopped: ${esc(t.error)}</span>` : `<span class="ok">leaves with ${esc(CG.show(t.result))}</span>`;
    if (window.matchMedia && window.matchMedia('(max-width: 900px)').matches) say(t.error ? 'stopped: ' + t.error : 'leaves with ' + CG.show(t.result));   // the Run box is off screen on a phone
    tell('onFinish');
  }
  function lit(sel) { const els = $('#scene').querySelectorAll(sel); els.forEach((x) => x.classList.add('lit')); return els; }
  const q = (s) => String(s).replace(/"/g, '\\"');
  function apply(e, animate, k) {
    const S = st.scene;
    if (CG.api && typeof CG.api.onStep === 'function') try { CG.api.onStep(e, st); } catch (err) { /* ignore */ }
    switch (e.t) {
      case 'edge': { const els = lit(`.e[data-k="${q(e.k)}"]`); if (animate && els[0] && !e.quiet) pulse(els[0], 210 * k); return els[0] && !e.quiet ? 210 : 0; }
      case 'stmt': {
        const id = S.alias[e.id] || e.id;
        $('#scene').querySelectorAll('.now').forEach((x) => x.classList.remove('now'));
        lit(`.nd[data-id="${q(id)}"]`).forEach((x) => x.classList.add('now'));
        lit(`.e[data-k="t:${q(e.id)}"]`);
        return 130;
      }
      case 'val': {
        lit(`.nd[data-id="${q(e.id)}"]`); lit(`.e[data-k="w:${q(e.id)}"]`);
        const n = st.nodeById[e.id];
        if (n && !['num', 'str', 'bool', 'null', 'undef'].includes(n.kind)) { badge(e.id, e.s, 'val'); return 80; }
        return 25;
      }
      case 'write': lit(`.nd[data-id="${q(e.id)}"]`); badge(e.id, e.s, 'eff'); return 130;
      case 'iter': tick(e.id, e.n); return 40;
      case 'skip': say('A long run: the replay jumps over ' + e.n + ' moves to reach its ending.'); return 500;
      case 'exit': { const id = String(e.id).startsWith('fall:') ? 'port:' + e.id : 'port:' + e.id; lit(`.nd[data-id="${q(id)}"]`); badge(id, e.s, 'ext', true); return 320; }
    }
    return 0;
  }
  function pulse(path, ms) {
    let len = 0; try { len = path.getTotalLength(); } catch (e) { return; }
    if (!len) return;
    const c = document.createElementNS(NS, 'circle'); c.setAttribute('r', 4.6); c.setAttribute('class', 'pulse'); $('#overlay').appendChild(c);
    const t0 = performance.now();
    (function frame(now) { const z = Math.min(1, (now - t0) / Math.max(30, ms)); const p = path.getPointAtLength(len * z); c.setAttribute('cx', p.x); c.setAttribute('cy', p.y); if (z < 1 && c.isConnected) requestAnimationFrame(frame); else c.remove(); })(t0);
  }
  function badge(id, text, cls, port) {
    const n = st.nodeById[id]; if (!n) return;
    let g = st.badges[id];
    if (!g) { g = document.createElementNS(NS, 'g'); g.innerHTML = '<rect rx="7" height="14" y="-10"/><text y="1"></text>'; $('#overlay').appendChild(g); st.badges[id] = g; }
    const w = text.length * 5.7 + 11;
    g.firstChild.setAttribute('width', w); g.lastChild.textContent = text; g.lastChild.setAttribute('x', w / 2);
    g.setAttribute('class', 'badge ' + cls);
    const hw = Math.max(n.r, (n.w || 0) / 2);
    g.setAttribute('transform', port ? (n.kind === 'portfall' ? `translate(${n.x + 12},${n.y + 16})` : `translate(${n.x + 16},${n.y + 3})`) : `translate(${n.x + hw * 0.5},${n.y - n.r - 4})`);
  }
  function tick(id, n) {
    const L = st.scene.loops[id]; if (!L) return;
    const room = Math.max(1, Math.floor((L.y0 - L.y1) / 6));
    if (n <= room) { const t = document.createElementNS(NS, 'path'); t.setAttribute('class', 'tick'); const y = L.y0 - n * 6; t.setAttribute('d', `M${L.x - 4},${y}H${L.x + 4}`); $('#overlay').appendChild(t); }
    let c = st.ticks[id];
    if (!c) { c = document.createElementNS(NS, 'text'); c.setAttribute('class', 'count'); c.setAttribute('x', L.x + 8); c.setAttribute('y', L.y1 + 4); $('#overlay').appendChild(c); st.ticks[id] = c; }
    c.textContent = '×' + n;
  }

  // ---------------------------------------------------------------- the JavaScript side
  let codeTimer;
  function codeMsg(m, fine) { const e = $('#codeMsg'); e.textContent = m; e.className = fine ? 'fine' : ''; }
  function fromCode() {
    let prog;
    try { prog = CG.parse($('#code').value); } catch (e) { st.codeBad = true; stopRun(true); codeMsg(e.message + '. The shape still shows the last correct version.'); keepDraft(); return; }
    const name = fn().name;
    snapshot();
    st.program = prog; st.sel = null; st.cur = null; st.codeBad = false; CG.sigilPlan(CG.names(prog));
    st.fi = Math.max(0, prog.functions.findIndex((f) => f.name === name));
    refresh({ fromCode: true });
    codeMsg('The shape follows the code.', true);
    persist();
  }
  function flushCode() { if (codeTimer) { clearTimeout(codeTimer); codeTimer = null; fromCode(); } }   // apply typing that is still waiting

  // ---------------------------------------------------------------- pointer: select, pan, zoom, drag a stroke
  function svgPoint(evt) { const svg = $('#canvas'), pt = svg.createSVGPoint(); pt.x = evt.clientX; pt.y = evt.clientY; return pt.matrixTransform(svg.getScreenCTM().inverse()); }
  function wirePointer() {
    const svg = $('#canvas'); let down = null, lastTap = null;
    const openByName = (name) => { const i = st.program.functions.findIndex((f) => f.name === name); if (i >= 0) openShape(i); };
    // A touch that starts on a glyph belongs to the glyph (tap, drag, double tap), never to page scrolling. Browsers do not
    // apply touch-action to the parts of an SVG, so the canvas (touch-action: pan-y on a phone) claims such a touch here.
    svg.addEventListener('touchstart', (e) => { if (!isRead() && e.cancelable && e.target.closest && e.target.closest('.nd')) e.preventDefault(); }, { passive: false });
    svg.addEventListener('pointerdown', (e) => {
      if (st.pinch) { down = null; return; }
      const nd = e.target.closest('.nd'), ins = e.target.closest('.ins');
      down = { x: e.clientX, y: e.clientY, nd, ins, view: Object.assign({}, st.view), uz: st.userZoom, moved: false, drag: null, touch: e.pointerType === 'touch' };
      svg.setPointerCapture(e.pointerId);
    });
    svg.addEventListener('pointermove', (e) => {
      if (!down || st.pinch) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (!down.moved && Math.hypot(dx, dy) < 6) return;
      if (!down.moved) {
        down.moved = true;
        const info = !isRead() && down.nd && st.idx.get(down.nd.dataset.sel);
        if (info && isStmt(info.node) && info.parent.type === 'Block') {
          down.drag = { id: info.node.id, ghost: document.createElementNS(NS, 'circle') };
          down.drag.ghost.setAttribute('r', 18); down.drag.ghost.setAttribute('class', 'ghost'); $('#overlay').appendChild(down.drag.ghost);
          svg.classList.add('dragging'); st.sel = info.node.id; st.cur = null; paintSel();
        } else svg.classList.add('panning');
      }
      if (down.drag) {
        const p = svgPoint(e); down.drag.ghost.setAttribute('cx', p.x); down.drag.ghost.setAttribute('cy', p.y);
        let best = null, bd = 70;
        for (const i of st.scene.inserts) { const d = Math.hypot(i.x - p.x, i.y - p.y); if (d < bd) { bd = d; best = i; } }
        $('#scene').querySelectorAll('.ins.near').forEach((x) => x.classList.remove('near'));
        down.drag.target = best;
        if (best) { const g = $('#scene').querySelector(`.ins[data-b="${best.b}"][data-i="${best.i}"]`); if (g) g.classList.add('near'); }
      } else {
        const s = st.view.w / svg.clientWidth;
        st.view.x = down.view.x - dx * s; st.view.y = down.view.y - dy * s;
        if (isRead()) { st.userZoom = true; CG.api.onView?.('manual'); }
        applyView();
      }
    });
    const up = (e) => {
      if (!down) return;
      const d = down; down = null; svg.classList.remove('panning', 'dragging');
      if (d.drag) { d.drag.ghost.remove(); if (d.drag.target) moveStmt(d.drag.id, d.drag.target); else $('#scene').querySelectorAll('.ins.near').forEach((x) => x.classList.remove('near')); return; }
      if (d.moved) return;
      // the browser makes no dblclick from a touch the glyph claimed, so a double tap that opens a shape is counted here
      const open = d.touch && d.nd && d.nd.dataset.open;
      if (open && lastTap && lastTap.open === open && e.timeStamp - lastTap.t < 450) { lastTap = null; openByName(open); return; }
      lastTap = open ? { open, t: e.timeStamp } : null;
      if (isRead()) return;
      if (d.nd && d.nd.dataset.sel) { st.sel = d.nd.dataset.sel; st.cur = null; }
      else if (d.ins) { st.cur = { b: d.ins.dataset.b, i: +d.ins.dataset.i }; st.sel = null; }
      else { st.sel = null; st.cur = null; }
      paintSel();
    };
    svg.addEventListener('pointerup', up);
    // The browser took the gesture over (on a phone: a vertical swipe that scrolls the page, see touch-action in style.css).
    // It was not a tap, so nothing is selected or cleared, a stroke being dragged stays where it was, and the few pixels
    // the shape was panned before the browser decided are put back.
    svg.addEventListener('pointercancel', () => {
      if (!down) return;
      const d = down; down = null; lastTap = null; svg.classList.remove('panning', 'dragging');
      if (d.drag) { d.drag.ghost.remove(); $('#scene').querySelectorAll('.ins.near').forEach((x) => x.classList.remove('near')); }
      else if (d.moved && d.view && d.view.w) { st.view = d.view; st.userZoom = d.uz; applyView(); }
    });
    svg.addEventListener('dblclick', (e) => { const at = document.elementFromPoint(e.clientX, e.clientY), nd = at && at.closest('.nd'); if (nd && nd.dataset.open) openByName(nd.dataset.open); });
    svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      zoom(e.deltaY > 0 ? 1.12 : 1 / 1.12, svgPoint(e));
    }, { passive: false });
  }

  // ---------------------------------------------------------------- start
  function init() {
    const sel = $('#examples');
    EXAMPLES.forEach((ex, i) => { const o = document.createElement('option'); o.value = i; o.textContent = ex.title; sel.appendChild(o); });
    sel.onchange = () => {
      if (sel.value === 'last') { const w = saved('free'); if (w) load({ src: w.src, inputs: w.inputs, open: w.open, ctx: 'free' }); return; }
      if (EXAMPLES[+sel.value]) load(Object.assign({ ctx: 'free' }, EXAMPLES[+sel.value]));
    };
    lastBuild();
    $('#labels').onchange = (e) => { flushCode(); st.labels = e.target.checked; st.view = null; refresh({ keepDraft: true }); };
    $('#undo').onclick = undo; $('#fit').onclick = fit;
    $('#zoomOut').onclick = () => zoom(1.35); $('#zoomIn').onclick = () => zoom(1 / 1.35);
    $('#run').onclick = play; $('#quickRun').onclick = play; $('#step').onclick = step; $('#reset').onclick = () => stopRun(true);
    $('#code').addEventListener('input', () => { clearTimeout(codeTimer); if (st.trace) stopRun(true); keepDraft(); codeMsg('…', true); codeTimer = setTimeout(() => { codeTimer = null; fromCode(); }, 450); });
    $('#code').addEventListener('blur', flushCode);
    $('#code').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Tab') { e.preventDefault(); const t = e.target, s = t.selectionStart; t.setRangeText('  ', s, t.selectionEnd, 'end'); } });
    document.addEventListener('keydown', (e) => {
      if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
      if (isRead() || !$('#home').hidden) return;
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); del(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
      else if (e.key === 'Escape') { st.sel = null; st.cur = null; paintSel(); }
    });
    window.addEventListener('resize', () => { if (st.scene && !st.userZoom) fit(); });
    wirePointer();
    const pick = Number(new URLSearchParams(location.search).get('ex') || 0);
    const hasShare = /^#[se]=/.test(location.hash);   // a share or exercise link: the startup shape takes nothing from saved free work
    sel.value = pick;
    if (CG.landing) {
      // Keep the default program available to share and navigation code without
      // laying out an editor behind Home. Opening the editor loads the saved draft.
      st.program = CG.parse(EXAMPLES[0].src);
      return;
    }
    load(Object.assign({ ctx: 'free', shared: hasShare }, EXAMPLES[pick] || EXAMPLES[0]));
  }
  // Put one case in front of the learner: the judged shape is opened, given exactly these values, and any earlier run is cleared.
  function showCase(name, args) {
    const i = st.program.functions.findIndex((f) => f.name === name); if (i < 0) return false;
    st.inputs[name] = args.map(String);
    if (i !== st.fi) openShape(i); else { stopRun(true); runPanel(); }
    return true;
  }
  function watch(name, args) { if (args && showCase(name, args)) play(); }
  CG.api = { st, icon, say, runPanel, runLock: null, shareLock: null, hold: null, resume, clear: () => stopRun(true), playing: () => st.token != null || st.hold != null, onClear: null, onFinish: null, onStep: null, padBottom: 0, onChange: null, fit, applyView, apply, work, saved, forget, ready, showCase, watch, openShapeByName: (name) => { const i = st.program.functions.findIndex((f) => f.name === name); if (i >= 0 && i !== st.fi) openShape(i); },
    load: (src, inputs, open, ctx, how) => load(Object.assign({}, how || {}, { src, inputs: inputs || {}, open, ctx })), flush: flushCode, moveStmt, addStroke, putValue, opClick, play, step, del, undo, examples: EXAMPLES, select: (id) => { st.sel = id; st.cur = null; paintSel(); }, cursor: (b, i) => { st.cur = { b, i }; st.sel = null; paintSel(); }, prepare };
  init();
})();
