import { chaseLens, chaseView } from './gfx/chaseView';
import { PadEdges } from './pad';
import { FrameMeter } from './performance';
import { strikeX } from './gfx/runnerRig';
import { loadScenery } from './gfx/surfaces';
import { loadArt, loadCollection } from './gfx/art';
import { prepareRunner, resultPose } from './gfx/frames';
import {Club} from './online/club';
import {send,type Session} from './online/network';
import {project} from './online/endpoint';
import {createAnalytics} from './analytics';
import {installPrivacy} from './privacy';
import {steer} from './online/race';
import {COLOURS,HZ,type Key,type Submit} from './online/types';
import { expression, reaction, type Reaction } from './gfx/reaction';
import { elapsed, distanceLabel } from './hud';
import { ChipBank } from './chipBank';
import { screens, routeName, runnerRatings } from './ui';
import { RunSwipe } from './swipe';
import { snd, store, trial } from './audioSession';
import { COOKIES, drawCookie } from './cookies';
import { drawDrop, DROPS } from './sim/drops';
import { ORIGINAL, SETS, TIERS } from './sim/collection';
import { Closing, spare } from './closing';
import { SHOPS, specialTime } from './sim/shop';
import { shopfront } from './shopArt';
import { CookieBook } from './book';
import { U } from './gfx/shade';
import { Stage } from './gfx/stage';
import { CURRENT_RULES, LANE, type Kind } from './sim/course';
import { LEGACY_3, LEGACY_5, ROUTES, isRoute, type Route, type RouteId } from './sim/route';
import { dailySeed } from './sim/rng';
import { ROLL, RUSH, STEP, Sim, type Ev } from './sim/sim';
import { RunnerMotion } from './gfx/aina';
import { Portrait } from './portrait';
import { LOOKS, selectionFor } from './runners';
import { keepDrop, discoveries, type Pickup, parSeconds, canPlayLastOrders, levelOf, load, writeSave, missions, settle, streakNow, type RunStats, type Save } from './meta';
import { challengeUrl, clock, ghostAt, packTrace, readChallenge, toBlob, unpackTrace, type Trace } from './share';

import { paintFinish, shareCard, runContext, finishMeasure, type Photo } from './finishCard';
import boulevard from './assets/kl/boulevard.webp';
import './finish.css';


const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.25 : 1;
const touch = matchMedia('(pointer: coarse)').matches;
const metres = (n: number) => `${Math.floor(n).toLocaleString('en')} m`;

// Keep the game description and controls readable even without JavaScript or WebGL.
$('#ui').insertAdjacentHTML('afterbegin', screens);
installPrivacy();
if(COOKIES.length>20||Object.keys(ROUTES).length>2){
  const shops=Object.values(ROUTES);
  $('#guideRecipes').textContent='Collect '+COOKIES.length+' flavours across '+shops.length+' shops. Each run hides one collectible.';
  const guide=(mode:'seconds'|'lastOrders')=>shops.map(({id,km})=>SHOPS[id].name+' ('+km+' km) '+elapsed(SHOPS[id][mode])).join(' · ');
  $('#guideStandard').textContent='Standard starting clocks. '+guide('seconds');
  $('#guideOrders').textContent='Finish Standard at a shop to unlock Last Order and race for its gold stamp. '+guide('lastOrders');
}
const chipBank = new ChipBank($('#chipFlights'), $('#chipBank'), calm < 1);
const bootScreen = $('#boot');
const closing=new Closing();
const street=new Image();
street.src=boulevard;
$('#loadingStep').textContent = 'Loading street art…';
$('#retry').onclick = () => location.reload();
const portrait = new Portrait($('#title .portrait'));

const DIED: Record<Kind, string> = {
  barrier: 'Tripped on a barrier', trench: 'Fell into a pothole', beam: 'Head met signboard', car: 'Kissed a hatchback', taxi: 'The teksi won', van: 'Flattened by a parked van',
  bus: 'You are not faster than the bus', stall: 'Took out a hawker stall', lorry: 'Ran into a lorry', bike: 'The abang rider did not brake',
};
/** Where the start screen stands: Jalan TAR with Merdeka 118 at the end of it, or Jalan Ampang under the Twin Towers. */
const TITLE_AT: Record<RouteId, number> = { 3: 2130, 5: 2640 };
for(const r of Object.values(ROUTES)) TITLE_AT[r.id]??=r.finish*.65;
type Mode = 'title' | 'run' | 'dead' | 'won' | 'over' | 'pause';
interface Best { d: number; time: number | null; eggs: number; trace: string }
let friend = readChallenge();
const analytics=createAnalytics(project);
analytics.visit(friend?.route);
let runMetrics:ReturnType<typeof analytics.begin>;
let bookFirst = !friend && new URLSearchParams(location.search).get('book')==='1';
const saved = store.get('route');
let route: Route = friend?.legacy ? (friend.route==='5' ? LEGACY_5 : LEGACY_3) : ROUTES[friend?.route ?? (isRoute(saved) ? saved : '3')];
let stage: Stage, sim = new Sim(1, route), mode: Mode = 'title', kind: 'daily' | 'fresh' | 'friend' | 'live' = 'daily';
let prevX=0, prevY=0;
let acc = 0, now = 0, slow = 0, hit = 0, endT = 0, partyT = 0, phase = 0, titleD = TITLE_AT[route.id], place = -1, hurt = 0;
let cameraFloor=0;
const cam = { x: 0, y: 0, roll: 0, fov: 60, dip: 0, air: 0, slide: 0, shake: 0, rush: 0, side: 0, turn: Math.PI, go: 0, spin: 0, land: 0, punch: 0 };
let motion = new RunnerMotion();
let rival: { trace: Trace; name: string; color: string } | null = null, prev: Best | null = null;
let pickup:Pickup|undefined, pendingAt=0;
let save: Save = restoreProgress(), tut = Number(store.get('tut')) || 0, tipOn = false, count = 0, ladder = 0, chipAt = -9;
/** The runner on screen, who may still be locked, and the one you last ran as. */
let who = selectionFor(store.get('who'));
const open = (i: number) => trial || LOOKS[i].level <= levelOf(save.chips).level;
if (!open(who)) who = 0;

type Screen = 'board' | 'entry' | 'room' | 'boot' | 'title' | 'runners' | 'routes' | 'settings' | 'club' | 'book' | 'hud' | 'pause' | 'over' | 'details' | 'sharing';
let screen: Screen | 'boot' = 'boot';
let selected = who, pending = route.id, shuffle = false, titleRise = 0;
let lastOrders=false, pendingOrders=false;
let returnTo: HTMLElement | null = null;
const routeTitle = () => `${sim.opening ? SHOPS[route.id].name : routeName(route.id)} · ${route.km} km`;
function only(next: Screen) {
  const panel = $('#' + next);
  if (panel.classList.contains('panel') || next === 'runners') {
    returnTo = document.activeElement as HTMLElement | null;
  }
  screen = next;
  game.classList.toggle('lobby',mode === 'title');
  for (const el of document.querySelectorAll<HTMLElement>('#ui > .layer')) {
    el.classList.toggle('off', el !== panel);
    el.inert = el !== panel;
  }
  for (const el of panel.querySelectorAll('.routeLabel')) el.textContent = routeTitle();
  const sheet = panel.querySelector('.sheet');
  if (sheet) sheet.scrollTop = 0;
  if (sheet || next === 'runners') panel.querySelector('button')?.focus({ preventScroll: true });
}
function closePanel() {
  if(screen==='book' && album.back())return;
  if(screen==='room')club.close();
  if((screen==='book'||screen==='board')&&bootScreen.classList.contains('unavailable')){only('boot');return;}
  if(screen==='book' && bookFirst) return enterGame();
  if (screen === 'pause') { pause(false); return; }
  if (screen === 'runners') { who = selected; dress(); void loadSelection(); }
  if (screen === 'routes') light(dayBefore);
  only(mode === 'over' ? 'over' : 'title');
  returnTo?.focus({ preventScroll: true });
}

// best run per route and day, so today's street remembers you. Keeps the latest sixteen.
function bests(): Record<string, Best> { try { return JSON.parse(store.get('bests') ?? '{}') ?? {}; } catch { return {}; } }
function restoreProgress(): Save {
  const history=bests();
  // Credit earlier timed wins before retiring their times and ghost inputs.
  const progress=load(store.get('save'),history);
  const keys=Object.keys(history);
  const retained=keys.filter(k=>!/^[35](?:v[1-6])?(?:-orders)?-\d+$/.test(k));
  if(retained.length!==keys.length && store.set('save',writeSave(progress,store.get('save')))) {
    store.set('bests',JSON.stringify(Object.fromEntries(retained.map(k=>[k,history[k]]))));
  }
  store.remove('runs');
  return progress;
}
const key = (seed: number, r=route, orders=sim.lastOrders) => `${r.road ? r.id+'v'+(friend?.rules ?? CURRENT_RULES) : r.id}${orders?'-orders':''}-${seed}`;
const better = (a: Best, b: Best | null) => !b || (a.time !== null && (b.time === null || a.time < b.time)) || (a.time === null && b.time === null && a.d > b.d);

const todo = (id: string, lines: ReturnType<typeof missions>) => { $(id).innerHTML = lines.map((m) => `<li class="${m.done ? 'ok' : ''}"><span>${m.text}</span><b class="num">${m.done ? `+${m.reward}` : `${m.n.toLocaleString('en')}/${m.goal.toLocaleString('en')}`}</b><i style="--v:${m.done ? 1 : m.n / m.goal}"></i></li>`).join(''); };
function tally() {
  const g = $<HTMLCanvasElement>('#jar').getContext('2d')!;
  g.clearRect(0,0,48,48);
  const has=sim.found.length>0;
  drawCookie(g,sim.found.at(-1)??sim.course.recipes[0],24,24,21,!sim.course.single||has);
  $('#eggs b').textContent=sim.found.length+'/'+sim.course.recipes.length;
  $('#eggs').setAttribute('aria-label',sim.course.single ? (has?COOKIES[sim.found[0]].name+' collected':'One mystery cookie') : sim.found.length+' cookies found');
}
function bankDrop(){
  if(!sim.course.single || !sim.found.length || pickup)return;
  pickup=keepDrop(save,route.id,sim.found[0],dailySeed());
  store.set('save',writeSave(save,store.get('save')));
}
function jar(id: string, found: number[]) {
  const c = $<HTMLCanvasElement>(id), g = c.getContext('2d')!, s = c.width / sim.course.recipes.length; g.clearRect(0, 0, c.width, c.height);
  sim.course.recipes.forEach((id,i)=>drawCookie(g,id,(i+.5)*s,c.height/2,Math.min(s,c.height)*.44,found.includes(id)));
  c.setAttribute('aria-label', `${found.length} of ${sim.course.recipes.length} cookies found`);
}
let lastFace:Reaction|null=null,faceUntil=0;
function pop(text: string, cls = '', sub = '', face:Reaction|null=null) {
  if(face) {lastFace=face; faceUntil=sim.t+.38;}
  const e = document.createElement('div'); e.className = 'pop ' + cls; e.textContent = text; if (sub) { const s = document.createElement('small'); s.textContent = sub; e.append(s); }
  // Give the one collectible its own beat while the runner keeps moving.
  if(sim.course.single && $('#pops .egg') && sim.t-pendingAt<1.4 && !['last','sm'].includes(cls))return;
  if(lastFace && sim.t<faceUntil && cls!=='last') {
    e.classList.add('with-face');
    e.prepend(expression(LOOKS[selected].bib,lastFace));
  }
  // One short message above the road, even when events arrive together.
  $('#pops').replaceChildren(e);
  // The face finishes its flinch before the text has finished fading.
  e.onanimationend = event => { if (event.target===e) e.remove(); };
}
function light(day: boolean, instant = false) {
  game.dataset.sky = day ? 'day' : 'night';
  stage.dayGoal = day ? 1 : 0; if (instant) stage.day = stage.dayGoal; snd.day = day; store.set('light', day ? 'day' : 'night');
  $('#day').setAttribute('aria-pressed', String(day)); $('#night').setAttribute('aria-pressed', String(!day)); $('meta[name=theme-color]').setAttribute('content', day ? '#3f8fd0' : '#1a2a60');
}
function streetView() {
  game.dataset.style='street';
  stage.street();
  store.set('visualStyle','street');
}

// A request can resolve after the race has already been paused or closed.
let lock:WakeLockSentinel|undefined, lockVersion=0;
function keepAwake(on:boolean) {
  const ticket=++lockVersion;
  if(lock)void lock.release().catch(()=>{});
  lock=undefined;
  if(!on || document.hidden || !navigator.wakeLock)return;
  void navigator.wakeLock.request('screen').then(token=>{
    if(ticket===lockVersion)lock=token;
    else void token.release().catch(()=>{});
  }).catch(()=>{}); // Power-saving mode and non-secure origins can deny it.
}

const meter=new FrameMeter(),livePerf=$('#livePerf');
const reports=document.querySelectorAll<HTMLElement>('.perfReport');
const perfQuery=new URLSearchParams(location.search).get('perf');
let measure=perfQuery===null ? store.get('perf')==='1' : perfQuery==='1';
let changes=0;
function showStats() {
  $('#statsBtn').setAttribute('aria-pressed',String(measure));
  livePerf.hidden=!measure;
}
showStats();
$('#statsBtn').onclick=()=>{
  measure=!measure;store.set('perf',measure?'1':'0');showStats();
};
function runReport() {
  const r=meter.report(),c=stage.renderer.domElement;
  for(const el of reports) {
    el.hidden=!measure || !r.frames;
    if(!el.hidden)el.textContent=[
      r.fps+' FPS average · '+r.seconds+' s active',
      'P95 '+r.p95+(r.p95===1000?'+':'')+' ms · '+r.stalls+' frames over 50 ms',
      c.width+' × '+c.height+' · '+(stage.quality.changes-changes)+' quality changes',
    ].join('\n');
  }
}

let online:Session|undefined,entry:Submit|undefined,attempt=0;
let warningUntil=0;
let placing='';
const pausePath=$('#hold path').getAttribute('d')!;
const dots:HTMLElement[]=[];
function start(k: typeof kind, seed?: number) {
  if (!open(who)) return;
  lastFace=null; faceUntil=0;
  lastMetre=-1;meter.reset();livePerf.textContent='FPS';changes=stage.quality.changes;
  last=performance.now(); pace=1; slowZoom=prevX=prevY=0;
  kind = k; const s = seed ?? (k === 'daily' ? dailySeed() : k === 'friend' && friend ? friend.seed : Math.floor(Math.random() * 1e9));
  const current=++attempt;
  if(k!=='live')online=undefined;
  placing='';entry=undefined;pickup=undefined;pendingAt=0;
  const bib=LOOKS[selected].bib;
  const metrics=runMetrics=analytics.begin(route.id,k,bib);
  const position=$('#position');
  warningUntil=0;
  position.removeAttribute('role');
  position.textContent='';
  if(online?.race){
    sim=online.race.sims[online.me];
    entry={code:online.snap.code};
  }else{
    const rules = friend?.rules ?? CURRENT_RULES;
    // Solo Last Order changes only the deadline. All its finishes are valid
    // ordinary elapsed-time replays. Live races and shared ghosts keep their clock.
    const orders=(k==='daily'||k==='fresh') && lastOrders && canPlayLastOrders(save,route.id);
    const draw=k==='friend'?friend?.draw:drawDrop(route,discoveries(save));
    sim=new Sim(s,route,LOOKS[selected].ratings,rules,orders,draw);
    // Preview-only crew trials stay local. Never create a leaderboard ticket
    // for a solo test, even when the preview can reach the online verifier.
    if(route.road && !trial) {
      const run={ticket:'',inputs:[],rules} as Extract<Submit,{ticket:string}>;
      entry=run;
      void send<{ticket:string}>({op:'begin',route:route.id,seed:s,bib,...(sim.course.single?{draw:sim.course.draw}:{})},23000,rules)
        .then(({ticket})=>{
          if(typeof ticket!=='string'||!ticket)throw Error('No race ticket');
          if(current===attempt && entry===run)run.ticket=ticket;
          metrics?.ticket(true);
        })
        .catch(()=>{
          metrics?.ticket(false);
          if(current!==attempt || entry!==run)return;
          entry=undefined;
          // The place banner is unused in solo races. Keep the warning clear of
          // pickup announcements and give the runner time to read it after pausing.
          position.setAttribute('role','status');
          position.style.color='var(--gold)';
          position.hidden=false;
          position.textContent='Local run · Leaderboard unavailable';
          warningUntil=sim.t+8;
        });
    }
  }
  cameraFloor=sim.y; prevX=sim.x;
  position.hidden=!online;
  $('#hold').setAttribute('aria-label',online?'Leave race':'Pause');
  $('#hold path').setAttribute('d',online?'M5 5l14 14M5 19 19 5':pausePath);
  for(const marker of dots)marker.remove();
  dots.length=0;
  if(online)for(let i=0;i<online.snap.players.length;i++) {
    const marker=document.createElement('b');
    marker.className='rivalDot';marker.style.background=COLOURS[i];
    marker.hidden=i===online.me;dots.push(marker);$('#prog').after(marker);
  }
  motion = new RunnerMotion(LOOKS[selected].bib); stage.reset(sim.course.recipes); prev = bests()[key(s)] ?? null;
  rival = online ? null : k === 'friend' && friend ? { trace: friend.trace, name: friend.name || 'your friend', color: '#40e0ff' } : prev ? { trace: unpackTrace(prev.trace), name: 'your best', color: '#5ae1cb' } : null;
  stage.ghostColor(rival?.color ?? '#40e0ff'); $('#gdot').hidden = !rival; $('#gdot').style.background = $('#gdot').style.boxShadow = ''; if (rival) $('#gdot').style.background = rival.color;
  mode = 'run'; phase = 0; acc = slow = hit = endT = partyT = hurt = 0; place = -1; Object.assign(cam, { x: 0, y: 0, roll: 0, dip: 0, air: 0, slide: 0, shake: 0, rush: 0, side: 0, fov: 58, go: 1, spin: 0, land: 0, punch: 0 }); if (cam.turn < 1) cam.turn = 0;
  $('#end').hidden = true;
  $('#phelmet').hidden = $('#pmagnet').hidden = $('#pteh').hidden = true;
  $('#hud').classList.remove('ended', 'counting');
  $('#distance span').textContent = `/ ${route.km} km`;
  $('#tip').dataset.dir = '';
  only('hud'); $('#pops').replaceChildren(); $('#hud').classList.remove('rush'); tally(); hearts(); closing.reset(sim); ladder = 0; chipAt = -9; count = 0; tipOn = false; $('#tip').hidden = true; $('#count').textContent = '';
  chipBank.reset(sim.chips);
  snd.race(route.id); if(!online) snd.play('go'); stage.fin.uniforms.uFlash.value.setRGB(0.9, 0.65, 0.4); pop(rival ? 'Racing ' + rival.name : sim.opening ? SHOPS[route.id].name : route.legs[0].name, 'place',sim.course.single?'One hidden cookie · 20 chips = +1s':sim.opening ? '20 chips = +1s' : ''); (document.activeElement as HTMLElement | null)?.blur();
  keepAwake(true);
}
function hearts() {
  $('#hearts').setAttribute('aria-label', sim.hearts + ' hearts left');
  $('#hearts').querySelectorAll('svg').forEach((e, i) => e.classList.toggle('gone', i >= sim.hearts));
}
function pause(on: boolean) {
  if(online)return;
  if(on && mode==='pause' && count>0) {
    count=0;
    $('#count').textContent='';
    $('#hud').classList.remove('counting');
    closing.pause(sim);
    only('pause');
    return;
  }
  if (on ? mode !== 'run' : mode !== 'pause' || count > 0) return;
  if (on) {
    mode = 'pause';
    keepAwake(false);runReport();
    const values = [metres(sim.d), elapsed(sim.t), `${sim.found.length} / ${sim.course.recipes.length}`];
    $('#pauseStats').querySelectorAll('strong').forEach((e, i) => e.textContent = values[i]);
    closing.pause(sim);
    only('pause');
    snd.pause(true);
    snd.play('pause');
    $('#resume').focus({ preventScroll: true });
  } else {
    only('hud');
    $('#pops').replaceChildren();
    $('#hud').classList.add('counting');
    $('#count').textContent = '3';
    count = 1.5;
    snd.play('count');
  }
}
function choose(id: RouteId) {
  route = ROUTES[id]; stage.setRoute(route); titleD = TITLE_AT[id]; store.set('route', id); intro();
  routeReady=prepareRoute();
  void loadSelection(true);
}
function home() { club.close();online=undefined;entry=undefined;keepAwake(false);mode = 'title'; snd.menu(); stage.reset(); titleD = TITLE_AT[route.id]; hurt = 0; intro(); only('title'); }
const stats = (): RunStats => ({
  route: route.id, previousPace: !sim.course.progressive, shopMode: !sim.opening ? undefined : sim.lastOrders ? 'lastOrders' : 'standard',
  done: sim.done, time: sim.t, d: Math.min(sim.d, route.finish), chips: sim.chips, cookies: sim.course.single?sim.found:[], pickup,
  nears: sim.nears, smashes: sim.smashes, jumps: sim.jumps, rolls: sim.rolls, rushes: sim.rushes, hearts: sim.hearts
});
const level = (el: string, chips: number) => { const l = levelOf(chips), e = $(el); e.querySelector('span,b')!.textContent = `Lv ${l.level} ${l.name}`; e.querySelector<HTMLElement>('u')!.style.width = `${(l.into / l.need) * 100}%`; e.querySelector('small')!.textContent = `${l.into.toLocaleString('en')}/${l.need.toLocaleString('en')}`; };
function finish() {
  runReport();
  mode = 'over'; $('#tip').hidden = true;
  const d = Math.min(sim.d, route.finish), time = sim.done ? sim.t : null, me: Best = { d, time, eggs: sim.found.length, trace: packTrace(sim.trace, !!route.road,route.id) }, up = better(me, prev);
  runMetrics?.end(sim.done,sim.expired,sim.t,d,sim.found.length);
  if (up && sim.course.progressive) { const all = Object.entries({ ...bests() }).filter(([k]) => k !== key(sim.course.seed)).slice(-15); store.set('bests', JSON.stringify(Object.fromEntries([...all, [key(sim.course.seed), me]]))); }
  const previousLevel = levelOf(save.chips).level;
  const runStats = stats(), got = settle(save, runStats, dailySeed()); save = got.save; store.set('save',writeSave(save,store.get('save')));
  if(time!==null) $('#why').textContent=sim.opening?SHOPS[route.id].name : 'Challenge complete';
  closing.receipt(sim);
  $('#measureLabel').textContent=time!==null?'Finish time':'Distance run';
  $('#big').innerHTML = time !== null ? clock(time)+' <small>min</small>' : `${Math.floor(d).toLocaleString('en')}<small>m</small>`; jar('#ojar', sim.found);
  $('#stars').querySelectorAll('span').forEach((e, i) => { e.classList.toggle('on', got.stars[i]); e.style.setProperty('--i', String(i)); }); $('#stars span:last-child small').textContent = `Under ${clock(parSeconds(runStats)).slice(0, -2)}`;
  const unlocked=sim.course.single && sim.found.length>0;
  const captured=COOKIES[sim.found[0]];
  $('#schips').textContent = (sim.chips+got.duplicate).toLocaleString('en');
  $('#seggs').textContent = sim.course.single ? unlocked ? captured.name : 'Cookie missed' : sim.found.length+'/'+sim.course.recipes.length+' cookies';
  const badge=$<HTMLCanvasElement>('#resultCookie');
  badge.hidden=!sim.course.single;
  const pen=badge.getContext('2d')!;pen.clearRect(0,0,96,96);
  if(!badge.hidden)drawCookie(pen,sim.course.recipes[0],48,48,45,!!unlocked);
  $('#resultBook').style.setProperty('--tier',unlocked?TIERS[captured.rarity].colour:'#e4ecff');
  $('#resultBook').classList.toggle('discovered',!!got.found.length);
  $('#snear').textContent = String(sim.nears);
  level('#lvl', save.chips); $('#lvl').classList.toggle('up', got.levelUp); todo('#done', got.lines);
  const left = sim.course.recipes.length - sim.found.length;
  let v = time === null ? `${metres(Math.ceil(route.finish - d))} from the finish.` : got.found.length ? `${got.found.length} new in your cookie book.` : left ? `${left} cookies still hiding on this route.` : 'Nobody can say you missed one.';
  if (kind === 'friend' && friend) { const who = friend.name || 'your friend', won = time !== null ? friend.time === null || time < friend.time : friend.time === null && d > friend.trace.length * 50; v = won ? `You beat ${who}. Send it back.` : `${who} is still ahead${friend.time !== null ? `, at ${clock(friend.time)}` : ''}.`; }
  else if (prev && up) v = time !== null && prev.time !== null ? `New best, by ${(prev.time - time).toFixed(1)} seconds.` : 'New best on this route.';
  else if (got.levelUp) v = `New level · ${got.level.name}.`;
  const joined = got.levelUp ? LOOKS.filter((l) => l.level > previousLevel && l.level <= got.level.level).map((l) => l.name) : []; if (joined.length) v += ` ${joined.join(' and ')} can run for you now.`;
  if (got.streakUp && save.streak > 1) v += ` ${save.streak} days in a row.`;
  if(sim.expired) v=metres(Math.ceil(route.finish-d))+' short. You kept your chips and discoveries.';
  if(sim.course.single){
    if(unlocked) v=got.duplicate ? 'Duplicate · +'+got.duplicate+' chips banked' : 'New '+captured.rarity.toLowerCase()+' cookie in your book!';
    else if(time!==null && kind!=='friend')v='A new cookie awaits on your next run.';
  }
  $('#verdict').textContent = v[0].toUpperCase() + v.slice(1);
  $('#finishTime .orderStamp').hidden=!got.stamped;
  const award=$('#runAward');
  award.hidden=!(got.unlocked||got.stamped);
  award.textContent=got.stamped?'Last Order · Gold earned!':got.unlocked?'Last Order unlocked!':'';
  const status=(sim.done?'':SHOPS[route.id].name+' · ')+runContext(sim);
  $('#resultRoute').textContent = status + placing;
  $('#stars').hidden = !sim.done;
  $('#advice').hidden = sim.done;
  $('#collected').textContent = sim.course.single ? unlocked ? captured.name+' · '+captured.rarity : 'No cookie collected' : sim.found.length+' cookies found';
  $('#duplicate').parentElement!.hidden=!got.duplicate;
  $('#duplicate').textContent='+'+got.duplicate;
  $('#timeTaken').textContent = clock(sim.t)+' min';
  $('#earned').textContent = sim.chips.toLocaleString('en');
  $('#bonus').textContent = '+' + (got.bonus-got.duplicate).toLocaleString('en');
  $('#total').textContent = '+' + (sim.chips + got.bonus).toLocaleString('en');
  resultArt.setAttribute('aria-label','Cookie Run Club · '+LOOKS[selected].name+' · '+SHOPS[route.id].name);
  $('#again span').textContent=kind==='live'?'Race friends again':sim.lastOrders?'Retry Last Order':'Run again';
  const eligible=entry&&('code' in entry||entry.ticket)?entry:undefined;
  if(time!==null&&!eligible&&route.road&&!trial)$('#verdict').textContent='Leaderboard unavailable for this run. Start a new run online to post a time.';
  club.finish(time===null?undefined:eligible,Math.round(sim.t*HZ),sim.found.length,placing);
  only('over');if((up && sim.done) || got.levelUp) snd.play('record');drawResult();$('#again').focus({preventScroll:true});
}
function endMessage(face:Reaction|null) {
  closing.end(sim);
  $('#end').classList.toggle('timedOut',sim.expired);
  const label=$('#end .label');
  label.textContent=face==='best' ? 'Personal best' : route.legs[route.legAt(Math.min(sim.d,route.finish))].name;
  if(sim.opening) label.textContent=SHOPS[route.id].name+(face==='best'?' · Personal best':'');
  if(face) label.prepend(expression(LOOKS[selected].bib,face));
  $('#end h2').textContent = sim.done ? (sim.opening ? (sim.timeLeft<5?'Just in time!':'Made it!') : 'Run complete') : sim.expired?'Time’s up!':'Run ended';
  $('#end strong').textContent = sim.done && sim.opening ? spare(sim)+' to spare' : sim.expired?'The shop has closed':result();
  $('#end').hidden = false;
  $('#hud').classList.add('ended');
  chipBank.reset(sim.chips);
}

function on(e: Ev) {
  motion.event(e,sim);
  const face=reaction(e,sim.t,prev?.time);
  const f = stage.fin.uniforms.uFlash.value;
  switch (e.t) {
    case 'jump': snd.play('jump'); break;
    case 'land':
      cam.air=0; snd.play('land',0,Math.max(.76,Math.min(1.28,e.impact/10)));
      cam.dip=Math.max(.38,Math.min(1.5,e.impact/11))*calm; cam.land=1;
      stage.puff(sim.x,sim.y+.06,-sim.d,sim.spd);
      break;
    case 'slide': snd.play('slide'); break;
    case 'lane': snd.play('lane',Math.sign(sim.lane*LANE-sim.x)); break;
    case 'chip': {
      ladder = sim.t - chipAt < 1.2 ? Math.min(14, ladder + 1) : 0;
      chipAt = sim.t;
      snd.play('chip', 0, ladder);
      const p = e.pulled ? stage.chipPop(sim.x, sim.y+1, -sim.d, sim.spd)
        : stage.chipPop(e.chip.lane*LANE, e.chip.y, -e.chip.d, sim.spd);
      chipBank.launch(p.x,p.y);
      break;
    }
    case 'extra': if(e.source==='chip') snd.play('extra'); break;
    case 'clearPothole': snd.play('clearGap'); break;
    case 'rushPothole':
      snd.play('rushGap');
      stage.roadChips(sim.x,sim.d,sim.spd,false);
      break;
    case 'bump':
      if(e.pothole) {
        snd.play('trip',e.side);
        stage.roadChips(sim.x,sim.d,sim.spd,false);
        cam.shake=.94; cam.dip=1.42; hit=.043;
        pop('POTHOLE!', 'sm', 'Jump or change lanes',face);
      } else {
        snd.play('bump',e.side); cam.shake=.7; hit=.03; pop('ADUH!', 'sm');
      }
      navigator.vibrate?.(40);
      break;
    case 'near': snd.play('near', e.side); cam.punch = 1; pop(e.kind === 'bike' ? 'FUH!' : 'NYARIS!', 'sm hot','',face); if(e.tight) navigator.vibrate?.(15); break;
    case 'sniff': {
      const e=sim.course.eggs.find(e=>!e.missed&&!e.taken);
      if(!e)break;
      const {rarity}=COOKIES[e.kind];
      const action=e.placement==='high'?'Jump for it!':e.placement==='under'?'Slide under the gate!':e.placement==='roof'?'Take the ramp!':'Follow the glow!';
      snd.play('sniff',0,TIERS[rarity].rank);
      pop(sim.course.single?rarity+' cookie ahead':'Something smells good…','smell',sim.course.single?action:'');
      $('#pops .smell').style.color=TIERS[rarity].colour;
      $('#eggs').classList.add('hint'); setTimeout(() => $('#eggs').classList.remove('hint'), 1500); break;
    }
    case 'egg': {
      const recipe=COOKIES[e.egg.kind],rank=TIERS[recipe.rarity].rank;
      const duplicate=discoveries(save).has(recipe.id);
      pendingAt=sim.t;
      if(!online)bankDrop();
      snd.play('egg',0,rank);f.setRGB(.32+.08*rank,.22+.06*rank,.14);
      tally();bump('#eggs');stage.cookieBurst(recipe.id,sim.x,sim.y+1.1,-sim.d-2,sim.spd);
      const info=duplicate ? 'Duplicate · +'+DROPS[recipe.rarity].duplicate+' chips' : 'New discovery · '+recipe.rarity;
      pop(recipe.name,'sm egg',sim.course.single?info:recipe.rarity+' · +'+specialTime(recipe.id)+'s',face);
      const toast=$('#pops .egg');
      toast.classList.toggle('firstFind',sim.course.single&&!duplicate);
      toast.style.setProperty('--tier',TIERS[recipe.rarity].colour);
      const badge=document.createElement('canvas');badge.width=badge.height=112;
      drawCookie(badge.getContext('2d')!,recipe.id,56,56,54,true);
      toast.append(badge);
      navigator.vibrate?.([12,30,12]); break;
    }
    case 'power': snd.play(e.kind); pop({ teh: 'TEH TARIK', helmet: 'HELMET ON', magnet: 'MAGNET' }[e.kind], 'sm', { teh: sim.rush>0 ? 'ready after Sugar Rush' : 'extra speed', helmet: 'one free crash', magnet: 'pulls in nearby chips' }[e.kind]); f.setRGB(0.15, 0.45, 0.4); break;
    case 'rush': snd.play('rush'); snd.rush = true; pop('SUGAR RUSH', 'hot', 'Smash everything'); cam.punch = 2; f.setRGB(1.6, 1.05, 0.4); break;
    case 'rushEnd': snd.play('rushEnd'); snd.rush = false; break;
    case 'smash': snd.play('smash', e.ob.lane - sim.lane); cam.shake = sim.rush>0 ? .3 : 1; stage.smash(e.ob, sim.spd, Math.sign(e.ob.lane * LANE - sim.x)); f.setRGB(0.4, 0.24, 0.1); navigator.vibrate?.(30); break;
    case 'shield':
      snd.play(e.pothole?'guardGap':'shield');
      if(e.pothole) stage.roadChips(sim.x,sim.d,sim.spd,false);
      pop('HELMET SAVED YOU', 'sm'); break;
    case 'hurt':
      if(e.kind==='trench') stage.roadChips(sim.x,sim.d,sim.spd,true);
      snd.play(e.kind==='trench'?'gravelFall':'crash',e.side);
      snd.rush = false; hurt = 1; cam.shake = 1.5; cam.dip = 2.4; hit = 0.09; slow = 0.3; hearts(); bump('#hearts'); pop(DIED[e.kind], 'sm', sim.hearts === 1 ? 'last heart' : `${sim.hearts} hearts left`,face); navigator.vibrate?.([50, 30, 70]); break;
    case 'finish': keepAwake(false);snd.menu(); snd.play('finish'); mode = 'won'; endT = 0; f.setRGB(1.1, 0.85, 0.5); endMessage(face); navigator.vibrate?.([40, 40, 40, 40, 160]); break;
    case 'closed':
      keepAwake(false); snd.menu(); snd.play('closed');
      mode='dead'; endT=0;
      $('#why').textContent=route.finish-sim.d<100?'Just missed it!':'Time’s up!';
      $('#advice').textContent='Collect 20 chips for each extra second.';
      endMessage(null);break;
    case 'crash':
      keepAwake(false);snd.menu();
      if(e.kind==='trench') stage.roadChips(sim.x,sim.d,sim.spd,true);
      snd.play(e.kind==='trench'?'gravelFall':'crash',e.side);
      mode = 'dead'; endT = 0; cam.shake = 1.6; hearts(); f.setRGB(1.1, 0.35, 0.25); $('#why').textContent = DIED[e.kind];
      $('#advice').textContent = e.kind === 'beam' ? 'Swipe down to slide under the sign.'
        : e.kind === 'bike' ? 'Swipe up to jump over the rider, or change lanes.'
        : e.kind === 'trench' ? 'Swipe up to jump over a pothole, or change lanes.'
        : e.kind === 'barrier' ? 'Swipe up to jump over the obstacle.'
        : 'Swipe left or right to move into a clear lane.';
      endMessage(face); navigator.vibrate?.([60, 40, 120]); break;
  }
}
const bump = (sel: string) => {
  if(calm<1) return;
  $(sel).animate([{transform:'scale(1)'},{transform:'scale(1.15)'},{transform:'scale(1)'}],230);
};
const TIPS = { l: 'to dodge', r: 'to dodge', u: 'to jump', d: 'to slide under' }, KEYS = { l: '←', r: '→', u: '↑', d: '↓' };

type View = { x: number; y: number; roll: number; pitch: number; yaw: number; fov: number; back: number; rise?: number };
function setText(selector: string, value: string) {
  const el = $(selector);
  if (el.textContent !== value) el.textContent = value;
}
// These HUD nodes persist across runs. Pop-ups are transient and stay uncached.
const raceUI={
  hud:$('#hud'),distance:$('#distance strong'),
  progress:$('#prog'),flow:$('#flow'),ghost:$('#gdot'),helmet:$('#phelmet'),
  magnet:$('#pmagnet'),tea:$('#pteh'),rush:$('#rushTime')
};
let lastMetre=-1;
function effect(el: HTMLElement, seconds: number, paused=false) {
  if (el.hidden !== (seconds <= 0)) el.hidden = seconds <= 0;
  if(seconds>0) {
    const label=el.lastElementChild!,text=(paused?'Paused · ':'')+Math.ceil(seconds-1e-9)+'s';
    if(label.textContent!==text)label.textContent=text;
  }
}

let last = performance.now(), warmed = false, pace = 1, slowZoom = 0, audioAt=-Infinity;
function frame(ts: number, forced?: number) {
  if(document.hidden && !forced)return;
  pollPad();
  // Animated title backgrounds don't need the race's frame rate.
  if(!forced && mode==='title' && warmed && ts-last<32)return;
  const wall=forced??Math.max(0,(ts-last)/1000),real=Math.min(.05,wall);
  last=ts;
  if(mode==='run' && !forced) {
    if(measure && meter.add(wall*1000))livePerf.textContent=meter.fps+' FPS';
    stage.adapt(wall*1000);
  }
  if(mode==='over') {
    // The finish illustration is opaque. The celebration has already
    // played, so retire the race camera and only schedule the audio.
    if(ts-audioAt>=45) {snd.tick({slow:0,rain:U.uRain.value,speed:0});audioAt=ts;}
    return;
  }
  stage.step = calm < 1 ? 0 : real;
  if (mode === 'pause') {
    if(count>0) {
      const lastCount=Math.ceil(count/.5);
      count -= Math.min(.1,wall);
      if(count>0 && Math.ceil(count/.5)<lastCount) snd.play('count');
      setText('#count',count>0 ? String(Math.ceil(count/.5)) : '');
      if(count<=0) {
        mode='run';
        keepAwake(true);stage.quality.resetWindow();
        $('#hud').classList.remove('counting');
        snd.pause(false); snd.play('go');
        last=ts;
      }
    }
    if(stage.needsRedraw) stage.render();
    return;
  }
  // Keep scheduling audio on the lobby. The painted street and menus
  // need no race camera, physics, projections or lighting updates.
  if(mode==='title' && game.dataset.style==='street' && warmed) {
    if(screen==='title') portrait.draw(stage.runner.look,real);
    stage.day=stage.dayGoal;
    if(ts-audioAt>=45) {
      snd.tick({slow:0,rain:0,speed:0});
      audioAt=ts;
    }
    return;
  }
  slow = Math.max(0, slow - real); hit = Math.max(0, hit - real);
  const target = online ? 1 : hit>0 ? .16 : slow>0 ? .52 : mode==='dead' ? .22 : 1;
  pace += (target-pace)*(1-Math.exp(-real*(target<pace ? 44 : 19)));
  const dt=real*pace;
  now+=dt;
  if(mode==='run' || mode==='won') {
    const match=online,field=match?.race;
    if(match&&field){
      // Never let a slow phone, hit-stop or background tab change the race clock.
      const ticks=Math.max(0,Math.min(120,match.target-field.tick));
      acc=sim.over?0:ticks*STEP;
      const countdown=match.ms<0?String(Math.min(4,Math.ceil(-match.ms/1000))):'';
      if(countdown!==$('#count').textContent) snd.play(countdown?'count':'go');
      setText('#count',countdown);
      $('#hud').classList.toggle('counting',!!countdown);
    }else acc+=dt;
    while(acc+1e-10>=STEP) {
      prevX=sim.x; prevY=sim.y;
      if(field)field.step();else sim.step(STEP);
      if(sim.events.length) {
        for(const e of sim.events)if(!field||(e.t!=='finish'&&e.t!=='crash'&&e.t!=='closed'))on(e);
        sim.events.length=0;
      }
      // Make every landing and recovery count even on a dropped display frame.
      phase=motion.advance(sim,phase,STEP);
      if(motion.contact && sim.spd>3) {
        const intensity=Math.max(0,Math.min(1,(sim.spd-11)/12));
        if(mode==='run' && !sim.over) snd.play('step',motion.contact,.7+intensity*.6);
        stage.puff(sim.x+strikeX(motion.body.bib,motion.contact),sim.y+.035,-sim.d,sim.spd);
      }
      acc=Math.max(0,acc-STEP);
      if(sim.dead||sim.expired||field&&sim.done) acc=0;
    }
    if(match&&field){
      const i=match.me,standings=field.standings(),rank=standings.indexOf(i)+1;
      const lead=standings[rank-2];
      for(let j=0;j<dots.length;j++)if(i!==j){
        const runner=field.sims[j];
        dots[j].hidden=field.dropped[j]||runner.dead||runner.expired;
        dots[j].style.left=Math.min(100,Math.max(0,100*runner.d/route.finish)).toFixed(1)+'%';
      }
      const gap=lead===undefined?0:Math.round(field.sims[lead].d-sim.d);
      const info=sim.over?'Checking finish…':match.lagging?'Reconnecting…':field.blocked[i]?'Switch lanes to pass':
        lead===undefined?'In the lead':match.snap.players[lead].name+(gap>0?' · '+gap+' m ahead':' · Level');
      setText('#position','#'+rank+' / '+standings.length+'   ·   '+info);
      $('#position').style.color=lead===undefined||field.blocked[i]?COLOURS[2]:COLOURS[lead];
      if(field.dropped[i]){
        home();club.open('You disconnected from the race. Join a new room to race again.');return;
      }
      if(match.confirmed&&field.terminal[i]){
        placing=sim.done?' · #'+rank+' of '+standings.length:' · DNF';
        match.close(false);online=undefined;
        on(field.terminal[i]!);
      }
    }
  }
  const E = (r: number) => 1 - Math.exp(-r * real);
  const live = mode !== 'title', moving = mode === 'run' || mode === 'won', d = live ? sim.d + (moving ? acc * sim.spd : 0) : game.dataset.style==='street' ? 0 : titleD, spd = live ? sim.spd : 0;
  const run = mode === 'run', fast = Math.min(1, Math.max(0, (spd - 11) / 12)), lost = sim.dead && live;
  if (mode === 'dead') { endT += real; if (endT > (sim.expired?2.5:1.15)) return finish(); }
  if (mode === 'won') { endT += real; if (endT > 4.4) return finish(); }
  if (sim.done && live && (partyT -= real) < 0 && endT < 12) { partyT = 0.3; stage.party(-d); }

  // the runner's body, and a camera that chases them down the street
  cam.air += ((live && sim.air ? 1 : 0) - cam.air) * E(22); cam.slide += ((live && sim.slide > 0 ? 1 : 0) - cam.slide) * E(26); cam.dip *= 1 - E(8); cam.land *= 1 - E(9); cam.punch *= 1 - E(6);
  if (live && sim.slide > 0) cam.spin = -2 * Math.PI * (1 - sim.slide / ROLL); else if (cam.spin) { const to = cam.spin < -Math.PI ? -2 * Math.PI : 0; cam.spin += (to - cam.spin) * E(24); if (Math.abs(to - cam.spin) < 0.06) cam.spin = 0; } /* a roll cut short still comes round the right way up */ cam.shake *= 1 - E(7); cam.rush += ((live && sim.rush > 0 ? 1 : 0) - cam.rush) * E(6); hurt *= 1 - E(1.7);
  // Resolve the substep for displays between physics ticks. Contact and
  // collision still use the exact simulation state, including on landing.
  const blend=moving&&!online ? acc/STEP : 1;
  const x=live ? prevX+(sim.x-prevX)*blend : 0;
  const y=live ? (sim.air ? prevY+(sim.y-prevY)*blend : sim.y) : 0;
  const sh=cam.shake*calm, lat=live && !sim.done ? sim.lane*LANE-x : 0,
    shake=(hz:number)=>Math.sin(ts*.001*hz*2*Math.PI)*sh*.32, fall = lost ? 1 - Math.exp(-endT * 5) : 0, won = live && sim.done;
  const ease = (a: number) => { const q = Math.max(0, Math.min(1, a)); return q * q * (3 - 2 * q); }, glory = won ? ease(endT / 2.6) : 0;
  cam.side += (Math.max(-1, Math.min(1, lat / 1.5)) - cam.side) * E(22); cam.go += ((live ? 1 : 0) - cam.go) * (live ? E(3.2) : 1); cam.turn += ((!live || (won && endT > 1.1) ? Math.PI : 0) - cam.turn) * (live ? E(won ? 5 : 9) : 1);
  slowZoom+=((slow>0 ? 1 : 0)-slowZoom)*E(18);
  const lens=live ? chaseLens(sim,cam.rush,cam.punch,slowZoom,calm) : 58;
  cam.fov+=(lens-cam.fov)*E(slow>0 ? 14 : 5);
  const chase=chaseView(stage.camera.aspect,cam.fov);
  cam.x += (x*.48-cam.x)*E(9.26);
  if(live){
    const margin=chase.margin*(sim.air?.88:1);
    cam.x=x+Math.max(-margin,Math.min(margin,cam.x-x));
  }
  // Rise with the road and bus roofs. Follow only a fifth of a jump so the
  // road remains legible under the feet and landing doesn't snap the lens.
  if(!sim.air) cameraFloor=y;
  const targetY=sim.air ? cameraFloor*.85+(y-cameraFloor)*.2 : y*.85;
  cam.y+=(targetY-cam.y)*E(8.4);
  cam.roll+=(-lat*.003*calm-cam.roll)*E(9);
  const corner = (route.heading(d + 30) - route.heading(d + 6)) * 0.85; // look into the bend
  const G = cam.go, mixv = (a: number, b: number, t: number) => a + (b - a) * t, idleX = Math.sin(now * 0.3) * 0.12;
  const view: View = { // title: face to face. running: over the shoulder. finish: round to the front, with the city behind
    x: mixv(mixv(0.1 + idleX, cam.x, G), cam.x + 0.10, glory) + shake(8) * 0.12, y: mixv(mixv(1.3, chase.y + cam.y - cam.slide * .09 - cam.dip * .043, G), 0.62, glory) + shake(11) * 0.12,
    back: mixv(mixv(5.3, chase.back + .16 * cam.rush - slowZoom*.12, G), 4.3, glory) + fall * 0.4, roll: cam.roll + shake(6) * 0.02, pitch: mixv(mixv(-0.075, chase.pitch, G), 0.27, glory), yaw: 0, fov: mixv(mixv(52, cam.fov, G), 66, glory), rise: mode === 'title' ? titleRise : 0,
  };
  { const a = Math.max(-.21,Math.min(.21,corner)) * G * (1 - glory); view.yaw = -a; view.x -= Math.sin(a) * view.back; view.roll -= a * .055 * calm; }
  const who = { x, y, turn: cam.turn, m: { body: live ? motion.body : undefined, endTime: endT, motionScale: calm, drawing: live ? motion.exposure(sim,phase,endT,now) : undefined, phase, speed: spd, air: cam.air, vy: sim.vy, slide: cam.slide, roll: cam.spin, land: cam.land, side: cam.side, dead: fall, cheer: won ? ease((endT - 0.7) * 2.5) : 0, idle: live ? 0 : 1, t: now, rush: cam.rush } };
  // Steepen the response at low speeds without increasing peak blur or
  // triggering edge highlights in reduced motion.
  const travel=sim.course.faster ? Math.max(0,Math.min(1,(spd-5)/17)) : fast;
  const fu = stage.fin.uniforms; fu.uTime.value = now % 100; fu.uSpeed.value += ((run ? travel : 0) * calm - fu.uSpeed.value) * E(5); fu.uRush.value = cam.rush * (calm < 1 ? 0.4 : 1); fu.uDeath.value += ((lost ? 1 : 0) - fu.uDeath.value) * E(5); fu.uHurt.value = live ? hurt : 0; fu.uSlow.value = slowZoom; fu.uFlash.value.multiplyScalar(1 - E(9));
  fu.uPage.value = 0;
  fu.uTravel.value=d;
  const gh = live && rival ? ghostAt(rival.trace, sim.t) : null;
  // Warm WebGL once behind the painting, then spend idle frames only on the runner.
  if (live || (game.dataset.style==='street' ? !warmed : stage.readyForTitle(d))) {
    stage.racers(online?.race,online?.me);
    stage.update(dt, now, d, live ? sim : null, view, who, spd, 1, gh && !gh.over ? gh : null);
    stage.render();
    warmed = true;
  } else stage.day = stage.dayGoal;
  if (screen === 'title') portrait.draw(stage.runner.look, real);
  snd.tick({ slow: slow > 0 ? 1 : 0, rain: U.uRain.value, speed: run ? fast : 0 });

  if (run) {
    // Derive the display from simulation time, including immediately after a resume.
    chipBank.tick(real,sim.chips);
    const rushing = sim.rush > 0;
    if (raceUI.hud.classList.contains('rush') !== rushing) raceUI.hud.classList.toggle('rush', rushing);
    closing.draw(sim);
    if(warningUntil && sim.t>=warningUntil){$('#position').hidden=true;warningUntil=0;}
    if(sim.opening && !sim.over) snd.clock(sim.timeLeft);
    const metre=Math.floor(sim.d);
    if(metre!==lastMetre) {
      const text=distanceLabel(Math.max(0,sim.d),route.finish);
      if(raceUI.distance.textContent!==text)raceUI.distance.textContent=text;
      lastMetre=metre;
    }
    const left = Math.ceil(route.finish - sim.d);
    if (left <= 50 && left>0) {
      if (!$('#pops .last')) {
        const active=$('#pops .with-face');
        if(active) {
          const countdown=document.createElement('span');
          countdown.className='last';
          active.insertBefore(countdown,active.querySelector('small'));
        } else pop('', 'last');
      }
      setText('#pops .last', `${left} m to go`);
    }
    raceUI.progress.style.transform = `scaleX(${Math.min(1, Math.max(0,sim.d) / route.finish)})`; raceUI.flow.style.transform = `scaleX(${sim.rush > 0 ? sim.rush / RUSH : sim.flow})`; if (gh) raceUI.ghost.style.left = `${Math.min(100, (gh.d / route.finish) * 100)}%`;
    effect(raceUI.magnet, sim.magnet);
    effect(raceUI.tea, sim.boost, rushing);
    if (raceUI.helmet.hidden === sim.helmet) raceUI.helmet.hidden = !sim.helmet;
    const rushText=rushing?sim.rush.toFixed(1)+'s':'';
    if(raceUI.rush.textContent!==rushText)raceUI.rush.textContent=rushText;
    const pl = route.legAt(sim.d); if (pl !== place) { place = pl; if (sim.d > 60 && left > 50) { pop(route.legs[pl].name, 'place', route.legs[pl].sub); snd.play('district'); } }
    // the first few obstacles come with a hint of what to do about them
    if (tut < 7) {
      const row=sim.course.path.find(p=>p.end>sim.d);
      // Honour the player's choice. Never steer them off an open side trail.
      const cue=row?.branches?.find(b=>b.lane===sim.lane)??row;
      const eta=row ? (row.d-sim.d)/sim.spd : 9;
      const dir=!cue || eta>1.3 || eta<-.05 || sim.rush>0 ? ''
        : cue.lane!==sim.lane ? (cue.lane>sim.lane ? 'r' : 'l')
        : cue.act==='jump' ? (sim.air || eta>.75 ? '' : 'u')
        : cue.act==='slide' ? (sim.slide>0 || eta>.75 ? '' : 'd') : '';
      if (dir && $('#tip').dataset.dir !== dir) { const e = $('#tip'); e.dataset.dir = dir; e.querySelector('b')!.textContent = `${touch ? 'Swipe' : KEYS[dir as 'l']} ${touch ? { l: 'left', r: 'right', u: 'up', d: 'down' }[dir] + ' ' : ''}${TIPS[dir as 'l']}`; }
      if (!dir && tipOn) { tut++; store.set('tut', String(tut)); $('#tip').dataset.dir = ''; } if (tipOn !== !!dir) { tipOn = !!dir; $('#tip').hidden = !tipOn; }
    }
  }
}

// --- input ---------------------------------------------------------------------------------
function press(k:Key) {
  if(online)return online.press(k);
  if(entry&&'inputs' in entry)entry.inputs.push([Math.round(sim.t*HZ),k]);
  steer(sim,k);
}
const padEdges=new PadEdges();
let padAccess=typeof navigator.getGamepads==='function';
function pollPad(){
  if(!padAccess)return;
  let pads:Gamepad[]|readonly (Gamepad|null)[];
  try { pads=navigator.getGamepads(); }
  catch { padAccess=false;return; } // e.g. embedded frame without Gamepad permission
  const pad=pads.find(p=>p?.connected && p.mapping==='standard')??undefined;
  padEdges.read(pad,k=>{
    if(screen==='hud' && mode==='run'){
      if(k==='start'){if(!online)pause(true);}
      else press(k==='accept'?'u':k);
    }else if(screen==='pause' && (k==='start'||k==='accept'))pause(false);
    else if(screen==='routes'){
      if(k==='l'||k==='r')browseShop(k==='l'?-1:1);
      if(k==='accept')$('#selectRoute').click();
    }
    else if(screen==='title' || screen==='runners'){
      if(k==='l'||k==='r')browse(k==='l'?-1:1);
      if(k==='accept')$(screen==='runners'?'#selectRunner':'#run').click();
    }
  });
}
const act={l:()=>press('l'),r:()=>press('r'),u:()=>press('u'),d:()=>press('d')};
addEventListener('keydown', (e) => {
  if (e.repeat || screen === 'boot') return;
  if (e.code === 'KeyM' && !(e.target instanceof HTMLInputElement)) { $('#mute').click(); return; }
  if (screen !== 'hud' && screen !== 'title' && screen !== 'over') {
    if(screen==='book' && album.key(e.code)){snd.play('page');e.preventDefault();return;}
    if (e.code === 'Escape') { e.preventDefault(); if(screen!=='pause') snd.play('back'); closePanel(); return; }
    if (e.target instanceof HTMLInputElement) return;
    if (screen==='routes' && ['ArrowLeft','ArrowRight'].includes(e.code)){
      e.preventDefault();browseShop(e.code==='ArrowLeft'?-1:1);return;
    }
    if (screen === 'runners' && ['ArrowLeft', 'ArrowRight'].includes(e.code)) {
      $(e.code === 'ArrowLeft' ? '#wprev' : '#wnext').click();
    }
    if (screen !== 'pause') return;
    if (e.code === 'KeyP') pause(false);
    return;
  }
  if (e.code === 'Escape' || e.code === 'KeyP') { if(online)$('#hold').click();else pause(mode === 'run'); return; }
  if (mode === 'run') { const k = ({ ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', Space: 'u', ArrowDown: 'd', KeyS: 'd' } as Record<string, keyof typeof act>)[e.code]; if (k) { e.preventDefault(); act[k](); } return; }
  if ((e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyR') && !(e.target instanceof HTMLButtonElement && e.code !== 'KeyR')) { if (mode === 'title') $('#run').click(); else if (mode === 'over') $('#again').click(); }
  if (mode === 'title' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) browse(e.code === 'ArrowLeft' ? -1 : 1);
});
let tid = -1, gesture: RunSwipe;
const canvas = $<HTMLCanvasElement>('#c'), game = $('#game');
canvas.addEventListener('pointerdown', (e) => {
  if(tid!==-1 || !e.isPrimary) return;
  tid=e.pointerId;
  gesture=new RunSwipe(e.clientX,e.clientY);
  if(e.isTrusted && !canvas.hasPointerCapture(tid) && e.buttons) canvas.setPointerCapture(tid);
});
function swipe(e:PointerEvent) {
  if(e.pointerId!==tid || mode!=='run') return;
  const action=gesture.move(e.clientX,e.clientY);
  if(action) act[action]();
}
canvas.addEventListener('pointermove',swipe);
canvas.addEventListener('pointerup', (e) => {
  if(mode==='run') { swipe(e); return; }
  if (e.pointerId !== tid || (screen !== 'title' && screen !== 'runners')) return;
  const {x:tx,y:ty}=gesture;
  const dx = e.clientX - tx, dy = e.clientY - ty;
  if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) return browse(dx < 0 ? 1 : -1);
  if (screen === 'title' && Math.hypot(dx,dy) <= 10 && portrait.tap(tx,ty)) snd.play('ui');
});
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if((e as PointerEvent).pointerId===tid) tid=-1; });
game.addEventListener('contextmenu', (e) => { if (e.target === canvas) e.preventDefault(); });
game.addEventListener('touchmove', (e) => { if (e.target === canvas) e.preventDefault(); }, { passive: false });
document.addEventListener('visibilitychange', () => {
  tid=-1;
  last=performance.now();
  if(document.hidden)pause(true);else if(online)keepAwake(true);
});
matchMedia('(orientation: landscape) and (pointer: coarse) and (max-height: 520px)').addEventListener('change', (e) => { if (e.matches) pause(true); });

let dayBefore = true;
function routeSummary() {
  const shop=SHOPS[route.id];
  const timed=!friend || (!friend.legacy && (friend.rules??0)>=6);
  $<HTMLImageElement>('#shopThumb').src=shopfront[route.id];
  $('#reach').textContent=lastOrders ? 'Last Order · ' : 'Reach ';
  $('#goingTo').textContent=shop.name;
  $('#closingPrompt').hidden=!timed;
  $('#closingPrompt').textContent=lastOrders ? ' · '+elapsed(shop.lastOrders) : ' before it closes!';
  $('#run span').textContent = friend ? 'Take the challenge' : 'Start the Cookie Run';
}
const shops=Object.values(ROUTES);
function browseShop(step:number) {
  if(friend || screen!=='routes' || shops.length<2)return;
  pending=shops[(shops.findIndex(s=>s.id===pending)+step+shops.length)%shops.length].id;
  showRoute();
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
    $('#r'+pending).animate([{opacity:.28,transform:'translateX('+step*11+'%)'},{opacity:1,transform:'none'}],
      {duration:215,easing:'cubic-bezier(.2,.8,.3,1)'});
  }
  snd.play('turn',step);
}
function showRoute() {
  const unlocked=!friend && canPlayLastOrders(save,pending);
  if(!unlocked) pendingOrders=false;
  const orders=$<HTMLButtonElement>('#lastOrders');
  orders.disabled=!unlocked;
  orders.setAttribute('aria-pressed',String(pendingOrders));
  $('#standard').setAttribute('aria-pressed',String(!pendingOrders));
  const shop=SHOPS[pending];
  $('#standard strong').textContent=elapsed(shop.seconds);
  $('#lastOrders strong').textContent=elapsed(shop.lastOrders);
  $('#lastOrders em').textContent=unlocked ? (save.shopWins[pending]==='gold'?'Gold earned':'Go for gold') : 'Finish Standard first';
  const all=bests(),today=dailySeed();
  for(const [i,r] of shops.entries()) {
    const card=$('#r'+r.id), chosen=r.id===pending;
    card.hidden=!chosen;
    $('#shopPages').children[i].classList.toggle('active',chosen);
    if(!chosen)continue;
    const best=all[key(today,r,pendingOrders)];
    card.querySelector('.shopBest')!.textContent=best ? 'Best · '+(best.time!==null ? clock(best.time)+' min' : metres(best.d)) : '';
  }
  $('#selectRoute span').textContent = friend ? 'Done' : 'Select ' + SHOPS[pending].name;
}
function showMaps(maps:boolean) {
  $('#maps').setAttribute('aria-pressed', String(maps));
  $('#maps span').textContent = maps ? 'View shop' : 'View map';
  $('#pick').classList.toggle('maps', maps);
}
function shopMenu() {
  pending = route.id;
  pendingOrders = lastOrders;
  dayBefore = snd.day;
  $('#routes h2 span').textContent = friend ? 'Run to' : 'Choose your';
  $('#routes h2 b').textContent = friend ? SHOPS[route.id].name : 'Cookie shop';
  $('#pick').hidden = $('#fresh').hidden = $('#difficulty').hidden = !!friend;
  $('#fresh').setAttribute('aria-pressed', String(shuffle));
  showMaps(false);
  for (const r of Object.values(ROUTES)) {
    const card = $('#r' + r.id), stars = save.stars[r.id] ?? 0;
    card.querySelector<HTMLElement>('.orderStamp')!.hidden=save.shopWins[r.id]!=='gold';
    card.querySelector('.st')!.setAttribute('aria-label', stars + ' of 3 stars earned');
    card.querySelectorAll('.st svg').forEach((star, i) => star.classList.toggle('on', i < stars));
    const cookie = card.querySelector('canvas')!, g = cookie.getContext('2d')!, radius = cookie.width / 2;
    g.clearRect(0,0,cookie.width,cookie.height);
    drawCookie(g,SHOPS[r.id].signature,radius,radius,radius,true);
  }
  showRoute();
  only('routes');
}
function dress() {
  const runner = LOOKS[who];
  game.style.setProperty('--pose', (who % 3) * 50 + '% ' + Math.floor(who / 3) * 100 + '%');
  game.style.setProperty('--team', runner.top);
  stage.dress(runner);
}
function browse(step: number) {
  if(step) snd.play('turn',Math.sign(step));
  if (screen !== 'runners') only('runners');
  who = (who + step + LOOKS.length) % LOOKS.length;
  dress();
  const runner = LOOKS[who];
  $('#index').textContent = `${who + 1} / ${LOOKS.length}`;
  $('#wname h2').textContent = runner.name;
  $('#wname p').textContent = runner.blurb;
  $('#ratings').innerHTML = runnerRatings(runner.ratings);
  const hint = $('#runnerHint');
  hint.hidden = open(who);
  picks.forEach((button,i)=>button.setAttribute('aria-pressed', String(i===who)));
  hint.textContent = open(who) ? '' : `Unlock ${runner.name} at level ${runner.level}`;
  $('#selectRunner span').textContent = open(who) ? `Run with ${runner.name}` : `Keep running with ${LOOKS[selected].name}`;
}

let loaded=false, selectionTicket=0;
async function prepareRoute() {
  try { await stage.warmRoute(); return true; }
  catch(error) { console.warn('Route unavailable',error); return false; }
}
let routeReady=Promise.resolve(true), retryRoute=false;
async function loadSelection(changedRoute=false) {
  const ticket=++selectionTicket, index=selected, bib=LOOKS[index].bib, button=$<HTMLButtonElement>('#run');
  loaded=false;
  button.disabled=true;
  $('#run span').textContent=changedRoute ? 'Preparing '+route.km+' km…' : 'Loading '+LOOKS[index].name+'…';
  let ok=await prepareRunner(bib);
  if(ticket!==selectionTicket) return;
  if(ok) {
    try {
      await stage.runner.prepare(bib,stage.renderer,()=>ticket===selectionTicket);
    } catch(error) {
      console.warn('Runner texture unavailable',error);
      ok=false;
    }
  }
  if(ticket!==selectionTicket) return;
  const ready=await routeReady;
  if(ticket!==selectionTicket) return;
  retryRoute=!ready;
  if(!ready) {
    button.disabled=false;
    $('#run span').textContent='Retry preparing '+route.km+' km';
    return;
  }
  loaded=ok;
  button.disabled=false;
  if(ok) routeSummary();
  else $('#run span').textContent='Retry loading '+LOOKS[index].name;
}
$('#run').onclick = () => {
  if(loaded) return start(friend ? 'friend' : shuffle ? 'fresh' : 'daily');
  if(retryRoute) routeReady=prepareRoute();
  void loadSelection(retryRoute);
};
const club=new Club({
  show:only,runner:()=>LOOKS[selected].bib,route:()=>route.id,...store,
  set(key,value){
    store.set(key,value);
    if(key==='name') nameEl.value=value;
  },
  async prepare(id){
    snd.start();snd.select(id);
    lastOrders=false;
    if(friend)friend=null;
    if(route!==ROUTES[id]){
      route=ROUTES[id];stage.setRoute(route);titleD=TITLE_AT[id];intro();
      routeReady=prepareRoute();await loadSelection(true);
    }else if(!loaded)await loadSelection();
    else {intro();routeSummary();}
    return loaded;
  },
  update(match,corrected){
    if(online!==match){online=match;start('live',match.snap.seed);}
    else if(corrected){hearts();tally();chipBank.reconcile(sim.chips);prevX=sim.x;prevY=sim.y;}
    if(sim.found.length&&!pickup){
      pendingAt||=sim.t;
      if(match.confirmedThrough(pendingAt))bankDrop();
    }else if(!pickup)pendingAt=0;
  },
  disconnect(){home();}
});
$('#again').onclick = () => {
  if(kind==='live'){home();club.open();}else start(kind,kind==='fresh'?undefined:sim.course.seed);
};
$('#resume').onclick = () => pause(false);
$('#hold').onclick = () => {
  if(!online)return pause(true);
  if(confirm('Leave the live race? The other runners will keep going.'))home();
};
$('#home').onclick = $('#quit').onclick = home;
const album=new CookieBook($('#book'),closePanel,id=>{
  shuffle=false;
  lastOrders=false;
  if(bookFirst) return enterGame(id);
  only('title');
  if(route.id!==id)choose(id);
  else if(loaded)routeSummary();
  $('#run').focus({preventScroll:true});
});
$('#browseBook').onclick=$('#resultBook').onclick=$('#mbook').onclick=book;
$('#settingsBtn').onclick = () => only('settings');
$('#clubBtn').onclick = () => only('club');
$('#detailsBtn').onclick = () => only('details');
$('#shareBtn').onclick = () => {
  $('#shareStatus').textContent = sim.lastOrders ? 'They’ll race your ghost on the standard shop clock.' : 'They’ll race your ghost on the same course.';
  only('sharing');paintPreview();
};
for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-close]')) btn.onclick = closePanel;
$('#runnerBtn').onclick = $('#runnersBtn').onclick = () => browse(0);
const picks = document.querySelectorAll<HTMLButtonElement>('#lineup button');
picks.forEach((button,i)=>button.onclick=()=>{
  if (who !== i) { browse(i - who); }
});
$('#wprev').onclick = () => { browse(-1); };
$('#wnext').onclick = () => { browse(1); };
$('#selectRunner').onclick = () => {
  if (open(who)) selected = who;
  store.set('who', LOOKS[selected].name);
  $('#runnerBtn span').textContent = LOOKS[selected].name;
  closePanel();
};
$('#routeBtn').onclick = shopMenu;
$('#standard').onclick=()=>{pendingOrders=false;showRoute();};
$('#lastOrders').onclick=()=>{pendingOrders=true;showRoute();};
$('#maps').onclick = () => showMaps($('#maps').getAttribute('aria-pressed') !== 'true');
$('#fresh').onclick = () => {
  const next = $('#fresh').getAttribute('aria-pressed') !== 'true';
  $('#fresh').setAttribute('aria-pressed', String(next));
};
$('#shopPrev').onclick=()=>browseShop(-1);
$('#shopNext').onclick=()=>browseShop(1);
const slideArea=$('#pick');
let dragShop:{id:number;x:number;y:number}|undefined;
slideArea.onpointerdown=e=>{
  if(!e.isPrimary || e.button!==0 || (e.target as HTMLElement).closest('button'))return;
  dragShop={id:e.pointerId,x:e.clientX,y:e.clientY};
  slideArea.setPointerCapture(e.pointerId);
};
slideArea.onpointercancel=slideArea.onlostpointercapture=()=>{dragShop=undefined;};
slideArea.onpointerup=e=>{
  if(dragShop?.id!==e.pointerId)return;
  const x=e.clientX-dragShop.x, y=e.clientY-dragShop.y;
  dragShop=undefined;
  if(Math.abs(x)>=35 && Math.abs(x)>Math.abs(y)*1.35)browseShop(x<0?1:-1);
};
$('#selectRoute').onclick = () => {
  lastOrders = !friend && pendingOrders && canPlayLastOrders(save,pending);
  shuffle = !friend && $('#fresh').getAttribute('aria-pressed') === 'true';
  if (!friend && route.id !== pending) choose(pending);
  else if(loaded) routeSummary();
  only('title');
  $('#routeBtn').focus({ preventScroll: true });
};
$('#day').onclick = () => light(true);
$('#night').onclick = () => light(false);
function muteLabel() {
  const button=$('#titleSound');
  button.setAttribute('aria-pressed', String(snd.enabled));
  button.title=snd.enabled ? 'Mute sound' : 'Enable sound';
  $('#mute').setAttribute('aria-pressed', String(!snd.muted));
  $('#pauseMute span').textContent = snd.muted ? 'Sound off' : 'Sound on';
}
snd.onChange=muteLabel;
$('#titleSound').onclick = $('#mute').onclick = $('#pauseMute').onclick = e => {
  snd.mute(e.currentTarget===$('#titleSound') ? snd.enabled : !snd.muted);
  if(!snd.muted) snd.play('confirm');
  store.set('mute', snd.muted ? '1' : '0');
  muteLabel();
};
muteLabel();
const nameEl = $<HTMLInputElement>('#name');
const resultArt=$<HTMLCanvasElement>('#resultArt'), preview=$<HTMLCanvasElement>('#cardPreview');
const result=()=>finishMeasure(sim);
const photo=():Photo=>({
  street,shop:$<HTMLImageElement>('#r'+route.id+' .storefront'),
  pose:resultPose(LOOKS[selected].bib,sim.done),night:!snd.day,runner:LOOKS[selected]
});
function drawResult() {
  if(screen!=='over'||!resultArt.clientHeight)return;
  const ratio=Math.min(3,devicePixelRatio);
  const w=resultArt.width=Math.round(resultArt.clientWidth*ratio);
  const h=resultArt.height=Math.round(resultArt.clientHeight*ratio);
  paintFinish(resultArt.getContext('2d')!,w,h,sim,photo());
}
new ResizeObserver(drawResult).observe(resultArt);
function paintPreview(){
  if(screen!=='sharing')return;
  shareCard(preview,sim,photo(),nameEl.value);
  preview.setAttribute('aria-label',[runContext(sim),SHOPS[sim.route.id].name,result(),sim.found.length+' cookies'].join(' · '));
}
document.fonts.ready.then(()=>{drawResult();paintPreview();});
street.onload=()=>{drawResult();paintPreview();};
nameEl.value = store.get('name') ?? '';
nameEl.oninput = () => {store.set('name', nameEl.value.trim());paintPreview();};
const link = () => challengeUrl({ draw:sim.course.single?sim.course.draw:undefined, legacy: friend?.legacy, rules: friend?.rules, route: route.id, seed: sim.course.seed, name: nameEl.value.trim(), eggs: sim.found.length, trace: sim.trace, time: sim.done ? sim.t : null });
$('#copy').onclick = async () => {
  const metrics=runMetrics;
  try { await navigator.clipboard.writeText(link()); metrics?.share('copy'); $('#shareStatus').textContent = 'Challenge link copied.'; }
  catch { $('#shareStatus').textContent = 'Copy unavailable. Try sharing instead.'; }
};
$('#share').onclick = async () => {
  const metrics=runMetrics;
  const url = link();
  const place=SHOPS[route.id].name;
  const line=sim.done ? `I reached ${place} in ${result()}` : sim.expired ? `I got ${result()} before ${place} closed` : `I ran ${result()} on the ${route.km} km route`;
  const text=`Cookie Run Club · ${runContext(sim)}. ${line}${sim.course.single ? sim.found.length?' and collected '+COOKIES[sim.found[0]].name:'':' and found '+sim.found.length+' cookies'}. Race my ghost!`;
  try {
    const file = new File([await toBlob(preview)], 'cookie-run-club.jpg', { type: 'image/jpeg' });
    if (navigator.share) {
      const attach = navigator.canShare?.({ files: [file] });
      await navigator.share(attach ? { files: [file], text: `${text} ${url}` } : { text, url });
      metrics?.share(attach?'file':'link');
      return;
    }
    await navigator.clipboard.writeText(`${text} ${url}`);
    metrics?.share('copy');
    $('#shareStatus').textContent = 'Link copied. They race your ghost on the exact same route.';
  }
  catch (e) { if ((e as Error).name !== 'AbortError') $('#shareStatus').textContent = 'Could not open sharing. Use Save picture instead.'; }
};
$('#card').onclick = async () => {
  const metrics=runMetrics;
  try {
    const a=document.createElement('a'), u=URL.createObjectURL(await toBlob(preview));
    a.href=u;a.download='cookie-run-club.jpg';a.click();metrics?.share('picture');
    setTimeout(()=>URL.revokeObjectURL(u),5000);
  }catch { $('#shareStatus').textContent='Could not save the picture. Please try again.'; }
};
// a sandboxed preview can't share or download, so it doesn't offer to
if (import.meta.env.VITE_PREVIEW) $('#shareBtn').hidden = true;

function book() {
  album.open(save,route.id,mode==='title' && !friend && !bootScreen.classList.contains('unavailable'));
  only('book');
  $('#book .cover button').focus({preventScroll:true});
}
function enterGame(id?:RouteId) {
  bookFirst=false;
  if(id) {
    route=ROUTES[id];
    pending=id;
    titleD=TITLE_AT[id];
    store.set('route',id);
  }
  only('boot');
  $('#loadingStep').textContent='Loading street art…';
  void boot().catch(onLoadFailure);
}
function intro() {
  snd.select(route.id);
  const destination = `${route.km} km to ${SHOPS[route.id].name}`;
  $('#sub').textContent = friend ? `${friend.name || 'Someone'} ${friend.time !== null ? `ran ${destination} in ${clock(friend.time)} min` : `made it ${metres(friend.trace.length * 50)} of the ${destination}`} ${friend.rules===CURRENT_RULES ? friend.eggs?'and collected the cookie.':'and missed the cookie.':'with '+friend.eggs+' of '+(friend.rules && friend.rules>=5 ? (route.menu?.recipes??SETS[friend.route]).length : ORIGINAL.length)+' cookies.'} Race their ghost.`
    : '';
  who = selected;
  dress();
  $('#runnerBtn span').textContent = LOOKS[who].name;
  routeSummary();
  const st = streakNow(save, dailySeed()); $('#mstreak b').textContent = String(st); $('#mstreak small').textContent = st === 1 ? 'day streak' : 'days in a row'; $('#mstreak').classList.toggle('on', save.day === dailySeed());
  level('#mlevel', save.chips); todo('#todo', missions(save));

}
function showLoadError(message: string) {
  bootScreen.classList.add('unavailable');
  $('#loadingStep').textContent = message;
  $('#retry').hidden = false;$('#spectate').hidden=false;
  void loadCollection().then(()=>{$('#browseBook').hidden=false;}).catch(()=>{});
}
async function boot() {
  snd.start();
  if(bookFirst) {
    $('#loadingStep').textContent='Opening the Cookie Book…';
    await loadCollection();
    return book();
  }
  // Start the selected sprite requests in parallel with fonts and city art.
  void prepareRunner(LOOKS[selected].bib);
  const scenery = loadScenery();
  const progress=(message:string,value:number)=>{
    setText('#loadingStep',message);
    $('#bar').style.setProperty('--v',String(value));
  };
  const artReady = loadArt().catch(() => null);
  await Promise.all(['600', '700', '800', 'italic 700', 'italic 800'].map((w) => document.fonts.load(`${w} 40px "Barlow Condensed"`).then(() => {}))).catch(() => {}); // system font if the web font is blocked
  const art = await artReady;
  if (!art) return showLoadError('Street art failed to load.');
  progress('Preparing the city…',.24);
  await new Promise(requestAnimationFrame);
  try { stage = new Stage(canvas, game, art); } catch (e) {
    console.error(e);
    return showLoadError('The game needs WebGL 2. Try a browser with hardware acceleration enabled.');
  }

  // Keep shoes above the runner selector on short phones without moving the race camera.
  const frameTitle = () => { titleRise = Math.max(0, Math.min(0.055, (670 - game.clientHeight) / 1800)); };
  frameTitle();
  addEventListener('resize', frameTitle);
  canvas.addEventListener('webglcontextrestored', () => location.reload()); // phones drop a sleeping page's graphics; everything saved is in the browser already
  stage.setRoute(route); stage.onThunder = () => snd.play('thunder'); const pref = store.get('light'), h = new Date().getHours(); light(pref ? pref === 'day' : h >= 7 && h < 19, true);
  streetView();
  progress('Loading scenery…',.4);
  const runner=loadSelection();
  await stage.warm(scenery,p=>progress('Preparing '+route.km+' km route…',.5+.45*p));
  if(!loaded) progress('Loading '+LOOKS[selected].name+'…',.95);
  await runner;
  progress('Ready',1);
  // Reuse the same heading and guide in the playable interface.
  $('#title .portrait').before($('#boot h1'));
  const guide = $<HTMLDetailsElement>('#guide');
  guide.open = false;
  $('#settings .go').before(guide);
  intro(); only('title');
  analytics.ready();
  if (!friend && new URLSearchParams(location.search).get('shops') === '1') shopMenu();
  if(!loaded) $('#run span').textContent='Retry loading '+LOOKS[selected].name;
  last=performance.now();
  if (import.meta.env.DEV) Object.assign(window, { __g: { get sim() { return sim; }, stage, start, frame, cam, light, choose, get mode() { return mode; } } });
  if (!(import.meta.env.DEV && location.search.includes('manual'))) stage.renderer.setAnimationLoop((t) => frame(t));
}
function onLoadFailure(error:unknown) {
  console.error(error);
  showLoadError('The game could not load.');
}
void boot().catch(onLoadFailure);
