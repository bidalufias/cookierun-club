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

  constructor(private scale: number, aniso: number) {
    const mk = () => {
      const c = document.createElement('canvas'); c.width = c.height = SIZE * scale;
      const g = c.getContext('2d')!; g.scale(scale, scale); return g;
    };
    this.a = mk(); this.e = mk();
    this.e.fillStyle = '#000'; this.e.fillRect(0, 0, SIZE, SIZE);
    this.a.fillStyle = '#888'; this.a.fillRect(0, 0, SIZE, SIZE);
    this.paint();
    const tex = (g: Ctx) => {
      const t = new THREE.CanvasTexture(g.canvas);
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t;
    };
    this.map = tex(this.a); this.glow = tex(this.e);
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

  private paint() {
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
    const pick2 = (r: Rng) => `hsl(${r() * 360},62%,40%)`;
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
    this.cell('beam', 512, 128, (a, e, w, h) => {
      for (const [c, A, B] of [[a, '#ffc414', '#111'], [e, '#6b4c00', '#000']] as const) {
        c.fillStyle = A; c.fillRect(0, 0, w, h); c.fillStyle = B;
        for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(i * 64, h); c.lineTo(i * 64 + 28, h); c.lineTo(i * 64 + 48, h - 28); c.lineTo(i * 64 + 20, h - 28); c.fill(); }
        text(c, 'JALAN DITUTUP', w / 2, h * 0.42, 82, w - 30, B, 800);
      }
    });
    this.cell('awas', 128, 128, (a, e, w) => {
      for (const c of [a, e]) { c.fillStyle = c === a ? '#ff8a14' : '#a84a00'; c.fillRect(0, 0, w, w); text(c, 'AWAS', w / 2, w / 2, 58, 112, c === a ? '#111' : '#000'); }
    });

    // --- shophouses -----------------------------------------------------------------
    for (let i = 0; i < 6; i++) this.cell(`shop${i}`, 512, 288, (a, e, w, h, r) => {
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
    for (let i = 0; i < 8; i++) this.cell(`front${i}`, 512, 288, (a, e, w, h, r) => {
      a.fillStyle = '#2a2420'; a.fillRect(0, 0, w, h);
      if (i > 5) { // closed roller shutter
        a.fillStyle = '#7d8790'; a.fillRect(14, 20, w - 28, h);
        for (let y = 20; y < h; y += 11) { a.fillStyle = 'rgba(0,0,0,.3)'; a.fillRect(14, y, w - 28, 4); }
        a.save(); a.globalAlpha = 0.85; a.translate(w / 2, h * 0.6); a.rotate(-0.06);
        text(a, i === 6 ? 'LARI!' : 'KL 2AM', 0, 0, 130, 420, i === 6 ? '#ff4d8d' : '#35d0c0', 900, 'italic'); a.restore(); grime(a, w, h, r); return;
      }
      const c = i % 2 ? any(r, COOL) : any(r, WARM);
      const g = e.createLinearGradient(0, 0, 0, h); g.addColorStop(0, c); g.addColorStop(0.35, '#a87848'); g.addColorStop(1, '#24140c');
      e.fillStyle = g; e.globalAlpha = 0.85; e.fillRect(12, 16, w - 24, h - 16); e.globalAlpha = 1;
      a.fillStyle = '#6a5440'; a.fillRect(12, 16, w - 24, h - 16);
      // shelves, tables, silhouettes: enough story at 30 metres
      for (let s = 0; s < 3; s++) for (let x = 24; x < w - 30; x += 15 + r() * 10) {
        const hh = 12 + r() * 22, col = `hsl(${r() * 360},65%,${40 + r() * 25}%)`;
        for (const k of [a, e]) { k.fillStyle = col; k.globalAlpha = k === e ? 0.55 : 1; k.fillRect(x, 52 + s * 46 + (40 - hh), 10, hh); k.globalAlpha = 1; }
        e.fillStyle = 'rgba(0,0,0,.6)'; e.fillRect(12, 92 + s * 46, w - 24, 5);
      }
      for (let p = 0; p < 3; p++) { const x = 60 + r() * (w - 120); for (const k of [a, e]) { k.fillStyle = '#120c0a'; k.beginPath(); k.arc(x, 150, 17, 0, 7); k.fill(); k.beginPath(); k.ellipse(x, 236, 32, 70, 0, 0, 7); k.fill(); } }
      for (const k of [a, e]) { k.fillStyle = '#0c0a09'; for (const x of [w / 3, (w * 2) / 3]) k.fillRect(x - 4, 0, 8, h); k.fillRect(0, h - 26, w, 26); }
    });

    const MALL: [string, string, string][] = [['#ff5c8a', '#3a0f2a', 'SALE'], ['#58d0ff', '#0a2440', 'KASUT'], ['#ffd27a', '#3a2008', 'BATIK'], ['#b48cff', '#1c1040', 'NEW IN']];
    MALL.forEach(([c0, c1, s], i) => this.cell(`mall${i}`, 512, 288, (a, e, w, h, r) => {
      a.fillStyle = '#1a1c22'; a.fillRect(0, 0, w, h);
      const f = e.createLinearGradient(0, 0, 0, h); f.addColorStop(0, c0); f.addColorStop(0.75, c1); f.addColorStop(1, '#08060a'); e.fillStyle = f; e.fillRect(14, 12, w - 28, h - 30);
      e.globalAlpha = 0.28; for (let k = 0; k < 4; k++) { const x = 70 + k * 124; e.fillStyle = '#fff'; e.beginPath(); e.moveTo(x - 8, 12); e.lineTo(x + 8, 12); e.lineTo(x + 58, h - 30); e.lineTo(x - 58, h - 30); e.fill(); } e.globalAlpha = 1;
      text(e, s, w / 2, 96, 130, 400, '#fff', 800, 'italic');
      for (let k = 0; k < 4; k++) { const x = 70 + k * 124 + (r() - 0.5) * 20, col = pick2(r); // mannequins
        for (const g of [a, e]) { g.fillStyle = g === a ? '#d8d0c8' : '#4a4442'; g.beginPath(); g.ellipse(x, 124, 11, 15, 0, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.moveTo(x - 25, 146); g.lineTo(x + 25, 146); g.lineTo(x + (i % 2 ? 17 : 36), 226); g.lineTo(x - (i % 2 ? 17 : 36), 226); g.fill(); g.fillStyle = '#15131a'; g.fillRect(x - 11, 224, 8, 34); g.fillRect(x + 3, 224, 8, 34); } }
      for (const g of [a, e]) { g.fillStyle = '#050507'; g.fillRect(w / 2 - 3, 0, 6, h); g.fillRect(0, h - 20, w, 20); }
    }));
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
      a.fillStyle = '#16202c'; a.fillRect(0, 0, w, h);
      for (let y = 0; y < 4; y++) {
        const floorLit = r() < [0.25, 0.5, 0.7, 0.4][i];
        for (let x = 0; x < 4; x++) {
          a.fillStyle = `rgb(${34 + r() * 22},${52 + r() * 26},${74 + r() * 30})`; a.fillRect(x * 64 + 3, y * 64 + 9, 58, 52);
          if (floorLit ? r() < 0.8 : r() < 0.12) { e.fillStyle = i === 2 ? any(r, WARM) : any(r, [...COOL, ...WARM]); e.globalAlpha = 0.25 + r() * 0.6; e.fillRect(x * 64 + 3, y * 64 + 9, 58, 52); e.globalAlpha = 1; e.fillStyle = 'rgba(0,0,0,.35)'; e.fillRect(x * 64 + 3, y * 64 + 38, 58, 23); }
        }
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
      a.fillStyle = '#6a7078'; a.fillRect(0, 0, w, h); for (let i = 0; i < 400; i++) { a.fillStyle = 'rgba(255,255,255,.12)'; a.fillRect(r() * w, r() * h, 9, 3); }
      for (const c of [a, e]) { c.strokeStyle = '#ffcf1a'; c.lineWidth = 26; for (const y of [70, 150, 230]) { c.beginPath(); c.moveTo(50, y); c.lineTo(w / 2, y - 48); c.lineTo(w - 50, y); c.stroke(); } }
    });
    this.cell('plate', 128, 32, (a, e, w, h) => { a.fillStyle = '#111'; a.fillRect(0, 0, w, h); text(a, 'WKL 2210', w / 2, h / 2 + 1, 28, 116, '#fff'); text(e, 'WKL 2210', w / 2, h / 2 + 1, 28, 116, '#777'); });
    this.cell('taxi', 128, 48, (a, e, w, h) => { for (const c of [a, e]) { c.fillStyle = '#ffd21f'; c.fillRect(0, 0, w, h); text(c, 'TEKSI', w / 2, h / 2 + 2, 44, 116, '#111'); } });
    // --- the real route: street signs, and the names on the buildings ---------------------------
    const STREETS: Record<string, [string, string]> = { rl: ['JALAN RAJA LAUT', '50350'], si: ['JALAN SULTAN ISMAIL', '50250'], tu: ['JLN TUANKU ABDUL RAHMAN', '50100'], tr: ['JLN TUANKU ABDUL RAHMAN', '50100'], dw: ['JALAN DANG WANGI', '50100'], am: ['JALAN AMPANG', '50450'], fin: ['DATARAN DBKL', 'PENAMAT ↑'] };
    for (const [id, [n, p]] of Object.entries(STREETS)) this.cell(`st_${id}`, 1024, 160, (a, e, w, h) => {
      for (const c of [a, e]) { c.globalAlpha = c === e ? 0.45 : 1; c.fillStyle = '#14489c'; c.fillRect(0, 0, w, h); c.globalAlpha = c === e ? 0.8 : 1; c.strokeStyle = '#fff'; c.lineWidth = 7; c.strokeRect(10, 10, w - 20, h - 20); text(c, n, w * 0.42, h / 2 + 5, 112, w * 0.74, '#fff', 700); text(c, p, w * 0.9, h / 2 + 4, 58, w * 0.16, '#fff', 600); c.globalAlpha = 1; }
    });
    const NAMES: [string, string, string, string][] = [
      ['dbkl', 'MENARA DBKL', '#f4ecd8', '#1d3f8a'], ['sogo', 'SOGO', '#fff6e4', '#d4202c'], ['pertama', 'PERTAMA COMPLEX', '#3a3c42', '#ff4a3a'], ['school', 'SEKOLAH', '#1f6a4a', '#fff'], ['liberty', 'MENARA LIBERTY', '#f0eee8', '#1c3a78'], ['perdana', 'MENARA TH PERDANA', '#4a3830', '#ffe0b0'],
      ['maju', 'MAJU JUNCTION', '#1c2c5a', '#ffd23a'], ['odeon', 'ODEON', '#8a1f1a', '#ffe9b8'], ['campbell', 'CAMPBELL COMPLEX', '#f0ece6', '#b0202c'], ['police', 'POLIS', '#14348a', '#fff'], ['wisma', 'WISMA DANG WANGI', '#fff2c8', '#6a3a10'], ['lrt', 'LRT DANG WANGI', '#d4203c', '#fff'],
      ['sheraton', 'SHERATON IMPERIAL', '#2a2420', '#ffd9a0'], ['quill', 'QUILL CITY MALL', '#f4f4f8', '#7a2a8a'], ['station', 'MEDAN TUANKU', '#1f7a60', '#fff'], ['coliseum', 'COLISEUM', '#5c0a14', '#ffd97a'], ['masjid', 'MASJID INDIA', '#1f7a4a', '#fff3c8'], ['plaza', 'DATARAN DBKL', '#1d3f8a', '#fff'],
    ];
    for (const [id, n, bg, fg] of NAMES) this.cell(`n_${id}`, 512, 96, (a, e, w, h) => { for (const c of [a, e]) { c.globalAlpha = c === e ? 0.5 : 1; c.fillStyle = bg; c.fillRect(0, 0, w, h); c.globalAlpha = 1; text(c, n, w / 2, h / 2 + 4, 80, w * 0.92, fg, 700); } });
    this.cell('v_odeon', 128, 512, (a, e, w, h) => { for (const c of [a, e]) { c.fillStyle = '#5a0f12'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffd97a'; c.lineWidth = 6; c.strokeRect(8, 8, w - 16, h - 16); [...'ODEON'].forEach((ch, k) => text(c, ch, w / 2, 62 + k * 97, 100, 96, '#ffe9b8')); } });
    this.cell('led', 1024, 256, (a, e, w, h) => { for (const c of [a, e]) { c.fillStyle = '#0a1a5c'; c.fillRect(0, 0, w, h); text(c, 'SELAMAT BERLARI!', w / 2, h * 0.36, 128, w * 0.92, '#ffd23a', 800); text(c, 'DATARAN DBKL  ·  3 KM  ·  5 KM', w / 2, h * 0.77, 72, w * 0.9, '#fff', 700); } e.fillStyle = 'rgba(0,0,0,.25)'; for (let y = 0; y < h; y += 4) e.fillRect(0, y, w, 1.5); });
    this.cell('ad', 1024, 256, (a, e, w, h) => { for (const c of [a, e]) { const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#5a1f0c'); g.addColorStop(1, '#d98a3d'); c.fillStyle = g; c.fillRect(0, 0, w, h); text(c, 'BAKED THIS MORNING', w * 0.4, h * 0.38, 104, w * 0.72, '#fff3d6', 800, 'italic'); text(c, 'gone by nine', w * 0.4, h * 0.76, 68, w * 0.6, '#ffd97a', 600, 'italic'); c.fillStyle = '#c98a45'; c.beginPath(); c.arc(w * 0.87, h / 2, 98, 0, 7); c.fill(); c.fillStyle = '#3b1c0c'; const q = rng(8); for (let k = 0; k < 12; k++) { const A = q() * 7, D = Math.sqrt(q()) * 76; c.beginPath(); c.ellipse(w * 0.87 + Math.cos(A) * D, h / 2 + Math.sin(A) * D, 13, 10, A, 0, 7); c.fill(); } } });
    for (let i = 0; i < 2; i++) this.cell(`band${i}`, 256, 256, (a, e, w, h, r) => { // concrete with ribbons of window
      a.fillStyle = '#ece8e0'; a.fillRect(0, 0, w, h); grime(a, w, h, r, 0.7);
      for (let y = 0; y < 3; y++) { const Y = y * 85 + 26, H2 = i ? 40 : 48; a.fillStyle = '#2a343e'; a.fillRect(0, Y, w, H2); a.fillStyle = 'rgba(0,0,0,.28)'; a.fillRect(0, Y - 5, w, 5); for (let x = 0; x < (i ? 8 : 6); x++) { const W = w / (i ? 8 : 6); a.fillStyle = '#cfcac0'; a.fillRect(x * W, Y, i ? 9 : 4, H2); if (r() < 0.38) { e.fillStyle = any(r, [...WARM, ...COOL]); e.globalAlpha = 0.3 + r() * 0.5; e.fillRect(x * W + 9, Y, W - 9, H2); e.globalAlpha = 1; } } }
    });
    this.cell('kelas', 512, 256, (a, e, w, h, r) => { // classrooms behind an open corridor
      a.fillStyle = '#efe9dc'; a.fillRect(0, 0, w, h); a.fillStyle = '#6a6256'; a.fillRect(0, 34, w, 140); for (let x = 20; x < w; x += 82) { a.fillStyle = '#3f6a8a'; a.fillRect(x, 60, 58, 70); if (r() < 0.4) { e.fillStyle = any(r, WARM); e.globalAlpha = 0.6; e.fillRect(x, 60, 58, 70); e.globalAlpha = 1; } } for (let x = 0; x < w; x += 128) { a.fillStyle = '#fff'; a.fillRect(x, 20, 16, 200); } a.fillStyle = '#fff'; a.fillRect(0, 176, w, 34); a.fillStyle = 'rgba(0,0,0,.2)'; a.fillRect(0, 210, w, 8); grime(a, w, h, r, 0.6);
    });
    this.cell('train', 512, 128, (a, e, w, h, r) => {
      a.fillStyle = '#e8ecf0'; a.fillRect(0, 0, w, h); a.fillStyle = '#19b5c9'; a.fillRect(0, 88, w, 20);
      for (let i = 0; i < 6; i++) { const x = 14 + i * 84; a.fillStyle = '#1c242c'; a.fillRect(x, 20, 70, 54); e.fillStyle = '#fff2d8'; e.fillRect(x, 20, 70, 54); e.fillStyle = '#14181c'; for (let k = 0; k < 3; k++) if (r() < 0.7) { e.beginPath(); e.arc(x + 14 + k * 20, 56, 9, 0, 7); e.fill(); e.fillRect(x + 4 + k * 20, 62, 20, 12); } }
    });
    this.cell('finish', 1024, 224, (a, e, w, h) => {
      for (const c of [a, e]) {
        c.globalAlpha = c === e ? 0.45 : 1; c.fillStyle = '#ffb531'; c.fillRect(0, 0, w, h); c.globalAlpha = 1;
        for (let x = 0; x < 32; x++) for (const y of [0, 1, 5.99, 4.99]) { c.fillStyle = (x + Math.ceil(y)) % 2 ? '#111' : c === e ? '#777' : '#fff'; c.fillRect(x * 32, y * 32, 32, 32); }
        text(c, 'PENAMAT', w / 2, h / 2 + 5, 124, w * 0.8, '#1c0d00', 900, 'italic');
      }
    });
    this.cell('checker', 512, 128, (a, _e, w, h) => { a.fillStyle = '#f4f4f0'; a.fillRect(0, 0, w, h); a.fillStyle = '#111'; for (let y = 0; y < 4; y++) for (let x = 0; x < 16; x++) if ((x + y) % 2) a.fillRect(x * 32, y * 32, 32, 32); });
    this.cell('cookies', 512, 96, (a, e, w, h) => { for (const c of [a, e]) { c.fillStyle = '#6b2d0f'; c.globalAlpha = c === e ? 0.5 : 1; c.fillRect(0, 0, w, h); c.globalAlpha = 1; text(c, 'WARM COOKIES', w / 2, h / 2 + 4, 82, w * 0.92, '#ffe3b0'); } });
    this.cell('leaves', 256, 256, (a, _e, w, h, r) => { // a sprig on clear ground; the tree tints it
      a.clearRect(0, 0, w, h); a.strokeStyle = '#8d8a70'; a.lineWidth = 3;
      for (let i = 0; i < 46; i++) { const t = r() * 6.283, d = Math.sqrt(r()) * w * 0.36, x = w / 2 + Math.cos(t) * d, y = h / 2 + Math.sin(t) * d, l = 150 + r() * 105, L = 17 + r() * 12;
        a.save(); a.translate(x, y); a.rotate(t + (r() - 0.5) * 1.6); a.fillStyle = `rgb(${l},${l},${l * 0.88})`; a.beginPath(); a.moveTo(-L, 0); a.quadraticCurveTo(-L * 0.1, -L * 0.62, L, 0); a.quadraticCurveTo(-L * 0.1, L * 0.62, -L, 0); a.fill(); a.strokeStyle = `rgba(255,255,235,.55)`; a.lineWidth = 1.5; a.beginPath(); a.moveTo(-L, 0); a.lineTo(L * 0.9, 0); a.stroke(); a.restore(); }
    });
  }
}
