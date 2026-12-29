// The app's live 3D trophy: the same models, lights and camera as source.html, turned by touch.
// Built into mobile/src/lib/trophy-3d.html.ts by build-app3d.py. The app calls window.show({...}) and
// window.engrave(name, year) and window.tilt(x, y); this page answers with postMessage ("ready", "shown", "settled",
// "failed").
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

const say=m=>{const d=JSON.stringify(m);if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(d);else if(window.parent!==window)window.parent.postMessage(d,'*');};
const PAD=.06; // room on every side, so a turned base isn't cut off
let r;
try{r=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});}catch(e){say({t:'failed'});throw e;}
r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.05;r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;document.body.appendChild(r.domElement);
const s=new T.Scene();
// studio: big soft panels on black, for clean reflections on metal
const env=new T.Scene();env.background=new T.Color(0x4a4642);
const panel=(x,y,z,w,h,i,c=0xffffff)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(i),side:2}));m.position.set(x,y,z);m.lookAt(0,0,0);env.add(m);};
panel(-7,3,5,3.2,11,7);panel(7.5,2,3,2,11,3.5);panel(0,9,1,10,5,5);panel(3,1,9,1,8,1.6);panel(0,-6,3,14,6,.35,0xffe8c8);panel(-3,2,-9,8,6,1.2);
s.environment=new T.PMREMGenerator(r).fromScene(env,.025).texture;
const key=new T.DirectionalLight(0xffffff,1.6);key.position.set(-3.5,7,5);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-4,right:4,top:5,bottom:-4});key.shadow.radius=5;key.shadow.blurSamples=24;key.shadow.bias=-.0004;key.shadow.normalBias=.02;s.add(key);
const M=(c,o={})=>new T.MeshPhysicalMaterial({color:c,metalness:1,roughness:.2,...o});
const gold=M(0xffc545),goldS=M(0xf0b02e,{roughness:.36}),silver=M(0xd9dde2,{roughness:.17}),silverS=M(0xa9afb6,{roughness:.42}),bronze=M(0xd98647,{roughness:.27}),bronzeS=M(0xa86030,{roughness:.45});
const black=new T.MeshPhysicalMaterial({color:0x111111,metalness:0,roughness:.32,clearcoat:.7,clearcoatRoughness:.2});
const porc=new T.MeshPhysicalMaterial({color:0xf4f3ef,metalness:0,roughness:.18,clearcoat:1,clearcoatRoughness:.05,side:2});
const rubber=new T.MeshPhysicalMaterial({color:0xb3261e,metalness:0,roughness:.38,clearcoat:.35,clearcoatRoughness:.35,side:2}),wood=new T.MeshPhysicalMaterial({color:0xb9824a,metalness:0,roughness:.5,clearcoat:.4,clearcoatRoughness:.3});

const root=new T.Group();s.add(root);let g=root,trim;
const add=(geo,mat,x=0,y=0,z=0,f)=>{const m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;if(f)f(m);g.add(m);return m;};
const lathe=(p,n=160)=>new T.LatheGeometry(p.map(a=>new T.Vector2(...a)),n);
const smooth=(p,n=90)=>new T.SplineCurve(p.map(a=>new T.Vector2(...a))).getPoints(n).map(v=>[Math.max(0,v.x),v.y]);
function stand(m,m2){ // three legs; only the middle one reaches the base
  const R=.235,cap=(x,top,len)=>add(new T.CapsuleGeometry(R,len-2*R,24,64),m,x,top-len/2,0);
  cap(-.72,2.05,1.35);cap(.72,2.05,1.35);cap(0,2.05,2.08);
  add(new T.CylinderGeometry(.62,.7,.07,96),m2,0,.035);
  add(lathe(smooth([[0,1.8],[.6,1.82],[1.02,1.93],[1.12,2.02],[1.06,2.1],[.8,2.09],[.5,2.0],[0,1.97]],120)),m,0,.02,0,k=>k.scale.z=.62);
}
function ball(m,m2,y,rot,x=0,z=0,k=1,yaw=.28,pitch=-.12){
  const L=1.02,b=.6,B=new T.Group();
  const prof=Array.from({length:81},(_,i)=>{const t=-1+i/40;return[b*Math.pow(1-t*t,.72),t*L];});
  const b0=new T.Mesh(lathe(prof),m);B.add(b0);
  const surf=t=>b*Math.pow(1-t*t,.72);
  for(const t of[-.56,.56]){const q=new T.Mesh(new T.TorusGeometry(surf(t)+.002,.028,20,120),m2);q.rotation.x=Math.PI/2;q.position.y=t*L;B.add(q);}
  const front=.0;const seam=new T.CatmullRomCurve3(Array.from({length:21},(_,i)=>{const t=-.34+.034*i;return new T.Vector3(0,t*L,surf(t)+.012);}));
  B.add(new T.Mesh(new T.TubeGeometry(seam,60,.022,12),m2));
  for(let i=0;i<6;i++){const t=-.26+i*.104,c=new T.Mesh(new T.CapsuleGeometry(.024,.17,8,16),m2);c.rotation.z=Math.PI/2;c.position.set(0,t*L,surf(t)+.014);B.add(c);}
  B.traverse(o=>{o.castShadow=o.receiveShadow=true});B.rotation.set(pitch,yaw,rot);B.position.set(x,y,z);B.scale.setScalar(k);g.add(B);
}

function build(K){
  root.traverse(o=>{if(o.geometry)o.geometry.dispose();});root.clear();g=root;
// base: every trophy has the same one. Top at y=0.
add(new RoundedBoxGeometry(2.5,.62,1.7,8,.05),black,0,-.33);add(new RoundedBoxGeometry(2.86,.2,2.04,8,.05),black,0,-.74);
trim=m=>{add(new RoundedBoxGeometry(2.56,.05,1.76,4,.02),m,0,-.625);g=new T.Group();root.add(g);};
if(K==='gold'){trim(gold);stand(gold,goldS);ball(gold,goldS,2.72,1.27);}
if(K==='silver'){trim(silver);stand(silver,silverS);ball(silver,silverS,.38,1.45,.62,.5,.6,-.35,-.25);}
if(K==='bronze'){trim(bronze);
  add(new T.CylinderGeometry(.74,.82,.09,96),bronzeS,0,.045);
  add(lathe(smooth([[0,.08],[.6,.09],[.56,.3],[.5,.75],[.56,1.2],[.63,1.48],[.5,1.72],[.22,1.8],[.17,1.9],[.17,2.0],[0,2.0]],140)),bronze,0,0,0,m=>m.scale.z=.66);
  add(new T.SphereGeometry(.36,96,64),bronze,.07,2.3,0.02,m=>{m.scale.set(.92,1.1,.95);m.rotation.z=-.24;});
  for(const d of[-1,1]){const arm=new T.CatmullRomCurve3([[.4,1.5,0],[.68,1.36,.02],[.84,1.02,.08],[.93,.88,.16],[1.05,.99,.25],[1.16,1.28,.31],[1.2,1.44,.33]].map(([x,y,z])=>new T.Vector3(d*x,y,z)),false,'centripetal');
    add(new T.TubeGeometry(arm,160,.145,40),bronze);add(new T.SphereGeometry(.2,48,32),bronze,d*.43,1.53,0);add(new T.SphereGeometry(.145,40,28),bronze,d*1.2,1.44,.33);
    const h=new T.Group(),put=(geo,x,y,z,rx,ry,rz)=>{const m=new T.Mesh(geo,bronze);m.position.set(d*x,y,z);m.rotation.set(rx,d*ry,d*rz);m.castShadow=m.receiveShadow=true;h.add(m);return m;};
    put(new T.SphereGeometry(.2,48,32),.1,0,0,0,0,0).scale.set(1.05,.42,.95);
    [-.33,-.11,.11,.33].forEach((a,i)=>put(new T.CapsuleGeometry(.05,[.2,.25,.25,.18][i],10,24),.34,.045,a*.42,0,-a*.6,Math.PI/2+.16));
    put(new T.CapsuleGeometry(.052,.16,10,24),.06,.1,.17,.7,0,-.35);
    h.position.set(d*1.24,1.56,.34);h.rotation.z=d*.2;g.add(h);}
}
if(K==='toilet'){trim(gold);
  const z=.18;
  add(lathe([...smooth([[.5,0],[.5,.06],[.4,.16],[.34,.42],[.42,.68],[.72,.95],[.86,1.18],[.88,1.3]],100),[.88,1.34],[.72,1.34],...smooth([[.72,1.3],[.62,1.08],[.36,.86],[0,.8]],40)]),porc,0,0,z,m=>m.scale.z=1.14);
  add(new T.CircleGeometry(.63,80),new T.MeshPhysicalMaterial({color:0x5fb4dc,roughness:.03,metalness:0,clearcoat:1}),0,1.1,z,m=>{m.rotation.x=-Math.PI/2;m.scale.y=1.14;});
  add(new T.TorusGeometry(.79,.1,32,140),gold,0,1.39,z,m=>{m.rotation.x=Math.PI/2;m.scale.set(1,1.14,.62);});
  add(new RoundedBoxGeometry(1.62,1.12,.52,10,.12),porc,0,2.08,-.92);add(new RoundedBoxGeometry(1.76,.16,.64,8,.07),porc,0,2.7,-.92);
  add(new RoundedBoxGeometry(1.0,.5,.5,8,.1),porc,0,1.3,-.86);
  add(new T.CylinderGeometry(.05,.05,.14,32),gold,-.55,2.36,-.62,m=>m.rotation.x=Math.PI/2);add(new T.CapsuleGeometry(.045,.24,10,24),gold,-.43,2.34,-.55,m=>m.rotation.z=Math.PI/2+.12);
  g.rotation.y=-.42;
}
if(K==='last'){trim(M(0x77706a,{roughness:.5}));
  add(lathe([...smooth([[.78,0],[.8,.06],[.76,.16],[.72,.2]],20),...smooth([[.72,.2],[.74,.42],[.62,.68],[.4,.84],[.22,.9],[.2,1.04],[.17,1.1],[0,1.1]],90)]),rubber);
  add(new T.TorusGeometry(.77,.055,24,140),rubber,0,.07,0,m=>m.rotation.x=Math.PI/2);
  const c=new T.CatmullRomCurve3([[0,.9,0],[0,1.4,0],[.03,1.95,0],[.2,2.42,.02],[.56,2.68,.05],[.94,2.58,.08],[1.13,2.24,.1],[1.17,1.94,.11]].map(a=>new T.Vector3(...a)),false,'centripetal');
  add(new T.TubeGeometry(c,240,.105,40),wood);add(new T.SphereGeometry(.125,40,32),wood,1.17,1.92,.11);
}
}
const cam=new T.PerspectiveCamera(22,9/11,.1,60);cam.position.set(0,2.55,12.2);cam.lookAt(0,1.2,0);

// The winner's name and year, printed on the front of the base.
const INK={gold:'#F0C04A',silver:'#D5D9DE',bronze:'#E09A62',toilet:'#F0C04A',last:'#B9B2AB'};
const cv=document.createElement('canvas');cv.width=2048;cv.height=512;
const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=r.capabilities.getMaxAnisotropy();
const print=new T.MeshBasicMaterial({map:tex,transparent:true,toneMapped:false,depthWrite:false});
const U=2048/2.48, W1=2.5/.665; // texture pixels per unit; units per picture width
function write(name,year,ink){
  const c=cv.getContext('2d'),w=W1*U;c.clearRect(0,0,2048,512);c.fillStyle=ink;c.textAlign='center';c.textBaseline='middle';
  c.font=`700 ${w*.064}px BG`;c.fillText(String(name).toUpperCase(),1024,256-w*.023,2300);
  c.font=`600 ${w*.04}px IN`;c.fillText(String(year),1024,256+w*.038,2300);tex.needsUpdate=true;
}

let turn=0,speed=0,held=false,raf=0,last=0,still=false,fade=1,cur={},scale=1,spun=false;
let tx=0,ty=0,ex=0,ey=0; // how far the phone is tilted, and how far the lights have followed
function size(){
  const w=innerWidth,h=innerHeight;if(!w||!h)return;
  r.setPixelRatio(Math.min(devicePixelRatio||1,3));r.setSize(w,h);
  const W=w/(1+2*PAD),H=h/(1+2*PAD);cam.setViewOffset(W,H,-W*PAD,-H*PAD,w,h);scale=360/(W*1.5);
}
const draw=()=>{root.rotation.y=turn*Math.PI/180;print.opacity=fade;s.environmentRotation.set(ey,ex,0);r.render(s,cam);};
// Let go and it slows down softly to the nearest front, like a heavy thing on a bearing.
const PULL=3.1;let goal=0;
function frame(now){
  raf=0;const dt=Math.min(.034,(now-last)/1000||.016);last=now;let more=false;
  if(!held&&(turn!==goal||speed)){
    for(let i=0;i<4;i++){const h=dt/4;speed+=(-PULL*PULL*(turn-goal)-2*PULL*speed)*h;turn+=speed*h;}
    // The app's small vibration, when it looks stopped (the last few degrees take another half second or more).
    if(spun&&Math.abs(turn-goal)<3.5&&Math.abs(speed)<18){spun=false;say({t:'settled'});}
    if(Math.abs(turn-goal)<.03&&Math.abs(speed)<.3){turn=goal=0;speed=0;}else more=true;
  }
  if(Math.abs(tx-ex)+Math.abs(ty-ey)>.0015){const k=1-Math.exp(-dt*9);ex+=(tx-ex)*k;ey+=(ty-ey)*k;more=true;}
  if(fade<1){fade=Math.min(1,fade+dt/.3);more=true;}
  draw();if(more)go();
}
const go=()=>{if(!raf){raf=requestAnimationFrame(frame);}};
const wake=()=>{if(!raf){last=performance.now();go();}};
function release(){
  held=false;spun=Math.abs(turn)>8;if(still){speed=0;goal=Math.round(turn/360)*360;turn=goal=0;return wake();}
  speed=Math.max(-1600,Math.min(1600,speed));goal=Math.round((turn+speed/PULL)/360)*360;wake();
}

let px=0,trail=[];
const el=r.domElement;
el.addEventListener('pointerdown',e=>{if(!e.isPrimary)return;held=true;speed=0;px=e.clientX;trail=[[e.timeStamp,px]];try{el.setPointerCapture(e.pointerId);}catch(_){}});
el.addEventListener('pointermove',e=>{if(!held||!e.isPrimary)return;turn+=(e.clientX-px)*scale;px=e.clientX;trail.push([e.timeStamp,px]);while(trail.length>2&&e.timeStamp-trail[0][0]>90)trail.shift();wake();});
const up=e=>{if(!held||!e.isPrimary)return;const a=trail[0],dt=(e.timeStamp-a[0])/1000;speed=dt>.012&&e.timeStamp-trail[trail.length-1][0]<60?(px-a[1])/dt*scale:0;release();};
el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);
addEventListener('resize',()=>{size();wake();});

window.show=o=>{
  cur=o;still=!!o.still;build(o.art);
  const p=new T.Mesh(new T.PlaneGeometry(2.48,2.48/4),print);p.position.set(0,-.318,.853);root.add(p);
  write(o.name,o.year,INK[o.art]);fade=1;held=spun=false;speed=0;goal=0;turn=0;draw();
  if(o.intro&&!still){turn=-360;speed=PULL*360;}
  // Two frames, so it's really on screen before the app hides the still picture.
  let told=false;const tell=()=>{if(told||cur!==o)return;told=true;say({t:'shown',id:o.id});wake();};
  requestAnimationFrame(()=>requestAnimationFrame(tell));setTimeout(tell,250);
};
// The app sends how the phone is tilted (-1 to 1 each way): the studio lights stay put as it moves, so the
// shine slides across the metal.
window.tilt=(x,y)=>{const c=v=>Math.max(-.6,Math.min(.6,v));tx=c(x*1.5);ty=c(y*1.1);wake();};
window.engrave=(name,year)=>{write(name,year,INK[cur.art]);fade=0;wake();};
window.addEventListener('message',e=>{try{const m=typeof e.data==='string'?JSON.parse(e.data):e.data;if(m&&m.call)window[m.call](...m.args);}catch(_){}});
el.addEventListener('webglcontextlost',()=>say({t:'failed'}));
size();
Promise.all([document.fonts.load('700 40px BG','A1'),document.fonts.load('600 40px IN','A1')]).catch(()=>{}).then(()=>say({t:'ready'}));
