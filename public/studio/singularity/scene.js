// Normal components occupy separate grayscale panels at native resolution.
// Recover the outward Z component once, before Three uploads the texture.
function unpackNormal(image,gain){
 const w=image.width,h=image.height/2
 const canvas=document.createElement('canvas')
 canvas.width=w;canvas.height=2*h
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 ctx.drawImage(image,0,0)
 const data=ctx.getImageData(0,0,w,2*h).data
 const pixels=ctx.createImageData(w,h),out=pixels.data
 for(let k=0;k<out.length;k+=4){
   const x=out[k]=128+(data[k]-128)/gain
   const y=out[k+1]=128+(data[k+out.length]-128)/gain
   out[k+2]=127.5+Math.sqrt(Math.max(0,127.5**2-(x-127.5)**2-(y-127.5)**2))
   out[k+3]=255
 }
 canvas.height=h
 ctx.putImageData(pixels,0,0)
 return canvas
}
;
function singularity(host,canvas,bytes,doc){
const T=THREE, renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true})
renderer.setClearColor(0,0)
renderer.outputEncoding=T.sRGBEncoding
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
const scene=new T.Scene(),camera=new T.PerspectiveCamera(28,1,.05,50)
const rig=new T.Group()
scene.add(rig)
const tau=2*Math.PI,{sin,cos}=Math, smooth=T.MathUtils.smoothstep
const duration=42000
let dirty=true,loaded=0,elapsed=0,play=!matchMedia('(prefers-reduced-motion: reduce)').matches

const loader=new T.TextureLoader()
function texture(t,color){
 const url=doc.urls[t.index]
 const map=loader.load(url,texture=>{
   const gain=doc.normalGains?.[t.index]
   if(gain)texture.image=unpackNormal(texture.image,gain)
   loaded++;invalidate()
 },undefined,()=>doc.onError?.())
 map.flipY=false;map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4
 if(color)map.encoding=T.sRGBEncoding
 return map
}
const rows=doc.cells.length, data=new Float32Array(rows*16)
const poses=new T.DataTexture(data,4,rows,T.RGBAFormat,T.FloatType)
poses.magFilter=poses.minFilter=T.NearestFilter
const glazeData=new Float32Array(data.length),icingSites=new Uint8Array(rows)
const glazePoses=new T.DataTexture(glazeData,4,rows,T.RGBAFormat,T.FloatType)
glazePoses.magFilter=glazePoses.minFilter=T.NearestFilter
const state={lensCenter:{value:new T.Vector3()},axis:{value:new T.Vector3()},frames:{value:poses},phase:{value:0},activePull:{value:1},grazing:{value:0}}
const surface=`
uniform float phase;
float glazeFront(float r,float y){
 float stream=31.*r+8.*y+1.2*sin(13.*r+phase*2.);
 float edge=1.99+.20*(.65-r)+.10*y;
 return edge+.074*sin(stream)+.023*sin(2.1*stream+phase*3.);
}
varying vec3 nativePoint,location;
varying float cut,stress,cellRow;
`
const deform=`
uniform sampler2D frames;uniform vec3 lensCenter;
uniform float activePull;
attribute float piece;float flight;
`+surface+`
mat3 transformCell(inout vec3 p){
  p/=30000.;cut=step(2048.,piece);nativePoint=p;
  float row=(piece-2048.*cut+.5)/${rows}.;
  vec4 x=texture2D(frames,vec2(.125,row)),y=texture2D(frames,vec2(.375,row)),z=texture2D(frames,vec2(.625,row)),meta=texture2D(frames,vec2(.875,row));
  flight=y.w;stress=x.w;cellRow=row;
  mat3 m=mat3(x.xyz,y.xyz,z.xyz);
  vec3 q=p*82.;
  p+=meta.x*.006*vec3(sin(q.y+q.z),cos(q.x-q.z),sin(q.x+q.y));
  p=m*p+meta.yzw;
  location=p;
  return m;
}`
const grain=`
float dice(vec3 p){
 p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);
}
float noise3(vec3 p){
 vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 vec3 u=vec3(1,0,0);
 return mix(mix(mix(dice(i),dice(i+u),f.x),mix(dice(i+u.yxz),dice(i+u+u.yxz),f.x),f.y),
 mix(mix(dice(i+u.zyx),dice(i+u.zyx+u),f.x),mix(dice(i+u.zyx+u.yxz),dice(i+1.),f.x),f.y),f.z);
}`
function deflect(shader){
   // Positive line-of-sight velocity is toward the camera. Only free
   // matter reddens and dims on the final approach.
   const spectral='varying vec2 orbitalLight;\n'
   shader.vertexShader=spectral+shader.vertexShader
   shader.fragmentShader=spectral+shader.fragmentShader.replace('#include <tonemapping_fragment>',`
     float beam=orbitalLight.x;
     float redshift=orbitalLight.y;
     gl_FragColor.rgb*=exp(beam*vec3(.65,1.,1.35));
     gl_FragColor.rgb*=mix(vec3(1.),vec3(.58,.115,.026),redshift)*(1.-redshift*redshift);
     #include <tonemapping_fragment>`)
   shader.vertexShader='uniform float grazing; uniform vec3 axis;\n'+shader.vertexShader.replace('#include <project_vertex>',`
    #include <project_vertex>
    // A finite source distance gives a weaker deflection near the lens plane.
    orbitalLight=vec2(0.);
    if(activePull>.5){
      vec4 localPoint=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        localPoint=instanceMatrix*localPoint;
      #endif
      vec3 world=(modelMatrix*localPoint).xyz;
      world-=lensCenter;
      vec3 velocity=cross(axis,world);
      float toward=velocity.z/max(.06,length(velocity));
      float dist=length(world);
      #ifdef USE_INSTANCING
        float freeFall=1.;
      #else
        float freeFall=flight;
      #endif
      orbitalLight.x=toward*mix(.045,.36,freeFall)*min(1.,.53/max(.1,dist));
      orbitalLight.y=freeFall*(1.-smoothstep(.26,.46,dist));
      // Work in the projected plane through the hole. All surfaces,
      // including individual sprinkles, use this same continuous map.
      vec4 pivot=projectionMatrix*viewMatrix*vec4(lensCenter,1.);
      vec2 scale=vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
      vec2 p=(gl_Position.xy/gl_Position.w-pivot.xy/pivot.w)*pivot.w/scale;
      vec2 up=axis.xy/max(length(axis.xy),.0001);
      float across=dot(p,vec2(up.y,-up.x));
      float height=dot(p,up);
      float behind=smoothstep(.015,.49,-world.z);
      float arch=grazing*behind*exp(-4.6*across*across);
      float side=2.*smoothstep(-.36,.025,axis.z)-1.;
      float lift=side*(.48-.30*abs(axis.z))-.37*height;
      float r2=dot(p,p);
      float radial=.5*(sqrt(1.+.46*behind/(r2+.025))-1.);
      vec2 bend=up*arch*lift+p*radial*(1.-grazing)*(1.-smoothstep(.08,.85,r2));
      gl_Position.xy+=bend*scale*gl_Position.w/pivot.w;
    }`)
}
function hook(mat,k,depth){
 mat.customProgramCacheKey=()=> 'cell'+k+depth
 mat.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,state)
   if(k===2){
     shader.uniforms.frames={value:glazePoses}
     if(!depth){
       shader.vertexShader='attribute vec3 seamPosition;varying vec3 seam;\n'+shader.vertexShader.replace('#include <begin_vertex>', 'seam=seamPosition/30000.;\n#include <begin_vertex>')
       shader.fragmentShader='uniform sampler2D fractures;varying vec3 seam;\n'+shader.fragmentShader
     }

   }
   shader.vertexShader=deform+"\n"+shader.vertexShader.replace('#include <begin_vertex>',depth?
    'vec3 transformed=position;transformCell(transformed);':'vec3 transformed=cellPoint;')
   if(k===2){
     // Pool chocolate just behind the wet edge, then let it relax.
     shader.vertexShader=shader.vertexShader.replace('p=m*p+meta.yzw;',`
       if(activePull>.5&&cut<.5){
         float a=mod(atan(-nativePoint.z,nativePoint.x)+phase,6.28318530718);
         if(a>1.45&&a<2.55){
           float r=length(nativePoint.xz),y=nativePoint.y;
           float wet=a-glazeFront(r,y);
           p+=normal*.008*exp(-340.*(wet-.036)*(wet-.036));
         }
       }
       p=m*p+meta.yzw;`)
   }
   // Reveal glaze over the returning crust along an uneven front.
   // Use the same boundary in the shadow pass and camera views.
   const lip=`
     float coverage=1.;
     if(activePull>.5){
       float angle=mod(atan(-nativePoint.z,nativePoint.x)+phase,6.28318530718);
       if(angle>1.1 && angle<2.44){
         // Thick lobes roll from the crown down the sides. The phase
         // ripple travels more slowly than the front so it never recedes.
         float r=length(nativePoint.xz);
         float y=nativePoint.y;
         float edge=glazeFront(r,y);
         edge+=.028*(noise3(nativePoint*13.)-.5);
         coverage=angle-min(edge,${doc.glazeLimit});
       }
     }
     bool exposed=coverage<0.;`
   if(k===2){
     if(depth)shader.fragmentShader="uniform float activePull;"+surface+grain+"\n"+shader.fragmentShader
     shader.fragmentShader=shader.fragmentShader.replace('void main() {',`void main() {
       ${lip}
       if(exposed)discard;`)
   }
   if(depth)return
   deflect(shader)
   shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>',
    'vec3 cellPoint=position;mat3 basis=transformCell(cellPoint);vec3 objectNormal=normalize(basis*normal);')
   shader.fragmentShader="uniform vec3 lensCenter;uniform float activePull;"+surface+'\n'+grain+"\n"+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    ${k===1?lip:k===2?'':'bool exposed=false;'}
    ${k===2?`
    // Round the advancing lip and let its wet highlight settle.
    float bead=1.-smoothstep(0.,.042,coverage);
    vec2 slope=vec2(dFdx(coverage),dFdy(coverage));
    normal=normalize(normal-vec3(slope/max(length(slope),.00001),0.)*bead*.78);
    roughnessFactor*=1.-.28*(1.-smoothstep(.02,.115,coverage));`:''}
    if(cut>.5 || exposed){
      vec3 q=nativePoint*vec3(30.,48.,30.);
      float pore=noise3(q+noise3(q*.72))*.69+noise3(q*3.)*.21+noise3(q*8.)*.10;
      vec3 n=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
      normal=normalize(n+.58*(vec3(pore,noise3(q+3.),noise3(q-7.))-.5));
      ${k===2?'diffuseColor.rgb=vec3(.058,.008,.003);':`
      // Soft crumb with scattered air pockets and short torn fibers.
      // Anchor every scale to the pastry so the grain turns with each piece.
      vec3 w=q+.53*vec3(noise3(q),noise3(q+14.),noise3(q+32.));
      float grain=noise3(w*8.3);
      float fiber=noise3(w*vec3(5.7,1.45,5.7)+grain*.41);
      float holes=.62*noise3(w*1.64)+.26*noise3(w*3.53)+.12*grain;
      float cavity=1.-smoothstep(.19,.385,holes);
      float relief=.22*(fiber-.5)+.19*(grain-.5)-.47*cavity;
      vec2 slope=vec2(dFdx(relief),dFdy(relief));
      normal=normalize(normal+vec3(-slope*1.35,0.));
      roughnessFactor=.94;
      diffuseColor.rgb=mix(vec3(.84,.449,.142),vec3(.41,.158,.033),cavity)
                       *(.99+.27*(pore-.5)+.36*(fiber-.5)+.32*(grain-.5));
      // Wrapped backlight through the thinner walls of the crumb.
      vec3 lightPath=normalize((viewMatrix*vec4(lensCenter,1.)).xyz+vViewPosition);
      float wrap=pow(max(0.,dot(-normal,lightPath)),2.);
      float thin=(1.-cavity)*smoothstep(.92,.99,1.-.09*length(location.xz));
      totalEmissiveRadiance+=diffuseColor.rgb*(vec3(.21,.14,.08)+
        activePull*wrap*thin*vec3(.64,.23,.044));`}
    }
    `).replace('#include <tonemapping_fragment>',`
    ${k===2?`
    vec3 ray=reflect(-normalize(vViewPosition),normal);
    float stripe=pow(max(0.,dot(ray,normalize(vec3(-.84,.55,.15)))),7.)*exp(-pow(abs((ray.y+.26*ray.x-.29)*12.),2.));
    float top=pow(max(0.,dot(ray,normalize(vec3(.2,.76,-.64)))),11.)*exp(-pow(abs((ray.y-.77)*18.),2.));
    gl_FragColor.rgb+=vec3(1.,.83,.71)*(.32*stripe+.23*top);
    // The crack front travels along the actual cut planes of this cell.
    if(stress>0. && cut<.5){
      float gap=1.;
      for(int j=0;j<11;j++){
        vec4 plane=texture2D(fractures,vec2((float(j)+.5)/11.,cellRow));
        gap=min(gap,abs(dot(plane,vec4(seam,1.))));
      }
      float resistance=.54*noise3(nativePoint*7.)+.25*noise3(nativePoint*31.);
      float tip=smoothstep(0.,.18,stress-resistance);
      float width=.0017*tip;
      float aa=clamp(fwidth(gap)*.6,.0002,.002);
      gl_FragColor.rgb*=1.-.92*tip*(1.-smoothstep(width-aa,width+aa,gap));
    }
`:''}
    float heat=1.-smoothstep(.14,.54,length(location.xz));
    gl_FragColor.rgb+=vec3(1.,.23,.014)*heat*heat*.18*activePull;
    #include <tonemapping_fragment>`)
 }
}
const cells=doc.cells
// Conservative angular bounds in radians since release. Non-candy
// parents finish shedding first. All debris is absorbed before regrowth.
const shedEnd=.91,flightEnd=1.61,regrowthStart=2.33
const visibility=[]
const planes=new T.DataTexture(new Float32Array(bytes.buffer,doc.planes,rows*44),11,rows,T.RGBAFormat,T.FloatType)
planes.needsUpdate=true
state.fractures={value:planes}
doc.geo.forEach((buffers,i)=>{
 const geom=new T.BufferGeometry(),m=doc.materials[i],props=m.pbrMetallicRoughness
 const [p,n,u,ids,indices]=doc.sizes?buffers:buffers.map(([off,len],j)=>{
   const Type=j<3?Int16Array:j===3?Uint16Array:Uint32Array
   return new Type(bytes.buffer,off,len/Type.BYTES_PER_ELEMENT)
 })
 const runs=doc.runs[i],proxy=i===2?doc.proxy:null
 const f=proxy?new Uint32Array(indices.length+proxy.span[1]/4):indices
 const boundaries=new Map()
 if(proxy){
   f.set(indices)
   f.set(proxy.indices||new Uint32Array(bytes.buffer,proxy.span[0],proxy.span[1]/4),indices.length)
   for(let j=0;j<runs.length;j+=2)boundaries.set(runs[j+1],indices.length+proxy.starts[j/2])
   boundaries.set(indices.length,f.length)
 }
 if(i===2){
   geom.setAttribute('seamPosition',new T.BufferAttribute(doc.seamData||new Int16Array(bytes.buffer,doc.seams,p.length),3))
   for(const id of ids)icingSites[id%2048]=1
 }
 geom.setAttribute('position',new T.BufferAttribute(p,3))
 geom.boundingSphere=new T.Sphere(new T.Vector3(),1.15)
 geom.setAttribute('normal',new T.BufferAttribute(n,3,true))
 geom.setAttribute('uv',new T.BufferAttribute(Float32Array.from(u,x=>x/24000),2))
 geom.setAttribute('piece',new T.BufferAttribute(ids,1))
 geom.setIndex(new T.BufferAttribute(f,1))
 const mat=new T.MeshStandardMaterial({color:new T.Color(...props.baseColorFactor.slice(0,3)),roughness:props.roughnessFactor,metalness:0})
 if(props.baseColorTexture)mat.map=texture(props.baseColorTexture,true)
 if(m.normalTexture)mat.normalMap=texture(m.normalTexture,false)
 if(i===2)mat.side=T.DoubleSide
 hook(mat,i,false)
 // Index runs are ordered by failure time. Skip buried cut surfaces
 // and swallowed pieces without rebuilding or uploading indices.
 const part=new T.Mesh(geom,[mat])
 // Three draws shadow groups first. Restore the detailed range just
 // before each camera draw, sharing the same vertex and pose buffers.
 if(proxy)part.onBeforeRender=(_r,_s,_c,_g,_m,group)=>{
   group.start=group.fullStart;group.count=group.fullCount
 }
 visibility.push(()=>{
   geom.clearGroups()
   let start=-1,end=0
   for(let j=0;j<runs.length;j+=2){
     const id=runs[j],life=cells[id%2048].life
     const inside=id>=4096||i===0
     // Keep the exposed neighbors on both sides of the tear.
     const show=life<(i===3?flightEnd:shedEnd)||life>regrowthStart&&(!inside||life<3.125||life>6.035)
     // A fully collapsed cell contributes no pixels. Bridge tiny gaps to
     // avoid trading a few degenerate triangles for another draw call.
     if(show){
       const poses=i===2?glazeData:data,b=(id%2048)*16
       if(poses[b]===0&&poses[b+1]===0&&poses[b+2]===0)continue
       if(start>=0&&runs[j+1]-end>2100){geom.addGroup(start,end-start,0);start=-1}
       if(start<0)start=runs[j+1]
       end=runs[j+3]??indices.length
     }
     if(!show&&start>=0){geom.addGroup(start,end-start,0);start=-1}
   }
   if(start>=0)geom.addGroup(start,end-start,0)
   if(proxy)for(const g of geom.groups){
     g.fullStart=g.start;g.fullCount=g.count
     const stop=boundaries.get(g.start+g.count)
     g.start=boundaries.get(g.start);g.count=stop-g.start
   }
   part.visible=geom.groups.length>0
 })
 part.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
 hook(part.customDepthMaterial,i,true)
 part.castShadow=i>=2;part.receiveShadow=true
 part.frustumCulled=false
 rig.add(part)
})
let keyShadow,pixelScale=1
function light(color,power,x,y,z,shadow=false){
 const l=new T.DirectionalLight(color,power)
 l.position.set(x,y,z);l.castShadow=shadow
 if(shadow){
  keyShadow=l.shadow
  Object.assign(l.shadow.camera,{near:.1,far:14,left:-1.14,right:1.14,top:1.14,bottom:-1.14})
  l.shadow.normalBias=.0042;l.shadow.bias=-.00044
 }
 scene.add(l)
}
light(0xffe6da,2.45,-5,3,2,true)
light(0xffa247,2.9,1,2,-5)
light(0xffd6bb,.43,4,0,2)
scene.add(new T.HemisphereLight(0xfff5ed,0xffad67,.26))
const normalAxis=state.axis.value
// Sample the current color buffer before compositing the rim. This
// secondary image is inverted and radially compressed against the ring.
const echo={value:null},echoScale={value:1},echoOffset=new T.Vector2()
const flux={value:0}
const lens=new T.Mesh(new T.PlaneGeometry(.64,.64),new T.ShaderMaterial({
 uniforms:{phase:state.phase,axis:{value:normalAxis},echo,echoScale,flux},
 vertexShader:`varying vec2 p;
 void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`
 varying vec2 p;

 uniform vec3 axis;
 uniform sampler2D echo;
 uniform float echoScale,flux;
 uniform float phase;
 void main(){
   float r=length(p);
   float edge=r-.148;

   vec2 up=normalize(axis.xy+vec2(.00001));
   vec2 plane=vec2(dot(p,vec2(up.y,-up.x)),dot(p,up));
   float facing=abs(axis.z);

   float aspect=.047+.89*facing;
   float disk=length(vec2(plane.x,plane.y/aspect));
   // Skip the gas harmonics where even peak emission rounds below
   // one display level. Evaluate derivatives before divergent branches.
   #ifdef OUTER_DISK
   if(disk>.52||edge<=.001){gl_FragColor=vec4(0.);return;}
   #else
   float pixel=max(.0003,fwidth(r));
   if(edge>.17){gl_FragColor=vec4(0.);return;}
   #endif
   float line=0.;
   #ifndef OUTER_DISK
   if(edge<.017)
   #endif
   {
   float a=atan(plane.y,plane.x);
   for(int j=1;j<=4;j++){
     float f=float(j);
     float w=disk*(80.+48.*f)+sin(a*3.-phase*f)+.6*cos(a*7.+phase*3.);
     line+=pow(.5+.5*sin(w),8.)*(.55+.45*sin(a*2.-phase*f));
   }
   }
   // Same orbital direction as the pastry. Contrast vanishes face-on.
   float sight=-plane.x*length(axis.xy)/max(r,.0001);
   float boost=(.65+.21*flux)*exp(.64*sight);
   vec3 tint=exp(vec3(0.,.34,.63)*sight);
   float band=exp(-pow(abs((disk-.235)*11.),2.));
   vec3 gas=vec3(1.,.38,.072)*tint*boost*band*(.14+line*.32);
   // Draw the outer bands behind the pastry. Only a diffuse amber
   // falloff reaches the glaze, via the existing light in the hole.
   float outer=smoothstep(.001,.017,edge);
   #ifdef OUTER_DISK
   gl_FragColor=vec4(gas*outer,clamp(gas.r*outer,0.,1.));
   #else
   float ring=exp(-abs(edge)*298.)*1.74+exp(-abs(edge)*48.)*.53;
   float photon=1.-smoothstep(.00032,.00032+pixel,abs(edge-.0058));
   vec3 c=tint*boost*(vec3(1.,.59,.19)*ring+vec3(1.,.76,.42)*.72*photon);
   if(edge>.006&&edge<.031){
     float u=(edge-.006)/.025;
     vec2 uv=.5-p/r*(.32+.59*(1.-u)*(1.-u))*echoScale;
     vec3 secondary=texture2D(echo,uv).rgb;
     c+=secondary*vec3(.34,.28,.22)*sin(3.141593*u);
   }
   float front=1.-smoothstep(-.006,.006,plane.y*sign(axis.z));
   float opacity=1.-smoothstep(-.001,.001,edge);
   gl_FragColor=vec4(c+gas*(1.-outer)*mix(front,1.,smoothstep(.0,.004,edge)),opacity);
   #endif
 }`,transparent:true,premultipliedAlpha:true,depthWrite:false}))
lens.renderOrder=2
lens.scale.setScalar(2.04)
// Give the disk and rim the same projection but separate depth behavior.
// The opaque pastry covers the bands without slicing through their plane.
const diskMaterial=new T.ShaderMaterial({
 defines:{OUTER_DISK:1},uniforms:lens.material.uniforms,
 vertexShader:lens.material.vertexShader,fragmentShader:lens.material.fragmentShader,
 depthWrite:false,depthTest:false
})
const diskBack=new T.Mesh(new T.PlaneGeometry(1.045,1.045),diskMaterial)
diskBack.renderOrder=-1
lens.add(diskBack)
scene.add(lens)
const shadow=new T.Mesh(new T.SphereGeometry(.302,64,32),new T.MeshBasicMaterial({color:0}))

scene.add(shadow)
lens.onBeforeRender=()=>{
 const size=echo.value.image.width,canvas=renderer.domElement
 const scale=pixelScale*camera.position.z/(camera.position.z-lens.position.z)
 echoScale.value=scale/size
 echoOffset.set(Math.round((canvas.width-size)/2+lens.position.x*scale),
                Math.round((canvas.height-size)/2+lens.position.y*scale))
 renderer.copyFramebufferToTexture(echoOffset,echo.value)
}
function renderView(){
 normalAxis.set(0,1,0).applyQuaternion(rig.quaternion)
 state.grazing.value=1-smooth(Math.abs(normalAxis.z),.12,.87)
 lens.position.copy(normalAxis).multiplyScalar(.161)
 state.lensCenter.value.copy(lens.position)
 shadow.position.copy(lens.position)
 shadow.position.z-=.303
 lens.visible=shadow.visible=!intact
 renderer.render(scene,camera)
}
// Warped cellular depressions leave thin, raised walls between uneven air pockets.
function relief(x,y){
 x+=.13*sin(3*y+sin(x))+.042*cos(8*x-3*y)
 y+=.14*sin(2*x-y)+.04*cos(9*y+4*x)
 let d=9,e=9
 for(let i=Math.floor(x)-1;i<=Math.floor(x)+1;i++)
 for(let j=Math.floor(y)-1;j<=Math.floor(y)+1;j++){
   const h=i*131+j*37
   const v=Math.hypot(x-i-.5-.41*sin(h*17),y-j-.5-.42*cos(h*43))
   if(v<d){e=d;d=v}else if(v<e)e=v
 }
 return Math.exp(-5*(e-d))-.52*d
}
function bread(g,shade){
 g.setAttribute('color',new T.Float32BufferAttribute(shade,3))
 g.computeVertexNormals()
 const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.88,side:T.DoubleSide})
 mat.onBeforeCompile=s=>{
   s.vertexShader='varying vec3 crumb;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncrumb=position;')
   s.fragmentShader='varying vec3 crumb;\n'+grain+'\n'+s.fragmentShader.replace('#include <normal_fragment_maps>',`
     #include <normal_fragment_maps>
     vec3 f=crumb*138.;
     float pores=noise3(f)+.42*noise3(2.8*f);
     normal=normalize(normal+.28*(vec3(pores-.7,noise3(f+4.)-.5,noise3(f-4.)-.5)));
     diffuseColor.rgb*=.62+.55*pores;
     totalEmissiveRadiance+=diffuseColor.rgb*vec3(.32,.21,.11);`)
 }
 return mat
}
const basis=new T.Matrix4(),rotation=new T.Euler(),center=new T.Vector3(),origin=new T.Vector3()
// Build the same local transform for the lighting, lens and shadow passes.
// Each active instance supplies two vec4s instead of a 4x4 matrix.
function particleMotion(shader){
 shader.vertexShader=`
 attribute vec4 orbitPose;
 attribute vec4 axesSpin;
 mat4 particleMatrix;
 #define instanceMatrix particleMatrix
 `+shader.vertexShader.replace(/void main\s*\(\s*\)\s*{/, `
 void main(){
   vec3 angles=vec3(orbitPose.w,orbitPose.y,axesSpin.w);
   vec3 c=cos(angles),s=sin(angles);
   mat3 rot=mat3(
     c.y*c.z, c.x*s.z+s.x*s.y*c.z, s.x*s.z-c.x*s.y*c.z,
     -c.y*s.z, c.x*c.z-s.x*s.y*s.z, s.x*c.z+c.x*s.y*s.z,
     s.y, -s.x*c.y, c.x*c.y);
   vec3 pos=vec3(orbitPose.x*c.y,orbitPose.z,-orbitPose.x*s.y);
   vec3 dir=pos-vec3(0.,.161,0.);
   float dist=length(dir);
   if(dist<.54){
     dir/=dist;
     float stretch=1.+.57*(1.-smoothstep(.30,.54,dist));
     float side=inversesqrt(stretch);
     rot=(side*mat3(1.)+(stretch-side)*mat3(dir*dir.x,dir*dir.y,dir*dir.z))*rot;
   }
   particleMatrix=mat4(vec4(rot[0]*axesSpin.x,0.),vec4(rot[1]*axesSpin.y,0.),
                       vec4(rot[2]*axesSpin.z,0.),vec4(pos,1.));
 `)
}
const particleDepth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
particleDepth.onBeforeCompile=particleMotion
function lensed(mat){
 const compile=mat.onBeforeCompile
 mat.customProgramCacheKey=()=> 'debris'+mat.vertexColors
 mat.onBeforeCompile=s=>{
   compile.call(mat,s)
   Object.assign(s.uniforms,state)
   s.vertexShader='uniform vec3 lensCenter; uniform float activePull;\n'+s.vertexShader
   particleMotion(s)
   deflect(s)
 }
 return mat
}
function nugget(j){
 const g=new T.IcosahedronGeometry(1,j>=7?0:1),p=g.attributes.position
 for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
   const s=.89+.19*sin(6*x+4*y-3*z+j*3)+.14*cos(8*z-3*y+j)+.08*sin(11*y-7*x+j)
   p.setXYZ(i,s*x,s*y,s*z)
 }
 const normals=g.attributes.normal,normal=new T.Vector3()
 for(let i=0;i<p.count;i++){
   const n=normal.fromBufferAttribute(p,i).normalize()
   normals.setXYZ(i,n.x,n.y,n.z)
 }
 return g
}
const crumbs=Array.from({length:14},(_,j)=>{
 const color=[0x80320b,0x9c4614,0x652006,0xb7641b,0x833009,0x130301,0x180401][j%7]
 const mesh=new T.InstancedMesh(nugget(j),lensed(new T.MeshStandardMaterial({color,roughness:j%7<5?.78:.26})),rows)
 mesh.frustumCulled=false;rig.add(mesh)
 return mesh
})
const chunks=[],smallChunks=[]
for(let j=0;j<12;j++){
 const small=j>=9
 const g=new T.SphereGeometry(1,small?10:20,small?6:13),p=g.attributes.position,shade=[]
 for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
   const h=relief(2.9*x+1.5*z+8*j,3.1*y-1.3*z)
   const f=.81+.23*h+.17*sin((3+j%4)*x+2*y+j)*cos(z*4)+.112*cos(7*z-5*y+j)+.09*sin(3*y+j*z)
   p.setXYZ(i,x*f,y*f,z*f)
   shade.push(.65+.32*h,.249+.19*h,.047+.077*h)
 }
 const mesh=new T.InstancedMesh(g,lensed(bread(g,shade)),rows)
 mesh.frustumCulled=false;mesh.castShadow=!small;mesh.receiveShadow=true
 // Reuse the same displaced sphere vertices for the shadow, sampling
 // alternate rings and meridians. The visible fragment keeps every face.
 if(!small){
   const full=g.index.array,shadow=[]
   for(let y=0;y<13;y+=2)for(let x=0;x<20;x+=2){
     const a=y*21+x,b=Math.min(y+2,13)*21+x
     if(y>0)shadow.push(a+2,a,b+2)
     if(y<12)shadow.push(a,b,b+2)
   }
   g.setIndex([...full,...shadow])
   g.addGroup(full.length,shadow.length,0)
   mesh.material=[mesh.material]
   mesh.onBeforeRender=(_r,_s,_c,_g,_m,group)=>{group.start=0;group.count=full.length}
   mesh.onAfterRender=(_r,_s,_c,_g,_m,group)=>{group.start=full.length;group.count=shadow.length}
   mesh.fullCount=full.length
 }
 mesh.customDepthMaterial=particleDepth
 if(small)smallChunks.push(mesh)
 else chunks.push(mesh)
 rig.add(mesh)
}
const rimLight=new T.PointLight(0xff973f,1.9,1.02,2)
rimLight.position.set(0,.22,0)
rig.add(rimLight)
// Two short shutter samples follow only fast, near-horizon fragments.
const shutter=new T.InstancedMesh(nugget(8),lensed(new T.MeshBasicMaterial({
 color:0xffb76e,transparent:true,opacity:.13,depthWrite:false})),rows)
shutter.frustumCulled=false
shutter.renderOrder=3
rig.add(shutter)
const debris=[...chunks,...crumbs,...smallChunks,shutter]
// Use actual closed-mesh volumes, including the unequal axes of each fragment.
function volumeOf(mesh){
 const g=mesh.geometry,p=g.attributes.position,idx=g.index
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
 const at=i=>idx?idx.getX(i):i
 let v=0
 for(let i=0;i<(mesh.fullCount||(idx?idx.count:p.count));i+=3){
   a.fromBufferAttribute(p,at(i));b.fromBufferAttribute(p,at(i+1));c.fromBufferAttribute(p,at(i+2))
   v+=a.dot(b.cross(c))
 }
 return Math.abs(v/6)
}
for(const mesh of debris){
 mesh.unitVolume=volumeOf(mesh)
 const buf=new T.InstancedInterleavedBuffer(new Float32Array(rows*8),8)
 mesh.motion=buf.setUsage(T.DynamicDrawUsage)
 mesh.geometry.setAttribute('orbitPose',new T.InterleavedBufferAttribute(buf,4,0))
 mesh.geometry.setAttribute('axesSpin',new T.InterleavedBufferAttribute(buf,4,4))
}
chunks.forEach((m,j)=>m.low=smallChunks[j%3])
for(let j=0;j<7;j++)crumbs[j].low=crumbs[j+7]
cells.forEach((cell,i)=>{
 const [soft,crust,chocolate]=doc.volumes[i]
 const parts=cell.parts=[]
 function portion(volume,dark){
   if(!volume)return
   const n=dark?2:Math.min(11,2+Math.round(3400*volume))
   const weights=Array.from({length:n},(_,j)=>j===0?1:.0003+.022*(.5+.5*cos(i*23+j*19.7))**4)
   const total=weights.reduce((a,b)=>a+b)
   const first=parts.length
   weights.forEach((weight,j)=>{
     const h=i*23+parts.length
     const big=!dark&&j===0&&volume>.00024
     const mesh=big?chunks[i%chunks.length]:crumbs[dark?5+h%2:h%5]
     const axes=new T.Vector3(1.06+.39*sin(41.43*h),(dark?.32:.78)+.18*cos(h),.94+.34*sin(7*h))
     axes.multiplyScalar(Math.cbrt(volume*weight/(total*mesh.unitVolume*axes.x*axes.y*axes.z)))
     // Each satellite draws its own volume from its parent as it sheds.
     const parent=j?parts[first]:null
     // The inward side sheds its satellites first.
     const stagger=.21*(.5+.5*sin(h*23.7))+.08*(.5+.5*sin(h*41.43))
     // Brittle pockets shed neighboring satellites in a short burst.
     const delay=.055+(cell.brittle>.69?.12+.12*stagger:stagger)
     parts.push({mesh,axes,h,dark,parent,delay,ratio:weight/weights[0]})
   })
 }
 portion(soft+crust,false)
 portion(chocolate,true)
 const sum=parts.reduce((v,{mesh,axes:a})=>v+mesh.unitVolume*a.x*a.y*a.z,0)
 if(Math.abs(sum-soft-crust-chocolate)>1e-9)throw Error('Fragment volume mismatch')
})
// Stretch along the local pull and contract both perpendicular axes.
function tidal(m,w,d,height){
 const distance=Math.hypot(d,height-.161)
 const stretch=1+.57*(1-smooth(distance,.30,.54))
 if(stretch===1)return
 const cross=1/Math.sqrt(stretch)
 const x=d*cos(w)/distance,y=(height-.161)/distance,z=-d*sin(w)/distance
 for(let j=0;j<12;j+=4){
   const pull=(stretch-cross)*(x*m[j]+y*m[j+1]+z*m[j+2])
   m[j]=cross*m[j]+x*pull
   m[j+1]=cross*m[j+1]+y*pull
   m[j+2]=cross*m[j+2]+z*pull
 }
}
const rigid=new Float32Array(16)
let intact=false, manual=false
const delta=new T.Quaternion(),dragAngles=new T.Euler()
function orbit(dx,dy){
 manual=true
 delta.setFromEuler(dragAngles.set(dy,dx,0,'YXZ'))
 rig.quaternion.premultiply(delta).normalize()
 invalidate()
}
function draw(t){
 const phase=t*tau
 state.phase.value=phase;state.activePull.value=intact?0:1
 if(!manual){
   // Dwell above the glaze, dip to the horizon, then ease back up.
   const low=.5-.5*cos(phase-.18)
   const pitch=1.31-1.07*low*low
   const roll=.16*sin(phase+.25)
   const yaw=.52*sin(phase)
   rig.rotation.set(pitch,yaw,roll,'ZXY')
   // Move the tear off the optical axis during the horizon pass.
   rig.rotateY(-0.83*low*low)
 }
 // Let the hot side of the disk rake across newly exposed faces.
 rimLight.position.set(.158*cos(phase*2),.215+.042*sin(phase*3),-.158*sin(phase*2))
 rimLight.intensity=intact?0:.91+.15*cos(phase*4)

 let accretion=0
 for(const mesh of debris)mesh.count=0

 basis.makeRotationY(phase).toArray(rigid)
 rigid[15]=0 // Last column holds metadata and translation.
 for(let i=0;i<rows;i++){
   const {a,r,seed,x,y,z,twist,failure,strength,brittle,size,rebuilding,shear,drag}=cells[i]
   const candy=i>=rows-doc.sprinkles
   const angle=a+phase
   const life=intact?4:((phase-failure+tau*2)%tau)
   cells[i].life=life
   if(life>=flightEnd&&life<=regrowthStart)continue
   if(candy&&life>regrowthStart){
     // Grow from the contact point, rotating with the settled glaze.
     const b=i*16,size=smooth(life,cells[i].landing,cells[i].landing+.11)
     data.set(rigid,b)
     if(size<1){
       const [sx,sy,sz]=cells[i].seat
       for(let j=0;j<12;j++)data[b+j]*=size
       data[b+13]=(1-size)*(rigid[0]*sx+rigid[8]*sz)
       data[b+14]=(1-size)*sy
       data[b+15]=(1-size)*(rigid[2]*sx+rigid[10]*sz)
       if(size>0){
         // Rock briefly about the contact point without lifting away.
         const roll=.36*twist*sin(size*5.2)*sin(Math.PI*size)
         basis.makeRotationFromEuler(rotation.set(roll,phase,-.55*roll,'YXZ'))
         const m=basis.elements
         for(let j=0;j<12;j++)data[b+j]=m[j]*size
         for(let j=0;j<3;j++)data[b+13+j]=(rigid[j]-data[b+j])*sx+
           (rigid[j+4]-data[b+j+4])*sy+(rigid[j+8]-data[b+j+8])*sz
       }
     }
     continue
   }
   if(life>=rebuilding+.48&&life<tau-.34){
     data.set(rigid,i*16)
     if(icingSites[i])glazeData.set(rigid,i*16)
     continue
   }
   const away=life<rebuilding
   // Stretch the later, smaller part of the flight. Invert elapsed = u + .86*u²
   // so radial progress slows continuously as the angular path lengthens.
   const transit=.54+.23*seed
   const elapsedFlight=away?life/(1.12*transit):0
   const u=Math.min(1,(Math.sqrt(1+3.44*elapsedFlight)-1)/1.72)
   // The replacement grows into adjoining cake from inside the far lip.
   const growth=life-rebuilding
   const flow=growth+.034*sin(23*r+7*phase+3*y)
   // Keep the coating bonded to the cake while the wet front passes.
   const born=smooth(flow,.115,.35)
   const join=away?0:1-born
   const coated=icingSites[i]&&seed>.33
   const loosen=smooth(u,0,.19)
   const sweep=u**1.43
   // Differential rotation increases inward. A steeper spin term
   // takes over close to the shadow and pulls trajectories prograde.
   const orbitAngle=1.86*u+(2.94+1.05*shear)*u*u+(4.12+2.25*drag)*u**4
   const wake=loosen*(1-smooth(u,.46,.79))
   const eddy=3*(angle+orbitAngle-life)-7*phase+9*r
   const offset=orbitAngle-(away?life:0)+twist*.31*loosen*(1-u)+(.126+.032*twist)*join
     +.079*wake*sin(eddy)
   const theta=angle+offset
   const radial=r*(1-sweep)+.076*sweep+.059*twist*sin(Math.PI*u)*loosen+(.65-r)*join*.35+.025*wake*cos(eddy)
   const elevation=y*(1-smooth(u,0,.64))+.161*smooth(u,0,.64)+(.17+.14*seed)*sin(Math.PI*u)**2*(1-smooth(u,.4,.84))-y*.42*join+.015*wake*sin(eddy+theta)
   const distance=Math.hypot(radial,elevation-.161)
   // Larger pieces under a stronger radial gradient fracture earlier.
   // Use the mean inward trajectory so a passing eddy cannot undo a split.
   const meanRadius=r*(1-sweep)+.076*sweep
   const tension=Math.min(1,(size/.096)*Math.pow(.45/Math.max(.30,meanRadius),3))
   const split=.16+.10*seed+.105*strength+(coated?.075:0)-.087*tension
   const peelStart=split+.065*(.5-brittle)+(coated?.038:0)
   // Preserve the silhouette at release, then thin the stream before the rim.
   const taper=.285+.715*Math.exp(-6.6*life/transit)
   const sink=smooth(distance,.251,.395)
   if(away&&!candy&&size>.078){
     const impact=(distance-.315)/.046
     accretion+=size*size*size*Math.exp(-impact*impact)
   }
   const tumble=loosen*u
   // Transfer volume, not linear scale. Glaze remains bonded until peel.
   const cakeShare=smooth(u,coated?split-.05:.018,split+.06)
   const glazeShare=smooth(u,peelStart-.05,peelStart+.18)
   // Transform each original cut cell as a rigid body. Its chocolate and
   // crust share the exact pose until the chocolate peels away.
   // A narrow physical gap opens as the crack reaches the end of its run.
   const load=smooth(life,tau-.17-.15*brittle,tau-.024)
   const pause=.24+.34*seed
   const stress=intact||candy?0:away?1-smooth(u,.012,.08):
     .44*smooth(load,0,pause)+.56*smooth(load,pause+.13,1)
   const opening=1-.018*smooth(stress,.78,1)
   function pose(target,peel){
     const shrink=away?sink*(candy?1:taper)*(candy?1-.62*smooth(u,.035,.54):
       Math.cbrt(1-(target===glazeData?glazeShare:cakeShare))):
       born
     rotation.set(twist*tumble*(candy?15:6)+peel*twist*3,phase+offset,
       tumble*(candy?19:9)*(seed-.5)+peel*2.6,'YXZ')
     basis.makeRotationFromEuler(rotation)
     const m=basis.elements
     const b=i*16
     const w=theta+peel*.20*(1-u)
     if(away&&sink>0)tidal(m,w,radial,elevation)
     for(let j=0;j<12;j++)target[b+j]=m[j]*=shrink*opening
     center.set(radial*cos(w),elevation+peel*.078*(1-u),-radial*sin(w))
     origin.set(x,y,z).applyMatrix4(basis)
     target[b+3]=stress
     target[b+7]=loosen
     target[b+12]=away?loosen:1.65*(1-smooth(growth,.14,.36))
     target[b+13]=center.x-origin.x;target[b+14]=center.y-origin.y;target[b+15]=center.z-origin.z
   }
   pose(data,0)
   if(icingSites[i]){
     const peel=smooth(u,peelStart-.05,peelStart+.16)
     pose(glazeData,peel*peel*(2-peel))
   }
   if(!away||candy||distance<.11)continue
   const parts=cells[i].parts
   for(const part of parts){
     if(!part.parent){part.fraction=1;continue}
     const start=split+part.delay*(1-.35*tension)
     part.fraction=smooth(u,start,start+.076)
     part.parent.fraction+=part.ratio*(1-part.fraction)
   }
   for(const {mesh,axes,h,dark,parent,fraction,delay} of parts){
     const share=(dark?glazeShare:cakeShare)*fraction
     if(!share)continue
     const spread=smooth(u,.03,split+.18)*(1-smooth(u,.45,.83))
     const anchor=parent?parent.h:h
     const drift=parent?smooth(u,split+delay*(1-.35*tension),split+delay*(1-.35*tension)+.18)*spread:0
     const d=radial+.054*sin(41.43*anchor)*spread+.081*sin(h*41.43)*drift
     const w=theta+.18*sin(anchor*13)*spread+.47*sin(h*13)*drift
       +2.4*(radial-d)*loosen
     const height=elevation+.067*cos(21*anchor)*spread+.094*cos(21*h)*drift
     const swallow=smooth(Math.hypot(d,height-.161),.251,.395)
     if(!swallow)continue
     const scale=Math.cbrt(share)*taper*swallow
     const radius=scale*Math.max(axes.x,axes.y,axes.z)*pixelScale
     const bucket=radius<(mesh.castShadow?9:2.05)?mesh.low:mesh
     const buf=bucket.motion.array,j=8*bucket.count++
     buf[j]=d;buf[j+1]=w;buf[j+2]=height;buf[j+3]=twist*tumble*6+spread*(h%3)
     buf[j+4]=axes.x*scale;buf[j+5]=axes.y*scale;buf[j+6]=axes.z*scale;buf[j+7]=u*7+sin(h)*spread
     if(!dark&&radius>1&&u>.48&&d<.46&&shutter.count+2<=rows){
       const speed=(1.86+2*(2.94+1.05*shear)*u+4*(4.12+2.25*drag)*u**3)/
         (1.12*transit*(1+1.72*u))
       const step=Math.min(.012,speed*.0012)*smooth(u,.48,.65)
       for(let sample=1;sample<=2;sample++){
         const at=8*shutter.count++,out=shutter.motion.array
         for(let k=0;k<8;k++)out[at+k]=buf[j+k]
         out[at]+=sample*step*.06;out[at+1]-=sample*step
       }
     }
   }
 }
 flux.value=1-Math.exp(-accretion*58)
 rimLight.intensity*=1+.28*flux.value
 for(const update of visibility)update()
 for(const mesh of debris){
   mesh.visible=mesh.count>0
   if(!mesh.visible)continue
   mesh.motion.updateRange.count=mesh.count*8
   mesh.motion.needsUpdate=true
 }
 poses.needsUpdate=glazePoses.needsUpdate=true
 renderView()
}

let frame=0,last=0,visible=false,next=0

function schedule(){
 if(!frame&&visible&&!document.hidden&&loaded===doc.images.length&&(play||dirty))
   frame=requestAnimationFrame(tick)
}
function invalidate(){dirty=true;schedule()}
// Adjust playback resolution only after sustained misses. Recover slowly.
let quality=1,samples=0,late=0,good=0
function adapt(dt){
 if(!play||dirty||!dt)return
 if(dt>42)late++
 if(++samples<60)return
 good=late<3?good+1:0
 const q=late>15?Math.max(.8,quality-.1):good>=4?Math.min(1,quality+.1):quality
 samples=late=0
 if(q!==quality){quality=q;good=0;resize()}
}
function tick(now){
 frame=0
 if(!visible||document.hidden)return
 if(dirty||now>=next-1){
   const dt=last?Math.min(250,now-last):0
   adapt(dt)
   last=now
   if(play)elapsed=(elapsed+dt)%duration
   draw(elapsed/duration)
   if(!host.classList.contains('ready')){host.classList.add('ready');canvas.tabIndex=0}

   // Cap playback at 30 fps. Drag gestures render immediately.
   next=(dirty||next<=now-1000/30?now:next)+1000/30
   dirty=false
 }
 schedule()
}
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', event=>{
 play=!event.matches
 visibilityChanged()
 invalidate()
})
let grip=null
function home(){manual=false;invalidate()}
canvas.ondblclick=home
canvas.onpointerdown=e=>{
 if(e.button!==0||grip)return
 canvas.setPointerCapture(e.pointerId)
 grip={id:e.pointerId,x:e.clientX,y:e.clientY}
}
canvas.onpointermove=e=>{
 if(!grip||grip.id!==e.pointerId)return
 const rate=Math.PI/Math.max(180,Math.min(host.clientWidth,host.clientHeight)*.68)
 orbit((e.clientX-grip.x)*rate,(e.clientY-grip.y)*rate)
 grip.x=e.clientX;grip.y=e.clientY
}
canvas.onlostpointercapture=()=>grip=null
canvas.onkeydown=e=>{
 if(e.key==='Home'){e.preventDefault();return home()}
 if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return
 e.preventDefault()
 orbit((Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft'))*.15,(Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp'))*.15)
}

function resize(){
 const w=host.clientWidth,h=host.clientHeight
 if(!w||!h)return
 camera.aspect=w/h;camera.updateProjectionMatrix()
 renderer.setPixelRatio(quality*Math.min(devicePixelRatio,1.35,Math.sqrt(1500000/(w*h))))
 renderer.setSize(w,h,false)
 camera.position.z=Math.max(5.25,5.27/camera.aspect)
 pixelScale=renderer.domElement.height/(2*Math.tan(camera.fov*Math.PI/360)*camera.position.z)
 const side=2*Math.ceil(pixelScale)
 if(echo.value?.image.width!==side){
   echo.value?.dispose()
   echo.value=new T.DataTexture(null,side,side,T.RGBAFormat,T.UnsignedByteType)
   echo.value.magFilter=echo.value.minFilter=T.LinearFilter
   echo.value.needsUpdate=true
 }
 const resolution=pixelScale<240?512:pixelScale<530?768:1024
 if(keyShadow.mapSize.x!==resolution){
   keyShadow.map?.dispose();keyShadow.map=null
   keyShadow.mapSize.set(resolution,resolution)
 }
 invalidate()
}
new ResizeObserver(resize).observe(host)
function visibilityChanged(){
 cancelAnimationFrame(frame)
 frame=last=next=samples=late=good=0
 schedule()
}
new IntersectionObserver(([entry])=>{
 visible=entry.isIntersecting
 visibilityChanged()
}).observe(canvas)
document.addEventListener('visibilitychange',visibilityChanged)
resize()
}
;
async function decodeScene(source,doc){
 const buffer=await new Response(source.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 let offset=0
 const data=new Uint8Array(buffer)
 doc.cells.forEach((c,i)=>{
   const r=c.r=Math.hypot(c.x,c.z)
   c.a=Math.atan2(-c.z,c.x)
   c.seed=((i+5)*.61803398875)%1;c.twist=Math.sin(i*12.345)
   c.shear=Math.pow(.65/Math.max(.34,r),1.5);c.drag=Math.pow(.39/Math.max(.34,r),3)
   const [a,b,d]=doc.volumes[i]||[0,0,0]
   c.size=Math.cbrt(a+b+d)
 })
 doc.planes=0;doc.runs=[]
 doc.geo=[]
 const groups=Array.from({length:Math.min(3,navigator.hardwareConcurrency||2)},()=>[])
 doc.sizes.forEach((sizes,i)=>{
   const blocks=sizes.map(n=>{const at=offset;offset+=n;return data.slice(at,offset)})
   groups[i%groups.length].push({i,blocks})
 })
 const url=new URL('./mesh-worker.js',import.meta.url)
 const workers=[]
 try{
   await Promise.all(groups.map(group=>new Promise((resolve,reject)=>{
     const worker=new Worker(url)
     workers.push(worker)
     worker.onerror=event=>reject(new Error(event.message))
     worker.onmessage=({data})=>{
       if(data.error){reject(new Error(data.error));return}
       for(const {i,layer} of data.result){
         doc.runs[i]=layer.spans
         doc.geo[i]=layer.buffers
         if(i===2){
           doc.seamData=layer.seam
           doc.proxy={starts:layer.starts,span:[0,layer.shadow.byteLength],indices:layer.shadow}
         }
       }
       resolve()
     }
     worker.postMessage(group,group.flatMap(item=>item.blocks.map(b=>b.buffer)))
   })))
 }finally{
   workers.forEach(w=>w.terminate())
 }
 if(data.length-offset!==doc.cells.length*44*4)throw Error('Invalid fracture data')
 singularity(host,canvas,data.slice(offset),doc)
}


const host=document.querySelector('.singularity')
const canvas=host.querySelector('canvas')
async function loadScene(){
 const files=['mesh-a6c9281981e7dde4.bin','layout-ba31b35628085bca.bin']
 const [geometry,layout]=await Promise.all(files.map(async name=>{
   const response=await fetch(new URL(name,import.meta.url))
   if(!response.ok) throw Error('Missing scene asset')
   return response.body
 }))
 const doc=await new Response(layout.pipeThrough(new DecompressionStream('gzip'))).json()
 doc.urls=doc.urls.map(path=>new URL(path,import.meta.url).href)
 doc.onError=fallback
 await decodeScene(geometry,doc)
}
function fallback(){
 host.classList.remove('ready')
 canvas.tabIndex=-1
}
canvas.addEventListener('webglcontextlost',fallback)
if(window.DecompressionStream && window.WebAssembly && canvas.getContext('webgl2',{alpha:true,antialias:true})){
 loadScene().catch(error=>{fallback();console.warn('Donut preview only',error)})
}
