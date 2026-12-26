import { loadScenery } from './gfx/surfaces';
import { loadArt } from './gfx/art';
import { prepareRunner } from './gfx/frames';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800.css';
import '@fontsource/barlow-condensed/600-italic.css';
import '@fontsource/barlow-condensed/700-italic.css';
import '@fontsource/barlow-condensed/800-italic.css';
import './style.css';
import { elapsed, distanceLabel } from './hud';
import { screens, routeName, runnerRatings } from './ui';
import { RunSwipe } from './swipe';
import { Sound } from './audio';
import { COOKIES, drawCookie } from './cookies';
import { U } from './gfx/shade';
import { Stage } from './gfx/stage';
import { EGGS, LANE, type Kind } from './sim/course';
import { LEGACY_3, LEGACY_5, ROUTES, isRoute, type Route, type RouteId } from './sim/route';
import { dailySeed } from './sim/rng';
import { ROLL, RUSH, STEP, Sim, type Ev } from './sim/sim';
import { RunnerMotion } from './gfx/aina';
import { Portrait } from './portrait';
import { LOOKS } from './runners';
import { PAR, levelOf, load, missions, settle, streakNow, type RunStats, type Save } from './meta';
import { challengeUrl, clock, ghostAt, packTrace, readChallenge, shareCard, toBlob, unpackTrace, type Trace } from './share';

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
// On an unpublished preview only, try all runners without affecting the regular save.
const trial = (import.meta.env.DEV || /^[0-9a-f]{24}--cookierun-club\.netlify\.app$/.test(location.hostname))
  && new URLSearchParams(location.search).get('crew')==='1';
const prefix=trial?'crc.try.':'crc.';
const store = { get: (k: string) => { try { return localStorage.getItem(prefix + k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(prefix + k, v); } catch { /* private mode */ } } };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.25 : 1;
const touch = matchMedia('(pointer: coarse)').matches;
const metres = (n: number) => `${Math.floor(n).toLocaleString('en')} m`;

$('#ui').innerHTML = screens;
const portrait = new Portrait($('#title .portrait'));

const DIED: Record<Kind, string> = {
  barrier: 'Tripped on a barrier', trench: 'Fell into the roadworks', beam: 'Head met signboard', car: 'Kissed a hatchback', taxi: 'The teksi won', van: 'Flattened by a parked van',
  bus: 'You are not faster than the bus', stall: 'Took out a hawker stall', lorry: 'Ran into a lorry', bike: 'The abang rider did not brake',
};
/** Where the start screen stands: Jalan TAR with Merdeka 118 at the end of it, or Jalan Ampang under the Twin Towers. */
const TITLE_AT: Record<RouteId, number> = { 3: 2130, 5: 2640 };
type Mode = 'title' | 'run' | 'dead' | 'won' | 'over' | 'pause';
interface Best { d: number; time: number | null; eggs: number; trace: string }
const snd = new Sound(); snd.muted = store.get('mute') === '1';
const friend = readChallenge(), saved = store.get('route');
let route: Route = friend?.legacy ? (friend.route==='5' ? LEGACY_5 : LEGACY_3) : ROUTES[friend?.route ?? (isRoute(saved) ? saved : '3')];
let stage: Stage, sim = new Sim(1, route), mode: Mode = 'title', kind: 'daily' | 'fresh' | 'friend' = 'daily';
let prevX=0, prevY=0;
let acc = 0, now = 0, slow = 0, hit = 0, endT = 0, partyT = 0, phase = 0, titleD = TITLE_AT[route.id], place = -1, hurt = 0;
const cam = { x: 0, y: 0, roll: 0, fov: 60, dip: 0, air: 0, slide: 0, shake: 0, rush: 0, side: 0, turn: Math.PI, go: 0, spin: 0, land: 0, punch: 0 };
let motion = new RunnerMotion();
let shot: HTMLCanvasElement | null = null, wantShot = false;
let rival: { trace: Trace; name: string; color: string } | null = null, prev: Best | null = null;
let runs = Number(store.get('runs')) || 0, save: Save = load(store.get('save')), tut = Number(store.get('tut')) || 0, tipOn = false, count = 0, ladder = 0, chipAt = -9, shown = -1;
/** The runner on screen, who may still be locked, and the one you last ran as. */
let who = Math.max(0, LOOKS.findIndex((l) => l.name === store.get('who')));
const open = (i: number) => trial || LOOKS[i].level <= levelOf(save.chips).level;
if (!open(who)) who = 0;

type Screen = 'title' | 'runners' | 'routes' | 'settings' | 'club' | 'book' | 'hud' | 'pause' | 'over' | 'details' | 'sharing';
let screen: Screen | 'boot' = 'boot';
let selected = who, pending = route.id, shuffle = false, rest = 0, titleRise = 0;
let returnTo: HTMLElement | null = null;
const routeTitle = () => `${routeName(route.id)} · ${route.km} km`;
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
  if (screen === 'pause') { pause(false); return; }
  if (screen === 'runners') { who = selected; dress(); void loadSelection(); }
  if (screen === 'routes') light(dayBefore);
  only(mode === 'over' ? 'over' : 'title');
  returnTo?.focus({ preventScroll: true });
}

// best run per route and day, so today's street remembers you. Keeps the latest sixteen.
const bests = (): Record<string, Best> => { try { return JSON.parse(store.get('bests') ?? '{}') as Record<string, Best>; } catch { return {}; } };
const key = (seed: number, r=route) => `${r.road ? r.id+"v2" : r.id}-${seed}`;
const better = (a: Best, b: Best | null) => !b || (a.time !== null && (b.time === null || a.time < b.time)) || (a.time === null && b.time === null && a.d > b.d);

const todo = (id: string, lines: ReturnType<typeof missions>) => { $(id).innerHTML = lines.map((m) => `<li class="${m.done ? 'ok' : ''}"><span>${m.text}</span><b class="num">${m.done ? `+${m.reward}` : `${m.n.toLocaleString('en')}/${m.goal.toLocaleString('en')}`}</b><i style="--v:${m.done ? 1 : m.n / m.goal}"></i></li>`).join(''); };
const tally = () => { const g = $<HTMLCanvasElement>('#jar').getContext('2d')!; g.clearRect(0, 0, 48, 48); drawCookie(g, sim.found.at(-1) ?? 0, 24, 24, 21, true); $('#eggs b').textContent = `${sim.found.length}/${EGGS}`; $('#eggs').setAttribute('aria-label', `${sim.found.length} of ${EGGS} cookies found`); };
function jar(id: string, found: number[]) {
  const c = $<HTMLCanvasElement>(id), g = c.getContext('2d')!, s = c.width / EGGS; g.clearRect(0, 0, c.width, c.height);
  for (let i = 0; i < EGGS; i++) drawCookie(g, i, (i + 0.5) * s, c.height / 2, s * 0.42, found.includes(i));
  c.setAttribute('aria-label', `${found.length} of ${EGGS} cookies found`);
}
function pop(text: string, cls = '', sub = '') {
  const e = document.createElement('div'); e.className = 'pop ' + cls; e.textContent = text; if (sub) { const s = document.createElement('small'); s.textContent = sub; e.append(s); }
  // One short message above the road, even when events arrive together.
  $('#pops').replaceChildren(e);
  e.addEventListener('animationend', () => e.remove(), { once: true });
}
function light(day: boolean, instant = false) {
  game.dataset.sky = day ? 'day' : 'night';
  stage.dayGoal = day ? 1 : 0; if (instant) stage.day = stage.dayGoal; snd.day = day; store.set('light', day ? 'day' : 'night');
  $('#day').setAttribute('aria-pressed', String(day)); $('#night').setAttribute('aria-pressed', String(!day)); $('meta[name=theme-color]').setAttribute('content', day ? '#3f8fd0' : '#1a2a60');
}
function look(paint: boolean, street = false) {
  const style = paint ? 'paint' : street ? 'street' : 'film';
  game.dataset.style = style;
  stage.look(paint, street);
  store.set('visualStyle', style);
  for (const id of ['film', 'street', 'paint']) $('#'+id).setAttribute('aria-pressed', String(style === id));
}

function start(k: typeof kind, seed?: number) {
  if (!open(who)) return;
  last=performance.now(); pace=1; slowZoom=prevX=prevY=0; wantShot=false;
  kind = k; const s = seed ?? (k === 'daily' ? dailySeed() : k === 'friend' && friend ? friend.seed : Math.floor(Math.random() * 1e9));
  sim = new Sim(s, route, LOOKS[selected].ratings); motion = new RunnerMotion(LOOKS[selected].bib); stage.reset(); prev = bests()[key(s)] ?? null;
  rival = k === 'friend' && friend ? { trace: friend.trace, name: friend.name || 'your friend', color: '#40e0ff' } : prev ? { trace: unpackTrace(prev.trace), name: 'your best', color: '#5ae1cb' } : null;
  stage.ghostColor(rival?.color ?? '#40e0ff'); $('#gdot').hidden = !rival; $('#gdot').style.background = $('#gdot').style.boxShadow = ''; if (rival) $('#gdot').style.background = rival.color;
  mode = 'run'; phase = 0; acc = slow = hit = endT = partyT = hurt = 0; place = -1; shot = null; Object.assign(cam, { x: 0, y: 0, roll: 0, dip: 0, air: 0, slide: 0, shake: 0, rush: 0, side: 0, fov: 60, go: 0, spin: 0, land: 0, punch: 0 }); if (cam.turn < 1) cam.turn = 0;
  rest = 0;
  $('#end').hidden = true;
  $('#phelmet').hidden = $('#pmagnet').hidden = $('#pteh').hidden = true;
  $('#hud').classList.remove('ended', 'counting');
  $('#distance span').textContent = `/ ${route.km} km`;
  $('#tip').dataset.dir = '';
  only('hud'); $('#pops').replaceChildren(); $('#hud').classList.remove('rush'); tally(); hearts(); shown = -1; ladder = 0; chipAt = -9; count = 0; tipOn = false; $('#tip').hidden = true; $('#count').textContent = '';
  snd.start(); snd.playing = true; snd.rush = false; snd.play('district'); stage.fin.uniforms.uFlash.value.setRGB(0.9, 0.65, 0.4); pop(rival ? 'Racing ' + rival.name : route.legs[0].name, 'place'); (document.activeElement as HTMLElement | null)?.blur();
  void (navigator as { wakeLock?: { request(t: string): Promise<unknown> } }).wakeLock?.request('screen').catch(() => {});
}
function hearts() {
  $('#hearts').setAttribute('aria-label', sim.hearts + ' hearts left');
  $('#hearts').querySelectorAll('svg').forEach((e, i) => e.classList.toggle('gone', i >= sim.hearts));
}
function pause(on: boolean) {
  if(on && mode==='pause' && count>0) {
    count=0;
    $('#count').textContent='';
    $('#hud').classList.remove('counting');
    only('pause');
    return;
  }
  if (on ? mode !== 'run' : mode !== 'pause' || count > 0) return;
  if (on) {
    mode = 'pause';
    const values = [metres(sim.d), elapsed(sim.t), `${sim.found.length} / ${EGGS}`];
    $('#pauseStats').querySelectorAll('strong').forEach((e, i) => e.textContent = values[i]);
    only('pause');
    snd.suspend(true);
    $('#resume').focus({ preventScroll: true });
  } else {
    only('hud');
    $('#pops').replaceChildren();
    $('#hud').classList.add('counting');
    $('#count').textContent = '3';
    count = 1.5;
  }
}
function choose(id: RouteId) {
  route = ROUTES[id]; stage.setRoute(route); titleD = TITLE_AT[id]; store.set('route', id); intro();
  routeReady=prepareRoute();
  void loadSelection(true);
}
function home() { rest = 0; mode = 'title'; snd.playing = snd.rush = false; snd.suspend(false); stage.reset(); titleD = TITLE_AT[route.id]; hurt = 0; intro(); only('title'); }
const stats = (): RunStats => ({ route: route.id, done: sim.done, time: sim.t, d: Math.min(sim.d, route.finish), chips: sim.chips, cookies: sim.found, nears: sim.nears, smashes: sim.smashes, jumps: sim.jumps, rolls: sim.rolls, rushes: sim.rushes, hearts: sim.hearts });
const level = (el: string, chips: number) => { const l = levelOf(chips), e = $(el); e.querySelector('span,b')!.textContent = `Lv ${l.level} ${l.name}`; e.querySelector<HTMLElement>('u')!.style.width = `${(l.into / l.need) * 100}%`; e.querySelector('small')!.textContent = `${l.into.toLocaleString('en')}/${l.need.toLocaleString('en')}`; };
function finish() {
  mode = 'over'; runs++; store.set('runs', String(runs)); $('#tip').hidden = true;
  const d = Math.min(sim.d, route.finish), time = sim.done ? sim.t : null, me: Best = { d, time, eggs: sim.found.length, trace: packTrace(sim.trace, !!route.road,route.id) }, up = better(me, prev);
  if (up) { const all = Object.entries({ ...bests() }).filter(([k]) => k !== key(sim.course.seed)).slice(-15); store.set('bests', JSON.stringify(Object.fromEntries([...all, [key(sim.course.seed), me]]))); }
  const previousLevel = levelOf(save.chips).level;
  const got = settle(save, stats(), dailySeed()); save = got.save; store.set('save', JSON.stringify(save));
  if (time !== null) $('#why').textContent = sim.found.length === EGGS ? 'Every cookie. Every metre.' : `${route.km} km, back at Dataran DBKL`;
  $('#big').innerHTML = time !== null ? clock(time) : `${Math.floor(d).toLocaleString('en')}<small>m</small>`; jar('#ojar', sim.found);
  $('#stars').querySelectorAll('span').forEach((e, i) => { e.classList.toggle('on', got.stars[i]); e.style.setProperty('--i', String(i)); }); $('#stars span:last-child small').textContent = `Under ${clock(PAR[route.id]).slice(0, -2)}`;
  $('#schips').textContent = `+${(sim.chips + got.bonus).toLocaleString('en')}`; $('#seggs').textContent = `${sim.found.length}/${EGGS}`; $('#snear').textContent = String(sim.nears);
  level('#lvl', save.chips); $('#lvl').classList.toggle('up', got.levelUp); todo('#done', got.lines);
  const left = EGGS - sim.found.length;
  let v = time === null ? `${metres(route.finish - d + 1)} from the finish.` : got.found.length ? `${got.found.length} new in your cookie book.` : left ? `${left} cookies still hiding on this route.` : 'Nobody can say you missed one.';
  if (kind === 'friend' && friend) { const who = friend.name || 'your friend', won = time !== null ? friend.time === null || time < friend.time : friend.time === null && d > friend.trace.length * 50; v = won ? `You beat ${who}. Send it back.` : `${who} is still ahead${friend.time !== null ? `, at ${clock(friend.time)}` : ''}.`; }
  else if (prev && up) v = time !== null && prev.time !== null ? `New best, by ${(prev.time - time).toFixed(1)} seconds.` : 'New best on this route.';
  else if (got.levelUp) v = `Level up: ${got.level.name}.`;
  const joined = got.levelUp ? LOOKS.filter((l) => l.level > previousLevel && l.level <= got.level.level).map((l) => l.name) : []; if (joined.length) v += ` ${joined.join(' and ')} can run for you now.`;
  if (got.streakUp && save.streak > 1) v += ` ${save.streak} days in a row.`;
  $('#verdict').textContent = v[0].toUpperCase() + v.slice(1);
  $('#resultRoute').textContent = routeTitle();
  $('#stars').hidden = !sim.done;
  $('#advice').hidden = sim.done;
  $('#collected').textContent = `${sim.found.length} of ${EGGS} cookies found`;
  $('#timeTaken').textContent = clock(sim.t);
  $('#earned').textContent = sim.chips.toLocaleString('en');
  $('#bonus').textContent = '+' + got.bonus.toLocaleString('en');
  $('#total').textContent = $('#schips').textContent;
  $('#shareScore').textContent = result();
  $('#shareCookies').textContent = $('#seggs').textContent + ' cookies';
  only('over');
  $('#again').focus({ preventScroll: true });
}

function endMessage() {
  $('#end .label').textContent = route.legs[route.legAt(Math.min(sim.d, route.finish))].name;
  $('#end h2').textContent = sim.done ? `${route.km} km complete` : 'Run ended';
  $('#end strong').textContent = result();
  $('#end').hidden = false;
  $('#hud').classList.add('ended');
}

function on(e: Ev) {
  motion.event(e,sim);
  const f = stage.fin.uniforms.uFlash.value;
  switch (e.t) {
    case 'jump': snd.play('jump'); break;
    case 'land': phase = Math.round(phase / Math.PI) * Math.PI; cam.air = 0; snd.play('land'); cam.dip = 1; cam.land = 1; stage.puff(sim.x, sim.y + 0.06, -sim.d, sim.spd); break;
    case 'slide': snd.play('slide'); break;
    case 'lane': snd.play('lane'); break;
    case 'chip': ladder = sim.t - chipAt < 1.2 ? Math.min(14, ladder + 1) : 0; chipAt = sim.t; snd.play('chip', 0, ladder); stage.chipPop(e.pulled ? sim.x : e.chip.lane * LANE, e.pulled ? sim.y + 1 : e.chip.y, -sim.d - 0.8, sim.spd); break;
    case 'bump': snd.play('bump'); cam.shake = 0.7; hit = 0.03; pop('ADUH!', 'sm'); navigator.vibrate?.(40); break;
    case 'near': snd.play('near', e.side); cam.punch = 1; if (e.tight) { pop(e.kind === 'bike' ? 'FUH!' : 'NYARIS!', 'sm hot'); navigator.vibrate?.(15); } break;
    case 'sniff': snd.play('sniff'); pop('Something smells good…', 'smell'); $('#eggs').classList.add('hint'); setTimeout(() => $('#eggs').classList.remove('hint'), 1500); break;
    case 'egg': snd.play('egg'); f.setRGB(0.5, 0.36, 0.14); tally(); bump('#eggs'); stage.cookieBurst(e.egg.kind, sim.x, sim.y + 1.1, -sim.d - 2, sim.spd); pop(COOKIES[e.egg.kind].name, 'sm egg', `${sim.found.length} of ${EGGS} found`); navigator.vibrate?.([12, 30, 12]); break;
    case 'power': snd.play('power'); pop({ teh: 'TEH TARIK', helmet: 'HELMET ON', magnet: 'MAGNET' }[e.kind], 'sm', { teh: sim.rush>0 ? 'ready after Sugar Rush' : 'extra speed', helmet: 'one free crash', magnet: 'pulls cookies from both sides' }[e.kind]); f.setRGB(0.15, 0.45, 0.4); break;
    case 'rush': snd.play('rush'); snd.rush = true; pop('SUGAR RUSH', 'hot', 'Smash everything'); cam.punch = 2; f.setRGB(1.6, 1.05, 0.4); break;
    case 'rushEnd': snd.rush = false; break;
    case 'smash': snd.play('smash', e.ob.lane - sim.lane); cam.shake = sim.rush>0 ? .3 : 1; stage.smash(e.ob, sim.spd, Math.sign(e.ob.lane * LANE - sim.x)); f.setRGB(0.4, 0.24, 0.1); navigator.vibrate?.(30); break;
    case 'shield': pop('HELMET SAVED YOU', 'sm'); break;
    case 'hurt': snd.play('crash'); snd.rush = false; hurt = 1; cam.shake = 1.5; cam.dip = 2.4; hit = 0.09; slow = 0.3; hearts(); bump('#hearts'); pop(DIED[e.kind], 'sm', sim.hearts === 1 ? 'last heart' : `${sim.hearts} hearts left`); navigator.vibrate?.([50, 30, 70]); break;
    case 'finish': snd.play('finish'); snd.rush = false; mode = 'won'; endT = 0; f.setRGB(1.1, 0.85, 0.5); endMessage(); navigator.vibrate?.([40, 40, 40, 40, 160]); break;
    case 'crash': snd.play('crash'); snd.playing = snd.rush = false; mode = 'dead'; endT = 0; wantShot = true; cam.shake = 1.6; hearts(); f.setRGB(1.1, 0.35, 0.25); $('#why').textContent = DIED[e.kind];
      $('#advice').textContent = e.kind === 'beam' ? 'Swipe down to slide under the sign.'
        : e.kind === 'bike' ? 'Swipe up to jump over the rider, or change lanes.'
        : e.kind === 'barrier' || e.kind === 'trench' ? 'Swipe up to jump over the obstacle.'
        : 'Swipe left or right to move into a clear lane.';
      endMessage(); navigator.vibrate?.([60, 40, 120]); break;
  }
}
const bump = (sel: string) => {
  if(calm<1) return;
  $(sel).animate([{transform:'scale(1)'},{transform:'scale(1.15)'},{transform:'scale(1)'}],230);
};
const TIPS = { l: 'to dodge', r: 'to dodge', u: 'to jump', d: 'to slide under' }, KEYS = { l: '←', r: '→', u: '↑', d: '↓' };

type View = { x: number; y: number; roll: number; pitch: number; yaw: number; fov: number; back: number; rise?: number };
/** A clean frame for the share card, rendered off to the side and never shown on screen. */
function snapshot(d: number, view: View, who: Parameters<Stage['update']>[5]) {
  const el = stage.renderer.domElement, u = stage.fin.uniforms, keep = [u.uFlash.value.clone(), u.uDeath.value, u.uHurt.value, u.uSpeed.value, u.uPage.value] as const;
  stage.cut(); u.uFlash.value.setRGB(0, 0, 0); u.uDeath.value = u.uHurt.value = 0; u.uSpeed.value = 0; u.uPage.value = 0; stage.update(0, now, d, sim, { ...view, rise: 0.17 }, who, sim.spd, 1, null); stage.render(); // the cut discards history, a single clean exposure is enough
  shot = document.createElement('canvas'); shot.width = el.width; shot.height = el.height; shot.getContext('2d')!.drawImage(el, 0, 0);
  u.uFlash.value.copy(keep[0]); [, u.uDeath.value, u.uHurt.value, u.uSpeed.value, u.uPage.value] = keep; stage.cut();
}

function setText(selector: string, value: string) {
  const el = $(selector);
  if (el.textContent !== value) el.textContent = value;
}
function effect(selector: string, seconds: number, paused=false) {
  const el = $(selector);
  if (el.hidden !== (seconds <= 0)) el.hidden = seconds <= 0;
  if (seconds > 0) setText(selector + ' b', (paused ? 'Paused · ' : '') + Math.ceil(seconds - 1e-9) + 's');
}

let last = performance.now(), warmed = false, pace = 1, slowZoom = 0, audioAt=-Infinity;
function frame(ts: number, forced?: number) {
  const wall = forced ?? Math.max(0, (ts - last) / 1000), real = Math.min(0.05, wall); if (!forced && (mode === 'run' || (mode === 'title' && game.dataset.style !== 'street'))) stage.adapt(ts - last); last = ts;
  stage.step = calm < 1 ? 0 : real;
  if (mode === 'pause') {
    if(count>0) {
      count -= Math.min(.1,wall);
      setText('#count',count>0 ? String(Math.ceil(count/.5)) : '');
      if(count<=0) {
        mode='run';
        $('#hud').classList.remove('counting');
        snd.suspend(false);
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
      snd.heat=0;
      snd.tick({slow:0,rain:0,speed:0});
      audioAt=ts;
    }
    return;
  }
  slow = Math.max(0, slow - real); hit = Math.max(0, hit - real);
  const target = hit>0 ? .16 : slow>0 ? .52 : mode==='dead' ? .22 : 1;
  pace += (target-pace)*(1-Math.exp(-real*(target<pace ? 44 : 19)));
  const dt=real*pace;
  now+=dt;
  const p0=phase, regularStride=motion.stepping;
  if(mode==='run' || mode==='won') {
    acc+=dt;
    while(acc>=STEP) {
      prevX=sim.x; prevY=sim.y;
      sim.step(STEP);
      for(const e of sim.events.splice(0)) on(e);
      // Make every landing and recovery count even on a dropped display frame.
      phase=motion.advance(sim,phase,STEP);
      acc-=STEP;
      if(sim.dead) acc=0;
    }
  }
  const E = (r: number) => 1 - Math.exp(-r * real);
  const live = mode !== 'title', moving = mode === 'run' || mode === 'won', d = live ? sim.d + (moving ? acc * sim.spd : 0) : titleD, spd = live ? sim.spd : 0;
  const run = mode === 'run', fast = Math.min(1, Math.max(0, (spd - 11) / 12)), lost = sim.dead && live;
  if (mode === 'dead') { endT += real; if (endT > 1.15) finish(); }
  if (mode === 'won') { endT += real; if (endT > 4.4) finish(); }
  if (sim.done && live && (partyT -= real) < 0 && endT < 12) { partyT = 0.3; stage.party(-d); }
  if (mode === 'over' && sim.done) endT += real;

  // the runner's body, and a camera that chases them down the street
  const grounded = moving && !sim.air && sim.slide <= 0 && motion.stepping;
  if (grounded && regularStride && spd > 3 && Math.floor(p0 / Math.PI) !== Math.floor(phase / Math.PI)) { snd.play('step', Math.floor(phase / Math.PI) % 2 ? 1 : -1, 0.7 + fast * 0.6); stage.puff(sim.x + (Math.floor(phase/Math.PI)%2 ? -.09 : .09), sim.y + .035, -d - .26, spd); }
  cam.air += ((live && sim.air ? 1 : 0) - cam.air) * E(22); cam.slide += ((live && sim.slide > 0 ? 1 : 0) - cam.slide) * E(26); cam.dip *= 1 - E(8); cam.land *= 1 - E(9); cam.punch *= 1 - E(6);
  if (live && sim.slide > 0) cam.spin = -2 * Math.PI * (1 - sim.slide / ROLL); else if (cam.spin) { const to = cam.spin < -Math.PI ? -2 * Math.PI : 0; cam.spin += (to - cam.spin) * E(24); if (Math.abs(to - cam.spin) < 0.06) cam.spin = 0; } /* a roll cut short still comes round the right way up */ cam.shake *= 1 - E(7); cam.rush += ((live && sim.rush > 0 ? 1 : 0) - cam.rush) * E(6); hurt *= 1 - E(1.7);
  // Resolve the substep for displays between physics ticks. Contact and
  // collision still use the exact simulation state, including on landing.
  const blend=moving ? acc/STEP : 1;
  const x=live ? prevX+(sim.x-prevX)*blend : 0;
  const y=live ? (sim.air ? prevY+(sim.y-prevY)*blend : sim.y) : 0;
  const sh=cam.shake*calm, lat=live && !sim.done ? sim.lane*LANE-x : 0,
    shake=(hz:number)=>Math.sin(ts*.001*hz*2*Math.PI)*sh*.32, fall = lost ? 1 - Math.exp(-endT * 5) : 0, won = live && sim.done;
  const ease = (a: number) => { const q = Math.max(0, Math.min(1, a)); return q * q * (3 - 2 * q); }, glory = won ? ease(endT / 2.6) : 0;
  cam.side += (Math.max(-1, Math.min(1, lat / 1.5)) - cam.side) * E(22); cam.go += ((live ? 1 : 0) - cam.go) * (live ? E(3.2) : 1); cam.turn += ((!live || (won && endT > 1.1) ? Math.PI : 0) - cam.turn) * (live ? E(won ? 5 : 9) : 1);
  // The outstretched arm on a full-body cut needs room at the phone's edge.
  // Keep a little lateral lag, limiting it during double swipes and midair cuts.
  cam.x += ((x * .63) - cam.x) * E(live ? 15 : 9);
  if (live) {
    const margin = Math.max(.35, Math.min(1.22, stage.camera.aspect * 3.8 - .72)) * (sim.air ? .88 : 1);
    cam.x = x + Math.max(-margin, Math.min(margin, cam.x-x));
  }
  cam.y += ((y * (sim.air ? 0.25 : 0.75)) - cam.y) * E(9); cam.roll += (-lat * 0.012 * calm - cam.roll) * E(9);
  slowZoom+=((slow>0 ? 1 : 0)-slowZoom)*E(18);
  cam.fov += (63 + fast * 6 + cam.rush * 7 + cam.punch * 3 - slowZoom*4 - cam.fov) * E(slow > 0 ? 14 : 5);
  const corner = (route.heading(d + 30) - route.heading(d + 6)) * 0.85; // look into the bend
  const G = cam.go, mixv = (a: number, b: number, t: number) => a + (b - a) * t, idleX = Math.sin(now * 0.3) * 0.12;
  // Tilt the results camera above the summary, independent of the share card framing.
  rest += ((mode === 'over' ? 1 : 0) - rest) * E(7);
  const view: View = { // title: face to face. running: over the shoulder. finish: round to the front, with the city behind
    x: mixv(mixv(0.1 + idleX, cam.x, G), cam.x + 0.10, glory) + shake(8) * 0.12, y: mixv(mixv(1.3, 3.55 + cam.y - cam.slide * 0.3 - cam.dip * 0.07, G), 0.62 + rest * 0.5, glory) + shake(11) * 0.12,
    back: rest * (won ? 2 : -0.4) + mixv(mixv(5.3, 6.5 + fast * 0.5 + cam.rush * 0.5 - slowZoom*.3, G), 4.3, glory) + fall * 0.4, roll: cam.roll + shake(6) * 0.02, pitch: mixv(mixv(-0.075, -0.215, G), 0.27 - rest * 0.23, glory) - (won ? 0 : rest * 0.34), yaw: 0, fov: mixv(mixv(52, cam.fov, G), 66 - rest * 12, glory), rise: mode === 'over' ? rest * 0.31 : mode === 'title' ? titleRise : 0,
  };
  { const a = corner * G * (1 - glory); view.yaw = -a; view.x -= Math.sin(a) * view.back; view.roll -= a * 0.16 * calm; }
  const who = { x, y, turn: cam.turn, m: { drawing: live ? motion.pose(sim,phase,endT) : undefined, phase, speed: spd, air: won ? 0 : cam.air, vy: sim.vy, slide: cam.slide, roll: cam.spin, land: cam.land, side: cam.side, dead: fall, cheer: won ? ease((endT - 0.7) * 2.5) : 0, idle: live ? 0 : 1, t: now, rush: cam.rush } };
  const fu = stage.fin.uniforms; fu.uTime.value = now % 100; fu.uSpeed.value += ((run ? fast : 0) * calm - fu.uSpeed.value) * E(5); fu.uRush.value = cam.rush * (calm < 1 ? 0.4 : 1); fu.uDeath.value += ((lost ? 1 : 0) - fu.uDeath.value) * E(5); fu.uHurt.value = live ? hurt : 0; fu.uSlow.value = slowZoom; fu.uFlash.value.multiplyScalar(1 - E(9));
  fu.uPage.value = 0;
  if (wantShot) { wantShot = false; snapshot(d, { ...view, x: sim.x + 1.7, y: 1.35, back: 4.4, yaw: 0.36, roll: -0.05, pitch: -0.02, fov: 58 }, who); }
  if (mode === 'won' && !shot && endT > 2.7) snapshot(d, { ...view, y: 1.15, pitch: 0.1, back: 5.4, fov: 60 }, who);
  const gh = live && rival ? ghostAt(rival.trace, sim.t) : null;
  // Warm WebGL once behind the painting, then spend idle frames only on the runner.
  if (live || game.dataset.style !== 'street' || !warmed) {
    stage.update(dt, now, d, live ? sim : null, view, who, spd, 1, gh && !gh.over ? gh : null);
    stage.render();
    warmed = true;
  } else stage.day = stage.dayGoal;
  if (screen === 'title') portrait.draw(stage.runner.look, real);
  snd.heat = Math.min(1, d / 2000); snd.tick({ slow: slow > 0 ? 1 : 0, rain: U.uRain.value, speed: run ? fast : 0 });

  if (run) {
    // Derive the display from simulation time, including immediately after a resume.
    const rushing = sim.rush > 0;
    if ($('#hud').classList.contains('rush') !== rushing) $('#hud').classList.toggle('rush', rushing);
    const sec = Math.floor(sim.t);
    if (sec !== shown) { shown = sec; $('#clock').textContent = elapsed(sec); }
    setText('#distance strong', distanceLabel(sim.d, route.finish));
    const left = Math.ceil(route.finish - sim.d);
    if (left <= 50) {
      if (!$('#pops .last')) pop('', 'last');
      setText('#pops .last', `${left} m to go`);
    }
    $('#prog').style.transform = `scaleX(${Math.min(1, sim.d / route.finish)})`; $('#flow').style.transform = `scaleX(${sim.rush > 0 ? sim.rush / RUSH : sim.flow})`; if (gh) $('#gdot').style.left = `${Math.min(100, (gh.d / route.finish) * 100)}%`;
    effect('#pmagnet', sim.magnet);
    effect('#pteh', sim.boost, rushing);
    if ($('#phelmet').hidden === sim.helmet) $('#phelmet').hidden = !sim.helmet;
    setText('#rushTime', sim.rush > 0 ? sim.rush.toFixed(1) + 's' : '');
    const pl = route.legAt(sim.d); if (pl !== place) { place = pl; if (sim.d > 60 && left > 50) { pop(route.legs[pl].name, 'place', route.legs[pl].sub); snd.play('district'); } }
    // the first few obstacles come with a hint of what to do about them
    if (tut < 7) {
      const st = sim.course.path.find((p) => p.end > sim.d), eta = st ? (st.d - sim.d) / sim.spd : 9, dir = !st || eta > 1.3 || eta < -0.05 || sim.rush > 0 ? '' : st.lane !== sim.lane ? (st.lane > sim.lane ? 'r' : 'l') : st.act === 'jump' ? (sim.air || eta > 0.75 ? '' : 'u') : st.act === 'slide' ? (sim.slide > 0 || eta > 0.75 ? '' : 'd') : '';
      if (dir && $('#tip').dataset.dir !== dir) { const e = $('#tip'); e.dataset.dir = dir; e.querySelector('b')!.textContent = `${touch ? 'Swipe' : KEYS[dir as 'l']} ${touch ? { l: 'left', r: 'right', u: 'up', d: 'down' }[dir] + ' ' : ''}${TIPS[dir as 'l']}`; }
      if (!dir && tipOn) { tut++; store.set('tut', String(tut)); $('#tip').dataset.dir = ''; } if (tipOn !== !!dir) { tipOn = !!dir; $('#tip').hidden = !tipOn; }
    }
  }
}

// --- input ---------------------------------------------------------------------------------
const act = { l: () => sim.move(-1), r: () => sim.move(1), u: () => sim.jump(), d: () => sim.duck() };
addEventListener('keydown', (e) => {
  if (e.repeat || screen === 'boot') return;
  if (screen !== 'hud' && screen !== 'title' && screen !== 'over') {
    if (e.code === 'Escape') { e.preventDefault(); closePanel(); return; }
    if (e.target instanceof HTMLInputElement) return;
    if (screen === 'runners' && ['ArrowLeft', 'ArrowRight'].includes(e.code)) {
      $(e.code === 'ArrowLeft' ? '#wprev' : '#wnext').click();
    }
    if (screen !== 'pause') return;
    if (e.code === 'KeyP') pause(false);
    if (e.code === 'KeyM') $('#mute').click();
    return;
  }
  if (e.code === 'Escape' || e.code === 'KeyP') { pause(mode === 'run'); return; } if (e.code === 'KeyM') { $('#mute').click(); return; }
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
  if (screen === 'title' && Math.hypot(dx,dy) <= 10) portrait.tap(tx,ty);
});
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if((e as PointerEvent).pointerId===tid) tid=-1; });
game.addEventListener('contextmenu', (e) => { if (e.target === canvas) e.preventDefault(); });
game.addEventListener('touchmove', (e) => { if (e.target === canvas) e.preventDefault(); }, { passive: false });
document.addEventListener('visibilitychange', () => {
  tid=-1;
  last=performance.now();
  if(document.hidden) pause(true);
});
matchMedia('(orientation: landscape) and (pointer: coarse) and (max-height: 520px)').addEventListener('change', (e) => { if (e.matches) pause(true); });

let dayBefore = true;
function routeSummary() {
  $('#routeBtn span').textContent = `${routeName(route.id)}  /  ${snd.day ? 'Day' : 'Night'}${shuffle ? '  /  Shuffled' : ''}`;
  $('#run span').textContent = friend ? 'Take the challenge' : shuffle ? `Run a shuffled ${route.km} km` : `Run today’s ${route.km} km`;
}
function showRoute() {
  for (const r of Object.values(ROUTES)) $('#r' + r.id).setAttribute('aria-pressed', String(r.id === pending));
  $('#selectRoute span').textContent = friend ? 'Done' : `Select ${pending} km`;
}
function dress() {
  const runner = LOOKS[who], cell = runner.bib - 1;
  game.dataset.sheet = String(Math.floor(cell / 3));
  game.style.setProperty('--pose', (cell % 3) * 50 + '%');
  game.style.setProperty('--team', runner.top);
  stage.dress(runner);
}
function browse(step: number) {
  if (screen !== 'runners') only('runners');
  who = (who + step + LOOKS.length) % LOOKS.length;
  dress();
  const runner = LOOKS[who];
  $('#index').textContent = `${who + 1} / ${LOOKS.length}`;
  $('#wname h2').textContent = runner.name;
  $('#wname p').textContent = runner.blurb;
  $('#ratings').innerHTML = runnerRatings(runner.ratings);
  const hint = $('#runnerHint');
  hint.classList.toggle('gold', !open(who));
  hint.textContent = open(who) ? 'Swipe or use arrows to browse' : `Unlock ${runner.name} at level ${runner.level}`;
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
$('#again').onclick = () => start(kind, sim.course.seed);
$('#resume').onclick = () => pause(false);
$('#hold').onclick = () => pause(true);
$('#home').onclick = $('#quit').onclick = home;
$('#mbook').onclick = book;
$('#settingsBtn').onclick = () => only('settings');
$('#clubBtn').onclick = () => only('club');
$('#detailsBtn').onclick = () => only('details');
$('#shareBtn').onclick = () => {
  $('#shareStatus').textContent = 'They’ll race your ghost on the same course.';
  only('sharing');
};
for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-close]')) btn.onclick = closePanel;
$('#runnerBtn').onclick = $('#runnersBtn').onclick = () => browse(0);
$('#wprev').onclick = () => { browse(-1); snd.play('ui'); };
$('#wnext').onclick = () => { browse(1); snd.play('ui'); };
$('#selectRunner').onclick = () => {
  if (open(who)) selected = who;
  store.set('who', LOOKS[selected].name);
  $('#runnerBtn span').textContent = LOOKS[selected].name;
  closePanel();
};
$('#routeBtn').onclick = () => {
  pending = route.id;
  dayBefore = snd.day;
  $('#fresh').setAttribute('aria-pressed', String(shuffle));
  showRoute();
  only('routes');
};
$('#fresh').onclick = () => {
  const next = $('#fresh').getAttribute('aria-pressed') !== 'true';
  $('#fresh').setAttribute('aria-pressed', String(next));
};
for (const id of ['3', '5'] as const) $('#r' + id).onclick = () => { pending = id; showRoute(); };
$('#selectRoute').onclick = () => {
  shuffle = !friend && $('#fresh').getAttribute('aria-pressed') === 'true';
  if (!friend && route.id !== pending) choose(pending);
  else if(loaded) routeSummary();
  only('title');
  $('#routeBtn').focus({ preventScroll: true });
};
$('#day').onclick = () => light(true);
$('#night').onclick = () => light(false);
$('#street').onclick = () => look(false, true);
$('#film').onclick = () => look(false);
$('#paint').onclick = () => look(true);
function muteLabel() {
  $('#mute').setAttribute('aria-pressed', String(!snd.muted));
  $('#pauseMute span').textContent = snd.muted ? 'Sound off' : 'Sound on';
}
$('#mute').onclick = $('#pauseMute').onclick = () => {
  snd.mute(!snd.muted);
  store.set('mute', snd.muted ? '1' : '0');
  muteLabel();
};
muteLabel();
const nameEl = $<HTMLInputElement>('#name'); nameEl.value = store.get('name') ?? ''; nameEl.oninput = () => store.set('name', nameEl.value.trim());
const result = () => (sim.done ? clock(sim.t) : metres(sim.d));
const card = () => shareCard(shot!, { big: result(), km: route.km, line: $('#why').textContent!, found: sim.found, name: nameEl.value.trim(), cookie: drawCookie });
const link = () => challengeUrl({ legacy: friend?.legacy, route: route.id, seed: sim.course.seed, name: nameEl.value.trim(), eggs: sim.found.length, trace: sim.trace, time: sim.done ? sim.t : null });
$('#copy').onclick = async () => {
  try { await navigator.clipboard.writeText(link()); $('#shareStatus').textContent = 'Challenge link copied.'; }
  catch { $('#shareStatus').textContent = 'Copy unavailable. Try sharing instead.'; }
};
$('#share').onclick = async () => {
  const url = link();
  const text = `${sim.done ? `I ran KL’s ${route.km} km in ${result()}` : `I got ${result()} into KL’s ${route.km} km before I crashed`} and found ${sim.found.length} of the 10 hidden cookies. Race my ghost:`;
  try { const file = shot && new File([await toBlob(card())], 'cookie-run-club.jpg', { type: 'image/jpeg' }); if (navigator.share) { await navigator.share(file && navigator.canShare?.({ files: [file] }) ? { files: [file], text: `${text} ${url}` } : { text, url }); return; } await navigator.clipboard.writeText(`${text} ${url}`); $('#shareStatus').textContent = 'Link copied. They race your ghost on the exact same route.'; }
  catch (e) { if ((e as Error).name !== 'AbortError') $('#shareStatus').textContent = 'Could not open sharing. Use Save picture instead.'; }
};
$('#card').onclick = async () => { if (!shot) return; const a = document.createElement('a'), u = URL.createObjectURL(await toBlob(card())); a.href = u; a.download = 'cookie-run-club.jpg'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); };
// a sandboxed preview can't share or download, so it doesn't offer to
if (import.meta.env.VITE_PREVIEW) $('#shareBtn').hidden = true;

function book() {
  const count = Object.values(ROUTES).reduce((a, r) => a + (save.book[r.id]?.length ?? 0), 0);
  $('#booksub').textContent = `${count} of ${EGGS * 2} discoveries`;
  for (const r of Object.values(ROUTES)) {
    const found = save.book[r.id] ?? [];
    $('#bh' + r.id).textContent = `${found.length} / ${EGGS}`;
    const grid = $('#bj' + r.id);
    grid.replaceChildren();
    COOKIES.forEach((cookie, i) => {
      const slot = document.createElement('div');
      const image = document.createElement('canvas');
      image.width = image.height = 96;
      drawCookie(image.getContext('2d')!, i, 48, 48, 44, found.includes(i));
      slot.append(image, found.includes(i) ? cookie.name : '?');
      grid.append(slot);
    });
  }
  only('book');
}
function intro() {
  const all = bests(); $('#pick').hidden = $('#fresh').hidden = !!friend;
  for (const r of Object.values(ROUTES)) { const e = $('#r' + r.id), m = all[key(dailySeed(),r)]; e.setAttribute('aria-pressed', String(r === route)); e.querySelector('small')!.textContent = routeName(r.id) + (m ? ' · ' + (m.time !== null ? clock(m.time) : metres(m.d)) : ''); e.querySelectorAll('.st svg').forEach((x, i) => x.classList.toggle('on', i < (save.stars[r.id] ?? 0))); }
  $('#sub').textContent = friend ? `${friend.name || 'Someone'} ${friend.time !== null ? `ran KL’s ${route.km} km in ${clock(friend.time)}` : `made it ${metres(friend.trace.length * 50)} into KL’s ${route.km} km`} with ${friend.eggs} of 10 cookies. Race their ghost.`
    : '';
  who = selected;
  dress();
  $('#runnerBtn span').textContent = LOOKS[who].name;
  routeSummary();
  const st = streakNow(save, dailySeed()); $('#mstreak b').textContent = String(st); $('#mstreak small').textContent = st === 1 ? 'day streak' : 'days in a row'; $('#mstreak').classList.toggle('on', save.day === dailySeed());
  level('#mlevel', save.chips); todo('#todo', missions(save));

}
async function boot() {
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
  if (!art) { $('#boot').innerHTML = '<span>Street art failed to load.</span><button class="go">Retry</button>'; $('#boot button').onclick = () => location.reload(); return; }
  progress('Preparing the city…',.24);
  await new Promise(requestAnimationFrame);
  try { stage = new Stage(canvas, game, art); } catch (e) { console.error(e); $('#boot').innerHTML = '<span>This game needs WebGL, and this browser has it switched off.</span>'; return; }

  // Keep shoes above the runner selector on short phones without moving the race camera.
  const frameTitle = () => { titleRise = Math.max(0, Math.min(0.055, (670 - game.clientHeight) / 1800)); };
  frameTitle();
  addEventListener('resize', frameTitle);
  canvas.addEventListener('webglcontextrestored', () => location.reload()); // phones drop a sleeping page's graphics; everything saved is in the browser already
  stage.setRoute(route); stage.onThunder = () => snd.play('thunder'); const pref = store.get('light'), h = new Date().getHours(); light(pref ? pref === 'day' : h >= 7 && h < 19, true); const style = store.get('visualStyle') ?? (store.get('look') === 'paint' ? 'paint' : 'street');
  look(style === 'paint', style === 'street');
  progress('Loading scenery…',.4);
  const runner=loadSelection();
  await stage.warm(scenery,p=>progress('Preparing '+route.km+' km route…',.5+.45*p));
  if(!loaded) progress('Loading '+LOOKS[selected].name+'…',.95);
  await runner;
  progress('Ready',1);
  intro(); only('title');
  if(!loaded) $('#run span').textContent='Retry loading '+LOOKS[selected].name;
  last=performance.now();
  if (import.meta.env.DEV) Object.assign(window, { __g: { get sim() { return sim; }, stage, start, frame, cam, light, look, choose, get mode() { return mode; } } });
  if (!(import.meta.env.DEV && location.search.includes('manual'))) stage.renderer.setAnimationLoop((t) => frame(t));
}
void boot().catch(error=>{
  console.error(error);
  $('#boot').innerHTML='<span>The game could not load.</span><button class="go">Retry</button>';
  $('#boot button').onclick=()=>location.reload();
});
