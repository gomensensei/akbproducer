import { ensureSimSceneStyles, renderSimScene } from './simScene.js';

export const STORY_DASHBOARD_VERSION = '0.2.0';
const STYLE_ID = 'akb-story-dashboard-css';

export function ensureStoryDashboardStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing) return existing;

  const link = documentRef.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./storyDashboard.css', import.meta.url).href;
  documentRef.head.appendChild(link);
  return link;
}

export function createStoryDashboard(options = {}) {
  const target = resolveElement(options.target ?? options.root, options.documentRef);
  if (!target) throw new Error('createStoryDashboard() requires a valid target/root element.');

  if (options.autoInjectStyles !== false) {
    ensureStoryDashboardStyles(target.ownerDocument ?? globalThis.document);
    ensureSimSceneStyles(target.ownerDocument ?? globalThis.document);
  }

  const state = {
    target,
    root: (target.ownerDocument ?? globalThis.document).createElement('section'),
    gameState: options.gameState ?? null,
    advanceBlockers: normalizeBlockers(options.advanceBlockers),
    quickActions: normalizeQuickActions(options.quickActions),
    callbacks: {
      onNavigate: options.onNavigate,
      onAdvanceWeek: options.onAdvanceWeek,
      onQuickAction: options.onQuickAction,
    },
  };

  state.root.className = 'story-dashboard-root';
  state.root.dataset.uiModule = 'story-dashboard';
  state.target.replaceChildren(state.root);
  state.root.addEventListener('click', onClick);
  render();

  return {
    version: STORY_DASHBOARD_VERSION,
    root: state.root,
    update(nextGameState = state.gameState, nextOptions = {}) {
      state.gameState = nextGameState;
      state.advanceBlockers = normalizeBlockers(nextOptions.advanceBlockers ?? state.advanceBlockers);
      state.quickActions = normalizeQuickActions(nextOptions.quickActions ?? state.quickActions);
      state.callbacks = {
        ...state.callbacks,
        ...pickCallbacks(nextOptions),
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
    const trigger = event.target.closest('[data-action]');
    if (!trigger || !state.root.contains(trigger)) return;
    const action = String(trigger.dataset.action || '');

    if (action === 'navigate') {
      state.callbacks.onNavigate?.(String(trigger.dataset.tab || 'dashboard'));
      return;
    }
    if (action === 'advance-week') {
      state.callbacks.onAdvanceWeek?.();
      return;
    }
    if (action === 'quick-action') {
      state.callbacks.onQuickAction?.(String(trigger.dataset.actionId || ''));
    }
  }

  function render() {
    const snap = buildSnapshot(state.gameState, state.advanceBlockers);
    const blockerTabs = new Set(snap.blockers.map((item) => item.tab));

    state.root.innerHTML = `
      <div class="story-dashboard__shell">
        <section class="story-dashboard__hero apple-glass-3d hover-glow">
          <div class="story-dashboard__hero-copy">
            <span class="story-dashboard__eyebrow">${escapeHtml(snap.modeLabel)}</span>
            <h2 class="story-dashboard__title">${escapeHtml(snap.title)}</h2>
            <p class="story-dashboard__lede">${escapeHtml(snap.lede)}</p>
            <div class="story-dashboard__hero-head">
              ${renderStatCard('週數', `${snap.weekDisplay} / ${snap.maxWeeks}`)}
              ${renderStatCard('運行狀態', snap.runStateLabel)}
              ${renderStatCard('收件箱', String(snap.inboxCount))}
            </div>
            <div class="story-dashboard__hero-metrics">
              ${renderStatCard('資金', formatYen(snap.funds))}
              ${renderStatCard('粉絲信任', `${formatFloat(snap.fanTrust)}%`)}
              ${renderStatCard('董事會信任', `${formatFloat(snap.boardTrust)}%`)}
              ${renderStatCard('核心飯', formatNumber(snap.coreFans))}
            </div>
            ${snap.blockers.length ? renderBlockerBanner(snap.blockers) : ''}
            <div class="story-dashboard__actions">
              <button type="button" class="story-dashboard__action ${snap.blockers.length ? 'ui-attention-pulse is-blocked' : ''}" data-action="advance-week">推進一週</button>
              <button type="button" class="story-dashboard__action ${blockerTabs.has('selection') ? 'ui-attention-pulse is-blocked' : ''}" data-action="navigate" data-tab="selection">打開單曲工作室</button>
              <button type="button" class="story-dashboard__action ${blockerTabs.has('inbox') ? 'ui-attention-pulse is-blocked' : ''}" data-tone="secondary" data-action="navigate" data-tab="inbox">打開收件箱</button>
              ${state.quickActions.slice(0, 2).map((action) => `<button type="button" class="story-dashboard__action ${action.emphasis ? 'is-blocked ui-attention-pulse' : ''}" data-tone="${escapeHtml(action.tone)}" data-action="quick-action" data-action-id="${escapeHtml(action.id)}">${escapeHtml(action.label)}</button>`).join('')}
            </div>
          </div>
          <aside class="story-dashboard__hero-rail">
            <div class="story-dashboard__scene">${renderSimScene({ kind: snap.blockers.length ? 'loading' : 'stage', label: snap.blockers.length ? '本週待辦檢查中' : '劇場公演模擬畫面' })}</div>
            <p class="story-dashboard__kicker">本週重點</p>
            <strong>${escapeHtml(snap.pressureHeadline)}</strong>
            <p class="story-dashboard__meta">${escapeHtml(snap.pressureBody)}</p>
            <div class="story-dashboard__pill-row">
              ${snap.heroPills.map((pill) => `<span class="story-dashboard__pill">${escapeHtml(pill)}</span>`).join('')}
            </div>
          </aside>
        </section>

        <div class="story-dashboard__grid">
          <article class="story-dashboard__conditions-panel apple-glass-3d">
            <div class="story-dashboard__card-head">
              <div>
                <h3>${escapeHtml(snap.conditionTitle)}</h3>
                <p>${escapeHtml(snap.conditionSubtitle)}</p>
              </div>
              <span class="story-dashboard__pill">${escapeHtml(snap.conditionChip)}</span>
            </div>
            <div class="story-dashboard__conditions">
              ${snap.conditions.length ? snap.conditions.map(renderConditionCard).join('') : renderEmpty('目前尚未有主線條件快照。', '至少先跑一次週結算，主線判定欄位才會有資料。')}
            </div>
          </article>

          <article class="story-dashboard__expectation-panel apple-glass-3d">
            <div class="story-dashboard__card-head">
              <div>
                <h3>期望週期</h3>
                <p>營運與粉絲的期望都會以 8 週為一個更新視窗。</p>
              </div>
              <span class="story-dashboard__pill">視窗 ${escapeHtml(snap.expectationWindowLabel)}</span>
            </div>
            <div class="story-dashboard__list">
              ${renderExpectationBlock('營運', snap.expectations.operations)}
              ${renderExpectationBlock('粉絲', snap.expectations.fans)}
            </div>
          </article>

          <article class="story-dashboard__campaign-panel apple-glass-3d">
            <div class="story-dashboard__card-head">
              <div>
                <h3>單曲節奏</h3>
                <p>單曲發行節奏、劇場安排與工作堆疊都會在這裡集中看。</p>
              </div>
              <span class="story-dashboard__pill">${escapeHtml(snap.campaignChip)}</span>
            </div>
            <div class="story-dashboard__campaign-stack">
              <div class="story-dashboard__queue-strip">
                ${renderQueueItem('進行中單曲', snap.activeSingleTitle, snap.activeSingleNote, snap.activeSingleTone)}
                ${renderQueueItem('發片鎖定', snap.singleLockTitle, snap.singleLockNote, snap.singleLockTone)}
              </div>
              <div class="story-dashboard__mini-grid">
                ${renderMiniCard('本週劇場', String(snap.weeklyTheaterCount), '當前視窗內由工作人員自動排好的劇場場次', snap.weeklyTheaterCount >= 5 ? 'is-good' : 'is-alert')}
                ${renderMiniCard('待結算工作', String(snap.pendingJobsCount), '已進日曆、等待結算的工作', snap.pendingJobsCount > 0 ? '' : 'is-alert')}
                ${renderMiniCard('即將舉行公演', String(snap.upcomingLivesCount), '目前對外公開的舞台壓力', '')}
                ${renderMiniCard('宣傳期邀請', String(snap.activeCampaignCount), '正在運作的 12 週單曲支援視窗', snap.activeCampaignCount > 0 ? 'is-good' : '')}
                ${renderMiniCard('當前風向', snap.styleTrendCurrent, '目前媒體與社群的主旋律', '')}
                ${renderMiniCard('下一波風向', snap.styleTrendForecast, `把握度 ${formatFloat(snap.styleTrendConfidence)}%`, '')}
              </div>
            </div>
          </article>

          <article class="story-dashboard__history-panel apple-glass-3d">
            <div class="story-dashboard__card-head">
              <div>
                <h3>最近週結算</h3>
                <p>用四個切面快速回看上一週的訓練、公演、工作與周邊。</p>
              </div>
              <span class="story-dashboard__pill">${escapeHtml(snap.lastTickLabel)}</span>
            </div>
            <div class="story-dashboard__tick-strip">
              ${renderTickCard('訓練', snap.lastTick.trainingTitle, snap.lastTick.trainingNote)}
              ${renderTickCard('公演', snap.lastTick.liveTitle, snap.lastTick.liveNote)}
              ${renderTickCard('工作', snap.lastTick.jobsTitle, snap.lastTick.jobsNote)}
              ${renderTickCard('周邊', snap.lastTick.goodsTitle, snap.lastTick.goodsNote)}
            </div>
            <div class="story-dashboard__history">
              ${snap.historyItems.length ? snap.historyItems.map(renderHistoryItem).join('') : renderEmpty('目前還沒有歷史節點。', '等第一個期望週期或主線判定落地後，這裡就會開始記錄。')}
            </div>
          </article>
        </div>
      </div>
    `;
  }
}

function buildSnapshot(gameState, blockers = []) {
  const meta = gameState?.meta ?? {};
  const globalState = gameState?.global ?? {};
  const schedules = gameState?.schedules ?? {};
  const singles = gameState?.singles ?? {};
  const records = gameState?.records ?? {};
  const runState = gameState?.flags?.runState ?? {};
  const hardcore = records.hardcore?.latestEvaluation ?? null;
  const tick = clampInt(meta.tick, 0, 999, 0);
  const maxWeeks = clampInt(meta.maxWeeks, 1, 999, normalizeDifficulty(meta.difficulty) === 'casual' ? 156 : 52);
  const weekDisplay = clampInt(tick + 1, 1, maxWeeks, 1);
  const veteranFans = num(gameState?.fanbase?.segments?.veteran?.size, 0);
  const kamiFans = num(gameState?.fanbase?.segments?.kamiOshi?.size, 0);
  const coreFans = veteranFans + kamiFans;
  const totalFans = sumFanSegments(gameState?.fanbase?.segments);
  const latestLog = Array.isArray(records.tickLogs) && records.tickLogs.length ? records.tickLogs[records.tickLogs.length - 1] : null;
  const operationsCurrent = records.expectations?.operations?.current ?? null;
  const fansCurrent = records.expectations?.fans?.current ?? null;
  const operationsResolved = lastItem(records.expectations?.operations?.history);
  const fansResolved = lastItem(records.expectations?.fans?.history);
  const styleTrend = gameState?.trends?.style ?? {};
  const currentProject = singles.currentProject ?? null;
  const cadence = singles.cadence ?? {};
  const currentWindowLives = arrayLength(schedules.upcomingLives);
  const conditionRows = buildConditionRows({ gameState, hardcore, coreFans, maxWeeks, weekDisplay });
  const expectationWindowLabel = `${operationsCurrent?.startTick ?? 1}-${operationsCurrent?.endTick ?? 8}`;

  return {
    blockers: normalizeBlockers(blockers),
    modeLabel: normalizeDifficulty(meta.difficulty) === 'casual' ? '自由營運 / 156 週' : '主線營運 / 52 週',
    title: normalizeDifficulty(meta.difficulty) === 'casual' ? '自由營運總覽' : '事務所總覽',
    lede:
      normalizeDifficulty(meta.difficulty) === 'casual'
        ? '自由營運沒有終局判定壓力，你可以把自家內容、外來邀請與長期培育慢慢排滿 156 週。'
        : '一年內要把資金、粉絲信任、核心飯與選拔平均能力照顧好；這裡只放目前最需要留意的事。',
    weekDisplay,
    maxWeeks,
    funds: num(globalState.funds, 0),
    fanTrust: num(globalState.fanTrust, 0),
    boardTrust: num(globalState.boardTrust, 0),
    coreFans,
    inboxCount: arrayLength(schedules.inbox),
    runStateLabel: runState.locked ? `${clean(runState.outcome) || '已判定'} / ${clean(runState.endingKey) || '已鎖定'}` : '進行中',
    pressureHeadline: runState.locked
      ? `本輪已在第 ${clampInt(runState.resolvedAtTick, 0, 999, tick)} 週結束`
      : normalizeDifficulty(meta.difficulty) === 'casual'
        ? `自由營運仍可繼續推進，距離上限還有 ${Math.max(0, maxWeeks - tick)} 週`
        : `距離年末判定還有 ${Math.max(0, maxWeeks - tick)} 週`,
    pressureBody: runState.locked
      ? clean(runState.message) || '目前已進入結局狀態，如要繼續模擬需重新開局。'
      : normalizeBlockers(blockers).length
        ? `目前有 ${normalizeBlockers(blockers).length} 件待處理：${normalizeBlockers(blockers).map((item) => item.shortLabel).join(' / ')}`
        : `收件箱 ${arrayLength(schedules.inbox)} 封 / 待結算工作 ${arrayLength(schedules.pendingJobs)} 件 / 即將舉行公演 ${arrayLength(schedules.upcomingLives)} 場 / 風向 ${clean(styleTrend.currentLabel) || '未定'}`,
    heroPills: buildHeroPills({ totalFans, currentProject, schedules, cadence, styleTrend }),
    conditionTitle: normalizeDifficulty(meta.difficulty) === 'casual' ? '自由進度' : '年末目標',
    conditionSubtitle:
      normalizeDifficulty(meta.difficulty) === 'casual'
        ? '自由營運沒有失敗壓力，但你仍然可以把同一套營運系統一路跑滿。'
        : '這些條件會一路累積到年末，任何一項太低都會令結局變差。',
    conditionChip: runState.locked ? clean(runState.endingKey) || '已判定' : `第 ${weekDisplay} 週`,
    conditions: conditionRows,
    expectations: {
      operations: buildExpectationSnapshot(operationsCurrent, operationsResolved, '營運期望'),
      fans: buildExpectationSnapshot(fansCurrent, fansResolved, '粉絲期望'),
    },
    expectationWindowLabel,
    campaignChip: currentProject ? clean(currentProject.phase) || '進行中' : '尚未有進行中單曲',
    styleTrendCurrent: clean(styleTrend.currentLabel) || '未定',
    styleTrendForecast: clean(styleTrend.forecastLabel) || '未定',
    styleTrendConfidence: num(styleTrend.confidence, 0),
    activeSingleTitle: currentProject?.title || '目前沒有進行中單曲',
    activeSingleNote: currentProject
      ? `階段 ${clean(currentProject.phase)} / 握手強度 ${clampInt(currentProject.handshakeIntensity, 0, 100, 0)} / 宣傳強度 ${clampInt(currentProject.promoIntensity, 0, 100, 0)}`
      : `目前共有 ${arrayLength(singles.queuedProjects)} 個單曲企劃在排隊。`,
    activeSingleTone: currentProject ? 'is-good' : 'is-alert',
    singleLockTitle: cadence.nextEligibleTick > tick ? `鎖定至第 ${cadence.nextEligibleTick} 週` : '現在可發單曲',
    singleLockNote: cadence.blockedReason || `單曲視窗 ${clampInt(cadence.campaignSupportWeeks, 0, 52, 12)} 週 / 最短間隔 ${clampInt(cadence.minReleaseGapWeeks, 0, 52, 12)} 週。`,
    singleLockTone: cadence.nextEligibleTick > tick ? '' : 'is-good',
    weeklyTheaterCount: currentWindowLives,
    pendingJobsCount: arrayLength(schedules.pendingJobs),
    upcomingLivesCount: arrayLength(schedules.upcomingLives),
    activeCampaignCount: arrayLength(schedules.singleCampaigns),
    lastTickLabel: latestLog ? `第 ${clampInt(latestLog.tick, 0, 999, tick)} 週` : '尚未有週結算',
    lastTick: buildLastTickSnapshot(latestLog),
    historyItems: buildHistoryItems(records, runState),
  };
}

function buildConditionRows({ gameState, hardcore, coreFans, maxWeeks, weekDisplay }) {
  if (normalizeDifficulty(gameState?.meta?.difficulty) === 'casual') {
    const ratio = clamp01(weekDisplay / Math.max(1, maxWeeks));
    return [{
      label: '休閒進度',
      value: `第 ${weekDisplay} 週`,
      target: `目標：第 ${maxWeeks} 週`,
      ratio,
      tone: ratio >= 1 ? 'is-pass' : '',
      note: '自由營運不會因主線條件不足而直接結束，你可以把同一輪營運一路跑滿。',
    }];
  }

  const evaluation = hardcore ?? {};
  const squadAverage = num(evaluation.squad?.averageAbility, num(evaluation.senbatsuAbilityAverage, 0));
  const funds = num(evaluation.funds, num(gameState?.global?.funds, 0));
  const fanTrust = num(evaluation.fanTrust, num(gameState?.global?.fanTrust, 0));
  const lineupChecked = num(evaluation.squad?.checkedCount, num(evaluation.checkedSenbatsuSize, 0));
  const squadPowerReady = Boolean(evaluation.checks?.squadPower);
  const lineupSource = clean(evaluation.lineup?.source || evaluation.lineupSource);

  return [
    {
      label: '資金',
      value: formatYen(funds),
      target: formatYen(50000000),
      ratio: clamp01(funds / 50000000),
      tone: funds >= 50000000 ? 'is-pass' : '',
      note: '用來支付巨蛋場租與搭建費的底線。',
    },
    {
      label: '粉絲信任',
      value: `${formatFloat(fanTrust)}%`,
      target: '> 80%',
      ratio: clamp01(fanTrust / 80),
      tone: fanTrust > 80 ? 'is-pass' : '',
      note: '年末需要粉絲信任維持在 80% 以上。',
    },
    {
      label: '核心飯',
      value: formatNumber(coreFans),
      target: '> 50,000',
      ratio: clamp01(coreFans / 50000),
      tone: coreFans > 50000 ? 'is-pass' : '',
      note: '古參飯與神推飯總數是年末判定的重要底線。',
    },
    {
      label: '選拔戰力',
      value: lineupSource ? `${formatFloat(squadAverage)} / 20 / 已檢查 ${lineupChecked} 人` : '尚未有可用陣容來源',
      target: '16 人 @ 16+',
      ratio: lineupSource ? clamp01(squadAverage / 16) : 0,
      tone: squadPowerReady ? 'is-pass' : lineupSource ? '' : 'is-fail',
      note: lineupSource ? `來源：${lineupSource}` : '尚未找到可供年末檢查的選拔陣容來源。',
    },
  ];
}

function buildExpectationSnapshot(current, resolved, fallbackLabel) {
  const targets = current?.targets || {};
  const chips = Object.entries(targets).map(([key, value]) => `${humanizeKey(key)} ${formatMetric(key, value)}`);
  const resolvedSummary = resolved
    ? `${resolveOutcomeLabel(clean(resolved.outcome) || 'pending')} / 平均達成 ${formatFloat(resolved.averageRatio || 0)}`
    : '尚未完成週期結算。';
  const actual = resolved?.actual || null;

  return {
    label: clean(current?.label) || fallbackLabel,
    note: `${clean(current?.startTick || 1)}-${clean(current?.endTick || 8)} / ${resolvedSummary}`,
    chips,
    actual,
  };
}

function buildLastTickSnapshot(logEntry) {
  if (!logEntry || !Array.isArray(logEntry.phaseReports)) {
    return {
      trainingTitle: '尚未結算',
      trainingNote: '等第一個週結算落地後，這裡才會出現訓練摘要。',
      liveTitle: '尚未結算',
      liveNote: '等第一個週結算落地後，這裡才會出現公演摘要。',
      jobsTitle: '尚未結算',
      jobsNote: '等第一個週結算落地後，這裡才會出現工作摘要。',
      goodsTitle: '尚未結算',
      goodsNote: '等第一個週結算落地後，這裡才會出現周邊摘要。',
    };
  }

  const training = getPhaseStats(logEntry, 'training');
  const live = getPhaseStats(logEntry, 'live');
  const jobs = getPhaseStats(logEntry, 'jobs');
  const goods = getPhaseStats(logEntry, 'goods');

  return {
    trainingTitle: `${formatFloat(training.totalProgressPoints || 0)} 進步點`,
    trainingNote: `${formatFloat(training.rookieProgressPoints || 0)} 新人點 / ${clampInt(training.completedSessions, 0, 9999, 0)} 次完成`,
    liveTitle: `${clampInt(live.heldLives, 0, 9999, 0)} 場公演`,
    liveNote: `${clampInt(live.incidents, 0, 9999, 0)} 次事故 / ${formatNumber(live.totalAttendance || 0)} 入場`,
    jobsTitle: `${clampInt(jobs.completedJobs, 0, 9999, 0)} 件工作`,
    jobsNote: `${clampInt(jobs.youtubeCount, 0, 9999, 0)} 支 YouTube / ${clampInt(jobs.tiktokCount, 0, 9999, 0)} 支 TikTok`,
    goodsTitle: formatYen(goods.revenueBooked || 0),
    goodsNote: `${formatFloat(goods.avgDesignQuality || 0)} 設計品質 / ${clampInt(goods.qualitySamples, 0, 9999, 0)} 份樣本`,
  };
}

function buildHistoryItems(records, runState) {
  const items = [];
  const operations = lastItem(records?.expectations?.operations?.history);
  const fans = lastItem(records?.expectations?.fans?.history);
  const hardcore = lastItem(records?.hardcore?.history);

  if (operations) {
    items.push({
      title: clean(operations.label) || '營運期望',
      note: `結果 ${resolveOutcomeLabel(clean(operations.outcome))} / 平均達成 ${formatFloat(operations.averageRatio || 0)}`,
      meta: `第 ${clean(operations.startTick)} 至 ${clean(operations.endTick)} 週`,
    });
  }
  if (fans) {
    items.push({
      title: clean(fans.label) || '粉絲期望',
      note: `結果 ${resolveOutcomeLabel(clean(fans.outcome))} / 平均達成 ${formatFloat(fans.averageRatio || 0)}`,
      meta: `第 ${clean(fans.startTick)} 至 ${clean(fans.endTick)} 週`,
    });
  }
  if (hardcore) {
    items.push({
      title: '主線判定',
      note: `${resolveStatusLabel(hardcore.status)} / ${clean(hardcore.endingKey) || '未判定'}`,
      meta: `第 ${clean(hardcore.tick)} 週`,
    });
  }
  if (runState?.locked) {
    items.unshift({
      title: '運行結局',
      note: clean(runState.message) || `${clean(runState.outcome)} / ${clean(runState.endingKey)}`,
      meta: `第 ${clean(runState.resolvedAtTick)} 週`,
    });
  }

  return items.slice(0, 4);
}

function renderBlockerBanner(blockers) {
  return `
    <div class="story-dashboard__blocker-banner">
      <div>
        <strong>本週待處理</strong>
        <p>${escapeHtml(blockers[0]?.message || '仍有未完成事項。')}</p>
      </div>
      <div class="story-dashboard__pill-row">
        ${blockers.map((item) => `<span class="story-dashboard__tag">${escapeHtml(item.shortLabel)}</span>`).join('')}
      </div>
    </div>
  `;
}

function renderStatCard(label, value) {
  return `<div class="story-dashboard__stat"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function renderConditionCard(item) {
  return `
    <div class="story-dashboard__condition ${escapeHtml(item.tone || '')}">
      <div class="story-dashboard__condition-top"><strong>${escapeHtml(item.label)}</strong><em>${escapeHtml(item.value)}</em></div>
      <div class="story-dashboard__progress"><span style="width:${Math.round(clamp01(item.ratio) * 100)}%"></span></div>
      <p class="story-dashboard__condition-note">${escapeHtml(item.target)}。${escapeHtml(item.note)}</p>
    </div>
  `;
}

function renderExpectationBlock(label, payload) {
  const actualSummary = payload.actual
    ? Object.entries(payload.actual).map(([key, value]) => `${humanizeKey(key)} ${formatMetric(key, value)}`).join(' / ')
    : '';
  return `
    <div class="story-dashboard__expectation">
      <div class="story-dashboard__condition-top"><h4>${escapeHtml(label)}</h4><em>${escapeHtml(payload.label)}</em></div>
      <div class="story-dashboard__expectation-tags">${payload.chips.length ? payload.chips.map((chip) => `<span class="story-dashboard__tag">${escapeHtml(chip)}</span>`).join('') : '<span class="story-dashboard__tag">目前沒有目標</span>'}</div>
      <p class="story-dashboard__expectation-note">${escapeHtml(payload.note)}</p>
      ${actualSummary ? `<p class="story-dashboard__expectation-note">實際結果：${escapeHtml(actualSummary)}</p>` : ''}
    </div>
  `;
}

function renderHistoryItem(item) {
  return `
    <div class="story-dashboard__history-item">
      <div class="story-dashboard__history-top"><h4>${escapeHtml(item.title)}</h4><strong>${escapeHtml(item.meta)}</strong></div>
      <span>${escapeHtml(item.note)}</span>
    </div>
  `;
}

function renderTickCard(label, title, note) {
  return `<div class="story-dashboard__tick-card"><span>${escapeHtml(label)}</span><strong>${escapeHtml(title)}</strong><span>${escapeHtml(note)}</span></div>`;
}

function renderQueueItem(label, title, note, tone) {
  return `<div class="story-dashboard__queue-item ${escapeHtml(tone || '')}"><div class="story-dashboard__queue-top"><h4>${escapeHtml(label)}</h4><strong>${escapeHtml(title)}</strong></div><span>${escapeHtml(note)}</span></div>`;
}

function renderMiniCard(label, value, note, tone) {
  return `<div class="story-dashboard__mini-card ${escapeHtml(tone || '')}"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong><span>${escapeHtml(note)}</span></div>`;
}

function renderEmpty(title, note) {
  return `<div class="story-dashboard__empty"><strong>${escapeHtml(title)}</strong><p class="story-dashboard__empty-note">${escapeHtml(note)}</p></div>`;
}

function buildHeroPills({ totalFans, currentProject, schedules, cadence, styleTrend }) {
  const pills = [`總粉絲 ${formatNumber(totalFans)}`];
  if (currentProject?.title) pills.push(`單曲 ${currentProject.title}`);
  pills.push(`${arrayLength(schedules.pendingJobs)} 件待結算工作`);
  pills.push(`${arrayLength(schedules.upcomingLives)} 場公演檔期`);
  if (num(cadence.nextEligibleTick, 0) > 0) pills.push(`下一次可發單曲：第 ${cadence.nextEligibleTick} 週`);
  pills.push(clean(styleTrend.currentLabel) || '風向未定');
  return pills.slice(0, 5);
}

function getPhaseStats(logEntry, phase) {
  return logEntry.phaseReports.find((report) => report?.phase === phase)?.stats ?? {};
}

function resolveElement(target, documentRef = globalThis.document) {
  if (target?.replaceChildren) return target;
  if (typeof target === 'string' && documentRef?.querySelector) return documentRef.querySelector(target);
  return null;
}

function pickCallbacks(options = {}) {
  return {
    ...(typeof options.onNavigate === 'function' ? { onNavigate: options.onNavigate } : {}),
    ...(typeof options.onAdvanceWeek === 'function' ? { onAdvanceWeek: options.onAdvanceWeek } : {}),
    ...(typeof options.onQuickAction === 'function' ? { onQuickAction: options.onQuickAction } : {}),
  };
}

function normalizeQuickActions(actions = []) {
  return (Array.isArray(actions) ? actions : [])
    .map((action) => ({
      id: clean(action?.id),
      label: clean(action?.label),
      tone: clean(action?.tone) || 'secondary',
      emphasis: action?.emphasis === true,
    }))
    .filter((action) => action.id && action.label);
}

function normalizeDifficulty(value) {
  return clean(value).toLowerCase() === 'casual' ? 'casual' : 'hardcore';
}

function normalizeBlockers(value) {
  return (Array.isArray(value) ? value : []).map((item) => ({
    id: clean(item?.id),
    tab: clean(item?.tab),
    shortLabel: clean(item?.shortLabel),
    message: clean(item?.message),
  })).filter((item) => item.id || item.shortLabel || item.message);
}

function sumFanSegments(segments = {}) {
  return Object.values(segments || {}).reduce((total, segment) => total + num(segment?.size, 0), 0);
}

function num(value, fallback = 0) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

function clamp01(value) {
  return Math.max(0, Math.min(1, num(value, 0)));
}

function clampInt(value, min, max, fallback) {
  const numeric = Math.round(num(value, fallback));
  return Math.max(min, Math.min(max, numeric));
}

function clean(value) {
  return String(value ?? '').trim();
}

function arrayLength(value) {
  return Array.isArray(value) ? value.length : 0;
}

function lastItem(list) {
  return Array.isArray(list) && list.length ? list[list.length - 1] : null;
}

function resolveOutcomeLabel(value) {
  const key = clean(value).toLowerCase();
  if (key === 'pass') return '達成';
  if (key === 'fail') return '未達成';
  if (key === 'good') return '良好';
  if (key === 'bad') return '不佳';
  if (key === 'pending') return '待判定';
  return clean(value) || '待判定';
}

function resolveStatusLabel(value) {
  const key = clean(value).toLowerCase();
  if (key === 'ongoing') return '進行中';
  if (key === 'completed') return '已完成';
  if (key === 'failed') return '失敗';
  if (key === 'passed' || key === 'pass') return '達成';
  return clean(value) || '未判定';
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatYen(value) {
  return `￥${Math.round(num(value, 0)).toLocaleString('en-US')}`;
}

function formatNumber(value) {
  return Math.round(num(value, 0)).toLocaleString('en-US');
}

function formatFloat(value) {
  return num(value, 0).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  });
}

function formatMetric(key, value) {
  const normalized = String(key).toLowerCase();
  if (normalized.includes('revenue')) return formatYen(value);
  if (normalized.includes('trust') || normalized.includes('quality')) return `${formatFloat(value)}%`;
  return formatFloat(value);
}

function humanizeKey(key) {
  const normalized = String(key || '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .trim()
    .toLowerCase();

  const dictionary = {
    'progress points': '進步點數',
    'rookie progress points': '新人進步點數',
    'youtube count': 'YouTube 數',
    'tiktok count': 'TikTok 數',
    'goods revenue': '周邊營收',
    'goods quality average': '周邊品質平均',
  };

  return dictionary[normalized] || normalized.replace(/\b\w/g, (token) => token.toUpperCase());
}

export default {
  STORY_DASHBOARD_VERSION,
  ensureStoryDashboardStyles,
  createStoryDashboard,
};
