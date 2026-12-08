import {unitSongs,unitLooks,matchesPerformer,chooseMemberLook} from './unitCatalogue.js';
import { actions, duration, reactions, sampleAvatar } from './avatarMotion.js';
import { outfits, drawAvatarBody, outfitAccessory, waveForeground } from './drawAvatarBody.js';
import { avatarParts, drawFace, headTransform, accessoryPlacement } from './avatarVector.js';
import { pitchedHead } from './avatarPitch.js';
import { stages, theaterLabels } from './theaterCatalogue.js';

const fetchJson=async name=>{
  const response=await fetch(new URL('../../assets/v3/avatars/'+name,import.meta.url));
  if(!response.ok)throw new Error(response.statusText);
  return response.json();
};
const buttons=(key,items)=>Object.entries(items).map(([value,label])=>`<button type="button" data-${key}="${value}" aria-pressed="false">${label}</button>`).join('');
export async function createAvatarStudio(root) {
  const [roster,heads]=await Promise.all(['roster.json','vector-heads.json'].map(fetchJson));
  const byId=new Map(heads.map(h=>[h.id,h]));
  const state={member:'1',reaction:'neutral',outfit:'handshake_tv',action:'idle',progress:0,accessory:true};
  const params=new URLSearchParams(location.search);
  if(byId.has(params.get('member')))state.member=params.get('member');
  if(Object.hasOwn(outfits,params.get('outfit')))state.outfit=params.get('outfit');
  if(Object.hasOwn(actions,params.get('action')))state.action=params.get('action');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let playing=!reduced.matches, frame=0, last=0, member, head;
  const groups=Map.groupBy(roster,m=>m.generation);
  root.innerHTML=`<section class="studio"><header><h1>成員造型室</h1><a href="?legacy=1">舊版分件參考</a></header>
    <div class="studio-grid"><div class="studio-stage"><svg data-character viewBox="0 0 384 576" role="img"></svg>
    <div class="studio-caption"><strong data-name></strong><span data-profile></span></div></div>
    <form class="studio-controls" onsubmit="return false">
    <label>成員<select data-member>${Array.from(groups,([g,ms])=>`<optgroup label="${g}">${ms.map(m=>`<option value="${m.id}">${m.name}</option>`).join('')}</optgroup>`).join('')}</select></label>
    <fieldset><legend>表情</legend>${buttons('reaction',reactions)}</fieldset>
    <fieldset><legend>動作</legend>${buttons('action',actions)}</fieldset>
    <fieldset><legend>服裝</legend>${buttons('outfit',Object.fromEntries(Object.entries(outfits).filter(([id])=>!theaterLabels[id]&&!unitLooks[id])))}
    <label class="studio-show-label">劇場公演<select data-show><option disabled value="">選擇公演</option>
    ${stages.map(({name,number})=>`<option value="${number}">${name}</option>`).join('')}</select></label>
    <div class="studio-wardrobe" role="region" aria-label="按公演及演出次序選衫" tabindex="0">
    ${stages.map(({name,looks})=>`<section><h2>${name}</h2>${looks.map(([id,section,songs,cut])=>`<button type="button" data-outfit="${id}" title="${songs}" aria-label="${theaterLabels[id]}" aria-pressed="false">${section} · ${cut}</button>`).join('')}</section>`).join('')}</div>
    <label class="studio-show-label">Unit、個人曲及前座<select data-unit-song><option value="">選擇歌曲</option>
    ${Array.from(Map.groupBy(unitSongs,s=>s.stage),([stage,songs])=>`<optgroup label="${stage}">${songs.map(s=>`<option value="${s.key}">${s.stage} · ${s.pos} ${s.label}</option>`).join('')}</optgroup>`).join('')}</select></label>
    <label class="studio-show-label">配色及剪裁<select data-unit-look disabled></select></label>
    <small data-unit-credit></small>
    <small data-unit-evidence hidden></small>
    <output data-costume-name></output>
    <label class="studio-accessory"><input type="checkbox" data-accessory> 配搭服裝頭飾</label></fieldset>
    <label>動作進度<input type="range" data-progress min="0" max="1000" step="1" value="0"></label>
    <button type="button" data-play></button>
    </form></div></section>`;
  const el=s=>root.querySelector(s), svg=el('[data-character]'), slider=el('[data-progress]'), play=el('[data-play]');
  const checkbox=el('[data-accessory]');
  const wardrobe=el('.studio-wardrobe'),showSelect=el('[data-show]');
  function showOutfit(id){
    const button=wardrobe.querySelector(`[data-outfit="${id}"]`);
    if(!button)return;
    const section=button.closest('section'), rect=wardrobe.getBoundingClientRect();
    wardrobe.scrollTop+=section.getBoundingClientRect().top-rect.top-wardrobe.clientTop;
    if(button.getBoundingClientRect().bottom>rect.bottom)wardrobe.scrollTop+=button.getBoundingClientRect().bottom-rect.bottom+4;
  }
  let currentBody='',currentFace='',currentPitch, nodes;
  function draw(rebuild=false) {
    if(rebuild) {
      member=roster.find(m=>m.id===state.member); head=byId.get(member.id);
      svg.innerHTML=Object.entries(avatarParts(member,head,state)).map(([k,v])=>`<g data-plane="${k}">${v}</g>`).join('');
      nodes={back:svg.querySelector('#hairBack'),front:svg.querySelector('#hairFront'),face:svg.querySelector('#head'),body:svg.querySelector('[data-plane="body"]'),accessory:svg.querySelector('#outfitHairAccessory'),wave:svg.querySelector('#wavingForearm')};
      currentBody='';currentFace='';currentPitch=undefined;
      el('[data-name]').textContent=member.name;
      el('[data-profile]').textContent=`${member.generation} · ${member.heightCm} cm`;
      svg.setAttribute('aria-label',[member.name,reactions[state.reaction],actions[state.action],outfits[state.outfit]].join('，'));
      el('[data-costume-name]').textContent=outfits[state.outfit];
      showSelect.value=String((unitLooks[state.outfit]?.song.pre?undefined:unitLooks[state.outfit]?.song.show)??stages.find(stage=>stage.looks.some(([id])=>id===state.outfit))?.number??'');
      const look=unitLooks[state.outfit],songs=el('[data-unit-song]'),variants=el('[data-unit-look]');
      songs.value=look?.song.key??'';
      variants.disabled=!look;
      variants.innerHTML=look?look.song.looks.map(id=>`<option value="${id}">${unitLooks[id].label}${unitLooks[id].people.length?' · '+unitLooks[id].people.join('／'):''}</option>`).join(''):'';
      variants.value=state.outfit;
      const relation=look&&matchesPerformer(look,member.name)?'本人有此款記錄':look&&matchesPerformer(look,member.name,true)?'按同一演出位配搭':'試穿';
      el('[data-unit-credit]').textContent=look?relation+' · '+(look.people.length?'此款演出記錄 '+look.people.join('／'):'參考場次 '+look.song.cast+'（個別配色待核）')+(look.song.pre?' · 有記錄公演 '+look.song.appearances.join('／'):''):'';
      const evidence=el('[data-unit-evidence]');
      evidence.hidden=!look?.evidence;
      evidence.replaceChildren();
      if(look?.evidence){
        evidence.append(look.evidence.note);
        for(const [label,url] of look.evidence.refs){
          const link=document.createElement('a');
          link.href=url;link.textContent=label;link.target='_blank';link.rel='noopener noreferrer';
          evidence.append(' · ',link);
        }
      }
      checkbox.disabled=!outfitAccessory(state.outfit,member);
      checkbox.checked=state.accessory&&!checkbox.disabled;
      root.querySelectorAll('[data-reaction],[data-outfit],[data-action]').forEach(b=>{
        const [k,v]=Object.entries(b.dataset)[0];b.setAttribute('aria-pressed',String(state[k]===v));
      });
    }
    const b=sampleAvatar({...state,heightScale:member.heightScale}),tx=headTransform(head,b);
    for(const node of [nodes.back,nodes.front,nodes.face,nodes.accessory])node.setAttribute('transform',tx);
    const bodyKey=[state.progress,state.ambientPhase].join('/');
    if(currentBody!==bodyKey){nodes.body.innerHTML=drawAvatarBody(b,state.outfit,head.skin,member);nodes.wave.innerHTML=waveForeground(b,state.outfit,head.skin,member);currentBody=bodyKey;}
    if(currentPitch!==b.pitch) {
      const pose=pitchedHead(head,b.pitch);
      const paths=[pose.silhouette,pose.fringe,...pose.planes.map(p=>p[1]),pose.front,...pose.frontPlanes.map(p=>p[1])];
      [...nodes.back.querySelectorAll('path'),...nodes.front.querySelectorAll('path')].forEach((p,i)=>p.setAttribute('d',paths[i]));
      nodes.accessory.firstElementChild?.setAttribute('transform',accessoryPlacement(state.outfit,head,b.pitch,member));
      currentPitch=b.pitch;
    }
    const faceKey=[b.blink,b.talk,b.viseme,b.pitch].join('/');
    if(currentFace!==faceKey){nodes.face.innerHTML=drawFace(member,head,b,state.reaction);currentFace=faceKey;}
    slider.value=String(Math.round(state.progress*1000));
    play.textContent=playing?'暫停':'播放';
  }
  function tick(now) {
    if(!playing)return;
    if(now-last>=1000/30) {
      if(last){
        state.progress=(state.progress+(now-last)/duration[state.action])%1;
        state.ambientPhase=((state.ambientPhase??0)+(now-last)/duration.idle)%1;
      }
      last=now;draw();
    }
    frame=requestAnimationFrame(tick);
  }
  function setPlaying(value) {
    cancelAnimationFrame(frame);playing=value;last=0;draw();
    if(playing)frame=requestAnimationFrame(tick);
  }
  function select(key,value) {
    const choices={reaction:reactions,outfit:outfits,action:actions};
    if(key==='member'?!byId.has(value):!Object.hasOwn(choices[key]??{},value))return;
    state[key]=value; state.progress=0; last=0;
    if(key==='member'&&unitLooks[state.outfit]){
      state.outfit=chooseMemberLook(unitLooks[state.outfit].song,roster.find(m=>m.id===value).name,state.outfit);
    }
    if(key==='member')el('[data-member]').value=value;
    if(key==='action' && reduced.matches)state.progress=.5;
    draw(true);
  }
  root.addEventListener('click',event=>{
    const b=event.target.closest('button'); if(!b)return;
    if(b===play){setPlaying(!playing);return;}
    for(const k of ['reaction','action','outfit'])if(b.dataset[k]) select(k,b.dataset[k]);
  });
  el('[data-member]').addEventListener('change',e=>select('member',e.target.value));
  el('[data-unit-song]').addEventListener('change',e=>{
    const song=unitSongs.find(s=>s.key===e.target.value);
    if(song)select('outfit',chooseMemberLook(song,member.name,state.outfit));
    else select('outfit','training');
  });
  el('[data-unit-look]').addEventListener('change',e=>select('outfit',e.target.value));
  showSelect.addEventListener('change',()=>{
    const id=stages.find(stage=>String(stage.number)===showSelect.value).looks[0][0];
    select('outfit',id);showOutfit(id);
  });
  showOutfit(state.outfit);
  checkbox.addEventListener('change',()=>{state.accessory=checkbox.checked;draw(true);});
  function seek(progress){state.progress=Math.max(0,Math.min(1,Number(progress)||0));state.ambientPhase=state.progress;setPlaying(false);}
  slider.addEventListener('input',()=>seek(Number(slider.value)/1000));
  reduced.addEventListener('change',()=>{if(reduced.matches)setPlaying(false);});
  el('[data-member]').value=state.member;
  draw(true);setPlaying(playing);
  return {select,seek,setPlaying,getState:()=>({...state,playing})};
}
