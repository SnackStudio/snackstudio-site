(async function () {
  const work = document.querySelector('[data-ring-hero]');
  const frame = work || document.querySelector('.frame');
  const base = new URL('.',document.currentScript.src).href;
  const canvas = frame.querySelector('canvas');
  const slider = document.querySelector('.controls input');
  const compare = document.querySelector('.controls button');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const renderer = new THREE.WebGLRenderer({canvas, antialias:true});
  const scene = new THREE.Scene();
  const response = await fetch(base+'layers.json?v=2');
  if (!response.ok) throw new Error('Layer registration unavailable');
  const {width, height, layers, bandTop, bandHeight, sprites} = await response.json();
  const camera = new THREE.PerspectiveCamera(45,width/height,1,height*30);
  const eyeDistance = height/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));
  const loader = new THREE.TextureLoader().setPath(base);
  const [stars, planetTexture] = await Promise.all([
    loader.loadAsync('../../hero/stars.webp'), loader.loadAsync('planet.webp')
  ]);
  const skyCrop = (width/height)/(stars.image.width/stars.image.height);
  stars.repeat.x = skyCrop;
  stars.offset.x = (1-skyCrop)/2;
  // Render the horizon in opening-frame pixels, as home does for Earth and stars.
  const horizon = new THREE.Scene();
  const horizonCamera = new THREE.OrthographicCamera(0,width,height,0,.1,10);
  horizonCamera.position.z = 5;
  horizon.background = stars;
  renderer.autoClear = false;

  // Place artwork on its opening-frame camera rays so depth changes only the glide.
  function depthPlane(distance) {
    const plane = new THREE.Group();
    const ratio = distance/eyeDistance;
    plane.scale.setScalar(ratio);
    plane.position.set(width*(1-ratio)/2,height*(1-ratio)/2,eyeDistance-distance);
    scene.add(plane);
    return plane;
  }
  const planetWidth = width*1.04;
  const planetHeight = planetWidth*planetTexture.image.height/planetTexture.image.width;
  const planet = new THREE.Mesh(new THREE.PlaneGeometry(planetWidth,planetHeight),
    new THREE.MeshBasicMaterial({map:planetTexture,transparent:true,depthWrite:false}));
  planet.position.set(width*.55+planetWidth/2,height*.53,0);
  horizon.add(planet);
  const layer = layers[0];
  async function ridgedChip(colorPath, normalPath, depthPath, w, h, relief) {
    const [map, normalMap, displacementMap] = await Promise.all(
      [colorPath, normalPath, depthPath].map(path => loader.loadAsync(path))
    );
    const material = new THREE.MeshPhongMaterial({
      map, normalMap, normalScale:new THREE.Vector2(.45,.45),
      displacementMap, displacementScale:relief, displacementBias:-relief*.5,
      specular:0x231b10, shininess:18, transparent:true, depthWrite:false
    });
    const chip = new THREE.Mesh(new THREE.PlaneGeometry(w,h,64,36),material);
    return chip;
  }
  const mesh = await ridgedChip('curl.webp?v=2','curl-normal.webp','curl-depth.webp',layer.w,layer.h,12);
  depthPlane(eyeDistance).add(mesh);
  mesh.renderOrder = 6;
  const companions = [];
  for (const orbit of [
    {name:'01_horseshoe',start:.10,lane:.78,size:106,speed:14},
    {name:'02_saddle_twist',start:.48,lane:.66,size:63,speed:9},
    {name:'03_rolled_scoop',start:.87,lane:.85,size:125,speed:17}
  ]) {
    const file = 'hero_chip_'+orbit.name;
    const chip = await ridgedChip(file+'.webp',file+'_normal.webp',file+'_depth.webp',1,1,1);
    const image = chip.material.map.image;
    chip.scale.set(orbit.size,orbit.size*image.height/image.width,3);
    const proximity = THREE.MathUtils.smoothstep(orbit.lane,.65,.86);
    const distanceRatio = 1/THREE.MathUtils.lerp(1/10,1/1.18,proximity);
    depthPlane(eyeDistance*distanceRatio).add(chip);
    chip.renderOrder = 4;
    companions.push({chip,orbit});
  }
  scene.add(new THREE.AmbientLight(0xffffff,.82));
  const sun = new THREE.DirectionalLight(0xfff2d6,.28);
  sun.position.set(-1,1,2);
  scene.add(sun);
  const clock = {value:0};
  const scrub = {value:0};
  const [dustColor,dustDepth] = await Promise.all([
    loader.loadAsync('dust.webp'), loader.loadAsync('dust-depth.webp')
  ]);
  const dust = new THREE.Mesh(new THREE.PlaneGeometry(width,bandHeight),
    new THREE.ShaderMaterial({
      transparent:true, depthWrite:false,
      uniforms:{dustColor:{value:dustColor}, dustDepth:{value:dustDepth}, scrub},
      vertexShader:`
        varying vec2 dustUV;
        void main() {
          dustUV = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }`,
      fragmentShader:`
        uniform sampler2D dustColor, dustDepth;
        uniform float scrub;
        varying vec2 dustUV;
        void main() {
          float depth = texture2D(dustDepth,dustUV).r;
          gl_FragColor = texture2D(dustColor,dustUV,(1.2 + .8*depth)*scrub);
        }`
    }));
  dust.position.set(width/2,height-bandTop-bandHeight/2,0);
  dust.renderOrder = 1;
  dust.scale.x = 1.055;
  depthPlane(eyeDistance*20.4).add(dust);
  await Promise.all(['fragments','chips'].map(async (passName,passIndex) => {
    const pieces = sprites.filter(piece => piece.passName === passName);
    const geometry = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1,1));
    const rectangles = pieces.flatMap(piece => [piece.x,piece.y,piece.w,piece.h]);
    geometry.setAttribute('rect',new THREE.InstancedBufferAttribute(new Float32Array(rectangles),4));
    // The new chip sheet uses full-width rows independent of the orbital bounds.
    const cuts = [0, 321, 609, 916, 1254];
    const samples = pieces.flatMap(({x,y,w,h,row}) => row === undefined
      ? [x/width,y/bandHeight,w/width,h/bandHeight]
      : [0,cuts[row]/1254,1,(cuts[row+1]-cuts[row])/1254]);
    geometry.setAttribute('sampleRect',new THREE.InstancedBufferAttribute(new Float32Array(samples),4));
    geometry.instanceCount = pieces.length;
    const material = new THREE.ShaderMaterial({
      uniforms:{
        artwork:{value:await loader.loadAsync(passName+'.webp?v=2')},
        clock,scrub, band:{value:new THREE.Vector2(width,bandHeight)},
        frameCenter:{value:new THREE.Vector2(width/2,height/2)}, eyeDistance:{value:eyeDistance},
        top:{value:height-bandTop}, groupDepth:{value:passIndex}
      },
      transparent:true, depthWrite:false,
      vertexShader:`
        attribute vec4 rect, sampleRect;
        uniform vec2 band, frameCenter;
        uniform float eyeDistance;
        uniform float clock, scrub, top, groupDepth;
        varying vec2 sampleUV;
        void main() {
          vec2 center = rect.xy + rect.zw * .5;
          float depth = clamp((center.y + .15 * center.x) / band.y, 0., 1.);
          float speed = mix(2., 15., depth * depth) + groupDepth * 3.;
          float travel = clock * speed;
          float margin = rect.z * .5 + 2.;
          float x = mod(center.x + travel + margin, band.x + 2. * margin) - margin;
          float y = top - center.y + (x - center.x) * .13;
          float phase = center.x * .037 + center.y * .013;
          float tilt = sin(clock * .18 + phase) * (.014 + .055 * depth);
          vec2 local = position.xy * rect.zw;
          vec2 pixel = vec2(x,y) + mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt)) * local;
          sampleUV = sampleRect.xy + vec2(uv.x,1.-uv.y) * sampleRect.zw;
          sampleUV.y = 1.-sampleUV.y;
          // Keep each sprite on its opening-frame camera ray as its distance changes.
          // Their perspective distance sets both magnification and lateral travel.
          float rayScale = mix(6.5/2.65,1.,smoothstep(.65,.95,depth));
          if (groupDepth > .5) {
            float lane = (center.y + .13 * center.x) / band.y;
            float proximity = smoothstep(.53,1.12,lane);
            float distanceRatio = 1. / mix(1./13.,1./1.12,proximity);
            rayScale = distanceRatio / 1.55;
          }
          vec2 registered = frameCenter + (pixel-frameCenter)*rayScale;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(registered,eyeDistance*(1.-rayScale),1.);
        }`,
      fragmentShader:`
        uniform sampler2D artwork;
        uniform float scrub, groupDepth;
        varying vec2 sampleUV;
        void main() { gl_FragColor = texture2D(artwork,sampleUV,scrub * mix(1.2,0.,groupDepth)); }`
    });
    const mesh = new THREE.Mesh(geometry,material);
    mesh.frustumCulled = false;
    const stream = depthPlane(eyeDistance*(passIndex ? 1.55 : 2.65));
    mesh.renderOrder = 2 + passIndex;
    stream.add(mesh);
  }));
  const aim = new THREE.Vector2();
  const gaze = new THREE.Vector2();
  let firstAim = null;
  function steer(event) {
    if (!event.isPrimary || reduced.matches) return;
    if (firstAim === null) firstAim = performance.now();
    const bounds = frame.getBoundingClientRect();
    const horizontal = work ? 0 : 2*(event.clientX-bounds.left)/bounds.width-1;
    aim.set(horizontal,1-2*(event.clientY-bounds.top)/bounds.height);
    aim.clampScalar(-1,1);
    schedule();
  }
  frame.addEventListener('pointerdown',steer);
  frame.addEventListener('pointermove',steer);
  let progress = 0, visible = true;
  let time = 0, previous = 0, request = 0;
  function draw(now) {
    request = 0;
    const still = compare?.getAttribute('aria-pressed')==='true' || (work && reduced.matches);
    canvas.hidden = still;
    if (still || !visible || document.hidden) { previous=0; return; }
    const dt = previous ? Math.min(.05,(now-previous)/1000) : 0;
    if (!reduced.matches) time += dt;
    previous = now;
    const travel = reduced.matches ? 0 : progress;
    const push = travel * travel * (3 - 2 * travel);
    if (reduced.matches) { aim.set(0,0); gaze.set(0,0); }
    const entryEase = firstAim === null ? 0 : THREE.MathUtils.smoothstep(now-firstAim,0,900);
    gaze.lerp(aim,1-Math.exp(-8*dt*entryEase));
    const advance = eyeDistance*.40*push;
    camera.position.set(width*(.5+.072*push+.020*gaze.x),
                        height*(.5-.155*push+.024*gaze.y),eyeDistance-advance);
    const start = layer.x + layer.w/2;
    const margin = layer.w/2 + 12;
    const x = (start + margin + time*10) % (width + 2*margin) - margin;
    mesh.position.set(x, height-layer.y-layer.h/2 + (x-start)*.13, layer.z);
    mesh.rotation.set(.026*Math.sin(time*.17),push*.045+.065*Math.sin(time*.13)+.025*gaze.x,.014*Math.sin(time*.18));
    for (const {chip,orbit} of companions) {
      const padding = orbit.size;
      const distance = width*orbit.start + time*orbit.speed + push*orbit.speed;
      const cx = (distance+padding) % (width+2*padding) - padding;
      chip.position.set(cx,height*(1-orbit.lane)+cx*.13,-4.5);
      chip.rotation.set(.07*Math.sin(time*.08),.18*Math.sin(time*.065+orbit.start),-.12+push*.05);
    }
    clock.value = time;
    scrub.value = travel;
    renderer.clear();
    renderer.render(horizon,horizonCamera);
    renderer.clearDepth();
    renderer.render(scene,camera);
    if (!reduced.matches) schedule();
  }
  function schedule() { if (!request) request=requestAnimationFrame(draw); }
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    const art = work?.querySelector('img.scene-art');
    const scale = art ? Math.max(art.clientWidth/width,art.clientHeight/height) : 1;
    renderer.setSize(work ? Math.round(width*scale) || width : frame.clientWidth,
                     work ? Math.round(height*scale) || height : frame.clientHeight,false);
    schedule();
  }
  const range = () => document.documentElement.scrollHeight-innerHeight;
  const track = work?.parentElement;
  function syncScroll() {
    progress = work ? THREE.MathUtils.clamp(-track.getBoundingClientRect().top/Math.max(1,track.offsetHeight-work.offsetHeight),0,1)
                    : THREE.MathUtils.clamp(scrollY/Math.max(1,range()),0,1);
    if (slider) slider.value = String(Math.round(progress*1000));
    schedule();
  }
  slider?.addEventListener('input',()=>{scrollTo(0,range()*Number(slider.value)/1000);schedule()});
  addEventListener('scroll',syncScroll,{passive:true});
  compare?.addEventListener('click',()=>{
    compare.setAttribute('aria-pressed',String(compare.getAttribute('aria-pressed')==='false'));
    schedule();
  });
  document.addEventListener('visibilitychange',()=>{previous=0;schedule()});
  reduced.addEventListener('change',schedule);
  new ResizeObserver(()=>{resize();syncScroll();}).observe(frame);
  if (work) new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;schedule();}).observe(work);
  resize();
  syncScroll();
})().catch(()=>{
  const controls = document.querySelector('.controls');
  if (controls) controls.textContent='Showing the still image. Motion preview unavailable.';
});
