import { ACCENT } from './district';
import { RECIPES } from '../sim/collection';
import { drawRecipe, drawTreat, type loadArt } from './art';
import * as THREE from 'three';
import { rng, type Rng } from '../sim/rng';

export interface Region { u0: number; v0: number; u1: number; v1: number }
type Ctx = CanvasRenderingContext2D;
type Paint = (a: Ctx, e: Ctx, w: number, h: number, r: Rng) => void;
const SIZE = 4096;
const FONT = '"Barlow Condensed", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", "Noto Sans Tamil", sans-serif';

/** Every texture in the game is painted here at boot: one colour sheet, one light sheet. */
export class Atlas {
  readonly r: Record<string, Region> = {};
  map!: THREE.CanvasTexture; glow!: THREE.CanvasTexture;
  private a: Ctx; private e: Ctx;
  private x = 0; private y = 0; private row = 0; private rand = rng(1957);

  constructor(private scale: number, aniso: number, art: Omit<Awaited<ReturnType<typeof loadArt>>, 'shops'>) {
    const mk = () => {
      const c = document.createElement('canvas'); c.width = c.height = SIZE * scale;
      const g = c.getContext('2d')!; g.scale(scale, scale); return g;
    };
    this.a = mk(); this.e = mk();
    this.e.fillStyle = '#000'; this.e.fillRect(0, 0, SIZE, SIZE);
    this.a.fillStyle = '#888'; this.a.fillRect(0, 0, SIZE, SIZE);
    this.paint(art);
    const tex = (g: Ctx) => {
      const t = new THREE.CanvasTexture(g.canvas);
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t;
    };
    this.map = tex(this.a); this.glow = tex(this.e);
  }

  // Keep the original twenty UV slots even if the book holds hundreds of
  // flavours. Repaint only the unused slots needed for the upcoming race.
  readonly tray=RECIPES.map((_,i)=>i);
  private shelf= {x:0,y:0};
  fillTray(ids:readonly number[]) {
    const changed:number[]=[];
    for(const id of ids){
      if(this.tray.includes(id)) continue;
      const slot=this.tray.findIndex(old=>!ids.includes(old));
      if(slot<0)throw Error('Too many cookies in one race');
      const x=this.shelf.x+slot*172, y=this.shelf.y;
      this.a.clearRect(x,y,172,172);
      drawRecipe(this.a,id,x+86,y+86,162);
      this.tray[slot]=id;
      changed.push(slot);
    }
    if(changed.length)this.map.needsUpdate=true;
    return changed;
  }

  private cell(name: string, w: number, h: number, f: Paint) {
    if (this.x + w > SIZE) { this.x = 0; this.y += this.row; this.row = 0; }
    const { a, e, x, y } = this;
    if (y + h > SIZE) throw new Error(`atlas full at ${name}`);
    for (const c of [a, e]) { c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip(); c.textAlign = 'center'; c.textBaseline = 'middle'; }
    f(a, e, w, h, this.rand);
    a.restore(); e.restore();
    const i = 2.5 / Math.min(1, this.scale * 1.5);
    this.r[name] = { u0: (x + i) / SIZE, u1: (x + w - i) / SIZE, v0: 1 - (y + h - i) / SIZE, v1: 1 - (y + i) / SIZE };
    this.x += w; this.row = Math.max(this.row, h);
  }

  private paint(art: Omit<Awaited<ReturnType<typeof loadArt>>, 'shops'>) {
    const grime = (a: Ctx, w: number, h: number, r: Rng, k = 1) => {
      for (let i = 0; i < 26 * k; i++) {
        const x = r() * w, l = h * (0.2 + r() * 0.7), g = a.createLinearGradient(0, 0, 0, l);
        g.addColorStop(0, `rgba(30,24,20,${0.05 + r() * 0.16})`); g.addColorStop(1, 'rgba(30,24,20,0)');
        a.fillStyle = g; a.fillRect(x, 0, 2 + r() * 12, l);
      }
      for (let i = 0; i < 260 * k; i++) { a.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.06})`; a.fillRect(r() * w, r() * h, 1 + r() * 5, 1 + r() * 4); }
    };
    const text = (c: Ctx, s: string, x: number, y: number, size: number, max: number, col: string, w = 800, it = '') => {
      c.font = `${it} ${w} ${size}px ${FONT}`; c.fillStyle = col; c.fillText(s, x, y, max);
    };
    const WARM = ['#ffca7a', '#ffb45c', '#ffe0a8', '#ffd08c'], COOL = ['#cfe6ff', '#e6f2ff', '#b7d8ff'];
    const any = <T,>(r: Rng, a: readonly T[]) => a[Math.floor(r() * a.length)];

    this.cell('blank', 32, 32, (a) => { a.fillStyle = '#fff'; a.fillRect(0, 0, 32, 32); });
    this.cell('plaster', 224, 256, (a, _e, w, h, r) => { a.fillStyle = '#eee'; a.fillRect(0, 0, w, h); grime(a, w, h, r, 1.3); });
    this.cell('tiles', 256, 256, (a, _e, w, h, r) => {
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        const l = 105 + r() * 40; a.fillStyle = `rgb(${l + 14},${l},${l - 8})`; a.fillRect(x * 32, y * 32, 31, 31);
      }
      grime(a, w, h, r);
    });
    this.cell('stripes', 256, 128, (a, e, w, h) => {
      for (const [c, A, B] of [[a, '#f6f4ee', '#e0301e'], [e, '#3a3836', '#4a0f08']] as const) {
        c.fillStyle = A; c.fillRect(0, 0, w, h); c.fillStyle = B;
        for (let i = -2; i < 6; i++) { c.beginPath(); c.moveTo(i * 64, h); c.lineTo(i * 64 + 32, h); c.lineTo(i * 64 + 96, 0); c.lineTo(i * 64 + 64, 0); c.fill(); }
      }
    });
    // Match the swipe direction in silhouette, even without colour.
    for (const up of [true,false]) this.cell(up ? 'jump' : 'beam', 512, 192, (a,e,w,h) => {
      for (const c of [a,e]) {
        const base = up ? '#f94222' : '#087bad';
        c.fillStyle = '#101936'; c.fillRect(0,0,w,h);
        c.fillStyle = base; c.fillRect(8,8,w-16,h-16);
        c.fillStyle = '#fff6cd';
        for (let x=0;x<128;x+=64) for (const offset of [0,350]) {
          c.beginPath(); c.moveTo(12+offset+x,156); c.lineTo(44+offset+x,156);
          c.lineTo(86+offset+x,28); c.lineTo(54+offset+x,28); c.fill();
        }
        c.fillStyle = '#111d39'; c.fillRect(159,8,194,h-16);
        c.lineWidth=26; c.strokeStyle=up?'#ffcd31':'#6affed';
        for(const y of [42,108]) {
          c.beginPath(); c.moveTo(194,up ? y+42 : y); c.lineTo(256,up ? y : y+42);
          c.lineTo(318,up ? y+42 : y); c.stroke();
        }
        c.fillStyle='#fff8'; c.fillRect(10,8,w-20,7);
        c.fillStyle='#040f2a88'; c.fillRect(8,h-26,w-16,17);
      }
    });
    this.cell('awas', 128, 128, (a, e, w) => {
      for (const c of [a, e]) { c.fillStyle = c === a ? '#ff8a14' : '#a84a00'; c.fillRect(0, 0, w, w); text(c, 'AWAS', w / 2, w / 2, 58, 112, c === a ? '#111' : '#000'); }
    });

    // --- shophouses -----------------------------------------------------------------
    for (let i = 0; i < 6; i++) this.cell(`shop${i}`, 512, 288, (a, e, w, h, r) => {
      if (i % 2 === 0) { art.shop(a,5,w,h); return; }
      a.fillStyle = '#f1eee6'; a.fillRect(0, 0, w, h); grime(a, w, h, r, 0.7);
      a.fillStyle = '#fff'; a.fillRect(0, 0, w, 14); a.fillStyle = 'rgba(0,0,0,.25)'; a.fillRect(0, 14, w, 6);
      for (const x of [0, w - 26]) { a.fillStyle = '#fff'; a.fillRect(x, 0, 26, h); a.fillStyle = 'rgba(0,0,0,.18)'; a.fillRect(x + 22, 0, 4, h); }
      const sh = any(r, ['#2d6b5c', '#39506e', '#7a3b2a', '#4d6b3a', '#35424a']);
      for (let k = 0; k < 3; k++) {
        const x = 52 + k * 145, ww = 118, y0 = 56, lit = r() < 0.5, c = any(r, WARM);
        const arch = (g: Ctx, pad: number) => { g.beginPath(); g.moveTo(x - pad, h - 26 + pad); g.lineTo(x - pad, y0 + 40); g.ellipse(x + ww / 2, y0 + 40, ww / 2 + pad, 40 + pad, 0, Math.PI, 0); g.lineTo(x + ww + pad, h - 26 + pad); g.closePath(); };
        a.fillStyle = '#fff'; arch(a, 9); a.fill(); a.fillStyle = 'rgba(0,0,0,.35)'; arch(a, 2); a.fill();
        a.fillStyle = lit ? '#8a6236' : '#1b2026'; arch(a, 0); a.fill();
        if (lit) {
          e.fillStyle = c; e.globalAlpha = 0.5 + r() * 0.4; arch(e, 0); e.fill();
          e.globalAlpha = 1; e.fillStyle = 'rgba(0,0,0,.45)'; e.fillRect(x, y0 + 40, ww, 5); e.fillRect(x + ww / 2 - 3, y0, 6, h);
          if (r() < 0.6) { e.fillStyle = 'rgba(60,20,0,.7)'; e.fillRect(x + r() * 60, y0 + 90, 26, 130); }
        }
        // louvred shutters, some ajar
        for (const s of [0, 1]) {
          const open = r() < 0.55 ? 0.36 : 0.92, sw = (ww / 2) * open, sx = s ? x + ww - sw : x;
          a.fillStyle = sh; a.fillRect(sx, y0 + 46, sw, h - 26 - y0 - 46);
          e.fillStyle = '#000'; e.fillRect(sx, y0 + 46, sw, h - 26 - y0 - 46);
          a.fillStyle = 'rgba(0,0,0,.35)'; for (let y = y0 + 52; y < h - 30; y += 9) a.fillRect(sx + 3, y, sw - 6, 4);
        }
        a.fillStyle = '#fff'; a.fillRect(x - 12, h - 26, ww + 24, 10);
      }
    });
    // Shop lighting follows the painted windows. Dark trim stays dark at night.
    const storefront = (name: string, i: number) => this.cell(name, 512, 288, (a,e,w,h) => {
      art.shop(a,i,w,h);
      e.globalAlpha = .78;
      art.shop(e,i,w,h);
    });
    [0,1,2,3,4,1,0,3].forEach((k,i) => storefront('front'+i,k));
    [4,2,1,3].forEach((k,i) => storefront('mall'+i,k));

    const SIGNS: [string, string, string, string?][] = [
      ['KOPITIAM', '#c81e1e', '#fff', '茶室'], ['NASI LEMAK', '#0f7a3d', '#ffe14d'], ['MAMAK 24 JAM', '#f5b301', '#b3131b'],
      ['ROTI CANAI', '#10307a', '#fff'], ['DURIAN', '#1d6b2b', '#ffe14d', '榴莲'], ['TEH TARIK', '#e85d04', '#fff', 'தே தாரே'],
      ['KEDAI RUNCIT', '#fff', '#c81e1e'], ['TUKARAN WANG', '#f7d400', '#0a3d91', '找换店'], ['KLINIK 24 JAM', '#fff', '#0a8f4f'],
      ['SATAY', '#7a1408', '#ffd97a'], ['KEDAI JAM', '#101010', '#e9c46a', '钟表'], ['CENDOL', '#00857a', '#fff'],
      ['CHAR KUEY TEOW', '#b3131b', '#ffe9b0', '炒粿条'], ['KEDAI EMAS', '#5c0a14', '#ffd34d', '金'], ['BOOKSTORE & CAFE', '#22333b', '#eae0d5'],
      ['DOBI', '#1187c9', '#fff'],
      ['TEKSTIL', '#0f5c8a', '#fff'], ['KAIN & SONGKET', '#7a1f4a', '#ffd97a'], ['TUDUNG', '#e06a9a', '#fff'], ['BAJU KURUNG', '#2a7a5a', '#fff3c8'], ['LANGSIR', '#f0e6d0', '#7a3a1a'], ['SAREE HOUSE', '#c8401a', '#ffe9a8', 'சேலை'],
    ];
    SIGNS.forEach(([s, bg, fg, sub], i) => this.cell(`sign${i}`, 512, 96, (a, e, w, h) => {
      for (const c of [a, e]) {
        c.globalAlpha = c === e ? 0.62 : 1; c.fillStyle = bg; c.fillRect(0, 0, w, h); c.globalAlpha = 1;
        c.strokeStyle = fg; c.lineWidth = 4; c.globalAlpha = 0.7; c.strokeRect(6, 6, w - 12, h - 12); c.globalAlpha = 1;
        if (sub) { text(c, s, w * 0.4, h / 2 + 4, 74, w * 0.68, fg); text(c, sub, w * 0.85, h / 2 + 2, 58, w * 0.24, fg, 700); }
        else text(c, s, w / 2, h / 2 + 4, 78, w * 0.9, fg);
      }
    }));
    const VERT: [string, string, string][] = [
      ['HOTEL', '#12061c', '#ff2e88'], ['KARAOKE', '#0b0b2a', '#40e0ff'], ['BAR', '#1a0505', '#ff6a3d'], ['REFLEXOLOGY', '#04150f', '#4dffa6'],
      ['KOPI', '#1a0f05', '#ffc14d'], ['酒店', '#1a0408', '#ff4d5e'], ['MASSAGE', '#0d0720', '#c77dff'], ['24 JAM', '#041018', '#ffe14d'],
    ];
    VERT.forEach(([s, bg, fg], i) => this.cell(`vert${i}`, 128, 512, (a, e, w, h) => {
      a.fillStyle = e.fillStyle = bg; a.fillRect(0, 0, w, h); e.fillRect(0, 0, w, h);
      const L = [...s], st = (h - 40) / L.length;
      for (const c of [a, e]) {
        c.shadowColor = fg; c.shadowBlur = 18 * this.scale; c.strokeStyle = fg; c.lineWidth = 6; c.strokeRect(10, 10, w - 20, h - 20);
        L.forEach((ch, k) => text(c, ch, w / 2, 20 + st * (k + 0.52), Math.min(104, st * 1.08), 88, fg)); c.shadowBlur = 0;
      }
    }));

    const BOARDS: [string, string, string, string, string][] = [
      ['LARI', 'SEBELUM KEDAI TUTUP', '#ff2e63', '#ffb000', '#fff'],
      ['10PM', 'COOKIE RUN CLUB', '#1b1036', '#6a2cff', '#ffd166'],
      ['PANAS', 'FRESH EVERY NIGHT', '#ff7b00', '#ffd000', '#3a1200'],
      ['KL', 'NEVER SLEEPS', '#00c2d1', '#0a2a8a', '#fff'],
      ['WARM', 'CHEWY. LATE.', '#6b2d0f', '#d98a3d', '#fff3d6'],
      ['GO!', 'JANGAN BERHENTI', '#0cce6b', '#003b46', '#eaff5e'],
    ];
    BOARDS.forEach(([s, t, c0, c1, fg], i) => this.cell(`board${i}`, 512, 384, (a, e, w, h, r) => {
      for (const c of [a, e]) {
        const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, c0); g.addColorStop(1, c1); c.fillStyle = g; c.fillRect(0, 0, w, h);
        if (i === 1 || i === 2 || i === 4) { // a cookie, obviously
          const x = w * 0.76, y = h * 0.42, R = 110;
          c.fillStyle = '#c98a45'; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill();
          c.fillStyle = '#e0a860'; c.beginPath(); c.arc(x - 10, y - 12, R * 0.84, 0, 7); c.fill();
          const q = rng(i); c.fillStyle = '#3b1c0c';
          for (let k = 0; k < 13; k++) { const A = q() * 7, D = Math.sqrt(q()) * R * 0.78; c.beginPath(); c.ellipse(x + Math.cos(A) * D, y + Math.sin(A) * D, 15, 11, A, 0, 7); c.fill(); }
          text(c, s, w * 0.31, h * 0.42, 190, w * 0.52, fg, 900, 'italic');
        } else text(c, s, w / 2, h * 0.42, 270, w * 0.92, fg, 900, 'italic');
        text(c, t, w / 2, h * 0.84, 58, w * 0.9, fg, 700);
      }
      e.fillStyle = 'rgba(0,0,0,.28)'; for (let y = 0; y < h; y += 4) e.fillRect(0, y, w, 1.5); void r;
    }));

    // --- towers -----------------------------------------------------------------------
    for (let i = 0; i < 4; i++) this.cell(`glass${i}`, 256, 256, (a, e, w, h, r) => {
      const [sky, base, frame] = [
        ['#97cbdf','#3e6387','#213952'], ['#75c8c5','#285168','#162e44'],
        ['#f1c295','#716781','#372f4b'], ['#91a6d9','#364875','#1e2c51'],
      ][i];
      const glass = a.createLinearGradient(0,0,45,h);
      glass.addColorStop(0,sky); glass.addColorStop(.62,base); glass.addColorStop(1,sky);
      a.fillStyle = glass; a.fillRect(0,0,w,h);
      // Broad reflected streaks stay legible when entire floors are only a pixel tall.
      a.save(); a.transform(1,0,-.48,1,0,0);
      a.fillStyle = '#f5fbff40'; a.fillRect(155,0,60,h); a.fillRect(226,0,12,h); a.restore();
      const cols = [5,8,4,6][i], cw = w/cols;
      for (let y=0;y<h;y+=64) {
        const busy = r() < [.25,.45,.7,.38][i];
        for (let x=0;x<cols;x++) {
          const left = x*cw;
          a.fillStyle = r() < .4 ? '#142e563c' : '#d8eeff10';
          a.fillRect(left,y,cw,64);
          a.fillStyle = frame; a.fillRect(left,y,3,64);
          a.fillStyle = '#d3f5ff8c'; a.fillRect(left+3,y,2,64);
          if (r() < (busy ? .8 : .12)) {
            e.fillStyle = i===2 ? any(r,WARM) : any(r,[...COOL,...WARM]);
            e.globalAlpha = .25+r()*.6; e.fillRect(left+4,y+10,cw-6,45);
            e.globalAlpha = 1; e.fillStyle = '#0006'; e.fillRect(left+4,y+39,cw-6,16);
          }
        }
        a.fillStyle = frame; a.fillRect(0,y,w,i===2?14:8);
        a.fillStyle = '#e7faffae'; a.fillRect(0,y,w,3);
      }
    });
    for (let i = 0; i < 3; i++) this.cell(`condo${i}`, 256, 256, (a, e, w, h, r) => {
      a.fillStyle = '#b8b4ac'; a.fillRect(0, 0, w, h); grime(a, w, h, r, 0.8);
      for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
        const X = x * 128 + 12, Y = y * 128 + 14; a.fillStyle = '#20262c'; a.fillRect(X, Y, 104, 78);
        if (r() < 0.52) { e.fillStyle = any(r, WARM); e.globalAlpha = 0.4 + r() * 0.5; e.fillRect(X, Y, 104, 78); e.globalAlpha = 1; e.fillStyle = 'rgba(30,10,0,.6)'; e.fillRect(X + 50, Y, 5, 78); if (r() < 0.5) e.fillRect(X, Y, 30, 78); }
        a.fillStyle = '#d8d4cc'; a.fillRect(X - 6, Y + 78, 116, 26); a.fillStyle = 'rgba(0,0,0,.35)'; for (let k = 0; k < 13; k++) a.fillRect(X + k * 9, Y + 82, 3, 18);
        if (r() < 0.5) { a.fillStyle = '#eee'; a.fillRect(X + 70, Y + 60, 26, 18); }
      }
    });

    this.cell('flag', 256, 128, (a, e, w, h) => { // Jalur Gemilang
      for (const c of [a, e]) {
        c.globalAlpha = c === e ? 0.35 : 1;
        for (let i = 0; i < 14; i++) { c.fillStyle = i % 2 ? '#fff' : '#cc0001'; c.fillRect(0, (i * h) / 14, w, h / 14 + 0.5); }
        c.fillStyle = '#010066'; c.fillRect(0, 0, w / 2, (h * 8) / 14); c.fillStyle = '#fc0';
        c.beginPath(); c.arc(50, 37, 24, 0, 7); c.fill(); c.fillStyle = '#010066'; c.beginPath(); c.arc(57, 37, 21, 0, 7); c.fill();
        c.fillStyle = '#fc0'; c.beginPath(); for (let i = 0; i < 28; i++) { const R = i % 2 ? 9 : 18, A = (i / 28) * Math.PI * 2; c.lineTo(80 + Math.cos(A) * R, 37 + Math.sin(A) * R); } c.fill(); c.globalAlpha = 1;
      }
    });

    // --- vehicles --------------------------------------------------------------------------
    this.cell('busside', 1024, 224, (a, e, w, h, r) => {
      a.fillStyle = '#f2f2f0'; a.fillRect(0, 0, w, h); a.fillStyle = '#d81f2a'; a.fillRect(0, h * 0.66, w, h * 0.16); a.fillStyle = '#1c3f94'; a.fillRect(0, h * 0.82, w, h * 0.18);
      for (let i = 0; i < 8; i++) {
        const x = 20 + i * 124; a.fillStyle = '#28323c'; a.fillRect(x, 26, 112, 98); e.fillStyle = '#e8f2ff'; e.globalAlpha = 0.75; e.fillRect(x, 26, 112, 98); e.globalAlpha = 1;
        if (r() < 0.8) { e.fillStyle = a.fillStyle = '#0c1016'; for (const k of [a, e]) { k.beginPath(); k.arc(x + 34 + r() * 40, 78, 16, 0, 7); k.fill(); k.fillRect(x + 22, 92, 62, 34); } }
      }
    });
    this.cell('busback', 224, 256, (a, e, w, h) => {
      a.fillStyle = '#f2f2f0'; a.fillRect(0, 0, w, h); a.fillStyle = '#d81f2a'; a.fillRect(0, h * 0.66, w, h * 0.12); a.fillStyle = '#1c3f94'; a.fillRect(0, h * 0.78, w, h);
      a.fillStyle = '#1a222a'; a.fillRect(20, 58, w - 40, 84); e.fillStyle = '#c8dcf0'; e.globalAlpha = 0.4; e.fillRect(20, 58, w - 40, 84); e.globalAlpha = 1;
      for (const c of [a, e]) { c.fillStyle = '#000'; c.fillRect(20, 14, w - 40, 38); text(c, 'CHOW KIT', w / 2, 34, 32, w - 50, '#ffa01e'); c.fillStyle = '#ff2010'; c.fillRect(10, 176, 24, 44); c.fillRect(w - 34, 176, 24, 44); }
    });
    this.cell('lorry', 512, 128, (a, _e, w, h, r) => {
      a.fillStyle = '#17756b'; a.fillRect(0, 0, w, h); for (let i = 0; i < 6; i++) { a.fillStyle = '#0d4a44'; a.fillRect(i * 88, 0, 7, h); a.strokeStyle = '#ffce3a'; a.lineWidth = 5; a.strokeRect(i * 88 + 18, 20, 58, h - 40); }
      text(a, 'HATI-HATI', w / 2, h / 2, 60, 250, '#fff'); grime(a, w, h, r);
    });
    this.cell('ramp', 256, 256, (a, e, w, h, r) => {
      a.fillStyle = '#243357'; a.fillRect(0, 0, w, h); for (let i = 0; i < 400; i++) { a.fillStyle = 'rgba(255,255,255,.12)'; a.fillRect(r() * w, r() * h, 9, 3); }
      for (const c of [a, e]) { c.strokeStyle = '#ffcf1a'; c.lineWidth = 26; for (const y of [70, 150, 230]) { c.beginPath(); c.moveTo(50, y); c.lineTo(w / 2, y - 48); c.lineTo(w - 50, y); c.stroke(); } }
    });
    this.cell('plate', 128, 32, (a, e, w, h) => { a.fillStyle = '#111'; a.fillRect(0, 0, w, h); text(a, 'WKL 2210', w / 2, h / 2 + 1, 28, 116, '#fff'); text(e, 'WKL 2210', w / 2, h / 2 + 1, 28, 116, '#777'); });
    // --- the real route: street signs, and the names on the buildings ---------------------------
    const STREETS: Record<keyof typeof ACCENT, [string, string]> = { rl: ['JALAN RAJA LAUT', '50350'], si: ['JALAN SULTAN ISMAIL', '50250'], tu: ['JLN TUANKU ABDUL RAHMAN', '50100'], tr: ['JLN TUANKU ABDUL RAHMAN', '50100'], dw: ['JALAN DANG WANGI', '50100'], am: ['JALAN AMPANG', '50450'], fin: ['DATARAN DBKL', 'PENAMAT ↑'] };
    for (const [id, [n, p]] of Object.entries(STREETS)) this.cell(`st_${id}`, 1024, 160, (a, e, w, h) => {
      const color = ACCENT[id as keyof typeof ACCENT];
      for (const c of [a,e]) {
        c.globalAlpha = c===e ? .58 : 1;
        c.fillStyle = '#102449'; c.fillRect(0,0,w,h);
        c.fillStyle = '#1a3963'; c.fillRect(0,0,w,h*.47);
        c.fillStyle = color; c.fillRect(0,h-10,w,10);
        c.save(); c.transform(1,0,-.25,1,0,0);
        for(let j=0;j<3;j++) c.fillRect(48+24*j,31,15,92);
        c.fillRect(861,0,220,h);
        c.restore();
        text(c,n,459,79,105,680,'#fff9ed',800,'italic');
        text(c,p,927,80,63,158,'#102449',800);
      }
    });
    type Label = [string, string, string, string];
    const BLADES: Label[] = [
      ['munshi','JLN MUNSHI ABDULLAH','#184784','#fff'],
      ['ampang','JALAN AMPANG','#184784','#fff'],
      ['raja','JLN RAJA ABDULLAH','#184784','#fff'],
      ['sultan','JLN SULTAN ISMAIL','#184784','#fff'],
      ['nanas','BUKIT NANAS','#116453','#fff'],
      ['tar','JALAN TAR','#184784','#fff'],
      ['bandaraya', 'LRT BANDARAYA', '#cc213d', '#ffffff'],
      ['tunperak', 'JALAN TUN PERAK', '#184784', '#ffffff'],
      ['dangwangi', 'JALAN DANG WANGI', '#184784', '#ffffff'],
      ['melayu', 'JALAN MELAYU', '#184784', '#ffffff'],
      ['bunus', 'JALAN BUNUS 6', '#184784', '#ffffff'],
      ['merpati', 'JALAN MERPATI', '#184784', '#ffffff'],
      ['esfahan', 'JALAN ESFAHAN', '#184784', '#ffffff'],
    ];
    const NAMES: Label[] = [
      ['dbkl', 'MENARA DBKL', '#f4ecd8', '#1d3f8a'], ['sogo', 'SOGO', '#fff6e4', '#d4202c'], ['pertama', 'PERTAMA COMPLEX', '#3a3c42', '#ff4a3a'], ['school', 'SEKOLAH', '#1f6a4a', '#fff'], ['liberty', 'MENARA LIBERTY', '#f0eee8', '#1c3a78'], ['perdana', 'MENARA TH PERDANA', '#4a3830', '#ffe0b0'],
      ['maju', 'MAJU JUNCTION', '#1c2c5a', '#ffd23a'], ['odeon', 'ODEON', '#8a1f1a', '#ffe9b8'], ['campbell', 'CAMPBELL COMPLEX', '#f0ece6', '#b0202c'], ['police', 'POLIS', '#14348a', '#fff'], ['wisma', 'WISMA DANG WANGI', '#fff2c8', '#6a3a10'], ['lrt', 'LRT DANG WANGI', '#d4203c', '#fff'],
      ['sheraton', 'SHERATON IMPERIAL', '#2a2420', '#ffd9a0'], ['quill', 'QUILL CITY MALL', '#f4f4f8', '#7a2a8a'], ['station', 'MEDAN TUANKU', '#1f7a60', '#fff'], ['coliseum', 'COLISEUM', '#5c0a14', '#ffd97a'], ['masjid', 'MASJID INDIA', '#1f7a4a', '#fff3c8'], ['plaza', 'DATARAN DBKL', '#1d3f8a', '#fff'],
    ];
    // Two road signs fit in the space of one old sign. Keep the mobile
    // atlas and every facade texture at their existing resolution.
    const label=(a:Ctx,e:Ctx,w:number,h:number,entry:Label,top=0)=>{
      const [,name,bg,fg]=entry;
      for(const c of [a,e]) {
        c.globalAlpha = c === e ? .5 : 1;
        c.fillStyle=bg; c.fillRect(0,top,w,h); c.globalAlpha=1;
        text(c,name,w/2,top+h*.54,h*.83,w*.92,fg,700);
      }
    };
    for(let j=0;j<BLADES.length;j+=2) {
      const cell='n_'+BLADES[j][0], second=BLADES[j+1];
      this.cell(cell,216,96,(a,e,w,h)=>{
        label(a,e,w,h/2,BLADES[j]);
        if(second) label(a,e,w,h/2,second,h/2);
      });
      const r=this.r[cell], pad=2.5/Math.min(1,this.scale*1.5)/SIZE;
      const mid=(r.v0+r.v1)/2;
      if(second) this.r['n_'+second[0]]={...r,v1:mid-pad};
      r.v0=mid+pad;
    }
    for(const entry of NAMES) this.cell('n_'+entry[0],512,96,(a,e,w,h)=>label(a,e,w,h,entry));
    this.cell('v_odeon', 128, 512, (a, e, w, h) => { for (const c of [a, e]) { c.fillStyle = '#5a0f12'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffd97a'; c.lineWidth = 6; c.strokeRect(8, 8, w - 16, h - 16); [...'ODEON'].forEach((ch, k) => text(c, ch, w / 2, 62 + k * 97, 100, 96, '#ffe9b8')); } });
    const shelfX=this.x, shelfTop=this.y;
    this.cell('led', 1024, 256, (a, e, w, h) => { for (const c of [a, e]) { c.fillStyle = '#0a1a5c'; c.fillRect(0, 0, w, h); text(c, 'SELAMAT BERLARI!', w / 2, h * 0.36, 128, w * 0.92, '#ffd23a', 800); text(c, 'COOKIE RUN CLUB  ·  KUALA LUMPUR', w / 2, h * 0.77, 72, w * 0.9, '#fff', 700); } e.fillStyle = 'rgba(0,0,0,.25)'; for (let y = 0; y < h; y += 4) e.fillRect(0, y, w, 1.5); });
    this.cell('ad', 1024, 256, (a, e, w, h) => { for (const c of [a, e]) { const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#5a1f0c'); g.addColorStop(1, '#d98a3d'); c.fillStyle = g; c.fillRect(0, 0, w, h); text(c, 'BAKED THIS MORNING', w * 0.4, h * 0.38, 104, w * 0.72, '#fff3d6', 800, 'italic'); text(c, 'gone by nine', w * 0.4, h * 0.76, 68, w * 0.6, '#ffd97a', 600, 'italic'); c.fillStyle = '#c98a45'; c.beginPath(); c.arc(w * 0.87, h / 2, 98, 0, 7); c.fill(); c.fillStyle = '#3b1c0c'; const q = rng(8); for (let k = 0; k < 12; k++) { const A = q() * 7, D = Math.sqrt(q()) * 76; c.beginPath(); c.ellipse(w * 0.87 + Math.cos(A) * D, h / 2 + Math.sin(A) * D, 13, 10, A, 0, 7); c.fill(); } } });
    for (let i = 0; i < 2; i++) this.cell(`band${i}`, 256, 256, (a, e, w, h, r) => { // concrete with ribbons of window
      a.fillStyle = '#ece8e0'; a.fillRect(0, 0, w, h); grime(a, w, h, r, 0.7);
      for (let y = 0; y < 3; y++) { const Y = y * 85 + 26, H2 = i ? 40 : 48; a.fillStyle = '#2a343e'; a.fillRect(0, Y, w, H2); a.fillStyle = 'rgba(0,0,0,.28)'; a.fillRect(0, Y - 5, w, 5); for (let x = 0; x < (i ? 8 : 6); x++) { const W = w / (i ? 8 : 6); a.fillStyle = '#cfcac0'; a.fillRect(x * W, Y, i ? 9 : 4, H2); if (r() < 0.38) { e.fillStyle = any(r, [...WARM, ...COOL]); e.globalAlpha = 0.3 + r() * 0.5; e.fillRect(x * W + 9, Y, W - 9, H2); e.globalAlpha = 1; } } }
    });
    this.cell('kelas', 512, 256, (a, e, w, h, r) => { // classrooms behind an open corridor
      a.fillStyle = '#efe9dc'; a.fillRect(0, 0, w, h); a.fillStyle = '#6a6256'; a.fillRect(0, 34, w, 140); for (let x = 20; x < w; x += 82) { a.fillStyle = '#3f6a8a'; a.fillRect(x, 60, 58, 70); if (r() < 0.4) { e.fillStyle = any(r, WARM); e.globalAlpha = 0.6; e.fillRect(x, 60, 58, 70); e.globalAlpha = 1; } } for (let x = 0; x < w; x += 128) { a.fillStyle = '#fff'; a.fillRect(x, 20, 16, 200); } a.fillStyle = '#fff'; a.fillRect(0, 176, w, 34); a.fillStyle = 'rgba(0,0,0,.2)'; a.fillRect(0, 210, w, 8); grime(a, w, h, r, 0.6);
    });
    // The tall Odeon sign occupies two 256 px rows. Pack the recipes
    // directly below the shop signs on its right, keeping 4096² on desktop
    // and 2048² on mobile. Leave a gutter for the smaller mip levels.
    if(this.y!==shelfTop || shelfX+this.tray.length*172>SIZE) throw Error('Recipe shelf overflow');
    this.x=shelfX; this.y+=256; this.row=256;
    this.shelf={x:this.x,y:this.y};
    this.tray.forEach(id=>this.cell('recipe'+id,172,172,(a,_e,w,h)=>{
      a.clearRect(0,0,w,h);
      drawRecipe(a,id,w/2,h/2,w-10);
    }));
    this.x=SIZE;
    this.cell('train', 512, 128, (a, e, w, h, r) => {
      a.fillStyle = '#e8ecf0'; a.fillRect(0, 0, w, h); a.fillStyle = '#19b5c9'; a.fillRect(0, 88, w, 20);
      for (let i = 0; i < 6; i++) { const x = 14 + i * 84; a.fillStyle = '#1c242c'; a.fillRect(x, 20, 70, 54); e.fillStyle = '#fff2d8'; e.fillRect(x, 20, 70, 54); e.fillStyle = '#14181c'; for (let k = 0; k < 3; k++) if (r() < 0.7) { e.beginPath(); e.arc(x + 14 + k * 20, 56, 9, 0, 7); e.fill(); e.fillRect(x + 4 + k * 20, 62, 20, 12); } }
    });
    this.cell('finish', 1024, 224, (a, e, w, h) => {
      for (const c of [a, e]) {
        c.globalAlpha = c === e ? 0.45 : 1; c.fillStyle = '#101d3f'; c.fillRect(0, 0, w, h); c.globalAlpha = 1;
        for(const j of [0,1,2,14,15,16]) {
          c.fillStyle = j%2 ? '#ffce32' : '#ff4437';
          c.beginPath(); c.moveTo(j*60,160); c.lineTo(j*60+48,160);
          c.lineTo(j*60+94,64); c.lineTo(j*60+46,64); c.fill();
        }
        for (let x = 0; x < 32; x++) for (const y of [0, 1, 5.99, 4.99]) { c.fillStyle = (x + Math.ceil(y)) % 2 ? '#111' : c === e ? '#777' : '#fff'; c.fillRect(x * 32, y * 32, 32, 32); }
        text(c, 'PENAMAT', w / 2, h / 2 + 5, 114, w * 0.58, '#ffcc33', 900, 'italic');
      }
    });
    this.cell('checker', 512, 128, (a, _e, w, h) => { a.fillStyle = '#f4f4f0'; a.fillRect(0, 0, w, h); a.fillStyle = '#111'; for (let y = 0; y < 4; y++) for (let x = 0; x < 16; x++) if ((x + y) % 2) a.fillRect(x * 32, y * 32, 32, 32); });
    this.cell('leaves', 256, 256, (a, _e, w, h, r) => { // a sprig on clear ground; the tree tints it
      a.clearRect(0, 0, w, h); a.strokeStyle = '#8d8a70'; a.lineWidth = 3;
      for (let i = 0; i < 46; i++) { const t = r() * 6.283, d = Math.sqrt(r()) * w * 0.36, x = w / 2 + Math.cos(t) * d, y = h / 2 + Math.sin(t) * d, l = 150 + r() * 105, L = 17 + r() * 12;
        a.save(); a.translate(x, y); a.rotate(t + (r() - 0.5) * 1.6); a.fillStyle = `rgb(${l},${l},${l * 0.88})`; a.beginPath(); a.moveTo(-L, 0); a.quadraticCurveTo(-L * 0.1, -L * 0.62, L, 0); a.quadraticCurveTo(-L * 0.1, L * 0.62, -L, 0); a.fill(); a.strokeStyle = `rgba(255,255,235,.55)`; a.lineWidth = 1.5; a.beginPath(); a.moveTo(-L, 0); a.lineTo(L * 0.9, 0); a.stroke(); a.restore(); }
    });
    // Reserve the unused bottom rows, retaining the same mobile atlas size.
    ['fans0','fans1','fans2','planter','crown0','crown1','cart','rider','flower'].forEach((name,i) => {
      this.cell(name,256,256,(a,_e,w,h) => { a.clearRect(0,0,w,h); art.street(a,i,w,h); });
    });
    for(const i of [10,12,13,14]) this.cell('treat'+i,160,160,(a,_e,w,h) => {
      a.clearRect(0,0,w,h);
      drawTreat(a,i,w/2,h/2,w-12);
    });
    for (let i=0;i<6;i++) this.cell('vehicle'+i,256,192,(a,_e,w,h) => {
      a.clearRect(0,0,w,h);
      art.vehicle(a,i,w,h);
    });
    [528,528,576,560,800,528].forEach((width,i) => {
      this.cell('profile'+i,width,224,(a,_e,w,h) => {
        a.clearRect(0,0,w,h);
        art.profile(a,i,w,h);
      });
    });
  }
}
