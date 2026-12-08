# Naming Normalization Table

## Purpose

`data/nameVariants.js` is the single source of truth for member-name normalization.

It exists to solve two different problems:

1. Character normalization  
   Safe global substitutions for traditional/common-use variants.
2. Full-name alias normalization  
   High-risk differences that must only be normalized for specific members.

## Rules

### 1. Safe global character variants

These may be applied to every name before matching:

- `黑 -> 黒`
- `遙 -> 遥`
- `內 -> 内`
- `奧 -> 奥`
- `惠 -> 恵`
- `姬 -> 姫`
- `濱 -> 浜`
- `德 -> 徳`
- `邊 -> 辺`
- `齊 -> 斉`
- `廣 -> 広`
- `澤 -> 沢`
- `眞 -> 真`
- `峯 -> 峰`
- `瀨 -> 瀬`
- `會 -> 会`
- `體 -> 体`
- `國 -> 国`
- `寶 -> 宝`
- `兒 -> 児`
- `條 -> 条`
- `龍 -> 竜`
- `齋 -> 斎`
- `櫻 -> 桜`
- `實 -> 実`
- `步 -> 歩`

### 2. High-risk variants

These must not be normalized globally.

Examples:

- `高 / 髙`
- `崎 / 﨑`
- `辺 / 邉 / 邊`

These are handled only in `MEMBER_NAME_ALIAS_TABLE`.

## Current member-specific aliases

- `黒須 遥香`
- `山内 瑞葵`
- `奥本 カイリ`
- `徳永 羚海`
- `髙橋 彩音`
- `髙橋 舞桜`
- `山﨑 空`
- `渡邉 葵心`

## API

Defined in [nameVariants.js](C:/Users/Jason/Desktop/AKB%20PRODUCER/Phrase%202%20-%20chatgpt/data/nameVariants.js):

- `normalizeNameCharacters(value)`
- `normalizeMemberName(value)`
- `compactNameKey(value)`
- `expandKnownNameVariants(value)`
- `getKnownNameAliasEntry(value)`
- `isKnownNameVariant(value)`

## Maintenance policy

When a new mismatch appears:

1. If it is a low-risk character-wide substitution, add it to `NAME_CHARACTER_VARIANT_MAP`.
2. If it is a high-risk surname/full-name issue, add a full-name entry to `MEMBER_NAME_ALIAS_TABLE`.
3. Do not patch name logic ad hoc inside `memberSchema.js`, dataset builders, or resolvers.
4. Keep the canonical display name equal to the preferred in-project name, not whichever source happened to load first.
