export class RotaryAudio{
 constructor(){
  this.ctx=null;
  this.ready=false;
  this.volume=.5;
  this.previousGas=0;
  this.previousBoost=0;
  this.previousCut=0;
  this.previousGear=1;
  this.lastPop=-1;
 }

 async start(){
  if(this.ctx){
   await this.ctx.resume();
   this.ready=true;
   return;
  }

  const AC=window.AudioContext||window.webkitAudioContext;
  if(!AC)throw new Error("Web Audio پشتیبانی نمی‌شود.");

  this.ctx=new AC();
  const c=this.ctx;
  await c.resume();

  this.master=c.createGain();
  this.master.gain.value=this.volume;

  this.compressor=c.createDynamicsCompressor();
  this.compressor.threshold.value=-15;
  this.compressor.knee.value=10;
  this.compressor.ratio.value=9;
  this.compressor.attack.value=.004;
  this.compressor.release.value=.12;

  this.master.connect(this.compressor);
  this.compressor.connect(c.destination);

  const real=new Float32Array(25);
  const imag=new Float32Array(25);

  for(let i=1;i<25;i++){
   imag[i]=Math.exp(-i*.13)*
    (i%3===0?.65:1);
  }

  const wave=c.createPeriodicWave(real,imag);

  this.pulse=c.createOscillator();
  this.pulse.setPeriodicWave(wave);
  this.pulse.frequency.value=38;

  this.exhaust=c.createBiquadFilter();
  this.exhaust.type="lowpass";
  this.exhaust.frequency.value=480;
  this.exhaust.Q.value=1.8;

  this.engineGain=c.createGain();
  this.engineGain.gain.value=.22;

  this.pulse.connect(this.exhaust);
  this.exhaust.connect(this.engineGain);
  this.engineGain.connect(this.master);

  this.resonance=c.createBiquadFilter();
  this.resonance.type="bandpass";
  this.resonance.frequency.value=115;
  this.resonance.Q.value=2.5;

  this.low=c.createGain();
  this.low.gain.value=.26;

  this.pulse.connect(this.resonance);
  this.resonance.connect(this.low);
  this.low.connect(this.master);

  this.whine=this.tone("triangle",380,.025);
  this.turbo=this.tone("sine",1300,0);
  this.turbo2=this.tone("sine",2200,0);

  this.buffer=c.createBuffer(
   1,Math.floor(c.sampleRate*2),c.sampleRate
  );

  const data=this.buffer.getChannelData(0);
  for(let i=0;i<data.length;i++){
   data[i]=Math.random()*2-1;
  }

  this.intake=this.noise(750,1.5);
  this.wind=this.noise(450,.6);
  this.tires=this.noise(1600,2.5);

  this.pulse.start();
  this.ready=true;
 }

 tone(type,freq,level){
  const c=this.ctx;
  const osc=c.createOscillator();
  const gain=c.createGain();
  osc.type=type;
  osc.frequency.value=freq;
  gain.gain.value=level;
  osc.connect(gain);
  gain.connect(this.master);
  osc.start();
  return {osc,gain};
 }

 noise(freq,q){
  const c=this.ctx;
  const src=c.createBufferSource();
  const filter=c.createBiquadFilter();
  const gain=c.createGain();

  src.buffer=this.buffer;
  src.loop=true;

  filter.type="bandpass";
  filter.frequency.value=freq;
  filter.Q.value=q;
  gain.gain.value=0;

  src.connect(filter);
  filter.connect(gain);
  gain.connect(this.master);
  src.start();

  return {src,filter,gain};
 }

 set(param,value,smoothing=.025){
  if(!Number.isFinite(value))return;
  param.setTargetAtTime(
   value,this.ctx.currentTime,smoothing
  );
 }

 flutter(boost){
  if(!this.ready||boost<.2)return;

  const c=this.ctx;
  const t=c.currentTime;
  const src=c.createBufferSource();
  const filter=c.createBiquadFilter();
  const gain=c.createGain();

  src.buffer=this.buffer;
  filter.type="bandpass";
  filter.frequency.setValueAtTime(3400,t);
  filter.frequency.exponentialRampToValueAtTime(750,t+.42);
  filter.Q.value=1.2;

  gain.gain.setValueAtTime(.001,t);

  for(let i=0;i<5;i++){
   const start=t+i*.076;
   const level=.46*boost*Math.pow(.75,i);

   gain.gain.linearRampToValueAtTime(
    Math.max(.002,level),start+.008);
   gain.gain.exponentialRampToValueAtTime(
    .003,start+.067);
  }

  src.connect(filter);
  filter.connect(gain);
  gain.connect(this.master);
  src.start(t);
  src.stop(t+.45);

  src.onended=()=>{
   src.disconnect();
   filter.disconnect();
   gain.disconnect();
  };
 }

 pop(level=.3){
  if(!this.ready)return;

  const c=this.ctx;
  const t=c.currentTime;

  if(t-this.lastPop<.035)return;
  this.lastPop=t;

  const osc=c.createOscillator();
  const gain=c.createGain();
  const src=c.createBufferSource();
  const noiseGain=c.createGain();

  osc.type="triangle";
  osc.frequency.setValueAtTime(155,t);
  osc.frequency.exponentialRampToValueAtTime(33,t+.095);

  gain.gain.setValueAtTime(level,t);
  gain.gain.exponentialRampToValueAtTime(.001,t+.11);

  src.buffer=this.buffer;
  noiseGain.gain.setValueAtTime(level*.35,t);
  noiseGain.gain.exponentialRampToValueAtTime(.001,t+.045);

  osc.connect(gain);
  gain.connect(this.master);

  src.connect(noiseGain);
  noiseGain.connect(this.master);

  osc.start(t);
  osc.stop(t+.12);
  src.start(t);
  src.stop(t+.06);

  osc.onended=()=>{
   osc.disconnect();
   gain.disconnect();
   src.disconnect();
   noiseGain.disconnect();
  };
 }

 update(car){
  if(!this.ready||this.ctx.state!=="running")return;

  const t=this.ctx.currentTime;
  const rpm=car.rpm;
  const gas=car.throttle;
  const boost=car.boost;
  const freq=rpm/30;

  const idle=Math.max(0,Math.min(1,(2000-rpm)/800));

  const brap=.5+
   .26*Math.sin(t*27.5+.65*Math.sin(t*5.2))+
   .15*Math.sin(t*42.1)+
   .09*Math.sin(t*17.4);

  const pulseLevel=1-idle*.82+
   idle*.82*Math.max(.08,brap);

  const ignition=car.cut?.025:1;

  this.set(this.pulse.frequency,freq,.012);

  this.set(this.engineGain.gain,
   (.28+.2*gas)*pulseLevel*ignition,.008);

  this.set(this.low.gain,
   (.28+.12*gas)*pulseLevel*ignition,.009);

  this.set(this.exhaust.frequency,
   370+rpm*.43+gas*1100);

  this.set(this.resonance.frequency,
   95+rpm*.012);

  this.set(this.whine.osc.frequency,
   90+freq*3.04);

  this.set(this.whine.gain.gain,
   .012+gas*.035);

  this.set(this.turbo.osc.frequency,
   900+car.spool*3600,.045);

  this.set(this.turbo2.osc.frequency,
   1300+car.spool*4400,.055);

  this.set(this.turbo.gain.gain,
   car.spool*.075);

  this.set(this.turbo2.gain.gain,
   boost*.018);

  this.set(this.intake.filter.frequency,
   500+rpm*.24);

  this.set(this.intake.gain.gain,
   .014+gas*.095+boost*.07);

  this.set(this.wind.gain.gain,
   Math.min(.23,car.speed*.0025));

  this.set(this.tires.gain.gain,
   Math.min(.26,car.slipSound*.32));

  this.set(this.tires.filter.frequency,
   1150+car.slipSound*850);

  if(this.previousGas>.35&&gas<.35&&
   this.previousBoost>.15){
   this.flutter(Math.max(boost,this.previousBoost));
  }

  if(car.cutCount!==this.previousCut){
   if(car.cutCount>this.previousCut)this.pop(.36);
   this.previousCut=car.cutCount;
  }

  if(car.gear!==this.previousGear){
   if(rpm>3500)this.pop(.17);
   this.previousGear=car.gear;
  }

  this.previousGas=gas;
  this.previousBoost=boost;

  this.set(this.master.gain,this.volume,.045);
 }

 pause(){
  if(this.ctx)this.ctx.suspend().catch(()=>{});
 }

 resume(){
  if(this.ctx)this.ctx.resume().catch(()=>{});
 }
}
