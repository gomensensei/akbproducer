/**
 * AKB48 Manager / AKB Producer
 * engine/financeEngine.js
 *
 * 職責：
 * 1. 作為唯一正式改寫 gameState.global.funds 的 engine
 * 2. 將 single / goods / live / upkeep 等現金流收口到統一 ledger
 * 3. 提供 pending-entry API，讓其他 engine 在未完全接線前也可先提交財務事件
 *
 * 規則：
 * - 不碰 DOM
 * - 不持有平行資金狀態
 * - 只有 finance phase 結算時才正式改動 gameState.global.funds
 */

import { listStaff } from '../state/gameState.js';

export const FINANCE_ENGINE_VERSION = '0.1.0';
export const FINANCE_CURRENCY = 'JPY';
export const MAX_FINANCE_LEDGER_ENTRIES = 2400;
export const MAX_FINANCE_HISTORY_ENTRIES = 260;
export const DEFAULT_STAFF_MONTHLY_BUDGET = 15000000;

export const FINANCE_ENTRY_STATUS = Object.freeze({
  pending: 'pending',
  settled: 'settled',
  cancelled: 'cancelled',
});

export const FINANCE_DIRECTION = Object.freeze({
  inflow: 'inflow',
  outflow: 'outflow',
});

export const FINANCE_STREAM = Object.freeze({
  single: 'single',
  goods: 'goods',
  live: 'live',
  staff: 'staff',
  upkeep: 'upkeep',
  overhead: 'overhead',
  finance: 'finance',
  misc: 'misc',
});

export const FINANCE_CATEGORY = Object.freeze({
  singleCost: 'single_cost',
  singleRevenue: 'single_revenue',
  goodsCost: 'goods_cost',
  goodsRevenue: 'goods_revenue',
  liveCost: 'live_cost',
  liveRevenue: 'live_revenue',
  staffPayroll: 'staff_payroll',
  facilityUpkeep: 'facility_upkeep',
  fixedOverhead: 'fixed_overhead',
  adjustment: 'adjustment',
});

export const FINANCE_PRIORITY = Object.freeze({
  urgent: 10,
  high: 20,
  normal: 50,
  low: 80,
});

const DEFAULT_FACILITY_WEEKLY_UPKEEP = Object.freeze({
  studio: 80000,
  medicalRoom: 45000,
  rehearsalRoom: 60000,
  warehouse: 35000,
  onlineStore: 40000,
  theaterTech: 90000,
  dressingRoom: 25000,
});

export function createDefaultFinanceState() {
  return {
    ledger: [],
    pending: [],
    history: [],
    settings: {
      currency: FINANCE_CURRENCY,
      allowNegativeFunds: false,
      recurringEnabled: true,
      staff: {
        enabled: true,
        monthlyBudget: DEFAULT_STAFF_MONTHLY_BUDGET,
        fallbackWeeklySalary: 60000,
      },
      facilities: {
        enabled: true,
        upkeepByKey: { ...DEFAULT_FACILITY_WEEKLY_UPKEEP },
      },
      fixedOverhead: {
        enabled: true,
        weeklyBaseCost: 180000,
        perMemberCost: 3000,
        perStaffCost: 12000,
      },
    },
    summary: {
      lastSettledTick: null,
      lastSettledDate: '',
      lastRecurringTick: null,
      pendingCount: 0,
      overdueCount: 0,
      blockedCount: 0,
      lastInflow: 0,
      lastOutflow: 0,
      lastNet: 0,
      totalInflow: 0,
      totalOutflow: 0,
      lifetimeNet: 0,
    },
    meta: {
      version: FINANCE_ENGINE_VERSION,
      lastSettlementId: null,
    },
  };
}

export function ensureFinanceState(gameState) {
  if (!gameState.finance) {
    gameState.finance = createDefaultFinanceState();
  }

  const defaults = createDefaultFinanceState();
  const finance = gameState.finance;

  if (!Array.isArray(finance.ledger)) finance.ledger = [];
  if (!Array.isArray(finance.pending)) finance.pending = [];
  if (!Array.isArray(finance.history)) finance.history = [];

  finance.settings = {
    ...defaults.settings,
    ...(finance.settings ?? {}),
    staff: {
      ...defaults.settings.staff,
      ...(finance.settings?.staff ?? {}),
    },
    facilities: {
      ...defaults.settings.facilities,
      ...(finance.settings?.facilities ?? {}),
      upkeepByKey: {
        ...defaults.settings.facilities.upkeepByKey,
        ...(finance.settings?.facilities?.upkeepByKey ?? {}),
      },
    },
    fixedOverhead: {
      ...defaults.settings.fixedOverhead,
      ...(finance.settings?.fixedOverhead ?? {}),
    },
  };

  finance.summary = {
    ...defaults.summary,
    ...(finance.summary ?? {}),
  };

  finance.meta = {
    ...defaults.meta,
    ...(finance.meta ?? {}),
  };

  if (!gameState.global) gameState.global = {};
  gameState.global.funds = roundMoney(num(gameState.global.funds, 0));

  return finance;
}

export function createFinanceEntry(payload = {}, options = {}) {
  const sourceTick = resolveTick(options.gameState, options.context);
  const sourceDate = resolveDateKey(options.gameState, options.context);
  const parsedNetAmount = Number(payload.netAmount);
  const netAmount = Number.isFinite(parsedNetAmount) ? parsedNetAmount : null;
  const direction = normalizeFinanceDirection(
    payload.direction,
    Number.isFinite(netAmount) ? netAmount : num(payload.amount, payload.value, 0)
  );
  const amount = roundMoney(
    Math.abs(
      Number.isFinite(netAmount)
        ? netAmount
        : num(payload.amount, payload.value, 0)
    )
  );

  if (amount <= 0) return null;

  const stream = normalizeFinanceStream(payload.stream, payload.category);
  const category = normalizeFinanceCategory(payload.category, stream, direction);
  const priority = normalizeFinancePriority(payload.priority, stream, direction);
  const sourceType = asCleanString(payload.sourceType || `${stream}Settlement`);
  const sourceId = asCleanString(payload.sourceId || payload.projectId || payload.eventId);
  const sourceLabel = asCleanString(payload.sourceLabel || payload.title || payload.name);
  const phase = asCleanString(payload.phase || options.phase || '');
  const dueTick = resolveDueTick(payload.dueTick, sourceTick, payload.settleImmediately);
  const dueDate = resolveDueDate(payload.dueDate, sourceDate);
  const bookedAtTick = resolvePositiveInteger(payload.bookedAtTick, sourceTick);
  const bookedAtDate = asCleanString(payload.bookedAtDate || sourceDate);

  return {
    schemaVersion: FINANCE_ENGINE_VERSION,
    id: asCleanString(payload.id || createFinanceEntryId(stream, category)),
    status: FINANCE_ENTRY_STATUS.pending,
    direction,
    amount,
    currency: asCleanString(payload.currency || FINANCE_CURRENCY),
    stream,
    category,
    priority,
    phase,
    description: asCleanString(payload.description || buildDefaultDescription(stream, category, sourceLabel)),
    sourceType,
    sourceId,
    sourceLabel,
    dueTick,
    dueDate,
    bookedAtTick,
    bookedAtDate,
    bookedBy: asCleanString(payload.bookedBy || options.bookedBy || 'system'),
    settledAtTick: null,
    settledAtDate: '',
    settledBy: '',
    settlementId: null,
    tags: uniqueStrings(payload.tags),
    dedupeKey: asCleanString(payload.dedupeKey),
    metadata: clonePlainObject(payload.metadata),
    flags: {
      blockedCount: 0,
      lastBlockedReason: '',
      lastBlockedAtTick: null,
      recurring: Boolean(payload.recurring),
    },
  };
}

export function queuePendingFinanceEntry(gameState, payload = {}, options = {}) {
  const finance = ensureFinanceState(gameState);
  const entry = createFinanceEntry(payload, { ...options, gameState });
  if (!entry) return null;

  if (entry.dedupeKey) {
    const existing = findFinanceEntryByDedupeKey(gameState, entry.dedupeKey);
    if (existing) return existing;
  }

  finance.pending.push(entry);
  refreshFinanceSummary(gameState);
  return entry;
}

export function queuePendingFinanceEntries(gameState, payloads = [], options = {}) {
  return (Array.isArray(payloads) ? payloads : [])
    .map((payload) => queuePendingFinanceEntry(gameState, payload, options))
    .filter(Boolean);
}

export function cancelPendingFinanceEntry(gameState, entryId, reason = '') {
  ensureFinanceState(gameState);
  const entry = gameState.finance.pending.find((item) => item.id === String(entryId));
  if (!entry) return null;

  entry.status = FINANCE_ENTRY_STATUS.cancelled;
  entry.flags.lastBlockedReason = asCleanString(reason || 'cancelled');
  refreshFinanceSummary(gameState);
  return entry;
}

export function queueSingleFinanceSettlement(gameState, project = {}, financePayload = {}, options = {}) {
  return queueStreamSettlementEntries(
    gameState,
    FINANCE_STREAM.single,
    project,
    financePayload,
    options
  );
}

export function queueGoodsFinanceSettlement(gameState, project = {}, financePayload = {}, options = {}) {
  return queueStreamSettlementEntries(
    gameState,
    FINANCE_STREAM.goods,
    project,
    financePayload,
    options
  );
}

export function queueLiveFinanceSettlement(gameState, event = {}, financePayload = {}, options = {}) {
  return queueStreamSettlementEntries(
    gameState,
    FINANCE_STREAM.live,
    event,
    financePayload,
    options
  );
}

export function runFinancePhase(gameState, context = {}, report = {}) {
  ensureFinanceState(gameState);
  queueRecurringFinanceEntries(gameState, context);

  const settlement = settlePendingFinanceEntries(gameState, context);

  report.stats = {
    ...(report.stats || {}),
    settlementId: settlement.id,
    settledEntries: settlement.settledCount,
    blockedEntries: settlement.blockedCount,
    pendingEntries: gameState.finance.pending.length,
    inflow: roundMoney(settlement.inflow),
    outflow: roundMoney(settlement.outflow),
    netCashflow: roundMoney(settlement.netChange),
    fundsBefore: roundMoney(settlement.fundsBefore),
    fundsAfter: roundMoney(settlement.fundsAfter),
    recurringEntries: settlement.recurringCount,
  };

  if (settlement.blockedCount > 0) {
    report.warnings.push(`${settlement.blockedCount} finance entries could not be settled due to cash constraints.`);
  }
  if (gameState.global.funds <= 500000) {
    report.warnings.push('Cash reserve is critically low.');
  }
  if (gameState.finance.summary.overdueCount > 0) {
    report.warnings.push(`${gameState.finance.summary.overdueCount} finance entries are overdue.`);
  }

  return {
    settlement,
    delta: {
      fundChange: roundMoney(settlement.netChange),
      revenueBooked: roundMoney(settlement.inflow),
      costsBooked: roundMoney(settlement.outflow),
      financeEntriesSettled: settlement.settledCount,
      financeEntriesBlocked: settlement.blockedCount,
    },
  };
}

export function queueRecurringFinanceEntries(gameState, context = {}) {
  const finance = ensureFinanceState(gameState);
  const tick = resolveTick(gameState, context);

  if (!finance.settings.recurringEnabled) return [];
  if (finance.summary.lastRecurringTick === tick) return [];

  const entries = [];
  const staffPayroll = calculateStaffWeeklyUpkeep(gameState);
  const facilityUpkeep = calculateFacilityWeeklyUpkeep(gameState);
  const fixedOverhead = calculateFixedOverhead(gameState);

  if (staffPayroll > 0) {
    entries.push(
      queuePendingFinanceEntry(
        gameState,
        {
          stream: FINANCE_STREAM.staff,
          category: FINANCE_CATEGORY.staffPayroll,
          direction: FINANCE_DIRECTION.outflow,
          amount: staffPayroll,
          description: 'Weekly staff payroll',
          sourceType: 'recurring',
          sourceId: `staffPayroll_${tick}`,
          sourceLabel: 'Staff Payroll',
          recurring: true,
          dueTick: tick,
          dedupeKey: `staffPayroll:${tick}`,
        },
        { context, phase: 'finance', bookedBy: 'financeEngine' }
      )
    );
  }

  if (facilityUpkeep > 0) {
    entries.push(
      queuePendingFinanceEntry(
        gameState,
        {
          stream: FINANCE_STREAM.upkeep,
          category: FINANCE_CATEGORY.facilityUpkeep,
          direction: FINANCE_DIRECTION.outflow,
          amount: facilityUpkeep,
          description: 'Weekly facility upkeep',
          sourceType: 'recurring',
          sourceId: `facilityUpkeep_${tick}`,
          sourceLabel: 'Facility Upkeep',
          recurring: true,
          dueTick: tick,
          dedupeKey: `facilityUpkeep:${tick}`,
        },
        { context, phase: 'finance', bookedBy: 'financeEngine' }
      )
    );
  }

  if (fixedOverhead > 0) {
    entries.push(
      queuePendingFinanceEntry(
        gameState,
        {
          stream: FINANCE_STREAM.overhead,
          category: FINANCE_CATEGORY.fixedOverhead,
          direction: FINANCE_DIRECTION.outflow,
          amount: fixedOverhead,
          description: 'Weekly fixed overhead',
          sourceType: 'recurring',
          sourceId: `fixedOverhead_${tick}`,
          sourceLabel: 'Fixed Overhead',
          recurring: true,
          dueTick: tick,
          dedupeKey: `fixedOverhead:${tick}`,
        },
        { context, phase: 'finance', bookedBy: 'financeEngine' }
      )
    );
  }

  finance.summary.lastRecurringTick = tick;
  refreshFinanceSummary(gameState);
  return entries.filter(Boolean);
}

export function settlePendingFinanceEntries(gameState, context = {}) {
  const finance = ensureFinanceState(gameState);
  const readyEntries = selectSettleablePendingEntries(gameState, context);
  const settlementId = createSettlementId(gameState, context);
  const dateKey = resolveDateKey(gameState, context);
  const tick = resolveTick(gameState, context);
  let funds = roundMoney(num(gameState?.global?.funds, 0));
  let inflow = 0;
  let outflow = 0;
  let settledCount = 0;
  let blockedCount = 0;
  let recurringCount = 0;

  const readyIds = new Set(readyEntries.map((entry) => entry.id));
  const nextPending = [];
  const settledEntries = [];

  finance.pending.forEach((entry) => {
    if (entry.status !== FINANCE_ENTRY_STATUS.pending) {
      if (entry.status !== FINANCE_ENTRY_STATUS.cancelled) nextPending.push(entry);
      return;
    }

    if (!readyIds.has(entry.id)) {
      nextPending.push(entry);
      return;
    }

    const signedAmount = getSignedFinanceAmount(entry);
    const nextFunds = roundMoney(funds + signedAmount);
    const blocked = signedAmount < 0 &&
      !finance.settings.allowNegativeFunds &&
      nextFunds < 0;

    if (blocked) {
      blockedCount += 1;
      entry.flags.blockedCount = resolvePositiveInteger(entry.flags.blockedCount, 0) + 1;
      entry.flags.lastBlockedReason = 'insufficient_funds';
      entry.flags.lastBlockedAtTick = tick;
      nextPending.push(entry);
      return;
    }

    const settled = {
      ...entry,
      status: FINANCE_ENTRY_STATUS.settled,
      settledAtTick: tick,
      settledAtDate: dateKey,
      settledBy: 'financeEngine',
      settlementId,
      metadata: clonePlainObject(entry.metadata),
      flags: {
        ...entry.flags,
      },
    };

    funds = nextFunds;
    if (entry.direction === FINANCE_DIRECTION.inflow) inflow += entry.amount;
    else outflow += entry.amount;
    if (entry.flags?.recurring) recurringCount += 1;

    settledCount += 1;
    settledEntries.push(settled);
  });

  gameState.global.funds = roundMoney(funds);
  finance.pending = nextPending;
  finance.ledger.push(...settledEntries);
  trimFinanceCollections(finance);

  const historyEntry = {
    id: settlementId,
    tick,
    date: dateKey,
    settledCount,
    blockedCount,
    recurringCount,
    inflow: roundMoney(inflow),
    outflow: roundMoney(outflow),
    netChange: roundMoney(inflow - outflow),
    fundsBefore: roundMoney(num(gameState.global.funds, 0) - inflow + outflow),
    fundsAfter: roundMoney(gameState.global.funds),
    entryIds: settledEntries.map((entry) => entry.id),
  };

  finance.history.push(historyEntry);
  trimFinanceCollections(finance);

  finance.summary.lastSettledTick = tick;
  finance.summary.lastSettledDate = dateKey;
  finance.meta.lastSettlementId = settlementId;
  refreshFinanceSummary(gameState);

  return {
    id: settlementId,
    tick,
    date: dateKey,
    inflow: roundMoney(inflow),
    outflow: roundMoney(outflow),
    netChange: roundMoney(inflow - outflow),
    fundsBefore: historyEntry.fundsBefore,
    fundsAfter: historyEntry.fundsAfter,
    settledCount,
    blockedCount,
    recurringCount,
    settledEntries,
  };
}

export function selectSettleablePendingEntries(gameState, context = {}) {
  const finance = ensureFinanceState(gameState);
  const tick = resolveTick(gameState, context);
  const dateKey = resolveDateKey(gameState, context);

  return finance.pending
    .filter((entry) => entry.status === FINANCE_ENTRY_STATUS.pending)
    .filter((entry) => isFinanceEntryDue(entry, tick, dateKey))
    .sort(compareFinanceEntriesForSettlement);
}

export function calculateStaffWeeklyUpkeep(gameState) {
  const finance = ensureFinanceState(gameState);
  if (!finance.settings.staff.enabled) return 0;

  return roundMoney(
    listStaff(gameState).reduce((sum, staff) => {
      const salary = num(
        staff?.status?.salary,
        staff?.salary,
        finance.settings.staff.fallbackWeeklySalary
      );
      return sum + Math.max(0, salary);
    }, 0)
  );
}

export function calculateFacilityWeeklyUpkeep(gameState) {
  const finance = ensureFinanceState(gameState);
  if (!finance.settings.facilities.enabled) return 0;

  const facilities = gameState?.facilities ?? {};
  return roundMoney(
    Object.entries(finance.settings.facilities.upkeepByKey).reduce((sum, [key, perLevel]) => {
      const level = Math.max(0, num(facilities[key], 0));
      return sum + level * Math.max(0, num(perLevel, 0));
    }, 0)
  );
}

export function calculateFixedOverhead(gameState) {
  const finance = ensureFinanceState(gameState);
  if (!finance.settings.fixedOverhead.enabled) return 0;

  const memberCount = gameState?.members?.allIds?.length ?? 0;
  const staffCount = gameState?.staff?.allIds?.length ?? 0;
  const settings = finance.settings.fixedOverhead;

  return roundMoney(
    Math.max(0, num(settings.weeklyBaseCost, 0)) +
      memberCount * Math.max(0, num(settings.perMemberCost, 0)) +
      staffCount * Math.max(0, num(settings.perStaffCost, 0))
  );
}

export function refreshFinanceSummary(gameState) {
  const finance = ensureFinanceState(gameState);
  const dateKey = resolveDateKey(gameState);
  const tick = resolveTick(gameState);

  finance.summary.pendingCount = finance.pending.filter((entry) => entry.status === FINANCE_ENTRY_STATUS.pending).length;
  finance.summary.overdueCount = finance.pending.filter((entry) =>
    entry.status === FINANCE_ENTRY_STATUS.pending && isFinanceEntryOverdue(entry, tick, dateKey)
  ).length;
  finance.summary.blockedCount = finance.pending.reduce(
    (sum, entry) => sum + (resolvePositiveInteger(entry.flags?.blockedCount, 0) > 0 ? 1 : 0),
    0
  );
  finance.summary.totalInflow = roundMoney(
    finance.ledger
      .filter((entry) => entry.direction === FINANCE_DIRECTION.inflow)
      .reduce((sum, entry) => sum + num(entry.amount, 0), 0)
  );
  finance.summary.totalOutflow = roundMoney(
    finance.ledger
      .filter((entry) => entry.direction === FINANCE_DIRECTION.outflow)
      .reduce((sum, entry) => sum + num(entry.amount, 0), 0)
  );
  finance.summary.lifetimeNet = roundMoney(finance.summary.totalInflow - finance.summary.totalOutflow);

  const lastHistory = finance.history[finance.history.length - 1] ?? null;
  finance.summary.lastInflow = roundMoney(lastHistory?.inflow ?? 0);
  finance.summary.lastOutflow = roundMoney(lastHistory?.outflow ?? 0);
  finance.summary.lastNet = roundMoney(lastHistory?.netChange ?? 0);

  return finance.summary;
}

function queueStreamSettlementEntries(gameState, stream, sourceRecord = {}, financePayload = {}, options = {}) {
  const payloads = buildStreamSettlementPayloads(stream, sourceRecord, financePayload, options);
  return queuePendingFinanceEntries(gameState, payloads, {
    context: options.context ?? {},
    phase: options.phase ?? financePayload.phase ?? sourceRecord.phase ?? '',
    bookedBy: options.bookedBy ?? `${stream}Engine`,
  });
}

function buildStreamSettlementPayloads(stream, sourceRecord = {}, financePayload = {}, options = {}) {
  const cost = roundMoney(Math.abs(num(financePayload.costBooked, financePayload.cost, 0)));
  const revenue = roundMoney(Math.abs(num(financePayload.revenueBooked, financePayload.revenue, 0)));
  const phase = asCleanString(options.phase || financePayload.phase || sourceRecord.phase || '');
  const dedupeBase = asCleanString(options.dedupeBase || `${stream}:${sourceRecord.id || sourceRecord.projectId || sourceRecord.eventId || 'unknown'}:${phase || 'general'}`);
  const sourceId = asCleanString(sourceRecord.id || sourceRecord.projectId || sourceRecord.eventId);
  const sourceLabel = asCleanString(sourceRecord.title || sourceRecord.name || sourceRecord.label);
  const payloads = [];

  if (cost > 0) {
    payloads.push({
      stream,
      category: streamCategory(stream, FINANCE_DIRECTION.outflow),
      direction: FINANCE_DIRECTION.outflow,
      amount: cost,
      phase,
      sourceType: `${stream}Settlement`,
      sourceId,
      sourceLabel,
      description: `${stream.toUpperCase()} cost settlement`,
      metadata: clonePlainObject(financePayload.metadata),
      tags: [stream, 'cost', phase].filter(Boolean),
      dedupeKey: `${dedupeBase}:cost:${cost}`,
    });
  }

  if (revenue > 0) {
    payloads.push({
      stream,
      category: streamCategory(stream, FINANCE_DIRECTION.inflow),
      direction: FINANCE_DIRECTION.inflow,
      amount: revenue,
      phase,
      sourceType: `${stream}Settlement`,
      sourceId,
      sourceLabel,
      description: `${stream.toUpperCase()} revenue settlement`,
      metadata: clonePlainObject(financePayload.metadata),
      tags: [stream, 'revenue', phase].filter(Boolean),
      dedupeKey: `${dedupeBase}:revenue:${revenue}`,
    });
  }

  if (payloads.length === 0) {
    const net = roundMoney(num(financePayload.netChange, 0));
    if (net !== 0) {
      payloads.push({
        stream,
        category: net >= 0
          ? streamCategory(stream, FINANCE_DIRECTION.inflow)
          : streamCategory(stream, FINANCE_DIRECTION.outflow),
        direction: net >= 0 ? FINANCE_DIRECTION.inflow : FINANCE_DIRECTION.outflow,
        amount: Math.abs(net),
        phase,
        sourceType: `${stream}Settlement`,
        sourceId,
        sourceLabel,
        description: `${stream.toUpperCase()} net settlement`,
        metadata: clonePlainObject(financePayload.metadata),
        tags: [stream, 'net', phase].filter(Boolean),
        dedupeKey: `${dedupeBase}:net:${Math.abs(net)}`,
      });
    }
  }

  return payloads;
}

function findFinanceEntryByDedupeKey(gameState, dedupeKey) {
  const finance = ensureFinanceState(gameState);
  const key = asCleanString(dedupeKey);
  if (!key) return null;

  return (
    finance.pending.find((entry) => entry.dedupeKey === key && entry.status !== FINANCE_ENTRY_STATUS.cancelled) ||
    finance.ledger.find((entry) => entry.dedupeKey === key) ||
    null
  );
}

function isFinanceEntryDue(entry, tick, dateKey) {
  const dueTick = resolvePositiveInteger(entry?.dueTick, null);
  if (dueTick != null) {
    return dueTick <= tick;
  }

  const dueDate = asCleanString(entry?.dueDate);
  if (dueDate) {
    return dueDate <= dateKey;
  }

  return true;
}

function isFinanceEntryOverdue(entry, tick, dateKey) {
  const dueTick = resolvePositiveInteger(entry?.dueTick, null);
  if (dueTick != null) return dueTick < tick;

  const dueDate = asCleanString(entry?.dueDate);
  if (dueDate) return dueDate < dateKey;

  return false;
}

function compareFinanceEntriesForSettlement(left, right) {
  const priorityDelta = num(left?.priority, FINANCE_PRIORITY.normal) - num(right?.priority, FINANCE_PRIORITY.normal);
  if (priorityDelta !== 0) return priorityDelta;

  const directionDelta = settlementDirectionOrder(left?.direction) - settlementDirectionOrder(right?.direction);
  if (directionDelta !== 0) return directionDelta;

  const dueTickDelta = resolvePositiveInteger(left?.dueTick, Number.MAX_SAFE_INTEGER) -
    resolvePositiveInteger(right?.dueTick, Number.MAX_SAFE_INTEGER);
  if (dueTickDelta !== 0) return dueTickDelta;

  const bookedTickDelta = resolvePositiveInteger(left?.bookedAtTick, Number.MAX_SAFE_INTEGER) -
    resolvePositiveInteger(right?.bookedAtTick, Number.MAX_SAFE_INTEGER);
  if (bookedTickDelta !== 0) return bookedTickDelta;

  return asCleanString(left?.id).localeCompare(asCleanString(right?.id));
}

function trimFinanceCollections(finance) {
  if (finance.ledger.length > MAX_FINANCE_LEDGER_ENTRIES) {
    finance.ledger = finance.ledger.slice(-MAX_FINANCE_LEDGER_ENTRIES);
  }
  if (finance.history.length > MAX_FINANCE_HISTORY_ENTRIES) {
    finance.history = finance.history.slice(-MAX_FINANCE_HISTORY_ENTRIES);
  }
}

function buildDefaultDescription(stream, category, sourceLabel) {
  const label = sourceLabel || stream || category || 'finance';
  return `${label} settlement`;
}

function normalizeFinanceDirection(direction, signedValue = 0) {
  const value = asCleanString(direction);
  if (value === FINANCE_DIRECTION.inflow || value === 'income' || value === 'revenue') {
    return FINANCE_DIRECTION.inflow;
  }
  if (value === FINANCE_DIRECTION.outflow || value === 'cost' || value === 'expense') {
    return FINANCE_DIRECTION.outflow;
  }
  return num(signedValue, 0) >= 0 ? FINANCE_DIRECTION.inflow : FINANCE_DIRECTION.outflow;
}

function normalizeFinanceStream(stream, category = '') {
  const value = asCleanString(stream);
  if (Object.values(FINANCE_STREAM).includes(value)) return value;

  const categoryKey = asCleanString(category);
  if (categoryKey.startsWith('single_')) return FINANCE_STREAM.single;
  if (categoryKey.startsWith('goods_')) return FINANCE_STREAM.goods;
  if (categoryKey.startsWith('live_')) return FINANCE_STREAM.live;
  if (categoryKey.startsWith('staff_')) return FINANCE_STREAM.staff;
  if (categoryKey.startsWith('facility_')) return FINANCE_STREAM.upkeep;
  return FINANCE_STREAM.misc;
}

function normalizeFinanceCategory(category, stream, direction) {
  const value = asCleanString(category);
  if (value) return value;
  return streamCategory(stream, direction);
}

function normalizeFinancePriority(priority, stream, direction) {
  const label = asCleanString(priority).toLowerCase();
  if (label && FINANCE_PRIORITY[label] != null) return FINANCE_PRIORITY[label];

  const numeric = resolvePositiveInteger(priority, null);
  if (numeric != null) return numeric;

  if (stream === FINANCE_STREAM.staff || stream === FINANCE_STREAM.upkeep || stream === FINANCE_STREAM.overhead) {
    return FINANCE_PRIORITY.high;
  }
  if (direction === FINANCE_DIRECTION.inflow) return FINANCE_PRIORITY.normal;
  return FINANCE_PRIORITY.high;
}

function streamCategory(stream, direction) {
  if (stream === FINANCE_STREAM.single) {
    return direction === FINANCE_DIRECTION.inflow ? FINANCE_CATEGORY.singleRevenue : FINANCE_CATEGORY.singleCost;
  }
  if (stream === FINANCE_STREAM.goods) {
    return direction === FINANCE_DIRECTION.inflow ? FINANCE_CATEGORY.goodsRevenue : FINANCE_CATEGORY.goodsCost;
  }
  if (stream === FINANCE_STREAM.live) {
    return direction === FINANCE_DIRECTION.inflow ? FINANCE_CATEGORY.liveRevenue : FINANCE_CATEGORY.liveCost;
  }
  if (stream === FINANCE_STREAM.staff) return FINANCE_CATEGORY.staffPayroll;
  if (stream === FINANCE_STREAM.upkeep) return FINANCE_CATEGORY.facilityUpkeep;
  if (stream === FINANCE_STREAM.overhead) return FINANCE_CATEGORY.fixedOverhead;
  return FINANCE_CATEGORY.adjustment;
}

function getSignedFinanceAmount(entry) {
  const amount = roundMoney(num(entry?.amount, 0));
  return entry?.direction === FINANCE_DIRECTION.outflow ? -amount : amount;
}

function createFinanceEntryId(stream, category) {
  const stamp = Date.now();
  const salt = Math.floor(Math.random() * 100000);
  return `fin_${stream || 'misc'}_${category || 'entry'}_${stamp}_${salt}`;
}

function createSettlementId(gameState, context = {}) {
  const tick = resolveTick(gameState, context);
  return `settlement_${tick}_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
}

function settlementDirectionOrder(direction) {
  return direction === FINANCE_DIRECTION.inflow ? 0 : 1;
}

function resolveTick(gameState, context = {}) {
  return resolvePositiveInteger(
    context?.tick,
    gameState?.meta?.tick,
    0
  );
}

function resolveDateKey(gameState, context = {}) {
  return asCleanString(context?.referenceDate || gameState?.meta?.date || new Date().toISOString().slice(0, 10));
}

function resolveDueTick(dueTick, sourceTick, settleImmediately) {
  if (settleImmediately) return resolvePositiveInteger(sourceTick, 0);
  const normalized = resolvePositiveInteger(dueTick, null);
  return normalized == null ? resolvePositiveInteger(sourceTick, 0) : normalized;
}

function resolveDueDate(dueDate, sourceDate) {
  const normalized = asCleanString(dueDate);
  return normalized || asCleanString(sourceDate);
}

function resolvePositiveInteger(...values) {
  for (const value of values) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return Math.max(0, Math.round(parsed));
  }
  return null;
}

function roundMoney(value) {
  return Math.round(num(value, 0));
}

function num(...values) {
  for (const value of values) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function asCleanString(value) {
  return value == null ? '' : String(value).trim();
}

function uniqueStrings(values = []) {
  return [...new Set((Array.isArray(values) ? values : [values]).map((value) => asCleanString(value)).filter(Boolean))];
}

function clonePlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return JSON.parse(JSON.stringify(value));
}

export default {
  FINANCE_ENGINE_VERSION,
  FINANCE_CURRENCY,
  FINANCE_ENTRY_STATUS,
  FINANCE_DIRECTION,
  FINANCE_STREAM,
  FINANCE_CATEGORY,
  FINANCE_PRIORITY,
  createDefaultFinanceState,
  ensureFinanceState,
  createFinanceEntry,
  queuePendingFinanceEntry,
  queuePendingFinanceEntries,
  cancelPendingFinanceEntry,
  queueSingleFinanceSettlement,
  queueGoodsFinanceSettlement,
  queueLiveFinanceSettlement,
  queueRecurringFinanceEntries,
  calculateStaffWeeklyUpkeep,
  calculateFacilityWeeklyUpkeep,
  calculateFixedOverhead,
  selectSettleablePendingEntries,
  settlePendingFinanceEntries,
  refreshFinanceSummary,
  runFinancePhase,
};
