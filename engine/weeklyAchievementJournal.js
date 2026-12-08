// Only rank newly earned achievements. Each match uses the outcome of a
// producer-selected action, so an unrelated background event cannot take credit.
function pickHighlight(unlocked, draft, state, { liveId, jobIds, release, training }) {
  const awards = new Map(unlocked.map(entry => [entry.id, entry]));
  let best;
  let bestPriority = 0;
  // A distinctive outcome beats routine completion. Actions selected this week
  // take precedence over older projects and team-wide milestones at equal merit.
  function consider(ids, reason, priority) {
    const id = ids.find(key => awards.has(key));
    if (id && priority > bestPriority) {
      best = { id, reason };
      bestPriority = priority;
    }
  }

  const records = state.records;
  const tick = draft.state.meta.tick;
  const live = liveId && state.schedules.calendar.find(entry => entry.id === liveId)?.liveSettlement;
  if (live && ['held', 'partial'].includes(live.status)) {
    const incidents = live.incidents ?? [];
    const quality = live.performance?.quality ?? 0;
    consider([
      incidents.some(event => event.type === 'understudy_miracle') && 'understudy-miracle',
      incidents.some(event => event.outcome === 'viral_clip') && 'viral-mc',
    ], '你安排的劇場公演留下了特別的演出片段。', 5);
    consider([quality >= 100 && 'legendary-stage', quality >= 90 && 'breakout-stage', quality >= 80 && 'steady-stage'],
      `你安排的劇場公演獲得 ${quality} 分。`, 4);
    consider([live.attendance.attendanceRate >= 0.95 && 'packed-house'],
      `你安排的劇場公演有 ${live.attendance.actualAttendance} 人入場，入場率達 ${Math.round(live.attendance.attendanceRate * 100)}%。`, 4);
    consider(['theater-regular', 'stage-fortress', 'first-theater'],
      `你安排的劇場公演有 ${live.attendance.actualAttendance} 人入場。`, 3);
  }

  const notes = records.intelMessages.filter(entry => entry.tick === tick && entry.channel === 'memberNote');
  const related = notes.find(entry => entry.sourceEventId && (entry.sourceEventId === liveId || jobIds.includes(entry.sourceEventId)));
  if (related) consider(['first-thanks', 'trusted-rotation'],
    `你安排《${related.sourceEventTitle}》後，${related.recommendedMembers.join('、')}傳來了感謝訊息。`, 5);

  for (const job of records.jobHistory.filter(entry => jobIds.includes(entry.eventId) && ['completed', 'partial'].includes(entry.status))) {
    const reason = `你安排的《${job.title}》已結算，品質 ${job.quality}。`;
    consider([job.quality >= 88 && 'breakthrough-job', job.quality >= 80 && 'clean-delivery',
      job.futureInviteLift >= 3 && 'repeat-booking', job.subtype?.toLowerCase() === 'shortvideo' && 'short-video-spark'], reason, 4);
    consider(['first-job', 'workhorse-jobs'], reason, 3);
  }
  if (draft.facility) consider(['facility-builder'], `本週升級了${draft.facility.label}。`, 4);
  if (draft.plan.hireCoach) consider(['full-staff-room'], '本週聘用了新教練。', 4);
  if (training?.isRecoverySession) consider(['comeback-season', 'recovery-beat'], `${draft.name}完成了本週安排的恢復訓練。`, 4);

  const before = draft.state.members.byId[draft.plan.memberId];
  const after = state.members.byId[draft.plan.memberId];
  const crossed = (previous, current, threshold) => (previous ?? 0) < threshold && current >= threshold;
  consider([crossed(before.market?.fame, after.market?.fame, 100) && 'star-making',
    crossed(before.market?.fame, after.market?.fame, 50) && 'oshi-growth'],
    `本週焦點成員${draft.name}的知名度升至 ${after.market?.fame}。`, 3);
  if (!before.traits?.includes('Iron Will') && after.traits?.includes('Iron Will')) {
    consider(['iron-will'], `本週焦點成員${draft.name}獲得了「鐵之意志」。`, 3);
  }
  for (const [format, exp] of Object.entries(after.market?.formatExp ?? {})) {
    const previous = before.market?.formatExp?.[format];
    consider([crossed(previous, exp, 10) && 'format-master', crossed(previous, exp, 8) && 'format-specialist'],
      `本週焦點成員${draft.name}累積了 ${exp} 點同類外務經驗。`, 3);
  }
  if (draft.plan.signId) consider(['full-roster-start'], '你在首週簽入研究生，結算時名冊達到 50 人。', 3);

  if (release) {
    const ratio = release.actualSales / Math.max(1, release.projectedSales);
    consider([release.actualSales >= 500000 && 'half-million', release.actualSales >= 100000 && 'hundred-k',
      ratio >= 1.25 && 'upset-hit', ratio >= 1 && 'trust-release', 'first-single'],
    `你的單曲《${release.title}》本週發行，實際銷量 ${release.actualSales} 張。`, 2);
  }
  const sale = draft.goods.id && state.goods.salesLogs.find(entry => entry.projectId === draft.goods.id && entry.tick === tick && entry.soldUnits > 0);
  if (sale) consider([sale.remainingUnits === 0 && 'sold-out', 'first-goods', 'merch-line'], `你的${sale.title}本週售出 ${sale.soldUnits} 份。`, 2);

  const focusNote = notes.find(entry => entry.recommendedMembers?.includes(draft.name));
  if (focusNote) consider(['first-thanks', 'trusted-rotation'], `本週焦點成員${draft.name}傳來了感謝訊息。`, 2);
  if (draft.restDate && state.records.tickLogs.at(-1).consequenceSummary.metrics.injuryCount === 0) {
    consider(['three-clean-weeks', 'clean-week'], `你為${draft.name}預留了休息時間，本週團隊無傷完成結算。`, 2);
  }
  const milestone = unlocked.find(entry => ['first-week', 'first-month', 'quarter-turn', 'half-year-producer', 'final-stretch', 'week-52-survivor'].includes(entry.id));
  if (milestone) consider([milestone.id], `你帶領團隊完成了第 ${state.meta.tick} 週的安排。`, 1);
  return best ?? { id: unlocked[0].id, reason: '團隊在本週營運中達成。' };
}

export function recordWeeklyAchievements(draft, state, result, unlocked, evidence) {
  if (!unlocked.length) return;
  const journal = state.records.achievements;
  journal.weeks ??= [];
  const week = state.meta.tick;
  const highlight = pickHighlight(unlocked, draft, state, evidence);
  journal.weeks.push({
    week, date: state.meta.date, ids: unlocked.map(entry => entry.id), highlight,
    focus: draft.name, decision: `${draft.activity.label} · ${draft.support.label}`,
    headline: result.headline, recap: result.goodsRecap ? [...result.recap, result.goodsRecap] : result.recap,
  });
  result.achievementWeek = week;
}
