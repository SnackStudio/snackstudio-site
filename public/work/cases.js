for (const viewer of document.querySelectorAll('.case-viewer')) {
  const frame = viewer.querySelector('.view-frame');
  const caption = viewer.querySelector('figcaption');
  const choices = viewer.querySelectorAll('.view-options a');
  choices[0].setAttribute('aria-current', 'true');
  for (const choice of choices) {
    choice.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      frame.src = choice.href;
      frame.alt = choice.dataset.caption;
      caption.textContent = frame.alt;
      for (const link of choices) link.removeAttribute('aria-current');
      choice.setAttribute('aria-current', 'true');
    });
  }
}
const orbit = document.querySelector('.orbit-cards');
if (orbit) {
  orbit.addEventListener('input', ({target}) => {
    if (target.id === 'orbit-zoom') orbit.style.setProperty('--zoom', target.value);
    if (target.id === 'orbit-night') orbit.style.setProperty('--night', target.value / 100);
    if (target.id === 'orbit-layer') orbit.querySelector('.layers img').src = target.value + '.webp';
  });
}
