import {
  createMemberRuntime,
  getMember,
  listMembers,
  normalizeProducerProfile,
  touchGameState,
} from '../state/gameState.js';
import {
  createFinanceEntry,
  ensureFinanceState,
  FINANCE_DIRECTION,
  FINANCE_ENTRY_STATUS,
  FINANCE_STREAM,
  MAX_FINANCE_LEDGER_ENTRIES,
  refreshFinanceSummary,
} from './financeEngine.js';
import { evaluateCareerCrisis } from './conflictEngine.js';
import { applyFanEventImpact } from './fanbaseEngine.js';

export const RECRUIT_GRADUATION_ENGINE_VERSION = '0.1.0';
export const RECRUIT_GRADUATION_LEDGER_LIMIT = 220;

export const SCAN_PROFILE = Object.freeze({
  local: Object.freeze({
    key: 'local',
    label: '地區尋訪',
    cost: 680000,
    count: 3,
    paFloor: 12,
    scoutingBonus: 0,
  }),
  national: Object.freeze({
    key: 'national',
    label: '全國甄選',
    cost: 1380000,
    count: 5,
    paFloor: 14,
    scoutingBonus: 2,
  }),
  elite: Object.freeze({
    key: 'elite',
    label: '高潛力合宿',
    cost: 2600000,
    count: 6,
    paFloor: 16,
    scoutingBonus: 4,
  }),
});

export const GRADUATION_STYLE = Object.freeze({
  warm: 'warm',
  exploit: 'exploit',
});

const GENERATED_GENERATION = '23期研究生（遊戲生成）';

const NAME_SEEDS = Object.freeze([
  ['星野', '凛'],
  ['白石', '結菜'],
  ['高瀬', '美玖'],
  ['朝比奈', '遥'],
  ['水瀬', '彩花'],
  ['一ノ瀬', '莉央'],
  ['桐谷', '杏'],
  ['藤咲', '芽衣'],
  ['真島', '紬'],
  ['七海', '琴音'],
  ['森川', '陽菜'],
  ['橘', '咲良'],
]);

export function ensureRecruitGraduationState(gameState) {
  if (!gameState || typeof gameState !== 'object') {
    throw new Error('ensureRecruitGraduationState() requires a valid gameState.');
  }
  if (!gameState.members || typeof gameState.members !== 'object') {
    gameState.members = { byId: {}, allIds: [] };
  }
  if (!gameState.members.byId || typeof gameState.members.byId !== 'object') gameState.members.byId = {};
  if (!Array.isArray(gameState.members.allIds)) gameState.members.allIds = [];
  for (const id of gameState.members.allIds) {
    const profile = gameState.members.byId[id]?.profile;
    if (String(id).startsWith('research_') && profile?.generation === '研究生') {
      profile.generation = GENERATED_GENERATION;
      profile.generationSort = 23;
    }
  }
  if (!gameState.recruitment || typeof gameState.recruitment !== 'object') {
    gameState.recruitment = {
      market: [],
      scanHistory: [],
      lastScanTick: null,
      lastScanDate: '',
    };
  }
  if (!Array.isArray(gameState.recruitment.market)) gameState.recruitment.market = [];
  if (!Array.isArray(gameState.recruitment.scanHistory)) gameState.recruitment.scanHistory = [];

  if (!gameState.records || typeof gameState.records !== 'object') gameState.records = {};
  if (!Array.isArray(gameState.records.recruitGraduationLedger)) gameState.records.recruitGraduationLedger = [];
  if (!Array.isArray(gameState.records.graduatedMembers)) gameState.records.graduatedMembers = [];
  if (!Array.isArray(gameState.records.hallOfFame)) gameState.records.hallOfFame = [];

  if (!gameState.flags || typeof gameState.flags !== 'object') gameState.flags = {};
  if (!gameState.flags.recruitGraduation || typeof gameState.flags.recruitGraduation !== 'object') {
    gameState.flags.recruitGraduation = {
      permanentFanTrustPenalty: 0,
      exploitGraduations: 0,
    };
  }
  gameState.flags.recruitGraduation.permanentFanTrustPenalty = clamp(
    num(gameState.flags.recruitGraduation.permanentFanTrustPenalty, 0),
    0,
    45
  );
  gameState.flags.recruitGraduation.exploitGraduations = Math.max(
    0,
    Math.round(num(gameState.flags.recruitGraduation.exploitGraduations, 0))
  );

  ensureFinanceState(gameState);
  return gameState.recruitment;
}

export function listRecruitCandidates(gameState) {
  return (gameState.recruitment?.market ?? [])
    .filter((candidate) => clean(candidate.status) !== 'recruited')
    .map((candidate) => normalizeCandidate(candidate))
    .sort((left, right) => right.priorityScore - left.priorityScore || right.potentialAbility - left.potentialAbility);
}

export function listGraduationRisks(gameState, crisis = evaluateCareerCrisis(gameState)) {
  const crisisById = new Map((crisis.all || []).map((item) => [clean(item.memberId), item]));
  const members = listMembers(gameState).filter((member) => isActiveMember(member));
  return members
    .map((member) => normalizeGraduationRiskMember(member, crisisById.get(clean(member.id))))
    .filter((member) => member.graduationRisk >= 20 || member.loyalty <= 58 || member.careerRiskTier !== 'low')
    .sort((left, right) => right.priorityScore - left.priorityScore || left.name.localeCompare(right.name, 'zh-HK'));
}

export function buildRecruitGraduationOverview(gameState) {
  ensureRecruitGraduationState(gameState);
  const crisis = evaluateCareerCrisis(gameState);
  const members = listMembers(gameState).filter(isActiveMember);
  const riskMembers = listGraduationRisks(gameState, crisis);
  const market = listRecruitCandidates(gameState);
  const latestAction = latest(gameState.records.recruitGraduationLedger);
  const scanProfiles = Object.values(SCAN_PROFILE).map((profile) => ({
    ...profile,
    affordable: num(gameState?.global?.funds, 0) >= profile.cost,
  }));

  return {
    funds: roundMoney(num(gameState?.global?.funds, 0)),
    activeMemberCount: members.length,
    market,
    marketCount: market.length,
    highPaCount: market.filter((candidate) => candidate.potentialAbility >= 16).length,
    riskMembers,
    riskCount: riskMembers.length,
    criticalRiskCount: riskMembers.filter((member) => member.riskTone === 'critical').length,
    crisisSummary: crisis.summary,
    scanProfiles,
    lastScanTick: gameState.recruitment.lastScanTick,
    lastScanDate: clean(gameState.recruitment.lastScanDate),
    graduatedCount: gameState.records.graduatedMembers.length,
    latestAction,
    permanentFanTrustPenalty: round2(num(gameState?.flags?.recruitGraduation?.permanentFanTrustPenalty, 0)),
    exploitGraduations: Math.max(0, Math.round(num(gameState?.flags?.recruitGraduation?.exploitGraduations, 0))),
  };
}

export function scanRecruitCandidates(gameState, options = {}) {
  ensureRecruitGraduationState(gameState);
  const profile = SCAN_PROFILE[clean(options.profileKey)] || SCAN_PROFILE.local;
  const funds = roundMoney(num(gameState?.global?.funds, 0));
  if (funds < profile.cost) {
    return {
      ok: false,
      reason: 'insufficient-funds',
      availableFunds: funds,
      requiredFunds: profile.cost,
    };
  }

  gameState.global.funds = roundMoney(funds - profile.cost);
  const producer = normalizeProducerProfile(gameState?.producer);
  const scouting = num(producer?.stats?.spotting, 0);
  const rng = createDeterministicRng(`${gameState?.meta?.seed || 1}:${currentTick(gameState)}:${gameState.recruitment.scanHistory.length}:${profile.key}`);
  const candidates = [];

  for (let index = 0; index < profile.count; index += 1) {
    candidates.push(createRecruitCandidate(gameState, profile, rng, {
      index,
      scouting,
    }));
  }

  gameState.recruitment.market.push(...candidates);
  gameState.recruitment.lastScanTick = currentTick(gameState);
  gameState.recruitment.lastScanDate = currentDate(gameState);

  const scanEntry = {
    id: `scan_${currentTick(gameState)}_${gameState.recruitment.scanHistory.length + 1}`,
    tick: currentTick(gameState),
    date: currentDate(gameState),
    profileKey: profile.key,
    cost: profile.cost,
    candidateIds: candidates.map((candidate) => candidate.id),
    bestPotentialAbility: Math.max(...candidates.map((candidate) => candidate.attributes.potential_ability)),
  };
  gameState.recruitment.scanHistory.push(scanEntry);

  appendImmediateFinanceEntry(gameState, {
    direction: FINANCE_DIRECTION.outflow,
    amount: profile.cost,
    description: `Recruit scan: ${profile.label}`,
    sourceType: 'recruitScan',
    sourceId: scanEntry.id,
    sourceLabel: profile.label,
    metadata: {
      profileKey: profile.key,
      candidateIds: scanEntry.candidateIds,
    },
  });

  const ledgerEntry = recordRecruitGraduationAction(gameState, {
    action: 'scan',
    message: `${profile.label} produced ${candidates.length} candidates.`,
    fundsDelta: roundMoney(-profile.cost),
    metadata: scanEntry,
  });

  refreshFinanceSummary(gameState);
  touchGameState(gameState);

  return {
    ok: true,
    profile,
    candidates: candidates.map((candidate) => normalizeCandidate(candidate)),
    fundsDelta: roundMoney(-profile.cost),
    scanEntry,
    ledgerEntry,
  };
}

export function recruitCandidate(gameState, candidateId, options = {}) {
  ensureRecruitGraduationState(gameState);
  const candidate = gameState.recruitment.market.find((item) => clean(item.id) === clean(candidateId));
  if (!candidate) return { ok: false, reason: 'candidate-not-found' };
  if (clean(candidate.status) === 'recruited') return { ok: false, reason: 'already-recruited' };

  const snapshot = normalizeCandidate(candidate);
  const funds = roundMoney(num(gameState?.global?.funds, 0));
  if (funds < snapshot.recruitCost) {
    return {
      ok: false,
      reason: 'insufficient-funds',
      availableFunds: funds,
      requiredFunds: snapshot.recruitCost,
    };
  }

  const member = createMemberRuntime({
    id: snapshot.memberId,
    profile: {
      id: snapshot.memberId,
      name_ja: snapshot.name,
      name_en: romanizeResearchName(snapshot.name),
      nickname: snapshot.nickname,
      generation: snapshot.generation,
      generationGroup: 'research',
      generationSort: snapshot.generationSort,
      status: 'active',
      role: 'Research Student',
      sourceTags: ['recruitment', 'researchStudent'],
    },
    attributes: {
      ...candidate.attributes,
      current_ability: snapshot.currentAbility,
      potential_ability: snapshot.potentialAbility,
      PA: snapshot.potentialAbility,
      CA: snapshot.currentAbility,
    },
    tags: ['研究生', snapshot.archetypeLabel, snapshot.potentialAbility >= 17 ? '高 PA 原石' : '育成候補'],
    traits: [snapshot.archetypeLabel],
    contract: {
      wage: Math.max(28000, roundMoney(snapshot.recruitCost * 0.012)),
      isProtected: false,
      cannotPersuade: false,
      rolePromise: 'research-development',
    },
    market: {
      fame: 2,
      salesMomentum: 0,
      merchPower: Math.max(0, snapshot.visualMarketability - 8),
      handshakePower: Math.max(0, snapshot.fanService - 8),
      mediaHeat: Math.max(0, snapshot.talk - 9),
    },
  });

  member.status.morale = clamp(72 + snapshot.scoutingGrade * 2, 0, 100);
  member.status.confidence = clamp(48 + snapshot.currentAbility * 1.8, 0, 100);
  member.status.loyalty = clamp(64 + Math.max(0, 17 - snapshot.potentialAbility), 0, 100);
  member.status.graduationRisk = 0;
  member.status.spotlightHunger = clamp(18 + snapshot.ambition, 0, 100);
  member.history.graduationsTalks.push({
    type: 'recruited',
    tick: currentTick(gameState),
    date: currentDate(gameState),
    note: clean(options.note) || 'Joined as a research student.',
  });

  gameState.members.byId[member.id] = member;
  if (!gameState.members.allIds.includes(member.id)) gameState.members.allIds.push(member.id);
  candidate.status = 'recruited';
  candidate.recruitedMemberId = member.id;
  candidate.recruitedAtTick = currentTick(gameState);
  candidate.recruitedAtDate = currentDate(gameState);
  gameState.global.funds = roundMoney(funds - snapshot.recruitCost);

  appendImmediateFinanceEntry(gameState, {
    direction: FINANCE_DIRECTION.outflow,
    amount: snapshot.recruitCost,
    description: `Research student signing: ${snapshot.name}`,
    sourceType: 'researchRecruit',
    sourceId: member.id,
    sourceLabel: snapshot.name,
    metadata: {
      candidateId: candidate.id,
      potentialAbility: snapshot.potentialAbility,
      currentAbility: snapshot.currentAbility,
    },
  });

  const ledgerEntry = recordRecruitGraduationAction(gameState, {
    action: 'recruit',
    memberId: member.id,
    memberName: snapshot.name,
    fundsDelta: roundMoney(-snapshot.recruitCost),
    message: `${snapshot.name} joined as a research student.`,
    metadata: {
      candidateId: candidate.id,
      potentialAbility: snapshot.potentialAbility,
      currentAbility: snapshot.currentAbility,
      archetype: snapshot.archetype,
    },
  });

  refreshFinanceSummary(gameState);
  touchGameState(gameState);

  return {
    ok: true,
    member,
    candidate: normalizeCandidate(candidate),
    fundsDelta: roundMoney(-snapshot.recruitCost),
    ledgerEntry,
  };
}

function persuasionTerms(gameState, risk) {
  const producer = normalizeProducerProfile(gameState?.producer);
  const member = getMember(gameState, risk.id);
  const producerBonus = round2(num(producer?.stats?.manManagement, 0) * 1.4 + num(producer?.stats?.businessPr, 0) * 0.5);
  const loyaltyBonus = round2(num(member?.status?.loyalty, 75) * 0.08);
  const difficulty = round2(48 + risk.graduationRisk * 0.28 + Math.max(0, risk.careerRiskScore - 50) * 0.35 + Math.max(0, 55 - risk.loyalty) * 0.24);
  return { producerBonus, loyaltyBonus, difficulty };
}

function persuasionOutcome(member, dieRoll, producerBonus, loyaltyBonus, difficulty) {
  const total = round2(dieRoll + producerBonus + loyaltyBonus);
  const success = total >= difficulty;
  const criticalSuccess = success && dieRoll >= 92;
  const criticalFailure = !success && dieRoll <= 8;

  const loyaltyDelta = success ? (criticalSuccess ? 18 : 12) : (criticalFailure ? -14 : -7);
  const riskDelta = success ? (criticalSuccess ? -32 : -22) : (criticalFailure ? 18 : 9);
  return { total, success, criticalSuccess, criticalFailure,
    loyalty: clamp(num(member.status.loyalty, 75) + loyaltyDelta, 0, 100),
    graduationRisk: clamp(num(member.status.graduationRisk, 0) + riskDelta, 0, 100) };
}

export function previewPersuasion(gameState, risk) {
  const member = getMember(gameState, risk.id);
  const { producerBonus, loyaltyBonus, difficulty } = persuasionTerms(gameState, risk);
  let wins = 0;
  const outcomes = {};
  for (let roll = 1; roll <= 100; roll++) {
    const result = persuasionOutcome(member, roll, producerBonus, loyaltyBonus, difficulty);
    if (result.success) wins++;
    const key = result.criticalSuccess ? '大成功' : result.criticalFailure ? '大失敗' : result.success ? '成功' : '失敗';
    outcomes[key] = { risk: round2(result.graduationRisk), loyalty: round2(result.loyalty) };
  }
  return { wins, outcomes };
}

export function persuadeGraduationRiskMember(gameState, memberId, options = {}) {
  ensureRecruitGraduationState(gameState);
  const member = getMember(gameState, memberId);
  if (!member || !isActiveMember(member)) return { ok: false, reason: 'member-not-found' };
  if (member.contracts?.cannotPersuade === true) return { ok: false, reason: 'cannot-persuade' };

  const crisis = evaluateCareerCrisis(gameState).all.find((item) => clean(item.memberId) === clean(member.id));
  const risk = normalizeGraduationRiskMember(member, crisis);
  const rng = createDeterministicRng(`${gameState?.meta?.seed || 1}:persuade:${member.id}:${currentTick(gameState)}:${gameState.records.recruitGraduationLedger.length}`);
  const dieRoll = 1 + Math.floor(rng() * 100);
  const { producerBonus, loyaltyBonus, difficulty } = persuasionTerms(gameState, risk);
  const { total, success, criticalSuccess, criticalFailure, loyalty, graduationRisk } = persuasionOutcome(member, dieRoll, producerBonus, loyaltyBonus, difficulty);
  member.status.loyalty = loyalty;
  member.status.graduationRisk = graduationRisk;

  if (success) {
    member.status.morale = clamp(num(member.status.morale, 80) + (criticalSuccess ? 8 : 4), 0, 100);
    member.status.confidence = clamp(num(member.status.confidence, 70) + 3, 0, 100);
    member.status.spotlightHunger = clamp(num(member.status.spotlightHunger, 0) - 8, 0, 100);
  } else {
    member.status.morale = clamp(num(member.status.morale, 80) - (criticalFailure ? 8 : 3), 0, 100);
    member.status.spotlightHunger = clamp(num(member.status.spotlightHunger, 0) + 5, 0, 100);
  }

  const talk = {
    type: 'persuasion',
    tick: currentTick(gameState),
    date: currentDate(gameState),
    success,
    dieRoll,
    total,
    difficulty,
    producerBonus,
    loyaltyBonus,
    criticalSuccess,
    criticalFailure,
  };
  if (!member.history) member.history = {};
  if (!Array.isArray(member.history.graduationsTalks)) member.history.graduationsTalks = [];
  member.history.graduationsTalks.push(talk);

  const ledgerEntry = recordRecruitGraduationAction(gameState, {
    action: success ? 'persuade-success' : 'persuade-failure',
    memberId: member.id,
    memberName: resolveMemberName(member),
    fundsDelta: 0,
    message: `${resolveMemberName(member)} persuasion ${success ? 'succeeded' : 'failed'}.`,
    metadata: talk,
  });

  touchGameState(gameState);

  return {
    ok: true,
    success,
    memberId: member.id,
    memberName: resolveMemberName(member),
    dieRoll,
    total,
    difficulty,
    producerBonus,
    loyaltyBonus,
    criticalSuccess,
    criticalFailure,
    after: normalizeGraduationRiskMember(member, crisis),
    ledgerEntry,
  };
}

export function graduationTerms(gameState, member, style) {
  const attrs = member.attributes || {};
  const popularity = num(attrs.popularity, 10);
  const currentAbility = num(attrs.current_ability || attrs.currentAbility || attrs.CA, 10);
  const potentialAbility = num(attrs.potential_ability || attrs.potentialAbility || attrs.PA, 10);
  const marketPower = num(member?.market?.fame, 0) + num(member?.market?.merchPower, 0) + num(member?.market?.handshakePower, 0);
  const baseRevenue = 680000 + popularity * 85000 + currentAbility * 52000 + marketPower * 46000;
  const revenue = style === GRADUATION_STYLE.exploit
    ? roundMoney(baseRevenue * 4.6 + potentialAbility * 180000)
    : roundMoney(baseRevenue * 1.05);
  const fanImpact = style === GRADUATION_STYLE.exploit
    ? {
        trust: -8.5,
        goodwill: -5.8,
        wallet: -2.2,
        reputation: -2.8,
        boardTrust: -1.6,
        segmentTrust: { kamiOshi: -7, veteran: -4, theater: -4, sns: -5 },
        segmentRetention: { kamiOshi: -5, veteran: -2, theater: -2, sns: -3 },
      }
    : {
        trust: 1.2,
        goodwill: 3.2,
        wallet: 0.6,
        reputation: 1.4,
        boardTrust: 0.8,
        segmentTrust: { kamiOshi: 2, veteran: 1.5, theater: 1.2 },
        segmentRetention: { kamiOshi: 1.5, veteran: 1, theater: 1 },
      };

  const currentPenalty = num(gameState.flags?.recruitGraduation?.permanentFanTrustPenalty, 0);
  const penalty = clamp(currentPenalty + (style === GRADUATION_STYLE.exploit ? 4.5 : 0), 0, 45);
  return { revenue, fanImpact, currentAbility, potentialAbility, penalty };
}

export function approveGraduation(gameState, memberId, options = {}) {
  ensureRecruitGraduationState(gameState);
  const member = getMember(gameState, memberId);
  if (!member || !isActiveMember(member)) return { ok: false, reason: 'member-not-found' };

  const style = clean(options.style) === GRADUATION_STYLE.exploit ? GRADUATION_STYLE.exploit : GRADUATION_STYLE.warm;
  const memberName = resolveMemberName(member);
  const { revenue, fanImpact, currentAbility, potentialAbility, penalty } = graduationTerms(gameState, member, style);
  applyFanEventImpact(gameState, fanImpact);
  if (style === GRADUATION_STYLE.exploit) {
    gameState.flags.recruitGraduation.exploitGraduations += 1;
    gameState.flags.recruitGraduation.permanentFanTrustPenalty = penalty;
    enforcePermanentFanTrustCap(gameState);
  }

  gameState.global.funds = roundMoney(num(gameState?.global?.funds, 0) + revenue);
  appendImmediateFinanceEntry(gameState, {
    direction: FINANCE_DIRECTION.inflow,
    amount: revenue,
    description: style === GRADUATION_STYLE.exploit
      ? `Exploit graduation monetization: ${memberName}`
      : `Warm graduation farewell: ${memberName}`,
    sourceType: 'graduation',
    sourceId: member.id,
    sourceLabel: memberName,
    metadata: {
      style,
      memberId: member.id,
      memberName,
      fanImpact,
      permanentFanTrustPenalty: num(gameState.flags.recruitGraduation.permanentFanTrustPenalty, 0),
    },
  });

  const clearedAssignments = clearMemberAssignments(gameState, member.id);
  member.profile.status = 'graduated';
  member.status.availabilityLock = true;
  member.status.availabilityLockReason = 'graduated';
  member.status.graduationRisk = 0;
  member.status.loyalty = style === GRADUATION_STYLE.exploit
    ? clamp(num(member.status.loyalty, 75) - 18, 0, 100)
    : clamp(num(member.status.loyalty, 75) + 8, 0, 100);

  gameState.members.allIds = gameState.members.allIds.filter((id) => clean(id) !== clean(member.id));
  const graduationRecord = {
    id: `graduation_${member.id}_${currentTick(gameState)}`,
    memberId: member.id,
    memberName,
    style,
    tick: currentTick(gameState),
    date: currentDate(gameState),
    revenue,
    fanImpact,
    clearedAssignments,
    potentialAbility,
    currentAbility,
  };
  gameState.records.graduatedMembers.push(graduationRecord);
  gameState.records.hallOfFame.push({
    ...graduationRecord,
    title: style === GRADUATION_STYLE.exploit ? 'Controversial Cashout Graduation' : 'Warm Farewell Graduation',
  });

  if (!member.history) member.history = {};
  if (!Array.isArray(member.history.graduationsTalks)) member.history.graduationsTalks = [];
  member.history.graduationsTalks.push({
    type: 'approved-graduation',
    ...graduationRecord,
  });

  const ledgerEntry = recordRecruitGraduationAction(gameState, {
    action: style === GRADUATION_STYLE.exploit ? 'graduation-exploit' : 'graduation-warm',
    memberId: member.id,
    memberName,
    fundsDelta: revenue,
    message: `${memberName} graduation approved (${style}).`,
    metadata: graduationRecord,
  });

  refreshFinanceSummary(gameState);
  touchGameState(gameState);

  return {
    ok: true,
    memberId: member.id,
    memberName,
    style,
    revenue,
    fanImpact,
    clearedAssignments,
    graduationRecord,
    ledgerEntry,
    permanentFanTrustPenalty: num(gameState.flags.recruitGraduation.permanentFanTrustPenalty, 0),
  };
}

export function enforcePermanentFanTrustCap(gameState) {
  const penalty = clamp(num(gameState?.flags?.recruitGraduation?.permanentFanTrustPenalty, 0), 0, 45);
  if (!gameState?.global || penalty <= 0) return gameState;
  gameState.global.fanTrust = clamp(num(gameState.global.fanTrust, 0), 0, Math.max(0, 100 - penalty));
  return gameState;
}

function createRecruitCandidate(gameState, profile, rng, context = {}) {
  const namePair = NAME_SEEDS[Math.floor(rng() * NAME_SEEDS.length)] || NAME_SEEDS[0];
  const serial = `${currentTick(gameState)}_${gameState.recruitment.market.length + context.index + 1}`;
  const scouting = num(context.scouting, 0);
  const pa = clamp(
    Math.round(profile.paFloor + profile.scoutingBonus + scouting * 0.18 + rng() * 6 - rng() * 2),
    8,
    20
  );
  const ca = clamp(Math.round(4 + rng() * 7 + Math.max(0, pa - 15) * 0.3), 2, Math.min(15, pa));
  const archetype = chooseArchetype(rng, pa, ca);
  const ambition = clamp(Math.round(8 + rng() * 9 + Math.max(0, pa - 15)), 1, 20);
  const fanService = clamp(Math.round(7 + rng() * 9 + (archetype === 'handshake' ? 3 : 0)), 1, 20);
  const visualMarketability = clamp(Math.round(7 + rng() * 9 + (archetype === 'visual' ? 3 : 0)), 1, 20);
  const talk = clamp(Math.round(6 + rng() * 9 + (archetype === 'variety' ? 4 : 0)), 1, 20);
  const dance = clamp(Math.round(ca + rng() * 4 + (archetype === 'stage' ? 3 : 0)), 1, 20);
  const vocal = clamp(Math.round(ca + rng() * 4 + (archetype === 'vocal' ? 3 : 0)), 1, 20);

  rng(); // Preserve the seeded rolls following the former generation draw.
  return {
    id: `candidate_${serial}`,
    memberId: `research_${serial}`,
    status: 'scouted',
    name: `${namePair[0]} ${namePair[1]}`,
    nickname: namePair[1],
    generation: GENERATED_GENERATION,
    generationSort: 23,
    archetype,
    scanProfileKey: profile.key,
    scanTick: currentTick(gameState),
    scanDate: currentDate(gameState),
    attributes: {
      current_ability: ca,
      potential_ability: pa,
      CA: ca,
      PA: pa,
      ambition,
      fan_service: fanService,
      visual_marketability: visualMarketability,
      talk,
      dance,
      vocal,
      popularity: clamp(Math.round(5 + rng() * 8), 1, 20),
      stage_presence: clamp(Math.round(6 + rng() * 9 + (archetype === 'stage' ? 3 : 0)), 1, 20),
      professionalism: clamp(Math.round(7 + rng() * 9), 1, 20),
      work_rate: clamp(Math.round(8 + rng() * 8), 1, 20),
      pressure: clamp(Math.round(5 + rng() * 10), 1, 20),
      adaptability: clamp(Math.round(7 + rng() * 9), 1, 20),
    },
  };
}

function normalizeCandidate(candidate = {}) {
  const attrs = candidate.attributes || {};
  const potentialAbility = clamp(Math.round(num(attrs.potential_ability || attrs.potentialAbility || attrs.PA, 0)), 0, 20);
  const currentAbility = clamp(Math.round(num(attrs.current_ability || attrs.currentAbility || attrs.CA, 0)), 0, 20);
  const ambition = clamp(Math.round(num(attrs.ambition, 0)), 0, 20);
  const fanService = clamp(Math.round(num(attrs.fan_service || attrs.fanService, 0)), 0, 20);
  const visualMarketability = clamp(Math.round(num(attrs.visual_marketability || attrs.visualMarketability, 0)), 0, 20);
  const talk = clamp(Math.round(num(attrs.talk, 0)), 0, 20);
  const scoutingGrade = clamp(Math.round((potentialAbility - currentAbility) * 0.55 + ambition * 0.18 + fanService * 0.12), 0, 20);
  const recruitCost = roundMoney(260000 + potentialAbility * 95000 + currentAbility * 52000 + scoutingGrade * 38000);

  return {
    id: clean(candidate.id),
    memberId: clean(candidate.memberId),
    status: clean(candidate.status) || 'scouted',
    name: clean(candidate.name) || '研究生候補',
    nickname: clean(candidate.nickname),
    generation: clean(candidate.memberId).startsWith('research_') ? GENERATED_GENERATION : clean(candidate.generation) || '研究生',
    generationSort: clean(candidate.memberId).startsWith('research_') ? 23 : num(candidate.generationSort, 20),
    archetype: clean(candidate.archetype) || 'balanced',
    archetypeLabel: formatArchetype(candidate.archetype),
    scanProfileKey: clean(candidate.scanProfileKey),
    scanTick: num(candidate.scanTick, 0),
    scanDate: clean(candidate.scanDate),
    potentialAbility,
    currentAbility,
    ambition,
    fanService,
    visualMarketability,
    talk,
    scoutingGrade,
    recruitCost,
    priorityScore: round2(potentialAbility * 4 + scoutingGrade * 2 + currentAbility * 1.4 + ambition * 0.8),
    recruitedMemberId: clean(candidate.recruitedMemberId),
  };
}

function normalizeGraduationRiskMember(member = {}, crisis = null) {
  const loyalty = round2(num(member?.status?.loyalty, 75));
  const graduationRisk = round2(num(member?.status?.graduationRisk, 0));
  const careerRiskScore = round2(num(crisis?.riskScore, 0));
  const careerRiskTier = clean(crisis?.riskTier) || 'low';
  const priorityScore = round2(graduationRisk * 1.2 + Math.max(0, 70 - loyalty) * 0.9 + careerRiskScore * 0.7);
  let riskTone = 'watch';
  if (graduationRisk >= 70 || loyalty <= 35 || careerRiskTier === 'critical') riskTone = 'critical';
  else if (graduationRisk >= 45 || loyalty <= 50 || careerRiskTier === 'high') riskTone = 'high';

  return {
    id: clean(member?.id),
    name: resolveMemberName(member),
    generation: clean(member?.profile?.generation) || '未定',
    role: clean(member?.profile?.role),
    loyalty,
    graduationRisk,
    morale: round2(num(member?.status?.morale, 80)),
    confidence: round2(num(member?.status?.confidence, 70)),
    spotlightHunger: round2(num(member?.status?.spotlightHunger, 0)),
    fanPressure: round2(num(member?.status?.fanPressure, 0)),
    careerRiskScore,
    careerRiskTier,
    priorityScore,
    riskTone,
    cannotPersuade: member?.contracts?.cannotPersuade === true,
    isProtected: member?.contracts?.isProtected === true,
    latestTalk: latest(member?.history?.graduationsTalks),
  };
}

function recordRecruitGraduationAction(gameState, payload = {}) {
  ensureRecruitGraduationState(gameState);
  const ledger = gameState.records.recruitGraduationLedger;
  const entry = {
    id: `recruit_grad_${currentTick(gameState)}_${ledger.length + 1}`,
    tick: currentTick(gameState),
    date: currentDate(gameState),
    action: clean(payload.action),
    message: clean(payload.message),
    memberId: clean(payload.memberId),
    memberName: clean(payload.memberName),
    fundsDelta: roundMoney(num(payload.fundsDelta, 0)),
    metadata: clonePlain(payload.metadata),
  };
  ledger.push(entry);
  if (ledger.length > RECRUIT_GRADUATION_LEDGER_LIMIT) {
    ledger.splice(0, ledger.length - RECRUIT_GRADUATION_LEDGER_LIMIT);
  }
  return entry;
}

function appendImmediateFinanceEntry(gameState, payload = {}) {
  const finance = ensureFinanceState(gameState);
  const entry = createFinanceEntry({
    stream: FINANCE_STREAM.misc,
    category: payload.direction === FINANCE_DIRECTION.inflow ? 'graduation_revenue' : 'recruitment_cost',
    settleImmediately: true,
    ...payload,
  }, {
    gameState,
    phase: 'recruit-graduation',
    bookedBy: 'recruitGraduationUI',
  });
  if (!entry) return null;

  entry.status = FINANCE_ENTRY_STATUS.settled;
  entry.settledAtTick = currentTick(gameState);
  entry.settledAtDate = currentDate(gameState);
  entry.settledBy = 'recruitGraduationUI';
  entry.settlementId = `recruit_graduation_${currentTick(gameState)}`;
  finance.ledger.push(entry);
  if (finance.ledger.length > MAX_FINANCE_LEDGER_ENTRIES) {
    finance.ledger.splice(0, finance.ledger.length - MAX_FINANCE_LEDGER_ENTRIES);
  }
  return entry;
}

function clearMemberAssignments(gameState, memberId) {
  const lists = [
    gameState?.schedules?.calendar,
    gameState?.schedules?.pendingJobs,
    gameState?.schedules?.upcomingLives,
    gameState?.schedules?.staffTasks,
  ].filter(Array.isArray);
  let clearedAssignments = 0;
  lists.forEach((items) => {
    items.forEach((entry) => {
      ['memberIds', 'requestedMemberIds', 'availableMemberIds', 'cast', 'frontIds'].forEach((key) => {
        if (Array.isArray(entry?.[key]) && entry[key].some((id) => clean(id) === clean(memberId))) {
          entry[key] = entry[key].filter((id) => clean(id) !== clean(memberId));
          clearedAssignments += 1;
        }
      });
      if (clean(entry?.centerId) === clean(memberId)) {
        entry.centerId = '';
        clearedAssignments += 1;
      }
    });
  });
  return clearedAssignments;
}

function chooseArchetype(rng, pa, ca) {
  const pool = pa >= 17
    ? ['stage', 'visual', 'vocal', 'handshake', 'variety', 'balanced']
    : ['balanced', 'stage', 'visual', 'variety'];
  if (ca <= 5 && pa >= 16) return 'raw-gem';
  return pool[Math.floor(rng() * pool.length)] || 'balanced';
}

function formatArchetype(archetype) {
  switch (clean(archetype)) {
    case 'stage': return '舞台型';
    case 'visual': return '視覺型';
    case 'vocal': return '歌唱型';
    case 'handshake': return '握手型';
    case 'variety': return '綜藝型';
    case 'raw-gem': return '原石型';
    default: return '均衡型';
  }
}

function romanizeResearchName(name) {
  return clean(name).replace(/\s+/g, ' ');
}

function isActiveMember(member) {
  return clean(member?.profile?.status || 'active') === 'active';
}

function resolveMemberName(member = {}) {
  return clean(member?.profile?.name_ja || member?.profile?.name_zh_hk || member?.profile?.name_en || member?.id) || 'Unknown Member';
}

function currentTick(gameState) {
  return Math.max(0, Math.round(num(gameState?.meta?.tick, 0)));
}

function currentDate(gameState) {
  return clean(gameState?.meta?.date);
}

function latest(list) {
  return Array.isArray(list) && list.length ? list[list.length - 1] : null;
}

function createDeterministicRng(seedInput) {
  let seed = hashString(seedInput);
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function hashString(value) {
  const text = clean(value) || 'seed';
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function roundMoney(value) {
  return Math.round(num(value, 0));
}

function round2(value) {
  return Math.round(num(value, 0) * 100) / 100;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, num(value, min)));
}

function num(...values) {
  for (const value of values) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function clean(value) {
  return String(value ?? '').trim();
}

function clonePlain(value) {
  if (!value || typeof value !== 'object') return {};
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return {};
  }
}
