// Keep the assembly readable as a static illustration without scripting.
const track = document.querySelector('#process');
const flight = track.querySelector('.flight');
const controls = [...flight.querySelectorAll('button')];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let current = -1;
let frame;

function select(index) {
  if (current === index) return;
  current = index;
  flight.dataset.phase = index;
  controls.forEach((button, i) => {
    button.setAttribute('aria-expanded', i === index);
    button.nextElementSibling.hidden = i !== index;
  });
}

function distance() {
  return track.offsetHeight - flight.offsetHeight;
}

function sync() {
  frame = null;
  const length = distance();
  if (!length) return;
  const progress = -track.getBoundingClientRect().top / length;
  select(Math.max(0, Math.min(3, Math.floor(progress * controls.length))));
}

function schedule() {
  frame ??= requestAnimationFrame(sync);
}

controls.forEach((button, index) => {
  button.addEventListener('click', () => {
    select(index);
    if (!distance()) return;
    const start = scrollY + track.getBoundingClientRect().top;
    scrollTo({top: start + distance() * (index + .5) / controls.length, behavior: 'instant'});
  });
});

function fit() {
  track.classList.toggle('pinned', !reduced.matches && flight.offsetHeight <= innerHeight + 1);
  schedule();
}

select(0);
new ResizeObserver(fit).observe(flight);
reduced.addEventListener('change', fit);
window.addEventListener('resize', fit);
window.addEventListener('scroll', schedule, {passive: true});
fit();
