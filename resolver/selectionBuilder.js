/**
 * AKB48 Manager / AKB Producer
 * resolver/selectionBuilder.js
 *
 * 檔案責任：
 * - 將 selection 規則從 UI 拆出，提供純資料 builder API
 * - 給 singleEngine、selection UI、日後 live lineup 共用
 * - 統一 preset / manual / generation / schedule 四種輸入模式
 *
 * 設計原則：
 * - 純 resolver / builder，不碰 DOM
 * - 不把 UI grid state 當成真實 roster schema
 * - 所有 member lookup 一律經 memberResolver.js
 */

import {
  compareMembersByGenerationThenName,
  compareMembersByName,
  createMemberResolver,
  filterMembers,
  resolveMemberRef,
  resolveMemberRefs,
} from './memberResolver.js';

export const SELECTION_BUILDER_VERSION = '0.1.0';

export const SELECTION_MODE = Object.freeze({
  preset: 'preset',
  manual: 'manual',
  generation: 'generation',
  schedule: 'schedule',
});

export const SELECTION_ROLE = Object.freeze({
  center: 'center',
  front: 'front',
  lineup: 'lineup',
  under: 'under',
  backup: 'backup',
});

export function createSelectionBuilder(source = [], options = {}) {
  const resolver = resolveSelectionResolver(source, options);

  return {
    version: SELECTION_BUILDER_VERSION,
    resolver,
    buildSelection(config = {}) {
      return buildSelection({
        ...config,
        resolver,
      });
    },
    buildPreset(config = {}) {
      return buildPresetSelection({
        ...config,
        resolver,
      });
    },
    buildManual(config = {}) {
      return buildManualSelection({
        ...config,
        resolver,
      });
    },
    buildGeneration(config = {}) {
      return buildGenerationSelection({
        ...config,
        resolver,
      });
    },
    buildSchedule(config = {}) {
      return buildScheduleSelection({
        ...config,
        resolver,
      });
    },
  };
}

export function buildSelection(options = {}) {
  const mode = normalizeSelectionMode(options.mode || inferSelectionMode(options));

  switch (mode) {
    case SELECTION_MODE.preset:
      return buildPresetSelection(options);
    case SELECTION_MODE.generation:
      return buildGenerationSelection(options);
    case SELECTION_MODE.schedule:
      return buildScheduleSelection(options);
    case SELECTION_MODE.manual:
    default:
      return buildManualSelection(options);
  }
}

export function buildPresetSelection(options = {}) {
  const preset = normalizePreset(options.preset ?? options);

  return buildManualSelection({
    ...options,
    mode: SELECTION_MODE.preset,
    slotCount: preset.slotCount,
    frontRowSize:
      preset.frontRowSize ?? options.frontRowSize ?? inferFrontRowSize(preset.slotCount),
    title:
      clean(options.title) ||
      clean(preset.title) ||
      `${preset.slotCount}人編制`,
    meta: {
      ...(options.meta ?? {}),
      presetId: preset.id,
      presetLabel: preset.label,
    },
  });
}

export function buildManualSelection(options = {}) {
  const resolver = resolveSelectionResolver(
    options.resolver ?? options.source ?? options.members,
    options
  );

  const warnings = [];
  const conflicts = [];

  const rawSelectedRefs = extractSelectedRefs(options);
  const slotCount = normalizeSlotCount(
    options.slotCount ??
      suggestSelectionSlotCount(rawSelectedRefs.length || options.defaultSlotCount || 16)
  );
  const frontRowSize = normalizeFrontRowSize(
    options.frontRowSize ?? inferFrontRowSize(slotCount),
    slotCount
  );

  const selectedResolution = collectResolutionIssues(
    resolveMemberRefs(resolver, rawSelectedRefs, {
      allowPartial: options.allowPartial !== false,
    }),
    warnings,
    conflicts,
    'selected'
  );

  const underResolution = collectResolutionIssues(
    resolveMemberRefs(resolver, normalizeRefs(options.underRefs ?? options.underIds), {
      allowPartial: options.allowPartial !== false,
    }),
    warnings,
    conflicts,
    'under'
  );

  const backupResolution = collectResolutionIssues(
    resolveMemberRefs(resolver, normalizeRefs(options.backupRefs ?? options.backupIds), {
      allowPartial: options.allowPartial !== false,
    }),
    warnings,
    conflicts,
    'backup'
  );

  const centerResolution = collectSingleResolutionIssue(
    resolveMemberRef(
      resolver,
      options.centerRef ?? options.centerId ?? options.center,
      {
        allowPartial: options.allowPartial !== false,
      }
    ),
    warnings,
    conflicts,
    'center'
  );

  const frontResolution = collectResolutionIssues(
    resolveMemberRefs(
      resolver,
      normalizeRefs(options.frontRefs ?? options.frontRowRefs ?? options.frontIds),
      {
        allowPartial: options.allowPartial !== false,
      }
    ),
    warnings,
    conflicts,
    'front'
  );

  const duplicateSelectedRefs = detectDuplicateRefs(rawSelectedRefs);
  if (duplicateSelectedRefs.length > 0) {
    warnings.push(
      createIssue(
        'duplicate-selected-refs',
        `${duplicateSelectedRefs.length} duplicate selected refs were ignored.`,
        {
          refs: duplicateSelectedRefs,
        }
      )
    );
  }

  let selectedEntries = uniqueMembers(selectedResolution.matched);
  let overflowEntries = [];

  if (selectedEntries.length > slotCount) {
    overflowEntries = selectedEntries.slice(slotCount);
    selectedEntries = selectedEntries.slice(0, slotCount);
    warnings.push(
      createIssue(
        'selected-over-capacity',
        `${overflowEntries.length} matched members exceeded slotCount ${slotCount} and were moved out of the main lineup.`,
        {
          slotCount,
          droppedIds: overflowEntries.map((member) => member.id),
        }
      )
    );
  }

  selectedEntries = prioritizeSelectedEntries(
    selectedEntries,
    centerResolution.member,
    frontResolution.matched,
    slotCount,
    overflowEntries,
    warnings
  );

  const centerEntry = resolveCenterEntry(selectedEntries, centerResolution.member);
  const frontEntries = resolveFrontEntries(
    selectedEntries,
    frontResolution.matched,
    centerEntry,
    frontRowSize
  );

  const usedKeys = new Set(selectedEntries.map(getMemberKey));

  let underEntries = uniqueMembers([
    ...underResolution.matched.filter((member) => !usedKeys.has(getMemberKey(member))),
    ...overflowEntries.filter((member) => !usedKeys.has(getMemberKey(member))),
  ]);

  const underLimit = normalizeOptionalLimit(options.underLimit);
  if (underLimit != null && underEntries.length > underLimit) {
    warnings.push(
      createIssue(
        'under-over-capacity',
        `${underEntries.length - underLimit} under members exceeded underLimit ${underLimit} and were trimmed.`,
        {
          underLimit,
        }
      )
    );
    underEntries = underEntries.slice(0, underLimit);
  }

  underEntries.forEach((member) => usedKeys.add(getMemberKey(member)));

  let backupEntries = uniqueMembers(
    backupResolution.matched.filter((member) => !usedKeys.has(getMemberKey(member)))
  );

  const backupLimit = normalizeOptionalLimit(options.backupLimit);
  if (backupLimit != null && backupEntries.length > backupLimit) {
    warnings.push(
      createIssue(
        'backup-over-capacity',
        `${backupEntries.length - backupLimit} backup members exceeded backupLimit ${backupLimit} and were trimmed.`,
        {
          backupLimit,
        }
      )
    );
    backupEntries = backupEntries.slice(0, backupLimit);
  }

  const title = resolveSelectionTitle({
    ...options,
    slotCount,
    centerEntry,
  });

  const slotAssignments = buildSlotAssignments(
    selectedEntries,
    centerEntry,
    frontEntries,
    underEntries,
    backupEntries
  );

  return finalizeSelectionResult({
    mode: normalizeSelectionMode(options.mode),
    title,
    slotCount,
    frontRowSize,
    selectedEntries,
    centerEntry,
    frontEntries,
    underEntries,
    backupEntries,
    warnings,
    conflicts,
    slotAssignments,
    meta: {
      ...(options.meta ?? {}),
      selectedMatchCount: selectedResolution.matched.length,
      selectedMissingCount: selectedResolution.missing.length,
      selectedAmbiguousCount: selectedResolution.ambiguous.length,
      underMatchCount: underResolution.matched.length,
      backupMatchCount: backupResolution.matched.length,
    },
  });
}

export function buildGenerationSelection(options = {}) {
  const resolver = resolveSelectionResolver(
    options.resolver ?? options.source ?? options.members,
    options
  );

  const generations = normalizeGenerationRefs(
    options.generations ?? options.generation ?? options.generationLabel
  );

  if (generations.length === 0) {
    return finalizeSelectionResult({
      mode: SELECTION_MODE.generation,
      title: clean(options.title) || 'Generation Selection',
      slotCount: normalizeSlotCount(options.slotCount ?? 16),
      frontRowSize: normalizeFrontRowSize(options.frontRowSize ?? 4, options.slotCount ?? 16),
      selectedEntries: [],
      centerEntry: null,
      frontEntries: [],
      underEntries: [],
      backupEntries: [],
      warnings: [],
      conflicts: [
        createIssue(
          'missing-generation',
          'Generation mode requires at least one generation filter.',
          {}
        ),
      ],
      slotAssignments: [],
      meta: {
        generationKeys: [],
      },
    });
  }

  const members = uniqueMembers(
    generations.flatMap((generation) =>
      filterMembers(resolver, {
        generation,
        selectableOnly: options.selectableOnly !== false,
        sortBy: options.sortBy || 'generation',
      })
    )
  ).sort(resolveSelectionComparator(options.sortBy));

  const slotCount = normalizeSlotCount(
    options.slotCount ?? suggestSelectionSlotCount(members.length || 16)
  );

  return buildManualSelection({
    ...options,
    resolver,
    mode: SELECTION_MODE.generation,
    title:
      clean(options.title) ||
      (generations.length === 1
        ? `${generations[0]} 全體名單`
        : `${generations.join(' / ')} 選拔`),
    slotCount,
    selectedRefs: members.map((member) => member.id),
    centerRef: options.centerRef ?? members[0]?.id ?? null,
    meta: {
      ...(options.meta ?? {}),
      generationKeys: generations,
      filteredCount: members.length,
    },
  });
}

export function buildScheduleSelection(options = {}) {
  const resolver = resolveSelectionResolver(
    options.resolver ?? options.source ?? options.members,
    options
  );
  const schedule = normalizeScheduleInput(options.schedule ?? options);

  return buildManualSelection({
    ...options,
    resolver,
    mode: SELECTION_MODE.schedule,
    title:
      clean(options.title) ||
      clean(schedule.autoTitle) ||
      clean(schedule.title) ||
      'Schedule Selection',
    slotCount:
      options.slotCount ??
      suggestSelectionSlotCount(schedule.memberRefs.length || 16),
    selectedRefs: schedule.memberRefs,
    centerRef: options.centerRef ?? schedule.centerRef ?? schedule.centerId ?? null,
    frontRefs: options.frontRefs ?? schedule.frontRefs ?? schedule.frontIds,
    underRefs: options.underRefs ?? schedule.underRefs ?? schedule.underIds,
    backupRefs: options.backupRefs ?? schedule.backupRefs ?? schedule.backupIds,
    meta: {
      ...(options.meta ?? {}),
      scheduleId: schedule.id,
      scheduleDate: schedule.date,
    },
  });
}

export function suggestSelectionSlotCount(count) {
  const normalized = normalizeSlotCount(count || 1);
  if (normalized <= 8) return 8;
  if (normalized <= 12) return 12;
  if (normalized <= 16) return 16;
  if (normalized <= 24) return 24;
  return normalized;
}

export function inferFrontRowSize(slotCount) {
  const count = normalizeSlotCount(slotCount || 1);
  if (count <= 3) return 1;
  if (count <= 8) return 3;
  if (count <= 16) return 4;
  if (count <= 24) return 6;
  return Math.max(6, Math.ceil(count / 4));
}

function finalizeSelectionResult({
  mode = SELECTION_MODE.manual,
  title = '',
  slotCount = 16,
  frontRowSize = 4,
  selectedEntries = [],
  centerEntry = null,
  frontEntries = [],
  underEntries = [],
  backupEntries = [],
  warnings = [],
  conflicts = [],
  slotAssignments = [],
  meta = {},
} = {}) {
  return {
    version: SELECTION_BUILDER_VERSION,
    mode: normalizeSelectionMode(mode),
    title: clean(title),
    slotCount: normalizeSlotCount(slotCount),
    frontRowSize: normalizeFrontRowSize(frontRowSize, slotCount),
    selectedIds: selectedEntries.map((member) => member.id),
    centerId: centerEntry?.id ?? null,
    frontRowIds: frontEntries.map((member) => member.id),
    underIds: underEntries.map((member) => member.id),
    backupIds: backupEntries.map((member) => member.id),
    warnings: warnings.map(cloneIssue),
    conflicts: conflicts.map(cloneIssue),
    selectedMembers: selectedEntries.map(projectSelectionMember),
    underMembers: underEntries.map(projectSelectionMember),
    backupMembers: backupEntries.map(projectSelectionMember),
    slotAssignments: slotAssignments.map((item) => ({
      role: item.role,
      slotIndex: item.slotIndex,
      memberId: item.member.id,
      member: projectSelectionMember(item.member),
    })),
    resolved: {
      selected: [...selectedEntries],
      center: centerEntry,
      frontRow: [...frontEntries],
      under: [...underEntries],
      backup: [...backupEntries],
    },
    meta: {
      ...meta,
    },
  };
}

function resolveSelectionResolver(source = [], options = {}) {
  if (isResolver(source)) return source;
  if (isResolver(options.resolver)) return options.resolver;
  return createMemberResolver(source ?? [], {
    localeBias: options.localeBias ?? 'ja',
  });
}

function normalizePreset(value = {}) {
  return {
    id: clean(value.id || value.key || 'preset'),
    label: clean(value.label || value.name || value.slotCount || 'Preset'),
    title: clean(value.title),
    slotCount: normalizeSlotCount(value.slotCount || value.count || 16),
    frontRowSize:
      value.frontRowSize == null
        ? null
        : normalizeFrontRowSize(value.frontRowSize, value.slotCount || value.count || 16),
  };
}

function inferSelectionMode(options = {}) {
  if (options.schedule || options.scheduleId || options.memberRefs && options.autoTitle) {
    return SELECTION_MODE.schedule;
  }
  if (options.generation || options.generations || options.generationLabel) {
    return SELECTION_MODE.generation;
  }
  if (options.preset || options.presetId) {
    return SELECTION_MODE.preset;
  }
  return SELECTION_MODE.manual;
}

function normalizeSelectionMode(value) {
  const normalized = clean(value).toLowerCase();
  return SELECTION_MODE[normalized] || SELECTION_MODE.manual;
}

function extractSelectedRefs(options = {}) {
  if (Array.isArray(options.selectedRefs)) return normalizeRefs(options.selectedRefs);
  if (Array.isArray(options.selectedIds)) return normalizeRefs(options.selectedIds);
  if (Array.isArray(options.selectedMemberIds)) return normalizeRefs(options.selectedMemberIds);
  if (Array.isArray(options.memberRefs)) return normalizeRefs(options.memberRefs);
  if (Array.isArray(options.memberIds)) return normalizeRefs(options.memberIds);
  if (Array.isArray(options.senbatsuIds)) return normalizeRefs(options.senbatsuIds);

  if (Array.isArray(options.slotAssignments)) {
    return options.slotAssignments
      .filter((item) => normalizeSelectionRole(item?.role) !== SELECTION_ROLE.under)
      .filter((item) => normalizeSelectionRole(item?.role) !== SELECTION_ROLE.backup)
      .sort((left, right) => toFiniteNumber(left?.slotIndex, 999) - toFiniteNumber(right?.slotIndex, 999))
      .map((item) => item?.memberRef ?? item?.memberId ?? item?.id ?? item?.member)
      .filter(Boolean)
      .map(stringifyRefValue);
  }

  return [];
}

function normalizeRefs(value) {
  if (value == null) return [];
  const list = Array.isArray(value) ? value : [value];
  return list
    .map(stringifyRefValue)
    .filter(Boolean);
}

function stringifyRefValue(value) {
  if (value == null) return '';
  if (typeof value === 'string' || typeof value === 'number') return String(value).trim();
  if (typeof value === 'object') {
    return clean(
      value.id ??
        value.memberId ??
        value.officialId ??
        value.canonicalKey ??
        value.name_ja ??
        value.displayName ??
        value.name ??
        ''
    );
  }
  return '';
}

function collectResolutionIssues(result, warnings, conflicts, scope) {
  if (result.missing.length > 0) {
    warnings.push(
      createIssue(
        `${scope}-missing`,
        `${result.missing.length} ${scope} refs could not be resolved.`,
        {
          refs: result.missing.map((item) => item.query),
        }
      )
    );
  }

  if (result.ambiguous.length > 0) {
    conflicts.push(
      createIssue(
        `${scope}-ambiguous`,
        `${result.ambiguous.length} ${scope} refs matched multiple members.`,
        {
          refs: result.ambiguous.map((item) => item.query),
        }
      )
    );
  }

  return result;
}

function collectSingleResolutionIssue(result, warnings, conflicts, scope) {
  if (!result.query) return result;

  if (result.ambiguous) {
    conflicts.push(
      createIssue(
        `${scope}-ambiguous`,
        `${scope} ref "${result.query}" matched multiple members.`,
        {
          ref: result.query,
        }
      )
    );
    return {
      ...result,
      member: null,
    };
  }

  if (!result.ok || !result.member) {
    conflicts.push(
      createIssue(
        `${scope}-missing`,
        `${scope} ref "${result.query}" could not be resolved.`,
        {
          ref: result.query,
        }
      )
    );
  }

  return result;
}

function prioritizeSelectedEntries(selectedEntries, centerEntry, frontEntries, slotCount, overflowEntries, warnings) {
  const priorityEntries = uniqueMembers([
    centerEntry,
    ...frontEntries,
  ].filter(Boolean));

  if (priorityEntries.length === 0) {
    return selectedEntries;
  }

  const selectedKeys = new Set(selectedEntries.map(getMemberKey));
  const promoted = priorityEntries.filter((member) => !selectedKeys.has(getMemberKey(member)));

  if (promoted.length > 0) {
    warnings.push(
      createIssue(
        'priority-promoted',
        `${promoted.length} priority members were promoted into the main lineup.`,
        {
          promotedIds: promoted.map((member) => member.id),
        }
      )
    );
  }

  const combined = uniqueMembers([
    ...priorityEntries,
    ...selectedEntries,
  ]);

  if (combined.length > slotCount) {
    overflowEntries.unshift(...combined.slice(slotCount));
  }

  return combined.slice(0, slotCount);
}

function resolveCenterEntry(selectedEntries, explicitCenterEntry) {
  if (explicitCenterEntry) {
    const found = selectedEntries.find((member) => getMemberKey(member) === getMemberKey(explicitCenterEntry));
    if (found) return found;
  }

  return selectedEntries[0] ?? null;
}

function resolveFrontEntries(selectedEntries, explicitFrontEntries, centerEntry, frontRowSize) {
  const desired = uniqueMembers([
    centerEntry,
    ...explicitFrontEntries,
  ].filter(Boolean)).filter((member) =>
    selectedEntries.some((item) => getMemberKey(item) === getMemberKey(member))
  );

  const fillEntries = selectedEntries.filter((member) =>
    !desired.some((item) => getMemberKey(item) === getMemberKey(member))
  );

  return uniqueMembers([
    ...desired,
    ...fillEntries,
  ]).slice(0, frontRowSize);
}

function buildSlotAssignments(selectedEntries, centerEntry, frontEntries, underEntries, backupEntries) {
  const frontKeys = new Set(frontEntries.map(getMemberKey));
  const centerKey = centerEntry ? getMemberKey(centerEntry) : '';
  const assignments = [];

  selectedEntries.forEach((member, index) => {
    let role = SELECTION_ROLE.lineup;
    if (getMemberKey(member) === centerKey) {
      role = SELECTION_ROLE.center;
    } else if (frontKeys.has(getMemberKey(member))) {
      role = SELECTION_ROLE.front;
    }

    assignments.push({
      role,
      slotIndex: index,
      member,
    });
  });

  underEntries.forEach((member, index) => {
    assignments.push({
      role: SELECTION_ROLE.under,
      slotIndex: index,
      member,
    });
  });

  backupEntries.forEach((member, index) => {
    assignments.push({
      role: SELECTION_ROLE.backup,
      slotIndex: index,
      member,
    });
  });

  return assignments;
}

function resolveSelectionTitle(options = {}) {
  if (clean(options.title)) return clean(options.title);

  switch (normalizeSelectionMode(options.mode)) {
    case SELECTION_MODE.preset:
      return `${normalizeSlotCount(options.slotCount ?? 16)}人編制`;
    case SELECTION_MODE.generation: {
      const generations = normalizeGenerationRefs(
        options.generations ?? options.generation ?? options.generationLabel
      );
      return generations.length === 1
        ? `${generations[0]} 全體名單`
        : 'Generation Selection';
    }
    case SELECTION_MODE.schedule:
      return clean(options.autoTitle || options.scheduleTitle || options.name) || 'Schedule Selection';
    case SELECTION_MODE.manual:
    default:
      return clean(options.titlePlaceholder) || 'Manual Selection';
  }
}

function normalizeScheduleInput(value = {}) {
  return {
    id: clean(value.id || value.scheduleId || ''),
    date: clean(value.date || value.dateKey || ''),
    title: clean(value.title || value.performance || value.name || ''),
    autoTitle:
      clean(value.autoTitle) ||
      [clean(value.date), clean(value.title || value.performance || value.name)].filter(Boolean).join(' '),
    memberRefs: normalizeRefs(value.memberRefs ?? value.memberIds ?? value.members),
    centerRef: clean(value.centerRef || value.centerId || ''),
    frontRefs: normalizeRefs(value.frontRefs ?? value.frontIds),
    underRefs: normalizeRefs(value.underRefs ?? value.underIds),
    backupRefs: normalizeRefs(value.backupRefs ?? value.backupIds),
  };
}

function normalizeGenerationRefs(value) {
  const list = Array.isArray(value) ? value : value ? [value] : [];
  return [...new Set(list.map((item) => clean(item)).filter(Boolean))];
}

function resolveSelectionComparator(sortBy) {
  return clean(sortBy) === 'name'
    ? compareMembersByName
    : compareMembersByGenerationThenName;
}

function normalizeSlotCount(value) {
  const parsed = Math.floor(toFiniteNumber(value, 16));
  return clamp(parsed, 1, 48);
}

function normalizeFrontRowSize(value, slotCount) {
  const parsed = Math.floor(toFiniteNumber(value, inferFrontRowSize(slotCount)));
  return clamp(parsed, 0, normalizeSlotCount(slotCount));
}

function normalizeOptionalLimit(value) {
  if (value == null || value === '') return null;
  const parsed = Math.floor(toFiniteNumber(value, -1));
  return parsed >= 0 ? parsed : null;
}

function normalizeSelectionRole(value) {
  const normalized = clean(value).toLowerCase();
  return SELECTION_ROLE[normalized] || normalized || SELECTION_ROLE.lineup;
}

function detectDuplicateRefs(refs = []) {
  const seen = new Set();
  const duplicates = [];

  refs.forEach((ref) => {
    const key = clean(ref);
    if (!key) return;
    if (seen.has(key)) duplicates.push(key);
    seen.add(key);
  });

  return [...new Set(duplicates)];
}

function projectSelectionMember(member) {
  return {
    id: member.id,
    officialId: member.officialId,
    canonicalKey: member.canonicalKey,
    displayName: member.displayName,
    generation: member.generation,
    generationGroup: member.generationGroup,
    generationSort: member.generationSort,
    role: member.role,
    status: member.status,
    names: {
      ...member.names,
    },
    colorHexes: [...(member.colorHexes ?? [])],
    sourceTags: [...(member.sourceTags ?? [])],
    personality: {
      mbtiType: member.personality?.mbtiType ?? '',
      mbtiLabel: member.personality?.mbtiLabel ?? '',
      title: member.personality?.title ?? '',
    },
  };
}

function createIssue(code, message, meta = {}) {
  return {
    code: clean(code),
    message: clean(message),
    meta: {
      ...(meta ?? {}),
    },
  };
}

function cloneIssue(issue) {
  return {
    code: issue.code,
    message: issue.message,
    meta: {
      ...(issue.meta ?? {}),
    },
  };
}

function uniqueMembers(members = []) {
  const result = [];
  const seen = new Set();

  members.forEach((member) => {
    if (!member) return;
    const key = getMemberKey(member);
    if (!key || seen.has(key)) return;
    seen.add(key);
    result.push(member);
  });

  return result;
}

function getMemberKey(member) {
  return clean(member?.officialId || member?.canonicalKey || member?.id);
}

function isResolver(value) {
  return Boolean(value?.index && Array.isArray(value?.members));
}

function toFiniteNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function clean(value) {
  return value == null ? '' : String(value).trim();
}

export default {
  SELECTION_BUILDER_VERSION,
  SELECTION_MODE,
  SELECTION_ROLE,
  createSelectionBuilder,
  buildSelection,
  buildPresetSelection,
  buildManualSelection,
  buildGenerationSelection,
  buildScheduleSelection,
  suggestSelectionSlotCount,
  inferFrontRowSize,
};
