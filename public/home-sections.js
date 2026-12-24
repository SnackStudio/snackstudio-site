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
