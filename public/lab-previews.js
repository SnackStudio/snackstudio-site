// Both chair studies use contours sampled from the same photograph.
async function chairStudy(panel, align) {
  const image = panel.querySelector('img');
  const canvas = panel.querySelector('canvas');
  const control = panel.querySelector('input');
  await image.decode();
  canvas.width = 480;
  canvas.height = Math.round(480 * image.naturalHeight / image.naturalWidth);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const lum = new Float32Array(pixels.width * pixels.height);
  for (let i = 0; i < lum.length; i++) {
    const offset = i * 4;
    lum[i] = pixels.data[offset]*.3 + pixels.data[offset+1]*.59 + pixels.data[offset+2]*.11;
  }
  function render() {
    const threshold = align ? 10 : 82 - Number(control.value);
    for (let i = 0; i < lum.length; i++) {
      const edge = Math.abs(lum[i+1]-lum[i]) + Math.abs(lum[i+pixels.width]-lum[i]);
      const bright = edge > threshold;
      pixels.data.set(bright ? [111,237,255,255] : [6,19,32,align ? 0 : 255], i*4);
    }
    ctx.putImageData(pixels, 0, 0);
  }
  function offset() { canvas.style.translate = control.value + '% 0'; }
  render();
  if (align) offset();
  control.addEventListener('input', align ? offset : render);
}

function fractalStudy(panel) {
  const canvas = panel.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const control = panel.querySelector('input');
  const pixels = ctx.createImageData(canvas.width,canvas.height);
  function draw() {
    const step = 3 / canvas.width / Math.pow(2, Number(control.value)/10);
    for (let y=0; y<canvas.height; y++) {
      for (let x=0; x<canvas.width; x++) {
        const cx = -.743644 + (x-canvas.width/2)*step;
        const cy = .131826 + (y-canvas.height/2)*step;
        let re=0, im=0, n=0;
        while (re*re+im*im < 4 && n<96) {
          const next = re*re-im*im+cx;
          im = 2*re*im+cy;
          re = next;
          n++;
        }
        const i=(y*canvas.width+x)*4;
        for (let c=0;c<3;c++) pixels.data[i+c]=n===96 ? 12 : 124+112*Math.cos(n*.18+[1.4,3.6,0][c]);
        pixels.data[i+3]=255;
      }
    }
    ctx.putImageData(pixels,0,0);
  }
  control.addEventListener('input', draw);
  draw();
}

function bardStudy(panel) {
  const button=panel.querySelector('button');
  const scene=panel.querySelector('select');
  let audio;
  let voice=0;
  function stop() {
    voice++;
    if (audio) audio.close();
    audio=null;
    button.textContent='Play score';
  }
  async function play() {
    if (audio) return stop();
    const id=++voice;
    audio=new AudioContext();
    await audio.resume();
    if (voice!==id) return;
    const notes=scene.selectedIndex ? [0,3,7,6,3,2,-5,0] : [0,4,7,12,9,7,4,2];
    const start=audio.currentTime;
    notes.forEach((note,index)=>{
      const tone=audio.createOscillator(), gain=audio.createGain();
      const time=start+index*.24;
      tone.type='triangle';
      tone.frequency.value=(scene.selectedIndex ? 147 : 220)*2**(note/12);
      gain.gain.setValueAtTime(.0001,time);
      gain.gain.exponentialRampToValueAtTime(.09,time+.012);
      gain.gain.exponentialRampToValueAtTime(.0001,time+.42);
      tone.connect(gain).connect(audio.destination);
      tone.start(time);
      tone.stop(time+.43);
      if (index===notes.length-1) tone.onended=()=>{if(id===voice) stop()};
    });
    button.textContent='Stop score';
  }
  button.addEventListener('click',play);
  scene.addEventListener('change',stop);
  document.addEventListener('visibilitychange',()=>{if(document.hidden) stop()});
  addEventListener('pagehide',stop);
  new IntersectionObserver(([entry])=>{if(!entry.isIntersecting && audio) stop()}).observe(panel);
}

for (const panel of document.querySelectorAll('[data-demo]')) {
  const input=panel.querySelector('input');
  switch(panel.dataset.demo) {
    case 'align': case 'trace': chairStudy(panel,panel.dataset.demo==='align'); break;
    case 'portrait':
      input.oninput=()=>panel.style.setProperty('--light',input.value+'%');
      break;
    case 'fractal': fractalStudy(panel); break;
    case 'score': bardStudy(panel); break;
    case 'tokens': {
      const stream=panel.querySelector('.token-stream');
      function tokenize() {
        const words=input.value.match(/[\p{L}\p{N}]+|[^\s]/gu) || [];
        stream.replaceChildren(...words.map(word=>{
          const token=document.createElement('span');
          token.textContent=word;
          return token;
        }));
      }
      input.addEventListener('input',tokenize);
      tokenize();
      break;
    }
  }
}
