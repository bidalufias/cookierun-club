import { drawTreat } from './gfx/art';

const duration = .46;
type Flight = {
  node: HTMLElement; face: HTMLCanvasElement;
  age: number; x: number; y: number;
};

/** Visual receipts only. The simulation owns all collection and scoring. */
export class ChipBank {
  private readonly icon: HTMLCanvasElement;
  private readonly score: HTMLElement;
  private readonly pool: Flight[] = [];
  private painted = false;
  private value = -1;
  private credited = 0;
  private width = 0;
  private height = 0;
  private tx = 0;
  private ty = 0;
  private pulse = 0;

  constructor(private layer: HTMLElement, private bank: HTMLElement, private reduce: boolean) {
    this.icon = bank.querySelector('canvas')!;
    this.score = bank.querySelector('b')!;
    if (reduce) return;
    // Reuse layers for fast trails and simultaneous magnet pickups.
    for (let i = 0; i < 20; i++) {
      const node = document.createElement('i');
      const face = document.createElement('canvas');
      face.width = face.height = this.icon.width;
      node.hidden = true;
      node.append(face);
      layer.append(node);
      this.pool.push({node, face, age:duration, x:0, y:0});
    }
    const observer = new ResizeObserver(() => this.measure());
    observer.observe(layer);
    observer.observe(bank);
  }

  private measure() {
    const r = this.layer.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const icon = this.icon.getBoundingClientRect();
    this.width = r.width;
    this.height = r.height;
    this.tx = icon.left + icon.width / 2 - r.left;
    this.ty = icon.top + icon.height / 2 - r.top;
  }

  reset(total: number) {
    if (!this.painted) {
      const size = this.icon.width;
      this.painted = drawTreat(this.icon.getContext('2d')!, 10, size/2, size/2, size);
      for (const f of this.pool) f.face.getContext('2d')!.drawImage(this.icon, 0, 0);
    }
    for (const f of this.pool) { f.node.hidden = true; f.age = duration; }
    this.pulse = 0;
    this.icon.style.transform = '';
    this.bank.style.removeProperty('--ping');
    this.credited = total;
    this.show(total);
    if (!this.reduce) this.measure();
  }

  // A late input from a rival can rewind the simulation without changing
  // our pickups. Keep those flights running across harmless corrections.
  reconcile(total: number) {
    if (this.credited !== total) this.reset(total);
  }

  private show(n: number) {
    if (this.value === n) return;
    this.value = n;
    this.score.textContent = String(n);
    this.bank.setAttribute('aria-label', n + ' choc chips this run');
  }

  /** Coordinates are relative to the WebGL viewport, so orientation changes
   * can retarget every in-flight pickup without resampling the scene. */
  launch(x: number, y: number) {
    const f = this.pool.find(item => item.age >= duration);
    if (!f) return; // Overflow is credited on the same tick.
    f.x = Math.max(.04, Math.min(.96, (1+x)/2));
    f.y = Math.max(.04, Math.min(.96, (1-y)/2));
    f.age = 0;
    f.node.hidden = false;
  }

  tick(dt: number, total: number) {
    this.credited = total;
    let pending = 0;
    for (const f of this.pool) {
      if (f.age >= duration) continue;
      f.age += dt;
      if (f.age >= duration) {
        f.node.hidden = true;
        this.pulse = 1;
        continue;
      }
      pending++;
      // A quick outward scoop keeps the centre clear for reading traffic.
      const t = f.age/duration, a = 1-t;
      const sx = f.x*this.width, sy = f.y*this.height;
      const c1 = Math.max(18, sx-.48*this.width), c2 = Math.max(16, this.tx*.38);
      const x = a*a*a*sx + 3*t*a*a*c1 + 3*t*t*a*c2 + t*t*t*this.tx;
      const y = sy + (this.ty-sy)*t*(.58+.42*t);
      const vx = 3*(a*a*(c1-sx)+2*a*t*(c2-c1)+t*t*(this.tx-c2));
      const vy = (this.ty-sy)*(.58+.84*t);
      const angle = Math.atan2(vx, -vy);
      const size = Math.min(1,this.width/360) * (.91+.13*Math.sin(Math.PI*t)-.23*t);
      f.node.style.transform = `translate3d(${x}px,${y}px,0) rotate(${angle}rad) scale(${size})`;
      f.face.style.transform = `rotate(${t*4.9-angle}rad)`;
    }
    this.show(Math.max(0,total-pending));
    if (this.pulse > 0) {
      this.pulse = Math.max(0, this.pulse - dt/.16);
      this.icon.style.transform = 'scale('+(1+.28*this.pulse)+')';
      this.bank.style.setProperty('--ping', String(this.pulse));
    }
  }
}
