import { attributes, type Ratings } from './runners';
import { ROUTES, type RouteId } from './sim/route';
import { HEARTS } from './sim/sim';
import tarMap from './assets/map-3.svg';
import bukitMap from './assets/map-5.svg';
import { EGGS } from './sim/course';

export const routeName = (id: RouteId) => id === '3' ? 'TAR loop' : 'Bukit Nanas';

const paths = {
  next: 'M9 5l7 7-7 7', prev: 'M15 5l-7 7 7 7', down: 'M5 9l7 7 7-7',
  arrow: 'M3 12h18m-7-7 7 7-7 7', check: 'M4 12l5 5L20 6', close: 'M5 5l14 14M5 19 19 5',
  settings: 'M10 2h4l1 3 3 1 2 0 2 4-2 2 2 2-2 4-3-1-2 2-1 3h-4l-1-3-2-2-3 1-2-4 2-2-2-2 2-4h3l2-1z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  route: 'M8 5h10a4 4 0 0 1 0 8H6a3 3 0 0 0 0 6h10M8 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0m14 14a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  users: 'M16 21v-2q0-5-7-5t-7 5v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0m4-4a4 4 0 0 1 0 8m1 4q4 1 4 6',
  book: 'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15',
  club: 'M7 3h10v6a5 5 0 0 1-10 0zM7 5H2q0 7 6 7m9-7h5q0 7-6 7m-4 2v7m-5 0h10',
  home: 'M3 10l9-8 9 8v11h-6v-8H9v8H3z', details: 'M3 6h1m4 0h13M3 12h1m4 0h13M3 18h1m4 0h13',
  share: 'M8 11l8-5M8 13l8 5M8 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0M22 5a3 3 0 1 0-6 0 3 3 0 1 0 6 0m0 14a3 3 0 1 0-6 0 3 3 0 1 0 6 0',
  restart: 'M3 3v6h6M3 9a9 9 0 1 1 1 9', pause: 'M6 4h3v16H6zM15 4h3v16h-3z', play: 'M6 3l14 9-14 9z',
  timer: 'M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0M10 2h4m-2 12 3-4m3-2 2-2',
  bolt: 'M14 2 3 14h8l-1 8 11-12h-8z', heart: 'M12 21 3.5 12.3a5.6 5.6 0 0 1 8-7.8l.5.6.5-.6a5.6 5.6 0 0 1 8 7.8z',
  shield: 'M12 2 3 6q0 12 9 16 9-4 9-16zM8 12l3 3 5-6', drink: 'M3 8h14v7q0 6-7 6t-7-6zM17 9q9 0 2 6h-2M6 2v2m4-2v2m4-2v2',
  magnet: 'M3 3h6v10a3 3 0 1 0 6 0V3h6v10a9 9 0 1 1-18 0zM3 8h6m6 0h6',
  star: 'M12 2l3 6.4 7 1-5 5 1.2 7-6.2-3.3-6.2 3.3L7 14.4l-5-5 7-1z',
  up: 'M12 21V3M4 11l8-8 8 8', download: 'M12 2v13m-6-6 6 6 6-6M3 16v5h18v-5',
  copy: 'M8 8h13v13H8zM3 16V3h13', sound: 'M3 9v6h4l5 4V5L7 9zm13 0q3 3 0 6m3-9q6 6 0 12',
};
const icon = (id: keyof typeof paths) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[id]}"/></svg>`;
const logo = '<h1><span>///</span> Cookie<b>Run Club</b></h1>';
const close = `<button class="circle" data-close aria-label="Close">${icon('close')}</button>`;
const head = (name: string, top: string) => `<header class="between"><div><div class="label gold">${top}</div><h2>${name}</h2></div>${close}</header>`;
const panel = (id: string, name: string, content: string) =>
  `<section class="layer off panel" id="${id}" role="dialog" aria-modal="true" aria-label="${name}"><div class="sheet">${content}</div></section>`;
const credit = '<small class="credit">DBKL Car Free Morning routes · © OpenStreetMap contributors</small>';
const routes = Object.values(ROUTES);
const stars = icon('star').repeat(3);
const levelBar = (id: string) => `<div id="${id}" class="level item"><span></span><i><u></u></i><small></small></div>`;
const stat = (title: string, id: string) => `<div class="between"><span>${title}</span><b id="${id}"></b></div>`;
const routeMaps: Record<RouteId, string> = { '3': tarMap, '5': bukitMap };

const ratingHints = {
  speed: 'Early pace', agility: 'Lane changes', power: 'Jump & drive',
  stamina: 'Late pace', recovery: 'After a hit'
};
export function runnerRatings(ratings:Ratings) {
  return attributes.map(key => {
    const score=ratings[key];
    const segments=Array.from({length:5},(_,i)=>i<score?'<i class="on"></i>':'<i></i>').join('');
    return `<li class="${key}"><strong>${key}</strong><span>${ratingHints[key]}</span>
      <div aria-hidden="true">${segments}</div><b>${score}/5</b></li>`;
  }).join('');
}

const portrait = '<div class="portrait" aria-hidden="true"><div class="hero"></div></div>';
const title = `
<section class="layer off scene" id="title">
  <div class="top between"><span class="pill label"><i class="mark"></i>KL · MY</span>
    <button class="circle" id="settingsBtn" aria-label="Settings">${icon('settings')}</button></div>
  ${logo}<div class="portrait" aria-hidden="true"></div>
  <div class="bottom">
    <button id="runnerBtn" class="pill"><span></span>${icon('down')}</button>
    <p id="sub"></p>
    <button id="routeBtn">${icon('route')}<span></span>${icon('next')}</button>
    <button class="go" id="run"><span></span>${icon('arrow')}</button>
    <nav>
      <button id="runnersBtn">${icon('users')}Runners</button>
      <button id="mbook">${icon('book')}Cookie Book</button>
      <button id="clubBtn">${icon('club')}Club</button>
    </nav>
  </div>
</section>
<section class="layer off scene" id="runners" aria-label="Runners">
  <div class="top between">${close}<strong class="label">Runners</strong><span id="index" class="pill"></span></div>
  <div class="portrait">
    <div class="hero" aria-hidden="true"></div>
    <div class="between arrows">
      <button id="wprev" class="circle" aria-label="Previous runner">${icon('prev')}</button>
      <button id="wnext" class="circle" aria-label="Next runner">${icon('next')}</button>
    </div>
  </div>
  <div class="bottom">
    <div id="wname" aria-live="polite" aria-atomic="true">
      <div class="runner-heading"><h2></h2><p></p></div>
      <ul id="ratings" aria-label="Runner attributes"></ul>
    </div>
    <button class="go" id="selectRunner"><span></span>${icon('check')}</button>
    <div id="runnerHint"></div>
  </div>
</section>`;

const hud = `
<section class="layer off" id="hud">
  <div class="top">
    <div class="between">
      <div id="hearts">${icon('heart').repeat(HEARTS)}</div>
      <div id="distance"><strong></strong> <span></span></div>
      <button id="hold" class="circle" aria-label="Pause">${icon('pause')}</button>
    </div>
    <div class="track"><i id="prog"></i><b id="gdot" hidden></b></div>
    <div class="between support">
      <span id="eggs"><canvas id="jar" width="48" height="48"></canvas><b>0/${EGGS}</b></span>
      <span>${icon('timer')}<b id="clock">0:00</b></span>
    </div>
  </div>
  <div id="pops" aria-live="polite"></div>
  <div class="bottom">
    <div id="tip" class="pill" hidden>${icon('up')}<b></b></div>
    <div id="pw">
      <span id="pmagnet" hidden>${icon('magnet')}Magnet <b></b></span>
      <span id="pteh" hidden>${icon('drink')}Teh tarik <b></b></span>
      <span id="phelmet" hidden>${icon('shield')}Helmet</span>
    </div>
    <div class="flow">
      <div class="label">${icon('bolt')}Sugar Rush <b id="rushTime"></b></div>
      <div class="track"><i id="flow"></i></div>
    </div>
  </div>
  <div id="count"></div>
  <div id="end" hidden><div class="label gold"></div><h2></h2><strong></strong></div>
</section>`;

const results = `
<section class="layer off" id="over">
  <div class="bottom">
    <div class="label gold" id="resultRoute"></div>
    <h2 id="why"></h2><div id="big"></div>
    <div id="stars">${['Finish', 'All hearts', 'Par'].map(t => `<span>${icon('star')}<small>${t}</small></span>`).join('')}</div>
    <p id="advice"></p>
    <div class="rewards"><b id="seggs"></b> cookies <span>·</span><strong class="gold"><b id="schips"></b> chips</strong></div>
    <p id="verdict"></p>
    <button class="go" id="again">Run again ${icon('restart')}</button>
    <nav>
      <button id="home">${icon('home')}Home</button>
      <button id="detailsBtn">${icon('details')}Details</button>
      <button id="shareBtn">${icon('share')}Share</button>
    </nav>
  </div>
</section>`;

const routeLabel = '<span class="routeLabel"></span>';
export const screens = [
  hud, title, results,
  panel('settings', 'Settings', `
    ${head('Settings', 'Game preferences')}
    <div class="label">Visual style</div>
    <div class="seg"><button id="street">Street</button><button id="film">Film</button><button id="paint">Paint</button></div>
    <button class="between item" id="mute">${icon('sound')}Sound <span class="switch"></span></button>
    <button class="go" data-close>Done ${icon('check')}</button>${credit}`),
  panel('routes', 'Route and time', `
    ${head('Choose a route', 'Kuala Lumpur')}
    <div id="pick">${routes.map(r => `
      <button id="r${r.id}" class="item">
        <img class="routeMap" src="${routeMaps[r.id]}" width="160" height="132" alt="" loading="lazy" draggable="false">
        <span><strong>${r.km} km</strong><small></small><span class="st">${stars}</span></span>
        ${icon('check')}
      </button>`).join('')}
    </div>
    <div class="label">Time of day</div>
    <div class="seg"><button id="day">Day</button><button id="night">Night</button></div>
    <button id="fresh" class="between">Shuffle traffic ${icon('restart')}</button>
    <button class="go" id="selectRoute"><span></span>${icon('check')}</button>${credit}`),
  panel('club', 'My club', `
    ${head('My club', 'Cookie Run Club')}
    <div id="mstreak" class="pill"><b></b><small></small></div>
    ${levelBar('mlevel')}<div class="label">Missions</div>
    <ul class="todo" id="todo"></ul><button class="go" data-close>Back to start ${icon('arrow')}</button>`),
  panel('book', 'Cookie Book', `
    ${head('Cookie Book', '<span id="booksub"></span>')}
    ${routes.map(r => `<div class="item"><div class="between">${routeName(r.id)} · ${r.km} km<b class="gold" id="bh${r.id}"></b></div><div class="collection" id="bj${r.id}"></div></div>`).join('')}
    <button class="go" data-close>Back to start ${icon('arrow')}</button>`),
  panel('pause', 'Paused', `
    ${head('Paused', routeLabel)}
    <div class="item between" id="pauseStats">
      <div><div class="label">Distance</div><strong></strong></div>
      <div><div class="label">Time</div><strong></strong></div>
      <div><div class="label">Cookies</div><strong></strong></div>
    </div>
    <button class="go" id="resume">Resume ${icon('play')}</button>
    <div class="between"><button id="pauseMute">${icon('sound')}<span></span></button><button id="quit">${icon('home')}Back to start</button></div>`),
  panel('details', 'Run details', `
    ${head('Run details', routeLabel)}
    <div class="item"><span id="collected"></span><canvas id="ojar" width="1080" height="108" role="img"></canvas></div>
    <div class="item breakdown">
      ${stat('Time', 'timeTaken')}${stat('Near misses', 'snear')}${stat('Choc chips', 'earned')}
      ${stat('Mission bonuses', 'bonus')}${stat('Total chips', 'total')}
    </div>
    ${levelBar('lvl')}<ul class="todo" id="done"></ul>
    <button class="go" data-close>Back to results ${icon('arrow')}</button>`),
  panel('sharing', 'Share your run', `
    ${head('Share your run', routeLabel)}
    <div class="item between"><h2 id="shareScore"></h2><span id="shareCookies"></span></div>
    <label class="label" for="name">Your name · Optional</label>
    <input id="name" maxlength="14" autocomplete="nickname" placeholder="Add a name to the challenge">
    <button class="go" id="share">Challenge a friend ${icon('share')}</button>
    <p id="shareStatus" role="status"></p>
    <div class="between"><button id="card">${icon('download')}Save picture</button><button id="copy">${icon('copy')}Copy link</button></div>`),
  `<section class="layer scene" id="boot">${logo}${portrait}<div class="bottom label"><span id="loadingStep" role="status">Loading street art…</span><div class="track"><i id="bar"></i></div></div></section>`,
].join('');

