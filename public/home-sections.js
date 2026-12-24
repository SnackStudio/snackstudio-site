const board = document.querySelector('.mix-board');
const preview = board.querySelector('output img');
const settings = board.querySelector('.mix-settings');
const sources = Array.from(board.querySelectorAll('.mix-source'));
const signal = board.querySelector('.mix-signal');
let source = 'shoe';
function updateMix() {
  const boost = settings.querySelector('[data-effect="contrast"]').checked;
  const selected = sources.find(button => button.dataset.source === source);
  for (const button of sources) button.setAttribute('aria-pressed', String(button === selected));
  const y = sources.indexOf(selected) < 3 ? 75 : 225;
  signal.setAttribute('d', 'M0 ' + y + 'H24L58 150H100');
  preview.src = selected.querySelector('img').src;
  preview.alt = selected.textContent.trim() + ' preview';
  preview.style.setProperty('--gray', settings.querySelector('[data-effect="color"]').checked ? 0 : 1);
  preview.style.setProperty('--contrast', boost ? 1.15 : 1);
  if (settings.querySelector('[data-effect="motion"]').checked && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    signal.animate([{strokeDashoffset:180},{strokeDashoffset:0}], {duration:420});
    preview.animate([{transform:'scale(.92)'},{transform:'scale(1)'}], {duration:380,easing:'ease-out'});
  }
}
for (const button of sources) {
  button.addEventListener('click', () => { source = button.dataset.source; updateMix(); });
  button.addEventListener('dragstart', event => event.dataTransfer.setData('text/plain',button.dataset.source));
}
const result = board.querySelector('output');
result.addEventListener('dragover', event => event.preventDefault());
result.addEventListener('drop', event => {
  event.preventDefault();
  const tool = event.dataTransfer.getData('text/plain');
  if (sources.some(button => button.dataset.source === tool)) {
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
  let pointerY = null;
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
    const y = pointerY !== null ? (pointerY - rect.top) / rect.height - .5 : 0;
    map.style.setProperty('--lift', (y * 14 + scroll * 24).toFixed(2) + 'px');
  }
  function scheduleDepth() {
    if (!frame && visible && !paused && !motion.matches) frame = requestAnimationFrame(renderDepth);
  }
  const steps = [...document.querySelectorAll('#how-we-work li')];
  function resetStep(step) {
    step.classList.remove('running');
  }
  function replay(step, delay = 0) {
    if (paused || motion.matches) return;
    resetStep(step);
    // Resolve the resting style before restarting even a completed CSS animation.
    step.getAnimations({subtree:true});
    step.style.setProperty('--start', delay + 'ms');
    step.classList.add('running');
  }
  const watchSteps = new IntersectionObserver(entries => {
    let delay = 0;
    for (const entry of entries) {
      if (entry.intersectionRatio >= .35) {
        replay(entry.target, delay);
        delay += 900;
      } else resetStep(entry.target);
    }
  }, {threshold:.35});
  for (const step of steps) {
    const button = step.querySelector('button');
    watchSteps.observe(step);
    button.addEventListener('click', () => replay(step));
    button.addEventListener('focus', () => {
      if (button.matches(':focus-visible')) replay(step);
    });
    step.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'touch') replay(step);
    });
  }

  const clients = document.querySelector('.collab-logos');
  const marks = [...clients.querySelectorAll('img')];
  const pulses = new Map();
  function lightUp(origin = null) {
    if (paused || motion.matches) return;
    marks.forEach((mark, index) => {
      const distance = Math.abs(index - (origin ?? 0));
      if (origin !== null && (distance > 1 || mark.offsetTop !== marks[origin].offsetTop)) return;
      pulses.get(mark)?.cancel();
      const pulse = mark.animate([
        {offset: .4, transform: 'translateY(-5px) scale(1.08)',
          filter: 'grayscale(1) contrast(1.35) brightness(1.65) sepia(1) saturate(5) hue-rotate(284deg)'}
      ], {duration: 760, delay: distance * 115, easing: 'ease-in-out'});
      pulses.set(mark, pulse);
    });
  }
  marks.forEach((mark, index) => {
    mark.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'touch') lightUp(index);
    });
  });
  document.querySelector('.collab-heading a').addEventListener('focus', () => lightUp());
  new IntersectionObserver(([entry]) => {
    if (entry.intersectionRatio >= .45) lightUp();
  }, {threshold: .45}).observe(clients);

  function syncMotion() {
    if (paused || motion.matches) pulses.forEach(pulse => pulse.cancel());
    for (const step of steps) {
      step.querySelector('button').disabled = paused || motion.matches;
      if (paused || motion.matches) resetStep(step);
    }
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
    if (event.pointerType === 'touch' || event.clientY === pointerY) return;
    pointerY = event.clientY;
    scheduleDepth();
  });
  map.addEventListener('pointerleave', () => { pointerY = null; scheduleDepth(); });
  window.addEventListener('scroll', scheduleDepth, {passive:true});
  window.addEventListener('resize', scheduleDepth);
  motion.addEventListener('change', syncMotion);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncMotion();
  }).observe(map);
}
