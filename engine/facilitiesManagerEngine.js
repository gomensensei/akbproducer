import {
  createDefaultFacilities,
  touchGameState,
} from '../state/gameState.js';
import {
  calculateFacilityWeeklyUpkeep,
  createFinanceEntry,
  ensureFinanceState,
  FINANCE_DIRECTION,
  FINANCE_ENTRY_STATUS,
  FINANCE_STREAM,
  MAX_FINANCE_LEDGER_ENTRIES,
  refreshFinanceSummary,
} from './financeEngine.js';

export const FACILITIES_MANAGER_ENGINE_VERSION = '0.1.0';
export const FACILITY_UPGRADE_LEDGER_LIMIT = 180;

export const FACILITY_KEY = Object.freeze({
  rehearsalRoom: 'rehearsalRoom',
  medicalRoom: 'medicalRoom',
  warehouse: 'warehouse',
});

export const FACILITY_CATALOG = Object.freeze({
  [FACILITY_KEY.rehearsalRoom]: Object.freeze({
    key: FACILITY_KEY.rehearsalRoom,
    label: '排練室',
    shortLabel: '排練',
    tagline: '永久提升全隊訓練經驗',
    description: '把現金轉成每日都會生效的練習環境：地板、鏡房、錄影回放與排練動線都會讓訓練成果更穩。',
    maxLevel: 8,
    baseUpgradeCost: 2400000,
    costGrowth: 1.45,
    priority: 10,
  }),
  [FACILITY_KEY.medicalRoom]: Object.freeze({
    key: FACILITY_KEY.medicalRoom,
    label: '醫療室',
    shortLabel: '醫療',
    tagline: '降低訓練受傷機率',
    description: '增設物理治療、冰敷池、運動醫學評估與復健流程，讓高強度訓練不再完全靠運氣硬扛。',
    maxLevel: 8,
    baseUpgradeCost: 2100000,
    costGrowth: 1.42,
    priority: 20,
  }),
  [FACILITY_KEY.warehouse]: Object.freeze({
    key: FACILITY_KEY.warehouse,
    label: '周邊倉庫',
    shortLabel: '倉儲',
    tagline: '降低滯銷周邊維護費',
    description: '改善倉儲分區、盤點與折扣清貨流程，讓賣剩的周邊不再每週吞噬大量營運費。',
    maxLevel: 8,
    baseUpgradeCost: 1650000,
    costGrowth: 1.35,
    priority: 30,
  }),
});

export const FACILITY_ORDER = Object.freeze([
  FACILITY_KEY.rehearsalRoom,
  FACILITY_KEY.medicalRoom,
  FACILITY_KEY.warehouse,
]);

export function ensureFacilitiesManagerState(gameState) {
  if (!gameState || typeof gameState !== 'object') {
    throw new Error('ensureFacilitiesManagerState() requires a valid gameState.');
  }

  if (!gameState.facilities || typeof gameState.facilities !== 'object') {
    gameState.facilities = createDefaultFacilities();
  }
  const defaults = createDefaultFacilities();
  Object.entries(defaults).forEach(([key, value]) => {
    if (!Number.isFinite(Number(gameState.facilities[key]))) {
      gameState.facilities[key] = value;
    }
  });

  if (!gameState.records || typeof gameState.records !== 'object') gameState.records = {};
  if (!Array.isArray(gameState.records.facilityUpgradeLedger)) {
    gameState.records.facilityUpgradeLedger = [];
  }

  ensureFinanceState(gameState);
  return gameState.facilities;
}

export function buildFacilitiesManagerOverview(gameState) {
  ensureFacilitiesManagerState(gameState);

  const facilityCards = FACILITY_ORDER.map((key) => buildFacilitySnapshot(gameState, key));
  const latestAction = gameState.records.facilityUpgradeLedger.length
    ? gameState.records.facilityUpgradeLedger[gameState.records.facilityUpgradeLedger.length - 1]
    : null;
  const upgradeLedger = gameState.records.facilityUpgradeLedger.slice(-8).reverse();
  const nextRecommended = facilityCards
    .filter((facility) => !facility.isMaxed)
    .sort((left, right) =>
      Number(right.affordable) - Number(left.affordable) ||
      left.level - right.level ||
      left.priority - right.priority ||
      left.nextCost - right.nextCost
    )[0] ?? null;

  return {
    version: FACILITIES_MANAGER_ENGINE_VERSION,
    funds: roundMoney(num(gameState?.global?.funds, 0)),
    facilityCards,
    totalLevel: facilityCards.reduce((sum, item) => sum + item.level, 0),
    maxLevelTotal: facilityCards.reduce((sum, item) => sum + item.maxLevel, 0),
    maxedCount: facilityCards.filter((facility) => facility.isMaxed).length,
    weeklyFacilityUpkeep: calculateFacilityWeeklyUpkeep(gameState),
    trainingExpMultiplier: getTrainingFacilityExpMultiplier(gameState),
    injuryMitigation: getMedicalFacilityInjuryMitigation(gameState),
    warehouseStorageCostMultiplier: getWarehouseStorageCostMultiplier(gameState),
    latestAction,
    upgradeLedger,
    nextRecommended,
  };
}

export function upgradeFacility(gameState, facilityKey) {
  ensureFacilitiesManagerState(gameState);
  const key = normalizeFacilityKey(facilityKey);
  const catalog = FACILITY_CATALOG[key];
  if (!catalog) return { ok: false, reason: 'facility-not-found' };

  const fromLevel = getFacilityLevel(gameState, key);
  if (fromLevel >= catalog.maxLevel) {
    return {
      ok: false,
      reason: 'facility-maxed',
      facilityKey: key,
      level: fromLevel,
      maxLevel: catalog.maxLevel,
    };
  }

  const cost = computeFacilityUpgradeCost(key, fromLevel);
  const funds = roundMoney(num(gameState?.global?.funds, 0));
  if (funds < cost) {
    return {
      ok: false,
      reason: 'insufficient-funds',
      facilityKey: key,
      requiredFunds: cost,
      availableFunds: funds,
    };
  }

  const weeklyUpkeepBefore = calculateFacilityWeeklyUpkeep(gameState);
  const effectsBefore = buildFacilityEffect(key, fromLevel);
  const toLevel = fromLevel + 1;

  gameState.global.funds = roundMoney(funds - cost);
  gameState.facilities[key] = toLevel;

  const weeklyUpkeepAfter = calculateFacilityWeeklyUpkeep(gameState);
  const effectsAfter = buildFacilityEffect(key, toLevel);
  const financeEntry = appendImmediateFacilityFinanceEntry(gameState, {
    amount: cost,
    description: `設施升級：${catalog.label} ${toLevel} 級`,
    sourceId: key,
    sourceLabel: catalog.label,
    metadata: {
      action: 'upgrade',
      facilityKey: key,
      fromLevel,
      toLevel,
      effectsBefore,
      effectsAfter,
    },
  });
  const ledgerEntry = recordFacilityUpgrade(gameState, {
    facilityKey: key,
    facilityLabel: catalog.label,
    fromLevel,
    toLevel,
    cost,
    fundsDelta: roundMoney(-cost),
    weeklyUpkeepBefore,
    weeklyUpkeepAfter,
    weeklyUpkeepDelta: roundMoney(weeklyUpkeepAfter - weeklyUpkeepBefore),
    effectsBefore,
    effectsAfter,
    financeEntryId: financeEntry?.id || '',
  });

  refreshFinanceSummary(gameState);
  touchGameState(gameState);

  return {
    ok: true,
    facility: buildFacilitySnapshot(gameState, key),
    financeEntry,
    ledgerEntry,
    cost,
    fundsDelta: roundMoney(-cost),
    effectsBefore,
    effectsAfter,
    weeklyUpkeepBefore,
    weeklyUpkeepAfter,
    weeklyUpkeepDelta: roundMoney(weeklyUpkeepAfter - weeklyUpkeepBefore),
  };
}

export function computeFacilityUpgradeCost(facilityKey, level = null) {
  const key = normalizeFacilityKey(facilityKey);
  const catalog = FACILITY_CATALOG[key];
  if (!catalog) return 0;
  const currentLevel = Math.max(1, Math.round(num(level, 1)));
  if (currentLevel >= catalog.maxLevel) return 0;
  return roundToNearest(catalog.baseUpgradeCost * Math.pow(catalog.costGrowth, currentLevel - 1), 10000);
}

export function getTrainingFacilityExpMultiplier(gameState) {
  const level = getFacilityLevel(gameState, FACILITY_KEY.rehearsalRoom);
  return round2(1 + Math.max(0, level - 1) * 0.055);
}

export function getMedicalFacilityInjuryMitigation(gameState) {
  const level = getFacilityLevel(gameState, FACILITY_KEY.medicalRoom);
  return round2(clamp(Math.max(0, level - 1) * 0.055, 0, 0.38));
}

export function getWarehouseStorageCostMultiplier(gameState) {
  const level = getFacilityLevel(gameState, FACILITY_KEY.warehouse);
  return round2(clamp(1 - Math.max(0, level - 1) * 0.065, 0.52, 1));
}

export function buildFacilityEffect(facilityKey, level = 1) {
  const key = normalizeFacilityKey(facilityKey);
  const normalizedLevel = Math.max(1, Math.round(num(level, 1)));

  if (key === FACILITY_KEY.rehearsalRoom) {
    const multiplier = round2(1 + Math.max(0, normalizedLevel - 1) * 0.055);
    const bonus = round1((multiplier - 1) * 100);
    return {
      key: 'trainingExpMultiplier',
      label: '全隊訓練 EXP',
      value: multiplier,
      display: `+${bonus}%`,
      note: `訓練 EXP x${multiplier}`,
    };
  }

  if (key === FACILITY_KEY.medicalRoom) {
    const mitigation = round2(clamp(Math.max(0, normalizedLevel - 1) * 0.055, 0, 0.38));
    return {
      key: 'injuryMitigation',
      label: '訓練受傷風險',
      value: mitigation,
      display: `-${round1(mitigation * 100)}%`,
      note: '套用於 training injury risk',
    };
  }

  if (key === FACILITY_KEY.warehouse) {
    const multiplier = round2(clamp(1 - Math.max(0, normalizedLevel - 1) * 0.065, 0.52, 1));
    return {
      key: 'storageCostMultiplier',
      label: '滯銷倉儲維護費',
      value: multiplier,
      display: `-${round1((1 - multiplier) * 100)}%`,
      note: `滯銷周邊 storage cost x${multiplier}`,
    };
  }

  return {
    key: 'none',
    label: '未定義效果',
    value: 0,
    display: 'N/A',
    note: '',
  };
}

function buildFacilitySnapshot(gameState, facilityKey) {
  const key = normalizeFacilityKey(facilityKey);
  const catalog = FACILITY_CATALOG[key];
  const level = getFacilityLevel(gameState, key);
  const maxLevel = num(catalog?.maxLevel, 1);
  const nextCost = computeFacilityUpgradeCost(key, level);
  const funds = roundMoney(num(gameState?.global?.funds, 0));
  const weeklyUpkeep = estimateFacilityWeeklyUpkeep(gameState, key, level);
  const nextWeeklyUpkeep = level >= maxLevel ? weeklyUpkeep : estimateFacilityWeeklyUpkeep(gameState, key, level + 1);

  return {
    ...catalog,
    level,
    maxLevel,
    progressRatio: round2(level / Math.max(1, maxLevel)),
    isMaxed: level >= maxLevel,
    nextCost,
    affordable: nextCost > 0 && funds >= nextCost,
    shortfall: Math.max(0, roundMoney(nextCost - funds)),
    weeklyUpkeep,
    nextWeeklyUpkeep,
    weeklyUpkeepDelta: roundMoney(nextWeeklyUpkeep - weeklyUpkeep),
    effect: buildFacilityEffect(key, level),
    nextEffect: level >= maxLevel ? buildFacilityEffect(key, level) : buildFacilityEffect(key, level + 1),
  };
}

function getFacilityLevel(gameState, facilityKey) {
  const key = normalizeFacilityKey(facilityKey);
  const fallback = createDefaultFacilities()[key] ?? 1;
  return Math.max(1, Math.round(num(gameState?.facilities?.[key], fallback)));
}

function estimateFacilityWeeklyUpkeep(gameState, facilityKey, level) {
  const finance = ensureFinanceState(gameState);
  const perLevel = num(finance?.settings?.facilities?.upkeepByKey?.[facilityKey], 0);
  return roundMoney(Math.max(0, num(level, 0)) * Math.max(0, perLevel));
}

function recordFacilityUpgrade(gameState, payload = {}) {
  ensureFacilitiesManagerState(gameState);
  const ledger = gameState.records.facilityUpgradeLedger;
  const entry = {
    id: `facility_upgrade_${currentTick(gameState)}_${ledger.length + 1}`,
    tick: currentTick(gameState),
    date: currentDate(gameState),
    action: 'upgrade',
    facilityKey: clean(payload.facilityKey),
    facilityLabel: clean(payload.facilityLabel),
    fromLevel: Math.max(0, Math.round(num(payload.fromLevel, 0))),
    toLevel: Math.max(0, Math.round(num(payload.toLevel, 0))),
    cost: roundMoney(payload.cost),
    fundsDelta: roundMoney(payload.fundsDelta),
    weeklyUpkeepBefore: roundMoney(payload.weeklyUpkeepBefore),
    weeklyUpkeepAfter: roundMoney(payload.weeklyUpkeepAfter),
    weeklyUpkeepDelta: roundMoney(payload.weeklyUpkeepDelta),
    effectsBefore: clonePlain(payload.effectsBefore),
    effectsAfter: clonePlain(payload.effectsAfter),
    financeEntryId: clean(payload.financeEntryId),
    message: `${clean(payload.facilityLabel)} 已升到 ${Math.max(0, Math.round(num(payload.toLevel, 0)))} 級。`,
    createdAt: new Date().toISOString(),
  };

  ledger.push(entry);
  if (ledger.length > FACILITY_UPGRADE_LEDGER_LIMIT) {
    ledger.splice(0, ledger.length - FACILITY_UPGRADE_LEDGER_LIMIT);
  }
  return entry;
}

function appendImmediateFacilityFinanceEntry(gameState, payload = {}) {
  const finance = ensureFinanceState(gameState);
  const entry = createFinanceEntry({
    ...payload,
    stream: FINANCE_STREAM.upkeep,
    category: 'facility_upgrade',
    direction: FINANCE_DIRECTION.outflow,
    settleImmediately: true,
    sourceType: 'facilityUpgrade',
    tags: ['facility', 'upgrade', clean(payload.sourceId)].filter(Boolean),
  }, {
    gameState,
    phase: 'facilities-manager',
    bookedBy: 'facilitiesManagerUI',
  });

  if (!entry) return null;
  entry.status = FINANCE_ENTRY_STATUS.settled;
  entry.settledAtTick = currentTick(gameState);
  entry.settledAtDate = currentDate(gameState);
  entry.settledBy = 'facilitiesManagerUI';
  entry.settlementId = `facility_upgrade_${currentTick(gameState)}`;
  finance.ledger.push(entry);

  if (finance.ledger.length > MAX_FINANCE_LEDGER_ENTRIES) {
    finance.ledger.splice(0, finance.ledger.length - MAX_FINANCE_LEDGER_ENTRIES);
  }
  return entry;
}

function normalizeFacilityKey(value) {
  const key = clean(value);
  return FACILITY_CATALOG[key] ? key : '';
}

function currentTick(gameState) {
  return Math.max(0, Math.round(num(gameState?.meta?.tick, 0)));
}

function currentDate(gameState) {
  return clean(gameState?.meta?.date || new Date().toISOString().slice(0, 10));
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

function clonePlain(value) {
  if (value == null) return value;
  return JSON.parse(JSON.stringify(value));
}

export default {
  FACILITIES_MANAGER_ENGINE_VERSION,
  FACILITY_UPGRADE_LEDGER_LIMIT,
  FACILITY_KEY,
  FACILITY_CATALOG,
  FACILITY_ORDER,
  ensureFacilitiesManagerState,
  buildFacilitiesManagerOverview,
  upgradeFacility,
  computeFacilityUpgradeCost,
  getTrainingFacilityExpMultiplier,
  getMedicalFacilityInjuryMitigation,
  getWarehouseStorageCostMultiplier,
  buildFacilityEffect,
};
