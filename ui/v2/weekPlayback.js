import { avatarParts } from '../v3/avatarVector.js';
import { duration } from '../v3/avatarMotion.js';
import { restoreTheaterCues } from '../../engine/theaterCues.js';
import { theaterBlocking } from './theaterBlocking.js';
import { castBackdrop } from './sceneBackdrop.js';

let library;
export function loadCast() {
  library ??= Promise.all(['roster.json','vector-heads.json'].map(async name => {
    const response = await fetch(new URL('../../assets/v3/avatars/' + name, import.meta.url));
    if (!response.ok) throw Error('角色圖像未能載入');
    return response.json();
  })).then(([members,heads]) => {
    const byId = new Map(heads.map(h => [h.id,h]));
    return new Map(members.map(m => [String(m.id),[m,byId.get(m.id)]]));
  }).catch(error => { library = null; throw error; });
  return library;
}

export function animatedCharacter([member,head], scene, still) {
  const period=duration[scene.action] || duration.idle;
  const repeats=Math.max(1,Math.round(duration.idle/period));
  const count=still?1:repeats*Math.max(12,Math.round(period/110));
  const cycle=repeats*period/1000;
  const phaseOffset=(Number(member.id)*.381966)%1;
  const art=new Map();
  const frames=Array.from({length:count},(_,i)=>{
    const phase=i/count;
    const parts=avatarParts(member,head,{
      progress: still ? .38 : (phase * repeats) % 1,
      ambientPhase: (phase + phaseOffset) % 1,
      reaction: scene.cue?.encore || scene.stage === '安可' ? 'pleased' : 'neutral',
      action:scene.action, outfit:scene.outfit, accessory:true, microphone:scene.microphone,
    });
    return Object.values(parts).map(layer=>still?layer:reuseArtwork(layer,art)).join('');
  });
  const definitions=Array.from(art,([drawing,id])=>`<g id="piece${id}">${drawing}</g>`).join('');
  const markup=still?frames[0]:frames.map((drawing,i)=>{
    const times=i===0?[0,1/count]:i===count-1?[0,i/count]:[0,i/count,(i+1)/count];
    const values=i===0?'visible;hidden':i===count-1?'hidden;visible':'hidden;visible;hidden';
    return `<g visibility="${i?'hidden':'visible'}"><animate attributeName="visibility" calcMode="discrete" keyTimes="${times.join(';')}" values="${values}" dur="${cycle}s" repeatCount="indefinite"/>${drawing}</g>`;
  }).join('');
  return URL.createObjectURL(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 384 576"><defs>${definitions}</defs>${markup}</svg>`],{type:'image/svg+xml'}));
}

// Each top-level rig group can move independently while reusing its vector drawing.
function reuseArtwork(layer,art){
  let depth=0,start=0,transform='',result='';
  for(const tag of layer.matchAll(/<\/?g\b[^>]*>/g)){
    if(tag[0][1]!=='/'){
      if(depth++===0){
        start=tag.index+tag[0].length;
        transform=tag[0].match(/ transform="[^"]*"/)?.[0]??'';
      }
    }else if(--depth===0){
      const drawing=layer.slice(start,tag.index);
      if(!drawing)continue;
      if(!art.has(drawing))art.set(drawing,art.size);
      result+=`<use href="#piece${art.get(drawing)}"${transform}/>`;
    }
  }
  return result;
}

export function openWeekPlayback(root, scenes, playSound, afterClose) {
  if (!scenes?.length || root.querySelector('.week-cinema')) return;
  scenes = restoreTheaterCues(scenes);
  const dialog = document.createElement('dialog');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  dialog.className = 'week-cinema';
  dialog.setAttribute('aria-label','本週活動回放');
  dialog.innerHTML = `<header><small data-counter></small><strong data-title></strong></header>
    <div class="week-cue" hidden><b data-cue-code></b><strong data-cue-title></strong><span data-formation-name></span></div>
    <div class="week-stage-layout"><div class="week-stage"><div class="week-ensemble"></div><div class="week-marks"></div>
      <div class="week-audience" hidden aria-hidden="true"></div>
      <span data-beat></span><span data-track-label hidden></span><i class="week-mic-stand" hidden aria-hidden="true"></i></div>
      <section class="week-blocking" aria-label="成員站位" hidden>
        <h3>成員站位</h3><small>觀眾視角 · 每排由左至右</small><div data-position-rows></div>
      </section></div>
    <dl data-metrics></dl><button class="week-cast-group" data-group hidden></button><details><summary data-cast-label></summary><p data-cast></p></details>
    <footer><button type="button" data-prev>上一幕</button><button type="button" data-pause></button><button type="button" data-next>下一幕</button><button type="button" data-finish>查看週報</button></footer>`;
  root.append(dialog);
  dialog.showModal();
  const el = selector => dialog.querySelector(selector);
  let index = 0, group = 0, timer, playing = !reduced, actors, epoch = 0;
  let handoff, walking = false, audience, selectedId = '', mappedIndex = -1;
  const textures = new Map();
  const portraits = new Map();
  const pins = new Map();
  const crowd = el('.week-audience');
  for (let i=0;i<21;i++) {
    const light = document.createElement('i');
    light.style.setProperty('--lean',(i*19%38-19)+'deg');
    light.style.setProperty('--stick',(.48 + (i*3%7)*.075)+'rem');
    crowd.append(light);
  }
  function syncCalls() {
    for (const anim of crowd.getAnimations({subtree:true})) anim.currentTime = (audience?.currentTime ?? 0)*1000;
  }
  function position(img,i,n,beat) {
    const cols = n > 6 ? Math.ceil(n/2) : n;
    const row = Math.floor(i/cols), col = i%cols;
    const spread = beat === 'MC' ? .78 : beat === '謝幕' ? .88 : 1;
    img.style.left = (50 + (((col+.5)/cols)*88-44)*spread + (row ? 1.6 : 0)) + '%';
    img.style.bottom = (n > 6 && !row ? 36 : 2) + (beat === '全員走位' ? Math.abs(col-(cols-1)/2)*1.8 : 0) + '%';
    img.style.height = (n < 4 ? 84 : n < 7 ? 69 : row ? 53 : 43) + '%';
    img.style.zIndex = row + 1;
  }
  function armTimer() {
    clearTimeout(timer);
    const hold = scenes[index].cue?.kind === 'encore' ? 4600 : scenes[index].cue ? 4000 : 3400;
    if (playing && dialog.open && !document.hidden) timer = setTimeout(() => advance(1), hold);
  }
  function stopAudience() {
    audience?.removeEventListener('playing',syncCalls);
    audience?.pause();
    audience = null;
  }
  function finishHandoff() {
    clearTimeout(handoff);
    walking = false;
  }
  function advance(step) {
    if (index+step === scenes.length) {dialog.close();return;}
    const previous = scenes[index];
    stopAudience();
    finishHandoff();
    index = Math.max(0,index+step);
    group = 0;
    walking = playing && !reduced && scenes[index].cue?.kind === 'mc';
    if (walking) handoff = setTimeout(() => {walking = false; if (dialog.open) draw();}, 900);
    if (scenes[index].cue?.kind === 'encore' || scenes[index].title !== previous.title ||
        scenes[index].outfit !== previous.outfit || scenes[index].stage === '開場') sound();
    draw();
  }
  function highlight() {
    for (const [id,pin] of pins) {
      pin.classList.toggle('tracked',id === selectedId);
      portraits.get(id)?.classList.toggle('tracked',id === selectedId);
    }
    for (const button of el('[data-position-rows]').querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.member === selectedId));
    }
    const label = el('[data-track-label]');
    const tracked = pins.get(selectedId);
    label.hidden = !tracked;
    if (tracked) label.textContent = tracked.getAttribute('aria-label');
  }
  function drawBlocking(layout, cue) {
    el('.week-blocking').hidden = !layout;
    el('.week-cue').hidden = !layout;
    dialog.classList.toggle('has-blocking',!!layout);
    el('.week-mic-stand').hidden = !walking;
    if (layout) {
      el('[data-cue-code]').textContent = cue.code;
      const host = scenes[index].cast.find(m => m.id === cue.speakerId);
      el('[data-cue-title]').textContent = host ? host.name + (walking ? ' · 行前接咪' : ' · 主持 MC') : cue.title+(cue.songPart?.duet?' · '+cue.songPart.pair.map(id=>scenes[index].cast.find(m=>m.id===id)?.name).join('、')+'合唱':'');
      el('[data-formation-name]').textContent = cue.kind === 'encore' ? '歡呼 · 跟拍打 Call' : layout.name;
    }
    if (mappedIndex === index) return;
    mappedIndex = index;
    const section = el('[data-position-rows]');
    section.replaceChildren();
    const activeIds = new Set();
    for (const {row,places} of layout?.rows || []) {
      const heading = document.createElement('h4'), group = document.createElement('div');
      heading.textContent = row;
      group.className = 'week-row-names';
      for (const place of places) {
        activeIds.add(place.id);
        let pin = pins.get(place.id);
        if (!pin) {
          pin = document.createElement('button'); pin.type = 'button';
          el('.week-marks').append(pin); pins.set(place.id,pin);
        }
        pin.textContent = place.number;
        pin.dataset.pin = place.id;
        pin.style.left = place.x + '%';
        pin.style.bottom = (place.foot + place.height*.34) + '%';
        pin.setAttribute('aria-label',place.name + ' · ' + row + '左起第 ' + place.slot + ' 位');
        pin.classList.toggle('on-mic',place.id === cue.speakerId);
        const button = document.createElement('button'), number = document.createElement('b'), name = document.createElement('span');
        button.type = 'button';
        button.dataset.member = place.id;
        button.classList.toggle('on-mic',place.id === cue.speakerId);
        button.setAttribute('aria-label',row + '左起第 ' + place.slot + ' 位，' + place.name);
        number.textContent = place.number;
        name.textContent = place.name;
        button.append(number,name); group.append(button);
      }
      section.append(heading,group);
    }
    for (const [id,pin] of pins) if (!activeIds.has(id)) {pin.remove(); pins.delete(id);}
    if (!activeIds.has(selectedId)) selectedId = '';
    highlight();
  }
  function draw() {
    const scene = scenes[index];
    const beat = scene.stage || '工作現場';
    const layout = scene.cue && theaterBlocking(scene.cast,scene.cue);
    drawBlocking(layout,scene.cue);
    crowd.hidden = scene.cue?.kind !== 'encore';
    el('[data-counter]').textContent = (scene.date || '本週') + '　' + (index+1) + ' / ' + scenes.length;
    el('[data-title]').textContent = scene.title;
    el('[data-beat]').textContent = beat;
    const stage = el('.week-stage');
    stage.classList.toggle('is-paused',!playing);
    stage.style.backgroundImage = 'url("' + castBackdrop(scene.image) + '")';
    stage.dataset.formation = beat;
    const ensemble = el('.week-ensemble');
    const pages = scene.batchSize ? Math.ceil(scene.cast.length / scene.batchSize) : 1;
    const groupButton = el('[data-group]');
    groupButton.hidden = pages < 2;
    groupButton.textContent = '第 ' + (group+1) + ' / ' + pages + ' 組 · 看下一組';
    const framed = scene.batchSize ? scene.cast.slice(group*scene.batchSize,(group+1)*scene.batchSize) : scene.cast;
    const ids = new Set(framed.map(m => String(m.id)));
    for (const [id,img] of portraits) if (!ids.has(id)) {img.remove(); portraits.delete(id);}
    const staged = [...framed];
    const lead = scene.centerId || scene.speakerId;
    const centerIndex = lead == null ? -1 : staged.findIndex(person => person.id === lead);
    if (centerIndex >= 0) {
      const [center] = staged.splice(centerIndex,1);
      const frontCenter = scene.cast.length > 6 ? Math.ceil(scene.cast.length/2) + Math.floor((scene.cast.length-1)/4) : Math.floor(scene.cast.length/2);
      staged.splice(frontCenter,0,center);
    }
    const marks = new Map(layout?.rows.flatMap(row => row.places.map(place => [place.id,place])) || []);
    staged.forEach((person,i) => {
      const id = String(person.id);
      const model = actors?.get(id);
      if (!model) return;
      let img = portraits.get(id);
      if (!img) {
        img = document.createElement('img'); img.alt = person.name; img.dataset.actor = id;
        portraits.set(id,img); ensemble.append(img);
      }
      const speaking = scene.speakerId === id && !walking;
      const singing = scene.cue?.songPart?.duet && scene.cue.songPart.pair.includes(id);
      const approaching=walking && scene.speakerId===id;
      const role = scene.speakerId ? {...scene,action:speaking ? 'talk' : approaching?'mark':'idle',microphone:speaking} : singing ? {...scene,microphone:true} : scene;
      const key = [id,role.outfit,role.action,role.microphone,role.cue?.encore || role.stage === '安可',!playing].join('/');
      if (!textures.has(key)) textures.set(key,animatedCharacter(model,role,reduced || !playing));
      img.src = textures.get(key);
      const mark = marks.get(id);
      if (mark) {
        img.style.left = mark.x+'%'; img.style.bottom = mark.foot+'%';
        img.style.height = mark.height+'%'; img.style.zIndex = mark.layer;
        img.classList.toggle('tracked',id === selectedId);
      } else {position(img,i,framed.length,beat); img.classList.remove('tracked');}
      img.classList.toggle('on-mic',Boolean(speaking || singing));
      img.classList.toggle('walking-to-mic',walking && scene.speakerId === id);
    });
    el('[data-metrics]').replaceChildren(...scene.metrics.map(([name,value]) => {
      const div = document.createElement('div'),dt = document.createElement('dt'),dd = document.createElement('dd');
      dt.textContent = name; dd.textContent = value; div.append(dt,dd);return div;
    }));
    el('[data-cast-label]').textContent = '參與成員（'+scene.cast.length+' 人）';
    el('[data-cast]').textContent = scene.cast.map(m => m.name).join('、') + (scene.setlist?.length ? '　曲順：' + scene.setlist.join(' → ') : '');
    el('[data-pause]').textContent = playing ? '暫停' : '自動播放';
    el('[data-prev]').disabled = !index;
    el('[data-next]').textContent = index === scenes.length-1 ? '完成' : '下一幕';
    if (actors) armTimer();
  }
  function sound() {
    if (scenes[index].cue?.kind === 'encore') {
      audience = playSound('encore-audience');
      audience?.addEventListener('playing',syncCalls);
      return;
    }
    playSound(scenes[index].stage ? 'stage-call' : scenes[index].outfit === 'training' ? 'practice-count' : 'studio-slate');
  }
  const visibility = () => {
    if (document.hidden) audience?.pause();
    else if (playing && audience && !audience.ended) audience.play().catch(() => {});
    armTimer();
  };
  el('.week-stage-layout').onclick = event => {
    const button = event.target.closest('[data-member],[data-pin]');
    if (button) {
      const id = button.dataset.member || button.dataset.pin;
      selectedId = selectedId === id ? '' : id;
      highlight();
    }
  };
  document.addEventListener('visibilitychange',visibility);
  dialog.addEventListener('close',() => {
    epoch++; clearTimeout(timer); finishHandoff(); stopAudience(); document.removeEventListener('visibilitychange',visibility);
    for (const url of textures.values()) URL.revokeObjectURL(url);
    dialog.remove();
    afterClose?.();
    root.querySelector('[data-v2-action="replay-week"]')?.focus({preventScroll:true});
  },{once:true});
  el('[data-group]').onclick = () => {
    const scene = scenes[index];
    group = (group+1) % Math.ceil(scene.cast.length / scene.batchSize);
    draw();
  };
  el('[data-prev]').onclick = () => advance(-1);
  el('[data-next]').onclick = () => advance(1);
  el('[data-finish]').onclick = () => dialog.close();
  el('[data-pause]').onclick = () => {
    playing = !playing;
    if (!playing) {finishHandoff(); audience?.pause();}
    else if (audience && !audience.ended) audience.play().catch(() => {});
    draw();
  };
  draw(); sound();
  loadCast().then(data => {if (!epoch && dialog.isConnected) {actors=data;draw();}}).catch(() => {
    if (!epoch) {el('[data-counter]').append(' · 角色素材未能載入'); armTimer();}
  });
}
