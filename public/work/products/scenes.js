const examples = document.querySelectorAll('[data-product-scene]');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function playExample(example) {
  example.classList.remove('playing');
  // Restart the sequence even when replay is pressed midway through.
  void example.offsetWidth;
  example.classList.add('playing');
}

const onEntry = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    if (!reducedMotion.matches) playExample(entry.target);
    onEntry.unobserve(entry.target);
  }
}, {threshold:0.35});

for (const example of examples) {
  const replay = example.querySelector('[data-replay]');
  replay.hidden = reducedMotion.matches;
  replay.addEventListener('click', () => playExample(example));
  onEntry.observe(example);
}
reducedMotion.addEventListener('change', () => {
  for (const example of examples) {
    example.classList.remove('playing');
    example.querySelector('[data-replay]').hidden = reducedMotion.matches;
  }
});
