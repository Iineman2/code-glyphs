// Code Glyphs · core: the program tree, JavaScript -> tree (parse), tree -> JavaScript (gen).
(function () {
  'use strict';
  const CG = (window.CG = window.CG || {});
  let seq = 1;
  CG.uid = () => 'n' + seq++;
  const N = (type, props) => Object.assign({ type, id: CG.uid() }, props);
  CG.N = N;
  CG.hole = (role) => N('Hole', { role: role || 'expr' });
  CG.block = (body) => N('Block', { body: body || [] });

  const FIELDS = {
    Program: ['functions'], Function: ['body'], Block: ['body'], Let: ['init'], Assign: ['target', 'value'],
    ExprStmt: ['expr'], If: ['test', 'then', 'else'], While: ['test', 'body'], ForOf: ['iter', 'body'],
    For: ['init', 'test', 'update', 'body'], Return: ['value'], Member: ['object'], Index: ['object', 'index'],
    Call: ['callee', 'args'], Unary: ['arg'], Binary: ['left', 'right'], Cond: ['test', 'then', 'else'],
    Array: ['items'], Object: ['props'], Prop: ['value'],
  };
  CG.FIELDS = FIELDS;
  CG.STATEMENTS = new Set(['Let', 'Assign', 'ExprStmt', 'If', 'While', 'ForOf', 'For', 'Return', 'Break', 'Continue']);

  // walk(node, visit(node, parent, key, index))
  CG.walk = function walk(node, visit, parent, key, index) {
    if (!node || typeof node !== 'object') return;
    visit(node, parent || null, key || null, index == null ? null : index);
    for (const f of FIELDS[node.type] || []) {
      const v = node[f];
      if (Array.isArray(v)) v.slice().forEach((c, i) => walk(c, visit, node, f, i));
      else if (v) walk(v, visit, node, f, null);
    }
  };
  CG.index = function (root) {
    const m = new Map();
    CG.walk(root, (node, parent, key, idx) => m.set(node.id, { node, parent, key, idx }));
    return m;
  };
  CG.syncIds = function (root) {
    CG.walk(root, (n) => { const k = +String(n.id).slice(1); if (k >= seq) seq = k + 1; });
  };
  CG.reId = function (root) { CG.walk(root, (n) => { n.id = CG.uid(); }); return root; };

  // ------------------------------------------------------------------ tokenizer
  const PUNCT = ['===', '!==', '==', '!=', '<=', '>=', '&&', '||', '+=', '-=', '*=', '/=', '++', '--',
    '(', ')', '{', '}', '[', ']', ';', ',', '.', '<', '>', '+', '-', '*', '/', '%', '!', '=', '?', ':'];
  const RESERVED = new Set(['function', 'if', 'else', 'while', 'for', 'return', 'break', 'continue', 'const', 'let',
    'var', 'true', 'false', 'null', 'undefined', 'new', 'typeof', 'class', 'switch', 'try', 'throw', 'async', 'await', 'this', 'do', 'in', 'of', 'delete', 'void', 'yield', 'case', 'default', 'catch', 'finally', 'import', 'export', 'super', 'instanceof', 'with', 'enum',
    'interface', 'implements', 'package', 'private', 'protected', 'public', 'static', 'eval', 'arguments', 'debugger', 'extends']);
  CG.RESERVED = RESERVED;
  // Parts no shape may read, write or call: they lead from ordinary values to JavaScript's own machinery (the Function
  // maker that turns text into code, and the prototypes every value shares). The interpreter refuses them while running.
  const SEALED = CG.SEALED = new Set(['constructor', '__proto__', 'prototype', 'getPrototypeOf', 'setPrototypeOf', 'getOwnPropertyDescriptor',
    'getOwnPropertyDescriptors', 'defineProperty', 'defineProperties', '__defineGetter__', '__defineSetter__', '__lookupGetter__', '__lookupSetter__']);
  const lineOf = (src, pos) => src.slice(0, pos).split('\n').length;

  function tokenize(src) {
    const toks = []; let i = 0, nl = false; const n = src.length;
    const push = (t) => { t.nl = nl; nl = false; toks.push(t); };
    const numRe = /(0[xX][0-9a-fA-F]+|0[bB][01]+|0[oO][0-7]+|\d+(\.\d*)?([eE][+-]?\d+)?|\.\d+([eE][+-]?\d+)?)/y, idRe = /[A-Za-z_$][\w$]*/y;
    const LT = /[\n\r\u2028\u2029]/;   // every character JavaScript treats as the end of a line
    const hex = (txt, at) => { if (!/^[0-9a-fA-F]+$/.test(txt)) throw new Error('Text has a broken \\ code (line ' + lineOf(src, at) + ')'); return parseInt(txt, 16); };
    while (i < n) {
      const c = src[i];
      if (/\s/.test(c)) { if (LT.test(c)) nl = true; i++; continue; }
      if (c === '/' && src[i + 1] === '/') { while (i < n && !LT.test(src[i])) i++; continue; }
      if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2), end = e + 2; if (e < 0) throw new Error('A /* note is never closed (line ' + lineOf(src, i) + ')'); if (LT.test(src.slice(i, end))) nl = true; i = end; continue; }
      numRe.lastIndex = i;
      const nm = (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) && numRe.exec(src);
      if (nm) {
        // a number is taken whole or refused: reading only its first digits would change the program
        if (/[\w$]/.test(src[i + nm[0].length] || '') || /^0\d/.test(nm[0])) throw new Error('This way of writing a number is not supported (line ' + lineOf(src, i) + ')');
        push({ t: 'num', v: nm[0], pos: i }); i += nm[0].length; continue;
      }
      if (c === '"' || c === "'" || c === '`') {
        let j = i + 1, out = '';
        while (j < n && src[j] !== c) {
          if (src[j] === '\\') {
            const e = src[j + 1];
            const map = { n: '\n', t: '\t', r: '\r', '0': '\0' };
            if (e === 'u' && src[j + 2] === '{') { const z = src.indexOf('}', j), cp = hex(z < 0 ? '' : src.slice(j + 3, z), j); if (cp > 0x10ffff) hex('', j); out += String.fromCodePoint(cp); j = z + 1; continue; }
            if (e === 'u') { const h = src.substr(j + 2, 4); if (h.length < 4) hex('', j); out += String.fromCharCode(hex(h, j)); j += 6; continue; }
            if (e === 'x') { const h = src.substr(j + 2, 2); if (h.length < 2) hex('', j); out += String.fromCharCode(hex(h, j)); j += 4; continue; }
            if (e === '\r' && src[j + 2] === '\n') { j += 3; continue; }
            if (e !== undefined && LT.test(e)) { j += 2; continue; }
            if (/[1-9]/.test(e || '') || (e === '0' && /\d/.test(src[j + 2] || ''))) hex('', j);   // old-style number codes are an error in JavaScript too
            if (e === 'b' || e === 'f' || e === 'v') { out += { b: '\b', f: '\f', v: '\v' }[e]; j += 2; continue; }
            out += e in map ? map[e] : e; j += 2; continue;
          }
          if (c === '`' && src[j] === '$' && src[j + 1] === '{') throw new Error('Template strings with ${} are not supported yet (line ' + lineOf(src, i) + ')');
          if (c !== '`' && (src[j] === '\n' || src[j] === '\r')) break;
          if (src[j] === '\r') { out += '\n'; j += src[j + 1] === '\n' ? 2 : 1; continue; }   // inside backticks JavaScript reads every line end as one line feed
          out += src[j++];
        }
        if (j >= n || src[j] !== c) throw new Error('Text is missing its closing quote (line ' + lineOf(src, i) + ')');
        push({ t: 'str', v: out, pos: i }); i = j + 1; continue;
      }
      idRe.lastIndex = i;
      const im = idRe.exec(src);
      if (im) { push({ t: 'id', v: im[0], pos: i }); i += im[0].length; continue; }
      const p = PUNCT.find((q) => src.startsWith(q, i));
      if (!p) throw new Error('Unexpected "' + c + '" (line ' + lineOf(src, i) + ')');
      push({ t: 'p', v: p, pos: i }); i += p.length;
    }
    push({ t: 'eof', v: '', pos: n });
    return toks;
  }

  // ------------------------------------------------------------------ parser
  const BP = { '||': 2, '&&': 3, '===': 4, '!==': 4, '==': 4, '!=': 4, '<': 5, '>': 5, '<=': 5, '>=': 5, '+': 6, '-': 6, '*': 7, '/': 7, '%': 7 };
  const ASSIGN = new Set(['=', '+=', '-=', '*=', '/=']);

  CG.parse = function (src) {
    const toks = tokenize(src); let p = 0;
    const peek = (o) => toks[Math.min(p + (o || 0), toks.length - 1)];
    const fail = (msg, t) => { throw new Error(msg + ' (line ' + lineOf(src, (t || peek()).pos) + ')'); };
    const isP = (v, o) => peek(o).t === 'p' && peek(o).v === v;
    const isK = (v, o) => peek(o).t === 'id' && peek(o).v === v;
    const eatP = (v) => (isP(v) ? (p++, true) : false);
    const eatK = (v) => (isK(v) ? (p++, true) : false);
    const needP = (v) => { if (!eatP(v)) fail('Expected "' + v + '" but found "' + (peek().v || 'end of code') + '"'); };
    // a statement ends at ";", at "}", at the end of the code, or where a new line starts
    const endStmt = () => { if (eatP(';') || isP('}') || peek().t === 'eof' || peek().nl) return; fail('Expected ";" before "' + peek().v + '"'); };
    const ident = () => { const t = peek(); if (t.t !== 'id' || RESERVED.has(t.v)) fail('Expected a name'); p++; return t.v; };

    function parseProgram() {
      const functions = [];
      while (peek().t !== 'eof') {
        eatK('export');
        if (!eatK('function')) fail('Each shape starts with "function name(...) {"');
        const name = ident(); needP('(');
        const params = [];
        while (!isP(')')) { params.push(ident()); if (!eatP(',')) break; }
        needP(')');
        if (functions.some((f) => f.name === name)) fail('Two shapes cannot share the name "' + name + '"');
        if (new Set(params).size !== params.length) fail('Two inlets cannot share a name');
        functions.push(N('Function', { name, params, body: parseBlock() }));
      }
      if (!functions.length) fail('Write at least one function');
      return N('Program', { functions });
    }
    function parseBlock() {
      if (!isP('{')) return CG.block([parseStatement()]);
      needP('{'); const body = [];
      while (!isP('}')) { if (peek().t === 'eof') fail('Missing "}"'); if (eatP(';')) continue; body.push(parseStatement()); }
      needP('}');
      return CG.block(body);
    }
    function parseLet() {
      const kw = peek().v;
      if (kw === 'var') fail('"var" has no stroke: it is not kept inside its block. Use let or const');
      p++;
      const name = ident();
      if (isP(',')) fail('Declare one name per line');
      const init = eatP('=') ? parseExpr(0) : N('Undef', {});
      return N('Let', { kind: kw === 'const' ? 'const' : 'let', name, init });
    }
    function validTarget(e) {
      if (e.type === 'Ident' || e.type === 'Hole') return true;
      if (e.type === 'Member' || e.type === 'Index') return validTarget(e.object);
      return false;
    }
    function parseSimple() {
      const start = peek();
      if (start.t === 'p' && (start.v === '++' || start.v === '--')) {   // ++x on its own does what x++ does
        p++; const target = parsePostfix();
        if (!validTarget(target)) fail('This cannot be written to', start);
        return N('Assign', { target, op: start.v, value: null });
      }
      const e = parseExpr(0);
      const t = peek();
      if (t.t === 'p' && ASSIGN.has(t.v)) {
        if (!validTarget(e)) fail('This cannot be written to', start);
        p++;
        return N('Assign', { target: e, op: t.v, value: parseExpr(0) });
      }
      if (t.t === 'p' && (t.v === '++' || t.v === '--') && !t.nl) {   // on a new line, ++ belongs to what follows
        if (!validTarget(e)) fail('This cannot be written to', start);
        p++;
        return N('Assign', { target: e, op: t.v, value: null });
      }
      return N('ExprStmt', { expr: e });
    }
    function parseStatement() {
      const t = peek();
      if (t.t === 'p' && t.v === '{') fail('A bare { } block is not supported');
      if (t.t === 'id') {
        if (t.v === 'const' || t.v === 'let' || t.v === 'var') { const s = parseLet(); endStmt(); return s; }
        if (t.v === 'if') {
          p++; needP('('); const test = parseExpr(0); needP(')');
          const then = parseBlock();
          const els = eatK('else') ? parseBlock() : null;
          return N('If', { test, then, else: els });
        }
        if (t.v === 'while') { p++; needP('('); const test = parseExpr(0); needP(')'); return N('While', { test, body: parseBlock() }); }
        if (t.v === 'for') {
          p++; needP('(');
          if ((isK('const') || isK('let')) && peek(1).t === 'id' && isK('of', 2)) {
            const kind = peek().v; p++; const name = ident(); p++;
            const iter = parseExpr(0); needP(')');
            return N('ForOf', { kind, name, iter, body: parseBlock() });
          }
          let init = null, test = null, update = null;
          if (!isP(';')) init = isK('const') || isK('let') || isK('var') ? parseLet() : parseSimple();
          needP(';');
          if (!isP(';')) test = parseExpr(0);
          needP(';');
          if (!isP(')')) update = parseSimple();
          needP(')');
          return N('For', { init, test, update, body: parseBlock() });
        }
        if (t.v === 'return') {
          p++;
          const value = isP(';') || isP('}') || peek().t === 'eof' || peek().nl ? null : parseExpr(0);
          endStmt();
          return N('Return', { value });
        }
        if (t.v === 'break') { p++; endStmt(); return N('Break', {}); }
        if (t.v === 'continue') { p++; endStmt(); return N('Continue', {}); }
        if (t.v === 'function') fail('Write nested functions as separate shapes');
        if (['new', 'typeof', 'class', 'switch', 'try', 'throw', 'async', 'await', 'do', 'delete', 'import', 'export', 'with'].includes(t.v)) fail('"' + t.v + '" has no stroke yet');
      }
      const s = parseSimple(); endStmt(); return s;
    }
    function parseExpr(min) {
      let left = parseUnary();
      for (;;) {
        const t = peek();
        if (t.t !== 'p') break;
        if (t.v === '?' && min < 1) {
          p++; const then = parseExpr(0); needP(':'); const els = parseExpr(0);
          left = N('Cond', { test: left, then, else: els }); continue;
        }
        const bp = BP[t.v];
        if (!bp || bp <= min) break;
        p++;
        left = N('Binary', { op: t.v, left, right: parseExpr(bp) });
      }
      return left;
    }
    function parseUnary() {
      if (isP('!') || isP('-')) { const op = peek().v; p++; return N('Unary', { op, arg: parseUnary() }); }
      if (isP('+')) fail('Unary plus has no stroke yet');
      return parsePostfix();
    }
    function parsePostfix() {
      let e = parsePrimary();
      for (;;) {
        if (eatP('.')) { const t = peek(); if (t.t !== 'id') fail('Expected a property name'); p++; e = N('Member', { object: e, prop: t.v }); }
        else if (eatP('[')) { const index = parseExpr(0); needP(']'); e = N('Index', { object: e, index }); }
        else if (eatP('(')) {
          const args = [];
          while (!isP(')')) { args.push(parseExpr(0)); if (!eatP(',')) break; }
          needP(')');
          e = N('Call', { callee: e, args });
        } else break;
      }
      return e;
    }
    function parsePrimary() {
      const t = peek();
      if (t.t === 'num') { p++; return N('Num', { value: Number(t.v), raw: t.v }); }
      if (t.t === 'str') { p++; return N('Str', { value: t.v }); }
      if (t.t === 'id') {
        if (t.v === 'true' || t.v === 'false') { p++; return N('Bool', { value: t.v === 'true' }); }
        if (t.v === 'null') { p++; return N('Null', {}); }
        if (t.v === 'undefined') { p++; return N('Undef', {}); }
        if (t.v === '__') { p++; return CG.hole(); }
        if (RESERVED.has(t.v)) fail(['this', 'new', 'typeof', 'await', 'function'].includes(t.v) ? '"' + t.v + '" has no stroke yet' : '"' + t.v + '" cannot be used here');
        p++; return N('Ident', { name: t.v });
      }
      if (eatP('(')) { const e = parseExpr(0); needP(')'); return e; }
      if (eatP('[')) {
        const items = [];
        while (!isP(']')) { items.push(parseExpr(0)); if (!eatP(',')) break; }
        needP(']');
        return N('Array', { items });
      }
      if (eatP('{')) {
        const props = [];
        while (!isP('}')) {
          const k = peek(); if (k.t !== 'id' && k.t !== 'str') fail('Expected a property name'); p++;
          needP(':');
          props.push(N('Prop', { key: k.v, value: parseExpr(0) }));
          if (!eatP(',')) break;
        }
        needP('}');
        return N('Object', { props });
      }
      fail('Unexpected "' + (t.v || 'end of code') + '"');
    }
    const prog = parseProgram(), bad = CG.declError(prog);
    if (bad) throw new Error(bad);
    return prog;
  };
  // value(text): a typed Run value, read as plain data and never run as code. Numbers, text, true/false, null, undefined,
  // lists and { part: value } objects; anything else (a call, a mark, a combiner) is refused.
  CG.value = function (text) {
    if (!/\S/.test(text)) return undefined;
    let ret;
    try {
      const fns = CG.parse('function v() {\nreturn (\n' + text + '\n);\n}\n').functions, body = fns[0].body.body;
      if (fns.length !== 1 || body.length !== 1 || body[0].type !== 'Return' || !body[0].value) throw new Error('Expected one value');
      ret = body[0].value;
    } catch (e) { throw new Error(String(e.message).replace(/ \(line \d+\)/, '')); }
    const no = (what) => { throw new Error(what + ' is not a plain value. Use numbers, text, true or false, null, lists [ ] and { part: value }'); };
    return (function build(e) {
      switch (e.type) {
        case 'Num': case 'Str': case 'Bool': return e.value;
        case 'Null': return null;
        case 'Undef': return undefined;
        case 'Ident': return e.name === 'Infinity' ? Infinity : e.name === 'NaN' ? NaN : no('"' + e.name + '"');
        case 'Unary': if (e.op === '-' && (e.arg.type === 'Num' || (e.arg.type === 'Ident' && e.arg.name === 'Infinity'))) return -build(e.arg); return no('"' + CG.genExpr(e) + '"');
        case 'Array': return e.items.map(build);
        // a part such as "__proto__" is refused, and every part is made as the object's own data (never through a setter),
        // so a typed value can never reach or change what all objects share
        case 'Object': { const o = {}; for (const q of e.props) { const k = String(q.key); if (SEALED.has(k)) no('The part "' + k + '"'); Object.defineProperty(o, k, { value: build(q.value), writable: true, enumerable: true, configurable: true }); } return o; }
      }
      return no('"' + CG.genExpr(e) + '"');
    })(ret);
  };

  // ------------------------------------------------------------------ generator
  const PREC = (e) => {
    switch (e.type) {
      case 'Cond': return 1;
      case 'Binary': return BP[e.op];
      case 'Unary': return 8;
      case 'Num': return e.raw[0] === '-' ? 8 : 10;
      case 'Member': case 'Index': case 'Call': return 9;
      default: return 10;
    }
  };
  function ge(e, min) {
    if (!e) return '__';
    const s = raw(e);
    return PREC(e) < (min || 0) ? '(' + s + ')' : s;
  }
  function raw(e) {
    switch (e.type) {
      case 'Hole': return '__';
      case 'Num': return e.raw;
      case 'Str': return JSON.stringify(e.value);
      case 'Bool': return String(e.value);
      case 'Null': return 'null';
      case 'Undef': return 'undefined';
      case 'Ident': return e.name;
      case 'Member': return ge(e.object, e.object.type === 'Num' ? 11 : 9) + '.' + e.prop;
      case 'Index': return ge(e.object, 9) + '[' + ge(e.index, 0) + ']';
      case 'Call': return ge(e.callee, 9) + '(' + e.args.map((a) => ge(a, 0)).join(', ') + ')';
      case 'Unary': return e.op + (e.arg.type === 'Unary' || (e.arg.type === 'Num' && e.arg.raw[0] === '-') ? '(' + raw(e.arg) + ')' : ge(e.arg, 8));
      case 'Binary': { const p = BP[e.op]; return ge(e.left, p) + ' ' + e.op + ' ' + ge(e.right, p + 1); }
      case 'Cond': return ge(e.test, 2) + ' ? ' + ge(e.then, 1) + ' : ' + ge(e.else, 1);
      case 'Array': return '[' + e.items.map((a) => ge(a, 0)).join(', ') + ']';
      case 'Object': return e.props.length ? '{ ' + e.props.map((q) => (/^[A-Za-z_$][\w$]*$/.test(q.key) ? q.key : JSON.stringify(q.key)) + ': ' + ge(q.value, 0)).join(', ') + ' }' : '{}';
    }
    return '__';
  }
  // a statement must not begin with "{": that would read as a block
  function leftmost(e) { for (;;) { const nx = e.type === 'Binary' ? e.left : e.type === 'Member' || e.type === 'Index' ? e.object : e.type === 'Call' ? e.callee : e.type === 'Cond' ? e.test : null; if (!nx) return e; e = nx; } }
  CG.genExpr = (e) => ge(e, 0);
  function simple(s) {
    switch (s.type) {
      case 'Let': return s.kind + ' ' + s.name + ' = ' + ge(s.init, 0);
      case 'Assign': return s.op === '++' || s.op === '--' ? ge(s.target, 9) + s.op : ge(s.target, 0) + ' ' + s.op + ' ' + ge(s.value, 0);
      case 'ExprStmt': return (leftmost(s.expr).type === 'Object' ? '(' + ge(s.expr, 0) + ')' : ge(s.expr, 0));
    }
    return '';
  }
  function gb(block, ind) { return '{\n' + block.body.map((s) => gs(s, ind + '  ')).join('') + ind + '}'; }
  function gs(s, ind) {
    switch (s.type) {
      case 'Let': case 'Assign': case 'ExprStmt': return ind + simple(s) + ';\n';
      case 'If': {
        let out = ind + 'if (' + ge(s.test, 0) + ') ' + gb(s.then, ind);
        let e = s.else;
        while (e) {
          if (e.body.length === 1 && e.body[0].type === 'If') {
            const k = e.body[0];
            out += ' else if (' + ge(k.test, 0) + ') ' + gb(k.then, ind); e = k.else;
          } else { out += ' else ' + gb(e, ind); e = null; }
        }
        return out + '\n';
      }
      case 'While': return ind + 'while (' + ge(s.test, 0) + ') ' + gb(s.body, ind) + '\n';
      case 'ForOf': return ind + 'for (' + s.kind + ' ' + s.name + ' of ' + ge(s.iter, 0) + ') ' + gb(s.body, ind) + '\n';
      case 'For': return ind + 'for (' + (s.init ? simple(s.init) : '') + '; ' + (s.test ? ge(s.test, 0) : '') + '; ' + (s.update ? simple(s.update) : '') + ') ' + gb(s.body, ind) + '\n';
      case 'Return': return ind + 'return' + (s.value ? ' ' + ge(s.value, 0) : '') + ';\n';
      case 'Break': return ind + 'break;\n';
      case 'Continue': return ind + 'continue;\n';
    }
    return '';
  }
  CG.genFunction = (f) => 'function ' + f.name + '(' + f.params.join(', ') + ') ' + gb(f.body, '') + '\n';
  CG.gen = (program) => program.functions.map(CG.genFunction).join('\n');
  CG.genNode = function (n) {
    if (!n) return '';
    if (n.type === 'Function') return 'function ' + n.name + '(' + n.params.join(', ') + ')';
    if (n.type === 'Prop') return n.key + ': ' + ge(n.value, 0);
    if (n.type === 'Block') return '{ … }';
    if (CG.STATEMENTS.has(n.type)) {
      if (n.type === 'If') return 'if (' + ge(n.test, 0) + ')';
      if (n.type === 'While') return 'while (' + ge(n.test, 0) + ')';
      if (n.type === 'ForOf') return 'for (' + n.kind + ' ' + n.name + ' of ' + ge(n.iter, 0) + ')';
      if (n.type === 'For') return 'for (' + (n.init ? simple(n.init) : '') + '; ' + (n.test ? ge(n.test, 0) : '') + '; ' + (n.update ? simple(n.update) : '') + ')';
      return gs(n, '').trim();
    }
    return ge(n, 0);
  };
  // resolve(fn): for every mark in a shape, the well it belongs to. Two wells may share a name (an inner one hides the
  // outer); `variant` numbers the wells of one name so they can be drawn apart, `bind` links each read to its well.
  // declError(program): the reason JavaScript would refuse these wells, or ''.
  CG.declError = function (prog) {
    let bad = '';
    const block = (b, taken) => {
      const seen = new Set(taken);
      for (const s of b.body) {
        if (s.type === 'Let') { if (seen.has(s.name)) bad = bad || 'The name "' + s.name + '" would have two wells in the same place'; seen.add(s.name); }
        if (s.type === 'If') { block(s.then, []); if (s.else) block(s.else, []); }
        if (s.type === 'While' || s.type === 'ForOf' || s.type === 'For') block(s.body, []);
      }
    };
    prog.functions.forEach((f) => block(f.body, f.params));
    return bad;
  };
  // reach(program, f): f and every shape it can end up using. A well that merely shares a shape's name does not count.
  CG.reach = function (prog, f) {
    const byName = {}; prog.functions.forEach((g) => { byName[g.name] = g; });
    const seen = new Set([f]), todo = [f];
    while (todo.length) {
      const g = todo.pop(), res = CG.resolve(g);
      CG.walk(g, (n) => { const h = n.type === 'Ident' && !res.bind.has(n.id) ? byName[n.name] : null; if (h && !seen.has(h)) { seen.add(h); todo.push(h); } });
    }
    return seen;
  };
  // every name a program uses, in a fixed order, so marks can be handed out the same way each time
  CG.names = function (prog) {
    const out = new Set();
    prog.functions.forEach((f) => { out.add(f.name); f.params.forEach((p) => out.add(p)); CG.walk(f, (n) => { if (n.type === 'Let' || n.type === 'ForOf' || n.type === 'Ident') out.add(n.name); else if (n.type === 'Member') out.add(n.prop); else if (n.type === 'Prop') out.add(n.key); }); });
    return [...out].sort();
  };
  CG.resolve = function (fn) {
    const variant = new Map(), bind = new Map(), counts = {};
    const declare = (scope, name, id) => { const v = counts[name] || 0; counts[name] = v + 1; scope.set(name, { v, id }); variant.set(id, v); };
    const root = new Map(); fn.params.forEach((p, i) => declare(root, p, fn.id + ':p' + i));
    const expr = (e, chain) => { CG.walk(e, (n) => { if (n.type !== 'Ident') return; for (const sc of chain) if (sc.has(n.name)) { const d = sc.get(n.name); variant.set(n.id, d.v); bind.set(n.id, d.id); return; } }); };
    function block(b, chain) { const sc = new Map(), ch = [sc].concat(chain); b.body.forEach((s) => { if (s.type === 'Let') declare(sc, s.name, s.id); }); b.body.forEach((s) => stmt(s, ch)); }
    function stmt(s, chain) {
      switch (s.type) {
        case 'Let': expr(s.init, chain); break;
        case 'Assign': expr(s.target, chain); if (s.value) expr(s.value, chain); break;
        case 'ExprStmt': expr(s.expr, chain); break;
        case 'Return': if (s.value) expr(s.value, chain); break;
        case 'If': expr(s.test, chain); block(s.then, chain); if (s.else) block(s.else, chain); break;
        case 'While': expr(s.test, chain); block(s.body, chain); break;
        case 'ForOf': { const sc = new Map(); declare(sc, s.name, s.id + ':var'); expr(s.iter, [sc].concat(chain)); block(s.body, [sc].concat(chain)); break; }
        case 'For': { const sc = new Map(), ch = [sc].concat(chain); if (s.init && s.init.type === 'Let') declare(sc, s.init.name, s.init.id); if (s.init) stmt(s.init, ch); if (s.test) expr(s.test, ch); if (s.update) stmt(s.update, ch); block(s.body, ch); break; }
      }
    }
    block(fn.body, [root]);
    return { variant, bind };
  };
  CG.hasHole = function (root) { let h = false; CG.walk(root, (n) => { if (n.type === 'Hole') h = true; }); return h; };
})();
