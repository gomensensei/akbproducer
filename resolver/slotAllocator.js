/**
 * AKB48 Manager / AKB Producer
 * resolver/slotAllocator.js
 *
 * Responsibilities:
 * - isolate lineup slot allocation from UI state
 * - build a stable slot structure for center / front / normal / backup / empty
 * - provide a reusable data-only allocator for selectionBuilder and UI
 *
 * Rules:
 * - no DOM access
 * - stable output for the same input
 * - center always lives inside the front row
 * - overflow members become backups
 */

export const SLOT_ALLOCATOR_VERSION = '0.1.0';

export const SLOT_ROLE = Object.freeze({
  center: 'center',
  front: 'front',
  normal: 'normal',
  backup: 'backup',
  empty: 'empty',
});

export const SLOT_LANE = Object.freeze({
  front: 'front',
  main: 'main',
  backup: 'backup',
  empty: 'empty',
});

export const CENTER_STRATEGY = Object.freeze({
  leftBias: 'leftBias',
  rightBias: 'rightBias',
});

export const DEFAULT_SLOT_ALLOCATOR_OPTIONS = Object.freeze({
  selectedMemberIds: [],
  slotCount: 16,
  frontRowSize: 4,
  centerMemberId: null,
  backupMemberIds: [],
  centerStrategy: CENTER_STRATEGY.leftBias,
  autoIncludeCenter: true,
  autoAssignCenter: true,
});

export function allocateLineupSlots(options = {}) {
  const normalized = normalizeSlotAllocatorInput(options);
  const warnings = [];

  const selectionOrder = prioritizeCenterMember(
    normalized.selectedMemberIds,
    normalized.centerMemberId
  );

  const lineupMemberIds = selectionOrder.slice(0, normalized.slotCount);
  const overflowMemberIds = selectionOrder.slice(normalized.slotCount);
  const backupMemberIds = uniqueIds([
    ...overflowMemberIds,
    ...normalized.backupMemberIds,
  ]).filter((memberId) => !lineupMemberIds.includes(memberId));

  const resolvedCenterId = resolveCenterMemberId(
    lineupMemberIds,
    normalized.centerMemberId,
    normalized.autoAssignCenter
  );

  const frontRowSize = resolveFrontRowSize(
    normalized.slotCount,
    normalized.frontRowSize,
    resolvedCenterId
  );

  if (normalized.centerMemberId && !resolvedCenterId) {
    warnings.push('Requested centerMemberId was not available after lineup allocation.');
  }

  const centerSlotIndex = resolveCenterSlotIndex(
    normalized.slotCount,
    frontRowSize,
    normalized.centerStrategy,
    resolvedCenterId
  );

  const slots = buildPrimarySlots({
    slotCount: normalized.slotCount,
    frontRowSize,
    lineupMemberIds,
    centerMemberId: resolvedCenterId,
    centerSlotIndex,
  });

  const backupSlots = buildBackupSlots(backupMemberIds, slots.length);
  const rows = buildSlotRows(slots, backupSlots);
  const frontMemberIds = slots
    .filter((slot) => slot.role === SLOT_ROLE.center || slot.role === SLOT_ROLE.front)
    .map((slot) => slot.memberId)
    .filter(Boolean);
  const normalMemberIds = slots
    .filter((slot) => slot.role === SLOT_ROLE.normal)
    .map((slot) => slot.memberId)
    .filter(Boolean);
  const emptySlotIndexes = slots
    .filter((slot) => slot.role === SLOT_ROLE.empty)
    .map((slot) => slot.slotIndex);

  return {
    version: SLOT_ALLOCATOR_VERSION,
    slotCount: normalized.slotCount,
    frontRowSize,
    centerMemberId: resolvedCenterId,
    centerSlotIndex,
    filledSlotCount: slots.filter((slot) => slot.memberId).length,
    emptySlotCount: emptySlotIndexes.length,
    backupCount: backupSlots.length,
    lineupMemberIds,
    frontMemberIds,
    normalMemberIds,
    backupMemberIds,
    emptySlotIndexes,
    slots,
    backupSlots,
    allSlots: [...slots, ...backupSlots],
    rows,
    meta: {
      centerRequested: normalized.centerMemberId,
      centerAutoAssigned:
        Boolean(resolvedCenterId) && resolvedCenterId !== normalized.centerMemberId,
      overflowMemberIds,
      warnings,
    },
  };
}

export function normalizeSlotAllocatorInput(options = {}) {
  const selectedMemberIds = uniqueIds(options.selectedMemberIds);
  const backupMemberIds = uniqueIds(options.backupMemberIds);
  let centerMemberId = asMemberId(options.centerMemberId);
  const slotCount = clampInt(options.slotCount, 0, 999);
  const autoIncludeCenter = options.autoIncludeCenter !== false;
  const autoAssignCenter = options.autoAssignCenter !== false;
  const centerStrategy = normalizeCenterStrategy(options.centerStrategy);

  let nextSelectedIds = [...selectedMemberIds];
  if (
    centerMemberId &&
    autoIncludeCenter &&
    !nextSelectedIds.includes(centerMemberId) &&
    !backupMemberIds.includes(centerMemberId)
  ) {
    nextSelectedIds = [centerMemberId, ...nextSelectedIds];
  }

  if (slotCount === 0) {
    centerMemberId = null;
  }

  return {
    selectedMemberIds: nextSelectedIds,
    backupMemberIds,
    slotCount,
    frontRowSize: clampInt(options.frontRowSize, 0, slotCount),
    centerMemberId,
    centerStrategy,
    autoIncludeCenter,
    autoAssignCenter,
  };
}

export function buildPrimarySlots({
  slotCount = 0,
  frontRowSize = 0,
  lineupMemberIds = [],
  centerMemberId = null,
  centerSlotIndex = null,
} = {}) {
  const slots = new Array(slotCount).fill(null).map((_, slotIndex) =>
    createPrimarySlot(slotIndex, slotCount, frontRowSize)
  );

  const used = new Set();
  if (
    centerMemberId &&
    centerSlotIndex != null &&
    centerSlotIndex >= 0 &&
    centerSlotIndex < slotCount
  ) {
    assignMemberToPrimarySlot(slots[centerSlotIndex], centerMemberId, SLOT_ROLE.center);
    used.add(centerMemberId);
  }

  const frontFillOrder = buildFrontFillOrder(frontRowSize, centerSlotIndex);
  const normalFillOrder = buildNormalFillOrder(slotCount, frontRowSize);
  const fillOrder = [...frontFillOrder, ...normalFillOrder];
  const remainingMemberIds = lineupMemberIds.filter(
    (memberId) => memberId && !used.has(memberId)
  );

  let cursor = 0;
  fillOrder.forEach((slotIndex) => {
    if (cursor >= remainingMemberIds.length) return;
    const slot = slots[slotIndex];
    if (!slot || slot.memberId) return;

    const role = slotIndex < frontRowSize ? SLOT_ROLE.front : SLOT_ROLE.normal;
    assignMemberToPrimarySlot(slot, remainingMemberIds[cursor], role);
    cursor += 1;
  });

  return slots;
}

export function buildBackupSlots(backupMemberIds = [], startOrder = 0) {
  return backupMemberIds.map((memberId, index) => ({
    slotIndex: null,
    slotNumber: null,
    rowIndex: null,
    rowSlotIndex: index,
    rowSize: backupMemberIds.length,
    rowOffset: 0,
    memberId,
    role: SLOT_ROLE.backup,
    lane: SLOT_LANE.backup,
    isCenter: false,
    isFilled: true,
    isAutoAssigned: true,
    order: startOrder + index,
  }));
}

export function buildSlotRows(primarySlots = [], backupSlots = []) {
  const frontSlots = primarySlots.filter((slot) => slot.lane === SLOT_LANE.front);
  const mainSlots = primarySlots.filter((slot) => slot.lane === SLOT_LANE.main);
  const rows = [];
  const maxPrimaryRowSize = Math.max(frontSlots.length, mainSlots.length, 0);

  if (frontSlots.length > 0) {
    rows.push(createRow(0, SLOT_LANE.front, frontSlots, maxPrimaryRowSize));
  }

  if (mainSlots.length > 0) {
    rows.push(createRow(rows.length, SLOT_LANE.main, mainSlots, maxPrimaryRowSize));
  }

  if (backupSlots.length > 0) {
    rows.push(createRow(rows.length, SLOT_LANE.backup, backupSlots, backupSlots.length));
  }

  return rows;
}

export function projectLineupPayload(allocation = {}) {
  const slots = Array.isArray(allocation.slots) ? allocation.slots : [];

  return {
    slotCount: clampInt(allocation.slotCount, 0, 999),
    frontRowSize: clampInt(allocation.frontRowSize, 0, 999),
    centerId: allocation.centerMemberId ?? null,
    senbatsuIds: uniqueIds(allocation.lineupMemberIds),
    frontIds: uniqueIds(allocation.frontMemberIds),
    normalIds: uniqueIds(allocation.normalMemberIds),
    backupIds: uniqueIds(allocation.backupMemberIds),
    slotAssignments: slots.map((slot) => ({
      slotIndex: slot.slotIndex,
      role: slot.role,
      lane: slot.lane,
      memberId: slot.memberId ?? null,
      isCenter: Boolean(slot.isCenter),
      rowIndex: slot.rowIndex,
      rowSlotIndex: slot.rowSlotIndex,
      rowSize: slot.rowSize,
      rowOffset: slot.rowOffset,
    })),
  };
}

export function resolveCenterMemberId(
  lineupMemberIds = [],
  requestedCenterId = null,
  autoAssignCenter = true
) {
  const requested = asMemberId(requestedCenterId);
  if (requested && lineupMemberIds.includes(requested)) {
    return requested;
  }

  if (!autoAssignCenter) {
    return null;
  }

  return lineupMemberIds[0] ?? null;
}

export function resolveFrontRowSize(slotCount = 0, requestedFrontRowSize = 0, centerMemberId = null) {
  if (slotCount <= 0) return 0;

  let frontRowSize = clampInt(requestedFrontRowSize, 0, slotCount);
  if (centerMemberId && frontRowSize <= 0) {
    frontRowSize = 1;
  }

  return frontRowSize;
}

export function resolveCenterSlotIndex(
  slotCount = 0,
  frontRowSize = 0,
  centerStrategy = CENTER_STRATEGY.leftBias,
  centerMemberId = null
) {
  if (!centerMemberId || slotCount <= 0 || frontRowSize <= 0) {
    return null;
  }

  const frontSize = clampInt(frontRowSize, 1, slotCount);
  if (frontSize % 2 === 1) {
    return Math.floor(frontSize / 2);
  }

  if (centerStrategy === CENTER_STRATEGY.rightBias) {
    return Math.floor(frontSize / 2);
  }

  return Math.max(0, Math.floor(frontSize / 2) - 1);
}

export function buildFrontFillOrder(frontRowSize = 0, centerSlotIndex = null) {
  if (frontRowSize <= 0) return [];
  if (centerSlotIndex == null || centerSlotIndex < 0 || centerSlotIndex >= frontRowSize) {
    return range(frontRowSize);
  }

  const order = [];
  for (let distance = 1; distance < frontRowSize; distance += 1) {
    const left = centerSlotIndex - distance;
    const right = centerSlotIndex + distance;

    if (left >= 0) order.push(left);
    if (right < frontRowSize) order.push(right);
  }

  return order;
}

export function buildNormalFillOrder(slotCount = 0, frontRowSize = 0) {
  const start = clampInt(frontRowSize, 0, slotCount);
  const size = Math.max(0, slotCount - start);
  return range(size, start);
}

export function prioritizeCenterMember(memberIds = [], centerMemberId = null) {
  const ids = uniqueIds(memberIds);
  const centerId = asMemberId(centerMemberId);

  if (!centerId || !ids.includes(centerId)) {
    return ids;
  }

  return [centerId, ...ids.filter((memberId) => memberId !== centerId)];
}

export function createPrimarySlot(slotIndex, slotCount, frontRowSize) {
  const lane = slotIndex < frontRowSize ? SLOT_LANE.front : SLOT_LANE.main;
  const rowIndex = slotIndex < frontRowSize ? 0 : frontRowSize > 0 ? 1 : 0;
  const rowSlotIndex = slotIndex < frontRowSize ? slotIndex : slotIndex - frontRowSize;
  const rowSize =
    slotIndex < frontRowSize ? frontRowSize : Math.max(0, slotCount - frontRowSize);
  const maxPrimaryRowSize = Math.max(frontRowSize, Math.max(0, slotCount - frontRowSize), 0);
  const rowOffset = rowSize > 0 ? Math.max(0, (maxPrimaryRowSize - rowSize) / 2) : 0;

  return {
    slotIndex,
    slotNumber: slotIndex + 1,
    rowIndex,
    rowSlotIndex,
    rowSize,
    rowOffset,
    memberId: null,
    role: SLOT_ROLE.empty,
    lane: rowSize <= 0 ? SLOT_LANE.empty : lane,
    isCenter: false,
    isFilled: false,
    isAutoAssigned: false,
    order: slotIndex,
  };
}

export function assignMemberToPrimarySlot(slot, memberId, role) {
  slot.memberId = memberId;
  slot.role = role;
  slot.isCenter = role === SLOT_ROLE.center;
  slot.isFilled = true;
  slot.isAutoAssigned = true;
  return slot;
}

export function createRow(rowIndex, lane, slots, maxRowSize) {
  const rowSize = slots.length;
  const rowOffset = rowSize > 0 ? Math.max(0, (maxRowSize - rowSize) / 2) : 0;

  slots.forEach((slot, index) => {
    slot.rowIndex = rowIndex;
    slot.rowSlotIndex = index;
    slot.rowSize = rowSize;
    slot.rowOffset = rowOffset;
  });

  return {
    rowIndex,
    lane,
    rowSize,
    rowOffset,
    memberIds: slots.map((slot) => slot.memberId).filter(Boolean),
    slotIndexes: slots.map((slot) => slot.slotIndex).filter((value) => value != null),
  };
}

export function uniqueIds(values = []) {
  return [...new Set((Array.isArray(values) ? values : []).map(asMemberId).filter(Boolean))];
}

export function normalizeCenterStrategy(value) {
  return value === CENTER_STRATEGY.rightBias
    ? CENTER_STRATEGY.rightBias
    : CENTER_STRATEGY.leftBias;
}

export function asMemberId(value) {
  if (value == null) return '';
  const text = String(value).trim();
  return text || '';
}

export function clampInt(value, min = 0, max = Number.MAX_SAFE_INTEGER) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return min;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

export function range(size, start = 0) {
  return Array.from({ length: Math.max(0, size) }, (_, index) => start + index);
}

export default {
  CENTER_STRATEGY,
  DEFAULT_SLOT_ALLOCATOR_OPTIONS,
  SLOT_ALLOCATOR_VERSION,
  SLOT_LANE,
  SLOT_ROLE,
  allocateLineupSlots,
  assignMemberToPrimarySlot,
  asMemberId,
  buildBackupSlots,
  buildFrontFillOrder,
  buildNormalFillOrder,
  buildPrimarySlots,
  buildSlotRows,
  clampInt,
  createPrimarySlot,
  createRow,
  normalizeCenterStrategy,
  normalizeSlotAllocatorInput,
  prioritizeCenterMember,
  projectLineupPayload,
  range,
  resolveCenterMemberId,
  resolveCenterSlotIndex,
  resolveFrontRowSize,
  uniqueIds,
};
