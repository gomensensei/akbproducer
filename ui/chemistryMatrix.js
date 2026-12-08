import {
  buildChemistryMatrixSnapshot,
  COMPETITIVE_RELATION_LABEL,
} from '../engine/chemistryMatrixEngine.js';

export const CHEMISTRY_MATRIX_UI_VERSION = '0.1.0';

const STYLE_ID = 'akb-chemistry-matrix-css';

export function ensureChemistryMatrixStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing) return existing;

  const link = documentRef.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./chemistryMatrix.css', import.meta.url).href;
  documentRef.head.appendChild(link);
  return link;
}

export function createChemistryMatrix(options = {}) {
  const target = resolveElement(options.target ?? options.root, options.documentRef);
  if (!target) throw new Error('createChemistryMatrix() requires a valid target/root element.');

  if (options.autoInjectStyles !== false) {
    ensureChemistryMatrixStyles(target.ownerDocument ?? globalThis.document);
  }

  const state = {
    target,
    root: (target.ownerDocument ?? globalThis.document).createElement('section'),
    gameState: options.gameState ?? null,
    selectedMemberId: clean(options.initialSelectedMemberId),
    filter: clean(options.initialFilter) || 'lineup',
    callbacks: {
      onNavigate: options.onNavigate,
    },
  };

  state.root.className = 'chemistry-matrix-root';
  state.root.dataset.uiModule = 'chemistry-matrix';
  state.target.replaceChildren(state.root);
  state.root.addEventListener('click', onClick);
  render();

  return {
    version: CHEMISTRY_MATRIX_UI_VERSION,
    root: state.root,
    update(nextGameState = state.gameState, nextOptions = {}) {
      state.gameState = nextGameState;
      if (nextOptions.initialSelectedMemberId != null) {
        state.selectedMemberId = clean(nextOptions.initialSelectedMemberId);
      }
      if (nextOptions.initialFilter != null) state.filter = clean(nextOptions.initialFilter) || 'lineup';
      state.callbacks = {
        ...state.callbacks,
        onNavigate: nextOptions.onNavigate ?? state.callbacks.onNavigate,
      };
      render();
      return this;
    },
    destroy() {
      state.root.removeEventListener('click', onClick);
      state.root.replaceChildren();
    },
  };

  function onClick(event) {
    const trigger = event.target.closest?.('[data-action]');
    if (!trigger || !state.root.contains(trigger)) return;

    const action = clean(trigger.dataset.action);
    if (action === 'select-member') {
      state.selectedMemberId = clean(trigger.dataset.memberId);
      render();
      return;
    }
    if (action === 'set-filter') {
      state.filter = clean(trigger.dataset.filter) || 'lineup';
      render();
      return;
    }
    if (action === 'open-selection') {
      state.callbacks.onNavigate?.('selection', { tab: 'selection' });
      return;
    }
    if (action === 'open-members') {
      state.callbacks.onNavigate?.('members', { tab: 'members' });
    }
  }

  function render() {
    if (!state.gameState) {
      state.root.innerHTML = `
        <div class="chemistry-matrix__empty">
          <strong>尚未載入營運資料。</strong>
          <p>載入成員與關係資料後，這裡會顯示派系雷達。</p>
        </div>
      `;
      return;
    }

    const snapshot = buildChemistryMatrixSnapshot(state.gameState, {
      selectedMemberId: state.selectedMemberId,
    });
    if (!snapshot.members.some((member) => member.id === state.selectedMemberId)) {
      state.selectedMemberId = snapshot.selectedMember?.id || '';
    }
    const selected = snapshot.members.find((member) => member.id === state.selectedMemberId) || snapshot.selectedMember;
    const visibleEdges = filterEdges(snapshot.edges, state.filter).slice(0, 96);
    const assessment = snapshot.lineupAssessment;

    state.root.innerHTML = `
      <article class="chemistry-matrix">
        <section class="chemistry-matrix__hero">
          <div>
            <span class="chemistry-matrix__eyebrow">關係雷達 / 派系網</span>
            <h2>人際關係與派系雷達</h2>
            <p>把羈絆、${COMPETITIVE_RELATION_LABEL}、導師線與性格合作風險攤開。排陣不再只看能力值，雙中心火花與後台穩定都要一起評估。</p>
          </div>
          <div class="chemistry-matrix__hero-grid">
            ${renderStat('羈絆線', String(snapshot.summary.bondCount), '羈絆數')}
            ${renderStat(COMPETITIVE_RELATION_LABEL, String(snapshot.summary.competitiveCount), `${snapshot.summary.inferredCompetitiveCount} 條由性格推導`)}
            ${renderStat('導師線', String(snapshot.summary.mentorCount), '導師與後輩')}
            ${renderStat('雙中心風險', formatScore(snapshot.summary.wCenterRisk), riskNote(snapshot.summary.wCenterRisk))}
          </div>
        </section>

        <section class="chemistry-matrix__toolbar">
          <div>
            <strong>蜘蛛網顯示</strong>
            <span>目前用詞採用「${COMPETITIVE_RELATION_LABEL}」，用來提醒排陣時需要管理的火花。</span>
          </div>
          <div class="chemistry-matrix__filter-row">
            ${renderFilterButton('lineup', '只看本單')}
            ${renderFilterButton('risks', `${COMPETITIVE_RELATION_LABEL}風險`)}
            ${renderFilterButton('all', '全部關係')}
          </div>
        </section>

        <section class="chemistry-matrix__layout">
          <main class="chemistry-matrix__graph-panel">
            ${renderGraph(snapshot, visibleEdges, selected)}
          </main>

          <aside class="chemistry-matrix__panel">
            ${renderLineupAssessment(assessment)}
            ${renderSelectedMember(selected, snapshot.selectedRelations)}
          </aside>
        </section>

        <section class="chemistry-matrix__bottom-grid">
          ${renderHighlightPanel('強羈絆', snapshot.highlights.topBonds, 'bonds')}
          ${renderHighlightPanel(COMPETITIVE_RELATION_LABEL, snapshot.highlights.topCompetitive, 'competitive')}
          ${renderHighlightPanel('導師連攜', snapshot.highlights.topMentors, 'mentor')}
        </section>
      </article>
    `;
  }

  function renderFilterButton(filter, label) {
    return `
      <button
        type="button"
        class="${state.filter === filter ? 'is-active' : ''}"
        data-action="set-filter"
        data-filter="${escapeHtml(filter)}"
      >
        ${escapeHtml(label)}
      </button>
    `;
  }
}

function renderGraph(snapshot, edges, selected) {
  const nodeMap = new Map(snapshot.members.map((member) => [member.id, member]));
  return `
    <div class="chemistry-matrix__graph-head">
      <div>
        <span class="chemistry-matrix__eyebrow">蜘蛛網</span>
        <h3>派系蜘蛛網</h3>
      </div>
      <div class="chemistry-matrix__legend">
        <span data-kind="bond">羈絆</span>
        <span data-kind="competitive">${COMPETITIVE_RELATION_LABEL}</span>
        <span data-kind="mentor">導師</span>
      </div>
    </div>
    <svg class="chemistry-matrix__svg" viewBox="0 0 100 100" role="img" aria-label="成員關係蜘蛛網">
      ${renderRadarGrid()}
      ${edges.map((edge) => renderEdge(edge, nodeMap)).join('')}
      ${snapshot.members.map((member) => renderNode(member, selected?.id)).join('')}
    </svg>
    <div class="chemistry-matrix__graph-copy">
      <strong>${escapeHtml(snapshot.lineupAssessment.notes?.[0] || '目前關係網穩定。')}</strong>
      <p>線條愈粗代表影響愈強；${COMPETITIVE_RELATION_LABEL}不是負面定論，而是排陣時需要管理的火花。</p>
    </div>
  `;
}

function renderRadarGrid() {
  const rings = [42, 31, 20, 9];
  const spokes = Array.from({ length: 12 }, (_, index) => {
    const angle = (Math.PI * 2 * index) / 12 - Math.PI / 2;
    const x = 50 + Math.cos(angle) * 44;
    const y = 50 + Math.sin(angle) * 44;
    return `<line class="chemistry-matrix__spoke" x1="50" y1="50" x2="${round2(x)}" y2="${round2(y)}"></line>`;
  }).join('');
  return `
    <circle class="chemistry-matrix__core-ring" cx="50" cy="50" r="46"></circle>
    ${rings.map((ring) => `<circle class="chemistry-matrix__ring" cx="50" cy="50" r="${ring}"></circle>`).join('')}
    ${spokes}
  `;
}

function renderEdge(edge, nodeMap) {
  const source = nodeMap.get(edge.sourceId);
  const target = nodeMap.get(edge.targetId);
  if (!source || !target) return '';
  const width = round2(0.18 + Math.max(0, edge.strength) / 100 * 0.8);
  return `
    <line
      class="chemistry-matrix__edge is-${escapeHtml(edge.kind)} ${edge.isLineupEdge ? 'is-lineup' : ''}"
      x1="${source.x}"
      y1="${source.y}"
      x2="${target.x}"
      y2="${target.y}"
      style="--edge-strength:${Math.max(0.18, edge.strength / 100)};--edge-width:${width};"
    >
      <title>${escapeHtml(edge.sourceName)} -> ${escapeHtml(edge.targetName)} / ${escapeHtml(edge.label)} ${formatScore(edge.strength)}</title>
    </line>
  `;
}

function renderNode(member, selectedId) {
  return `
    <g
      class="chemistry-matrix__node ${member.id === selectedId ? 'is-selected' : ''} ${member.isLineup ? 'is-lineup' : ''} ${member.isCenter ? 'is-center' : ''}"
      data-action="select-member"
      data-member-id="${escapeHtml(member.id)}"
      tabindex="0"
      role="button"
      transform="translate(${member.x} ${member.y})"
    >
      <circle r="${member.isCenter ? '2.9' : member.isFront ? '2.35' : '1.9'}"></circle>
      <text y="-3.4">${escapeHtml(shortName(member.name))}</text>
      <title>${escapeHtml(member.name)} / ${escapeHtml(member.mbtiLabel || '性格未設定')} / ${escapeHtml(roleLabel(member.role))}</title>
    </g>
  `;
}

function renderLineupAssessment(assessment) {
  const risk = assessment.wCenterRisk;
  const pairNames = risk?.memberNames?.length ? risk.memberNames.join(' 與 ') : '未形成雙中心';
  return `
    <section class="chemistry-matrix__assessment is-${escapeHtml(risk?.tone || 'stable')}">
      <div class="chemistry-matrix__section-head">
        <div>
          <span class="chemistry-matrix__eyebrow">排陣化學反應</span>
          <h3>排陣化學反應</h3>
        </div>
        <span>${formatScore(assessment.harmonyScore)}</span>
      </div>
      <div class="chemistry-matrix__mini-grid">
        ${renderMiniStat('後台風險', formatScore(assessment.backstageRisk), riskNote(assessment.backstageRisk))}
        ${renderMiniStat('話題火花', formatScore(assessment.topicSpark), `${COMPETITIVE_RELATION_LABEL}可帶曝光`)}
        ${renderMiniStat('導師連攜', formatScore(assessment.mentorSynergy), `${assessment.mentorPairs.length} 組`)}
        ${renderMiniStat('表現修正', signedScore(assessment.performanceBonus), '加成或拖累')}
      </div>
      <div class="chemistry-matrix__wcenter">
        <strong>雙中心檢查：${escapeHtml(pairNames)}</strong>
        <p>${escapeHtml(describeWCenterRisk(risk))}</p>
      </div>
      <div class="chemistry-matrix__note-list">
        ${(assessment.notes ?? []).map((note) => `<p>${escapeHtml(note)}</p>`).join('') || '<p>暫時未有明顯風險。</p>'}
      </div>
      <div class="chemistry-matrix__shortcut-row">
        <button type="button" data-action="open-selection">回單曲工作室調陣</button>
        <button type="button" data-action="open-members">查看成員名鑑</button>
      </div>
    </section>
  `;
}

function renderSelectedMember(member, relations) {
  if (!member) {
    return `
      <section class="chemistry-matrix__selected">
        <strong>未有成員資料。</strong>
        <p>載入 roster 後會顯示個別羈絆與競合線。</p>
      </section>
    `;
  }

  return `
    <section class="chemistry-matrix__selected">
      <div class="chemistry-matrix__section-head">
        <div>
          <span class="chemistry-matrix__eyebrow">已選成員</span>
          <h3>${escapeHtml(member.name)}</h3>
        </div>
        <span>${escapeHtml(member.mbtiLabel || '性格未設定')}</span>
      </div>
      <div class="chemistry-matrix__mini-grid">
        ${renderMiniStat('士氣', formatScore(member.morale), roleLabel(member.role))}
        ${renderMiniStat('忠誠', formatScore(member.loyalty), '關係破裂會下跌')}
        ${renderMiniStat('羈絆', String(relations.bonds.length), '正向磨合')}
        ${renderMiniStat(COMPETITIVE_RELATION_LABEL, String(relations.competitive.length), '話題與風險')}
      </div>
      ${renderRelationStack('羈絆', relations.bonds)}
      ${renderRelationStack(COMPETITIVE_RELATION_LABEL, relations.competitive)}
      ${renderRelationStack('導師線', relations.mentors)}
    </section>
  `;
}

function renderHighlightPanel(title, edges, tone) {
  return `
    <section class="chemistry-matrix__highlight is-${escapeHtml(tone)}">
      <h3>${escapeHtml(title)}</h3>
      <div class="chemistry-matrix__relation-stack">
        ${edges.length ? edges.map(renderRelationRow).join('') : '<p class="chemistry-matrix__muted">暫時未有資料。</p>'}
      </div>
    </section>
  `;
}

function renderRelationStack(title, edges) {
  return `
    <div class="chemistry-matrix__relation-block">
      <h4>${escapeHtml(title)}</h4>
      <div class="chemistry-matrix__relation-stack">
        ${edges.length ? edges.slice(0, 5).map(renderRelationRow).join('') : '<p class="chemistry-matrix__muted">未有明顯連線。</p>'}
      </div>
    </div>
  `;
}

function renderRelationRow(edge) {
  const title = edge.otherName
    ? edge.otherName
    : `${edge.sourceName || edge.sourceId} x ${edge.targetName || edge.targetId}`;
  const source = edge.inferred ? '性格推導' : edge.sourceType;
  return `
    <article class="chemistry-matrix__relation-row is-${escapeHtml(edge.kind)}">
      <div>
        <strong>${escapeHtml(title)}</strong>
        <p>${escapeHtml(edge.label || edge.directionLabel || '')} / ${escapeHtml(source || '')}</p>
      </div>
      <span>${formatScore(edge.strength)}</span>
    </article>
  `;
}

function renderStat(label, value, note) {
  return `
    <div class="chemistry-matrix__stat">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      <small>${escapeHtml(note)}</small>
    </div>
  `;
}

function renderMiniStat(label, value, note) {
  return `
    <div class="chemistry-matrix__mini-stat">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      <small>${escapeHtml(note)}</small>
    </div>
  `;
}

function filterEdges(edges, filter) {
  const key = clean(filter) || 'lineup';
  if (key === 'all') return edges;
  if (key === 'risks') {
    return edges.filter((edge) => edge.kind === 'competitive' || (edge.isLineupEdge && edge.strength >= 64));
  }
  return edges.filter((edge) => edge.isLineupEdge);
}

function describeWCenterRisk(risk) {
  if (!risk) return '未有足夠前排資料形成雙中心檢查。';
  if (risk.severity >= 78) return `${COMPETITIVE_RELATION_LABEL}火花極強，會帶來話題性，但後台爭執與士氣扣減都很明顯。`;
  if (risk.severity >= 58) return `有${COMPETITIVE_RELATION_LABEL}張力，適合用作宣傳焦點，但要配 staff 或導師線降溫。`;
  return '雙中心關係穩定，暫時未見明顯後台風險。';
}

function riskNote(score) {
  const value = num(score, 0);
  if (value >= 75) return '高風險';
  if (value >= 50) return '需要管理';
  if (value > 0) return '可控';
  return '暫無';
}

function roleLabel(role) {
  const key = clean(role);
  if (key === 'center') return '中心位';
  if (key === 'front') return '前排';
  if (key === 'senbatsu') return '選拔';
  return '名冊';
}

function shortName(value) {
  const text = clean(value);
  if (text.length <= 4) return text;
  return text.slice(0, 4);
}

function formatScore(value) {
  return String(Math.round(num(value, 0)));
}

function signedScore(value) {
  const amount = Math.round(num(value, 0));
  return `${amount > 0 ? '+' : ''}${amount}`;
}

function round2(value) {
  return Math.round(num(value, 0) * 100) / 100;
}

function num(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clean(value) {
  return value == null ? '' : String(value).trim();
}

function resolveElement(value, documentRef = globalThis.document) {
  if (!value) return null;
  if (typeof value === 'string') return documentRef?.querySelector?.(value) ?? null;
  return value;
}

function escapeHtml(value) {
  return clean(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export default {
  CHEMISTRY_MATRIX_UI_VERSION,
  ensureChemistryMatrixStyles,
  createChemistryMatrix,
};
