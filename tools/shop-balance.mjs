// node tools/shop-balance.mjs [layouts] [last KL date] [seconds off 3 km] [seconds off 5 km] [--last-orders] [--mixed]
// Reuse the real course, bot input, bonuses, obstacles, physics and timeout.
// Thin the available pickups with the same random draws for each runner.
import {createServer} from 'vite';
const lastOrders=process.argv.includes('--last-orders');
const mixed=process.argv.includes('--mixed');
const args=process.argv.slice(2).filter(arg=>arg!=='--last-orders'&&arg!=='--mixed');
const count=Number(args[0]||55);
if(!Number.isSafeInteger(count)||count<1)throw Error('Supply a positive layout count');
const end=args[1];
const noon=end && Date.parse(end+'T12:00:00+08:00');
if(end && (!Number.isFinite(noon)||new Date(noon).toISOString().slice(0,10)!==end))throw Error('Supply a KL date as YYYY-MM-DD');
const cuts={3:Number(args[2]||0),5:Number(args[3]||0)};
if(Object.values(cuts).some(x=>!Number.isSafeInteger(x)||x<0))throw Error('Use whole seconds to shorten the test clock');
const v=await createServer({
  configFile:false,server:{middlewareMode:true,hmr:false},
  appType:'custom',optimizeDeps:{noDiscovery:true}
});
try {
  const {ROUTES}=await v.ssrLoadModule('/src/sim/route.ts');
  const {dailySeed}=await v.ssrLoadModule('/src/sim/rng.ts');
  const {Sim}=await v.ssrLoadModule('/src/sim/sim.ts');
  const {LOOKS}=await v.ssrLoadModule('/src/runners.ts');
  const {drive}=await v.ssrLoadModule('/test/bot.ts');
  // Name, chip fraction, special fraction, power fraction, aim for special moves.
  const profiles=mixed ? [
    ['perfect',1,1,1,true],
    ...(lastOrders?[]:[.85,.75,.6].map(p=>[p*100+'% chips and power-ups',p,1,p,true]))
  ] : [
    ['perfect',1,1,1,true],['safe',1,1,1,false],['club',.64,.64,.6,true],
    ['expert',.9,.9,.8,true],['skilled',.85,.85,.8,true],['close',.8,.8,.75,true],
    ...(lastOrders ? [] : [['steady',.75,.75,.75,true]]),
    ['casual',.45,.4,.5,false],['sparse',.23,.2,.15,false],['pure',0,0,0,false]
  ];
  const mean=(rows,k)=>rows.length ? +(rows.reduce((sum,row)=>sum+row[k],0)/rows.length).toFixed(2) : null;
  for(const route of Object.values(ROUTES)) {
    const cut=cuts[route.id];
    for(const [name,rate,find,power,hunt] of profiles) {
      const runs=LOOKS.map(runner=>{
        const rows=[];
        for(let i=1;i<=count;i++) {
          let seed=end ? dailySeed(noon-(i-1)*86400000) : i;
          if(mixed){
            const j=i-1, group=Math.floor(count/4);
            seed=j<group ? i : j<2*group ?
              dailySeed((noon||Date.parse('2026-12-27T04:00:00Z'))-(j-group)*86400000) :
              (Math.imul(j+177,76474329)>>>0)%90000000+1000000;
          }
          const s=new Sim(seed,route,runner.ratings,undefined,lastOrders);
          let q=seed*707;
          const rand=()=>((q=(Math.imul(1664525,q)+1013904223)>>>0)/4294967296);
          for(const chip of s.course.chips)if(rand()>=rate)chip.taken=true;
          if(!mixed)for(const e of s.course.eggs)if(rand()>=find)e.missed=true;
          for(const p of s.course.powers)if(rand()>=power)p.taken=true;
          // A shorter clock shifts every tick equally. Check the lowest balance
          // so a late pickup cannot rescue a run that would have already ended.
          let lowest=s.opening;
          while(!s.over&&s.t<390){
            drive(s,hunt);s.step();s.events.length=0;
            lowest=Math.min(lowest,s.timeLeft);
          }
          rows.push({t:s.t,chips:s.chips,found:s.found.length,bonus:s.extraTime,
            hearts:s.hearts,done:s.done,spare:s.timeLeft,shortWin:s.done && lowest>cut+1e-8});
        }
        return rows;
      });
      console.log(lastOrders?'Last Orders':'Standard',route.id+' km',name,'out of',count,'each');
      console.table(runs.map((rows,i)=>({
        runner:LOOKS[i].name,wins:rows.filter(r=>r.done).length,
        clean:rows.filter(r=>r.done&&r.hearts===3&&r.found===1).length,
        meanDuration:mean(rows,'t'),chips:mean(rows,'chips'),
        specials:mean(rows,'found'),bonus:mean(rows,'bonus'),
        meanSpare:mean(rows.filter(r=>r.done),'spare'),
        ...(cut ? {['winsWith'+cut+'sLess']:rows.filter(r=>r.shortWin).length} : {})
      })));
    }
  }
} finally {await v.close()}
