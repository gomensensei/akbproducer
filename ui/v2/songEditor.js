import {bookingOrder,bookableSongs,partCredit,validateSongParts} from '../../engine/songParts.js';

export function songEditor(plan,brief,pin,esc,chosen) {
  const slot=brief.weekProgram.find(s=>s.date===plan.liveDate);
  if (!slot) return '';
  const order=bookingOrder(plan,slot),songs=bookableSongs(order);
  const current=songs.find(c=>c.step===Number(chosen)) ?? songs[0];
  const parts=plan.parts ?? [],part=parts.find(p=>p.step===current?.step);
  const roster=brief.focusMembers,busy=brief.liveUnavailable[plan.liveDate] ?? [];
  const pair=part?.pair ?? pin?.pair.map(p=>p.id) ?? plan.liveCast;
  const option=(key,label,selected=false,disabled=false)=>'<option value="'+esc(String(key))+'" '+(selected?'selected ':'')+(disabled?'disabled':'')+'>'+esc(label)+'</option>';
  const select=(i)=>'<label class="v2-field">第'+(i?'二':'一')+'位成員<select data-song-person="'+i+'">'+option('','揀成員')+roster.map(m=>option(m.id,m.label+(busy.includes(m.id)?' · 當日未能出演':''),m.id===pair[i],busy.includes(m.id))).join('')+'</select></label>';
  const name=id=>roster.find(m=>m.id===id)?.label ?? id;
  return '<h3>雙人合唱同帶排副歌</h3><details><summary>查看本場完整曲順</summary><ol>'+order.split('\n').filter(Boolean).map(l=>'<li>'+esc(l)+'</li>').join('')+'</ol></details>'+
    (songs.length?'<label class="v2-field">本場歌曲<select data-song-choice>'+songs.map(c=>option(c.step,c.code+' · '+c.title,c.step===current.step)).join('')+'</select></label>'+
    select(0)+select(1)+'<label class="v2-field"><span><input type="checkbox" data-song-duet '+(!part||part.duet?'checked':'')+'> 兩人合唱</span></label>'+
    '<label class="v2-field">副歌排練<select data-song-lead>'+option('','照原定排練')+option('0','第一位帶第二位',!!part?.lead&&part.lead===pair[0])+option('1','第二位帶第一位',!!part?.lead&&part.lead===pair[1])+'</select></label>'+
    '<button type="button" data-v2-action="set-song-part" class="v2-secondary-button">記低呢首歌嘅分工</button>':'<p>請先喺曲順表加入一首歌。</p>')+
    '<p role="status" data-song-status></p>'+parts.map(p=>'<p>'+esc('《'+p.title+'》'+partCredit(p,name))+' <button type="button" data-v2-action="remove-song-part" data-step="'+p.step+'">移除分工</button></p>').join('');
}

export function applySongPart(plan,brief,editor) {
  const slot=brief.weekProgram.find(s=>s.date===plan.liveDate),order=bookingOrder(plan,slot);
  const step=Number(editor.querySelector('[data-song-choice]').value);
  const song=bookableSongs(order).find(c=>c.step===step);
  if(!song)throw Error('請重新揀本場歌曲。');
  const pair=[...editor.querySelectorAll('[data-song-person]')].map(el=>el.value);
  const busy=brief.liveUnavailable[plan.liveDate] ?? [];
  if(!pair.every(id=>brief.focusMembers.some(m=>m.id===id)&&!busy.includes(id)))throw Error('請揀兩位當日可出演嘅成員。');
  const cast=[...new Set([...plan.liveCast,...pair])];
  if(cast.length>plan.liveSize)throw Error('陣容已滿，請先騰出位置。');
  const lead=editor.querySelector('[data-song-lead]').value;
  const part={step,title:song.title,pair,duet:editor.querySelector('[data-song-duet]').checked,lead:lead===''?'':pair[Number(lead)]};
  const parts=[...(plan.parts ?? []).filter(p=>p.step!==step),part].sort((a,b)=>a.step-b.step);
  validateSongParts(parts,order,cast);
  Object.assign(plan,{parts,liveCast:cast});
}
