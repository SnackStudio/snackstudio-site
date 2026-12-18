for (const pose of document.querySelectorAll('.product-pose')) {
  pose.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse') pose.setAttribute('data-preview', '');
  });
  pose.addEventListener('pointerleave', () => pose.removeAttribute('data-preview'));
  pose.addEventListener('click', () => {
    pose.removeAttribute('data-preview');
    pose.setAttribute('aria-pressed', String(pose.getAttribute('aria-pressed') !== 'true'));
  });
}
