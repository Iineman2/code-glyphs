// Code Glyphs · render: turns a laid-out shape into SVG. Colour law:
// violet = the order things happen in, mint = values, amber = something changes, ice = the wall and its exits.
(function () {
  'use strict';
  const CG = window.CG;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------------------------------------------------------------- marks: one per name, the same every time
  const names = new Map(), taken = new Set(), takenShape = new Map(), takenHue = new Map();
  CG.sigilReset = () => { names.clear(); taken.clear(); takenShape.clear(); takenHue.clear(); };
  // Hand out marks for a whole program at once, in a fixed order, so a name's mark never depends on which shape was opened first.
  CG.sigilPlan = (list) => { list.slice().sort().forEach((n) => slot(n)); };
  // None of these may look like a combiner (+ − × ÷ % = ≠ < > ∧ ∨), a value (dot = yes, ring = no, slash = empty)
  // or the plus of an empty socket: a mark only ever means "this name".
  const MARKS = [
    (c) => `<path d="M0,-4.6L4.6,3.6H-4.6Z" fill="${c}" stroke="${c}"/>`,                                   // solid triangle, point up
    (c) => `<path d="M0,4.6L4.6,-3.6H-4.6Z" fill="${c}" stroke="${c}"/>`,                                   // solid triangle, point down
    (c) => `<rect x="-3.8" y="-3.8" width="7.6" height="7.6" stroke="${c}" fill="none"/>`,                  // open square
    (c) => `<rect x="-2.9" y="-2.9" width="5.8" height="5.8" fill="${c}" stroke="${c}"/>`,                  // solid square
    (c) => `<path d="M-4.6,2.8A4.6,4.6 0 0 1 4.6,2.8" stroke="${c}" fill="none"/>`,                         // dome
    (c) => `<path d="M-4.6,-1.4A4.6,4.6 0 0 0 4.6,-1.4Z" fill="${c}" stroke="${c}"/>`,                      // solid bowl
    (c) => `<circle cy="-3" r="1.7" fill="${c}"/><circle cx="-3.2" cy="2.6" r="1.7" fill="${c}"/><circle cx="3.2" cy="2.6" r="1.7" fill="${c}"/>`,   // three dots
    (c) => `<circle cy="-3.2" r="1.9" fill="${c}"/><circle cy="3.2" r="1.9" fill="${c}"/>`,                 // two dots, one above the other
    (c) => `<path d="M-5,1.2C-3.2,-3.6 -1.2,-3.6 0,0C1.2,3.6 3.2,3.6 5,-1.2" stroke="${c}" fill="none"/>`,  // wave
    (c) => `<path d="M2.2,-4.7A4.9,4.9 0 1 0 2.2,4.7A3.7,3.7 0 1 1 2.2,-4.7Z" fill="${c}" stroke="${c}"/>`,            // crescent
    (c) => `<path d="M-4.4,-3.8V3.8L4.4,-3.8V3.8Z" stroke="${c}" fill="none"/>`,                            // bow tie
    (c) => `<path d="M-1.8,-4.8V4.8M1.8,-4.8V4.8M-4.8,-1.8H4.8M-4.8,1.8H4.8" stroke="${c}"/>`,              // hash
  ];
  // Distinct hues kept away from the three semantic role colours (violet ~258, mint ~161, amber ~34) as long as unused slots remain.
  const HUES = [200, 345, 56, 222, 312, 98, 185, 8, 292, 76, 128, 238];
  const SLOTS = MARKS.length * HUES.length;
  function slot(name) {
    if (names.has(name)) return names.get(name);
    let h = 2166136261;
    for (const ch of String(name)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
    // two names never share a mark: when all 144 are in use, a further round starts, drawn with a dot above the mark
    const round = Math.floor(taken.size / SLOTS) * SLOTS;
    let shapes = takenShape.get(round), hues = takenHue.get(round);
    if (!shapes) { shapes = new Set(); takenShape.set(round, shapes); hues = new Set(); takenHue.set(round, hues); }
    let s = h % MARKS.length, hi = Math.floor(h / MARKS.length) % HUES.length;
    if (shapes.size < MARKS.length) while (shapes.has(s)) s = (s + 5) % MARKS.length;
    if (hues.size < HUES.length) while (hues.has(hi)) hi = (hi + 5) % HUES.length;
    let k = hi * MARKS.length + s;
    while (taken.has(round + k)) k = (k + 7) % SLOTS;
    shapes.add(k % MARKS.length); hues.add(Math.floor(k / MARKS.length));
    taken.add(round + k); names.set(name, round + k);
    return round + k;
  }
  // shadow: 0 for the first well of a name; 1, 2… for a later well that hides it (drawn with that many bars beneath)
  function sig(name, scale, shadow) {
    if (name == null) return '';
    const key = slot(name), k = key % SLOTS, round = Math.floor(key / SLOTS), c = `hsl(${HUES[Math.floor(k / MARKS.length)]} 90% 76%)`;
    let extra = '';
    for (let v = 0; v < (shadow || 0); v++) extra += `<path d="M-4,${6.4 + v * 2.2}H4" stroke="${c}"/>`;
    for (let v = 0; v < round; v++) extra += `<circle cx="${(v - (round - 1) / 2) * 3}" cy="-7.4" r="1" fill="${c}"/>`;
    return `<g class="sig"${scale ? ` transform="scale(${scale})"` : ''}>${MARKS[k % MARKS.length](c)}${extra}</g>`;
  }
  CG.sig = sig;

  const oct = (r) => { let d = ''; for (let k = 0; k < 8; k++) { const a = (Math.PI / 8) + k * Math.PI / 4; d += (k ? 'L' : 'M') + (r * Math.cos(a)).toFixed(2) + ',' + (r * Math.sin(a)).toFixed(2); } return d + 'Z'; };
  const hex = (r) => { let d = ''; for (let k = 0; k < 6; k++) { const a = Math.PI / 2 + k * Math.PI / 3; d += (k ? 'L' : 'M') + (r * Math.cos(a)).toFixed(2) + ',' + (r * Math.sin(a)).toFixed(2); } return d + 'Z'; };

  // ---------------------------------------------------------------- glyphs
  function glyph(n, ctx) {
    const r = n.r;
    switch (n.kind) {
      case 'hole': return `<circle r="${r}" class="g-hole${n.role === 'target' ? ' tgt' : ''}"/><path d="M-3.5,0H3.5M0,-3.5V3.5" class="g-holeplus"/>`;
      case 'ident': return `<circle r="${r}" class="g val"/>` + sig(n.name, 1, n.shadow);
      case 'prop': return `<circle r="${r}" class="g val thin"/>` + sig(n.name, 0.8);
      case 'key': return `<circle r="${r}" class="g val thin"/><path d="M-9,0H-12.5" class="s val"/>` + sig(n.name, 0.8);
      case 'num': return `<rect x="${-n.w / 2}" y="-11" width="${n.w}" height="22" rx="11" class="g val"/><text class="t num" y="4">${esc(n.text)}</text>`;
      case 'str': return `<rect x="${-n.w / 2}" y="-11" width="${n.w}" height="22" rx="5" class="g val"/><text class="t str" y="4" xml:space="preserve">${esc(n.text)}</text>`;
      case 'bool': return `<circle r="${r}" class="g val"/>` + (n.on ? `<circle r="4.2" class="f val"/>` : `<circle r="4.2" class="g val thin"/>`);
      case 'null': return `<circle r="${r}" class="g val"/><path d="M-5.5,5.5L5.5,-5.5" class="s val"/>`;
      case 'undef': return `<circle r="${r}" class="g val dash"/>`;
      case 'op': return `<circle r="${r}" class="g val"/><text class="t sym" y="4.5">${esc(n.sym)}</text>`;
      case 'neg': return `<circle r="${r}" class="g val"/><text class="t sym" y="4.5">−</text><path d="M-9,-9L-5,-9" class="s val"/>`;
      case 'not': return `<path d="M-9,-9.5L6,0L-9,9.5Z" class="g val"/><circle cx="9.2" r="3" class="g val thin"/>`;
      case 'cond': return `<path d="M0,-12L12,0L0,12L-12,0Z" class="g val"/><path d="M-5,0H0M0,0L5,-4M0,0L5,4" class="s val"/>`;
      case 'index': return `<rect x="-10.5" y="-10.5" width="21" height="21" rx="4" class="g val"/><path d="M-3,-5.5H-6V5.5H-3M3,-5.5H6V5.5H3" class="s val"/><circle r="1.6" class="f val"/>`;
      case 'array': return `<rect x="-10.5" y="-10.5" width="21" height="21" rx="4" class="g val"/><path d="M-4.5,-6H-7V6H-4.5M4.5,-6H7V6H4.5" class="s val"/><circle cx="-2.6" r="1.1" class="f val"/><circle cx="2.6" r="1.1" class="f val"/>`;
      case 'object': return `<path d="${hex(12)}" class="g val"/><path d="M-5,-4H5M-5,0H5M-5,4H5" class="s val"/>`;
      case 'call': {
        let inner = `<path d="M-6,0H6M2,-4L6,0L2,4" class="s val"/>`;
        // a shape used inside another: its miniature, plus its own mark so two shapes with the same skeleton stay distinct
        if (n.mini && ctx && ctx.mini) inner = ctx.mini(n.mini, 30) + `<g transform="translate(${-r * 0.72},${-r * 0.72})"><circle r="7.5" class="g val thin"/>${sig(n.name, 0.72)}</g>`;
        else if (n.name) inner = sig(n.name, 1.05, n.cshadow);
        return `<path d="${oct(r)}" class="g val"/><path d="${oct(r - 3.5)}" class="g val thin inner"/>${inner}`;
      }
      case 'let': return (n.sealed
        ? `<circle r="${r}" class="g eff"/><circle r="${r - 3.5}" class="g eff thin"/>`
        : `<path d="M7.5,-13A15,15 0 1 1 -7.5,-13" class="g eff"/><path d="M-3,-15.5L0,-11.5L3,-15.5" class="s eff"/>`) + sig(n.name, 1, n.shadow);
      case 'assign': {
        let s = `<circle r="${r}" class="g eff"/><path d="M${-r - 7},-4.5L${-r + 1},0L${-r - 7},4.5Z" class="f eff"/>`;
        s += n.name ? sig(n.name, 1, n.tshadow) : `<path d="M-7,0H2M-1.5,-3.5L2,0L-1.5,3.5M6,-5V5" class="s eff"/>`;
        if (n.op && n.op !== '=') s += `<g transform="translate(${-r + 1},${-r - 2})"><circle r="7.5" class="g eff thin"/><text class="t sym sm" y="3.5">${esc(n.op === '++' ? '+1' : n.op === '--' ? '−1' : CG.SYM[n.op[0]] || n.op[0])}</text></g>`;
        return s;
      }
      case 'itervar': return (n.sealed ? `<circle r="${r}" class="g eff"/><circle r="${r - 3}" class="g eff thin"/>` : `<path d="M5,-8.7A10,10 0 1 1 -5,-8.7" class="g eff"/>`) + sig(n.name, 0.8, n.shadow);
      case 'param': return `<path d="M0,-12V-22" class="s val"/><circle r="${r}" class="g val"/>` + sig(n.name, 1, n.shadow);
      case 'ret': return `<circle r="${r}" class="g ext"/><path d="M-3,-5L3,0L-3,5" class="s ext"/>`;
      case 'brk': return `<circle r="${r}" class="g ctl"/><rect x="-3.5" y="-3.5" width="7" height="7" class="f ctl"/>`;
      case 'cont': return `<circle r="${r}" class="g ctl"/><path d="M4.5,-2.5A5,5 0 1 0 5,2" class="s ctl"/><path d="M2,-4.6L5,-2.2L6.6,-6" class="s ctl"/>`;
      case 'if': return `<path d="M0,-16L16,0L0,16L-16,0Z" class="g ctl"/><path d="M-7,0H0M0,0L6.5,-5M0,0L6.5,5" class="s ctl"/>`;
      case 'while': return `<circle r="${r}" class="g ctl"/><path d="M0,-9L9,0L0,9L-9,0Z" class="g ctl thin"/>`;
      case 'for': return `<circle r="${r}" class="g ctl"/><path d="M0,-9L9,0L0,9L-9,0Z" class="g ctl thin"/><circle r="2.4" class="f ctl"/>`;   // a ring that keeps its own counter
      case 'gateicon': return `<path d="M0,-11L11,0L0,11L-11,0Z" class="g ctl"/><path d="M11,0Q17,0 17,6V15" class="s ctl"/><path d="M0,13.5V17" class="s ctl"/>`;
      case 'forkicon': return `<path d="M0,-11L11,0L0,11L-11,0Z" class="g ctl"/><path d="M11,0Q17,0 17,6V15" class="s ctl"/><path d="M-11,0Q-17,0 -17,6V15" class="s ctl"/>`;
      case 'forof': return `<circle r="${r}" class="g ctl"/><path d="M-10,-5H-4M-10,0H-4M-10,5H-4" class="s val"/><path d="M0,0H9M5.5,-3.5L9,0L5.5,3.5" class="s ctl"/>`;
      case 'port': return `<path d="M-1,-9V9" class="s wallgap"/>` + (n.val ? `<path d="M-2,-6L4,0L-2,6M4,-6L10,0L4,6" class="s ext"/>` : `<path d="M1,-6L7,0L1,6" class="s ext"/>`);
      case 'portfall': return `<path d="M-9,1H9" class="s wallgap"/><path d="M-6,-1L0,5L6,-1" class="s ext dash"/>`;
    }
    return `<circle r="${r || 3}" class="f val"/>`;
  }
  CG.glyph = glyph;
  function miniGlyph(n) {
    const r = n.r;
    if (n.kind === 'if' || n.kind === 'while' || n.kind === 'forof') return `<path d="M0,${-r}L${r},0L0,${r}L${-r},0Z" class="f ctl"/>`;
    if (n.kind === 'let' || n.kind === 'assign') return `<circle r="${r}" class="f eff"/>`;
    if (n.kind === 'ret' || n.kind === 'port') return `<circle r="${r * 0.9}" class="f ext"/>`;
    if (n.kind === 'portfall') return `<circle r="${r * 0.9}" class="g ext thin"/>`;
    if (n.kind === 'brk' || n.kind === 'cont') return `<circle r="${r}" class="f ctl"/>`;
    return `<circle r="${r}" class="f val"/>`;
  }
  function mark(m, u) {
    switch (m.kind) {
      case 'bubble': return `<circle cx="${m.x}" cy="${m.y}" r="${3.6 * u}" class="g ctl thin bubble"/>`;
      case 'merge': return `<circle cx="${m.x}" cy="${m.y}" r="${2.6 * u}" class="f ctl"/>`;
      case 'up': return `<path d="M${m.x - 4 * u},${m.y + 3 * u}L${m.x},${m.y - 3 * u}L${m.x + 4 * u},${m.y + 3 * u}" class="s ctl"/>`;
      case 'entry': return `<path d="M${m.x - 9 * u},${m.y}H${m.x + 9 * u}" class="s wallgap"/><path d="M${m.x - 6 * u},${m.y - 4 * u}L${m.x},${m.y + 2 * u}L${m.x + 6 * u},${m.y - 4 * u}" class="s ctl"/>`;
    }
    return '';
  }

  // scene -> inner SVG markup
  CG.renderScene = function (S, o) {
    o = o || {};
    const mini = !!o.skeleton, u = mini ? 0.3 : 1;
    let out = '';
    out += `<path class="hull" d="${S.hull.d}"/>`;
    for (const e of S.edges) {
      if (/jump|exit/.test(e.cls) && !mini) out += `<path class="halo" d="${e.d}"/>`;
      out += `<path class="e ${e.cls}" data-k="${esc(e.k)}" d="${e.d}"/>`;
    }
    for (const m of S.marks) out += mark(m, u);
    if (!mini) for (const p of S.inserts) out += `<g class="ins" data-b="${p.b}" data-i="${p.i}" transform="translate(${p.x},${p.y})"><circle r="20" class="hit touch"/><circle r="9" class="hit"/><circle r="3.4" class="dot"/><path d="M-4,0H4M0,-4V4" class="plus"/></g>`;
    for (const n of S.nodes) {
      if (mini) { out += `<g transform="translate(${n.x},${n.y})">${miniGlyph(n)}</g>`; continue; }
      const hw = Math.max(n.r, (n.w || 0) / 2);
      let lab = '';
      if (n.label) {
        if (n.side) lab = `<text class="lbl" x="${n.r + 6}" y="3.5" text-anchor="start">${esc(n.label)}</text>`;
        else lab = `<text class="lbl" y="${n.above ? -n.r - 14 : n.r + 11}">${esc(n.label)}</text>`;
      }
      const tip = o.title ? o.title(n) : '';
      out += `<g class="nd k-${n.kind}${n.dead ? ' dead' : ''}" data-id="${esc(n.id)}" data-sel="${esc(n.sel || '')}"${n.mini ? ` data-open="${esc(n.mini)}"` : ''} transform="translate(${n.x},${n.y})">`
        + (tip ? `<title>${esc(tip)}</title>` : '')
        + `<rect class="hit" x="${-hw - 4}" y="${-n.r - 4}" width="${2 * hw + 8}" height="${2 * n.r + 8}" rx="${n.r + 4}"/>`
        + `<g class="in">` + glyph(n, o) + `</g>` + lab + `</g>`;
    }
    return out;
  };

  // a shape's own miniature: its skeleton of spine, gates, rings and exits
  CG.miniSVG = function (fn, size, attrs) {
    const S = CG.layout(fn, { skeleton: true });
    const b = S.box;
    return `<svg class="mini" ${attrs || ''} width="${size}" height="${size}" viewBox="${b.x} ${b.y} ${b.w} ${b.h}">${CG.renderScene(S, { skeleton: true })}</svg>`;
  };
})();
