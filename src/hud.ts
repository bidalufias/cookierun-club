/** Race time is shown in whole seconds until the finish. */
export function elapsed(t: number) {
  return `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
}

/** Keep the last metres visible instead of rounding up to the finish. */
export function distanceLabel(d: number, finish: number) {
  const metres = Math.floor(Math.min(d, finish));
  if (metres < 1000 || finish - metres <= 50) return metres.toLocaleString('en') + ' m';
  return (Math.floor(metres / 10) / 100).toFixed(2) + ' km';
}
