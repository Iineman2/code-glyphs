// Code Glyphs · lessons: from "what is a shape" upwards. Each lesson names the parts, then builds a shape in front of you
// by driving the real editor one move at a time, then hands you a similar shape to build yourself. In lesson 6 the replay
// also stops at the fork and asks which path will light, before it shows it.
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
      // predict: the replay stops at the fork and the learner calls the path, once for each set of Run values (one input differs)
      { text: 'Now you call it before it happens. Press <b>Run</b>: the pulse stops at the fork and waits for your call.', predict: { rounds: [['12'], ['4']], done: 'The values on the wires of the question already say which side will light, before the pulse gets there. Exactly one side of a fork runs each time.' } },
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
  {
    const root = document.documentElement;
    // Course order controls discovery. Free editing, links to bank puzzles and embeds
    // never inherit these restrictions. Keep source buttons for the real guided actions.
    function courseTools(id) {
      const course = CG.practice.EX;
      const at = course.findIndex(x => x.id === id);
      const unlocked = new Set(course.slice(0, at + 1).map(x => x.id));
      const reached = key => unlocked.has(key);
      const palette = $('#palette');
      if (!palette || at < 0 || !palette.querySelector('#strokes button')) return;
      if (palette.dataset.toolsFor === id) return;
      palette.dataset.toolsFor = id;
      const strokes = { Exit:'b1', Gate:'r2', Well:'r3', Write:'r3', Fork:'r3', Ring:'r4', Walk:'b7', Leave:'b8', Skip:'b8' };
      for (const button of palette.querySelectorAll('#strokes button')) {
        button.classList.toggle('later', !reached(strokes[button.title.split(/[ :]/)[0]] || 'b9'));
      }
      for (const button of palette.querySelectorAll('#ops button')) {
        const op = button.title;
        const start = op === '+' ? 'b1' : ['-','*','/'].includes(op) ? 'b2'
          : ['<','>','<=','>=','===','!==','negative'].includes(op) ? 'r2'
          : ['%','&&','||','not'].includes(op) ? 'b12'
          : op.startsWith('Pick') ? 'r3' : op.startsWith('Call') ? 'b9' : 'b7';
        button.classList.toggle('later', !reached(start));
      }
      const literals = {number:'b2',text:'b5',yes:'b12',no:'b12',empty:'b8',list:'b7'};
      for (const button of palette.querySelectorAll('#lits button')) {
        button.classList.toggle('later', !reached(literals[button.querySelector('small')?.textContent] || 'b9'));
      }
      palette.classList.toggle('nested', reached('b9'));
    }

    // Offer the same move as dragging, with named targets for touch and keyboard.
    function guideMove(st,guide) {
      const fn=st.program.functions[st.fi], writes=[], places=[];
      CG.walk(fn,n=>{
        if(n.type==='Assign') writes.push(n);
        if(n.type==='While') places.push(['Before gate',n.body,0],['End of ring',n.body,n.body.body.length]);
        if(n.type==='If') places.push(['Inside gate',n.then,n.then.body.length]);
      });
      if(!writes.length || !places.length) return;
      const focused=guide.contains(document.activeElement);
      guide.replaceChildren();
      const select=(label,options)=>{
        const el=document.createElement('select');
        el.setAttribute('aria-label',label);
        el.add(new Option(label,''));
        options.forEach((title,i)=>el.add(new Option(title,String(i))));
        guide.append(el);
        return el;
      };
      const from=select('Stroke',writes.map(n=>n.target.name+' += '+(n.value.name||n.value.raw||'1')));
      const to=select('Move to',places.map(p=>p[0]));
      const move=document.createElement('button');
      move.textContent='Move';move.disabled=true;guide.append(move);
      from.onchange=to.onchange=()=>{
        const n=writes[from.value];
        if(n) CG.api.select(n.id);
        move.disabled=!n||!to.value;
        if(n && to.value){
          const [,block,i]=places[to.value],info=st.idx.get(n.id);
          move.disabled=block===info.parent && (info.idx===i || info.idx+1===i);
        }
      };
      move.onclick=()=>{
        const [,block,i]=places[to.value];
        CG.api.moveStmt(writes[from.value].id,{b:block.id,i});
      };
      if(focused) from.focus({preventScroll:true});
    }

    // The first build uses the editor's real palette, including its undo stack and draft.
    function guideBuild(refresh) {
      const st = CG.api.st, guide = $('#boardGuide');
      if (root.dataset.course && !CG.embed) {
        courseTools(root.dataset.course);
        const nav = $('#practiceCard .nav');
        const row = $('#practiceCard .secondary');
        if (nav && row && root.dataset.course !== 'b1') nav.insertBefore(row, nav.lastElementChild);
      }
      if (CG.embed || !guide) return;
      if (root.dataset.course==='f1' && st.ctx==='p:f1') {
        if(refresh) $('#pResult')?.replaceChildren();
        return guideMove(st,guide);
      }
      const average=st.ctx==='p:b2';
      if (root.dataset.puzzle !== 'build' || (st.ctx !== 'p:b1' && !average)) return;
      const fn = st.program.functions[st.fi], body = fn.body.body;
      const card = $('#practiceCard');
      if (refresh && card.querySelector('.sumGoal')) $('#pResult').replaceChildren();
      if ($('#pReset') && card.querySelector('[data-edit-shape]') && !card.querySelector('.sumGoal')) {
        const title = card.querySelector('.ptitle');
        title.classList.add('sumGoal');
        title.firstChild.textContent = average ? 'Build the average' : 'Build a + b';
        const task = card.querySelector('.task');
        task.textContent = average ? 'For 2 and 4, the exit should give 3.' : 'For 2 and 3, the exit should give 5.';
        const hint = $('#pHint');
        const info = card.querySelector('.caseDetails');
        if (hint && info) {
          hint.onclick = () => {
            const result = $('#pResult');
            result.replaceChildren(...Array.from(info.children).slice(1).map(e => e.cloneNode(true)));
            CG.predict.revealResult(result);
          };
          info.hidden = true;
        }
        const edit = card.querySelector('[data-edit-shape]');
        edit.textContent = 'Focus board ↓';
        edit.classList.remove('primary');
        const nav = card.querySelector('.nav,.nextRow');
        if (nav && hint) nav.insertBefore(hint.parentElement, nav.lastElementChild);
      }
      const exit = body.length === 1 && body[0].type === 'Return' && body[0].value;
      let socket;
      if (exit) CG.walk(exit,n=>{ if(!socket && n.type==='Hole') socket=n.id; });
      if(socket) CG.api.select(socket);
      const needsFocus = guide.contains(document.activeElement);
      const exitTool = [...document.querySelectorAll('#strokes button')].find(b => b.title.startsWith('Exit:'));
      const choices = [];
      const add = (name, src) => { if (src) choices.push([name, src]); };
      let cue = 'Use the pieces below to make a + b.';
      if ((fn.name === 'sum' || fn.name === 'average') && !body.length) {
        cue = 'Start with an exit.';
        add('Place exit', exitTool);
      } else if (exit && CG.hasHole(fn)) {
        if (exit.type === 'Hole') {
          cue = average ? 'Divide the sum by two.' : 'Join two values.';
          if (average) add('\u00f7', $('#ops button[title="/"]'));
          else add('+', $('#ops button[title="+"]'));
        } else if (average && exit.left?.type==='Hole') {
          cue='Nest the sum on the left.';
          add('+', $('#ops button[title="+"]'));
        } else {
          const half=average && exit.right?.type==='Hole' && exit.left && !CG.hasHole(exit.left);
          cue = half ? 'Divide by how many inputs?' : 'Fill the glowing socket.';
          if (half) {
            for(const value of [1,2,3]) add(String(value),{closest:()=>null,click:()=>{
              CG.api.select(exit.right.id);
              CG.api.putValue(()=>CG.N('Num',{value,raw:String(value)}));
            }});
          } else
          for (const b of document.querySelectorAll('#vars button')) add(b.title, b);
        }
      } else if (body.length && !CG.hasHole(fn)) {
        cue = 'Will it work for every pair?';
        add('Check shape', $('#pCheck'));
      }
      guide.replaceChildren();
      const label = document.createElement('span');
      label.textContent = cue;
      guide.append(label);
      for (const [name, src] of choices) {
        const button = document.createElement('button');
        button.type = 'button';
        if (name === '+') button.setAttribute('aria-description','Add two values');
        if (src.closest('#vars')) button.innerHTML = CG.predict.markChip(name);
        else button.textContent = name;
        button.onclick = () => {
          if(socket) CG.api.select(socket);
          src.click();
          if (src.id === 'pCheck') CG.predict.revealResult($('#pResult'));
        };
        guide.append(button);
      }
      if (!st.userZoom && !st.mounting) {
        const frame = st.opening;
        if (frame?.view) {
          st.view = {...frame.view};
          st.fitW = st.view.w;
          $('#canvas').classList.remove('zoomed');
          CG.api.applyView();
        } else {
          CG.api.fit();
          if (frame) frame.view = {...st.view};
        }
      }
      if (needsFocus) guide.querySelector('button')?.focus({ preventScroll: true });
    }

    CG.lessons.guideBuild = guideBuild;

    // The first few layouts have a fixed camera on phones. Keep the measured
    // frame and pristine drawing for a return trip. Neither a draft nor a
    // manual zoom can replace this snapshot.
    const frames = new Map();
    CG.lessons.opening = (id, saved) => {
      if (CG.embed || saved || !['r1','b1','b2'].includes(id) ||
          !matchMedia('(max-width:900px)').matches || !$('#puzzleStyle')?.sheet) return;
      const key = id + ':' + st.labels;
      if (!frames.has(key)) frames.set(key,{});
      return frames.get(key);
    };
    window.addEventListener('resize',()=>frames.clear());
    document.fonts?.addEventListener('loadingdone',()=>frames.clear());

  }
  // ---------------------------------------------------------------- legend
  function legend(icon) {
    const row = (svg, html) => `<div>${svg}</div><div>${html}</div>`;
    const line = (cls, d) => `<svg width="40" height="34" viewBox="-20 -17 40 34"><path class="e ${cls}" d="${d}"/></svg>`;
    $('#legendBody').innerHTML = '<div class="leg">'
      + row(line('spine', 'M0,-15V15'), '<b>Spine.</b> What happens, top to bottom.')
      + row(icon({ kind: 'if', r: 16 }, 36), '<b>Gate.</b> A question. "Yes" swings right; the hollow bubble marks the "no" way out. In a fork, "no" swings left.')
      + row(icon({ kind: 'while', r: 17 }, 36), '<b>Ring.</b> The path curls back to its gate and goes round while the answer is yes.')
      + row(icon({ kind: 'let', r: 15, name: null }, 36), '<b>Well.</b> A value gets a mark and is kept. Amber always means something changes.')
      + row(icon({ kind: 'ident', name: null }, 36), '<b>Mark.</b> A mark names one well. Wherever it appears it reads that well. Values flow in from the left, top socket first.')
      + row(icon({ kind: 'ret', r: 11 }, 36), '<b>Exit.</b> Runs right until it pierces the wall. Count the holes in the wall to count the ways out. A double arrowhead carries a value; a single one leaves with nothing.')
      + row(icon({ kind: 'call', r: 15 }, 36), '<b>Shape in a shape.</b> An octagon runs another shape; its miniature sits inside. Double-click to go in.')
      + '</div><div class="fine"><b>Fine print.</b> An amber wire points at the place a write changes. A dashed mint wire is the thing a call is made on, not a value handed to it. A dashed violet line is a jump out of a ring. Faint dotted strokes come after an exit and can never run. A bar under a mark means a second well that reuses a name.</div><div class="law"><span><i style="background:var(--ctl)"></i>order of events</span><span><i style="background:var(--val)"></i>values</span><span><i style="background:var(--eff)"></i>change</span><span><i style="background:var(--ext)"></i>the wall and its exits</span></div>';
  }

  legend(api.icon);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const KEY = 'codeglyphs.lessons.v1';
  // What is kept in this browser: { done: { lesson id: 1 }, at: { l: lesson id, p: page } or null, pred: { lesson id: [the
  // first call of each round: 1 right, 0 not] } }. What is found there may be damaged, written by hand, or left by an
  // older version, so only parts of exactly that form are taken over; anything else starts empty.
  const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
  function kept(raw) {
    const o = plain(raw) ? raw : {}, done = {}, pred = {}, has = (x, k) => Object.prototype.hasOwnProperty.call(x, k);
    for (const l of LESSONS) {
      if (plain(o.done) && has(o.done, l.id) && o.done[l.id]) done[l.id] = 1;
      if (plain(o.pred) && has(o.pred, l.id) && Array.isArray(o.pred[l.id])) pred[l.id] = o.pred[l.id].map((x) => (x === 1 || x === 0 ? x : null));
    }
    const at = plain(o.at) && typeof o.at.l === 'string' && Number.isInteger(o.at.p) && o.at.p >= 0 ? { l: o.at.l, p: o.at.p } : null;
    return { done, at, pred };
  }
  let save = kept(null);
  try { save = kept(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* fresh start */ }
  const store =() => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* private mode */ } };
  let li = -1, pi = 0, token = null, busy = false, waited = false, solved = false, taskMsg = '', failed = null;
  // on a page with predict: { k: the round, phase: ready | run | ask | show | gap | done, taken, why, held: the replay that
  // waits { trace, at }, timer: what starts by itself next, res: [{ ok, said, taken, why, seen }] }
  let pred = null;

  function findTool(a) { return [...$('#' + a.tool).querySelectorAll('button')].find((b) => b.title === a.pick || (b.querySelector('small') && b.querySelector('small').textContent === a.pick)); }
  async function hand(el) {
    const h = $('#hand'); if (!el || !el.getClientRects().length) return;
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

  // ---------------------------------------------------------------- a page with predict: call the path before it lights
  // The replay stops at the page's fork just before its question is answered: the values on its wires are tagged, the
  // answer is not. The learner says which way it will go, the replay goes on and shows it, then one input is changed and
  // the same is asked again. What was called first, right or not, is counted once per round and kept (save.pred).
  const pace = () => 1 / (Number($('#speed').value) || 1);
  const gate = () => { const f = st.program.functions[st.fi]; return (f && all(f, 'If')[0]) || null; };
  const branchAhead = (g) => st.trace.events.slice(st.ti).find((e) => e.t === 'branch' && e.id === g.id);
  const side = (g, yes) => (yes ? 'right side' : g.else ? 'left side' : 'way straight down');
  // On a phone the coach is below the canvas and the page scrolls: the fork and the two answers have to be on screen together,
  // so the coach is brought to the bottom of the screen, which leaves the canvas showing above it.
  function showCoach() { const c = $('#coach'); if (!c.hidden && getComputedStyle(c).position === 'static') c.scrollIntoView({ block: 'end' }); }
  function markAsk(g) {   // while it is asked: both ways out of the fork move, and the question itself stays readable
    document.querySelectorAll('#scene .ask').forEach((x) => x.classList.remove('ask', 'aim'));
    if (g) for (const s of ['.e[data-k="then:' + g.id + '"]', '.e[data-k="else:' + g.id + '"]', '.nd[data-id="' + g.test.id + '"]']) document.querySelectorAll('#scene ' + s).forEach((x) => x.classList.add('ask'));
  }
  function aim(g, yes) { document.querySelectorAll('#scene .e.ask').forEach((x) => x.classList.toggle('aim', yes != null && x.dataset.k === (yes ? 'then:' : 'else:') + g.id)); }
  function reason(g, taken) {   // what the wires of the question held, in the shape's own signs: "12 > 10 is yes"
    const ev = st.trace.events, t = g.test, val = (id) => { for (let i = st.ti - 1; i >= 0; i--) if (ev[i].t === 'val' && ev[i].id === id) return ev[i].s; return null; };
    const a = t.type === 'Binary' ? val(t.left.id) : null, b = t.type === 'Binary' ? val(t.right.id) : null;
    return (a != null && b != null ? a + ' ' + (CG.SYM[t.op] || t.op) + ' ' + b + ' is ' : 'The answer is ') + (taken ? 'yes' : 'no');
  }
  function setRound(k) { pred.k = k; api.clear(); st.inputs[st.program.functions[st.fi].name] = L().pages[pi].predict.rounds[k].slice(); api.runPanel(); }
  // What the page starts by itself (the next round, after a pause) is kept in pred.timer, so that it can be called off.
  function later(ms, fn) { const p = pred; clearTimeout(p.timer); p.timer = setTimeout(() => { p.timer = null; if (pred === p) fn(); }, ms); }
  function predStart() {
    pred = { k: 0, phase: 'ready', res: [], held: null, timer: null };
    api.hold = { msg: 'Call the path first: which one lights up next?', then: predAsk,
      when: (e) => { const g = gate(); return !!pred && !!g && (pred.phase === 'ready' || pred.phase === 'run') && e.t === 'val' && e.id === g.test.id && !!branchAhead(g); } };
    setRound(0);
  }
  // Leaving the page in any way (another page, lesson, puzzle, example or shared shape, or the coach closed) lets go of the replay.
  function predEnd() { if (!pred) return; clearTimeout(pred.timer); pred = null; api.hold = null; markAsk(null); if (st.hold != null) api.clear(); }
  // The run on screen was thrown away (Clear, a Run value retyped, the shape or its JavaScript changed, Home, Share) while a
  // round was under way: about to start, on its way to the fork, waiting there, or showing what was called. The editor says
  // so at once (api.onClear), the round is called off, and the page offers Run again. A round counts as seen only when its
  // replay has run to the end (predSeen).
  function predLost() {
    if (!pred || !['run', 'ask', 'show'].includes(pred.phase)) return;
    clearTimeout(pred.timer); pred.timer = null; pred.held = null;
    if (pred.res[pred.k] && !pred.res[pred.k].seen) pred.res.length = pred.k;   // what was called is not shown as the round's result
    pred.phase = 'ready'; markAsk(null); draw();
  }
  // Home has come in front: nothing goes on playing or waiting behind it (home.js clears the run), and no round starts by itself.
  function predRest() {
    if (!pred) return;
    predLost();
    if (pred.phase === 'gap') { clearTimeout(pred.timer); pred.timer = null; setRound(pred.k + 1); pred.phase = 'ready'; draw(); }
  }
  function predAsk() {   // the replay has just stopped at the fork
    const g = gate(); pred.taken = !!branchAhead(g).taken; pred.why = reason(g, pred.taken); pred.held = { trace: st.trace, at: st.hold }; pred.phase = 'ask';
    markAsk(g); draw(); showCoach();
  }
  function predRun(k) {   // play as far as the fork with this round's values
    if (!pred) return;
    setRound(k); pred.phase = 'run'; draw(); showCoach();
    const start = () => {
      if (pred.phase !== 'run') return;
      api.play();
      if (pred && pred.phase === 'run' && !api.playing()) { pred.phase = 'ready'; draw(); }   // it could not start
    };
    if (k) later(700 * pace(), start); else start();   // a moment to see the input that changed
  }
  // Is the replay the question was asked about still the one waiting: the same run, at the same place, made from the Run
  // values that are in the boxes now?
  const sameVals = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => x === b[i]);
  function holding() {
    const h = pred && pred.held, f = st.program.functions[st.fi];
    if (!h || !f || st.hold == null || st.hold !== h.at || st.trace !== h.trace) return false;
    const now = f.params.map((p, i) => { const v = (st.inputs[f.name] || [])[i]; return v == null ? '' : String(v); });
    return sameVals(st.given, now) && sameVals(st.given, [...document.querySelectorAll('#inputs input')].map((x) => x.value));
  }
  function pick(yes) {
    if (!pred || pred.phase !== 'ask') return;
    if (!holding()) { api.clear(); predLost(); return; }   // nothing is waiting for this call any more: it is not taken, and not counted
    const k = pred.k, id = L().id, ok = yes === pred.taken;
    pred.res[k] = { ok, said: yes, taken: pred.taken, why: pred.why, seen: false }; pred.phase = 'show';
    if (!Array.isArray(save.pred[id])) save.pred[id] = [];
    if (save.pred[id][k] == null) { save.pred[id][k] = ok ? 1 : 0; store(); if (CG.track) CG.track('branch_predict_r' + (k + 1) + (ok ? '_ok' : '_miss'), { id }); }   // only the first call ever counts
    markAsk(null); draw();
    api.resume();   // the rest of the run shows which side it was, and why: predSeen when it has ended, predLost if it is cleared first
    if (pred && pred.phase === 'show' && !api.playing()) api.clear();   // it could not go on
  }
  // A run has been shown to its end (api.onFinish). If it is the one a call was made about, the round is done: the side
  // that lit is on screen, so the coach says whether the call was right, then goes on to the next round or opens Next.
  function predSeen() {
    if (!pred) return;
    if (pred.phase === 'run') { pred.phase = 'ready'; draw(); return; }   // it never came to a fork
    if (pred.phase !== 'show') return;
    if (!pred.held || st.trace !== pred.held.trace) { predLost(); return; }
    const k = pred.k, more = k + 1 < L().pages[pi].predict.rounds.length;
    pred.res[k].seen = true; pred.held = null; pred.phase = more ? 'gap' : 'done'; draw(); showCoach();
    if (more) later(2200 * pace(), () => { if (pred.phase === 'gap') predRun(k + 1); });
  }
  api.onClear = predLost; api.onFinish = predSeen;
  function predView(page) {   // what the coach shows for the round and phase: { res, text, row }
    const f = st.program.functions[st.fi], vals = st.inputs[f.name] || [], g = gate(), k = pred.k, ph = pred.phase;
    const given = f.params.map((p, i) => esc(p) + ' is <b>' + esc(vals[i]) + '</b>').join(', ');
    // the buttons sit as the paths do: no on the left, yes on the right, each with the fork and its own arm drawn bright
    const arm = (yes) => `<svg width="30" height="24" viewBox="-20 -14 40 34"><path d="M0,-11L11,0L0,11L-11,0Z" class="g ctl thin"/><path d="M11,0Q17,0 17,6V15" class="s ctl"${yes ? '' : ' opacity=".22"'}/><path d="${g && !g.else ? 'M0,13.5V18' : 'M-11,0Q-17,0 -17,6V15'}" class="s ctl"${yes ? ' opacity=".22"' : ''}/></svg>`;
    const said = pred.res[k] && ph === 'show' ? pred.res[k].said : null;
    const btn = (yes) => `<button id="${yes ? 'cYes' : 'cNo'}" class="cpick${said === yes ? ' on' : ''}"${ph === 'show' ? ' disabled' : ''}>${arm(yes)}${yes ? 'Yes (right)' : g && !g.else ? 'No (straight down)' : 'No (left)'}</button>`;
    const res = g ? pred.res.filter((r) => r.seen).map((r) => `<div class="cres"><span class="${r.ok ? 'ok' : 'bad'}">${r.ok ? 'Right.' : 'Not this time.'}</span> ${esc(r.why)}, so the ${side(g, r.taken)} lit${r.ok ? '' : ', not the ' + side(g, !r.taken)}.</div>`).join('') : '';
    let text, row = '';
    if (g && (ph === 'ask' || ph === 'show')) {
      text = ph === 'show' ? 'You called <b>' + (said ? 'yes, the right side' : 'no, the ' + side(g, false)) + '</b>. Watch which one lights.'
        : (k ? 'Now one input has changed: ' + given + '. ' : 'The pulse is waiting at the fork, and ' + given + '. ') + '<b>Which path lights up next?</b>';
      row = '<div class="crow cpicks">' + btn(false) + btn(true) + '</div>';
    } else if (ph === 'done') text = page.predict.done;
    else if (ph === 'gap') text = 'Now the same shape again, with one input changed.';
    else {
      text = k ? 'Now one input has changed: ' + given + '. Press <b>Run</b>: the pulse stops at the fork again.' : page.text;
      row = `<div class="crow"><button id="cGo" class="primary"${ph === 'run' ? ' disabled' : ''}>Run</button></div>`;
    }
    return { res, text, row };
  }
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
    predEnd(); api.padBottom = L().pages[i].predict ? 236 : 190;   // the two answers and what was called make the coach taller
    pi = i; if (returnPuzzle == null) { save.at = { l: L().id, p: i }; store(); }
    $('#hand').hidden = true;
    // A page that makes moves always starts from the exact state the lesson expects, whatever was clicked meanwhile.
    if (rebuild || L().pages[i].act || L().pages[i].task || L().pages[i].predict || (i > 0 && L().pages[i - 1].task)) await loadPageState(i, fresh);
    if (L().pages[i].predict && token === my) predStart();
    if (L().pages[i].enter) L().pages[i].enter();
    draw();
    try { if (anim) await sleep(250); await runActs(L().pages[i], anim, my); } catch (e) { console.error('lesson step failed', e); }
    if (token !== my) return;
    busy = false; $('#hand').hidden = true; draw();
  }
  // An address or a saved place may name a page this lesson does not have (a lesson can lose a page between versions):
  // a page past the end is the last page, and anything that is not a page number is the first.
  const pageOf = (i, p) => { p = Math.floor(Number(p)); return p >= 0 ? Math.min(p, LESSONS[i].pages.length - 1) : 0; };
  let returnPuzzle;
  function open(i, page, target) {
    returnPuzzle = target;
    document.body.classList.toggle('demo', target != null);
    if (target != null) CG.puzzleView.styles();
    if (i < 0 || !LESSONS[i]) { close(); return; }
    li = i;
    if (CG.home) CG.home.hide();
    if (CG.track) CG.track('lesson_open', { id: LESSONS[i].id });
    if (CG.practice && CG.practice.open) CG.practice.open(-1);
    api.runLock = null; api.padBottom = 190;
    $('#coach').hidden = false; $('#examples').value = ''; $('#codeCard').classList.add('shut');
    // on a phone the coach sits below the canvas (style.css): bring it into view once, when a lesson opens
    go(pageOf(i, page), false, true).then(() => { const c = $('#coach'); if (li === i && !c.hidden && getComputedStyle(c).position === 'static') c.scrollIntoView({ block: 'nearest' }); });
    fill();
  }
  function close() {
    if (li < 0 && !pred && !document.body.classList.contains('demo')) return;
    document.body.classList.remove('demo');
    predEnd();
    token = null; li = -1; api.padBottom = 0; $('#coach').hidden = true; $('#hand').hidden = true; clearSpots(); fill();
  }
  function clearSpots() { document.querySelectorAll('.spot').forEach((x) => x.classList.remove('spot')); $('#canvas').classList.remove('spotting'); }
  function applySpots() {
    if (li < 0) return;
    const page = L().pages[pi], want = new Set();
    const spots = page.predict ? (pred && pred.k && (pred.phase === 'run' || pred.phase === 'ask') ? ['#inputs input'] : null) : page.spot;   // the input that changed
    if (spots && !busy) for (const s of spots) document.querySelectorAll(s).forEach((x) => want.add(x));
    document.querySelectorAll('.spot').forEach((x) => { if (!want.has(x)) x.classList.remove('spot'); });
    let inScene = false;
    want.forEach((x) => { x.classList.add('spot'); if (x.closest('#scene')) inScene = true; });
    $('#canvas').classList.toggle('spotting', inScene && !$('#canvas').classList.contains('ran') && !$('#canvas').classList.contains('running'));
  }
  const guidedEnd = () => returnPuzzle != null && (L().pages[pi+1]?.task || pi === L().pages.length-1);
  function draw() {
    const page = L().pages[pi], n = L().pages.length, last = pi === n - 1 || guidedEnd();
    const mode = page.task ? ['task', 'Your turn'] : page.predict ? ['wait', 'Your call'] : page.wait ? ['wait', 'Your move'] : page.act ? ['watch', 'Watch'] : ['read', ''];
    const pv = page.predict && pred ? predView(page) : null, calling = !!page.predict && !(pred && pred.phase === 'done');
    const blocked = busy || (page.wait && !waited) || (page.task && !solved) || calling;
    let h = `<div class="chead"><b>Lesson ${li + 1} · ${esc(L().title)}</b>${mode[1] ? `<span class="cmode ${mode[0]}">${mode[1]}</span>` : ''}<span class="cdots">${L().pages.map((p, k) => `<i class="${k === pi ? 'on' : k < pi ? 'past' : ''}"></i>`).join('')}</span><button id="cClose" title="Leave the lessons">×</button></div>`
      + (pv ? pv.res : '') + `<div id="cText">${pv ? pv.text : page.text}</div>` + (pv ? pv.row : '');
    if (page.task) h += `<div class="crow"><button id="cCheck" class="primary">Check my shape</button><button id="cHint">Hint</button><button id="cOver">Start over</button><span id="cMsg">${taskMsg}</span></div>`;
    h += `<div class="cnav"><button id="cBack"${pi || (li && returnPuzzle == null) ? '' : ' disabled'}>‹ Back</button>`
      + (page.act || page.predict ? `<button id="cReplay"${busy ? ' disabled' : ''}>Replay</button>` : '')
      + ((page.wait && !waited) || (page.task && !solved) || calling ? `<button id="cSkip" class="quiet">skip</button>` : '')
      + `<span class="grow"></span><button id="cNext" class="primary"${blocked ? ' disabled' : ''}>${last ? (returnPuzzle != null ? 'Try the puzzle' : li < LESSONS.length - 1 ? 'Next lesson ›' : 'Finish') : 'Next ›'}</button></div>`;
    $('#coach').innerHTML = h;
    $('#cClose').onclick = returnPuzzle == null ? close : () => CG.practice.open(returnPuzzle);
    $('#cBack').onclick = back; $('#cNext').onclick = next;
    if ($('#cReplay')) $('#cReplay').onclick = () => go(pi, true, true);
    if ($('#cSkip')) $('#cSkip').onclick = () => { waited = true; solved = true; next(); };
    if ($('#cGo')) $('#cGo').onclick = () => { if (pred && pred.phase === 'ready') predRun(pred.k); };
    if ($('#cYes') && pred.phase === 'ask') for (const yes of [false, true]) {
      const b = $(yes ? '#cYes' : '#cNo'), g = gate();
      b.onclick = () => pick(yes);
      // pointing at an answer with a mouse shows its path (a finger only taps, and must not leave one path looking chosen)
      b.onpointerenter = (e) => { if (e.pointerType === 'mouse') aim(g, yes); }; b.onpointerleave = () => aim(g, null);
    }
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
    if (guidedEnd()) return CG.practice.open(returnPuzzle);
    if (pi < L().pages.length - 1) { go(pi + 1, true, false); return; }
    save.done[L().id] = 1; store(); if (CG.track) CG.track('lesson_done', { id: L().id });
    if (li < LESSONS.length - 1) open(li + 1); else { close(); api.say('All nine lessons done. The Practice menu has more.'); }
  }
  function back() {
    if (pi > 0) go(pi - 1, false, true);
    else if (li > 0 && returnPuzzle == null) open(li - 1, LESSONS[li - 1].pages.length - 1);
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
  // Sharing while the replay waits at a fork lets go of it (api.clear says so to predLost). Home lets go of everything: home.js
  // clears whatever is playing or waiting, and predRest calls off a round that was about to start by itself.
  $('#share').addEventListener('click', () => { if (pred && st.hold != null) api.clear(); });
  document.addEventListener('keydown', (e) => {
    if (li < 0 || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    if (e.key === 'ArrowRight' && !$('#cNext').disabled) next(); else if (e.key === 'ArrowLeft') back();
  });
  fill();
  CG.lessons.open = open; CG.lessons.close = () => { if (li >= 0) close(); }; CG.lessons.state = () => ({ li, pi, busy, waited, solved, pred: pred && { k: pred.k, phase: pred.phase } }); CG.lessons.progress = () => save; CG.lessons.rest = predRest;
  // ?l= opens a lesson (and moves the saved place to it), unless the address also holds a share link: that is opened first
  // (share.js), and only if it cannot be opened does the usual start, this included, go ahead
  const q = new URLSearchParams(location.search);
  CG.lessons.boot = () => { if (q.get('l') != null) open(Math.max(0, LESSONS.findIndex((x) => x.id === q.get('l'))), +(q.get('page') || 0)); };
  if (!/^#[se]=/.test(location.hash)) CG.lessons.boot();
})();
