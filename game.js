import {Car} from "./physics.js";
import {RotaryAudio} from "./audio.js";

const $=id=>document.getElementById(id);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

function loading(text,value){
 $("status").textContent=text;
 $("progress").value=value;
}

loading("در حال بارگذاری موتور سه‌بعدی...",1);

const THREE=await import(
 "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js"
);

const testCanvas=document.createElement("canvas");

if(!testCanvas.getContext("webgl2")&&
 !testCanvas.getContext("webgl")){
 throw new Error("WebGL در مرورگر شما فعال نیست.");
}

const defaults={
 paint:"#7420bb",
 boost:1.25,
 lock:62,
 volume:.5,
 quality:"medium",
 surface:"dry",
 best:0
};

let prefs={...defaults};

try{
 const data=JSON.parse(
  localStorage.getItem("rotary-night-v2")||"{}"
 );

 if(/^#[a-f0-9]{6}$/i.test(data.paint||""))
  prefs.paint=data.paint;

 for(const key of ["boost","lock","volume","best"]){
  if(Number.isFinite(data[key]))prefs[key]=data[key];
 }

 if(["low","medium","high"].includes(data.quality))
  prefs.quality=data.quality;

 if(["dry","wet"].includes(data.surface))
  prefs.surface=data.surface;
}catch{}

prefs.boost=clamp(prefs.boost,.4,1.25);
prefs.lock=clamp(prefs.lock,35,65);
prefs.volume=clamp(prefs.volume,0,1);
prefs.best=Math.max(0,prefs.best);

const scene=new THREE.Scene();
scene.background=new THREE.Color(0x0d1026);
scene.fog=new THREE.FogExp2(0x171933,.006);

const camera=new THREE.PerspectiveCamera(
 65,innerWidth/innerHeight,.045,1200
);

const renderer=new THREE.WebGLRenderer({
 antialias:prefs.quality==="high",
 powerPreference:"high-performance"
});

renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.15;

$("world").appendChild(renderer.domElement);

function resize(){
 const ratio=prefs.quality==="low"?1:
  prefs.quality==="high"?1.75:1.35;

 renderer.setPixelRatio(Math.min(devicePixelRatio||1,ratio));
 renderer.setSize(innerWidth,innerHeight);
 camera.aspect=innerWidth/innerHeight;
 camera.updateProjectionMatrix();
}

resize();
window.addEventListener("resize",resize);

const car=new Car();
const audio=new RotaryAudio();

car.best=prefs.best;
car.maxBoost=prefs.boost;
car.lock=prefs.lock;
car.wet=prefs.surface==="wet";
audio.volume=prefs.volume;

let state="menu";
let muted=false;
let cameraMode=0;
let lightsOn=true;
let messageTime=0;

const inputs={
 left:0,right:0,gas:0,brake:0,hand:0,clutch:0
};

const inputIDs=Object.keys(inputs);

function message(text,seconds=2){
 $("message").textContent=text;
 $("message").hidden=false;
 messageTime=seconds;
}

function save(){
 prefs.best=Math.max(prefs.best,car.best);
 try{
  localStorage.setItem("rotary-night-v2",JSON.stringify(prefs));
 }catch{
  message("ذخیره تنظیمات در مرورگر امکان‌پذیر نیست.");
 }
}

const standard=(color,roughness=.65,metalness=.15)=>
 new THREE.MeshStandardMaterial({
  color,roughness,metalness
 });

const basic=color=>new THREE.MeshBasicMaterial({color});

const black=standard(0x11121a,.65,.3);
const silver=standard(0xbfc6da,.25,.78);
const tireMat=standard(0x101116,.95,0);
const glass=standard(0x142c49,.12,.55);

const unitBox=new THREE.BoxGeometry(1,1,1);

function box(parent,w,h,d,x,y,z,material){
 const obj=new THREE.Mesh(unitBox,material);
 obj.scale.set(w,h,d);
 obj.position.set(x,y,z);
 parent.add(obj);
 return obj;
}

function cylinder(parent,r,h,x,y,z,material,segments=24){
 const obj=new THREE.Mesh(
  new THREE.CylinderGeometry(r,r,h,segments),
  material
 );
 obj.position.set(x,y,z);
 parent.add(obj);
 return obj;
}

function textureFromCanvas(width,height,draw){
 const canvas=document.createElement("canvas");
 canvas.width=width;
 canvas.height=height;
 draw(canvas.getContext("2d"),width,height);
 const texture=new THREE.CanvasTexture(canvas);
 texture.colorSpace=THREE.SRGBColorSpace;
 return texture;
}

let seed=713;
function random(){
 seed=(Math.imul(seed,1664525)+1013904223)>>>0;
 return seed/4294967296;
}

scene.add(new THREE.HemisphereLight(
 0xaacaff,0x60567c,1.55
));

const moon=new THREE.DirectionalLight(0xb4caff,2.1);
moon.position.set(80,140,60);
scene.add(moon);

const skyMoon=new THREE.Mesh(
 new THREE.SphereGeometry(12,24,16),
 new THREE.MeshBasicMaterial({color:0xd4ccff,fog:false})
);

skyMoon.position.set(-210,150,-390);
scene.add(skyMoon);

const stars=[];

for(let i=0;i<1200;i++){
 stars.push(
  (random()-.5)*1000,
  80+random()*380,
  (random()-.5)*1000
 );
}

const starGeometry=new THREE.BufferGeometry();
starGeometry.setAttribute("position",
 new THREE.Float32BufferAttribute(stars,3));

scene.add(new THREE.Points(starGeometry,
 new THREE.PointsMaterial({
  color:0xccccff,size:.75,fog:false
 })
));

loading("ساخت خیابان‌ها و شهر شبانه...",2);

const asphaltTexture=textureFromCanvas(256,256,(ctx,w,h)=>{
 ctx.fillStyle="#3a3c49";
 ctx.fillRect(0,0,w,h);

 for(let i=0;i<12500;i++){
  const b=30+Math.floor(random()*60);
  ctx.fillStyle=`rgb(${b},${b},${b+6})`;
  ctx.fillRect(random()*w,random()*h,1.5,1.5);
 }
});

asphaltTexture.wrapS=asphaltTexture.wrapT=THREE.RepeatWrapping;
asphaltTexture.repeat.set(140,140);

const asphalt=new THREE.MeshStandardMaterial({
 map:asphaltTexture,
 roughness:.78,
 metalness:.12
});

const ground=new THREE.Mesh(
 new THREE.PlaneGeometry(1200,1200),asphalt
);
ground.rotation.x=-Math.PI/2;
scene.add(ground);

const white=basic(0xb6b6bd);
const yellow=basic(0xd4a94c);
const neonCyan=basic(0x10dfff);
const neonPink=basic(0xff3288);
const neonGold=basic(0xffbc5c);
const concrete=standard(0x55586c);
const wallMat=standard(0x393d50);
const obstacles=[];

const batches=new Map();

function batch(material,w,h,d,x,y,z){
 if(!batches.has(material))batches.set(material,[]);
 batches.get(material).push([w,h,d,x,y,z]);
}

function finishBatches(){
 const matrix=new THREE.Matrix4();

 for(const [material,items] of batches){
  const mesh=new THREE.InstancedMesh(
   unitBox,material,items.length
  );

  items.forEach(([w,h,d,x,y,z],i)=>{
   matrix.makeScale(w,h,d);
   matrix.setPosition(x,y,z);
   mesh.setMatrixAt(i,matrix);
  });

  mesh.instanceMatrix.needsUpdate=true;
  mesh.computeBoundingSphere();
  scene.add(mesh);
 }
 batches.clear();
}

function solid(material,w,h,d,x,z){
 batch(material,w,h,d,x,h/2,z);
 obstacles.push({
  minX:x-w/2,maxX:x+w/2,
  minZ:z-d/2,maxZ:z+d/2
 });
}

const buildingMats=[];

for(let i=0;i<4;i++){
 const tex=textureFromCanvas(128,256,(ctx,w,h)=>{
  ctx.fillStyle=["#151b2d","#28243e","#171f34","#25283e"][i];
  ctx.fillRect(0,0,w,h);

  for(let x=5;x<w;x+=16){
   for(let y=5;y<h;y+=16){
    ctx.fillStyle=random()>.5?
     ["#668acb","#d591c3","#e9b66b","#62a3b5"][i]:
     "#111523";

    ctx.fillRect(x,y,9,8);
   }
  }
 });

 buildingMats.push(new THREE.MeshBasicMaterial({map:tex}));
}

for(let road=-500;road<=500;road+=100){
 for(let k=-580;k<=580;k+=12){
  if(Math.abs(k-Math.round(k/100)*100)<15)continue;

  batch(white,.13,.012,5,road,.009,k);
  batch(white,5,.012,.13,k,.009,road);
 }

 for(const side of [-1,1]){
  for(let k=-550;k<=550;k+=100){
   batch(yellow,.12,.012,70,road+side*10,.012,k);
   batch(yellow,70,.012,.12,k,.012,road+side*10);
  }
 }
}

for(let i=-5;i<5;i++){
 for(let j=-5;j<5;j++){
  const x=i*100+50;
  const z=j*100+50;

  // Central 200 m training area.
  if(Math.abs(x)<100&&Math.abs(z)<100)continue;

  if(i>=2&&j>=2){
   for(let n=0;n<3;n++){
    const cx=x-21+n*21;
    const cz=z+(n%2?14:-14);

    solid(n%2?wallMat:concrete,12,5,25,cx,cz);
    batch(n%2?neonPink:neonCyan,
     12.1,.16,25.1,cx,4.8,cz);
   }
   continue;
  }

  batch(concrete,74,.12,74,x,.04,z);

  const h=12+random()*58;
  const w=43+random()*17;
  const d=43+random()*17;
  const mat=buildingMats[
   Math.floor(random()*buildingMats.length)
  ];

  solid(mat,w,h,d,x,z);

  const neon=[neonCyan,neonPink,neonGold][
   Math.floor(random()*3)
  ];

  batch(neon,w+.25,.24,d+.25,x,h-.3,z);
  batch(neon,w+.3,.32,d+.3,x,4,z);

  for(const s of [-1,1]){
   batch(black,.16,6,.16,x+s*34,3,z+34);
   batch(neonGold,1.5,.14,.4,x+s*34,6,z+34);
  }
 }
}

for(let i=-5;i<=5;i++){
 for(let j=-5;j<=5;j++){
  for(let k=-4;k<=4;k++){
   batch(white,1.15,.018,3.5,
    i*100+k*2,.018,j*100+13);
  }
 }
}

for(const side of [-1,1]){
 solid(wallMat,3,2.2,1200,side*596,0);
 solid(wallMat,1200,2.2,3,0,side*596);
}

for(let i=0;i<50;i++){
 const a=i/50*Math.PI*2;
 const radius=800;

 const mountain=new THREE.Mesh(
  new THREE.ConeGeometry(90+random()*90,
   100+random()*180,7),
  wallMat
 );

 mountain.position.set(
  Math.cos(a)*radius,30,Math.sin(a)*radius
 );

 scene.add(mountain);
}

finishBatches();

function ringMark(radius,color,x=0,z=0){
 const ring=new THREE.Mesh(
  new THREE.RingGeometry(radius-.09,radius+.09,128),
  basic(color)
 );
 ring.rotation.x=-Math.PI/2;
 ring.position.set(x,.024,z);
 scene.add(ring);
}

ringMark(18,0xede4b4);
ringMark(32,0xb988ff);
ringMark(48,0xb8d8ff);

function sign(text,x,y,z,color){
 const tex=textureFromCanvas(512,128,(ctx,w,h)=>{
  ctx.fillStyle="#101226";
  ctx.fillRect(0,0,w,h);
  ctx.textAlign="center";
  ctx.textBaseline="middle";
  ctx.font="bold italic 55px sans-serif";
  ctx.shadowColor=color;
  ctx.shadowBlur=15;
  ctx.fillStyle=color;
  ctx.fillText(text,w/2,h/2);
 });

 const mesh=new THREE.Mesh(
  new THREE.PlaneGeometry(22,5.5),
  new THREE.MeshBasicMaterial({
   map:tex,side:THREE.DoubleSide
  })
 );
 mesh.position.set(x,y,z);
 scene.add(mesh);
}

sign("ROTARY NIGHT",50,8,-118,"#00eaff");
sign("DRIFT ZONE",-50,8,-118,"#ff4daa");
sign("BRAP GARAGE",150,8,-118,"#f1c65d");

loading("ساخت خودرو و چرخ‌ها...",3);

const vehicle=new THREE.Group();
scene.add(vehicle);

const paint=standard(prefs.paint,.24,.5);

// Each section: local Z, half-width, low surface, upper surface.
function shell(sections,material){
 const positions=[];
 const indices=[];
 const ring=10;

 for(const [z,w,low,high] of sections){
  const mid=low+(high-low)*.65;

  const edges=[
   [-w*.81,low],
   [-w,low+.08],
   [-w,mid],
   [-w*.89,high-.045],
   [-w*.53,high],
   [w*.53,high],
   [w*.89,high-.045],
   [w,mid],
   [w,low+.08],
   [w*.81,low]
  ];

  for(const [x,y] of edges)positions.push(x,y,z);
 }

 for(let j=0;j<sections.length-1;j++){
  for(let i=0;i<ring;i++){
   const a=j*ring+i;
   const b=j*ring+(i+1)%ring;

   indices.push(a,b,a+ring,b,b+ring,a+ring);
  }
 }

 const last=(sections.length-1)*ring;

 for(let i=1;i<ring-1;i++){
  indices.push(0,i+1,i);
  indices.push(last,last+i,last+i+1);
 }

 const geo=new THREE.BufferGeometry();
 geo.setAttribute("position",
  new THREE.Float32BufferAttribute(positions,3));
 geo.setIndex(indices);
 geo.computeVertexNormals();

 material.side=THREE.DoubleSide;

 const mesh=new THREE.Mesh(geo,material);
 vehicle.add(mesh);
 return mesh;
}

shell([
 [-2.14,.66,.21,.46],
 [-2.00,.82,.17,.55],
 [-1.72,.88,.17,.64],
 [-1.28,.91,.20,.72],
 [-.92,.88,.18,.72],
 [-.48,.83,.16,.75],
 [0,.84,.16,.73],
 [.65,.87,.16,.74],
 [1.18,.92,.19,.78],
 [1.56,.90,.19,.76],
 [1.94,.86,.20,.70],
 [2.14,.74,.23,.63]
],paint);

shell([
 [-.87,.65,.68,.73],
 [-.62,.72,.70,.93],
 [-.28,.69,.71,1.15],
 [.05,.68,.71,1.22],
 [.48,.66,.71,1.21],
 [.82,.68,.71,1.11],
 [1.18,.72,.71,.93],
 [1.50,.70,.70,.76]
],glass);

shell([
 [-.33,.65,1.12,1.17],
 [.02,.69,1.17,1.245],
 [.48,.67,1.16,1.235],
 [.79,.60,1.06,1.12]
],paint);

box(vehicle,1.72,.055,.22,0,.16,-2.05,black);
box(vehicle,1.22,.21,.08,0,.34,-2.125,black);
box(vehicle,.95,.14,.035,0,.34,-2.17,silver);
box(vehicle,1.5,.12,.15,0,.28,2.075,black);

for(const side of [-1,1]){
 box(vehicle,.10,.10,1.7,side*.86,.19,0,black);

 box(vehicle,.16,.10,.22,
  side*.92,.82,-.47,paint);

 box(vehicle,.045,.37,.07,
  side*.48,.9,1.78,black);

 box(vehicle,.045,.13,.39,
  side*.92,1.11,1.82,black);
}

box(vehicle,1.88,.055,.33,0,1.08,1.8,black);

const rearLights=[];
const brakeMat=basic(0xff182e);

for(const side of [-1,1]){
 for(const x of [.40,.63]){
  const light=new THREE.Mesh(
   new THREE.TorusGeometry(.078,.022,8,24),
   brakeMat
  );
  light.position.set(side*x,.54,2.13);
  rearLights.push(light);
  vehicle.add(light);
 }
}

const plateTex=textureFromCanvas(256,80,(ctx,w,h)=>{
 ctx.fillStyle="#e8e9d9";
 ctx.fillRect(0,0,w,h);
 ctx.fillStyle="#151a24";
 ctx.font="bold 52px monospace";
 ctx.textAlign="center";
 ctx.fillText("BRAP-7",128,58);
});

const plate=new THREE.Mesh(
 new THREE.PlaneGeometry(.5,.155),
 new THREE.MeshBasicMaterial({map:plateTex})
);
plate.position.set(0,.45,2.15);
vehicle.add(plate);

const exhaust=cylinder(
 vehicle,.09,.28,.58,.22,2.09,silver
);
exhaust.rotation.x=Math.PI/2;

const exhaustHole=cylinder(
 vehicle,.073,.02,.58,.22,2.24,black
);
exhaustHole.rotation.x=Math.PI/2;

const flame=new THREE.Mesh(
 new THREE.ConeGeometry(.085,.43,10),
 basic(0xff7733)
);
flame.rotation.x=Math.PI/2;
flame.position.set(.58,.22,2.39);
flame.visible=false;
vehicle.add(flame);

const headUnits=[];
const headMat=basic(0xe4faff);

for(const side of [-1,1]){
 const pivot=new THREE.Group();
 pivot.position.set(side*.54,.63,-1.52);
 vehicle.add(pivot);

 box(pivot,.30,.13,.33,0,0,-.13,paint);
 box(pivot,.245,.085,.02,0,0,-.30,headMat);
 headUnits.push(pivot);
}

const beam=new THREE.SpotLight(
 0xcdeaff,320,60,.55,.55,1.3
);
beam.position.set(0,.72,-1.9);
beam.target.position.set(0,0,-23);
vehicle.add(beam,beam.target);

const underglow=new THREE.PointLight(0x9d29ff,4,3);
underglow.position.set(0,.21,0);
vehicle.add(underglow);

const wheelVisuals=[];

for(const wheel of car.wheels){
 const steering=new THREE.Group();
 const spin=new THREE.Group();

 steering.position.set(
  Math.sign(wheel.x)*.865,.32,-wheel.y
 );

 steering.add(spin);
 vehicle.add(steering);

 const tire=cylinder(spin,.32,.235,0,0,0,tireMat,32);
 tire.rotation.z=Math.PI/2;

 const side=Math.sign(wheel.x);

 const rim=cylinder(spin,.233,.242,0,0,0,silver,32);
 rim.rotation.z=Math.PI/2;

 const rimDark=cylinder(spin,.208,.248,0,0,0,black,32);
 rimDark.rotation.z=Math.PI/2;

 const hub=cylinder(spin,.065,.26,0,0,0,silver,20);
 hub.rotation.z=Math.PI/2;

 for(let k=0;k<7;k++){
  const a=k*Math.PI*2/7;
  const spoke=box(spin,.021,.032,.19,
   side*.13,Math.sin(a)*.111,
   Math.cos(a)*.111,silver);

  spoke.rotation.x=-a;
 }

 box(steering,.02,.12,.06,
  side*.129,.08,.1,brakeMat);

 wheelVisuals.push({steering,spin});
}

const shadowTexture=textureFromCanvas(128,128,(ctx,w,h)=>{
 const gradient=ctx.createRadialGradient(64,64,5,64,64,64);
 gradient.addColorStop(0,"rgba(0,0,0,.85)");
 gradient.addColorStop(1,"rgba(0,0,0,0)");
 ctx.fillStyle=gradient;
 ctx.fillRect(0,0,w,h);
});

const shadow=new THREE.Mesh(
 new THREE.PlaneGeometry(3,5.8),
 new THREE.MeshBasicMaterial({
  map:shadowTexture,transparent:true,
  depthWrite:false
 })
);
shadow.rotation.x=-Math.PI/2;
shadow.position.y=.04;
vehicle.add(shadow);

const smokeTexture=textureFromCanvas(64,64,(ctx,w,h)=>{
 const g=ctx.createRadialGradient(32,32,0,32,32,32);
 g.addColorStop(0,"rgba(255,255,255,.85)");
 g.addColorStop(1,"rgba(255,255,255,0)");
 ctx.fillStyle=g;
 ctx.fillRect(0,0,w,h);
});

const smoke=[];
let smokeIndex=0;
let smokeTimer=0;

for(let i=0;i<100;i++){
 const sprite=new THREE.Sprite(
  new THREE.SpriteMaterial({
   map:smokeTexture,
   color:0xb9bdcf,
   transparent:true,
   depthWrite:false,
   opacity:0
  })
 );

 sprite.visible=false;
 scene.add(sprite);
 smoke.push({sprite,life:0,dx:0,dz:0});
}

const markGeo=new THREE.PlaneGeometry(.235,1);
markGeo.rotateX(-Math.PI/2);

const markMat=new THREE.MeshBasicMaterial({
 color:0x101018,transparent:true,opacity:.66,
 depthWrite:false,side:THREE.DoubleSide
});

const marks=new THREE.InstancedMesh(markGeo,markMat,1400);
marks.count=0;
marks.frustumCulled=false;
scene.add(marks);

const markObject=new THREE.Object3D();
let markIndex=0;
const previousMarks=[null,null];

function effects(dt){
 smokeTimer-=dt;
 const spawn=smokeTimer<=0;
 if(spawn)smokeTimer=.036;

 const s=Math.sin(car.a),c=Math.cos(car.a);

 for(let i=2;i<4;i++){
  const w=car.wheels[i];

  const x=car.x+c*w.x+s*w.y;
  const z=car.z+s*w.x-c*w.y;

  const last=previousMarks[i-2];

  if(w.heat>.13){
   if(last){
    const dx=x-last.x,dz=z-last.z;
    const distance=Math.hypot(dx,dz);

    if(distance>.07&&distance<3){
     markObject.position.set(
      (x+last.x)/2,.031,(z+last.z)/2
     );
     markObject.rotation.y=Math.atan2(dx,dz);
     markObject.scale.set(1,1,distance+.04);
     markObject.updateMatrix();

     marks.setMatrixAt(markIndex,markObject.matrix);
     markIndex=(markIndex+1)%1400;
     marks.count=Math.min(1400,marks.count+1);
     marks.instanceMatrix.needsUpdate=true;
    }
   }

   previousMarks[i-2]={x,z};

   if(spawn){
    const p=smoke[smokeIndex++%smoke.length];

    p.life=1;
    p.sprite.visible=true;
    p.sprite.position.set(x,.22,z);
    p.dx=(Math.random()-.5)*1.4;
    p.dz=(Math.random()-.5)*1.4;
    p.sprite.material.opacity=.27;
   }
  }else{
   previousMarks[i-2]=null;
  }
 }

 for(const p of smoke){
  if(p.life<=0)continue;

  p.life-=dt*.75;

  if(p.life<=0){
   p.sprite.visible=false;
   continue;
  }

  p.sprite.position.x+=p.dx*dt;
  p.sprite.position.z+=p.dz*dt;
  p.sprite.position.y+=dt*.78;

  const size=.42+(1-p.life)*3.1;
  p.sprite.scale.setScalar(size);
  p.sprite.material.opacity=p.life*.25;
 }
}

function collisions(){
 const s=Math.sin(car.a),c=Math.cos(car.a);
 const radius=.94;

 for(let step=0;step<2;step++){
  for(const offset of [-1.1,0,1.1]){
   const x=car.x+s*offset;
   const z=car.z-c*offset;

   for(const b of obstacles){
    if(x<b.minX-radius||x>b.maxX+radius||
     z<b.minZ-radius||z>b.maxZ+radius)continue;

    const closestX=clamp(x,b.minX,b.maxX);
    const closestZ=clamp(z,b.minZ,b.maxZ);

    let dx=x-closestX;
    let dz=z-closestZ;
    let distance=Math.hypot(dx,dz);

    if(distance>=radius)continue;

    let penetration=radius-distance;

    if(distance<.0001){
     const candidates=[
      [x-b.minX,-1,0],
      [b.maxX-x,1,0],
      [z-b.minZ,0,-1],
      [b.maxZ-z,0,1]
     ].sort((a,b)=>a[0]-b[0]);

     dx=candidates[0][1];
     dz=candidates[0][2];
     distance=1;
     penetration=radius+candidates[0][0];
    }

    const nx=dx/distance;
    const nz=dz/distance;

    car.x+=nx*penetration;
    car.z+=nz*penetration;
    car.collision(nx,nz);
   }
  }
 }

 if(Math.abs(car.x)>610||Math.abs(car.z)>610){
  recover();
 }
}

loading("آماده‌سازی کنترل‌های لمسی...",4);

const activePointers=new Map();
const keys=new Set();

function updateInputs(){
 for(const name of inputIDs){
  const pressed=keys.has(name)||
   [...activePointers.values()].includes(name);

  inputs[name]=pressed?1:0;
  $(name).classList.toggle("pressed",pressed);
 }
}

function releaseInputs(){
 activePointers.clear();
 keys.clear();
 updateInputs();
}

for(const name of inputIDs){
 const button=$(name);

 button.addEventListener("pointerdown",e=>{
  if(state!=="drive")return;
  e.preventDefault();
  try{button.setPointerCapture(e.pointerId);}catch{}
  activePointers.set(e.pointerId,name);
  updateInputs();
 });

 for(const event of [
  "pointerup","pointercancel","lostpointercapture"
 ]){
  button.addEventListener(event,e=>{
   activePointers.delete(e.pointerId);
   updateInputs();
  });
 }

 button.addEventListener("contextmenu",e=>e.preventDefault());
}

const keyMap={
 KeyW:"gas",
 ArrowUp:"gas",
 KeyS:"brake",
 ArrowDown:"brake",
 KeyA:"left",
 ArrowLeft:"left",
 KeyD:"right",
 ArrowRight:"right",
 Space:"hand",
 ShiftLeft:"clutch"
};

window.addEventListener("keydown",e=>{
 if(e.code==="Escape"){
  if(state==="drive")pause();
  else if(state==="pause")resume();
  return;
 }

 if(state!=="drive")return;

 if(keyMap[e.code]){
  e.preventDefault();
  keys.add(keyMap[e.code]);
  updateInputs();
 }

 if(e.repeat)return;

 if(e.code==="KeyC")changeCamera();
 if(e.code==="KeyR")recover();
 if(e.code==="KeyL")toggleLights();
 if(e.code==="KeyQ")manualShift(-1);
 if(e.code==="KeyE")manualShift(1);
});


window.addEventListener("keyup",e=>{
 if(keyMap[e.code]){
  keys.delete(keyMap[e.code]);
  updateInputs();
 }
});

window.addEventListener("blur",releaseInputs);

document.addEventListener("visibilitychange",()=>{
 if(document.hidden)releaseInputs();
});

// ================================
// VEHICLE UPDATE
// ================================

function updateVehicle(){
 vehicle.position.set(car.x,0,car.z);

 // Physics forward direction is local -Z.
 vehicle.rotation.y=-car.a;

 for(let i=0;i<car.wheels.length;i++){
  const wheel=car.wheels[i];
  const visual=wheelVisuals[i];

  visual.steering.rotation.y=-wheel.steer;
  visual.spin.rotation.x=wheel.rotation;
 }

 brakeMat.color.set(
  inputs.brake>0||inputs.hand>0?
  0xff1010:0xff182e
 );

 flame.visible=car.cut;
}

// ================================
// CAMERA
// ================================

function updateCamera(){
 const s=Math.sin(car.a);
 const c=Math.cos(car.a);

 let distance=7;
 let height=3.1;

 if(cameraMode===1){
  distance=11;
  height=5;
 }

 if(cameraMode===2){
  distance=2.8;
  height=1.65;
 }

 // Camera stays behind the vehicle.
 const targetX=car.x-s*distance;
 const targetZ=car.z+c*distance;

 camera.position.lerp(
  new THREE.Vector3(targetX,height,targetZ),
  .12
 );

 camera.lookAt(
  car.x,
  cameraMode===2?1.15:.65,
  car.z
 );
}

// ================================
// HUD
// ================================

function updateHUD(){
 $("speed").textContent=
  Math.round(car.speed*3.6);

 $("gear").textContent=
  car.gear===0?"N":
  car.gear===-1?"R":car.gear;

 $("rpmText").textContent=
  Math.round(car.rpm)+" RPM";

 $("rpmBar").style.width=
  clamp(car.rpm/9200*100,0,100)+"%";

 $("boostText").textContent=
  car.boost.toFixed(2)+" BAR";

 $("score").hidden=!car.drifting;

 $("points").textContent=
  Math.floor(car.score)+" PTS";

 $("angle").textContent=
  Math.round(car.angle)+"°";
}

// ================================
// CAMERA & LIGHT CONTROLS
// ================================

function changeCamera(){
 cameraMode=(cameraMode+1)%3;

 message(
  cameraMode===0?"دوربین عقب":
  cameraMode===1?"دوربین دور":
  "دوربین نزدیک"
 );
}

function toggleLights(){
 lightsOn=!lightsOn;

 headUnits.forEach(light=>{
  light.visible=lightsOn;
 });

 beam.visible=lightsOn;

 message(lightsOn?"چراغ روشن":"چراغ خاموش");
}

// ================================
// GEARBOX
// ================================

function manualShift(direction){
 car.auto=false;
 car.shift(direction);

 $("auto").textContent="MANUAL";
}

$("down").addEventListener("click",()=>{
 manualShift(-1);
});

$("up").addEventListener("click",()=>{
 manualShift(1);
});

$("auto").addEventListener("click",()=>{
 car.auto=!car.auto;

 $("auto").textContent=
  car.auto?"AUTO":"MANUAL";

 message(
  car.auto?
  "تعویض دنده خودکار":
  "تعویض دنده دستی"
 );
});

// ================================
// RECOVER
// ================================

function recover(){
 car.reset();

 releaseInputs();

 message("خودرو به نقطه شروع بازگشت.");
}

$("recover").addEventListener("click",recover);

// ================================
// PAUSE & RESUME
// ================================

function pause(){
 if(state!=="drive")return;

 state="pause";

 releaseInputs();
 save();

 $("best").textContent=
  "بهترین امتیاز: "+Math.floor(car.best);

 $("settings").hidden=false;

 audio.pause();
}

function resume(){
 if(state!=="pause")return;

 $("settings").hidden=true;

 state="drive";

 audio.resume();
 releaseInputs();
}

$("pause").addEventListener("click",pause);
$("resume").addEventListener("click",resume);

$("home").addEventListener("click",()=>{
 save();

 releaseInputs();

 state="menu";

 $("settings").hidden=true;
 $("hud").hidden=true;
 $("controls").hidden=true;
 $("menu").hidden=false;

 audio.pause();
});

// ================================
// SETTINGS
// ================================

$("paint").addEventListener("input",e=>{
 prefs.paint=e.target.value;

 paint.color.set(prefs.paint);

 save();
});

$("boost").addEventListener("input",e=>{
 car.maxBoost=Number(e.target.value);
 prefs.boost=car.maxBoost;

 $("boostValue").textContent=
  car.maxBoost.toFixed(2);

 save();
});

$("lock").addEventListener("input",e=>{
 car.lock=Number(e.target.value);
 prefs.lock=car.lock;

 $("lockValue").textContent=
  car.lock+"°";

 save();
});

$("volume").addEventListener("input",e=>{
 audio.volume=Number(e.target.value);
 prefs.volume=audio.volume;

 if(audio.master){
  audio.master.gain.value=audio.volume;
 }

 save();
});

$("quality").addEventListener("change",e=>{
 prefs.quality=e.target.value;

 resize();
 save();
});

$("surface").addEventListener("change",e=>{
 prefs.surface=e.target.value;
 car.wet=prefs.surface==="wet";

 save();
});

$("resetSettings").addEventListener("click",()=>{
 const best=Math.max(prefs.best,car.best);

 prefs={...defaults,best};

 car.maxBoost=defaults.boost;
 car.lock=defaults.lock;
 car.wet=false;

 audio.volume=defaults.volume;

 paint.color.set(defaults.paint);

 $("paint").value=defaults.paint;
 $("boost").value=defaults.boost;
 $("lock").value=defaults.lock;
 $("volume").value=defaults.volume;
 $("quality").value=defaults.quality;
 $("surface").value=defaults.surface;

 $("boostValue").textContent=
  defaults.boost.toFixed(2);

 $("lockValue").textContent=
  defaults.lock+"°";

 if(audio.master){
  audio.master.gain.value=audio.volume;
 }

 $("auto").textContent=
  car.auto?"AUTO":"MANUAL";

 resize();
 save();

 message("تنظیمات بازنشانی شد.");
});

// ================================
// START GAME
// ================================

function beginGame(){
 car.reset();

 state="drive";

 $("menu").hidden=true;
 $("settings").hidden=true;

 $("hud").hidden=false;
 $("controls").hidden=false;

 releaseInputs();

 lastTime=performance.now();

 updateVehicle();
 updateCamera();
 updateHUD();
}

$("start").addEventListener("click",async()=>{
 try{
  await audio.start();
  beginGame();
 }catch(error){
  window.showFatal(error.stack||error.message);
 }
});

$("silent").addEventListener("click",()=>{
 beginGame();
});

// ================================
// MAIN GAME LOOP
// ================================

let lastTime=performance.now();

function frame(time){
 requestAnimationFrame(frame);

 const dt=clamp((time-lastTime)/1000,0,.05);

 lastTime=time;

 if(state==="drive"){
  car.step(dt,inputs);

  collisions();

  effects(dt);

  updateVehicle();
  updateCamera();
  updateHUD();

  audio.update(car);

  if(messageTime>0){
   messageTime-=dt;

   if(messageTime<=0){
    $("message").hidden=true;
   }
  }
 }

 renderer.render(scene,camera);
}

// ================================
// INITIALIZATION
// ================================

$("best").textContent=
 "بهترین امتیاز: "+Math.floor(car.best);

$("paint").value=prefs.paint;
$("boost").value=prefs.boost;
$("lock").value=prefs.lock;
$("volume").value=prefs.volume;
$("quality").value=prefs.quality;
$("surface").value=prefs.surface;

$("boostValue").textContent=
 prefs.boost.toFixed(2);

$("lockValue").textContent=
 prefs.lock+"°";

$("auto").textContent=
 car.auto?"AUTO":"MANUAL";

updateVehicle();
updateCamera();

loading("بازی آماده است!",5);

$("start").disabled=false;
$("silent").disabled=false;

requestAnimationFrame(frame);
