/**
 * AKB48 Manager / AKB Producer
 * resolver/memberResolver.js
 *
 * 檔案責任：
 * - 提供 canonical member / runtime member 的統一查詢入口
 * - 給 selection / schedule / single 等系統共用
 *
 * 設計原則：
 * - 純資料層工具，不碰 DOM
 * - 不修改 GameState
 * - 以 canonical name normalization 為唯一名字匹配基礎
 */

import {
  finalizeCanonicalMember,
  normalizeGenerationGroup,
  normalizeGenerationLabel,
  normalizeGenerationSort,
  normalizeHexColor,
  normalizeNameKey,
  normalizeTextCommon,
} from '../data/memberSchema.js';
import {
  expandKnownNameVariants,
  normalizeMemberName,
} from '../data/nameVariants.js';

export const MEMBER_RESOLVER_VERSION = '0.2.0';

export function createMemberResolver(source = [], options = {}) {
  const sourceMembers = extractSourceMembers(source);
  const entries = [];
  const dedupe = new Set();

  sourceMembers.forEach((item) => {
    const entry = toResolverEntry(item, options);
    if (!entry) return;

    const dedupeKey = entry.officialId || entry.canonicalKey || entry.nameKey || entry.id;
    if (!dedupeKey || dedupe.has(dedupeKey)) return;

    dedupe.add(dedupeKey);
    entries.push(entry);
  });

  const members = entries.sort(compareMembersByGenerationThenName);
  const index = buildResolverIndex(members);

  return {
    version: MEMBER_RESOLVER_VERSION,
    sourceType: detectSourceType(source),
    members,
    index,
    stats: {
      total: members.length,
      selectable: members.filter((member) => isMemberSelectable(member)).length,
      graduated: members.filter((member) => isGraduatedStatus(member.status)).length,
    },
  };
}

export function extractSourceMembers(source = []) {
  if (Array.isArray(source)) return source;

  if (source instanceof Map) {
    return [...source.values()];
  }

  if (source?.members?.byId && Array.isArray(source?.members?.allIds)) {
    return source.members.allIds
      .map((id) => source.members.byId[id])
      .filter(Boolean);
  }

  if (source?.byId && Array.isArray(source?.allIds)) {
    return source.allIds
      .map((id) => source.byId[id])
      .filter(Boolean);
  }

  return [];
}

export function toResolverEntry(member, options = {}) {
  if (!member || typeof member !== 'object') return null;
  return isCanonicalMember(member)
    ? adaptCanonicalMemberToResolverEntry(member, options)
    : adaptRuntimeMemberToResolverEntry(member, options);
}

export function getMemberById(resolver, id) {
  return getSingleIndexedMember(resolver?.index?.byId, normalizeIdentityKey(id));
}

export function getMemberByOfficialId(resolver, officialId) {
  return getSingleIndexedMember(resolver?.index?.byOfficialId, normalizeIdentityKey(officialId));
}

export function getMemberByCanonicalKey(resolver, canonicalKey) {
  return getSingleIndexedMember(resolver?.index?.byCanonicalKey, normalizeIdentityKey(canonicalKey));
}

export function getMembersByName(resolver, name) {
  const keys = buildLookupNameKeys(name);
  return mergeUniqueMembers(
    keys.flatMap((key) => getIndexedMembers(resolver?.index?.byNameKey, key))
  );
}

export function getMembersByGeneration(resolver, generation) {
  const key = normalizeGenerationLabel(generation);
  return getIndexedMembers(resolver?.index?.byGeneration, key).sort(compareMembersByGenerationThenName);
}

export function getMembersByGenerationGroup(resolver, generationGroup) {
  const key = normalizeGenerationGroup(generationGroup);
  return getIndexedMembers(resolver?.index?.byGenerationGroup, key).sort(compareMembersByGenerationThenName);
}

export function getMembersByColor(resolver, color) {
  const key = normalizeHexColor(color);
  return getIndexedMembers(resolver?.index?.byColorHex, key).sort(compareMembersByGenerationThenName);
}

export function resolveMemberRef(resolver, ref, options = {}) {
  if (ref?.__resolverEntry) {
    return {
      ok: true,
      ambiguous: false,
      query: ref.id || ref.displayName,
      member: ref,
      candidates: [ref],
      matchType: 'resolverEntry',
    };
  }

  const matches = findMemberMatches(resolver, ref, options);
  if (matches.length === 0) {
    return createEmptyResolution(ref);
  }

  const topScore = matches[0].score;
  const topMatches = matches.filter((item) => item.score === topScore);

  if (topMatches.length !== 1) {
    return {
      ok: false,
      ambiguous: true,
      query: stringifyMemberRef(ref),
      member: null,
      candidates: topMatches.map((item) => item.member),
      matchType: null,
    };
  }

  return {
    ok: true,
    ambiguous: false,
    query: stringifyMemberRef(ref),
    member: topMatches[0].member,
    candidates: [topMatches[0].member],
    matchType: topMatches[0].matchType,
  };
}

export function resolveMemberRefs(resolver, refs = [], options = {}) {
  const matched = [];
  const missing = [];
  const ambiguous = [];
  const seen = new Set();

  (Array.isArray(refs) ? refs : []).forEach((ref) => {
    const result = resolveMemberRef(resolver, ref, options);

    if (result.ambiguous) {
      ambiguous.push(result);
      return;
    }

    if (!result.ok || !result.member) {
      missing.push(result);
      return;
    }

    const dedupeKey = result.member.officialId || result.member.canonicalKey || result.member.id;
    if (!dedupeKey || seen.has(dedupeKey)) return;

    seen.add(dedupeKey);
    matched.push(result.member);
  });

  return { matched, missing, ambiguous };
}

export function findMemberMatches(resolver, ref, options = {}) {
  if (!resolver?.index) return [];

  const rawRef = stringifyMemberRef(ref);
  if (!rawRef) return [];

  const exact = new Map();
  const nameKeys = buildLookupNameKeys(rawRef);
  const identityKey = normalizeIdentityKey(rawRef);

  addScoredMembers(exact, getSingleAsList(getMemberById(resolver, identityKey)), 120, 'id');
  addScoredMembers(exact, getSingleAsList(getMemberByOfficialId(resolver, identityKey)), 115, 'officialId');
  addScoredMembers(exact, getSingleAsList(getMemberByCanonicalKey(resolver, identityKey)), 110, 'canonicalKey');
  addScoredMembers(exact, mergeUniqueMembers(nameKeys.flatMap((key) => getIndexedMembers(resolver.index.byNameKey, key))), 105, 'name');

  if (exact.size > 0) {
    return sortMatchResults([...exact.values()]);
  }

  if (options.allowPartial === false) {
    return [];
  }

  const partialQuery = normalizeNameKey(normalizeMemberName(rawRef)) || identityKey;
  if (!partialQuery) return [];

  const partialMatches = resolver.members
    .map((member) => scorePartialMatch(member, partialQuery))
    .filter(Boolean);

  return sortMatchResults(partialMatches).slice(0, normalizeLimit(options.limit, 10));
}

export function filterMembers(resolver, filters = {}) {
  const members = Array.isArray(resolver?.members) ? resolver.members : [];
  const idSet = normalizeIdentitySet(filters.ids);
  const officialIdSet = normalizeIdentitySet(filters.officialIds);
  const canonicalKeySet = normalizeIdentitySet(filters.canonicalKeys);
  const excludeIdSet = normalizeIdentitySet(filters.excludeIds);
  const excludeCanonicalKeySet = normalizeIdentitySet(filters.excludeCanonicalKeys);
  const generationSet = normalizeGenerationSet(filters.generations ?? filters.generation);
  const generationGroupSet = normalizeGenerationGroupSet(filters.generationGroups ?? filters.generationGroup);
  const statusSet = normalizeStatusSet(filters.statuses ?? filters.status);
  const sourceTagSet = normalizeStringSet(filters.sourceTags);
  const colorSet = normalizeColorSet(filters.colors);
  const searchKeys = buildLookupNameKeys(filters.search);
  const searchIdentityKey = normalizeIdentityKey(filters.search);

  return members
    .filter((member) => {
      if (idSet.size > 0 && !idSet.has(normalizeIdentityKey(member.id))) return false;
      if (officialIdSet.size > 0 && !officialIdSet.has(normalizeIdentityKey(member.officialId))) return false;
      if (canonicalKeySet.size > 0 && !canonicalKeySet.has(normalizeIdentityKey(member.canonicalKey))) return false;
      if (excludeIdSet.has(normalizeIdentityKey(member.id))) return false;
      if (excludeCanonicalKeySet.has(normalizeIdentityKey(member.canonicalKey))) return false;

      if (generationSet.size > 0 && !generationSet.has(member.generation)) return false;
      if (generationGroupSet.size > 0 && !generationGroupSet.has(member.generationGroup)) return false;

      if (Number.isFinite(Number(filters.minGenerationSort)) && member.generationSort < Number(filters.minGenerationSort)) {
        return false;
      }

      if (Number.isFinite(Number(filters.maxGenerationSort)) && member.generationSort > Number(filters.maxGenerationSort)) {
        return false;
      }

      if (statusSet.size > 0 && !statusSet.has(normalizeStatus(member.status))) return false;

      if (sourceTagSet.size > 0 && !member.sourceTags.some((tag) => sourceTagSet.has(tag))) return false;

      if (colorSet.size > 0 && !member.colorHexes.some((hex) => colorSet.has(hex))) return false;

      if (filters.selectableOnly && !isMemberSelectable(member, filters)) return false;

      if (searchKeys.length > 0) {
        const hit = searchKeys.some((key) => member.searchKeys.includes(key));
        if (!hit) return false;
      }

      if (searchKeys.length === 0 && searchIdentityKey) {
        const identityHit = member.identityKeys.includes(searchIdentityKey);
        if (!identityHit) return false;
      }

      return true;
    })
    .sort(resolveComparator(filters.sortBy));
}

export function listSelectableMembers(resolver, options = {}) {
  return filterMembers(resolver, {
    ...options,
    selectableOnly: true,
  });
}

export function groupMembersByGeneration(resolver, options = {}) {
  const members = filterMembers(resolver, options);
  const groups = new Map();

  members.forEach((member) => {
    if (!groups.has(member.generation)) {
      groups.set(member.generation, {
        generation: member.generation,
        generationGroup: member.generationGroup,
        generationSort: member.generationSort,
        members: [],
      });
    }

    groups.get(member.generation).members.push(member);
  });

  return [...groups.values()]
    .map((group) => ({
      ...group,
      members: group.members.sort(compareMembersByGenerationThenName),
    }))
    .sort((a, b) => {
      if (a.generationSort !== b.generationSort) return a.generationSort - b.generationSort;
      return compareText(a.generation, b.generation);
    });
}

export function isMemberSelectable(member, options = {}) {
  if (!member) return false;
  if (!options.includeGraduated && isGraduatedStatus(member.status)) return false;
  if (!options.includeInactive && isInactiveStatus(member.status)) return false;
  if (!options.includeLocked && member.runtime.availabilityLock) return false;
  if (!options.includeInjured && member.runtime.injuryDays > 0) return false;
  return true;
}

export function compareMembersByGenerationThenName(a, b) {
  if (a.generationSort !== b.generationSort) return a.generationSort - b.generationSort;
  const generationDiff = compareText(a.generation, b.generation);
  if (generationDiff !== 0) return generationDiff;
  const nameDiff = compareText(a.displayName, b.displayName);
  if (nameDiff !== 0) return nameDiff;
  return compareText(a.id, b.id);
}

export function compareMembersByName(a, b) {
  return compareText(a.displayName, b.displayName);
}

function buildResolverIndex(members) {
  const byId = new Map();
  const byOfficialId = new Map();
  const byCanonicalKey = new Map();
  const byNameKey = new Map();
  const byGeneration = new Map();
  const byGenerationGroup = new Map();
  const byColorHex = new Map();

  members.forEach((member) => {
    setMapValue(byId, normalizeIdentityKey(member.id), member);
    setMapValue(byOfficialId, normalizeIdentityKey(member.officialId), member);
    setMapValue(byCanonicalKey, normalizeIdentityKey(member.canonicalKey), member);

    member.searchKeys.forEach((key) => pushMapValue(byNameKey, key, member));
    pushMapValue(byGeneration, member.generation, member);
    pushMapValue(byGenerationGroup, member.generationGroup, member);
    member.colorHexes.forEach((hex) => pushMapValue(byColorHex, hex, member));
  });

  return {
    byId,
    byOfficialId,
    byCanonicalKey,
    byNameKey,
    byGeneration,
    byGenerationGroup,
    byColorHex,
  };
}

function adaptCanonicalMemberToResolverEntry(member, options = {}) {
  const canonical = finalizeCanonicalMember(member);
  const profile = canonical.profile;
  const identity = canonical.identity;
  const personality = canonical.personality;

  return finalizeResolverEntry({
    id: profile.id,
    officialId: identity.officialId,
    canonicalKey: canonical.canonicalKey,
    names: {
      ja: profile.name_ja,
      en: profile.name_en,
      kana: profile.name_kana,
      ko: profile.name_ko,
      zh_hk: profile.name_zh_hk,
      zh_tw: profile.name_zh_tw,
      zh_cn: profile.name_zh_cn,
      nickname: profile.nickname,
    },
    aliases: [
      ...(identity.aliases ?? []),
      ...expandKnownNameVariants(profile.name_ja),
    ],
    generation: profile.generation,
    generationGroup: profile.generationGroup,
    generationSort: profile.generationSort,
    status: profile.status,
    role: profile.role,
    penlightColors: canonical.penlight.colors,
    sourceTags: [...(canonical.meta?.sourceTags ?? []), ...(profile.sourceTags ?? [])],
    traits: personality.traits,
    tags: canonical.gameplaySeeds?.chemistryTags ?? [],
    personality: {
      mbtiType: personality.mbtiType,
      mbtiSuffix: personality.mbtiSuffix,
      mbtiLabel: personality.mbtiLabel,
      title: personality.title,
      axes: personality.axes,
    },
    runtime: {},
    raw: member,
    rawType: 'canonical',
    localeBias: options.localeBias,
  });
}

function adaptRuntimeMemberToResolverEntry(member, options = {}) {
  const profile = member.profile ?? member;
  const identity = member.identity ?? {};
  const source = member.source ?? {};
  const personality = member.personality ?? {};
  const runtimeStatus = member.status ?? {};
  const aliases = [
    ...(identity.aliases ?? []),
    ...(profile.aliases ?? []),
    ...expandKnownNameVariants(profile.name_ja),
  ];

  return finalizeResolverEntry({
    id: member.id ?? profile.id,
    officialId: identity.officialId ?? profile.officialId,
    canonicalKey: member.canonicalKey ?? identity.canonicalKey ?? profile.canonicalKey,
    names: {
      ja: profile.name_ja,
      en: profile.name_en,
      kana: profile.name_kana,
      ko: profile.name_ko,
      zh_hk: profile.name_zh_hk,
      zh_tw: profile.name_zh_tw,
      zh_cn: profile.name_zh_cn,
      nickname: profile.nickname,
    },
    aliases,
    generation: profile.generation ?? profile.ki,
    generationGroup: profile.generationGroup,
    generationSort: profile.generationSort ?? profile.genNum,
    status: profile.status,
    role: profile.role,
    penlightColors: normalizePenlightColors(member.penlight?.colors ?? profile.colors),
    sourceTags: [...(profile.sourceTags ?? []), ...(source.sourceTags ?? [])],
    traits: member.traits ?? personality.traits ?? [],
    tags: member.tags ?? member.gameplay?.chemistryTags ?? [],
    personality: {
      mbtiType: personality.mbtiType,
      mbtiSuffix: personality.mbtiSuffix,
      mbtiLabel: personality.mbtiLabel,
      title: personality.title,
      axes: personality.axes,
    },
    runtime: {
      availabilityLock: runtimeStatus.availabilityLock,
      injuryDays: runtimeStatus.injuryDays,
      currentCondition: runtimeStatus.currentCondition,
    },
    raw: member,
    rawType: member.profile ? 'runtime' : 'profile',
    localeBias: options.localeBias,
  });
}

function finalizeResolverEntry({
  id = '',
  officialId = '',
  canonicalKey = '',
  names = {},
  aliases = [],
  generation = '',
  generationGroup = '',
  generationSort = null,
  status = 'active',
  role = '',
  penlightColors = [],
  sourceTags = [],
  traits = [],
  tags = [],
  personality = {},
  runtime = {},
  raw = null,
  rawType = 'profile',
  localeBias = 'ja',
} = {}) {
  const normalizedNames = {
    ja: normalizeMemberName(names.ja),
    en: clean(names.en),
    kana: clean(names.kana),
    ko: clean(names.ko),
    zh_hk: clean(names.zh_hk),
    zh_tw: clean(names.zh_tw),
    zh_cn: clean(names.zh_cn),
    nickname: clean(names.nickname),
  };

  const resolvedCanonicalKey = clean(canonicalKey) || normalizeNameKey(normalizedNames.ja);
  const resolvedGeneration = normalizeGenerationLabel(generation);
  const resolvedGenerationGroup = normalizeGenerationGroup(generationGroup || resolvedGeneration);
  const resolvedGenerationSort = Number.isFinite(Number(generationSort))
    ? Number(generationSort)
    : normalizeGenerationSort(resolvedGeneration);
  const resolvedColors = normalizePenlightColors(penlightColors);
  const resolvedAliases = uniqueStrings([
    ...aliases,
    ...Object.values(normalizedNames),
  ]);
  const resolvedSearchKeys = uniqueStrings(
    resolvedAliases
      .flatMap((value) => buildLookupNameKeys(value))
  );
  const resolvedIdentityKeys = uniqueStrings([
    normalizeIdentityKey(id),
    normalizeIdentityKey(officialId),
    normalizeIdentityKey(resolvedCanonicalKey),
  ]);

  return {
    __resolverEntry: true,
    id: clean(id) || clean(officialId) || resolvedCanonicalKey,
    officialId: clean(officialId),
    canonicalKey: resolvedCanonicalKey,
    nameKey: normalizeNameKey(normalizedNames.ja),
    identityKeys: resolvedIdentityKeys,
    displayName: pickDisplayName(normalizedNames, localeBias) || resolvedCanonicalKey,
    names: normalizedNames,
    aliases: resolvedAliases,
    searchKeys: resolvedSearchKeys,
    generation: resolvedGeneration,
    generationGroup: resolvedGenerationGroup,
    generationSort: resolvedGenerationSort,
    status: normalizeStatus(status),
    role: clean(role),
    penlightColors: resolvedColors,
    colorHexes: resolvedColors.map((item) => item.hex),
    sourceTags: uniqueStrings(sourceTags),
    traits: cloneValue(traits) ?? [],
    tags: uniqueStrings(tags),
    personality: {
      mbtiType: clean(personality.mbtiType).toUpperCase(),
      mbtiSuffix: clean(personality.mbtiSuffix).toUpperCase(),
      mbtiLabel: clean(personality.mbtiLabel),
      title: clean(personality.title),
      axes: cloneValue(personality.axes) ?? {},
    },
    runtime: {
      availabilityLock: Boolean(runtime.availabilityLock),
      injuryDays: toFiniteNumber(runtime.injuryDays, 0),
      currentCondition: clean(runtime.currentCondition) || 'fit',
    },
    raw,
    rawType,
  };
}

function normalizePenlightColors(source = []) {
  if (!Array.isArray(source)) return [];

  return source
    .map((item, index) => {
      if (typeof item === 'string') {
        const hex = normalizeHexColor(item);
        return hex ? { hex, name_ja: '', name_en: '', order: index } : null;
      }

      const hex = normalizeHexColor(item?.hex ?? item?.color ?? '');
      if (!hex) return null;

      return {
        hex,
        name_ja: clean(item?.name_ja),
        name_en: clean(item?.name_en),
        order: Number.isFinite(Number(item?.order)) ? Number(item.order) : index,
      };
    })
    .filter(Boolean);
}

function detectSourceType(source) {
  if (Array.isArray(source)) return 'array';
  if (source instanceof Map) return 'map';
  if (source?.members?.byId && Array.isArray(source?.members?.allIds)) return 'gameState';
  if (source?.byId && Array.isArray(source?.allIds)) return 'entityBucket';
  return 'unknown';
}

function isCanonicalMember(value) {
  return Boolean(value?.identity && value?.profile && value?.penlight);
}

function buildLookupNameKeys(value) {
  const normalized = normalizeMemberName(value);
  if (!normalized) return [];

  return uniqueStrings(
    expandKnownNameVariants(normalized)
      .map((item) => normalizeNameKey(item))
      .filter(Boolean)
  );
}

function scorePartialMatch(member, query) {
  if (!query) return null;

  const exactName = member.searchKeys.includes(query);
  if (exactName) {
    return { member, score: 96, matchType: 'exactName' };
  }

  const startsWith = member.searchKeys.some((key) => key.startsWith(query));
  if (startsWith) {
    return { member, score: 72, matchType: 'startsWith' };
  }

  const contains = member.searchKeys.some((key) => key.includes(query));
  if (contains) {
    return { member, score: 60, matchType: 'contains' };
  }

  const identityContains = member.identityKeys.some((key) => key.includes(query));
  if (identityContains) {
    return { member, score: 54, matchType: 'identityContains' };
  }

  return null;
}

function sortMatchResults(matches = []) {
  return [...matches].sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    return compareMembersByGenerationThenName(a.member, b.member);
  });
}

function resolveComparator(sortBy) {
  switch (clean(sortBy)) {
    case 'name':
      return compareMembersByName;
    case 'id':
      return (a, b) => compareText(a.id, b.id);
    case 'generation':
    default:
      return compareMembersByGenerationThenName;
  }
}

function addScoredMembers(bucket, members, score, matchType) {
  members.forEach((member) => {
    const key = member.officialId || member.canonicalKey || member.id;
    if (!key) return;

    const current = bucket.get(key);
    if (!current || score > current.score) {
      bucket.set(key, { member, score, matchType });
    }
  });
}

function setMapValue(map, key, value) {
  if (!key) return;
  map.set(key, value);
}

function pushMapValue(map, key, value) {
  if (!key) return;
  if (!map.has(key)) map.set(key, []);

  const bucket = map.get(key);
  if (!bucket.some((item) => sameResolverMember(item, value))) {
    bucket.push(value);
  }
}

function getSingleIndexedMember(map, key) {
  if (!map || !key) return null;
  return map.get(key) ?? null;
}

function getIndexedMembers(map, key) {
  if (!map || !key) return [];
  return map.get(key) ?? [];
}

function mergeUniqueMembers(members = []) {
  const result = [];
  const seen = new Set();

  members.forEach((member) => {
    const key = member?.officialId || member?.canonicalKey || member?.id;
    if (!key || seen.has(key)) return;

    seen.add(key);
    result.push(member);
  });

  return result;
}

function getSingleAsList(member) {
  return member ? [member] : [];
}

function createEmptyResolution(ref) {
  return {
    ok: false,
    ambiguous: false,
    query: stringifyMemberRef(ref),
    member: null,
    candidates: [],
    matchType: null,
  };
}

function stringifyMemberRef(ref) {
  if (ref == null) return '';
  if (typeof ref === 'string' || typeof ref === 'number') return String(ref).trim();

  if (typeof ref === 'object') {
    return clean(
      ref.id ??
      ref.officialId ??
      ref.canonicalKey ??
      ref.name_ja ??
      ref.name ??
      ''
    );
  }

  return '';
}

function pickDisplayName(names, localeBias) {
  const mode = clean(localeBias).toLowerCase();

  if (mode === 'en') return names.en || names.ja || names.nickname;
  if (mode === 'zh') return names.zh_hk || names.zh_tw || names.zh_cn || names.ja || names.nickname;
  if (mode === 'ko') return names.ko || names.ja || names.nickname;

  return names.ja || names.nickname || names.en || names.kana;
}

function normalizeIdentityKey(value) {
  return clean(value).toLowerCase();
}

function normalizeIdentitySet(value) {
  const list = Array.isArray(value) ? value : value ? [value] : [];
  return new Set(list.map((item) => normalizeIdentityKey(item)).filter(Boolean));
}

function normalizeGenerationSet(value) {
  const list = Array.isArray(value) ? value : value ? [value] : [];
  return new Set(list.map((item) => normalizeGenerationLabel(item)).filter(Boolean));
}

function normalizeGenerationGroupSet(value) {
  const list = Array.isArray(value) ? value : value ? [value] : [];
  return new Set(list.map((item) => normalizeGenerationGroup(item)).filter(Boolean));
}

function normalizeColorSet(value) {
  const list = Array.isArray(value) ? value : value ? [value] : [];
  return new Set(list.map((item) => normalizeHexColor(item)).filter(Boolean));
}

function normalizeStatusSet(value) {
  const list = Array.isArray(value) ? value : value ? [value] : [];
  return new Set(list.map((item) => normalizeStatus(item)).filter(Boolean));
}

function normalizeStringSet(value) {
  const list = Array.isArray(value) ? value : value ? [value] : [];
  return new Set(list.map((item) => clean(item)).filter(Boolean));
}

function normalizeStatus(value) {
  return clean(value || 'active').toLowerCase();
}

function isGraduatedStatus(status) {
  return normalizeStatus(status) === 'graduated';
}

function isInactiveStatus(status) {
  const normalized = normalizeStatus(status);
  return normalized === 'inactive' || normalized === 'hiatus';
}

function sameResolverMember(a, b) {
  return (a?.officialId || a?.canonicalKey || a?.id) === (b?.officialId || b?.canonicalKey || b?.id);
}

function compareText(a, b) {
  return normalizeTextCommon(a).localeCompare(normalizeTextCommon(b), 'ja');
}

function normalizeLimit(value, fallback) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.floor(parsed);
}

function toFiniteNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clean(value) {
  return value == null ? '' : String(value).trim();
}

function uniqueStrings(values = []) {
  return [...new Set((Array.isArray(values) ? values : []).map((value) => clean(value)).filter(Boolean))];
}

function cloneValue(value) {
  if (value == null) return value;
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

export default {
  MEMBER_RESOLVER_VERSION,
  createMemberResolver,
  extractSourceMembers,
  toResolverEntry,
  getMemberById,
  getMemberByOfficialId,
  getMemberByCanonicalKey,
  getMembersByName,
  getMembersByGeneration,
  getMembersByGenerationGroup,
  getMembersByColor,
  resolveMemberRef,
  resolveMemberRefs,
  findMemberMatches,
  filterMembers,
  listSelectableMembers,
  groupMembersByGeneration,
  isMemberSelectable,
  compareMembersByGenerationThenName,
  compareMembersByName,
};
