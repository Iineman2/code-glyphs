// Code Glyphs · lessons: from "what is a shape" upwards. Each lesson names the parts, then builds a shape in front of you
// by driving the real editor one move at a time, then hands you a similar shape to build yourself.
(function () {
  'use strict';
  const CG = window.CG;
  // ---- action shorthands: every one is a move a person could make in the editor
  const S = (cap) => ({ tool: 'strokes', pick: cap });
  const V = (name) => ({ tool: 'vars', pick: name });
  const OP = (op) => ({ tool: 'ops', pick: op });
  const NUM = (v) => [{ tool: 'lits', pick: 'number' }, { type: String(v) }];
  const SHAPE = (name) => ({ tool: 'calls', pick: name });
  const all = (p, type) => { const out = []; CG.walk(p, (n) => { if (n.type === type) out.push(n); }); return out; };
  const SEL = (type, k) => ({ sel: (p) => all(p, type)[k || 0].id });
  const ADDTO = (k) => [SEL('Assign', k), { insp: '+=' }];
  const END = (fn) => ({ cur: (p) => { const b = p.functions.find((f) => f.name === fn).body; return { b: b.id, i: b.body.length }; } });
  const RUN = (...vals) => [{ input: vals.map(String) }, { run: true }];
  const has = (...types) => (prog, f) => { for (const t of types) if (!all(f, t).length) return t === 'Let' ? 'Use a well stroke in this one.' : t === 'Assign' ? 'Use a write stroke in this one.' : 'A stroke from this lesson is missing.'; return ''; };


  const LESSONS = [
    { id: 'l1', title: 'A shape and its parts', fn: 'twice', inputs: ['7'], src: 'function twice(n) {\n  return n + n;\n}\n', pages: [
      { text: 'This outline is one program. It is a closed body: values come in at the top, and something leaves through the wall.', spot: ['#scene .hull'] },
      { text: '<b>The spine.</b> Time runs down this line. Whatever is higher on it happens first.', spot: ['#scene .e.spine'] },
      { text: '<b>An inlet.</b> A value from outside enters here and is given a mark. The names are only labels: switch off <b>Names</b> at the top right and the whole structure is still there.', spot: ['#scene .nd.k-param'] },
      { text: '<b>A mark.</b> A mark names one well. Wherever the same mark appears, it reads that same well. Click one of the two marks inside the shape.', spot: ['#scene .nd.k-ident'], wait: (st) => { const i = st.sel && st.idx.get(st.sel); return !!i && i.node.type === 'Ident'; } },
      { text: '<b>A combiner.</b> Values flow along the mint wires into its left side, and it makes one new value. This one adds.', spot: ['#scene .nd.k-op', '#scene .e.wire', '#scene .nd.k-ident'] },
      { text: '<b>The exit.</b> It takes the value wired into it, runs right, and leaves through a hole in the wall. Count the holes to count the ways out.', spot: ['#scene .nd.k-ret', '#scene .e.exit', '#scene .nd.k-port', '#scene .e.wire.r-value'] },
      { text: 'Now watch it work. The inlet gets 7. Press <b>Run</b>.', spot: ['#run'], wait: (st) => !!st.trace && document.querySelector('#canvas').classList.contains('ran') },
      { text: 'The white pulse was "now". The small tags are the values at each point: 7 and 7 made 14, and 14 left the shape.' },
      { text: 'Type another number in the <b>Run it</b> box and run it again.', spot: ['#inputs input'], wait: (st) => { const raw = String((st.inputs.twice || [])[0] || '').trim(), v = Number(raw); return !!st.trace && document.querySelector('#canvas').classList.contains('ran') && raw !== '' && isFinite(v) && v !== 7; } },
      { text: 'That is a whole program: a wall, an inlet, a spine, a combiner and an exit. Next, I build this shape from nothing.' },
    ] },
    { id: 'l2', title: 'Placing strokes', fn: 'twice', inputs: ['7'], src: 'function twice(n) {\n}\n', expect: 'function twice(n) {\n  return n + n;\n}\n', pages: [
      { text: 'An empty shape with one inlet. The glowing dot on the spine is the <b>cursor</b>: the next stroke lands there.', spot: ['#scene .ins.cur'] },
      { text: 'I click the <b>exit</b> stroke. It lands on the spine with a dashed ring: an empty <b>socket</b>. An exit needs a value to carry.', act: [S('exit')] },
      { text: 'The socket is selected, so I click the <b>+</b> combiner. It fills the socket and brings two sockets of its own.', act: [OP('+')] },
      { text: 'First socket: the mark n.', act: [V('n')] },
      { text: 'Second socket: n again. No sockets are left, so the shape is complete.', act: [V('n')] },
      { text: 'Run it. 7 comes in, 14 leaves.', act: RUN(7) },
      { text: 'Build a shape that leaves with a plus b.', task: { fn: 'sum', params: ['a', 'b'], cases: [['2', '3'], ['10', '-4']], hidden: [['0', '0'], ['7', '7']], hint: 'Exit stroke, then +, then the mark a, then the mark b.' } },
    ] },
    { id: 'l3', title: 'Combiners inside combiners', fn: 'average', inputs: ['4', '10'], src: 'function average(a, b) {\n}\n', expect: 'function average(a, b) {\n  return (a + b) / 2;\n}\n', pages: [
      { text: 'A combiner is itself a value, so it fits in another combiner\'s socket. I want a plus b, then divided by 2.' },
      { text: 'Exit, then <b>÷</b>. The top socket is what gets divided. The bottom socket is what it is divided by. Top always comes first.', act: [S('exit'), OP('/')] },
      { text: 'Into the top socket goes a whole combiner: <b>+</b>.', act: [OP('+')] },
      { text: 'a and b fill the +. The cursor moves to the next empty socket by itself.', act: [V('a'), V('b')] },
      { text: 'The last socket takes a plain number. I pick <b>number</b> and type 2 in the bar above the canvas.', act: NUM(2) },
      { text: 'Whatever is wired into a socket is worked out before the combiner that owns the socket, and a top socket before a bottom one. So a and b are added first, then the result is divided.', act: RUN(4, 10) },
      { text: 'Leave with a minus b, then times 3. For a = 5 and b = 1 that is 12.', task: { fn: 'spread', params: ['a', 'b'], cases: [['5', '1'], ['1', '5']], hidden: [['0', '0'], ['10', '4']], hint: 'Pick × first. Put − into its top socket, with a above b, and the number 3 into its bottom socket.' } },
    ] },
    { id: 'l4', title: 'Wells: keeping a value', fn: 'total', inputs: ['20', '3'], src: 'function total(price, count) {\n}\n', expect: 'function total(price, count) {\n  let a = price * count;\n  a += 5;\n  return a;\n}\n', pages: [
      { text: 'So far every value flowed straight to the exit. A <b>well</b> keeps a value under a new mark, so later strokes can use it.' },
      { text: 'The <b>well</b> stroke. Amber always means something changes. Here a new mark is born, holding price × count.', act: [S('well'), OP('*'), V('price'), V('count')] },
      { text: 'The <b>write</b> stroke changes what a well holds. Its first socket asks which well. Its second is the value.', act: [S('write'), V('a'), ...NUM(5)] },
      { text: 'A write can replace the value or add to it. I select the write and choose <b>add to</b>. The small + on its shoulder shows it.', act: ADDTO(0) },
      { text: 'Then the exit, carrying the well\'s mark.', act: [S('exit'), V('a')] },
      { text: 'Watch the amber tags. The well holds 60, then 65, and 65 leaves.', act: RUN(20, 3) },
      { text: 'Keep a plus b in a well. Then double the well with a write. Then leave with it.', task: { fn: 'doubled', params: ['a', 'b'], must: has('Let', 'Assign'), cases: [['1', '2'], ['5', '5']], hidden: [['0', '0'], ['-3', '10']], hint: 'Well with a + b. Write into that well: select the write and choose "multiply", with the number 2. Exit with the well\'s mark.' } },
    ] },
    { id: 'l5', title: 'Gates: a question', fn: 'size', inputs: ['-5'], src: 'function size(n) {\n}\n', expect: 'function size(n) {\n  if (n < 0) {\n    return 0 - n;\n  }\n  return n;\n}\n', pages: [
      { text: 'A <b>gate</b> asks a question about values. If the answer is yes, the path swings right. If no, it carries on down past the hollow bubble.' },
      { text: 'The <b>gate</b> stroke, and its question: is n below 0?', act: [S('gate'), OP('<'), V('n'), ...NUM(0)] },
      { text: 'The cursor has jumped onto the gate\'s side path. What I place there happens only when the answer is yes.', spot: ['#scene .ins.cur'] },
      { text: 'On the yes path: leave with 0 minus n.', act: [S('exit'), OP('-'), ...NUM(0), V('n')] },
      { text: 'The cursor is back on the spine, below the gate. For no: leave with n as it is. The wall now has two holes.', act: [S('exit'), V('n')] },
      { text: 'With −5 the answer is yes. The side path lights and the spine below goes dark.', act: RUN(-5) },
      { text: 'With 3 the answer is no. The side path stays dark.', act: RUN(3) },
      { text: 'Leave with whichever of a and b is bigger.', task: { fn: 'bigger', params: ['a', 'b'], cases: [['3', '9'], ['9', '3']], hidden: [['4', '4'], ['-2', '-7']], hint: 'A gate asking a > b with an exit carrying a on its side path. Then a second exit on the spine carrying b.' } },
    ] },
    { id: 'l6', title: 'Forks: yes and no', fn: 'fee', inputs: ['12'], src: 'function fee(n) {\n}\n', expect: 'function fee(n) {\n  let a = 0;\n  if (n > 10) {\n    a = n * 2;\n  } else {\n    a = n + 1;\n  }\n  return a;\n}\n', pages: [
      { text: 'A <b>fork</b> is a gate with a path for no as well. Yes swings right, no swings left. A path that does not leave through the wall comes back to the spine.' },
      { text: 'A well first, starting at 0. Then the <b>fork</b> stroke with its question: is n above 10?', act: [S('well'), ...NUM(0), S('fork'), OP('>'), V('n'), ...NUM(10)] },
      { text: 'On the yes path: write n × 2 into the well.', act: [S('write'), V('a'), OP('*'), V('n'), ...NUM(2)] },
      { text: 'I click the dot on the no path to put the cursor there, and write n + 1 into the same well.', act: [{ cur: (p) => ({ b: all(p, 'If')[0].else.id, i: 0 }) }, S('write'), V('a'), OP('+'), V('n'), ...NUM(1)] },
      { text: 'Below the fork the two paths are one again. I click the last dot on the spine and place the exit.', act: [END('fee'), S('exit'), V('a')] },
      { text: 'With 12 the right side runs. Exactly one side of a fork runs each time.', act: RUN(12) },
      { text: 'With 4 the left side runs.', act: RUN(4) },
      { text: 'If n is even, leave with n ÷ 2. Otherwise leave with n × 3 + 1. Use a fork and one exit. (n % 2 is what is left over when n is divided by 2.)', task: { fn: 'next', params: ['n'], must: (prog, f) => (all(f, 'If').some((x) => x.else && x.then.body.length && x.else.body.length) ? (all(f, 'Return').length === 1 ? '' : 'Use one exit, placed below the fork.') : 'Use a fork: a gate with a path for no as well, and a stroke on each path.'), cases: [['6'], ['7']], hidden: [['1'], ['10'], ['0']], hint: 'A well, then a fork asking n % 2 = 0. Write n ÷ 2 into the well on the yes side and n × 3 + 1 on the no side. Exit with the well below the fork.' } },
    ] },
    { id: 'l7', title: 'Rings: going round', fn: 'sumTo', inputs: ['4'], src: 'function sumTo(n) {\n}\n', expect: 'function sumTo(n) {\n  let a = 0;\n  let b = 1;\n  while (b <= n) {\n    a += b;\n    b += 1;\n  }\n  return a;\n}\n', pages: [
      { text: 'A <b>ring</b> is a gate whose yes path curls back to the gate. It goes round while the answer is yes, and leaves by the bubble when the answer is no.' },
      { text: 'I want 1 + 2 + … + n. Two wells first: a total starting at 0 and a counter starting at 1.', act: [S('well'), ...NUM(0), S('well'), ...NUM(1)] },
      { text: 'The <b>ring</b> stroke and its question: is the counter still at most n?', act: [S('ring'), OP('<='), V('b'), V('n')] },
      { text: 'Inside the ring: add the counter to the total.', act: [S('write'), V('a'), V('b'), ...ADDTO(0)] },
      { text: 'And move the counter on by 1. Without this stroke the answer would stay yes for ever.', act: [S('write'), V('b'), ...NUM(1), ...ADDTO(1)] },
      { text: 'After the ring, back on the spine: leave with the total.', act: [END('sumTo'), S('exit'), V('a')] },
      { text: 'Count the ticks on the ring\'s return path: one for each time round. The tags show the last value each well held.', act: RUN(4) },
      { text: 'Leave with 1 × 2 × 3 × … × n. For n = 4 that is 24. For n = 0 it is 1.', task: { fn: 'product', params: ['n'], must: has('While'), cases: [['4'], ['1']], hidden: [['0'], ['5'], ['6']], hint: 'The same shape as the one I built, with the total starting at 1 and "multiply" where I used "add to".' } },
    ] },
    { id: 'l8', title: 'Walking a list', fn: 'sumList', inputs: ['[3, 4, 5]'], src: 'function sumList(list) {\n}\n', expect: 'function sumList(list) {\n  let a = 0;\n  for (const item of list) {\n    a += item;\n  }\n  return a;\n}\n', pages: [
      { text: 'A list is one value that holds several. The <b>walk</b> stroke is a ring that goes round once for each item, with no counter to manage.' },
      { text: 'A well for the total. Then the <b>walk</b> stroke, with the list wired into it.', act: [S('well'), ...NUM(0), S('walk'), V('list')] },
      { text: 'The amber mark at the top of the ring\'s path is the current item. It is new each time round.', spot: ['#scene .nd.k-itervar'] },
      { text: 'Inside the ring: add the current item to the total.', act: [S('write'), V('a'), V('item'), ...ADDTO(0)] },
      { text: 'After the ring: leave with the total.', act: [END('sumList'), S('exit'), V('a')] },
      { text: 'Three items, three times round.', act: RUN('[3, 4, 5]') },
      { text: 'Leave with how many numbers in list are above limit. You will need a gate inside the ring.', task: { fn: 'countAbove', params: ['list', 'limit'], cases: [['[1, 5, 9]', '4'], ['[2, 2]', '2']], hidden: [['[]', '0'], ['[7, 8, 9]', '0'], ['[-1, -5]', '-3']], hint: 'A well for the count. A walk over list. Inside it, a gate asking item > limit, with a write on its side path that adds 1 to the count.' } },
    ] },
    { id: 'l9', title: 'Shapes inside shapes', fn: 'bothEven', inputs: ['4', '10'], src: 'function isEven(n) {\n  return n % 2 === 0;\n}\n\nfunction bothEven(a, b) {\n}\n', expect: 'function isEven(n) {\n  return n % 2 === 0;\n}\n\nfunction bothEven(a, b) {\n  return isEven(a) && isEven(b);\n}\n', pages: [
      { text: 'A finished shape can be used inside another as a single stroke. The strip at the bottom shows every shape as its own miniature: this program has two.', spot: ['#lexicon'] },
      { text: 'I want to know whether a and b are both even. Exit, then the <b>∧</b> combiner: it is yes only when both of its sockets are yes.', act: [S('exit'), OP('&&')] },
      { text: 'Into the first socket I put the shape <b>isEven</b>. It arrives as an octagon with its miniature inside, and one socket for the value it takes in.', act: [SHAPE('isEven'), V('a')] },
      { text: 'The same for b.', act: [SHAPE('isEven'), V('b')] },
      { text: 'When it runs, each octagon sends its value into isEven and gets that shape\'s exit value back.', act: RUN(4, 10) },
      { text: 'Double-click an octagon to go inside the shape it stands for.', spot: ['#scene .nd.k-call'], wait: (st) => st.program.functions[st.fi].name === 'isEven' },
      { text: 'This is isEven. Click the other miniature in the strip at the bottom to come back.', spot: ['#lexicon'], enter: () => CG.api.openShapeByName('isEven'), wait: (st) => st.program.functions[st.fi].name === 'bothEven' },
      { text: 'Leave with how many even numbers are in list. Use the shape isEven for the question.', task: { fn: 'countEven', params: ['list'], src: 'function isEven(n) {\n  return n % 2 === 0;\n}\n\nfunction countEven(list) {\n}\n', need: 'isEven', cases: [['[1, 2, 4]'], ['[3, 5]']], hidden: [['[]'], ['[0]'], ['[10, 11, 12, 13, 14]']], hint: 'A well for the count, a walk over list, and a gate whose question is the isEven octagon with item wired in.' } },
      { text: 'Those are the strokes most programs are made of: exit, well, write, gate, fork, ring, walk and a shape inside a shape. Two more, <b>leave</b> and <b>next</b>, cut a ring short; hover over them under <b>Strokes</b> to see how. The <b>Puzzles</b> menu has 31 problems to build with all of this.' },
    ] },
  ];
  LESSONS.forEach((l) => l.pages.forEach((p) => { if (p.task) p.task.id = 'l:' + l.id; }));   // the key its expected results are stored under
  CG.lessons = { LESSONS };
  if (typeof document === 'undefined' || !document.querySelector || !CG.api) return;

  // ---------------------------------------------------------------- the coach
  const $ = (s) => document.querySelector(s), api = CG.api, st = api.st;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const KEY = 'codeglyphs.lessons.v1';
  let save = { done: {}, at: null };
  try { save = Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* fresh start */ }
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* private mode */ } };
  let li = -1, pi = 0, token = null, busy = false, waited = false, solved = false, taskMsg = '', failed = null;

  function findTool(a) { return [...$('#' + a.tool).querySelectorAll('button')].find((b) => b.title === a.pick || (b.querySelector('small') && b.querySelector('small').textContent === a.pick)); }
  async function hand(el) {
    const h = $('#hand'); if (!el) return;
    if (el.scrollIntoView && !(el instanceof SVGElement)) el.scrollIntoView({ block: 'nearest' });
    const r = el.getBoundingClientRect();
    h.hidden = false; h.style.left = r.left + r.width / 2 + 'px'; h.style.top = r.top + r.height / 2 + 'px';
    await sleep(520); h.classList.add('press'); await sleep(170); h.classList.remove('press');
  }
  // One move in the editor. With anim the pointer travels there first; without, it happens at once.
  async function exec(a, anim, my) {
    const gone = () => anim && token !== my;   // the learner left while the pointer was travelling: make no further move
    if (a.tool) { const b = findTool(a); if (!b) throw new Error('no tool ' + a.pick); if (anim) await hand(b); if (gone()) return; b.click(); }
    else if (a.type != null) {
      const i = $('#inspector input[type=text]'); if (!i) throw new Error('nothing to type into');
      if (anim) { await hand(i); i.value = ''; for (const ch of a.type) { i.value += ch; await sleep(90); } await sleep(200); } else i.value = a.type;
      if (gone()) return;
      i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    } else if (a.sel) { const id = a.sel(st.program); if (anim) await hand($('#scene .nd[data-id="' + id + '"]')); if (gone()) return; api.select(id); }
    else if (a.cur) { const c = a.cur(st.program); if (anim) await hand($('#scene .ins[data-b="' + c.b + '"][data-i="' + c.i + '"]')); if (gone()) return; api.cursor(c.b, c.i); }
    else if (a.insp) { const b = [...$('#inspector').querySelectorAll('button')].find((x) => x.title === a.insp || x.textContent === a.insp); if (!b) throw new Error('no button ' + a.insp); if (anim) await hand(b); if (gone()) return; b.click(); }
    else if (a.input) { st.inputs[st.program.functions[st.fi].name] = a.input.slice(); api.runPanel(); }
    else if (a.run && anim) { $('#hand').hidden = true; await api.play(); await sleep(250); }
    if (anim && !a.input) await sleep(280);
  }
  async function runActs(page, anim, my) {
    for (const a of page.act || []) { if (anim && token !== my) return; await exec(a, anim, my); }
  }
  const L = () => LESSONS[li];
  function loadPageState(i, fresh) { // rebuild what the editor looks like when page i is reached
    const page = L().pages[i];
    if (page.task) {
      const t = page.task, inputs = {}, ctx = 'l:' + L().id; inputs[t.fn] = t.cases[0].slice();
      if (fresh) api.forget(ctx);
      let kept = fresh ? null : api.saved(ctx);   // an unfinished attempt comes back as it was left
      if (kept) { const g = CG.parse(kept.src).functions.find((x) => x.name === t.fn); if (!g || g.params.length !== t.params.length) { kept = null; api.forget(ctx); } }
      api.load(kept ? kept.src : t.src || 'function ' + t.fn + '(' + t.params.join(', ') + ') {\n}\n', inputs, t.fn, ctx); return;
    }
    const inputs = {}; inputs[L().fn] = (L().inputs || []).slice();
    api.load(L().src, inputs, L().fn);
    return (async () => { for (let j = 0; j < i; j++) if (!L().pages[j].task) await runActs(L().pages[j], false); })();
  }
  async function go(i, anim, rebuild, fresh) {
    const my = (token = {}); busy = true; waited = false; solved = false; taskMsg = '';
    pi = i; save.at = { l: L().id, p: i }; store();
    $('#hand').hidden = true;
    // A page that makes moves always starts from the exact state the lesson expects, whatever was clicked meanwhile.
    if (rebuild || L().pages[i].act || L().pages[i].task || (i > 0 && L().pages[i - 1].task)) await loadPageState(i, fresh);
    if (L().pages[i].enter) L().pages[i].enter();
    draw();
    try { if (anim) await sleep(250); await runActs(L().pages[i], anim, my); } catch (e) { console.error('lesson step failed', e); }
    if (token !== my) return;
    busy = false; $('#hand').hidden = true; draw();
  }
  function open(i, page) {
    if (i < 0 || !LESSONS[i]) { close(); return; }
    li = i;
    if (CG.home) CG.home.hide();
    if (CG.track) CG.track('lesson_open', { id: LESSONS[i].id });
    if (CG.practice && CG.practice.open) CG.practice.open(-1);
    api.runLock = null; api.padBottom = 190;
    $('#coach').hidden = false; $('#examples').value = ''; $('#codeCard').classList.add('shut');
    // on a phone the coach sits below the canvas (style.css): bring it into view once, when a lesson opens
    go(page || 0, false, true).then(() => { const c = $('#coach'); if (li === i && !c.hidden && getComputedStyle(c).position === 'static') c.scrollIntoView({ block: 'nearest' }); });
    fill();
  }
  function close() {
    token = null; li = -1; api.padBottom = 0; $('#coach').hidden = true; $('#hand').hidden = true; clearSpots(); fill();
  }
  function clearSpots() { document.querySelectorAll('.spot').forEach((x) => x.classList.remove('spot')); $('#canvas').classList.remove('spotting'); }
  function applySpots() {
    if (li < 0) return;
    const page = L().pages[pi], want = new Set();
    if (page.spot && !busy) for (const s of page.spot) document.querySelectorAll(s).forEach((x) => want.add(x));
    document.querySelectorAll('.spot').forEach((x) => { if (!want.has(x)) x.classList.remove('spot'); });
    let inScene = false;
    want.forEach((x) => { x.classList.add('spot'); if (x.closest('#scene')) inScene = true; });
    $('#canvas').classList.toggle('spotting', inScene && !$('#canvas').classList.contains('ran') && !$('#canvas').classList.contains('running'));
  }
  function draw() {
    const page = L().pages[pi], n = L().pages.length, last = pi === n - 1;
    const mode = page.task ? ['task', 'Your turn'] : page.wait ? ['wait', 'Your move'] : page.act ? ['watch', 'Watch'] : ['read', ''];
    const blocked = busy || (page.wait && !waited) || (page.task && !solved);
    let h = `<div class="chead"><b>Lesson ${li + 1} · ${esc(L().title)}</b>${mode[1] ? `<span class="cmode ${mode[0]}">${mode[1]}</span>` : ''}<span class="cdots">${L().pages.map((p, k) => `<i class="${k === pi ? 'on' : k < pi ? 'past' : ''}"></i>`).join('')}</span><button id="cClose" title="Leave the lessons">×</button></div>`
      + `<div id="cText">${page.text}</div>`;
    if (page.task) h += `<div class="crow"><button id="cCheck" class="primary">Check my shape</button><button id="cHint">Hint</button><button id="cOver">Start over</button><span id="cMsg">${taskMsg}</span></div>`;
    h += `<div class="cnav"><button id="cBack"${pi || li ? '' : ' disabled'}>‹ Back</button>`
      + (page.act ? `<button id="cReplay"${busy ? ' disabled' : ''}>Replay</button>` : '')
      + ((page.wait && !waited) || (page.task && !solved) ? `<button id="cSkip" class="quiet">skip</button>` : '')
      + `<span class="grow"></span><button id="cNext" class="primary"${blocked ? ' disabled' : ''}>${last ? (li < LESSONS.length - 1 ? 'Next lesson ›' : 'Finish') : 'Next ›'}</button></div>`;
    $('#coach').innerHTML = h;
    $('#cClose').onclick = close;
    $('#cBack').onclick = back; $('#cNext').onclick = next;
    if ($('#cReplay')) $('#cReplay').onclick = () => go(pi, true, true);
    if ($('#cSkip')) $('#cSkip').onclick = () => { waited = true; solved = true; next(); };
    if (page.task) {
      $('#cCheck').onclick = () => {
        solved = false;   // only the shape as it is now counts
        if (!api.ready()) { taskMsg = '<span class="bad">The JavaScript pane has a mistake. Fix it first, then check again.</span>'; draw(); return; }
        const t = page.task, r = CG.practice.checkProgram(Object.assign({ hidden: [], id: 'l:' + L().id }, t), st.program);
        if (r.ok) { solved = true; if (CG.track) CG.track('lesson_task_solved', { id: L().id }); taskMsg = `<span class="ok">${esc(r.msg)}</span>`; }
        else { failed = r.show || null; if (failed) api.showCase(t.fn, failed); taskMsg = `<span class="bad">${esc(r.msg)}</span>` + (r.show ? ' <button id="cWatch">Watch this case</button>' : ''); }
        draw();
      };
      $('#cHint').onclick = () => { taskMsg = `<span class="hintline">${esc(page.task.hint)}</span>`; draw(); };
      $('#cOver').onclick = () => go(pi, false, true, true);
      if ($('#cWatch')) $('#cWatch').onclick = () => api.watch(page.task.fn, failed);
    }
    applySpots();
  }
  function next() {
    if (busy) return;
    if (pi < L().pages.length - 1) { go(pi + 1, true, false); return; }
    save.done[L().id] = 1; store(); if (CG.track) CG.track('lesson_done', { id: L().id });
    if (li < LESSONS.length - 1) open(li + 1); else { close(); api.say('All nine lessons done. The Practice menu has more.'); }
  }
  function back() {
    if (pi > 0) go(pi - 1, false, true);
    else if (li > 0) open(li - 1, LESSONS[li - 1].pages.length - 1);
  }
  function fill() {
    const sel = $('#lessons'); sel.innerHTML = '<option value="-1">choose a lesson…</option>';
    LESSONS.forEach((l, i) => { const o = document.createElement('option'); o.value = i; o.textContent = (save.done[l.id] ? '✓ ' : '') + (i + 1) + ' · ' + l.title; sel.appendChild(o); });
    sel.value = li;
  }
  setInterval(() => { // keep the spotlight on after redraws, and notice when the learner has made the move asked for
    if (li < 0) return;
    applySpots();
    const page = L().pages[pi];
    if (page.wait && !waited && !busy) { let okNow = false; try { okNow = !!page.wait(st); } catch (e) { okNow = false; } if (okNow) { waited = true; draw(); } }
  }, 250);
  $('#lessons').onchange = (e) => open(+e.target.value);
  $('#examples').addEventListener('change', close);
  $('#practice').addEventListener('change', (e) => { if (+e.target.value >= 0) close(); });
  document.addEventListener('keydown', (e) => {
    if (li < 0 || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    if (e.key === 'ArrowRight' && !$('#cNext').disabled) next(); else if (e.key === 'ArrowLeft') back();
  });
  fill();
  CG.lessons.open = open; CG.lessons.close = () => { if (li >= 0) close(); }; CG.lessons.state = () => ({ li, pi, busy, waited, solved }); CG.lessons.progress = () => save;
  // ?l= opens a lesson (and moves the saved place to it), unless the address also holds a share link: that is opened first
  // (share.js), and only if it cannot be opened does the usual start, this included, go ahead
  const q = new URLSearchParams(location.search);
  CG.lessons.boot = () => { if (q.get('l') != null) open(Math.max(0, LESSONS.findIndex((x) => x.id === q.get('l'))), +(q.get('page') || 0)); };
  if (!/^#s=/.test(location.hash)) CG.lessons.boot();
})();
