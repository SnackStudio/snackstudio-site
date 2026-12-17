const frames = Array.from(document.querySelectorAll('.product-frame figure a[href]'));
if (frames.length && typeof HTMLDialogElement !== 'undefined' && HTMLDialogElement.prototype.showModal) {
  const viewer = document.createElement('dialog');
  viewer.className = 'product-viewer';
  viewer.setAttribute('aria-labelledby', 'capture-title');
  viewer.innerHTML = `
    <header><h2 id="capture-title"></h2><button type="button" autofocus>Close</button></header>
    <img alt="">
    <footer><a target="_blank" rel="noopener">Full-size image ↗</a><nav aria-label="Walkthrough images">
      <button type="button" aria-label="Previous image">←</button>
      <span aria-live="polite" aria-atomic="true"></span>
      <button type="button" aria-label="Next image">→</button>
    </nav></footer>`;
  document.body.append(viewer);
  const title = viewer.querySelector('h2');
  const image = viewer.querySelector('img');
  const original = viewer.querySelector('a');
  const position = viewer.querySelector('span');
  const [close, previous, next] = viewer.querySelectorAll('button');
  let index = 0;

  function showFrame(number) {
    index = (number + frames.length) % frames.length;
    const link = frames[index];
    title.textContent = link.closest('.product-frame').querySelector('h2').textContent;
    image.alt = link.querySelector('img').alt;
    image.src = original.href = link.href;
    position.textContent = (index + 1) + ' / ' + frames.length;
  }

  frames.forEach((link, number) => {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      link.focus({preventScroll:true});
      showFrame(number);
      viewer.showModal();
    });
  });
  close.addEventListener('click', () => viewer.close());
  previous.addEventListener('click', () => showFrame(index - 1));
  next.addEventListener('click', () => showFrame(index + 1));
  viewer.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      showFrame(index + (event.key === 'ArrowLeft' ? -1 : 1));
    }
  });
}
