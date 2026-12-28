// The switch applies to gameplay metrics, independently of game progress or leaderboard sign-in.
export function installPrivacy() {
  const button = document.getElementById('gameAnalytics') as HTMLButtonElement;
  const message = document.getElementById('analyticsInfo')!;
  const key = 'crc.analytics.off';
  let optedOut = false;
  try { optedOut = localStorage.getItem(key) === '1'; } catch { /* tab only */ }
  const nav = navigator as Navigator & {globalPrivacyControl?: boolean; msDoNotTrack?: string};
  const restricted = nav.globalPrivacyControl || [navigator.doNotTrack,nav.msDoNotTrack,(window as Window & {doNotTrack?: string}).doNotTrack]
    .some(v => v === '1' || v === 'yes') || new URLSearchParams(location.search).get('analytics')==='0';
  function render() {
    button.disabled = !!restricted;
    button.setAttribute('aria-pressed', String(!optedOut && !restricted));
    message.textContent = restricted ? 'Gameplay analytics are off for this visit.' :
      optedOut ? 'Gameplay analytics are off. Your scores and progress are unaffected.' :
      'Random IDs help us count return visits, races and shared challenges. We leave your name out of these reports.';
  }
  button.onclick = () => {
    optedOut = !optedOut;
    try { if (optedOut) localStorage.setItem(key,'1'); else localStorage.removeItem(key); } catch { /* tab only */ }
    window.dispatchEvent(new CustomEvent('crc:privacy',{detail:!optedOut}));
    render();
  };
  window.addEventListener('storage',e=>{ if(e.key===key){optedOut=e.newValue==='1';render();} });
  render();
}
