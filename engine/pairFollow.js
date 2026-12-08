import {partCredit} from './songParts.js';
import {isPlayerTheaterShow} from './storyWeeks.js';
import {settledTheaterProgram} from './theaterCues.js';
import {nextPinnedOpening} from './sharedCastSchedule.js';

export const followName = member => member?.profile?.name_zh_hk || member?.profile?.name_ja || member?.id;

export function followWeekReport(draft,state,describeAbsence,recap) {
  const saved=draft.state.records.pairFollow;
  if (!saved) return;
  const {pair,wish}=saved,rows=[];
  const focus=pair.find(p=>p.id===draft.plan.memberId);
  if (focus) rows.push(focus.name+' · '+draft.activity.label+' · '+(draft.restDate?draft.restDate+' ':'')+draft.support.label);
  for (const booking of draft.bookings) {
    const show=state.records.liveHistory.findLast(s=>s.tick===draft.state.meta.tick &&
      s.dateKey===booking.liveDate && s.eventId?.startsWith('v2_full_week_live_'));
    const requested=pair.filter(p=>booking.liveCast.includes(p.id));
    if (!requested.length) continue;
    const cues=show?settledTheaterProgram(state,show,draft.state).cues:[];
    const mics=cues.filter(c=>c.kind==='mc' && c.title!=='MC' && pair.some(p=>p.id===c.speakerId)).map(c=>pair.find(p=>p.id===c.speakerId).name);
    if (show?.status==='cancelled') {
      rows.push(booking.liveDate+' · 場次取消，'+requested.map(p=>p.name).join('、')+'未能出演。'+
        (Number.isInteger(show.blockedCount) && Number.isInteger(show.minimumCast)?'原訂 '+booking.liveCast.length+' 人，'+show.blockedCount+' 人未能出演，最少要 '+show.minimumCast+' 人開場。':''));
    } else {
      rows.push(booking.liveDate+' · '+requested.map(p=>p.name+(!show?'未有紀錄':show.performerIds.includes(p.id)?'出演':'缺席')).join('、')+
        (show && mics.length?' · 接咪：'+mics.join(' → '):''));
    }
    for (const part of show?.songParts ?? []) if (pair.some(p=>part.pair.includes(p.id))) rows.push('《'+part.title+'》'+partCredit(part,id=>followName(state.members.byId[id]))+(part.performed?'':'（未能同台完成）'));
    const reasons=show && state.schedules.calendar.find(e=>e.id===show.eventId)?.liveSettlement?.blockedReasonsByMember;
    for (const p of requested) if (reasons?.[p.id]?.length) rows.push(p.name+' · '+describeAbsence(reasons[p.id],show.status));
  }
  if (draft.plan.content && pair.some(p=>p.id===draft.lead.id)) {
    const job=state.records.jobHistory.findLast(j=>j.tick===draft.state.meta.tick && j.eventId?.startsWith('v2_full_week_content_'));
    rows.push(followName(draft.lead)+' · '+draft.plan.content+' · '+draft.jobDate+' · '+({completed:'完成拍攝',partial:'部分完成',cancelled:'取消拍攝'}[job?.status] ?? '未有拍攝紀錄'));
  }
  const single=recap.find(row=>row.activity==='單曲企劃');
  if (single) {
    for (const p of pair) {
      const credit=single.performers.find(m=>m.id===p.id);
      if (credit) rows.push(p.name+' · 《'+single.label+'》選拔'+(credit.isCenter?' · C 位':'')+' · '+single.text);
    }
  }
  if (draft.plan.marginChoice && pair.every(p=>draft.state.records.marginStory?.pair.some(m=>m.id===p.id))) {
    rows.push('飯盒稿交稿 · '+({pair:'合讀，互接尾句',mic:'個人口述',keep:'封存原稿',post:'寄畀本人'}[draft.plan.marginChoice]));
  }
  return {ids:pair.map(p=>p.id),names:pair.map(p=>p.name),wish,rows:rows.length?rows:['今週未有呢對成員嘅焦點練習、休息、拍攝、自訂公演、選拔或交稿安排。']};
}

export function makePairFollow(state,ids,intent) {
  if (!Array.isArray(ids) || ids.length!==2 || ids[0]===ids[1] ||
      !ids.every(id=>state.members.allIds.includes(id))) throw Error('請揀兩位唔同嘅在籍成員。');
  const wish=String(intent ?? '').trim();
  if (!wish || wish.length>160) throw Error('請用 1 至 160 字寫低你想幫佢哋做咩。');
  return {pair:ids.map(id=>({id,name:followName(state.members.byId[id])})),wish};
}

export function followReceipts(state,pair) {
  const week=state.meta.tick,rows=[],rec=state.records;
  const names=ids=>pair.filter(p=>ids?.includes(p.id)).map(p=>p.name).join('、');
  for (const p of pair) {
    const focus=rec.careerArchive?.focus?.[p.id];
    if (focus?.lastWeek===week) rows.push(p.name+' · '+focus.lastDecision);
  }
  for (const job of rec.jobHistory ?? []) {
    const who=names(job.memberIds);
    if (job.tick===week-1 && who && job.status==='completed') rows.push(who+'完成《'+job.title+'》。');
  }
  for (const show of rec.liveHistory ?? []) {
    const who=names(show.performerIds);
    if (show.tick!==week-1 || !who || !isPlayerTheaterShow(show)) continue;
    const hosts=[...new Set(settledTheaterProgram(state,show).cues.filter(c=>c.kind==='mc' && c.title!=='MC').map(c=>pair.find(p=>p.id===c.speakerId)?.name).filter(Boolean))].join(' → ');
    rows.push(who+'實際出演《'+show.title+'》（'+show.dateKey+'）'+(hosts?'，'+hosts+'接咪':'')+'。');
    for (const part of show.songParts ?? []) if (part.performed && pair.some(p=>part.pair.includes(p.id)))
      rows.push('《'+part.title+'》'+partCredit(part,id=>followName(state.members.byId[id]) ?? id)+'。');
  }
  for (const release of rec.singleHistory ?? []) {
    const who=names(release.senbatsuIds);
    if (release.settledAtTick===week-1 && who) rows.push(who+'入選已發行單曲《'+release.title+'》。');
  }
  const book=rec.marginStory;
  if (pair.every(p=>book?.pair?.some(m=>m.id===p.id))) {
    const labels={pair:'合讀，互相接尾句',post:'寄畀本人慢慢改',keep:'將原稿封好',mic:'另錄個人口述'};
    for (const choice of Object.values(book.choices ?? {})) if(choice.week===week)
      rows.push('飯盒稿已記低交稿安排：'+labels[choice.kind]+'。');
  }
  return [...new Set(rows)];
}

export function followAppointment(state,pair) {
  const rec=state.records;
  if (!pair.every(p=>state.members.allIds.includes(p.id))) return '成員已離隊，未有下一幕日期。';
  const latest=new Map(),cast=new Map();
  for (const ep of rec.weeklyEpisodes ?? []) for (const scene of ep.scenes) {
    const id=scene.ensemble?.id;
    if (!id) continue;
    latest.set(id,scene);
    const members=scene.memory?.pair ?? (id==='lunch-margin'?rec.marginStory?.pair:undefined);
    if (members) cast.set(id,members.map(m=>m.id ?? m));
    else if(!cast.has(id)) cast.set(id,(scene.lines ?? []).map(l=>l.id).filter(Boolean));
  }
  const upcoming=[];
  if(pair.every((p,i)=>rec.pairFollow?.pair?.[i]?.id===p.id)){
    const previous=[...latest.values()].filter(s=>s.sharedSchedule?.leadId===pair[0].id &&
      s.sharedSchedule.partnerId===pair[1].id).sort((a,b)=>b.chapterWeek-a.chapterWeek)[0];
    const week=nextPinnedOpening(state.meta.maxWeeks,state.meta.tick+1,previous);
    if(week) upcoming.push({week,text:'第 '+week+' 週 · '+pair[0].name+'嘅新故事，拍檔係'+pair[1].name+'。'});
  }
  const slot=rec.lastSlotStory;
  if (slot?.status==='booked' && pair.every(p=>[slot.juniorId,slot.incumbentId].includes(p.id))) {
    const week=slot.openingWeek+1;
    if (week>state.meta.tick) upcoming.push({week,text:'第 '+week+' 週 ·《最後一個選拔位》'});
  }
  for (const [id,scene] of latest) {
    if (!pair.every(p=>cast.get(id)?.includes(p.id)) || !scene.journalHint || scene.memory?.ended) continue;
    // Legacy scenes store the appointment in their diary hint alongside player-named songs.
    const hint=scene.journalHint.replace(/《[^》]*》/g,'');
    const dates=[...hint.matchAll(/第\s*(\d+)\s*週(起)?/g)].filter(m=>Number(m[1])>state.meta.tick);
    if (dates.length) {
      const response={'member-arc-1':'新單曲發行','member-arc-3':'兩人同場唱返嗰首歌','member-arc-5':'其中一人完成個人拍攝'}[id];
      const pending=response && scene.ensemble.part===2 &&
        !rec.weeklyEpisodes.some(e=>e.scenes.some(s=>s.memberReturn===scene.memory?.pair?.[0]?.id && s.memberReturn && !s.coverStillSealed));
      upcoming.push({week:Number(dates[0][1]),text:'第 '+dates[0][1]+' 週'+(dates[0][2]||'')+' ·《'+scene.ensemble.title+'》'+(pending?'。之前如果'+response+'，當週散場就會有回應。':'')});
    }
  }
  upcoming.sort((a,b)=>a.week-b.week);
  return upcoming[0]?.text ?? '暫時未有已約定嘅下一幕日期。';
}
