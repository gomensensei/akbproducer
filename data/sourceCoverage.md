# Source Sync Governance

## Purpose

This is a governance document for the trunk dataset, not a scratch note.

It answers four maintainer questions immediately:

1. Which source is allowed to act as authority
2. Which source is fallback-only
3. What the current coverage gaps are
4. Which follow-up tasks are still valid against the current canonical build

Reference files:

- Canonical dataset: `data/canonicalMembers.json`
- Canonical validation: `data/canonicalMembers.validation.json`
- Manifest: `data/sourceManifest.json`

Current canonical count: `51`

## Four-Site Role Matrix

| Site | Trunk role | Authority status | Maintainer rule |
| --- | --- | --- | --- |
| `AKB_mini_games_2026` | official identity authority | Authority | Allowed to define official identity fields |
| `AKB48 ペンライトカラー表` | selection prototype plus official identity authority | Authority | Allowed to define official identity fields and inform selection workflows |
| `AKB MBTI` | personality overlay | Fallback-only | Overlay only, never identity authority |
| `48-ticket-generator` | artifact theme | Fallback-only | Theme/media fallback only, never identity authority |

## Source Governance Summary

| Source file | Site | Records | Canonical matched | Coverage vs canonical | Authority | Primary role |
| --- | --- | ---: | ---: | ---: | --- | --- |
| `fanQuest` | `AKB_mini_games_2026` | 51 | 51 | 100.00% | Authority | identity, directory, colors |
| `penlight` | `AKB48 ペンライトカラー表` | 51 | 51 | 100.00% | Authority | identity, selection prototype, colors |
| `ticketGenerator` | `48-ticket-generator` | 52 | 51 | 100.00% of canonical | Fallback | artifact theme, fallback image/color |
| `mbtiGemini` | `AKB MBTI` | 51 | 51 | 100.00% | Fallback | MBTI type and axes overlay |
| `mbtiChatgpt` | `AKB MBTI` | 48 | 48 | 94.12% | Fallback | traits, labels, analysis text |

Authority boundary:

- Authority sources: `fanQuest`, `penlight`
- Fallback-only sources: `ticketGenerator`, `mbtiGemini`, `mbtiChatgpt`

## Source Count Distribution

| Source count on canonical member | Members |
| --- | ---: |
| `5` | 48 |
| `4` | 3 |

Interpretation:

- `48` canonical members are present in all five source files.
- `3` canonical members are missing only from `mbtiChatgpt`.
- There are no current source-only canonical members.

## Coverage Gaps

### `mbtiChatgpt` missing members

The current canonical dataset includes 3 members that do not exist in `mbtiChatgpt`:

- `行天 優莉奈`
- `黒須 遥香`
- `山根 涼羽`

### `ticketGenerator` extra upstream row

`ticketGenerator` currently has `52` upstream rows while canonical includes `51` members.

Maintainer interpretation:

- This is not a trunk data bug by itself.
- One upstream row is intentionally excluded in the current project-side canonical build.
- Do not re-open removed follow-up tasks for previously excluded members unless canonical scope changes again.

## Field Strength By Source

### `fanQuest`

Strong for:

- official member id
- multilingual identity fields
- generation metadata
- penlight colors
- image

Do not replace with fallback data unless the field is genuinely missing.

### `penlight`

Strong for:

- official member id
- generation metadata
- penlight colors
- selection prototype semantics
- image

Use together with `fanQuest` as the authority boundary.

### `ticketGenerator`

Strong for:

- artifact-facing generation label
- fallback image
- fallback color pair

Weak for:

- official identity
- multilingual identity fields
- nickname and kana coverage

### `mbtiGemini`

Strong for:

- MBTI type
- MBTI axes
- fallback color/image if needed

Weak for:

- official identity
- rich analysis text

### `mbtiChatgpt`

Strong for:

- trait text
- label text
- title text
- freeform analysis

Weak for:

- generation coverage
- image coverage
- full roster coverage

Hard rule:

- Never use `mbtiChatgpt` as media authority.

## Current Missing Members By Source

| Source | Missing canonical members |
| --- | --- |
| `fanQuest` | none |
| `penlight` | none |
| `ticketGenerator` | none |
| `mbtiGemini` | none |
| `mbtiChatgpt` | `行天 優莉奈`, `黒須 遥香`, `山根 涼羽` |

## Generation Breakdown

| Generation group | Members |
| --- | ---: |
| `13期生` | 1 |
| `15期生` | 2 |
| `16期生` | 7 |
| `17期生` | 9 |
| `18期生` | 8 |
| `19期生` | 5 |
| `20期生` | 3 |
| `21期生` | 5 |
| `Team 8` | 9 |
| `ドラフト生` | 2 |

## Sync Policy

- Merge on normalized `name_ja`.
- Only `fanQuest` and `penlight` may define official identity.
- Treat `ticketGenerator` as artifact and media fallback, not authority.
- Treat `AKB MBTI` datasets as personality overlay only.
- Keep this file and `sourceManifest.json` numerically aligned with `canonicalMembers.validation.json`.

## Valid Follow-up Queue

1. Backfill `mbtiChatgpt` overlay records for `行天 優莉奈`, `黒須 遥香`, `山根 涼羽` only if full personality coverage is still required by trunk.
2. Rebuild and re-check this governance pair whenever `canonicalMembers.json` or `canonicalMembers.validation.json` changes.
