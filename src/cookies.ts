import { drawTreat } from './gfx/art';
import { rng } from './sim/rng';

/** The ten hidden cookies, two per district, in the order you meet them. */
export const COOKIES = [
  { name: 'Classic Choc Chip', base: '#d9994e', chip: '#3a180a' },
  { name: 'Red Velvet', base: '#a8282f', chip: '#fff1e0' },
  { name: 'Black Sesame', base: '#6c6660', chip: '#f3ead8' },
  { name: 'Salted Egg', base: '#f0b429', chip: '#a34a12' },
  { name: 'Teh Tarik', base: '#c47a3f', chip: '#f6e3c4' },
  { name: 'Butter Kaya', base: '#e9cf7c', chip: '#5f8f3a' },
  { name: 'Pandan Coconut', base: '#7fae4a', chip: '#fdf8ea' },
  { name: 'Gula Melaka', base: '#8a4b22', chip: '#e8a24a' },
  { name: 'Ube', base: '#8458a8', chip: '#f2e4ff' },
  { name: 'Double Dark', base: '#4a2616', chip: '#d9b48a' },
] as const;

/** Flat drawing for the interface and share card. Unfound cookies are just a shape. */
export function drawCookie(g: CanvasRenderingContext2D, k: number, x: number, y: number, r: number, on: boolean) {
  if (on && drawTreat(g, k, x, y, 2*r)) return;
  const c = COOKIES[k], q = rng(k + 3);
  g.save(); g.translate(x, y);
  g.fillStyle = on ? c.base : 'rgba(11,7,20,.42)'; g.beginPath();
  for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2, R = r * (0.96 + 0.035 * Math.sin(a * 5 + k)); g.lineTo(Math.cos(a) * R, Math.sin(a) * R); } g.fill();
  if (!on) { g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = r * 0.09; g.stroke(); }
  if (on) {
    g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.arc(-r * 0.12, -r * 0.14, r * 0.74, 0, 7); g.fill(); g.fillStyle = c.chip;
    for (let i = 0; i < 9; i++) { const a = i * 2.4 + q(), R = r * 0.75 * Math.sqrt((i + 0.4) / 9); g.beginPath(); g.ellipse(Math.cos(a) * R, Math.sin(a) * R, r * 0.14, r * 0.11, a, 0, 7); g.fill(); }
  }
  g.restore();
}
