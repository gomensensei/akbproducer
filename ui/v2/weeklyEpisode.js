import {loadCast, animatedCharacter} from './weekPlayback.js';
import {resolveStoryArt} from './storyArtwork.js';

export function openEpisode(root, episode, {exitLabel='查看週報',onClose,playSound,stories}={}) {
  if (!episode?.scenes?.length || root.querySelector('.episode-screen')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'episode-screen';
  dialog.setAttribute('aria-label','每週劇情');
  dialog.innerHTML = `<div class="episode-set"><img class="episode-backdrop" alt=""><div class="episode-cast"></div><img class="episode-prop" alt="" hidden></div>
    <header><span data-episode-week></span><button data-exit type="button"></button></header>
    <section class="episode-page"><div class="episode-heading"><small data-location></small><h2></h2></div>
    <div class="episode-script"><strong data-speaker></strong><p aria-live="polite" aria-atomic="true"></p>
    <footer><button data-back type="button">上一句</button><small data-chapter></small><button data-forward type="button"></button></footer>
    </div></section>`;
  root.append(dialog);
  const get = s=>dialog.querySelector(s);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const textures = new Map();
  let chapter=0, beat=0, models, shown=-1;
  function draw(){
    const scene=episode.scenes[chapter], current=scene.lines[beat];
    const art=resolveStoryArt(scene,beat,{stories,week:scene.chapterWeek ?? episode.week});
    if (shown!==chapter) {
      shown=chapter;
      get('[data-episode-week]').textContent='第 '+(scene.chapterWeek ?? episode.week)+' 週'+(scene.chapterDate ? ' · '+scene.chapterDate : '');
      if (!reduced) get('.episode-set').animate([{opacity:.45},{opacity:1}],{duration:420});
    }
    const backdrop=get('.episode-backdrop');
    if (backdrop.getAttribute('src')!==art.background) backdrop.src=art.background;
    const prop=get('.episode-prop');
    prop.hidden=!art.prop;
    if (art.prop && prop.getAttribute('src')!==art.prop) prop.src=art.prop;
    get('[data-speaker]').textContent=current.name;
    get('.episode-script p').textContent=current.text;
    get('.episode-script p').scrollTop=0;
    get('h2').textContent=scene.title;
    get('[data-location]').textContent=[scene.ensemble?.title,scene.detail].filter(Boolean).join(' · ');
    get('[data-chapter]').textContent='第 '+(chapter+1)+' / '+episode.scenes.length+' 幕';
    get('[data-back]').disabled=chapter===0 && beat===0;
    get('[data-forward]').textContent=beat+1<scene.lines.length?'下一句':chapter+1<episode.scenes.length?'下一幕':exitLabel;
    const cast=get('.episode-cast');
    cast.replaceChildren();
    const ids=scene.remote ? [] : [...new Set([...(scene.cast ?? []),...scene.lines.map(l=>l.id)].filter(Boolean))];
    for (const id of ids) {
      const model=models?.get(String(id));
      if (!model?.[1]) continue;
      const active=id===current.id;
      const outfit=art.outfit, microphone=active && art.microphone;
      const key=[id,active,outfit,microphone].join('/');
      if (!textures.has(key)) textures.set(key,animatedCharacter(model,{action:active?'talk':'idle',outfit,microphone},reduced));
      const img=document.createElement('img');
      img.alt='';img.src=textures.get(key);img.classList.toggle('listening',!active);cast.append(img);
    }
  }
  function advance(step){
    beat+=step;
    if(beat===episode.scenes[chapter].lines.length){
      if(chapter+1===episode.scenes.length){dialog.close();return;}
      chapter++;beat=0;
    } else if(beat<0){
      if(chapter>0) { chapter--; beat=episode.scenes[chapter].lines.length-1; }
      else beat=0;
    }
    draw();
  }
  get('[data-exit]').textContent=exitLabel;
  get('[data-exit]').onclick=()=>dialog.close();
  get('[data-back]').onclick=()=>advance(-1);
  get('[data-forward]').onclick=()=>advance(1);
  dialog.addEventListener('keydown',event=>{
    if(event.key==='ArrowRight'||event.key==='ArrowLeft'){
      event.preventDefault();advance(event.key==='ArrowRight'?1:-1);
    }
  });
  dialog.addEventListener('close',()=>{
    dialog.remove();
    textures.forEach(url=>URL.revokeObjectURL(url));
    onClose?.();
  },{once:true});
  draw();dialog.showModal();get('[data-forward]').focus();playSound?.('photo-flick');
  loadCast().then(data=>{if(dialog.open){models=data;draw();}}).catch(()=>{});
}
