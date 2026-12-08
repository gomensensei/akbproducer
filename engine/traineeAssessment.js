export function nominatedMember(state) {
  return state.members.allIds.map(id => state.members.byId[id]).find(member =>
    member.profile.generation === '20期生' && member.profile.status !== 'graduated' &&
    !state.records.graduatedMembers?.some(entry => entry.memberId === member.id));
}

export function assessmentBrief(state) {
  const story = state.records.traineeAssessment;
  if (story) {
    if (!story.closed || state.records.graduatedMembers?.some(row => row.memberId === story.memberId)) return null;
    // Saves from the first release ended at the captain's assessment.
    const phase = story.phase ?? (story.appeared ? 'candidate' : 'encore');
    return ['candidate', 'encore'].includes(phase) ? { phase, name: story.name } : null;
  }
  const member = nominatedMember(state);
  if (!member) return null;
  return { name: member.profile.name_ja, stamina: Math.round(member.status.stamina), fatigue: Math.round(member.status.fatigue) };
}

// The staff rota has been generated, but the normal schedule and live resolvers
// have not yet checked availability or settled attendance.
export function castAssessmentShow(state, choice) {
  if (!['perform', 'recast', 'encore'].includes(choice)) return null;
  const member = choice === 'encore' ? state.members.byId[state.records.traineeAssessment.memberId] : nominatedMember(state);
  if (!member) throw Error('考察名單已改變，請重新預覽。');
  const show = state.schedules.inbox.find(entry => entry.source === 'storyMode:autoTheater' &&
    entry.metadata?.storyWeek === state.meta.tick + 1 && (entry.metadata?.theaterRole === '研究生輪替公演' || entry.title.startsWith('研究生輪替公演')));
  if (!show) throw Error('本週未有研究生輪替公演，請稍後點名。');
  if (show.id.startsWith('v2_full_week_live_')) {
    const included = show.memberIds.includes(member.id);
    if (included !== (choice !== 'recast')) throw Error('呢場自訂出演名單同考察安排唔一致，請先修改名單。');
  }
  const others = show.memberIds.filter(id => id !== member.id);
  if (choice === 'recast') show.memberIds = others;
  else if (!show.memberIds.includes(member.id)) show.memberIds = [...others.slice(0,-1), member.id];
  return { choice, memberId: member.id, name: member.profile.name_ja, week: state.meta.tick + 1,
    eventId: show.id, date: show.dateKey, stamina: Math.round(member.status.stamina) };
}

export const assessmentActions = {
  perform: '安排佢上台', recast: '排期時暫緩上台考察', encore: '安排再上台考察',
  promote: '今次正式昇格', defer: '今次暫緩昇格',
};

export function validAssessmentChoice(brief, choice) {
  if (!brief) return false;
  if (brief.phase === 'encore') return choice === 'encore';
  if (brief.phase === 'candidate') return ['promote', 'defer'].includes(choice);
  return ['perform', 'recast'].includes(choice);
}

export function settleAssessment(state, result, first, choice) {
  let settlement;
  if (first) {
    const show = state.schedules.calendar.find(entry => entry.id === first.eventId);
    if (!show?.liveSettlement) throw Error('未能確認研究生公演結果，請重新預覽。');
    first.appeared = ['held', 'partial'].includes(show.liveSettlement.status) && show.availableMemberIds.includes(first.memberId);
    settlement = show.liveSettlement;
    if (first.choice !== 'encore') state.records.traineeAssessment = first;
  }
  const story = state.records.traineeAssessment;
  if (!story || (story.closed && !choice)) return;
  const elapsed = state.meta.tick - story.week;
  const rested = story.choice === 'recast';
  const left = state.records.graduatedMembers?.some(entry => entry.memberId === story.memberId);
  let scene;
  if (left) {
    scene = ['考察結束', '總監督', `${story.name}已經畢業。之前嗰次點名，我會留返喺佢嘅紀錄度。`];
    story.closed = true;
    story.phase = 'graduated';
  } else if (choice === 'encore') {
    const quality = settlement.performance?.quality;
    const appearance = state.members.byId[story.memberId]?.history?.stageLives?.find(row => row.eventId === first.eventId);
    const fameGain = appearance?.impact?.fameGain;
    const recommended = first.appeared && Number.isFinite(quality);
    story.phase = recommended ? 'candidate' : 'encore';
    (story.encores ??= []).push({ eventId: first.eventId, date: first.date, appeared: first.appeared, quality, fameGain, recommended });
    scene = ['再次台上考察', '總監督', recommended ?
      `我記得${story.name}上次問我，第一句講完，下面冇聲可以點。今日佢停咗一停，自己接埋落去。我想喺升格會議提佢個名。` :
      '我想睇佢行完嗰段先開口推薦。今次份考察表我留住，等下一次有實演再填。'];
    if (recommended) result.recap.push({label:'研究生實演考察',text:first.date+' · 全場評分 '+quality+(fameGain>0?' · 個人知名度 +'+fameGain:'')});
  } else if (choice === 'promote' || choice === 'defer') {
    const callback = rested ? '嗰晚我喺屋企錄低自己講名，聽返細聲到似怕嘈醒人。今日我想大聲講一次。' :
      '第一次要開口，我差啲唔記得自己個名。今日竟然又係。等我吸啖氣先。';
    if (choice === 'promote') {
      state.members.byId[story.memberId].profile.membership = 'regular';
      story.phase = 'promoted';
      story.promotionWeek = state.meta.tick;
      scene = ['20期正式昇格發表', story.name, `${callback}今日可以用正式成員嘅身份，再同大家自我介紹一次。我係${story.name}，請多多指教！`];
    } else {
      story.phase = 'candidate';
      scene = ['本次暫緩昇格', '總監督', `今次先唔發表。${story.name}繼續以研究生身份活動，我會保留佢嘅推薦。`];
    }
  } else if (elapsed === 0) {
    scene = ['第一次被點名', story.name, rested ? '收到，我今場休息。頭先阿媽問聽日幾點睇，我對住個電話打咗好耐，最後淨係覆咗「下次先」。' :
      story.appeared ? '聽到叫我個名嗰刻，我差啲唔記得行出去。好多謝你畀我企上去。' : '我知你留咗個位畀我。今次最後上唔到台，下次我仲想試。'];
  } else if (elapsed === 1) {
    scene = ['散場之後', story.name, rested ? '尋晚我喺屋企試講自我介紹，錄低咗。第一句好細聲。你可唔可以聽埋第二次先講邊度要改？' :
      story.appeared ? '上次自我介紹講得太急。今日綵排，我想畀自己多一拍。' : '上次冇演成，我留低練咗個開場。你得閒聽一次嗎？'];
  } else if (elapsed >= 3) {
    scene = ['20期研究生昇格考察', '總監督', `第 ${story.week} 週，第一次點到${story.name}個名。` + (rested ?
      `上次你喺交名單前決定改陣。佢後來帶咗兩段錄音過嚟，叫我聽第二段。我想聽埋佢對住觀眾講嗰次。` :
      story.appeared ? `散場佢又走返嚟，問我：「頭先有冇聽清楚我個名？」我記得嗰把聲。我會推薦佢入昇格候選名單。` :
      '你畀佢上台嘅機會，但嗰場最後冇演成。佢之後有再練開場，我想留返一次實演先作推薦。')];
    story.closed = true;
    story.phase = story.appeared ? 'candidate' : 'encore';
  }
  if (scene) {
    const [title, speaker, line] = scene;
    result.assessmentScene = { title, speaker, line };
    result.cue = { sceneId: speaker === '總監督' || story.phase === 'promoted' ? 'opening-theater' : 'opening-backstage',
      actorId: speaker === '總監督' ? 'captain' : story.memberId, expression: 'focused', propIds: [], actorName: speaker };
    (story.scenes ??= []).push({ week: state.meta.tick, title, speaker, line });
  }
}
