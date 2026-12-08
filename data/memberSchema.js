import {
  compactNameKey,
  expandKnownNameVariants,
  normalizeMemberName,
  normalizeNameCharacters,
  MEMBER_NAME_ALIAS_TABLE,
  NAME_CHARACTER_VARIANT_MAP,
} from './nameVariants.js';
import { deriveMemberExplicitAttributes } from './memberAttributeModel.js';

export const CANONICAL_MEMBER_SCHEMA_VERSION = '1.0.0';

export const MEMBER_SOURCES = Object.freeze({
  FAN_QUEST: 'fanQuest',
  PENLIGHT: 'penlight',
  TICKET_GENERATOR: 'ticketGenerator',
  MBTI_GEMINI: 'mbtiGemini',
  MBTI_CHATGPT: 'mbtiChatgpt',
});

export const DEFAULT_PERSONALITY_AXES = Object.freeze({ E: null, S: null, T: null, J: null, A: null });

const FIELD_PRIORITY = Object.freeze({ fanQuest: 100, penlight: 95, mbtiChatgpt: 60, mbtiGemini: 55, ticketGenerator: 40 });
const OFFICIAL_ID_PRIORITY = Object.freeze({ fanQuest: 100, penlight: 95, mbtiChatgpt: 0, mbtiGemini: 0, ticketGenerator: 0 });
const COLOR_PRIORITY = Object.freeze({ fanQuest: 100, penlight: 95, ticketGenerator: 80, mbtiGemini: 60, mbtiChatgpt: 0 });
const PERSONALITY_PRIORITY = Object.freeze({ mbtiChatgpt: 100, mbtiGemini: 90, fanQuest: 10, penlight: 10, ticketGenerator: 0 });
const IMAGE_PRIORITY = Object.freeze({ fanQuest: 100, penlight: 95, ticketGenerator: 80, mbtiGemini: 60, mbtiChatgpt: 30 });

function clean(value) { return value == null ? '' : String(value).trim(); }
function clone(value) { if (value == null) return value; if (typeof structuredClone === 'function') return structuredClone(value); return JSON.parse(JSON.stringify(value)); }
function uniq(values = []) { return [...new Set(values.map((value) => clean(value)).filter(Boolean))]; }
function priority(map, key) { return key ? map[key] ?? -1 : -1; }
function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
function getAt(target, path) { return path.split('.').reduce((current, key) => current?.[key], target); }
function setAt(target, path, value) { const parts = path.split('.'); const last = parts.pop(); const box = parts.reduce((current, key) => { if (!current[key] || typeof current[key] !== 'object') current[key] = {}; return current[key]; }, target); box[last] = value; }

export function createEmptySourceIds() {
  return { fanQuest: null, penlight: null, ticketGenerator: null, mbtiGemini: null, mbtiChatgpt: null };
}

export function createEmptyCanonicalMember(seed = {}) {
  const name_ja = normalizeMemberName(seed.name_ja ?? '');
  const key = compactNameKey(name_ja);
  return {
    schemaVersion: CANONICAL_MEMBER_SCHEMA_VERSION,
    canonicalKey: key,
    identity: { officialId: null, nameKey: key, sourceIds: createEmptySourceIds(), aliases: [] },
    profile: {
      id: null, name_ja, name_en: '', name_kana: '', name_ko: '', name_zh_hk: '', name_zh_tw: '', name_zh_cn: '',
      nickname: '', generation: '', generationGroup: '', generationSort: 99, status: 'active', role: '', image: '', colors: [], sourceTags: [],
    },
    penlight: { colors: [], primary: null, secondary: null, displayModeHint: 'block' },
    personality: { mbtiType: '', mbtiSuffix: '', mbtiLabel: '', title: '', axes: { ...DEFAULT_PERSONALITY_AXES }, traits: [], analysis: '' },
    media: { portraitUrl: '', avatarUrl: '', gallery: [] },
    gameplaySeeds: { hiddenTraitSeeds: [], chemistryTags: [], fanAffinityHints: [] },
    meta: { sourceTags: [], fieldSources: {}, notes: [] },
  };
}

export function normalizeNameKey(value) { return compactNameKey(normalizeMemberName(value)); }
export function normalizeTextCommon(value) { return normalizeNameCharacters(value); }

export function normalizeGenerationLabel(value) {
  if (value == null || value === '') return '';
  if (typeof value === 'number' && Number.isFinite(value)) return `${value}期生`;
  const label = clean(value);
  if (!label) return '';
  if (/^(Team\s*8|チーム\s*8|八隊)$/i.test(label)) return '八隊';
  if (/^\d+期生$/.test(label)) return label;
  const generationOnly = label.match(/^(\d+)期$/);
  if (generationOnly) return `${generationOnly[1]}期生`;
  if (label.includes('ドラフト2') || /^D2$/i.test(label)) return 'ドラフト2期生';
  if (label.includes('ドラフト3') || /^D3$/i.test(label)) return 'ドラフト3期生';
  const numeric = label.match(/^(\d+)$/);
  if (numeric) return `${numeric[1]}期生`;
  return label;
}

export function normalizeGenerationGroup(value) {
  const label = normalizeGenerationLabel(value);
  if (!label) return '';
  if (label === '八隊') return '八隊';
  if (label.startsWith('ドラフト')) return 'ドラフト';
  return label;
}

export function normalizeGenerationSort(value) {
  const label = normalizeGenerationLabel(value);
  if (!label) return 99;
  if (label === '八隊') return 15.1;
  if (label === 'ドラフト2期生') return 15.2;
  if (label === 'ドラフト3期生') return 16.1;
  const match = label.match(/(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : 99;
}

export function computeGenerationSort(generation, explicitSort = null, nameJa = '') {
  const label = normalizeGenerationLabel(generation);
  const nameKey = normalizeNameKey(nameJa);
  if (label === '八隊') {
    if (nameKey === normalizeNameKey('坂川 陽香') || nameKey === normalizeNameKey('徳永 羚海')) return 16.5;
    return 15.1;
  }
  if (label === 'ドラフト2期生') return 15.2;
  if (label === 'ドラフト3期生') return 16.1;
  const numeric = Number(explicitSort);
  return Number.isFinite(numeric) ? numeric : normalizeGenerationSort(label);
}

export function normalizeHexColor(value) {
  const raw = clean(value).replace(/^#/, '');
  if (!raw) return '';
  if (/^[0-9a-fA-F]{3}$/.test(raw)) return `#${raw.split('').map((char) => char + char).join('').toUpperCase()}`;
  if (/^[0-9a-fA-F]{6}$/.test(raw)) return `#${raw.toUpperCase()}`;
  return '';
}

export function normalizeColorList(sourceColors = []) {
  if (!Array.isArray(sourceColors)) return [];
  return sourceColors.map((item, index) => {
    if (!item) return null;
    if (typeof item === 'string') {
      const hex = normalizeHexColor(item);
      return hex ? { hex, name_ja: '', name_en: '', order: index } : null;
    }
    const hex = normalizeHexColor(item.hex ?? item.color ?? item.value);
    if (!hex) return null;
    return { hex, name_ja: clean(item.name_ja ?? item.name ?? item.label), name_en: clean(item.name_en), order: Number.isFinite(Number(item.order)) ? Number(item.order) : index };
  }).filter(Boolean);
}

export function normalizeHexArray(values = []) { return normalizeColorList(Array.isArray(values) ? values.map((hex) => ({ hex })) : []); }
export function normalizeAxes(sourceAxes = {}) {
  const axes = { ...DEFAULT_PERSONALITY_AXES };
  if (!sourceAxes || typeof sourceAxes !== 'object') return axes;
  Object.keys(axes).forEach((axis) => {
    const value = sourceAxes[axis];
    axes[axis] = value == null || value === '' ? null : clamp(Number(value), 0, 100);
    if (!Number.isFinite(axes[axis])) axes[axis] = null;
  });
  return axes;
}
export function normalizeTraits(sourceTraits = []) {
  if (!Array.isArray(sourceTraits)) return [];
  return sourceTraits.map((item) => {
    if (!item) return null;
    if (typeof item === 'string') return clean(item) ? { key: '', label: clean(item), text: '' } : null;
    const trait = { key: clean(item.key), label: clean(item.label), text: clean(item.text) };
    return trait.key || trait.label || trait.text ? trait : null;
  }).filter(Boolean);
}
export function finalizeCanonicalMember(record) {
  const member = clone(record ?? createEmptyCanonicalMember());
  member.schemaVersion = CANONICAL_MEMBER_SCHEMA_VERSION;
  member.identity = member.identity ?? {};
  member.identity.sourceIds = { ...createEmptySourceIds(), ...(member.identity.sourceIds ?? {}) };
  member.profile = member.profile ?? {};
  member.profile.name_ja = normalizeMemberName(member.profile.name_ja ?? '');
  member.canonicalKey = normalizeNameKey(member.profile.name_ja);
  member.identity.nameKey = member.canonicalKey;
  member.identity.officialId = clean(member.identity.officialId) || null;
  member.profile.id = member.identity.officialId || `member_${member.canonicalKey}`;
  member.profile.name_en = clean(member.profile.name_en); member.profile.name_kana = clean(member.profile.name_kana); member.profile.name_ko = clean(member.profile.name_ko); member.profile.name_zh_hk = clean(member.profile.name_zh_hk); member.profile.name_zh_tw = clean(member.profile.name_zh_tw); member.profile.name_zh_cn = clean(member.profile.name_zh_cn); member.profile.nickname = clean(member.profile.nickname);
  member.profile.generation = normalizeGenerationLabel(member.profile.generation); member.profile.generationGroup = normalizeGenerationGroup(member.profile.generation); member.profile.generationSort = computeGenerationSort(member.profile.generation, member.profile.generationSort, member.profile.name_ja); member.profile.status = clean(member.profile.status) || 'active'; member.profile.role = clean(member.profile.role); member.profile.image = clean(member.profile.image); member.profile.sourceTags = uniq(member.profile.sourceTags ?? []);
  member.penlight = member.penlight ?? {}; member.penlight.colors = normalizeColorList(member.penlight.colors ?? []); member.penlight.primary = member.penlight.colors[0]?.hex ?? null; member.penlight.secondary = member.penlight.colors[1]?.hex ?? member.penlight.primary; member.penlight.displayModeHint = clean(member.penlight.displayModeHint) || 'block'; member.profile.colors = member.penlight.colors.map((item) => item.hex);
  member.media = member.media ?? {}; member.media.portraitUrl = clean(member.media.portraitUrl) || member.profile.image; member.media.avatarUrl = clean(member.media.avatarUrl) || member.profile.image; member.media.gallery = Array.isArray(member.media.gallery) ? member.media.gallery : [];
  member.personality = member.personality ?? {}; member.personality.mbtiType = clean(member.personality.mbtiType).toUpperCase(); member.personality.mbtiSuffix = clean(member.personality.mbtiSuffix).toUpperCase(); member.personality.mbtiLabel = clean(member.personality.mbtiLabel); member.personality.title = clean(member.personality.title); member.personality.axes = normalizeAxes(member.personality.axes); member.personality.traits = normalizeTraits(member.personality.traits); member.personality.analysis = clean(member.personality.analysis);
  member.meta = member.meta ?? {}; member.meta.sourceTags = uniq(member.meta.sourceTags ?? []); member.meta.fieldSources = member.meta.fieldSources && typeof member.meta.fieldSources === 'object' ? member.meta.fieldSources : {}; member.meta.notes = Array.isArray(member.meta.notes) ? member.meta.notes : [];
  member.identity.aliases = uniq([...(member.identity.aliases ?? []), member.profile.name_ja, member.profile.name_en, member.profile.nickname, ...expandKnownNameVariants(member.profile.name_ja)]);
  member.gameplaySeeds = member.gameplaySeeds ?? {}; member.gameplaySeeds.hiddenTraitSeeds = deriveHiddenTraitSeeds(member); member.gameplaySeeds.chemistryTags = deriveChemistryTags(member); member.gameplaySeeds.fanAffinityHints = deriveFanAffinityHints(member);
  return member;
}

export function validateCanonicalMember(record) { const member = finalizeCanonicalMember(record); const errors = []; if (!member.canonicalKey) errors.push('Missing canonicalKey.'); if (!member.profile?.id) errors.push('Missing profile.id.'); if (!member.profile?.name_ja) errors.push('Missing profile.name_ja.'); if (!member.profile?.generation) errors.push('Missing profile.generation.'); if (!Array.isArray(member.penlight?.colors)) errors.push('penlight.colors must be an array.'); if (!member.identity?.sourceIds) errors.push('Missing identity.sourceIds.'); return { valid: errors.length === 0, errors }; }
export function toGameStateProfile(canonicalMember) { const member = finalizeCanonicalMember(canonicalMember); return { id: member.profile.id, name_ja: member.profile.name_ja, name_en: member.profile.name_en, name_kana: member.profile.name_kana, name_ko: member.profile.name_ko, name_zh_hk: member.profile.name_zh_hk, name_zh_tw: member.profile.name_zh_tw, name_zh_cn: member.profile.name_zh_cn, nickname: member.profile.nickname, generation: member.profile.generation, generationGroup: member.profile.generationGroup, generationSort: member.profile.generationSort, image: member.profile.image, colors: [...member.profile.colors], status: member.profile.status, role: member.profile.role, sourceTags: [...member.profile.sourceTags], officialId: member.identity.officialId, canonicalKey: member.canonicalKey, aliases: [...member.identity.aliases] }; }
export function toGameStateTraits(canonicalMember) { const member = finalizeCanonicalMember(canonicalMember); return uniq([...member.gameplaySeeds.hiddenTraitSeeds, member.personality.mbtiLabel, ...member.personality.traits.flatMap((trait) => [trait.key, trait.label])]); }
export function toGameStateTags(canonicalMember) { const member = finalizeCanonicalMember(canonicalMember); return uniq([...member.gameplaySeeds.chemistryTags, ...member.gameplaySeeds.fanAffinityHints, member.profile.generation ? `generation:${member.profile.generation}` : '', member.profile.generationGroup ? `generationGroup:${member.profile.generationGroup}` : '', member.penlight.primary ? `penlight:${member.penlight.primary}` : '', member.penlight.secondary ? `penlightSecondary:${member.penlight.secondary}` : '', ...member.meta.sourceTags.map((tag) => `source:${tag}`)]); }
function defaultFormatExp() { return { tvVariety: 0, tvTravel: 0, radio: 0, magazine: 0, drama: 0, brand: 0, sports: 0, stream: 0, shortVideo: 0, interview: 0, photo: 0, generic: 0 }; }
function defaultMarket() { return { fame: 0, salesMomentum: 0, merchPower: 0, handshakePower: 0, mediaHeat: 0, formatExp: defaultFormatExp(), segmentAffinity: { veteran: 0, newFans: 0, theater: 0, sns: 0, kamiOshi: 0, dd: 0, overseas: 0, female: 0 } }; }
function defaultSeasonal() { return { recentWorkload: 0, recentAppearances: 0, recentGoodsUsage: 0, recentSingleExposure: 0, recentMediaExposure: 0, consecutiveTrainingWeeks: 0, consecutiveLiveWeeks: 0, lastMajorPushAtTick: null }; }
function defaultQueues() { return { scheduledJobs: [], scheduledTraining: [], pendingEvents: [] }; }
export function toGameStateMemberSeed(canonicalMember, overrides = {}) { const member = finalizeCanonicalMember(canonicalMember); const derivedAttributes = deriveMemberExplicitAttributes(member); return { id: member.profile.id, profile: { ...toGameStateProfile(member), ...(clone(overrides.profile) ?? {}), id: member.profile.id, officialId: member.identity.officialId, canonicalKey: member.canonicalKey, aliases: [...member.identity.aliases] }, attributes: { ...derivedAttributes, ...(clone(overrides.attributes) ?? {}) }, contract: { ...(clone(overrides.contract) ?? {}) }, traits: uniq(overrides.traits ?? toGameStateTraits(member)), tags: uniq(overrides.tags ?? toGameStateTags(member)), identity: { officialId: member.identity.officialId, canonicalKey: member.canonicalKey, nameKey: member.identity.nameKey, sourceIds: clone(member.identity.sourceIds) ?? createEmptySourceIds(), aliases: [...member.identity.aliases] }, penlight: { colors: member.penlight.colors.map((item) => ({ ...item })), primary: member.penlight.primary, secondary: member.penlight.secondary, displayModeHint: member.penlight.displayModeHint }, personality: { mbtiType: member.personality.mbtiType, mbtiSuffix: member.personality.mbtiSuffix, mbtiLabel: member.personality.mbtiLabel, title: member.personality.title, axes: { ...member.personality.axes }, traits: member.personality.traits.map((item) => ({ ...item })), analysis: member.personality.analysis }, media: { portraitUrl: member.media.portraitUrl, avatarUrl: member.media.avatarUrl, gallery: clone(member.media.gallery) ?? [] }, source: { schemaVersion: member.schemaVersion, sourceTags: [...member.meta.sourceTags], fieldSources: clone(member.meta.fieldSources) ?? {}, notes: [...member.meta.notes] }, gameplay: { hiddenTraitSeeds: [...member.gameplaySeeds.hiddenTraitSeeds], chemistryTags: [...member.gameplaySeeds.chemistryTags], fanAffinityHints: [...member.gameplaySeeds.fanAffinityHints] }, market: { ...defaultMarket(), ...(clone(overrides.market) ?? {}), formatExp: { ...defaultFormatExp(), ...defaultMarket().formatExp, ...((clone(overrides.market?.formatExp) ?? {})) }, segmentAffinity: { ...defaultMarket().segmentAffinity, ...((clone(overrides.market?.segmentAffinity) ?? {})) } }, seasonal: { ...defaultSeasonal(), ...(clone(overrides.seasonal) ?? {}) }, queues: { ...defaultQueues(), ...(clone(overrides.queues) ?? {}), scheduledJobs: Array.isArray(overrides.queues?.scheduledJobs) ? clone(overrides.queues.scheduledJobs) : [], scheduledTraining: Array.isArray(overrides.queues?.scheduledTraining) ? clone(overrides.queues.scheduledTraining) : [], pendingEvents: Array.isArray(overrides.queues?.pendingEvents) ? clone(overrides.queues.pendingEvents) : [] } }; }
export function toGameStateMemberSeeds(canonicalMembers = [], overridesByKey = {}) { if (!Array.isArray(canonicalMembers)) return []; return canonicalMembers.map((member) => { const canonical = finalizeCanonicalMember(member); const overrides = overridesByKey?.[canonical.profile.id] ?? overridesByKey?.[canonical.canonicalKey] ?? overridesByKey?.[canonical.profile.name_ja] ?? {}; return toGameStateMemberSeed(canonical, overrides); }); }

export default { CANONICAL_MEMBER_SCHEMA_VERSION, MEMBER_SOURCES, DEFAULT_PERSONALITY_AXES, NAME_CHARACTER_VARIANT_MAP, MEMBER_NAME_ALIAS_TABLE, createEmptyCanonicalMember, createEmptySourceIds, adaptFanQuestMember, adaptPenlightMember, adaptTicketGeneratorMember, adaptMbtiGeminiMember, adaptMbtiChatgptMember, adaptMbtiChatgptPayload, buildCanonicalMemberIndex, mergeCanonicalMembers, finalizeCanonicalMember, validateCanonicalMember, toGameStateProfile, toGameStateTraits, toGameStateTags, toGameStateMemberSeed, toGameStateMemberSeeds, compactNameKey, expandKnownNameVariants, normalizeMemberName, normalizeNameCharacters, normalizeNameKey, normalizeTextCommon, normalizeGenerationLabel, normalizeGenerationGroup, normalizeGenerationSort, computeGenerationSort, normalizeColorList, normalizeHexArray, normalizeHexColor, normalizeAxes, normalizeTraits };
function buildSourceRecord({ source, officialId = null, sourceId = null, name_ja = '', name_en = '', name_kana = '', name_ko = '', name_zh_hk = '', name_zh_tw = '', name_zh_cn = '', nickname = '', generation = '', generationSort = null, image = '', colors = [], mbtiType = '', mbtiSuffix = '', mbtiLabel = '', title = '', axes = {}, traits = [], analysis = '', sourceTags = [] } = {}) {
  const member = createEmptyCanonicalMember({ name_ja });
  member.identity.officialId = clean(officialId) || null;
  member.identity.sourceIds[source] = clean(sourceId) || null;
  member.profile.name_ja = normalizeMemberName(name_ja);
  member.profile.name_en = clean(name_en);
  member.profile.name_kana = clean(name_kana);
  member.profile.name_ko = clean(name_ko);
  member.profile.name_zh_hk = clean(name_zh_hk);
  member.profile.name_zh_tw = clean(name_zh_tw);
  member.profile.name_zh_cn = clean(name_zh_cn);
  member.profile.nickname = clean(nickname);
  member.profile.generation = normalizeGenerationLabel(generation);
  member.profile.generationGroup = normalizeGenerationGroup(member.profile.generation);
  member.profile.generationSort = computeGenerationSort(member.profile.generation, generationSort, member.profile.name_ja);
  member.profile.image = clean(image);
  member.profile.sourceTags = uniq(sourceTags);
  member.penlight.colors = normalizeColorList(colors);
  member.personality.mbtiType = clean(mbtiType).toUpperCase();
  member.personality.mbtiSuffix = clean(mbtiSuffix).toUpperCase();
  member.personality.mbtiLabel = clean(mbtiLabel);
  member.personality.title = clean(title);
  member.personality.axes = normalizeAxes(axes);
  member.personality.traits = normalizeTraits(traits);
  member.personality.analysis = clean(analysis);
  member.media.portraitUrl = member.profile.image;
  member.media.avatarUrl = member.profile.image;
  member.meta.sourceTags = uniq([source, ...sourceTags]);
  return finalizeCanonicalMember(member);
}

export function adaptFanQuestMember(raw = {}) {
  return buildSourceRecord({ source: MEMBER_SOURCES.FAN_QUEST, officialId: raw.id, sourceId: raw.id, name_ja: raw.name_ja ?? raw.name, name_en: raw.name_en, name_kana: raw.name_kana, name_ko: raw.name_ko, name_zh_hk: raw.name_zh_hk, name_zh_tw: raw.name_zh_tw, name_zh_cn: raw.name_zh_cn, nickname: raw.nickname, generation: raw.ki ?? raw.generation, generationSort: raw.genNum, image: raw.image, colors: raw.colorData, sourceTags: ['fanQuest', 'memberDirectory'] });
}
export function adaptPenlightMember(raw = {}) {
  return buildSourceRecord({ source: MEMBER_SOURCES.PENLIGHT, officialId: raw.id, sourceId: raw.id, name_ja: raw.name_ja ?? raw.name, name_en: raw.name_en, name_kana: raw.name_kana, name_ko: raw.name_ko, nickname: raw.nickname, generation: raw.ki ?? raw.generation, generationSort: raw.genNum, image: raw.image, colors: raw.colorData, sourceTags: ['penlight', 'selectionPrototype'] });
}
export function adaptTicketGeneratorMember(raw = {}) {
  return buildSourceRecord({ source: MEMBER_SOURCES.TICKET_GENERATOR, sourceId: raw.name_ja ?? raw.name_en, name_ja: raw.name_ja, name_en: raw.name_en, generation: raw.generation, image: raw.image, colors: [raw.color_a, raw.color_b], sourceTags: ['ticketGenerator', 'artifactTheme'] });
}
export function adaptMbtiGeminiMember(raw = {}) {
  return buildSourceRecord({ source: MEMBER_SOURCES.MBTI_GEMINI, sourceId: raw.id, name_ja: raw.name_ja, name_en: raw.name_en, nickname: raw.nickname, generation: raw.ki, image: raw.image, colors: raw.colors, mbtiType: raw.mbti_type, axes: raw.mbti_scores, sourceTags: ['mbtiGemini', 'mbti', 'personalityFlavor'] });
}
export function adaptMbtiChatgptMember(raw = {}) {
  return buildSourceRecord({ source: MEMBER_SOURCES.MBTI_CHATGPT, sourceId: raw.id, name_ja: raw.name_ja, name_en: raw.name_en, nickname: raw.nickname, generation: raw.generation, image: raw.image, mbtiType: raw.mbti, mbtiSuffix: raw.suffix, mbtiLabel: raw.mbti_label, title: raw.title, axes: raw.coords, traits: raw.traits, analysis: raw.analysis, sourceTags: ['mbtiChatgpt', 'mbti', 'personalityAnalysis'] });
}
export function adaptMbtiChatgptPayload(rawPayload = {}) { if (Array.isArray(rawPayload)) return rawPayload.map(adaptMbtiChatgptMember); if (Array.isArray(rawPayload?.members)) return rawPayload.members.map(adaptMbtiChatgptMember); return []; }

function preferString(target, path, value, sourceKey, map) { const incoming = clean(value); if (!incoming) return; const current = clean(getAt(target, path)); const currentSource = target.meta.fieldSources[path]; if (!current || priority(map, sourceKey) > priority(map, currentSource)) { setAt(target, path, incoming); target.meta.fieldSources[path] = sourceKey; } }
function preferNumber(target, path, value, sourceKey, map) { const incoming = Number(value); if (!Number.isFinite(incoming)) return; const current = Number(getAt(target, path)); const currentSource = target.meta.fieldSources[path]; if (!Number.isFinite(current) || priority(map, sourceKey) > priority(map, currentSource)) { setAt(target, path, incoming); target.meta.fieldSources[path] = sourceKey; } }
function preferNullableNumber(target, path, value, sourceKey, map) { if (value == null || value === '') return; const incoming = Number(value); if (!Number.isFinite(incoming)) return; const current = getAt(target, path); const currentSource = target.meta.fieldSources[path]; if (current == null || priority(map, sourceKey) > priority(map, currentSource)) { setAt(target, path, clamp(incoming, 0, 100)); target.meta.fieldSources[path] = sourceKey; } }
function preferColors(target, colors, sourceKey) { const incoming = normalizeColorList(colors); if (incoming.length === 0) return; const path = 'penlight.colors'; const currentSource = target.meta.fieldSources[path]; const currentColors = Array.isArray(target.penlight.colors) ? target.penlight.colors : []; if (currentColors.length === 0 || priority(COLOR_PRIORITY, sourceKey) > priority(COLOR_PRIORITY, currentSource) || (priority(COLOR_PRIORITY, sourceKey) === priority(COLOR_PRIORITY, currentSource) && incoming.length > currentColors.length)) { target.penlight.colors = incoming.map((item) => ({ ...item })); target.meta.fieldSources[path] = sourceKey; } }
function mergeTraits(baseTraits = [], incomingTraits = []) { const seen = new Set(); return [...baseTraits, ...incomingTraits].map((trait) => ({ key: clean(trait?.key), label: clean(trait?.label), text: clean(trait?.text) })).filter((trait) => trait.key || trait.label || trait.text).filter((trait) => { const fingerprint = `${trait.key}::${trait.label}::${trait.text}`; if (seen.has(fingerprint)) return false; seen.add(fingerprint); return true; }); }

export function mergeCanonicalMembers(baseRecord, incomingRecord) {
  const base = finalizeCanonicalMember(baseRecord); const incoming = finalizeCanonicalMember(incomingRecord); const sourceKey = incoming.meta.sourceTags[0] ?? '';
  base.meta.sourceTags = uniq([...base.meta.sourceTags, ...incoming.meta.sourceTags]);
  base.profile.sourceTags = uniq([...base.profile.sourceTags, ...incoming.profile.sourceTags]);
  Object.entries(incoming.identity.sourceIds ?? {}).forEach(([key, value]) => { if (value) base.identity.sourceIds[key] = value; });
  preferString(base, 'identity.officialId', incoming.identity.officialId, sourceKey, OFFICIAL_ID_PRIORITY);
  ['name_ja','name_en','name_kana','name_ko','name_zh_hk','name_zh_tw','name_zh_cn','nickname','generation','generationGroup'].forEach((field) => preferString(base, `profile.${field}`, incoming.profile[field], sourceKey, FIELD_PRIORITY));
  preferNumber(base, 'profile.generationSort', incoming.profile.generationSort, sourceKey, FIELD_PRIORITY);
  preferString(base, 'profile.image', incoming.profile.image, sourceKey, IMAGE_PRIORITY);
  preferString(base, 'media.portraitUrl', incoming.media.portraitUrl, sourceKey, IMAGE_PRIORITY);
  preferString(base, 'media.avatarUrl', incoming.media.avatarUrl, sourceKey, IMAGE_PRIORITY);
  preferColors(base, incoming.penlight.colors, sourceKey);
  ['mbtiType','mbtiSuffix','mbtiLabel','title','analysis'].forEach((field) => preferString(base, `personality.${field}`, incoming.personality[field], sourceKey, PERSONALITY_PRIORITY));
  Object.keys(DEFAULT_PERSONALITY_AXES).forEach((axis) => preferNullableNumber(base, `personality.axes.${axis}`, incoming.personality.axes[axis], sourceKey, PERSONALITY_PRIORITY));
  base.personality.traits = mergeTraits(base.personality.traits, incoming.personality.traits);
  base.identity.aliases = uniq([...base.identity.aliases, ...incoming.identity.aliases, incoming.profile.name_ja, incoming.profile.name_en, incoming.profile.nickname]);
  return finalizeCanonicalMember(base);
}

export function buildCanonicalMemberIndex({ fanQuestMembers = [], penlightMembers = [], ticketGeneratorMembers = [], mbtiGeminiMembers = [], mbtiChatgptMembers = [] } = {}) {
  const index = new Map();
  const buckets = [fanQuestMembers.map(adaptFanQuestMember), penlightMembers.map(adaptPenlightMember), ticketGeneratorMembers.map(adaptTicketGeneratorMember), mbtiGeminiMembers.map(adaptMbtiGeminiMember), Array.isArray(mbtiChatgptMembers) && mbtiChatgptMembers.length > 0 && !mbtiChatgptMembers[0]?.schemaVersion ? mbtiChatgptMembers.map(adaptMbtiChatgptMember) : mbtiChatgptMembers];
  buckets.flat().forEach((record) => { const key = record?.canonicalKey ?? record?.identity?.nameKey; if (!key) return; const current = index.get(key) ?? createEmptyCanonicalMember({ name_ja: record.profile.name_ja }); index.set(key, mergeCanonicalMembers(current, record)); });
  return index;
}

function deriveHiddenTraitSeeds(member) { return uniq([member.personality.mbtiType, member.personality.mbtiSuffix, ...member.personality.traits.flatMap((trait) => [trait.key, trait.label])]); }
function deriveChemistryTags(member) { return uniq([member.personality.mbtiType ? `mbti:${member.personality.mbtiType}` : '', member.personality.axes.E != null ? (member.personality.axes.E >= 50 ? 'energy:extrovert' : 'energy:introvert') : '', member.personality.axes.T != null ? (member.personality.axes.T >= 50 ? 'decision:thinking' : 'decision:feeling') : '', member.personality.axes.J != null ? (member.personality.axes.J >= 50 ? 'style:judging' : 'style:perceiving') : '']); }
function deriveFanAffinityHints(member) { return uniq([member.penlight.colors.map((item) => item.name_ja).filter(Boolean).length > 0 ? `color:${member.penlight.colors.map((item) => item.name_ja).filter(Boolean).join('/')}` : '', member.profile.generationGroup ? `generation:${member.profile.generationGroup}` : '', member.personality.mbtiLabel ? `archetype:${member.personality.mbtiLabel}` : '']); }


