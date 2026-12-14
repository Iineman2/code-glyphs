// Standalone puzzle effects, expanded inspection, guided regions, pinch zoom, and shared Predict guidance.
(function () {
  'use strict';
  const CG = window.CG;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const root = document.documentElement;
  const compactMQ = window.matchMedia('(max-width: 900px)');
  let exampleCamera = false, exampleReplay = null;
  let idle, regions = [], activeRegion = -1, activeDialog = null;
  const inertSaved = [];

  function clearSpots() {
    document.querySelectorAll('#scene .exSpot').forEach((el) => el.classList.remove('exSpot'));
  }
  function setCaption(text) {
    const cap = $('#boardCaption');
    if (!cap) return;
    cap.textContent = text || '';
    cap.hidden = !text;
  }
  function setTraceControls(cfg) {
    const bar = $('#boardTrace');
    if (!bar) return;
    if (!cfg || CG.embed) {
      bar.innerHTML = '';
      bar.hidden = true;
      return;
    }
    bar.innerHTML = `<button type="button" id="${esc(cfg.stepId)}">Step</button>`
      + `<button type="button" id="${esc(cfg.replayId)}">Watch run</button>`;
    bar.hidden = false;
    const bringBoard = (btn) => {
      const target = compactMQ.matches && $('#inlineBoard')?.contains(bar) ? $('#inlineBoard') : $('#stage');
      if (target) {
        const r = target.getBoundingClientRect();
        if (r.top < 0 || r.bottom > window.innerHeight) target.scrollIntoView({ block: 'nearest' });
      }
      if (btn && document.contains(btn)) btn.focus({ preventScroll: true });
    };
    const sb = bar.querySelector('#' + cfg.stepId);
    const rb = bar.querySelector('#' + cfg.replayId);
    if (sb) sb.onclick = () => { cfg.onStep(); bringBoard(sb); };
    if (rb) rb.onclick = () => { cfg.onReplay(); bringBoard(rb); };
  }
  function syncToolOrder() {
    const tools = $('#boardTools');
    if (!tools) return;
    const buttons = ['zoomOut', 'zoomIn', 'fit', 'boardExpand', 'undo', 'boardPieces']
      .map(id => tools.querySelector('#' + id)).filter(Boolean);
    const current = Array.from(tools.children).slice(-buttons.length);
    if (buttons.every((button, i) => current[i] === button)) return;
    for (const button of buttons) tools.appendChild(button);
  }
  function fitScaleFor(svg, scene) {
    if (!svg || !scene) return 1.5;
    const cw = svg.clientWidth || 320, ch = svg.clientHeight || 260, raw = scene.box;
    const b = { x: raw.x + 8, y: raw.y + 4, w: Math.max(80, raw.w - 46), h: Math.max(80, raw.h - 14) };
    return Math.min(cw / b.w, ch / b.h, 1.5);
  }
  function boxOf(nodes) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const n of nodes) {
      const lw = n.label ? n.label.length * 6.4 : 0;
      const hw = Math.max(n.r || 11, (n.w || 0) / 2, !n.side ? lw / 2 : 0);
      const rPad = n.side && n.label ? (n.r || 11) + lw + 10 : hw;
      const tPad = n.above ? (n.r || 11) + 22 : (n.r || 11) + 8;
      const bPad = n.label && !n.above && !n.side ? (n.r || 11) + 18 : (n.r || 11) + 8;
      x0 = Math.min(x0, n.x - hw);
      x1 = Math.max(x1, n.x + rPad);
      y0 = Math.min(y0, n.y - tPad);
      y1 = Math.max(y1, n.y + bPad);
    }
    return { x: x0 - 20, y: y0 - 18, w: Math.max(120, x1 - x0 + 40), h: Math.max(90, y1 - y0 + 36), minY: y0 };
  }
  function computeRegions(scene, idx) {
    if (!scene || !scene.nodes || scene.nodes.length < 6) return [];
    const stmtInfo = (id) => {
      let cur = id ? idx.get(id) : null;
      while (cur && !CG.STATEMENTS.has(cur.node.type)) cur = cur.parent ? idx.get(cur.parent.id) : null;
      return cur;
    };
    const ancestorOf = (info, types) => {
      let cur = info && info.parent ? idx.get(info.parent.id) : null;
      while (cur) {
        if (types.includes(cur.node.type)) return cur;
        cur = cur.parent ? idx.get(cur.parent.id) : null;
      }
      return null;
    };
    const isLoop = (t) => t === 'While' || t === 'For' || t === 'ForOf';
    // Count nodes inside If branches to decide whether If body stays with Gate or gets its own Paths band
    let ifBranchNodes = 0, hasFork = false;
    for (const n of scene.nodes) {
      const si = stmtInfo(n.id) || stmtInfo(n.sel);
      if (!si) continue;
      if (si.node.type === 'If' && si.node.else) hasFork = true;
      if (si.node.type !== 'If' && ancestorOf(si, ['If'])) ifBranchNodes++;
    }
    const mergeSmallIf = ifBranchNodes <= 4 && !hasFork;
    let firstCtrlY = Infinity;
    for (const n of scene.nodes) {
      if (n.kind === 'while' || n.kind === 'for' || n.kind === 'forof' || n.kind === 'if') {
        firstCtrlY = Math.min(firstCtrlY, n.y);
      }
    }
    const buckets = { start: [], ring: [], gate: [], body: [], exit: [] };
    for (const n of scene.nodes) {
      if (n.kind === 'param') { buckets.start.push(n); continue; }
      if (n.kind === 'port' || n.kind === 'portfall') { buckets.exit.push(n); continue; }
      if (n.kind === 'itervar') { buckets.ring.push(n); continue; }
      const si = stmtInfo(n.id) || stmtInfo(n.sel);
      if (!si) { buckets.start.push(n); continue; }
      const s = si.node;
      if (s.type === 'Return') { buckets.exit.push(n); continue; }
      if (isLoop(s.type)) { buckets.ring.push(n); continue; }
      if (s.type === 'If') { buckets.gate.push(n); continue; }
      if (si.parent && si.parent.type === 'For' && si.key === 'init') { buckets.start.push(n); continue; }
      if (si.parent && si.parent.type === 'For' && si.key === 'update') { buckets.exit.push(n); continue; }
      if (ancestorOf(si, ['If'])) {
        (mergeSmallIf ? buckets.gate : buckets.body).push(n);
        continue;
      }
      if (ancestorOf(si, ['While', 'For', 'ForOf'])) {
        buckets.body.push(n);
        continue;
      }
      if (n.y < firstCtrlY) buckets.start.push(n);
      else buckets.exit.push(n);
    }
    const defs = [
      ['start', 'Start'],
      ['ring', 'Ring'],
      ['gate', 'Gate'],
      ['body', hasFork ? 'Paths' : 'Steps'],
      ['exit', 'Exit'],
    ];
    let out = defs
      .filter(([k]) => buckets[k].length > 0)
      .map(([k, label]) => ({ key: k, label, nodes: buckets[k], box: boxOf(buckets[k]) }))
      .sort((a, b) => a.box.minY - b.box.minY);
    while (out.length > 4) {
      // Merge the two adjacent regions with smallest combined node count
      let best = 0, score = Infinity;
      for (let i = 0; i < out.length - 1; i++) {
        const sc = out[i].nodes.length + out[i + 1].nodes.length;
        if (sc < score) { score = sc; best = i; }
      }
      const merged = out[best].nodes.concat(out[best + 1].nodes);
      const label = out[best].key === 'start' ? out[best].label : out[best + 1].key === 'exit' ? out[best + 1].label : out[best].label;
      out.splice(best, 2, { key: out[best].key, label, nodes: merged, box: boxOf(merged) });
    }
    if (out.length < 2) {
      const sorted = scene.nodes.slice().sort((a, b) => a.y - b.y);
      const mid = Math.ceil(sorted.length / 2);
      out = [
        { key: 'top', label: 'Start', nodes: sorted.slice(0, mid), box: boxOf(sorted.slice(0, mid)) },
        { key: 'bot', label: 'Exit', nodes: sorted.slice(mid), box: boxOf(sorted.slice(mid)) },
      ];
    }
    return out;
  }
  function syncRegionButtons() {
    const bar = $('#boardRegions');
    if (!bar) return;
    bar.querySelectorAll('.regBtn').forEach((b) => {
      const r = +b.dataset.region;
      const on = r === activeRegion;
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('on', on);
    });
  }
  function focusRegion(idx, frame) {
    const api = CG.api, svg = $('#canvas');
    if (!api || !svg || !api.st.scene) return;
    if (idx < 0 || !regions[idx]) {
      activeRegion = -1;
      api.fit();
      syncRegionButtons();
      return;
    }
    const reg = regions[idx];
    const cw = svg.clientWidth || 320, ch = svg.clientHeight || 260;
    const b = frame || reg.box;
    // Keep the region's marks visible. Only the outer framing margin may fall outside the view.
    const s = Math.min(1.32, cw / (b.w - 32), ch / (b.h - 28));
    const w = cw / s, h = ch / s;
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    api.st.view = { x: cx - w / 2, y: cy - h / 2, w, h };
    api.st.userZoom = true;
    svg.classList.toggle('zoomed', !!api.st.fitW && w < api.st.fitW * 0.96);
    api.applyView();
    activeRegion = idx;
    syncRegionButtons();
  }
  // Keep the cropped detail in context. The two inks show the hull and the part currently in view.
  let locator, locatorObserver;
  function syncLocator() {
    const stage = $('#stage'), svg = $('#canvas'), hull = $('#scene .hull');
    if (!stage || !svg) return;
    const read = root.dataset.puzzle === 'read' && !CG.embed;
    if (!read || !hull) {
      locatorObserver?.disconnect();
      locatorObserver = null;
      locator?.remove();
      locator = null;
      stage.classList.remove('hasLocator');
      return;
    }
    if (!locatorObserver) {
      locatorObserver = new MutationObserver(syncLocator);
      locatorObserver.observe(svg, { attributes: true, attributeFilter: ['viewBox'] });
    }
    const b = hull.getBBox(), v = svg.viewBox.baseVal;
    const cropped = b.width > v.width * 1.15 || b.height > v.height * 1.15;
    stage.classList.toggle('hasLocator', cropped);
    if (!cropped) return;
    if (!locator) {
      locator = document.createElementNS(svg.namespaceURI, 'svg');
      locator.setAttribute('class', 'plateLocator');
      locator.setAttribute('aria-hidden', 'true');
      locator.setAttribute('focusable', 'false');
      locator.innerHTML = '<defs><clipPath id="plateWindow"><rect/></clipPath></defs>'
        + '<path class="mapHull"/><path class="mapWindow" clip-path="url(#plateWindow)"/>';
      stage.appendChild(locator);
    }
    locator.setAttribute('viewBox', [b.x, b.y, b.width, b.height].join(' '));
    for (const path of locator.querySelectorAll('path')) path.setAttribute('d', hull.getAttribute('d'));
    const windowRect = locator.querySelector('rect');
    for (const key of ['x','y','width','height']) windowRect.setAttribute(key, v[key]);
  }
  const hullCenters = new WeakMap();
  function inkCenter(hull, box) {
    if (hullCenters.has(hull)) return hullCenters.get(hull);
    // First moments of the actual silhouette. Uniform arc samples also follow the rounded corners.
    const length = hull.getTotalLength();
    let area2 = 0, momentX = 0, momentY = 0, a = hull.getPointAtLength(0);
    for (let i = 1; i <= 64; i++) {
      const b = hull.getPointAtLength(length * i / 64);
      const cross = a.x * b.y - b.x * a.y;
      area2 += cross;
      momentX += (a.x + b.x) * cross;
      momentY += (a.y + b.y) * cross;
      a = b;
    }
    const center = area2 ? [momentX / (3 * area2), momentY / (3 * area2)] : [box.x + box.width / 2, box.y + box.height / 2];
    hullCenters.set(hull, center);
    return center;
  }
  function syncBoard() {
    syncLocator();
    syncLegend();
    syncToolOrder();
    const bar = $('#boardRegions'), api = CG.api, svg = $('#canvas');
    if (!bar) return;
    if (root.dataset.puzzle !== 'read' || CG.embed || !api || !api.st.scene) {
      regions = []; activeRegion = -1; bar.innerHTML = ''; bar.hidden = true;
      return;
    }
    const scale = fitScaleFor(svg, api.st.scene);
    const dense = scale < 0.85;
    regions = dense ? computeRegions(api.st.scene, api.st.idx) : [];
    if (!dense || regions.length < 2) {
      activeRegion = -1; bar.innerHTML = ''; bar.hidden = true;
      // A short expression can occupy the plate at poster scale; keep the inlet and exit on the sheet.
      if (api.st.scene.nodes.length < 12 && !api.st.userZoom && !api.st.trace && !$('.workEx.open')) {
        const b = $('#scene').getBBox(), hull = $('#scene .hull');
        if (hull && b.width > 0 && b.height > 0 && svg.clientWidth && svg.clientHeight) {
          const scale = Math.min(svg.clientWidth / (b.width + 32), svg.clientHeight / (b.height + 35), 2.7);
          const w = svg.clientWidth / scale, h = svg.clientHeight / scale;
          const [inkX, inkY] = inkCenter(hull, b);
          // Balance the solid ink against the inlet label and fine exit marks. Preserve their clear margin.
          const origin = (start, extent, view, ink) => {
            const center = start + extent / 2, room = Math.max(0, (view - extent) / 2 - 8);
            const shift = Math.max(-room, Math.min(room, (ink - center) * .55));
            return center + shift - view / 2;
          };
          api.st.fitW = w;
          api.st.view = { x: origin(b.x, b.width, w, inkX), y: origin(b.y, b.height, h, inkY), w, h };
          api.applyView();
        }
      }
      return;
    }
    if (activeRegion >= regions.length) activeRegion = -1;
    bar.innerHTML = `<button type="button" class="regBtn" data-region="-1" aria-label="Fit whole shape overview" aria-pressed="false">Whole</button>`
      + regions.map((r, i) => `<button type="button" class="regBtn" data-region="${i}" aria-label="Focus ${esc(r.label)} region" aria-pressed="false">${esc(r.label)}</button>`).join('');
    bar.hidden = false;
    bar.querySelectorAll('.regBtn').forEach((b) => {
      b.onclick = () => {
        const region = +b.dataset.region;
        focusRegion(region);
        if (region >= 0 && compactMQ.matches && !activeDialog) {
          svg.scrollIntoView({ block: 'nearest' });
        }
      };
    });
    if (compactMQ.matches && !root.classList.contains('board-expanded') && !api.st.userZoom && !exampleCamera && !api.st.trace) {
      const gate = $('#practiceCard .idxStrip') ? regions.findIndex(r => r.key === 'gate') : -1;
      if (gate >= 0) {
        const nodes = regions[gate].nodes;
        const fork = nodes.find(n => n.kind === 'if');
        const test = fork && api.st.idx.get(fork.id)?.node.test;
        // Frame the comparison and its operands; the assignment below belongs to the next step.
        if (test) {
          const operands = new Set([fork.id]);
          CG.walk(test, n => operands.add(n.id));
          focusRegion(gate, boxOf(nodes.filter(n => operands.has(n.id))));
        } else focusRegion(gate);
      }
    }
    syncRegionButtons();
  }
  function onViewChange(kind) {
    if (kind === 'fit') {
      activeRegion = -1;
      syncRegionButtons();
      if (compactMQ.matches && !root.classList.contains('board-expanded') && root.dataset.puzzle === 'read') requestAnimationFrame(syncBoard);
    }
    else if (kind === 'manual') { activeRegion = -2; syncRegionButtons(); }
  }

  function expandedDialog() {
    const inline = $('#inlineBoard');
    if (inline && compactMQ.matches && inline.contains($('#canvas'))) return inline;
    return $('#puzzleWorkspace');
  }
  function setDialogModal(on) {
    if (on) {
      const dlg = expandedDialog();
      if (!dlg) return;
      activeDialog = dlg;
      dlg.setAttribute('role', 'dialog');
      dlg.setAttribute('aria-modal', 'true');
      dlg.setAttribute('aria-label', 'Enlarged shape board');
      inertSaved.length = 0;
      let cur = dlg;
      while (cur && cur !== document.body && cur.parentElement) {
        for (const sib of cur.parentElement.children) {
          if (sib !== cur) {
            inertSaved.push([sib, sib.inert]);
            sib.inert = true;
          }
        }
        cur = cur.parentElement;
      }
    } else {
      if (activeDialog) {
        activeDialog.removeAttribute('role');
        activeDialog.removeAttribute('aria-modal');
        activeDialog.removeAttribute('aria-label');
        activeDialog = null;
      }
      for (const [el, prev] of inertSaved.splice(0)) el.inert = prev;
    }
  }
  function setExpanded(on) {
    const api = CG.api, svg = $('#canvas'), btn = $('#boardExpand');
    if (!api || !svg || !btn) return;
    const was = root.classList.contains('board-expanded');
    if (was === !!on) return;
    const oldRect = svg.getBoundingClientRect();
    const oldView = api.st.view && Object.assign({}, api.st.view);
    const zoomed = !!api.st.userZoom;
    const prevRegion = activeRegion;
    if (!on) setDialogModal(false);
    root.classList.toggle('board-expanded', !!on);
    if (on) setDialogModal(true);
    btn.setAttribute('aria-expanded', String(!!on));
    btn.textContent = on ? 'Back to answers' : 'Inspect shape';
    btn.classList.toggle('primary', !!on);
    syncToolOrder();
    requestAnimationFrame(() => {
      if (!api.st.scene) return;
      syncBoard();
      if (on) {
        const expFit = fitScaleFor(svg, api.st.scene);
        if (prevRegion >= 0 && regions[prevRegion]) {
          focusRegion(prevRegion);
        } else if (zoomed && oldView && oldRect.width && oldRect.height) {
          const nr = svg.getBoundingClientRect();
          if (nr.width && nr.height) {
            const curScale = oldRect.width / oldView.w;
            const scale = expFit < 0.92 ? Math.max(curScale, 1.0) : curScale;
            const cx = oldView.x + oldView.w / 2, cy = oldView.y + oldView.h / 2;
            const nw = nr.width / scale, nh = nr.height / scale;
            api.st.view = { x: cx - nw / 2, y: cy - nh / 2, w: nw, h: nh };
            api.st.userZoom = true;
            svg.classList.toggle('zoomed', !!api.st.fitW && nw < api.st.fitW * 0.96);
            api.applyView();
          }
        } else if (expFit < 0.92 && regions.length >= 2) {
          // Immediately readable inspection on dense boards: focus Start at >= 1.0x scale
          focusRegion(0);
        } else {
          api.fit();
        }
        if (document.contains(btn)) btn.focus({ preventScroll: true });
      } else {
        if (!zoomed || prevRegion >= 0 || !oldView || !oldRect.width || !oldRect.height) {
          api.fit();
        } else {
          const nr = svg.getBoundingClientRect();
          if (nr.width && nr.height) {
            const scale = oldRect.width / oldView.w;
            const cx = oldView.x + oldView.w / 2, cy = oldView.y + oldView.h / 2;
            const nw = nr.width / scale, nh = nr.height / scale;
            api.st.view = { x: cx - nw / 2, y: cy - nh / 2, w: nw, h: nh };
            api.applyView();
          }
        }
        if (document.contains(btn)) btn.focus({ preventScroll: true });
      }
    });
  }
  function openReference(opener) {
    let dialog = $('#puzzleReference');
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.id = 'puzzleReference';
      dialog.setAttribute('aria-labelledby', 'referenceTitle');
      dialog.innerHTML = '<div class="referenceTop"><h2 id="referenceTitle">Shape reference</h2>'
        + '<button type="button" class="referenceClose" autofocus>Close</button></div><div class="referenceBody"></div>';
      dialog.querySelector('button').onclick = () => dialog.close();
      document.body.appendChild(dialog);
    }
    const body = dialog.querySelector('.referenceBody');
    body.replaceChildren();
    const note = $('#practiceCard .caseDetails .teach');
    if (note) body.appendChild(note.cloneNode(true));
    const glyphs = $('#legendBody');
    if (glyphs) {
      const key = document.createElement('div');
      key.className = 'referenceSymbols';
      const copy = glyphs.cloneNode(true);
      const id = root.dataset.course;
      if (id) {
        // Each legend row is an icon and its explanation. Keep only taught concepts.
        const show = { r1: ['Spine','Mark','Exit'], r2: ['Spine','Mark','Exit','Gate'],
          r3: ['Spine','Mark','Exit','Gate','Well'], r4: ['Spine','Mark','Exit','Gate','Well','Ring'] }[id];
        if (show) {
          for (const label of copy.querySelectorAll('.leg b')) {
            if (!show.includes(label.textContent.replace('.',''))) {
              const row = label.parentElement;
              row.previousElementSibling.remove();
              row.remove();
            }
          }
          copy.querySelectorAll('.fine,.law').forEach(e => e.remove());
        }
      }
      key.append(...copy.children);
      body.appendChild(key);
    }
    const code = $('#codeCard:not(.locked) #code');
    if (code) {
      const heading = document.createElement('h3');
      heading.textContent = 'JavaScript';
      const sample = document.createElement('pre');
      sample.textContent = code.value;
      sample.tabIndex = 0;
      body.append(heading, sample);
    }
    dialog.onclose = () => { if (opener.isConnected) opener.focus({ preventScroll: true }); };
    dialog.showModal();
  }
  function syncReference() {
    const nav = $('#practiceCard :is(.nav,.nextRow)');
    if (!nav || nav.querySelector('.referenceLink')) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'referenceLink';
    button.textContent = 'Reference';
    button.setAttribute('aria-haspopup', 'dialog');
    button.onclick = () => openReference(button);
    nav.insertBefore(button, nav.lastElementChild);
  }
  function syncLegend() {
    const read = root.dataset.puzzle === 'read';
    $('#legend')?.classList.toggle('shut', read);
    const code = $('#code');
    if (code) code.readOnly = read;
    if (read) syncReference();
  }
  function clear() {
    clearTimeout(idle);
    stopExample();
    exampleCamera = false;
    root.classList.remove('puzzle-moving');
    if (root.classList.contains('board-expanded')) setExpanded(false);
    if ($('#puzzleReference')?.open) $('#puzzleReference').close();
    clearSpots();
    setCaption('');
    setTraceControls(null);
    activeRegion = -1;
    syncLegend();
    syncBoard();
  }
  function activity() {
    const mode = root.dataset.puzzle;
    if (!mode || mode === 'locked') return;
    root.classList.add('puzzle-moving');
    clearTimeout(idle);
    idle = setTimeout(() => root.classList.remove('puzzle-moving'), 750);
  }
  const onBoard = (event) => event.target.closest?.('#puzzleWorkspace, #inlineBoard');
  function boardActivity(event) {
    if (onBoard(event)) activity();
  }
  window.addEventListener('scroll', activity, { capture: true, passive: true });
  for (const type of ['pointerdown', 'wheel']) document.addEventListener(type, boardActivity, { passive: true });
  document.addEventListener('pointermove', (event) => {
    if (event.buttons || event.pointerType === 'touch') boardActivity(event);
  }, { passive: true });
  document.addEventListener('input', boardActivity);
  window.addEventListener('keydown', (e) => {
    if (!root.classList.contains('board-expanded')) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      setExpanded(false);
      return;
    }
    if (e.key === 'Tab' && activeDialog) {
      const list = [...activeDialog.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])')]
        .filter((el) => el.offsetParent !== null && !el.hidden);
      if (!list.length) { e.preventDefault(); return; }
      const first = list[0], last = list[list.length - 1], cur = document.activeElement;
      if (!activeDialog.contains(cur)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus({ preventScroll: true });
      } else if (e.shiftKey && cur === first) {
        e.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!e.shiftKey && cur === last) {
        e.preventDefault();
        first.focus({ preventScroll: true });
      }
    }
  });
  compactMQ.addEventListener?.('change', () => {
    if (root.classList.contains('board-expanded')) setExpanded(false);
    requestAnimationFrame(syncBoard);
  });

  function keepViewOnResize(svg) {
    let width = svg.clientWidth, height = svg.clientHeight;
    if (typeof ResizeObserver !== 'function') return;
    new ResizeObserver(() => {
      const nextWidth = svg.clientWidth, nextHeight = svg.clientHeight;
      const previousWidth = width, previousHeight = height;
      width = nextWidth;
      height = nextHeight;
      const api = CG.api, view = api?.st.view;
      if (root.dataset.puzzle !== 'read' || !api?.st.userZoom || !view
        || !previousWidth || !previousHeight || !width || !height
        || (previousWidth === width && previousHeight === height)) return;
      // If another path has already reframed the canvas, keep that view.
      if (Math.abs(view.w / view.h - width / height) < 0.01) return;
      const scale = Math.min(previousWidth / view.w, previousHeight / view.h);
      const w = width / scale, h = height / scale;
      api.st.view = { x: view.x + (view.w - w) / 2, y: view.y + (view.h - h) / 2, w, h };
      api.applyView();
    }).observe(svg);
  }

  // Mount inspection and playback controls and two-finger pinch zoom once.
  function mountChrome() {
    const tools = $('#boardTools'), stage = $('#stage'), svg = $('#canvas');
    if (tools && !$('#boardExpand')) {
      const btn = document.createElement('button');
      btn.id = 'boardExpand';
      btn.type = 'button';
      btn.setAttribute('aria-expanded', 'false');
      btn.textContent = 'Inspect shape';
      btn.onclick = () => setExpanded(!root.classList.contains('board-expanded'));
      tools.appendChild(btn);
    }
    syncToolOrder();
    if (stage && svg && !$('#boardRegions')) {
      const reg = document.createElement('div');
      reg.id = 'boardRegions';
      reg.setAttribute('role', 'group');
      reg.setAttribute('aria-label', 'Focus shape region');
      reg.hidden = true;
      svg.before(reg);
    }
    if (stage && svg && !$('#boardCaption')) {
      const cap = document.createElement('div');
      cap.id = 'boardCaption';
      cap.setAttribute('role', 'status');
      cap.setAttribute('aria-live', 'polite');
      cap.hidden = true;
      svg.after(cap);
    }
    if (stage && $('#boardCaption') && !$('#boardTrace')) {
      const tr = document.createElement('div');
      tr.id = 'boardTrace';
      tr.className = 'prow';
      tr.setAttribute('role', 'group');
      tr.setAttribute('aria-label', 'Trace playback');
      tr.hidden = true;
      $('#boardCaption').after(tr);
    }
    if (svg && !svg.dataset.pinchWired) {
      svg.dataset.pinchWired = '1';
      keepViewOnResize(svg);
      const pts = new Map();
      let pinch = null;
      svg.addEventListener('pointerdown', (e) => {
        if (root.dataset.puzzle !== 'read' || e.pointerType !== 'touch') return;
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pts.size === 2 && CG.api?.st.view) {
          const [a, b] = [...pts.values()];
          CG.api.st.pinch = true;
          pinch = {
            d: Math.hypot(a.x - b.x, a.y - b.y) || 1,
            mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2,
            view: Object.assign({}, CG.api.st.view),
          };
        }
      }, true);
      svg.addEventListener('pointermove', (e) => {
        if (!pts.has(e.pointerId)) return;
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pinch && pts.size === 2 && CG.api) {
          const [a, b] = [...pts.values()];
          const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
          const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
          const r = Math.min(Math.max(pinch.view.w * (pinch.d / d), 120), 12000) / pinch.view.w;
          const rect = svg.getBoundingClientRect();
          const fx = (pinch.mx - rect.left) / (rect.width || 1);
          const fy = (pinch.my - rect.top) / (rect.height || 1);
          const nw = pinch.view.w * r, nh = pinch.view.h * r;
          const px = pinch.view.x + fx * pinch.view.w, py = pinch.view.y + fy * pinch.view.h;
          const s = nw / (rect.width || 1);
          CG.api.st.view = { x: px - fx * nw - (mx - pinch.mx) * s, y: py - fy * nh - (my - pinch.my) * s, w: nw, h: nh };
          CG.api.st.userZoom = true;
          svg.classList.toggle('zoomed', !!CG.api.st.fitW && nw < CG.api.st.fitW * 0.96);
          CG.api.applyView();
          onViewChange('manual');
        }
      }, true);
      const end = (e) => {
        pts.delete(e.pointerId);
        if (pts.size < 2) { pinch = null; if (CG.api) CG.api.st.pinch = false; }
      };
      svg.addEventListener('pointerup', end, true);
      svg.addEventListener('pointercancel', end, true);
    }
    syncLegend();
    syncBoard();
  }
  mountChrome();

  // ---- Shared Predict comprehension, worked example, miss hints, step captions, fresh inputs
  function parseArray(raw) {
    try {
      const v = CG.value(String(raw));
      return Array.isArray(v) && v.length >= 2 && v.length <= 8 ? v : null;
    } catch (e) { return null; }
  }
  function paramsOf(pz) {
    if (Array.isArray(pz?.params) && pz.params.length) return pz.params;
    try {
      const f = CG.parse(pz.src).functions.find((x) => x.name === pz.fn);
      if (f && f.params.length) return f.params;
    } catch (e) {}
    return [];
  }
  function singularNoun(param) {
    const p = String(param || 'values');
    if (p.endsWith('s') && p.length > 3 && !p.endsWith('ss')) return p.slice(0, -1);
    return 'value';
  }
  function isExtremePos(pz) {
    if (!pz || pz.names === false || pz.ask === 'turns' || pz.ask === 'branch') return null;
    const src = pz.src || '';
    if (!/return\s+[A-Za-z_$][\w$]*\s*;/.test(src)) return null;
    if (!/\[[^\]]+\]\s*([<>])\s*[A-Za-z_$][\w$]*\[[^\]]+\]/.test(src)) return null;
    const m = src.match(/\[[^\]]+\]\s*([<>])\s*[A-Za-z_$][\w$]*\[[^\]]+\]/);
    const arr = pz.args && pz.args.length === 1 ? parseArray(pz.args[0]) : null;
    if (!arr || !arr.every((x) => typeof x === 'number')) return null;
    const p = paramsOf(pz)[0] || 'scores';
    return { kind: m[1] === '<' ? 'smallest' : 'largest', op: m[1], param: p, noun: singularNoun(p) };
  }
  function markChip(name, cls) {
    const sig = CG.sig ? CG.sig(name, 0.95) : '';
    return `<span class="mchip ${cls || 'val'}"><svg width="20" height="20" viewBox="-14 -14 28 28" aria-hidden="true"><circle r="11" class="g ${cls || 'val'}"/>${sig}</svg><code>${esc(name)}</code></span>`;
  }
  function indexedHtml(pz, args) {
    const ext = isExtremePos(pz);
    if (!ext) return '';
    const arr = parseArray(args?.[0]);
    if (!arr) return '';
    const name = ext.param;
    return `<div class="idxStrip" aria-label="${esc(name)} with zero-based positions">`
      + `<div class="idxGrid" style="--n:${arr.length}">`
      + `<div class="idxRowLbl idxName">${esc(name)}</div>`
      + arr.map((v) => `<div class="idxVal">${esc(CG.show(v))}</div>`).join('')
      + `<div class="idxRowLbl">Position</div>`
      + arr.map((_, i) => `<div class="idxPos">${i}</div>`).join('')
      + `</div></div>`;
  }
  function taskText(pz, args, isFresh) {
    const ext = isExtremePos(pz);
    if (ext) return `Which position holds the ${ext.kind} ${ext.noun}?`;
    if (!isFresh) return pz.task || pz.q || '';
    const params = pz.names === false ? [] : paramsOf(pz);
    const given = params.length ? params.map((p, i) => `${p} = ${args[i]}`).join(', ') : args.join(', ');
    if (pz.ask === 'turns') return `Fresh input: ${given}. How many times does the ring go round?`;
    return `Fresh input: ${given}. What does the shape leave with?`;
  }
  function workedExampleData(pz, curArgs) {
    if (!pz || pz.names === false || pz.ask === 'branch') return null;
    const ext = isExtremePos(pz);
    if (ext) {
      const isMin = ext.kind === 'smallest';
      const exVals = isMin ? [8, 6, 5, 9] : [3, 7, 9, 4];
      const bestVal = isMin ? 5 : 9, bestPos = 2, cmp = isMin ? '<' : '>';
      const fnNode = CG.parse(pz.src).functions.find((f) => f.name === pz.fn);
      let atName = 'at', iName = 'i';
      if (fnNode) {
        const lets = [];
        CG.walk(fnNode.body, (n) => { if (n.type === 'Let') lets.push(n.name); });
        if (lets[0]) atName = lets[0];
        if (lets[1]) iName = lets[1];
      }
      const strip = (hi, best) => `<div class="exStrip" style="--n:${exVals.length}">`
        + `<div class="exRowLbl">Value</div>`
        + exVals.map((v, k) => `<div class="exCell${k === hi ? ' active' : ''}${k === best ? ' best' : ''}"><b>${v}</b></div>`).join('')
        + `<div class="exRowLbl">Position</div>`
        + exVals.map((_, k) => `<div class="exPos${k === hi ? ' active' : ''}${k === best ? ' best' : ''}">${k}${k === best ? ' ★' : ''}</div>`).join('')
        + `</div><div class="exKey"><span class="exKeyNow">Checking</span><span class="exKeyBest">★ Saved position</span></div>`;
      return {
        args: [exVals],
        steps: [
          {
            title: 'Compare scores',
            body: `${markChip(iName, 'eff')} = 1 · <code>${exVals[1]} ${cmp} ${exVals[0]}</code> → Yes ↱`
              + strip(1, 0),
            spots: ['#scene .nd.k-if'],
          },
          {
            title: 'Save the position',
            body: `${markChip(atName, 'eff')} ← ${markChip(iName, 'eff')} · <code>0 → 1 → 2</code><br>`
              + `<code>${bestVal} ${cmp} ${exVals[1]}</code> → <b>${bestPos}</b> · <code>${exVals[3]} ${cmp} ${bestVal}</code> → stay`
              + strip(2, bestPos),
            spots: ['#scene .nd.k-assign'],
            assignment: atName,
          },
          {
            title: 'Exit with the position',
            body: `${markChip(atName, 'eff')} → <b>${bestPos}</b> · position of <b>${bestVal}</b>`
              + strip(-1, bestPos),
            spots: ['#scene .nd.k-ret', '#scene .nd.k-port'],
          },
        ],
      };
    }
    // Specific authored worked examples for course Predict puzzles (r1–r4); avoid inaccurate generic boilerplate elsewhere.
    const cur0 = curArgs && curArgs[0];
    if (pz.id === 'r1') {
      const n = cur0 === '5' ? 4 : 5;
      return {
        args: [n],
        steps: [
          {
            title: 'Read the inlet',
            body: `Both ${markChip('n', 'val')} marks carry <b>${n}</b>.`,
            spots: ['#scene .nd.k-param', '#scene .nd.k-ident'],
          },
          {
            title: 'Add',
            body: `<code>+</code> combiner · <code>${n} + ${n} = ${n * 2}</code>`,
            spots: ['#scene .nd.k-op'],
          },
          {
            title: 'Exit',
            body: `White arrow → <b>${n * 2}</b>`,
            spots: ['#scene .nd.k-ret', '#scene .nd.k-port'],
          },
        ],
      };
    }
    if (pz.id === 'r2') {
      const n = cur0 === '-3' ? -4 : -3;
      return {
        args: [n],
        steps: [
          {
            title: 'Check the gate',
            body: `<code>n = ${n}</code> · <code>${n} &lt; 0</code> → Yes`,
            spots: ['#scene .nd.k-if'],
          },
          {
            title: 'Yes turns right',
            body: `<code>0 − (${n}) = ${-n}</code>`,
            spots: ['#scene .nd.k-op'],
          },
          {
            title: 'Exit right',
            body: `Side exit → <b>${-n}</b>`,
            spots: ['#scene .nd.k-ret', '#scene .nd.k-port'],
          },
        ],
      };
    }
    if (pz.id === 'r3') {
      const n = cur0 === '4' ? 3 : 4, p0 = n * 10, p1 = p0 + 2;
      return {
        args: [n],
        steps: [
          {
            title: 'Fill the well',
            body: `${markChip('p', 'eff')} ← <code>${n} × 10 = ${p0}</code>`,
            spots: ['#scene .nd.k-let'],
          },
          {
            title: 'No turns left',
            body: `<code>${n} &gt; 5</code> → No · ${markChip('p', 'eff')} ← <code>${p0} + 2 = ${p1}</code>`,
            spots: ['#scene .nd.k-if', '#scene .nd.k-assign'],
          },
          {
            title: 'Rejoin and exit',
            body: `${markChip('p', 'eff')} → <b>${p1}</b>`,
            spots: ['#scene .nd.k-ret', '#scene .nd.k-port'],
          },
        ],
      };
    }
    if (pz.id === 'r4') {
      const n = cur0 === '8' ? 4 : 8, turns = n === 8 ? 3 : 2;
      const chain = n === 8 ? '8 → 4 → 2 → 1' : '4 → 2 → 1';
      return {
        args: [n],
        steps: [
          {
            title: 'While n > 1',
            body: `<code>n = ${n}</code> · <code>${n} &gt; 1</code> → Yes`,
            spots: ['#scene .nd.k-while'],
          },
          {
            title: 'Halve each turn',
            body: `${markChip('n', 'eff')} · <code>${chain}</code>`,
            spots: ['#scene .nd.k-assign'],
          },
          {
            title: 'Leave the ring',
            body: `<code>1 &gt; 1</code> → No · <b>${turns} turns</b>`,
            spots: ['#scene .nd.k-ret', '#scene .nd.k-port'],
          },
        ],
      };
    }
    return null;
  }
  function workedExampleHtml(pz, curArgs, stepIdx, open) {
    const data = workedExampleData(pz, curArgs);
    if (!data) return '';
    const idx = Math.max(0, Math.min(data.steps.length - 1, stepIdx || 0));
    const stp = data.steps[idx];
    let h = `<div class="workEx${open ? ' open' : ''}">`
      + `<button type="button" id="zExToggle" class="exToggle" aria-expanded="${open ? 'true' : 'false'}">${open ? 'Close example' : 'Example'}</button>`;
    if (open) {
      h += `<div class="exPanel" role="region" aria-label="Worked example">`
        + `<div class="exHeading" role="status"><span class="exTitle">${esc(stp.title)}</span>`
        + `<span class="exCount" aria-label="Step ${idx + 1} of ${data.steps.length}">${idx + 1}/${data.steps.length}</span></div>`
        + `<div class="exBody">${stp.body}</div>`
        + `<div class="prow exNav">`
        + (idx < data.steps.length - 1 ? `<button type="button" id="zExNext">Next</button>` : `<button type="button" id="zExDone">Try it</button>`)
        + `</div></div>`;
    }
    return h + `</div>`;
  }

  function stopExample() {
    if (!exampleReplay) return;
    clearTimeout(exampleReplay.timer);
    exampleReplay = null;
    if (!CG.api.st.trace) CG.api.clear();
  }
  function playExample(pz, data, step, framed) {
    const api = CG.api, scene = api.st.scene;
    if (api.st.trace) return;
    const run = CG.run(api.st.program, pz.fn, data.args);
    if (run.error) return;
    let events = run.events;
    // For a gate close-up, start at the comparison that actually takes the highlighted path.
    if (step === 0) {
      const branch = events.findIndex(e => e.t === 'branch' && e.taken && framed.has(e.id));
      if (branch >= 0) {
        const gate = events[branch].id;
        const check = events.slice(0, branch).findLastIndex(e => e.t === 'stmt' && e.id === gate);
        events = events.slice(check + 1, branch + 2);
      }
    }
    const wires = new Set(scene.edges.map(e => e.k));
    const moves = [];
    for (const e of events) {
      if (e.t === 'edge' && framed.has(e.k.split(':')[1]) && wires.has(e.k)) moves.push(e);
      if (!['stmt', 'val', 'write', 'exit'].includes(e.t) || !framed.has(e.id)) continue;
      moves.push(e);
      const wire = 'w:' + e.id;
      if (e.t === 'val' && wires.has(wire)) moves.push({ t: 'edge', k: wire });
    }
    if (!moves.length) return;
    const replay = exampleReplay = { timer: null };
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pace = Math.min(0.85, 12 / moves.length);
    $('#canvas').classList.add('ran');
    let i = 0;
    function advance() {
      if (exampleReplay !== replay || api.st.scene !== scene || api.st.trace) return;
      while (i < moves.length) {
        const duration = api.apply(moves[i++], !reduced, pace);
        if (!reduced && duration && i < moves.length) {
          replay.timer = setTimeout(advance, duration * pace);
          return;
        }
      }
    }
    advance();
  }
  function applyExampleSpots(pz, curArgs, stepIdx, open) {
    stopExample();
    clearSpots();
    if (!open) {
      if (exampleCamera && CG.api?.st.scene) CG.api.fit();
      exampleCamera = false;
      return;
    }
    const data = workedExampleData(pz, curArgs);
    if (!data) return;
    const step = Math.max(0, Math.min(data.steps.length - 1, stepIdx || 0));
    const stp = data.steps[step];
    const api = CG.api, svg = $('#canvas');
    const framed = new Set();
    for (const sel of stp.spots || []) {
      for (const el of svg.querySelectorAll(sel)) {
        const id = el.dataset.id;
        const statement = api.st.idx?.get(id)?.node;
        if (stp.assignment && statement?.target?.name !== stp.assignment) continue;
        el.classList.add('exSpot');
        framed.add(id);
        const expr = statement?.type === 'Binary' ? statement : statement?.test || statement?.value || statement?.init;
        CG.walk(expr, operand => framed.add(operand.id));
      }
    }
    const nodes = api.st.scene?.nodes.filter(n => framed.has(n.id));
    if (!nodes?.length) return;
    const box = boxOf(nodes);
    const scale = Math.min(1.35, svg.clientWidth / box.w, svg.clientHeight / box.h);
    if (!(scale > 0)) return;
    const w = svg.clientWidth / scale, h = svg.clientHeight / scale;
    api.st.view = { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
    api.applyView();
    exampleCamera = true;
    playExample(pz, data, step, framed);
  }

  function missHint(pz, args, ans, mine, raw) {
    const ext = isExtremePos(pz);
    if (ext) {
      const arr = parseArray(args[0]);
      const valAtAns = arr && typeof ans === 'number' ? arr[ans] : null;
      if (valAtAns !== null && CG.same(mine, valAtAns)) {
        return `${CG.show(valAtAns)} is the ${ext.kind} ${ext.noun} itself, not its position. The exit carries the saved position (starting at 0). Try another choice.`;
      }
      if (typeof ans === 'number' && typeof mine === 'number' && mine === ans + 1) {
        return `Positions start at 0, not 1. Check which 0-based position holds the ${ext.kind} ${ext.noun} and try again.`;
      }
      return `Follow the amber well: it saves the 0-based position each time a ${ext.kind === 'smallest' ? 'smaller' : 'larger'} ${ext.noun} appears. Try another choice.`;
    }
    if (pz.id === 'r1') {
      return `Each n is ${args[0]}. Try ${args[0]} + ${args[0]}.`;
    }
    if (pz.hint) return pz.hint + ' Try again.';
    if (pz.teach) {
      const first = pz.teach.split(/\.\s+/)[0];
      return first + '. Try again.';
    }
    return 'Trace the shape one stroke at a time and try again.';
  }

  function explain(pz, args, ans) {
    const ext = isExtremePos(pz);
    if (ext) {
      const arr = parseArray(args[0]);
      const val = arr && typeof ans === 'number' ? arr[ans] : null;
      if (val !== null) {
        return `The ${ext.kind} ${ext.noun} is ${CG.show(val)} at position ${ans} (counting from 0), so the exit carries ${ans}.`;
      }
    }
    if (pz.id === 'r1') {
      return `${args[0]} + ${args[0]} = ${CG.show(ans)}`;
    }
    if (pz.ask === 'turns') {
      return `It goes round ${ans} ${ans === 1 ? 'time' : 'times'}.`;
    }
    return `It leaves with ${CG.show(ans)}.`;
  }

  function runAnswer(pz, args) {
    try {
      const prog = CG.parse(pz.src);
      const t = CG.run(prog, pz.fn, args.map(CG.value));
      if (t.error || t.steps > 400) return null;
      const ans = pz.ask === 'turns' ? t.events.filter((e) => e.t === 'iter').length : t.result;
      if (ans === undefined || CG.show(ans).length > 24) return null;
      return ans;
    } catch (e) { return null; }
  }
  function buildOptions(pz, args, ans, round) {
    if (!Array.isArray(pz.o)) return null;
    const want = CG.exercise ? CG.exercise.lit(ans) : String(ans);
    const pool = [want];
    const add = (v) => {
      const s = CG.exercise ? CG.exercise.lit(v) : String(v);
      if (s && s.length <= 24 && !pool.includes(s)) pool.push(s);
    };
    const ext = isExtremePos(pz);
    if (ext && typeof ans === 'number') {
      const arr = parseArray(args[0]) || [];
      if (arr[ans] !== undefined) add(arr[ans]);
      add(ans + 1);
      add(ans === 0 ? 1 : 0);
      for (let k = 0; k < arr.length && pool.length < 4; k++) add(k);
    } else if (typeof ans === 'number') {
      for (const d of [1, -1, 2, -2, 3, 0]) if (pool.length < 4) add(ans + d);
    } else if (typeof ans === 'boolean') {
      add(!ans);
    }
    for (const old of pz.o) if (pool.length < 4 && !pool.includes(old)) pool.push(old);
    const out = pool.slice(0, pz.o.length);
    const shift = ((round || 0) + 2) % out.length;
    return out.slice(shift).concat(out.slice(0, shift));
  }
  function freshInput(pz, curArgs, prevAns, round) {
    if (!pz || pz.ask === 'branch' || !Array.isArray(curArgs || pz.args)) return null;
    const baseArgs = curArgs || pz.args;
    const r = round || 0;
    const ext = isExtremePos(pz);
    if (ext) {
      const isMin = ext.kind === 'smallest';
      const presets = isMin
        ? [
          [9, 8, 5, 7, 6],
          [8, 9, 7, 6, 9],
          [9, 7, 8, 6, 3],
          [7, 9, 6, 8, 9],
        ]
        : [
          [3, 5, 8, 4, 6],
          [4, 2, 5, 9, 6],
          [2, 6, 3, 5, 9],
        ];
      const curArr = parseArray(baseArgs[0]) || [0, 0, 0, 0, 0];
      const len = Math.max(3, Math.min(7, curArr.length));
      for (let attempt = 0; attempt < presets.length; attempt++) {
        let cand = presets[(r + attempt) % presets.length].slice(0, len);
        while (cand.length < len) cand.push(isMin ? 9 : 1);
        const args = ['[' + cand.join(', ') + ']'];
        if (args[0] === baseArgs[0]) continue;
        const ans = runAnswer(pz, args);
        if (ans === null || (prevAns !== null && CG.same(ans, prevAns))) continue;
        const val = cand[ans];
        if (val === ans || val === ans + 1) continue;
        return { args, ans, opts: buildOptions(pz, args, ans, r + attempt) };
      }
    }
    const coursePresets = {
      r1: [['9'], ['6'], ['11'], ['8']],
      r2: [['-8'], ['-3'], ['4'], ['-6']],
      r3: [['8'], ['4'], ['9'], ['3']],
      r4: [['8'], ['32'], ['4'], ['64']],
    };
    if (coursePresets[pz.id]) {
      const list = coursePresets[pz.id];
      for (let k = 0; k < list.length; k++) {
        const args = list[(r + k) % list.length];
        if (args.join() === baseArgs.join()) continue;
        const ans = runAnswer(pz, args);
        if (ans !== null && (prevAns === null || !CG.same(ans, prevAns))) return { args, ans, opts: null };
      }
    }
    let parsed;
    try { parsed = baseArgs.map(CG.value); } catch (e) { return null; }
    const deltas = [2, 3, -2, 5, 1, -1, 4, -3];
    for (let k = 0; k < deltas.length; k++) {
      const d = deltas[(r + k) % deltas.length];
      let changed = false;
      const next = parsed.map((v) => {
        if (typeof v === 'number' && Number.isInteger(v)) {
          changed = true;
          const nv = v >= 0 ? Math.max(1, v + d) : v - Math.abs(d);
          return String(nv);
        }
        if (Array.isArray(v) && v.length >= 2 && v.length <= 8 && v.every((x) => typeof x === 'number' && Number.isInteger(x))) {
          changed = true;
          const shift = ((r + k) % (v.length - 1)) + 1;
          const rot = v.slice(shift).concat(v.slice(0, shift)).map((x, j) => x + ((j % 2 === 0 ? 1 : -1) * Math.abs(d)));
          return '[' + rot.join(', ') + ']';
        }
        return CG.exercise ? CG.exercise.lit(v) : JSON.stringify(v);
      });
      if (!changed || next.join('|') === baseArgs.join('|')) continue;
      const ans = runAnswer(pz, next);
      if (ans === null) continue;
      if (prevAns !== null && CG.same(ans, prevAns)) continue;
      if (pz.tier >= 3 && pz.ask !== 'branch' && next.includes(CG.exercise ? CG.exercise.lit(ans) : String(ans))) continue;
      return { args: next, ans, opts: buildOptions(pz, next, ans, r + k) };
    }
    return null;
  }

  function captionFor(e, st, hideNames) {
    if (!e || !st || !st.idx) return '';
    const info = st.idx.get(e.id);
    const node = info && info.node;
    if (e.t === 'write') {
      if (node && node.type === 'Let') return hideNames ? `Well starts at ${e.s}` : `${node.name} starts at ${e.s}`;
      if (node && node.type === 'Assign') {
        const tgt = !hideNames && node.target && node.target.type === 'Ident' ? node.target.name : 'Well';
        return `${tgt} becomes ${e.s}`;
      }
      if (String(e.id).endsWith(':var')) return hideNames ? `Next item: ${e.s}` : `Next item = ${e.s}`;
      return `Updated to ${e.s}`;
    }
    if (e.t === 'branch' && node) {
      const yes = e.taken ? 'Yes (swing right)' : node.else ? 'No (swing left)' : 'No (continue down)';
      if (node.type === 'If') return hideNames ? `Gate: ${yes}` : `Check ${CG.genExpr(node.test)} → ${yes}`;
      if (node.type === 'While' || node.type === 'For') {
        return e.taken
          ? (hideNames ? 'Ring check: Yes (go round)' : `Ring check ${node.test ? CG.genExpr(node.test) + ' ' : ''}→ Yes`)
          : (hideNames ? 'Ring check: No (leave ring)' : `Ring ends (${node.test ? CG.genExpr(node.test) + ' is No' : 'done'})`);
      }
    }
    if (e.t === 'iter') return `Ring turn ${e.n}`;
    if (e.t === 'exit') return `Exit carries ${e.s}`;
    return '';
  }

  if (CG.api) {
    CG.api.onView = onViewChange;
    CG.api.onStep = (e, st) => {
      if (root.dataset.puzzle !== 'read' || exampleReplay) return;
      const hideNames = !!($('#labels') && $('#labels').disabled && !$('#labels').checked);
      const txt = captionFor(e, st, hideNames);
      if (txt) setCaption(txt);
    };
  }

  function revealResult(el) {
    if (!el || CG.embed) return;
    el.focus({ preventScroll: true });
    const r = el.getBoundingClientRect();
    if (r.height > 0 && (r.top < 0 || r.bottom > window.innerHeight)) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }
  function focusLater(sel) {
    if (!sel) return;
    const list = Array.isArray(sel) ? sel : String(sel).split(',').map((s) => s.trim()).filter(Boolean);
    for (const s of list) {
      const el = document.querySelector(s);
      if (el && !el.disabled) { el.focus({ preventScroll: true }); return; }
    }
  }
  function wireExample(card, state, redraw) {
    const on = (s, f) => { const el = card.querySelector(s); if (el) el.onclick = f; };
    const close = () => {
      state.exOpen = false;
      redraw('#zExToggle');
      if (compactMQ.matches && Number.isFinite(state.exScroll)) window.scrollTo(0, state.exScroll);
    };
    on('#zExToggle', () => {
      if (state.exOpen) return close();
      state.helped = true;
      state.exScroll = window.scrollY; state.exOpen = true; state.exStep = 0; redraw('#zExToggle');
      if (compactMQ.matches) $('#inlineBoard')?.scrollIntoView({ block: 'start' });
    });
    on('#zExNext', () => { state.exStep = Math.min(2, state.exStep + 1); redraw(state.exStep < 2 ? '#zExNext' : '#zExDone'); });
    on('#zExDone', close);
  }
  function wireCourseRead(ctx) {
    const { ex, st, card, draw, reload, ans, answered } = ctx;
    if (ex.id === 'r1') {
      const input = $('#pAnswer');
      if (input) {
        input.placeholder = 'Enter a number';
        input.setAttribute('aria-label', 'Your prediction. Enter the sum of n plus n.');
        input.inputMode = 'numeric';
        input.enterKeyHint = 'done';
        input.autocomplete = 'off';
        input.parentElement.hidden = answered;
      }
      if (answered) {
        card.querySelector('.ptitle').textContent = 'You doubled it.';
        $('#pNext').textContent = 'Build your own →';
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.id = 'pAgain';
        retry.textContent = 'Try another number';
        retry.onclick = () => freshRound();
        card.querySelector('.nextRow').prepend(retry);
      }
    }
    const on = (s, f) => { const el = $(s); if (el) el.onclick = f; };
    syncReference();
    card.querySelector('.referenceLink')?.addEventListener('click', () => { st.helped = true; });
    applyExampleSpots(ex, st.curArgs, st.exStep, st.exOpen && !answered && !st.revealed);
    wireExample(card, st, (focusSel) => { draw(st.lastRes, { keepFocus: true }); focusLater(focusSel); });
    if (answered || st.revealed) {
      setTraceControls({
        stepId: 'pStep',
        replayId: 'pReplay',
        onStep: () => { if (!CG.api.st.trace) reload(); CG.api.step(); },
        onReplay: () => { CG.api.clear(); reload(); CG.api.play(); },
      });
    } else {
      setTraceControls(null);
    }
    on('#pExplain', () => {
      const actual = ans();
      st.revealed = true; st.exOpen = false; $('#codeCard').classList.remove('locked');
      clearSpots();
      const shown = ex.ask === 'turns' ? actual + (actual === 1 ? ' time' : ' times') : CG.show(actual);
      const fresh = freshInput(ex, st.curArgs || ex.args, actual, st.freshRound);
      const freshBtn = fresh ? '<div class="prow fbActs"><button type="button" id="pFresh" class="primary">Try a fresh input</button></div>' : '';
      draw(`<span class="hintline">Answer: <b>${esc(shown)}</b>. ${esc(explain(ex, st.curArgs || ex.args, actual))}</span>${freshBtn}`);
      reload();
    });
    function freshRound() {
      const next = freshInput(ex, st.curArgs || ex.args, ans(), st.freshRound);
      if (!next) return;
      ctx.again();
      st.curArgs = next.args; st.freshRound++; st.revealed = st.tried = false; st.lastTyped = '';
      $('#codeCard').classList.add('locked');
      CG.api.clear(); setCaption(''); setTraceControls(null);
      reload();
      draw('', { keepFocus: true });
      focusLater('#pAnswer');
    }
    on('#pFresh', freshRound);
  }

  function upgradeCourseRead(ctx) {
    syncBoard();
    if (!ctx) return;
    const prevEl = document.activeElement;
    const wasAnswer = prevEl && prevEl.id === 'pAnswer';
    const val = $('#pAnswer') ? $('#pAnswer').value : null;
    const ss = wasAnswer ? prevEl.selectionStart : null;
    const se = wasAnswer ? prevEl.selectionEnd : null;
    if (val !== null && ctx.pr) ctx.pr.lastTyped = val;
    ctx.draw(ctx.pr.lastRes, { keepFocus: true });
    const nextA = $('#pAnswer');
    if (nextA && val !== null) {
      nextA.value = val;
      if (wasAnswer && !nextA.disabled) {
        nextA.focus({ preventScroll: true });
        try { if (ss !== null) nextA.setSelectionRange(ss, se); } catch (e) {}
      }
    }
  }
  function courseCheckRead(ctx) {
    const { ex, pr, raw, actual, mine, right, draw, onSolve } = ctx;
    if (!right) {
      pr.tried = true;
      draw(`<span class="bad">Not this time.</span> <span class="hintline">${esc(missHint(ex, pr.curArgs, actual, mine, raw))}</span>`
        + '<div class="prow fbActs"><button type="button" id="pExplain">Show why</button></div>');
      return;
    }
    pr.exOpen = false;
    clearSpots();
    onSolve(explain(ex, pr.curArgs, actual));
  }

  function inletHeading(value, total, earned) {
    return `<div class="cardhead predictMeta"><span>Predict</span><span class="hint">1 / ${total}</span>${earned ? '<span class="stars">' + earned + '</span>' : ''}</div>`
      + '<h1 class="ptitle" tabindex="-1">What’s the sum?</h1>'
      + `<div class="inletValue task">${markChip('n')}<code>= ${esc(value)}</code><span>Follow the two n marks into +</span></div>`;
  }

  // Course order controls discovery. Free editing, links to bank puzzles and embeds
  // never inherit these restrictions. Keep source buttons for the real guided actions.
  function courseTools(id) {
    const course = CG.practice.EX;
    const at = course.findIndex(x => x.id === id);
    const unlocked = new Set(course.slice(0, at + 1).map(x => x.id));
    const reached = key => unlocked.has(key);
    const palette = $('#palette');
    if (!palette || at < 0) return;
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

  // The first build uses the editor's real palette, including its undo stack and draft.
  function guideBuild(refresh) {
    const st = CG.api.st, guide = $('#boardGuide');
    if (root.dataset.course && !CG.embed) {
      courseTools(root.dataset.course);
      const nav = $('#practiceCard .nav');
      const row = $('#practiceCard .secondary');
      if (nav && row && root.dataset.course !== 'b1') nav.insertBefore(row, nav.lastElementChild);
    }
    if (CG.embed || !guide || root.dataset.puzzle !== 'build' || st.ctx !== 'p:b1') return;
    const fn = st.program.functions[st.fi], body = fn.body.body;
    const card = $('#practiceCard');
    if (refresh && card.querySelector('.sumGoal')) $('#pResult').replaceChildren();
    if ($('#pReset') && card.querySelector('[data-edit-shape]') && !card.querySelector('.sumGoal')) {
      const title = card.querySelector('.ptitle');
      title.classList.add('sumGoal');
      title.firstChild.textContent = 'Build a + b';
      const task = card.querySelector('.task');
      task.textContent = 'For 2 and 3, the exit should give 5.';
      const hint = $('#pHint');
      const info = card.querySelector('.caseDetails');
      if (hint && info) {
        hint.onclick = () => {
          const result = $('#pResult');
          result.replaceChildren(...Array.from(info.children).slice(1).map(e => e.cloneNode(true)));
          revealResult(result);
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
    const needsFocus = guide.contains(document.activeElement);
    const exitTool = [...document.querySelectorAll('#strokes button')].find(b => b.title.startsWith('Exit:'));
    const choices = [];
    const add = (name, src) => { if (src) choices.push([name, src]); };
    let cue = 'Use the pieces below to make a + b.';
    if (fn.name === 'sum' && !body.length) {
      cue = 'Start with an exit.';
      add('Place exit', exitTool);
    } else if (exit && CG.hasHole(fn)) {
      if (exit.type === 'Hole') {
        cue = 'Join two values.';
        add('+', $('#ops button[title="+"]'));
      } else {
        cue = 'Fill the glowing socket.';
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
      if (src.closest('#vars')) button.innerHTML = markChip(name);
      else button.textContent = name;
      button.onclick = () => {
        src.click();
        if (src.id === 'pCheck') revealResult($('#pResult'));
      };
      guide.append(button);
    }
    if (!st.userZoom) CG.api.fit();
    if (needsFocus) guide.querySelector('button')?.focus({ preventScroll: true });
  }

  // Map by concept, since the gate and well lessons occur in a different order.
  function showDemo(i) {
    if (!i) {
      CG.practice.open(0);
      $('#zExToggle')?.click();
      return;
    }
    const topics = { b1:'l2', b2:'l3', r2:'l5', r3:'l6', r4:'l7', b7:'l8', b9:'l9' };
    const topic = CG.practice.EX.slice(0,i+1).reverse().find(x => topics[x.id]);
    CG.lessons.open(CG.lessons.LESSONS.findIndex(x=>x.id===topics[topic.id]), 0, i);
  }

  CG.predict = {
    showDemo,
    inletHeading, guideBuild,
    indexedHtml, taskText, workedExampleHtml, applyExampleSpots, clearSpots,
    missHint, explain, freshInput, setCaption, setTraceControls, setExpanded,
    syncLegend, syncBoard, syncToolOrder, onViewChange, focusRegion, revealResult, focusLater,
    isExtremePos, wireExample, wireCourseRead, upgradeCourseRead, courseCheckRead,
  };
  CG.puzzleMotion = clear;
  guideBuild();
})();
