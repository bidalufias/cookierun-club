import { Sound } from './audio';
import { playerStore } from './playerStore';

// Preview runners have separate preferences and progress from the public game.
export const trial = (import.meta.env.DEV || /^[0-9a-f]{24}--cookierun-club\.netlify\.app$/.test(location.hostname))
  && new URLSearchParams(location.search).get('crew')==='1';
export const store = playerStore(trial);
export const snd = new Sound();
snd.muted = store.get('mute') === '1';

// Register before catalogue and artwork requests. An early tap on the splash
// screen counts, as do keyboard navigation and a direct Cookie Book visit.
const wake = (e:Event) => {
  if (snd.enabled || snd.muted || document.hidden) return;
  if (e.target instanceof Element && e.target.closest('#titleSound,#mute,#pauseMute')) return;
  snd.start();
};
for (const event of ['pointerdown','pointerup','touchend','keydown','click'])
  window.addEventListener(event, wake, {capture:true, passive:true});

document.addEventListener('visibilitychange',()=>snd.suspend(document.hidden));
window.addEventListener('pagehide',()=>snd.suspend(true));
window.addEventListener('pageshow',()=>snd.suspend(document.hidden));
window.addEventListener('online',()=>snd.prepare());
snd.suspend(document.hidden);

// Events that actually move a runner, change a shop or pause a race are voiced
// by the matching action, including swipes and gamepad input. Do not double tap.
document.addEventListener('click', e => {
  const button = e.target instanceof Element ? e.target.closest('button,summary') : null;
  if (!button || button.matches(':disabled,[aria-disabled="true"],#titleSound,#mute,#pauseMute,#wprev,#wnext,#lineup button,#shopPrev,#shopNext,#run,#again,#hold,#resume')) return;
  if (button.matches('[data-close],.albumBack,#quit,#home')) snd.play('back');
  else if (button.matches('#selectRunner,#selectRoute,[data-pick],#launch,#postBtn')) snd.play('confirm');
  else if (button.matches('#mbook,#resultBook,#browseBook,#book button')) snd.play('page');
  else snd.play('ui');
},true);
document.addEventListener('change',e=>{
  if (e.target instanceof HTMLSelectElement) snd.play('ui');
});
