const track = document.querySelector('#content');
const mission = track.querySelector('.mission');
const steps = [...mission.querySelectorAll('button')];
const rover = mission.querySelector('input');
const kit = document.querySelector('.kit');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let active = -1;
let frame;

function reveal(input) {
  input.parentElement.style.setProperty('--split', input.value + '%');
}

document.querySelectorAll('.scan input').forEach(input => {
  reveal(input);
  input.addEventListener('input', () => reveal(input));
});

function select(index) {
  active = index;
  steps.forEach((button, i) => {
    button.setAttribute('aria-expanded', i === index);
    button.nextElementSibling.hidden = i !== index;
  });
  rover.value = [94, 58, 30, 5][index];
  reveal(rover);
}

function distance() {
  return track.offsetHeight - mission.offsetHeight;
}

steps.forEach((button, index) => {
  button.addEventListener('click', () => {
    select(index);
    if (!distance()) return;
    const start = scrollY + track.getBoundingClientRect().top;
    scrollTo({top: start + distance() * (index + .5) / steps.length, behavior: 'instant'});
  });
});

function update() {
  frame = null;
  if (distance()) {
    const progress = -track.getBoundingClientRect().top / distance();
    const index = Math.min(steps.length - 1, Math.max(0, Math.floor(progress * steps.length)));
    if (active !== index) select(index);
  }
  const rect = kit.getBoundingClientRect();
  // Start opening when the hinges come into view.
  const visible = (innerHeight - rect.top) / rect.height;
  const progress = Math.max(0, Math.min(1, (visible - .38) / .62));
  kit.style.setProperty('--open', reduced.matches ? '0deg' : -76 * (1 - progress) ** 1.5 + 'deg');
}

function schedule() {
  frame ??= requestAnimationFrame(update);
}

function fit() {
  track.classList.toggle('pinned', !reduced.matches && mission.offsetHeight <= innerHeight + 1);
  schedule();
}

select(0);
update();
new ResizeObserver(fit).observe(mission);
window.addEventListener('scroll', schedule, {passive:true});
window.addEventListener('resize', fit);
reduced.addEventListener('change', fit);
fit();
