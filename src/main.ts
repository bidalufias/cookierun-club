import '@fontsource/caveat-brush/400.css';
import '@fontsource/patrick-hand/400.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800.css';
import '@fontsource/barlow-condensed/600-italic.css';
import '@fontsource/barlow-condensed/700-italic.css';
import '@fontsource/barlow-condensed/800-italic.css';
import './style.css';
import { Sound } from './audio';
import { COOKIES, drawCookie } from './cookies';
import { U } from './gfx/shade';
import { Stage } from './gfx/stage';
import { EGGS, LANE, type Kind } from './sim/course';
import { ROUTES, isRoute, type Route, type RouteId } from './sim/route';
import { dailySeed } from './sim/rng';
import { HEARTS, STEP, Sim, type Ev } from './sim/sim';
import { challengeUrl, clock, ghostAt, packTrace, readChallenge, shareCard, toBlob, unpackTrace, type Trace } from './share';

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const store = { get: (k: string) => { try { return localStorage.getItem('crc.' + k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem('crc.' + k, v); } catch { /* private mode */ } } };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.25 : 1;
const touch = matchMedia('(pointer: coarse)').matches;
const metres = (n: number) => `${Math.floor(n).toLocaleString('en')} m`;

/** The loop as it looks on a map, north up. */
function outline(r: Route) {
  const L = r.line, xs = L.filter((_, i) => !(i % 2)), ys = L.filter((_, i) => i % 2), x0 = (Math.min(...xs) + Math.max(...xs)) / 2 - 620, y1 = Math.max(...ys) + 60, p = xs.map((x, i) => `${x - x0} ${y1 - ys[i]}`);
  return `<svg viewBox="0 0 1240 1240" aria-hidden="true"><path class="w" d="M${p.join('L')}Z"/><circle cx="${xs[0] - x0}" cy="${y1 - ys[0]}" r="58"/></svg>`;
}
$('#ui').innerHTML = `
<div class="layer hud off" id="hud">
  <div class="bar1"><div class="hearts" id="hearts">${'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21 3.500 12.300a5.600 5.600 0 0 1 8-7.800l.5.6.5-.6a5.600 5.600 0 0 1 8 7.800z"/></svg>'.repeat(HEARTS)}</div>
  <div class="clock num" id="clock">0:00.0</div><button id="hold" aria-label="Pause"></button></div>
  <div class="track"><i id="prog"></i><b id="gdot" hidden></b></div>
  <canvas class="jar" id="jar" width="600" height="60" role="img"></canvas>
  <div class="pw" id="pw"></div><div class="flow"><i id="flow"></i></div><div id="pops" aria-live="polite"></div>
</div>
<div class="layer title off" id="title">
  <h1><span>Cookie</span><span>Run Club</span></h1>
  <p class="sub" id="sub"></p>
  <div class="pick" id="pick" role="group" aria-label="Route">${Object.values(ROUTES).map((r) => `<button id="r${r.id}">${outline(r)}<b>${r.km} km</b><small></small></button>`).join('')}</div>
  <div class="col"><button class="go" id="run">Run</button><button class="alt" id="fresh">Shuffle the traffic</button></div>
  <p class="credit">DBKL’s Car Free Morning routes. Map © OpenStreetMap</p>
</div>
<div class="layer over off" id="over">
  <p class="why" id="why"></p><div class="big num" id="big"></div>
  <canvas class="jar" id="ojar" width="1080" height="108" role="img"></canvas>
  <p class="verdict" id="verdict"></p>
  <label class="name">Your name <input id="name" maxlength="14" autocomplete="nickname" placeholder="for the challenge link"></label>
  <div class="col"><button class="go" id="again">Run again</button><div class="two" id="sharing"><button class="alt" id="share">Challenge a friend</button><button class="alt" id="card">Save picture</button></div><button class="alt" id="home">Back to start</button></div>
</div>
<div class="layer pause off" id="pause"><p>Paused</p><button class="go" id="resume">Keep running</button><button class="alt" id="quit">Back to start</button></div>
<div class="top" id="top"><div class="seg" role="group" aria-label="Time of day"><button id="day">Day</button><button id="night">Night</button></div><div class="seg" role="group" aria-label="Look"><button id="film">Film</button><button id="paint">Paint</button></div><button class="alt" id="mute"></button></div>
<div class="layer boot" id="boot"><span>Waking up the city…</span><i id="bar"></i></div>`;

const DIED: Record<Kind, string> = {
  barrier: 'Tripped on a barrier', trench: 'Fell into the roadworks', beam: 'Head met signboard', car: 'Kissed a hatchback', taxi: 'The teksi won', van: 'Flattened by a parked van',
  bus: 'You are not faster than the bus', stall: 'Took out a hawker stall', lorry: 'Ran into a lorry', bike: 'The abang rider did not brake',
};
/** Where the start screen stands: Jalan TAR with Merdeka 118 at the end of it, or Jalan Ampang under the Twin Towers. */
const TITLE_AT: Record<RouteId, number> = { 3: 2130, 5: 2350 }; let pageGoal = 0.6, titlePage = 0.46;
/** How far up the paper has to come to sit behind everything from this line down. */
const paperTo = (sel: string) => Math.min(0.88, 1 - ($(sel).getBoundingClientRect().top - $('#game').getBoundingClientRect().top - 42) / $('#game').clientHeight);
type Mode = 'title' | 'run' | 'dead' | 'won' | 'over' | 'pause';
interface Best { d: number; time: number | null; eggs: number; trace: string }
const snd = new Sound(); snd.muted = store.get('mute') === '1';
const friend = readChallenge(), saved = store.get('route');
let route: Route = ROUTES[friend?.route ?? (isRoute(saved) ? saved : '3')];
let stage: Stage, sim = new Sim(1, route), mode: Mode = 'title', kind: 'daily' | 'fresh' | 'friend' = 'daily';
let acc = 0, now = 0, slow = 0, hit = 0, endT = 0, partyT = 0, phase = 0, titleD = TITLE_AT[route.id], place = -1, taps = 0, hurt = 0;
const cam = { x: 0, y: 0, roll: 0, fov: 60, dip: 0, air: 0, slide: 0, shake: 0, rush: 0, side: 0, turn: Math.PI, go: 0 };
let shot: HTMLCanvasElement | null = null, wantShot = false;
let rival: { trace: Trace; name: string; color: string } | null = null, prev: Best | null = null;
let runs = Number(store.get('runs')) || 0;

const layer = (id: string, on: boolean) => { $('#' + id).classList.toggle('off', !on); $('#' + id).inert = !on; };
const only = (...ids: string[]) => { for (const id of ['hud', 'title', 'over', 'pause']) layer(id, ids.includes(id)); $('#top').hidden = ids[0] === 'hud' && ids.length === 1; $('#top').style.display = $('#top').hidden ? 'none' : ''; };

// best run per route and day, so today's street remembers you. Keeps the latest sixteen.
const bests = (): Record<string, Best> => { try { return JSON.parse(store.get('bests') ?? '{}') as Record<string, Best>; } catch { return {}; } };
const key = (seed: number) => `${route.id}-${seed}`;
const better = (a: Best, b: Best | null) => !b || (a.time !== null && (b.time === null || a.time < b.time)) || (a.time === null && b.time === null && a.d > b.d);

function jar(id: string, found: number[]) {
  const c = $<HTMLCanvasElement>(id), g = c.getContext('2d')!, s = c.width / EGGS; g.clearRect(0, 0, c.width, c.height);
  for (let i = 0; i < EGGS; i++) drawCookie(g, i, (i + 0.5) * s, c.height / 2, s * 0.42, found.includes(i));
  c.setAttribute('aria-label', `${found.length} of ${EGGS} cookies found`);
}
function pop(text: string, cls = '', sub = '') {
  const e = document.createElement('div'); e.className = 'pop ' + cls; e.textContent = text; if (sub) { const s = document.createElement('small'); s.textContent = sub; e.append(s); }
  if (cls === 'place') e.style.fontSize = `min(52px, ${Math.min(10.5, 158 / text.length)}cqw)`; const box = $('#pops'); if (!/place|smell/.test(cls)) box.querySelectorAll('.pop:not(.place):not(.smell)').forEach((x) => x.remove()); box.append(e); e.addEventListener('animationend', () => e.remove());
}
function light(day: boolean, instant = false) {
  stage.dayGoal = day ? 1 : 0; if (instant) stage.day = stage.dayGoal; snd.day = day; store.set('light', day ? 'day' : 'night');
  $('#day').setAttribute('aria-pressed', String(day)); $('#night').setAttribute('aria-pressed', String(!day)); $('meta[name=theme-color]').setAttribute('content', day ? '#3f8fd0' : '#1a2a60');
}
function look(paint: boolean) { stage.look(paint); store.set('look', paint ? 'paint' : 'film'); $('#film').setAttribute('aria-pressed', String(!paint)); $('#paint').setAttribute('aria-pressed', String(paint)); }

function start(k: typeof kind, seed?: number) {
  kind = k; const s = seed ?? (k === 'daily' ? dailySeed() : k === 'friend' && friend ? friend.seed : Math.floor(Math.random() * 1e9));
  sim = new Sim(s, route); stage.reset(); taps = 0; prev = bests()[key(s)] ?? null;
  rival = k === 'friend' && friend ? { trace: friend.trace, name: friend.name || 'your friend', color: '#40e0ff' } : prev ? { trace: unpackTrace(prev.trace), name: 'your best', color: '#ffb84d' } : null;
  stage.ghostColor(rival?.color ?? '#40e0ff'); $('#gdot').hidden = !rival; $('#gdot').style.background = $('#gdot').style.boxShadow = ''; if (rival) $('#gdot').style.background = rival.color;
  mode = 'run'; acc = slow = hit = endT = partyT = hurt = 0; place = -1; shot = null; Object.assign(cam, { x: 0, y: 0, roll: 0, dip: 0, air: 0, slide: 0, shake: 0, rush: 0, side: 0, fov: 60, go: 0 }); if (cam.turn < 1) cam.turn = 0;
  only('hud'); $('#pops').replaceChildren(); $('#hud').classList.remove('rush'); jar('#jar', []); hearts();
  snd.start(); snd.playing = true; snd.rush = false; snd.play('district'); stage.fin.uniforms.uFlash.value.setRGB(0.9, 0.65, 0.4); pop('LARI!', 'hot'); (document.activeElement as HTMLElement | null)?.blur();
  void (navigator as { wakeLock?: { request(t: string): Promise<unknown> } }).wakeLock?.request('screen').catch(() => {});
}
const hearts = () => $('#hearts').querySelectorAll('svg').forEach((e, i) => e.classList.toggle('gone', i >= sim.hearts));
function pause(on: boolean) {
  if (on ? mode !== 'run' : mode !== 'pause') return; mode = on ? 'pause' : 'run'; if (on) only('hud', 'pause'); else only('hud'); snd.suspend(on); if (on) $('#resume').focus({ preventScroll: true });
}
function choose(id: RouteId) { route = ROUTES[id]; stage.setRoute(route); titleD = TITLE_AT[id]; store.set('route', id); intro(); }
function home() { mode = 'title'; snd.playing = snd.rush = false; snd.suspend(false); stage.reset(); titleD = TITLE_AT[route.id]; hurt = 0; intro(); only('title'); }
function finish() {
  mode = 'over'; runs++; store.set('runs', String(runs));
  const d = Math.min(sim.d, route.finish), time = sim.done ? sim.t : null, me: Best = { d, time, eggs: sim.found.length, trace: packTrace(sim.trace) }, up = better(me, prev);
  if (up) { const all = Object.entries({ ...bests() }).filter(([k]) => k !== key(sim.course.seed)).slice(-15); store.set('bests', JSON.stringify(Object.fromEntries([...all, [key(sim.course.seed), me]]))); }
  if (time !== null) $('#why').textContent = sim.found.length === EGGS ? 'Every cookie. Every metre.' : `${route.km} km, back at Dataran DBKL`;
  $('#big').innerHTML = time !== null ? clock(time) : `${Math.floor(d).toLocaleString('en')}<small>m</small>`; jar('#ojar', sim.found);
  const left = EGGS - sim.found.length, hunt = `${sim.found.length} of ${EGGS} cookies found.`;
  let v = time === null ? `${metres(route.finish - d + 1)} from the finish. ${hunt}` : left ? `${left} still hiding on this route.` : 'Nobody can say you missed one.';
  if (kind === 'friend' && friend) { const who = friend.name || 'your friend', won = time !== null ? friend.time === null || time < friend.time : friend.time === null && d > friend.trace.length * 50; v = `${won ? `You beat ${who}. Send it back.` : `${who} is still ahead${friend.time !== null ? `, at ${clock(friend.time)}` : ''}.`} ${hunt}`; }
  else if (prev && up) v = time !== null && prev.time !== null ? `New best, by ${(prev.time - time).toFixed(1)} seconds. ${hunt}` : `New best on this route. ${hunt}`;
  $('#verdict').textContent = v[0].toUpperCase() + v.slice(1); only('over'); pageGoal = paperTo('#why'); $('#again').focus({ preventScroll: true });
}

function on(e: Ev) {
  const f = stage.fin.uniforms.uFlash.value;
  switch (e.t) {
    case 'jump': snd.play('jump'); break;
    case 'land': snd.play('land'); cam.dip = 1; break;
    case 'slide': snd.play('slide'); break;
    case 'lane': snd.play('lane'); break;
    case 'bump': snd.play('bump'); cam.shake = 0.7; pop('ADUH!', 'sm'); navigator.vibrate?.(40); break;
    case 'near': snd.play('near', e.side); if (e.tight) { slow = 0.28; pop(e.kind === 'bike' ? 'FUH!' : 'NYARIS!', 'hot'); navigator.vibrate?.(15); } else pop('CLOSE!', 'sm'); break;
    case 'sniff': snd.play('sniff'); pop('Something smells good…', 'smell'); $('#jar').classList.add('hint'); setTimeout(() => $('#jar').classList.remove('hint'), 1500); break;
    case 'egg': snd.play('egg'); slow = 0.2; f.setRGB(0.5, 0.36, 0.14); jar('#jar', sim.found); stage.cookieBurst(e.egg.kind, sim.x, sim.y + 1.1, -sim.d - 2, sim.spd); pop(COOKIES[e.egg.kind].name, 'sm egg', `${sim.found.length} of ${EGGS} found`); navigator.vibrate?.([12, 30, 12]); break;
    case 'power': snd.play('power'); pop({ teh: 'TEH TARIK', helmet: 'HELMET ON' }[e.kind], 'sm', { teh: 'extra speed', helmet: 'one free crash' }[e.kind]); f.setRGB(0.15, 0.45, 0.4); break;
    case 'rush': snd.play('rush'); snd.rush = true; $('#hud').classList.add('rush'); pop('SUGAR RUSH', 'sm hot', 'Smash everything'); slow = 0.4; f.setRGB(1.6, 1.05, 0.4); break;
    case 'rushEnd': snd.rush = false; $('#hud').classList.remove('rush'); break;
    case 'smash': snd.play('smash', e.ob.lane - sim.lane); cam.shake = 1; hit = 0.045; stage.smash(e.ob, sim.spd, Math.sign(e.ob.lane * LANE - sim.x)); f.setRGB(0.4, 0.24, 0.1); navigator.vibrate?.(30); break;
    case 'shield': pop('HELMET SAVED YOU', 'sm'); break;
    case 'hurt': snd.play('crash'); snd.rush = false; $('#hud').classList.remove('rush'); hurt = 1; cam.shake = 1.5; cam.dip = 2.4; slow = 0.3; hearts(); pop(DIED[e.kind], 'sm', sim.hearts === 1 ? 'last heart' : `${sim.hearts} hearts left`); navigator.vibrate?.([50, 30, 70]); break;
    case 'finish': snd.play('finish'); snd.rush = false; $('#hud').classList.remove('rush'); mode = 'won'; endT = 0; f.setRGB(1.1, 0.85, 0.5); pop(clock(sim.t), 'hot egg', 'PENAMAT!'); navigator.vibrate?.([40, 40, 40, 40, 160]); break;
    case 'crash': snd.play('crash'); snd.playing = snd.rush = false; mode = 'dead'; endT = 0; wantShot = true; cam.shake = 1.6; hearts(); f.setRGB(1.1, 0.35, 0.25); $('#why').textContent = DIED[e.kind]; navigator.vibrate?.([60, 40, 120]); break;
  }
}
const HINTS = touch ? ['SWIPE SIDEWAYS', 'SWIPE UP', 'SWIPE DOWN'] : ['← →', '↑', '↓'], DO = ['to change lane', 'to jump', 'to slide'];

type View = { x: number; y: number; roll: number; pitch: number; yaw: number; fov: number; back: number; rise?: number };
/** A clean frame for the share card, rendered off to the side and never shown on screen. */
function snapshot(d: number, view: View, who: Parameters<Stage['update']>[5]) {
  const el = stage.renderer.domElement, u = stage.fin.uniforms, keep = [u.uFlash.value.clone(), u.uDeath.value, u.uHurt.value, u.uSpeed.value, u.uPage.value] as const;
  stage.cut(); u.uFlash.value.setRGB(0, 0, 0); u.uDeath.value = u.uHurt.value = 0; u.uSpeed.value = 0; u.uPage.value = 0.36; stage.update(0, now, d, sim, { ...view, rise: 0.17 }, who, sim.spd, 1, null); for (let i = 0; i < 8; i++) stage.render(); // a few frames to settle, so the picture is smooth
  shot = document.createElement('canvas'); shot.width = el.width; shot.height = el.height; shot.getContext('2d')!.drawImage(el, 0, 0);
  u.uFlash.value.copy(keep[0]); [, u.uDeath.value, u.uHurt.value, u.uSpeed.value, u.uPage.value] = keep; stage.cut();
}

let last = performance.now();
function frame(ts: number, forced?: number) {
  const real = forced ?? Math.min(0.05, (ts - last) / 1000); if (!forced && (mode === 'run' || mode === 'title')) stage.adapt(ts - last); last = ts;
  stage.step = calm < 1 ? 0 : real; if (mode === 'pause') { stage.render(); return; }
  slow = Math.max(0, slow - real); hit = Math.max(0, hit - real);
  const scale = hit > 0 ? 0.05 : slow > 0 ? 0.36 : mode === 'dead' ? 0.22 : 1, dt = real * scale; now += dt;
  if (mode === 'run' || mode === 'won') { acc += dt; while (acc >= STEP) { acc -= STEP; sim.step(STEP); for (const e of sim.events.splice(0)) on(e); if (sim.dead) acc = 0; } }
  const E = (r: number) => 1 - Math.exp(-r * real);
  const live = mode !== 'title', moving = mode === 'run' || mode === 'won', d = live ? sim.d + (moving ? acc * sim.spd : 0) : titleD, spd = live ? sim.spd : 0;
  const run = mode === 'run', fast = Math.min(1, Math.max(0, (spd - 13) / 20)), lost = sim.dead && live;
  if (mode === 'dead') { endT += real; if (endT > 1.15) finish(); }
  if (mode === 'won') { endT += real; if (endT > 4.4) finish(); }
  if (sim.done && live && (partyT -= real) < 0 && endT < 12) { partyT = 0.3; stage.party(-d); }
  if (mode === 'over' && sim.done) endT += real;

  // the runner's body, and a camera that chases them down the street
  const jog = live ? Math.min(1, spd / 9) : 0, cad = (9.4 + fast * 3.6) * (0.35 + 0.65 * jog), grounded = moving && !sim.air && sim.slide <= 0, p0 = phase; phase += dt * cad;
  if (grounded && jog > 0.3 && Math.floor(p0 / Math.PI) !== Math.floor(phase / Math.PI)) { snd.play('step', Math.floor(phase / Math.PI) % 2 ? 1 : -1, 0.7 + fast * 0.6); stage.puff(sim.x, sim.y + 0.06, -d + 0.15, spd); }
  cam.air += ((live && sim.air ? 1 : 0) - cam.air) * E(16); cam.slide += ((live && sim.slide > 0 ? 1 : 0) - cam.slide) * E(18); cam.dip *= 1 - E(8); cam.shake *= 1 - E(7); cam.rush += ((live && sim.rush > 0 ? 1 : 0) - cam.rush) * E(6); hurt *= 1 - E(1.7);
  const sh = cam.shake * calm, lat = live && !sim.done ? sim.lane * LANE - sim.x : 0, rnd = () => (Math.random() - 0.5) * sh, fall = lost ? 1 - Math.exp(-endT * 5) : 0, won = live && sim.done;
  const ease = (a: number) => { const q = Math.max(0, Math.min(1, a)); return q * q * (3 - 2 * q); }, glory = won ? ease(endT / 2.6) : 0;
  cam.side += (Math.max(-1, Math.min(1, lat / 1.6)) - cam.side) * E(18); cam.go += ((live ? 1 : 0) - cam.go) * (live ? E(3.2) : 1); cam.turn += ((!live || (won && endT > 1.1) ? Math.PI : 0) - cam.turn) * (live ? E(won ? 5 : 9) : 1);
  cam.x += ((live ? sim.x * 0.8 : 0) - cam.x) * E(13); cam.y += ((live ? sim.y * (sim.air ? 0.42 : 0.8) : 0) - cam.y) * E(8); cam.roll += (-lat * 0.018 * calm - cam.roll) * E(9);
  cam.fov += (58 + fast * 9 + cam.rush * 9 - (slow > 0 ? 5 : 0) - cam.fov) * E(slow > 0 ? 14 : 5);
  const corner = (route.heading(d + 30) - route.heading(d + 6)) * 0.85; // look into the bend
  const G = cam.go, mixv = (a: number, b: number, t: number) => a + (b - a) * t, idleX = Math.sin(now * 0.3) * 0.12;
  const rest = mode === 'over' ? Math.min(1, stage.fin.uniforms.uPage.value / Math.max(0.1, pageGoal)) : 0; // results: frame the runner in the strip of painting above the page
  const view: View = { // title: face to face. running: over the shoulder. finish: round to the front, with the city behind
    x: mixv(mixv(0.1 + idleX, cam.x, G), cam.x + 0.35, glory) + rnd() * 0.12, y: mixv(mixv(1.3, 2.62 + cam.y - cam.slide * 0.35 - cam.dip * 0.1, G), 0.62 + rest * 0.5, glory) + rnd() * 0.12,
    back: rest * (won ? 2 : -0.4) + mixv(mixv(5.3, 4.9 + fast * 0.5 + cam.rush * 0.3 - (slow > 0 ? 0.3 : 0), G), 4.3, glory) + fall * 0.4, roll: cam.roll + rnd() * 0.02, pitch: mixv(mixv(-0.075, -0.085, G), 0.27 - rest * 0.23, glory) - (won ? 0 : rest * 0.34), yaw: 0, fov: mixv(mixv(52, cam.fov, G), 66 - rest * 12, glory), rise: mode === 'over' ? stage.fin.uniforms.uPage.value * 0.5 : 0,
  };
  { const a = corner * G * (1 - glory); view.yaw = -a; view.x -= Math.sin(a) * view.back; view.roll -= a * 0.16 * calm; }
  const who = { x: live ? sim.x : 0, y: live ? sim.y : 0, turn: cam.turn, m: { phase, jog, air: won ? 0 : cam.air, vy: sim.vy, slide: cam.slide, side: cam.side, dead: fall, cheer: won ? ease((endT - 0.7) * 2.5) : 0, idle: live ? 0 : 1, t: now, rush: cam.rush } };
  const fu = stage.fin.uniforms; fu.uTime.value = now % 100; fu.uSpeed.value += ((run ? fast : 0) * calm - fu.uSpeed.value) * E(5); fu.uRush.value = cam.rush * (calm < 1 ? 0.4 : 1); fu.uDeath.value += ((lost ? 1 : 0) - fu.uDeath.value) * E(5); fu.uHurt.value = live ? hurt : 0; fu.uSlow.value = slow > 0 ? 1 : 0; fu.uFlash.value.multiplyScalar(1 - E(9));
  const page = mode === 'title' ? titlePage : mode === 'over' ? pageGoal : 0; fu.uPage.value += (page - fu.uPage.value) * E(7); if (fu.uPage.value < 0.004) fu.uPage.value = 0;
  if (wantShot) { wantShot = false; snapshot(d, { ...view, x: sim.x + 1.7, y: 1.35, back: 4.4, yaw: 0.36, roll: -0.05, pitch: -0.02, fov: 58 }, who); }
  if (mode === 'won' && !shot && endT > 2.7) snapshot(d, { ...view, y: 1.15, pitch: 0.1, back: 5.4, fov: 60 }, who);
  const gh = live && rival ? ghostAt(rival.trace, sim.t) : null;
  stage.update(dt, now, d, live ? sim : null, view, who, spd, 1, gh && !gh.over ? gh : null); stage.render();
  snd.heat = Math.min(1, d / 2000); snd.tick({ slow: slow > 0 ? 1 : 0, rain: U.uRain.value, speed: run ? fast : 0 });

  if (run) {
    $('#clock').textContent = clock(sim.t); $('#prog').style.transform = `scaleX(${Math.min(1, sim.d / route.finish)})`; $('#flow').style.transform = `scaleX(${sim.flow})`; if (gh) $('#gdot').style.left = `${Math.min(100, (gh.d / route.finish) * 100)}%`;
    const s = [sim.helmet ? 'Helmet' : '', sim.boost > 0 ? `Teh tarik ${Math.ceil(sim.boost)}` : ''].filter(Boolean).join('   '); if ($('#pw').textContent !== s) $('#pw').textContent = s;
    const pl = route.legAt(sim.d); if (pl !== place) { place = pl; if (sim.d > 60) { pop(route.legs[pl].name, 'place', route.legs[pl].sub); snd.play('district'); } }
    if (runs < 2 && taps < 3) { const st = sim.course.path[taps]; if (taps === 0 ? sim.d > 12 : sim.d > st.d - sim.spd * 1.6) { pop(HINTS[taps], 'sm', DO[taps]); taps++; } }
  }
}

// --- input ---------------------------------------------------------------------------------
const act = { l: () => sim.move(-1), r: () => sim.move(1), u: () => sim.jump(), d: () => sim.duck() };
addEventListener('keydown', (e) => {
  if (e.repeat || e.target instanceof HTMLInputElement) return;
  if (e.code === 'Escape' || e.code === 'KeyP') { pause(mode === 'run'); return; } if (e.code === 'KeyM') { $('#mute').click(); return; }
  if (mode === 'run') { const k = ({ ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', Space: 'u', ArrowDown: 'd', KeyS: 'd' } as Record<string, keyof typeof act>)[e.code]; if (k) { e.preventDefault(); act[k](); } return; }
  if ((e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyR') && !(e.target instanceof HTMLButtonElement && e.code !== 'KeyR')) { if (mode === 'title') $('#run').click(); else if (mode === 'over') $('#again').click(); }
});
let tx = 0, ty = 0, tid = -1, axis = 0; // a swipe fires as soon as it is clear, and one touch can chain several
const canvas = $<HTMLCanvasElement>('#c'), game = $('#game');
canvas.addEventListener('pointerdown', (e) => { tid = e.pointerId; tx = e.clientX; ty = e.clientY; axis = 0; });
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== tid || mode !== 'run') return; const x = e.clientX - tx, y = e.clientY - ty, side = Math.abs(x) > Math.abs(y), dir = side ? Math.sign(x) : Math.sign(y) * 2;
  // carrying on the same way needs a longer drag, so one flick never becomes two moves
  if (Math.max(Math.abs(x), Math.abs(y)) < (dir === axis ? 74 : 22)) return;
  if (side) act[x < 0 ? 'l' : 'r'](); else act[y < 0 ? 'u' : 'd'](); tx = e.clientX; ty = e.clientY; axis = dir;
});
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { tid = -1; });
game.addEventListener('contextmenu', (e) => { if (e.target === canvas) e.preventDefault(); });
game.addEventListener('touchmove', (e) => { if (e.target === canvas) e.preventDefault(); }, { passive: false });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
matchMedia('(orientation: landscape) and (pointer: coarse) and (max-height: 520px)').addEventListener('change', (e) => { if (e.matches) pause(true); });

$('#run').onclick = () => start(friend ? 'friend' : 'daily'); $('#fresh').onclick = () => start('fresh'); $('#again').onclick = () => start(kind, sim.course.seed); $('#resume').onclick = () => pause(false); $('#hold').onclick = () => pause(true); $('#home').onclick = $('#quit').onclick = home;
for (const id of ['3', '5'] as const) $('#r' + id).onclick = () => choose(id);
$('#day').onclick = () => light(true); $('#night').onclick = () => light(false); $('#film').onclick = () => look(false); $('#paint').onclick = () => look(true);
const muteLabel = () => { $('#mute').setAttribute('aria-label', 'Sound');  $('#mute').innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.500v5h3.500l5 4v-13l-5 4z"/><path class="w" d="${snd.muted ? 'm16 9.500 5 5m0-5-5 5' : 'M16 9.200q2.200 2.800 0 5.600M18.600 7q4 5 0 10'}"/></svg>`; $('#mute').setAttribute('aria-pressed', String(!snd.muted)); }; $('#mute').onclick = () => { snd.mute(!snd.muted); store.set('mute', snd.muted ? '1' : '0'); muteLabel(); }; muteLabel();
const nameEl = $<HTMLInputElement>('#name'); nameEl.value = store.get('name') ?? ''; nameEl.oninput = () => store.set('name', nameEl.value.trim());
const result = () => (sim.done ? clock(sim.t) : metres(sim.d));
const card = () => shareCard(shot!, { big: result(), km: route.km, line: $('#why').textContent!, found: sim.found, name: nameEl.value.trim(), cookie: drawCookie });
$('#share').onclick = async () => {
  const url = challengeUrl({ route: route.id, seed: sim.course.seed, name: nameEl.value.trim(), eggs: sim.found.length, trace: sim.trace, time: sim.done ? sim.t : null });
  const text = `${sim.done ? `I ran KL’s ${route.km} km in ${result()}` : `I got ${result()} into KL’s ${route.km} km before I crashed`} and found ${sim.found.length} of the 10 hidden cookies. Race my ghost:`;
  try { const file = shot && new File([await toBlob(card())], 'cookie-run-club.jpg', { type: 'image/jpeg' }); if (navigator.share) { await navigator.share(file && navigator.canShare?.({ files: [file] }) ? { files: [file], text: `${text} ${url}` } : { text, url }); return; } await navigator.clipboard.writeText(`${text} ${url}`); $('#verdict').textContent = 'Link copied. They race your ghost on the exact same route.'; }
  catch (e) { if ((e as Error).name !== 'AbortError') $('#verdict').textContent = 'Could not open sharing. Use Save picture instead.'; }
};
$('#card').onclick = async () => { if (!shot) return; const a = document.createElement('a'), u = URL.createObjectURL(await toBlob(card())); a.href = u; a.download = 'cookie-run-club.jpg'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); };
// a sandboxed preview can't share or download, so it doesn't offer to
if (import.meta.env.VITE_PREVIEW) for (const e of ['#sharing', '.name']) $(e).style.display = 'none';

function intro() {
  const all = bests(), b = all[key(dailySeed())]; $('#pick').hidden = !!friend;
  for (const r of Object.values(ROUTES)) { const e = $('#r' + r.id), m = all[`${r.id}-${dailySeed()}`]; e.setAttribute('aria-pressed', String(r === route)); e.querySelector('small')!.textContent = m ? (m.time !== null ? clock(m.time) : metres(m.d)) : r.id === '3' ? 'round Jalan TAR' : 'out to Bukit Nanas'; }
  $('#sub').textContent = friend ? `${friend.name || 'Someone'} ${friend.time !== null ? `ran KL’s ${route.km} km in ${clock(friend.time)}` : `made it ${metres(friend.trace.length * 50)} into KL’s ${route.km} km`} with ${friend.eggs} of 10 cookies. Race their ghost.`
    : b ? `Your best today: ${b.time !== null ? clock(b.time) : metres(b.d)}, ${b.eggs} of 10 cookies.` : 'KL’s official running routes. Ten cookies are hidden along the way.';
  $('#run').textContent = friend ? 'Take the challenge' : `Run today’s ${route.km} km`; titlePage = paperTo('#sub');
}
async function boot() {
  await Promise.all(['600', '700', '800', 'italic 700', 'italic 800'].map((w) => document.fonts.load(`${w} 40px "Barlow Condensed"`).then(() => {})).concat(['Caveat Brush', 'Patrick Hand'].map((f) => document.fonts.load(`40px "${f}"`).then(() => {})))).catch(() => {}); // system font if the web font is blocked
  try { stage = new Stage(canvas, game); } catch (e) { console.error(e); $('#boot').innerHTML = '<span>This game needs WebGL, and this browser has it switched off.</span>'; return; }
  addEventListener('resize', () => { titlePage = paperTo('#sub'); });
  canvas.addEventListener('webglcontextrestored', () => location.reload()); // phones drop a sleeping page's graphics; everything saved is in the browser already
  stage.setRoute(route); stage.onThunder = () => snd.play('thunder'); const pref = store.get('light'), h = new Date().getHours(); light(pref ? pref === 'day' : h >= 7 && h < 19, true); look(store.get('look') === 'paint');
  await stage.warm((p) => $('#bar').style.setProperty('--v', String(p)));
  intro(); layer('boot', false); only('title');
  if (import.meta.env.DEV) Object.assign(window, { __g: { get sim() { return sim; }, stage, start, frame, cam, light, look, choose, get mode() { return mode; } } });
  if (!(import.meta.env.DEV && location.search.includes('manual'))) stage.renderer.setAnimationLoop((t) => frame(t));
}
void boot();
