const board = document.querySelector('.mix-board');
const preview = board.querySelector('output img');
const settings = board.querySelector('.mix-settings');
let source = 'shoe';
function updateMix() {
  const edges = settings.querySelector('[data-effect="edges"]').checked;
  const image = source === 'shoe' && !edges ? 'model' : source;
  preview.src = '/layout/home-sections/mix-' + image + '.webp';
  preview.alt = image + ' preview';
  preview.style.setProperty('--gray', settings.querySelector('[data-effect="color"]').checked ? 0 : 1);
  preview.style.setProperty('--contrast', edges ? 1 : .8);
  if (settings.querySelector('[data-effect="motion"]').checked && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    preview.animate([{transform:'scale(.92)'},{transform:'scale(1)'}], {duration:380,easing:'ease-out'});
  }
}
for (const button of board.querySelectorAll('.mix-source')) {
  button.addEventListener('click', () => { source = button.dataset.source; updateMix(); });
  button.addEventListener('dragstart', event => event.dataTransfer.setData('text/plain',button.dataset.source));
}
const result = board.querySelector('output');
result.addEventListener('dragover', event => event.preventDefault());
result.addEventListener('drop', event => {
  event.preventDefault();
  const tool = event.dataTransfer.getData('text/plain');
  if (Array.from(board.querySelectorAll('.mix-source')).some(button => button.dataset.source === tool)) {
    source = tool;
    updateMix();
  }
});
settings.addEventListener('change', updateMix);

// Move only the artwork. Link bounds stay fixed as the camera moves.
{
  const map = document.querySelector('#snack-universe');
  const pause = map.querySelector('button');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const worlds = map.querySelectorAll('.world-track a');
  let visible = false;
  let paused = false;
  let frame = 0;
  let pointer = null;
  let hovered = null;
  let focused = null;

  function previewWorld() {
    const selected = hovered || focused;
    if (selected) map.dataset.preview = selected.dataset.world;
    else delete map.dataset.preview;
    for (const link of worlds) link.classList.toggle("current", link === selected);
  }
  for (const link of worlds) {
    link.addEventListener('pointerenter', () => { hovered = link; previewWorld(); });
    link.addEventListener('pointerleave', () => { hovered = null; previewWorld(); });
    link.addEventListener('focus', () => {
      if (link.matches(':focus-visible')) { focused = link; previewWorld(); }
    });
    link.addEventListener('blur', () => { focused = null; previewWorld(); });
  }
  map.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      hovered = focused = null;
      previewWorld();
    }
  });

  function renderDepth() {
    frame = 0;
    const rect = map.getBoundingClientRect();
    const scroll = (innerHeight - rect.top * 2 - rect.height) / (innerHeight + rect.height);
    const x = pointer ? (pointer.x - rect.left) / rect.width - .5 : 0;
    const y = pointer ? (pointer.y - rect.top) / rect.height - .5 : 0;
    map.style.setProperty('--look', (x * 32).toFixed(2) + 'px');
    map.style.setProperty('--lift', (y * 14 + scroll * 24).toFixed(2) + 'px');
  }
  function scheduleDepth() {
    if (!frame && visible && !paused && !motion.matches) frame = requestAnimationFrame(renderDepth);
  }
  function syncMotion() {
    pause.hidden = motion.matches;
    map.classList.toggle('drifting', visible && !paused && !motion.matches);
    if (motion.matches || paused || !visible) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else scheduleDepth();
  }
  pause.addEventListener('click', () => {
    paused = !paused;
    pause.setAttribute('aria-label', paused ? 'Resume world motion' : 'Pause world motion');
    syncMotion();
  });
  map.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    pointer = {x:event.clientX, y:event.clientY};
    scheduleDepth();
  });
  map.addEventListener('pointerleave', () => { pointer = null; scheduleDepth(); });
  window.addEventListener('scroll', scheduleDepth, {passive:true});
  window.addEventListener('resize', scheduleDepth);
  motion.addEventListener('change', syncMotion);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncMotion();
  }).observe(map);
}
