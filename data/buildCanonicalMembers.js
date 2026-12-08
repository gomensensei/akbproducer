import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CANONICAL_MEMBER_SCHEMA_VERSION,
  buildCanonicalMemberIndex,
  finalizeCanonicalMember,
  normalizeNameKey,
} from './memberSchema.js';
import { buildCanonicalValidationReport } from './schemaValidation.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const DESKTOP_ROOT = path.resolve(PROJECT_ROOT, '..', '..');

export const DEFAULT_SOURCE_PATHS = Object.freeze({
  fanQuest: path.join(DESKTOP_ROOT, 'AKB_mini_games_2026', 'members.json'),
  mbtiGemini: path.join(DESKTOP_ROOT, 'AKB MBTI', 'Gemini', 'members.json'),
  mbtiChatgpt: path.join(DESKTOP_ROOT, 'AKB MBTI', 'CHATGPT', 'members.json'),
  ticketGenerator: path.join(DESKTOP_ROOT, '48-ticket-generator', 'members.json'),
  penlight: path.join(DESKTOP_ROOT, 'AKB48 ペンライトカラー表', 'members.json'),
});

export const DEFAULT_OUTPUT_PATHS = Object.freeze({
  canonicalMembers: path.join(__dirname, 'canonicalMembers.json'),
  validationReport: path.join(__dirname, 'canonicalMembers.validation.json'),
  sourceManifest: path.join(__dirname, 'sourceManifest.json'),
});

export const EXCLUDED_CANONICAL_MEMBER_KEYS = Object.freeze([
  normalizeNameKey('村山 彩希'),
]);

export async function readJsonFile(filePath) {
  const raw = await readFile(filePath, 'utf8');
  return JSON.parse(raw.replace(/^\uFEFF/, ''));
}

export function sortCanonicalMembers(left, right) {
  const generationDelta = Number(left?.profile?.generationSort ?? 999) - Number(right?.profile?.generationSort ?? 999);
  if (generationDelta !== 0) return generationDelta;

  const officialDelta = Number(left?.identity?.officialId ?? Number.MAX_SAFE_INTEGER) - Number(right?.identity?.officialId ?? Number.MAX_SAFE_INTEGER);
  if (officialDelta !== 0) return officialDelta;

  return String(left?.profile?.name_ja ?? '').localeCompare(String(right?.profile?.name_ja ?? ''), 'ja');
}

export function shouldExcludeCanonicalMember(member) {
  return EXCLUDED_CANONICAL_MEMBER_KEYS.includes(
    normalizeNameKey(member?.canonicalKey ?? member?.identity?.nameKey ?? member?.profile?.name_ja ?? '')
  );
}

export function buildValidationReport(canonicalMembers, sourcePayloads, sourcePaths = DEFAULT_SOURCE_PATHS) {
  return buildCanonicalValidationReport(canonicalMembers, sourcePayloads, sourcePaths);
}

export function buildSourceManifest(canonicalMembers, validationReport, sourcePayloads, sourcePaths = DEFAULT_SOURCE_PATHS, outputPaths = DEFAULT_OUTPUT_PATHS) {
  const canonicalCount = canonicalMembers.length;
  const coverageMatrix = Array.isArray(validationReport.coverageMatrix) ? validationReport.coverageMatrix : [];
  const sourceCountDistribution = coverageMatrix.reduce((result, entry) => {
    const key = String(entry.sourceCount ?? 0);
    result[key] = (result[key] ?? 0) + 1;
    return result;
  }, {});

  return {
    manifestVersion: '1.2.0',
    generatedAt: new Date().toISOString(),
    canonicalReference: {
      schemaVersion: CANONICAL_MEMBER_SCHEMA_VERSION,
      schemaFile: path.join(__dirname, 'memberSchema.js'),
      canonicalDatasetFile: outputPaths.canonicalMembers,
      validationReportFile: outputPaths.validationReport,
      sourceManifestFile: outputPaths.sourceManifest,
      canonicalCount,
      sourceCountDistribution,
      generationBreakdown: validationReport.generationBreakdown ?? {},
    },
    siteRoleSummary: {
      AKB_mini_games_2026: {
        role: 'official identity authority',
        authorityLevel: 'authority',
        notes: ['Primary identity source together with penlight.', 'Best source for multilingual directory fields and canonical ids.'],
      },
      'AKB48 ペンライトカラー表': {
        role: 'selection prototype plus official identity authority',
        authorityLevel: 'authority',
        notes: ['Primary identity source together with fanQuest.', 'Carries selection-facing semantics and color authority.'],
      },
      'AKB MBTI': {
        role: 'personality overlay',
        authorityLevel: 'fallback',
        notes: ['Overlay-only source for MBTI labels, traits, and axes.', 'Never use MBTI-local ids as official ids.'],
      },
      '48-ticket-generator': {
        role: 'artifact theme',
        authorityLevel: 'fallback',
        notes: ['Fallback source for image, color, and artifact-facing labels.', 'Excluded upstream rows must not survive as source-only members.'],
      },
    },
    sources: {
      fanQuest: buildSourceManifestEntry('AKB_mini_games_2026', sourcePaths.fanQuest, 'array', 'authority', ['officialIdentityAuthority', 'memberDirectory', 'penlightColors'], sourcePayloads.fanQuest, canonicalCount, validationReport.sourceCoverage?.fanQuest ?? 0, validationReport.membersMissingBySource?.fanQuest ?? [], ['id', 'name_ja', 'name_kana', 'name_en', 'name_ko', 'nickname', 'ki', 'genNum', 'colorData', 'image']),
      penlight: buildSourceManifestEntry('AKB48 ペンライトカラー表', sourcePaths.penlight, 'array', 'authority', ['officialIdentityAuthority', 'selectionPrototype', 'penlightColors'], sourcePayloads.penlight, canonicalCount, validationReport.sourceCoverage?.penlight ?? 0, validationReport.membersMissingBySource?.penlight ?? [], ['id', 'name_ja', 'name_kana', 'name_en', 'name_ko', 'nickname', 'ki', 'genNum', 'colorData', 'image']),
      ticketGenerator: buildSourceManifestEntry('48-ticket-generator', sourcePaths.ticketGenerator, 'array', 'fallback', ['artifactTheme', 'fallbackImage', 'fallbackColorSource'], sourcePayloads.ticketGenerator, canonicalCount, validationReport.sourceCoverage?.ticketGenerator ?? 0, validationReport.membersMissingBySource?.ticketGenerator ?? [], ['generation', 'name_ja', 'name_en', 'color_a', 'color_b', 'image']),
      mbtiGemini: buildSourceManifestEntry('AKB MBTI', sourcePaths.mbtiGemini, 'array', 'fallback', ['personalityOverlay', 'mbtiAxes', 'fallbackColorSource'], sourcePayloads.mbtiGemini, canonicalCount, validationReport.sourceCoverage?.mbtiGemini ?? 0, validationReport.membersMissingBySource?.mbtiGemini ?? [], ['id', 'name_ja', 'nickname', 'ki', 'colors', 'image', 'mbti_type', 'mbti_scores']),
      mbtiChatgpt: buildSourceManifestEntry('AKB MBTI', sourcePaths.mbtiChatgpt, 'object.members', 'fallback', ['personalityOverlay', 'traits', 'analysisText'], sourcePayloads.mbtiChatgpt, canonicalCount, validationReport.sourceCoverage?.mbtiChatgpt ?? 0, validationReport.membersMissingBySource?.mbtiChatgpt ?? [], ['id', 'name_ja', 'nickname', 'generation', 'mbti', 'mbti_label', 'suffix', 'title', 'coords', 'traits', 'analysis', 'image']),
    },
    governanceView: {
      authoritySources: ['fanQuest', 'penlight'],
      fallbackSources: ['ticketGenerator', 'mbtiGemini', 'mbtiChatgpt'],
      sourceHealth: {
        healthyAuthority: ['fanQuest', 'penlight'],
        healthyFallback: ['ticketGenerator', 'mbtiGemini'],
        partialFallback: (validationReport.membersMissingBySource?.mbtiChatgpt?.length ?? 0) > 0 ? ['mbtiChatgpt'] : [],
      },
    },
    globalFindings: buildGlobalFindings(validationReport),
  };
}

function buildSourceManifestEntry(site, sourcePath, shape, authorityLevel, sourceRole, payload, canonicalCount, coverageCount, missingCanonicalMembers, fieldPresenceKeys) {
  const recordCount = Array.isArray(payload) ? payload.length : 0;
  const fieldPresence = Object.fromEntries(fieldPresenceKeys.map((key) => [key, countFieldPresence(payload, key)]));
  return {
    site,
    path: sourcePath,
    shape,
    recordCount,
    canonicalCoverageCount: coverageCount,
    canonicalCoverageRate: canonicalCount > 0 ? Math.round((coverageCount / canonicalCount) * 10000) / 100 : 0,
    authorityLevel,
    sourceRole,
    fieldPresence,
    missingCanonicalMembers: missingCanonicalMembers.map((member) => member.name_ja),
    excludedUpstreamMembers: Math.max(recordCount - coverageCount, 0),
    fallbackOnly: authorityLevel !== 'authority',
  };
}

function countFieldPresence(payload, fieldKey) {
  if (!Array.isArray(payload)) return 0;
  return payload.reduce((count, record) => {
    const value = record?.[fieldKey];
    if (value == null) return count;
    if (typeof value === 'string') return value.trim() ? count + 1 : count;
    if (Array.isArray(value)) return value.length > 0 ? count + 1 : count;
    if (typeof value === 'object') return Object.keys(value).length > 0 ? count + 1 : count;
    return count + 1;
  }, 0);
}

function buildGlobalFindings(validationReport) {
  const findings = [{ severity: 'high', code: 'authority-boundary', message: 'Only fanQuest and penlight are allowed to write official identity into canonical data. All other sources are fallback-only.' }];
  const mbtiGap = validationReport.membersMissingBySource?.mbtiChatgpt ?? [];
  if (mbtiGap.length > 0) {
    findings.push({ severity: 'medium', code: 'mbti-chatgpt-gap', message: `mbtiChatgpt is missing ${mbtiGap.length} canonical members: ${mbtiGap.map((member) => member.name_ja).join(', ')}.` });
  }
  if ((validationReport.sourceOnlyMembers?.length ?? 0) > 0) {
    findings.push({ severity: 'high', code: 'source-only-orphan', message: `Canonical dataset still contains ${validationReport.sourceOnlyMembers.length} source-only orphan member(s).` });
  }
  return findings;
}

async function writeJsonFile(filePath, value) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

export async function buildCanonicalMembers({ sourcePaths = DEFAULT_SOURCE_PATHS, outputPaths = DEFAULT_OUTPUT_PATHS } = {}) {
  const [fanQuest, mbtiGemini, mbtiChatgptRaw, ticketGenerator, penlight] = await Promise.all([
    readJsonFile(sourcePaths.fanQuest),
    readJsonFile(sourcePaths.mbtiGemini),
    readJsonFile(sourcePaths.mbtiChatgpt),
    readJsonFile(sourcePaths.ticketGenerator),
    readJsonFile(sourcePaths.penlight),
  ]);

  const canonicalIndex = buildCanonicalMemberIndex({
    fanQuestMembers: fanQuest,
    penlightMembers: penlight,
    ticketGeneratorMembers: ticketGenerator,
    mbtiGeminiMembers: mbtiGemini,
    mbtiChatgptMembers: Array.isArray(mbtiChatgptRaw?.members) ? mbtiChatgptRaw.members : [],
  });

  const canonicalMembers = [...canonicalIndex.values()]
    .map((member) => finalizeCanonicalMember(member))
    .filter((member) => !shouldExcludeCanonicalMember(member))
    .sort(sortCanonicalMembers);

  const sourcePayloads = {
    fanQuest,
    penlight,
    ticketGenerator,
    mbtiGemini,
    mbtiChatgpt: Array.isArray(mbtiChatgptRaw?.members) ? mbtiChatgptRaw.members : [],
  };

  const validationReport = buildValidationReport(canonicalMembers, sourcePayloads, sourcePaths);
  const sourceManifest = buildSourceManifest(canonicalMembers, validationReport, sourcePayloads, sourcePaths, outputPaths);

  await Promise.all([
    writeJsonFile(outputPaths.canonicalMembers, canonicalMembers),
    writeJsonFile(outputPaths.validationReport, validationReport),
    writeJsonFile(outputPaths.sourceManifest, sourceManifest),
  ]);

  return { canonicalMembers, validationReport, sourceManifest, outputPaths };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  buildCanonicalMembers()
    .then(({ outputPaths, validationReport }) => {
      console.log(JSON.stringify({
        canonicalMembersPath: outputPaths.canonicalMembers,
        validationReportPath: outputPaths.validationReport,
        sourceManifestPath: outputPaths.sourceManifest,
        canonicalCount: validationReport.summary.canonicalCount,
        validCount: validationReport.summary.validCount,
        invalidCount: validationReport.summary.invalidCount,
        sourceOnlyCount: validationReport.sourceOnlyMembers.length,
      }, null, 2));
    })
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
}
