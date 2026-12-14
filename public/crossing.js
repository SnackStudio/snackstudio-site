// One photographic coordinate system carries the camera from landing to climber.
(() => {
  const shot = document.querySelector('.crossing');
  const sky = shot.querySelector('.sky');
  const ground = shot.querySelector('.ground');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = value => Math.max(0, Math.min(1, value));
  const smooth = value => { const t=clamp(value); return t*t*(3-2*t); };
  const mix = (a,b,t) => a+(b-a)*t;

  let w, h, range, position, target, velocity=0, previousTime=0, animation=0;

  function render(p) {
    const covered=p>=.045 && !motion.matches;
    if (covered!==document.body.classList.contains('hero-covered')) {
      document.body.classList.toggle('hero-covered',covered);
      window.dispatchEvent(new Event('hero-coverage'));
    }
    shot.classList.toggle('active', p>0 && !motion.matches);
    if (!p || motion.matches) return;
    const heroScale=Math.max(w/3061,h/1312)/.945;
    const x0=(w-heroScale*3061)*.34, y0=(h-heroScale*1312)*.5;
    sky.style.transform='translate('+x0+'px,'+y0+'px) scale('+heroScale+')';
    const startX=128+.422398*(w*.5-x0)/heroScale;
    const startY=203+.422398*(h*.5-y0)/heroScale;
    const t=smooth(p);
    // Track the tether from the case, around the guide rock and over the bend.
    // Hermite tangents match on either side of each landmark.
    const path=[[0,startX,startY],[.22,410,635],[.40,570,772],[.61,850,939],[1,918,1435]];
    const segment=path.findIndex(point=>point[0]>=p)-1;
    const i=Math.max(0,segment), a=path[i], b=path[i+1];
    const span=b[0]-a[0], u=clamp((p-a[0])/span);
    function coordinate(axis) {
      const before=path[i-1], after=path[i+2];
      const m=before ? span*(b[axis]-before[axis])/(b[0]-before[0]) : 0;
      const n=after ? span*(after[axis]-a[axis])/(after[0]-a[0]) : 0;
      return mix(a[axis],b[axis],smooth(u))+u*(1-u)*((1-u)*m-u*n);
    }
    const cy=coordinate(2);
    const startScale=heroScale/.422398;
    const endScale=Math.max(w/1530,h/960);
    const scale=Math.exp(mix(Math.log(startScale),Math.log(endScale),t))*(1+.12*Math.sin(Math.PI*t));
    const turn=Math.sin(Math.PI*t);
    // Keep the original photograph's left border outside the frame on the approach.
    const margin=136*(1-smooth((p-.35)/.32))+6;
    const trackX=coordinate(1), limitX=(w*.5+h*.04*turn)/scale+margin;
    const blend=40*turn;
    const rounding=blend>0 ? Math.max(0,blend-Math.abs(trackX-limitX))**2/(4*blend) : 0;
    const cx=Math.max(trackX,limitX)+rounding;
    ground.style.transform=`translate(${w/2}px,${h/2}px) perspective(${3*h}px)
      rotateX(${2.8*turn}deg) rotateZ(${-1.8*turn}deg) scale(${scale}) translate(${-cx}px,${-cy}px)`;
    shot.style.opacity=smooth(p/.045);
  }
  function step(time) {
    const dt=Math.max(0,(time-previousTime)/1000);
    previousTime=time;
    // Analytic critically damped response keeps the same timing at any refresh rate.
    const rate=32, error=position-target, impulse=velocity+rate*error;
    const decay=Math.exp(-rate*dt);
    position=clamp(target+(error+impulse*dt)*decay);
    velocity=(velocity-rate*impulse*dt)*decay;
    if (Math.abs(position-target)<.00001 && Math.abs(velocity)<.0003) {
      position=target;
      velocity=0;
      animation=0;
    } else {
      animation=requestAnimationFrame(step);
    }
    render(position);
  }
  function scroll() {
    target=clamp(scrollY/range);
    if (!motion.matches && !animation && position!==target) {
      previousTime=performance.now();
      animation=requestAnimationFrame(step);
    }
  }
  function resize() {
    cancelAnimationFrame(animation);
    animation=velocity=0;
    w=shot.clientWidth;
    h=shot.clientHeight;
    range=Math.max(1,document.documentElement.scrollHeight-innerHeight);
    position=target=clamp(scrollY/range);
    render(position);
  }
  async function prepare() {
    const stars=new Image();
    stars.src='hero/01_space_stars.png';
    await Promise.all([stars,...shot.querySelectorAll('img')].map(image=>image.decode()));
    document.body.classList.add('descent-ready');
    window.addEventListener('scroll',scroll,{passive:true});
    new ResizeObserver(resize).observe(shot);
    motion.addEventListener('change',resize);
    resize();
  }
  prepare().catch(error=>console.warn('Descent images unavailable.',error.message));
})();
