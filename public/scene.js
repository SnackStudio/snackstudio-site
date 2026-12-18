const stage = document.querySelector('.moon-stage') || document.querySelector('main');
const moonScroll = stage.closest('.moon-scroll');
const canvas = stage.querySelector('canvas');
const artwork = stage.querySelector('img');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let started = false;

function still() {
  document.body.classList.remove('interactive');
  canvas.classList.remove('ready');
}

function start() {
  if (started || reduced.matches) return;
  started = true;
  document.body.classList.add('interactive');
  renderScene().catch(error => {
    still();
    console.warn('Using the still hero.', error.message);
  });
}
reduced.addEventListener('change', start);
start();

async function renderScene() {
  await artwork.decode();
  if (!window.THREE) await import('/vendor/three/three.min.js');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false });
  canvas.addEventListener('webglcontextlost', still);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, .1, 60);
  const loader = new THREE.TextureLoader();
  const filenames = {
    earth: 'earth',
    rockColor: 'rock-color.webp', stars: 'stars', terrain: 'terrain',
    geometry: 'geometry', surface: 'surface', light: 'light', albedo: 'albedo',
    emissive: 'emissive', silhouettes: 'silhouettes', subjects: 'subjects'
  };
  const textures = {};
  async function loadTexture([name, file]) {
    const texture = await loader.loadAsync('hero/' + (file.includes('.') ? file : file + '.webp'));
    if (Math.max(texture.image.width, texture.image.height) > renderer.capabilities.maxTextureSize) {
      throw Error('Texture exceeds device limit.');
    }
    texture.flipY = false;
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    textures[name] = texture;
  }
  const files = Object.entries(filenames);
  for (let i = 0; i < files.length; i += 4) {
    await Promise.all(files.slice(i,i+4).map(loadTexture));
  }
  const response = await fetch('hero/layers.json');
  if (!response.ok) throw Error('Could not load hero layers.');
  const layers = await response.json();
  const subjectResponse = await fetch('hero/subjects.json');
  if (!subjectResponse.ok) throw Error('Could not load subject geometry.');
  const subjects = await subjectResponse.json();

  const pads = subjects.find(row => row[7] === 'lander')[8];
  // Mesh coordinates are registered against the full terrain, independent of the responsive poster.
  const {width:w, height:h} = textures.terrain.image;
  const landingProjection = new THREE.Matrix3();
  const support = new THREE.Vector4();
  const lampPosition = new THREE.Vector3();
  const padPositions = pads.map(() => new THREE.Vector2());
  const scrollSupport = new THREE.Vector4();
  const lamp = stage.querySelector('.lander-lamp');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const scrollCamera = camera.clone();
  const uniforms = {
    scrollProjection: {value: new THREE.Matrix4()},
    ridgeLift: {value: 0},
    lensScale: {value: 1}, focusShift: {value: 0},
    subjectTexel: {value: new THREE.Vector2(1/textures.subjects.image.width, 1/textures.subjects.image.height)},
    landingProjection: {value: landingProjection},
    fragmentTime: {value: 0}, crop: {value: new THREE.Vector2()}, frame: {value: new THREE.Vector2()},
    geometryMap: {value: textures.geometry}, maskMap: {value: textures.silhouettes},
    surfaceMap: {value: textures.surface}, materialMap: {value: textures.light},
    albedoMap: {value: textures.albedo}, emissiveMap: {value: textures.emissive}
  };

  // Project registered image coordinates onto the camera rays of the opening
  // frame. Changing the real camera then reveals the spacing between surfaces.
  const vertexShader = `
    uniform vec2 crop, frame;
    uniform float fragmentTime, lensScale, ridgeLift;
    uniform mat3 landingProjection;
    uniform mat4 scrollProjection;
    uniform sampler2D geometryMap;
    attribute float layerDepth, floating;
    attribute vec2 maskCoord, pivot;
    varying vec2 sourceUV, maskUV;
    varying vec3 worldPoint;
    // The decoded rainbow pass stores proximity. Reproject from inverse distance
    // so the horizon recedes and nearby relief has a much larger baseline.
    float terrainZ(float proximity) {
      float inverseDistance = mix(1./48., 1./7.8, pow(clamp(proximity,0.,1.),1.4));
      return 10. - 1./inverseDistance;
    }
    vec4 projectSurface(vec3 point, float depth) {
      vec4 projected = projectionMatrix * viewMatrix * vec4(point,1.);
      if (depth >= .55) return projected;
      return mix(scrollProjection * vec4(point,1.), projected, smoothstep(.28,.55,depth));
    }
    void main() {
      sourceUV = position.xy;
      maskUV = maskCoord;
      float z;
      #if defined(STARS)
        z = -12.;
      #elif defined(TERRAIN)
        float d = texture2D(geometryMap, sourceUV).r;
        z = terrainZ(d);
      #else
        float d = layerDepth;
        z = layerDepth < 0. ? -8. : terrainZ(d);
      #endif
      vec2 screen = (sourceUV - (1. - crop) * vec2(.34,.5)) / crop - .5;
      worldPoint = vec3(screen * frame * vec2(1.,-1.) * ((10.-z)/10.), z);
      gl_Position = projectionMatrix * viewMatrix * vec4(worldPoint, 1.);
      #if defined(OBJECT) || defined(SUBJECT)
        // Follow the projected ground anchor. A single perspective scale for
        // both axes preserves the cutout's proportions during camera descent.
        vec2 offset = (sourceUV - pivot) / crop * vec2(1.,-1.);
        vec2 anchor = screen * vec2(1.,-1.) - offset;
        vec3 support = vec3(anchor * frame * ((10.-z)/10.), z);
        gl_Position = projectSurface(support,d);
        gl_Position.x = mix(2.*anchor.x*gl_Position.w, gl_Position.x, smoothstep(.28,.72,d));
        gl_Position.xy += 2.*offset*(10.-z)*lensScale;
        #ifdef OBJECT
          if (floating > .5) {
            float phase = 31.*pivot.x + 17.*pivot.y;
            vec2 drift = vec2(sin(.31*fragmentTime+phase)-sin(phase),
                              cos(.23*fragmentTime+phase)-cos(phase));
            gl_Position.xy += drift * vec2(.0016,.0022) / crop * gl_Position.w;
          }
        #endif
      #elif defined(TERRAIN)
        gl_Position = projectSurface(worldPoint,d);
        gl_Position.x = mix(2.*screen.x*gl_Position.w, gl_Position.x, smoothstep(.28,.72,d));
      #endif
      #ifdef LANDER
        vec2 landingNdc = (landingProjection * vec3(sourceUV,1.)).xy;
        gl_Position = vec4(landingNdc,0.,1.);
      #endif
      // Keep the astronomical backdrop registered to the opening frame.
      #if defined(STARS) || defined(EARTH)
        gl_Position = vec4(2. * screen * vec2(1.,-1.), 0., 1.);
      #else
        // The descent preview takes the camera over the lip while space stays registered.
        gl_Position.y += 2.12*ridgeLift*gl_Position.w;
      #endif
    }`;

  const fragmentShader = `
    uniform sampler2D colorMap, geometryMap, maskMap, surfaceMap, materialMap, albedoMap, emissiveMap;
    varying vec2 sourceUV, maskUV;
    varying vec3 worldPoint;
    uniform float focusShift, ridgeLift;
    uniform vec2 subjectTexel;
    void main() {
      vec3 beauty = texture2D(colorMap, sourceUV).rgb;
      #ifdef STARS
        gl_FragColor = vec4(beauty, 1.);
      #elif defined(SUBJECT) || defined(LANDER)
        vec4 subject = texture2D(colorMap, maskUV);
        #if defined(LANDER) || defined(CRATE)
          if (focusShift > .001 && subject.a > .01) {
            vec2 r = subjectTexel * 1.4 * focusShift;
            vec3 sum = subject.rgb * 4.;
            float weight = 4.;
            for (int i = 0; i < 4; i++) {
              vec2 corner = vec2(i < 2 ? -1. : 1., (i == 0 || i == 2) ? -1. : 1.);
              vec4 tap = texture2D(colorMap, maskUV + corner*r);
              sum += tap.rgb * tap.a;
              weight += tap.a;
            }
            subject.rgb = sum / weight;
          }
        #endif
        gl_FragColor = subject;
      #elif defined(EARTH)
        gl_FragColor = texture2D(colorMap,maskUV);
      #else
        vec3 geometry = texture2D(geometryMap, sourceUV).rgb;
        vec3 emission = texture2D(emissiveMap, sourceUV).rgb;
        float alpha, shading;
        #ifdef TERRAIN
          alpha = geometry.g;
          shading = 1. - geometry.b;
        #else
          alpha = texture2D(maskMap, maskUV).r;
          shading = smoothstep(.52,.54,sourceUV.x);
        #endif
        if (alpha < .003) discard;
        vec3 albedo = texture2D(albedoMap, sourceUV).rgb;
        vec3 normal = normalize(texture2D(surfaceMap, sourceUV).rgb * 2. - 1.);
        normal.x = -normal.x; // Camera-space +X is encoded toward red zero.
        vec3 material = texture2D(materialMap, sourceUV).rgb;
        float rough = max(.12, material.r), ao = material.g, metal = material.b;
        vec3 sun = normalize(vec3(.55,.72,.9));
        vec3 view = normalize(cameraPosition - worldPoint);
        vec3 halfway = normalize(sun + view);
        float diffuse = max(dot(normal,sun), 0.);
        float gloss = pow(max(dot(normal,halfway),0.), mix(75.,5.,rough)) * (1.-rough);
        vec3 lit = albedo * (.28*ao + .92*diffuse) * (1.-.6*metal)
                 + mix(vec3(.04), albedo, metal) * gloss + emission;
        gl_FragColor = vec4(mix(beauty, lit, .18 * shading), alpha);
      #endif
      #if !defined(STARS) && !defined(EARTH)
        gl_FragColor.a *= 1.-smoothstep(.38,.84,ridgeLift);
      #endif
    }`;

  function addSurface(kind, geometry, map, order, extraDefines = {}) {
    const material = new THREE.ShaderMaterial({
      uniforms: {...uniforms, colorMap: {value: map}}, defines: {[kind]: 1, ...extraDefines},
      vertexShader, fragmentShader, transparent: true, depthWrite: false,
      depthTest: false, side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    scene.add(mesh);
  }

  // Keep a single draw call per surface type, including the depth-sorted cutouts.
  function meshGeometry(rectangles, step, atlas = textures.silhouettes.image) {
    const positions = [], maskCoords = [], depths = [], floating = [], pivots = [], indices = [];
    const width = w, height = h;
    for (const [x,y,w,h,ax,ay,depth,isFragment] of rectangles) {
      const columns = Math.max(1, Math.ceil(w / step)), rows = Math.max(1, Math.ceil(h / step));
      const first = depths.length;
      for (let row = 0; row <= rows; row++) {
        for (let col = 0; col <= columns; col++) {
          const u = w*col/columns, v = h*row/rows;
          positions.push((x+u)/width, (y+v)/height, 0);
          maskCoords.push((ax+Math.min(w-.5,Math.max(.5,u)))/atlas.width,
                          (ay+Math.min(h-.5,Math.max(.5,v)))/atlas.height);
          depths.push(depth);
          if (step === Infinity) floating.push(isFragment === true ? 1 : 0);
          if (step === Infinity) pivots.push((x+w*.5)/width, (y+h)/height);
          if (col < columns && row < rows) {
            const i = first + row*(columns+1) + col;
            indices.push(i,i+columns+1,i+1, i+1,i+columns+1,i+columns+2);
          }
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('maskCoord', new THREE.Float32BufferAttribute(maskCoords,2));
    geometry.setAttribute('layerDepth', new THREE.Float32BufferAttribute(depths,1));
    if (floating.length) geometry.setAttribute('floating', new THREE.Float32BufferAttribute(floating,1));
    if (pivots.length) geometry.setAttribute('pivot', new THREE.Float32BufferAttribute(pivots,2));
    geometry.setIndex(indices);
    return geometry;
  }

  addSurface('STARS', meshGeometry([[-96,-64,w+192,h+128,0,0,0]], Infinity), textures.stars, 0);
  addSurface('EARTH', meshGeometry(layers.filter(l => l[6] < 0), 24, textures.earth.image), textures.earth, 1);
  addSurface('TERRAIN', meshGeometry([[0,0,w,h,0,0,0]], 8), textures.terrain, 2);
  addSurface('OBJECT', meshGeometry(layers.filter(l => l[6] >= 0), Infinity), textures.rockColor, 3);

  subjects.forEach((row, index) => {
    addSurface(row[7] === 'lander' ? 'LANDER' : 'SUBJECT',
      meshGeometry([row], Infinity, textures.subjects.image), textures.subjects, 4+index,
      row[7] === 'crate' ? {CRATE: 1} : {});
  });

  let x = 0, y = 0, descent = 0, targetX = 0, targetY = 0, targetScroll = 0;
  let frame = 0, previousTime = 0, idleTimer = 0;
  const animateAmbient = () => finePointer.matches && !reduced.matches && !document.hidden;
  function schedule() {
    clearTimeout(idleTimer);
    if (!document.hidden && !document.body.classList.contains('hero-covered') && !frame && !renderer.getContext().isContextLost()) frame = requestAnimationFrame(draw);
  }
  if (window.frameElement?.hasAttribute('data-descent')) {
    function updateRidge() {
      uniforms.ridgeLift.value = Number(window.frameElement.dataset.descent) || 0;
      lamp.style.visibility = uniforms.ridgeLift.value > .005 ? 'hidden' : '';
      schedule();
    }
    window.addEventListener('ridge-descent',updateRidge);
    updateRidge();
  }
  function draw(time) {
    frame = 0;
    if (document.body.classList.contains('hero-covered')) return;
    const ease = 1 - Math.exp(-Math.min(64, time - previousTime) / 90);
    if (animateAmbient() && previousTime) {
      uniforms.fragmentTime.value += Math.min(160,time-previousTime)/1000;
    } else {
      uniforms.fragmentTime.value = 0;
    }
    previousTime = time;
    x += (targetX-x)*ease;
    y += (targetY-y)*ease;
    descent += (targetScroll-descent)*ease;
    const sweep = descent*descent*(3.-2.*descent);
    const height = uniforms.frame.value.y;
    // Drop toward the foot of the ridge, advancing into the near field so
    // the boot prints and foreground boulders pass through the frame.
    uniforms.focusShift.value = sweep;
    scrollCamera.position.set(.18*sweep, -height*.155*sweep, 10. - 3.95*sweep);
    scrollCamera.lookAt(0, -height*.06*sweep, -12);
    scrollCamera.updateMatrixWorld();
    camera.position.copy(scrollCamera.position);
    camera.position.x += .29*x;
    camera.position.y -= .11*y;
    camera.lookAt(0, -height*.06*sweep, -12);
    // Project both landing pads using the terrain shader's depth and horizon
    // stabilization. Fit one translation, rotation and uniform scale in pixels.
    camera.updateMatrixWorld();
    const lensScale = 1.-.19*sweep;
    if (camera.zoom !== lensScale) {
      camera.zoom = uniforms.lensScale.value = lensScale;
      camera.updateProjectionMatrix();
    }
    uniforms.scrollProjection.value.multiplyMatrices(camera.projectionMatrix,scrollCamera.matrixWorldInverse);
    const crop = uniforms.crop.value, frameSize = uniforms.frame.value;
    const width = stage.clientWidth, viewHeight = stage.clientHeight;
    function projectGround(u,v,depth,out) {
      const px = (u/w-(1-crop.x)*.34)/crop.x-.5;
      const py = .5-(v/h-(1-crop.y)*.5)/crop.y;
      const distance = 1/(1/48+(1/7.8-1/48)*Math.pow(depth,1.4));
      support.set(px*frameSize.x*distance/10, py*frameSize.y*distance/10, 10-distance, 1)
        .applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
      if (depth < .55) {
        scrollSupport.set(px*frameSize.x*distance/10, py*frameSize.y*distance/10, 10-distance, 1)
          .applyMatrix4(uniforms.scrollProjection.value);
        support.copy(scrollSupport.lerp(support, THREE.MathUtils.smoothstep(depth,.28,.55)));
      }
      const disparity = THREE.MathUtils.smoothstep(depth,.28,.72);
      const ndcX = THREE.MathUtils.lerp(2*px, support.x/support.w, disparity);
      out.set(ndcX*width/2, -support.y/support.w*viewHeight/2);
    }
    pads.forEach(([u,v,depth], i) => {
      projectGround(u,v,depth,padPositions[i]);
    });
    const dx = pads[1][0]-pads[0][0], dy = pads[1][1]-pads[0][1];
    const sx = padPositions[1].x-padPositions[0].x, sy = padPositions[1].y-padPositions[0].y;
    const lengthSquared = dx*dx+dy*dy;
    const a = (sx*dx+sy*dy)/lengthSquared, b = (sy*dx-sx*dy)/lengthSquared;
    const tx = padPositions[0].x-a*pads[0][0]+b*pads[0][1];
    const ty = padPositions[0].y-b*pads[0][0]-a*pads[0][1];
    landingProjection.set(2*a*w/width, -2*b*h/width, 2*tx/width,
                          -2*b*w/viewHeight, -2*a*h/viewHeight, -2*ty/viewHeight,
                          0, 0, 1);
    if (finePointer.matches && !reduced.matches) {
      lampPosition.set(843/w,267/h,1).applyMatrix3(landingProjection);
      lamp.style.left = (50+50*lampPosition.x)+'%';
      lamp.style.top = (50-50*lampPosition.y)+'%';
      lamp.style.width = (32*Math.hypot(a,b))+'px';
    }
    renderer.render(scene,camera);
    canvas.classList.add('ready');
    if (Math.max(Math.abs(x-targetX),Math.abs(y-targetY),Math.abs(descent-targetScroll)) > .0005) schedule();
    else if (animateAmbient()) idleTimer = setTimeout(schedule,100);
  }
  function scroll() {
    const range = moonScroll ? moonScroll.offsetHeight - stage.clientHeight : document.documentElement.scrollHeight - innerHeight;
    targetScroll = reduced.matches || document.body.classList.contains('descent-ready') || !range ? 0 : Math.max(0, Math.min(1, scrollY/range));
    schedule();
  }
  function resize() {
    const width = stage.clientWidth, height = stage.clientHeight;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2, 2560/Math.max(width,height)));
    renderer.setSize(width,height,false);
    camera.aspect = width/height;
    camera.updateProjectionMatrix();
    const ratio = camera.aspect / (w/h);
    uniforms.crop.value.set(Math.min(1,ratio)*.945, Math.min(1,1/ratio)*.945);
    const viewHeight = 20*Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
    uniforms.frame.value.set(viewHeight*camera.aspect, viewHeight);
    scroll();
  }
  function center() { targetX = targetY = 0; schedule(); }
  function aim(event) {
    if (reduced.matches || !event.isPrimary) return;
    const box = stage.getBoundingClientRect();
    targetX = THREE.MathUtils.clamp(2*(event.clientX-box.left)/box.width-1,-1,1);
    targetY = THREE.MathUtils.clamp(2*(event.clientY-box.top)/box.height-1,-1,1);
    schedule();
  }
  stage.addEventListener('pointerdown',aim);
  stage.addEventListener('pointermove',aim);
  window.addEventListener('hero-coverage',schedule);
  window.addEventListener('scroll',scroll,{passive:true});
  reduced.addEventListener('change',() => { center(); scroll(); });
  document.addEventListener('visibilitychange',schedule);
  finePointer.addEventListener('change',schedule);
  new ResizeObserver(resize).observe(stage);
  resize();
}
