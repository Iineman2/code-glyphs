// Anonymous event counting. See privacy.html for frame behavior and opt-outs.
(function () {
  'use strict';
  const site = window.CG_SITE || {}, code = site.counter, L = location, N = window.navigator || {};
  if (!code || !/^[a-z0-9-]+$/i.test(code) || L.protocol !== 'https:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(L.hostname)) return;
  try {
    if (L.hash === '#toggle-goatcounter') { if (localStorage.getItem('skipgc') === 't') localStorage.removeItem('skipgc'); else localStorage.setItem('skipgc', 't'); site.counterToggled = localStorage.getItem('skipgc') === 't' ? 'off' : 'on'; return; }
    if (localStorage.getItem('skipgc') === 't') { site.optedOut = true; return; }
  } catch (e) { /* no storage: no opt-out to read */ }
  let no = false; try { no = new URLSearchParams(L.search).get('notrack') === '1'; } catch (e) { no = false; }
  if (no || N.doNotTrack === '1' || window.doNotTrack === '1' || N.globalPrivacyControl === true) { site.optedOut = true; return; }
  const SOURCES = /^(x|itch|dev|hashnode|share|linkedin|reddit|hn|newsletter|shorts|bluesky)$/;
  function taggedSource(url) {
    const source = url.searchParams.get('utm_source');
    return SOURCES.test(source || '') ? source : '';
  }
  const here = new URL(L.href);
  const itch = /(?:^|\.)itch\.zone$/i.test(here.hostname);
  let source = itch ? 'itch-embed' : taggedSource(here);
  try {
    // Pricing links can carry an allowlisted source.
    const ref = document.referrer && new URL(document.referrer);
    if (!source && ref && ref.origin === here.origin && ref.pathname.endsWith('/pricing.html')) source = taggedSource(ref);
    if (!source && ref && ref.origin === 'https://iineman2.itch.io') source = 'itch';
    if (source) sessionStorage.setItem('cg_traffic_source', source);
    else {
      const saved = sessionStorage.getItem('cg_traffic_source');
      if (SOURCES.test(saved || '')) source = saved;
    }
  } catch (err) { /* counting works without browser storage */ }
  source ||= 'other';
  const steps = {
    open_bank: 'puzzle_open', puzzle_open: 'puzzle_open', open_exercise: 'puzzle_open',
    bank_solved: 'puzzle_solved', puzzle_solved: 'puzzle_solved', exercise_solved: 'puzzle_solved',
    unlock_offer: 'offer_shown', checkout_open: 'checkout_open', unlock_verified: 'unlock_verified',
    itch_checkout_link: 'itch_handoff',
    cohort_click: 'classroom_click', challenge_shared: 'challenge_shared', share_result: 'challenge_shared',
  };
  const seen = new Set(), queue = []; let ready = false;
  const send = (e) => { try { window.goatcounter.count({ path: e.name + (e.id ? '-' + e.id : ''), title: e.name, event: true, referrer: '' }); } catch (err) { /* counting must never break the page */ } };
  const count = (e) => { if (ready) send(e); else if (queue.length < 200) queue.push(e); };
  const content = here.searchParams.get('utm_content');
  const placement = /^(s0[1-5]|yt0[12])$/.test(content) ? content : 'shared';
  const path = ['puzzle_open', 'puzzle_solved', 'teaser_open', 'sample_attempt', 'unlock_offer', 'checkout_open'];
  let stage = 0;
  function starter(e) {
    if (taggedSource(here) !== 'shorts' || here.searchParams.get('p') !== 'r1' || e.repeat || itch) return;
    if (e.name !== path[stage] || (stage < 2 && e.id !== 'r1')) return;
    if ((stage === 2 || stage === 3) && e.id !== 'P-s7ar6l') return;
    const step = ['open', e.helped ? 'helped' : 'solo', 'sample', 'attempt', 'offer', 'checkout'][stage++];
    count({ name: 'starter_' + step, id: placement });
  }
  window.CG_TRACK = (e) => {
    count(e);
    starter(e);
    const step = steps[e.name];
    if (typeof step === 'string' && !seen.has(step)) {
      seen.add(step);
      count({ name: 'funnel_' + step, id: source });
      if (step === 'puzzle_solved') {
        try {
          const day = new Date().toISOString().slice(0, 10), last = localStorage.getItem('cg_solve_day');
          if (last && last < day) count({ name: 'funnel_later_day_solve', id: source });
          localStorage.setItem('cg_solve_day', day);
        } catch (err) { /* a repeat solve needs local storage to be counted */ }
      }
    }
  };
  count({ name: 'funnel_arrival', id: source });
  const s = document.createElement('script');
  s.async = true; s.src = 'https://gc.zgo.at/count.js'; s.setAttribute('data-goatcounter', 'https://' + code + '.goatcounter.com/count');
  if ((window.CG || {}).embed || itch) s.setAttribute('data-goatcounter-settings', '{"allow_frame":true,"no_onload":true}');
  s.onload = () => { ready = true; queue.splice(0).forEach(send); };
  document.head.appendChild(s);
  site.counting = true;
})();
