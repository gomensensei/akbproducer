import {
  buildStaffManagementOverview,
  fireStaffMember,
  hireStaffCandidate,
  STAFF_DEPARTMENT,
  upgradeStaffMember,
} from '../engine/staffManagementEngine.js';

export const STAFF_MANAGEMENT_VERSION = '0.2.0';

const STYLE_ID = 'akb-staff-management-css';
const DEFAULT_FILTER = 'all';

const DEPARTMENT_LABELS = Object.freeze({
  [STAFF_DEPARTMENT.training]: '訓練與排練',
  [STAFF_DEPARTMENT.branding]: '宣傳與商品',
  [STAFF_DEPARTMENT.medical]: '復健與醫療',
  [STAFF_DEPARTMENT.operations]: '舞台營運',
});

const FILTER_OPTIONS = Object.freeze([
  { value: DEFAULT_FILTER, label: '全部部門' },
  { value: STAFF_DEPARTMENT.training, label: DEPARTMENT_LABELS[STAFF_DEPARTMENT.training] },
  { value: STAFF_DEPARTMENT.branding, label: DEPARTMENT_LABELS[STAFF_DEPARTMENT.branding] },
  { value: STAFF_DEPARTMENT.medical, label: DEPARTMENT_LABELS[STAFF_DEPARTMENT.medical] },
  { value: STAFF_DEPARTMENT.operations, label: DEPARTMENT_LABELS[STAFF_DEPARTMENT.operations] },
]);

const STAFF_DISPLAY = Object.freeze({
  kayano_director: {
    name: '茅野 創',
    role: '創意總監',
    description: '把周邊、視覺和宣傳企劃打磨成高級商品線，適合接手大型曝光與商品包裝。',
  },
  inferno_choreographer: {
    name: '火野 舞香',
    role: '編舞總監',
    description: '排練強度高，能快速拉起舞台完成度，但需要留意成員士氣與疲勞反彈。',
  },
  aoi_recovery_physio: {
    name: '葵 理央',
    role: '復健師',
    description: '熟悉舞台傷患與恢復節奏，能縮短復健時間並降低訓練受傷風險。',
  },
  sora_pr_lead: {
    name: '空野 玲',
    role: '公關總監',
    description: '擅長把企劃包裝成媒體可報導的故事，並能在炎上前先整理對外說法。',
  },
  mirai_photographer: {
    name: '未來 紗季',
    role: '攝影監修',
    description: '把照片、海報和生寫真統一成清爽視覺線，提升商品完成度。',
  },
  nami_stage_manager: {
    name: '奈美 舞台監督',
    role: '舞台監督',
    description: '擅長壓住公演現場節奏，能減少換場混亂和突發流程事故。',
  },
  reo_line_producer: {
    name: '玲央 製作主任',
    role: '營運主任',
    description: '擅長排程、預算與後勤對齊，適合把混亂工作流整理成穩定節奏。',
  },
});

const RARITY_LABELS = Object.freeze({
  normal: '一般',
  rare: '精銳',
  epic: '王牌',
  legendary: '傳奇',
});

const STYLE_LABELS = Object.freeze({
  technician: '技術派',
  hardliner: '高強度',
  nurturer: '照護型',
  showbiz: '公關型',
  disciplinarian: '紀律型',
  neutral: '平衡型',
});

export function ensureStaffManagementStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing) return existing;

  const link = documentRef.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./staffManagement.css', import.meta.url).href;
  documentRef.head.appendChild(link);
  return link;
}

export function createStaffManagement(options = {}) {
  const target = resolveElement(options.target ?? options.root, options.documentRef);
  if (!target) throw new Error('createStaffManagement() requires a valid target/root element.');

  if (options.autoInjectStyles !== false) {
    ensureStaffManagementStyles(target.ownerDocument ?? globalThis.document);
  }

  const state = {
    target,
    root: (target.ownerDocument ?? globalThis.document).createElement('section'),
    gameState: options.gameState ?? null,
    search: clean(options.initialSearch),
    filter: clean(options.initialFilter) || DEFAULT_FILTER,
    selectedStaffId: clean(options.initialSelectedStaffId),
    selectedCandidateId: clean(options.initialSelectedCandidateId),
    message: '',
    callbacks: {
      onStateMutated: options.onStateMutated,
      onNavigate: options.onNavigate,
    },
  };

  state.root.className = 'staff-management-root';
  state.root.dataset.uiModule = 'staff-management';
  state.target.replaceChildren(state.root);
  state.root.addEventListener('click', onClick);
  state.root.addEventListener('input', onInput);
  state.root.addEventListener('change', onChange);
  render();

  return {
    version: STAFF_MANAGEMENT_VERSION,
    root: state.root,
    update(nextGameState = state.gameState, nextOptions = {}) {
      state.gameState = nextGameState;
      if (nextOptions.initialSearch != null) state.search = clean(nextOptions.initialSearch);
      if (nextOptions.initialFilter != null) state.filter = clean(nextOptions.initialFilter) || DEFAULT_FILTER;
      if (nextOptions.initialSelectedStaffId != null) state.selectedStaffId = clean(nextOptions.initialSelectedStaffId);
      if (nextOptions.initialSelectedCandidateId != null) state.selectedCandidateId = clean(nextOptions.initialSelectedCandidateId);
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
      state.root.removeEventListener('input', onInput);
      state.root.removeEventListener('change', onChange);
      state.root.replaceChildren();
    },
  };

  function onClick(event) {
    const trigger = event.target.closest?.('[data-action]');
    if (!trigger || !state.root.contains(trigger) || !state.gameState) return;

    const action = clean(trigger.dataset.action);
    const staffId = clean(trigger.dataset.staffId);
    const candidateId = clean(trigger.dataset.candidateId);
    const department = clean(trigger.dataset.department);

    if (action === 'select-staff') {
      state.selectedStaffId = staffId;
      render();
      return;
    }

    if (action === 'select-candidate') {
      state.selectedCandidateId = candidateId;
      render();
      return;
    }

    if (action === 'hire-candidate' && candidateId) {
      const result = hireStaffCandidate(state.gameState, candidateId);
      if (!result.ok) {
        if (result.reason === 'insufficient-funds') {
          const gap = Math.max(0, num(result.requiredFunds, 0) - num(result.availableFunds, 0));
          announce(`資金不足，仍差 ${formatCurrency(gap)} 才能聘請這位候選人。`);
          return;
        }
        announce(result.reason === 'candidate-already-employed' ? '這位候選人已經在職員團隊內。' : '暫時未能聘請這位候選人。');
        return;
      }
      state.selectedStaffId = result.staff.id;
      state.selectedCandidateId = candidateId;
      const staff = decoratePerson(result.staff);
      announce(`${staff.name} 已加入職員團隊，簽約支出 ${formatCurrency(Math.abs(num(result.fundsDelta, 0)))}。`, {
        reason: 'staff-hired',
        staffId: result.staff.id,
        candidateId,
      });
      return;
    }

    if (action === 'upgrade-staff' && staffId) {
      const before = findVisibleStaff(staffId);
      const result = upgradeStaffMember(state.gameState, staffId);
      if (!result.ok) {
        if (result.reason === 'insufficient-funds') {
          const gap = Math.max(0, num(result.requiredFunds, 0) - num(result.availableFunds, 0));
          announce(`資金不足，仍差 ${formatCurrency(gap)} 才能升級。`);
          return;
        }
        announce('暫時未能升級這位職員。');
        return;
      }
      state.selectedStaffId = result.staff.id;
      const staff = decoratePerson(result.staff || before);
      announce(`${staff.name} 已完成升級，支出 ${formatCurrency(result.upgradeCost)}。`, {
        reason: 'staff-upgraded',
        staffId,
      });
      return;
    }

    if (action === 'fire-staff' && staffId) {
      const before = decoratePerson(findVisibleStaff(staffId));
      const result = fireStaffMember(state.gameState, staffId);
      if (!result.ok) {
        announce('找不到這位職員，未有解除合約。');
        return;
      }
      state.selectedStaffId = '';
      announce(`${before.name || '職員'} 已解除合約，每月薪金釋放 ${formatCurrency(result.freedMonthlyPayroll)}。`, {
        reason: 'staff-fired',
        staffId,
      });
      return;
    }

    if (action === 'open-lane') {
      navigateDepartment(department);
    }
  }

  function onInput(event) {
    const targetRef = event.target;
    if (targetRef?.name === 'staffSearch') {
      state.search = clean(targetRef.value);
      render();
    }
  }

  function onChange(event) {
    const targetRef = event.target;
    if (targetRef?.name === 'staffFilter') {
      state.filter = clean(targetRef.value) || DEFAULT_FILTER;
      render();
    }
  }

  function navigateDepartment(department) {
    const normalized = clean(department);
    if (normalized === STAFF_DEPARTMENT.training) {
      state.callbacks.onNavigate?.('training', { tab: 'training', filter: 'all' });
      return;
    }
    if (normalized === STAFF_DEPARTMENT.branding) {
      state.callbacks.onNavigate?.('goods', { tab: 'goods' });
      return;
    }
    if (normalized === STAFF_DEPARTMENT.medical) {
      state.callbacks.onNavigate?.('medical', { tab: 'medical', filter: 'all' });
      return;
    }
    state.callbacks.onNavigate?.('planner', { tab: 'planner', filter: 'all' });
  }

  function announce(message, detail = {}) {
    state.message = clean(message);
    state.callbacks.onStateMutated?.(state.gameState, {
      reason: detail.reason || 'staff-management-mutated',
      message: state.message,
      ...detail,
    });
    render();
  }

  function render() {
    const snapshot = buildSnapshot(state.gameState, state);

    state.root.innerHTML = `
      <div class="staff-management">
        <section class="staff-management__hero apple-glass-3d hover-glow">
          <div>
            <span class="staff-management__eyebrow">營運部</span>
            <h2>職員管理</h2>
            <p>${escapeHtml(snapshot.heroCopy)}</p>
          </div>
          <div class="staff-management__hero-grid">
            ${renderStat('月度預算', formatCurrency(snapshot.overview.monthlyBudget))}
            ${renderStat('月度薪金', formatCurrency(snapshot.overview.monthlyPayroll))}
            ${renderStat('職員人數', String(snapshot.overview.headcount))}
            ${renderStat('可用資金', formatCurrency(snapshot.overview.funds))}
          </div>
        </section>

        <section class="staff-management__toolbar apple-glass-3d">
          <div class="staff-management__toolbar-grid">
            <label class="staff-management__field">
              <span>搜尋職員 / 候選人</span>
              <input class="staff-management__input" name="staffSearch" value="${escapeHtml(state.search)}" placeholder="輸入姓名、職位或部門" />
            </label>
            <label class="staff-management__field">
              <span>部門篩選</span>
              <select class="staff-management__select" name="staffFilter">
                ${FILTER_OPTIONS.map((item) => `<option value="${escapeHtml(item.value)}"${item.value === state.filter ? ' selected' : ''}>${escapeHtml(item.label)}</option>`).join('')}
              </select>
            </label>
          </div>
          <p class="staff-management__note">${escapeHtml(snapshot.note)}</p>
        </section>

        <section class="staff-management__summary apple-glass-3d">
          <div class="staff-management__summary-grid">
            ${renderSummaryCard('預算餘額', formatCurrency(snapshot.overview.budgetRemaining), snapshot.overview.overBudgetAmount > 0 ? `已超支 ${formatCurrency(snapshot.overview.overBudgetAmount)}` : '仍在月度職員預算內')}
            ${renderSummaryCard('薪金壓力', formatPercent(snapshot.overview.budgetPressure), '月薪金 / 月度預算')}
            ${renderSummaryCard('核心職員', snapshot.topStaff?.name || '未有', snapshot.topStaff ? `${snapshot.topStaff.role} / ${snapshot.topStaff.departmentLabel}` : '先從候選市場補核心位')}
            ${renderSummaryCard('最近動作', snapshot.latestActionLabel, snapshot.latestActionNote)}
          </div>
          <div class="staff-management__coverage">
            ${snapshot.coverageCards.map(renderCoverageCard).join('')}
          </div>
          <div class="staff-management__alerts">
            ${snapshot.alerts.length ? snapshot.alerts.map(renderAlertCard).join('') : '<div class="staff-management__alert is-stable"><strong>職員配置穩定</strong><p>暫時沒有需要即時處理的職員待辦。</p></div>'}
          </div>
        </section>

        <div class="staff-management__layout">
          <article class="staff-management__panel apple-glass-3d">
            <div class="staff-management__section-head">
              <div>
                <h3>在職名單</h3>
                <p>查看職員能力、月薪與部門覆蓋，必要時升級或解除合約。</p>
              </div>
            </div>
            <div class="staff-management__stack">
              ${snapshot.roster.length ? snapshot.roster.map((staff) => renderStaffCard(staff, snapshot.selectedStaff)).join('') : renderEmpty('暫無在職職員', '先到候選市場聘請訓練、宣傳或醫療核心人手。')}
            </div>
          </article>

          <aside class="staff-management__panel apple-glass-3d staff-management__panel--detail">
            <div class="staff-management__section-head">
              <div>
                <h3>詳細資料</h3>
                <p>比較能力、成本與部門用途，再決定是否升級或轉到相關工作台。</p>
              </div>
            </div>
            ${snapshot.selectedStaff ? renderStaffDetail(snapshot.selectedStaff) : renderEmpty('未選中職員', '點選左側任一職員即可查看完整能力。')}
            ${snapshot.selectedCandidate ? renderCandidateDetail(snapshot.selectedCandidate) : renderEmpty('未選中候選人', '點選候選市場的人選即可查看簽約成本。')}
          </aside>

          <article class="staff-management__panel apple-glass-3d">
            <div class="staff-management__section-head">
              <div>
                <h3>候選市場</h3>
                <p>聘請新職員會即時扣除簽約金，並把月薪加入職員預算壓力。</p>
              </div>
            </div>
            <div class="staff-management__stack">
              ${snapshot.market.length ? snapshot.market.map((candidate) => renderCandidateCard(candidate, snapshot.selectedCandidate)).join('') : renderEmpty('暫無候選人', '目前沒有符合篩選條件的人選。')}
            </div>
          </article>
        </div>
      </div>
    `;
  }

  function findVisibleStaff(staffId) {
    const overview = state.gameState ? buildStaffManagementOverview(state.gameState) : createEmptyOverview();
    return overview.roster.find((staff) => clean(staff.id) === clean(staffId)) ?? null;
  }

  function renderStaffCard(staff, selectedStaff) {
    const isSelected = clean(selectedStaff?.id) === clean(staff.id);
    return `
      <article class="staff-management__card${isSelected ? ' is-selected' : ''}">
        <div class="staff-management__card-top">
          <div>
            <h4>${escapeHtml(staff.name)}</h4>
            <p>${escapeHtml(staff.role)} / ${escapeHtml(staff.departmentLabel)} / Lv ${escapeHtml(String(staff.level))}</p>
          </div>
          <span class="staff-management__badge">${escapeHtml(formatRarity(staff.rarity))}</span>
        </div>
        <div class="staff-management__chip-row">
          ${buildImpactNotes(staff).map((note) => `<span class="staff-management__chip">${escapeHtml(note)}</span>`).join('')}
        </div>
        <div class="staff-management__split-row">
          ${renderMiniStat('月薪', formatCurrency(staff.monthlySalary))}
          ${renderMiniStat('能力', String(staff.totalPower))}
          ${renderMiniStat('升級費', formatCurrency(staff.upgradeCost))}
        </div>
        <div class="staff-management__actions">
          <button type="button" class="staff-management__button" data-action="select-staff" data-staff-id="${escapeHtml(staff.id)}">查看</button>
          <button type="button" class="staff-management__button" data-action="upgrade-staff" data-staff-id="${escapeHtml(staff.id)}">升級</button>
          <button type="button" class="staff-management__button is-danger" data-action="fire-staff" data-staff-id="${escapeHtml(staff.id)}">解除</button>
        </div>
      </article>
    `;
  }

  function renderCandidateCard(candidate, selectedCandidate) {
    const isSelected = clean(selectedCandidate?.id) === clean(candidate.id);
    return `
      <article class="staff-management__card${isSelected ? ' is-selected' : ''} ${candidate.employed ? 'is-locked' : ''}">
        <div class="staff-management__card-top">
          <div>
            <h4>${escapeHtml(candidate.name)}</h4>
            <p>${escapeHtml(candidate.role)} / ${escapeHtml(candidate.departmentLabel)}</p>
          </div>
          <span class="staff-management__badge">${candidate.employed ? '已聘用' : escapeHtml(formatRarity(candidate.rarity))}</span>
        </div>
        <div class="staff-management__chip-row">
          ${buildImpactNotes(candidate).map((note) => `<span class="staff-management__chip">${escapeHtml(note)}</span>`).join('')}
        </div>
        <div class="staff-management__split-row">
          ${renderMiniStat('簽約金', formatCurrency(candidate.signingCost))}
          ${renderMiniStat('月薪', formatCurrency(candidate.monthlySalary))}
          ${renderMiniStat('能力', String(candidate.totalPower))}
        </div>
        <div class="staff-management__actions">
          <button type="button" class="staff-management__button" data-action="select-candidate" data-candidate-id="${escapeHtml(candidate.id)}">查看</button>
          <button type="button" class="staff-management__button is-accent"${candidate.employed ? ' disabled' : ''} data-action="hire-candidate" data-candidate-id="${escapeHtml(candidate.id)}">${candidate.employed ? '已在團隊' : '聘請'}</button>
        </div>
      </article>
    `;
  }

  function renderStaffDetail(staff) {
    return `
      <section class="staff-management__detail-card">
        <div class="staff-management__detail-head">
          <div>
            <span class="staff-management__eyebrow">在職職員</span>
            <h4>${escapeHtml(staff.name)}</h4>
            <p>${escapeHtml(staff.role)} / ${escapeHtml(staff.departmentLabel)} / ${escapeHtml(formatStyle(staff.style))}</p>
          </div>
          <span class="staff-management__badge">Lv ${escapeHtml(String(staff.level))}</span>
        </div>
        <p class="staff-management__detail-copy">${escapeHtml(staff.description)}</p>
        <div class="staff-management__detail-grid">
          ${renderSummaryCard('月薪', formatCurrency(staff.monthlySalary), '每月固定薪金成本')}
          ${renderSummaryCard('效率', String(staff.efficiency), '影響部門工作穩定度')}
          ${renderSummaryCard('宣傳加成', signedStat(staff.brandingBoost), '商品與宣傳相關加成')}
          ${renderSummaryCard('復健支援', signedStat(staff.recoveryBoost), '疲勞與傷病恢復支援')}
        </div>
        <ul class="staff-management__detail-list">
          ${buildImpactNotes(staff).map((note) => `<li>${escapeHtml(note)}</li>`).join('')}
        </ul>
        <div class="staff-management__actions">
          <button type="button" class="staff-management__button is-accent" data-action="upgrade-staff" data-staff-id="${escapeHtml(staff.id)}">升級 ${escapeHtml(staff.name)}</button>
          <button type="button" class="staff-management__button" data-action="open-lane" data-department="${escapeHtml(staff.department)}">前往相關部門</button>
          <button type="button" class="staff-management__button is-danger" data-action="fire-staff" data-staff-id="${escapeHtml(staff.id)}">解除合約</button>
        </div>
      </section>
    `;
  }

  function renderCandidateDetail(candidate) {
    return `
      <section class="staff-management__detail-card staff-management__detail-card--candidate">
        <div class="staff-management__detail-head">
          <div>
            <span class="staff-management__eyebrow">候選人</span>
            <h4>${escapeHtml(candidate.name)}</h4>
            <p>${escapeHtml(candidate.role)} / ${escapeHtml(candidate.departmentLabel)} / ${escapeHtml(formatStyle(candidate.style))}</p>
          </div>
          <span class="staff-management__badge">${candidate.employed ? '已聘用' : escapeHtml(formatRarity(candidate.rarity))}</span>
        </div>
        <p class="staff-management__detail-copy">${escapeHtml(candidate.description)}</p>
        <div class="staff-management__detail-grid">
          ${renderSummaryCard('簽約金', formatCurrency(candidate.signingCost), '一次性聘請成本')}
          ${renderSummaryCard('聘後月薪', formatCurrency(candidate.projectedMonthlyPayroll), '簽約後總月薪')}
          ${renderSummaryCard('預算餘額', formatCurrency(candidate.projectedBudgetRemaining), candidate.projectedBudgetRemaining < 0 ? '將超出職員預算' : '仍在職員預算內')}
          ${renderSummaryCard('能力', String(candidate.totalPower), '綜合部門能力評分')}
        </div>
        <ul class="staff-management__detail-list">
          ${buildImpactNotes(candidate).map((note) => `<li>${escapeHtml(note)}</li>`).join('')}
        </ul>
        <div class="staff-management__actions">
          <button type="button" class="staff-management__button is-accent"${candidate.employed ? ' disabled' : ''} data-action="hire-candidate" data-candidate-id="${escapeHtml(candidate.id)}">${candidate.employed ? '已在團隊' : `聘請 ${escapeHtml(candidate.name)}`}</button>
          <button type="button" class="staff-management__button" data-action="open-lane" data-department="${escapeHtml(candidate.department)}">查看相關部門</button>
        </div>
      </section>
    `;
  }
}

function buildSnapshot(gameState, state) {
  const overview = gameState ? buildStaffManagementOverview(gameState) : createEmptyOverview();
  const roster = overview.roster
    .map(decoratePerson)
    .filter((staff) => matchesDepartment(staff, state.filter))
    .filter((staff) => matchesSearch(staff, state.search));
  const market = overview.market
    .map(decoratePerson)
    .filter((candidate) => matchesDepartment(candidate, state.filter))
    .filter((candidate) => matchesSearch(candidate, state.search));
  const selectedStaff = overview.roster.map(decoratePerson).find((staff) => staff.id === state.selectedStaffId)
    ?? decoratePerson(overview.topStaff)
    ?? roster[0]
    ?? null;
  const selectedCandidate = overview.market.map(decoratePerson).find((candidate) => candidate.id === state.selectedCandidateId)
    ?? market.find((candidate) => candidate.employed !== true)
    ?? market[0]
    ?? null;
  const topStaff = decoratePerson(overview.topStaff);
  const alerts = buildUiAlerts(overview);
  const latestAction = overview.latestAction;

  return {
    overview,
    heroCopy: buildHeroCopy(overview, topStaff),
    note: state.message || buildNote(overview),
    topStaff,
    selectedStaff,
    selectedCandidate,
    roster,
    market,
    alerts,
    coverageCards: Object.values(overview.coverage ?? {}).map((item) => ({
      ...item,
      label: formatDepartment(item.department),
      lead: decoratePerson(item.lead),
    })),
    latestActionLabel: latestAction ? formatActionLabel(latestAction.action) : '未有動作',
    latestActionNote: latestAction ? `${decoratePerson(latestAction).name || '職員'} / ${latestAction.date || '未記錄日期'}` : '尚未聘請、升級或解除職員',
  };
}

function decoratePerson(person = null) {
  if (!person) return null;
  const key = resolvePersonKey(person);
  const preset = STAFF_DISPLAY[key] ?? {};
  return {
    ...person,
    name: preset.name || clean(person.name) || '未命名職員',
    role: preset.role || clean(person.role) || '營運支援',
    departmentLabel: formatDepartment(person.department),
    description: preset.description || clean(person.description) || '具備穩定營運支援能力，可按部門需要安排工作。',
  };
}

function resolvePersonKey(person = {}) {
  return clean(person.candidateId)
    || clean(person.id).replace(/^staff_/, '')
    || clean(person.metadata?.candidateId);
}

function buildHeroCopy(overview, topStaff) {
  if (overview.overBudgetAmount > 0) {
    return `目前職員月薪已超出預算 ${formatCurrency(overview.overBudgetAmount)}，建議先整理低效配置。`;
  }
  const gaps = [...(overview.criticalGaps ?? []), ...(overview.softGaps ?? [])];
  if (gaps.length) {
    return `仍缺 ${gaps.map(formatDepartment).join('、')} 的核心人手，會影響排練、醫療或舞台穩定度。`;
  }
  if (topStaff) {
    return `${topStaff.name} 目前是最可靠的職員核心，月薪合計 ${formatCurrency(overview.monthlyPayroll)}。`;
  }
  return '先建立職員骨架，讓訓練、醫療、宣傳與舞台營運都有穩定支援。';
}

function buildNote(overview) {
  if (overview.overBudgetAmount > 0) return '月薪超支會長期吃掉資金，建議先升級核心或解除低效合約。';
  if ((overview.criticalGaps ?? []).length) return '核心部門缺人時，部分訓練、醫療與宣傳效率會偏低。';
  return '職員可以補足系統短板；聘請前請同時比較簽約金、月薪和部門效果。';
}

function buildUiAlerts(overview) {
  const alerts = [];
  if (overview.overBudgetAmount > 0) {
    alerts.push({
      level: 'danger',
      title: '職員預算超支',
      message: `目前每月薪金超出預算 ${formatCurrency(overview.overBudgetAmount)}。`,
    });
  }
  (overview.criticalGaps ?? []).forEach((department) => {
    alerts.push({
      level: 'warning',
      title: `${formatDepartment(department)} 未有核心職員`,
      message: `建議從候選市場補一位 ${formatDepartment(department)} 人手。`,
    });
  });
  if (!overview.roster?.length) {
    alerts.push({
      level: 'warning',
      title: '尚未建立職員團隊',
      message: '至少先補訓練、宣傳或醫療核心位，主線會更穩。',
    });
  }
  return alerts;
}

function createEmptyOverview() {
  return {
    monthlyBudget: 15000000,
    monthlyPayroll: 0,
    weeklyPayroll: 0,
    budgetRemaining: 15000000,
    overBudgetAmount: 0,
    budgetPressure: 0,
    funds: 0,
    headcount: 0,
    latestAction: null,
    topStaff: null,
    coverage: {
      [STAFF_DEPARTMENT.training]: createEmptyCoverage(STAFF_DEPARTMENT.training),
      [STAFF_DEPARTMENT.branding]: createEmptyCoverage(STAFF_DEPARTMENT.branding),
      [STAFF_DEPARTMENT.medical]: createEmptyCoverage(STAFF_DEPARTMENT.medical),
      [STAFF_DEPARTMENT.operations]: createEmptyCoverage(STAFF_DEPARTMENT.operations),
    },
    criticalGaps: [],
    softGaps: [],
    alerts: [],
    roster: [],
    market: [],
  };
}

function createEmptyCoverage(department) {
  return {
    department,
    label: formatDepartment(department),
    count: 0,
    totalPower: 0,
    averagePower: 0,
    lead: null,
  };
}

function renderCoverageCard(item) {
  return `
    <article class="staff-management__coverage-card">
      <span>${escapeHtml(item.label)}</span>
      <strong>${escapeHtml(String(item.count))}</strong>
      <p>${escapeHtml(item.lead?.name || '未有負責人')} / 平均 ${escapeHtml(String(item.averagePower || 0))}</p>
    </article>
  `;
}

function renderAlertCard(item) {
  return `
    <article class="staff-management__alert ${item.level === 'danger' ? 'is-danger' : item.level === 'warning' ? 'is-warning' : ''}">
      <strong>${escapeHtml(item.title)}</strong>
      <p>${escapeHtml(item.message)}</p>
    </article>
  `;
}

function renderStat(label, value) {
  return `<div class="staff-management__stat"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function renderSummaryCard(label, value, note = '') {
  return `
    <div class="staff-management__summary-card">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      <p>${escapeHtml(note)}</p>
    </div>
  `;
}

function renderMiniStat(label, value) {
  return `<div class="staff-management__mini-stat"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function renderEmpty(title, body) {
  return `<div class="staff-management__empty"><strong>${escapeHtml(title)}</strong><p>${escapeHtml(body)}</p></div>`;
}

function buildImpactNotes(person = {}) {
  const notes = [];
  if (person.department === STAFF_DEPARTMENT.training) {
    notes.push(`訓練效率 ${signedStat(num(person.efficiency, 0) - 10)}`);
    if (num(person.moraleImpact, 0) < 0) notes.push('高強度，需留意士氣');
  }
  if (person.department === STAFF_DEPARTMENT.branding) notes.push(`宣傳商品 ${signedStat(person.brandingBoost)}`);
  if (person.department === STAFF_DEPARTMENT.medical) notes.push(`復健支援 ${signedStat(person.recoveryBoost)}`);
  if (person.department === STAFF_DEPARTMENT.operations) notes.push(`成本控制 ${signedStat(person.costControl)}`);
  if (num(person.injuryMitigation, 0) > 0) notes.push(`傷病風險 ${signedStat(person.injuryMitigation)}`);
  if (!notes.length) notes.push(`效率 ${signedStat(person.efficiency)}`);
  return notes.slice(0, 3);
}

function matchesDepartment(item, filter) {
  if (!filter || filter === DEFAULT_FILTER) return true;
  return clean(item?.department) === clean(filter);
}

function matchesSearch(item, search) {
  const query = clean(search).toLowerCase();
  if (!query) return true;
  const haystack = [
    item?.name,
    item?.role,
    item?.departmentLabel,
    item?.description,
    ...(Array.isArray(item?.tags) ? item.tags : []),
  ]
    .map((value) => clean(value).toLowerCase())
    .join(' ');
  return haystack.includes(query);
}

function formatActionLabel(action) {
  switch (clean(action)) {
    case 'hire': return '聘請';
    case 'upgrade': return '升級';
    case 'fire': return '解除';
    default: return '記錄';
  }
}

function formatDepartment(department) {
  return DEPARTMENT_LABELS[department] || DEPARTMENT_LABELS[STAFF_DEPARTMENT.operations];
}

function formatRarity(value) {
  return RARITY_LABELS[clean(value)] || clean(value) || '一般';
}

function formatStyle(value) {
  return STYLE_LABELS[clean(value)] || clean(value) || '平衡型';
}

function signedStat(value) {
  const amount = num(value, 0);
  return amount > 0 ? `+${amount}` : `${amount}`;
}

function formatPercent(value) {
  return `${Math.round(num(value, 0) * 100)}%`;
}

function formatCurrency(value) {
  return new Intl.NumberFormat('ja-JP', {
    style: 'currency',
    currency: 'JPY',
    maximumFractionDigits: 0,
  }).format(Math.round(num(value, 0)));
}

function num(...values) {
  for (const value of values) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function clean(value) {
  return String(value ?? '').trim();
}

function resolveElement(target, documentRef = globalThis.document) {
  if (!target) return null;
  if (typeof target === 'string') return documentRef?.querySelector?.(target) ?? null;
  return target;
}

function escapeHtml(value) {
  return clean(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
