// Code Glyphs · layout: the program tree draws its own shape.
// Fixed meanings: the spine (order of events) runs downward; values flow in from the left;
// a gate throws its "yes" path to the right; a ring is a path that returns to its gate;
// every return runs right until it pierces the wall of the shape.
(function () {
  'use strict';
  const CG = window.CG;
  const FULL = { u: 1, NR: 15, GR: 16, HG: 22, VG: 8, SG: 20, LEAD: 16, TAIL: 12, COL: 42, PADC: 30, LBL: 13, skel: false };
  const SKEL = { u: 0.3, NR: 3, GR: 4.5, HG: 0, VG: 0, SG: 6, LEAD: 5, TAIL: 4, COL: 13, PADC: 9, LBL: 0, skel: true };
  const SYM = { '+': '+', '-': '−', '*': '×', '/': '÷', '%': '%', '===': '=', '!==': '≠', '==': '≈', '!=': '≉', '<': '<', '>': '>', '<=': '≤', '>=': '≥', '&&': '∧', '||': '∨' };
  CG.SYM = SYM;
  let K, S, O, loops;
  // wide characters (Chinese, Japanese, Korean, emoji) take two columns
  const tw = (s) => { let w = 0; for (const ch of String(s)) w += ch.codePointAt(0) > 0x2e7f ? 12.2 : 6.1; return w; };
  const E = (k, d, cls) => S.edges.push({ k, d, cls });
  const wire = (x1, y1, x2, y2) => { const m = (x1 + x2) / 2; return `M${x1},${y1} C${m},${y1} ${m},${y2} ${x2},${y2}`; };
  function elbow(x1, y1, x2, y2) { // right, then down, rounded
    const r = Math.max(0, Math.min(10 * K.u, Math.abs(x2 - x1), Math.abs(y2 - y1)));
    return `M${x1},${y1} H${x2 - r} Q${x2},${y1} ${x2},${y1 + r} V${y2}`;
  }
  function merge(x1, y1, yM, x2, y2) { // down to yM, then an S-curve into (x2, y2)
    const m = (yM + y2) / 2;
    return `M${x1},${y1} V${yM} C${x1},${m} ${x2},${m} ${x2},${y2}`;
  }

  // ---------------------------------------------------------------- expressions: trees that feed rightwards
  function opBox(e, spec, kids) {
    if (K.skel) {
      const r = spec.gate ? K.GR : K.NR;
      return { w: 2 * r, h: 2 * r, rx: r, ry: r, emit(ox, oy) { S.nodes.push(Object.assign({ id: e.id, sel: spec.sel || e.id, x: ox + r, y: oy + r, r, kind: spec.kind }, spec.data)); } };
    }
    const lab = O.labels && spec.label ? String(spec.label) : '';
    const ks = kids.filter((k) => k[0]).map(([child, role]) => ({ child, role, b: LE(child) }));
    const kh = ks.reduce((a, k) => a + k.b.h, 0) + K.VG * Math.max(0, ks.length - 1);
    const kw = ks.reduce((a, k) => Math.max(a, k.b.w), 0);
    const r = spec.r, gw = spec.w || 2 * r;
    const own = Math.max(gw, lab ? tw(lab) + 4 : 0);
    const h = Math.max(kh, 2 * r + (lab ? 2 * K.LBL : 0));
    const w = (ks.length ? kw + K.HG : 0) + own;
    const rx = w - own / 2, ry = h / 2;
    return {
      w, h, rx, ry, emit(ox, oy) {
        let y = oy + (h - kh) / 2;
        for (const k of ks) {
          const bx = ox + kw - k.b.w;
          k.b.emit(bx, y);
          E('w:' + k.child.id, wire(bx + k.b.rx, y + k.b.ry, ox + rx, oy + ry), 'wire r-' + k.role);
          y += k.b.h + K.VG;
        }
        S.nodes.push(Object.assign({ id: e.id, sel: spec.sel || e.id, kind: spec.kind, x: ox + rx, y: oy + ry, r, w: gw, label: lab, shadow: O.res ? O.res.variant.get(e.id) || 0 : 0 }, spec.data));
      },
    };
  }
  function memberBox(e, over) { // a property hangs to the right of the thing it belongs to
    const ob = LE(e.object);
    const lab = O.labels ? e.prop : '';
    const own = Math.max(18, lab ? tw(lab) + 4 : 0);
    const w = ob.w + 6 + own, h = Math.max(ob.h, 18 + (lab ? 2 * K.LBL : 0));
    const rx = ob.w + 6 + own / 2, ry = h / 2;
    return {
      w, h, rx, ry, emit(ox, oy) {
        const y0 = oy + (h - ob.h) / 2;
        ob.emit(ox, y0);
        E('w:' + e.object.id, `M${ox + ob.rx},${y0 + ob.ry} H${ox + rx}`, 'wire link');
        S.nodes.push({ id: e.id, sel: (over && over.sel) || e.id, kind: 'prop', name: e.prop, x: ox + rx, y: oy + ry, r: 9, label: lab });
      },
    };
  }
  function LE(e, over) {
    if (K.skel) return opBox(e, Object.assign({ kind: 'dot' }, over), []);
    const sp = (kind, r, extra) => Object.assign({ kind, r }, over, extra);
    switch (e.type) {
      case 'Hole': return opBox(e, sp('hole', 11, { data: { role: e.role } }), []);
      case 'Ident': return opBox(e, sp('ident', 11, { label: e.name, data: { name: e.name } }), []);
      case 'Num': return opBox(e, sp('num', 11, { w: Math.max(22, tw(e.raw) + 12), data: { text: e.raw } }), []);
      case 'Str': { const s = JSON.stringify(e.value); return opBox(e, sp('str', 11, { w: Math.max(26, tw(s) + 14), data: { text: s } }), []); }
      case 'Bool': return opBox(e, sp('bool', 10, { data: { on: e.value } }), []);
      case 'Null': return opBox(e, sp('null', 10), []);
      case 'Undef': return opBox(e, sp('undef', 10), []);
      case 'Member': return memberBox(e, over);
      case 'Index': return opBox(e, sp('index', 11), [[e.object, 'obj'], [e.index, 'index']]);
      case 'Unary': return opBox(e, sp(e.op === '!' ? 'not' : 'neg', 11), [[e.arg, 'a']]);
      case 'Binary': return opBox(e, sp('op', 11, { data: { sym: SYM[e.op] || e.op } }), [[e.left, 'a'], [e.right, 'b']]);
      case 'Cond': return opBox(e, sp('cond', 12), [[e.test, 'test'], [e.then, 'then'], [e.else, 'else']]);
      case 'Array': return opBox(e, sp('array', 11), e.items.map((x) => [x, 'item']));
      case 'Object': return opBox(e, sp('object', 12), e.props.map((x) => [x, 'item']));
      case 'Prop': return opBox(e, sp('key', 9, { label: e.key, data: { name: e.key } }), [[e.value, 'a']]);
      case 'Call': {
        let name = null, kids;
        if (e.callee.type === 'Ident') { name = e.callee.name; kids = []; }
        else if (e.callee.type === 'Member') { name = e.callee.prop; kids = [[e.callee.object, 'recv']]; }
        else kids = [[e.callee, 'callee']];
        // a miniature only when the name really is another shape, not a well of this shape that happens to share it
        const mini = e.callee.type === 'Ident' && O.fnByName && O.fnByName[name] && !(O.res && O.res.bind.has(e.callee.id)) ? name : null;
        const cshadow = e.callee.type === 'Ident' && O.res ? O.res.variant.get(e.callee.id) || 0 : 0;   // a call through a well: the bars of that well
        return opBox(e, sp('call', mini ? 24 : 15, { label: name, data: { name, mini, cshadow } }), kids.concat(e.args.map((a) => [a, 'arg'])));
      }
    }
    return opBox(e, sp('hole', 11, { data: { role: 'expr' } }), []);
  }

  // ---------------------------------------------------------------- statements: things on the spine
  function jump(s, kind, x, y) {
    if (kind === 'ret') { S.returns.push({ id: s.id, x, y, val: !!s.value }); return; }
    const lp = loops[loops.length - 1];
    if (!lp) return;
    const r = 8 * K.u;
    if (kind === 'brk') {
      const yb = lp.hb - 12 * K.u;
      E('brk:' + s.id, `M${x},${y} H${lp.BRX - r} Q${lp.BRX},${y} ${lp.BRX},${y + r} V${yb - r} Q${lp.BRX},${yb} ${lp.BRX - r},${yb} H${lp.ox + r} Q${lp.ox},${yb} ${lp.ox},${lp.hb}`, 'spine jump');
    } else if (lp.upd) {
      const yu = lp.yU - 5 * K.u;
      E('cont:' + s.id, `M${x},${y} H${lp.CLX - r} Q${lp.CLX},${y} ${lp.CLX},${y + r} V${yu - r} Q${lp.CLX},${yu} ${lp.CLX - r},${yu} H${lp.BX + r} Q${lp.BX},${yu} ${lp.BX},${lp.yU}`, 'spine jump');
    } else E('cont:' + s.id, `M${x},${y} H${lp.RLX - r} Q${lp.RLX},${y} ${lp.RLX},${y - r}`, 'spine jump');
  }
  function row(s, spec, kids, o) {
    o = o || {};
    const b = spec.expr ? LE(spec.expr, { sel: s.id }) : opBox(s, spec, kids);
    const right = b.w - b.rx;
    return {
      L: b.rx, R: right + 4 * K.u, h: b.h, endOpen: !o.terminal, emit(ox, oy) {
        const cy = oy + b.ry;
        E('t:' + s.id, `M${ox},${oy} V${o.terminal ? cy : oy + b.h}`, 'spine');
        b.emit(ox - b.rx, oy);
        if (spec.expr) S.alias[s.id] = spec.expr.id;
        if (o.after) o.after(ox, cy);
        if (o.jump) jump(s, o.jump, ox + (spec.r || K.NR), cy);
      },
    };
  }
  function escapes(node, depth) { // does control leave this block other than by its bottom?
    let out = false;
    (function scan(n, d) {
      if (!n || out) return;
      if (n.type === 'Return') { out = true; return; }
      if ((n.type === 'Break' || n.type === 'Continue') && d === 0) { out = true; return; }
      if (n.type === 'Block') n.body.forEach((x) => scan(x, d));
      else if (n.type === 'If') { scan(n.then, d); scan(n.else, d); }
      else if (n.type === 'While' || n.type === 'ForOf' || n.type === 'For') scan(n.body, d + 1);
    })(node, depth || 0);
    return out;
  }
  function hasBreak(body) {
    let out = false;
    (function scan(n) {
      if (!n || out) return;
      if (n.type === 'Break') out = true;
      else if (n.type === 'Block') n.body.forEach(scan);
      else if (n.type === 'If') { scan(n.then); scan(n.else); }
    })(body);
    return out;
  }
  function LS(s) {
    switch (s.type) {
      case 'Let': return row(s, { kind: 'let', r: K.NR, label: s.name, data: { name: s.name, sealed: s.kind === 'const' } }, [[s.init, 'value']]);
      case 'Assign': {
        // Writing a plain well: the pill carries that well's mark. Writing a part of something (a.b, a[i]):
        // the place is drawn in full as a tree and wired in with an amber line, so no two places look alike.
        const t = s.target, plain = t.type === 'Ident', empty = t.type === 'Hole';
        const kids = (plain || empty ? [] : [[t, 'target']]).concat(s.value ? [[s.value, 'value']] : []);
        return row(s, { kind: 'assign', r: K.NR, label: plain ? t.name : '', data: { name: plain ? t.name : null, op: s.op, tshadow: plain && O.res ? O.res.variant.get(t.id) || 0 : 0 } }, kids,
          { after: (x, y) => { if (empty && !K.skel) S.nodes.push({ id: t.id, sel: t.id, kind: 'hole', role: 'target', x, y, r: 10 }); } });
      }
      case 'ExprStmt': return row(s, { expr: s.expr, r: K.NR }, []);
      case 'Return': return row(s, { kind: 'ret', r: K.skel ? K.NR : 11 }, [[s.value, 'value']], { terminal: true, jump: 'ret' });
      case 'Break': return row(s, { kind: 'brk', r: K.skel ? K.NR : 11 }, [], { terminal: true, jump: 'brk' });
      case 'Continue': return row(s, { kind: 'cont', r: K.skel ? K.NR : 11 }, [], { terminal: true, jump: 'cont' });
      case 'If': return LIf(s);
      case 'While': case 'ForOf': case 'For': return LLoop(s);
    }
    return row(s, { kind: 'hole', r: 11 }, []);
  }
  function LB(block) {
    const parts = []; let y = K.LEAD, L = 0, R = 0, open = true;
    block.body.forEach((s, i) => {
      const b = LS(s);
      if (i) y += K.SG;
      parts.push({ b, y, dead: !open });
      y += b.h; L = Math.max(L, b.L); R = Math.max(R, b.R);
      if (!b.endOpen) open = false;
    });
    const h = y + K.TAIL;
    return {
      L: Math.max(L, 8 * K.u), R: Math.max(R, 8 * K.u), h, endOpen: open, emit(ox, oy) {
        let prev = 0;
        parts.forEach((p, i) => {
          E('seq:' + block.id + ':' + i, `M${ox},${oy + prev} V${oy + p.y}`, 'spine' + (p.dead ? ' dead' : ''));
          S.inserts.push({ b: block.id, i, x: ox, y: oy + (prev + p.y) / 2 });
          const n0 = S.nodes.length, e0 = S.edges.length, r0 = S.returns.length;
          p.b.emit(ox, oy + p.y);
          if (p.dead) { // comes after an exit: it can never run, and is drawn faint
            for (let k = n0; k < S.nodes.length; k++) S.nodes[k].dead = true;
            for (let k = e0; k < S.edges.length; k++) if (!/dead/.test(S.edges[k].cls)) S.edges[k].cls += ' dead';
            for (let k = r0; k < S.returns.length; k++) S.returns[k].dead = true;
          }
          prev = p.y + p.b.h;
        });
        E('seq:' + block.id + ':end', `M${ox},${oy + prev} V${oy + h}`, 'spine' + (open ? '' : ' dead'));
        S.inserts.push({ b: block.id, i: parts.length, x: ox, y: oy + (prev + h) / 2 + (parts.length ? 1 : 0) });
      },
    };
  }
  function LIf(s) {
    // One rule for every gate: "yes" swings right. Without a "no" path, no carries straight on down the spine.
    // With one (a fork), no swings left. A path that does not leave through the wall comes back to the spine.
    const u = K.u;
    const g = opBox(s, { kind: 'if', r: K.GR, gate: true }, [[s.test, 'test']]);
    const T = LB(s.then), EL = s.else ? LB(s.else) : null;
    const stag = !!EL && escapes(s.else, 0);   // an exit on the "no" path must run right: start that path below the "yes" path
    const cy = g.ry, rowH = g.h, GR = K.GR;
    const TX = Math.max(K.COL, T.L + K.PADC);
    const y1 = rowH + (EL ? 30 : 16) * u;
    const yOut = cy + GR + 8 * u;                 // where the "no" path leaves, past its hollow bubble
    let h, L = g.rx, EX = 0, yE = y1, yM = 0;
    const R = TX + T.R;
    if (!EL) h = y1 + T.h + 24 * u;
    else {
      EX = Math.max(K.COL, EL.R + K.PADC);
      yE = stag ? y1 + T.h + 14 * u : y1;
      yM = Math.max(y1 + T.h, yE + EL.h); h = yM + 24 * u; L = Math.max(L, EX + EL.L);
    }
    return {
      L, R, h, endOpen: T.endOpen || (EL ? EL.endOpen : true), emit(ox, oy) {
        E('t:' + s.id, `M${ox},${oy} V${oy + cy}`, 'spine');
        g.emit(ox - g.rx, oy);
        S.marks.push({ kind: 'bubble', x: ox, y: oy + cy + GR + 4 * u });
        E('then:' + s.id, elbow(ox + GR, oy + cy, ox + TX, oy + y1), 'spine');
        T.emit(ox + TX, oy + y1);
        const yb = oy + y1 + T.h;
        if (!EL) {
          E('else:' + s.id, `M${ox},${oy + yOut} V${oy + h}`, 'spine');
          if (T.endOpen) E('thenout:' + s.id, merge(ox + TX, yb, yb, ox, oy + h), 'spine');
        } else {
          const ye = oy + yE, yC = Math.max(oy + yOut, oy + rowH + 2 * u, ye - 28 * u), m = (yC + ye) / 2;
          E('else:' + s.id, `M${ox},${oy + yOut} V${yC} C${ox},${m + 6 * u} ${ox - EX},${m - 6 * u} ${ox - EX},${ye}`, 'spine');
          EL.emit(ox - EX, ye);
          if (T.endOpen) E('thenout:' + s.id, merge(ox + TX, yb, oy + yM, ox, oy + h), 'spine');
          if (EL.endOpen) E('elseout:' + s.id, merge(ox - EX, ye + EL.h, oy + yM, ox, oy + h), 'spine');
        }
      },
    };
  }
  function LLoop(s) {
    const u = K.u, isFor = s.type === 'For', isOf = s.type === 'ForOf';
    const I = isFor && s.init ? LS(s.init) : null;
    const U = isFor && s.update ? LS(s.update) : null;
    const head = isOf ? [[s.iter, 'iter']] : s.test ? [[s.test, 'test']] : [];
    const GR = K.GR + 1 * u;
    const g = opBox(s, { kind: isOf ? 'forof' : isFor ? 'for' : 'while', r: GR, gate: true }, head);
    const B = LB(s.body);
    const brk = hasBreak(s.body);
    const y0 = I ? I.h + K.SG : 0;
    const mY = y0 + 8 * u, gy = y0 + 20 * u, cy = gy + g.ry;
    const varH = isOf && !K.skel ? 28 : 0;
    const y1 = gy + g.h + 16 * u + varH;
    const BX = Math.max(K.COL, B.L + K.PADC, U ? U.L + K.PADC : 0);
    const yB = y1 + B.h, yU = U ? yB + 16 * u : yB, yb = U ? yU + U.h : yB;
    const bodyR = Math.max(B.R, U ? U.R : 0, isOf && O.labels && !K.skel ? 18 + tw(s.name) : 0);
    const CLX = BX + bodyR + 14 * u, RLX = U ? CLX + 14 * u : BX + bodyR + 16 * u, BRX = RLX + 12 * u;
    const hb = yb + (brk ? 42 : 28) * u;
    const forever = (s.type === 'While' && s.test.type === 'Bool' && s.test.value === true) || (isFor && !s.test);
    return {
      L: Math.max(g.rx, I ? I.L : 0), R: (brk ? BRX : RLX) + 8 * u, h: hb, endOpen: !forever || brk, emit(ox, oy) {
        if (I) { I.emit(ox, oy); E('li:' + s.id, `M${ox},${oy + I.h} V${oy + y0}`, 'spine'); }
        E('t:' + s.id, `M${ox},${oy + y0} V${oy + cy}`, 'spine');
        g.emit(ox - g.rx, oy + gy);
        S.marks.push({ kind: 'merge', x: ox, y: oy + mY });
        if (!forever || brk) S.marks.push({ kind: 'bubble', x: ox, y: oy + cy + GR + 4 * u });
        E('body:' + s.id, elbow(ox + GR, oy + cy, ox + BX, oy + y1), 'spine');
        if (isOf && !K.skel) S.nodes.push({ id: s.id + ':var', sel: s.id, kind: 'itervar', name: s.name, sealed: s.kind === 'const', shadow: O.res ? O.res.variant.get(s.id + ':var') || 0 : 0, x: ox + BX, y: oy + gy + g.h + 16 + 10, r: 10, label: O.labels ? s.name : '', side: true });
        loops.push({ ox, hb: oy + hb, BRX: ox + BRX, RLX: ox + RLX, CLX: ox + CLX, BX: ox + BX, yU: oy + yU, upd: !!U });
        B.emit(ox + BX, oy + y1);
        loops.pop();
        if (U) { E('tu:' + s.id, `M${ox + BX},${oy + yB} V${oy + yU}`, 'spine'); U.emit(ox + BX, oy + yU); }
        const r = 10 * u, bx = ox + BX, rl = ox + RLX, bot = oy + yb, top = oy + mY;
        E('back:' + s.id, `M${bx},${bot} V${bot + 6 * u} Q${bx},${bot + 16 * u} ${bx + r},${bot + 16 * u} H${rl - r} Q${rl},${bot + 16 * u} ${rl},${bot + 6 * u} V${top + r} Q${rl},${top} ${rl - r},${top} H${ox + r} Q${ox},${top} ${ox},${top + r}`, 'spine back');
        S.marks.push({ kind: 'up', x: rl, y: (bot + top) / 2 });
        if (!forever) E('exit:' + s.id, `M${ox},${oy + cy + GR + 8 * u} V${oy + hb}`, 'spine');   // a ring with no question has no "no" way out
        S.loops[s.id] = { x: rl, y0: bot, y1: top + 16 * u };
      },
    };
  }

  // ---------------------------------------------------------------- the wall: an outline that follows the contents
  function bounds(d) {
    const out = [], re = /([MHVQCL])|(-?\d*\.?\d+(?:e-?\d+)?)/g;
    let m, cmd = '', nums = [], x = 0, y = 0;
    const flush = () => {
      const n = nums; nums = [];
      if (!cmd || !n.length) return;
      if (cmd === 'M') { x = n[0]; y = n[1]; }
      else if (cmd === 'H') { out.push([Math.min(x, n[0]), y, Math.max(x, n[0]), y]); x = n[0]; }
      else if (cmd === 'V') { out.push([x, Math.min(y, n[0]), x, Math.max(y, n[0])]); y = n[0]; }
      else {
        let x0 = x, x1 = x, y0 = y, y1 = y;
        for (let i = 0; i + 1 < n.length; i += 2) { x0 = Math.min(x0, n[i]); x1 = Math.max(x1, n[i]); y0 = Math.min(y0, n[i + 1]); y1 = Math.max(y1, n[i + 1]); }
        out.push([x0, y0, x1, y1]); x = n[n.length - 2]; y = n[n.length - 1];
      }
    };
    while ((m = re.exec(d))) { if (m[1]) { flush(); cmd = m[1]; } else nums.push(+m[2]); }
    flush();
    return out;
  }
  function contour(boxes, top, bottom, u) {
    const bh = 16 * u, n = Math.max(1, Math.ceil((bottom - top) / bh)), q = 14 * u;
    const lo = new Array(n).fill(0), hi = new Array(n).fill(0);
    for (const [x0, y0, x1, y1] of boxes) {
      const a = Math.max(0, Math.floor((y0 - top) / bh)), b = Math.min(n - 1, Math.floor((y1 - top) / bh));
      for (let i = a; i <= b; i++) { if (x0 < lo[i]) lo[i] = x0; if (x1 > hi[i]) hi[i] = x1; }
    }
    const W = 2, L = [], Rr = [];
    for (let i = 0; i < n; i++) {
      let a = Infinity, b = -Infinity;
      for (let j = Math.max(0, i - W); j <= Math.min(n - 1, i + W); j++) { a = Math.min(a, lo[j]); b = Math.max(b, hi[j]); }
      L.push(Math.floor((a - 26 * u) / q) * q); Rr.push(Math.ceil((b + 34 * u) / q) * q);
    }
    const pts = [[L[0], top], [Rr[0], top]];
    for (let i = 1; i < n; i++) if (Rr[i] !== Rr[i - 1]) { const y = top + i * bh; pts.push([Rr[i - 1], y], [Rr[i], y]); }
    pts.push([Rr[n - 1], bottom], [L[n - 1], bottom]);
    for (let i = n - 1; i >= 1; i--) if (L[i] !== L[i - 1]) { const y = top + i * bh; pts.push([L[i], y], [L[i - 1], y]); }
    let d = '';
    // Accumulate the area centroid while generating the wall. Eight chords
    // per rounded corner avoid querying path length on the live SVG.
    let area = 0, mx = 0, my = 0, first, prev;
    function point(x, y) {
      if (prev) {
        const a = prev[0] * y - prev[1] * x;
        area += a;
        mx += (prev[0] + x) * a;
        my += (prev[1] + y) * a;
      }
      prev = [x, y];
      first ||= prev;
    }
    const k = pts.length, R0 = 13 * u;
    for (let i = 0; i < k; i++) {
      const P = pts[i], A = pts[(i + k - 1) % k], Bq = pts[(i + 1) % k];
      const la = Math.hypot(A[0] - P[0], A[1] - P[1]), lb = Math.hypot(Bq[0] - P[0], Bq[1] - P[1]);
      const r = Math.min(R0, la / 2, lb / 2);
      const p1 = [P[0] + (A[0] - P[0]) / (la || 1) * r, P[1] + (A[1] - P[1]) / (la || 1) * r];
      const p2 = [P[0] + (Bq[0] - P[0]) / (lb || 1) * r, P[1] + (Bq[1] - P[1]) / (lb || 1) * r];
      if (!K.skel) {
        for (let j = 0; j <= 8; j++) {
          const a = (8-j)**2, b = 2*j*(8-j), c = j*j;
          point((a*p1[0]+b*P[0]+c*p2[0])/64, (a*p1[1]+b*P[1]+c*p2[1])/64);
        }
      }
      d += (i ? 'L' : 'M') + p1[0].toFixed(1) + ',' + p1[1].toFixed(1) + ' Q' + P[0].toFixed(1) + ',' + P[1].toFixed(1) + ' ' + p2[0].toFixed(1) + ',' + p2[1].toFixed(1) + ' ';
    }
    if (first) point(...first);
    const center = area ? [mx/(3*area), my/(3*area)] : null;
    return { d: d + 'Z', center, minX: Math.min.apply(null, L), maxX: Math.max.apply(null, Rr), rightAt: (y) => Rr[Math.max(0, Math.min(n - 1, Math.floor((y - top) / bh)))] };
  }

  // ---------------------------------------------------------------- a whole shape
  CG.layout = function (fn, o) {
    O = o || {}; K = O.skeleton ? SKEL : FULL; loops = [];
    S = { nodes: [], edges: [], inserts: [], marks: [], returns: [], loops: {}, alias: {} };
    const u = K.u, B = LB(fn.body);
    B.emit(0, 0);
    const top = -46 * u, n = fn.params.length;
    let px = 26 * u;
    const inlets = fn.params.map((p) => { const wd = Math.max(30, O.labels && !K.skel ? tw(p) + 8 : 0) * (K.skel ? u : 1); const x = px + wd / 2; px += wd + 4 * u; return { p, x }; });
    const bottom = B.h + 28 * u;
    E('entry:' + fn.id, `M0,${top} V0`, 'spine');
    S.marks.push({ kind: 'entry', x: 0, y: top });
    inlets.forEach((q, i) => S.nodes.push({ id: fn.id + ':p' + i, sel: fn.id + ':p' + i, kind: K.skel ? 'dot' : 'param', name: q.p, x: q.x, y: top, r: K.skel ? 2.5 : 12, label: O.labels && !K.skel ? q.p : '', above: true }));
    // The wall hugs what is inside it, so every program grows its own outline.
    const boxes = [[-14 * u, top, Math.max(14 * u, px), 0], [-10 * u, B.h, 10 * u, bottom]];
    for (const e of S.edges) for (const b of bounds(e.d)) boxes.push(b);
    for (const nd of S.nodes) { const hw = Math.max(nd.r, (nd.w || 0) / 2, nd.label && !nd.side ? tw(nd.label) / 2 : 0); boxes.push([nd.x - hw, nd.y - nd.r, nd.x + hw + (nd.side && nd.label ? tw(nd.label) + 8 : 0), nd.y + nd.r + (nd.label && !nd.side && !nd.above ? 12 : 0)]); }
    const wall = contour(boxes, top, bottom, u);
    for (const r of S.returns) {
      const wx = wall.rightAt(r.y);
      E('ret:' + r.id, `M${r.x},${r.y} H${wx}`, 'exit' + (r.val ? ' carry' : '') + (r.dead ? ' dead' : ''));
      S.nodes.push({ id: 'port:' + r.id, sel: r.id, kind: 'port', x: wx, y: r.y, r: K.skel ? 3 : 9, val: r.val, dead: !!r.dead });
    }
    if (B.endOpen) {
      E('fall:' + fn.id, `M0,${B.h} V${bottom}`, 'spine');
      S.nodes.push({ id: 'port:fall:' + fn.id, sel: null, kind: 'portfall', x: 0, y: bottom, r: K.skel ? 3 : 9 });
    }
    S.hull = { d: wall.d, center: wall.center };
    const padL = (K.skel ? 6 : 26) * u, padR = (K.skel ? 6 : 96) * u, padT = (K.skel ? 6 : 40) * u, padB = (K.skel ? 6 : 34) * u;
    S.box = { x: wall.minX - padL, y: top - padT, w: wall.maxX - wall.minX + padL + padR, h: bottom - top + padT + padB };
    return S;
  };
})();
