import {
  CANONICAL_MEMBER_SCHEMA_VERSION,
  MEMBER_SOURCES,
  computeGenerationSort,
  finalizeCanonicalMember,
  normalizeGenerationGroup,
  normalizeHexColor,
  normalizeNameKey,
  toGameStateMemberSeed,
  validateCanonicalMember,
} from './memberSchema.js';

const SOURCE_KEYS = Object.freeze(Object.values(MEMBER_SOURCES));
const PERSONALITY_AXES = Object.freeze(['E', 'S', 'T', 'J', 'A']);

export function buildCanonicalValidationReport(
  canonicalMembers = [],
  sourcePayloads = {},
  sourcePaths = {}
) {
  const datasetReport = validateCanonicalDataset(canonicalMembers);

  return {
    schemaVersion: CANONICAL_MEMBER_SCHEMA_VERSION,
    builtAt: new Date().toISOString(),
    sourcePaths,
    acceptance: datasetReport.acceptance,
    summary: {
      fanQuestCount: Array.isArray(sourcePayloads.fanQuest) ? sourcePayloads.fanQuest.length : 0,
      penlightCount: Array.isArray(sourcePayloads.penlight) ? sourcePayloads.penlight.length : 0,
      ticketGeneratorCount: Array.isArray(sourcePayloads.ticketGenerator) ? sourcePayloads.ticketGenerator.length : 0,
      mbtiGeminiCount: Array.isArray(sourcePayloads.mbtiGemini) ? sourcePayloads.mbtiGemini.length : 0,
      mbtiChatgptCount: Array.isArray(sourcePayloads.mbtiChatgpt) ? sourcePayloads.mbtiChatgpt.length : 0,
      ...datasetReport.summary,
    },
    duplicates: datasetReport.duplicates,
    missing: datasetReport.missing,
    coverage: datasetReport.coverage,
    sourceCoverage: datasetReport.sourceCoverage,
    generationBreakdown: datasetReport.generationBreakdown,
    membersMissingOfficialId: datasetReport.membersMissingOfficialId,
    membersMissingImage: datasetReport.membersMissingImage,
    membersMissingPenlightColors: datasetReport.membersMissingPenlightColors,
    membersMissingPersonality: datasetReport.membersMissingPersonality,
    membersMissingBySource: datasetReport.membersMissingBySource,
    sourceOnlyMembers: datasetReport.sourceOnlyMembers,
    invalidMembers: datasetReport.invalidMembers,
    membersWithWarnings: datasetReport.membersWithWarnings,
    runtimeInvalidMembers: datasetReport.runtimeInvalidMembers,
    runtimeMembersWithWarnings: datasetReport.runtimeMembersWithWarnings,
    projectionInvalidMembers: datasetReport.projectionInvalidMembers,
    projectionMembersWithWarnings: datasetReport.projectionMembersWithWarnings,
    duplicateOfficialIds: datasetReport.duplicateOfficialIds,
    duplicateCanonicalKeys: datasetReport.duplicateCanonicalKeys,
    duplicateProfileIds: datasetReport.duplicateProfileIds,
    coverageMatrix: datasetReport.coverageMatrix,
  };
}

export function validateCanonicalDataset(canonicalMembers = []) {
  const members = Array.isArray(canonicalMembers)
    ? canonicalMembers.map((member) => finalizeCanonicalMember(member))
    : [];

  const perMember = members.map((member) => {
    const canonicalValidation = validateCanonicalMemberStrict(member);
    const runtimeSeed = toGameStateMemberSeed(member);
    const runtimeValidation = validateRuntimeSeed(runtimeSeed);
    const projectionValidation = validateProjectionConsistency(member, runtimeSeed);

    return {
      member,
      canonicalValidation,
      runtimeValidation,
      projectionValidation,
    };
  });

  const invalidMembers = perMember
    .filter((entry) => !entry.canonicalValidation.valid)
    .map((entry) => projectValidationSummary(entry.member, entry.canonicalValidation));

  const membersWithWarnings = perMember
    .filter((entry) => entry.canonicalValidation.warnings.length > 0)
    .map((entry) => projectValidationSummary(entry.member, entry.canonicalValidation));

  const runtimeInvalidMembers = perMember
    .filter((entry) => !entry.runtimeValidation.valid)
    .map((entry) => projectValidationSummary(entry.member, entry.runtimeValidation));

  const runtimeMembersWithWarnings = perMember
    .filter((entry) => entry.runtimeValidation.warnings.length > 0)
    .map((entry) => projectValidationSummary(entry.member, entry.runtimeValidation));

  const projectionInvalidMembers = perMember
    .filter((entry) => !entry.projectionValidation.valid)
    .map((entry) => projectValidationSummary(entry.member, entry.projectionValidation));

  const projectionMembersWithWarnings = perMember
    .filter((entry) => entry.projectionValidation.warnings.length > 0)
    .map((entry) => projectValidationSummary(entry.member, entry.projectionValidation));

  const coverageMatrix = members.map((member) => {
    const presentSources = SOURCE_KEYS.filter((sourceKey) => Boolean(member.identity?.sourceIds?.[sourceKey]));

    return {
      canonicalKey: member.canonicalKey,
      profileId: member.profile.id,
      officialId: member.identity.officialId,
      name_ja: member.profile.name_ja,
      generation: member.profile.generation,
      generationGroup: member.profile.generationGroup,
      sourceCount: presentSources.length,
      sources: presentSources,
    };
  });

  const duplicateOfficialIds = findDuplicates(
    members
      .filter((member) => member.identity.officialId)
      .map((member) => ({
        key: member.identity.officialId,
        name_ja: member.profile.name_ja,
        canonicalKey: member.canonicalKey,
      }))
  );

  const duplicateCanonicalKeys = findDuplicates(
    members.map((member) => ({
      key: member.canonicalKey,
      name_ja: member.profile.name_ja,
      canonicalKey: member.canonicalKey,
    }))
  );

  const duplicateProfileIds = findDuplicates(
    members.map((member) => ({
      key: member.profile.id,
      name_ja: member.profile.name_ja,
      canonicalKey: member.canonicalKey,
    }))
  );

  const membersMissingOfficialId = members
    .filter((member) => !member.identity.officialId)
    .map(projectShortMember);
  const membersMissingImage = members
    .filter((member) => !member.profile.image)
    .map(projectShortMember);
  const membersMissingPenlightColors = members
    .filter((member) => !Array.isArray(member.penlight.colors) || member.penlight.colors.length === 0)
    .map(projectShortMember);
  const membersMissingPersonality = members
    .filter((member) => !member.personality.mbtiType)
    .map(projectShortMember);
  const membersMissingBySource = Object.fromEntries(
    SOURCE_KEYS.map((sourceKey) => [
      sourceKey,
      members
        .filter((member) => !member.identity?.sourceIds?.[sourceKey])
        .map(projectShortMember),
    ])
  );
  const sourceOnlyMembers = coverageMatrix
    .filter((item) => item.sourceCount === 1)
    .map((item) => ({
      canonicalKey: item.canonicalKey,
      name_ja: item.name_ja,
      officialId: item.officialId,
      sources: item.sources,
    }));

  const sourceCoverage = Object.fromEntries(
    SOURCE_KEYS.map((sourceKey) => [
      sourceKey,
      coverageMatrix.filter((item) => item.sources.includes(sourceKey)).length,
    ])
  );
  const generationBreakdown = countBy(
    members,
    (member) => member.profile.generationGroup || member.profile.generation
  );

  const blockingIssueCount =
    invalidMembers.length +
    runtimeInvalidMembers.length +
    projectionInvalidMembers.length +
    duplicateOfficialIds.length +
    duplicateCanonicalKeys.length +
    duplicateProfileIds.length;
  const totalWarningCount =
    perMember.reduce((sum, entry) => sum + entry.canonicalValidation.warnings.length, 0) +
    perMember.reduce((sum, entry) => sum + entry.runtimeValidation.warnings.length, 0) +
    perMember.reduce((sum, entry) => sum + entry.projectionValidation.warnings.length, 0);

  return {
    acceptance: {
      passed: blockingIssueCount === 0,
      blockingIssueCount,
      warningCount: totalWarningCount,
    },
    summary: {
      canonicalCount: members.length,
      validCount: perMember.filter((entry) => entry.canonicalValidation.valid).length,
      invalidCount: invalidMembers.length,
      warningCount: perMember.reduce(
        (sum, entry) => sum + entry.canonicalValidation.warnings.length,
        0
      ),
      membersWithWarningsCount: membersWithWarnings.length,
      runtimeValidCount: perMember.filter((entry) => entry.runtimeValidation.valid).length,
      runtimeInvalidCount: runtimeInvalidMembers.length,
      runtimeWarningCount: perMember.reduce(
        (sum, entry) => sum + entry.runtimeValidation.warnings.length,
        0
      ),
      runtimeMembersWithWarningsCount: runtimeMembersWithWarnings.length,
      projectionValidCount: perMember.filter((entry) => entry.projectionValidation.valid).length,
      projectionInvalidCount: projectionInvalidMembers.length,
      projectionWarningCount: perMember.reduce(
        (sum, entry) => sum + entry.projectionValidation.warnings.length,
        0
      ),
      projectionMembersWithWarningsCount: projectionMembersWithWarnings.length,
    },
    duplicates: {
      officialIds: duplicateOfficialIds,
      canonicalKeys: duplicateCanonicalKeys,
      profileIds: duplicateProfileIds,
    },
    missing: {
      officialId: membersMissingOfficialId,
      image: membersMissingImage,
      penlightColors: membersMissingPenlightColors,
      personality: membersMissingPersonality,
      bySource: membersMissingBySource,
    },
    coverage: {
      bySource: sourceCoverage,
      generationBreakdown,
      sourceOnlyMembers,
      coverageMatrix,
    },
    sourceCoverage,
    generationBreakdown,
    membersMissingOfficialId,
    membersMissingImage,
    membersMissingPenlightColors,
    membersMissingPersonality,
    membersMissingBySource,
    sourceOnlyMembers,
    invalidMembers,
    membersWithWarnings,
    runtimeInvalidMembers,
    runtimeMembersWithWarnings,
    projectionInvalidMembers,
    projectionMembersWithWarnings,
    duplicateOfficialIds,
    duplicateCanonicalKeys,
    duplicateProfileIds,
    coverageMatrix,
  };
}

export function validateCanonicalMemberStrict(record) {
  const member = finalizeCanonicalMember(record);
  const baseValidation = validateCanonicalMember(member);
  const errors = baseValidation.errors.map((message, index) =>
    createIssue('error', `base-schema-${index + 1}`, '', message)
  );
  const warnings = [];

  const expectedCanonicalKey = normalizeNameKey(member.profile.name_ja);
  const expectedProfileId = member.identity.officialId || `member_${expectedCanonicalKey}`;
  const expectedGenerationGroup = normalizeGenerationGroup(member.profile.generation);
  const expectedGenerationSort = computeGenerationSort(
    member.profile.generation,
    null,
    member.profile.name_ja
  );
  const expectedProfileColors = Array.isArray(member.penlight.colors)
    ? member.penlight.colors.map((item) => item.hex)
    : [];
  const expectedPrimary = expectedProfileColors[0] ?? null;
  const expectedSecondary = expectedProfileColors[1] ?? expectedPrimary;
  const sourceIds = member.identity?.sourceIds ?? {};

  if (member.schemaVersion !== CANONICAL_MEMBER_SCHEMA_VERSION) {
    errors.push(
      createIssue(
        'error',
        'schema-version-mismatch',
        'schemaVersion',
        `Expected schemaVersion ${CANONICAL_MEMBER_SCHEMA_VERSION}, received ${member.schemaVersion || 'empty'}.`
      )
    );
  }

  if (member.canonicalKey !== expectedCanonicalKey) {
    errors.push(
      createIssue(
        'error',
        'canonical-key-mismatch',
        'canonicalKey',
        `canonicalKey should be ${expectedCanonicalKey}.`
      )
    );
  }

  if (member.identity?.nameKey !== expectedCanonicalKey) {
    errors.push(
      createIssue(
        'error',
        'name-key-mismatch',
        'identity.nameKey',
        `identity.nameKey should be ${expectedCanonicalKey}.`
      )
    );
  }

  if (member.profile?.id !== expectedProfileId) {
    errors.push(
      createIssue(
        'error',
        'profile-id-mismatch',
        'profile.id',
        `profile.id should be ${expectedProfileId}.`
      )
    );
  }

  if (member.profile?.generationGroup !== expectedGenerationGroup) {
    errors.push(
      createIssue(
        'error',
        'generation-group-mismatch',
        'profile.generationGroup',
        `profile.generationGroup should be ${expectedGenerationGroup || 'empty'}.`
      )
    );
  }

  if (member.profile?.generationSort !== expectedGenerationSort) {
    errors.push(
      createIssue(
        'error',
        'generation-sort-mismatch',
        'profile.generationSort',
        `profile.generationSort should be ${expectedGenerationSort}.`
      )
    );
  }

  if (!sameStringArray(member.profile?.colors, expectedProfileColors)) {
    errors.push(
      createIssue(
        'error',
        'profile-colors-mismatch',
        'profile.colors',
        'profile.colors must mirror penlight.colors hex order.'
      )
    );
  }

  if ((member.penlight?.primary ?? null) !== expectedPrimary) {
    errors.push(
      createIssue(
        'error',
        'penlight-primary-mismatch',
        'penlight.primary',
        `penlight.primary should be ${expectedPrimary || 'null'}.`
      )
    );
  }

  if ((member.penlight?.secondary ?? null) !== expectedSecondary) {
    errors.push(
      createIssue(
        'error',
        'penlight-secondary-mismatch',
        'penlight.secondary',
        `penlight.secondary should be ${expectedSecondary || 'null'}.`
      )
    );
  }

  SOURCE_KEYS.forEach((sourceKey) => {
    if (!(sourceKey in sourceIds)) {
      errors.push(
        createIssue(
          'error',
          'missing-source-id-slot',
          `identity.sourceIds.${sourceKey}`,
          `identity.sourceIds is missing key ${sourceKey}.`
        )
      );
    }
  });

  Object.keys(sourceIds).forEach((sourceKey) => {
    if (!SOURCE_KEYS.includes(sourceKey)) {
      errors.push(
        createIssue(
          'error',
          'unexpected-source-id-slot',
          `identity.sourceIds.${sourceKey}`,
          `identity.sourceIds contains unexpected key ${sourceKey}.`
        )
      );
    }
  });

  if (member.identity?.officialId && !sourceIds.fanQuest && !sourceIds.penlight) {
    errors.push(
      createIssue(
        'error',
        'official-id-without-authority',
        'identity.officialId',
        'officialId must come from fanQuest or penlight sourceIds.'
      )
    );
  }

  if (!Array.isArray(member.meta?.sourceTags) || member.meta.sourceTags.length === 0) {
    errors.push(
      createIssue(
        'error',
        'missing-source-tags',
        'meta.sourceTags',
        'meta.sourceTags must contain at least one source tag.'
      )
    );
  }

  if (!Array.isArray(member.profile?.sourceTags) || member.profile.sourceTags.length === 0) {
    warnings.push(
      createIssue(
        'warning',
        'missing-profile-source-tags',
        'profile.sourceTags',
        'profile.sourceTags is empty.'
      )
    );
  }

  if (!Array.isArray(member.identity?.aliases) || member.identity.aliases.length === 0) {
    warnings.push(
      createIssue(
        'warning',
        'missing-aliases',
        'identity.aliases',
        'identity.aliases is empty.'
      )
    );
  }

  if (!member.identity?.officialId) {
    warnings.push(
      createIssue(
        'warning',
        'missing-official-id',
        'identity.officialId',
        'Member has no officialId.'
      )
    );
  }

  if (!member.profile?.image) {
    warnings.push(
      createIssue(
        'warning',
        'missing-image',
        'profile.image',
        'Member has no profile.image.'
      )
    );
  }

  if (!Array.isArray(member.penlight?.colors) || member.penlight.colors.length === 0) {
    warnings.push(
      createIssue(
        'warning',
        'missing-penlight-colors',
        'penlight.colors',
        'Member has no penlight colors.'
      )
    );
  }

  if (!member.personality?.mbtiType) {
    warnings.push(
      createIssue(
        'warning',
        'missing-personality',
        'personality.mbtiType',
        'Member has no MBTI personality overlay.'
      )
    );
  }

  if (member.personality?.mbtiType && !/^[A-Z]{4}$/.test(member.personality.mbtiType)) {
    warnings.push(
      createIssue(
        'warning',
        'unexpected-mbti-type',
        'personality.mbtiType',
        `Unexpected MBTI type ${member.personality.mbtiType}.`
      )
    );
  }

  const seenColors = new Set();
  (member.penlight?.colors ?? []).forEach((color, index) => {
    if (!color || typeof color !== 'object') {
      errors.push(
        createIssue(
          'error',
          'invalid-penlight-color',
          `penlight.colors.${index}`,
          'Penlight color entry must be an object.'
        )
      );
      return;
    }

    const normalizedHex = normalizeHexColor(color.hex);
    if (!normalizedHex) {
      errors.push(
        createIssue(
          'error',
          'invalid-penlight-hex',
          `penlight.colors.${index}.hex`,
          `Invalid penlight color hex ${String(color.hex)}.`
        )
      );
      return;
    }

    if (normalizedHex !== color.hex) {
      errors.push(
        createIssue(
          'error',
          'unnormalized-penlight-hex',
          `penlight.colors.${index}.hex`,
          `Penlight color hex should be normalized to ${normalizedHex}.`
        )
      );
    }

    if (seenColors.has(normalizedHex)) {
      warnings.push(
        createIssue(
          'warning',
          'duplicate-penlight-color',
          `penlight.colors.${index}.hex`,
          `Duplicate penlight color ${normalizedHex}.`
        )
      );
    }

    seenColors.add(normalizedHex);
  });

  const personalityAxes = member.personality?.axes ?? {};

  PERSONALITY_AXES.forEach((axis) => {
    const value = personalityAxes[axis];
    if (value == null) return;

    if (!Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > 100) {
      errors.push(
        createIssue(
          'error',
          'invalid-personality-axis',
          `personality.axes.${axis}`,
          `Axis ${axis} must be a number between 0 and 100.`
        )
      );
    }
  });

  Object.keys(personalityAxes).forEach((axis) => {
    if (!PERSONALITY_AXES.includes(axis)) {
      warnings.push(
        createIssue(
          'warning',
          'unexpected-personality-axis',
          `personality.axes.${axis}`,
          `Unexpected personality axis ${axis}.`
        )
      );
    }
  });

  const seenTraits = new Set();
  (member.personality?.traits ?? []).forEach((trait, index) => {
    if (!trait || typeof trait !== 'object') {
      errors.push(
        createIssue(
          'error',
          'invalid-trait-shape',
          `personality.traits.${index}`,
          'Trait entry must be an object.'
        )
      );
      return;
    }

    if (!trait.key && !trait.label && !trait.text) {
      errors.push(
        createIssue(
          'error',
          'empty-trait',
          `personality.traits.${index}`,
          'Trait entry cannot be empty.'
        )
      );
      return;
    }

    const traitFingerprint = [trait.key, trait.label, trait.text].join('|');
    if (seenTraits.has(traitFingerprint)) {
      warnings.push(
        createIssue(
          'warning',
          'duplicate-trait',
          `personality.traits.${index}`,
          'Trait entry is duplicated.'
        )
      );
    }

    seenTraits.add(traitFingerprint);
  });

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export function validateProjectionConsistency(canonicalMember, runtimeSeed) {
  const member = finalizeCanonicalMember(canonicalMember);
  const seed = runtimeSeed ?? toGameStateMemberSeed(member);
  const errors = [];
  const warnings = [];

  compareValue(errors, 'id-mismatch', 'id', seed.id, member.profile.id, 'Seed id must match canonical profile.id.');
  compareValue(
    errors,
    'profile-id-mismatch',
    'profile.id',
    seed.profile?.id,
    member.profile.id,
    'profile.id must match canonical profile.id.'
  );
  compareValue(
    errors,
    'profile-name-ja-mismatch',
    'profile.name_ja',
    seed.profile?.name_ja,
    member.profile.name_ja,
    'profile.name_ja must match canonical profile.name_ja.'
  );
  compareValue(
    errors,
    'profile-name-en-mismatch',
    'profile.name_en',
    seed.profile?.name_en,
    member.profile.name_en,
    'profile.name_en must match canonical profile.name_en.'
  );
  compareValue(
    errors,
    'profile-name-kana-mismatch',
    'profile.name_kana',
    seed.profile?.name_kana,
    member.profile.name_kana,
    'profile.name_kana must match canonical profile.name_kana.'
  );
  compareValue(
    errors,
    'profile-nickname-mismatch',
    'profile.nickname',
    seed.profile?.nickname,
    member.profile.nickname,
    'profile.nickname must match canonical profile.nickname.'
  );
  compareValue(
    errors,
    'profile-generation-mismatch',
    'profile.generation',
    seed.profile?.generation,
    member.profile.generation,
    'profile.generation must match canonical profile.generation.'
  );
  compareValue(
    errors,
    'profile-generation-group-mismatch',
    'profile.generationGroup',
    seed.profile?.generationGroup,
    member.profile.generationGroup,
    'profile.generationGroup must match canonical profile.generationGroup.'
  );
  compareValue(
    errors,
    'profile-generation-sort-mismatch',
    'profile.generationSort',
    seed.profile?.generationSort,
    member.profile.generationSort,
    'profile.generationSort must match canonical profile.generationSort.'
  );
  compareValue(
    errors,
    'profile-image-mismatch',
    'profile.image',
    seed.profile?.image,
    member.profile.image,
    'profile.image must match canonical profile.image.'
  );
  compareValue(
    errors,
    'profile-status-mismatch',
    'profile.status',
    seed.profile?.status,
    member.profile.status,
    'profile.status must match canonical profile.status.'
  );
  compareValue(
    errors,
    'profile-role-mismatch',
    'profile.role',
    seed.profile?.role,
    member.profile.role,
    'profile.role must match canonical profile.role.'
  );
  compareValue(
    errors,
    'profile-official-id-mismatch',
    'profile.officialId',
    seed.profile?.officialId ?? null,
    member.identity.officialId ?? null,
    'profile.officialId must match canonical identity.officialId.'
  );
  compareValue(
    errors,
    'profile-canonical-key-mismatch',
    'profile.canonicalKey',
    seed.profile?.canonicalKey ?? '',
    member.canonicalKey,
    'profile.canonicalKey must match canonical key.'
  );
  compareArray(
    errors,
    'profile-colors-mismatch',
    'profile.colors',
    seed.profile?.colors,
    member.profile.colors,
    'profile.colors must match canonical profile.colors.'
  );
  compareArray(
    errors,
    'profile-source-tags-mismatch',
    'profile.sourceTags',
    seed.profile?.sourceTags,
    member.profile.sourceTags,
    'profile.sourceTags must match canonical profile.sourceTags.'
  );
  compareArray(
    errors,
    'profile-aliases-mismatch',
    'profile.aliases',
    seed.profile?.aliases,
    member.identity.aliases,
    'profile.aliases must match canonical identity.aliases.'
  );

  compareValue(
    errors,
    'identity-official-id-mismatch',
    'identity.officialId',
    seed.identity?.officialId ?? null,
    member.identity.officialId ?? null,
    'identity.officialId must match canonical identity.officialId.'
  );
  compareValue(
    errors,
    'identity-canonical-key-mismatch',
    'identity.canonicalKey',
    seed.identity?.canonicalKey ?? '',
    member.canonicalKey,
    'identity.canonicalKey must match canonical key.'
  );
  compareValue(
    errors,
    'identity-name-key-mismatch',
    'identity.nameKey',
    seed.identity?.nameKey ?? '',
    member.identity.nameKey,
    'identity.nameKey must match canonical identity.nameKey.'
  );
  compareObject(
    errors,
    'identity-source-ids-mismatch',
    'identity.sourceIds',
    seed.identity?.sourceIds,
    member.identity.sourceIds,
    'identity.sourceIds must match canonical identity.sourceIds.'
  );
  compareArray(
    errors,
    'identity-aliases-mismatch',
    'identity.aliases',
    seed.identity?.aliases,
    member.identity.aliases,
    'identity.aliases must match canonical identity.aliases.'
  );

  compareArrayOfObjects(
    errors,
    'penlight-colors-mismatch',
    'penlight.colors',
    seed.penlight?.colors,
    member.penlight.colors,
    'penlight.colors must match canonical penlight.colors.'
  );
  compareValue(
    errors,
    'penlight-primary-mismatch',
    'penlight.primary',
    seed.penlight?.primary ?? null,
    member.penlight.primary ?? null,
    'penlight.primary must match canonical penlight.primary.'
  );
  compareValue(
    errors,
    'penlight-secondary-mismatch',
    'penlight.secondary',
    seed.penlight?.secondary ?? null,
    member.penlight.secondary ?? null,
    'penlight.secondary must match canonical penlight.secondary.'
  );
  compareValue(
    errors,
    'penlight-display-mode-mismatch',
    'penlight.displayModeHint',
    seed.penlight?.displayModeHint ?? '',
    member.penlight.displayModeHint,
    'penlight.displayModeHint must match canonical penlight.displayModeHint.'
  );

  compareValue(
    errors,
    'personality-mbti-type-mismatch',
    'personality.mbtiType',
    seed.personality?.mbtiType ?? '',
    member.personality.mbtiType,
    'personality.mbtiType must match canonical personality.mbtiType.'
  );
  compareValue(
    errors,
    'personality-mbti-suffix-mismatch',
    'personality.mbtiSuffix',
    seed.personality?.mbtiSuffix ?? '',
    member.personality.mbtiSuffix,
    'personality.mbtiSuffix must match canonical personality.mbtiSuffix.'
  );
  compareValue(
    errors,
    'personality-mbti-label-mismatch',
    'personality.mbtiLabel',
    seed.personality?.mbtiLabel ?? '',
    member.personality.mbtiLabel,
    'personality.mbtiLabel must match canonical personality.mbtiLabel.'
  );
  compareValue(
    errors,
    'personality-title-mismatch',
    'personality.title',
    seed.personality?.title ?? '',
    member.personality.title,
    'personality.title must match canonical personality.title.'
  );
  compareObject(
    errors,
    'personality-axes-mismatch',
    'personality.axes',
    seed.personality?.axes,
    member.personality.axes,
    'personality.axes must match canonical personality.axes.'
  );
  compareArrayOfObjects(
    errors,
    'personality-traits-mismatch',
    'personality.traits',
    seed.personality?.traits,
    member.personality.traits,
    'personality.traits must match canonical personality.traits.'
  );
  compareValue(
    errors,
    'personality-analysis-mismatch',
    'personality.analysis',
    seed.personality?.analysis ?? '',
    member.personality.analysis,
    'personality.analysis must match canonical personality.analysis.'
  );

  compareValue(
    errors,
    'media-portrait-url-mismatch',
    'media.portraitUrl',
    seed.media?.portraitUrl ?? '',
    member.media.portraitUrl,
    'media.portraitUrl must match canonical media.portraitUrl.'
  );
  compareValue(
    errors,
    'media-avatar-url-mismatch',
    'media.avatarUrl',
    seed.media?.avatarUrl ?? '',
    member.media.avatarUrl,
    'media.avatarUrl must match canonical media.avatarUrl.'
  );
  compareArrayOfObjects(
    errors,
    'media-gallery-mismatch',
    'media.gallery',
    seed.media?.gallery,
    member.media.gallery,
    'media.gallery must match canonical media.gallery.'
  );

  compareValue(
    errors,
    'source-schema-version-mismatch',
    'source.schemaVersion',
    seed.source?.schemaVersion ?? '',
    member.schemaVersion,
    'source.schemaVersion must match canonical schemaVersion.'
  );
  compareArray(
    errors,
    'source-source-tags-mismatch',
    'source.sourceTags',
    seed.source?.sourceTags,
    member.meta.sourceTags,
    'source.sourceTags must match canonical meta.sourceTags.'
  );
  compareObject(
    errors,
    'source-field-sources-mismatch',
    'source.fieldSources',
    seed.source?.fieldSources,
    member.meta.fieldSources,
    'source.fieldSources must match canonical meta.fieldSources.'
  );
  compareArray(
    errors,
    'source-notes-mismatch',
    'source.notes',
    seed.source?.notes,
    member.meta.notes,
    'source.notes must match canonical meta.notes.'
  );

  compareArray(
    errors,
    'gameplay-hidden-traits-mismatch',
    'gameplay.hiddenTraitSeeds',
    seed.gameplay?.hiddenTraitSeeds,
    member.gameplaySeeds.hiddenTraitSeeds,
    'gameplay.hiddenTraitSeeds must match canonical gameplaySeeds.hiddenTraitSeeds.'
  );
  compareArray(
    errors,
    'gameplay-chemistry-tags-mismatch',
    'gameplay.chemistryTags',
    seed.gameplay?.chemistryTags,
    member.gameplaySeeds.chemistryTags,
    'gameplay.chemistryTags must match canonical gameplaySeeds.chemistryTags.'
  );
  compareArray(
    errors,
    'gameplay-fan-affinity-hints-mismatch',
    'gameplay.fanAffinityHints',
    seed.gameplay?.fanAffinityHints,
    member.gameplaySeeds.fanAffinityHints,
    'gameplay.fanAffinityHints must match canonical gameplaySeeds.fanAffinityHints.'
  );

  if (!seed.market || typeof seed.market !== 'object') {
    warnings.push(
      createIssue(
        'warning',
        'missing-market-object',
        'market',
        'Projected seed market object is missing.'
      )
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export function validateGameStateMemberSeed(seed) {
  const errors = [];
  const warnings = [];

  if (!seed || typeof seed !== 'object') {
    return {
      valid: false,
      errors: [
        createIssue('error', 'invalid-seed', '', 'GameState member seed must be an object.'),
      ],
      warnings,
    };
  }

  if (!seed.id) {
    errors.push(createIssue('error', 'missing-id', 'id', 'Member seed id is required.'));
  }

  if (!seed.profile || typeof seed.profile !== 'object') {
    errors.push(
      createIssue('error', 'missing-profile', 'profile', 'Member seed profile is required.')
    );
  }

  if (!seed.identity || typeof seed.identity !== 'object') {
    errors.push(
      createIssue('error', 'missing-identity', 'identity', 'Member seed identity is required.')
    );
  }

  if (seed.profile && seed.id && seed.profile.id !== seed.id) {
    errors.push(
      createIssue(
        'error',
        'profile-id-mismatch',
        'profile.id',
        'profile.id must match root id.'
      )
    );
  }

  if (!seed.profile?.name_ja) {
    errors.push(
      createIssue('error', 'missing-name-ja', 'profile.name_ja', 'profile.name_ja is required.')
    );
  }

  if (!seed.profile?.generation) {
    errors.push(
      createIssue(
        'error',
        'missing-generation',
        'profile.generation',
        'profile.generation is required.'
      )
    );
  }

  if (!Number.isFinite(Number(seed.profile?.generationSort))) {
    errors.push(
      createIssue(
        'error',
        'invalid-generation-sort',
        'profile.generationSort',
        'profile.generationSort must be numeric.'
      )
    );
  }

  if (!Array.isArray(seed.profile?.colors)) {
    errors.push(
      createIssue(
        'error',
        'invalid-profile-colors',
        'profile.colors',
        'profile.colors must be an array.'
      )
    );
  }

  if (!Array.isArray(seed.traits)) {
    errors.push(createIssue('error', 'invalid-traits', 'traits', 'traits must be an array.'));
  }

  if (!Array.isArray(seed.tags)) {
    errors.push(createIssue('error', 'invalid-tags', 'tags', 'tags must be an array.'));
  }

  if (!Array.isArray(seed.penlight?.colors)) {
    errors.push(
      createIssue(
        'error',
        'invalid-penlight-colors',
        'penlight.colors',
        'penlight.colors must be an array.'
      )
    );
  }

  if (!seed.market || typeof seed.market !== 'object') {
    errors.push(
      createIssue(
        'error',
        'missing-market',
        'market',
        'market is required on projected runtime seed.'
      )
    );
  }

  if (!seed.seasonal || typeof seed.seasonal !== 'object') {
    errors.push(
      createIssue(
        'error',
        'missing-seasonal',
        'seasonal',
        'seasonal is required on projected runtime seed.'
      )
    );
  }

  if (!seed.queues || typeof seed.queues !== 'object') {
    errors.push(
      createIssue(
        'error',
        'missing-queues',
        'queues',
        'queues is required on projected runtime seed.'
      )
    );
  }

  const expectedCanonicalKey = normalizeNameKey(seed.profile?.name_ja ?? '');
  if (seed.identity?.canonicalKey !== expectedCanonicalKey) {
    errors.push(
      createIssue(
        'error',
        'canonical-key-mismatch',
        'identity.canonicalKey',
        `identity.canonicalKey should be ${expectedCanonicalKey}.`
      )
    );
  }

  if ((seed.profile?.canonicalKey ?? expectedCanonicalKey) !== expectedCanonicalKey) {
    errors.push(
      createIssue(
        'error',
        'profile-canonical-key-mismatch',
        'profile.canonicalKey',
        `profile.canonicalKey should be ${expectedCanonicalKey}.`
      )
    );
  }

  if ((seed.profile?.officialId ?? null) !== (seed.identity?.officialId ?? null)) {
    errors.push(
      createIssue(
        'error',
        'official-id-mismatch',
        'profile.officialId',
        'profile.officialId must match identity.officialId.'
      )
    );
  }

  if (seed.penlight?.primary && normalizeHexColor(seed.penlight.primary) !== seed.penlight.primary) {
    errors.push(
      createIssue(
        'error',
        'unnormalized-primary-color',
        'penlight.primary',
        `penlight.primary should be normalized to ${normalizeHexColor(seed.penlight.primary)}.`
      )
    );
  }

  (seed.profile?.colors ?? []).forEach((hex, index) => {
    if (normalizeHexColor(hex) !== hex) {
      errors.push(
        createIssue(
          'error',
          'invalid-profile-color',
          `profile.colors.${index}`,
          `profile.colors.${index} is not a normalized hex color.`
        )
      );
    }
  });

  PERSONALITY_AXES.forEach((axis) => {
    const value = seed.personality?.axes?.[axis];
    if (value == null) return;

    if (!Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > 100) {
      errors.push(
        createIssue(
          'error',
          'invalid-personality-axis',
          `personality.axes.${axis}`,
          `Axis ${axis} must be a number between 0 and 100.`
        )
      );
    }
  });

  if (!seed.profile?.officialId) {
    warnings.push(
      createIssue(
        'warning',
        'missing-official-id',
        'profile.officialId',
        'Projected seed has no officialId.'
      )
    );
  }

  if (!seed.market?.segmentAffinity || typeof seed.market.segmentAffinity !== 'object') {
    errors.push(
      createIssue(
        'error',
        'invalid-segment-affinity',
        'market.segmentAffinity',
        'market.segmentAffinity must be an object.'
      )
    );
  }

  if (!Array.isArray(seed.queues?.scheduledJobs)) {
    errors.push(
      createIssue(
        'error',
        'invalid-scheduled-jobs',
        'queues.scheduledJobs',
        'queues.scheduledJobs must be an array.'
      )
    );
  }

  if (!Array.isArray(seed.queues?.scheduledTraining)) {
    errors.push(
      createIssue(
        'error',
        'invalid-scheduled-training',
        'queues.scheduledTraining',
        'queues.scheduledTraining must be an array.'
      )
    );
  }

  if (!Array.isArray(seed.queues?.pendingEvents)) {
    errors.push(
      createIssue(
        'error',
        'invalid-pending-events',
        'queues.pendingEvents',
        'queues.pendingEvents must be an array.'
      )
    );
  }

  if (!seed.profile?.image) {
    warnings.push(
      createIssue(
        'warning',
        'missing-image',
        'profile.image',
        'Projected seed has no image.'
      )
    );
  }

  if (!seed.personality?.mbtiType) {
    warnings.push(
      createIssue(
        'warning',
        'missing-personality',
        'personality.mbtiType',
        'Projected seed has no MBTI personality data.'
      )
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export function validateRuntimeSeed(seed) {
  return validateGameStateMemberSeed(seed);
}

function compareValue(target, code, path, actual, expected, message) {
  if (actual !== expected) {
    target.push(createIssue('error', code, path, message));
  }
}

function compareArray(target, code, path, actual, expected, message) {
  if (!sameStringArray(actual, expected)) {
    target.push(createIssue('error', code, path, message));
  }
}

function compareObject(target, code, path, actual, expected, message) {
  if (!samePlainValue(actual, expected)) {
    target.push(createIssue('error', code, path, message));
  }
}

function compareArrayOfObjects(target, code, path, actual, expected, message) {
  if (!samePlainValue(actual, expected)) {
    target.push(createIssue('error', code, path, message));
  }
}

function createIssue(severity, code, path, message) {
  return {
    severity,
    code,
    path,
    message,
  };
}

function projectShortMember(member) {
  return {
    canonicalKey: member.canonicalKey,
    profileId: member.profile.id,
    officialId: member.identity.officialId,
    name_ja: member.profile.name_ja,
    generation: member.profile.generation,
  };
}

function projectValidationSummary(member, validation) {
  return {
    canonicalKey: member.canonicalKey,
    profileId: member.profile.id,
    officialId: member.identity.officialId,
    name_ja: member.profile.name_ja,
    generation: member.profile.generation,
    errors: validation.errors,
    warnings: validation.warnings,
  };
}

function findDuplicates(entries) {
  const grouped = new Map();

  entries.forEach((entry) => {
    if (!entry.key) return;
    const bucket = grouped.get(entry.key) ?? [];
    bucket.push({
      canonicalKey: entry.canonicalKey,
      name_ja: entry.name_ja,
    });
    grouped.set(entry.key, bucket);
  });

  return [...grouped.entries()]
    .filter(([, bucket]) => bucket.length > 1)
    .map(([key, bucket]) => ({
      key,
      members: bucket,
    }));
}

function countBy(items, selector) {
  return items.reduce((result, item) => {
    const key = selector(item) || 'unknown';
    result[key] = (result[key] ?? 0) + 1;
    return result;
  }, {});
}

function sameStringArray(left, right) {
  if (!Array.isArray(left) || !Array.isArray(right)) return false;
  if (left.length !== right.length) return false;
  return left.every((value, index) => value === right[index]);
}

function samePlainValue(left, right) {
  return JSON.stringify(left ?? null) === JSON.stringify(right ?? null);
}
