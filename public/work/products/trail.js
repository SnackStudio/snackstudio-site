// Paint the dust once per size. CSS handles the drift independently of the snacks.
const trail = document.querySelector('.crumb-trail');
new ResizeObserver(() => {
  const {clientWidth: width, clientHeight: height} = trail;
  if (!width || !height) return;
  const ratio = Math.min(devicePixelRatio, 2);
  trail.width = width * ratio;
  trail.height = height * ratio;
  const ctx = trail.getContext('2d');
  ctx.scale(ratio, ratio);
  for (let i = 0; i < width * 3; i++) {
    const t = Math.random();
    const spread = (Math.random() - .5) * Math.random() ** 2;
    const orbit = .37 + .17 * Math.sin(9 * t + (i % 3 ? 0 : 1.6));
    const size = .45 + Math.random() ** 6 * 1.65;
    ctx.fillStyle = i % 4 ? '#ffb04a' : '#ffdfad';
    ctx.globalAlpha = Math.random() * .75;
    ctx.fillRect(t * width, (orbit + spread * .32) * height, size, size);
  }
}).observe(trail);
