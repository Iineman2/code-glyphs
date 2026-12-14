// Code Glyphs · puzzles: read shapes, build shapes, fix shapes. Each check runs the shape on cases, some unseen,
// and scores it two ways: how few pieces it uses, and how few steps it takes.
(function () {
  'use strict';
  const CG = window.CG;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const evalArgs = (c) => c.map((s) => CG.value(s));   // plain data, read the same way as the Run values
  // a repair by moving: the same strokes as the original, in other places
  const bag = (fn) => { const out = []; CG.walk(fn.body, (n) => { if (!CG.STATEMENTS.has(n.type)) return; out.push(n.type === 'If' ? 'If ' + CG.genExpr(n.test) + (n.else ? ' else' : '') : n.type === 'While' ? 'While ' + CG.genExpr(n.test) : n.type === 'ForOf' ? 'ForOf ' + n.name + ' ' + CG.genExpr(n.iter) : n.type === 'For' ? 'For' : CG.genNode(n)); }); return out.sort().join('\n'); };
  const movesOnly = (prog, f, ex) => { const orig = CG.parse(ex.src).functions.find((x) => x.name === ex.fn); return bag(orig) === bag(f) ? '' : 'This one is solved by moving a stroke, not by adding or changing strokes. Press Start over to get the original back.'; };
  const blank = (fn, params) => 'function ' + fn + '(' + params.join(', ') + ') {\n}\n';
  const IS_PRIME = 'function isPrime(n) {\n  if (n < 2) {\n    return false;\n  }\n  let d = 2;\n  while (d * d <= n) {\n    if (n % d === 0) {\n      return false;\n    }\n    d += 1;\n  }\n  return true;\n}\n';

  const EX = [
    // ------------------------------------------------ marks and exits
    { id: 'r1', kind: 'read', stage: 'Marks and exits', title: 'A value goes through',
      teach: 'Values enter through the inlets on the top wall. A mark is a value: the same mark is the same value wherever it appears. Values flow in from the left, and an exit carries the result out through the wall.',
      src: 'function twice(n) {\n  return n + n;\n}\n', fn: 'twice', args: ['7'], q: 'n is 7. What does the shape leave with?' },
    { id: 'b1', kind: 'build', stage: 'Marks and exits', title: 'Your first exit',
      teach: 'Click a stroke to place it where the glowing dot is. Then fill its dashed sockets: click a combiner or a mark.',
      task: 'Make the shape leave with a plus b.', fn: 'sum', params: ['a', 'b'], 
      cases: [['2', '3'], ['10', '-4']], hidden: [['0', '0'], ['7', '7']], hint: 'Exit stroke, then the + combiner, then the mark a, then the mark b.' },
    { id: 'b2', kind: 'build', stage: 'Marks and exits', title: 'Combiners nest',
      teach: 'A combiner is itself a value, so it can sit inside another combiner. Whatever is wired into a socket is worked out before the combiner that owns the socket.',
      task: 'Leave with the average of a and b.', fn: 'average', params: ['a', 'b'], 
      cases: [['2', '4'], ['1', '2']], hidden: [['10', '0'], ['-3', '3']], hint: 'Place an exit, then pick ÷. Put + into its first socket and the number 2 into its second.' },
    { id: 'b10', kind: 'build', stage: 'Marks and exits', title: 'Round the edge',
      teach: 'The same value can be reached by different shapes. Fewer pieces is the tidier one.',
      task: 'A rectangle is w wide and h high. Leave with the distance all the way round it.', fn: 'perimeter', params: ['w', 'h'], 
      cases: [['3', '4'], ['1', '1']], hidden: [['0', '5'], ['10', '2'], ['1.25', '2']], hint: 'w plus h, then times 2.' },
    // ------------------------------------------------ gates
    { id: 'r2', kind: 'read', stage: 'Gates', title: 'A gate throws a side path',
      teach: 'A diamond is a question. If the answer is yes the path swings right. The hollow bubble marks the way out for no, which carries on down the spine.',
      src: 'function size(n) {\n  if (n < 0) {\n    return 0 - n;\n  }\n  return n;\n}\n', fn: 'size', args: ['-5'], q: 'n is -5. What does the shape leave with?' },
    { id: 'b3', kind: 'build', stage: 'Gates', title: 'Two ways out',
      teach: 'Count the holes in the wall to count the ways out of a shape.',
      task: 'Leave with whichever of a and b is bigger.', fn: 'bigger', params: ['a', 'b'], 
      cases: [['3', '9'], ['9', '3']], hidden: [['4', '4'], ['-2', '-7']], hint: 'A gate asking a > b, with an exit carrying a on its side path. Then a second exit on the spine carrying b.' },
    { id: 'b4', kind: 'build', stage: 'Gates', title: 'Gates in a row',
      teach: 'Gates on the same spine are asked in order, top first. An exit on a side path means the gates below never see that case.',
      task: 'Keep n between 0 and 10: below 0 leave with 0, above 10 leave with 10, otherwise leave with n.', fn: 'clamp', params: ['n'], 
      cases: [['-3'], ['25'], ['6']], hidden: [['0'], ['10'], ['11'], ['-1']], hint: 'Two gates, each with its own exit, then a third exit at the bottom carrying n.' },
    { id: 'b11', kind: 'build', stage: 'Gates', title: 'Which side of zero',
      teach: 'For a negative number, use the − combiner that has a single socket (under Combine, its tip says "negative"), or 0 minus the number.',
      task: 'Leave with 1 when n is above 0, with -1 when it is below 0, and with 0 when it is 0.', fn: 'sign', params: ['n'], 
      cases: [['5'], ['-5'], ['0']], hidden: [['1'], ['-1'], ['100'], ['0.5'], ['-0.5']], hint: 'Two gates with their own exits, and a third exit at the bottom.' },
    { id: 'r3', kind: 'read', stage: 'Gates', title: 'Wells and a fork that rejoins',
      teach: 'An amber well keeps a value under a mark. An amber pill with an arrow rewrites that well. A fork has a path for yes (right) and for no (left). A path that does not leave through the wall comes back to the spine.',
      src: 'function price(n) {\n  let p = n * 10;\n  if (n > 5) {\n    p = p - 5;\n  } else {\n    p = p + 2;\n  }\n  return p;\n}\n', fn: 'price', args: ['6'], q: 'n is 6. What does the shape leave with?' },
    { id: 'b5', kind: 'build', stage: 'Gates', title: 'Three outcomes',
      teach: 'Text is a value too. Pick "text" under Values and type it in the bar above the canvas.',
      task: 'Leave with the text "A" when score is 90 or more, "pass" when it is 50 or more, and "fail" otherwise.', fn: 'grade', params: ['score'],
      cases: [['95'], ['60'], ['10']], hidden: [['90'], ['50'], ['49'], ['89']], hint: 'The order of the two gates matters: ask about 90 first.' },
    { id: 'b12', kind: 'build', stage: 'Gates', title: 'Leap year',
      teach: 'A question is a value: yes or no. ∧ is yes only when both sides are yes. ∨ is yes when either side is. An exit can carry a question straight out.',
      task: 'Leave with yes if year can be divided by 4 but not by 100, or if it can be divided by 400. Otherwise leave with no. (year % 4 is what is left over after dividing by 4.)', fn: 'leap', params: ['year'],
      cases: [['2024'], ['2023'], ['1900'], ['2000']], hidden: [['2100'], ['1600'], ['4'], ['2026'], ['1800'], ['2200'], ['2400']], hint: 'It can be one exit: (year % 4 = 0 ∧ year % 100 ≠ 0) ∨ year % 400 = 0.' },
    { id: 'b13', kind: 'build', stage: 'Gates', title: 'The one in the middle',
      teach: 'A gate can sit on another gate\'s side path. Each path through the shape is one combination of answers.',
      task: 'a, b and c are three different numbers. Leave with the one that is neither the biggest nor the smallest.', fn: 'middle', params: ['a', 'b', 'c'],
      cases: [['1', '2', '3'], ['3', '1', '2'], ['2', '3', '1']], hidden: [['3', '2', '1'], ['1', '3', '2'], ['2', '1', '3'], ['-5', '10', '0'], ['4', '5', '6'], ['60', '50', '40'], ['7', '9', '8'], ['-1', '-3', '-2'], ['8', '2', '5'], ['20', '30', '10']], hint: 'First ask a > b. On each side you then know the order of two of them, and c can fall in three places.' },
    // ------------------------------------------------ rings
    { id: 'r4', kind: 'read', stage: 'Rings', title: 'A path that comes back', ask: 'turns',
      teach: 'A ring is a gate whose side path curls back to it. It goes round while the answer is yes, and leaves by the bubble when the answer is no.',
      src: 'function halvings(n) {\n  let k = 0;\n  while (n > 1) {\n    n = n / 2;\n    k += 1;\n  }\n  return k;\n}\n', fn: 'halvings', args: ['16'], q: 'n is 16. How many times does the ring go round?' },
    { id: 'b6', kind: 'build', stage: 'Rings', title: 'Your first ring',
      teach: 'A ring needs three things: a well that changes each turn, a question about that well, and a write inside the ring that moves it towards "no".',
      task: 'Leave with 1 + 2 + 3 + … + n. For n = 4 that is 10. For n = 0 it is 0.', fn: 'sumTo', params: ['n'], 
      cases: [['4'], ['1']], hidden: [['0'], ['10'], ['7']], hint: 'Two wells before the ring: a total starting at 0 and a counter starting at 1. Select a write and choose "add to" in the bar above the canvas.' },
    { id: 'f1', kind: 'fix', stage: 'Rings', title: 'The ring that never ends',
      teach: 'Run it with n = 3 and watch: the editor stops a ring that goes round for ever. Drag a stroke by its glyph and drop it on another dot to move it.',
      task: 'It should leave with the sum of the even numbers below n (for n = 7: 0 + 2 + 4 + 6 = 12). Move one stroke to fix it.', fn: 'sumEven', params: ['n'],
      src: 'function sumEven(n) {\n  let total = 0;\n  let i = 0;\n  while (i < n) {\n    if (i % 2 === 0) {\n      total += i;\n      i += 1;\n    }\n  }\n  return total;\n}\n', inputs: ['3'],
      must: movesOnly, cases: [['3'], ['7']], hidden: [['0'], ['1'], ['10']], hint: 'The counter only moves when the number is even. It has to move on every turn.' },
    { id: 'b14', kind: 'build', stage: 'Rings', title: 'To the power',
      teach: 'An inlet is a well too. A write can change it, and a ring can count it down.',
      task: 'n is a whole number, 0 or more. Leave with base multiplied by itself n times. For base = 2 and n = 5 that is 32. For n = 0 it is 1.', fn: 'power', params: ['base', 'n'], 
      cases: [['2', '5'], ['3', '2']], hidden: [['7', '0'], ['1', '9'], ['10', '3'], ['0', '4'], ['-2', '3'], ['-3', '2']], hint: 'A well starting at 1. A ring that goes round while n > 0, multiplying the well by base and taking 1 from n.' },
    { id: 'b15', kind: 'build', stage: 'Rings', title: 'How many digits',
      teach: 'There is no "drop the last digit" combiner. n % 10 is the last digit, so (n − n % 10) ÷ 10 is n without it.',
      task: 'n is a whole number, 0 or more. Leave with how many digits it has: 7 has 1, 40 has 2, 1234 has 4.', fn: 'digits', params: ['n'], 
      cases: [['7'], ['40'], ['1234']], hidden: [['0'], ['9'], ['10'], ['99999'], ['100000'], ['1234567']], hint: 'A count starting at 1. While n is 10 or more: drop its last digit and add 1 to the count.' },
    { id: 'b16', kind: 'build', stage: 'Rings', title: 'Each from the two before',
      teach: 'When two wells must change together, a third well can hold a value for a moment.',
      task: 'The sequence starts 0, 1, and every later number is the sum of the two before it: 0, 1, 1, 2, 3, 5, 8, … Leave with the number at position n, counting from 0. Position 6 holds 8.', fn: 'fib', params: ['n'],
      cases: [['6'], ['0'], ['1']], hidden: [['2'], ['10'], ['15']], hint: 'Two wells holding 0 and 1. Each turn: a new well gets their sum, the first takes the second, the second takes the sum, and n goes down by 1. Leave with the first.' },
    { id: 'b7', kind: 'build', stage: 'Rings', title: 'Walking a list',
      teach: 'The walk stroke goes round once for each item of a list. The amber mark at the top of its path is the current item.',
      task: 'Leave with how many numbers in list are above limit.', fn: 'countAbove', params: ['list', 'limit'], 
      cases: [['[1, 5, 9]', '4'], ['[2, 2]', '2']], hidden: [['[]', '0'], ['[7, 8, 9]', '0'], ['[-1, -5]', '-3']], hint: 'A well for the count, a walk over list, and inside it a gate that adds 1 to the count.' },
    { id: 'b8', kind: 'build', stage: 'Rings', title: 'An exit from inside a ring',
      teach: 'An exit inside a ring still runs right to the wall. It crosses the ring on its way, and the ring stops there.',
      task: 'Leave with the first negative number in list. If there is none, leave with empty.', fn: 'firstNegative', params: ['list'], 
      cases: [['[3, -2, -9]'], ['[1, 2]']], hidden: [['[]'], ['[-1]'], ['[0, 0, -4, 5]']], hint: '"empty" is under Values. The exit for "none" goes after the ring, on the spine.' },
    { id: 'b17', kind: 'build', stage: 'Rings', title: 'The largest',
      teach: 'The square brackets under Combine pick one item of a list by position. Positions start at 0, so list[0] is the first item.',
      task: 'list holds at least one number. Leave with the largest.', fn: 'largest', params: ['list'], 
      cases: [['[3, 9, 5]'], ['[-4, -2, -9]']], hidden: [['[7]'], ['[1, 2, 3, 4]'], ['[4, 3, 2, 1]'], ['[0, 0]'], ['[-11, -12]'], ['[0.5, 0.25]']], hint: 'A well starting at list[0]: put the mark list in a socket, select it, then click the square brackets and give it the number 0. Then walk the list and overwrite the well whenever the item is bigger.' },
    { id: 'b18', kind: 'build', stage: 'Rings', title: 'In order',
      teach: 'A well can remember the item before the current one.',
      task: 'Leave with yes if the numbers in list never go down from one to the next. Otherwise leave with no. An empty list counts as yes.', fn: 'ordered', params: ['list'],
      cases: [['[1, 2, 2, 5]'], ['[1, 3, 2]']], hidden: [['[]'], ['[4]'], ['[5, 4]'], ['[1, 2, 3, 0]'], ['[-3, -2, -1]'], ['[-20, -19]'], ['[-20, -30]']], hint: 'A well holding the previous item, starting at list[0]. Inside the walk: leave with no if the item is below it, then write the item into it. After the ring leave with yes.' },
    // ------------------------------------------------ shapes in shapes
    { id: 'b9', kind: 'build', stage: 'Shapes in shapes', title: 'Use a shape you already have',
      teach: 'A finished shape becomes a single octagon with its miniature inside. It takes values in and gives its exit value back. Double-click an octagon to look inside it.',
      task: 'Leave with how many even numbers are in list. Use the shape isEven for the question.', fn: 'countEven', params: ['list'], need: 'isEven',
      src: 'function isEven(n) {\n  return n % 2 === 0;\n}\n\nfunction countEven(list) {\n}\n', 
      cases: [['[1, 2, 4]'], ['[3, 5]']], hidden: [['[]'], ['[0]'], ['[10, 11, 12, 13, 14]']], hint: 'Click the isEven miniature under Shapes while the gate\'s socket is selected.' },
    { id: 'b19', kind: 'build', stage: 'Shapes in shapes', title: 'Counting primes',
      teach: 'Open isPrime from the strip at the bottom and read it first. A shape you can read is a shape you can trust.',
      task: 'Leave with how many primes there are from 2 up to and including limit. For limit = 10 that is 4 (2, 3, 5, 7). Use the shape isPrime.', fn: 'countPrimes', params: ['limit'], need: 'isPrime',
      src: IS_PRIME + '\nfunction countPrimes(limit) {\n}\n', 
      cases: [['10'], ['2']], hidden: [['1'], ['20'], ['30'], ['0'], ['3'], ['7']], hint: 'A count starting at 0 and a counter starting at 2. A ring while the counter is at most limit: a gate asking isPrime of the counter adds 1 to the count, then the counter moves on.' },
    // ------------------------------------------------ think
    { id: 't1', kind: 'build', stage: 'Think', title: 'Largest common divisor',
      teach: 'From here on the rules are all known. The work is finding the idea.',
      task: 'Leave with the largest whole number that divides both a and b. Both are positive. For 12 and 18 it is 6.', fn: 'gcd', params: ['a', 'b'],
      cases: [['12', '18'], ['7', '5']], hidden: [['9', '9'], ['100', '75'], ['1', '8'], ['17', '51']],
      hint: 'The answer for (a, b) is the same as the answer for (b, a % b). Keep replacing the pair until b is 0.' },
    { id: 't2', kind: 'build', stage: 'Think', title: 'Digits backwards',
      teach: 'Take a number apart from one end and build another from the other end.',
      task: 'n is a whole number, 0 or more. Leave with its digits reversed: 123 gives 321, and 40 gives 4.', fn: 'reverse', params: ['n'],
      cases: [['123'], ['40']], hidden: [['0'], ['7'], ['9001'], ['1200']],
      hint: 'n % 10 is the last digit. (n - n % 10) / 10 is n without its last digit.' },
    { id: 't6', kind: 'build', stage: 'Think', title: 'Whole root',
      teach: 'When you cannot compute an answer directly, you can walk up to it.',
      task: 'n is a whole number, 0 or more. Leave with the largest whole number whose square is not above n. For 17 that is 4, because 4 × 4 = 16 and 5 × 5 = 25.', fn: 'root', params: ['n'],
      cases: [['17'], ['16']], hidden: [['0'], ['1'], ['99'], ['100'], ['2']], hint: 'A well starting at 0. Keep adding 1 while the next number squared is still at most n.' },
    { id: 't3', kind: 'build', stage: 'Think', title: 'Never in debt',
      teach: 'One well can summarise everything seen so far.',
      task: 'steps is a list of numbers added one after another to a total that starts at 0. Leave with yes if the total never drops below 0 and ends at exactly 0. Otherwise leave with no.', fn: 'balanced', params: ['steps'],
      cases: [['[1, 1, -1, -1]'], ['[1, -1, -1, 1]'], ['[1, 1, -1]']], hidden: [['[]'], ['[-1, 1]'], ['[2, -2, 3, -3]'], ['[5]']],
      hint: 'Leave with no the moment the total goes below 0. After the ring, leave with the answer to "is the total 0?".' },
    { id: 't4', kind: 'build', stage: 'Think', title: 'Second place',
      teach: 'Two wells can hold a small ranking.',
      task: 'list holds at least two different numbers, none repeated. Leave with the second largest.', fn: 'second', params: ['list'],
      cases: [['[3, 9, 5]'], ['[9, 3]']], hidden: [['[1, 2]'], ['[-5, -2, -9]'], ['[4, 8, 6, 10, 2]'], ['[10, 9, 8, 7]']],
      hint: 'Start both wells from the first two items in the right order (list[0] and list[1]). When an item beats the best, the old best becomes second.' },
    { id: 't7', kind: 'build', stage: 'Think', title: 'The longest streak',
      teach: 'Some answers need two summaries at once: the current state, and the best state so far.',
      task: 'Leave with the length of the longest run of equal numbers standing next to each other in list. For [1, 1, 2, 2, 2, 1] that is 3. For an empty list it is 0.', fn: 'streak', params: ['list'],
      
      cases: [['[1, 1, 2, 2, 2, 1]'], ['[5]']], hidden: [['[]'], ['[1, 2, 3]'], ['[4, 4, 4, 4]'], ['[1, 2, 2, 1, 1, 1, 1]'], ['[0, 0, 1]']],
      hint: 'Three wells: the best run, the current run, and the previous item (start it at empty). Each item either extends the current run or restarts it at 1.' },
    { id: 't5', kind: 'build', stage: 'Think', title: 'The highest point',
      teach: 'A ring can carry two stories at once: where it is, and the most extreme place it has been.',
      task: 'Start from n (1 or more). While it is not 1: halve it if it is even, otherwise triple it and add 1. Leave with the largest value it ever holds, counting the start. For 6 that is 16.', fn: 'peak', params: ['n'],
      cases: [['6'], ['1']], hidden: [['7'], ['16'], ['27'], ['3']],
      hint: 'A well for the best so far, starting at n. After each change to n, a gate compares n with it.' },
  ];

  // Begin course judge
  // how many pieces a shape is made of: every stroke, combiner, mark and value placed in it
  const pieces = (f) => { let k = 0; CG.walk(f.body, (n) => { if (n.type !== 'Block') k++; }); return k; };
  // strokes placed after a point the path always leaves from can never run
  const leaves = (s) => s.type === 'Return' || s.type === 'Break' || s.type === 'Continue' || (s.type === 'If' && !!s.else && s.then.body.some(leaves) && s.else.body.some(leaves));
  function dead(block) {
    let gone = false;
    for (const s of block.body) {
      if (gone) return true;
      if (s.type === 'If' && (dead(s.then) || (s.else && dead(s.else)))) return true;
      if ((s.type === 'While' || s.type === 'ForOf' || s.type === 'For') && dead(s.body)) return true;
      if (leaves(s)) gone = true;
    }
    return false;
  }
  // Iterative path check before comparing results: reject cycles, depth >200 or >100k parts. Shared values count per occurrence.
  function tangled(v) {
    if (!v || typeof v !== 'object') return '';
    const on = new WeakSet(), todo = [[v, 0, false]]; let parts = 1;
    while (todo.length) {
      const [x, d, leaving] = todo.pop();
      if (leaving) { on.delete(x); continue; }
      if (on.has(x)) return 'circle';
      if (d > 200) return 'deep';
      on.add(x); todo.push([x, d, true]);
      const ks = Object.keys(x);
      if ((parts += ks.length) > 1e5) return 'big';
      for (const k of ks) { const y = x[k]; if (y && typeof y === 'object') todo.push([y, d + 1, false]); }
    }
    return '';
  }
  const TANGLED = { circle: 'a list or object that holds itself, so it never ends', deep: 'lists inside lists more than 200 deep', big: 'a value with more than 100,000 parts' };
  // check a program against a puzzle -> { ok, msg, show (case to load), pieces, steps, stars }
  function checkProgram(ex, prog) {
    const f = prog.functions.find((x) => x.name === ex.fn);
    if (!f) return { ok: false, msg: 'Keep the shape named "' + ex.fn + '".' };
    if (f.params.length !== ex.params.length) return { ok: false, msg: 'This shape needs exactly ' + ex.params.length + (ex.params.length === 1 ? ' inlet.' : ' inlets.') };
    // only the shape being judged and the shapes it uses have to be complete
    const byName = {}; prog.functions.forEach((g) => { byName[g.name] = g; });
    const seen = CG.reach(prog, f);
    for (const g of seen) if (CG.hasHole(g)) return { ok: false, msg: g === f ? 'Some sockets are still empty (the dashed rings).' : 'The shape "' + g.name + '", which this one uses, still has an empty socket.' };
    // a puzzle is solved with the pieces of this language, not with ready-made answers from outside it
    for (const g of seen) { const res = CG.resolve(g); let outside = ''; CG.walk(g, (n) => { if (n.type === 'Ident' && !res.bind.has(n.id) && !byName[n.name]) outside = outside || n.name; }); if (outside) return { ok: false, msg: '"' + outside + '" is not one of the pieces here. Build it from strokes, values and combiners.' }; }
    if (!f.body.body.length) return { ok: false, msg: 'The shape is still empty. Place a stroke.' };
    if (dead(f.body)) return { ok: false, msg: 'Some strokes can never run: they come after an exit (they are drawn faint). Remove them.' };
    if (ex.must) { const m = ex.must(prog, f, ex); if (m) return { ok: false, msg: m }; }
    const all = ex.cases.map((c) => [c, false]).concat((ex.hidden || []).map((c) => [c, true]));
    // what each case should give: worked out here while developing, read from a list in the published page
    const wants = (CG.WANT || {})[ex.id], ref = (CG.REF || {})[ex.id];
    if (!wants && !ref) return { ok: false, msg: 'This puzzle cannot be checked here.' };
    let steps = 0, used = 0, k = -1;
    for (const [c, unseen] of all) {
      k++;
      const want = wants ? wants[k] : ref.apply(null, evalArgs(c)), t = CG.run(prog, ex.fn, evalArgs(c));
      steps += t.steps || 0; used += (t.calls && t.calls[ex.need]) || 0;
      const knot = t.error ? '' : tangled(t.result);
      let same = false; if (!t.error && !knot) try { same = CG.same(t.result, want); } catch (e) { same = false; }
      if (!same) {
        const given = f.params.map((p, i) => p + ' = ' + c[i]).join(', ');
        return { ok: false, show: c, hidden: unseen, msg: (unseen ? 'It works on the cases shown, but not on this one. ' : '') + 'With ' + given + (t.error ? ' it stops: ' + t.error + '.' : knot ? ' it leaves with ' + TANGLED[knot] + '.' : ' it leaves with ' + CG.show(t.result) + '.') + ' It should leave with ' + CG.show(want) + '.' };
      }
    }
    // "use the shape X" is judged by what happened: X must really have been run, however it was reached
    if (ex.need && !used) return { ok: false, msg: 'Use the shape "' + ex.need + '" for this (it is under Shapes). It was never run.' };
    // pieces: the judged shape plus every shape it uses, except helpers that came with the puzzle and were left as they were
    const plain = (n) => JSON.stringify(n, (k, v) => (k === 'id' ? undefined : v)), given = {};
    if (ex.src) CG.parse(ex.src).functions.forEach((g) => { if (g.name !== ex.fn) given[g.name] = plain(g); });
    let count = 0; for (const g of seen) if (given[g.name] !== plain(g)) count += pieces(g);
    const out = { ok: true, pieces: count, steps, stars: 1, msg: 'Solved. It is right on all ' + all.length + ' cases, including ' + (ex.hidden || []).length + ' you were not shown.' };
    const par = (CG.PAR || {})[ex.id];
    if (par) { out.par = par; out.stars = 1 + (out.pieces <= par.p ? 1 : 0) + (out.steps <= par.s ? 1 : 0); }
    return out;
  }
  function readAnswer(ex, prog) {
    const t = CG.run(prog, ex.fn, evalArgs(ex.args));
    return ex.ask === 'turns' ? t.events.filter((e) => e.t === 'iter').length : t.result;
  }
  const judge = { checkProgram, readAnswer, pieces, dead, movesOnly, tangled };
  // Extend the existing starter controller before any answer can be submitted.
  if (CG.practice?.acceptCourse) {
    Object.assign(CG.practice,judge);
    CG.practice.acceptCourse(EX);
    return;
  }
  CG.practice = { EX, ...judge };
  // End course judge
  if (typeof document === 'undefined' || !document.querySelector || !CG.api) return;

  // ---------------------------------------------------------------- the puzzle card
  const $ = (s) => document.querySelector(s), api = CG.api, st = api.st;
  // The editor keeps its live controls and selection. Put them back in their original
  // positions when a lesson, example or shared shape takes over.
  const root = document.documentElement, places = [], boardPlaces = [];
  const compact = window.matchMedia('(max-width: 900px)');
  function move(el, parent, before = null, saved = places) {
    const place = document.createComment('');
    el.before(place); saved.push([el, place]); parent.insertBefore(el, before);
  }
  function restore(saved) {
    for (const [el, place] of saved.splice(0).reverse()) place.replaceWith(el);
  }
  function syncInlineBoard(wasInline = boardPlaces.length > 0) {
    restore(boardPlaces);
    const slot = $('#inlineBoard');
    const showInline = !!slot && compact.matches && root.dataset.puzzle === 'read';
    if (showInline) {
      const example = $('#practiceCard .workEx');
      if (example) move(example, slot, null, boardPlaces);
      move($('#boardTools'), slot, null, boardPlaces);
      move($('#stage'), slot, null, boardPlaces);
    }
    if (wasInline !== showInline && st.scene && !showInline) api.fit();
  }
  function renderCard(card, html) {
    const wasInline = boardPlaces.length > 0;
    restore(boardPlaces);
    const frame = st.opening;
    if (frame?.markup === html) card.replaceChildren(frame.card.cloneNode(true));
    else {
      card.innerHTML = html;
      if (frame) {
        frame.markup = html;
        frame.card = document.createDocumentFragment();
        frame.card.append(...card.cloneNode(true).childNodes);
      }
    }
    syncInlineBoard(wasInline);
  }
  compact.addEventListener?.('change', () => { syncInlineBoard(); if (st.scene) api.fit(); });
  function styles() {
    let css = $('#puzzleStyle');
    if (!css) {
      css = document.createElement('link');
      css.id = 'puzzleStyle'; css.rel = 'stylesheet'; css.href = 'puzzle.css'; document.head.appendChild(css);
    }
    css.onload = () => { if (st.scene) api.fit(); };
  }
  function puzzleMode(kind, movesOnly, course = false) {
    if (CG.embed) return;
    if (kind && !course) window.scrollTo(0, 0);
    if (!course) delete root.dataset.course;
    CG.puzzleMotion?.();
    if (kind && kind !== 'locked' && !CG.predict) CG.puzzleView.fade?.();
    restore(boardPlaces);
    if (kind && !places.length) {
      styles();
      const bar = $('#puzzleBar'), board = $('#boardTools');
      for (const s of ['.brand', '#homeBtn', '#browseBtn']) move($(s), bar);
      for (const s of ['#fit', '#undo']) move($(s), board);
      move($('#practiceCard'), $('main'), $('#puzzleWorkspace'));
      move($('#palette'), $('#puzzleWorkspace'), $('#backToTask'));
      move($('header'), document.body, $('#legal'));
      $('#browseBtn').textContent = 'All puzzles';
      bar.hidden = board.hidden = $('#backToTask').hidden = false;
    }
    if (kind) {
      root.dataset.puzzle = kind;
      if (!course || kind !== "read") CG.predict?.syncLegend();
      const guide = $('#boardGuide');
      guide.hidden = kind === 'locked' || kind === 'read';
      guide.textContent = movesOnly ? 'Drag a stroke to a gap to move it into place.'
        : kind === 'fix' ? 'Select a piece to change it, or drag a stroke to a gap.'
        : 'Choose a stroke to start. Select a dashed socket to fill it with a value.';
    } else if (places.length) {
      delete root.dataset.puzzle;
      CG.predict?.syncBoard();
      restore(places);
      $('#browseBtn').textContent = 'Puzzles (1,080)';
      $('#puzzleBar').hidden = $('#boardTools').hidden = $('#backToTask').hidden = true;
      $('#boardGuide').hidden = true;
      if (st.scene) api.fit();
    }
  }
  function jump(el) {
    if (!el) return;
    el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'start' });
  }
  $('#boardPieces').onclick = () => jump([...document.querySelectorAll('#palette button')].find(b=>b.offsetWidth));
  $('#backToTask').onclick = () => jump($('#practiceCard h1'));
  $('#practiceCard').addEventListener('click', (e) => {
    if (e.target.closest('[data-edit-shape]')) jump($('#boardTools h2'));
  });
  const editButton = (kind) => CG.embed ? '' : '<button class="primary editShape" data-edit-shape>' + (kind === 'build' ? 'Build shape' : 'Edit shape') + ' ↓</button>';
  const inlineBoard = CG.embed ? '' : '<div id="inlineBoard"></div>';
  CG.puzzleView = {
    mode: puzzleMode, styles, editButton, inlineBoard, renderCard,
    onFade: () => CG.predict?.upgradeCourseRead?.(cur >= 0 && EX[cur].kind === 'read' ? { pr, draw } : null),
  };
  // Share in-flight lazy scripts and retry failed loads.
  const fetching = {};
  function fetchJs(src, ready, name) {
    if (ready()) return Promise.resolve(ready());
    return fetching[src] || (fetching[src] = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      const failed = (why) => { s.remove(); delete fetching[src]; reject(new Error(why)); };
      s.src = src; s.async = true; s.dataset.lazy = src.slice(3, -3);
      s.onload = () => { if (ready()) { delete fetching[src]; resolve(ready()); } else failed(name + ' did not start'); };
      s.onerror = () => failed(name + ' could not be loaded');
      document.head.appendChild(s);
    }));
  }
  CG.puzzleView.fade = () => fetchJs('js/puzzle-motion.js', () => CG.puzzleMotion, 'Puzzle effects').catch(() => {});
  CG.puzzleView.fetchJs = fetchJs;
  const isItch = () => typeof CG.ITCH_HOST === 'boolean' ? CG.ITCH_HOST : /(?:^|\.)itch\.zone$/i.test(location.hostname);
  // maker.js replaces the stub.
  if (!CG.maker && $('#makerBtn')) {
    const load = async () => { await CG.startGame?.(); return fetchJs('js/maker.js', () => (CG.maker && CG.maker !== lazy ? CG.maker : null), 'Make puzzle'); };
    let asked = null;    // presses made while it loads open the dialog once
    const lazy = {
      show: () => asked || (asked = load().then((m) => { asked = null; m.show(); }, (e) => { asked = null; api.say(e.message + '. Try again.'); })),
      hide: () => {},
      build: () => load().then((m) => m.build()),
      load, last: null,
    };
    CG.maker = lazy;
    $('#makerBtn').onclick = () => { lazy.show(); };
  }
  // Keep the stub's unlock storage in sync with bank.js so a key can be saved before it loads.
  if (!CG.bank) {
    const stub = {}, real = async () => { await CG.startGame?.(); return fetchJs('js/bank.js', () => (CG.bank && CG.bank !== stub ? CG.bank : null), 'The puzzle bank'); };
    for (const k of ['ready', 'loadIndex', 'load', 'loadChunk', 'get']) stub[k] = (...a) => real().then((b) => b[k](...a));
    stub.upgrade = (...a) => (isItch() ? Promise.reject(new Error('locked')) : real().then((b) => b.upgrade(...a)));
    for (const k of ['peek', 'meta', 'title', 'toPuzzle', 'answer', 'stops', 'daily']) stub[k] = () => null;
    for (const k of ['entries', 'list', 'tiers']) stub[k] = () => [];
    for (const k of ['prefetch', 'locked']) stub[k] = () => false;
    const UKEY = 'cg_unlock_v1', plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o) && Object.getPrototypeOf(o) === Object.prototype;
    const keyOk = (k) => typeof k === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{7,127}$/.test(k);
    const baseOk = (u) => {
      if (typeof u !== 'string' || !u) return null;
      try {
        const x = new URL(u, location.href), p = x.protocol, h = x.hostname;
        if (x.username || x.password || x.search || x.hash) return null;
        if (!(p === 'https:' || (p === 'http:' && (h === 'localhost' || h === '127.0.0.1')))) return null;
        return x.href.replace(/\/?$/, '/');
      } catch (e) { return null; }
    };
    const saved = () => { if (isItch()) return {}; try { const o = JSON.parse(localStorage.getItem(UKEY) || 'null'); return plain(o) ? o : {}; } catch (e) { return {}; } };
    const unlock = () => { if (isItch()) return { key: null, base: null }; const o = saved(); return { key: keyOk(o.key) ? o.key : null, base: baseOk(o.base) || baseOk((window.CG_SITE || {}).paidBase) || null }; };
    stub.setUnlock = (o) => {
      if (isItch()) return false;
      o = o && typeof o === 'object' && !Array.isArray(o) ? o : {}; const s = saved(), n = {};
      if (o.key != null && !keyOk(o.key)) return false;
      if (o.baseUrl != null && !baseOk(o.baseUrl)) return false;
      const k = 'key' in o ? o.key : s.key, b = 'baseUrl' in o ? (o.baseUrl == null ? null : baseOk(o.baseUrl)) : s.base;
      if (keyOk(k)) n.key = k; if (baseOk(b)) n.base = baseOk(b);
      try { if (n.key || n.base) localStorage.setItem(UKEY, JSON.stringify(n)); else localStorage.removeItem(UKEY); } catch (e) { return false; }
      return true;
    };
    stub.unlock = unlock; stub.keyOk = keyOk; stub.canUnlock = () => { const u = unlock(); return !!(u.key && u.base); };
    stub.real = real; CG.bank = stub;
  }

  let cur = -1, answered = false, failed = null, pr = null;
  const resetPr = (ex) => { pr = { tried: false, revealed: false, curArgs: ex?.kind === 'read' ? ex.args.slice() : null, freshRound: 0, exOpen: false, exStep: 0, lastTyped: '', lastRes: '' }; };
  const KEY = 'codeglyphs.practice.v1';
  let done = {};
  try { done = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { done = {}; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(done)); } catch (e) { /* private mode */ } };
  const stars = (n) => '★'.repeat(n || 0);
  const label = (ex, i) => (i + 1) + ' · ' + ex.title + (done[ex.id] ? '  ' + stars(done[ex.id]) : '');

  function fillSelect() {
    const sel = $('#practice');
    const stamp = EX.map(ex=>done[ex.id]||0).join(',');
    if (sel.dataset.progress===stamp) { sel.value=cur; return; }
    sel.dataset.progress=stamp;
    sel.innerHTML = '<option value="-1">choose a puzzle…</option>';
    let group = null, stage = '';
    EX.forEach((ex, i) => {
      if (ex.stage !== stage) { stage = ex.stage; group = document.createElement('optgroup'); group.label = stage; sel.appendChild(group); }
      const o = document.createElement('option'); o.value = i; o.textContent = label(ex, i); group.appendChild(o);
    });
    sel.value = cur;
  }
  let prepared = false, scrolled = window.scrollY;
  // Reading scrollY during a switch forces an extra layout of the old puzzle.
  window.addEventListener('scroll', () => { scrolled = window.scrollY; }, { passive:true });
  function open(i, fresh, preparing = false) {
    if (prepared) {
      prepared = false;
      root.classList.remove('prepared');
      if (i === 0 && cur === 0 && root.dataset.course === 'r1' && !fresh && !$('#home').hidden) {
        CG.home.hide();
        CG.track('puzzle_open', {id:EX[0].id, repeat:false});
        $('#practiceCard h1').focus({preventScroll:true});
        return;
      }
    }
    cur = i; answered = false;
    const card = $('#practiceCard'), code = $('#codeCard');
    if (i < 0 || !EX[i]) { resetPr(null); puzzleMode(null); card.hidden = true; code.classList.remove('shut', 'locked'); api.runLock = null; fillSelect(); return; }
    // Removing a focused title after changing modes forces layout of the old
    // card under the new rules. Release focus while its layout is still valid.
    // Move focus from a live control when navigating. An unprompted
    // programmatic replacement need not steal focus from the document.
    const focusTask = document.activeElement.matches('button,input,select,textarea,a,[role=button]');
    if (card.contains(document.activeElement)) document.activeElement.blur();
    const ex = EX[i]; resetPr(ex);
    if (!preparing && CG.home && !$('#home').hidden) CG.home.hide();
    CG.lessons?.close?.();
    puzzleMode(ex.kind, false, true);
    if (!CG.embed) {
      root.dataset.course = ex.id;
      try {
        const u=new URL(location.href);
        if (u.searchParams.has('p') && !u.hash && !u.searchParams.has('pz')) {
          u.searchParams.set('p',ex.id);
          history.replaceState(history.state,'',u.href);
        }
      } catch {} // Some file viewers disallow history changes.
    }
    const inputs = {}; inputs[ex.fn] = (ex.kind === 'read' ? pr.curArgs : ex.inputs || ex.cases[0]).slice();
    // Preserve unfinished builds and fixes.
    const ctx = ex.kind === 'read' ? null : 'p:' + ex.id;
    let kept = ctx && !fresh ? api.saved(ctx) : null, stale = false;
    if (kept) { const g = CG.parse(kept.src).functions.find((x) => x.name === ex.fn); if (!g || g.params.length !== ex.params.length) { kept = null; stale = true; } }
    if (ctx && (fresh || stale)) api.forget(ctx);
    let shown = ex.fn;
    if (kept) {   // the Run values of every shape, and the shape that was open, come back too
      const fns = CG.parse(kept.src).functions, vals = kept.inputs && typeof kept.inputs === 'object' ? kept.inputs : {};
      for (const g of fns) { const was = vals[g.name]; if (Array.isArray(was) && was.length === g.params.length && was.every((x) => typeof x === 'string')) inputs[g.name] = was.slice(); }
      if (fns.some((g) => g.name === kept.open)) shown = kept.open;
    }
    st.opening = CG.lessons?.opening?.(ex.id,kept);
    api.load(kept ? kept.src : ex.src || blank(ex.fn, ex.params), inputs, shown, ctx, ex.kind === 'read' ? { from: { read: ex.id }, mounting: !CG.embed } : {mounting: !CG.embed && !!CG.predict && /^b[12]$/.test(ex.id)});
    code.classList.toggle('shut', !st.codeBad); code.classList.toggle('locked', ex.kind === 'read');
    api.runLock = ex.kind === 'read' ? () => (answered || pr.revealed ? '' : 'Answer first to run the shape.') : null;
    $('#examples').value = '';
    if (!preparing) CG.track('puzzle_open', { id: ex.id, repeat: !!done[ex.id] });
    fillSelect();
    draw();
    if (ex.kind === 'read' && st.scene) {
      // Short expressions get their final framing directly from the visible ink.
      if (!CG.predict || CG.embed || st.scene.nodes.length >= 12) api.fit();
      CG.predict?.syncBoard();
      if (!st.view) api.fit();
    }
    st.opening = null;
    if (ex.kind === 'read' && !CG.embed && !CG.predict) CG.puzzleView.fade?.()?.then?.(CG.puzzleView.onFade);
    if (!CG.embed && !preparing) {
      if (focusTask) card.querySelector('h1').focus({ preventScroll: true });
      if (scrolled || (focusTask && window.scrollY)) window.scrollTo(0, 0);
    }
    if (stale) api.say('Your saved attempt no longer fits this puzzle, so it starts fresh.');
  }
  function draw(result, opts) {
    const ex = EX[cur], card = $('#practiceCard'), read = ex.kind === 'read', PR = !CG.embed && read && CG.predict;
    card.hidden = false; if (pr) pr.lastRes = result || '';
    const kind = { read: 'Predict', build: 'Build', fix: 'Fix' }[ex.kind], par = (CG.PAR || {})[ex.id];
    const prompt = PR ? PR.taskText(ex, pr.curArgs, pr.freshRound > 0) : read ? ex.q : ex.task;
    let h = `<div class="cardhead"><span class="pk ${ex.kind}">${kind}</span> <span class="hint">${esc(ex.stage)} · ${cur + 1} of ${EX.length}</span></div>`
      + `<h1 class="ptitle" tabindex="-1">${esc(ex.title)}${done[ex.id] ? ' <span class="stars">' + stars(done[ex.id]) + '</span>' : ''}</h1>`
      + `<p class="task">${esc(prompt)}</p>`;
    if (PR && ex.id === 'r1') h = PR.inletHeading(pr.curArgs[0], CG.courseSize || EX.length, stars(done[ex.id]));
    if (PR && !answered && !pr.revealed) h += PR.workedExampleHtml(ex, pr.curArgs, pr.exStep, pr.exOpen);
    if (read) {
      h += inlineBoard;
      if (!pr.revealed) h += `<div class="prow"><input type="text" id="pAnswer" aria-label="Your prediction" placeholder="Your prediction" spellcheck="false" value="${esc(pr.lastTyped)}"${answered ? ' disabled' : ''}><button id="pCheck"${answered ? ' disabled' : ' class="primary"'}>Check answer</button></div>`;
    } else h += `<div class="prow">${editButton(ex.kind)}<button id="pCheck">Check my shape</button></div>`;
    h += `<div id="pResult" role="status" tabindex="-1">${result || ''}</div>`
      + `<details class="caseDetails"><summary>Help</summary><p class="teach">${esc(ex.teach)}</p>`
      + (par ? `<p class="parline">Three stars: solve it with at most ${par.p} pieces and ${par.s} steps.</p>` : '') + '</details>';
    if (!read) h += '<div class="prow secondary"><button id="pHint">Hint</button><button id="pReset">Start over</button></div>';
    const hasNext = cur < EX.length - 1, solved = (PR ? answered : done[ex.id]) && hasNext;
    h += `<div class="prow ${solved ? 'nextRow' : 'nav'}"><button id="pPrev"${cur ? '' : ' disabled'}>‹ Previous</button><button id="pNext"${solved ? ' class="primary"' : ''}${hasNext ? '' : ' disabled'}>Next ›</button></div>`;
    if (!CG.embed && (PR ? answered : done[ex.id]) && window.CG_SITE?.sampler && (ex.id === 'r1' || (Object.keys(done).length >= 2 && !CG.bank?.canUnlock?.()))) {
      h += `<div class="prow afterSecondary"><button id="pSample">${ex.id === 'r1' ? 'Try a harder puzzle' : 'Try a hard puzzle →'}</button></div>`;
    }
    renderCard(card, h);
    if (!CG.embed && !done[ex.id]) $('#pNext').hidden = true;
    $('#pPrev').onclick = () => open(cur - 1); $('#pNext').onclick = () => open(cur + 1);
    const sample = $('#pSample');
    if (sample) sample.onclick = () => CG.openTeaser(ex.id === 'r1' ? 3 : 0);
    const chk = $('#pCheck'); if (chk) chk.onclick = read ? checkRead : checkBuild;
    if (read) {
      const a = $('#pAnswer'); if (a) a.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') checkRead(); };
      if (PR) PR.wireCourseRead({ ex, st: pr, card, draw, reload: reloadRead, ans: () => currentReadAns(ex), answered, again: () => answered = false });
    } else {
      $('#pHint').onclick = () => { if (!CG.embed) card.querySelector('.caseDetails').open = true; $('#pResult').innerHTML = `<span class="hintline">${esc(ex.hint)}</span>`; CG.predict?.revealResult($("#pResult")); };
      $('#pReset').onclick = () => open(cur, true);
    }
    const w = $('#pWatch'); if (w) w.onclick = () => api.watch(ex.fn, failed);
    if (!read) CG.predict?.guideBuild();
    if (result && !CG.embed && !opts?.keepFocus) (CG.predict?.revealResult || (e => e?.focus()))($('#pResult'));
  }
  function reloadRead() {
    const ex = EX[cur], inputs = {}; inputs[ex.fn] = (pr.curArgs || ex.args).slice();
    api.load(ex.src, inputs, ex.fn, null, { from: { read: ex.id }, keepView: true });
  }
  const currentReadAns = (ex) => CG.practice.readAnswer(Object.assign({}, ex, { args: pr.curArgs || ex.args }), CG.parse(ex.src));
  function checkRead() {
    if (answered || (pr && pr.revealed)) return;
    const ex = EX[cur], inp = $('#pAnswer'), raw = inp ? inp.value.trim() : '';
    if (!raw) { inp?.focus(); return; }
    pr.lastTyped = raw;
    const actual = currentReadAns(ex), PR = !CG.embed && CG.predict;
    let mine; try { mine = CG.value(raw); } catch (e) { mine = raw; }
    const right = CG.same(mine, actual) || String(raw).toLowerCase() === String(CG.show(actual)).toLowerCase() || (typeof actual === 'string' && raw === actual);
    CG.track('puzzle_attempt', { id: ex.id, right, helped: !!(pr.helped || pr.tried || pr.freshRound) });
    const finishSolve = (what) => {
      answered = true; $('#codeCard').classList.remove('locked');
      const repeat = !!done[ex.id];
      done[ex.id] = 1; save();
      CG.track('puzzle_solved', { id: ex.id, stars: 1, repeat, helped: pr.helped || pr.tried || pr.freshRound > 0 });
      draw(`<span class="ok">Right. ${esc(what)}</span>`);
      fillSelect(); reloadRead(); api.play();
    };
    if (PR) { PR.courseCheckRead({ ex, pr, raw, actual, mine, right, draw, onSolve: finishSolve }); return; }
    const what = ex.ask === 'turns' ? 'It goes round ' + actual + (actual === 1 ? ' time' : ' times') : 'It leaves with ' + CG.show(actual);
    if (right) { finishSolve(what); return; }
    pr.tried = pr.revealed = true; $('#codeCard').classList.remove('locked');
    draw(`<span class="bad">Not this time. ${esc(what)}. Watch the run and find where your reading went another way.</span>`);
    reloadRead(); api.play();
  }
  function checkBuild() {
    if (!api.ready()) { draw('<span class="bad">The JavaScript pane has a mistake, so the shape is not what is written there. Fix it first, then check again.</span>'); return; }
    const ex = EX[cur], r = CG.practice.checkProgram(ex, st.program);
    if (CG.gen(st.program) !== CG.gen(CG.parse(ex.src || blank(ex.fn, ex.params)))) CG.track('puzzle_attempt', { id: ex.id, right: r.ok });
    if (r.ok) {
      done[ex.id] = Math.max(done[ex.id] || 0, r.stars); save();
      if (CG.track) CG.track('puzzle_solved', { id: ex.id, stars: r.stars, pieces: r.pieces, steps: r.steps });
      const score = r.par ? `<div class="score"><span class="stars">${stars(r.stars)}</span><span class="dimstars">${'★'.repeat(3 - r.stars)}</span> Your shape: <b class="${r.pieces <= r.par.p ? 'ok' : ''}">${r.pieces} pieces</b> (par ${r.par.p}), <b class="${r.steps <= r.par.s ? 'ok' : ''}">${r.steps} steps</b> (par ${r.par.s}).</div>` : '';
      draw(`<span class="ok">${esc(r.msg)}</span>${score}`); fillSelect(); return;
    }
    failed = r.show || null;
    if (failed) api.showCase(ex.fn, failed);
    draw(`<span class="bad">${esc(r.msg)}</span>` + (r.show ? ` <button id="pWatch">Watch this case</button>` : ''));
  }
  $('#practice').onchange = (e) => open(+e.target.value);
  $('#examples').addEventListener('change', () => open(-1));
  $('#codeCard .cardhead').addEventListener('click', () => { const c = $('#codeCard'); if (c.classList.contains('locked')) { api.say('The JavaScript stays hidden until you have answered.'); return; } c.classList.toggle('shut'); });
  // The question remains unshareable after closing the card until solved or replaced.
  api.shareLock = () => {
    const id = st.from && st.from.read;
    if (!id || done[id]) return '';
    if (cur >= 0 && EX[cur].id === id) return answered || (pr && (pr.tried || pr.revealed)) ? 'That answer was not right yet. Answer the puzzle first. Then its shape can be shared.' : 'Answer the puzzle first. Then its shape can be shared.';
    return 'This shape is a reading puzzle you have not solved yet. Solve it first, or open another shape to share.';
  };
  fillSelect();
  if (CG.courseSize) {
    CG.practice.acceptCourse = list => {
      EX.splice(1, 0, ...list.slice(1));
      delete CG.practice.acceptCourse;
      fillSelect();
    };
    CG.practice.prepareFirst = () => {
      if (prepared || cur >= 0 || $('#home').hidden || CG.intent || location.hash) return;
      root.classList.add('prepared');
      open(0, false, true);
      prepared = true;
    };
  }
  CG.practice.open = open; CG.practice.progress = () => done;
  // A valid share link takes precedence.
  const want = new URLSearchParams(location.search).get('p');
  CG.practice.boot = () => { if (want != null) open(Math.max(0, EX.findIndex((x) => x.id === want))); };
  if (!/^#[se]=/.test(location.hash)) CG.practice.boot();
})();
