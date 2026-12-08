import {
  createStaffRuntime,
  getStaff,
  listStaff,
  touchGameState,
} from '../state/gameState.js';
import {
  createFinanceEntry,
  DEFAULT_STAFF_MONTHLY_BUDGET,
  ensureFinanceState,
  FINANCE_DIRECTION,
  FINANCE_ENTRY_STATUS,
  FINANCE_STREAM,
  MAX_FINANCE_LEDGER_ENTRIES,
  refreshFinanceSummary,
} from './financeEngine.js';

export const STAFF_MANAGEMENT_ENGINE_VERSION = '0.1.0';
export const STAFF_LEDGER_LIMIT = 180;

export const STAFF_DEPARTMENT = Object.freeze({
  training: 'training',
  branding: 'branding',
  medical: 'medical',
  operations: 'operations',
});

export const STAFF_DEPARTMENT_LABELS = Object.freeze({
  [STAFF_DEPARTMENT.training]: '訓練與排練',
  [STAFF_DEPARTMENT.branding]: '宣傳與商品',
  [STAFF_DEPARTMENT.medical]: '復健與醫療',
  [STAFF_DEPARTMENT.operations]: '舞台營運',
});

const STAFF_RARITY_MULTIPLIER = Object.freeze({
  normal: 1,
  rare: 1.14,
  epic: 1.3,
  legendary: 1.52,
});

const STAFF_CATALOG_RAW = [
  {
    id: 'kayano_director',
    name: '茅野總監',
    role: 'Creative Director',
    department: STAFF_DEPARTMENT.branding,
    specialty: 'goods-premium-finish',
    style: 'technician',
    rarity: 'legendary',
    description: '高級總監，能大幅提升周邊質感、視覺統一感與大型宣傳完成度。',
    signingCost: 3200000,
    weeklySalary: 470000,
    upgradeBaseCost: 980000,
    level: 28,
    efficiency: 29,
    recoveryBoost: 0,
    moraleImpact: 2,
    injuryMitigation: 1,
    costControl: 6,
    brandingBoost: 18,
    tags: ['goods', 'branding', 'campaign'],
  },
  {
    id: 'inferno_choreographer',
    name: '地獄排舞師',
    role: 'Choreographer',
    department: STAFF_DEPARTMENT.training,
    specialty: 'limit-break-drill',
    style: 'hardliner',
    rarity: 'epic',
    description: '能逼出極限技術與整齊度，但高壓風格會明顯推高疲勞與 morale 代價。',
    signingCost: 2400000,
    weeklySalary: 360000,
    upgradeBaseCost: 760000,
    level: 24,
    efficiency: 27,
    recoveryBoost: 0,
    moraleImpact: -3,
    injuryMitigation: -1,
    costControl: 0,
    brandingBoost: 0,
    tags: ['training', 'rehearsal', 'fatigue-risk'],
  },
  {
    id: 'aoi_recovery_physio',
    name: '蒼井回復師',
    role: 'Physio',
    department: STAFF_DEPARTMENT.medical,
    specialty: 'rapid-rehab',
    style: 'nurturer',
    rarity: 'rare',
    description: '善於把重傷前紅線成員拉回安全區，對 recovery 與 injury countdown 幫助明顯。',
    signingCost: 1380000,
    weeklySalary: 210000,
    upgradeBaseCost: 420000,
    level: 19,
    efficiency: 18,
    recoveryBoost: 15,
    moraleImpact: 2,
    injuryMitigation: 12,
    costControl: 0,
    brandingBoost: 0,
    tags: ['medical', 'recovery', 'injury'],
  },
  {
    id: 'sora_pr_lead',
    name: '蒼空公關長',
    role: 'PR Director',
    department: STAFF_DEPARTMENT.branding,
    specialty: 'crisis-spin',
    style: 'showbiz',
    rarity: 'epic',
    description: '強化 campaign 節奏與媒體開口，亦能在危機時減少聲量損失。',
    signingCost: 1880000,
    weeklySalary: 285000,
    upgradeBaseCost: 520000,
    level: 22,
    efficiency: 22,
    recoveryBoost: 0,
    moraleImpact: 4,
    injuryMitigation: 0,
    costControl: 2,
    brandingBoost: 15,
    tags: ['pr', 'campaign', 'media'],
  },
  {
    id: 'mirai_photographer',
    name: '未來攝影總手',
    role: 'Photographer',
    department: STAFF_DEPARTMENT.branding,
    specialty: 'visual-market-fit',
    style: 'technician',
    rarity: 'rare',
    description: '強項在於提升視覺市場化同 photo set / poster 完成度。',
    signingCost: 1180000,
    weeklySalary: 180000,
    upgradeBaseCost: 360000,
    level: 17,
    efficiency: 20,
    recoveryBoost: 0,
    moraleImpact: 1,
    injuryMitigation: 0,
    costControl: 1,
    brandingBoost: 11,
    tags: ['photography', 'goods', 'poster'],
  },
  {
    id: 'nami_stage_manager',
    name: '浪花舞監',
    role: 'Stage Manager',
    department: STAFF_DEPARTMENT.operations,
    specialty: 'turnaround-control',
    style: 'disciplinarian',
    rarity: 'rare',
    description: '善於壓縮轉場與 rehearsal 浪費，但對團隊氣氛比較嚴厲。',
    signingCost: 980000,
    weeklySalary: 160000,
    upgradeBaseCost: 340000,
    level: 16,
    efficiency: 18,
    recoveryBoost: 0,
    moraleImpact: -1,
    injuryMitigation: 1,
    costControl: 7,
    brandingBoost: 2,
    tags: ['operations', 'stage', 'live'],
  },
  {
    id: 'reo_line_producer',
    name: '玲央營運製片',
    role: 'Operations Manager',
    department: STAFF_DEPARTMENT.operations,
    specialty: 'budget-discipline',
    style: 'neutral',
    rarity: 'normal',
    description: '性價比高，能穩住週排程與成本控制，適合撐住月度 staff 預算。',
    signingCost: 720000,
    weeklySalary: 130000,
    upgradeBaseCost: 240000,
    level: 14,
    efficiency: 16,
    recoveryBoost: 0,
    moraleImpact: 1,
    injuryMitigation: 1,
    costControl: 12,
    brandingBoost: 2,
    tags: ['operations', 'budget', 'schedule'],
  },
];

export const STAFF_CANDIDATE_CATALOG = Object.freeze(
  STAFF_CATALOG_RAW.map((entry) => Object.freeze({ ...entry, tags: Object.freeze([...(entry.tags ?? [])]) }))
);

export function ensureStaffManagementState(gameState) {
  if (!gameState || typeof gameState !== 'object') {
    throw new Error('ensureStaffManagementState() requires a valid gameState.');
  }

  if (!gameState.staff || typeof gameState.staff !== 'object') {
    gameState.staff = { byId: {}, allIds: [] };
  }
  if (!gameState.staff.byId || typeof gameState.staff.byId !== 'object') gameState.staff.byId = {};
  if (!Array.isArray(gameState.staff.allIds)) gameState.staff.allIds = [];
  if (!gameState.staff.management || typeof gameState.staff.management !== 'object') {
    gameState.staff.management = {
      version: STAFF_MANAGEMENT_ENGINE_VERSION,
      notes: [],
    };
  }

  if (!gameState.records || typeof gameState.records !== 'object') gameState.records = {};
  if (!Array.isArray(gameState.records.staffLedger)) gameState.records.staffLedger = [];

  const finance = ensureFinanceState(gameState);
  if (!finance.settings?.staff || typeof finance.settings.staff !== 'object') {
    finance.settings.staff = {};
  }
  if (!Number.isFinite(Number(finance.settings.staff.monthlyBudget))) {
    finance.settings.staff.monthlyBudget = DEFAULT_STAFF_MONTHLY_BUDGET;
  }

  return gameState.staff.management;
}

export function calculateStaffMonthlyPayroll(gameState) {
  return roundMoney(
    listStaff(gameState).reduce((sum, staff) => sum + Math.max(0, num(staff?.status?.salary, 0) * 4), 0)
  );
}

export function buildStaffManagementOverview(gameState) {
  ensureStaffManagementState(gameState);

  const finance = ensureFinanceState(gameState);
  const monthlyBudget = Math.max(0, roundMoney(num(finance?.settings?.staff?.monthlyBudget, DEFAULT_STAFF_MONTHLY_BUDGET)));
  const roster = listStaff(gameState)
    .map((staff) => normalizeStaffRuntime(staff))
    .sort((left, right) => right.totalPower - left.totalPower || left.name.localeCompare(right.name, 'zh-HK'));
  const monthlyPayroll = calculateStaffMonthlyPayroll(gameState);
  const weeklyPayroll = roundMoney(monthlyPayroll / 4);
  const overBudgetAmount = Math.max(0, roundMoney(monthlyPayroll - monthlyBudget));
  const budgetRemaining = roundMoney(monthlyBudget - monthlyPayroll);
  const topStaff = roster[0] ?? null;
  const candidateSet = new Set(roster.map((staff) => clean(staff.candidateId)).filter(Boolean));

  const coverage = buildCoverageSummary(roster);
  const criticalGaps = [STAFF_DEPARTMENT.training, STAFF_DEPARTMENT.branding, STAFF_DEPARTMENT.medical]
    .filter((department) => num(coverage[department]?.count, 0) <= 0);
  const softGaps = [STAFF_DEPARTMENT.operations]
    .filter((department) => num(coverage[department]?.count, 0) <= 0);
  const alerts = [];

  if (overBudgetAmount > 0) {
    alerts.push({
      level: 'danger',
      title: '月度 staff 預算超支',
      message: `目前 payroll 已超出 ${formatYen(overBudgetAmount)}，再唔整理會壓住你嘅成長資金。`,
    });
  }

  criticalGaps.forEach((department) => {
    alerts.push({
      level: 'warning',
      title: `${resolveDepartmentLabel(department)} 尚未成形`,
      message: `目前冇 ${resolveDepartmentLabel(department)} 核心 staff，相關系統加成會明顯偏弱。`,
    });
  });

  if (!roster.length) {
    alerts.push({
      level: 'warning',
      title: '營運部仍未起班',
      message: '你而家幾乎係裸跑，建議先補 training、branding 或 medical 其中一條核心線。',
    });
  } else if (!alerts.length && softGaps.length > 0) {
    alerts.push({
      level: 'notice',
      title: '可以考慮補 operations 支援',
      message: '營運後勤未算完整，但目前仍可先靠核心 staff 運作。',
    });
  }

  const latestAction = gameState.records.staffLedger.length
    ? gameState.records.staffLedger[gameState.records.staffLedger.length - 1]
    : null;

  const market = STAFF_CANDIDATE_CATALOG
    .map((candidate) => normalizeCandidateSnapshot(candidate, {
      employed: candidateSet.has(candidate.id),
      monthlyBudget,
      monthlyPayroll,
    }))
    .sort((left, right) => Number(left.employed) - Number(right.employed) || right.totalPower - left.totalPower);

  return {
    monthlyBudget,
    monthlyPayroll,
    weeklyPayroll,
    budgetRemaining,
    overBudgetAmount,
    budgetPressure: monthlyBudget > 0 ? round2(monthlyPayroll / monthlyBudget) : 0,
    funds: roundMoney(num(gameState?.global?.funds, 0)),
    headcount: roster.length,
    latestAction,
    topStaff,
    coverage,
    criticalGaps,
    softGaps,
    alerts,
    roster,
    market,
  };
}

export function hireStaffCandidate(gameState, candidateId, options = {}) {
  ensureStaffManagementState(gameState);
  const candidate = findCandidate(candidateId);
  if (!candidate) return { ok: false, reason: 'candidate-not-found' };

  const existing = listStaff(gameState).find((staff) => clean(staff?.profile?.candidateId) === candidate.id);
  if (existing) {
    return {
      ok: false,
      reason: 'candidate-already-employed',
      staffId: existing.id,
    };
  }

  const funds = roundMoney(num(gameState?.global?.funds, 0));
  if (funds < candidate.signingCost) {
    return {
      ok: false,
      reason: 'insufficient-funds',
      availableFunds: funds,
      requiredFunds: candidate.signingCost,
    };
  }

  const runtime = createStaffRuntime({
    id: `staff_${candidate.id}`,
    candidateId: candidate.id,
    name: candidate.name,
    role: candidate.role,
    department: candidate.department,
    specialty: candidate.specialty,
    style: candidate.style,
    rarity: candidate.rarity,
    description: candidate.description,
    level: candidate.level,
    efficiency: candidate.efficiency,
    recoveryBoost: candidate.recoveryBoost,
    moraleImpact: candidate.moraleImpact,
    injuryMitigation: candidate.injuryMitigation,
    costControl: candidate.costControl,
    brandingBoost: candidate.brandingBoost,
    salary: candidate.weeklySalary,
    signingCost: candidate.signingCost,
    upgradeBaseCost: candidate.upgradeBaseCost,
    hireSource: clean(options.hireSource) || 'ui_staff_management',
    joinedAtTick: currentTick(gameState),
    joinedAtDate: currentDate(gameState),
    tags: [...(candidate.tags ?? [])],
  });

  gameState.staff.byId[runtime.id] = runtime;
  if (!gameState.staff.allIds.includes(runtime.id)) {
    gameState.staff.allIds.push(runtime.id);
  }

  gameState.global.funds = roundMoney(funds - candidate.signingCost);
  const financeEntry = appendImmediateStaffLedgerEntry(gameState, {
    direction: FINANCE_DIRECTION.outflow,
    amount: candidate.signingCost,
    description: `Staff signing fee: ${candidate.name}`,
    sourceId: runtime.id,
    sourceLabel: candidate.name,
    metadata: {
      action: 'hire',
      candidateId: candidate.id,
      department: candidate.department,
    },
  });

  const staffLedgerEntry = recordStaffAction(gameState, runtime, {
    action: 'hire',
    fundsDelta: roundMoney(-candidate.signingCost),
    message: `Signed ${candidate.name}.`,
    metadata: {
      candidateId: candidate.id,
      department: candidate.department,
    },
  });

  refreshFinanceSummary(gameState);
  touchGameState(gameState);

  return {
    ok: true,
    staff: normalizeStaffRuntime(runtime),
    financeEntry,
    staffLedgerEntry,
    fundsDelta: roundMoney(-candidate.signingCost),
    monthlyPayroll: calculateStaffMonthlyPayroll(gameState),
  };
}

export function fireStaffMember(gameState, staffId, options = {}) {
  ensureStaffManagementState(gameState);
  const staff = getStaff(gameState, staffId);
  if (!staff) return { ok: false, reason: 'staff-not-found' };

  const snapshot = normalizeStaffRuntime(staff);
  const clearedAssignments = clearStaffAssignments(gameState, staff.id);

  gameState.staff.allIds = gameState.staff.allIds.filter((id) => clean(id) !== clean(staff.id));
  delete gameState.staff.byId[staff.id];

  const staffLedgerEntry = recordStaffAction(gameState, snapshot, {
    action: 'fire',
    fundsDelta: 0,
    message: clean(options.message) || `Released ${snapshot.name}.`,
    metadata: {
      clearedAssignments,
      freedMonthlyPayroll: snapshot.monthlySalary,
    },
  });

  refreshFinanceSummary(gameState);
  touchGameState(gameState);

  return {
    ok: true,
    staffId: snapshot.id,
    staffName: snapshot.name,
    freedMonthlyPayroll: snapshot.monthlySalary,
    clearedAssignments,
    staffLedgerEntry,
  };
}

export function upgradeStaffMember(gameState, staffId, options = {}) {
  ensureStaffManagementState(gameState);
  const staff = getStaff(gameState, staffId);
  if (!staff) return { ok: false, reason: 'staff-not-found' };

  const upgradeCost = computeUpgradeCost(staff);
  const funds = roundMoney(num(gameState?.global?.funds, 0));
  if (funds < upgradeCost) {
    return {
      ok: false,
      reason: 'insufficient-funds',
      availableFunds: funds,
      requiredFunds: upgradeCost,
    };
  }

  const delta = computeUpgradeDelta(staff);
  staff.stats.level = round2(num(staff?.stats?.level, 1) + delta.level);
  staff.stats.efficiency = round2(num(staff?.stats?.efficiency, 10) + delta.efficiency);
  staff.stats.recoveryBoost = round2(num(staff?.stats?.recoveryBoost, 0) + delta.recoveryBoost);
  staff.stats.moraleImpact = round2(num(staff?.stats?.moraleImpact, 0) + delta.moraleImpact);
  staff.stats.injuryMitigation = round2(num(staff?.stats?.injuryMitigation, 0) + delta.injuryMitigation);
  staff.stats.costControl = round2(num(staff?.stats?.costControl, 0) + delta.costControl);
  staff.stats.brandingBoost = round2(num(staff?.stats?.brandingBoost, 0) + delta.brandingBoost);
  staff.status.salary = roundMoney(num(staff?.status?.salary, 0) + delta.salaryDelta);

  gameState.global.funds = roundMoney(funds - upgradeCost);
  const financeEntry = appendImmediateStaffLedgerEntry(gameState, {
    direction: FINANCE_DIRECTION.outflow,
    amount: upgradeCost,
    description: `Staff upgrade: ${clean(staff?.profile?.name) || 'Staff'}`,
    sourceId: staff.id,
    sourceLabel: clean(staff?.profile?.name),
    metadata: {
      action: 'upgrade',
      delta,
    },
  });

  const staffLedgerEntry = recordStaffAction(gameState, staff, {
    action: 'upgrade',
    fundsDelta: roundMoney(-upgradeCost),
    message: `Upgraded ${clean(staff?.profile?.name) || 'Staff'}.`,
    metadata: {
      upgradeCost,
      delta,
    },
  });

  refreshFinanceSummary(gameState);
  touchGameState(gameState);

  return {
    ok: true,
    staff: normalizeStaffRuntime(staff),
    financeEntry,
    staffLedgerEntry,
    upgradeCost,
    delta,
  };
}

export function findCandidate(candidateId) {
  return STAFF_CANDIDATE_CATALOG.find((candidate) => candidate.id === clean(candidateId)) ?? null;
}

function buildCoverageSummary(roster = []) {
  const coverage = {
    [STAFF_DEPARTMENT.training]: createEmptyCoverage(STAFF_DEPARTMENT.training),
    [STAFF_DEPARTMENT.branding]: createEmptyCoverage(STAFF_DEPARTMENT.branding),
    [STAFF_DEPARTMENT.medical]: createEmptyCoverage(STAFF_DEPARTMENT.medical),
    [STAFF_DEPARTMENT.operations]: createEmptyCoverage(STAFF_DEPARTMENT.operations),
  };

  roster.forEach((staff) => {
    const department = resolveDepartment(staff);
    const bucket = coverage[department] ?? coverage[STAFF_DEPARTMENT.operations];
    bucket.count += 1;
    bucket.totalPower = round2(bucket.totalPower + staff.totalPower);
    if (!bucket.lead || staff.totalPower > bucket.lead.totalPower) bucket.lead = staff;
  });

  Object.values(coverage).forEach((entry) => {
    entry.averagePower = entry.count > 0 ? round2(entry.totalPower / entry.count) : 0;
  });

  return coverage;
}

function createEmptyCoverage(department) {
  return {
    department,
    label: resolveDepartmentLabel(department),
    count: 0,
    totalPower: 0,
    averagePower: 0,
    lead: null,
  };
}

function normalizeStaffRuntime(staff = {}) {
  const department = resolveDepartment(staff);
  const salaryWeekly = roundMoney(num(staff?.status?.salary, 0));
  const level = round2(num(staff?.stats?.level, 1));
  const efficiency = round2(num(staff?.stats?.efficiency, 10));
  const recoveryBoost = round2(num(staff?.stats?.recoveryBoost, 0));
  const moraleImpact = round2(num(staff?.stats?.moraleImpact, 0));
  const injuryMitigation = round2(num(staff?.stats?.injuryMitigation, 0));
  const costControl = round2(num(staff?.stats?.costControl, 0));
  const brandingBoost = round2(num(staff?.stats?.brandingBoost, 0));
  const totalPower = scoreStaffPower({
    department,
    efficiency,
    recoveryBoost,
    moraleImpact,
    injuryMitigation,
    costControl,
    brandingBoost,
    level,
  });

  return {
    id: clean(staff?.id),
    candidateId: clean(staff?.profile?.candidateId),
    name: clean(staff?.profile?.name) || 'Unknown Staff',
    role: clean(staff?.profile?.role) || 'Support',
    department,
    departmentLabel: resolveDepartmentLabel(department),
    specialty: clean(staff?.profile?.specialty),
    style: clean(staff?.profile?.style) || 'neutral',
    rarity: clean(staff?.profile?.rarity) || 'normal',
    description: clean(staff?.profile?.description),
    tags: Array.isArray(staff?.profile?.tags) ? [...staff.profile.tags] : [],
    level,
    efficiency,
    recoveryBoost,
    moraleImpact,
    injuryMitigation,
    costControl,
    brandingBoost,
    salaryWeekly,
    monthlySalary: roundMoney(salaryWeekly * 4),
    turnoverRisk: round2(num(staff?.status?.turnoverRisk, 0)),
    loyalty: round2(num(staff?.status?.loyalty, 70)),
    fatigue: round2(num(staff?.status?.fatigue, 0)),
    totalPower,
    upgradeCost: computeUpgradeCost(staff),
    impactNotes: buildImpactNotes({
      department,
      style: clean(staff?.profile?.style),
      efficiency,
      recoveryBoost,
      moraleImpact,
      injuryMitigation,
      costControl,
      brandingBoost,
    }),
  };
}

function normalizeCandidateSnapshot(candidate = {}, context = {}) {
  const totalPower = scoreStaffPower({
    department: candidate.department,
    efficiency: candidate.efficiency,
    recoveryBoost: candidate.recoveryBoost,
    moraleImpact: candidate.moraleImpact,
    injuryMitigation: candidate.injuryMitigation,
    costControl: candidate.costControl,
    brandingBoost: candidate.brandingBoost,
    level: candidate.level,
  });
  const monthlySalary = roundMoney(num(candidate.weeklySalary, 0) * 4);
  const projectedMonthlyPayroll = roundMoney(num(context.monthlyPayroll, 0) + monthlySalary);
  const projectedBudgetRemaining = roundMoney(num(context.monthlyBudget, DEFAULT_STAFF_MONTHLY_BUDGET) - projectedMonthlyPayroll);

  return {
    ...candidate,
    departmentLabel: resolveDepartmentLabel(candidate.department),
    weeklySalary: roundMoney(num(candidate.weeklySalary, 0)),
    monthlySalary,
    totalPower,
    employed: context.employed === true,
    projectedMonthlyPayroll,
    projectedBudgetRemaining,
    impactNotes: buildImpactNotes(candidate),
  };
}

function computeUpgradeCost(staff = {}) {
  const rarityKey = clean(staff?.profile?.rarity) || 'normal';
  const rarityMultiplier = STAFF_RARITY_MULTIPLIER[rarityKey] ?? 1;
  const baseCost = Math.max(
    180000,
    roundMoney(num(staff?.economics?.upgradeBaseCost, 0)),
    roundMoney(num(staff?.status?.salary, 0) * 1.8)
  );
  const level = Math.max(1, num(staff?.stats?.level, 1));
  return roundMoney(baseCost * (1 + Math.max(0, level - 10) * 0.045) * rarityMultiplier);
}

function computeUpgradeDelta(staff = {}) {
  const department = resolveDepartment(staff);
  const style = clean(staff?.profile?.style) || 'neutral';
  const delta = {
    level: 2,
    efficiency: 2,
    recoveryBoost: 0,
    moraleImpact: 0,
    injuryMitigation: 0,
    costControl: 0,
    brandingBoost: 0,
    salaryDelta: Math.max(22000, roundMoney(num(staff?.status?.salary, 0) * 0.14)),
  };

  if (department === STAFF_DEPARTMENT.training) {
    delta.efficiency += 2;
    delta.injuryMitigation += 1;
  } else if (department === STAFF_DEPARTMENT.branding) {
    delta.efficiency += 1;
    delta.brandingBoost += 3;
    delta.moraleImpact += 1;
  } else if (department === STAFF_DEPARTMENT.medical) {
    delta.efficiency += 1;
    delta.recoveryBoost += 3;
    delta.injuryMitigation += 2;
  } else {
    delta.efficiency += 1;
    delta.costControl += 3;
  }

  if (style === 'hardliner' || style === 'disciplinarian') {
    delta.efficiency += 1;
    delta.moraleImpact -= 1;
  }
  if (style === 'technician') {
    delta.efficiency += 1;
    delta.injuryMitigation += 1;
  }
  if (style === 'nurturer') {
    delta.recoveryBoost += 1;
    delta.injuryMitigation += 1;
    delta.moraleImpact += 1;
  }
  if (style === 'showbiz') {
    delta.brandingBoost += 1;
    delta.moraleImpact += 1;
  }

  return delta;
}

function clearStaffAssignments(gameState, staffId) {
  const lists = [
    Array.isArray(gameState?.schedules?.goodsProjects) ? gameState.schedules.goodsProjects : [],
    Array.isArray(gameState?.goods?.activeProjects) ? gameState.goods.activeProjects : [],
    Array.isArray(gameState?.goods?.inventory) ? gameState.goods.inventory : [],
  ];
  let clearedAssignments = 0;

  lists.forEach((items) => {
    items.forEach((item) => {
      if (clean(item?.ownerStaffId) === clean(staffId)) {
        item.ownerStaffId = null;
        clearedAssignments += 1;
      }
    });
  });

  return clearedAssignments;
}

function recordStaffAction(gameState, staffLike = {}, payload = {}) {
  ensureStaffManagementState(gameState);
  const ledger = gameState.records.staffLedger;
  const staff = normalizeStaffLike(staffLike);

  const entry = {
    id: `staff_action_${currentTick(gameState)}_${ledger.length + 1}`,
    tick: currentTick(gameState),
    date: currentDate(gameState),
    action: clean(payload.action),
    message: clean(payload.message),
    staffId: clean(staff.id),
    candidateId: clean(staff.candidateId),
    name: clean(staff.name),
    role: clean(staff.role),
    department: clean(staff.department),
    level: round2(num(staff.level, 0)),
    weeklySalary: roundMoney(num(staff.salaryWeekly, 0)),
    monthlySalary: roundMoney(num(staff.monthlySalary, 0)),
    fundsDelta: roundMoney(num(payload.fundsDelta, 0)),
    metadata: clonePlain(payload.metadata),
  };

  ledger.push(entry);
  if (ledger.length > STAFF_LEDGER_LIMIT) {
    ledger.splice(0, ledger.length - STAFF_LEDGER_LIMIT);
  }
  return entry;
}

function appendImmediateStaffLedgerEntry(gameState, payload = {}) {
  const finance = ensureFinanceState(gameState);
  const entry = createFinanceEntry({
    ...payload,
    stream: payload.stream || FINANCE_STREAM.staff,
    settleImmediately: true,
  }, {
    gameState,
    phase: 'staff-management',
    bookedBy: 'staffManagementUI',
  });

  if (!entry) return null;

  entry.status = FINANCE_ENTRY_STATUS.settled;
  entry.settledAtTick = currentTick(gameState);
  entry.settledAtDate = currentDate(gameState);
  entry.settledBy = 'staffManagementUI';
  entry.settlementId = `staff_management_${currentTick(gameState)}`;
  finance.ledger.push(entry);

  if (finance.ledger.length > MAX_FINANCE_LEDGER_ENTRIES) {
    finance.ledger.splice(0, finance.ledger.length - MAX_FINANCE_LEDGER_ENTRIES);
  }
  return entry;
}

function normalizeStaffLike(staffLike = {}) {
  if (staffLike?.profile || staffLike?.status || staffLike?.stats) {
    return normalizeStaffRuntime(staffLike);
  }
  return {
    id: clean(staffLike.id),
    candidateId: clean(staffLike.candidateId),
    name: clean(staffLike.name),
    role: clean(staffLike.role),
    department: clean(staffLike.department),
    level: num(staffLike.level, 0),
    salaryWeekly: num(staffLike.salaryWeekly, 0),
    monthlySalary: num(staffLike.monthlySalary, 0),
  };
}

function scoreStaffPower(input = {}) {
  const department = resolveDepartment(input);
  const efficiency = num(input.efficiency, 10);
  const recoveryBoost = num(input.recoveryBoost, 0);
  const moraleImpact = num(input.moraleImpact, 0);
  const injuryMitigation = num(input.injuryMitigation, 0);
  const costControl = num(input.costControl, 0);
  const brandingBoost = num(input.brandingBoost, 0);
  const level = num(input.level, 1);

  let total = efficiency * 1.25 + level * 0.65 + moraleImpact * 0.3;
  if (department === STAFF_DEPARTMENT.training) {
    total += efficiency * 0.55 + injuryMitigation * 0.35;
  } else if (department === STAFF_DEPARTMENT.branding) {
    total += brandingBoost * 1.2 + efficiency * 0.22;
  } else if (department === STAFF_DEPARTMENT.medical) {
    total += recoveryBoost * 1.15 + injuryMitigation * 0.82;
  } else {
    total += costControl * 1.1 + efficiency * 0.18;
  }
  return round2(total);
}

function buildImpactNotes(input = {}) {
  const department = resolveDepartment(input);
  const notes = [];

  if (department === STAFF_DEPARTMENT.training) {
    notes.push(`訓練效率 ${signedNumber(num(input.efficiency, 0) - 10)} 偏強`);
    if (num(input.moraleImpact, 0) < 0) notes.push('高壓管理，容易推高疲勞代價');
  }
  if (department === STAFF_DEPARTMENT.branding) {
    notes.push(`Brand / Goods boost ${signedNumber(num(input.brandingBoost, 0))}`);
  }
  if (department === STAFF_DEPARTMENT.medical) {
    notes.push(`Recovery support ${signedNumber(num(input.recoveryBoost, 0))}`);
  }
  if (department === STAFF_DEPARTMENT.operations) {
    notes.push(`Cost control ${signedNumber(num(input.costControl, 0))}`);
  }
  if (num(input.injuryMitigation, 0) > 0) notes.push(`Injury mitigation ${signedNumber(num(input.injuryMitigation, 0))}`);
  return notes.slice(0, 3);
}

function resolveDepartment(input = {}) {
  const explicit = clean(input?.department || input?.profile?.department);
  if (explicit && STAFF_DEPARTMENT_LABELS[explicit]) return explicit;

  const role = `${clean(input?.role || input?.profile?.role)} ${clean(input?.specialty || input?.profile?.specialty)}`.toLowerCase();
  if (role.includes('choreo') || role.includes('dance') || role.includes('coach')) return STAFF_DEPARTMENT.training;
  if (role.includes('pr') || role.includes('photo') || role.includes('creative') || role.includes('brand') || role.includes('media')) {
    return STAFF_DEPARTMENT.branding;
  }
  if (role.includes('doctor') || role.includes('physio') || role.includes('medical') || role.includes('recovery')) {
    return STAFF_DEPARTMENT.medical;
  }
  return STAFF_DEPARTMENT.operations;
}

function resolveDepartmentLabel(department) {
  return STAFF_DEPARTMENT_LABELS[department] || STAFF_DEPARTMENT_LABELS[STAFF_DEPARTMENT.operations];
}

function currentTick(gameState) {
  return Math.max(0, Math.round(num(gameState?.meta?.tick, 0)));
}

function currentDate(gameState) {
  return clean(gameState?.meta?.date);
}

function formatYen(amount) {
  return new Intl.NumberFormat('ja-JP', {
    style: 'currency',
    currency: 'JPY',
    maximumFractionDigits: 0,
  }).format(roundMoney(amount));
}

function signedNumber(value) {
  const amount = round2(num(value, 0));
  return amount > 0 ? `+${amount}` : `${amount}`;
}

function roundMoney(value) {
  return Math.round(num(value, 0));
}

function round2(value) {
  return Math.round(num(value, 0) * 100) / 100;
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
