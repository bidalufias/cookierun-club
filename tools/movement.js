// Isolated, offline-capable review of the same race renderer and simulation.
import * as THREE from 'three';
import '@fontsource/barlow-condensed/700-italic.css';
import { LOOKS } from '../src/runners';
import { ROUTES } from '../src/sim/route';
import { Sim, STEP, racePace } from '../src/sim/sim';
import { SpriteRunner } from '../src/gfx/spriteRunner';
import '../src/reaction.css';
import { reaction, expression } from '../src/gfx/reaction';
import { ritualPose } from '../src/gfx/routine';
import { samples, attract, light } from './testTrack';
import { drawFrame, prepareRunner } from '../src/gfx/frames';
import { RunnerMotion } from '../src/gfx/aina';

const $=s=>document.querySelector(s);
const stage=$('.stage'), load=$('#load'), slider=$('#timeline'), action=$('#action');
const renderer=new THREE.WebGLRenderer({alpha:true,canvas:$('canvas'),antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
const camera=new THREE.PerspectiveCamera(22,1,.1,20), world=new THREE.Scene(), actor=new SpriteRunner(true);
world.add(actor.root);
const cookie=samples(actor);
const warm=$('#warm'), pen=warm.getContext('2d');
const message=$('#message');
const labels={egg:'Rare cookie!',near:'Nyaris!',hurt:'Heart lost',best:'Personal best!'};
let emotion='',until=0;
const clips=[
  ['Start',120],['Run',150],['Lane change',100],['Jump and land',100],
  ['Slide',90],['Jump into slide',104],['Side impact',95],['Stumble',134],
  ['Final kilometre',150],['Finish',230],['Celebration',110],
  ['Warm-up',140],['Helmet save',162],['Magnet',175],['Teh Tarik',292],
  ['Sugar Rush',190],['Rain and spray',150],['Streetlights',180],['Tree shade',150],
  ['Uphill',150],['Downhill',150],['Rare cookie',122],['Near miss',145],
  ['Finish in air',230],['Finish in slide',230],['Personal best',230],['Last heart',118]
];
const styles=['Balanced form','Explosive drive','Quick steps','Fluid footwork','Powerful stride','Steady rhythm'];
let current=LOOKS[3], step=-1, clip=11, phase=0, end=0, frame=0, s, motion;
let ticket=0, ready=false, prev=0, paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
const obstacle=(kind,lane,d)=>s.course.obs.push({id:0,kind,lane,d,v:0,passed:false,smashed:false});
function tick(i) {
  if(i===16) {
    if(clip===2) s.move(-1);
    if(clip===3 || clip===5) s.jump();
    if(clip===4) s.duck();
    if(clip===6){obstacle('bus',1,s.d-1);s.move(1);}
    if(clip===7) obstacle('car',0,s.d+.1);
    if(clip===9 || clip===10 || clip===25) s.d=s.route.finish-.01;
    if(clip===12) s.helmet=true;
    if(clip===13) s.magnet=5;
    if(clip===14) s.boost=4.15;
    if(clip===15) s.rush=5;
    if(clip===21) s.course.eggs.push({id:1,kind:3,lane:0,d:s.d+.03,y:1,taken:false,missed:false});
    if(clip===22) {obstacle('car',0,s.d+2.2); s.move(1);}
    if(clip===23) s.jump();
    if(clip===24) s.duck();
    if(clip===26) {s.hearts=1;obstacle('car',0,s.d+.03);}
  }
  if(i===24 && (clip===23 || clip===24)) s.d=s.route.finish-.01;
  if((clip===12 || clip===15) && i===84) obstacle('car',0,s.d+.06);
  if(clip===13 && i>=23 && i%17===0) attract(s,i);
  if(clip===22 && i===76) s.move(-1);
  if(clip===2 && i===54) s.move(1);
  if(clip===5 && i===33) s.duck();
  for(let j=0;j<2;j++) {
    s.step();
    for(const e of s.events.splice(0)) {
      motion.event(e,s);
      const f=reaction(e,s.t,clip===25 ? s.t+.5 : null);
      if(f) {emotion=f; until=i+(f==='best'?160:66);}
    }
    phase=motion.advance(s,phase,STEP);
    if(s.done || s.dead) end+=STEP;
  }
}
function reset() {
  motion=new RunnerMotion(current.bib);
  s=new Sim(47,ROUTES[5],current.ratings);
  Object.assign(s.course,{obs:[],chips:[],eggs:[],powers:[]});
  phase=end=until=0; step=-1; emotion='';
  if(clip!==0) {
    s.d=clip===8 ? 4050 : clip===19?227:clip===20?369:clip===18?410:72; s.spd=racePace(s.d,s.ratings);
    for(let i=-60;i<0;i++) tick(i);
  }
  if(clip===10) for(let i=0;i<109;i++) tick(i);
}
function paint(n) {
  if(!ready) return;
  if(n<step || step<0) reset();
  while(step<n) {
    step++;
    tick(clip===10 ? 109+step : step);
  }
  const drawing=motion.exposure(s,phase,end);
  const w=stage.clientWidth,h=stage.clientHeight;
  const x=s.x*.18, turn=s.done ? THREE.MathUtils.smoothstep(end,.6,1.4) : 0;
  const span=[3,5,23].includes(clip) ? 4.66 : 2.72;
  const width=[2,6,22,26].includes(clip)?3.35:clip===13?4.6:[12,14,15].includes(clip)?2.96:2.20;
  const pixels=Math.min(h/span,w/width);
  camera.position.set(0,2.4-1.5*turn,8.25);
  camera.lookAt(0,0,0);
  camera.fov=Math.atan(h/(2*camera.position.length()*pixels))*360/Math.PI;
  camera.setViewOffset(w,h,0,-.434*h,w,h);
  camera.updateProjectionMatrix();
  stage.classList.toggle('night',clip===17 || clip>=12 && clip<=15);
  stage.classList.toggle('rain',clip===16);
  warm.hidden=clip!==11;
  renderer.domElement.hidden=clip===11;
  if(clip===11) {
    const pose=ritualPose(current.bib,n/60);
    if(warm.width!==renderer.domElement.width || warm.height!==renderer.domElement.height) {
      warm.width=renderer.domElement.width; warm.height=renderer.domElement.height;
    }
    const ratio=warm.width/w, zoom=ratio*pixels*.0044;
    pen.clearRect(0,0,warm.width,warm.height);
    pen.imageSmoothingQuality='high';
    drawFrame(pen,current.bib,pose.id,warm.width/2,warm.height*.934-zoom*pose.lift,zoom);
  } else {
    light(s,clip===17?0:1,clip===16?1:0);
    actor.root.position.set(x,s.y,0);
    actor.face(camera);
    actor.update({drawing,phase,speed:s.spd,body:motion.body,endTime:end},s);
    cookie(s,.89);
    renderer.render(world,camera);
  }
  const face=n<until ? emotion : '';
  if(message.dataset.key!==face+current.bib) {
    message.dataset.key=face+current.bib;
    message.hidden=!face;
    if(face) message.replaceChildren(expression(current.bib,face),labels[face]);
  }
  $('#feet').style.left=(w/2+x*pixels)+'px';
  $('#feet').style.width=pixels*(1.15-.28*s.y)+'px';
  slider.value=String(n);
  $('#time').textContent=(n+1)+' / '+clips[clip][1];
  slider.setAttribute('aria-valuetext','Frame '+(n+1)+' of '+clips[clip][1]);
}
function play(on) {
  paused=!on; prev=performance.now();
  $('#play').textContent=on?'Pause':'Play';
}
function seek(n) {
  play(false);
  frame=(n+clips[clip][1])%clips[clip][1]; paint(frame);
}
function selectClip() {
  clip=Number(action.value); step=-1; frame=0;
  slider.max=String(clips[clip][1]-1);
  paint(0);
}
function resize() {
  renderer.setSize(stage.clientWidth,stage.clientHeight,false);
  paint(Math.floor(frame));
}
async function choose(look) {
  const id=++ticket, at=frame;
  ready=false; load.hidden=false; load.textContent='Loading '+look.name+'…';
  current=look;
  $('.big').textContent=String(look.bib).padStart(2,'0');
  $('#name').textContent=look.name;
  stage.style.setProperty('--accent',look.top);
  document.querySelectorAll('nav button').forEach((b,i)=>b.setAttribute('aria-pressed',String(LOOKS[i]===look)));
  actor.dress(look);
  try {
    const loaded=await prepareRunner(look.bib);
    if(id!==ticket) return;
    if(!loaded) throw Error('Load');
    await actor.prepare(look.bib,renderer,()=>id===ticket);
    if(id!==ticket) return;

    ready=load.hidden=true; step=-1; frame=Math.min(at,clips[clip][1]-1);
    paint(Math.floor(frame));
  } catch {
    if(id===ticket) load.textContent='Select the runner to try again.';
  }
}
function animate(now) {
  if(!paused && ready && !document.hidden) {
    frame=(frame+Math.min(.08,Math.max(0,(now-prev)/1000))*60*Number($('#speed').value))%clips[clip][1];
    if(Math.floor(frame)!==step) paint(Math.floor(frame));
  }
  prev=now;
  requestAnimationFrame(animate);
}
LOOKS.forEach((look,i)=>{
  const b=document.createElement('button');
  b.style.setProperty('--pic',(20*i)+'%');
  b.innerHTML='<i></i><span><b>'+look.name+'</b><small>'+styles[i]+'</small></span>';
  b.onclick=()=>choose(look);
  $('.roster').append(b);
});
clips.forEach(([name],i)=>action.add(new Option(name,i)));
action.value=String(clip);
action.onchange=selectClip;
slider.oninput=()=>seek(+slider.value);
$('#play').onclick=()=>play(paused);
$('#prev').onclick=()=>seek(Math.floor(frame)-1);
$('#next').onclick=()=>seek(Math.floor(frame)+1);
document.addEventListener('keydown',e=>{
  if(e.target.matches('select,input'))return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault(); seek(Math.floor(frame)+(e.key==='ArrowLeft'?-1:1));
  }
});
new ResizeObserver(resize).observe(stage);
play(!paused); selectClip(); choose(current); requestAnimationFrame(animate);
