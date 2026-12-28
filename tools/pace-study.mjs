// node tools/pace-study.mjs [layouts] [last KL date]
// Compare unassisted running with full collection on unchanged race physics.
import {createServer} from 'vite';
const count=Number(process.argv[2]||60),end=process.argv[3]||'2026-12-27';
const noon=Date.parse(end+'T12:00:00+08:00');
if(!Number.isSafeInteger(count)||count<1||!Number.isFinite(noon)||new Date(noon).toISOString().slice(0,10)!==end)throw Error('Check layout count and end date.');
const v=await createServer({configFile:false,server:{middlewareMode:true,hmr:false},appType:'custom',optimizeDeps:{noDiscovery:true}});
try {
  const {ROUTES}=await v.ssrLoadModule('/src/sim/route.ts');
  const {dailySeed}=await v.ssrLoadModule('/src/sim/rng.ts');
  const {LANE}=await v.ssrLoadModule('/src/sim/course.ts');
  const {Sim,STEP}=await v.ssrLoadModule('/src/sim/sim.ts');
  const {LOOKS}=await v.ssrLoadModule('/src/runners.ts');
  const {drive}=await v.ssrLoadModule('/test/bot.ts');
  const probes=[0,1,5,15,30,60,90,120,150,175,210];
  const mean=a=>a.length ? Number((a.reduce((s,x)=>s+x,0)/a.length).toFixed(3)) : null;
  const empty=runner=>{
    const sim=new Sim(17,ROUTES[5],runner.ratings);
    sim.course.obs.length=sim.course.chips.length=sim.course.eggs.length=sim.course.powers.length=0;
    return sim;
  };
  const solo=LOOKS.map(r=>{
    const s=empty(r);
    return probes.map(t=>{while(s.t+STEP/2<t)s.step();return s.spd;});
  });
  const lane=LOOKS.map(r=>{
    const s=empty(r);s.move(1);
    while(s.x<.9*LANE && s.t<1)s.step();
    if(s.x<.9*LANE)throw Error('Lane test failed');
    return {runner:r.name,lane90ms:Math.round(1000*s.t)};
  });
  console.table(lane);
  const speeds={};
  for(const route of Object.values(ROUTES)) {
    const runs=[],samples=probes.map(()=>[]);
    for(let i=0;i<count;i++) for(const r of LOOKS){
      const s=new Sim(dailySeed(noon-i*86400000),route,r.ratings);
      let rushing=0,tea=0,peak=0,probe=0,early=0,late=0,earlyRows=0,lateRows=0,row=0;
      const rows=[...new Set(s.course.obs.map(o=>o.d))].sort((a,b)=>a-b);
      while(!s.over && s.t<380){
        if(probe<probes.length && s.t+STEP/2>=probes[probe])samples[probe++].push(s.spd);
        if(s.rush>0)rushing++;else if(s.boost>0)tea++;
        const turn=s.lane,jumps=s.jumps,rolls=s.rolls;
        drive(s,true);s.step();s.events.length=0;
        peak=Math.max(peak,s.spd);
        const moves=Number(turn!==s.lane)+s.jumps-jumps+s.rolls-rolls;
        if(s.t<=60)early+=moves;
        if(s.t>90 && s.t<=150)late+=moves;
        while(row<rows.length&&rows[row]<=s.d){
          row++;
          if(s.t<=60)earlyRows++;
          if(s.t>90&&s.t<=150)lateRows++;
        }
      }
      if(!s.done||s.found.length!==s.course.recipes.length)throw Error('Incomplete hunt at '+s.course.seed+' for '+r.name);
      runs.push({seconds:s.t,speed:route.finish/s.t,peak,rushPct:100*rushing*STEP/s.t,teaPct:100*tea*STEP/s.t,early,late,earlyRows,lateRows});
    }
    speeds[route.id]=samples.map(mean);
    console.log(route.id+' km full collection',runs.length,'runs. Early 0 to 60s, late 90 to 150s.');
    console.log(Object.fromEntries(Object.keys(runs[0]).map(k=>[k,mean(runs.map(r=>r[k]))])));
  }
  console.log('Instantaneous speed, mean course metres per second, null after finishing.');
  console.table(probes.map((t,i)=>({t,unassisted:mean(solo.map(r=>r[i])),hunt3:speeds[3][i],hunt5:speeds[5][i]})));
}finally{await v.close()}
