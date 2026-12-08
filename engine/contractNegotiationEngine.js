import {
  getMember,
  listMembers,
  touchGameState,
} from '../state/gameState.js';

export const CONTRACT_NEGOTIATION_ENGINE_VERSION = '0.1.0';
export const CONTRACT_NEGOTIATION_LEDGER_LIMIT = 220;
export const CONTRACT_PROMISE_TYPE = Object.freeze({
  nextSingleCenter: 'next_single_center',
});

export const CONTRACT_OFFER_PACKAGES = Object.freeze({
  raiseBaseSalary: Object.freeze({
    key: 'raiseBaseSalary',
    label: '提高底薪',
    tone: 'safe',
    wageRate: 1.08,
    revenueShareDelta: 0,
    moraleDelta: 5,
    loyaltyDelta: 6,
    confidenceDelta: 2,
    graduationRiskDelta: -4,
    chanceBonus: 18,
    description: '用高於要求的底薪穩住爆紅成員，現金壓力最大，但最少後患。',
  }),
  promiseCenter: Object.freeze({
    key: 'promiseCenter',
    label: '承諾下一單中心位',
    tone: 'risky',
    wageRate: 0.78,
    revenueShareDelta: 0,
    moraleDelta: 7,
    loyaltyDelta: 12,
    confidenceDelta: 4,
    graduationRiskDelta: -6,
    chanceBonus: 26,
    createsCenterPromise: true,
    description: '用中心位承諾換取較低續約薪金；若下一張單曲反悔，忠誠度會跌至冰點。',
  }),
  revenueShare: Object.freeze({
    key: 'revenueShare',
    label: '增加抽成比例',
    tone: 'balanced',
    wageRate: 0.9,
    revenueShareDelta: 0.06,
    moraleDelta: 4,
    loyaltyDelta: 7,
    confidenceDelta: 2,
    graduationRiskDelta: -4,
    chanceBonus: 14,
    description: '用抽成分享爆紅收益，降低固定底薪壓力，但未來大賣時成員分成會提高。',
  }),
  hardPayCut: Object.freeze({
    key: 'hardPayCut',
    label: '強行降薪',
    tone: 'danger',
    wageRate: 0.55,
    revenueShareDelta: -0.02,
    moraleDelta: -24,
    loyaltyDelta: -32,
    confidenceDelta: -12,
    graduationRiskDelta: 18,
    chanceBonus: -36,
    forced: true,
    performancePenalty: 0.18,
    description: '以管理層權力硬壓薪酬；短期省錢，但會引發消極士氣與表現下降。',
  }),
});

export function ensureContractNegotiationState(gameState) {
  if (!gameState || typeof gameState !== 'object') {
    throw new Error('ensureContractNegotiationState() requires a valid gameState.');
  }
  if (!gameState.records || typeof gameState.records !== 'object') gameState.records = {};
  if (!Array.isArray(gameState.records.contractNegotiationLedger)) {
    gameState.records.contractNegotiationLedger = [];
  }
  listMembers(gameState).forEach((member) => normalizeMemberContract(member));
  return gameState.records.contractNegotiationLedger;
}

export function buildContractNegotiationOverview(gameState, options = {}) {
  ensureContractNegotiationState(gameState);
  const selectedMemberId = clean(options.selectedMemberId);
  const candidates = listMembers(gameState)
    .map((member) => buildContractMemberSnapshot(gameState, member))
    .sort((left, right) =>
      Number(right.isUrgent) - Number(left.isUrgent) ||
      right.heatScore - left.heatScore ||
      left.weeksRemaining - right.weeksRemaining ||
      right.demandGap - left.demandGap
    );
  const selectedMember =
    candidates.find((member) => member.id === selectedMemberId) ||
    candidates.find((member) => member.isUrgent) ||
    candidates[0] ||
    null;
  const offerCards = selectedMember
    ? Object.values(CONTRACT_OFFER_PACKAGES).map((pkg) => buildOfferCard(selectedMember, pkg))
    : [];
  const activePromises = candidates.flatMap((member) =>
    member.activePromises.map((promise) => ({
      ...promise,
      memberId: member.id,
      memberName: member.name,
    }))
  );
  const ledger = gameState.records.contractNegotiationLedger.slice(-10).reverse();

  return {
    version: CONTRACT_NEGOTIATION_ENGINE_VERSION,
    candidates,
    selectedMember,
    offerCards,
    activePromises,
    ledger,
    urgentCount: candidates.filter((member) => member.isUrgent).length,
    expiringCount: candidates.filter((member) => member.contractStatus === 'expiring' || member.contractStatus === 'expired').length,
    totalMonthlyBaseWage: roundMoney(candidates.reduce((sum, member) => sum + num(member.currentWage, 0), 0)),
    projectedDemandLoad: roundMoney(candidates.reduce((sum, member) => sum + num(member.renewalDemand, 0), 0)),
    latestAction: ledger[0] ?? null,
  };
}

export function negotiateMemberContract(gameState, memberId, offerKey) {
  ensureContractNegotiationState(gameState);
  const member = getMember(gameState, memberId);
  if (!member) return { ok: false, reason: 'member-not-found' };
  const pkg = CONTRACT_OFFER_PACKAGES[clean(offerKey)];
  if (!pkg) return { ok: false, reason: 'offer-not-found' };

  const before = buildContractMemberSnapshot(gameState, member);
  const offer = buildOfferCard(before, pkg);
  const roll = deterministicRoll(`${gameState?.meta?.seed || 1}:contract:${member.id}:${currentTick(gameState)}:${gameState.records.contractNegotiationLedger.length}:${pkg.key}`);
  const accepted = pkg.forced || roll <= offer.acceptanceChance;
  const contract = normalizeMemberContract(member);

  if (!accepted) {
    applyStatusDelta(member, {
      moraleDelta: -5,
      loyaltyDelta: -7,
      confidenceDelta: -3,
      graduationRiskDelta: 5,
    });
    const ledgerEntry = recordContractAction(gameState, {
      action: 'rejected-offer',
      member,
      offer,
      packageKey: pkg.key,
      roll,
      accepted: false,
      message: `${before.name} 未接受「${pkg.label}」方案。`,
    });
    touchGameState(gameState);
    return {
      ok: true,
      accepted: false,
      member: buildContractMemberSnapshot(gameState, member),
      offer,
      roll,
      ledgerEntry,
    };
  }

  const previousWage = num(contract.wage, 0);
  const previousRevenueShare = num(contract.revenueShare, 0);
  contract.wage = offer.offeredWage;
  contract.revenueShare = round2(clamp(previousRevenueShare + num(pkg.revenueShareDelta, 0), 0, 0.3));
  contract.renewalDemand = estimateRenewalDemand(member, {
    currentWage: contract.wage,
    ignoreStoredDemand: true,
  });
  contract.termEndTick = currentTick(gameState) + 52;
  contract.termEnd = addDaysToDateKey(currentDate(gameState), 364);
  contract.lastNegotiatedTick = currentTick(gameState);
  contract.lastNegotiatedDate = currentDate(gameState);

  applyStatusDelta(member, pkg);

  let promise = null;
  if (pkg.createsCenterPromise) {
    promise = createCenterPromise(gameState, member);
    contract.promises.push(promise);
    contract.rolePromise = CONTRACT_PROMISE_TYPE.nextSingleCenter;
  }

  if (pkg.forced) {
    contract.dispute = {
      type: 'forced_pay_cut',
      activeUntilTick: currentTick(gameState) + 12,
      performancePenalty: num(pkg.performancePenalty, 0.18),
      createdAtTick: currentTick(gameState),
      createdAtDate: currentDate(gameState),
    };
    member.status.currentCondition = 'contract_dispute';
  }

  const ledgerEntry = recordContractAction(gameState, {
    action: pkg.forced ? 'forced-renewal' : 'renewal',
    member,
    offer,
    packageKey: pkg.key,
    roll,
    accepted: true,
    previousWage,
    previousRevenueShare,
    promise,
    message: `${before.name} 以「${pkg.label}」續約。`,
  });

  touchGameState(gameState);
  return {
    ok: true,
    accepted: true,
    member: buildContractMemberSnapshot(gameState, member),
    offer,
    roll,
    promise,
    ledgerEntry,
    wageDelta: roundMoney(contract.wage - previousWage),
    revenueShareDelta: round2(contract.revenueShare - previousRevenueShare),
  };
}

export function auditContractPromisesAfterSingle(gameState, project = {}) {
  ensureContractNegotiationState(gameState);
  const singleIndex = Array.isArray(gameState?.records?.singleHistory)
    ? gameState.records.singleHistory.length
    : 0;
  const centerId = clean(project?.lineup?.centerId || project?.centerId);
  const resolved = [];

  listMembers(gameState).forEach((member) => {
    const contract = normalizeMemberContract(member);
    contract.promises
      .filter((promise) => promise?.type === CONTRACT_PROMISE_TYPE.nextSingleCenter && promise.status === 'active')
      .forEach((promise) => {
        if (num(promise.dueSingleIndex, singleIndex) > singleIndex) return;

        if (clean(member.id) === centerId) {
          promise.status = 'fulfilled';
          promise.resolvedAtTick = currentTick(gameState);
          promise.resolvedAtDate = currentDate(gameState);
          promise.resolvedBySingleId = clean(project.id);
          applyStatusDelta(member, {
            moraleDelta: 4,
            loyaltyDelta: 8,
            confidenceDelta: 4,
            graduationRiskDelta: -8,
          });
          contract.rolePromise = '';
          resolved.push(recordContractAction(gameState, {
            action: 'promise-fulfilled',
            member,
            promise,
            singleId: clean(project.id),
            message: `${memberName(member)} 已獲安排承諾中的下一張單曲中心位。`,
          }));
          return;
        }

        promise.status = 'breached';
        promise.resolvedAtTick = currentTick(gameState);
        promise.resolvedAtDate = currentDate(gameState);
        promise.resolvedBySingleId = clean(project.id);
        promise.actualCenterId = centerId;
        member.status.loyalty = Math.min(num(member.status.loyalty, 75), 5);
        applyStatusDelta(member, {
          moraleDelta: -30,
          confidenceDelta: -16,
          graduationRiskDelta: 24,
          fanPressureDelta: 8,
        });
        member.status.currentCondition = 'contract_breach';
        contract.rolePromise = '';
        contract.dispute = {
          type: 'broken_center_promise',
          activeUntilTick: currentTick(gameState) + 18,
          performancePenalty: 0.22,
          createdAtTick: currentTick(gameState),
          createdAtDate: currentDate(gameState),
        };
        resolved.push(recordContractAction(gameState, {
          action: 'promise-breached',
          member,
          promise,
          singleId: clean(project.id),
          actualCenterId: centerId,
          message: `${memberName(member)} 未獲安排承諾中的下一張單曲中心位，忠誠度大幅下跌。`,
        }));
      });
  });

  if (resolved.length > 0) touchGameState(gameState);
  return resolved;
}

export function getContractPerformanceMultiplier(member, gameState = null) {
  const dispute = member?.contracts?.dispute;
  if (!dispute || typeof dispute !== 'object') return 1;
  const activeUntilTick = Number(dispute.activeUntilTick);
  const current = gameState ? currentTick(gameState) : 0;
  if (Number.isFinite(activeUntilTick) && activeUntilTick < current) return 1;
  return round2(clamp(1 - num(dispute.performancePenalty, 0), 0.62, 1));
}

function buildContractMemberSnapshot(gameState, member) {
  const contract = normalizeMemberContract(member);
  const currentWage = roundMoney(num(contract.wage, estimateBaseWage(member)));
  const heatScore = calculateMemberHeatScore(member);
  const renewalDemand = roundMoney(num(contract.renewalDemand, 0) || estimateRenewalDemand(member, { currentWage }));
  const weeksRemaining = resolveContractWeeksRemaining(gameState, contract);
  const activePromises = contract.promises
    .filter((promise) => promise && promise.status === 'active')
    .map((promise) => normalizePromiseSnapshot(gameState, promise));
  const demandGap = roundMoney(Math.max(0, renewalDemand - currentWage));
  const contractStatus = weeksRemaining <= 0
    ? 'expired'
    : weeksRemaining <= 8
      ? 'expiring'
      : heatScore >= 72 && demandGap >= currentWage * 0.35
        ? 'hot-demand'
        : 'stable';
  const isUrgent = contractStatus === 'expired' || contractStatus === 'expiring' || (heatScore >= 78 && demandGap >= currentWage * 0.5);

  return {
    id: clean(member.id),
    name: memberName(member),
    generation: clean(member.profile?.generation) || clean(member.profile?.generationLabel) || '',
    currentWage,
    renewalDemand,
    demandGap,
    revenueShare: round2(num(contract.revenueShare, 0)),
    termEnd: clean(contract.termEnd),
    termEndTick: contract.termEndTick ?? null,
    weeksRemaining,
    contractStatus,
    isUrgent,
    heatScore,
    heatLabel: heatScore >= 82 ? '爆紅' : heatScore >= 64 ? '上升期' : heatScore >= 42 ? '穩定' : '低熱度',
    morale: round1(num(member.status?.morale, 80)),
    loyalty: round1(num(member.status?.loyalty, 75)),
    confidence: round1(num(member.status?.confidence, 70)),
    graduationRisk: round1(num(member.status?.graduationRisk, 0)),
    fame: round1(num(member.market?.fame, 0)),
    mediaHeat: round1(num(member.market?.mediaHeat, 0)),
    handshakePower: round1(num(member.market?.handshakePower, 0)),
    merchPower: round1(num(member.market?.merchPower, 0)),
    popularity: round1(resolvePopularity(member)),
    activePromises,
    dispute: contract.dispute ?? null,
    performanceMultiplier: getContractPerformanceMultiplier(member, gameState),
  };
}

function buildOfferCard(memberSnapshot, pkg) {
  const forcedWage = memberSnapshot.currentWage > 0
    ? Math.min(memberSnapshot.currentWage * 0.72, memberSnapshot.renewalDemand * pkg.wageRate)
    : memberSnapshot.renewalDemand * pkg.wageRate;
  const offeredWage = pkg.forced
    ? roundToNearest(Math.max(0, forcedWage), 10000)
    : roundToNearest(memberSnapshot.renewalDemand * pkg.wageRate, 10000);
  const wageDelta = roundMoney(offeredWage - memberSnapshot.currentWage);
  const shareAfter = round2(clamp(num(memberSnapshot.revenueShare, 0) + num(pkg.revenueShareDelta, 0), 0, 0.3));
  const acceptanceChance = pkg.forced
    ? 100
    : round1(clamp(
        42 +
          num(pkg.chanceBonus, 0) +
          Math.max(0, offeredWage - memberSnapshot.renewalDemand) / Math.max(1, memberSnapshot.renewalDemand) * 30 +
          (shareAfter - memberSnapshot.revenueShare) * 140 -
          Math.max(0, memberSnapshot.heatScore - 70) * 0.35 -
          Math.max(0, 55 - memberSnapshot.loyalty) * 0.28,
        5,
        96
      ));

  return {
    key: pkg.key,
    label: pkg.label,
    tone: pkg.tone,
    description: pkg.description,
    offeredWage,
    wageDelta,
    revenueShareAfter: shareAfter,
    revenueShareDelta: round2(shareAfter - memberSnapshot.revenueShare),
    acceptanceChance,
    forced: Boolean(pkg.forced),
    createsCenterPromise: Boolean(pkg.createsCenterPromise),
    moraleDelta: num(pkg.moraleDelta, 0),
    loyaltyDelta: num(pkg.loyaltyDelta, 0),
    confidenceDelta: num(pkg.confidenceDelta, 0),
    graduationRiskDelta: num(pkg.graduationRiskDelta, 0),
    performancePenalty: num(pkg.performancePenalty, 0),
  };
}

function estimateRenewalDemand(member, options = {}) {
  const currentWage = roundMoney(num(options.currentWage, estimateBaseWage(member)));
  const stored = options.ignoreStoredDemand ? 0 : num(member?.contracts?.renewalDemand, 0);
  const heatScore = calculateMemberHeatScore(member);
  const ambition = num(member?.attributes?.ambition, 10);
  const leverage = 1.08 + heatScore / 95 + Math.max(0, ambition - 10) * 0.025;
  return roundToNearest(Math.max(stored, currentWage * leverage, estimateBaseWage(member) * 1.15), 10000);
}

function estimateBaseWage(member) {
  const heatScore = calculateMemberHeatScore(member);
  const ca = num(member?.attributes?.current_ability, member?.attributes?.currentAbility, member?.attributes?.CA, 70);
  return roundToNearest(90000 + heatScore * 4200 + Math.max(0, ca - 70) * 1200, 10000);
}

function calculateMemberHeatScore(member) {
  const popularity = resolvePopularity(member) * 5;
  return round1(clamp(
    popularity * 0.24 +
      num(member?.market?.fame, 0) * 0.24 +
      num(member?.market?.mediaHeat, 0) * 0.2 +
      num(member?.market?.handshakePower, 0) * 0.16 +
      num(member?.market?.merchPower, 0) * 0.1 +
      num(member?.status?.spotlightHunger, 0) * 0.06,
    0,
    100
  ));
}

function resolvePopularity(member) {
  return num(member?.attributes?.popularity, member?.attributes?.popularity_proxy, 10);
}

function resolveContractWeeksRemaining(gameState, contract = {}) {
  const current = currentTick(gameState);
  if (Number.isFinite(Number(contract.termEndTick))) {
    return Math.round(Number(contract.termEndTick) - current);
  }
  const termEnd = clean(contract.termEnd);
  const currentDateKey = currentDate(gameState);
  if (termEnd && /^\d{4}-\d{2}-\d{2}$/.test(termEnd) && /^\d{4}-\d{2}-\d{2}$/.test(currentDateKey)) {
    return Math.ceil((new Date(`${termEnd}T00:00:00Z`) - new Date(`${currentDateKey}T00:00:00Z`)) / (7 * 86400000));
  }
  return 999;
}

function createCenterPromise(gameState, member) {
  const ledgerSize = gameState.records.contractNegotiationLedger.length;
  const dueSingleIndex = Array.isArray(gameState?.records?.singleHistory)
    ? gameState.records.singleHistory.length + 1
    : 1;
  return {
    id: `contract_promise_${clean(member.id)}_${currentTick(gameState)}_${ledgerSize + 1}`,
    type: CONTRACT_PROMISE_TYPE.nextSingleCenter,
    label: '下一張單曲中心位',
    status: 'active',
    promisedAtTick: currentTick(gameState),
    promisedAtDate: currentDate(gameState),
    dueSingleIndex,
    dueByTick: currentTick(gameState) + 16,
    penalty: {
      loyaltyFloor: 5,
      moraleLoss: 30,
      confidenceLoss: 16,
      graduationRiskGain: 24,
    },
  };
}

function normalizePromiseSnapshot(gameState, promise = {}) {
  const currentSingleCount = Array.isArray(gameState?.records?.singleHistory)
    ? gameState.records.singleHistory.length
    : 0;
  const dueSingleIndex = Math.max(1, Math.round(num(promise.dueSingleIndex, currentSingleCount + 1)));
  return {
    id: clean(promise.id),
    type: clean(promise.type),
    label: clean(promise.label) || '下一張單曲中心位',
    status: clean(promise.status) || 'active',
    dueSingleIndex,
    dueByTick: promise.dueByTick ?? null,
    remainingSingles: Math.max(0, dueSingleIndex - currentSingleCount),
    promisedAtTick: promise.promisedAtTick ?? null,
    promisedAtDate: clean(promise.promisedAtDate),
  };
}

function normalizeMemberContract(member) {
  if (!member.contracts || typeof member.contracts !== 'object') member.contracts = {};
  const contract = member.contracts;
  if (!Number.isFinite(Number(contract.wage))) contract.wage = 0;
  if (!Number.isFinite(Number(contract.renewalDemand))) contract.renewalDemand = 0;
  if (!Number.isFinite(Number(contract.revenueShare))) contract.revenueShare = 0;
  if (!Array.isArray(contract.promises)) contract.promises = [];
  if (!('rolePromise' in contract)) contract.rolePromise = '';
  return contract;
}

function applyStatusDelta(member, delta = {}) {
  if (!member.status || typeof member.status !== 'object') member.status = {};
  member.status.morale = clamp(num(member.status.morale, 80) + num(delta.moraleDelta, 0), 0, 100);
  member.status.loyalty = clamp(num(member.status.loyalty, 75) + num(delta.loyaltyDelta, 0), 0, 100);
  member.status.confidence = clamp(num(member.status.confidence, 70) + num(delta.confidenceDelta, 0), 0, 100);
  member.status.graduationRisk = clamp(num(member.status.graduationRisk, 0) + num(delta.graduationRiskDelta, 0), 0, 100);
  member.status.fanPressure = clamp(num(member.status.fanPressure, 0) + num(delta.fanPressureDelta, 0), 0, 100);
}

function recordContractAction(gameState, payload = {}) {
  ensureContractNegotiationState(gameState);
  const ledger = gameState.records.contractNegotiationLedger;
  const member = payload.member ?? {};
  const entry = {
    id: `contract_${currentTick(gameState)}_${ledger.length + 1}`,
    tick: currentTick(gameState),
    date: currentDate(gameState),
    action: clean(payload.action),
    memberId: clean(member.id || payload.memberId),
    memberName: memberName(member) || clean(payload.memberName),
    packageKey: clean(payload.packageKey),
    offerLabel: clean(payload.offer?.label),
    accepted: payload.accepted ?? null,
    roll: payload.roll ?? null,
    offeredWage: roundMoney(payload.offer?.offeredWage),
    wageDelta: roundMoney(payload.offer?.wageDelta ?? payload.wageDelta),
    revenueShareAfter: round2(payload.offer?.revenueShareAfter),
    previousWage: roundMoney(payload.previousWage),
    previousRevenueShare: round2(payload.previousRevenueShare),
    promiseId: clean(payload.promise?.id),
    singleId: clean(payload.singleId),
    actualCenterId: clean(payload.actualCenterId),
    message: clean(payload.message),
    createdAt: new Date().toISOString(),
  };
  ledger.push(entry);
  if (ledger.length > CONTRACT_NEGOTIATION_LEDGER_LIMIT) {
    ledger.splice(0, ledger.length - CONTRACT_NEGOTIATION_LEDGER_LIMIT);
  }
  return entry;
}

function memberName(member) {
  return clean(member?.profile?.name_ja || member?.profile?.name || member?.profile?.nickname || member?.id);
}

function currentTick(gameState) {
  return Math.max(0, Math.round(num(gameState?.meta?.tick, 0)));
}

function currentDate(gameState) {
  return clean(gameState?.meta?.date || new Date().toISOString().slice(0, 10));
}

function addDaysToDateKey(dateKey, days) {
  const source = /^\d{4}-\d{2}-\d{2}$/.test(clean(dateKey)) ? new Date(`${dateKey}T00:00:00Z`) : new Date();
  source.setUTCDate(source.getUTCDate() + Math.round(num(days, 0)));
  return source.toISOString().slice(0, 10);
}

function deterministicRoll(seed) {
  const str = clean(seed);
  let hash = 2166136261;
  for (let index = 0; index < str.length; index += 1) {
    hash ^= str.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return 1 + (Math.abs(hash) % 100);
}

function roundToNearest(value, step = 1) {
  const normalizedStep = Math.max(1, Math.round(num(step, 1)));
  return Math.round(num(value, 0) / normalizedStep) * normalizedStep;
}

function roundMoney(value) {
  return Math.round(num(value, 0));
}

function round1(value) {
  return Math.round(num(value, 0) * 10) / 10;
}

function round2(value) {
  return Math.round(num(value, 0) * 100) / 100;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, num(value, min)));
}

function num(...values) {
  for (const value of values) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function clean(value) {
  return value == null ? '' : String(value).trim();
}

export default {
  CONTRACT_NEGOTIATION_ENGINE_VERSION,
  CONTRACT_NEGOTIATION_LEDGER_LIMIT,
  CONTRACT_PROMISE_TYPE,
  CONTRACT_OFFER_PACKAGES,
  ensureContractNegotiationState,
  buildContractNegotiationOverview,
  negotiateMemberContract,
  auditContractPromisesAfterSingle,
  getContractPerformanceMultiplier,
};
