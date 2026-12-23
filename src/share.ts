export interface Challenge { seed: number; d: number; name: string }

/** A link that puts a friend on the exact same street, with your line drawn across it. */
export function challengeUrl(c: Challenge) {
  const p = new URLSearchParams({ s: String(c.seed), d: String(Math.floor(c.d)) }); if (c.name) p.set('n', c.name);
  return `${location.origin}/?${p}`;
}
export function readChallenge(search = location.search): Challenge | null {
  const p = new URLSearchParams(search), seed = Number(p.get('s')), d = Number(p.get('d'));
  if (!p.get('s') || !Number.isSafeInteger(seed) || seed < 0 || !(d > 0 && d < 1e5)) return null;
  return { seed, d, name: (p.get('n') ?? '').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 14) };
}

/** 9:16, so it drops straight into Stories and TikTok. */
export function shareCard(shot: HTMLCanvasElement, o: { d: number; score: number; cookies: number; nears: number; where: string; killer: string; name: string }) {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1920; const g = c.getContext('2d')!;
  const s = Math.max(1080 / shot.width, 1920 / shot.height), w = shot.width * s, h = shot.height * s; g.drawImage(shot, (1080 - w) / 2, (1920 - h) / 2, w, h);
  let f = g.createLinearGradient(0, 0, 0, 700); f.addColorStop(0, 'rgba(8,5,14,.88)'); f.addColorStop(1, 'rgba(8,5,14,0)'); g.fillStyle = f; g.fillRect(0, 0, 1080, 700);
  f = g.createLinearGradient(0, 1050, 0, 1920); f.addColorStop(0, 'rgba(8,5,14,0)'); f.addColorStop(0.6, 'rgba(8,5,14,.93)'); g.fillStyle = f; g.fillRect(0, 1050, 1080, 870);
  const T = (s: string, x: number, y: number, z: number, col: string, wt = 800, max = 940) => { g.font = `italic ${wt} ${z}px "Barlow Condensed"`; g.fillStyle = col; g.fillText(s, x, y, max); };
  T('COOKIE RUN CLUB', 70, 165, 92, '#fff'); T(`${o.name ? o.name.toUpperCase() + ' · ' : ''}KUALA LUMPUR`, 70, 235, 50, '#ffb84d', 700);
  T(`${Math.floor(o.d).toLocaleString('en')} M`, 62, 1520, 300, '#fff'); T(o.killer, 70, 1610, 66, '#ffb84d', 700);
  const st: [string, string][] = [['SCORE', Math.floor(o.score).toLocaleString('en')], ['COOKIES', String(o.cookies)], ['CLOSE CALLS', String(o.nears)]];
  st.forEach(([a, b], i) => { T(b, 70 + i * 330, 1740, 92, '#fff', 800, 300); T(a, 70 + i * 330, 1788, 38, '#b9aec6', 600, 300); });
  T(`Think you can beat me? ${location.host}`, 70, 1868, 46, '#fff', 600);
  return c;
}
export const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error('no image'))), 'image/jpeg', 0.9));
