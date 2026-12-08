import {
  approveGraduation,
  buildRecruitGraduationOverview,
  GRADUATION_STYLE,
  persuadeGraduationRiskMember,
  recruitCandidate,
  scanRecruitCandidates,
  SCAN_PROFILE,
} from '../engine/recruitGraduationEngine.js';

export const RECRUIT_GRADUATION_UI_VERSION = '0.1.0';

const STYLE_ID = 'akb-recruit-graduation-css';
const DEFAULT_SCAN_PROFILE = 'national';

export function ensureRecruitGraduationStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing) return existing;

  const link = documentRef.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./recruitGraduation.css', import.meta.url).href;
  documentRef.head.appendChild(link);
  return link;
}

export function createRecruitGraduation(options = {}) {
  const target = resolveElement(options.target ?? options.root, options.documentRef);
  if (!target) throw new Error('createRecruitGraduation() requires a valid target/root element.');

  if (options.autoInjectStyles !== false) {
    ensureRecruitGraduationStyles(target.ownerDocument ?? globalThis.document);
  }

  const state = {
    target,
    root: (target.ownerDocument ?? globalThis.document).createElement('section'),
    gameState: options.gameState ?? null,
    selectedCandidateId: clean(options.initialSelectedCandidateId),
    selectedMemberId: clean(options.initialSelectedMemberId),
    scanProfile: clean(options.initialScanProfile) || DEFAULT_SCAN_PROFILE,
    message: clean(options.initialMessage),
    callbacks: {
      onStateMutated: options.onStateMutated,
      onNavigate: options.onNavigate,
    },
  };

  state.root.className = 'recruit-graduation-root';
  state.root.dataset.uiModule = 'recruit-graduation';
  state.target.replaceChildren(state.root);
  state.root.addEventListener('click', onClick);
  state.root.addEventListener('change', onChange);
  render();

  return {
    version: RECRUIT_GRADUATION_UI_VERSION,
    root: state.root,
    update(nextGameState = state.gameState, nextOptions = {}) {
      state.gameState = nextGameState;
      if (nextOptions.initialSelectedCandidateId != null) state.selectedCandidateId = clean(nextOptions.initialSelectedCandidateId);
      if (nextOptions.initialSelectedMemberId != null) state.selectedMemberId = clean(nextOptions.initialSelectedMemberId);
      if (nextOptions.initialScanProfile != null) state.scanProfile = clean(nextOptions.initialScanProfile) || DEFAULT_SCAN_PROFILE;
      if (nextOptions.initialMessage != null) state.message = clean(nextOptions.initialMessage);
      state.callbacks = {
        ...state.callbacks,
        onStateMutated: nextOptions.onStateMutated ?? state.callbacks.onStateMutated,
        onNavigate: nextOptions.onNavigate ?? state.callbacks.onNavigate,
      };
      render();
      return this;
    },
    destroy() {
      state.root.removeEventListener('click', onClick);
      state.root.removeEventListener('change', onChange);
      state.root.replaceChildren();
    },
  };

  function onClick(event) {
    const trigger = event.target.closest?.('[data-action]');
    if (!trigger || !state.root.contains(trigger) || !state.gameState) return;

    const action = clean(trigger.dataset.action);
    const candidateId = clean(trigger.dataset.candidateId);
    const memberId = clean(trigger.dataset.memberId);

    if (action === 'select-candidate') {
      state.selectedCandidateId = candidateId;
      render();
      return;
    }

    if (action === 'select-risk-member') {
      state.selectedMemberId = memberId;
      render();
      return;
    }

    if (action === 'scan') {
      const result = scanRecruitCandidates(state.gameState, { profileKey: state.scanProfile });
      if (!result.ok) {
        announce(`資金不足，仲差 ${formatCurrency(num(result.requiredFunds, 0) - num(result.availableFunds, 0))} 先可以掃描。`);
        return;
      }
      state.selectedCandidateId = result.candidates[0]?.id || state.selectedCandidateId;
      announce(`${result.profile.label} 完成，發現 ${result.candidates.length} 位候選研究生。`, {
        reason: 'recruit-scan',
        candidateIds: result.candidates.map((item) => item.id),
      });
      return;
    }

    if (action === 'recruit' && candidateId) {
      const result = recruitCandidate(state.gameState, candidateId);
      if (!result.ok) {
        if (result.reason === 'insufficient-funds') {
          announce(`資金不足，仲差 ${formatCurrency(num(result.requiredFunds, 0) - num(result.availableFunds, 0))} 先可以招募。`);
          return;
        }
        announce('招募失敗，候選人可能已經入隊或不存在。');
        return;
      }
      state.selectedMemberId = result.member.id;
      announce(`${result.candidate.name} 已加入研究生 roster，簽約成本 ${formatCurrency(Math.abs(result.fundsDelta))}。`, {
        reason: 'candidate-recruited',
        memberId: result.member.id,
        candidateId,
      });
      return;
    }

    if (action === 'persuade' && memberId) {
      const result = persuadeGraduationRiskMember(state.gameState, memberId);
      if (!result.ok) {
        announce(result.reason === 'cannot-persuade' ? '呢位成員合約上無法勸留。' : '勸留檢定失敗：找不到可處理成員。');
        return;
      }
      announce(
        `${result.memberName} 勸留${result.success ? '成功' : '失敗'}：擲骰 ${result.dieRoll}，總值 ${result.total} / 難度 ${result.difficulty}。`,
        {
          reason: 'graduation-persuasion',
          memberId,
          success: result.success,
        }
      );
      return;
    }

    if ((action === 'graduate-warm' || action === 'graduate-exploit') && memberId) {
      const style = action === 'graduate-exploit' ? GRADUATION_STYLE.exploit : GRADUATION_STYLE.warm;
      const result = approveGraduation(state.gameState, memberId, { style });
      if (!result.ok) {
        announce('畢業處理失敗：找不到可畢業成員。');
        return;
      }
      state.selectedMemberId = '';
      announce(
        `${result.memberName} 已批准畢業，收入 ${formatCurrency(result.revenue)}${style === GRADUATION_STYLE.exploit ? `，永久 fan trust penalty +${result.permanentFanTrustPenalty}` : '。'}`,
        {
          reason: 'graduation-approved',
          memberId,
          style,
        }
      );
    }
  }

  function onChange(event) {
    const targetRef = event.target;
    if (!targetRef) return;
    if (targetRef.name === 'scanProfile') {
      state.scanProfile = clean(targetRef.value) || DEFAULT_SCAN_PROFILE;
      render();
    }
  }

  function announce(message, detail = {}) {
    state.message = clean(message);
    state.callbacks.onStateMutated?.(state.gameState, {
      reason: detail.reason || 'recruit-graduation-mutated',
      message: state.message,
      ...detail,
    });
    render();
  }

  function render() {
    const snapshot = buildSnapshot(state.gameState, state);
    state.root.innerHTML = `
      <div class="recruit-graduation">
        <section class="recruit-graduation__hero apple-glass-3d hover-glow">
          <div>
            <span class="recruit-graduation__eyebrow">甄選與畢業相談</span>
            <h2>甄選與畢業大廳</h2>
            <p>${escapeHtml(snapshot.heroCopy)}</p>
          </div>
          <div class="recruit-graduation__hero-grid">
            ${renderStat('可用資金', formatCurrency(snapshot.overview.funds))}
            ${renderStat('候選原石', String(snapshot.overview.marketCount))}
            ${renderStat('畢業風險', String(snapshot.overview.riskCount))}
            ${renderStat('永久信任扣減', `-${snapshot.overview.permanentFanTrustPenalty}`)}
          </div>
        </section>

        <section class="recruit-graduation__toolbar apple-glass-3d">
          <label class="recruit-graduation__field">
            <span>掃描方案</span>
            <select class="recruit-graduation__select" name="scanProfile">
              ${snapshot.scanProfiles.map((profile) => `<option value="${escapeHtml(profile.key)}"${profile.key === state.scanProfile ? ' selected' : ''}>${escapeHtml(profile.label)} / ${formatCurrency(profile.cost)}</option>`).join('')}
            </select>
          </label>
          <button type="button" class="recruit-graduation__button is-accent" data-action="scan">尋找高潛原石</button>
          <p>${escapeHtml(snapshot.note)}</p>
        </section>

        <div class="recruit-graduation__layout">
          <article class="recruit-graduation__panel apple-glass-3d">
            <div class="recruit-graduation__section-head">
              <div>
                <h3>研究生候選池</h3>
                <p>掃描會即時花費資金，候選人會保留在研究生候選池。</p>
              </div>
            </div>
            <div class="recruit-graduation__stack">
              ${snapshot.market.length ? snapshot.market.map((candidate) => renderCandidateCard(candidate, snapshot.selectedCandidate)).join('') : renderEmpty('未有候選研究生', '先選擇掃描方案，找出高潛力原石。')}
            </div>
          </article>

          <article class="recruit-graduation__panel apple-glass-3d">
            <div class="recruit-graduation__section-head">
              <div>
                <h3>畢業風險</h3>
                <p>低忠誠、職涯危機或畢業風險會在這裡集中處理。</p>
              </div>
            </div>
            <div class="recruit-graduation__stack">
              ${snapshot.riskMembers.length ? snapshot.riskMembers.map((member) => renderRiskCard(member, snapshot.selectedMember)).join('') : renderEmpty('暫無畢業風險', '目前未有成員進入勸留或畢業處理區。')}
            </div>
          </article>

          <aside class="recruit-graduation__panel apple-glass-3d recruit-graduation__detail">
            <div class="recruit-graduation__section-head">
              <div>
                <h3>決策桌</h3>
                <p>選中候選人或風險成員後，在這裡完成招募、勸留或畢業決策。</p>
              </div>
            </div>
            ${snapshot.selectedCandidate ? renderCandidateDetail(snapshot.selectedCandidate) : ''}
            ${snapshot.selectedMember ? renderRiskDetail(snapshot.selectedMember) : ''}
            ${!snapshot.selectedCandidate && !snapshot.selectedMember ? renderEmpty('未選中對象', '從左邊或中間選一張卡，決策資料會顯示在這裡。') : ''}
            ${renderLedger(snapshot.latestAction)}
          </aside>
        </div>
      </div>
    `;
  }

  function renderCandidateCard(candidate, selectedCandidate) {
    const selected = candidate.id === selectedCandidate?.id;
    return `
      <article class="recruit-graduation__card${selected ? ' is-selected' : ''}">
        <div class="recruit-graduation__card-top">
          <div>
            <h4>${escapeHtml(candidate.name)}</h4>
            <p>${escapeHtml(candidate.archetypeLabel)} / 現能力 ${candidate.currentAbility} / 潛力 ${candidate.potentialAbility}</p>
          </div>
          <span class="recruit-graduation__badge">${candidate.potentialAbility >= 17 ? '高潛力' : '候補'}</span>
        </div>
        <div class="recruit-graduation__split-row">
          ${renderMiniStat('招募費', formatCurrency(candidate.recruitCost))}
          ${renderMiniStat('野心', String(candidate.ambition))}
          ${renderMiniStat('飯圈', String(candidate.fanService))}
        </div>
        <div class="recruit-graduation__actions">
          <button type="button" class="recruit-graduation__button" data-action="select-candidate" data-candidate-id="${escapeHtml(candidate.id)}">查看</button>
          <button type="button" class="recruit-graduation__button is-accent" data-action="recruit" data-candidate-id="${escapeHtml(candidate.id)}">招募</button>
        </div>
      </article>
    `;
  }

  function renderRiskCard(member, selectedMember) {
    const selected = member.id === selectedMember?.id;
    return `
      <article class="recruit-graduation__card${selected ? ' is-selected' : ''} is-${escapeHtml(member.riskTone)}">
        <div class="recruit-graduation__card-top">
          <div>
            <h4>${escapeHtml(member.name)}</h4>
            <p>${escapeHtml(member.generation)} / 忠誠 ${member.loyalty} / 畢業意向 ${member.graduationRisk}</p>
          </div>
          <span class="recruit-graduation__badge">${escapeHtml(formatRiskTier(member.careerRiskTier))}</span>
        </div>
        <div class="recruit-graduation__split-row">
          ${renderMiniStat('職涯不安', String(member.careerRiskScore))}
          ${renderMiniStat('士氣', String(member.morale))}
          ${renderMiniStat('曝光渴望', String(member.spotlightHunger))}
        </div>
        <div class="recruit-graduation__actions">
          <button type="button" class="recruit-graduation__button" data-action="select-risk-member" data-member-id="${escapeHtml(member.id)}">查看</button>
          <button type="button" class="recruit-graduation__button is-accent" data-action="persuade" data-member-id="${escapeHtml(member.id)}"${member.cannotPersuade ? ' disabled' : ''}>勸留</button>
        </div>
      </article>
    `;
  }

  function renderCandidateDetail(candidate) {
    return `
      <section class="recruit-graduation__decision">
        <span class="recruit-graduation__eyebrow">甄選候選人</span>
        <h4>${escapeHtml(candidate.name)}</h4>
        <p>潛力 ${candidate.potentialAbility} / 現能力 ${candidate.currentAbility} / ${escapeHtml(candidate.archetypeLabel)}。招募後會直接加入在籍名單成為研究生。</p>
        <div class="recruit-graduation__detail-grid">
          ${renderMiniStat('招募費', formatCurrency(candidate.recruitCost))}
          ${renderMiniStat('尋訪評級', String(candidate.scoutingGrade))}
          ${renderMiniStat('外貌話題', String(candidate.visualMarketability))}
          ${renderMiniStat('談話力', String(candidate.talk))}
        </div>
        <button type="button" class="recruit-graduation__button is-accent" data-action="recruit" data-candidate-id="${escapeHtml(candidate.id)}">簽下原石</button>
      </section>
    `;
  }

  function renderRiskDetail(member) {
    return `
      <section class="recruit-graduation__decision">
        <span class="recruit-graduation__eyebrow">畢業相談</span>
        <h4>${escapeHtml(member.name)}</h4>
        <p>職涯不安 ${member.careerRiskScore} / 畢業意向 ${member.graduationRisk} / 忠誠 ${member.loyalty}。勸留會做判定，批准畢業會移出在籍名單。</p>
        <div class="recruit-graduation__detail-grid">
          ${renderMiniStat('忠誠', String(member.loyalty))}
          ${renderMiniStat('畢業意向', String(member.graduationRisk))}
          ${renderMiniStat('士氣', String(member.morale))}
          ${renderMiniStat('粉絲壓力', String(member.fanPressure))}
        </div>
        <div class="recruit-graduation__actions">
          <button type="button" class="recruit-graduation__button is-accent" data-action="persuade" data-member-id="${escapeHtml(member.id)}"${member.cannotPersuade ? ' disabled' : ''}>擲骰勸留</button>
          <button type="button" class="recruit-graduation__button" data-action="graduate-warm" data-member-id="${escapeHtml(member.id)}">溫馨歡送</button>
          <button type="button" class="recruit-graduation__button is-danger" data-action="graduate-exploit" data-member-id="${escapeHtml(member.id)}">極致榨取</button>
        </div>
      </section>
    `;
  }
}

function buildSnapshot(gameState, state) {
  const overview = gameState ? buildRecruitGraduationOverview(gameState) : createEmptyOverview();
  const selectedCandidate = overview.market.find((candidate) => candidate.id === state.selectedCandidateId) ?? overview.market[0] ?? null;
  const selectedMember = overview.riskMembers.find((member) => member.id === state.selectedMemberId) ?? overview.riskMembers[0] ?? null;
  const selectedScanProfile = overview.scanProfiles.find((profile) => profile.key === state.scanProfile) || overview.scanProfiles[0] || SCAN_PROFILE.local;
  const heroCopy = overview.criticalRiskCount > 0
    ? `有 ${overview.criticalRiskCount} 位成員進入高危畢業風險。先勸留，或者決定歡送方式，避免職涯危機繼續腐蝕忠誠。`
    : overview.marketCount > 0
      ? `候選池有 ${overview.marketCount} 位研究生，當中 ${overview.highPaCount} 位潛力達 16+。可以補世代交替，也要看住現金。`
      : '用資金掃描高潛力原石，並處理忠誠過低或職涯危機觸發的畢業決策。';

  return {
    overview,
    market: overview.market,
    riskMembers: overview.riskMembers,
    selectedCandidate,
    selectedMember,
    selectedScanProfile,
    scanProfiles: overview.scanProfiles,
    latestAction: overview.latestAction,
    heroCopy,
    note: state.message || `目前選擇 ${selectedScanProfile.label}，成本 ${formatCurrency(selectedScanProfile.cost)}。`,
  };
}

function createEmptyOverview() {
  return {
    funds: 0,
    market: [],
    marketCount: 0,
    highPaCount: 0,
    riskMembers: [],
    riskCount: 0,
    criticalRiskCount: 0,
    scanProfiles: Object.values(SCAN_PROFILE).map((profile) => ({ ...profile, affordable: false })),
    latestAction: null,
    permanentFanTrustPenalty: 0,
  };
}

function renderLedger(entry) {
  if (!entry) return renderEmpty('未有甄選 / 畢業紀錄', '第一個掃描、招募、勸留或畢業決策會寫入紀錄。');
  return `
    <section class="recruit-graduation__ledger">
      <span class="recruit-graduation__eyebrow">最新紀錄</span>
      <strong>${escapeHtml(formatAction(entry.action))}</strong>
      <p>${escapeHtml(entry.message || '已記錄操作。')}</p>
      <div class="recruit-graduation__split-row">
        ${renderMiniStat('週數', String(entry.tick ?? 0))}
        ${renderMiniStat('資金', formatSignedCurrency(entry.fundsDelta))}
      </div>
    </section>
  `;
}

function renderStat(label, value) {
  return `<div class="recruit-graduation__stat"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function renderMiniStat(label, value) {
  return `<div class="recruit-graduation__mini-stat"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function renderEmpty(title, body) {
  return `<div class="recruit-graduation__empty"><strong>${escapeHtml(title)}</strong><p>${escapeHtml(body)}</p></div>`;
}

function formatAction(action) {
  switch (clean(action)) {
    case 'scan': return '掃描完成';
    case 'recruit': return '研究生入隊';
    case 'persuade-success': return '勸留成功';
    case 'persuade-failure': return '勸留失敗';
    case 'graduation-warm': return '溫馨歡送';
    case 'graduation-exploit': return '極致榨取畢業';
    default: return '最新紀錄';
  }
}

function formatRiskTier(value) {
  const key = clean(value).toLowerCase();
  if (key === 'critical') return '危急';
  if (key === 'high') return '偏高';
  if (key === 'medium') return '中等';
  if (key === 'low') return '偏低';
  return clean(value) || '未定';
}

function formatCurrency(value) {
  return new Intl.NumberFormat('ja-JP', {
    style: 'currency',
    currency: 'JPY',
    maximumFractionDigits: 0,
  }).format(Math.round(num(value, 0)));
}

function formatSignedCurrency(value) {
  const amount = num(value, 0);
  return `${amount >= 0 ? '+' : '-'}${formatCurrency(Math.abs(amount))}`;
}

function resolveElement(target, documentRef = globalThis.document) {
  if (!target) return null;
  if (typeof target === 'string') return documentRef?.querySelector?.(target) ?? null;
  return target;
}

function escapeHtml(value) {
  return clean(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function clean(value) {
  return String(value ?? '').trim();
}

function num(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}
