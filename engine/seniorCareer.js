import { latestVoiceReply } from './voiceReplies.js';
import { approveGraduation } from './recruitGraduationEngine.js';

import { memberAge } from './memberAge.js';

export function seniorOptions(state) {
  const active = state.members.allIds.map(id => state.members.byId[id]);
  const seniors = active.filter(m => m.profile.generationSort < 17)
    .map(m => ({ id: m.id, name: m.profile.name_ja, age: memberAge(m, state.meta.date) }))
    .filter(m => m.age !== null);
  const juniors = active.filter(m => m.profile.generationSort >= 17).map(m => ({id:m.id, name:m.profile.name_ja}));
  return { seniors, juniors };
}

export function careerLogs(records) {
  return Object.values({...records.seniorCareers, ...(records.seniorCareer ? {[records.seniorCareer.memberId]:records.seniorCareer} : {})});
}

export function seniorBrief(state, id, juniorId, defaultToActive = false) {
  const {seniors,juniors} = seniorOptions(state);
  const senior = id ? seniors.find(m => m.id === id) : defaultToActive ? seniors[0] : seniors.find(m => m.name.replace(/\s/g,'') === '岩立沙穂');
  if (!senior) return null;
  const graduate = state.records.traineeAssessment;
  const junior = juniorId ? juniors.find(m => m.id === juniorId) :
    juniors.find(m => graduate?.phase === 'promoted' && m.id === graduate.memberId) ??
    juniors.find(m => state.members.byId[m.id].profile.generation === '20期生') ?? juniors[0];
  return {...senior, juniorId:junior?.id, juniorName:junior?.name, requestedJunior:juniorId,
    promotionWeek:graduate?.phase === 'promoted' && junior?.id === graduate.memberId ? graduate.promotionWeek : null};
}

export function farewellLesson(state, brief) {
  const lessons = careerLogs(state.records).find(log => log.memberId === brief.id)?.lessons ?? [];
  const eligible = lessons.filter(l => state.members.allIds.includes(l.juniorId));
  return brief.requestedJunior ? eligible.findLast(l => l.juniorId === brief.requestedJunior) :
    eligible.findLast(l => l.graduate) ?? eligible.at(-1);
}

export function planSeniorShow(state, choice, brief, date = '') {
  if (!brief || !choice) return null;
  const shows = state.schedules.inbox.filter(e => e.source === 'storyMode:autoTheater' && e.metadata?.storyWeek === state.meta.tick + 1);
  if (choice === 'reduce') {
    const removed = [];
    for (const show of shows.filter(s => s.memberIds.includes(brief.id))) {
      show.memberIds = show.memberIds.filter(id => id !== brief.id);
      removed.push(show.dateKey);
    }
    return { removed };
  }
  const show = date ? shows.find(s => s.dateKey === date) :
    shows.find(s => s.metadata?.theaterRole === '週末公演' || s.title.startsWith('週末公演'));
  if (!show) throw Error('本週沒有可安排的週末公演。');
  const bond = choice === 'farewell' ? farewellLesson(state, brief) : null;
  if (choice === 'farewell' && brief.requestedJunior && !bond) throw Error('呢對成員未完成過同台帶教，請重新選擇接咪人。');
  const juniorId = choice !== 'farewell' ? brief.juniorId : bond?.juniorId;
  const cast = [brief.id, juniorId].filter(Boolean);
  if (choice === 'farewell') {
    for (const earlier of shows.filter(s => s.id !== show.id && s.dateKey <= show.dateKey)) {
      const kept = earlier.memberIds.filter(id => !cast.includes(id));
      earlier.memberIds = kept;
    }
  }
  if (!date || !cast.every(id => show.memberIds.includes(id))) {
    show.memberIds = [...cast, ...show.memberIds.filter(id => !cast.includes(id))].slice(0, Math.max(cast.length,show.memberIds.length));
  }
  if (choice === 'farewell') show.title = brief.name + ' 畢業公演';
  if (choice === 'soloMC' || choice === 'farewell') show.metadata.voiceMcId = juniorId || brief.id;
  return { eventId: show.id, date: show.dateKey, juniorId, bond };
}

export function settleSenior(state, result, brief, choice, booking, style = 'warm') {
  if (!brief || !state.members.allIds.includes(brief.id)) return;
  const member = state.members.byId[brief.id];
  const logs = state.records.seniorCareers ??= {};
  const fresh = () => ({memberId:brief.id, name:brief.name, weeks:0, scenes:[], lessons:[]});
  const log = brief.name.replace(/\s/g,'') === '岩立沙穂' ? (state.records.seniorCareer ??= fresh()) : (logs[brief.id] ??= fresh());
  if (brief.age >= 30) {
    log.weeks++;
    const readings = log.reviewReadings ??= {};
    for (const [key,label,interval] of [['dance','舞蹈',8],['recovery','恢復力',16]]) {
      const value = member.attributes[key];
      if (!Number.isFinite(value)) continue;
      const previous = readings[key];
      if (log.weeks % interval === 0) {
        const text = previous == null ? `${brief.name}今輪首次記低${label} ${value}。` :
          `${brief.name}留隊第 ${log.weeks} 週，${label} ${previous} → ${value}。`;
        result.recap.push({label:'生涯後段 · '+label,text});
        log.scenes.push({week:state.meta.tick,title:'狀態紀錄',speaker:'訓練報告',line:text});
        readings[key] = value;
      } else if (previous == null) readings[key] = value;
    }
  }
  if (!choice) return;
  const show = booking.eventId && state.schedules.calendar.find(e => e.id === booking.eventId);
  const played = id => ['held','partial'].includes(show?.liveSettlement?.status) && show.availableMemberIds.includes(id);
  let title, speaker = brief.name, line;
  if (choice === 'reduce') {
    title = '減少公演';
    line = booking.removed.length ? `呢個星期交低咗 ${booking.removed.length} 場例行公演。我想留返啲力，下一場好好跳。` : '今週例行公演本身已經冇排我。';
  } else if (!played(brief.id) || (booking.juniorId && !played(booking.juniorId))) {
    title = choice !== 'farewell' ? '帶教改期' : '畢業公演延期';
    line = '今場未能按原定陣容完成。等大家準備好，再排過呢一幕。';
  } else if (choice === 'mentor' || choice === 'soloMC') {
    const pair = log.lessons.filter(l => l.juniorId === booking.juniorId);
    const solo = choice === 'soloMC';
    title = solo ? (pair.some(l => l.role === 'soloMC') ? '獨立主持 MC' : '第一次自己撐場') : '同後輩練接咪';
    log.lessons.push({ role:choice, mentorId:brief.id, juniorId: booking.juniorId, title:show.title, juniorName:brief.juniorName, date: booking.date, week: state.meta.tick, eventId: booking.eventId,
      graduate: Boolean(brief.promotionWeek), promotionWeek: brief.promotionWeek });
    line = `${brief.juniorName}，你聽到未？等掌聲細一拍，我放開隻手，你先接支咪。今日台上呢次，你接得啱啱好。`;
    if (solo) {
      speaker = brief.juniorName;
      line = `頭先掌聲停咗，我自己接住講，仲趕得切報下一首歌。${brief.name}，我見到你喺台側點頭。`;
    }
  } else {
    title = '畢業公演';
    const bond = booking.bond;
    speaker = bond ? state.members.byId[bond.juniorId].profile.name_ja : brief.name;
    const history = bond ? log.lessons.filter(l => l.juniorId === bond.juniorId) : [];
    const first = history[0], solo = history.find(l => l.role === 'soloMC');
    line = bond ? `${bond.promotionWeek ? `第 ${bond.promotionWeek} 週，我第一次用正式成員身份介紹自己。` : ''}${first.date} 第一次同你演《${first.title ?? '週末公演'}》，你教我等掌聲細一拍先接咪。${solo ? `到 ${solo.date}《${solo.title}》，我第一次自己撐住成段 MC，你喺台側望住我。` : ''}今日我等到喇。多謝你，${brief.name}。下一句，等我嚟講。` :
      '本來想照平時咁講「下次見」。頭先個「下」字都到咗嘴邊。……今晚俾我慢慢望多次先。';
    if (!approveGraduation(state, brief.id, { style }).ok) throw Error('未能完成畢業結算。');
    const hall = state.records.hallOfFame.findLast(entry => entry.memberId === brief.id);
    hall.farewell = { eventId: booking.eventId, date: booking.date, speaker, line, successorId: bond?.juniorId, lessonEventId: bond?.eventId, firstEventId:first?.eventId, firstSoloEventId:solo?.eventId };
  }
  const scene = { week: state.meta.tick, title, speaker, line, mentorId:brief.id, juniorId:booking.juniorId, eventId:booking.eventId };
  if (choice === 'reduce') scene.removedDates = booking.removed;
  log.scenes.push(scene);
  result.seniorScene = scene;
  if (choice === 'mentor' || choice === 'soloMC') {
    const lessons = log.lessons.filter(l => l.juniorId === booking.juniorId);
    const first = lessons[0];
    const solo = choice === 'soloMC';
    const milestone = solo ? lessons.find(l => l.role === 'soloMC') : first;
    if (milestone?.eventId === booking.eventId) {
      scene.backstage = {
        title: solo ? '錄音入面嗰兩秒' : '台本留白嗰一行',
        beats: solo ? [
          {role:'junior', text:`我將《${show.title}》嗰段倒帶聽咗三次。中間有兩秒冇人講嘢。我喺台上以為自己忘詞，錄音入面原來有人嗌緊我個名。`},
          {role:'mentor', text:`記唔記得 ${first.date} 我哋第一次合作？嗰晚係我示意你接咪。今日你自己停低聽，仲識得答人。呢兩秒留返，唔好剪。`},
          {role:'junior', text:'好。我將條錄音改個名先……「有人答我」。下次上台前，我想再聽一次。'},
        ] : [
          {role:'junior', text:`頭先《${show.title}》散場，我喺台本加咗句「等掌聲停」。但如果下次好靜，嗰行我應該點讀？`},
          {role:'mentor', text:'借支筆畀我。呢行唔使寫字，畫個圈就得。見到個圈，你就抬頭望吓第一排。我依家扮觀眾，你由頭試一次。'},
          {role:'junior', text:'「大家今晚……」咦，你望住我笑，我真係停咗一下。個圈唔擦喇，留返畀下次。'},
        ],
      };
    }
  }
  if (title === '畢業公演' && booking.bond) {
    const pair = log.lessons.filter(lesson => lesson.juniorId === booking.juniorId);
    const first = pair[0], solo = pair.find(lesson => lesson.role === 'soloMC');
    scene.beats = [
      { role:'mentor', text:'以前我成日伸手叫大家靜少少，驚下一句趕唔切。今晚由得你哋嗌啦。我想聽清楚啲。' },
      { role:'pass', text:`${brief.name}轉身，將支咪遞畀${speaker}。等佢握實，先慢慢放手。` },
      { role:'junior', text:`${first.date}，我哋第一次一齊演《${first.title ?? '週末公演'}》。嗰晚你教我等掌聲細一拍先接咪。我一直記住。` },
      ...(solo ? [{ role:'junior', text:`到 ${solo.date} 嗰場《${solo.title}》，我第一次自己撐住成段 MC。一望去台側，你就向我點頭。` }] : []),
      { role:'junior', text:`今日我等到喇。多謝你，${brief.name}。下一句，等我嚟講。` },
    ];
  }
  if (title === '畢業公演' || !result.assessmentScene) {
    const conversation = title === '畢業公演' && state.records.memberVoices?.stories.find(s => s.id === brief.id && s.key === 'ceiling' && s.reply);
    if (conversation) {
      const reply = latestVoiceReply(conversation);
      const earlier = reply !== conversation.reply && conversation.reply.intent === 'stay'
        ? '第一次傾完，我揀咗留低。我好慶幸我哋多咗嗰段日子。' : '';
      const callback = earlier+'第 '+reply.week+' 週，收工之後你同我講：「'+reply.detail+'」'+
        (reply.intent === 'stay' ? '我嗰陣揀咗留低，而家好慶幸我哋多咗嗰段日子。' :
         reply.choice === 'prepare' ? '今日行到呢一步，我想親口同你講，我準備好喇。' : '嗰次你留我坐多陣，等我講晒。今日到我留大家坐多陣，聽埋最後一首歌。');
      conversation.reply.farewell = {week:state.meta.tick,date:booking.date,eventId:booking.eventId,text:callback};
      scene.beats = [{role:'mentor',text:callback}, ...(scene.beats ?? [{role:'mentor',text:line}])];
      state.records.hallOfFame.findLast(h => h.memberId === brief.id).farewell.conversation = callback;
    }
    result.cue = { sceneId: title === '畢業公演' ? 'opening-theater' : 'opening-backstage',
      actorId: title === '畢業公演' && booking.bond ? booking.bond.juniorId : choice === 'soloMC' ? booking.juniorId : brief.id,
      actorName: speaker, expression: 'hopeful', propIds: [] };
  }
}
