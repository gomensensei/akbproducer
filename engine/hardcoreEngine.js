/**
 * AKB48 Manager / AKB Producer
 * engine/hardcoreEngine.js
 *
 * Hardcore 52-week survival adjudicator.
 * - Resolve immediate game-over checks.
 * - Resolve week 52 dome victory / failure.
 * - Persist lightweight adjudication history under records.hardcore.
 */

export const HARDCORE_ENGINE_VERSION = '0.2.0';
export const HARDCORE_DIFFICULTY_KEY = 'hardcore';
export const HARDCORE_FINAL_TICK = 52;
export const HARDCORE_FUNDS_TARGET = 50000000;
export const HARDCORE_FAN_TRUST_TARGET = 80;
export const HARDCORE_CORE_FAN_TARGET = 50000;
export const HARDCORE_SENBATSU_TARGET_SIZE = 16;
export const HARDCORE_SENBATSU_ABILITY_TARGET = 16;
export const HARDCORE_STAGE_SKILLS_TARGET = 15;
export const HARDCORE_SINGLE_BOMB_RATIO = 0.8;
export const HARDCORE_HISTORY_LIMIT = 120;

export function runHardcoreAdjudicator(gameState, context = {}) {
  const records = ensureHardcoreRecordsState(gameState);
  if (!isHardcoreMode(gameState)) {
    records.active = false;
    return null;
  }

  records.active = true;

  const report = createHardcorePhaseReport();
  report.stats.tick = positiveInteger(gameState?.meta?.tick, 0);
  report.stats.date = asCleanString(gameState?.meta?.date);

  if (records.verdict === 'win' || records.verdict === 'loss') {
    report.stats = {
      ...report.stats,
      active: true,
      status: records.status,
      verdict: records.verdict,
      endingKey: records.endingKey,
      resolvedAtTick: records.resolvedAtTick,
      resolvedAtDate: records.resolvedAtDate,
      statusLocked: true,
      latestEvaluation: cloneValue(records.latestEvaluation),
    };
    report.warnings.push(
      `Hardcore mode already resolved as ${records.verdict} (${records.endingKey || 'resolved'}).`
    );
    report.finishedAt = new Date().toISOString();
    return report;
  }

  const evaluation = evaluateHardcoreState(gameState, context);
  persistHardcoreEvaluation(records, evaluation);

  report.stats = {
    ...report.stats,
    active: true,
    status: evaluation.status,
    verdict: evaluation.verdict,
    endingKey: evaluation.endingKey,
    remainingWeeks: evaluation.remainingWeeks,
    consecutiveSingleBombs: evaluation.consecutiveSingleBombs,
    latestSingleId: evaluation.latestSingle?.singleId ?? null,
    latestSingleRatio: evaluation.latestSingle?.successRatio ?? null,
    funds: evaluation.funds,
    fanTrust: evaluation.fanTrust,
    boardTrust: evaluation.boardTrust,
    coreFans: evaluation.coreFans,
    veteranFans: evaluation.veteranFans,
    kamiOshiFans: evaluation.kamiOshiFans,
    lineupSource: evaluation.lineup.source,
    senbatsuSize: evaluation.squad.lineupSize,
    checkedSenbatsuSize: evaluation.squad.checkedCount,
    senbatsuAbilityAverage: evaluation.squad.averageAbility,
    missingSenbatsuAbilityCount: evaluation.squad.missingAbilityCount,
    winConditions: {
      funds: evaluation.checks.funds,
      fanTrust: evaluation.checks.fanTrust,
      coreFans: evaluation.checks.coreFans,
      squadPower: evaluation.checks.squadPower,
      stageSkills: evaluation.checks.stageSkills,
    },
    reasons: [...evaluation.reasons],
  };

  report.warnings.push(...evaluation.warnings);
  report.finishedAt = new Date().toISOString();
  return report;
}

export function evaluateHardcoreState(gameState, context = {}) {
  const tick = positiveInteger(gameState?.meta?.tick, 0);
  const date = asCleanString(gameState?.meta?.date);
  const funds = positiveNumber(gameState?.global?.funds, 0);
  const fanTrust = num(gameState?.global?.fanTrust, 0);
  const boardTrust = num(gameState?.global?.boardTrust, 0);
  const veteranFans = positiveNumber(gameState?.fanbase?.segments?.veteran?.size, 0);
  const kamiOshiFans = positiveNumber(gameState?.fanbase?.segments?.kamiOshi?.size, 0);
  const coreFans = veteranFans + kamiOshiFans;
  const singleOutcomes = listSingleOutcomes(gameState);
  const consecutiveSingleBombs = countTrailingBombSingles(singleOutcomes);
  const latestSingle = singleOutcomes.length > 0 ? singleOutcomes[singleOutcomes.length - 1] : null;
  const lineup = resolveHardcoreLineup(gameState);
  // Senior-career settlement can change a performer's ratings after the official
  // check. Keep the actual ballot so every figure on the review uses this instant.
  lineup.members = lineup.memberIds.map(id => captureDomeMember(gameState, id));
  const squad = evaluateSquadPower(lineup.members);
  const stageSkills = evaluateStageSkills(lineup.members);
  const remainingWeeks = Math.max(0, HARDCORE_FINAL_TICK - tick);
  const checks = {
    funds: funds >= HARDCORE_FUNDS_TARGET,
    fanTrust: fanTrust > HARDCORE_FAN_TRUST_TARGET,
    coreFans: coreFans > HARDCORE_CORE_FAN_TARGET,
    squadPower:
      squad.checkedCount >= HARDCORE_SENBATSU_TARGET_SIZE &&
      squad.missingAbilityCount === 0 &&
      squad.averageAbility >= HARDCORE_SENBATSU_ABILITY_TARGET,
    stageSkills: stageSkills.lowestAverage !== null && stageSkills.lowestAverage >= HARDCORE_STAGE_SKILLS_TARGET,
  };

  const reasons = [];
  const warnings = [];
  let status = 'ongoing';
  let verdict = null;
  let endingKey = null;

  if (!lineup.source) {
    warnings.push('Hardcore squad check has no senbatsu lineup source yet.');
  }
  if (lineup.source && squad.missingAbilityCount > 0) {
    warnings.push(
      `Hardcore squad check is missing current_ability data for ${squad.missingAbilityCount} lineup member(s).`
    );
  }

  if (funds <= 0) {
    status = 'lost';
    verdict = 'loss';
    endingKey = 'bankruptcy';
    reasons.push('Funds hit zero. Hardcore run ends in bankruptcy.');
  } else if (boardTrust <= 0) {
    status = 'lost';
    verdict = 'loss';
    endingKey = 'board_dismissal';
    reasons.push('Board trust hit zero. You were removed as producer.');
  } else if (consecutiveSingleBombs >= 2) {
    status = 'lost';
    verdict = 'loss';
    endingKey = 'double_single_bomb';
    reasons.push(
      `Two consecutive singles bombed below the hardcore threshold (${round2(
        HARDCORE_SINGLE_BOMB_RATIO
      )}).`
    );
  } else if (tick >= HARDCORE_FINAL_TICK) {
    if (Object.values(checks).every(Boolean)) {
      status = 'won';
      verdict = 'win';
      endingKey = 'tokyo_dome_triumph';
      reasons.push('All week 52 dome conditions were met.');
    } else {
      status = 'lost';
      verdict = 'loss';
      endingKey = 'week_52_failure';

      if (!checks.funds) {
        reasons.push(`Funds target missed (${funds} / ${HARDCORE_FUNDS_TARGET}).`);
      }
      if (!checks.fanTrust) {
        reasons.push(
          `fanTrust must be above ${HARDCORE_FAN_TRUST_TARGET} (current: ${round2(fanTrust)}).`
        );
      }
      if (!checks.coreFans) {
        reasons.push(
          `Core fans must exceed ${HARDCORE_CORE_FAN_TARGET} (current: ${coreFans}).`
        );
      }
      if (squad.lineupSize < HARDCORE_SENBATSU_TARGET_SIZE) {
        reasons.push(
          `Week 52 lineup has only ${squad.lineupSize} senbatsu members; ${HARDCORE_SENBATSU_TARGET_SIZE} required.`
        );
      } else if (squad.missingAbilityCount > 0) {
        reasons.push(
          `Week 52 lineup is missing current_ability data for ${squad.missingAbilityCount} member(s).`
        );
      } else if (!checks.squadPower) {
        reasons.push(
          `Week 52 senbatsu average ability is ${round2(
            squad.averageAbility
          )}; ${HARDCORE_SENBATSU_ABILITY_TARGET} required.`
        );
      }
      if (!checks.stageSkills) {
        reasons.push(stageSkills.lowestAverage === null
          ? 'Stage skill ratings are incomplete for the 16-member lineup.'
          : `Lowest stage skill average is ${stageSkills.lowestAverage}; each must reach ${HARDCORE_STAGE_SKILLS_TARGET}.`);
      }
    }
  }

  return {
    version: HARDCORE_ENGINE_VERSION,
    tick,
    date,
    status,
    verdict,
    endingKey,
    remainingWeeks,
    funds,
    fanTrust: round2(fanTrust),
    exactFanTrust: fanTrust,
    boardTrust: round2(boardTrust),
    veteranFans,
    kamiOshiFans,
    coreFans,
    consecutiveSingleBombs,
    latestSingle,
    lineup,
    squad,
    stageSkills,
    checks,
    reasons,
    warnings,
  };
}

export function ensureHardcoreRecordsState(gameState) {
  if (!gameState.records || typeof gameState.records !== 'object') {
    gameState.records = {};
  }

  if (!gameState.records.hardcore || typeof gameState.records.hardcore !== 'object') {
    gameState.records.hardcore = createDefaultHardcoreRecordsState();
  }

  const record = gameState.records.hardcore;
  if (!Array.isArray(record.history)) record.history = [];
  if (!('active' in record)) record.active = false;
  if (!('status' in record)) record.status = 'inactive';
  if (!('verdict' in record)) record.verdict = null;
  if (!('endingKey' in record)) record.endingKey = null;
  if (!('resolvedAtTick' in record)) record.resolvedAtTick = null;
  if (!('resolvedAtDate' in record)) record.resolvedAtDate = '';
  if (!('lastEvaluatedAtTick' in record)) record.lastEvaluatedAtTick = null;
  if (!('consecutiveSingleBombs' in record)) record.consecutiveSingleBombs = 0;
  if (!('latestSingleId' in record)) record.latestSingleId = null;
  if (!('latestEvaluation' in record)) record.latestEvaluation = null;

  return record;
}

export function isHardcoreMode(gameState) {
  return asCleanString(gameState?.meta?.difficulty).toLowerCase() === HARDCORE_DIFFICULTY_KEY;
}

function persistHardcoreEvaluation(record, evaluation) {
  record.active = true;
  record.status = evaluation.status;
  record.verdict = evaluation.verdict;
  record.endingKey = evaluation.endingKey;
  record.lastEvaluatedAtTick = evaluation.tick;
  record.consecutiveSingleBombs = evaluation.consecutiveSingleBombs;
  record.latestSingleId = evaluation.latestSingle?.singleId ?? null;
  record.latestEvaluation = cloneValue(evaluation);

  if (evaluation.verdict && record.resolvedAtTick == null) {
    record.resolvedAtTick = evaluation.tick;
    record.resolvedAtDate = evaluation.date;
  }

  record.history.push({
    tick: evaluation.tick,
    date: evaluation.date,
    status: evaluation.status,
    verdict: evaluation.verdict,
    endingKey: evaluation.endingKey,
    remainingWeeks: evaluation.remainingWeeks,
    funds: evaluation.funds,
    fanTrust: evaluation.fanTrust,
    boardTrust: evaluation.boardTrust,
    coreFans: evaluation.coreFans,
    consecutiveSingleBombs: evaluation.consecutiveSingleBombs,
    senbatsuSize: evaluation.squad.lineupSize,
    senbatsuAbilityAverage: evaluation.squad.averageAbility,
    checks: { ...evaluation.checks },
    reasons: [...evaluation.reasons],
  });

  if (record.history.length > HARDCORE_HISTORY_LIMIT) {
    record.history = record.history.slice(-HARDCORE_HISTORY_LIMIT);
  }
}

function createHardcorePhaseReport() {
  return {
    phase: 'hardcore',
    startedAt: new Date().toISOString(),
    finishedAt: null,
    warnings: [],
    errors: [],
    stats: {},
  };
}

function resolveHardcoreLineup(gameState) {
  const currentProjectLineup = gameState?.singles?.currentProject?.lineup;
  if (Array.isArray(currentProjectLineup?.senbatsuIds) && currentProjectLineup.senbatsuIds.length > 0) {
    return {
      source: 'singles.currentProject',
      title: asCleanString(gameState.singles.currentProject.title),
      memberIds: uniqueIds(currentProjectLineup.senbatsuIds).slice(0, HARDCORE_SENBATSU_TARGET_SIZE),
      centerId: asCleanString(currentProjectLineup.centerId) || null,
    };
  }

  const history = Array.isArray(gameState?.records?.singleHistory) ? gameState.records.singleHistory : [];
  const latest = history.length > 0 ? history[history.length - 1] : null;
  if (Array.isArray(latest?.senbatsuIds) && latest.senbatsuIds.length > 0) {
    return {
      source: 'records.singleHistory',
      title: asCleanString(latest.title),
      memberIds: uniqueIds(latest.senbatsuIds).slice(0, HARDCORE_SENBATSU_TARGET_SIZE),
      centerId: asCleanString(latest.centerId) || null,
    };
  }

  return {
    source: null,
    title: '',
    memberIds: [],
    centerId: null,
  };
}

const STAGE_SKILL_LABELS = {dance:'舞蹈', vocal:'歌唱', stage_presence:'舞台感'};

function captureDomeMember(state, id) {
  const member = state.members?.byId?.[id];
  const skills = {};
  for (const key of Object.keys(STAGE_SKILL_LABELS)) {
    const rating = numericRating(member?.attributes?.[key]);
    skills[key] = rating === null ? null : clamp(rating, 0, 20);
  }
  return {id, name:member?.profile?.name_ja || id, ability:getTwentyPointAbility(member), skills};
}

function evaluateSquadPower(members) {
  const abilities = members.map(member => member.ability).filter(Number.isFinite);

  return {
    lineupSize: members.length,
    checkedCount: abilities.length,
    missingAbilityCount: members.length - abilities.length,
    averageAbility: round2(average(abilities)),
  };
}

function evaluateStageSkills(members) {
  const components = [];
  for (const [key, label] of Object.entries(STAGE_SKILL_LABELS)) {
    const ratings = members.map(member => member.skills[key]);
    const complete = ratings.length === HARDCORE_SENBATSU_TARGET_SIZE && ratings.every(Number.isFinite);
    const mean = complete ? average(ratings) : null;
    components.push({key, label, value:mean === null ? null : round2(mean)});
  }
  const complete = components.every(component => component.value !== null);
  return {components, lowestAverage: complete ? Math.min(...components.map(component => component.value)) : null};
}

export function getTwentyPointAbility(member, ability = resolveMemberCurrentAbility(member)) {
  if (ability === null) return null;
  const attrs = member?.attributes ?? {};
  const potential = Number(attrs.potential_ability ?? attrs.potentialAbility ?? attrs.PA);
  // Older saves may already exceed the native 20-point scale after training.
  return potential > 0 && potential <= 20 ? clamp(ability, 0, 20) : normalizeAbilityToTwentyScale(ability);
}

function resolveMemberCurrentAbility(member) {
  const attributes = member?.attributes ?? {};
  const candidates = [
    attributes.current_ability,
    attributes.currentAbility,
    attributes.CA,
  ];

  for (const candidate of candidates) {
    const value = numericRating(candidate);
    if (value !== null) return value;
  }

  return null;
}

function numericRating(input) {
  if (typeof input !== 'number' && !(typeof input === 'string' && input.trim())) return null;
  const value = Number(input);
  return Number.isFinite(value) ? value : null;
}

function normalizeAbilityToTwentyScale(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return null;
  if (numeric <= 20) return clamp(numeric, 0, 20);

  // Existing seeds may still use CA-like 0-100 style values; map them back to the 20-point win check.
  return clamp(numeric / 5, 0, 20);
}

function listSingleOutcomes(gameState) {
  const history = Array.isArray(gameState?.records?.singleHistory) ? gameState.records.singleHistory : [];
  const ledger = Array.isArray(gameState?.singles?.releaseLedger) ? gameState.singles.releaseLedger : [];
  const ledgerById = new Map(
    ledger.map((entry) => [asCleanString(entry?.singleId), entry]).filter(([singleId]) => Boolean(singleId))
  );

  return history
    .map((entry, index) => {
      const singleId = asCleanString(entry?.id);
      const projectedSales = positiveNumber(entry?.projectedSales, 0);
      const actualSales = positiveNumber(entry?.actualSales, 0);
      const successRatio = projectedSales > 0 ? actualSales / projectedSales : 0;
      const releaseEntry = ledgerById.get(singleId);
      const netChange = num(releaseEntry?.netChange, 0);
      return {
        index,
        singleId,
        title: asCleanString(entry?.title),
        settledAtTick: positiveInteger(entry?.settledAtTick, index + 1),
        projectedSales: round2(projectedSales),
        actualSales: round2(actualSales),
        successRatio: round2(successRatio),
        netChange: round2(netChange),
        isBomb: isSingleBomb(successRatio),
      };
    })
    .sort((left, right) => {
      if (left.settledAtTick !== right.settledAtTick) {
        return left.settledAtTick - right.settledAtTick;
      }
      return left.index - right.index;
    });
}

function countTrailingBombSingles(outcomes = []) {
  let count = 0;
  for (let index = outcomes.length - 1; index >= 0; index -= 1) {
    if (!outcomes[index]?.isBomb) break;
    count += 1;
  }
  return count;
}

function isSingleBomb(successRatio) {
  return Number.isFinite(Number(successRatio)) && Number(successRatio) < HARDCORE_SINGLE_BOMB_RATIO;
}

function createDefaultHardcoreRecordsState() {
  return {
    active: false,
    status: 'inactive',
    verdict: null,
    endingKey: null,
    resolvedAtTick: null,
    resolvedAtDate: '',
    lastEvaluatedAtTick: null,
    consecutiveSingleBombs: 0,
    latestSingleId: null,
    latestEvaluation: null,
    history: [],
  };
}

function average(values = []) {
  const valid = values.filter((value) => Number.isFinite(Number(value)));
  if (valid.length === 0) return 0;
  return valid.reduce((sum, value) => sum + Number(value), 0) / valid.length;
}

function uniqueIds(values = []) {
  return [...new Set((Array.isArray(values) ? values : []).map((value) => asCleanString(value)).filter(Boolean))];
}

function cloneValue(value) {
  if (value == null) return value;
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function round2(value) {
  return Math.round(num(value, 0) * 100) / 100;
}

function num(value, fallback = 0) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

function positiveInteger(value, fallback = 0) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.max(0, Math.round(numeric)) : fallback;
}

function positiveNumber(value, fallback = 0) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.max(0, numeric) : fallback;
}

function asCleanString(value) {
  return value == null ? '' : String(value).trim();
}

export default {
  HARDCORE_ENGINE_VERSION,
  HARDCORE_DIFFICULTY_KEY,
  HARDCORE_FINAL_TICK,
  HARDCORE_FUNDS_TARGET,
  HARDCORE_FAN_TRUST_TARGET,
  HARDCORE_CORE_FAN_TARGET,
  HARDCORE_SENBATSU_TARGET_SIZE,
  HARDCORE_SENBATSU_ABILITY_TARGET,
  HARDCORE_STAGE_SKILLS_TARGET,
  HARDCORE_SINGLE_BOMB_RATIO,
  runHardcoreAdjudicator,
  evaluateHardcoreState,
  ensureHardcoreRecordsState,
  isHardcoreMode,
};
