import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800.css';
import '@fontsource/barlow-condensed/600-italic.css';
import '@fontsource/barlow-condensed/700-italic.css';
import '@fontsource/barlow-condensed/800-italic.css';
import './style.css';
import { Sound } from './audio';
import { DISTRICTS, districtAt } from './gfx/city';
import { Stage, type Marker } from './gfx/stage';
import { U } from './gfx/shade';
import { LANE, type Kind } from './sim/course';
import { dailySeed } from './sim/rng';
import { STEP, Sim, type Ev } from './sim/sim';
import { challengeUrl, readChallenge, shareCard, toBlob } from './share';

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const store = { get: (k: string) => { try { return localStorage.getItem('crc.' + k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem('crc.' + k, v); } catch { /* private mode */ } } };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.25 : 1;
const fmt = (n: number) => Math.floor(n).toLocaleString('en');

$('#ui').innerHTML = `
<div class="layer hud off" id="hud">
  <div class="dist num"><span id="dist">0</span><small>M</small></div>
  <div class="pts num"><span id="score">0</span> pts &nbsp; <b><span id="cook">0</span> cookies</b></div>
  <div class="pw" id="pw"></div><div class="mult num" id="mult"></div><div class="flow"><i id="flow"></i></div><div id="pops" aria-live="polite"></div>
</div>
<div class="layer title off" id="title">
  <h1><span>Cookie</span><span>Run</span><span>Club</span></h1>
  <p class="sub" id="sub"></p>
  <div class="row"><button class="go" id="run">Run</button><button class="alt" id="daily">Today’s route</button></div>
</div>
<div class="layer over off" id="over">
  <p class="why" id="why"></p><div class="big num"><span id="odist"></span><small> M</small></div>
  <div class="stats num"><div><b id="oscore"></b><span>score</span></div><div><b id="ocook"></b><span>cookies</span></div><div><b id="onear"></b><span>close calls</span></div></div>
  <p class="verdict" id="verdict"></p>
  <div class="row"><button class="go" id="again">Run again</button><button class="alt" id="share">Challenge a friend</button><button class="alt" id="card">Save picture</button></div>
  <label class="name">Your name on the challenge <input id="name" maxlength="14" autocomplete="nickname" placeholder="optional"></label>
</div>
<div class="layer pause off" id="pause"><p>Paused</p><button class="go" id="resume">Keep running</button></div>
<div class="corner"><button class="alt" id="mute"></button><button class="alt" id="hold" hidden>Pause</button></div>
<div class="layer boot" id="boot"><span>Waking up the city…</span><i id="bar"></i></div>`;

const DIED: Record<Kind, string> = {
  barrier: 'Tripped on a barrier', trench: 'Fell into the roadworks', beam: 'Head met signboard', car: 'Kissed a hatchback', taxi: 'The teksi won', van: 'Flattened by a parked van',
  bus: 'You are not faster than the bus', stall: 'Took out a hawker stall', lorry: 'Ran into a lorry', bike: 'The abang rider did not brake',
};
type Mode = 'title' | 'run' | 'dead' | 'over' | 'pause';
const snd = new Sound(); snd.muted = store.get('mute') === '1';
let stage: Stage, sim = new Sim(1), mode: Mode = 'title', seed = 1, kind: 'free' | 'daily' | 'friend' = 'free';
let acc = 0, now = 0, slow = 0, hit = 0, deadT = 0, phase = 0, titleD = 60, place = -1, taps = 0;
const cam = { x: 0, y: 1.62, roll: 0, pitch: 0, yaw: 0, fov: 78, dip: 0, air: 0, slide: 0, shake: 0, rush: 0 };
let shot: HTMLCanvasElement | null = null, wantShot = false, markers: (Marker & { hit?: boolean })[] = [];
const friend = readChallenge();
let best = Number(store.get('best')) || 0, runs = Number(store.get('runs')) || 0, startBest = 0;
const show = (id: string, on: boolean) => { $('#' + id).classList.toggle('off', !on); $('#' + id).inert = !on; };

function pop(html: string, cls = '', sub = '') {
  const e = document.createElement('div'); e.className = 'pop ' + cls; e.textContent = html; if (sub) { const s = document.createElement('small'); s.textContent = sub; e.append(s); }
  const box = $('#pops'); if (!cls.includes('place')) box.querySelectorAll('.pop:not(.place)').forEach((x) => x.remove()); box.append(e); e.addEventListener('animationend', () => e.remove());
}
function start(k: typeof kind, s?: number) {
  kind = k; seed = s ?? (k === 'daily' ? dailySeed() : k === 'friend' && friend ? friend.seed : Math.floor(Math.random() * 1e9));
  sim = new Sim(seed); stage.reset(); startBest = best; taps = 0;
  markers = []; if (best > 80) markers.push({ d: best, label: 'Your best', color: '#ffb84d' }); if (friend && k === 'friend') markers.push({ d: friend.d, label: friend.name || 'Your friend', color: '#40e0ff' });
  stage.setMarkers(markers);
  mode = 'run'; acc = slow = hit = deadT = 0; place = -1; shot = null; Object.assign(cam, { x: 0, roll: 0, pitch: 0, yaw: 0, dip: 0, air: 0, slide: 0, shake: 0, rush: 0, fov: 62 });
  for (const id of ['title', 'over', 'pause']) show(id, false); show('hud', true); $('#hold').hidden = false; $('#pops').replaceChildren(); $('#hud').classList.remove('rush');
  snd.start(); snd.playing = true; snd.rush = false; snd.play('district'); stage.fin.uniforms.uFlash.value.setRGB(1.6, 1.1, 0.7); pop('LARI!', 'hot'); (document.activeElement as HTMLElement | null)?.blur();
}
function pause(on: boolean) {
  if (on ? mode !== 'run' : mode !== 'pause') return; mode = on ? 'pause' : 'run'; show('pause', on); $('#hold').hidden = on; snd.suspend(on); if (on) $('#resume').focus();
}
function finish() {
  mode = 'over'; runs++; store.set('runs', String(runs)); const d = sim.d; if (d > best) { best = d; store.set('best', String(Math.floor(d))); }
  $('#odist').textContent = fmt(d); $('#oscore').textContent = fmt(sim.score); $('#ocook').textContent = String(sim.cookies); $('#onear').textContent = String(sim.nears);
  const f = kind === 'friend' && friend, who = f ? friend.name || 'your friend' : '';
  $('#verdict').textContent = f ? (d > friend.d ? `You beat ${who} by ${fmt(d - friend.d + 1)} m. Send it back.` : `${fmt(friend.d - d + 1)} m short of ${who}.`)
    : d > startBest && startBest > 0 ? `New best, by ${fmt(d - startBest + 1)} m.` : startBest > 0 ? `${fmt(startBest - d + 1)} m short of your best.` : kind === 'daily' ? 'Everyone runs this same route today.' : '';
  $('#again').textContent = kind === 'free' ? 'Run again' : 'Run it back'; show('over', true); show('hud', false); $('#again').focus({ preventScroll: true });
}

function on(e: Ev) {
  const f = stage.fin.uniforms.uFlash.value;
  switch (e.t) {
    case 'cookie': snd.play('cookie'); stage.burst(sim.x, sim.y + 1.05, -sim.d - 1.8, 4, 3, sim.spd, 0.022); break;
    case 'jump': snd.play('jump'); break;
    case 'land': snd.play('land'); cam.dip = 1; break;
    case 'slide': snd.play('slide'); break;
    case 'lane': snd.play('lane'); break;
    case 'bump': snd.play('bump'); cam.shake = 0.7; pop('ADUH!', 'sm'); navigator.vibrate?.(40); break;
    case 'near': snd.play('near', e.side); if (e.tight) { slow = 0.3; pop(e.kind === 'bike' ? 'FUH!' : 'NYARIS!', 'hot', `+${150 * sim.mult}`); navigator.vibrate?.(15); } else pop('CLOSE!', 'sm'); break;
    case 'power': snd.play('power'); pop({ magnet: 'COOKIE MAGNET', teh: 'TEH TARIK ×2', helmet: 'HELMET ON' }[e.kind], 'sm'); f.setRGB(0.2, 0.6, 0.5); break;
    case 'rush': snd.play('rush'); snd.rush = true; $('#hud').classList.add('rush'); pop('SUGAR RUSH', 'hot', 'SMASH EVERYTHING'); slow = 0.45; f.setRGB(2.4, 1.6, 0.6); break;
    case 'rushEnd': snd.rush = false; $('#hud').classList.remove('rush'); break;
    case 'smash': snd.play('smash', e.ob.lane - sim.lane); cam.shake = 1; hit = 0.045; stage.smash(e.ob, sim.spd, Math.sign(e.ob.lane * LANE - sim.x)); f.setRGB(0.5, 0.3, 0.12); navigator.vibrate?.(30); break;
    case 'shield': pop('HELMET SAVED YOU', 'sm'); break;
    case 'crash': snd.play('crash'); snd.playing = false; snd.rush = false; mode = 'dead'; deadT = 0; wantShot = true; cam.shake = 1.6; f.setRGB(1.4, 0.5, 0.3); $('#why').textContent = DIED[e.kind]; $('#hold').hidden = true; navigator.vibrate?.([60, 40, 120]); break;
  }
}
const HINTS: [number, number, string, string][] = matchMedia('(pointer: coarse)').matches
  ? [[14, 46, 'SWIPE SIDEWAYS', 'to change lane'], [0, 0, 'SWIPE UP', 'to jump'], [0, 0, 'SWIPE DOWN', 'to slide']] : [[14, 46, '← →', 'to change lane'], [0, 0, '↑', 'to jump'], [0, 0, '↓', 'to slide']];

let last = performance.now();
function frame(ts: number, forced?: number) {
  const real = forced ?? Math.min(0.05, (ts - last) / 1000); if (!forced && mode === 'run') stage.adapt(ts - last); last = ts;
  if (mode === 'pause') return;
  slow = Math.max(0, slow - real); hit = Math.max(0, hit - real);
  const scale = hit > 0 ? 0.05 : slow > 0 ? 0.32 : mode === 'dead' ? 0.22 : 1, dt = real * scale; now += dt;
  if (mode === 'run') {
    acc += dt; while (acc >= STEP && mode === 'run') { acc -= STEP; sim.step(STEP); for (const e of sim.events.splice(0)) on(e); }
  }
  const E = (r: number) => 1 - Math.exp(-r * real);
  const live = mode !== 'title', d = live ? sim.d + (mode === 'run' ? acc * sim.spd : 0) : (titleD += real * 5.5), spd = live ? sim.spd : 5.5;
  const run = mode === 'run', fast = Math.min(1, Math.max(0, (spd - 13) / 22));
  if (mode === 'dead') { deadT += real; if (deadT > 1.15) finish(); }

  // running camera: footfalls, lean, landing dips, and speed you can feel in the lens
  const cad = 9.4 + fast * 3.6, grounded = run && !sim.air && sim.slide <= 0, p0 = phase; phase += dt * cad;
  if (grounded && Math.floor(p0 / Math.PI) !== Math.floor(phase / Math.PI)) snd.play('step', Math.floor(phase / Math.PI) % 2 ? 1 : -1, 0.7 + fast * 0.6);
  cam.air += ((live && sim.air ? 1 : 0) - cam.air) * E(14); cam.slide += ((live && sim.slide > 0 ? 1 : 0) - cam.slide) * E(18); cam.dip *= 1 - E(9); cam.shake *= 1 - E(7); cam.rush += ((live && sim.rush > 0 ? 1 : 0) - cam.rush) * E(6);
  const bob = (live && !run ? 0 : 1) * (1 - cam.air) * (1 - cam.slide) * calm, sh = cam.shake * calm, lat = live ? sim.lane * LANE - sim.x : 0;
  const px = live ? sim.x : Math.sin(now * 0.22) * 0.9, fall = mode === 'dead' || mode === 'over' ? 1 - Math.exp(-deadT * 4.2) : 0;
  cam.x += (px - cam.x) * (live ? E(38) : 1);
  cam.roll += (-lat * 0.075 * calm - cam.roll) * E(16); cam.yaw += (-lat * 0.035 - cam.yaw) * E(14);
  const y = (live ? 1.62 + sim.y : 2.0) - cam.slide * 0.92 + Math.abs(Math.sin(phase)) * 0.075 * bob - cam.dip * 0.17 * calm, rnd = () => (Math.random() - 0.5) * sh;
  const portrait = innerWidth < innerHeight, base = portrait ? 86 : 74;
  cam.fov += (base + fast * 15 + cam.rush * 13 - (slow > 0 ? 9 : 0) - cam.fov) * E(slow > 0 ? 16 : 5);
  const view = {
    x: cam.x + Math.sin(phase) * 0.028 * bob + rnd() * 0.09, y: y * (1 - fall) + 0.55 * fall + rnd() * 0.08,
    roll: cam.roll + Math.sin(phase) * 0.0075 * bob + rnd() * 0.03 + fall * 0.8, pitch: -0.045 - cam.dip * 0.05 * calm + cam.slide * 0.09 + Math.sin(phase * 2) * 0.005 * bob + fall * 0.16 + (live ? 0 : 0.1), yaw: cam.yaw + rnd() * 0.02 + (live ? 0 : Math.sin(now * 0.17) * 0.07), fov: cam.fov,
  };
  const fu = stage.fin.uniforms; fu.uTime.value = now % 100; fu.uSpeed.value += ((run ? fast : 0) * calm - fu.uSpeed.value) * E(5); fu.uRush.value = cam.rush * (calm < 1 ? 0.4 : 1); fu.uDeath.value += ((mode === 'dead' || mode === 'over' ? 1 : 0) - fu.uDeath.value) * E(5); fu.uSlow.value = slow > 0 ? 1 : 0; fu.uRain.value = U.uRain.value * calm; fu.uFlash.value.multiplyScalar(1 - E(9));
  const mps = Math.max(1, spd), pace = 1000 / mps; stage.body.root.visible = live;
  stage.body.update({ phase, air: cam.air, slide: cam.slide, lean: -lat, dead: fall, rush: cam.rush, narrow: portrait ? 0.62 : 1, t: now, km: (d / 1000).toFixed(2), pace: `${Math.floor(pace / 60)}:${String(Math.floor(pace % 60)).padStart(2, '0')}` });
  if (wantShot) { // a clean, stepped-back frame of the crash for the share card; never shown on screen
    wantShot = false; const el = stage.renderer.domElement, keep = fu.uFlash.value.clone(); fu.uFlash.value.setRGB(0, 0, 0); fu.uDeath.value = 0;
    stage.update(0, now, d - 5, sim, { ...view, y: 1.9, roll: 0.16, pitch: -0.02, fov: portrait ? 80 : 72 }, spd, 1); stage.render();
    shot = document.createElement('canvas'); shot.width = el.width; shot.height = el.height; shot.getContext('2d')!.drawImage(el, 0, 0); fu.uFlash.value.copy(keep);
  }
  stage.update(dt, now, d - fall * 2.6, live ? sim : null, view, spd, 1); const bodyOn = live; stage.body.root.scale.setScalar(bodyOn ? 1 : 0); stage.render();
  snd.heat = Math.min(1, d / 2600); snd.tick({ slow: slow > 0 ? 1 : 0, rain: U.uRain.value, speed: run ? fast : 0 });

  if (run) {
    $('#dist').textContent = fmt(sim.d); $('#score').textContent = fmt(sim.score); $('#cook').textContent = String(sim.cookies); $('#mult').textContent = sim.mult > 1 ? `×${sim.mult}` : ''; $('#flow').style.transform = `scaleX(${sim.flow})`;
    const pw: string[] = []; if (sim.helmet) pw.push('Helmet'); if (sim.magnet > 0) pw.push(`Magnet ${Math.ceil(sim.magnet)}`); if (sim.teh > 0) pw.push(`Teh tarik ×2 ${Math.ceil(sim.teh)}`); const s = pw.join('\n'); if ($('#pw').innerText !== s) $('#pw').innerText = s;
    const pl = Math.floor(sim.d / 800); if (pl !== place && sim.d > 2 && now > 0) { const first = place === -1; place = pl; const D = DISTRICTS[districtAt(sim.d)]; if (!first || runs > 1) { pop(D.name, 'place', D.sub); if (!first) snd.play('district'); } }
    for (const m of markers) if (!m.hit && sim.d > m.d) { m.hit = true; snd.play('power'); pop(m.label === 'Your best' ? 'NEW BEST' : `PASSED ${m.label.toUpperCase()}`, 'hot'); }
    if (runs < 2 && taps < 3) { const row = sim.course.path[taps]; const h = HINTS[taps]; if (taps === 0 ? sim.d > h[0] : row && sim.course.path.find((p) => p.act === (taps === 1 ? 'jump' : 'slide') && p.d - sim.d < sim.spd * 1.5 && p.d > sim.d)) { taps++; pop(h[2], 'sm', h[3]); } }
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
let tx = 0, ty = 0, tid = -1; // a swipe fires as soon as it is clear, and one touch can chain several
const canvas = $<HTMLCanvasElement>('#c');
canvas.addEventListener('pointerdown', (e) => { tid = e.pointerId; tx = e.clientX; ty = e.clientY; });
canvas.addEventListener('pointermove', (e) => { if (e.pointerId !== tid || mode !== 'run') return; const x = e.clientX - tx, y = e.clientY - ty; if (Math.max(Math.abs(x), Math.abs(y)) < 26) return; if (Math.abs(x) > Math.abs(y)) act[x < 0 ? 'l' : 'r'](); else act[y < 0 ? 'u' : 'd'](); tx = e.clientX; ty = e.clientY; });
addEventListener('pointerup', () => { tid = -1; }); addEventListener('contextmenu', (e) => { if (e.target === canvas) e.preventDefault(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

$('#run').onclick = () => start(friend ? 'friend' : 'free'); $('#daily').onclick = () => start('daily'); $('#again').onclick = () => start(kind, kind === 'free' ? undefined : seed); $('#resume').onclick = () => pause(false); $('#hold').onclick = () => pause(true);
const muteLabel = () => { $('#mute').textContent = snd.muted ? 'Sound off' : 'Sound on'; $('#mute').setAttribute('aria-pressed', String(snd.muted)); }; $('#mute').onclick = () => { snd.mute(!snd.muted); store.set('mute', snd.muted ? '1' : '0'); muteLabel(); }; muteLabel();
const nameEl = $<HTMLInputElement>('#name'); nameEl.value = store.get('name') ?? ''; nameEl.oninput = () => store.set('name', nameEl.value.trim());
const card = () => shareCard(shot!, { d: sim.d, score: sim.score, cookies: sim.cookies, nears: sim.nears, where: DISTRICTS[districtAt(sim.d)].name, killer: $('#why').textContent!, name: nameEl.value.trim() });
$('#share').onclick = async () => {
  const url = challengeUrl({ seed, d: sim.d, name: nameEl.value.trim() }), text = `I ran ${fmt(sim.d)} m through KL before I crashed. Same street, your turn:`;
  try { const file = shot && new File([await toBlob(card())], 'cookie-run-club.jpg', { type: 'image/jpeg' }); if (navigator.share) { await navigator.share(file && navigator.canShare?.({ files: [file] }) ? { files: [file], text: `${text} ${url}` } : { text, url }); return; } await navigator.clipboard.writeText(`${text} ${url}`); $('#verdict').textContent = 'Link copied. They get the exact same street.'; }
  catch (e) { if ((e as Error).name !== 'AbortError') $('#verdict').textContent = url; }
};
$('#card').onclick = async () => { if (!shot) return; const a = document.createElement('a'), u = URL.createObjectURL(await toBlob(card())); a.href = u; a.download = 'cookie-run-club.jpg'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); };

// a sandboxed preview can't share or download, so it doesn't offer to
if (import.meta.env.VITE_PREVIEW) for (const e of ['#share', '#card', '.name']) $(e).style.display = 'none';

async function boot() {
  await Promise.all(['600', '700', '800', 'italic 700', 'italic 800'].map((w) => document.fonts.load(`${w} 40px "Barlow Condensed"`))).catch(() => {}); // system font if the web font is blocked
  try { stage = new Stage(canvas); } catch (e) { console.error(e); $('#boot').innerHTML = '<span>This game needs WebGL, and this browser has it switched off.</span>'; return; }
  stage.onThunder = () => snd.play('thunder');
  await stage.warm((p) => $('#bar').style.setProperty('--p', String(p)));
  $('#sub').textContent = friend ? `${friend.name || 'Someone'} ran ${fmt(friend.d)} m on this street. Go further.` : best ? `Your best is ${fmt(best)} m. The city is still awake.` : 'It’s 10pm in Kuala Lumpur. The good cookies are across town. Run.';
  show('boot', false); show('title', true);
  if (import.meta.env.DEV) Object.assign(window, { __g: { get sim() { return sim; }, set sim(s: Sim) { sim = s; }, stage, start, frame, cam, get mode() { return mode; } } });
  if (!(import.meta.env.DEV && location.search.includes('manual'))) stage.renderer.setAnimationLoop((t) => frame(t));
}
void boot();
