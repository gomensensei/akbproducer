export const NAME_SEPARATOR_PATTERN = /[\s\u3000・･=＝\-‐‑–—―]/g;

export const NAME_CHARACTER_VARIANT_MAP = Object.freeze({
  黑: '黒',
  遙: '遥',
  內: '内',
  奧: '奥',
  德: '徳',
  步: '歩',
  惠: '恵',
  實: '実',
  姬: '姫',
});

function freezeAliasEntry(entry) {
  return Object.freeze({
    canonicalName: entry.canonicalName,
    variants: Object.freeze([...(entry.variants ?? [])]),
    note: entry.note ?? '',
  });
}

export const MEMBER_NAME_ALIAS_TABLE = Object.freeze([
  freezeAliasEntry({
    canonicalName: '黒須 遥香',
    variants: ['黑須 遙香', '黒須 遙香', '黑須 遥香', '黒須遥香', '黑須遥香', '黑須遙香'],
    note: 'Traditional/common-use variants plus no-space variants.',
  }),
  freezeAliasEntry({
    canonicalName: '山内 瑞葵',
    variants: ['山內 瑞葵', '山内瑞葵', '山內瑞葵'],
    note: 'Traditional/common-use variants plus no-space variants.',
  }),
  freezeAliasEntry({
    canonicalName: '大盛 真歩',
    variants: ['大盛 真步', '大盛真歩', '大盛真步'],
    note: 'Normalize 步 -> 歩 and no-space variants.',
  }),
  freezeAliasEntry({
    canonicalName: '奥本 カイリ',
    variants: ['奧本 カイリ', '奥本カイリ', '奧本カイリ'],
    note: 'Traditional/common-use variants plus no-space variants.',
  }),
  freezeAliasEntry({
    canonicalName: '徳永 羚海',
    variants: ['德永 羚海', '徳永羚海', '德永羚海'],
    note: 'Traditional/common-use variants plus no-space variants.',
  }),
  freezeAliasEntry({
    canonicalName: '髙橋 彩音',
    variants: ['高橋 彩音', '髙橋彩音', '高橋彩音'],
    note: 'Treat 高橋 as alias, not global replacement.',
  }),
  freezeAliasEntry({
    canonicalName: '髙橋 舞桜',
    variants: ['高橋 舞桜', '髙橋舞桜', '高橋舞桜'],
    note: 'Treat 高橋 as alias, not global replacement.',
  }),
  freezeAliasEntry({
    canonicalName: '山﨑 空',
    variants: ['山崎 空', '山﨑空', '山崎空'],
    note: 'Treat 崎 / 﨑 difference as member-specific alias.',
  }),
  freezeAliasEntry({
    canonicalName: '渡邉 葵心',
    variants: ['渡辺 葵心', '渡邊 葵心', '渡邉葵心', '渡辺葵心', '渡邊葵心'],
    note: 'Treat 邉 / 辺 / 邊 differences as member-specific aliases.',
  }),
]);

function asCleanString(value) {
  return value == null ? '' : String(value).trim();
}

function uniqueStrings(values = []) {
  return [...new Set(values.map((value) => asCleanString(value)).filter(Boolean))];
}

export function normalizeNameCharacters(value) {
  const source = asCleanString(value).normalize('NFKC');
  return Array.from(source)
    .map((char) => NAME_CHARACTER_VARIANT_MAP[char] ?? char)
    .join('');
}

export function normalizeNameSpacing(value) {
  return asCleanString(value)
    .replace(/\s+/g, ' ')
    .trim();
}

export function compactNameKey(value) {
  return normalizeNameSpacing(normalizeNameCharacters(value))
    .replace(NAME_SEPARATOR_PATTERN, '')
    .toLowerCase();
}

function buildAliasLookup(entries = []) {
  const lookup = {};

  entries.forEach((entry) => {
    const canonicalName = normalizeNameSpacing(normalizeNameCharacters(entry.canonicalName));
    const keys = [
      compactNameKey(canonicalName),
      ...entry.variants.map((variant) => compactNameKey(variant)),
    ].filter(Boolean);

    keys.forEach((key) => {
      lookup[key] = canonicalName;
    });
  });

  return lookup;
}

function buildAliasEntryLookup(entries = []) {
  const lookup = {};

  entries.forEach((entry) => {
    const canonicalName = normalizeNameSpacing(normalizeNameCharacters(entry.canonicalName));
    lookup[compactNameKey(canonicalName)] = {
      canonicalName,
      variants: entry.variants.map((variant) => normalizeNameSpacing(normalizeNameCharacters(variant))),
      note: entry.note,
    };
  });

  return lookup;
}

const NAME_ALIAS_LOOKUP = Object.freeze(buildAliasLookup(MEMBER_NAME_ALIAS_TABLE));
const NAME_ALIAS_ENTRY_LOOKUP = Object.freeze(buildAliasEntryLookup(MEMBER_NAME_ALIAS_TABLE));

export function normalizeMemberName(value) {
  const normalized = normalizeNameSpacing(normalizeNameCharacters(value));
  if (!normalized) return '';

  return NAME_ALIAS_LOOKUP[compactNameKey(normalized)] ?? normalized;
}

export function expandKnownNameVariants(value) {
  const canonicalName = normalizeMemberName(value);
  if (!canonicalName) return [];

  const entry = NAME_ALIAS_ENTRY_LOOKUP[compactNameKey(canonicalName)];
  if (!entry) return [canonicalName];

  return uniqueStrings([entry.canonicalName, ...entry.variants]);
}

export function getKnownNameAliasEntry(value) {
  const canonicalName = normalizeMemberName(value);
  if (!canonicalName) return null;

  return NAME_ALIAS_ENTRY_LOOKUP[compactNameKey(canonicalName)] ?? null;
}

export function isKnownNameVariant(value) {
  return Boolean(getKnownNameAliasEntry(value));
}

export default {
  NAME_SEPARATOR_PATTERN,
  NAME_CHARACTER_VARIANT_MAP,
  MEMBER_NAME_ALIAS_TABLE,
  compactNameKey,
  expandKnownNameVariants,
  getKnownNameAliasEntry,
  isKnownNameVariant,
  normalizeMemberName,
  normalizeNameCharacters,
  normalizeNameSpacing,
};
