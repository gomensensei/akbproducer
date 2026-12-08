import { TRAINING_FOCUS } from './trainingEngine.js';

// Remember experiences after settlement. The simulation owns all ability and wellbeing values.
export function recordMemberVoice(draft, state, result, training, contentEventId) {
  const ledger = state.records.memberVoices ??= { members: {}, stories: [] };
  const week = state.meta.tick;
  const offers = [];
  function offer(priority, member, key, title, detail, text) {
    if (ledger.stories.some(s => (s.id === member.id && (s.key === key || week - s.week < 4)) ||
        (s.key === key && week - s.week < 8))) return;
    offers.push({ priority, story: { id: member.id, name: member.profile.name_zh_hk || member.profile.name_ja,
      key, title, detail, text, week, date: state.meta.date } });
  }
  for (const id of state.members.allIds) {
    const member = state.members.byId[id];
    const a = member.attributes;
    const s = member.status;
    const memory = ledger.members[id] ??= {};
    const gap = Number.isFinite(a.potential_ability) && Number.isFinite(a.current_ability)
      ? a.potential_ability - a.current_ability : Infinity;
    const unsettled = gap <= 1 && s.graduationRisk >= 20 && (s.loyalty <= 58 || s.morale <= 50);
    memory.doubtWeeks = unsettled ? (memory.doubtWeeks ?? 0) + 1 : 0;
    if (memory.doubtWeeks >= 3) offer(5, member, 'ceiling', '散會之後留低嗰句',
      '連續幾週嘅生涯狀態 · 個別傾談',
      '阿媽問我下年生日想點過。我本來想答「睇吓有冇公演」，講到一半停咗。……我想傾吓畢業。今晚可唔可以先聽我講，聽日先再問我點決定？');

    if (training?.memberId === id && !training.isRecoverySession && Object.keys(training.primaryGains ?? {}).length) {
      const focus = TRAINING_FOCUS[training.focus].label;
      const last = memory.practice;
      const count = training.totalExpGain <= 2.5
        ? (last?.focus === training.focus && week - last.week <= 2 ? last.count : 0) + 1 : 0;
      memory.practice = { week, focus: training.focus, count };
      if (count >= 2) offer(4, member, 'frustration', '練習簿上嗰粒星',
        focus + '練習 · 接連兩次進展慢',
        '上次練完，我喺呢頁畫咗粒星，諗住下次可以揭過去。今日又係呢頁。可唔可以陪我拆細一截練？我想知自己究竟卡喺邊。');
      if (a.ambition >= 13 && gap >= 2 && s.stamina >= 55 && s.morale >= 65 && !training.injuryTriggered && training.totalExpGain > 2.5)
        offer(2, member, 'ambition', '收埋練習簿之前', focus + '練習後',
          '我圈咗下一個想練嘅位。下堂可唔可以畀我自己試一次先？如果你一開始就提示我，我就唔知自己去到邊。');
    }
    if (id === draft.lead?.id && contentEventId && a.variety_sense >= 13 && a.talk >= 12 && a.variety_sense >= a.vocal) {
      const job = state.records.jobHistory.find(j => j.eventId === contentEventId && j.status === 'completed' && j.participantCount === 1);
      if (job) offer(3, member, 'variety', '熄機之後仲有一條問題', job.dateKey + ' · ' + job.title,
        '導演嗌收機，我先至問出口：「跟住呢？」錄音個同事都除咗耳筒，又戴返一邊嚟聽。下次試訪，可唔可以俾我問頭一條？');
    }
    const show = member.history?.stageLives?.findLast(show => show.tick === draft.state.meta.tick && show.impact?.moraleChange > 0 &&
      state.records.liveAttendance?.some(row => row.eventId === show.eventId && row.capacity > 0 && row.attendance >= row.capacity * 0.9));
    if (show && s.loyalty >= 70) offer(id === draft.plan.memberId ? 1.5 : 1, member, 'audience', '尾排都有人揮手',
      show.dateKey + ' · ' + show.title,
      '我一路望到尾排，本來只想同一個人揮手，點知隔籬嗰個又揮返。嗰一刻我心諗，好彩我今日企喺度。原來我真係好鍾意做 AKB。');
  }
  if (result.voiceReflection || week - (ledger.stories.at(-1)?.week ?? -Infinity) < 2 || !offers.length) return;
  offers.sort((a,b) => b.priority - a.priority);
  result.memberVoice = offers[0].story;
  if (result.memberVoice.key === 'frustration') result.memberVoice.focus = training.focus;
  ledger.stories.push(result.memberVoice);
}
