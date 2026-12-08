import {standardSetlist} from '../../engine/standardSetlist.js';
import {eveningBill} from '../../engine/theaterProgram.js';
const tasks={stage:'一齊上台',song:'雙人合唱或帶排副歌',mc:'輪流接咪',film:'個人拍攝',single:'單曲選拔',rest:'預留休息',margin:'飯盒稿交稿'};

export function followPlanner(saved,brief,plan,task,esc) {
  if (!saved) return '';
  const {pair,wish}=saved;
  const choices=Object.entries(tasks).filter(([key])=>key!=='margin'||pair.every(p=>brief.margin?.pair.some(m=>m.id===p.id)));
  const role=['mc','film','rest'].includes(task);
  const stage=['mc','stage','song'].includes(task);
  const option=(value,label,selected=false)=>'<option value="'+esc(value)+'" '+(selected?'selected':'')+'>'+esc(label)+'</option>';
  const available=pair.filter(p=>brief.focusMembers.some(m=>m.id===p.id));
  const dates=brief.weekProgram.filter(day=>!plan.savedShows?.some(s=>s.liveDate===day.date));
  const showOption=day=>{
    const busy=brief.liveUnavailable[day.date] ?? brief.liveAssignments[day.date] ?? [];
    const clash=pair.filter(p=>busy.includes(p.id));
    return option(day.date,day.date+' · '+day.title+' · '+day.size+'人'+
      (clash.length?' · '+clash.map(p=>p.name).join('、')+'未能出演':''),day.date===plan.liveDate);
  };
  const singleBlocked=task==='single' && (brief.singleProject || ['booked','selection'].includes(brief.lastSlot?.story?.status));
  return '<section class="v2-journal-highlight" data-follow-planner><h2>'+pair.map(p=>esc(p.name)).join(' × ')+'</h2><p>'+esc(wish)+'</p>'+
    '<label class="v2-field">今週想點安排？<select data-follow-task>'+option('','揀一項安排')+choices.map(([key,label])=>option(key,label,key===task)).join('')+'</select></label>'+
    (role?'<label class="v2-field">'+({mc:'邊位先接咪？',film:'邊位做拍攝主角？',rest:'邊位休息？'}[task])+'<select data-follow-person>'+available.map(p=>option(p.id,p.name,p.id===plan.focusMemberId)).join('')+'</select></label>':'')+
    (stage?'<label class="v2-field">公演場次<select data-follow-date>'+dates.map(showOption).join('')+'</select></label>':'')+
    (task==='film'?'<label class="v2-field">個人節目<select data-follow-format>'+['YouTube','TikTok'].map(f=>option(f,f,plan.content===f)).join('')+'</select></label>':'')+
    (task==='rest'?'<label class="v2-field">休息時間<select data-follow-rest>'+option('rest','半日休息')+option('full-rest','全日休養',plan.supportActionId==='full-rest')+'</select></label>':'')+
    (task==='single'?'<label class="v2-field">加入選拔<select data-follow-selection>'+option('both','兩位都入選')+pair.map(p=>option(p.id,p.name)).join('')+'</select></label>':'')+
    (singleBlocked?'<p>本週已有單曲製作或選拔安排，新企劃暫未開放。</p>':'')+
    (task?'<button type="button" class="v2-secondary-button" data-v2-action="apply-follow-task" '+(singleBlocked?'disabled':'')+'>'+ (task==='margin'?'打開交稿安排':'加入本週草稿')+'</button>':'')+
    '<p role="status" data-follow-status></p></section>';
}

// Merge only the requested action. Conflicting edits leave the existing draft intact.
export function addFollowTask(pair,brief,plan,{task,person,date,format,rest,selection}) {
  const ids=pair.map(p=>p.id);
  const active=id=>brief.focusMembers.some(m=>m.id===id);
  if (task==='stage'||task==='mc'||task==='song') {
    const slot=brief.weekProgram.find(s=>s.date===date);
    if (!slot || plan.savedShows?.some(s=>s.liveDate===date) || plan.liveDate && plan.liveDate!==date)
      throw Error('請先保留或修改草稿入面嗰場，再揀另一日。');
    const busy=brief.liveUnavailable[date] ?? brief.liveAssignments[date] ?? [];
    const blocked=pair.filter(p=>!active(p.id)||busy.includes(p.id));
    if (blocked.length) throw Error(blocked.map(p=>p.name).join('、')+'當日未能出演，請揀另一場。');
    const size=plan.liveDate?plan.liveSize:slot.size;
    const cast=[...new Set([...plan.liveCast,...ids])];
    if (cast.length>size) throw Error('陣容已滿，請先騰出位置。');
    let setlist=plan.setlist || '';
    if (task==='mc') {
      if (!ids.includes(person)) throw Error('請揀先接咪嘅成員。');
      const cues=[pair.find(p=>p.id===person),pair.find(p=>p.id!==person)].map(p=>'MC：'+p.name).join('\n');
      if (!setlist.trim() && slot.title) setlist=standardSetlist(eveningBill(slot,size));
      const lines=setlist.trimEnd().split('\n');
      if (plan.followMcBlock?.date===date && lines.slice(-2).join('\n')===plan.followMcBlock.cues) lines.splice(-2);
      if (lines.slice(-2).join('\n')!==cues) lines.push(cues);
      setlist=lines.join('\n').trim();
      if (setlist.length>600) throw Error('曲順表位置不足，請先縮短再加入兩段 MC。');
      plan.followMcBlock={date,cues};
    }
    Object.assign(plan,{liveDate:date,liveSize:size,liveCast:cast,setlist});
    return ['安排劇場公演',task==='song'?'[data-song-choice]':'[data-live-picker]','已加入兩位。'+(size>cast.length?'仲要補 '+(size-cast.length)+' 位出演成員。':'陣容已齊。')+(task==='mc'?'可以喺曲順表加入歌曲或調動接咪次序。':'')];
  }
  if (task==='single') {
    if (brief.singleProject || ['selection','booked'].includes(brief.lastSlot?.story?.status)) throw Error('本週未能開新單曲。');
    const pick=selection==='both'?ids:[selection];
    if (!pick.every(id=>ids.includes(id)&&brief.singleMembers.some(m=>m.id===id))) throw Error('所揀成員未符合本週選拔資格。');
    const cast=[...new Set([...plan.singleCast,...pick])];
    if(cast.length>24) throw Error('選拔已滿，請先騰出位置。');
    plan.singleCast=cast;
    return ['開單曲企劃','[data-v2-single-title]','已加到選拔草稿。'+(cast.length<5?'最少仲要補 '+(5-cast.length)+' 人。':'')+'可以再揀 C 位。'];
  }
  if(task==='margin' && ids.every(id=>brief.margin?.pair.some(p=>p.id===id)))
    return ['', '[data-v2-plan-field="marginChoice"]','請揀今次交稿方法。'];
  if (!['film','rest'].includes(task)||!ids.includes(person)||!active(person)) throw Error('請揀本週可安排嘅成員。');
  if (plan.focusMemberId && plan.focusMemberId!==person && (task==='rest'&&plan.content || task==='film'&&['rest','full-rest'].includes(plan.supportActionId)))
    throw Error('拍攝同休息會用到焦點成員。請先喺週計劃調整原有安排，再轉人。');
  if (plan.focusMemberId!==person) plan.restDay='';
  plan.focusMemberId=person;
  if (task==='rest') {
    plan.supportActionId=rest==='full-rest'?'full-rest':'rest';
    return ['', '[data-v2-plan-field="restDay"]','已預留休息，可以再揀日期。'];
  }
  plan.contentLead='';
  plan.content=format==='TikTok'?'TikTok':'YouTube';
  return ['安排官方頻道拍攝','[data-v2-content]','已指定個人節目同主角。'];
}

export function followWeekCard(report,settled,esc,episode) {
  if (!report) return '';
  const chapters=(episode?.scenes ?? []).map((scene,index)=>({scene,index})).filter(({scene})=>
    report.ids?.every(id=>scene.lines?.some(line=>line.id===id)));
  return '<section class="v2-journal-highlight" data-follow-week><h2>'+esc(report.names.join(' × '))+'</h2><p>我想幫佢哋做　'+esc(report.wish)+'</p><strong>'+
    (settled?'今週實際結果':'按目前安排預計')+'</strong><ul>'+report.rows.map(row=>'<li>'+esc(row)+'</li>').join('')+'</ul>'+
    chapters.map(({scene,index})=>'<button type="button" class="v2-secondary-button" data-v2-action="follow-scene" data-index="'+index+'">重睇兩人對白 · '+esc(scene.title)+'</button>').join('')+'</section>';
}
