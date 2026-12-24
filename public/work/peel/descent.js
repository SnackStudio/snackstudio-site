(() => {
  const probe = document.createElement("canvas");
  if (
    !window.THREE ||
    (!probe.getContext("webgl2", { alpha: true, antialias: true, preserveDrawingBuffer: true }) &&
      !probe.getContext("webgl", { alpha: true, antialias: true, preserveDrawingBuffer: true }))
  ) {
    document.body.classList.add("still");
    return;
  }
  const { zest, pith } = createPeelTextures(THREE);
  function createPeelTextures(T) {
    let noiseState = 1867;
    function sampleUnit() {
      noiseState = (Math.imul(noiseState, 1664525) + 1013904223) >>> 0;
      return noiseState / 4294967296;
    }
    function grainMap(fiber) {
      const dim = 512,
        c = document.createElement("canvas");
      c.width = c.height = dim;
      const ctx = c.getContext("2d"),
        img = ctx.createImageData(dim, dim);
      for (let j = 0; j < img.data.length; j += 4) {
        const y = fiber ? 142 + sampleUnit() * 62 : 163 + sampleUnit() * 20;
        img.data.set([y, y, y, 255], j);
      }
      ctx.putImageData(img, 0, 0);
      for (let j = 0; j < (fiber ? 8500 : 4600); j++) {
        const x = sampleUnit() * dim,
          y = sampleUnit() * dim,
          r = fiber ? 1.6 + sampleUnit() ** 0.7 * 6.4 : 1.3 + sampleUnit() ** 0.72 * 3.85;
        if (fiber) {
          const dx = (sampleUnit() - 0.5) * 25,
            dy = r * 4;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(x + dx * 0.5 + 5 * (sampleUnit() - 0.5), y + dy * 0.45, x + dx, y + dy);
          ctx.lineWidth = 0.5 + sampleUnit() * 2;
          ctx.strokeStyle = sampleUnit() < 0.48 ? "#fff9" : "#30211052";
          ctx.stroke();
        } else {
          const g = ctx.createRadialGradient(x, y, 0, x, y, r);
          g.addColorStop(0, "#686868");
          g.addColorStop(0.28, "#767676");
          g.addColorStop(0.72, "#a1a1a1");
          g.addColorStop(1, "#adadad00");
          ctx.fillStyle = g;
          ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
        }
      }
      const tex = new T.CanvasTexture(c);
      tex.wrapS = tex.wrapT = T.RepeatWrapping;
      tex.anisotropy = 4;
      return tex;
    }
    const zest = grainMap(false),
      pith = grainMap(true);
    return { zest, pith };
  }
  function initFlight() {
    const pod = document.querySelector(".air img"),
      pref = matchMedia("(prefers-reduced-motion:reduce)");
    const texturesReady = Promise.all([pod.decode(), document.querySelector(".sky img").decode()]);
    const V = THREE.Vector3,
      up = new V(0, 1, 0),
      scene = new THREE.Scene(),
      camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 20000);
    const renderer = new THREE.WebGLRenderer({
      canvas: probe,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    });
    renderer.setClearColor(0, 0);
    const canvas = renderer.domElement;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", pod.alt);
    pod.after(canvas);
    // A depth estimate measured from the curved atmospheric limb. Deep space
    // stays registered while the nearer cloud deck moves with the camera.
    const earth = document.querySelector(".sky img"),
      plate = new THREE.Texture(earth);
    const backdrop = new THREE.Scene(),
      nearClouds = new THREE.Scene(),
      screen = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10);
    screen.position.z = 2;
    const plane = new THREE.PlaneGeometry(2, 2);
    const vertexShader =
      "varying vec2 st; void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}";
    const horizon = new THREE.ShaderMaterial({
      uniforms: {
        photo: { value: plate },
        windPhase: { value: 0 },
        travel: { value: 0 },
        aspect: { value: 2.25 },
      },
      depthWrite: false,
      vertexShader,
      fragmentShader: `
 uniform sampler2D photo;
 uniform float travel,aspect,windPhase;
 varying vec2 st;
 void main(){
  vec2 uv=st;
  // Fit the plate at its native proportions. Anchor the limb above the crown.
  vec2 fit=min(vec2(1.),vec2(aspect/1.25,1.25/aspect));
  vec2 pivot=vec2(.69,.86);
  uv=pivot+(st-pivot)*fit;
  float depth=smoothstep(.02,.64,.86-uv.y);
  float angle=.018*travel;
  vec2 p=(uv-pivot)*vec2(1.25,1.);
  p=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p;
  uv=pivot+p/vec2(1.25,1.)/(1.+travel*(.05+.14*depth));
  uv.y-=.118*travel+.02*depth*travel;
  uv.x+=.006*depth*sin(windPhase)*(1.-smoothstep(.90,1.,uv.x));
  uv.y+=.006*depth*cos(windPhase)*smoothstep(0.,.08,uv.y);
  vec3 col=texture2D(photo,uv).rgb;
  col*=1.-.48*(1.-smoothstep(.27,.55,st.x))*smoothstep(.14,.43,1.-st.y)*smoothstep(1.20,1.30,aspect);
  gl_FragColor=vec4(col,1.);
 }`,
    });
    backdrop.add(new THREE.Mesh(plane, horizon));
    // Adjacent slices of a continuous value-noise field in R and G.
    const bytes = new Uint8Array(256 * 256 * 4);
    let seed = 17819;
    for (let j = 0; j < 65536; j++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      bytes[4 * j] = seed >>> 24;
      bytes[4 * j + 3] = 255;
    }
    for (let j = 0; j < 65536; j++)
      bytes[j * 4 + 1] = bytes[4 * ((j + 37) & 255) + 1024 * (((j >> 8) + 17) & 255)];
    const lut = new THREE.DataTexture(bytes, 256, 256, THREE.RGBAFormat);
    lut.minFilter = lut.magFilter = THREE.LinearFilter;
    lut.wrapS = lut.wrapT = THREE.RepeatWrapping;
    lut.needsUpdate = true;
    const volume = new THREE.Scene();
    const fog = new THREE.ShaderMaterial({
      vertexShader,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        weather: { value: 0 },
        season: { value: 0 },
        bodyPos: { value: new THREE.Vector2() },
        field: { value: lut },
        phase: { value: 0 },
        ratio: { value: 1 },
        zoom: { value: 0 },
        front: { value: 0 },
      },
      fragmentShader: `
 varying vec2 st;
 uniform sampler2D field; uniform vec2 bodyPos;
 uniform float weather,season;
 float variation(float id,float channel){
  return texture2D(field,(vec2(mod(id,256.),floor(id/256.)+channel*5.+floor(season))+.5)/256.).r*.999;
 }
 uniform float phase,ratio,zoom,front;
 float n(vec3 p){
  vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  vec2 v=texture2D(field,(i.xy+i.z*vec2(37.,17.)+f.xy+.5)/256.).rg;
  return mix(v.x,v.y,f.z);
 }
 // Rotate off-axis samples more slowly towards the edge of each eddy.
 vec2 curl(vec2 delta,float strength){
  float theta=strength*exp(-dot(delta,delta));
  float c=cos(theta),s=sin(theta);
  return mat2(c,s,-s,c)*delta-delta;
 }
 vec3 flow(vec3 q,float a){
  vec3 v=vec3(sin(2.*a),cos(2.*a),sin(3.*a+.3));
  vec3 p=q;
  p.xy+=.71*curl((q.xy-vec2(-.62,.08+.16*sin(a)))/.71,.52*sin(2.*a+.47*q.z)+.24);
  p.xy+=.57*curl((q.xy-vec2(.53,-.23))/.57,.65*cos(2.*a-.61*q.z)-.26);
  vec2 shear=vec2(n(1.85*p+.29*v),n(p.zxy*2.08-.33*v+8.))-.5;
  p.xy+=.45*vec2(shear.y,-shear.x);
  p.z+=.28*shear.x+.12*v.y;
  p.xy+=.11*vec2(n(5.4*p+.26*v)-.5,n(4.9*p.zxy-.28*v)-.5);
  return p;
 }
 float cloud(vec3 p){
  float puff=n(p*1.47);
  float edge=n(p*3.32+12.5);
  float b=.5*puff+.245*edge+.155*n(p*7.2)+.073*n(p*15.4)+.027*n(p*32.);
  float h=abs(p.y+.46*(puff-.5)+.09*p.x);
  float core=b+.095-.32*h;
  return .72*smoothstep(.38,.66,core)+.26*smoothstep(.22,.55,core);
 }
 void main(){
  float wide=smoothstep(1.20,1.34,ratio);
  float coverage=mix(1.,smoothstep(.23,.61,st.x+.045*sin(8.*st.y+6.283*phase)),wide);
  if(coverage<.002){gl_FragColor=vec4(0.);return;}
  float a=phase*6.2831853;
  vec2 screenXY=(st-vec2(.5+.18*wide,.5))*vec2(ratio,1.);
  // Scroll only changes framing. The density field travels with the wind.
  float lens=.89*(1.-.575*zoom);
  vec3 ray=vec3(screenXY*lens,1.);
  ray.y-=.21;
  // Pair of trailing vortices behind the heat shield, in projected craft radii.
  float radius=.112/(1.-.575*zoom);
  vec2 d=(st-bodyPos)*vec2(ratio,1.)/radius;

  vec2 wake=vec2(0.);
  for(int k=0;k<2;k++){
    float side=k==0?-1.:1.;
    float age=fract(phase*5.+float(k)*.44);
    float spread=.76+.55*age;
    vec2 rel=d-vec2(side*(.86+.42*age),-.26+age*3.9);
    wake+=spread*curl(rel/spread,-side*2.15*sin(age*3.14159));
  }
  float z0=mix(2.6,.16,front);
  float z1=mix(7.2,2.6,front);
  float stride=(z1-z0)/32.;
  float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec4 sum=vec4(0.);
  for(int j=0;j<32;j++){
   float z=z0+(float(j)+.46+.08*jitter)*stride;
   // Nearby vapor expands more than distant banks when the lens closes.
   vec3 p=ray*z;
   p.xy+=screenXY*(.89-lens)*.68*smoothstep(2.6,7.2,z)*z;
   p.x+=.29*sin(a)+.12*cos(a*2.)+.17*p.z;
   float y=p.y-weather;
   float bank=floor((y+5.75)/7.5+.5);
   float level=mod(y+5.75+3.75,7.5)-3.75;
   if(abs(level)>3.5)continue;
   // Shuffle the order within each group. Keep enough clear air between banks.
   float id=mod(-bank,1024.);
   float batch=floor(id*.25);
   float kind=mod(id*(variation(batch,8.)<.5?1.:3.)+floor(variation(batch,7.)*4.),4.);
   float r=variation(id,1.),r2=variation(id,2.),r3=variation(id,3.);
   float thick=kind<.5?1.:0.;
   float isolated=kind>1.5&&kind<2.5?1.:0.;
   float veil=kind>2.5?1.:0.;
   float height=mix(.59+.33*r,1.12+.18*r,thick);
   height=mix(height,.28+.22*r,veil);
   height=mix(height,.43+.24*r,isolated);
   p.y=(level+.68*(r2-.5)+.34*(r3-.5)*p.x)/height;
   float centerX=(r-.5)*2.3+.32*sin(a+6.28*r3);
   float patchMask=1.-smoothstep(.14,.58+.55*r2,length(vec2(p.x-centerX,(z-2.9)*.37)));
   float cover=mix(1.,patchMask,isolated);
   // Uneven openings in the sheet keep the near field in broken strands.
   float pocket=n(vec3(p.x*1.38+.3*sin(a),p.y*.83,z*1.18+id));
   cover*=mix(.24,1.,smoothstep(.24,.65,pocket));
   if(abs(p.y)>2.5||cover<.002)continue;
   p.z+=r2*43.+.19*cos(a);
   p.x+=.87*(r3-.5)+.13*sin(3.*a+6.28*r);
   float local=exp(-2.15*pow(abs(z-z1*front-z0*(1.-front)),2.));
   p.xy+=wake*(radius*z*lens)*local;
   vec3 q=flow(p,a);
   float density=cloud(q)*(1.-smoothstep(1.32,1.7,abs(p.y+.12*p.x)));
   density*=1.-.56*local*exp(-1.55*d.x*d.x-.46*d.y*d.y);
   if(density<.005)continue;
   vec3 sunward=vec3(-.135,.19,.085);
   float shadow=.68*cloud(q+sunward)+.32*cloud(q+sunward*2.65);
   float light=clamp(.37+.26*p.y+1.47*(density-shadow)-.16*shadow,0.,1.);
   vec3 color=mix(vec3(.024,.067,.139),vec3(.59,.765,.965),light);
   color+=.065*vec3(.45,.78,1.)*(1.-density);
   float strength=mix(.49+.34*r3,.94+.24*r3,thick);
   strength=mix(strength,.19+.18*r3,veil);
   strength=mix(strength,.86+.49*r3,isolated);
   float k=mix(2.58,.96,front)*strength*cover;
   float extinction=1.-exp(-density*stride*k*smoothstep(.14,.7,z));
   sum+=(1.-sum.a)*vec4(color,1.)*extinction;
   if(sum.a>.985)break;
  }
  float shield=exp(-.26*dot(d,d));
  float veilLimit=mix(.82,.64-.37*shield,front)*smoothstep(.04,.32,1.-st.y+zoom*.27);
  gl_FragColor=sum*coverage*veilLimit;
 }`,
    });
    volume.add(new THREE.Mesh(plane, fog));
    const banks = [backdrop, nearClouds].map((layer) => {
      const target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, minFilter: THREE.LinearFilter });
      const mat = new THREE.MeshBasicMaterial({
        map: target.texture,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
      });
      layer.add(new THREE.Mesh(plane, mat));
      return target;
    });
    renderer.autoClear = false;
    function atmosphere(s, ratio) {
      horizon.uniforms.windPhase.value = distancePhase * 2 * Math.PI;
      horizon.uniforms.travel.value = s;
      horizon.uniforms.aspect.value = ratio;
      fog.uniforms.weather.value = weatherTime - (lift / 3400) * 15;
      fog.uniforms.season.value = weatherSeed;
      fog.uniforms.phase.value = distancePhase;
      fog.uniforms.ratio.value = ratio;
      fog.uniforms.zoom.value = s;
      const center = new V(0, -217, -60)
        .applyQuaternion(craft.quaternion)
        .add(craft.position)
        .project(camera);
      fog.uniforms.bodyPos.value.set(0.5 + 0.5 * center.x, 0.5 + 0.5 * center.y);
      const resolution = Math.min(416, canvas.height);
      banks.forEach((target, i) => {
        target.setSize(Math.round(resolution * ratio), resolution);
        fog.uniforms.front.value = i;
        renderer.setRenderTarget(target);
        renderer.clear();
        renderer.render(volume, screen);
      });
      renderer.setRenderTarget(null);
      renderer.clear();
      renderer.render(backdrop, screen);
      renderer.clearDepth();
      renderer.render(scene, camera);
      renderer.render(nearClouds, screen);
    }

    const T = THREE,
      PI = Math.PI,
      tau = 2 * PI;
    const rig = new T.Group(),
      canopy = new T.Group(),
      craft = new T.Group(),
      body3 = new T.Group(),
      hub = new T.Group();
    scene.add(rig, craft);
    rig.add(canopy);
    craft.add(body3, hub);
    const L = 410,
      joint = new V(0, -L, 0);
    const geo = (group, g, m, x = 0, y = 0, z = 0) => {
      const part = new T.Mesh(g, m);
      part.position.set(x, y, z);
      group.add(part);
      return part;
    };
    function finish(color, specular = 0x414852, shininess = 32, more = {}) {
      return new T.MeshPhongMaterial({ color, specular, shininess, ...more });
    }
    function light(color, p, x, y, z) {
      const l = new T.DirectionalLight(color, p);
      l.position.set(x, y, z);
      scene.add(l);
    }
    scene.add(new T.HemisphereLight(0xcfe3ff, 0x427fbc, 0.54));
    light(0xe3edff, 0.82, -5, 5, 2);
    light(0x99d8ff, 1.06, -5, 1, -2);
    light(0xb081ce, 0.39, 5, 2, -3);
    light(0x5595cf, 0.38, 1, -5, 1);
    const skin = finish(0xff7d10, 0x0a0b0c, 86, {
      map: zest,
      bumpMap: zest,
      bumpScale: 1.12,
      emissive: 0x200901,
      side: T.DoubleSide,
    });
    const cream = finish(0xc7b28f, 0x020302, 18, {
      map: pith,
      bumpMap: pith,
      bumpScale: 1.15,
      emissive: 0x31271f,
      side: T.DoubleSide,
    });
    const cutFace = finish(0xffe0a5, 0x020202, 18, {
      map: pith,
      bumpMap: pith,
      bumpScale: 0.8,
      emissive: 0x3e311b,
      side: T.DoubleSide,
    });
    const steel = finish(0x778493, 0x68788e, 48),
      thread = finish(0xb7a784, 0x22242a, 16, { emissive: 0x201b16 });
    const count = 10,
      goreStep = tau / count,
      axis = new V(1, 0, 0),
      tilt = -0.276,
      lines = [];
    const panels = Array.from({ length: count }, () => []);
    const nick = (value, at, width) => Math.max(0, 1 - Math.abs(value - at) / width);
    function gore(i, u, v, d) {
      i %= count;
      const b = v * 1.471,
        x = 2 * u - 1,
        arch = 1 - x * x,
        k = i * 2.41;
      const gap = 0.115 + 0.098 * Math.sin(PI * v) - 0.111 * v ** 3 + 0.018 * Math.sin(k + 3 * v) * (1 - v);
      const side = x > 0 ? 1 : -1;
      const split =
        nick(v, 0.14 + 0.09 * Math.sin(k + side), 0.021) * (6 + 4 * Math.cos(k)) +
        nick(v, 0.46 + 0.13 * Math.cos(2 * k + side), 0.016) * 7;
      const rough =
        1.35 * Math.sin(144 * v + 4 * k) + 0.9 * Math.cos(91 * v + k) + 1.8 * Math.sin(45 * v + k + side);
      const taper = (rough - split) * x ** 9;
      const a =
        goreStep * (i + x * (1 - gap) * 0.5) +
        0.075 +
        0.041 * Math.sin(v * PI) +
        (0.009 * Math.sin(k + 5 * v) + 0.006 * Math.cos(2 * k)) * (1 - v) +
        taper / 493;
      const belly = (15 + 3 * Math.sin(k)) * arch * Math.cos(b);
      const tear =
        nick(u, 0.35 + 0.19 * Math.cos(k), 0.043) * (9 + 7 * Math.cos(i * 4)) +
        nick(u, 0.74 + 0.1 * Math.sin(k), 0.037) * 6;
      const cut = tear + 1.8 * Math.sin(45 * u + k) + 1.2 * Math.sin(77 * u - 3 * k);
      const depth =
        d *
        (18 +
          1 * Math.cos(k + 4 * u + 9 * v) +
          0.48 * Math.sin(19 * u + 14 * v + k) * Math.cos(8 * u - 16 * v));
      const curl = (5 + 2 * Math.cos(k)) * Math.exp(-v * 31) + 4 * x ** 8;
      const r = (493 + belly - curl - depth + 6 * Math.sin(k)) * Math.cos(b);
      const y =
        (482 + belly - depth) * Math.sin(b) +
        (arch * (10 + 3 * Math.sin(k + 1)) - 6 + 4 * Math.sin(k) + 2 * x * Math.cos(k)) * (1 - v) ** 5 +
        cut * 0.55 * (1 - v) ** 22;
      return new V(r * Math.sin(a), y, r * Math.cos(a)).applyAxisAngle(axis, tilt);
    }
    // Pin the vent and stitched edges. Give the free hem a separate, faster curl.
    function strips(nx, ny, shape, material) {
      material.morphTargets = material.morphNormals = true;
      for (let i = 0; i < count; i++) {
        const pos = [],
          uv = [],
          idx = [],
          modes = [[], []];
        for (let y = 0; y <= ny; y++)
          for (let x = 0; x <= nx; x++) {
            const [u, v, d] = shape(x / nx, ny === 72 ? (y / ny) ** 1.25 : y / ny);
            const p = gore(i, u, v, d),
              k = pos.length / 3;
            const angle = (i + u - 0.5) * goreStep + 0.075,
              free = Math.sin(PI * u) * (1 - v);
            const pressure = free * (6 + 10 * Math.sin(v * PI)),
              roll = free * Math.exp(-v * 7);
            const push = new V(Math.sin(angle), v * 0.85, Math.cos(angle)).applyAxisAngle(axis, tilt);
            const flick = new V(5 * Math.sin(angle), 8 + 6 * (u - 0.5), 5 * Math.cos(angle)).applyAxisAngle(
              axis,
              tilt,
            );
            pos.push(p.x, p.y, p.z);
            uv.push(
              (u - 0.5) * Math.cos(v * 1.43) * 0.75 + i * 0.257 + d * 0.054,
              v * 2.06 + d * 0.054 + i * 0.366,
            );
            p.clone()
              .addScaledVector(push, pressure)
              .toArray(modes[0], k * 3);
            p.clone()
              .addScaledVector(flick, roll)
              .toArray(modes[1], k * 3);
            if (x * y) idx.push(k - nx - 2, k - nx - 1, k, k - nx - 2, k, k - 1);
          }
        const g = new T.BufferGeometry();
        g.setIndex(idx);
        g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
        const positions = [],
          normals = [];
        for (const data of modes) {
          const attr = new T.Float32BufferAttribute(data, 3);
          g.setAttribute("position", attr);
          g.computeVertexNormals();
          positions.push(attr);
          normals.push(g.attributes.normal.clone());
        }
        g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
        g.computeVertexNormals();
        g.morphAttributes.position = positions;
        g.morphAttributes.normal = normals;
        panels[i].push(geo(canopy, g, material));
      }
    }
    for (const d of [0, 1]) {
      strips(48, 72, (u, v) => [u, v, d], d ? cream : skin);
      strips(48, 2, (u, h) => [u, d, h], cutFace);
      strips(2, 72, (h, v) => [d, v, h], cutFace);
    }
    function flutter(t, load) {
      const gust = 0.8 + 0.18 * Math.sin(3 * t) + Math.min(0.15, Math.abs(load) * 0.001);
      panels.forEach((parts, i) => {
        const lead = i * goreStep,
          phase = 2.73 * i;
        const wave = gust * (0.69 * Math.sin(7 * t - 2 * lead) + 0.32 * Math.sin(11 * t + phase));
        const curl =
          gust * (0.64 * Math.sin((12 + (i % 4)) * t + phase) + 0.3 * Math.sin(21 * t + lead) + 0.2 * wave);
        for (const part of parts) {
          part.morphTargetInfluences[0] = wave;
          part.morphTargetInfluences[1] = curl;
        }
      });
    }
    const vent = geo(canopy, new T.TorusGeometry(47, 14, 12, 80), finish(0x765025));
    vent.rotation.x = PI / 2 + tilt;
    vent.position.set(0, 466, 0).applyAxisAngle(axis, tilt);
    const ties = [],
      studs = [];
    const tape = finish(0x684127, 0x171922, 30);
    for (let i = 0; i < count; i++) {
      const left = (v) => gore(i, 1, v, 0.49),
        right = (v) => gore(i + 1, 0, v, 0.49);
      for (let n = 0; n < 10; n++) {
        const v = 0.024 + n * 0.089;
        if (n < 9) ties.push([left(v), right(v + 0.089), 1.12], [right(v), left(v + 0.089), 1.12]);
        studs.push(left(v), right(v));
      }
      for (const u of [0, 1]) {
        const a = (i + (u - 0.5) * 0.84) * goreStep + 0.075;
        const track = Array.from({ length: 29 }, (_, k) => gore(i, u, k / 28, 0.46));
        geo(canopy, new T.TubeGeometry(new T.CatmullRomCurve3(track), 54, 2.4, 6, false), tape);
        const eye = gore(i, u, 0.024, 0.46);
        const ring = geo(canopy, new T.TorusGeometry(8, 3.2, 8, 20), steel);
        ring.position.copy(eye);
        ring.rotation.order = "XYZ";
        ring.rotation.x = tilt;
        ring.rotation.y = a;
        const bar = gore(i, u, 0.024, -0.12);
        ring.position.copy(bar);
        const sleeve = geo(canopy, new T.CylinderGeometry(11, 10, 26, 18), tape);
        sleeve.position.copy(eye);
        sleeve.quaternion.setFromUnitVectors(new V(0, 1, 0), bar.clone().sub(eye).normalize());
        const anchor = gore(i, u, 0, 0.65).add(new V(0, -5, 0).applyAxisAngle(axis, tilt));
        ties.push([bar, anchor, 2.2]);
        lines.push({ eye: anchor, a });
      }
    }
    const knots = new T.InstancedMesh(new T.SphereGeometry(3.65, 7, 6), steel, studs.length);
    studs.forEach((p, i) => knots.setMatrixAt(i, new T.Matrix4().setPosition(p)));
    canopy.add(knots);
    const seams = new T.InstancedMesh(new T.CylinderGeometry(1, 1, 1, 6), thread, ties.length);
    ties.forEach(([p, q, r], i) => {
      const dir = q.clone().sub(p);
      seams.setMatrixAt(
        i,
        new T.Matrix4().compose(
          p.clone().lerp(q, 0.5),
          new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), dir.clone().normalize()),
          new V(r, dir.length(), r),
        ),
      );
    });
    canopy.add(seams);
    function drum(group, top, low, height, y, mat) {
      return geo(group, new T.CylinderGeometry(top, low, height, 96), mat, 0, y);
    }
    const linkMat = new T.MeshPhongMaterial({
      color: 0x9eadbe,
      emissive: 0x223041,
      transparent: true,
      opacity: 0.85,
    });
    const cords = lines;
    for (const line of lines) line.cord = geo(rig, new T.CylinderGeometry(1.42, 1.67, 1, 7), linkMat);
    function tension(breathe) {
      canopy.scale.set(breathe, 1 - 0.45 * (breathe - 1), breathe);
      const inverseRig = rig.quaternion.clone().invert();
      for (const { cord, eye, a } of cords) {
        const base = new V(13 * Math.sin(a), 8, 13 * Math.cos(a))
          .applyQuaternion(craft.quaternion)
          .applyQuaternion(inverseRig)
          .add(joint);
        const top = eye.clone().multiply(canopy.scale),
          dir = top.clone().sub(base);
        cord.position.copy(top).lerp(base, 0.5);
        cord.scale.y = dir.length();
        cord.quaternion.setFromUnitVectors(up, dir.normalize());
      }
    }
    drum(hub, 18, 19, 4, 2, steel);
    drum(hub, 15, 16, 6, 6, steel);
    const portrait = new T.Texture(pod);
    portrait.anisotropy = 8;
    const enamel = finish(0x4c5864, 0x080d12, 28, {
      map: portrait,
      emissiveMap: portrait,
      emissive: 0x939697,
    });
    const shield = finish(0x353a47, 0x010406, 20, {
      map: portrait,
      emissiveMap: portrait,
      emissive: 0xaab3b4,
    });
    // Rings follow the riveted bands. Each face has its own UV island at the heat shield lip.
    const hull = [
      [19, 0, 12, 18, 4],
      [24, 9, 23, 22, 5],
      [38, 19, 27, 36, 6],
      [43, 40, 51, 42, 6],
      [60, 46, 55, 59, 9],
      [66, 56, 65, 64, 10],
      [73, 69, 78, 72, 11],
      [86, 82, 89, 83, 13],
      [116, 128, 134, 112, 18],
      [140, 169, 174, 139, 24],
      [165, 217, 217, 163, 32],
      [181, 259, 244, 179, 40],
      [183, 267, 251, 182, 41],
    ];
    function shellSurface(rows, material, coords) {
      const m = new T.LatheGeometry(rows.map(([r, y]) => new T.Vector2(r, -y)).reverse(), 180);
      const uv = m.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        const a = (tau * Math.floor(i / rows.length)) / 180;
        const [x, y] = coords(rows[rows.length - 1 - (i % rows.length)], a);
        uv.setXY(i, (328 + x) / 1122, 1 - (1040 + y) / 1402);
      }
      geo(body3, m, material);
    }
    shellSurface(hull, enamel, ([r, h, y, w, b], a) => [
      200 + w * Math.sin(a) * 0.986,
      y + b * (1 - Math.abs(Math.cos(a))),
    ]);
    shellSurface(
      [
        [183, 267, 182, 251, 344],
        [172, 280, 172, 268, 344],
        [142, 295, 145, 289, 344],
        [91, 308, 91, 310, 343],
        [35, 313, 34, 326, 341],
        [0, 314, 0, 335, 335],
      ],
      shield,
      ([r, h, w, near, far], a) => [201 + w * Math.sin(a), near + (far - near) * (0.5 - 0.5 * Math.cos(a))],
    );
    // Fixed-step constrained two-mass model in a reference frame falling at
    // terminal speed. Relative acceleration is projected onto the tangent
    // plane of the taut riser. The payload has a separate damped hang angle.
    const h = 1 / 120,
      normal = up.clone(),
      omega = new V(),
      hang = up.clone(),
      hangRate = new V(),
      track = new V(),
      speed = new V(),
      gust = new V();
    // One seed per viewing. Reversing the scroll never reseeds or advances weather.
    const weatherSeed = (crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * 60;
    let weatherTime = 0;
    let thrust = 0,
      lift = 0,
      climb = 0,
      distancePhase = 0;
    let time = 0,
      yaw = 0,
      spin = 0,
      twist = 0,
      twistRate = 0;
    function step() {
      time = (time + h) % 12;
      const a = (time * Math.PI) / 6;
      // A gust changes vertical speed first, then suspension load. Relative
      // cloud travel integrates the same speed over the 12-second cycle.
      const draft = 93 * Math.sin(a + 0.42) + 62 * Math.sin(2 * a - 1.25) + 42 * Math.cos(4 * a + 0.57);
      thrust = 2.8 * (draft - climb) - 2.35 * lift;
      climb += h * thrust;
      lift += h * climb;
      distancePhase = (time / 12 - lift / 3400 + 1) % 1;
      const wind = new V(
        0.26 * Math.sin(a + 0.65) +
          0.52 * Math.sin(2 * a - 1.2) +
          0.17 * Math.sin(3 * a + 0.3) +
          0.09 * Math.sin(5 * a),
        0,
        0.23 * Math.sin(a - 1.2) + 0.32 * Math.sin(2 * a + 0.34) + 0.21 * Math.cos(3 * a - 0.72),
      ).add(gust);
      gust.multiplyScalar(Math.exp(-h * 3.8));
      const accel = wind
        .clone()
        .multiplyScalar(1.48)
        .addScaledVector(up, 6.35 + thrust / 520)
        .addScaledVector(omega, -1.85);
      omega.addScaledVector(accel.addScaledVector(normal, -accel.dot(normal)), h);
      normal.addScaledVector(omega, h).normalize();
      omega.addScaledVector(normal, -omega.dot(normal));
      hangRate.addScaledVector(normal.clone().sub(hang), h * 42).multiplyScalar(Math.exp(-h * 6.8));
      hang.addScaledVector(hangRate, h).normalize();
      speed
        .addScaledVector(wind, 95 * h)
        .addScaledVector(track, -h * 1.55)
        .multiplyScalar(Math.exp(-h * 1.55));
      track.addScaledVector(speed, h);
      spin += h * (0.23 * wind.z + 0.13 * wind.x - 2 * yaw - 1.4 * spin);
      yaw += spin * h;
      twistRate += h * (3.4 * (yaw - twist) - 1.9 * twistRate);
      twist += twistRate * h;
    }
    for (let i = 0; i < 1440 * 4; i++) step();
    const replay = document.querySelector("#descent-preview");
    let start = null;
    const endSection = document.querySelector("#return"),
      view = endSection.querySelector(".art");
    let travel = 0,
      active = false;
    function layoutEnd() {
      const fixedTop = 0;
      view.style.top = fixedTop + "px";
      travel = pref.matches || view.offsetHeight > innerHeight + 2 ? 0 : innerHeight * 0.91;
      endSection.style.height = view.offsetHeight + travel + "px";
    }
    layoutEnd();
    new ResizeObserver(layoutEnd).observe(view);
    addEventListener("resize", layoutEnd);
    pref.addEventListener("change", layoutEnd);
    new IntersectionObserver(
      ([e]) => {
        active = e.isIntersecting;
        if (active) schedule();
      },
      { rootMargin: "250px" },
    ).observe(endSection);
    function stopPreview() {
      start = null;
      on = !pref.matches;
      replay.textContent = "Preview zoom";
    }
    function progress(now) {
      if (start === null)
        return Math.max(
          0,
          Math.min(
            1,
            travel ? (parseFloat(view.style.top) - endSection.getBoundingClientRect().top) / travel : 0,
          ),
        );
      const t = (now - start) / 1000;
      if (t >= 12) {
        stopPreview();
        return 0;
      }
      return Math.max(0, Math.min(1, (t - 1.6) / 2.7, (11.7 - t) / 2.5));
    }
    replay.onclick = () => {
      if (start !== null) {
        stopPreview();
        return;
      }
      window.scrollTo({
        top: scrollY + endSection.getBoundingClientRect().top - parseFloat(view.style.top),
        behavior: "instant",
      });
      start = performance.now();
      replay.textContent = "Stop zoom";
      toggle(true);
    };
    for (const type of ["wheel", "touchmove", "keydown"])
      addEventListener(
        type,
        () => {
          if (start !== null) stopPreview();
        },
        { passive: true },
      );
    let last = 0,
      frame = 0,
      carry = 0,
      descent = 0,
      on = !pref.matches,
      loaded = false;
    function schedule() {
      if (!frame) frame = requestAnimationFrame(draw);
    }
    const main = document.querySelector("body>main"),
      brief = main.querySelector(".brief"),
      hold = brief.querySelector(".hold");
    const cutaway = document.createElement("div");
    cutaway.className = "cutaway";
    cutaway.innerHTML =
      '<div class="beam"></div><input type="range" min="0" max="100" value="100" aria-label="Reveal capsule blueprint"><span>↔ &nbsp; Drag to scan</span>';
    main.append(cutaway);
    const grab = document.createElement("button");
    grab.className = "pull-label";
    grab.setAttribute("aria-label", "Extract Launch notes.txt into 25 bytes");
    grab.innerHTML = "<span>Drag file out ↗</span>";
    main.append(grab);
    let extracting = false;
    grab.addEventListener("flight", (e) => {
      extracting = e.detail;
      schedule();
    });

    const slider = cutaway.querySelector("input"),
      beam = cutaway.querySelector(".beam");
    let shell;
    const lens = camera.clone(),
      shellCanvas = document.createElement("canvas");
    shellCanvas.className = "flight-shell";
    shellCanvas.hidden = cutaway.hidden = true;
    main.append(shellCanvas);
    let manual = null;
    const sat = (x) => Math.min(1, Math.max(0, x)),
      ease = (x) => sat(x) ** 2 * (3 - 2 * sat(x));
    slider.oninput = () => {
      manual = +slider.value / 100;
      schedule();
    };
    slider.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        manual = null;
        schedule();
      }
    });
    new IntersectionObserver(([e]) => {
      inspecting = e.isIntersecting;
      schedule();
    }).observe(brief);
    let inspecting = false;
    function transfer(w, H) {
      const b = hold.getBoundingClientRect(),
        m = main.getBoundingClientRect(),
        r = canvas.getBoundingClientRect();
      const compact = innerWidth <= 760;
      const top = brief.getBoundingClientRect().top;
      const cy = compact ? b.top + b.height * 0.5 : top + brief.offsetHeight * 0.5,
        cx = b.left + b.width * 0.694;
      const t = compact
        ? sat((innerHeight - cy) / (innerHeight * 0.5))
        : sat((innerHeight - top) / (innerHeight * 0.5 + cy - top));
      const outgoing = sat((innerHeight * 0.51 - cy) / b.height);
      if (t < 0.56 || outgoing > 0.04) manual = null;
      const idle = pref.matches || outgoing > 0.04;
      const scan = idle ? 1 : (manual ?? ease((t - 0.56) / 0.42));
      const dock = compact ? 1 : ease(t / 0.54);
      const drift =
        compact || idle || !t
          ? 0
          : Math.min(0, innerHeight * 0.5 - cy) * ease(t / 0.44) * (1 - ease((t - 0.83) / 0.17));
      main.style.setProperty("--drift", drift + "px");
      main.style.setProperty(
        "--cloud-depth",
        pref.matches ? 0 : ease((innerHeight - top) / (innerHeight + brief.offsetHeight)),
      );
      const width = b.width * 0.48,
        height = b.height;
      const left = cx - width * 0.5 - m.left;
      const line = left + width * scan;
      const edge = scan === 1 ? "100%" : scan === 0 ? "0px" : line + "px";
      main.style.setProperty("--controls", compact ? 1 : 1 - ease(t / 0.23));
      main.style.setProperty("--edge", edge);
      main.style.setProperty("--cut", scan === 1 ? "100%" : scan === 0 ? "0px" : 46.4 + 46 * scan + "%");
      main.style.setProperty("--peek", ease((scan - 0.36) / 0.27));
      cutaway.hidden = idle || t < 0.56;
      cutaway.style.cssText =
        "left:" +
        left +
        "px;top:" +
        (cy - height / 2 + drift - m.top) +
        "px;width:" +
        width +
        "px;height:" +
        height +
        "px;opacity:" +
        ease((t - 0.56) / 0.18) * (1 - ease(outgoing / 0.04));
      slider.value = Math.round(scan * 100);
      cutaway.lastElementChild.textContent =
        scan > 0 && scan < 1 ? "X-RAY  ·  " + slider.value + "%" : "↔  Drag to scan";
      slider.tabIndex = t > 0.85 ? 0 : -1;
      slider.style.pointerEvents = t > 0.56 ? "auto" : "none";
      beam.style.left = scan * 100 + "%";
      beam.style.opacity = Math.min(1, scan * 15, (1 - scan) * 15);
      if (!extracting) {
        grab.hidden = scan < 0.68 || t < 0.76 || outgoing > 0.045;
        grab.style.cssText =
          "left:" +
          (cx - m.left) +
          "px;top:" +
          (cy - height * 0.034 + drift - m.top) +
          "px;width:" +
          b.width * 0.066 +
          "px;height:" +
          b.width * 0.086 +
          "px";
      }
      const flying = !compact && !idle && t > 0;
      shellCanvas.hidden = idle || scan >= 1 || t <= 0;
      craft.visible = !flying;
      rig.visible = true;
      hub.visible = !flying || t < 0.035;
      linkMat.opacity = 0.85 * (1 - (flying ? ease(t / 0.14) : 0));
      if (shellCanvas.hidden) return;
      if (!shell) shell = new THREE.WebGLRenderer({ canvas: shellCanvas, alpha: true, antialias: true });
      const oldPos = craft.position.clone(),
        oldRot = craft.quaternion.clone();
      const origin = new V(0, -158, 0).applyQuaternion(oldRot).add(oldPos).project(camera);
      const x = THREE.MathUtils.lerp(r.left + (w * (1 + origin.x)) / 2, cx, dock);
      const y = THREE.MathUtils.lerp((H * (1 - origin.y)) / 2, cy + drift, dock);
      const unit = H / (camera.top - camera.bottom);
      const sx = THREE.MathUtils.lerp(unit, (b.width * 0.454) / 366, dock);
      const sy = THREE.MathUtils.lerp(unit, (b.height * 0.86) / 318, dock);
      const size = Math.ceil(b.width * 0.62),
        px = Math.min(2, devicePixelRatio);
      if (shellCanvas.width !== Math.floor(size * px))
        shell.setSize(Math.floor(size * px), Math.floor(size * px), false);
      shellCanvas.style.cssText =
        "width:" +
        size +
        "px;height:" +
        size +
        "px;left:" +
        (x - m.left - size / 2) +
        "px;top:" +
        (y - m.top - size / 2) +
        "px;clip-path:inset(0 0 0 " +
        (scan ? Math.max(0, line - x + m.left + size / 2) : 0) +
        "px);opacity:" +
        (compact ? ease(t / 0.32) : 1);
      lens.left = -size / 2 / sx;
      lens.right = -lens.left;
      lens.top = size / 2 / sy;
      lens.bottom = -lens.top;
      lens.position.set(0, 0, 5000);
      lens.updateProjectionMatrix();
      craft.quaternion.slerp(new THREE.Quaternion().setFromAxisAngle(new V(1, 0, 0), -0.08), dock);
      craft.position.set(0, 158, 0).applyQuaternion(craft.quaternion);
      rig.visible = false;
      craft.visible = true;
      shell.render(scene, lens);
      craft.position.copy(oldPos);
      craft.quaternion.copy(oldRot);
      craft.visible = !flying;
      rig.visible = true;
    }

    function draw(now) {
      frame = 0;
      if (!loaded || (!active && !inspecting)) return;
      const ms = Math.min(64, Math.max(0, now - last));
      last = now;
      if (on) {
        carry += ms / 1000;
        while (carry >= h - 1e-9) {
          step();
          const band = weatherTime / 7.5;
          const rate =
            1.02 +
            0.29 * Math.sin((2 * Math.PI * band * 231) / 1024 + weatherSeed) +
            0.18 * Math.cos((2 * Math.PI * band * 417) / 1024);
          weatherTime = (weatherTime + h * rate) % 7680;
          carry -= h;
        }
      }
      const a = (time * Math.PI) / 6;
      const target = pref.matches && start === null ? 0 : progress(now);
      descent += (target - descent) * (1 - Math.exp(-ms / 90));
      const sweep = descent * descent * (3 - 2 * descent);
      const w = canvas.clientWidth,
        H = canvas.clientHeight;
      const dpi = Math.min(devicePixelRatio, 2);
      if (canvas.width !== Math.round(w * dpi) || canvas.height !== Math.round(H * dpi))
        renderer.setSize(Math.round(w * dpi), Math.round(H * dpi), false);
      const landscape = innerWidth > 760;
      const half =
          768 *
          (1.12 - 0.694 * sweep) *
          (landscape ? Math.max(1.13, (1.63 * H) / w) : Math.max(0.95, (1.07 * H) / w)),
        wide = (half * w) / H;
      camera.left = -wide;
      camera.right = wide;
      camera.top = half;
      camera.bottom = -half;
      camera.position.set(0, 170 - 396 * sweep + (landscape ? half * 0.048 : 0), 5000);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      // Turn the complete suspension frame around the common attachment.
      // More fore/aft travel is visible as the camera closes on the shield.
      const pitch = sweep * (0.081 + 0.84 * normal.z + 0.092 * omega.z);
      const swivel = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(pitch, sweep * (0.045 + spin * 0.48), 0, "YXZ"),
      );
      const lineAxis = normal.clone().applyQuaternion(swivel);
      const center = new V(
        (landscape ? 0.407 : 0) * wide + track.x * 0.67,
        30 - 77 * (1 - sweep) + lift * (1 - 0.56 * sweep),
        track.z,
      );
      rig.position.copy(center).addScaledVector(lineAxis, L * 0.81);
      rig.quaternion.setFromUnitVectors(up, normal);
      rig.rotateY(yaw);
      rig.quaternion.premultiply(swivel);
      craft.position.copy(center).addScaledVector(lineAxis, -L * 0.19);
      craft.quaternion.setFromUnitVectors(up, hang);
      craft.rotateY(twist);
      craft.quaternion.premultiply(swivel);
      craft.rotateX(-0.27);
      flutter(a, thrust);
      tension(1 + 0.007 * Math.sin(a * 4) + 0.000045 * thrust);
      transfer(w, H);
      if (active) {
        atmosphere(sweep, w / H);
        if (!canvas.classList.contains("ready")) {
          canvas.classList.add("ready");
          replay.parentElement.hidden = false;
        }
      }
      if ((on && active) || Math.abs(target - descent) > 0.0001) schedule();
    }
    function toggle(value) {
      on = value;
      schedule();
    }

    pref.onchange = () => {
      stopPreview();
      toggle(!pref.matches);
    };
    addEventListener(
      "pointermove",
      (e) => {
        if (!on || e.pointerType !== "mouse") return;
        gust.x += Math.max(-45, Math.min(45, e.movementX)) * 0.006;
        gust.z += Math.max(-45, Math.min(45, e.movementY)) * 0.006;
        gust.clampLength(0, 1.45);
      },
      { passive: true },
    );
    addEventListener("scroll", schedule, { passive: true });
    addEventListener("resize", schedule);
    texturesReady.then(() => {
      plate.needsUpdate = true;
      portrait.needsUpdate = true;
      loaded = true;
      toggle(on);
    });
  }
  initFlight();
  function initOcean() {
    const area = document.querySelector(".end"),
      box = area.querySelector(".sea");
    const reduce = matchMedia("(prefers-reduced-motion:reduce)");
    let playing = !reduce.matches,
      visible = false,
      raf = 0,
      t = 0,
      prev = 0;
    const prepare = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        prepare.disconnect();
        const src = new Image();
        src.src = "artwork/recovery.webp";
        const clean = new Image();
        clean.src = "artwork/sunset.webp";
        Promise.all([src.decode(), clean.decode()]).then(() => {
          const T = THREE,
            scene = new T.Scene(),
            cam = new T.OrthographicCamera(0, 2020, 778, 0, 0.1, 6000);
          cam.position.z = 3000;
          const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
          renderer.setSize(2020, 778, false);
          const tex = new T.Texture(src);
          tex.needsUpdate = true;
          const sea = new T.PlaneGeometry(2020, 778, 404, 195);
          sea.translate(1010, 389, 0);
          const ocean = new T.Texture(clean);
          ocean.needsUpdate = true;
          const uniforms = { ocean: { value: ocean }, photo: { value: tex }, seconds: { value: 0 } };
          const mat = new T.ShaderMaterial({
            uniforms,
            vertexShader: `
 uniform float seconds;
 varying vec2 st;
 varying float shimmer;
 float wave(float x,float z,float t){
 return 10.0*sin(x*.006+z*.004-t*1.62)+4.2*sin(.010*x-.013*z+t*2.13)+1.8*sin(.023*x+.017*z-t*3.21);
 }
 void main(){
 st=uv;
 vec3 p=position;
 float x=p.x,y=778.-p.y,t=seconds;
 float depth=clamp((y-420.)/358.,0.,1.);
 float z=600.-72000./max(25.,y-420.);
 float water=smoothstep(420.,480.,y);
 float air=smoothstep(90.,195.,y);
 float shell=smoothstep(1190.,1350.,x)*(1.-smoothstep(1825.,1930.,x))*air*(1.-smoothstep(540.,624.,y));
 float r=x-1550.;
 float lift=wave(1550.,0.,t-.33);
 float roll=.72*(wave(1720.,0.,t-.52)-wave(1380.,0.,t-.52))/340.;
 float hullZ=sqrt(max(0.,1.-r*r/71000.))*180.;
 vec3 hull=vec3(r,480.-y,hullZ);
 float pitch=.024*sin(1.62*t+.6);
 hull.yz=mat2(cos(pitch),sin(pitch),-sin(pitch),cos(pitch))*hull.yz;
 hull.xy=mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*hull.xy;
 vec3 buoy=vec3(1550.+hull.x+3.*sin(t*1.62),298.+lift+hull.y,hull.z);
 float chop=sin(z*.06+2.6*t+x*.024)*sin(z*.018-t*1.4);
 float swell=wave(x,z,t);
 p.y+=water*(.42+depth)*(swell+chop*3.);
 p.x+=water*depth*4.*cos(.006*x-t*1.62);
 p.z=z*.2;
 p=mix(p,buoy,shell);
 p.z=-900.;
 shimmer=water*(1.-shell)*(.08*chop+.004*swell);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`,
            fragmentShader: `
 uniform sampler2D ocean;uniform float seconds; uniform sampler2D photo; varying vec2 st; varying float shimmer;
 void main(){vec3 col=texture2D(photo,st).rgb;
 vec2 xy=st*vec2(2020.,778.);
 // Hull silhouette in plate coordinates, with a soft wake below the waterline.
 vec2 q=vec2(xy.x-1220.,618.-xy.y);
 float left=250.-.60*(q.y-44.)-16.*smoothstep(95.,152.,q.y)+27.*smoothstep(201.,333.,q.y);
 float right=392.+.60*(q.y-44.);
 float edge=min(min(q.x-left,right-q.x),q.y-33.-.0028*(q.x-322.)*(q.x-322.));
 float door=1.-length((q-vec2(481.,172.))/vec2(52.,89.));
 float file=min(min(q.x-488.,579.-q.x),min(q.y-146.,234.-q.y));
 float cover=max(smoothstep(-4.,5.,edge),max(smoothstep(-.07,.04,door),smoothstep(-11.,6.,file)));
 float wake=smoothstep(290.,384.,q.y)*(1.-smoothstep(245.,350.,abs(q.x-325.)))*smoothstep(28.,90.,q.x);
 vec2 waterUV=vec2(st.x*.93,st.y*.922);
 vec3 sunset=texture2D(ocean,waterUV).rgb;
 col=mix(sunset,col,max(cover,wake));
 float w=sin(xy.y*1.7+sin(.08*xy.x+seconds)*4.+seconds*2.)*.5+.5;
 float trail=(1.-smoothstep(251.,295.,xy.y))*exp(-pow(abs((xy.x-876.+shimmer*360.)/235.),4.));
 col*=1.-.59*trail*smoothstep(183.,232.,xy.y);
 col+=vec3(.55,.192,.036)*trail*smoothstep(78.,225.,xy.y)*pow(w,4.)*(.26+1.4*abs(shimmer));
 gl_FragColor=vec4(col*(1.+shimmer),1.);}
 `,
          });
          scene.add(new T.Mesh(sea, mat));
          const V = T.Vector3,
            pi = Math.PI,
            N = 10,
            step = (2 * pi) / N;
          const wet = new T.MeshPhongMaterial({
            map: zest,
            bumpMap: zest,
            bumpScale: 0.45,
            color: 0xca5407,
            emissive: 0x210700,
            specular: 0x171b23,
            shininess: 92,
            side: T.DoubleSide,
          });
          const white = new T.MeshPhongMaterial({
            map: pith,
            bumpMap: pith,
            bumpScale: 0.85,
            color: 0xdec9ac,
            emissive: 0x191511,
            side: T.DoubleSide,
          });
          scene.add(new T.HemisphereLight(0xadc5f5, 0x385373, 0.65));
          for (const [color, p, x, y, z] of [
            [0x91c2ff, 1.2, -4, 5, -3],
            [0xff9355, 0.65, 4, 2, 1],
            [0xadbfff, 0.38, -1, 2, 4],
          ]) {
            const l = new T.DirectionalLight(color, p);
            l.position.set(x, y, z);
            scene.add(l);
          }
          const waveAt = (x, z, t) =>
            10 * Math.sin(x * 0.006 + z * 0.004 - t * 1.62) +
            4.2 * Math.sin(0.01 * x - 0.013 * z + t * 2.13) +
            1.8 * Math.sin(0.023 * x + 0.017 * z - t * 3.21);
          const height = [90, 68, 44, 75, 52, 66, 49, 74, 89, 58],
            radius = [218, 272, 261, 266, 251, 192, 267, 237, 250, 248];
          function point(i, u, v, d, t) {
            i %= N;
            const phase = i * step,
              mid = Math.sin(pi * u),
              h = v * v * (3 - 2 * v),
              q = Math.sin(v * pi);
            const a =
              phase +
              0.12 +
              (u - 0.5) * step * (0.91 - 0.12 * q) +
              0.1 * q * Math.cos(i * 4) +
              0.044 * h * Math.sin(t * 1.62 + phase);
            const reach =
              22 +
              radius[i] * v +
              q * 21 +
              mid * q * 12 +
              h * (6 * Math.cos(t * 1.62 + i) + 5 * Math.sin(t * 2.13 - i));
            const x = 876 + reach * Math.sin(a) + 3 * Math.cos(t * 1.62);
            const z = -12 + reach * Math.cos(a) * 0.69;
            const crest = waveAt(x, z, t - 0.26 - 0.12 * v * Math.cos(phase));
            const rock = 8 * Math.sin(1.62 * t + phase * 2 + v * 1.3) + 4 * Math.cos(2.13 * t - i);
            const arch = (height[i] - 61) * q + q * mid * 15 + Math.sin(2 * pi * v + i * 0.81) * q * 13;
            const level =
              52 * (1 - h) + arch + rock * (0.5 * q + h) + h * (mid * 12 - 5) + crest * 0.84 - d * 10;
            return new V(x, 253 + level - z * 0.255, z);
          }
          const surfaces = [];
          function layer(m, n, fn, material) {
            const g = new T.BufferGeometry(),
              uv = [],
              ids = [],
              samples = [];
            for (let i = 0; i < N; i++)
              for (let j = 0; j <= n; j++)
                for (let k = 0; k <= m; k++) {
                  const [u, v, d] = fn(k / m, j / n),
                    id = samples.length;
                  samples.push([i, u, v, d]);
                  uv.push(i * 0.29 + u * (0.19 + 0.53 * v), v * 1.55 + d * 0.06);
                  if (k * j) ids.push(id - m - 2, id - m - 1, id, id - m - 2, id, id - 1);
                }
            g.setAttribute("position", new T.BufferAttribute(new Float32Array(samples.length * 3), 3));
            g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
            g.setIndex(ids);
            const mesh = new T.Mesh(g, material);
            mesh.frustumCulled = false;
            scene.add(mesh);
            surfaces.push({ g, samples });
          }
          for (let d = 0; d <= 1; d++) {
            layer(14, 30, (u, v) => [u, v, d], d ? white : wet);
            layer(14, 1, (u, h) => [u, d, h], white);
            layer(1, 30, (h, v) => [d, v, h], white);
          }
          for (const mat of [wet, white]) {
            mat.onBeforeCompile = (s) => {
              s.uniforms.seconds = uniforms.seconds;
              s.vertexShader =
                "varying vec3 pos;\n" +
                s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n pos=position;");
              s.fragmentShader =
                "varying vec3 pos; uniform float seconds;\n" +
                s.fragmentShader.replace(
                  "#include <dithering_fragment>",
                  `
   float x=pos.x,z=pos.z,t=seconds;
   float h=pos.y+.255*z-253.-10.*sin(x*.006+z*.004-t*1.62)-4.2*sin(.010*x-.013*z+t*2.13)-1.8*sin(.023*x+.017*z-t*3.21);
   h+=1.3*sin(x*.18+z*.1+t*3.)+0.9*sin(x*.46-t*2.);
   if(h<0.)discard;
   gl_FragColor.rgb=mix(vec3(.045,.112,.17),gl_FragColor.rgb,.3+.7*smoothstep(.0,26.,h));
   gl_FragColor.rgb+=vec3(.36,.48,.62)*(1.-smoothstep(0.,3.,h));
  `,
                );
            };
          }
          const cord = new T.MeshPhongMaterial({ color: 0xa59582, emissive: 0x1a222d, side: T.DoubleSide });
          const links = new T.InstancedMesh(new T.CylinderGeometry(1, 1, 1, 6), cord, 600);
          links.frustumCulled = false;
          scene.add(links);
          const pins = new T.InstancedMesh(
            new T.TorusGeometry(4, 1.65, 6, 12),
            new T.MeshPhongMaterial({ color: 0x7a8390 }),
            20,
          );
          pins.frustumCulled = false;
          scene.add(pins);
          const up = new V(0, 1, 0),
            matrix = new T.Matrix4(),
            rot = new T.Quaternion();
          const vent = new T.Mesh(new T.TorusGeometry(21, 4, 8, 40), cord);
          vent.rotation.x = 1.25;
          scene.add(vent);
          function updatePeel(t) {
            const cx = 876 + 3 * Math.cos(t * 1.62);
            vent.position.set(cx, 308 + waveAt(cx, -12, t - 0.26) * 0.84, -12);
            for (const { g, samples } of surfaces) {
              const att = g.attributes.position;
              samples.forEach(([i, u, v, d], k) => point(i, u, v, d, t).toArray(att.array, k * 3));
              att.needsUpdate = true;
              g.computeVertexNormals();
            }
            let index = 0;
            function line(a, b, r) {
              const dir = b.clone().sub(a),
                len = dir.length();
              links.setMatrixAt(
                index++,
                matrix.compose(
                  a.clone().lerp(b, 0.5),
                  rot.setFromUnitVectors(up, dir.normalize()),
                  new V(r, len, r),
                ),
              );
            }
            const roll = (0.72 * (waveAt(1720, 0, t - 0.52) - waveAt(1380, 0, t - 0.52))) / 340;
            const anchor = new V(
              1450 - 182 * roll + 3 * Math.sin(t * 1.62),
              480 - 3.6 * Math.sin(1.62 * t + 0.6) + waveAt(1550, 0, t - 0.33) - 100 * roll,
              10,
            );
            for (let i = 0; i < N; i++) {
              for (let j = 0; j < 7; j++) {
                const v = 0.17 + j * 0.11;
                for (const k of [0, 1])
                  line(
                    point(i, 1, v + k * 0.11, 0.34, t),
                    point(i + 1, 0, v + (1 - k) * 0.11, 0.34, t),
                    0.53,
                  );
              }
              for (let k = 0; k < 2; k++) {
                const end = point(i, k, 0.91, 0, t);
                pins.setMatrixAt(i * 2 + k, matrix.makeTranslation(end.x, end.y, end.z + 2));
                let prev = end;
                for (let j = 1; j <= 20; j++) {
                  const f = j / 20,
                    next = end.clone().lerp(anchor, f);
                  next.y -=
                    Math.sin(pi * f) * (48 + 22 * Math.sin(i * 1.7) + 12 * Math.sin(t * 1.62 + i) + k * 13);
                  next.y = Math.max(next.y, 251 - next.z * 0.255 + waveAt(next.x, next.z, t));
                  line(prev, next, 0.53);
                  prev = next;
                }
              }
            }
            links.count = index;
            links.instanceMatrix.needsUpdate = pins.instanceMatrix.needsUpdate = true;
          }

          box.append(renderer.domElement);

          updatePeel(0);
          renderer.render(scene, cam);
          renderer.domElement.classList.add("ready");
          function render(now) {
            raf = 0;
            if (!visible || !playing) {
              prev = 0;
              return;
            }
            t += prev ? Math.min(0.06, (now - prev) / 1000) : 0;
            prev = now;
            updatePeel(t);
            uniforms.seconds.value = t;
            renderer.render(scene, cam);
            raf = requestAnimationFrame(render);
          }
          function sync() {
            if (visible && playing && !raf) raf = requestAnimationFrame(render);
          }

          reduce.onchange = () => {
            playing = !reduce.matches;
            sync();
          };
          new IntersectionObserver(
            ([e]) => {
              visible = e.isIntersecting;
              sync();
            },
            { rootMargin: "100px" },
          ).observe(area);
        });
      },
      { rootMargin: "420px 0px" },
    );
    prepare.observe(area);
  }
  initOcean();
})();

(() => {
  const grab = document.querySelector(".pull-label");
  if (!grab) return;
  const chips = Array.from(new TextEncoder().encode("Just the file you wanted."), (n) => ({
    textContent: n.toString(16).padStart(2, "0").toUpperCase(),
  }));
  const layer = document.createElement("div");
  layer.className = "payload-flight";
  layer.hidden = true;
  layer.setAttribute("aria-hidden", "true");
  layer.innerHTML = '<div class="parcel"><div class="sheet"></div></div><output></output>';
  document.body.append(layer);
  const file = layer.firstChild,
    count = layer.lastChild;
  const pieces = chips.map((c) => {
    const node = document.createElement("i");
    layer.append(node);
    return node;
  });
  const clamp = (t) => Math.min(1, Math.max(0, t)),
    ease = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t)),
    mix = (a, b, t) => a + (b - a) * t;
  let drag = null,
    raf = 0;
  function place(n, x, y, k, angle = 0) {
    n.style.transform = "translate3d(" + x + "px," + y + "px,0) rotate(" + angle + "deg) scale(" + k + ")";
  }
  function draw(p, arrival = 0) {
    const { x, y, size } = drag;
    const radius = Math.min(innerWidth * 0.375, innerHeight * 0.32, 225);
    const keep = (v, max) => Math.min(max - radius - 22, Math.max(radius + 22, v));
    const cx = mix(x, keep(x, innerWidth), ease(p)),
      cy = mix(y, keep(y, innerHeight), ease(p));
    const burst = ease((p - 0.18) / 0.62);
    layer.style.backgroundColor = "rgba(0,9,23," + 0.64 * burst * (1 - ease(arrival)) + ")";
    if (arrival) {
      const box = grab.getBoundingClientRect();
      place(
        file,
        box.left + box.width / 2,
        box.top + box.height / 2,
        ((box.width * 0.85) / size) * ease((arrival - 0.54) / 0.46),
      );
    } else place(file, x, y, (1 + 0.65 * ease(p * 3)) * (1 - burst), -18 * ease(p));
    count.style.opacity = ease((p - 0.55) / 0.4) * (1 - ease(arrival * 2));
    place(count, cx, cy, 1);
    let total = 0;
    pieces.forEach((node, i) => {
      const col = (i % 5) - 2,
        row = Math.floor(i / 5) - 2;
      const lag = ((i * 7) % 25) / 25;
      const f = ease((p - 0.17 - lag * 0.33) / 0.5);
      if (f > 0.5) total++;
      const theta = (i * 2 * Math.PI) / 25 - Math.PI / 2;
      const r = radius * (f + 0.18 * Math.sin(f * Math.PI));
      const a = theta + (1 - f) * (1.1 + lag * 1.5);
      let px = mix(x + col * size * 0.25, cx, f) + r * Math.cos(a);
      let py = mix(y + row * size * 0.32, cy, f) + r * Math.sin(a);
      const land = ease((arrival - lag * 0.16) / 0.84);
      if (arrival) {
        const dest = grab.getBoundingClientRect();
        px =
          mix(px, dest.left + dest.width / 2, land) +
          Math.sin(land * Math.PI) * Math.sin(theta) * radius * 0.48;
        py = mix(py, dest.top + dest.height / 2, land) - Math.sin(land * Math.PI) * radius * 0.42;
      }
      node.style.opacity = clamp(f * 6) * (1 - ease((arrival - 0.62) / 0.32));
      place(node, px, py, 0.28 + 0.72 * f - 0.22 * land, (1 - f) * (lag - 0.5) * 270);
    });
    count.textContent = String(total).padStart(2, "0") + " / 25 BYTES";
  }
  function state(on) {
    grab.dispatchEvent(new CustomEvent("flight", { detail: on }));
    document.body.classList.toggle("extracting", on);
    layer.hidden = !on;
  }
  function begin(id, x, y) {
    const b = grab.getBoundingClientRect();
    const cx = b.left + b.width / 2,
      cy = b.top + b.height / 2;
    drag = { id, x: cx, y: cy, x0: x, y0: y, cx, cy, p: 0, size: b.width * 0.85 };
    pieces.forEach((n, i) => (n.textContent = chips[i].textContent));
    file.style.width = drag.size + "px";
    state(true);
    draw(0);
  }
  function cancel() {
    if (!drag) return;
    cancelAnimationFrame(raf);
    drag = null;
    state(false);
  }
  function deliver() {
    const d = drag,
      start = performance.now();

    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    d.id = null;
    const initial = d.p,
      ox = d.x,
      oy = d.y;
    function tick(now) {
      const t = reduced ? 2200 : now - start;
      const progress = ease(t / ((1 - initial) * 720 + 100));
      d.x = mix(ox, innerWidth * 0.5, progress * (1 - initial));
      d.y = mix(oy, innerHeight * 0.48, progress * (1 - initial));
      const arrive = clamp((t - 420 - (1 - initial) * 680) / 1060);

      draw(mix(initial, 1, progress), arrive);
      if (arrive < 1) raf = requestAnimationFrame(tick);
      else {
        cancel();
      }
    }
    raf = requestAnimationFrame(tick);
  }
  grab.onpointerdown = (e) => {
    if (drag || !e.isPrimary || e.button !== 0) return;
    grab.setPointerCapture(e.pointerId);
    begin(e.pointerId, e.clientX, e.clientY);
  };
  grab.onpointermove = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x0,
      dy = e.clientY - drag.y0;
    drag.x = drag.cx + dx;
    drag.y = drag.cy + dy;
    drag.p = clamp(Math.hypot(dx, dy) / Math.min(innerWidth * 0.34, innerHeight * 0.32, 265));
    draw(drag.p);
  };
  grab.onpointerup = (e) => {
    if (drag && drag.id === e.pointerId) deliver();
  };
  grab.onlostpointercapture = (e) => {
    if (drag && drag.id === e.pointerId) cancel();
  };
  grab.onclick = (e) => {
    if (e.detail === 0 && !drag) {
      begin(null, 0, 0);
      deliver();
    }
  };
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" || e.key === "Tab") cancel();
  });
  for (const event of ["resize", "wheel", "pointercancel", "blur"])
    addEventListener(event, cancel, { passive: true });
})();
