// Depth is expressed relative to the near plane. Earth and distant dust
// get a shorter camera move; the foreground takes most of the descent.
const chapterDepths = {
  studio:   {far: .025, middle: .59, near: 1},
  approach: {far: .02, middle: .47, near: .92},
  journal:  {far: .055, middle: .24, near: .40},
  lab:      {far: .05, middle: .55, near: 1},
  contact:  {far: .025, middle: .49, near: .88},
  azimuth:  {far: 0, near: .52}
};

function initChapterMotion(hero) {
  const scene = hero.dataset.world;
  const still = hero.querySelector('.scene-art');
  const track = hero.parentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let planes = [];
  let loading;
  let visible = true;
  let frame = 0;
  let previous = 0;
  let firstInput;
  let aimX = 0, aimY = 0, gazeX = 0, gazeY = 0;

  function render(now) {
    frame = 0;
    if (!visible || document.hidden || reduced.matches || !planes.length) return;
    const bounds = track.getBoundingClientRect();
    const distance = Math.max(1, track.offsetHeight - hero.offsetHeight);
    const progress = Math.min(1, Math.max(0, -bounds.top / distance));
    const glide = progress * progress * (3 - 2 * progress);
    const dt = previous ? Math.min(.05, (now-previous)/1000) : 1/60;
    previous = now;
    const easeIn = firstInput === undefined ? 0 : Math.min(1, (now-firstInput)/900);
    const follow = 1 - Math.exp(-8 * dt * easeIn);
    gazeX += (aimX - gazeX) * follow;
    gazeY += (aimY - gazeY) * follow;

    for (const {image, depth} of planes) {
      // A rightward, descending camera sends near objects left and up.
      const x = (-5.4 * glide - 1.6 * gazeX) * depth;
      const y = (-8.5 * glide - 1.4 * gazeY) * depth;
      const scale = 1 + (.04 * Math.max(Math.abs(gazeX), Math.abs(gazeY)) + .46 * glide) * depth;
      image.style.transform = `translate3d(${x}%, ${y}%, 0) scale(${scale})`;
    }
    if (Math.abs(aimX-gazeX) + Math.abs(aimY-gazeY) > .002) queue();
  }

  function queue() {
    if (!frame && visible && !document.hidden && !reduced.matches && planes.length) {
      frame = requestAnimationFrame(render);
    }
  }

  function steer(event) {
    if (!event.isPrimary || reduced.matches) return;
    const bounds = hero.getBoundingClientRect();
    aimX = 2 * (event.clientX-bounds.left) / bounds.width - 1;
    aimY = 2 * (event.clientY-bounds.top) / bounds.height - 1;
    firstInput ??= performance.now();
    queue();
  }

  async function loadPlanes() {
    const layers = await Promise.all(Object.entries(chapterDepths[scene]).map(async ([pass,depth]) => {
      const image = new Image();
      image.alt = '';
      image.className = 'scene-art camera-plane';
      image.dataset.pass = pass;
      image.src = '/layout/scenes/planes/' + scene + '-' + pass + '.webp';
      await image.decode();
      return {image,depth};
    }));
    still.after(...layers.map(layer => layer.image));
    planes = layers;
    queue();
  }

  function sync() {
    previous = 0;
    if (reduced.matches) {
      aimX = aimY = gazeX = gazeY = 0;
      firstInput = undefined;
    } else if (visible && !loading) {
      // The original still stays in place if any pass cannot be decoded.
      loading = loadPlanes().catch(() => { loading = undefined; });
    }
    queue();
  }
  hero.addEventListener('pointerdown', steer);
  hero.addEventListener('pointermove', steer);
  addEventListener('scroll', queue, {passive:true});
  addEventListener('resize', queue);
  reduced.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    hero.classList.toggle('scene-visible', visible);
    sync();
  }).observe(hero);
}

const world = document.querySelector('[data-world]');
if (world && chapterDepths[world.dataset.world]) initChapterMotion(world);

const filters = document.querySelector('.filters');
if (filters) {
  const projects = filters.closest('section').querySelectorAll('[data-category]');
  filters.hidden = false;
  filters.addEventListener('click', event => {
    const selected = event.target.closest('button');
    if (!selected) return;
    for (const button of filters.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button === selected));
    }
    for (const project of projects) {
      project.hidden = selected.textContent !== 'All' && selected.textContent !== project.dataset.category;
    }
  });
}

const trailChips = document.querySelectorAll('.trail-chip');
const cards = document.querySelectorAll('.project-feature');
if (cards.length || trailChips.length) {
  const visible = new Set();
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  let frame = 0;

  function updateGlide() {
    frame = 0;
    for (const chip of trailChips) {
      if (!visible.has(chip)) continue;
      const bounds = chip.getBoundingClientRect();
      const progress = (innerHeight - bounds.top) / (innerHeight + bounds.height);
      chip.style.setProperty('--progress', progress - 0.5);
    }
  }
  function queueGlide() {
    if (!frame && visible.size && !document.hidden && motion.matches) frame = requestAnimationFrame(updateGlide);
  }
  function syncMotion() {
    for (const element of [...cards, ...trailChips]) {
      element.classList.toggle('is-moving', visible.has(element) && !document.hidden && motion.matches);
    }
    if (trailChips.length) queueGlide();
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) visible.add(entry.target);
      else visible.delete(entry.target);
    }
    syncMotion();
  });
  for (const chip of trailChips) observer.observe(chip);
  for (const card of cards) {
    observer.observe(card);
    card.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch' || !card.classList.contains('is-moving')) return;
      const bounds = card.getBoundingClientRect();
      card.style.setProperty('--pan-x', ((event.clientX - bounds.left) / bounds.width - 0.5) * 8 + 'px');
      card.style.setProperty('--pan-y', ((event.clientY - bounds.top) / bounds.height - 0.5) * 8 + 'px');
    });
  }
  if (trailChips.length) {
    addEventListener('scroll', queueGlide, { passive:true });
    addEventListener('resize', queueGlide);
  }
  document.addEventListener('visibilitychange', syncMotion);
  motion.addEventListener('change', syncMotion);
}
