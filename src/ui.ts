import { LOOKS, attributes, type Ratings } from './runners';
import { ROUTES, type RouteId } from './sim/route';
import { HEARTS } from './sim/sim';
import {shopfront,shopMap} from './shopArt';
import {SHOPS} from './sim/shop';
import {COOKIES} from './sim/collection';
export const routeName = (id: RouteId) => SHOPS[id].location;

const paths = {
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 5v2',
  next: 'M9 5l7 7-7 7', prev: 'M15 5l-7 7 7 7', down: 'M5 9l7 7 7-7',
  arrow: 'M3 12h18m-7-7 7 7-7 7', check: 'M4 12l5 5L20 6', close: 'M5 5l14 14M5 19 19 5',
  pin: 'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4',
  moon: 'M21 13A9.5 9.5 0 1 1 11 3a8 8 0 0 0 10 10ZM18 2v5m-2.5-2.5h5',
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
const close = `<button class="circle" data-close aria-label="Close">${icon('close')}</button>`;
const head = (name: string, top: string) => `<header class="between"><div><div class="label gold">${top}</div><h2>${name}</h2></div>${close}</header>`;
const panel = (id: string, name: string, content: string) =>
  `<section class="layer off panel" id="${id}" role="dialog" aria-modal="true" aria-label="${name}"><div class="sheet">${content}</div></section>`;
const credit = '<small class="credit">DBKL Car Free Morning routes · © OpenStreetMap contributors</small>';
const routes = Object.values(ROUTES);
const stars = icon('star').repeat(3);
// Keep the seal legible at both the small storefront and full results sizes.
const stamp = (id:string) => `<span class="orderStamp" hidden role="img" aria-label="Last Order gold stamp">
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <defs>
      <linearGradient id="foil${id}" x2=".4" y2="1">
        <stop stop-color="#fffbad"/><stop offset=".22" stop-color="#ffca3b"/><stop offset=".43" stop-color="#fff19b"/>
        <stop offset=".71" stop-color="#f19714"/><stop offset="1" stop-color="#ffdb55"/>
      </linearGradient>
      <path id="rim${id}" d="M14 51a36 36 0 0 1 72 0"/>
    </defs>
    <g fill="url(#foil${id})" stroke="#713007">
      <circle cx="50" cy="50" r="46" stroke-width="4"/>
      <circle cx="50" cy="50" r="45" stroke="url(#foil${id})" stroke-dasharray="1 9.1" stroke-width="8"/>
      <circle cx="50" cy="50" r="42" stroke-width="2"/>
      <circle cx="50" cy="50" r="29" stroke-width="2"/>
    </g>
    <g fill="#702900" stroke="none">
      <text dy="5" font-size="14" letter-spacing="1.2"><textPath href="#rim${id}" startOffset="50%" text-anchor="middle">LAST ORDER</textPath></text>
      <path d="M9 52l3-7 3 7-3 7zm76 0 3-7 3 7-3 7zM50 74l3 6 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z"/>
      <path d="M32 40l12 11 22-23" fill="none" stroke="#883200" stroke-width="9"/>
      <path d="M11 59h78l5 10-5 9H11l-5-9z" stroke="#ffdb57" stroke-width="2"/>
      <text x="51" y="74" fill="#ffe484" font-size="20" text-anchor="middle" letter-spacing="2">GOLD</text>
    </g>
  </svg>
</span>`;
function shopChoice({id,km}: typeof routes[number], i:number) {
  const shop=SHOPS[id];
  return `
    <article id="r${id}" class="shopChoice" role="group" aria-roledescription="slide"
      aria-label="${shop.name}, ${i+1} of ${routes.length}" hidden>
      <div class="shopScene">
        <img class="storefront" src="${shopfront[id]}" width="1216" height="784" alt="" draggable="false">
        <img class="routeMap" src="${shopMap[id]}" width="160" height="132" alt="${routeName(id)} route map" loading="lazy" draggable="false">
        <small class="mapCredit">© OpenStreetMap contributors</small>
      </div>
      <div class="shopDetails">
        <div class="shopInfo">
          <strong class="destination">${shop.name}</strong>
          <span class="shopLocation">${icon('pin')}${routeName(id)} · ${km} km</span>
        </div>
        <div class="shopStrip">
          <canvas width="136" height="136" aria-hidden="true"></canvas>
          <div class="specialty"><small>Signature</small>${COOKIES[shop.signature].name}</div>
          ${stamp(id)}
          <div class="shopRecord"><span class="st" role="img">${stars}</span><small class="shopBest"></small></div>
        </div>
      </div>
    </article>`;
}
const levelBar = (id: string) => `<div id="${id}" class="level item"><span></span><i><u></u></i><small></small></div>`;
const stat = (title: string, id: string) => `<div class="between"><span>${title}</span><b id="${id}"></b></div>`;
const ratingHints = {
  speed: 'Running pace', agility: 'Lane changes', power: 'Jump & drive',
  stamina: 'Sustained pace', recovery: 'Landings & hits'
};
export function runnerRatings(ratings:Ratings) {
  return attributes.map(key => {
    const score=ratings[key];
    const segments=Array.from({length:5},(_,i)=>i<score?'<i class="on"></i>':'<i></i>').join('');
    return `<li class="${key}"><strong>${key}</strong><span>${ratingHints[key]}</span>
      <div aria-hidden="true">${segments}</div><b>${score}/5</b></li>`;
  }).join('');
}

const title = `
<section class="layer off scene" id="title">
  <div class="top between"><button class="scores pill" id="scoresBtn">${icon('club')}Leaderboard</button>
    <button class="scores pill" id="roomBtn">${icon('users')}Race friends</button>
    <button class="circle" id="settingsBtn" aria-label="Settings">${icon('settings')}</button></div>
  <button class="circle" id="titleSound" aria-label="Game sound" aria-pressed="false">${icon('sound')}</button>
  <div class="portrait" aria-hidden="true"></div>
  <div class="bottom">
    <button id="runnerBtn" class="pill"><span></span>${icon('down')}</button>
    <p id="sub"></p>
    <button id="routeBtn" aria-haspopup="dialog" aria-controls="routes">
      <img id="shopThumb" alt="">
      <span><span id="reach">Reach </span><b id="goingTo"></b><span id="closingPrompt"> before it closes!</span></span>
      ${icon('next')}
    </button>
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
    <div id="lineup" role="group" aria-label="Preview a runner">
      ${LOOKS.map((r,i)=>`<button aria-label="${r.name}" aria-pressed="false" style="--jersey:${r.top};--face:${i*20}%"></button>`).join('')}
    </div>
    <div id="wname" aria-live="polite" aria-atomic="true">
      <div class="runner-heading"><h2></h2><p></p></div>
      <ul id="ratings" aria-label="Runner attributes"></ul>
    </div>
    <button class="go" id="selectRunner"><span></span>${icon('check')}</button>
    <div id="runnerHint" class="gold" hidden></div>
  </div>
</section>`;

const hud = `
<section class="layer off" id="hud">
  <div id="chipFlights" aria-hidden="true"></div>
  <div class="top">
    <div class="between">
      <div id="hearts">${icon('heart').repeat(HEARTS)}</div>
      <div id="closing"><small id="clockTitle">Time left</small><b id="clock">0:00</b><i id="addTime" aria-hidden="true"></i></div>
      <button id="hold" class="circle" aria-label="Pause">${icon('pause')}</button>
    </div>
    <div class="track"><i id="prog"></i><b id="gdot" hidden></b></div>
    <div class="between support">
      <div class="banks">
        <span id="chipBank" title="Choc chips this run"><canvas width="72" height="72" aria-hidden="true"></canvas><b>0</b><i id="chipBonus"></i></span>
        <span id="eggs"><canvas id="jar" width="48" height="48"></canvas><b></b></span>
      </div>
      <span id="livePerf" hidden></span>
      <div id="distance"><strong></strong> <span></span></div>
    </div>
  </div>
  <div id="shopMarker" hidden><img alt=""><div><b></b><small></small></div></div>
  <div id="position" hidden></div>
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
  <div id="door" hidden aria-hidden="true"><div><img alt=""><b>Open</b></div></div>
  <div id="end" hidden><img id="parcel" alt="" hidden><div class="label gold"></div><h2></h2><strong></strong></div>
</section>`;

const results = `
<section class="layer off" id="over" aria-label="Run result">
  <div id="resultHero"><canvas id="resultArt" role="img"></canvas></div>
  <div class="bottom">
    <div class="label gold" id="resultRoute"></div>
    <h2 id="why"></h2>
    <div id="finishTime"><span id="measureLabel"></span><div id="big"></div>${stamp('Result')}</div><div id="receipt" hidden></div>
    <div id="stars">${['Finish', 'All hearts', 'Par'].map(t => `<span>${icon('star')}<small>${t}</small></span>`).join('')}</div>
    <p id="advice"></p>
    <div class="rewards"><button id="resultBook" aria-label="Open Cookie Book"><canvas id="resultCookie" width="96" height="96" aria-hidden="true"></canvas><b id="seggs"></b> ${icon('book')}</button> <span>·</span><strong class="gold"><b id="schips"></b> chips</strong></div>
    <p id="runAward" hidden></p>
    <p id="verdict"></p>
    <div class="resultActions">
    <button class="scores pill" id="postBtn" hidden>${icon('club')}<span>Post my time</span></button>
    <button class="go" id="again"><span>Run again</span> ${icon('restart')}</button>
    </div>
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
  panel('board','Leaderboard',`
    ${head('Leaderboard','Worldwide · All time')}
    <div id="tracks" class="seg" role="group" aria-label="Cookie shop">
    ${routes.length>2?`<button id="previousBoard" aria-label="Previous shop">${icon('prev')}</button>`:''}
    ${routes.map(r=>`<button data-map="${r.id}"><img src="${shopfront[r.id]}" alt="">${SHOPS[r.id].name}</button>`).join('')}
    ${routes.length>2?`<button id="nextBoard" aria-label="Next shop">${icon('next')}</button>`:''}</div>
    <div class="between"><p id="boardStatus" role="status"></p><button id="reloadBoard" aria-label="Refresh leaderboard">${icon('restart')}</button></div>
    <div id="standings"></div>
    <p class="fair">Fastest time wins. More cookies break a tie. Match both and the earlier run stays ahead.</p>
    <button class="go" data-close>Back ${icon('arrow')}</button>`),
  panel('entry','Post my time',`
    ${head('Post your time','Race complete')}
    <div class="finishCard"><span class="label routeLabel"></span><strong id="finalTime"></strong><span id="finalCookies"></span></div>
    <form id="postForm">
      <label>Name<input id="scoreName" autocomplete="off" enterkeyhint="done" placeholder="Enter your name" maxlength="14" required></label>
      <p class="fair" id="postInfo">Your name and country will appear on the leaderboard.</p>
      <p class="notice" id="postStatus" role="status"></p>
      <button class="go" id="submitTime">${icon('club')}Join leaderboard</button>
    </form>
    <button class="skip" data-close>Back to results</button>`),
  panel('room','Race friends',`
    ${head('Race friends','Live · 2 to 8 runners')}
    <div id="setup">
      <div id="yourRunner" class="line"></div>
      <label>Name<input id="roomName" placeholder="Enter your name" autocomplete="off" maxlength="14"></label>
      <button id="hostRoom" class="go">Host a race ${icon('arrow')}</button>
      <div class="joinBlock"><label>Have a code?
        <input id="digits" type="text" maxlength="4" inputmode="numeric" autocomplete="off" placeholder="0000"></label>
        <button id="joinRoom" class="pill">Join ${icon('arrow')}</button></div>
      <p class="fair">Choose your runner on the home screen. The host picks the map. Switch lanes to pass a hologram.</p>
    </div>
    <div id="lobby" hidden>
      <div class="roomBanner">
        <div><div class="label">Race code</div><strong id="roomCode"></strong></div>
        <button class="pill" id="copyRoom">${icon('copy')}<span>Copy code</span></button>
      </div>
      <div class="between"><b id="roomMap"></b><span id="roomSize"></span></div>
      <div id="memberList"></div>
      <button class="go" id="launch">Start race ${icon('arrow')}</button>
      <p class="fair" id="roomHint" role="status"></p>
      <button class="skip" data-close>Leave room</button>
    </div>
    <p class="notice" id="roomStatus" role="status"></p>`),
  panel('settings', 'Settings', `
    ${head('Settings', 'Game preferences')}
    <button class="between item" id="mute">${icon('sound')}Sound <span class="switch"></span></button>
    <button class="between item" id="statsBtn" aria-pressed="false">${icon('timer')}Performance stats <span class="switch"></span></button>
    <button class="between item" id="gameAnalytics" aria-pressed="false" aria-describedby="analyticsInfo">${icon('club')}Gameplay analytics <span class="switch"></span></button>
    <p id="analyticsInfo" style="font-size:14px;line-height:1.38;margin:6px 0 12px;color:var(--dim)"></p>
    <a href="/guide/#privacy" target="_blank" rel="noopener noreferrer" style="display:block;color:var(--mint);font-size:15px;line-height:1.4;padding:8px 0;margin:0">Player guide and privacy</a>
    <button class="go" data-close>Done ${icon('check')}</button>${credit}`),
  panel('routes', 'Cookie shop and time of day', `
    <header class="shopHeading">
      <h2><span>Choose your</span> <b>cookie shop</b></h2>
      ${close}
    </header>
    <div id="pick" role="region" aria-roledescription="carousel" aria-label="Cookie shops">
      <div id="shopSlides" aria-live="polite" aria-atomic="true">${routes.map(shopChoice).join('')}</div>
      <div class="shopNav" ${routes.length<2?'hidden':''}>
        <button class="circle" id="shopPrev" aria-label="Previous shop">${icon('prev')}</button>
        <button class="circle" id="shopNext" aria-label="Next shop">${icon('next')}</button>
        <div id="shopPages" aria-hidden="true">${routes.map(()=>'<i></i>').join('')}</div>
      </div>
      <button id="maps" aria-pressed="false" aria-controls="shopSlides">${icon('route')}<span>View map</span></button>
    </div>
    <div id="difficulty" role="group" aria-label="Shop clock">
      <button id="standard" aria-pressed="true">
        <i>${icon('check')}</i><span><b>Standard</b><small>Get your cookie before the timer runs out!</small></span>
        <strong></strong>
      </button>
      <button id="lastOrders" aria-pressed="false" disabled>
        <i>${icon('check')}${icon('lock')}</i><span><b>Last Order</b><em>Finish Standard first</em><small>Get your cookie before the shop closes!</small></span>
        <strong></strong>
      </button>
    </div>
    <div id="routeOptions" class="between">
      <div id="daylight" class="seg" role="group" aria-label="Time of day">
        <button id="day" aria-label="Day" title="Day">${icon('sun')}<span>Day</span></button>
        <button id="night" aria-label="Night" title="Night">${icon('moon')}<span>Night</span></button>
      </div>
      <button id="fresh">Shuffle traffic <span class="switch" aria-hidden="true"></span></button>
    </div>
    <button class="go" id="selectRoute"><span></span>${icon('check')}</button>`),
  panel('club', 'My club', `
    ${head('My club', 'Cookie Run Club')}
    <div id="mstreak" class="pill"><b></b><small></small></div>
    ${levelBar('mlevel')}<div class="label">Missions</div>
    <ul class="todo" id="todo"></ul><button class="go" data-close>Back to start ${icon('arrow')}</button>`),
  '<section class="layer off panel" id="book" role="dialog" aria-modal="true" aria-label="Cookie Book"></section>',
  panel('pause', 'Paused', `
    ${head('Paused', routeLabel)}
    <div class="item between" id="pauseStats">
      <div><div class="label">Distance</div><strong></strong></div>
      <div><div class="label">Time</div><strong></strong></div>
      <div><div class="label">Cookies</div><strong></strong></div>
    </div>
    <div class="item perfReport" hidden></div>
    <div id="pauseClock" class="item" hidden></div>
    <button class="go" id="resume">Resume ${icon('play')}</button>
    <div class="between"><button id="pauseMute">${icon('sound')}<span></span></button><button id="quit">${icon('home')}Back to start</button></div>`),
  panel('details', 'Run details', `
    ${head('Run details', routeLabel)}
    <div class="item"><span id="collected"></span><canvas id="ojar" width="1080" height="108" role="img"></canvas></div>
    <div class="item breakdown">
      ${stat('Running time', 'timeTaken')}<div id="timeBill"></div>${stat('Near misses', 'snear')}${stat('Choc chips', 'earned')}
      ${stat('Duplicate reward','duplicate')}${stat('Missions and streak', 'bonus')}${stat('Total chips', 'total')}
    </div>
    <div class="item perfReport" hidden></div>
    ${levelBar('lvl')}<ul class="todo" id="done"></ul>
    <button class="go" data-close>Back to results ${icon('arrow')}</button>`),
  panel('sharing', 'Share your run', `
    ${head('Share your run', routeLabel)}
    <canvas id="cardPreview" role="img" aria-label="Cookie Run Club picture preview"></canvas>
    <label class="label" for="name">Your name · Optional</label>
    <input id="name" maxlength="14" autocomplete="off" placeholder="Add a name to the challenge">
    <button class="go" id="share">Challenge a friend ${icon('share')}</button>
    <p id="shareStatus" role="status"></p>
    <div class="between"><button id="card">${icon('download')}Save picture</button><button id="copy">${icon('copy')}Copy link</button></div>`),
].join('');

