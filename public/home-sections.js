const worlds = document.querySelector('.world-track');
const controls = document.querySelector('.world-controls');
controls.hidden = false;
controls.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const previous = button === controls.firstElementChild;
  const wrapped = previous ? worlds.lastElementChild : worlds.firstElementChild;
  const positions = new Map();
  for (const world of worlds.children) {
    positions.set(world, world.getBoundingClientRect().left);
    for (const animation of world.getAnimations()) animation.cancel();
  }
  if (previous) worlds.prepend(wrapped);
  else worlds.append(wrapped);
  worlds.scrollLeft = 0;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    for (const world of worlds.children) {
      const distance = positions.get(world) - world.getBoundingClientRect().left;
      const from = world === wrapped
        ? {opacity:0, transform:`translateX(${previous ? -20 : 20}px)`}
        : {transform:`translateX(${distance}px)`};
      world.animate([from, {opacity:1, transform:'none'}], {
        duration:350, easing:'cubic-bezier(.2,.7,.3,1)'
      });
    }
  }
  announce.textContent = worlds.firstElementChild.innerText;
});
const announce = document.createElement('span');
announce.className = 'world-announcement';
announce.setAttribute('aria-live','polite');
controls.after(announce);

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

const projectTrack = document.getElementById('featured-projects');
const projectControls = document.querySelector('.feature-controls');
const [previousProject, nextProject] = projectControls.querySelectorAll('button');
function syncProjectControls() {
  projectControls.hidden = projectTrack.scrollWidth <= projectTrack.clientWidth + 1;
  previousProject.disabled = projectTrack.scrollLeft <= 1;
  nextProject.disabled = projectTrack.scrollLeft >= projectTrack.scrollWidth - projectTrack.clientWidth - 1;
}
function stepProject(direction) {
  const step = projectTrack.children[1].offsetLeft - projectTrack.children[0].offsetLeft;
  projectTrack.scrollBy({
    left: direction * step,
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
  });
}
previousProject.addEventListener('click', () => stepProject(-1));
nextProject.addEventListener('click', () => stepProject(1));
projectTrack.addEventListener('scroll', syncProjectControls, {passive:true});
new ResizeObserver(syncProjectControls).observe(projectTrack);
syncProjectControls();
