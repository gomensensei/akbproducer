import {
  evaluateHardcoreState, isHardcoreMode,
  HARDCORE_FUNDS_TARGET, HARDCORE_FAN_TRUST_TARGET, HARDCORE_CORE_FAN_TARGET,
  HARDCORE_FINAL_TICK, HARDCORE_SENBATSU_TARGET_SIZE, HARDCORE_SENBATSU_ABILITY_TARGET,
  HARDCORE_STAGE_SKILLS_TARGET,
} from './hardcoreEngine.js';

export function getDomeProgress(state) {
  if (!isHardcoreMode(state)) return null;
  const saved = state.records?.hardcore?.latestEvaluation;
  if (state.flags?.runState?.locked && (!saved?.lineup || !saved.squad || !saved.checks)) return null;
  // A career concluded under the older four conditions keeps its original verdict.
  // An ongoing legacy save can see the new stage target before its next settlement.
  const result = saved?.verdict || (saved?.tick === state.meta.tick && saved.stageSkills)
    ? saved : evaluateHardcoreState(state);
  // Legacy ballots saved lineup IDs and the group average, but no individual ratings.
  const members = result.lineup.members ? structuredClone(result.lineup.members) :
    result.lineup.memberIds.map(id => ({id, name:state.members?.byId?.[id]?.profile?.name_ja || id, ability:null}));
  const title = result.lineup.title ?? (result.lineup.source === 'records.singleHistory' ? result.latestSingle?.title : '');
  function metric(key, label, value, target, comparison) {
    return {key, label, value, target, comparison, met:result.checks[key]};
  }
  const fullSquad = result.squad.checkedCount === HARDCORE_SENBATSU_TARGET_SIZE;
  const metrics = [
    metric('funds', '營運資金', result.funds, HARDCORE_FUNDS_TARGET, '>='),
    metric('squadPower', '選拔平均能力', fullSquad ? result.squad.averageAbility : null, HARDCORE_SENBATSU_ABILITY_TARGET, '>='),
  ];
  if (result.stageSkills) metrics.push({
    ...metric('stageSkills', '舞台三項最低平均', result.stageSkills.lowestAverage, HARDCORE_STAGE_SKILLS_TARGET, '>='),
    components:result.stageSkills.components.map(row => ({...row})),
  });
  metrics.push(
    metric('coreFans', '核心粉絲', result.coreFans, HARDCORE_CORE_FAN_TARGET, '>'),
    metric('fanTrust', '粉絲信任', result.exactFanTrust ?? result.fanTrust, HARDCORE_FAN_TRUST_TARGET, '>'),
  );
  return {
    week:result.tick, remainingWeeks:result.remainingWeeks, verdict:result.verdict, endingKey:result.endingKey,
    metrics, lineup:{source:result.lineup.source, centerId:result.lineup.centerId, title:title || '',
      checkedCount:result.squad.checkedCount, members},
  };
}

function withPrevious(checkpoints, snapshot) {
  const previous = checkpoints.find(row => row.week === snapshot.week - 4) ?? null;
  return structuredClone({...snapshot, previous});
}

export function getDomeReviews(state) {
  if (!isHardcoreMode(state)) return [];
  const checkpoints = state.records?.hardcore?.domeCheckpoints ?? [];
  return checkpoints.filter(row => row.week > 0).map(row => withPrevious(checkpoints, row));
}

// Called only for a confirmed week, on the same working copy as the weekly save.
export function recordDomeReview(before, after) {
  if (!isHardcoreMode(after)) return null;
  const week = after.meta.tick;
  const record = after.records.hardcore;
  const checkpoints = record.domeCheckpoints ??= [];
  if (!checkpoints.length && before.meta.tick === week - 1 && before.meta.tick % 4 === 0) {
    checkpoints.push(getDomeProgress(before));
  }
  if (week < 4 || week > HARDCORE_FINAL_TICK || week % 4 !== 0) return null;
  let snapshot = checkpoints.find(row => row.week === week);
  if (!snapshot) {
    snapshot = getDomeProgress(after);
    checkpoints.push(snapshot);
  }
  return withPrevious(checkpoints, snapshot);
}
