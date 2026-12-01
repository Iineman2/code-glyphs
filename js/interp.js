// Code Glyphs · interpreter: walks the program tree and records what happened, so the shape can replay it.
(function () {
  'use strict';
  const CG = window.CG;
  const EVENT_CAP = 6000;      // the start of a run is replayed in full up to here
  const TAIL = 300;            // and so is its end; a very long middle is skipped, and the replay says so

  class Env {
    constructor(parent) { this.vars = new Map(); this.parent = parent || null; }
    find(name) { for (let e = this; e; e = e.parent) if (e.vars.has(name)) return e.vars.get(name); return null; }
    declare(name, value, isConst, filled) { this.vars.set(name, { value, isConst: !!isConst, filled: filled !== false }); }
  }
  const GLOBALS = { Math, Number, String, Array, Object, JSON, Boolean, parseInt, parseFloat, isNaN, Infinity, NaN };
  // A shape works with values, never with the machinery behind them: a part named in CG.SEALED, or JavaScript's Function
  // maker itself, stops the run. Without this a shape (perhaps one opened from a link) could turn text into code.
  const part = (k) => {
    const key = (k !== null && typeof k === 'object') || typeof k === 'function' ? String(k) : k;   // worked out once, as JavaScript would
    if (typeof key === 'string' && CG.SEALED.has(key)) throw new Error('Shapes cannot use the part "' + key + '"');
    return key;
  };
  const plainValue = (v) => { if (v === Function) throw new Error('Shapes cannot use JavaScript\'s Function maker'); return v; };
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  // ---- What a shape may call: its own shapes, and the ready-made pieces of JavaScript below, each only on the kind of
  // value it is made for. RULE: piece -> { on: the kinds of value it may be called on ('any': it does not look),
  // cb: the places of arguments that are shapes it calls back, cut: arguments from this place on are dropped }.
  const RULE = new Map();
  const rule = (fn, on, more) => {
    const r = RULE.get(fn) || { on: new Set(), cb: [], cut: Infinity };
    r.on.add(on); if (more) { if (more.cb) r.cb = more.cb; if (more.cut != null) r.cut = more.cut; }
    RULE.set(fn, r);
  };
  const methods = (o, list) => { const out = new Set(); for (const k of list || Object.getOwnPropertyNames(o)) { if (CG.SEALED.has(k)) continue; const d = Object.getOwnPropertyDescriptor(o, k); if (d && typeof d.value === 'function' && d.value !== Function) out.add(k); } return out; };
  // list and text methods that call a shape back: [the shape's place, the place of a "this" for it, which is dropped]
  const CALLS_BACK = { array: { every: [0, 1], some: [0, 1], forEach: [0, 1], map: [0, 1], filter: [0, 1], find: [0, 1], findIndex: [0, 1],
    findLast: [0, 1], findLastIndex: [0, 1], flatMap: [0, 1], reduce: [0], reduceRight: [0], sort: [0], toSorted: [0] },
  string: { replace: [1], replaceAll: [1] } };
  const PROTO = { array: Array.prototype, string: String.prototype, number: Number.prototype, boolean: Boolean.prototype, object: Object.prototype };
  const OWN_METHODS = { array: methods(Array.prototype), string: methods(String.prototype), number: methods(Number.prototype), boolean: methods(Boolean.prototype),
    object: methods(Object.prototype, ['hasOwnProperty', 'propertyIsEnumerable', 'toString', 'toLocaleString', 'valueOf']) };
  for (const kind of Object.keys(PROTO)) for (const k of OWN_METHODS[kind]) {
    const cb = (CALLS_BACK[kind] || {})[k];
    rule(PROTO[kind][k], kind, cb && { cb: [cb[0]], cut: cb[1] });
    if (kind === 'object') for (const other of ['array', 'string', 'number', 'boolean']) rule(PROTO.object[k], other);   // hasOwnProperty and friends
  }
  // the methods a value may reach by inheritance: its own kind's, and the few of Object's above
  const INHERITED = {};
  for (const kind of Object.keys(PROTO)) INHERITED[kind] = new Set([...OWN_METHODS[kind], ...OWN_METHODS.object]);
  // the ready-made objects and makers, and the parts of them a shape may read
  const STATIC = new Map();
  const statics = (o, list) => { const s = new Set((list || Object.getOwnPropertyNames(o)).filter((k) => !CG.SEALED.has(k))); STATIC.set(o, s); for (const k of s) { const v = o[k]; if (typeof v === 'function' && v !== Function) rule(v, 'any'); } };
  statics(Math);
  statics(Number, ['isInteger', 'isFinite', 'isNaN', 'isSafeInteger', 'parseFloat', 'parseInt', 'EPSILON', 'MAX_SAFE_INTEGER', 'MIN_SAFE_INTEGER', 'MAX_VALUE', 'MIN_VALUE', 'POSITIVE_INFINITY', 'NEGATIVE_INFINITY', 'NaN']);
  statics(String, ['fromCharCode', 'fromCodePoint']); statics(Array, ['isArray', 'from', 'of']);
  statics(Object, ['keys', 'values', 'entries', 'fromEntries', 'is']); statics(JSON, ['parse', 'stringify']);
  for (const f of [Boolean, parseInt, parseFloat, isNaN]) statics(f, []);
  for (const f of [Number, String, Array, Boolean, Object, parseInt, parseFloat, isNaN]) rule(f, 'any');
  RULE.set(Array.from, { on: new Set(['maker']), cb: [1], cut: 2 }); RULE.set(Array.of, { on: new Set(['maker']), cb: [], cut: Infinity });
  RULE.set(JSON.parse, { on: new Set(['any']), cb: [1], cut: 2 }); RULE.set(JSON.stringify, { on: new Set(['any']), cb: [1], cut: 3 });
  const CALLABLE = { has: (f) => RULE.has(f) };

  // the kind of a value, as the rules above see it
  const kindOf = (v) => (v == null ? 'none' : Array.isArray(v) ? 'array' : typeof v === 'string' ? 'string' : typeof v === 'number' ? 'number'
    : typeof v === 'boolean' ? 'boolean' : STATIC.has(v) ? 'host' : typeof v === 'function' ? 'function' : 'object');
  const KIND_WORDS = { array: 'a list', string: 'text', number: 'a number', boolean: 'true or false', object: 'an object', maker: 'Array' };
  const onOk = (r, self) => r.on.has('any') || (r.on.has('maker') && (self === undefined || self === Array)) || r.on.has(kindOf(self));
  const isIndex = (k, n) => (typeof k === 'number' ? Number.isInteger(k) : typeof k === 'string' && /^(0|[1-9]\d*)$/.test(k)) && +k >= 0 && +k < n;
  const isArrayIndex = (k) => (typeof k === 'number' ? Number.isInteger(k) && k >= 0 && k < 0xffffffff : typeof k === 'string' && /^(0|[1-9]\d*)$/.test(k) && +k < 0xffffffff);
  // What a shape may read: the own data of its objects, the length and items of its lists and text, the methods allowed
  // above, and the listed parts of Math, Number, String, Array, Object and JSON. Whatever else JavaScript would find
  // (by inheritance, named fields on a list, or on a ready-made piece) is refused; a part that does not exist at all reads as undefined.
  function read(o, k) {
    const kind = kindOf(o);
    if (kind === 'host') { if (STATIC.get(o).has(k)) return o[k]; }
    else if (kind === 'string') { if (k === 'length' || isIndex(k, o.length)) return o[k]; }
    else if (kind === 'array') { if (k === 'length' || isIndex(k, o.length)) return o[k]; }
    else if (kind === 'object' && has(o, k)) { const d = Object.getOwnPropertyDescriptor(o, k); if (d && 'value' in d) return d.value; }
    const plainObj = kind === 'object' && Object.getPrototypeOf(o) === Object.prototype;
    if ((kind === 'array' || kind === 'string' || kind === 'number' || kind === 'boolean' || plainObj) && INHERITED[kind].has(k) && !has(Object(o), k)) return o[k];
    if (kind !== 'none' && k in Object(o)) throw new Error('Shapes cannot use the part "' + String(k) + '" here');
    return undefined;
  }
  // JavaScript calls these quietly when it turns a value into text or a number, so no shape may be put there
  const HOOKS = new Set(['toString', 'valueOf', 'toLocaleString', 'toJSON']);
  const hook = (k, v) => { if (typeof v === 'function' && HOOKS.has(k)) throw new Error('Shapes cannot put a shape in the part "' + k + '"'); };
  // JSON.parse and Object.fromEntries build objects from text and lists: what they give is rebuilt here as plain data,
  // under the same rules as an object a shape writes, so no hidden part ("__proto__" and the like) comes in through them.
  const put = (o, k, v) => { k = part(k); hook(k, v); Object.defineProperty(o, k, { value: v, writable: true, enumerable: true, configurable: true }); };
  function rebuild(v, deep) {
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) {
      if (!deep) return v;
      const arr = [];
      for (let i = 0; i < v.length; i++) arr.push(rebuild(v[i], true));
      return arr;
    }
    const o = {};
    for (const k of Object.getOwnPropertyNames(v)) { part(k); put(o, k, deep ? rebuild(v[k], true) : v[k]); }
    return o;
  }
  // the ready-made objects are shared with the editor itself, so a shape may read them but never change them
  const HOST = new Set(Object.values(GLOBALS).filter((v) => v && (typeof v === 'object' || typeof v === 'function')));
  const writable = (o, what) => { if (HOST.has(o) || CALLABLE.has(o) || typeof o === 'function') throw new Error('Shapes cannot change ' + what); };
  const writableKey = (o, k) => { if (Array.isArray(o) && k !== 'length' && !isArrayIndex(k)) throw new Error('Shapes can only set numbered slots or length on a list, not "' + String(k) + '"'); };

  // run(program, fnName, args) -> { events, result, error, steps }
  CG.run = function (program, fnName, args) {
    const events = [], tail = []; let depth = 0, steps = 0, late = 0;
    const fns = new Map(), calls = {};
    // Values are described at the moment they exist: a list that changes later must not rewrite its earlier tags.
    const emit = (ev) => {
      if (depth !== 0) return;
      if ('v' in ev) ev.s = CG.show(ev.v, true);
      if (events.length < EVENT_CAP) { events.push(ev); return; }
      late++; tail.push(ev); if (tail.length > TAIL) tail.shift();
    };
    const whole = () => { if (late > tail.length) events.push({ t: 'skip', n: late - tail.length }); for (const e of tail) events.push(e); return events; };
    const tick = () => { if (++steps > 300000) throw new Error('This ring never ends. Stopped after 300,000 steps'); };
    for (const f of program.functions) fns.set(f.name, (...a) => { calls[f.name] = (calls[f.name] || 0) + 1; depth++; try { return callFn(f, a); } finally { depth--; } });
    const own = new Set(fns.values());
    // every call a shape makes goes through here: its own shapes, or a ready-made piece on the kind of value it is made for.
    // A shape handed to a ready-made piece (a list's map, filter, sort, ...) is wrapped, so each call back comes here too
    // and counts as a step; a "this" for it is never passed on.
    function invoke(fn, self, a, what) {
      if (typeof fn !== 'function') throw new Error(what + ' is not something that can be called');
      if (own.has(fn)) return fn.apply(undefined, a);
      const r = RULE.get(fn);
      if (!r) throw new Error('Shapes cannot call ' + what);
      if (!onOk(r, self)) throw new Error(what + ' works only on ' + [...r.on].map((k) => KIND_WORDS[k]).join(' or ') + ', not on ' + CG.show(self));
      const args = a.slice(0, r.cut);
      for (const i of r.cb) {
        const g = args[i];
        if (typeof g !== 'function') continue;   // JavaScript itself says what is wrong
        if (!own.has(g) && !RULE.has(g)) throw new Error('Shapes cannot hand that to ' + what);
        args[i] = function () { tick(); return invoke(g, undefined, Array.prototype.slice.call(arguments), what + ' (calling back)'); };
      }
      let out;
      if (fn === JSON.parse) {
        const src = String(args[0]);
        out = rebuild(JSON.parse(src), true);
        if (typeof args[1] === 'function') out = rebuild(JSON.parse(src, args[1]), true);
      } else {
        out = fn.apply(self, args);
        if (fn === Object.fromEntries) out = rebuild(out, false);
      }
      // a ready-made piece must never hand back something a shape could not have reached itself
      if (typeof out === 'function' && !RULE.has(out) && !own.has(out)) throw new Error(what + ' gave back something shapes cannot use');
      return plainValue(out);
    }

    function callFn(f, a) {
      const env = new Env(null);
      f.params.forEach((p, i) => env.declare(p, a[i], false));
      const c = execBlock(f.body, env);
      if (c && c.t === 'return') return c.v;
      emit({ t: 'edge', k: 'fall:' + f.id });
      emit({ t: 'exit', id: 'fall:' + f.id, v: undefined });
      return undefined;
    }
    function execBlock(block, outer) {
      const env = new Env(outer);
      // a well exists for its whole block, but is empty until its stroke runs
      for (const s of block.body) if (s.type === 'Let') env.declare(s.name, undefined, s.kind === 'const', false);
      for (let i = 0; i < block.body.length; i++) {
        emit({ t: 'edge', k: 'seq:' + block.id + ':' + i });
        const c = exec(block.body[i], env);
        if (c) return c;
      }
      emit({ t: 'edge', k: 'seq:' + block.id + ':end' });
      return null;
    }
    function slotOf(name, env) {
      const s = env.find(name);
      if (s && !s.filled) throw new Error('"' + name + '" is used before its well is filled');
      return s;
    }
    function lookup(name, env) {
      const s = slotOf(name, env);
      if (s) return s.value;
      if (fns.has(name)) return fns.get(name);
      if (Object.prototype.hasOwnProperty.call(GLOBALS, name)) return GLOBALS[name];   // "in" would also find constructor, __proto__, ...
      throw new Error('"' + name + '" is read before any well holds it');
    }
    function ev(e, env) {
      tick();
      const v = plainValue(evalRaw(e, env));
      emit({ t: 'val', id: e.id, v });
      return v;
    }
    function evalRaw(e, env) {
      switch (e.type) {
        case 'Hole': throw new Error('An empty socket still needs a value');
        case 'Num': case 'Str': case 'Bool': return e.value;
        case 'Null': return null;
        case 'Undef': return undefined;
        case 'Ident': return lookup(e.name, env);
        case 'Member': { const o = ev(e.object, env); if (o == null) throw new Error('Cannot read "' + e.prop + '" of ' + o); return read(o, part(e.prop)); }
        case 'Index': { const o = ev(e.object, env); const i = part(ev(e.index, env)); if (o == null) throw new Error('Cannot take an item of ' + o); return read(o, i); }
        case 'Unary': { const a = ev(e.arg, env); return e.op === '!' ? !a : -a; }
        case 'Binary': {
          if (e.op === '&&') { const l = ev(e.left, env); return l ? ev(e.right, env) : l; }
          if (e.op === '||') { const l = ev(e.left, env); return l ? l : ev(e.right, env); }
          const l = ev(e.left, env), r = ev(e.right, env);
          switch (e.op) {
            case '+': return l + r; case '-': return l - r; case '*': return l * r; case '/': return l / r; case '%': return l % r;
            case '===': return l === r; case '!==': return l !== r; case '==': return l == r; case '!=': return l != r; // eslint-disable-line eqeqeq
            case '<': return l < r; case '>': return l > r; case '<=': return l <= r; case '>=': return l >= r;
          }
          throw new Error('Unknown combiner ' + e.op);
        }
        case 'Cond': return ev(e.test, env) ? ev(e.then, env) : ev(e.else, env);
        case 'Array': return e.items.map((x) => ev(x, env));
        case 'Object': { const o = {}; for (const q of e.props) { const v = ev(q.value, env), k = part(q.key); hook(k, v); o[k] = v; emit({ t: 'val', id: q.id, v }); } return o; }
        case 'Call': {
          let fn, self;
          const c = e.callee;
          if (c.type === 'Member') {
            self = ev(c.object, env);
            if (self == null) throw new Error('Cannot call "' + c.prop + '" on ' + self);
            fn = read(self, part(c.prop));
          } else if (c.type === 'Index') {
            self = ev(c.object, env); const k = part(ev(c.index, env));
            if (self == null) throw new Error('Cannot call an item of ' + self);
            fn = read(self, k);
          } else fn = ev(c, env);
          plainValue(fn);
          const a = e.args.map((x) => ev(x, env));
          return invoke(fn, self, a, CG.genExpr(c));
        }
      }
      throw new Error('No rule for ' + e.type);
    }
    function assign(s, env) {
      // JavaScript's order: first work out which place is meant, then (for "add to" and friends) read what it holds,
      // then work out the new value, and only then store it. A place that cannot be used only fails when it is used.
      const t = s.target; let get, set;
      if (t.type === 'Ident') {
        const slot = env.find(t.name);
        const need = () => {
          if (!slot) throw new Error('"' + t.name + '" has no well yet. Place a well for it first');
          if (!slot.filled) throw new Error('"' + t.name + '" is used before its well is filled');
        };
        get = () => { need(); return slot.value; };
        set = (v) => { need(); if (slot.isConst) throw new Error('"' + t.name + '" is sealed and cannot be rewritten'); slot.value = v; };
      } else if (t.type === 'Member') {
        const o = ev(t.object, env), k = part(t.prop), need = (verb) => { if (o == null) throw new Error('Cannot ' + verb + ' "' + t.prop + '" of ' + o); };
        get = () => { need('read'); return read(o, k); }; set = (v) => { need('write'); writable(o, CG.genExpr(t.object)); writableKey(o, k); hook(k, v); o[k] = v; };
      } else if (t.type === 'Index') {
        const o = ev(t.object, env), i = part(ev(t.index, env)), need = (verb) => { if (o == null) throw new Error('Cannot ' + verb + ' an item of ' + o); };
        get = () => { need('read'); return read(o, i); }; set = (v) => { need('write'); writable(o, CG.genExpr(t.object)); writableKey(o, i); hook(i, v); o[i] = v; };
      } else throw new Error('An empty socket still needs a value');
      let v;
      if (s.op === '=') v = ev(s.value, env);
      else if (s.op === '++' || s.op === '--') { const old = Number(get()); v = s.op === '++' ? old + 1 : old - 1; }
      else {
        const old = get(), rhs = ev(s.value, env);
        v = s.op === '+=' ? old + rhs : s.op === '-=' ? old - rhs : s.op === '*=' ? old * rhs : old / rhs;
      }
      set(v);
      emit({ t: 'write', id: s.id, v });
    }
    // after one trip round a ring: the path back to the gate (quiet = already shown by the jump that led here)
    const turn = (s, n, viaContinue) => { emit({ t: 'edge', k: 'back:' + s.id, quiet: !!viaContinue }); emit({ t: 'iter', id: s.id, n }); emit({ t: 'stmt', id: s.id }); };
    function exec(s, env) {
      tick();
      emit({ t: 'stmt', id: s.id });
      switch (s.type) {
        case 'Let': { const v = ev(s.init, env); const slot = env.vars.get(s.name); slot.value = v; slot.filled = true; emit({ t: 'write', id: s.id, v }); return null; }
        case 'Assign': assign(s, env); return null;
        case 'ExprStmt': ev(s.expr, env); return null;
        case 'Return': { const v = s.value ? ev(s.value, env) : undefined; emit({ t: 'edge', k: 'ret:' + s.id }); emit({ t: 'exit', id: s.id, v }); return { t: 'return', v }; }
        case 'Break': emit({ t: 'edge', k: 'brk:' + s.id }); return { t: 'break' };
        case 'Continue': emit({ t: 'edge', k: 'cont:' + s.id }); return { t: 'continue' };
        case 'If': {
          const c = ev(s.test, env);
          emit({ t: 'branch', id: s.id, taken: !!c });
          if (c) { emit({ t: 'edge', k: 'then:' + s.id }); const r = execBlock(s.then, env); if (r) return r; emit({ t: 'edge', k: 'thenout:' + s.id }); }
          else { emit({ t: 'edge', k: 'else:' + s.id }); if (s.else) { const r = execBlock(s.else, env); if (r) return r; emit({ t: 'edge', k: 'elseout:' + s.id }); } }
          return null;
        }
        case 'While': {
          let n = 0;
          for (;;) {
            const c = ev(s.test, env);
            emit({ t: 'branch', id: s.id, taken: !!c });
            if (!c) { emit({ t: 'edge', k: 'exit:' + s.id }); return null; }
            emit({ t: 'edge', k: 'body:' + s.id });
            const r = execBlock(s.body, env);
            if (r && r.t === 'return') return r;
            if (r && r.t === 'break') return null;
            turn(s, ++n, !!r);
          }
        }
        case 'ForOf': {
          // the item's well exists, still empty, while the list is worked out
          const head = new Env(env); head.declare(s.name, undefined, false, false);
          const it = ev(s.iter, head); let n = 0;
          if (it == null || typeof it[Symbol.iterator] !== 'function') throw new Error(CG.genExpr(s.iter) + ' is not a collection that can be walked');
          for (const x of it) {
            tick();
            emit({ t: 'branch', id: s.id, taken: true });
            const inner = new Env(env); inner.declare(s.name, x, s.kind === 'const');
            emit({ t: 'edge', k: 'body:' + s.id });
            emit({ t: 'write', id: s.id + ':var', v: x });
            const r = execBlock(s.body, inner);
            if (r && r.t === 'return') return r;
            if (r && r.t === 'break') return null;
            turn(s, ++n, !!r);
          }
          emit({ t: 'branch', id: s.id, taken: false });
          emit({ t: 'edge', k: 'exit:' + s.id });
          return null;
        }
        case 'For': {
          const loop = new Env(env); let n = 0;
          if (s.init) {
            if (s.init.type === 'Let') loop.declare(s.init.name, undefined, s.init.kind === 'const', false);
            const r = exec(s.init, loop); if (r) return r;
            emit({ t: 'edge', k: 'li:' + s.id }); emit({ t: 'stmt', id: s.id });
          }
          for (;;) {
            const c = s.test ? ev(s.test, loop) : true;
            emit({ t: 'branch', id: s.id, taken: !!c });
            if (!c) { emit({ t: 'edge', k: 'exit:' + s.id }); return null; }
            emit({ t: 'edge', k: 'body:' + s.id });
            const r = execBlock(s.body, loop);
            if (r && r.t === 'return') return r;
            if (r && r.t === 'break') return null;
            if (s.update) { if (!r) emit({ t: 'edge', k: 'tu:' + s.id }); exec(s.update, loop); turn(s, ++n, false); }
            else turn(s, ++n, !!r);
          }
        }
      }
      throw new Error('No rule for ' + s.type);
    }

    const f = program.functions.find((x) => x.name === fnName);
    try {
      emit({ t: 'edge', k: 'entry:' + f.id });
      const result = callFn(f, args);
      return { events: whole(), result, steps, calls };
    } catch (err) {
      return { events: whole(), steps, calls, error: err.message || String(err) };
    }
  };

  // Short, readable form of a runtime value for tags.
  CG.show = function show(v, deep) {
    if (v === undefined) return 'nothing';
    if (v === null) return 'empty';
    if (typeof v === 'string') return JSON.stringify(v.length > 18 ? v.slice(0, 17) + '…' : v);
    if (typeof v === 'number') return Number.isInteger(v) || !isFinite(v) ? String(v) : String(Number(v.toPrecision(6)));
    if (typeof v === 'boolean') return v ? 'yes' : 'no';
    if (typeof v === 'function') return 'shape';
    if (Array.isArray(v)) return deep ? '[' + v.length + ']' : '[' + v.slice(0, 5).map((x) => show(x, true)).join(', ') + (v.length > 5 ? ', …' : '') + ']';
    if (typeof v === 'object') { const k = Object.keys(v); return deep ? '{…}' : '{' + k.slice(0, 3).map((q) => q + ': ' + show(v[q], true)).join(', ') + (k.length > 3 ? ', …' : '') + '}'; }
    return String(v);
  };
  // Structural form used to compare with real JavaScript.
  CG.same = function (a, b) {
    const norm = (v) => JSON.stringify(v, (k, x) => (x === undefined ? '__undefined__' : typeof x === 'function' ? '__fn__' : typeof x === 'number' && !isFinite(x) ? String(x) : x));
    return norm(a) === norm(b);
  };
})();
