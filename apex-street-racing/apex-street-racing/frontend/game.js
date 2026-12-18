'use strict';
const $=id=>document.getElementById(id),clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),rnd=(a,b)=>a+Math.random()*(b-a),PI=Math.PI;
const S=120,R=12,N=6,LIM=N*S+20,COAST_X=LIM+500;
const CARS=[
{id:'vx',name:'Viper VX-9',acc:22,top:62,grip:6.5,brake:42,nit:80,cost:0,color:'#e8231a'},
{id:'ky',name:'Kyro GT',acc:25,top:57,grip:7.5,brake:46,nit:70,cost:0,color:'#2a6df4'},
{id:'sr',name:'Solace R',acc:20,top:69,grip:5.5,brake:38,nit:100,cost:3000,color:'#f2b705'},
{id:'nv',name:'Nova Drift',acc:24,top:60,grip:4.6,brake:40,nit:90,cost:4500,color:'#9b30ff'},
{id:'hz',name:'Haze Apex',acc:28,top:73,grip:6,brake:48,nit:120,cost:8000,color:'#18c7a0'}];
const MODES={free:'Free Roam',circuit:'Circuit Race',sprint:'Sprint Race',trial:'Time Trial',police:'Police Chase',drag:'Drag Race',drift:'Skill: Drift & Near-Miss'};
let profile={name:'Racer',missions:{},credits:1500,unlocked:['vx','ky'],car:'vx',paint:{},rim:'#c9ccd4',up:{eng:0,nit:0,han:0}};
let cfg=Object.assign({v:4,master:.7,music:.4,sfx:.8,env:.6,mute:false,time:'preset',shadows:true,weather:'clear',preset:'medium',scale:.9,traffic:18,fps:true,diff:'normal',damage:'missions',destruct:'standard'},JSON.parse(localStorage.getItem('apexcfg4')||'{}'));
const keys={};let state='loading',curMode='free',camMode=0,tod=12,paused=false,time=0,camAng=0,orbit=0,settingsBack='menu';
const fail=m=>{$('ltxt').textContent='ERROR: '+m;$('ltxt').style.color='#f55';$('lretry').style.display='';};
window.onerror=(m,s,l)=>{if(state==='loading')fail(m+' ('+l+')');else recover(m+' ('+l+')');};addEventListener('unhandledrejection',e=>{if(state!=='loading')recover('Async error: '+(e.reason&&e.reason.message||e.reason));});
if(!window.THREE){fail('three.js failed to load (internet needed for cdnjs)');throw 0;}
let renderer;try{renderer=new THREE.WebGLRenderer({canvas:$('c'),antialias:true,powerPreference:'high-performance'});}catch(e){fail('WebGL unavailable');throw e;}
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.shadowMap.enabled=true;renderer.outputEncoding=THREE.sRGBEncoding;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.9;
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(65,1,.1,900);
scene.background=new THREE.Color(0x86b8ee);scene.fog=new THREE.Fog(0x86b8ee,60,450);
const hemi=new THREE.HemisphereLight(0xbfd8ff,0x303030,.8),sun=new THREE.DirectionalLight(0xffffff,1);scene.add(hemi,sun,sun.target);
sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-70,right:70,top:70,bottom:-70,near:1,far:400});
const head=new THREE.SpotLight(0xfff2d0,0,120,.55,.5);scene.add(head,head.target);
function resize(){renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();}addEventListener('resize',resize);resize();
// ---------- districts / world ----------
const solid=(x,z)=>{if(x>LIM&&x<COAST_X&&Math.abs(z-N*S)<R+3)return false;if(Math.abs(x)>LIM||Math.abs(z)>LIM)return true;const dx=Math.abs(x-Math.round(x/S)*S),dz=Math.abs(z-Math.round(z/S)*S);return dx>R+4&&dz>R+4;};
const solidR=(x,z)=>solid(x+2,z)||solid(x-2,z)||solid(x,z+2)||solid(x,z-2);
const mats={};let nightMats=[],roadMat;const neonPts=[],nL=[0,1,2].map(()=>{const l=new THREE.PointLight(0xffffff,0,55,2);scene.add(l);return l;});
function cvs(w,h,f){const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'));const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.encoding=THREE.sRGBEncoding;return t;}
function buildWorld(){
 const g=new THREE.Mesh(new THREE.PlaneGeometry(3000,3000).rotateX(-PI/2),new THREE.MeshStandardMaterial({color:0x35502f}));g.position.y=-.05;g.receiveShadow=true;scene.add(g);
 const city=new THREE.Mesh(new THREE.PlaneGeometry(2*LIM,2*LIM).rotateX(-PI/2),new THREE.MeshStandardMaterial({color:0x5a5d63}));city.position.y=0;city.receiveShadow=true;scene.add(city);
 const rt=cvs(128,64,c=>{c.fillStyle='#2b2d33';c.fillRect(0,0,128,64);c.fillStyle='#ddd';c.fillRect(0,2,128,2);c.fillRect(0,60,128,2);c.fillStyle='#e8b820';c.fillRect(0,30,64,3);c.fillStyle='#555';c.fillRect(0,20,128,1);c.fillRect(0,43,128,1);});
 roadMat=new THREE.MeshStandardMaterial({map:rt,roughness:.9,metalness:.05});
 for(let k=-N;k<=N;k++){const L=2*LIM,gm=new THREE.PlaneGeometry(L,2*R).rotateX(-PI/2);
  const a=new THREE.Mesh(gm,roadMat);a.position.set(0,.02,k*S);a.receiveShadow=true;scene.add(a);
  const b=new THREE.Mesh(gm,roadMat);b.rotation.y=PI/2;b.position.set(k*S,.03,0);b.receiveShadow=true;scene.add(b);}
 rt.repeat.set(2*LIM/40,1);
 // ---- modular buildings: merged per-district geometry, per-face UVs, PBR-ish maps ----
 const M=new THREE.Matrix4(),Y0=.18,bg=new THREE.BoxGeometry(1,1,1);
 const T=c=>{const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;t.encoding=THREE.sRGBEncoding;return t;};
 function facade(kind){const mkc=()=>{const c=document.createElement('canvas');c.width=c.height=256;return c;},cd=mkc(),ce=mkc(),cb=mkc(),d=cd.getContext('2d'),e=ce.getContext('2d'),b=cb.getContext('2d');
  d.fillStyle={glass:'#27344d',apart:'#cdbb9f',ind:'#8a6a52'}[kind];d.fillRect(0,0,256,256);e.fillStyle='#000';e.fillRect(0,0,256,256);b.fillStyle='#b4b4b4';b.fillRect(0,0,256,256);
  if(kind==='ind')for(let x=0;x<256;x+=8){d.fillStyle='rgba(0,0,0,'+rnd(.1,.2)+')';d.fillRect(x,0,3,256);b.fillStyle='#707070';b.fillRect(x,0,3,256);}
  const pal=['#ffd9a0','#ffe9c4','#cfe6ff','#ffb870'];
  for(let r=0;r<2;r++)for(let c=0;c<4;c++){const x=c*64,y=r*128,gl=kind==='glass',ww=gl?56:42,wh=gl?100:70,wx=x+(64-ww)/2,wy=y+(gl?10:20);
   if(kind==='ind'&&Math.random()<.6)continue;const lit=Math.random()<(gl?.5:.42);
   b.fillStyle='#fff';b.fillRect(wx-3,wy-3,ww+6,wh+6);b.fillStyle='#303030';b.fillRect(wx,wy,ww,wh);d.fillStyle='#14171d';d.fillRect(wx-3,wy-3,ww+6,wh+6);
   if(lit){const col=pal[Math.floor(rnd(0,4))];d.globalAlpha=.55;d.fillStyle=col;d.fillRect(wx,wy,ww,wh);d.globalAlpha=1;e.fillStyle=col;e.fillRect(wx,wy,ww,wh);
    e.fillStyle='#000';e.fillRect(wx+4,wy+wh-20,ww*.5,16);e.fillRect(wx+ww-14,wy+wh-34,8,30);
    if(Math.random()<.5){e.fillStyle='rgba(0,0,0,.45)';for(let s=0;s<ww;s+=6)e.fillRect(wx+s,wy,3,wh*.7);}
    d.globalAlpha=.4;d.fillStyle='#000';d.fillRect(wx+4,wy+wh-20,ww*.5,16);d.globalAlpha=1;}
   else{const g=d.createLinearGradient(0,wy,0,wy+wh);g.addColorStop(0,'#4d6f9a');g.addColorStop(1,'#141c28');d.fillStyle=g;d.fillRect(wx,wy,ww,wh);}
   if(gl){d.fillStyle='#10151f';d.fillRect(x,y+118,64,10);b.fillStyle='#ddd';b.fillRect(x,y+118,64,10);}
   if(kind==='apart'){d.fillStyle='#8c8c8c';d.fillRect(x+3,wy+wh+2,58,6);b.fillStyle='#fff';b.fillRect(x+3,wy+wh+2,58,6);}}
  for(let i=0;i<16;i++){d.fillStyle='rgba(25,18,12,'+rnd(.04,.12)+')';d.fillRect(rnd(0,256),rnd(0,128),rnd(2,6),rnd(60,200));}
  for(let i=0;i<5;i++){d.strokeStyle='rgba(0,0,0,.25)';d.beginPath();let px=rnd(0,256),py=rnd(0,256);d.moveTo(px,py);for(let s=0;s<5;s++){px+=rnd(-8,8);py+=rnd(4,12);d.lineTo(px,py);}d.stroke();}
  return{map:T(cd),emi:T(ce),bump:T(cb)};}
 const shopT=(()=>{const mkc=()=>{const c=document.createElement('canvas');c.width=256;c.height=64;return c;},cd=mkc(),ce=mkc(),d=cd.getContext('2d'),e=ce.getContext('2d');d.fillStyle='#2a2a2e';d.fillRect(0,0,256,64);e.fillStyle='#000';e.fillRect(0,0,256,64);
  for(let i=0;i<2;i++){const x=i*128+6,col=['#ffd9a0','#ff9ad0','#9ad8ff','#ffe9c4'][Math.floor(rnd(0,4))];d.fillStyle='#0d1118';d.fillRect(x,14,116,46);e.fillStyle=col;e.fillRect(x+3,17,110,40);e.fillStyle='#000';for(let s=0;s<4;s++)e.fillRect(x+10+s*26,34,14,22);d.fillStyle=col;d.fillRect(x,2,116,9);e.fillRect(x,2,116,9);}
  return{map:T(cd),emi:T(ce)};})();
 const K={glass:facade('glass'),apart:facade('apart'),ind:facade('ind')},MB={},LB={glass:[],apart:[],ind:[]},LT=[],LS=[],LW=[];
 for(const k in K)MB[k]=new THREE.MeshStandardMaterial({map:K[k].map,emissiveMap:K[k].emi,emissive:0xffffff,emissiveIntensity:.1,bumpMap:K[k].bump,bumpScale:2,roughness:k==='glass'?.25:.7,metalness:k==='glass'?.6:.05,vertexColors:true});
 const trimM=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.85,metalness:.1}),swM=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.95}),shopM=new THREE.MeshStandardMaterial({map:shopT.map,emissiveMap:shopT.emi,emissive:0xffffff,emissiveIntensity:.15,roughness:.3,metalness:.3,vertexColors:true});
 nightMats.push(...Object.values(MB),shopM);
 function box(L,cx,cy,cz,w,h,d,tw,th,col){const g=new THREE.BoxGeometry(w,h,d),n=g.attributes.normal,uv=g.attributes.uv;for(let i=0;i<uv.count;i++){const nx=Math.abs(n.getX(i)),ny=Math.abs(n.getY(i));if(ny>.5)continue;uv.setXY(i,uv.getX(i)*(nx>.5?d:w)/tw,uv.getY(i)*h/th);}g.translate(cx,cy,cz);L.push([g,col]);}
 function cyl(L,x,y,z,rt,rb,hh,col){L.push([new THREE.CylinderGeometry(rt,rb,hh,8).translate(x,y,z),col]);}
 function merge(L){let n=0;for(const[g]of L)n+=g.attributes.position.count;const A=new Float32Array(n*3),B=new Float32Array(n*3),U=new Float32Array(n*2),C=new Float32Array(n*3),I=[];let o=0;
  for(const[g,c]of L){const p=g.attributes.position;A.set(p.array,o*3);B.set(g.attributes.normal.array,o*3);U.set(g.attributes.uv.array,o*2);for(let i=0;i<p.count;i++)C.set(c,(o+i)*3);for(const i of g.index.array)I.push(i+o);o+=p.count;g.dispose();}
  const G_=new THREE.BufferGeometry();G_.setAttribute('position',new THREE.BufferAttribute(A,3));G_.setAttribute('normal',new THREE.BufferAttribute(B,3));G_.setAttribute('uv',new THREE.BufferAttribute(U,2));G_.setAttribute('color',new THREE.BufferAttribute(C,3));G_.setIndex(I);return G_;}
 const neon=[];
 function building(kind,x,z,w,h,t,d,ind){const tr=[.55,.55,.58];
  box(LB[kind],x,Y0+h/2,z,w,h,w,16,8,t);box(LS,x,Y0+2.25,z,w+.5,4.5,w+.5,16,4.5,[1,1,1]);box(LT,x,Y0+h+.4,z,w+1.2,.8,w+1.2,4,4,tr);
  for(const sx of[-1,1])for(const sz of[-1,1])box(LT,x+sx*w/2,Y0+h/2,z+sz*w/2,1.2,h,1.2,4,4,[.6,.6,.62]);
  box(LT,x,Y0+4.9,z+w/2+1.6,8,.35,3.2,4,4,[.4,.4,.42]);box(LT,x,Y0+1.6,z+w/2+.4,2.6,3.2,.3,4,4,[.05,.05,.07]);
  const ry=Y0+h+.8,n=1+Math.floor(rnd(0,3));for(let k=0;k<n;k++)box(LT,x+rnd(-w/3,w/3),ry+.7,z+rnd(-w/3,w/3),3,1.4,2.2,4,4,[.5,.5,.52]);
  if(kind==='apart'&&!ind&&Math.random()<.5)cyl(LT,x+rnd(-w/4,w/4),ry+2.4,z+rnd(-w/4,w/4),1.5,1.5,3.5,[.4,.3,.25]);
  if(kind==='glass'){if(h>90){box(LB.glass,x,Y0+h+.8+h*.12,z,w*.65,h*.24,w*.65,16,8,t);cyl(LT,x,Y0+h*1.24+8,z,.2,.2,16,[.8,.1,.1]);}else cyl(LT,x+w/4,ry+6,z,.15,.15,12,[.7,.7,.7]);}
  if(ind){cyl(LT,x+w/3,ry+14,z+w/3,1.4,1.6,28,[.45,.25,.18]);box(LT,x,Y0+2.5,z-w/2-.3,8,5,.3,4,4,[.25,.27,.3]);}
  if(kind==='apart'&&d>=2.5&&Math.random()<.5){const H=Math.min(h,40);for(let y=6;y<H;y+=4)box(LT,x+w/2+1.1,Y0+y,z-w/4,1.8,.12,5,4,4,[.12,.12,.12]);box(LT,x+w/2+1.95,Y0+H/2,z-w/4,.1,H,5,4,4,[.12,.12,.12]);}
  if(d<2.5&&Math.random()<.5){const c=[0xff2aa0,0x20e0ff,0xff8a00][neon.length%3];neon.push({x:x,y:Y0+h*.6,z:z+w/2+1.2,c});}}
 for(let i=-N;i<N;i++)for(let j=-N;j<N;j++){const cx=(i+.5)*S,cz=(j+.5)*S,d=Math.max(Math.abs(i+.5),Math.abs(j+.5)),ind=i>=3&&j<=-3,kind=ind?'ind':d<2.5?'glass':'apart',hr=ind?[8,16]:d<2.5?[50,140]:d<4.5?[18,50]:[5,11];
  const tint=ind?[1,.78,.65]:d<2.5?[.75,.88,1]:d<4.5?[1,.92,.8]:[1,.97,.9+rnd(0,.1)];box(LW,cx,Y0/2,cz,S-2*R,Y0,S-2*R,8,8,[.42,.42,.44]);
  for(const[ox,oz]of[[-21,-21],[21,-21],[-21,21],[21,21]]){const w=ind?40:36+Math.floor(rnd(0,3))*1.5;building(kind,cx+ox,cz+oz,w,rnd(...hr),tint,d,ind);}}
 for(let v=0;v<6;v++)building('apart',LIM+70+v*75,N*S-50,28,rnd(12,22),[1,.98,.9],3,false);
 const mk=(L,mat)=>{if(!L.length)return;const m=new THREE.Mesh(merge(L),mat);m.castShadow=m.receiveShadow=true;scene.add(m);};
 for(const k in LB)mk(LB[k],MB[k]);mk(LT,trimM);mk(LS,shopM);mk(LW,swM);
 const ng=new THREE.InstancedMesh(bg,new THREE.MeshBasicMaterial(),neon.length);neon.forEach((n,k)=>{M.makeScale(16,4,.4).setPosition(n.x,n.y,n.z);ng.setMatrixAt(k,M);ng.setColorAt(k,new THREE.Color(n.c));neonPts.push(n);});scene.add(ng);
 // crosswalks + manholes
 const cw=[];for(let i=-N;i<=N;i++)for(let j=-N;j<=N;j++){const X=i*S,Z=j*S;for(let s=-3;s<=3;s++){const o=s*3.4;cw.push([X+o,Z-R-3,0],[X+o,Z+R+3,0],[X-R-3,Z+o,1],[X+R+3,Z+o,1]);}}
 const cwm=new THREE.InstancedMesh(bg,new THREE.MeshStandardMaterial({color:0xdddddd,roughness:.8}),cw.length);cw.forEach((p,k)=>{M.makeScale(p[2]?4:.9,.02,p[2]?.9:4).setPosition(p[0],.05,p[1]);cwm.setMatrixAt(k,M);});scene.add(cwm);
 const mh=new THREE.InstancedMesh(new THREE.CylinderGeometry(.55,.55,.03,12),new THREE.MeshStandardMaterial({color:0x1a1a1a,metalness:.6,roughness:.5}),120);
 for(let k=0;k<120;k++){const l=Math.floor(rnd(-N,N+1))*S+rnd(-8,8),a=rnd(-LIM+30,LIM-30);if(k%2)M.makeTranslation(a,.06,l);else M.makeTranslation(l,.06,a);mh.setMatrixAt(k,M);}scene.add(mh);
 // street lights at intersection corners
 const pts=[];for(let i=-N;i<=N;i++)for(let j=-N;j<=N;j++)for(const[a,b]of[[1,1],[-1,-1]])pts.push([i*S+a*(R+1),j*S+b*(R+1)]);
 const pole=new THREE.InstancedMesh(new THREE.CylinderGeometry(.2,.25,9,6).translate(0,4.5,0),new THREE.MeshStandardMaterial({color:0x333}),pts.length);
 const lamp=new THREE.InstancedMesh(new THREE.BoxGeometry(1.8,.4,.8).translate(0,9.2,0),new THREE.MeshStandardMaterial({color:0xffe9b0,emissive:0xffcc66,emissiveIntensity:.1}),pts.length);nightMats.push(lamp.material);
 pts.forEach((p,k)=>{M.makeTranslation(p[0],0,p[1]);pole.setMatrixAt(k,M);lamp.setMatrixAt(k,M);});scene.add(pole,lamp);
 // trees in outer suburb sidewalks
 const trees=[];for(let k=-N;k<N;k++)for(let m=0;m<2;m++){const a=(k+.5)*S;trees.push([a,-N*S+R+5],[a,N*S-R-5],[-N*S+R+5,a],[N*S-R-5,a]);}
 const tr=new THREE.InstancedMesh(new THREE.ConeGeometry(3,9,6).translate(0,5,0),new THREE.MeshStandardMaterial({color:0x2a6b34}),trees.length);trees.forEach((p,k)=>{M.makeTranslation(p[0],0,p[1]);tr.setMatrixAt(k,M);});scene.add(tr);
 // concrete barriers
 for(let k=-N;k<=N;k++){} }
// event markers
const EV=[{mode:'circuit',x:-2*S,z:0,c:0xff8a00},{mode:'sprint',x:0,z:-3*S,c:0x20e0ff},{mode:'trial',x:3*S,z:0,c:0x40ff60},{mode:'police',x:0,z:3*S,c:0xff2a2a},{mode:'drag',x:-5*S,z:4*S,c:0xffe030},{mode:'drift',x:4*S,z:-2*S,c:0xb060ff},{mode:'garage',x:S,z:S,c:0xff2aa0}];
const markerGrp=new THREE.Group();scene.add(markerGrp);
function label(t){const c=document.createElement('canvas');c.width=256;c.height=64;const g=c.getContext('2d');g.fillStyle='#000a';g.fillRect(0,0,256,64);g.fillStyle='#fff';g.font='bold 30px sans-serif';g.textAlign='center';g.fillText(t,128,42);const s=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),fog:false}));s.scale.set(18,4.5,1);return s;}
function buildMarkers(){for(const m of MISSIONS)if(!EV.find(e=>e.mid===m.id))EV.push({mode:'mission',mid:m.id,label:'MISSION '+m.id,x:m.loc.x,z:m.loc.z,c:0xffd23a});for(const e of EV){const m=new THREE.Mesh(new THREE.CylinderGeometry(6,6,40,20,1,true),new THREE.MeshBasicMaterial({color:e.c,transparent:true,opacity:.35,side:THREE.DoubleSide,depthWrite:false}));m.position.set(e.x,20,e.z);markerGrp.add(m);
 const l=label(e.label||(e.mode==='garage'?'GARAGE':MODES[e.mode].toUpperCase()));l.position.set(e.x,16,e.z);markerGrp.add(l);}}
// ---------- cars ----------
const bodyG=new THREE.BoxGeometry(1.9,.6,4.3),cabG=new THREE.BoxGeometry(1.6,.5,2),wheelG=new THREE.CylinderGeometry(.36,.36,.3,14).rotateZ(PI/2),rimG=new THREE.CylinderGeometry(.2,.2,.32,8).rotateZ(PI/2);
const glass=new THREE.MeshStandardMaterial({color:0x111822,metalness:.9,roughness:.1}),tyre=new THREE.MeshStandardMaterial({color:0x111111});
function makeCar(color,rim,kind){const g=new THREE.Group(),body=new THREE.Group();g.add(body);
 const bm=new THREE.MeshStandardMaterial({color,metalness:.7,roughness:.25});const b=new THREE.Mesh(kind==='player'?new THREE.BoxGeometry(1.9,.6,4.3,6,2,10):bodyG,bm);b.position.y=.55;b.castShadow=true;
 const gmat=kind==='player'?glass.clone():glass,cab=new THREE.Mesh(cabG,gmat);cab.position.set(0,1.05,-.2);body.add(b,cab);
 const hl=new THREE.MeshBasicMaterial({color:0xfff5d0}),tl=new THREE.MeshStandardMaterial({color:0x550000,emissive:0xff1010,emissiveIntensity:.6});
 const hls=[],tls=[];for(const s of[-.65,.65]){const h=new THREE.Mesh(new THREE.BoxGeometry(.45,.15,.1),hl);h.position.set(s,.6,2.16);const t=new THREE.Mesh(new THREE.BoxGeometry(.5,.15,.1),tl);t.position.set(s,.65,-2.16);body.add(h,t);hls.push(h);tls.push(t);}
 const spoil=new THREE.Mesh(new THREE.BoxGeometry(1.7,.08,.5),bm);spoil.position.set(0,1.05,-2);if(kind!=='lite')body.add(spoil);
 const wheels=[];for(const[x,z]of[[-.95,1.4],[.95,1.4],[-.95,-1.4],[.95,-1.4]]){const p=new THREE.Group();p.position.set(x,.36,z);const w=new THREE.Mesh(wheelG,tyre),r=new THREE.Mesh(rimG,new THREE.MeshStandardMaterial({color:rim,metalness:.9,roughness:.2}));if(kind!=='lite')w.add(r);p.add(w);g.add(p);wheels.push({p,w,front:z>0});}
 let lights=null;if(kind==='police'){const a=new THREE.MeshBasicMaterial({color:0xff0000}),c=new THREE.MeshBasicMaterial({color:0x2060ff});const l1=new THREE.Mesh(new THREE.BoxGeometry(.6,.2,.3),a),l2=new THREE.Mesh(new THREE.BoxGeometry(.6,.2,.3),c);l1.position.set(-.4,1.4,0);l2.position.set(.4,1.4,0);body.add(l1,l2);lights=[l1,l2];}
 g.userData={body,wheels,tl,lights,bm,b,cab,hls,tls,gm:gmat};return g;}
const carColor=()=>profile.paint[profile.car]||CARS.find(c=>c.id===profile.car).color;
const P={hp:100,dead:false,imp:0,sev:0,zn:{f:0,r:0,s:0},x:0,z:4,h:PI/2,vx:0,vz:0,nit:80,nitMax:80,mesh:null,bump:0,a:0,steer:0,slip:0,sp:0};
function rebuildPlayer(){if(P.mesh)scene.remove(P.mesh);P.mesh=makeCar(carColor(),profile.rim,'player');scene.add(P.mesh);P.nitMax=stats().nit;P.nit=Math.min(P.nit,P.nitMax);}
function stats(){const c=CARS.find(x=>x.id===profile.car),u=profile.up;const pf=P.hp>=60?1:.55+.45*Math.max(0,P.hp)/60;return{acc:c.acc*(1+.08*u.eng)*pf,top:c.top*(1+.03*u.eng)*pf,grip:c.grip+.6*u.han,brake:c.brake,nit:c.nit*(1+.2*u.nit)};}
// ---------- particles / skids ----------
const pg=new THREE.SphereGeometry(1,6,5),pool=[];
for(let i=0;i<260;i++){const m=new THREE.Mesh(pg,new THREE.MeshBasicMaterial({transparent:true,depthWrite:false}));m.visible=false;m.userData={v:new THREE.Vector3(),l:0,m:1,s:1,g:0,o:1,gr:0};scene.add(m);pool.push(m);}
let pi=0;function emit(x,y,z,vx,vy,vz,col,life,size,g,op,grow){const m=pool[pi++%pool.length],u=m.userData;m.position.set(x,y,z);u.v.set(vx,vy,vz);u.l=u.m=life;u.s=size;u.g=g||0;u.o=op||1;u.gr=grow||0;m.material.color.set(col);m.visible=true;}
function particles(dt){for(const m of pool){if(!m.visible)continue;const u=m.userData;u.l-=dt;if(u.l<=0){m.visible=false;continue;}m.position.addScaledVector(u.v,dt);u.v.y-=u.g*dt;const k=u.l/u.m;m.material.opacity=u.o*k;m.scale.setScalar(u.s*(1+u.gr*(1-k)));}}
const skG=new THREE.PlaneGeometry(.4,1.6).rotateX(-PI/2),skM=new THREE.MeshBasicMaterial({color:0x050505,transparent:true,opacity:.55,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}),sk=[];let ski=0,skT=0;
for(let i=0;i<160;i++){const m=new THREE.Mesh(skG,skM);m.visible=false;scene.add(m);sk.push(m);}
function skid(x,z,h){const m=sk[ski++%160];m.position.set(x,.06,z);m.rotation.y=h;m.visible=true;}
const sparks=(x,z,n)=>{for(let i=0;i<n;i++)emit(x,1,z,rnd(-8,8),rnd(2,9),rnd(-8,8),0xffaa22,.5,.12,25,1);};
// rain
const rainG=new THREE.BufferGeometry(),rp=new Float32Array(1200*6),rx=[];for(let i=0;i<1200;i++)rx.push([rnd(-45,45),rnd(0,25),rnd(-45,45)]);
rainG.setAttribute('position',new THREE.BufferAttribute(rp,3));const rain=new THREE.LineSegments(rainG,new THREE.LineBasicMaterial({color:0x9fb8d8,transparent:true,opacity:.45}));rain.frustumCulled=false;scene.add(rain);
// ---------- traffic ----------
const traffic=[];
function buildTraffic(){const cols=[0xdddddd,0x333a44,0x8a1c1c,0x1c5a8a,0xc8b020,0x2d7a4a];
 for(let i=0;i<28;i++){const k=Math.floor(rnd(-N,N+1)),axis=Math.random()<.5?'x':'z',dir=Math.random()<.5?1:-1,big=Math.random()<.2;
  const m=makeCar(cols[i%cols.length],'#999','lite');if(big)m.scale.set(1.2,1.7,2);scene.add(m);
  traffic.push({m,axis,dir,line:k*S,pos:rnd(-LIM+30,LIM-30),sp:rnd(11,19),stun:0,big});}}
function trafficUpdate(dt){for(let ti=0;ti<traffic.length;ti++){const t=traffic[ti];if(ti>=cfg.traffic){t.m.visible=false;continue;}if(t.stun>0){t.stun-=dt;}else{t.pos+=t.dir*t.sp*dt;}if(Math.abs(t.pos)>LIM-8)t.pos=-t.dir*(LIM-10);
 const off=t.dir*5.5;if(t.axis==='x'){t.x=t.pos;t.z=t.line+off;t.m.rotation.y=t.dir>0?PI/2:-PI/2;}else{t.x=t.line-off;t.z=t.pos;t.m.rotation.y=t.dir>0?0:PI;}
 t.m.position.set(t.x,0,t.z);t.m.visible=Math.hypot(t.x-P.x,t.z-P.z)<300;
 const d=Math.hypot(t.x-P.x,t.z-P.z);t.nm=(t.nm||0)-dt;if(skill&&curMode==='drift'&&d>3.6&&d<6.5&&P.sp>25&&t.nm<=0){t.nm=2;skill.score+=Math.round(100*skill.combo);toast('NEAR MISS +'+Math.round(100*skill.combo));}
 if(d<(t.big?4.6:3.4)&&state==='play')bump(t.x,t.z,Math.hypot(P.vx,P.vz),t);}}
function bump(ox,oz,spd,t){if(t&&mission&&mission.stage.maxTraffic!==undefined&&state==='play'&&(t.hitT||-9)<time-1.5){t.hitT=time;mission.tHits=(mission.tHits||0)+1;if(mission.tHits>mission.stage.maxTraffic)mission.pending='Traffic collision — challenge failed';}const dx=P.x-ox,dz=P.z-oz,d=Math.hypot(dx,dz)||1,nx=dx/d,nz=dz/d;P.x+=nx*.6;P.z+=nz*.6;if(solidR(P.x,P.z)){P.x-=nx*.6;P.z-=nz*.6;}
 if(spd>6){P.vx=P.vx*.45+nx*spd*.25;P.vz=P.vz*.45+nz*spd*.25;if(t)t.stun=1.2;sparks(P.x,P.z,8);crash(Math.min(1,spd/40));impact(spd*.7,nx,nz);}}
// ---------- audio ----------
let AC,mg,eng,engG,scrG,nitG,sirG,sir,musG,noise,cityG,waveG,rainA;
function initAudio(){if(AC)return;try{AC=new(window.AudioContext||window.webkitAudioContext)();mg=AC.createGain();mg.connect(AC.destination);
 const mk=(type,f,filt,fq)=>{const o=AC.createOscillator(),g=AC.createGain();o.type=type;o.frequency.value=f;g.gain.value=0;let n=o;if(filt){const b=AC.createBiquadFilter();b.type=filt;b.frequency.value=fq;o.connect(b);n=b;}n.connect(g);g.connect(mg);o.start();return[o,g];};
 [eng,engG]=mk('sawtooth',60,'lowpass',700);[,scrG]=mk('square',620,'bandpass',900);[,nitG]=mk('sawtooth',130,'lowpass',500);[sir,sirG]=mk('square',700);
 musG=AC.createGain();musG.connect(mg);const lb=AC.createBuffer(1,AC.sampleRate*2,AC.sampleRate),ld=lb.getChannelData(0);for(let i=0;i<ld.length;i++)ld[i]=Math.random()*2-1;const amb=(f,ty)=>{const sr=AC.createBufferSource();sr.buffer=lb;sr.loop=true;const fl=AC.createBiquadFilter();fl.type=ty;fl.frequency.value=f;const g=AC.createGain();g.gain.value=0;sr.connect(fl);fl.connect(g);g.connect(mg);sr.start();return g;};cityG=amb(350,'lowpass');waveG=amb(900,'bandpass');rainA=amb(2500,'highpass');const nb=AC.createBuffer(1,AC.sampleRate*.4,AC.sampleRate),d=nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*(1-i/d.length);noise=nb;
 const nt=[0,3,7,10,12,10,7,3];let n=0;setInterval(()=>{if(!AC||AC.state!=='running')return;const o=AC.createOscillator(),g=AC.createGain();o.type='triangle';o.frequency.value=110*Math.pow(2,nt[n++%8]/12)*(n%32<16?1:1.335);g.gain.setValueAtTime(.5,AC.currentTime);g.gain.exponentialRampToValueAtTime(.001,AC.currentTime+.25);o.connect(g);g.connect(musG);o.start();o.stop(AC.currentTime+.3);},250);}catch(e){console.warn('audio',e);}}
function crash(v){if(!AC||!noise)return;const s=AC.createBufferSource(),g=AC.createGain();s.buffer=noise;g.gain.value=v*cfg.sfx*.6;s.connect(g);g.connect(mg);s.start();}
function audioUpdate(rpmN,slip,nitro,siren){if(!AC)return;if(AC.state==='suspended')AC.resume();const play=state==='play'&&!paused,t=AC.currentTime;
 mg.gain.value=cfg.mute?0:cfg.master;musG.gain.value=cfg.music*.15*(play?.4:1);const e=cfg.sfx,pr=clamp((P.z-520)/200,0,1)||clamp((P.x-LIM+40)/80,0,1);cityG.gain.setTargetAtTime(play?cfg.env*.04*(1-pr*.6):0,t,.3);waveG.gain.setTargetAtTime(play?cfg.env*.09*pr*(.6+.4*Math.sin(time*.6)):0,t,.3);rainA.gain.setTargetAtTime(play?cfg.env*.05*clamp(E.r/2,0,1):0,t,.3);
 if(play&&E.d>.5&&E.dim<.5&&Math.random()<.012){const o=AC.createOscillator(),g=AC.createGain();o.frequency.setValueAtTime(rnd(2800,4200),t);o.frequency.linearRampToValueAtTime(rnd(3500,5000),t+.08);g.gain.setValueAtTime(cfg.env*.03,t);g.gain.exponentialRampToValueAtTime(.0005,t+.1);o.connect(g);g.connect(mg);o.start(t);o.stop(t+.12);}
 engG.gain.setTargetAtTime(play?e*.09:0,t,.1);eng.frequency.setTargetAtTime(45+rpmN*170,t,.05);
 scrG.gain.setTargetAtTime(play?e*.05*clamp(slip/9-.4,0,1):0,t,.05);nitG.gain.setTargetAtTime(play&&nitro?e*.1:0,t,.05);
 sirG.gain.setTargetAtTime(play&&siren?e*.025:0,t,.1);sir.frequency.value=700+300*Math.sin(time*6);}
// ---------- input ----------
addEventListener('keydown',e=>{if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();keys[e.code]=true;initAudio();
 if(state!=='play')return;if(e.code==='Escape')setPause(!paused);if(paused)return;if(e.code==='KeyC')camMode=(camMode+1)%3;if(e.code==='KeyR')resetCar();});
addEventListener('keyup',e=>keys[e.code]=false);addEventListener('blur',()=>{for(const k in keys)keys[k]=false;});addEventListener('click',initAudio);
// ---------- driving ----------
function resetCar(){const dx=Math.abs(P.x-Math.round(P.x/S)*S),dz=Math.abs(P.z-Math.round(P.z/S)*S);if(dx<dz)P.x=Math.round(P.x/S)*S;else P.z=Math.round(P.z/S)*S;P.x=clamp(P.x,-LIM+10,LIM-10);P.z=clamp(P.z,-LIM+10,LIM-10);P.h=Math.round(P.h/(PI/2))*PI/2;P.vx=P.vz=0;}
function drive(dt,locked){P.imp=Math.max(0,P.imp-dt);if(P.dead)locked=true;const st=stats();st.grip*=1-.3*E.wet;st.brake*=1-.25*E.wet;let th=0,br=0,steer=0;
 if(!locked){th=(keys.KeyW||keys.ArrowUp)?1:0;br=(keys.KeyS||keys.ArrowDown)?1:0;steer=((keys.KeyA||keys.ArrowLeft)?1:0)-((keys.KeyD||keys.ArrowRight)?1:0);}
 const hb=!locked&&keys.Space;let f={x:Math.sin(P.h),z:Math.cos(P.h)},vf=P.vx*f.x+P.vz*f.z;
 P.steer+=(steer-P.steer)*Math.min(1,dt*8);
 P.h+=P.steer*1.9*(hb?1.5:1)/(1+Math.abs(vf)/45)*Math.sqrt(st.grip/6.5)*dt*clamp(vf/6,-1,1);
 f={x:Math.sin(P.h),z:Math.cos(P.h)};const sd={x:Math.cos(P.h),z:-Math.sin(P.h)};vf=P.vx*f.x+P.vz*f.z;let vl=P.vx*sd.x+P.vz*sd.z;
 const nitro=!locked&&(keys.ShiftLeft||keys.ShiftRight)&&P.nit>0&&th&&vf>3;let a=0;
 if(th)a=st.acc*(nitro?2.1:1)*(1-clamp(vf/(st.top*(nitro?1.3:1)),0,1));
 if(br){a=vf>1?-st.brake:-st.acc*.6*(1-clamp(-vf/18,0,1));}
 if(!th&&!br)a=-vf*.25;if(P.dead)a=-vf*1.5;
 vf+=a*dt;if(hb)vf*=Math.exp(-.35*dt);vl*=Math.exp(-(hb?1.1:st.grip)*dt);
 if(nitro)P.nit=Math.max(0,P.nit-22*dt);else P.nit=Math.min(P.nitMax,P.nit+(Math.abs(vl)>4?9:3)*dt);
 P.vx=f.x*vf+sd.x*vl;P.vz=f.z*vf+sd.z*vl;P.a=a;P.slip=Math.abs(vl);P.sp=Math.hypot(P.vx,P.vz);P.vf=vf;P.nitro=nitro;P.br=br&&vf>1;
 const nx=P.x+P.vx*dt,nz=P.z+P.vz*dt;let hit=0,hnx=0,hnz=0;
 if(solidR(nx,P.z)){hit=Math.abs(P.vx);hnx=-Math.sign(P.vx);P.vx*=-.35;}else P.x=nx;
 if(solidR(P.x,nz)){const h2=Math.abs(P.vz);if(h2>hit)hit=h2;hnz=-Math.sign(P.vz);P.vz*=-.35;}else P.z=nz;
 if(hit>5){P.vx*=.6;P.vz*=.6;sparks(P.x,P.z,12);crash(Math.min(1,hit/40));impact(hit,hnx,hnz);}
 // visuals
 const m=P.mesh,u=m.userData,edge=Math.abs(Math.abs(P.x-Math.round(P.x/S)*S)-R),edge2=Math.abs(Math.abs(P.z-Math.round(P.z/S)*S)-R);
 const curb=(edge<1||edge2<1)&&P.sp>8?Math.sin(time*60)*.04:0;
 m.position.set(P.x,curb,P.z);m.rotation.y=P.h;u.body.rotation.x=clamp(-P.a*.004,-.06,.06);u.body.rotation.z=clamp(P.steer*vf*.0016,-.08,.08);u.body.position.y=Math.sin(time*P.sp*.7)*.012*clamp(P.sp/30,0,1);
 for(const w of u.wheels){w.w.rotation.x+=vf*dt/.36;if(w.front)w.p.rotation.y=P.steer*.4;}
 u.tl.emissiveIntensity=P.br?3:.6;
 const rear=[-.95,.95];
 if(P.slip>5||(hb&&P.sp>10)){for(const s of rear){const px=P.x-f.x*1.4+sd.x*s,pz=P.z-f.z*1.4+sd.z*s;emit(px,.3,pz,rnd(-1,1),rnd(.5,1.5),rnd(-1,1),0xcccccc,.9,.6,0,.5,2.5);}
  skT-=dt;if(skT<=0){skT=.04;for(const s of rear)skid(P.x-f.x*1.4+sd.x*s,P.z-f.z*1.4+sd.z*s,P.h);}}
 if(nitro)emit(P.x-f.x*2.3,.6,P.z-f.z*2.3,-f.x*8+rnd(-1,1),rnd(0,1),-f.z*8+rnd(-1,1),Math.random()<.5?0xff7a10:0x40a0ff,.25,.35,0,.9,-.5);
 if(rainOn&&P.sp>10)for(const s of rear)emit(P.x-f.x*1.5+sd.x*s,.2,P.z-f.z*1.5+sd.z*s,rnd(-1,1),rnd(2,4),rnd(-1,1),0xaac8e8,.4,.15,8,.5);
 head.position.set(P.x+f.x*2,1,P.z+f.z*2);head.target.position.set(P.x+f.x*30,0,P.z+f.z*30);}
let rainOn=false;
function camUpdate(dt){const f={x:Math.sin(P.h),z:Math.cos(P.h)};let d=P.h-camAng;d=Math.atan2(Math.sin(d),Math.cos(d));camAng+=d*Math.min(1,dt*5);const c={x:Math.sin(camAng),z:Math.cos(camAng)};
 const want=65+P.sp*.3+(P.nitro?10:0);camera.fov+=(want-camera.fov)*Math.min(1,dt*4);camera.updateProjectionMatrix();
 if(camMode===2){camera.position.set(P.x+f.x*.5,1.2,P.z+f.z*.5);camera.lookAt(P.x+f.x*20,1.1,P.z+f.z*20);P.mesh.visible=false;return;}P.mesh.visible=true;
 const back=camMode===0?8+P.sp*.03:15,up=camMode===0?3.2:6;const tx=P.x-c.x*back,tz=P.z-c.z*back;
 const sh=P.sp/70*.04+(P.nitro?.06:0)+camShake*.6;camera.position.set(tx+rnd(-sh,sh),up+rnd(-sh,sh),tz+rnd(-sh,sh));camera.lookAt(P.x+f.x*5,1.2,P.z+f.z*5);}
function menuCam(dt){orbit+=dt*.3;P.mesh.visible=true;P.mesh.position.set(P.x,0,P.z);P.mesh.rotation.y=P.h;camera.fov=50;camera.updateProjectionMatrix();camera.position.set(P.x+Math.sin(orbit)*9,2.5,P.z+Math.cos(orbit)*9);camera.lookAt(P.x,.8,P.z);}
// ---------- races ----------
let race=null,police=[],wanted=0,wantT=0,escT=0,bustT=0,surv=0,eventCool=0,waypoint=null,pEnd=false,toastT=0;
const G=(i,j)=>({x:i*S,z:j*S}),diffK=()=>({easy:.8,normal:.93,hard:1.04}[$('diff').value]||.93);
function route(mode){if(mode==='check')return{w:[G(1,0),G(1,-2),G(-1,-2),G(-1,0),G(-1,2),G(1,2),G(3,2),G(3,0)],laps:1,start:G(0,0),h:PI/2};if(mode==='first')return{w:[G(1,0),G(2,0),G(2,-1),G(2,-2)],laps:1,start:G(0,0),h:PI/2};
 if(mode==='coast'){const w=[];for(let i=-4;i<=6;i++)w.push(G(i,N));for(const x of[840,960,1080,1200])w.push({x,z:N*S});return{w,laps:1,start:G(-5,N),h:PI/2};}
 if(mode==='deliver'){const w=[];for(let i=3;i>=-4;i--)w.push(G(i,4));for(let j=3;j>=-4;j--)w.push(G(-4,j));return{w,laps:1,start:G(4,4),h:-PI/2};}
 if(mode==='snake'){const w=[],js=[-3,-1,1,3];js.forEach((j,r)=>{const xs=r%2?[2,1,0,-1,-2]:[-2,-1,0,1,2];xs.forEach(x=>w.push(G(x,j)));if(r<3)w.push(G(xs[4],j+1));});return{w,laps:1,start:G(-3,-3),h:PI/2};}if(mode==='drag'){const w=[];for(let i=-4;i<=0;i++)w.push(G(i,5));return{w,laps:1,start:G(-5,5),h:PI/2};}if(mode==='sprint'){const w=[];for(let i=-4;i<=5;i++)w.push(G(i,-5));for(let j=-4;j<=4;j++)w.push(G(5,j));return{w,laps:1,start:G(-5,-5),h:PI/2};}
 const L=[[-1,-2],[0,-2],[1,-2],[2,-2],[2,-1],[2,0],[2,1],[2,2],[1,2],[0,2],[-1,2],[-2,2],[-2,1],[-2,0],[-2,-1],[-2,-2]];return{w:L.map(p=>G(...p)),laps:2,start:G(-2,-2),h:PI/2};}
let runEpoch=0,hudAcc=1,loopOn=false,errCount=0,lowFps=0,starting=false,pendingSave=null;
function later(fn,ms){const ep=runEpoch;setTimeout(()=>{if(ep===runEpoch)fn();},ms);}
function clearEvent(){runEpoch++;if(race)for(const a of race.ai)scene.remove(a.m);race=null;skill=null;mission=null;btarget=null;mWeather=null;cleanupFx();for(const p of police)scene.remove(p.m);police=[];wanted=0;pEnd=false;$('big').textContent='';}
function startMode(mode){if(cfg.weather==='random')randomW=pick(Object.keys(WX));clearEvent();curMode=mode;initAudio();hideAll();$('hud').classList.add('on');state='play';paused=false;P.vx=P.vz=0;P.nit=P.nitMax;camAng=P.h;
 if(mode==='free'){P.x=0;P.z=4;P.h=PI/2;camAng=P.h;eventCool=2;return;}
 if(mode==='drift'){const q=G(4,-2);P.x=q.x-40;P.z=q.z+4;P.h=PI/2;camAng=P.h;skill={t:60,score:0,combo:1,lost:0};return;}
 if(mode==='police'){P.x=0;P.z=0;P.h=0;camAng=0;wanted=0;wantT=0;surv=0;escT=0;bustT=0;return;}
 const r=route(mode),dir={x:Math.sin(r.h),z:Math.cos(r.h)},sd={x:Math.cos(r.h),z:-Math.sin(r.h)},nAI=mode==='trial'?0:mode==='drag'?1:3;
 const slot=s=>({x:r.start.x-dir.x*(30+Math.floor(s/2)*9)+sd.x*(s%2?-4:4),z:r.start.z-dir.z*(30+Math.floor(s/2)*9)+sd.z*(s%2?-4:4)});
 race={mode,w:r.w,laps:r.laps,lap:0,cp:0,cd:3.99,t:0,done:false,ai:[],fin:0};const ps=slot(nAI);P.x=ps.x;P.z=ps.z;P.h=r.h;camAng=r.h;
 const k=diffK();for(let i=0;i<nAI;i++){const s=slot(i),m=makeCar(CARS[(i+2)%5].color,'#ccc');scene.add(m);race.ai.push({m,x:s.x,z:s.z,h:r.h,sp:0,top:(46+i*2)*k,wp:0,lap:0,done:false,ft:0,name:['Rook','Vega','Ash'][i]});}}
function raceProg(o,wp,lap,x,z){const n=race.w[Math.min(wp,race.w.length-1)];return lap*1e4+wp*100+(100-Math.min(99,Math.hypot(n.x-x,n.z-z)/5));}
function raceUpdate(dt){const R_=race;let big='';
 if(R_.cd>0){big=R_.cd>1?String(Math.ceil(R_.cd-1)):'GO!';$('big').textContent=big;}else if(R_.cd>-.8){$('big').textContent='GO!';R_.cd-=dt;}else $('big').textContent='';
 if(R_.cd>0)return;if(!R_.done)R_.t+=dt;if(mission&&R_.limit&&!R_.done&&R_.t>R_.limit){missionFail('Time expired');return;}
 for(const a of R_.ai){if(a.done){a.sp*=Math.exp(-dt);}else{const w=R_.w[a.wp],dx=w.x-a.x,dz=w.z-a.z;let dh=Math.atan2(dx,dz)-a.h;dh=Math.atan2(Math.sin(dh),Math.cos(dh));a.h+=clamp(dh,-3*dt,3*dt);
   const tgt=Math.abs(dh)>.35&&Math.hypot(dx,dz)<60?28:a.top;a.sp+=(tgt-a.sp)*Math.min(1,dt*.9);if(Math.hypot(dx,dz)<16){a.wp++;if(a.wp>=R_.w.length){a.wp=0;a.lap++;if(a.lap>=R_.laps){a.done=true;a.ft=R_.t;R_.fin++;}}}}
  a.x+=Math.sin(a.h)*a.sp*dt;a.z+=Math.cos(a.h)*a.sp*dt;a.m.position.set(a.x,0,a.z);a.m.rotation.y=a.h;for(const w of a.m.userData.wheels)w.w.rotation.x+=a.sp*dt/.36;
  if(Math.hypot(a.x-P.x,a.z-P.z)<3.4)bump(a.x,a.z,Math.hypot(P.vx,P.vz));}
 if(!R_.done){const w=R_.w[R_.cp];if(Math.hypot(w.x-P.x,w.z-P.z)<22){R_.cp++;if(R_.cp>=R_.w.length){R_.cp=0;R_.lap++;if(R_.lap>=R_.laps){R_.done=true;onRaceDone();}else toast('LAP '+(R_.lap+1)+'/'+R_.laps);}else if(R_.cp%4===0)toast('CHECKPOINT');}}}
function playerRank(){if(!race)return 1;const pp=raceProg(null,race.cp,race.lap,P.x,P.z);let r=1;for(const a of race.ai){if(a.done&&!(race.done&&race.t<a.ft))r++;else if(!a.done&&raceProg(null,a.wp,a.lap,a.x,a.z)>pp)r++;}return r;}
function finishRace(){const rank=race.mode==='trial'?1:1+race.ai.filter(a=>a.done).length,t=race.t,rew=race.mode==='trial'?350:[700,450,250,120][rank-1];
 profile.credits+=rew;saveProfile();api('/api/scores',{method:'POST',body:{player:profile.name,mode:race.mode,time:t,car:profile.car}});
 const mn=MODES[race.mode],trl=race.mode==='trial';later(()=>results(mn+' — '+(trl?'FINISHED':'P'+rank),`Time: ${fmt(t)}<br>Reward: $${rew}<br>Credits: $${profile.credits}`),1500);}
// police chase
function spawnPolice(){const a=rnd(0,2*PI),kx=clamp(Math.round((P.x+Math.cos(a)*180)/S),-N,N),kz=clamp(Math.round((P.z+Math.sin(a)*180)/S),-N,N),m=makeCar(0xeeeeee,'#888','police');scene.add(m);police.push({m,x:kx*S,z:kz*S,h:0,sp:20,axis:'x',dir:1,last:'',st:false});}
function roadblock(){const f={x:Math.sin(P.h),z:Math.cos(P.h)},ax=Math.abs(f.x)>Math.abs(f.z);const bx=ax?clamp(P.x+f.x*230,-LIM+20,LIM-20):Math.round(P.x/S)*S,bz=ax?Math.round(P.z/S)*S:clamp(P.z+f.z*230,-LIM+20,LIM-20);
 for(const o of[-8,0,8]){const m=makeCar(0xeeeeee,'#888','police');scene.add(m);m.position.set(ax?bx:bx+o,0,ax?bz+o:bz);m.rotation.y=ax?0:PI/2;police.push({m,x:ax?bx:bx+o,z:ax?bz+o:bz,st:true,age:0});}toast('ROADBLOCK AHEAD');}
function policeUpdate(dt){surv+=dt;wantT+=dt;const w=clamp(1+Math.floor(wantT/25),1,5);if(w>wanted){wanted=w;toast('WANTED LEVEL '+w);if(w>=3)roadblock();}
 const dyn=police.filter(p=>!p.st);const want=Math.min(7,Math.round((1+wanted)*(diffK()))); if(dyn.length<want&&Math.random()<dt*2)spawnPolice();
 let near=1e9;for(const p of police){p.m.position.set(p.x,0,p.z);const d=Math.hypot(P.x-p.x,P.z-p.z);near=Math.min(near,d);if(d<3.6)bump(p.x,p.z,Math.hypot(P.vx,P.vz));
  if(p.st){p.age+=dt;continue;}
  const gx=Math.round(p.x/S)*S,gz=Math.round(p.z/S)*S,cell=(gx/S)+','+(gz/S);
  if(Math.abs(p.x-gx)<7&&Math.abs(p.z-gz)<7&&cell!==p.last){p.last=cell;const dx=P.x-p.x,dz=P.z-p.z;if(Math.abs(dx)>Math.abs(dz)){p.axis='x';p.dir=Math.sign(dx)||1;}else{p.axis='z';p.dir=Math.sign(dz)||1;}}
  p.sp+=((Math.min(60,36+wanted*5))-p.sp)*Math.min(1,dt*.8);const th=p.axis==='x'?(p.dir>0?PI/2:-PI/2):(p.dir>0?0:PI);let dh=th-p.h;dh=Math.atan2(Math.sin(dh),Math.cos(dh));p.h+=clamp(dh,-4*dt,4*dt);
  if(p.axis==='x'){p.x+=p.dir*p.sp*dt;const l=Math.round(p.z/S)*S;p.z+=(l+clamp(P.z-l,-9,9)-p.z)*Math.min(1,dt*2);}else{p.z+=p.dir*p.sp*dt;const l=Math.round(p.x/S)*S;p.x+=(l+clamp(P.x-l,-9,9)-p.x)*Math.min(1,dt*2);}
  p.x=clamp(p.x,-LIM+8,LIM-8);p.z=clamp(p.z,-LIM+8,LIM-8);p.m.rotation.y=p.h;
  const u=p.m.userData.lights;if(u){const k=Math.sin(time*14)>0;u[0].visible=k;u[1].visible=!k;}}
 police=police.filter(p=>{if(p.st&&p.age>45){scene.remove(p.m);return false;}return true;});
 const close=police.some(p=>!p.st&&Math.hypot(P.x-p.x,P.z-p.z)<9&&P.sp<22);bustT=close?bustT+dt:Math.max(0,bustT-dt*.7);escT=near>210?escT+dt:0;pEnd&&0;
 if(!pEnd&&bustT>2.5&&!mission){pEnd=true;later(()=>results('BUSTED','You survived '+fmt(surv)+'<br>Wanted level '+wanted),600);}
 if(!pEnd&&escT>6&&!mission){pEnd=true;const rew=300*wanted;profile.credits+=rew;saveProfile();api('/api/scores',{method:'POST',body:{player:profile.name,mode:'police',time:surv,car:profile.car}});later(()=>results('ESCAPED!','Pursuit time '+fmt(surv)+`<br>Reward $${rew}`),600);}}
function freeUpdate(dt){eventCool=Math.max(0,eventCool-dt);for(const m of markerGrp.children)if(m.geometry&&m.geometry.type==='CylinderGeometry')m.rotation.y+=dt;
 if(eventCool>0)return;for(const e of EV)if(Math.hypot(e.x-P.x,e.z-P.z)<9){if(e.mode==='mission'){briefBack='free';openBrief(e.mid);eventCool=5;}else if(e.mode==='garage'){state='garage';paused=false;hideAll();openGarage('free');}else startMode(e.mode);return;}}
// ---------- HUD / map ----------
const fmt=t=>{const m=Math.floor(t/60),s=t-m*60;return m+':'+(s<10?'0':'')+s.toFixed(2);};
function toast(t){$('toast').textContent=t;toastT=2;}
function hud(dt){const st=stats(),kmh=Math.round(P.sp*3.6),g=P.vf<-1?'R':clamp(1+Math.floor(P.sp/st.top*6),1,6),inG=(P.sp/st.top*6)%1,rpm=clamp(P.sp<1?.15:.25+inG*.7,0,1);
 $('kmh').textContent=kmh;$('gear').textContent='GEAR '+g;$('rpm').style.width=rpm*100+'%';$('nit').firstChild.style.width=P.nit/P.nitMax*100+'%';P.rpm=rpm;
 toastT-=dt;if(toastT<0)$('toast').textContent='';let h=mission?`<div style="color:#ff8a00">${mission.name}</div><div style="font-size:15px;line-height:1.3">${missionObj()}</div>`:`<div>${MODES[curMode]}</div>`;
 if(race){h+=`<div>TIME ${fmt(Math.max(0,race.t))}</div><div>LAP ${Math.min(race.lap+1,race.laps)}/${race.laps}</div>`;if(race.ai.length)h+=`<div>POS ${playerRank()}/${race.ai.length+1}</div>`;const w=race.w[race.cp];h+=`<div>NEXT ${Math.round(Math.hypot(w.x-P.x,w.z-P.z))} m</div>`;}
 else if(curMode==='police'){h+=`<div style="color:#ff4a2a">${'★'.repeat(wanted)+'☆'.repeat(5-wanted)}</div><div>SURVIVED ${fmt(surv)}</div>`;if(bustT>0)h+=`<div style="color:#f33">BUSTED ${Math.round(bustT/2.5*100)}%</div>`;if(escT>0)h+=`<div style="color:#4f4">ESCAPING ${Math.round(escT/6*100)}%</div>`;}
 else if(curMode==='drift'&&skill)h+=`<div>TIME ${Math.ceil(skill.t)}</div><div>SCORE ${Math.round(skill.score)}</div><div>COMBO x${skill.combo.toFixed(1)}</div>`;
 else if(waypoint)h+=`<div>GPS ${Math.round(Math.hypot(waypoint.x-P.x,waypoint.z-P.z))} m</div>`;hudAcc+=dt;if(hudAcc>=.09){hudAcc=0;$('tl').innerHTML=h;drawMap($('mm'),P.x,P.z,260);dmgHud();}bcnUpdate();}
function drawMap(cv,cx,cz,range){const g=cv.getContext('2d'),W=cv.width,sc=W/(2*range),X=x=>W/2+(x-cx)*sc,Y=z=>W/2+(z-cz)*sc;g.fillStyle='#10131a';g.fillRect(0,0,W,W);
 const box=(a,b,c,d,col)=>{g.fillStyle=col;g.fillRect(X(a),Y(b),(c-a)*sc,(d-b)*sc);};box(-2*S,-2*S,2*S,2*S,'#1c2a48');box(3*S,-N*S,N*S,-3*S,'#4a3220');box(-2000,800,2500,2200,'#1d5688');box(-LIM-100,732,COAST_X+100,802,'#cdb98a');
 g.strokeStyle='#6a7080';g.lineWidth=Math.max(2,R*2*sc*.7);g.beginPath();for(let k=-N;k<=N;k++){g.moveTo(X(-LIM),Y(k*S));g.lineTo(X(LIM),Y(k*S));g.moveTo(X(k*S),Y(-LIM));g.lineTo(X(k*S),Y(LIM));}g.moveTo(X(LIM),Y(N*S));g.lineTo(X(COAST_X),Y(N*S));g.stroke();
 if(race){g.strokeStyle='#ff8a00';g.lineWidth=3;g.beginPath();race.w.forEach((p,i)=>i?g.lineTo(X(p.x),Y(p.z)):g.moveTo(X(p.x),Y(p.z)));g.stroke();const n=race.w[race.cp];g.fillStyle='#fff';g.beginPath();g.arc(X(n.x),Y(n.z),5,0,7);g.fill();for(const a of race.ai){g.fillStyle='#2af';g.fillRect(X(a.x)-3,Y(a.z)-3,6,6);}}
 else if(curMode==='free')for(const e of EV){g.fillStyle=e.mid?({completed:'#40ff60',unlocked:'#ffd23a',locked:'#666'}[mstat(e.mid)]):'#'+e.c.toString(16).padStart(6,'0');g.beginPath();g.arc(X(e.x),Y(e.z),6,0,7);g.fill();if(cv.id==='wcv'){g.fillStyle='#fff';g.font='14px sans-serif';g.fillText(e.label||e.mode.toUpperCase(),X(e.x)+9,Y(e.z)+4);}}
 for(const p of police){g.fillStyle='#f33';g.fillRect(X(p.x)-3,Y(p.z)-3,6,6);}
 if(waypoint){g.strokeStyle='#0f0';g.lineWidth=2;g.beginPath();g.arc(X(waypoint.x),Y(waypoint.z),7,0,7);g.stroke();g.beginPath();g.moveTo(X(P.x),Y(P.z));g.lineTo(X(waypoint.x),Y(waypoint.z));g.setLineDash([6,6]);g.stroke();g.setLineDash([]);}
 g.save();g.translate(X(P.x),Y(P.z));g.rotate(PI-P.h);g.fillStyle='#ff3a1a';g.beginPath();g.moveTo(0,-9);g.lineTo(6,7);g.lineTo(-6,7);g.fill();g.restore();
 if(cv.id==='wcv'){g.fillStyle='#8cf';g.font='bold 16px sans-serif';g.fillText('DOWNTOWN',X(-S),Y(-2*S)-8);g.fillStyle='#fa6';g.fillText('INDUSTRIAL PORT',X(3*S),Y(-3*S)-8);g.fillStyle='#9d9';g.fillText('SUBURBS',X(-5*S),Y(5*S));g.fillStyle='#6cf';g.fillText('SUNSET COAST',X(LIM+100),Y(N*S)+40);}}
// ---------- environment ----------
const WX={clear:{tod:12,r:0,fog:700,dim:0,cl:.25},morning:{tod:8.3,r:0,fog:600,dim:.05,cl:.3},sunset:{tod:18.1,r:0,fog:600,dim:.05,cl:.35},cloudy:{tod:15,r:0,fog:420,dim:.4,cl:.9},lightrain:{tod:14,r:1,fog:320,dim:.5,cl:.9},heavy:{tod:14,r:2,fog:170,dim:.65,cl:1},thunder:{tod:16,r:2,fog:170,dim:.75,cl:1,l:1},fog:{tod:7,r:0,fog:80,dim:.35,cl:.5},night:{tod:0,r:0,fog:500,dim:0,cl:.2},stormnight:{tod:0,r:2,fog:160,dim:.5,cl:1,l:1},tropical:{tod:13,r:0,fog:450,dim:.2,cl:.7,sh:1},mountain:{tod:10,r:0,fog:140,dim:.3,cl:.7}};
const E={tod:12,r:0,fog:700,dim:0,cl:.25,wet:0,d:1,key:''};let randomW='clear',flash=0,nlT=0,ltT=5,showerT=0,autoT=12,envReady=false,seaTex=null,skill=null;const boats=[];
const wxKey=()=>mWeather&&WX[mWeather]?mWeather:cfg.weather==='random'?randomW:(WX[cfg.weather]?cfg.weather:'clear'),pick=a=>a[Math.floor(Math.random()*a.length)],COL=h=>new THREE.Color(h);
// sky dome + clouds + environment reflections
const domeU={top:{value:new THREE.Color()},bot:{value:new THREE.Color()},sunDir:{value:new THREE.Vector3(0,1,0)},sunCol:{value:new THREE.Color(1,.95,.8)},sunI:{value:1}};
const domeMat=new THREE.ShaderMaterial({uniforms:domeU,side:THREE.BackSide,depthWrite:false,fog:false,vertexShader:'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform vec3 top,bot,sunDir,sunCol;uniform float sunI;varying vec3 vP;void main(){vec3 d=normalize(vP);float h=clamp(d.y,0.,1.);vec3 c=mix(bot,top,pow(h,.55));float s=max(dot(d,sunDir),0.);c+=sunCol*(pow(s,600.)*3.+pow(s,12.)*.25)*sunI;gl_FragColor=vec4(c,1.);}'});
const dome=new THREE.Mesh(new THREE.SphereGeometry(800,24,16),domeMat);dome.renderOrder=-1;dome.frustumCulled=false;scene.add(dome);
const cloudTex=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');for(let i=0;i<9;i++){const x=rnd(30,98),y=rnd(50,80),r=rnd(22,40),gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,'rgba(255,255,255,.9)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,128,128);}return new THREE.CanvasTexture(c);})();
const cloudMat=new THREE.SpriteMaterial({map:cloudTex,transparent:true,depthWrite:false,fog:false,opacity:.9}),clouds=[];
for(let i=0;i<40;i++){const s=new THREE.Sprite(cloudMat);s.userData={x:rnd(-700,700),z:rnd(-700,700),y:rnd(140,260)};s.scale.set(rnd(160,300),rnd(70,110),1);scene.add(s);clouds.push(s);}
const pm=new THREE.PMREMGenerator(renderer),envScene=new THREE.Scene();let envRT=null;envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10,24,16),domeMat));
function updEnv(){const rt=pm.fromScene(envScene,.02);if(envRT)envRT.dispose();envRT=rt;scene.environment=rt.texture;}
const cNT=COL(0x03050c),cDT=COL(0x2f78dc),cDuT=COL(0x35456e),cNB=COL(0x0a0f1c),cDB=COL(0xbfdcff),cDuB=COL(0xff9a5a),cG=COL(0x6b7380),cW=COL(0xffffff),tTop=new THREE.Color(),tBot=new THREE.Color(),tmpGray=new THREE.Color(),tmpGray2=new THREE.Color(),sdV=new THREE.Vector3();
function envUpdate(dt){const key=wxKey(),W=WX[key],k=1-Math.exp(-dt*.45);let target=W.tod;if(cfg.time==='auto'){autoT=(autoT+dt*.05)%24;target=autoT;}else if(cfg.time!=='preset')target={day:12,dusk:18.2,night:0}[cfg.time]||12;
 if(dt===0)E.tod=target;E.tod+=(target-E.tod)*k;let tr=W.r;if(W.sh){showerT+=dt;tr=Math.sin(showerT/12)>.5?1:0;}
 E.r+=(tr-E.r)*Math.min(1,k*2);E.fog+=(W.fog-E.fog)*k;E.dim+=(W.dim-E.dim)*k;E.cl+=(W.cl-E.cl)*k;E.wet+=((E.r>.15?1:0)-E.wet)*Math.min(1,dt*(E.r>.15?.15:.04));
 const elev=Math.sin((E.tod-6)/24*2*PI),d=clamp(elev*2.5+.3,0,1),dusk=clamp(1-Math.abs(elev)*4,0,1)*.7;E.d=d;rainOn=E.r>.2;
 if(W.l){ltT-=dt;if(ltT<=0){flash=1;ltT=rnd(4,12);setTimeout(()=>crash(.25),rnd(400,1500));}}flash=Math.max(0,flash-dt*3);
 const gray=tmpGray.copy(cG).multiplyScalar(.35+.65*d);
 const top=tTop.copy(cNT).lerp(cDT,d).lerp(cDuT,dusk*.6).lerp(gray,E.dim).lerp(cW,flash*.7);
 const bot=tBot.copy(cNB).lerp(cDB,d).lerp(cDuB,dusk*.8).lerp(tmpGray2.copy(gray).multiplyScalar(1.15),E.dim*.9).lerp(cW,flash*.7);
 domeU.top.value.copy(top);domeU.bot.value.copy(bot);const sd=sdV.set(Math.cos((E.tod-6)/24*2*PI)*.8,elev,.5).normalize();domeU.sunDir.value.copy(sd);domeU.sunI.value=(1-E.dim)*clamp(elev*4+.3,0,1);
 dome.position.copy(camera.position);scene.background.copy(bot);scene.fog.color.copy(bot);scene.fog.near=10;scene.fog.far=E.fog;
 hemi.intensity=((.25+.5*d)*(1-.3*E.dim))+flash*1.5;sun.intensity=1.5*d*(1-.8*E.dim);sun.color.set(dusk>.3?0xffa868:0xfff4e0);
 sun.position.set(P.x+sd.x*120,Math.max(30,sd.y*140),P.z+sd.z*120);sun.target.position.set(P.x,0,P.z);sun.castShadow=cfg.shadows&&d>.1&&sd.y>.05;
 cloudMat.color.copy(cW).lerp(gray,E.dim).multiplyScalar(.25+.75*d);const nc=Math.round(E.cl*40);clouds.forEach((c,i)=>{const u=c.userData;u.x+=dt*4;if(u.x>700)u.x-=1400;c.position.set(P.x+u.x,u.y,P.z+u.z);c.visible=i<nc;});
 head.intensity=(1-d)*2.5;const ei=(1-d)*1.1+.04+E.dim*.12*d;for(const m of nightMats)m.emissiveIntensity=ei;
 nlT-=dt;if(nlT<=0){nlT=.5;neonPts.sort((a,b)=>(a.x-P.x)**2+(a.z-P.z)**2-((b.x-P.x)**2+(b.z-P.z)**2));for(let i=0;i<3;i++){const n=neonPts[i];if(n){nL[i].position.set(n.x,n.y,n.z+4);nL[i].color.setHex(n.c);}}}
 for(const l of nL)l.intensity=(1-d)*3.5;
 roadMat.roughness=.9-.65*E.wet;roadMat.metalness=.05+.4*E.wet;roadMat.color.setScalar(1-.4*E.wet);
 rain.visible=rainOn;if(rainOn){rainG.setDrawRange(0,Math.max(100,Math.round(clamp(E.r,0,2)/2*1200))*2);rain.position.set(P.x,0,P.z);const nd=Math.max(100,Math.round(clamp(E.r,0,2)/2*1200));for(let i=0;i<nd;i++){const r=rx[i],o=i*6;r[1]-=(40+30*E.r)*dt;if(r[1]<0)r[1]=25;rp[o]=r[0];rp[o+1]=r[1];rp[o+2]=r[2];rp[o+3]=r[0]-.15;rp[o+4]=r[1]+1.2;rp[o+5]=r[2];}rainG.attributes.position.needsUpdate=true;}
 const k2=Math.round(d*10)+'|'+Math.round(E.dim*4)+'|'+Math.round(dusk*5);if(envReady&&k2!==E.key){E.key=k2;updEnv();}}
// ---------- pedestrians ----------
const pedMats={},pm_=h=>pedMats[h]||(pedMats[h]=new THREE.MeshLambertMaterial({color:h}));
const SK=[0xf1c9a5,0xd9a47c,0xb27850,0x7a4a2e,0x4d2e1c],SH=[0xd94040,0x2f6fd0,0xf2c230,0x2fa56a,0xeeeeee,0x222222,0xb040c8,0xff8a30,0x40c0d0],PA=[0x2b3a5a,0x333333,0x6a5a45,0x1f1f1f,0x8a8f99,0xc9b48a],HR=[0x151515,0x3a2412,0x6a4a22,0xb8a060,0x777777];
const hG=new THREE.BoxGeometry(.22,.24,.22),tG=new THREE.BoxGeometry(.44,.62,.26),lG=new THREE.BoxGeometry(.17,.78,.17).translate(0,-.39,0),aG=new THREE.BoxGeometry(.12,.6,.12).translate(0,-.3,0),hrG=new THREE.BoxGeometry(.25,.1,.25),bpG=new THREE.BoxGeometry(.3,.4,.15),hatG=new THREE.CylinderGeometry(.16,.16,.08,8);
function makePed(){const g=new THREE.Group(),sk=pm_(pick(SK)),sh=pm_(pick(SH)),pa=pm_(pick(PA));
 const add=(geo,mat,x,y,z)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);g.add(m);};
 const limb=(geo,mat,x,y)=>{const p=new THREE.Group();p.position.set(x,y,0);p.add(new THREE.Mesh(geo,mat));g.add(p);return p;};
 add(hG,sk,0,1.66,0);add(hrG,pm_(pick(HR)),0,1.8,0);add(tG,sh,0,1.22,0);
 if(Math.random()<.3)add(bpG,pm_(pick(SH)),0,1.25,-.2);if(Math.random()<.2)add(hatG,pm_(pick(SH)),0,1.84,0);
 g.userData={legL:limb(lG,pa,-.11,.88),legR:limb(lG,pa,.11,.88),armL:limb(aG,sh,-.3,1.5),armR:limb(aG,sh,.3,1.5)};g.scale.set(rnd(.9,1.08),rnd(.9,1.1),rnd(.9,1.08));return g;}
const peds=[],OFF=R+2.5;
function buildPeds(){for(let n=0;n<84;n++){const m=makePed();scene.add(m);const p={m,ph:rnd(0,6),spd:rnd(1.1,1.6),st:'walk',t:rnd(6,14),jit:rnd(-.5,.5),cool:0,coast:n>=72,cam:n%3===0,axis:'x',dir:1};
 if(p.coast){p.line=N*S+OFF;p.pos=rnd(LIM+10,COAST_X-10);p.dir=Math.random()<.5?1:-1;}else{const i=Math.floor(rnd(-N,N)),j=Math.floor(rnd(-N,N));p.line=j*S+OFF;p.pos=i*S+OFF+rnd(0,S-2*OFF);}peds.push(p);}}
function pedUpdate(dt){const act=Math.round(peds.length*clamp(.3+.7*E.d,.2,1));
 for(let n=0;n<peds.length;n++){const p=peds[n],m=p.m,u=m.userData,x0=p.axis==='x'?p.pos:p.line,z0=p.axis==='x'?p.line:p.pos,dd=Math.hypot(x0-P.x,z0-P.z);
  if(n>=act||dd>130){m.visible=false;continue;}m.visible=true;let sp=p.spd;
  if(dd<16&&P.sp>10&&p.st!=='flee'){p.st='flee';p.t=2.5;}
  if(p.st==='flee'){sp=4.2;p.t-=dt;p.jit+=(Math.sign(p.line-Math.round(p.line/S)*S)*1.8-p.jit)*Math.min(1,dt*3);if(p.t<=0){p.st='walk';p.t=rnd(8,16);}}
  else if(p.st==='idle'){sp=0;p.t-=dt;if(p.t<=0){p.st='walk';p.t=rnd(8,16);}}
  else{p.t-=dt;if(p.t<=0&&!p.coast){p.st='idle';p.t=rnd(2,4.5);}p.jit+=(0-p.jit)*Math.min(1,dt*.2);}
  p.pos+=p.dir*sp*dt;p.cool-=dt;
  if(p.coast){if(p.pos>COAST_X-10)p.dir=-1;if(p.pos<LIM+10)p.dir=1;}
  else{const c=Math.round(p.pos/S)*S;if(p.cool<=0&&(c-p.pos)*p.dir>0&&Math.abs(c-p.pos)<=OFF){const s=Math.sign(p.line-Math.round(p.line/S)*S)||1,nl=c-p.dir*OFF;p.pos=p.line;p.line=nl;p.dir=s;p.axis=p.axis==='x'?'z':'x';p.cool=.6;}}
  const px=p.axis==='x'?p.pos:p.line+p.jit,pz=p.axis==='x'?p.line+p.jit:p.pos;m.position.set(px,p.coast?.02:.18,pz);m.rotation.y=p.axis==='x'?(p.dir>0?PI/2:-PI/2):(p.dir>0?0:PI);
  if(sp>0){p.ph+=sp*dt*3.2;const s=Math.sin(p.ph)*(sp>3?.9:.6);u.legL.rotation.x=s;u.legR.rotation.x=-s;u.armL.rotation.x=-s*.8;u.armR.rotation.x=s*.8;m.position.y+=Math.abs(Math.cos(p.ph))*.03;}
  else{u.legL.rotation.x=u.legR.rotation.x=0;u.armL.rotation.x=Math.sin(time+n)*.05;u.armR.rotation.x=p.cam?-1.5:Math.sin(time+n)*.05;}}}
// ---------- birds ----------
const birds=[],bodyBG=new THREE.BoxGeometry(.3,.14,.4),wBG=new THREE.BoxGeometry(.45,.02,.22).translate(.22,0,0),wBG2=new THREE.BoxGeometry(.45,.02,.22).translate(-.22,0,0),headBG=new THREE.BoxGeometry(.12,.12,.12);
function makeBird(col){const g=new THREE.Group(),mt=new THREE.MeshLambertMaterial({color:col});g.add(new THREE.Mesh(bodyBG,mt));const hd=new THREE.Mesh(headBG,mt);hd.position.set(0,.06,.22);g.add(hd);const wl=new THREE.Group(),wr=new THREE.Group();wl.add(new THREE.Mesh(wBG2,mt));wr.add(new THREE.Mesh(wBG,mt));wl.position.set(-.1,.05,0);wr.position.set(.1,.05,0);g.add(wl,wr);g.userData={wl,wr,hd};return g;}
function buildBirds(){for(let i=0;i<22;i++){const m=makeBird(i%3?0x777c85:0x9a9aa4);scene.add(m);birds.push({m,kind:'pigeon',x:Math.round(rnd(-N,N))*S+pick([-1,1])*(R+3),z:rnd(-LIM+40,LIM-40),y:.15,st:'ground',t:rnd(1,5),vx:0,vz:0,hy:0});}
 for(let i=0;i<10;i++){const m=makeBird(0xf4f4f4);m.scale.setScalar(1.8);scene.add(m);birds.push({m,kind:'gull',cx:rnd(LIM-100,COAST_X-100),cz:rnd(740,800),r:rnd(50,140),a:rnd(0,6),w:rnd(.15,.3)*(Math.random()<.5?1:-1),y:rnd(25,55),x:0,z:0,i});}}
function birdUpdate(dt){for(const b of birds){const m=b.m,u=m.userData;
 if(b.kind==='gull'){b.a+=b.w*dt;b.x=b.cx+Math.cos(b.a)*b.r;b.z=b.cz+Math.sin(b.a)*b.r;const vx=-Math.sin(b.a)*b.r*b.w,vz=Math.cos(b.a)*b.r*b.w,f=Math.sin(time*5+b.i)*.5;u.wl.rotation.z=f;u.wr.rotation.z=-f;m.position.set(b.x,b.y+Math.sin(time*.8+b.i)*2,b.z);m.rotation.y=Math.atan2(vx,vz);m.visible=Math.hypot(b.x-P.x,b.z-P.z)<350;continue;}
 const dd=Math.hypot(b.x-P.x,b.z-P.z);m.visible=dd<200;if(!m.visible&&b.st==='ground')continue;
 if(b.st==='ground'){b.y=.15;u.wl.rotation.z=.9;u.wr.rotation.z=-.9;u.hd.position.z=.22+Math.max(0,Math.sin(time*9+b.x))*.05;
  if(dd<14&&P.sp>6){b.st='fly';b.t=rnd(3,6);const a=Math.atan2(b.x-P.x,b.z-P.z)+rnd(-.6,.6);b.vx=Math.sin(a)*6;b.vz=Math.cos(a)*6;b.hy=rnd(6,14);}}
 else{b.t-=dt;b.x+=b.vx*dt;b.z+=b.vz*dt;b.y+=(b.hy-b.y)*Math.min(1,dt*1.2);const f=Math.sin(time*28)*.8;u.wl.rotation.z=f;u.wr.rotation.z=-f;m.rotation.y=Math.atan2(b.vx,b.vz);
  if(b.t<=0){b.hy=.15;if(b.y<.6){if(solid(b.x,b.z)){b.vx*=-1;b.vz*=-1;b.t=1.5;b.hy=6;}else{b.st='ground';b.t=rnd(4,9);b.vx=b.vz=0;}}}}
 m.position.set(b.x,b.y,b.z);}}
// ---------- coast (Sunset Coast) ----------
function buildCoast(){const M=new THREE.Matrix4();
 const sT=cvs(64,64,c=>{c.fillStyle='#d8c28f';c.fillRect(0,0,64,64);for(let i=0;i<260;i++){c.fillStyle='rgba(170,140,90,.45)';c.fillRect(rnd(0,64),rnd(0,64),2,2);}});sT.repeat.set(120,14);
 const sand=new THREE.Mesh(new THREE.PlaneGeometry(COAST_X+LIM+200,70).rotateX(-PI/2),new THREE.MeshStandardMaterial({map:sT,roughness:1}));sand.position.set((COAST_X-LIM)/2,.01,767);sand.receiveShadow=true;scene.add(sand);
 seaTex=cvs(256,256,c=>{c.fillStyle='#1d6fa6';c.fillRect(0,0,256,256);c.strokeStyle='rgba(255,255,255,.22)';c.lineWidth=2;for(let i=0;i<260;i++){const x=rnd(0,256),y=rnd(0,256);c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+8,y-3,x+16,y);c.stroke();}});seaTex.repeat.set(70,70);
 const sea=new THREE.Mesh(new THREE.PlaneGeometry(4000,1400).rotateX(-PI/2),new THREE.MeshStandardMaterial({map:seaTex,roughness:.12,metalness:.55}));sea.position.set(250,-.2,1500);scene.add(sea);
 const rg=new THREE.PlaneGeometry(COAST_X-LIM,2*R).rotateX(-PI/2),uv=rg.attributes.uv;for(let i=0;i<uv.count;i++)uv.setX(i,uv.getX(i)*(COAST_X-LIM)/(2*LIM));
 const rd=new THREE.Mesh(rg,roadMat);rd.position.set((LIM+COAST_X)/2,.02,N*S);rd.receiveShadow=true;scene.add(rd);
 const bar=new THREE.Mesh(new THREE.BoxGeometry(2,2,2*R+8),new THREE.MeshStandardMaterial({color:0xcc4422}));bar.position.set(COAST_X+1,1,N*S);scene.add(bar);
 const pts=[];for(let x=-LIM;x<COAST_X;x+=26)pts.push([x+rnd(-4,4),N*S+R+9+rnd(0,3)],[x+13,N*S+R+22+rnd(0,6)]);
 const tr=new THREE.InstancedMesh(new THREE.CylinderGeometry(.25,.4,7,6).translate(0,3.5,0),new THREE.MeshStandardMaterial({color:0x7a5a38}),pts.length),cr=new THREE.InstancedMesh(new THREE.SphereGeometry(2.8,8,5),new THREE.MeshStandardMaterial({color:0x2f8f3a}),pts.length);
 pts.forEach((p,k)=>{M.makeTranslation(p[0],0,p[1]);tr.setMatrixAt(k,M);const s=rnd(.8,1.2);M.makeScale(s,.35*s,s).setPosition(p[0],7.2,p[1]);cr.setMatrixAt(k,M);});tr.castShadow=cr.castShadow=true;scene.add(tr,cr);
 const um=new THREE.InstancedMesh(new THREE.ConeGeometry(1.8,.8,8).translate(0,2.4,0),new THREE.MeshStandardMaterial({color:0xffffff}),24),up=new THREE.InstancedMesh(new THREE.CylinderGeometry(.05,.05,2.4,5).translate(0,1.2,0),new THREE.MeshStandardMaterial({color:0xdddddd}),24);
 for(let k=0;k<24;k++){M.makeTranslation(rnd(LIM+10,COAST_X-30),0,rnd(762,790));um.setMatrixAt(k,M);up.setMatrixAt(k,M);um.setColorAt(k,COL([0xff3a3a,0x2f8fff,0xffd23a,0xffffff][k%4]));}scene.add(um,up);
 for(let i=0;i<7;i++){const g=new THREE.Group(),hull=new THREE.Mesh(new THREE.BoxGeometry(2.4,.9,7),new THREE.MeshStandardMaterial({color:[0xffffff,0xcc2222,0x2255aa][i%3],roughness:.4}));hull.position.y=.4;const cab=new THREE.Mesh(new THREE.BoxGeometry(1.6,.9,2.4),new THREE.MeshStandardMaterial({color:0xeeeeee}));cab.position.set(0,1.2,-.6);g.add(hull,cab);g.position.set(rnd(-300,COAST_X),0,rnd(850,1150));g.rotation.y=rnd(0,6);scene.add(g);boats.push(g);}}
// ---------- skill challenge (drift + near-miss) ----------
function skillUpdate(dt){const k=skill;k.t-=dt;const dr=P.slip>4&&P.sp>10;
 if(dr){k.combo=Math.min(8,k.combo+dt*.8);k.score+=P.slip*P.sp*.015*k.combo*dt*10;k.lost=0;}else{k.lost+=dt;if(k.lost>1)k.combo=1;}
 if(mission&&!pEnd){if(k.score>=mission.stage.target){pEnd=true;missionComplete();}else if(k.t<=0){pEnd=true;missionFail('Drift score target not reached');}}else if(k.t<=0&&!pEnd){pEnd=true;const sc=Math.round(k.score),rew=Math.round(sc/25);profile.credits+=rew;saveProfile();api('/api/scores',{method:'POST',body:{player:profile.name,mode:'drift',time:Math.max(1.01,sc),car:profile.car}});results('SKILL CHALLENGE','Score: '+sc+'<br>Reward: $'+rew);}}
// ================= EXPANSION 05: missions, damage, destruction, restart =================
let mission=null,btarget=null,briefId=1,briefBack='free',listBack='menu',restarting=false,destr=null,wreck=false,camShake=0,fbT=9,lastBeep=0,mWeather=null,di=0;
const tm=()=>({easy:1.3,normal:1,hard:.8}[$('diff').value]||1),dmgMul=()=>({easy:.6,normal:1,hard:1.5}[$('diff').value]||1)*(cfg.destruct==='reduced'?.6:1),dmgOn=()=>!!mission||cfg.damage==='always';
let MISSIONS=[],career={credits:0,missions:[],current:null},apiDown=false;
// ---- effects objects ----
const fb=new THREE.Mesh(new THREE.SphereGeometry(1,16,12),new THREE.MeshBasicMaterial({color:0xff8a20,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false})),fb2=new THREE.Mesh(new THREE.SphereGeometry(1,12,8),new THREE.MeshBasicMaterial({color:0xfff2c0,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));fb.visible=fb2.visible=false;scene.add(fb,fb2);
const fireLight=new THREE.PointLight(0xff7a20,0,45,2);scene.add(fireLight);
const deb=[];for(let i=0;i<14;i++){const m=new THREE.Mesh(new THREE.BoxGeometry(.5,.18,.4),new THREE.MeshStandardMaterial({color:0x222222,roughness:.8}));m.visible=false;scene.add(m);deb.push({m,v:new THREE.Vector3(),w:new THREE.Vector3(),life:0});}
function debris(x,y,z,n,sp){for(let i=0;i<n;i++){const d=deb[di++%deb.length];d.m.position.set(x,y,z);d.v.set(rnd(-sp,sp),rnd(sp*.5,sp*1.3),rnd(-sp,sp));d.w.set(rnd(-8,8),rnd(-8,8),rnd(-8,8));d.life=6;d.m.visible=true;d.m.material.color.set(Math.random()<.5?carColor():0x222222);}}
const crackTex=cvs(128,128,c=>{c.fillStyle='#232a35';c.fillRect(0,0,128,128);c.strokeStyle='rgba(220,230,240,.85)';c.lineWidth=1.2;for(let k=0;k<3;k++){const cx=rnd(30,98),cy=rnd(30,98);for(let i=0;i<9;i++){const a=rnd(0,6.28);c.beginPath();c.moveTo(cx,cy);let x=cx,y=cy;for(let s=0;s<5;s++){x+=Math.cos(a+rnd(-.4,.4))*rnd(8,18);y+=Math.sin(a+rnd(-.4,.4))*rnd(8,18);c.lineTo(x,y);}c.stroke();}}});
const bcn=new THREE.Mesh(new THREE.CylinderGeometry(4,4,60,16,1,true),new THREE.MeshBasicMaterial({color:0xffd23a,transparent:true,opacity:.35,side:THREE.DoubleSide,depthWrite:false,fog:false}));bcn.visible=false;scene.add(bcn);
function bcnUpdate(){let t=null;if(race&&!race.done&&race.cd<=.5)t=race.w[Math.min(race.cp,race.w.length-1)];else if(btarget)t=btarget;bcn.visible=!!t;if(t)bcn.position.set(t.x,30,t.z);}
// ---- sounds ----
function boom(){if(!AC||!noise)return;const t=AC.currentTime,s=AC.createBufferSource(),g=AC.createGain(),f=AC.createBiquadFilter();s.buffer=noise;s.playbackRate.value=.35;f.type='lowpass';f.frequency.setValueAtTime(900,t);f.frequency.exponentialRampToValueAtTime(80,t+1.2);g.gain.setValueAtTime(cfg.sfx*1.2,t);g.gain.exponentialRampToValueAtTime(.001,t+1.4);s.connect(f);f.connect(g);g.connect(mg);s.start(t);
 const o=AC.createOscillator(),og=AC.createGain();o.type='sine';o.frequency.setValueAtTime(110,t);o.frequency.exponentialRampToValueAtTime(28,t+1);og.gain.setValueAtTime(cfg.sfx*.9,t);og.gain.exponentialRampToValueAtTime(.001,t+1.2);o.connect(og);og.connect(mg);o.start(t);o.stop(t+1.3);}
function beep(){if(!AC)return;const t=AC.currentTime,o=AC.createOscillator(),g=AC.createGain();o.type='square';o.frequency.value=880;g.gain.setValueAtTime(cfg.sfx*.05,t);g.gain.exponentialRampToValueAtTime(.001,t+.12);o.connect(g);g.connect(mg);o.start(t);o.stop(t+.14);}
function sting(up){if(!AC)return;const t=AC.currentTime;[0,.25,.5].forEach((d,i)=>{const o=AC.createOscillator(),g=AC.createGain();o.type=up?'triangle':'sawtooth';o.frequency.value=(up?[392,494,659]:[220,175,110])[i];g.gain.setValueAtTime(cfg.sfx*.08,t+d);g.gain.exponentialRampToValueAtTime(.001,t+d+.5);o.connect(g);g.connect(mg);o.start(t+d);o.stop(t+d+.55);});}
// ---- damage model ----
function dent(lx,lz,amt){const b=P.mesh.userData.b,pa=b.geometry.attributes.position,cx=lx*.95,cz=lz*2.15,n=Math.hypot(lx,lz)||1;for(let i=0;i<pa.count;i++){const x=pa.getX(i),y=pa.getY(i),z=pa.getZ(i),d=Math.hypot(x-cx,z-cz);if(d<1.6){const f=(1-d/1.6)*amt;pa.setXYZ(i,x-lx/n*f+rnd(-.03,.03)*f,y+rnd(-.06,.02)*f,z-lz/n*f+rnd(-.03,.03)*f);}}pa.needsUpdate=true;b.geometry.computeVertexNormals();}
function applyDmgVis(){const u=P.mesh.userData,f=clamp((100-P.hp)/100,0,.75);u.bm.color.set(carColor()).lerp(COL(0x3a3a3a),f);u.bm.roughness=.25+.5*f;u.bm.metalness=.7-.4*f;
 u.hls.forEach((h,i)=>h.visible=!(P.zn.f>25*(i+1)));u.tls.forEach((h,i)=>h.visible=!(P.zn.r>25*(i+1)));
 if(P.hp<65&&!u.cracked){u.cracked=true;u.gm.map=crackTex;u.gm.color.set(0xc8d0d8);u.gm.needsUpdate=true;}}
function impact(spd,nx,nz){if(!dmgOn()||P.dead||P.imp>0||spd<7)return;if(mission&&mission.state!=='RUNNING')return;P.imp=.3;
 const cat=({easy:58,normal:48,hard:40}[$('diff').value]||48)*(cfg.destruct==='reduced'?1.15:1),dmg=Math.pow(Math.max(0,spd-6),1.35)*.5*dmgMul();
 const f={x:Math.sin(P.h),z:Math.cos(P.h)},sd={x:Math.cos(P.h),z:-Math.sin(P.h)},lz=-(nx*f.x+nz*f.z),lx=-(nx*sd.x+nz*sd.z),zone=Math.abs(lz)>Math.abs(lx)?(lz>0?'f':'r'):'s';
 P.zn[zone]+=dmg;P.hp=Math.max(0,P.hp-dmg);dent(lx,lz,Math.min(.5,dmg*.02));sparks(P.x,P.z,10+Math.min(20,Math.round(dmg)));if(dmg>12)debris(P.x,.6,P.z,2,4);
 if(spd>24){P.sev++;if(mission&&mission.stage.maxSevere!==undefined&&P.sev>mission.stage.maxSevere)mission.pending='Severe crash — survival run failed';}
 applyDmgVis();if(spd>=cat||P.hp<=0){destroy(spd>=cat?'Catastrophic impact':'Vehicle too damaged');return;}toast(P.hp<25?'CRITICAL DAMAGE':'VEHICLE DAMAGED');beep();}
function dmgFx(dt){if(!dmgOn()||P.dead||P.hp>=50)return;const f={x:Math.sin(P.h),z:Math.cos(P.h)},dk=P.hp<25;
 if(Math.random()<dt*(dk?30:14))emit(P.x+f.x*1.6,.9,P.z+f.z*1.6,rnd(-.3,.3),rnd(1.5,3),rnd(-.3,.3),dk?0x181818:0x888888,1.2,.6,-.4,.7,2.5);
 if(dk&&Math.random()<dt*3)sparks(P.x+f.x*1.8,P.z+f.z*1.8,3);if(dk){lastBeep-=dt;if(lastBeep<=0){lastBeep=1.2;beep();}}}
function dmgHud(){$('dmg').style.display=dmgOn()?'block':'none';const hp=P.hp,c=hp<=0?'VEHICLE DESTROYED':hp<=15?'ENGINE FAILURE':hp<=40?'CRITICAL DAMAGE':hp<=70?'VEHICLE DAMAGED':'VEHICLE CONDITION: GOOD';
 $('cond').textContent=c;$('cond').style.color=hp>70?'#6f6':hp>40?'#fc3':'#f44';const b=$('hpbar');b.style.width=hp+'%';b.style.background=hp>70?'#4c4':hp>40?'#eb3':'#e33';
 $('vig').style.opacity=dmgOn()&&hp<40&&!P.dead?clamp((40-hp)/40,0,1)*(.55+.25*Math.sin(time*6)):0;}
// ---- destruction sequence (runs exactly once per car: guarded by P.dead) ----
function destroy(reason){if(P.dead)return;P.dead=true;P.hp=0;if(mission)mission.state='CRASHED';destr={t:0,boom:false,fail:false,reason};sparks(P.x,P.z,25);crash(1);toast('CRITICAL COLLISION!');camShake=.4;}
function destrUpdate(dt){const d=destr;if(!d)return;d.t+=dt;const f={x:Math.sin(P.h),z:Math.cos(P.h)};
 if(d.t<2.2){const k=d.t/2.2;emit(P.x+f.x*1.2+rnd(-.5,.5),.9,P.z+f.z*1.2+rnd(-.5,.5),rnd(-.6,.6),rnd(2,4),rnd(-.6,.6),0x181818,1.5,.8,-.5,.8,2.5);
  for(let i=0,n=1+Math.floor(k*4);i<n;i++)emit(P.x+rnd(-1,1),.5,P.z+rnd(-1.8,1.8),rnd(-.6,.6),rnd(2.5,5),rnd(-.6,.6),pick([0xff6a00,0xffa51e,0xff3c00]),.55,rnd(.35,.7)*(1+k),-2,.9,-.4);
  if(Math.random()<.25)sparks(P.x,P.z,3);fireLight.position.set(P.x,2,P.z);fireLight.intensity=(2+k*5)*(.8+.2*Math.random());}
 else if(!d.boom)explode();
 if(d.boom&&d.t>=3.9&&!d.fail){d.fail=true;if(mission)missionFail(d.reason);else results('VEHICLE DESTROYED',d.reason);}}
function explode(){const d=destr;d.boom=true;if(mission&&mission.state==='CRASHED')mission.state='DESTROYED';boom();camShake=1;
 const fl=$('flash');fl.style.transition='none';fl.style.opacity=1;requestAnimationFrame(()=>requestAnimationFrame(()=>{fl.style.transition='opacity 1.2s';fl.style.opacity=0;}));
 fbT=0;fb.visible=fb2.visible=true;fb.position.set(P.x,1.2,P.z);fb2.position.copy(fb.position);fireLight.intensity=14;
 for(let i=0;i<45;i++){const a=rnd(0,6.28),e=rnd(0,1.2),sp=rnd(5,16);emit(P.x,1,P.z,Math.cos(a)*sp*Math.cos(e),Math.sin(e)*sp+3,Math.sin(a)*sp*Math.cos(e),pick([0xff5a00,0xff9a1e,0xffd23a]),rnd(.7,1.2),rnd(.8,1.6),3,.95,1.2);}
 for(let i=0;i<40;i++)emit(P.x,1,P.z,rnd(-14,14),rnd(4,14),rnd(-14,14),0xffdd66,rnd(.6,1.1),.12,22,1,0);
 for(let i=0;i<28;i++){const a=rnd(0,6.28),sp=rnd(3,8);emit(P.x,1.2,P.z,Math.cos(a)*sp,rnd(1,5),Math.sin(a)*sp,0x1c1c1c,rnd(2,3),rnd(1.2,2),-.4,.85,3);}
 debris(P.x,1,P.z,12,12);const u=P.mesh.userData;u.bm.color.set(0x0b0b0b);u.bm.metalness=.2;u.bm.roughness=.9;u.bm.emissive=COL(0x2a0c00);u.cab.visible=false;u.body.scale.set(1,.82,.97);u.hls.forEach(h=>h.visible=false);u.tls.forEach(h=>h.visible=false);wreck=true;}
function fxUpdate(dt){camShake=Math.max(0,camShake-dt*1.4);
 if(fb.visible){fbT+=dt;const k=fbT/.7;if(k>=1)fb.visible=fb2.visible=false;else{fb.scale.setScalar(1+fbT*18);fb.material.opacity=1-k;fb2.scale.setScalar(.5+fbT*9);fb2.material.opacity=Math.max(0,1-k*1.6);}}
 for(const d of deb){if(!d.m.visible)continue;d.life-=dt;if(d.life<=0){d.m.visible=false;continue;}d.v.y-=22*dt;d.m.position.addScaledVector(d.v,dt);d.m.rotation.x+=d.w.x*dt;d.m.rotation.z+=d.w.z*dt;if(d.m.position.y<.1){d.m.position.y=.1;d.v.y*=-.3;d.v.x*=.6;d.v.z*=.6;d.w.multiplyScalar(.6);}}
 if(wreck){const u=P.mesh.userData;u.body.rotation.z=.14;u.body.position.y=-.04;fireLight.position.set(P.x,2,P.z);fireLight.intensity=3+Math.random()*2+(fb.visible?10*(1-fbT/.7):0);
  if(Math.random()<.7)emit(P.x+rnd(-1,1),.9,P.z+rnd(-1.5,1.5),rnd(-.5,.5),rnd(2,4),rnd(-.5,.5),0x1a1a1a,2,.9,-.4,.8,3);
  if(Math.random()<.6)emit(P.x+rnd(-1,1),.5,P.z+rnd(-1.5,1.5),rnd(-.4,.4),rnd(2,4),rnd(-.4,.4),pick([0xff6a00,0xffa51e]),.5,rnd(.4,.8),-2,.9,-.4);}}
function cleanupFx(){destr=null;wreck=false;camShake=0;fbT=9;fb.visible=fb2.visible=false;fireLight.intensity=0;for(const d of deb)d.m.visible=false;for(const m of pool)m.visible=false;for(const m of sk)m.visible=false;
 const f=$('flash');f.style.transition='none';f.style.opacity=0;$('vig').style.opacity=0;P.hp=100;P.dead=false;P.imp=0;P.sev=0;P.zn={f:0,r:0,s:0};rebuildPlayer();P.mesh.visible=true;}
// ---- mission manager ----
function missionObj(){const m=mission,st=m.stage,n=m.def.stages.length;let s=n>1?`Stage ${m.si+1}/${n} · `:'';
 if(st.t==='race'){s+=st.win?'Finish 1st':'Reach the finish';if(race&&race.limit)s+=` · ${fmt(Math.max(0,race.limit-race.t))} left`;if(st.minHp)s+=` · health > ${st.minHp}%`;if(st.maxSevere!==undefined)s+=' · no severe crashes';if(st.hint)s+='<br>W/S throttle · A/D steer · Space handbrake · Shift nitro';}
 else if(st.t==='skill'&&skill)s+=`Score ${Math.round(skill.score)} / ${st.target} · ${Math.ceil(skill.t)}s`;else if(st.t==='police')s+=m.esc?'Reach the safehouse':'Escape the police';return s;}
function progressText(){if(race)return Math.round(Math.min(1,(race.lap*race.w.length+race.cp)/(race.laps*race.w.length))*100)+'% of route';if(skill)return 'Score '+Math.round(skill.score)+(mission.stage.target?' / '+mission.stage.target:'');if(curMode==='police')return mission&&mission.esc?'Escaped — safehouse not reached':'Survived '+fmt(surv);return '';}
function setupStage(){const m=mission,st=m.stage;btarget=null;if(race)for(const a of race.ai)scene.remove(a.m);if(st.cops){for(const p of police)scene.remove(p.m);police=[];wanted=0;wantT=0;surv=0;escT=0;bustT=0;}
 if(st.t==='race'){const r=route(st.route),dir={x:Math.sin(r.h),z:Math.cos(r.h)},sd={x:Math.cos(r.h),z:-Math.sin(r.h)},nAI=st.ai||0;curMode=st.route;
  const slot=s=>({x:r.start.x-dir.x*(30+Math.floor(s/2)*9)+sd.x*(s%2?-4:4),z:r.start.z-dir.z*(30+Math.floor(s/2)*9)+sd.z*(s%2?-4:4)});
  race={mode:st.route,w:r.w,laps:st.laps||r.laps,lap:0,cp:0,cd:st.hint?2.5:3.99,t:0,done:false,ai:[],fin:0,limit:st.limit?st.limit*tm():0};
  const ps=slot(nAI);P.x=ps.x;P.z=ps.z;P.h=r.h;camAng=r.h;P.vx=P.vz=0;const k=diffK()*(st.skill||1);
  for(let i=0;i<nAI;i++){const s=slot(i),c=makeCar(CARS[(i+2)%5].color,'#ccc');scene.add(c);race.ai.push({m:c,x:s.x,z:s.z,h:r.h,sp:0,top:(46+i*2)*k,wp:0,lap:0,done:false,ft:0,name:['Rook','Vega','Ash'][i]});}}
 else if(st.t==='skill'){curMode='drift';const q=st.start||G(4,-2);P.x=q.x-40;P.z=q.z+4;P.h=PI/2;camAng=P.h;P.vx=P.vz=0;skill={t:st.limit*tm(),score:0,combo:1,lost:0};}
 else if(st.t==='police'){curMode='police';P.x=0;P.z=0;P.h=0;camAng=0;P.vx=P.vz=0;wanted=0;wantT=0;surv=0;escT=0;bustT=0;btarget=null;}
 m.state='READY';}
const enc=()=>encodeURIComponent(profile.name),mstat=id=>{const m=MISSIONS.find(x=>x.id===id);return m?m.status:'locked';};
function hydrateM(m){m.loc=G(m.loc[0],m.loc[1]);for(const st of m.stages){if(st.start)st.start=G(st.start[0],st.start[1]);if(st.safehouse)st.safehouse=G(st.safehouse[0],st.safehouse[1]);}return m;}
async function loadCareer(){const r=await apiRaw('/api/career/'+enc());if(r.ok&&r.data&&Array.isArray(r.data.missions)){career=r.data;MISSIONS=r.data.missions.map(hydrateM);apiDown=false;}else apiDown=true;return !apiDown;}
async function loadServerData(){await loadCareer();const v=await api('/api/vehicles');if(Array.isArray(v)&&v.length)CARS.splice(0,CARS.length,...v);}
async function startMission(id){if(starting)return false;starting=true;try{const m=MISSIONS.find(x=>x.id===id);if(!m)return false;
 if(m.status==='locked'){toast('LOCKED — '+m.lock_reason);return false;}
 const r=await apiRaw('/api/career/'+enc()+'/start',{method:'POST',body:{mission_id:id}});
 if(r.ok&&r.data&&r.data.token){beginMission(id,r.data.token);return true;}
 if(r.status===403){await loadCareer();$('b_meta').innerHTML+='<br><span style="color:#f55">'+(r.data&&r.data.error||'Locked')+'</span>';return false;}
 beginMission(id,null);toast('SERVER OFFLINE — PROGRESS WILL NOT BE SAVED');return true;}finally{starting=false;}}
function beginMission(id,token){const def=MISSIONS.find(x=>x.id===id);if(!def)return;clearEvent();initAudio();hideAll();
 mission={token,def,id,name:def.name,si:0,stage:def.stages[0],state:'READY',pending:null,esc:false,el:0,rank:1};mWeather=def.weather||null;
 if(mWeather){const w=WX[mWeather];Object.assign(E,{tod:w.tod,r:w.r,fog:w.fog,dim:w.dim,cl:w.cl,wet:w.r>0?.6:0});}
 for(const t of traffic){t.stun=0;t.pos=rnd(-LIM+30,LIM-30);}$('hud').classList.add('on');state='play';paused=false;P.nit=P.nitMax;setupStage();}
async function restartMission(){if(restarting||!mission)return;restarting=true;const m0=mission;try{const id=m0.id;m0.state='RESTARTING';const ok=await startMission(id);if(!ok&&mission===m0)m0.state='FAILED';}finally{restarting=false;}}
function missionTick(dt){const m=mission;if(!m)return;if(m.state==='READY'&&(!race||race.cd<=0))m.state='RUNNING';if(m.state!=='RUNNING')return;m.el+=dt;
 if(m.pending){missionFail(m.pending);return;}
 if(m.stage.cops&&bustT>2.5){missionFail('Busted by the police');return;}
 if(m.stage.minHp&&P.hp<m.stage.minHp){missionFail('Cargo destroyed — vehicle too damaged');return;}
 if(m.stage.t==='police'){if(bustT>2.5){missionFail('Busted by the police');return;}
  if(!m.esc&&escT>6){m.esc=true;for(const p of police)scene.remove(p.m);police=[];wanted=0;btarget=m.stage.safehouse;toast('ESCAPED — GET TO THE SAFEHOUSE');}
  if(m.esc&&Math.hypot(P.x-m.stage.safehouse.x,P.z-m.stage.safehouse.z)<12)missionComplete();}}
function onRaceDone(){if(!mission){finishRace();return;}if(mission.state!=='RUNNING')return;const st=mission.stage,rank=1+race.ai.filter(a=>a.done).length;mission.rank=rank;
 if(st.win&&rank>1){missionFail('Finished P'+rank+' — you needed 1st place');return;}
 mission.si++;if(mission.si>=mission.def.stages.length){missionComplete();return;}mission.stage=mission.def.stages[mission.si];toast('STAGE '+(mission.si+1)+'/'+mission.def.stages.length);setupStage();}
function missionFail(reason){const m=mission;if(!m||['FAILED','COMPLETED','RESTARTING'].includes(m.state))return;m.state='FAILED';state='failed';$('hud').classList.remove('on');bcn.visible=false;
 $('f_name').textContent=m.name;$('f_reason').textContent=reason;$('f_t2').textContent=P.dead?'VEHICLE DESTROYED':'';
 $('f_stats').innerHTML='Time '+fmt(m.el)+' · Progress '+progressText()+' · Health '+Math.round(P.hp)+'%';show('failed');sting(false);
 if(m.token)apiRaw('/api/career/'+enc()+'/fail',{method:'POST',body:{mission_id:m.id,token:m.token,reason}});}
function missionComplete(){const m=mission;if(!m||['FAILED','COMPLETED','RESTARTING'].includes(m.state))return;m.state='COMPLETED';state='complete';$('hud').classList.remove('on');bcn.visible=false;bcn.visible=false;
 const hp=P.hp;pendingSave={mission_id:m.id,token:m.token,time:Math.max(3.01,m.el),hp:Math.round(hp),rank:m.rank};
 $('c_name').textContent=m.name;$('c_body').innerHTML='Time: '+fmt(m.el)+'<br>Position: P'+m.rank+'<br>Damage rating: '+(hp>=90?'S':hp>=70?'A':hp>=40?'B':'C')+' ('+Math.round(hp)+'% health)<br><b>Saving progress…</b>';
 $('c_next').style.display='none';$('c_retry').style.display='none';show('mcomplete');sting(true);saveResult();}
async function saveResult(){const ps=pendingSave;if(!ps)return;const b=$('c_body');
 if(!ps.token){pendingSave=null;b.innerHTML=b.innerHTML.replace('<b>Saving progress…</b>','<span style="color:#fc3">Server offline — this run was not saved.</span>');return;}
 const r=await apiRaw('/api/career/'+enc()+'/complete',{method:'POST',body:ps});b.innerHTML=b.innerHTML.replace('<b>Saving progress…</b>','');
 if(r.ok){pendingSave=null;const d=r.data;profile.credits=d.credits;for(const c of d.unlocked_cars)if(!profile.unlocked.includes(c))profile.unlocked.push(c);
  b.innerHTML+='Bonus points: '+d.bonus+'<br>Reward: $'+d.reward+(d.first_time?'':' (replay)')+'<br>Credits: $'+d.credits+(d.unlocked_cars.length?'<br>NEW CAR UNLOCKED: '+d.unlocked_cars.join(', '):'')+(d.next_unlocked?'<br><b style="color:#4f4">MISSION '+String(d.next_unlocked).padStart(2,'0')+' UNLOCKED: '+d.next_name+'</b>':'<br><b>CAMPAIGN COMPLETE!</b>');
  await loadCareer();$('c_next').style.display=d.next_unlocked?'':'none';}
 else if(r.status===409){pendingSave=null;b.innerHTML+='This run was already recorded.';}
 else{b.innerHTML+='<span style="color:#f55">Could not save ('+(r.data&&r.data.error||'server unreachable')+').</span>';$('c_retry').style.display='';}}
function openBrief(id){const m=MISSIONS.find(x=>x.id===id);if(!m)return;briefId=id;if(state==='play')paused=true;
 $('b_name').textContent=String(id).padStart(2,'0')+'. '+m.name;$('b_desc').textContent=m.chapter_name+' — '+m.desc;$('b_obj').innerHTML=m.obj.map(o=>'<li>'+o+'</li>').join('');
 const st=m.stages[0];$('b_meta').innerHTML='Difficulty: '+m.diff+'<br>Reward: $'+m.reward+'<br>Time limit: '+(st.limit?fmt(st.limit*tm()):'none')+'<br>Weather: '+m.weather+'<br>Damage: '+(dmgMul()===1?'Normal':dmgMul()<1?'Forgiving':'Strict')+(m.status==='completed'?'<br>Completed — best '+fmt(m.best)+' · rating '+m.rating:'')+(m.status==='locked'?'<br><b style="color:#f55">🔒 LOCKED — '+m.lock_reason+'</b>':'');
 $('b_start').style.display=m.status==='locked'?'none':'';show('brief');}
function renderMissions(){if(!MISSIONS.length){$('mlist').innerHTML='<div>Career unavailable — backend not reachable.</div>';return;}let ch=0,h='';
 for(const m of MISSIONS){if(m.chapter!==ch){ch=m.chapter;h+='<h3 style="width:100%;margin:8px 0 0;color:#ff8a00">CHAPTER '+ch+' — '+m.chapter_name+'</h3>';}const cur=m.id===career.current;
  h+='<div class="card '+(m.status==='locked'?'locked ':'')+(cur?'sel':'')+'" data-mid="'+m.id+'"><b>'+(m.status==='locked'?'🔒 ':'')+String(m.id).padStart(2,'0')+'. '+m.name+'</b><small>'+m.diff+' · $'+m.reward+'</small><span>'+(m.status==='completed'?'✔ COMPLETED · '+m.rating:cur?'▶ CURRENT':m.status==='locked'?m.lock_reason:'AVAILABLE')+'</span></div>';}
 $('mlist').innerHTML=h;}
function actM(a){
 if(a==='missions'){listBack=state==='play'?'pause':'menu';renderMissions();show('missions');return true;}
 if(a==='mlistback'){show(listBack);return true;}
 if(a==='mstart'){startMission(briefId);return true;}
 if(a==='mback'){if(briefBack==='map'){show('wmap');drawMap($('wcv'),250,0,1000);}else if(briefBack==='list'){renderMissions();show('missions');}else if(state==='play'){eventCool=5;setPause(false);}else show('menu');return true;}
 if(a==='mretry'){$('c_body').innerHTML+='<b>Saving progress…</b>';$('c_retry').style.display='none';saveResult();return true;}
 if(a==='errmenu'){clearEvent();paused=false;state='menu';$('hud').classList.remove('on');show('menu');return true;}
 if(a==='errreload'){location.reload();return true;}
 if(a==='mrestart'){restartMission();return true;}
 if(a==='mnext'){briefBack='list';openBrief(Math.min(MISSIONS.length,(mission?mission.id:briefId)+1));return true;}
 if(a==='mmap'){clearEvent();startMode('free');paused=true;show('wmap');drawMap($('wcv'),250,0,1000);return true;}
 return false;}
const PRE={low:{scale:.6,shadows:false,traffic:10},medium:{scale:.9,shadows:true,traffic:18,sm:1024},high:{scale:1,shadows:true,traffic:28,sm:2048},ultra:{scale:1.25,shadows:true,traffic:28,sm:4096}};
function applyGfx(){renderer.setPixelRatio(Math.min(devicePixelRatio,2)*cfg.scale);renderer.setSize(innerWidth,innerHeight,false);const was=renderer.shadowMap.enabled;renderer.shadowMap.enabled=cfg.shadows;
 if(was!==cfg.shadows)scene.traverse(o=>{if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.needsUpdate=true);});
 const sm=(PRE[cfg.preset]||{}).sm||2048;if(sun.shadow.mapSize.x!==sm){sun.shadow.mapSize.set(sm,sm);if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null;}}
 $('fps').style.display=cfg.fps?'block':'none';syncSettings();}
// ---------- UI ----------
function hideAll(){document.querySelectorAll('.scr').forEach(s=>s.classList.remove('on'));}
function show(id){hideAll();$(id).classList.add('on');}
function results(title,body){state='results';$('hud').classList.remove('on');$('rtitle').textContent=title;$('rbody').innerHTML=body;show('results');}
function setPause(p){paused=p;if(p){show('pause');}else{hideAll();}}
async function apiRaw(path,o={}){const ac=typeof AbortController!=='undefined'?new AbortController():null,to=setTimeout(()=>ac&&ac.abort(),o.timeout||5000);
 try{const r=await fetch(path,{method:o.method||'GET',headers:{'Content-Type':'application/json'},body:o.body?JSON.stringify(o.body):undefined,signal:ac?ac.signal:undefined});let data=null;try{data=await r.json();}catch(e){}return{ok:r.ok,status:r.status,data};}catch(e){return{ok:false,status:0,data:null};}finally{clearTimeout(to);}}
async function api(path,o={}){const r=await apiRaw(path,o);return r.ok?r.data:null;}
let sv;function saveProfile(){clearTimeout(sv);sv=setTimeout(()=>api('/api/profile/'+encodeURIComponent(profile.name),{method:'PUT',body:Object.assign({},profile,{settings:cfg})}),300);localStorage.setItem('apexcfg4',JSON.stringify(cfg));}
async function loadProfile(){profile.name=($('pname').value||'Racer').trim().slice(0,16);const p=await api('/api/profile/'+encodeURIComponent(profile.name));if(p){Object.assign(profile,p);delete profile.settings;if(p.settings&&p.settings.v===4)Object.assign(cfg,p.settings);}profile.missions=profile.missions||{};rebuildPlayer();syncSettings();}
function openGarage(back){state='garage';$('garage').dataset.back=back||'menu';show('garage');renderGarage();}
function renderGarage(){$('credits').textContent='$'+profile.credits;
 $('gcars').innerHTML=CARS.map(c=>{const own=profile.unlocked.includes(c.id);return `<div class="card ${profile.car===c.id?'sel':''}" data-car="${c.id}"><b>${c.name}</b><small>ACC ${c.acc} · TOP ${Math.round(c.top*3.6)} km/h<br>GRIP ${c.grip} · BRAKE ${c.brake} · NITRO ${c.nit}</small><span>${own?(profile.car===c.id?'SELECTED':'SELECT'):'BUY $'+c.cost}</span></div>`}).join('');
 $('ups').innerHTML=[['eng','Engine'],['nit','Nitro'],['han','Handling']].map(([k,n])=>`<button data-up="${k}">${n} Lv${profile.up[k]}/3 ${profile.up[k]<3?'· $'+800*(profile.up[k]+1):'· MAX'}</button>`).join('');
 $('paint').value=carColor();$('rim').value=profile.rim;}
function syncSettings(){$('s_master').value=cfg.master;$('s_music').value=cfg.music;$('s_sfx').value=cfg.sfx;$('s_mute').checked=cfg.mute;$('s_time').value=cfg.time;$('s_weather').value=cfg.weather;$('s_diff').value=cfg.diff;$('diff').value=cfg.diff;$('s_damage').value=cfg.damage;$('s_destruct').value=cfg.destruct;$('s_env').value=cfg.env;$('s_shadows').checked=cfg.shadows;$('s_preset').value=cfg.preset;$('s_scale').value=cfg.scale;$('s_traffic').value=cfg.traffic;$('s_fps').checked=cfg.fps;}
async function showBoard(){const m=$('bmode').value,rows=await api('/api/leaderboard?mode='+m)||[];$('btab').innerHTML='<tr><th>#</th><th>Player</th><th>'+(m==='police'?'Survived':'Time')+'</th><th>Car</th></tr>'+(rows.map((r,i)=>`<tr><td>${i+1}</td><td>${r.player}</td><td>${m==='drift'?Math.round(r.time):fmt(r.time)}</td><td>${r.car}</td></tr>`).join('')||'<tr><td colspan=4>No scores yet</td></tr>');}
function act(a){if(actM(a))return;if(a==='free')startMode('free');else if(a==='garage')openGarage('menu');else if(a==='board'){state=state==='results'?'results':'menu';show('board');showBoard();$('board').dataset.back=state==='results'?'results':'menu';}
 else if(a==='settings'){settingsBack=state==='play'?'pause':'menu';show('settings');}
 else if(a==='resume'){setPause(false);}else if(a==='map'){show('wmap');drawMap($('wcv'),250,0,1000);}
 else if(a==='restart'){if(mission)restartMission();else startMode(curMode);}else if(a==='quit'){clearEvent();state='menu';curMode='free';$('hud').classList.remove('on');P.x=0;P.z=4;P.h=PI/2;show('menu');}}
document.addEventListener('click',e=>{const t=e.target.closest('[data-act],[data-go],[data-mode],[data-car],[data-up],[data-mid]');if(!t)return;const d=t.dataset;
 if(d.act)act(d.act);else if(d.go){if(d.go==='menu'&&t.closest('#garage')&&$('garage').dataset.back==='free'){startMode('free');P.x=S;P.z=S+20;eventCool=4;return;}if(d.go==='menu')state='menu';show(d.go);}else if(d.mode)startMode(d.mode);else if(d.mid){briefBack='list';openBrief(+d.mid);}
 else if(d.car){const c=CARS.find(x=>x.id===d.car);if(!profile.unlocked.includes(c.id)){if(profile.credits<c.cost)return;profile.credits-=c.cost;profile.unlocked.push(c.id);}profile.car=c.id;rebuildPlayer();saveProfile();renderGarage();}
 else if(d.up){const k=d.up,l=profile.up[k],cost=800*(l+1);if(l<3&&profile.credits>=cost){profile.credits-=cost;profile.up[k]++;P.nitMax=stats().nit;saveProfile();renderGarage();}}});
$('paint').oninput=e=>{profile.paint[profile.car]=e.target.value;rebuildPlayer();saveProfile();};$('rim').onchange=e=>{profile.rim=e.target.value;rebuildPlayer();saveProfile();};
$('bmode').onchange=showBoard;$('pname').onchange=loadProfile;
$('sback').onclick=()=>{if(settingsBack==='pause')show('pause');else show('menu');};
for(const k of['master','music','sfx'])$('s_'+k).oninput=e=>{cfg[k]=+e.target.value;saveProfile();};
$('s_mute').onchange=e=>{cfg.mute=e.target.checked;saveProfile();};$('s_time').onchange=e=>{cfg.time=e.target.value;saveProfile();};$('s_diff').onchange=e=>{cfg.diff=e.target.value;$('diff').value=cfg.diff;saveProfile();};$('diff').onchange=e=>{cfg.diff=e.target.value;$('s_diff').value=cfg.diff;saveProfile();};$('s_damage').onchange=e=>{cfg.damage=e.target.value;saveProfile();};$('s_destruct').onchange=e=>{cfg.destruct=e.target.value;saveProfile();};$('s_weather').onchange=e=>{cfg.weather=e.target.value;if(cfg.weather==='random')randomW=pick(Object.keys(WX));saveProfile();};$('s_env').oninput=e=>{cfg.env=+e.target.value;saveProfile();};$('s_fps').onchange=e=>{cfg.fps=e.target.checked;applyGfx();saveProfile();};
$('s_preset').onchange=e=>{cfg.preset=e.target.value;if(PRE[cfg.preset])Object.assign(cfg,{scale:PRE[cfg.preset].scale,shadows:PRE[cfg.preset].shadows,traffic:PRE[cfg.preset].traffic});applyGfx();saveProfile();};
$('s_scale').oninput=e=>{cfg.scale=+e.target.value;cfg.preset='custom';applyGfx();saveProfile();};$('s_traffic').oninput=e=>{cfg.traffic=+e.target.value;cfg.preset='custom';syncSettings();saveProfile();};
$('s_shadows').onchange=e=>{cfg.shadows=e.target.checked;cfg.preset='custom';applyGfx();saveProfile();};
$('wcv').onclick=e=>{const rr=e.target.getBoundingClientRect(),qx=(e.clientX-rr.left)/rr.width*720,qy=(e.clientY-rr.top)/rr.height*720;for(const ev of EV)if(ev.mid&&Math.hypot(qx-(360+(ev.x-250)*.36),qy-(360+ev.z*.36))<16){briefBack='map';openBrief(ev.mid);return;}const r=rr,u=(e.clientX-r.left)/r.width*2-1,v=(e.clientY-r.top)/r.height*2-1;waypoint={x:250+u*1000,z:v*1000};drawMap($('wcv'),250,0,1000);toast('WAYPOINT SET');};
// ---------- main ----------
function update(dt){time+=dt;envUpdate(dt);let slip=0,siren=false;
 if(state==='play'&&!paused){const locked=race&&race.cd>0;drive(dt,locked);trafficUpdate(dt);pedUpdate(dt);birdUpdate(dt);if(race){raceUpdate(dt);if(mission&&mission.stage.cops)policeUpdate(dt);}else if(curMode==='police'){if(!(mission&&mission.esc))policeUpdate(dt);}else if(curMode==='drift')skillUpdate(dt);else if(!mission)freeUpdate(dt);missionTick(dt);destrUpdate(dt);dmgFx(dt);camUpdate(dt);hud(dt);slip=P.slip;siren=police.length>0;}
 else if(state!=='play'){menuCam(dt);}
 if(seaTex){seaTex.offset.x+=dt*.004;boats.forEach((b,i)=>{b.position.y=-.1+Math.sin(time*1.3+i)*.12;b.rotation.z=Math.sin(time*1.1+i)*.04;});}
 markerGrp.visible=state==='play'&&curMode==='free';fxUpdate(dt);particles(dt);audioUpdate(P.rpm||.2,slip,P.nitro,siren);}
let fc=0,ft=0,last=performance.now();let lastGs='';const GS_OK={INITIALIZING:['LOADING','ERROR_RECOVERY'],LOADING:['MAIN_MENU','ERROR_RECOVERY']};
function gsName(){if(restarting)return'RESTARTING';if($('wmap').classList.contains('on'))return'WORLD_MAP';if($('brief').classList.contains('on'))return'MISSION_BRIEFING';
 switch(state){case'loading':return'LOADING';case'menu':return'MAIN_MENU';case'garage':return'GARAGE';case'failed':return'MISSION_FAILED';case'complete':return pendingSave?'SAVING':'MISSION_COMPLETED';case'results':return'MISSION_COMPLETED';case'error':return'ERROR_RECOVERY';
  case'play':return paused?'PAUSED':(race&&race.cd>0?'MISSION_STARTING':'RACING');}return'INITIALIZING';}
function recover(msg){if(state==='error')return;console.error('ERROR_RECOVERY:',msg);state='error';paused=true;$('hud').classList.remove('on');$('err_msg').textContent=msg;show('err');}
function autoLower(){const o=['ultra','high','medium','low'],i=o.indexOf(cfg.preset);if(i<0||i>=o.length-1)return;cfg.preset=o[i+1];Object.assign(cfg,{scale:PRE[cfg.preset].scale,shadows:PRE[cfg.preset].shadows,traffic:PRE[cfg.preset].traffic});applyGfx();saveProfile();toast('PERFORMANCE: GRAPHICS LOWERED TO '+cfg.preset.toUpperCase());}
function loop(t){requestAnimationFrame(loop);const dt=Math.min(.05,(t-last)/1000);last=t;fc++;ft+=dt;
 if(ft>.5){const f=fc/ft,g=gsName();$('fps').textContent=Math.round(f)+' FPS · '+g;if(g!==lastGs){if(GS_OK[lastGs]&&!GS_OK[lastGs].includes(g))console.warn('Unexpected state transition',lastGs,'->',g);lastGs=g;}
  if(state==='play'&&!paused){lowFps=f<26?lowFps+1:0;if(lowFps>=8){lowFps=0;autoLower();}}else lowFps=0;fc=0;ft=0;}
 try{update(dt);renderer.render(scene,camera);errCount=0;}catch(e){console.error(e);if(++errCount===5)recover('Game loop error: '+(e&&e.message||e));}}
async function boot(){const steps=[['Loading profile',loadProfile],['Loading career & vehicles',loadServerData],['Building Neon Bay',buildWorld],['Placing event markers',buildMarkers],['Spawning traffic',buildTraffic],['Building Sunset Coast',buildCoast],['Populating city',()=>{buildPeds();buildBirds();}],['Applying graphics',applyGfx],['Lighting sky',()=>{envUpdate(0);updEnv();envReady=true;}]];
 for(let i=0;i<steps.length;i++){$('ltxt').textContent=steps[i][0]+'…';$('lbi').style.width=(i/steps.length*100)+'%';await new Promise(r=>requestAnimationFrame(r));await steps[i][1]();}
 $('lbi').style.width='100%';state='menu';show('menu');if(!loopOn){loopOn=true;requestAnimationFrame(loop);}}
try{window.__apex={gs:gsName,mission:()=>mission,player:()=>P,state:()=>state};}catch(e){}
setTimeout(()=>{if(state==='loading')fail('Startup is taking too long (server or CDN unreachable). Reload the page.');},20000);
boot().catch(e=>{fail(e.message||e);console.error(e);});
