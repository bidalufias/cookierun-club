import {expect,it} from 'vitest';
import {cardStory,finishMeasure,runContext,shareCard,type Photo} from '../src/finishCard';
import {Sim} from '../src/sim/sim';
import {ROUTES} from '../src/sim/route';
import {LOOKS} from '../src/runners';
import {screens} from '../src/ui';

function render(s:Sim,name:string){
  const labels:string[]=[];
  const pen=new Proxy({
    measureText:(t:string)=>({width:t.length*18}),
    fillText:(t:string)=>labels.push(t),
    createLinearGradient:()=>({addColorStop(){}}),
    createRadialGradient:()=>({addColorStop(){}})
  },{get:(obj,key)=>Reflect.get(obj,key)??(()=>{})});
  const c={getContext:()=>pen} as unknown as HTMLCanvasElement;
  const photo={runner:LOOKS[1],street:{naturalWidth:0},shop:{naturalWidth:790,naturalHeight:550},
    pose:{width:215,height:540}} as Photo;
  shareCard(c,s,photo,name);
  expect([c.width,c.height]).toEqual([1080,1920]);
  return labels;
}

it('labels the race, the runner and the shop independently on the exported card',()=>{
  const s=new Sim(17,ROUTES['3'],undefined,10);
  s.t=155.36;s.done=true;s.chips=677;s.specialSeconds=20;s.found=[...s.course.recipes];
  expect(runContext(s)).toBe('Kuala Lumpur  ·  3 km  ·  Standard');
  expect(finishMeasure(s)).toBe('2:35.3 min');
  expect(cardStory(s,'   ')).toBe('I reached Butterdash');
  const out=render(s,' Adib ');
  expect(out).toEqual(expect.arrayContaining(['COOKIE','RUN CLUB','02','HAKIM','Adib reached Butterdash',
    'FINISH TIME','2:35.3','min','13.6s before closing','10/10 SPECIAL COOKIES     /     677 CHIPS','Race me at cookierun.club']));
  expect(out).not.toContain('GOLD');
  expect(screens).toContain('id="cardPreview"');
  expect(screens).toContain('id="measureLabel"');
});

it('reserves gold and finish time for a completed Last Order run',()=>{
  const s=new Sim(17,ROUTES['5'],LOOKS[1].ratings,8,true);
  s.t=161;s.d=3497.7;s.expired=true;
  expect(finishMeasure(s)).toBe('3,497 m');
  const loss=render(s,'');
  expect(loss).toContain('Tart Theory closed before I arrived');
  expect(loss).toContain('Shop closed  ·  2:41.0 min');
  expect(loss).toContain('DISTANCE RUN');
  expect(loss).not.toContain('GOLD');
  expect(loss).not.toContain('FINISH TIME');
  s.expired=false;s.dead=true;
  expect(cardStory(s,'Adib')).toBe('Adib ran towards Tart Theory');
  s.dead=false;s.done=true;s.d=5000;s.chips=1100;
  const win=render(s,'Adib');
  expect(win).toContain('GOLD');
  expect(win).toContain('KUALA LUMPUR  ·  5 KM  ·  LAST ORDER');
  expect(win).toContain('55.0s before closing');
});

it('prints the one cookie, its rarity and earned chips on a current share card',()=>{
  const s=new Sim(82,ROUTES[3],undefined,11,false,95);
  s.done=true;s.chips=644;s.t=155.36;s.found=[9];
  const labels=render(s,'Adib');
  expect(labels).toContain('Semperit Dahlia');
  expect(labels).toContain('LEGENDARY   ·   644 CHIPS');
  expect(labels).toContain('min');
  s.found=[];
  expect(render(s,'Adib')).toContain('Cookie still hiding');
});
