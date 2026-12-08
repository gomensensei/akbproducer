import {
  getMember,
  listMembers,
  touchGameState,
} from '../state/gameState.js';

export const CHEMISTRY_MATRIX_ENGINE_VERSION = '0.1.0';
export const COMPETITIVE_RELATION_LABEL = '競合';
export const INFERRED_COMPETITION_THRESHOLD = 58;

const GRAPH_CENTER = 50;
const GRAPH_RADIUS = 42;
const MAX_INFERRED_COMPETITIVE_EDGES = 42;

export const CHEMISTRY_EDGE_KIND = Object.freeze({
  bond: 'bond',
  competitive: 'competitive',
  mentor: 'mentor',
});

export function buildChemistryMatrixSnapshot(gameState, options = {}) {
  const members = listActiveMembers(gameState).map((member) => buildMemberNode(gameState, member));
  const lineup = resolveLineupInput(gameState, options.lineup);
  const edges = buildRelationshipEdges(gameState, {
    includeInferredCompetitive: options.includeInferredCompetitive !== false,
  });
  const graph = buildSpiderGraph(members, edges, lineup);
  const selectedMemberId =
    clean(options.selectedMemberId) ||
    clean(lineup.centerId) ||
    graph.nodes[0]?.id ||
    '';
  const selectedMember = graph.nodes.find((member) => member.id === selectedMemberId) || graph.nodes[0] || null;
  const selectedRelations = selectedMember
    ? buildSelectedRelations(selectedMember.id, graph.edges, graph.nodeMap)
    : emptySelectedRelations();
  const lineupAssessment = evaluateLineupChemistry(gameState, lineup);
  const explicitCompetitiveCount = edges.filter((edge) =>
    edge.kind === CHEMISTRY_EDGE_KIND.competitive && edge.sourceType === 'relations.rivals'
  ).length;

  return {
    version: CHEMISTRY_MATRIX_ENGINE_VERSION,
    competitiveLabel: COMPETITIVE_RELATION_LABEL,
    members: graph.nodes,
    edges: graph.edges,
    selectedMember,
    selectedRelations,
    lineup,
    lineupAssessment,
    summary: {
      memberCount: members.length,
      bondCount: edges.filter((edge) => edge.kind === CHEMISTRY_EDGE_KIND.bond).length,
      competitiveCount: edges.filter((edge) => edge.kind === CHEMISTRY_EDGE_KIND.competitive).length,
      explicitCompetitiveCount,
      inferredCompetitiveCount: edges.filter((edge) =>
        edge.kind === CHEMISTRY_EDGE_KIND.competitive && edge.sourceType === 'mbti'
      ).length,
      mentorCount: edges.filter((edge) => edge.kind === CHEMISTRY_EDGE_KIND.mentor).length,
      wCenterRisk: lineupAssessment.wCenterRisk?.severity ?? 0,
      mentorSynergy: lineupAssessment.mentorSynergy,
      harmonyScore: lineupAssessment.harmonyScore,
    },
    highlights: {
      topBonds: graph.edges
        .filter((edge) => edge.kind === CHEMISTRY_EDGE_KIND.bond)
        .slice()
        .sort((left, right) => right.strength - left.strength)
        .slice(0, 6),
      topCompetitive: graph.edges
        .filter((edge) => edge.kind === CHEMISTRY_EDGE_KIND.competitive)
        .slice()
        .sort((left, right) => right.strength - left.strength)
        .slice(0, 8),
      topMentors: graph.edges
        .filter((edge) => edge.kind === CHEMISTRY_EDGE_KIND.mentor)
        .slice()
        .sort((left, right) => right.strength - left.strength)
        .slice(0, 6),
    },
  };
}

export function evaluateLineupChemistry(gameState, lineupInput = {}) {
  const lineup = resolveLineupInput(gameState, lineupInput);
  const selectedIds = normalizeIds(lineup.senbatsuIds);
  const selectedSet = new Set(selectedIds);
  const frontIds = normalizeIds(lineup.frontIds).filter((memberId) => selectedSet.has(memberId));
  const edges = buildRelationshipEdges(gameState, { includeInferredCompetitive: true });
  const selectedEdges = edges.filter((edge) => selectedSet.has(edge.sourceId) && selectedSet.has(edge.targetId));
  const frontSet = new Set(frontIds);
  const wCenterPair = resolveWCenterPair(lineup, selectedSet);
  const wCenterRisk = evaluateWCenterRisk(gameState, wCenterPair, selectedEdges);
  const mentorPairs = selectedEdges
    .filter((edge) => edge.kind === CHEMISTRY_EDGE_KIND.mentor)
    .sort((left, right) => right.strength - left.strength);
  const bondEdges = selectedEdges.filter((edge) => edge.kind === CHEMISTRY_EDGE_KIND.bond);
  const competitiveEdges = selectedEdges.filter((edge) => edge.kind === CHEMISTRY_EDGE_KIND.competitive);

  const bondSynergy = round2(clamp(
    bondEdges.reduce((sum, edge) => sum + edge.strength * (frontSet.has(edge.sourceId) && frontSet.has(edge.targetId) ? 0.12 : 0.06), 0),
    0,
    26
  ));
  const mentorSynergy = round2(clamp(
    mentorPairs.reduce((sum, edge) => sum + edge.strength * (frontSet.has(edge.sourceId) || frontSet.has(edge.targetId) ? 0.14 : 0.08), 0),
    0,
    30
  ));
  const competitiveTension = round2(clamp(
    competitiveEdges.reduce((sum, edge) => {
      const frontPressure = frontSet.has(edge.sourceId) && frontSet.has(edge.targetId) ? 0.2 : 0.08;
      return sum + edge.strength * frontPressure;
    }, 0),
    0,
    100
  ));
  const backstageRisk = round2(clamp(
    competitiveTension + (wCenterRisk?.severity ?? 0) * 0.42 - mentorSynergy * 0.16 - bondSynergy * 0.1,
    0,
    100
  ));
  const topicSpark = round2(clamp(
    competitiveEdges.reduce((sum, edge) => sum + edge.strength * 0.09, 0) + (wCenterRisk?.severity ?? 0) * 0.36,
    0,
    100
  ));
  const harmonyScore = round2(clamp(50 + bondSynergy + mentorSynergy - backstageRisk * 0.45, 0, 100));
  const performanceBonus = round2(clamp(mentorSynergy * 0.13 + bondSynergy * 0.08 - backstageRisk * 0.06, -10, 12));
  const moralePenalty = round2(clamp(backstageRisk * 0.1, 0, 14));

  return {
    lineup,
    selectedIds,
    frontIds,
    centerId: clean(lineup.centerId),
    wCenterPair,
    wCenterRisk,
    mentorPairs,
    bondEdges: bondEdges.sort((left, right) => right.strength - left.strength),
    competitiveEdges: competitiveEdges.sort((left, right) => right.strength - left.strength),
    bondSynergy,
    mentorSynergy,
    competitiveTension,
    backstageRisk,
    topicSpark,
    harmonyScore,
    performanceBonus,
    moralePenalty,
    notes: buildLineupNotes({
      wCenterRisk,
      mentorPairs,
      bondSynergy,
      backstageRisk,
      topicSpark,
      harmonyScore,
    }),
  };
}

export function applyLineupChemistrySelectionImpact(gameState, project, chemistryEvaluation = null) {
  const evaluation = chemistryEvaluation || evaluateLineupChemistry(gameState, project?.lineup ?? project);
  const delta = {
    moraleDrops: [],
    loyaltyDrops: [],
    confidenceBoosts: [],
    mentorBoosts: [],
    chemistryNotes: [...(evaluation.notes ?? [])],
  };

  const wRisk = evaluation.wCenterRisk;
  if (wRisk?.severity >= 55 && Array.isArray(wRisk.memberIds)) {
    const moraleLoss = Math.round(clamp(3 + wRisk.severity * 0.08, 4, 12));
    const loyaltyLoss = Math.round(clamp(wRisk.severity * 0.035, 2, 6));
    wRisk.memberIds.forEach((memberId) => {
      const member = getMember(gameState, memberId);
      if (!member?.status) return;
      member.status.morale = clamp100(num(member.status.morale, 80) - moraleLoss);
      member.status.loyalty = clamp100(num(member.status.loyalty, 75) - loyaltyLoss);
      member.status.fanPressure = clamp100(num(member.status.fanPressure, 0) + 6);
      if (clean(member.status.currentCondition) === 'fit') {
        member.status.currentCondition = 'backstage_tension';
      }
      delta.moraleDrops.push(memberId);
      delta.loyaltyDrops.push(memberId);
    });
  }

  evaluation.mentorPairs.slice(0, 4).forEach((edge) => {
    const mentor = getMember(gameState, edge.sourceId);
    const mentee = getMember(gameState, edge.targetId);
    if (mentor?.status) {
      mentor.status.morale = clamp100(num(mentor.status.morale, 80) + 2);
      mentor.status.loyalty = clamp100(num(mentor.status.loyalty, 75) + 1);
    }
    if (mentee?.status) {
      mentee.status.morale = clamp100(num(mentee.status.morale, 80) + 3);
      mentee.status.confidence = clamp100(num(mentee.status.confidence, 70) + 4);
      delta.confidenceBoosts.push(edge.targetId);
    }
    delta.mentorBoosts.push({
      mentorId: edge.sourceId,
      menteeId: edge.targetId,
      strength: edge.strength,
    });
  });

  if (project?.metrics) {
    project.metrics.chemistryScore = evaluation.harmonyScore;
    project.metrics.backstageRisk = evaluation.backstageRisk;
    project.metrics.mentorSynergy = evaluation.mentorSynergy;
    project.metrics.topicSpark = evaluation.topicSpark;
    project.metrics.chemistryPerformanceBonus = evaluation.performanceBonus;
  }
  if (project) {
    project.chemistryEvaluation = clonePlain(evaluation);
  }
  if (delta.moraleDrops.length || delta.confidenceBoosts.length) touchGameState(gameState);
  return delta;
}

export function calculateMbtiFriction(memberA, memberB) {
  const typeA = normalizeMbtiType(memberA);
  const typeB = normalizeMbtiType(memberB);
  if (typeA.length < 4 || typeB.length < 4) return 0;

  const weights = [13, 18, 21, 16];
  let score = 0;
  for (let index = 0; index < 4; index += 1) {
    if (typeA[index] !== typeB[index]) score += weights[index];
  }

  const assertiveA = normalizeMbtiSuffix(memberA);
  const assertiveB = normalizeMbtiSuffix(memberB);
  if (assertiveA && assertiveB && assertiveA !== assertiveB) score += 6;
  if (typeA[2] === 'T' && typeB[2] === 'T' && typeA[3] === 'J' && typeB[3] === 'J') score += 6;

  return round2(clamp(score, 0, 100));
}

export function calculateMbtiCooperation(memberA, memberB) {
  const typeA = normalizeMbtiType(memberA);
  const typeB = normalizeMbtiType(memberB);
  if (typeA.length < 4 || typeB.length < 4) return 0;

  let score = 0;
  if (typeA[1] === typeB[1]) score += 20;
  if (typeA[2] === typeB[2]) score += 18;
  if (typeA[3] === typeB[3]) score += 14;
  if (typeA[0] !== typeB[0]) score += 8;
  return round2(clamp(score, 0, 100));
}

function buildRelationshipEdges(gameState, options = {}) {
  const members = listActiveMembers(gameState);
  const memberMap = new Map(members.map((member) => [clean(member.id), member]));
  const edgeMap = new Map();

  members.forEach((member) => {
    const sourceId = clean(member.id);
    Object.entries(member?.relations?.bonds ?? {}).forEach(([targetId, value]) => {
      upsertUndirectedEdge(edgeMap, {
        kind: CHEMISTRY_EDGE_KIND.bond,
        sourceId,
        targetId: clean(targetId),
        strength: relationStrength(value, 60),
        sourceType: 'relations.bonds',
        inferred: false,
      }, memberMap);
    });
    Object.entries(member?.relations?.rivals ?? {}).forEach(([targetId, value]) => {
      upsertUndirectedEdge(edgeMap, {
        kind: CHEMISTRY_EDGE_KIND.competitive,
        sourceId,
        targetId: clean(targetId),
        strength: relationStrength(value, 68),
        sourceType: 'relations.rivals',
        inferred: false,
        label: COMPETITIVE_RELATION_LABEL,
      }, memberMap);
    });
    normalizeIds(member?.relations?.mentors).forEach((mentorId) => {
      upsertDirectedEdge(edgeMap, {
        kind: CHEMISTRY_EDGE_KIND.mentor,
        sourceId: mentorId,
        targetId: sourceId,
        strength: 74,
        sourceType: 'relations.mentors',
        inferred: false,
      }, memberMap);
    });
    normalizeIds(member?.relations?.mentees).forEach((menteeId) => {
      upsertDirectedEdge(edgeMap, {
        kind: CHEMISTRY_EDGE_KIND.mentor,
        sourceId,
        targetId: menteeId,
        strength: 74,
        sourceType: 'relations.mentees',
        inferred: false,
      }, memberMap);
    });
  });

  if (options.includeInferredCompetitive !== false) {
    const inferred = [];
    for (let leftIndex = 0; leftIndex < members.length; leftIndex += 1) {
      for (let rightIndex = leftIndex + 1; rightIndex < members.length; rightIndex += 1) {
        const source = members[leftIndex];
        const target = members[rightIndex];
        const strength = calculateMbtiFriction(source, target);
        if (strength < INFERRED_COMPETITION_THRESHOLD) continue;
        inferred.push({
          kind: CHEMISTRY_EDGE_KIND.competitive,
          sourceId: clean(source.id),
          targetId: clean(target.id),
          strength,
          sourceType: 'mbti',
          inferred: true,
          label: COMPETITIVE_RELATION_LABEL,
        });
      }
    }
    inferred
      .sort((left, right) => right.strength - left.strength)
      .slice(0, MAX_INFERRED_COMPETITIVE_EDGES)
      .forEach((edge) => upsertUndirectedEdge(edgeMap, edge, memberMap));
  }

  return [...edgeMap.values()]
    .map((edge) => ({
      ...edge,
      sourceName: memberName(memberMap.get(edge.sourceId)),
      targetName: memberName(memberMap.get(edge.targetId)),
      label: edge.label || relationKindLabel(edge.kind),
      tone: relationKindTone(edge.kind, edge.strength),
    }))
    .sort((left, right) => edgeSortValue(right) - edgeSortValue(left));
}

function buildSpiderGraph(members, edges, lineup = {}) {
  const selectedSet = new Set(normalizeIds(lineup.senbatsuIds));
  const frontSet = new Set(normalizeIds(lineup.frontIds));
  const count = Math.max(1, members.length);
  const nodes = members.map((member, index) => {
    const angle = count === 1 ? -Math.PI / 2 : (Math.PI * 2 * index) / count - Math.PI / 2;
    const radius = GRAPH_RADIUS * (frontSet.has(member.id) ? 0.86 : selectedSet.has(member.id) ? 0.94 : 1);
    return {
      ...member,
      x: round2(GRAPH_CENTER + Math.cos(angle) * radius),
      y: round2(GRAPH_CENTER + Math.sin(angle) * radius),
      isLineup: selectedSet.has(member.id),
      isFront: frontSet.has(member.id),
      isCenter: clean(lineup.centerId) === member.id,
    };
  });
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  return {
    nodes,
    nodeMap,
    edges: edges
      .filter((edge) => nodeMap.has(edge.sourceId) && nodeMap.has(edge.targetId))
      .map((edge) => ({
        ...edge,
        source: pickNodePoint(nodeMap.get(edge.sourceId)),
        target: pickNodePoint(nodeMap.get(edge.targetId)),
        isLineupEdge: selectedSet.has(edge.sourceId) && selectedSet.has(edge.targetId),
      })),
  };
}

function buildMemberNode(gameState, member) {
  const currentProject = gameState?.singles?.currentProject ?? null;
  const lineup = resolveLineupInput(gameState, currentProject?.lineup ?? {});
  const selectedSet = new Set(lineup.senbatsuIds);
  const frontSet = new Set(lineup.frontIds);
  return {
    id: clean(member.id),
    name: memberName(member),
    generation: clean(member.profile?.generation) || clean(member.profile?.generationLabel),
    mbtiType: normalizeMbtiType(member) || '未設定',
    mbtiSuffix: normalizeMbtiSuffix(member),
    mbtiLabel: clean(member.personality?.mbtiLabel || member.personality?.title),
    role: clean(lineup.centerId) === clean(member.id)
      ? 'center'
      : frontSet.has(clean(member.id))
        ? 'front'
        : selectedSet.has(clean(member.id))
          ? 'senbatsu'
          : 'roster',
    morale: round1(num(member.status?.morale, 80)),
    loyalty: round1(num(member.status?.loyalty, 75)),
    confidence: round1(num(member.status?.confidence, 70)),
    ambition: round1(num(member.attributes?.ambition, 10)),
    bondsCount: Object.keys(member?.relations?.bonds ?? {}).length,
    competitiveCount: Object.keys(member?.relations?.rivals ?? {}).length,
    mentorCount: normalizeIds(member?.relations?.mentors).length,
    menteeCount: normalizeIds(member?.relations?.mentees).length,
  };
}

function buildSelectedRelations(memberId, edges, nodeMap) {
  const related = edges
    .filter((edge) => edge.sourceId === memberId || edge.targetId === memberId)
    .map((edge) => {
      const otherId = edge.sourceId === memberId ? edge.targetId : edge.sourceId;
      return {
        ...edge,
        otherId,
        otherName: nodeMap.get(otherId)?.name || otherId,
        directionLabel: edge.kind === CHEMISTRY_EDGE_KIND.mentor
          ? edge.sourceId === memberId ? '導師 -> 徒弟' : '導師線'
          : relationKindLabel(edge.kind),
      };
    })
    .sort((left, right) => right.strength - left.strength);
  return {
    bonds: related.filter((edge) => edge.kind === CHEMISTRY_EDGE_KIND.bond),
    competitive: related.filter((edge) => edge.kind === CHEMISTRY_EDGE_KIND.competitive),
    mentors: related.filter((edge) => edge.kind === CHEMISTRY_EDGE_KIND.mentor),
  };
}

function evaluateWCenterRisk(gameState, pairIds = [], selectedEdges = []) {
  const pair = normalizeIds(pairIds).slice(0, 2);
  if (pair.length < 2) return null;
  const existing = selectedEdges.find((edge) =>
    edge.kind === CHEMISTRY_EDGE_KIND.competitive &&
    samePair(edge.sourceId, edge.targetId, pair[0], pair[1])
  );
  const source = getMember(gameState, pair[0]);
  const target = getMember(gameState, pair[1]);
  const mbtiStrength = source && target ? calculateMbtiFriction(source, target) : 0;
  const severity = round2(Math.max(existing?.strength ?? 0, mbtiStrength));
  if (severity < INFERRED_COMPETITION_THRESHOLD) return {
    memberIds: pair,
    severity,
    tone: 'stable',
    topicBonus: round2(severity * 0.12),
    moralePenalty: 0,
    sourceType: existing?.sourceType || 'mbti',
  };
  return {
    memberIds: pair,
    memberNames: pair.map((memberId) => memberName(getMember(gameState, memberId)) || memberId),
    severity,
    tone: severity >= 78 ? 'danger' : 'warning',
    topicBonus: round2(severity * 0.36),
    moralePenalty: round2(clamp(severity * 0.1, 4, 12)),
    sourceType: existing?.sourceType || 'mbti',
  };
}

function resolveWCenterPair(lineup, selectedSet) {
  const centerId = clean(lineup.centerId);
  const frontIds = normalizeIds(lineup.frontIds).filter((memberId) => selectedSet.has(memberId));
  if (centerId && selectedSet.has(centerId)) {
    const partner = frontIds.find((memberId) => memberId !== centerId);
    return partner ? [centerId, partner] : [];
  }
  return frontIds.slice(0, 2);
}

function buildLineupNotes(summary) {
  const notes = [];
  if (summary.wCenterRisk?.severity >= 78) {
    notes.push(`雙中心競合火花過強，話題性高但後台風險會拉高。`);
  } else if (summary.wCenterRisk?.severity >= INFERRED_COMPETITION_THRESHOLD) {
    notes.push(`雙中心有競合張力，可製造話題，但需要職員穩住士氣。`);
  }
  if ((summary.mentorPairs?.length ?? 0) > 0) {
    notes.push(`導師與徒弟同台，可觸發連攜加成。`);
  }
  if (summary.bondSynergy >= 16) {
    notes.push(`羈絆線密度高，隊形較容易磨合。`);
  }
  if (summary.backstageRisk >= 55) {
    notes.push(`後台爭執風險偏高，排陣不應只看能力值。`);
  }
  if (summary.topicSpark >= 45) {
    notes.push(`競合帶來話題性，宣傳可放大但要付士氣成本。`);
  }
  if (!notes.length && summary.harmonyScore >= 55) {
    notes.push(`目前隊形關係穩定，可以放心作為主線編成。`);
  }
  return notes;
}

function resolveLineupInput(gameState, lineupInput = {}) {
  const currentProject = gameState?.singles?.currentProject ?? {};
  const project = lineupInput?.lineup ? lineupInput : null;
  const lineup = project?.lineup ?? (
    lineupInput?.senbatsuIds || lineupInput?.selectedMemberIds || lineupInput?.centerId || lineupInput?.frontIds
      ? lineupInput
      : currentProject?.lineup ?? {}
  );
  const senbatsuIds = normalizeIds(
    lineup.senbatsuIds ??
    lineup.selectedMemberIds ??
    project?.senbatsuIds ??
    project?.selectedMemberIds
  );
  const centerId = clean(lineup.centerId ?? project?.centerId);
  const frontIds = normalizeIds(lineup.frontIds ?? project?.frontIds);
  return {
    centerId,
    frontIds: frontIds.length ? frontIds : centerId ? [centerId] : [],
    senbatsuIds: senbatsuIds.length ? senbatsuIds : uniqueIds([centerId, ...frontIds]),
  };
}

function listActiveMembers(gameState) {
  return listMembers(gameState).filter((member) => clean(member?.profile?.status) !== 'graduated');
}

function upsertUndirectedEdge(edgeMap, edge, memberMap) {
  if (!memberMap.has(edge.sourceId) || !memberMap.has(edge.targetId) || edge.sourceId === edge.targetId) return;
  const [left, right] = [edge.sourceId, edge.targetId].sort();
  const key = `${edge.kind}:${left}:${right}`;
  const existing = edgeMap.get(key);
  const next = {
    ...edge,
    sourceId: left,
    targetId: right,
    strength: round2(clamp(edge.strength, 0, 100)),
  };
  if (!existing || next.strength > existing.strength || existing.inferred) {
    edgeMap.set(key, {
      ...existing,
      ...next,
      inferred: existing ? Boolean(existing.inferred && next.inferred) : Boolean(next.inferred),
    });
  }
}

function upsertDirectedEdge(edgeMap, edge, memberMap) {
  if (!memberMap.has(edge.sourceId) || !memberMap.has(edge.targetId) || edge.sourceId === edge.targetId) return;
  const key = `${edge.kind}:${edge.sourceId}:${edge.targetId}`;
  const existing = edgeMap.get(key);
  const next = {
    ...edge,
    strength: round2(clamp(edge.strength, 0, 100)),
  };
  if (!existing || next.strength > existing.strength) edgeMap.set(key, next);
}

function relationStrength(value, fallback = 60) {
  if (typeof value === 'number') return round2(clamp(value, 0, 100));
  if (typeof value === 'boolean') return value ? fallback : 0;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? round2(clamp(parsed, 0, 100)) : fallback;
  }
  if (value && typeof value === 'object') {
    return round2(clamp(
      num(value.strength, value.score, value.value, value.intensity, value.level, fallback),
      0,
      100
    ));
  }
  return fallback;
}

function relationKindLabel(kind) {
  if (kind === CHEMISTRY_EDGE_KIND.bond) return '羈絆';
  if (kind === CHEMISTRY_EDGE_KIND.mentor) return '導師線';
  return COMPETITIVE_RELATION_LABEL;
}

function relationKindTone(kind, strength) {
  if (kind === CHEMISTRY_EDGE_KIND.bond) return strength >= 75 ? 'bond-strong' : 'bond';
  if (kind === CHEMISTRY_EDGE_KIND.mentor) return 'mentor';
  return strength >= 78 ? 'competitive-danger' : 'competitive';
}

function edgeSortValue(edge) {
  const kindBias = edge.kind === CHEMISTRY_EDGE_KIND.competitive ? 18 : edge.kind === CHEMISTRY_EDGE_KIND.mentor ? 8 : 0;
  return edge.strength + kindBias + (edge.isLineupEdge ? 20 : 0);
}

function normalizeMbtiType(member) {
  return clean(member?.personality?.mbtiType || member?.personality?.mbtiLabel)
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 4);
}

function normalizeMbtiSuffix(member) {
  return clean(member?.personality?.mbtiSuffix).toUpperCase().slice(0, 1);
}

function memberName(member) {
  return clean(
    member?.profile?.name_ja ||
    member?.profile?.name ||
    member?.profile?.nickname ||
    member?.id
  );
}

function pickNodePoint(node) {
  return {
    id: node.id,
    x: node.x,
    y: node.y,
    name: node.name,
  };
}

function samePair(leftA, rightA, leftB, rightB) {
  const first = [clean(leftA), clean(rightA)].sort().join('|');
  const second = [clean(leftB), clean(rightB)].sort().join('|');
  return first === second;
}

function emptySelectedRelations() {
  return { bonds: [], competitive: [], mentors: [] };
}

function normalizeIds(values = []) {
  if (!Array.isArray(values)) return clean(values) ? [clean(values)] : [];
  return uniqueIds(values);
}

function uniqueIds(values = []) {
  return [...new Set(values.map((value) => clean(value)).filter(Boolean))];
}

function clonePlain(value) {
  if (value == null) return value;
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function round1(value) {
  return Math.round(num(value, 0) * 10) / 10;
}

function round2(value) {
  return Math.round(num(value, 0) * 100) / 100;
}

function clamp100(value) {
  return clamp(value, 0, 100);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, num(value, min)));
}

function num(...values) {
  for (const value of values) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function clean(value) {
  return value == null ? '' : String(value).trim();
}

export default {
  CHEMISTRY_MATRIX_ENGINE_VERSION,
  COMPETITIVE_RELATION_LABEL,
  CHEMISTRY_EDGE_KIND,
  buildChemistryMatrixSnapshot,
  evaluateLineupChemistry,
  applyLineupChemistrySelectionImpact,
  calculateMbtiFriction,
  calculateMbtiCooperation,
};
