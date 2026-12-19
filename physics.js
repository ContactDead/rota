const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const R=.32;
const MASS=1280;
const INERTIA=1950;
const ENGINE_INERTIA=.25;
const WHEEL_INERTIA=1.5;
const RPM=60/(2*Math.PI);
const FINAL=4.10;

const RATIOS={
 "-1":-3.20,
 "0":0,
 "1":3.48,
 "2":2.23,
 "3":1.60,
 "4":1.25,
 "5":1,
 "6":.81
};

const CURVE=[
 [1000,105],[1500,135],[2000,165],
 [2500,195],[3000,225],[3500,270],
 [4000,320],[4500,365],[5000,405],
 [5500,435],[6000,450],[6500,450],
 [7000,445],[7500,435],[8000,420],
 [8500,385],[9000,340],[9200,310]
];

function torqueAt(rpm){
 if(rpm<=1000)return 105;
 for(let i=1;i<CURVE.length;i++){
  const a=CURVE[i-1],b=CURVE[i];
  if(rpm<=b[0]){
   const f=(rpm-a[0])/(b[0]-a[0]);
   return a[1]+(b[1]-a[1])*f;
  }
 }
 return 310;
}

export class Car{
 constructor(){
  this.maxBoost=1.25;
  this.lock=62;
  this.wet=false;
  this.auto=true;
  this.best=0;
  this.reset();
 }

 reset(){
  this.x=0;
  this.z=0;
  this.a=0;
  this.v=0;
  this.u=0;
  this.r=0;
  this.ax=0;
  this.ay=0;
  this.steer=0;
  this.engine=1150/RPM;
  this.rpm=1150;
  this.gear=1;
  this.shiftTime=0;
  this.boost=0;
  this.spool=0;
  this.throttle=0;
  this.cut=false;
  this.cutTime=0;
  this.cutCount=0;
  this.time=0;
  this.angle=0;
  this.speed=0;
  this.score=0;
  this.driftTime=0;
  this.comboTime=0;
  this.multiplier=1;
  this.drifting=false;
  this.slipSound=0;
  this.wheels=[
   {x:-.75,y:1.2125},
   {x:.75,y:1.2125},
   {x:-.755,y:-1.2125},
   {x:.755,y:-1.2125}
  ].map(w=>({
   ...w,omega:0,rotation:0,temp:25,
   slip:0,alpha:0,load:3139,
   fx:0,fy:0,heat:0,steer:0
  }));
 }

 shift(direction){
  if(this.shiftTime>0)return;
  const next=clamp(this.gear+direction,-1,6);
  if(next===this.gear)return;
  if(next===-1&&this.v>1)return;
  if(next>0&&this.v<-1)return;

  const predicted=Math.abs(
   (this.wheels[2].omega+this.wheels[3].omega)
   *.5*RATIOS[next]*FINAL*RPM
  );

  if(predicted>9800&&next<this.gear&&next>0)return;
  this.gear=next;
  this.shiftTime=.18;
 }

 step(dt,input){
  this.time+=dt;
  this.shiftTime=Math.max(0,this.shiftTime-dt);

  const target=(input.right-input.left)*
   this.lock*Math.PI/180/
   (1+Math.abs(this.v)*.025);

  this.steer+=(target-this.steer)*
   (1-Math.exp(-9*dt));

  this.throttle+=(input.gas-this.throttle)*
   (1-Math.exp(-13*dt));

  if(this.auto&&this.gear>0&&
   !input.clutch&&!input.hand&&this.shiftTime<=0){
   const roadRPM=Math.abs(this.v/R*
    RATIOS[this.gear]*FINAL*RPM);

   if(this.rpm>8200&&roadRPM>5500&&this.gear<6){
    this.shift(1);
   }else if(roadRPM<2450&&this.gear>1){
    this.shift(-1);
   }
  }

  // Higher-frequency internal integration for wheel torque.
  for(let n=0;n<4;n++){
   this.integrate(dt/4,input);
  }

  this.speed=Math.hypot(this.v,this.u);
  this.angle=Math.atan2(
   this.u,Math.max(.2,Math.abs(this.v))
  )*180/Math.PI;

  const valid=this.v>5.56&&
   Math.abs(this.angle)>10&&
   Math.abs(this.angle)<78&&
   Math.abs(this.r)<3.2;

  if(valid){
   this.driftTime+=dt;
   this.comboTime=.65;

   if(this.driftTime>.2){
    this.drifting=true;
    this.multiplier=Math.min(5,
     1+Math.floor(this.driftTime/3));
    this.score+=dt*Math.abs(this.angle)*
     this.speed*.12*this.multiplier;
    this.best=Math.max(this.best,this.score);
   }
  }else{
   this.comboTime-=dt;
   if(this.comboTime<=0){
    this.drifting=false;
    this.driftTime=0;
    this.multiplier=1;
    this.score=0;
   }
  }

  if(!Number.isFinite(
   this.x+this.z+this.rpm+this.v+this.u+this.r
  )){
   this.reset();
   throw new Error("وضعیت نامعتبر فیزیک خودرو");
  }
 }

 integrate(h,input){
  const gear=RATIOS[this.gear]*FINAL;
  const throttle=this.throttle;
  this.rpm=this.engine*RPM;

  const idle=1150+48*Math.sin(this.time*17)
   +29*Math.sin(this.time*27);

  const contact=this.gear!==0&&
   !input.clutch&&this.shiftTime<=0;

  const rearMean=(this.wheels[2].omega+
   this.wheels[3].omega)*.5;

  const shaft=rearMean*gear;

  const engagement=contact?
   clamp((this.rpm-1000)/950+
   Math.abs(shaft)*.003,0,1):0;

  const load=contact?(.25+.75*engagement):.12;

  const spoolTarget=clamp(
   (this.rpm-2100)/3800,0,1
  )*throttle*load;

  this.spool+=(spoolTarget-this.spool)*
   (1-Math.exp(-h*(spoolTarget>this.spool?3.4:2.2)));

  const targetBoost=this.spool*this.spool*
   this.maxBoost*throttle;

  this.boost+=(targetBoost-this.boost)*
   (1-Math.exp(-h*(targetBoost>this.boost?7:17)));

  this.cutTime=Math.max(0,this.cutTime-h);

  if(!this.cut&&this.rpm>=9200){
   this.cut=true;
   this.cutTime=.038;
   this.cutCount++;
  }

  if(this.cut&&this.rpm<=8950&&this.cutTime<=0){
   this.cut=false;
  }

  const torque=torqueAt(this.rpm);
  const boostFraction=clamp(this.boost/1.25,0,1);

  const combustion=this.cut?0:
   torque*throttle*(.58+.42*boostFraction);

  const idleTorque=clamp((idle-this.rpm)*.28,0,90);
  const engineDrag=10+.0026*this.rpm;

  const motor=combustion+idleTorque-engineDrag;

  this.engine+=motor/ENGINE_INERTIA*h;

  const clutchLimit=510*engagement;
  const diff=this.engine-shaft;

  const inertiaTerm=1/ENGINE_INERTIA+
   gear*gear/(2*WHEEL_INERTIA);

  const clutchTorque=contact?
   clamp(diff/(h*inertiaTerm),-clutchLimit,clutchLimit):0;

  this.engine-=clutchTorque/ENGINE_INERTIA*h;
  this.engine=Math.max(650/RPM,this.engine);

  const efficiency=clutchTorque*this.engine>=0?.88:1/.88;
  const axle=clutchTorque*gear*efficiency;
  const deltaOmega=this.wheels[2].omega-
   this.wheels[3].omega;

  const lsd=clamp(deltaOmega*8,
   -Math.abs(axle)*.36-24,
   Math.abs(axle)*.36+24);

  const halfWeight=MASS*9.81/2;

  const frontLoad=clamp(
   halfWeight-MASS*this.ax*.46/2.425,
   1200,MASS*9.81-1200
  );

  const rearLoad=MASS*9.81-frontLoad;
  const transfer=MASS*this.ay*.46/1.505;

  let fxSum=0;
  let fySum=0;
  let moment=0;
  let slipSound=0;

  for(let i=0;i<4;i++){
   const w=this.wheels[i];
   const front=i<2;
   const side=w.x>0?1:-1;
   const axleLoad=front?frontLoad:rearLoad;
   const sideLoad=clamp(
    transfer*.5,-axleLoad*.45,axleLoad*.45
   );

   w.load=axleLoad*.5-side*sideLoad;
   w.steer=front?this.steer:0;

   const s=Math.sin(w.steer);
   const c=Math.cos(w.steer);

   // Body axes: forward v, right u, clockwise yaw r.
   const forward=this.v-this.r*w.x;
   const sideways=this.u+this.r*w.y;

   const vx=forward*c+sideways*s;
   const vy=sideways*c-forward*s;

   const surface=this.wet?.72:1.05;
   const temperature=1-
    clamp(Math.abs(w.temp-65)*.001,0,.15);

   const grip=w.load*surface*temperature;

   w.slip=(w.omega*R-vx)/
    Math.max(2.7,Math.abs(vx),Math.abs(w.omega*R));

   w.alpha=Math.atan2(vy,Math.max(2.3,Math.abs(vx)));

   const sx=w.slip*9.5;
   const sy=-w.alpha*(front?7.4:6.7);

   const combined=Math.hypot(sx,sy);
   const breakaway=1-.17*clamp((combined-1.4)/3,0,1);

   const scale=combined>1e-6?
    grip*Math.tanh(combined)*breakaway/combined:0;

   let fx=sx*scale;
   let fy=sy*scale;

   // Bound tire reaction around zero speed.
   const correction=(w.omega*R-vx)/
    (h*(R*R/WHEEL_INERTIA+1/MASS));
   fx=clamp(fx,-Math.abs(correction),Math.abs(correction));

   const drive=front?0:axle*.5+(i===2?-lsd:lsd);
   const footBrake=input.brake*(front?1450:900);
   const rearBrake=!front?input.hand*3100:0;

   w.omega+=(drive-fx*R)*h/WHEEL_INERTIA;

   const brakeStep=(footBrake+rearBrake)*h/WHEEL_INERTIA;

   w.omega=Math.sign(w.omega)*
    Math.max(0,Math.abs(w.omega)-brakeStep);

   w.rotation=(w.rotation+w.omega*h)%(2*Math.PI);

   w.fx=fx;
   w.fy=fy;

   const bodyForward=fx*c-fy*s;
   const bodyRight=fx*s+fy*c;

   fxSum+=bodyForward;
   fySum+=bodyRight;
   moment+=bodyRight*w.y-bodyForward*w.x;

   const power=Math.abs(fx*(w.omega*R-vx))+
    Math.abs(fy*vy);

   w.heat=clamp(power/26000,0,1);
   w.temp=clamp(w.temp+
    (power*.00027-(w.temp-25)*.045)*h,25,170);

   slipSound=Math.max(slipSound,w.heat);
  }

  this.slipSound=slipSound;

  const drag=.5*1.225*.34*1.85;
  const speed=Math.hypot(this.v,this.u);

  fxSum-=drag*this.v*speed;
  fySum-=drag*this.u*speed;

  fxSum-=MASS*9.81*.014*Math.tanh(this.v*1.5);
  fySum-=MASS*9.81*.014*Math.tanh(this.u*1.5);

  const ax=fxSum/MASS;
  const ay=fySum/MASS;

  this.ax+=(ax-this.ax)*(1-Math.exp(-12*h));
  this.ay+=(ay-this.ay)*(1-Math.exp(-12*h));

  const oldV=this.v;
  const oldU=this.u;

  this.v+=(ax+this.r*oldU)*h;
  this.u+=(ay-this.r*oldV)*h;
  this.r+=moment/INERTIA*h;

  if(!input.gas&&Math.hypot(this.v,this.u)<.045&&
   Math.abs(this.r)<.025&&
   this.wheels.every(w=>Math.abs(w.omega)<.8)){
   this.v=0;
   this.u=0;
   this.r=0;
   for(const w of this.wheels)w.omega=0;
  }

  this.a+=this.r*h;

  const sa=Math.sin(this.a);
  const ca=Math.cos(this.a);

  this.x+=(sa*this.v+ca*this.u)*h;
  this.z+=(-ca*this.v+sa*this.u)*h;
 }

 collision(nx,nz){
  const s=Math.sin(this.a),c=Math.cos(this.a);

  let vx=s*this.v+c*this.u;
  let vz=-c*this.v+s*this.u;
  const normal=vx*nx+vz*nz;

  if(normal<0){
   vx-=normal*1.12*nx;
   vz-=normal*1.12*nz;
   this.v=vx*s-vz*c;
   this.u=vx*c+vz*s;
   this.r*=.65;

   if(normal<-3){
    this.score=0;
    this.driftTime=0;
    this.drifting=false;
   }
  }
 }
}
