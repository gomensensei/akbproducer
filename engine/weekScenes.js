import { settledTheaterProgram, stageScene } from './theaterCues.js';

// Snapshots belong to the settled week; replays never advance the simulation.
export function weekScenes(draft, state, training, result, trainingGroup = []) {
  const tick = draft.state.meta.tick;
  const start = draft.state.meta.date;
  const calendar = new Map(state.schedules.calendar.map(entry => [entry.id, entry]));
  const scenes = [];
  function add(date, title, image, outfit, action, members, metrics, stage = '') {
    scenes.push({date, title, image, outfit, action, stage, metrics,
      cast: members.map(id => ({id, name: state.members.byId[id]?.profile?.name_ja || draft.state.members.byId[id]?.profile?.name_ja || id}))});
  }
  add(start, draft.activity.label, '26-rehearsal-formation', 'training', 'mark', [draft.plan.memberId],
    [['訓練經驗',training.totalExpGain],['週末體力',Math.round(state.members.byId[draft.plan.memberId].status.stamina)]]);
  if (trainingGroup.length) {
    const exp = trainingGroup.reduce((sum,member) => sum + member.totalExpGain,0);
    add(start,'排練室 · 隊員訓練','26-rehearsal-formation','training','mark',trainingGroup.map(member => member.memberId),
      [['參訓',trainingGroup.length + ' 人'],['合計經驗',Number(exp.toFixed(2))]]);
    scenes.at(-1).batchSize = 6;
  }
  const shows = state.records.liveHistory.filter(show => show.tick === tick);
  const feature = shows.find(show => show.eventId.startsWith('v2_full_week_live_') && show.status !== 'cancelled')
    ?? shows.find(show => show.status !== 'cancelled');
  for (const show of shows) {
    const ids = show.status === 'cancelled' ? [] : show.performerIds ?? calendar.get(show.eventId)?.memberIds ?? [];
    const metrics = [['出演',ids.length + ' 人'],['入場',show.attendance + ' 人'],['公演評分',show.quality]];
    const booked = show.eventId.startsWith('v2_full_week_live_');
    if (show.status !== 'cancelled' && (feature === show || booked || show.setlist || calendar.get(show.eventId)?.metadata?.voiceMcId)) {
      const house = state.records.liveAttendance.find(row => row.eventId === show.eventId);
      const mc = state.records.liveIncidents.find(row => row.eventId === show.eventId && row.type === 'mc_slip');
      const cue = {backstage_leak:'後台話題引起議論', viral_clip:'MC 片段廣傳', cold_silence:'場內一時靜下來'}[mc?.outcome];
      const beatMetrics = {opening:metrics.slice(0,2), song:[metrics[2]],
        mc:cue ? [['現場反應',cue]] : [['台上成員',ids.length + ' 人']],
        encore:house ? [['觀眾席',house.attendance + ' / ' + house.capacity + ' 人']] : [metrics[1]], bow:metrics};
      const {cast,cues}=settledTheaterProgram(state,{...show,performerIds:ids},draft.state);
      const base = {date:show.dateKey, title:show.title, image:'34-theater-stage-left', cast};
      for (const beat of cues) scenes.push(stageScene(base,beat,beatMetrics[beat.kind]));
    } else {
      add(show.dateKey,show.title,'34-theater-stage-left','theater','wave',ids,metrics,show.status === 'cancelled' ? '取消' : '演出');
      if ([8,16].includes(ids.length)) scenes.at(-1).cue = {kind:'summary', title:'全員登台', code:'LIVE', step:0};
    }
  }
  for (const job of state.records.jobHistory.filter(row => row.tick === tick)) {
    const format = (job.formatKey || job.expectationTag || job.subtype || '').toLowerCase();
    const magazine = format.includes('magazine');
    const broadcast = job.source === 'externalInvite';
    add(job.dateKey,job.title,magazine ? '17-entertainment-feature' : broadcast ? '19-variety-news-gallery' : '16-official-social',
      broadcast && !magazine ? 'concert_music' : 'handshake_tv',magazine ? 'pose' : 'talk',
      calendar.get(job.eventId)?.memberIds ?? [],[['參與',job.participantCount + ' 人'],['工作評分',job.quality],
        ...(job.revenueBooked ? [['工作收入','¥' + Math.round(job.revenueBooked).toLocaleString('ja-JP')]] : [])]);
  }
  const single = result.recap.find(row => row.activity === '單曲企劃' && row.text.includes('本週完成'));
  if (single) {
    const mv = single.text.includes('完成MV');
    const cast = single.performers.map(m => m.id);
    const center = single.performers.find(m => m.isCenter);
    add('', single.label + ' · ' + (single.text.match(/本週完成([^。]+)/)?.[1] || '單曲製作'),
      mv ? '06-mv-classroom-set' : '12-senbatsu-wide', mv ? 'mv_sukiish' : 'concert_music', mv ? 'chorus' : 'talk',
      cast,[['選拔',cast.length + ' 人'],['C 位',center?.name || '—']]);
    scenes.at(-1).centerId = center?.id;
  }
  return scenes.sort((a,b) => (a.date || '9999').localeCompare(b.date || '9999'));
}
