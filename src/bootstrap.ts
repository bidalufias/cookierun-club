import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800.css';
import '@fontsource/barlow-condensed/600-italic.css';
import '@fontsource/barlow-condensed/700-italic.css';
import '@fontsource/barlow-condensed/800-italic.css';
import './style.css';
import './shopPicker.css';
import './reaction.css';
import './online/club.css';
import './audioSession';
import {startCatalog,revision} from './content';

const step=document.getElementById('loadingStep')!;
step.textContent='Checking the cookie shops…';
await startCatalog(location.search);
try {
  const params=new URLSearchParams(location.search);
  if(params.has('g') && Number(params.get('cv')??0)!==revision){
    step.textContent='This challenge needs a different cookie collection. Reconnect and retry.';
    const button=document.getElementById('retry')!;
    button.hidden=false;
    button.onclick=()=>location.reload();
    const home=document.createElement('a');
    home.href='./';home.textContent='Open the regular game';home.className='skip';
    button.after(home);
  }else await import('./main');
} catch (error) {
  step.textContent='Could not load the game. Check your connection and try again.';
  const button=document.getElementById('retry')!;
  button.hidden=false;
  button.onclick=()=>location.reload();
  console.error(error);
}
