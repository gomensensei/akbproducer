export const MEMBER_VISUAL_PILOT_VERSION = '0.2.0';

export const MEMBER_VISUAL_PILOT_IDS = Object.freeze(['1', '3', '4']);

export const MEMBER_VISUAL_REACTIONS = Object.freeze([
  'neutral',
  'pleased',
  'celebrate',
  'surprised',
  'worried',
  'sad',
  'frustrated',
  'tired',
]);

export const MEMBER_VISUAL_SPRITE_LAYOUT = Object.freeze({
  columns: 4,
  rows: 2,
  frameAspectRatio: '1 / 1',
  backgroundMode: 'opaque-ivory',
  backgroundColor: '#fff8ee',
  frames: Object.freeze(Object.fromEntries(
    MEMBER_VISUAL_REACTIONS.map((reaction, frameIndex) => [reaction, frameIndex])
  )),
});

const PILOT_TUNING = Object.freeze({
  '1': Object.freeze({
    portraitPosition: '50% 16%',
    motionScale: 1,
    spriteImageUrl: new URL('../../assets/v2/member-sprites/1.png', import.meta.url).href,
    spriteFrameAspectRatio: '1 / 1',
  }),
  '3': Object.freeze({
    portraitPosition: '50% 15%',
    motionScale: 1.01,
    spriteImageUrl: new URL('../../assets/v2/member-sprites/3.png', import.meta.url).href,
    spriteFrameAspectRatio: '423 / 465',
  }),
  '4': Object.freeze({
    portraitPosition: '50% 14%',
    motionScale: 1.015,
    spriteImageUrl: new URL('../../assets/v2/member-sprites/4.png', import.meta.url).href,
    spriteFrameAspectRatio: '1 / 1',
  }),
});

/**
 * Build a renderer-neutral sidecar for the first three visual pilot members.
 * The canonical member schema stays untouched; future sprite sheets or Live2D
 * rigs can be added without changing the scene cue contract. `source` always
 * remains the portrait fallback.
 */
export function createMemberVisualPilotManifest(members = []) {
  const list = normalizeMembers(members);
  const entries = MEMBER_VISUAL_PILOT_IDS
    .map((memberId) => buildEntry(list.find((member) => resolveId(member) === memberId), memberId))
    .filter(Boolean);

  return Object.freeze({
    version: MEMBER_VISUAL_PILOT_VERSION,
    renderer: 'sprite-sheet-v1',
    reactions: MEMBER_VISUAL_REACTIONS,
    roster: Object.freeze(entries),
    byId: Object.freeze(Object.fromEntries(entries.map((entry) => [entry.memberId, entry]))),
  });
}

function buildEntry(member, memberId) {
  if (!member) return null;
  const tuning = PILOT_TUNING[memberId] ?? {};
  const colors = resolveColors(member);
  const name = firstText(
    member?.profile?.name_zh_hk,
    member?.profile?.name_ja,
    member?.name_zh_hk,
    member?.name_ja,
    member?.name,
    `Member ${memberId}`
  );

  return Object.freeze({
    memberId,
    displayName: name,
    renderer: 'sprite-sheet-v1',
    status: 'prototype',
    source: Object.freeze({
      kind: 'canonical-portrait',
      imageUrl: firstText(
        member?.media?.portraitUrl,
        member?.media?.avatarUrl,
        member?.profile?.image,
        member?.image
      ),
    }),
    spriteSheet: Object.freeze({
      imageUrl: tuning.spriteImageUrl,
      columns: MEMBER_VISUAL_SPRITE_LAYOUT.columns,
      rows: MEMBER_VISUAL_SPRITE_LAYOUT.rows,
      frameAspectRatio: tuning.spriteFrameAspectRatio ?? MEMBER_VISUAL_SPRITE_LAYOUT.frameAspectRatio,
      backgroundMode: MEMBER_VISUAL_SPRITE_LAYOUT.backgroundMode,
      backgroundColor: MEMBER_VISUAL_SPRITE_LAYOUT.backgroundColor,
      frames: MEMBER_VISUAL_SPRITE_LAYOUT.frames,
    }),
    palette: Object.freeze({
      primary: colors[0] ?? '#67c2a3',
      secondary: colors[1] ?? '#fffdf7',
      accent: colors[2] ?? colors[0] ?? '#f4c05f',
    }),
    portraitPosition: tuning.portraitPosition ?? '50% 16%',
    motionScale: tuning.motionScale ?? 1,
    reactions: Object.freeze(Object.fromEntries(
      MEMBER_VISUAL_REACTIONS.map((reaction) => [reaction, Object.freeze({
        id: reaction,
        motion: reaction,
        staticFallback: 'neutral',
      })])
    )),
  });
}

function normalizeMembers(members) {
  if (Array.isArray(members)) return members.filter(Boolean);
  if (Array.isArray(members?.allIds) && members?.byId) {
    return members.allIds.map((memberId) => members.byId[memberId]).filter(Boolean);
  }
  if (members?.byId && typeof members.byId === 'object') return Object.values(members.byId).filter(Boolean);
  if (members && typeof members === 'object') return Object.values(members).filter(Boolean);
  return [];
}

function resolveId(member) {
  return clean(member?.id ?? member?.profile?.id ?? member?.identity?.officialId);
}

function resolveColors(member) {
  const raw = Array.isArray(member?.penlight?.colors)
    ? member.penlight.colors.map((color) => color?.hex ?? color)
    : Array.isArray(member?.profile?.colors)
      ? member.profile.colors
      : [];
  return raw.map(safeHex).filter(Boolean).slice(0, 3);
}

function safeHex(value) {
  const color = clean(value);
  return /^#[0-9a-f]{6}$/i.test(color) ? color : '';
}

function clean(value) {
  return String(value ?? '').trim();
}

function firstText(...values) {
  for (const value of values) {
    const text = clean(value);
    if (text) return text;
  }
  return '';
}

export default {
  MEMBER_VISUAL_PILOT_VERSION,
  MEMBER_VISUAL_PILOT_IDS,
  MEMBER_VISUAL_REACTIONS,
  MEMBER_VISUAL_SPRITE_LAYOUT,
  createMemberVisualPilotManifest,
};
