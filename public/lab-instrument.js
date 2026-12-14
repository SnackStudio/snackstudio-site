function initLabInstrument(panel) {
  const canvas = panel.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const controls = panel.querySelector('.lab-controls');
  const pitch = controls.querySelector('input');
  const output = controls.querySelector('output');
  const button = controls.querySelector('button');
  if (!ctx || !window.AudioContext) return;
  button.setAttribute('aria-pressed', 'false');
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  let audio;
  let tone;
  let gain;
  let frame;
  let phase = 0;

  function paint() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const density = Math.min(devicePixelRatio, 2);
    if (canvas.width !== Math.round(w*density) || canvas.height !== Math.round(h*density)) {
      canvas.width = Math.round(w*density);
      canvas.height = Math.round(h*density);
    }
    ctx.setTransform(density, 0, 0, density, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const ink = ctx.createLinearGradient(0, 0, w, 0);
    ink.addColorStop(0, '#26dcff');
    ink.addColorStop(.55, '#956aff');
    ink.addColorStop(1, '#ff329a');
    ctx.strokeStyle = ink;
    for (let row = 0; row < 28; row++) {
      ctx.beginPath();
      for (let x = 0; x <= w; x += 2) {
        const u = x / w;
        const envelope = Math.sin(Math.PI*u);
        const wave = Math.sin(u * Number(pitch.value)/12 + row*.11 + phase);
        const y = h*.54 + (row-14)*h*.006 + wave*envelope*h*.13;
        if (x === 0) ctx.moveTo(x,y);
        else ctx.lineTo(x,y);
      }
      ctx.stroke();
    }
  }
  function animate(time) {
    phase = time*.0018;
    paint();
    frame = requestAnimationFrame(animate);
  }
  function syncAnimation() {
    cancelAnimationFrame(frame);
    if (tone && motion.matches) frame = requestAnimationFrame(animate);
    else paint();
  }
  function stop() {
    if (!tone) return;
    const now = audio.currentTime;
    gain.gain.setTargetAtTime(0, now, .01);
    tone.stop(now+.06);
    tone = null;
    button.textContent = 'Play tone';
    button.setAttribute('aria-pressed', 'false');
    syncAnimation();
  }
  button.addEventListener('click', async () => {
    if (tone) return stop();
    button.disabled = true;
    try {
      audio ??= new AudioContext();
      await audio.resume();
      const bounds = panel.getBoundingClientRect();
      if (document.hidden || bounds.bottom <= 0 || bounds.top >= innerHeight) return;
      tone = audio.createOscillator();
      gain = audio.createGain();
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(.045, audio.currentTime, .02);
      tone.frequency.value = Number(pitch.value);
      tone.connect(gain).connect(audio.destination);
      tone.start();
      button.textContent = 'Stop tone';
      button.setAttribute('aria-pressed', 'true');
      syncAnimation();
    } finally {
      button.disabled = false;
    }
  });
  pitch.addEventListener('input', () => {
    output.value = pitch.value + ' Hz';
    if (tone) tone.frequency.setTargetAtTime(Number(pitch.value), audio.currentTime, .015);
    paint();
  });
  controls.hidden = false;
  new ResizeObserver(paint).observe(canvas);
  new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) stop(); }).observe(panel);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  addEventListener('pagehide', stop);
  motion.addEventListener('change', syncAnimation);
}
const labInstrument = document.querySelector('.lab-instrument');
if (labInstrument) initLabInstrument(labInstrument);
