// Keep the working grid steady while supporting text recedes during play.
(function () {
  'use strict';
  const root = document.documentElement;
  let idle;
  function clear() {
    clearTimeout(idle);
    root.classList.remove('puzzle-moving');
  }
  function activity() {
    const mode = root.dataset.puzzle;
    if (!mode || mode === 'locked') return;
    root.classList.add('puzzle-moving');
    clearTimeout(idle);
    idle = setTimeout(clear, 750);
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
  window.CG.puzzleMotion = clear;
})();
