export const OPERATIONS_INBOX_VERSION = '0.1.0';
const STYLE_ID = 'akb-operations-inbox-css';

export function ensureOperationsInboxStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing) return existing;

  const link = documentRef.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./operationsInbox.css', import.meta.url).href;
  documentRef.head.appendChild(link);
  return link;
}

export function createOperationsInbox(options = {}) {
  const target = resolveElement(options.target ?? options.root, options.documentRef);
  if (!target) throw new Error('createOperationsInbox() requires a valid target/root element.');

  if (options.autoInjectStyles !== false) {
    ensureOperationsInboxStyles(target.ownerDocument ?? globalThis.document);
  }

  const state = {
    target,
    root: (target.ownerDocument ?? globalThis.document).createElement('section'),
    gameState: options.gameState ?? null,
    activeView: clean(options.initialView || 'inbox') || 'inbox',
    selectedId: clean(options.initialSelectedId),
    callbacks: {
      onAcceptInvite: options.onAcceptInvite,
      onRejectInvite: options.onRejectInvite,
      onArchiveEntry: options.onArchiveEntry,
      onDismissEntry: options.onDismissEntry,
      onOpenTrendDesk: options.onOpenTrendDesk,
    },
  };

  state.root.className = 'operations-inbox-root';
  state.root.dataset.uiModule = 'operations-inbox';
  state.target.replaceChildren(state.root);
  state.root.addEventListener('click', onClick);
  render();

  return {
    version: OPERATIONS_INBOX_VERSION,
    root: state.root,
    update(nextGameState = state.gameState, nextOptions = {}) {
      state.gameState = nextGameState;
      state.callbacks = {
        ...state.callbacks,
        ...pickCallbacks(nextOptions),
      };
      if (nextOptions.activeView != null) state.activeView = clean(nextOptions.activeView) || 'inbox';
      if (nextOptions.selectedId != null) state.selectedId = clean(nextOptions.selectedId);
      render();
      return this;
    },
    setSelected(id) {
      state.selectedId = clean(id);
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
    const action = clean(trigger.dataset.action);
    const entryId = clean(trigger.dataset.entryId);
    const snapshot = buildSnapshot(state.gameState);
    const activeMailbox = snapshot.mailboxes?.[state.activeView] ?? snapshot.mailboxes?.inbox ?? { entries: [] };
    const entry = activeMailbox.entries.find((item) => item.id === entryId) || null;

    if (action === 'select' && entryId) {
      state.selectedId = entryId;
      render();
      return;
    }
    if (action === 'set-view') {
      state.activeView = clean(trigger.dataset.view) || 'inbox';
      render();
      return;
    }
    if (action === 'accept-invite' && entry) {
      state.callbacks.onAcceptInvite?.(entry);
      return;
    }
    if (action === 'open-trend-desk') {
      state.callbacks.onOpenTrendDesk?.(entry);
      return;
    }
    if (action === 'reject-invite' && entry) {
      state.callbacks.onRejectInvite?.(entry);
      return;
    }
    if (action === 'archive-entry' && entry) {
      state.callbacks.onArchiveEntry?.(entry);
      return;
    }
    if (action === 'dismiss-entry' && entry) {
      state.callbacks.onDismissEntry?.(entry);
      return;
    }
  }

  function render() {
    const snap = buildSnapshot(state.gameState);
    const activeMailbox = snap.mailboxes?.[state.activeView] ?? snap.mailboxes?.inbox ?? { entries: [] };
    if (!activeMailbox.entries.some((entry) => entry.id === state.selectedId)) {
      state.selectedId = activeMailbox.entries[0]?.id || '';
    }
    const selected = activeMailbox.entries.find((entry) => entry.id === state.selectedId) || null;

    state.root.innerHTML = `
      <div class="operations-inbox__shell">
        <aside class="operations-inbox__rail apple-glass-3d hover-glow">
          <div class="operations-inbox__head">
            <span class="operations-inbox__eyebrow">外部邀請 + 自家內容 + 趨勢報告</span>
            <h2>營運收件箱</h2>
            <p>${escapeHtml(snap.headline)}</p>
          </div>
          ${renderMailboxTabs(state.activeView, snap.mailboxes)}
          <div class="operations-inbox__mail-list">
            ${activeMailbox.entries.length
              ? activeMailbox.entries.map((entry) => renderInboxItem(entry, entry.id === state.selectedId)).join('')
              : renderEmpty(...resolveMailboxEmpty(state.activeView))}
          </div>
        </aside>

        <section class="operations-inbox__detail apple-glass-3d">
          ${selected ? renderDetail(selected, state.activeView) : renderEmpty('尚未選擇任何郵件。', '先從左邊選一封，或者回到右上角快捷動作跳去對應界面處理。')}
          <div class="operations-inbox__detail-grid">
            <div class="operations-inbox__quick-card">
              <div class="operations-inbox__detail-top">
                <div>
                  <h4>處理優先序</h4>
                  <span>收件箱目前優先處理排程送來的工作與報告。</span>
                </div>
                <span class="operations-inbox__badge is-tv">節奏</span>
              </div>
              <div class="operations-inbox__queue">
                ${renderQueueCard('急件邀請', countUrgentEntries(snap.mailboxes.inbox.entries), '優先度 68 以上，應優先決定接受或拒絕。', countUrgentEntries(snap.mailboxes.inbox.entries) > 0 ? 'is-alert' : '')}
                ${renderQueueCard('只讀報告', countReadonlyEntries(snap.mailboxes.inbox.entries), '媒體線、SNS 觀測與粉絲來信屬情報，不會直接進入行事曆。', '')}
                ${renderQueueCard('已封存', snap.archiveCount, '已處理但想留底的邀請與報告。', snap.archiveCount > 0 ? 'is-good' : '')}
              </div>
            </div>
            <div class="operations-inbox__quick-card">
              <div class="operations-inbox__detail-top">
                <div>
                  <h4>日程壓力</h4>
                  <span>目前公演 / 工作隊列裡已經排了多少內容。</span>
                </div>
                <span class="operations-inbox__badge is-tv">隊列</span>
              </div>
              <div class="operations-inbox__queue">
                ${renderQueueCard('待處理工作', snap.pendingJobs.length, '已經進入日曆、等待結算的工作。', snap.pendingJobs.length > 0 ? 'is-good' : '')}
                ${renderQueueCard('即將舉行 Live', snap.upcomingLives.length, '目前 lookahead 視窗內的舞台壓力。', snap.upcomingLives.length >= 5 ? 'is-good' : '')}
                ${renderQueueCard('Campaign 進行中', snap.activeCampaigns, '目前存活中的 12 週 single support window。', snap.activeCampaigns > 0 ? '' : 'is-alert')}
              </div>
            </div>
          </div>
          <div class="operations-inbox__feed">
            <div class="operations-inbox__log-card ${snap.lastJob.statusClass}">
              <div class="operations-inbox__log-top"><h4>最近一次工作結果</h4><strong>${escapeHtml(snap.lastJob.badge)}</strong></div>
              <span>${escapeHtml(snap.lastJob.body)}</span>
            </div>
            <div class="operations-inbox__log-card ${snap.lastInvite.statusClass}">
              <div class="operations-inbox__log-top"><h4>邀請紀錄</h4><strong>${escapeHtml(snap.lastInvite.badge)}</strong></div>
              <span>${escapeHtml(snap.lastInvite.body)}</span>
            </div>
          </div>
        </section>
      </div>
    `;
  }
}

function buildSnapshot(gameState) {
  const schedules = gameState?.schedules ?? {};
  const inbox = normalizeInboxEntries(gameState, schedules.inbox, 'inbox');
  const pendingJobs = Array.isArray(schedules.pendingJobs) ? schedules.pendingJobs : [];
  const upcomingLives = Array.isArray(schedules.upcomingLives) ? schedules.upcomingLives : [];
  const inviteLedger = Array.isArray(schedules.inviteLedger) ? schedules.inviteLedger : [];
  const inboxArchiveRaw = Array.isArray(gameState?.records?.inboxArchive) ? gameState.records.inboxArchive : [];
  const inboxDismissedRaw = Array.isArray(gameState?.records?.inboxDismissed) ? gameState.records.inboxDismissed : [];
  const inboxArchive = normalizeInboxEntries(gameState, inboxArchiveRaw, 'archive');
  const inboxDismissed = normalizeInboxEntries(gameState, inboxDismissedRaw, 'dismissed');
  const jobHistory = Array.isArray(gameState?.records?.jobHistory) ? gameState.records.jobHistory : [];
  const lastJob = jobHistory.length ? jobHistory[jobHistory.length - 1] : null;
  const lastInvite = inviteLedger.length ? inviteLedger[inviteLedger.length - 1] : null;

  return {
    headline: `目前有 ${inbox.length} 封待處理，已封存 ${inboxArchive.length} 封，已略過 ${inboxDismissed.length} 封。外來邀請、媒體線、SNS 觀測、粉絲來信與自家內容都會先進這裡。`,
    mailboxes: {
      inbox: {
        id: 'inbox',
        label: '收件箱',
        count: inbox.length,
        entries: inbox,
      },
      archive: {
        id: 'archive',
        label: '封存',
        count: inboxArchive.length,
        entries: inboxArchive,
      },
      dismissed: {
        id: 'dismissed',
        label: '略過',
        count: inboxDismissed.length,
        entries: inboxDismissed,
      },
    },
    pendingJobs,
    upcomingLives,
    archiveCount: inboxArchive.length,
    dismissedCount: inboxDismissed.length,
    activeCampaigns: Array.isArray(schedules.singleCampaigns) ? schedules.singleCampaigns.length : 0,
    lastJob: {
      badge: lastJob ? formatSubtypeLabel(lastJob.subtype || lastJob.status || 'job') : '空白',
      body: lastJob
        ? `${clean(lastJob.title) || '工作'} / ${formatStatusLabel(lastJob.status || 'completed')} / 表現 ${formatFloat(lastJob.quality || lastJob.performance?.quality || 0)}。`
        : '暫時未有已結算工作。電視、品牌、YouTube、TikTok 結算後都會記錄在這裡。',
      statusClass: lastJob ? 'is-good' : '',
    },
    lastInvite: {
      badge: lastInvite ? formatSubtypeLabel(lastInvite.subtype || 'invite') : '空白',
      body: lastInvite
        ? `${clean(lastInvite.title) || '邀請'} 由 ${formatSourceLabel(lastInvite.source || 'storyMode')} 建立${clean(lastInvite.tick) ? `，週結算 ${clean(lastInvite.tick)}` : ''}。`
        : '暫時未有邀請台帳紀錄。故事系統生成的電視 / 品牌邀請都會在這裡追蹤。',
      statusClass: lastInvite ? '' : 'is-alert',
    },
  };
}

function normalizeInboxEntries(gameState, list = [], mailbox = 'inbox') {
  return (Array.isArray(list) ? list : []).map((entry, index) => {
    const source = clean(entry?.source || entry?.metadata?.sourceLabel || 'inbox');
    const subtype = clean(entry?.subtype || entry?.kind || 'schedule');
    const metadata = entry?.metadata && typeof entry.metadata === 'object' ? entry.metadata : {};
    const cast = resolveCastLabels(gameState, entry.memberIds ?? entry.requestedMemberIds ?? entry.memberNames ?? entry.cast ?? []);
    const fee = num(entry?.fee, metadata.fee, 0);
    const sourceTags = normalizeCast(entry?.sourceTags ?? metadata.sourceTags ?? []);
    return {
      id: clean(entry?.id || `inbox_${index + 1}`),
      title: clean(entry?.title || '未命名邀請'),
      source,
      sourceLabel: formatSourceLabel(source, metadata),
      mailbox,
      kind: clean(entry?.kind || 'schedule'),
      kindLabel: formatKindLabel(entry?.kind || 'schedule'),
      subtype,
      subtypeLabel: formatSubtypeLabel(subtype),
      dateKey: clean(entry?.dateKey || entry?.date || ''),
      originDateKey: clean(entry?.originDateKey || entry?.scheduledDateKey || entry?.metadata?.originDateKey || entry?.dateKey || entry?.date || ''),
      handledDateKey: clean(entry?.handledDateKey || entry?.archivedAtDate || entry?.dismissedAtDate),
      handledTick: num(entry?.handledTick, 0),
      action: clean(entry?.action),
      actionLabel:
        clean(entry?.action) === 'archived'
          ? '封存'
          : clean(entry?.action) === 'dismissed'
            ? '略過'
            : '',
      venue: clean(entry?.venue || ''),
      fee,
      cast,
      notes: normalizeCast(entry?.notes || []),
      readOnly: entry?.kind === 'report' || metadata.readOnly === true,
      reportType: clean(metadata.reportType),
      reportTypeLabel: formatReportTypeLabel(metadata.reportType),
      channelLabel: clean(metadata.channelLabel || metadata.sourceLabel || metadata.reportType),
      channelLabelDisplay: formatChannelLabel(metadata.channelLabel || metadata.sourceLabel || metadata.reportType),
      sentiment: clean(metadata.sentiment),
      sentimentLabel: formatSentimentLabel(metadata.sentiment),
      sourceEventTitle: clean(metadata.sourceEventTitle),
      impactLabels: normalizeCast(metadata.impactLabels || []),
      offerSummary: clean(metadata.offerSummary),
      offerBullets: normalizeCast(metadata.offerBullets || []),
      editorialAsk: clean(metadata.editorialAsk),
      audienceHook: clean(metadata.audienceHook),
      timingNote: clean(metadata.timingNote),
      riskNote: clean(metadata.riskNote),
      deadlineLabel: clean(metadata.deadlineLabel),
      decisionHint: clean(metadata.decisionHint),
      networkLabel: clean(metadata.networkLabel),
      sourceTags,
      sourceTagPrimary: clean(entry?.sourceTagPrimary || metadata.sourceTagPrimary || sourceTags[0]),
      sourceTagPrimaryLabel: formatSourceTagLabel(entry?.sourceTagPrimary || metadata.sourceTagPrimary || sourceTags[0] || source, metadata),
      currentTrendLabel: clean(metadata.currentTrendLabel),
      forecastTrendLabel: clean(metadata.forecastTrendLabel),
      recommendedQuadrants: normalizeCast(metadata.recommendedQuadrants || []),
      recommendedMembers: normalizeCast(metadata.recommendedMembers || []),
      confidence: num(metadata.confidence, 0),
      metadata,
      entry,
    };
  });
}

function renderInboxItem(entry, active) {
  const copyParts = [entry.sourceLabel || entry.source, entry.dateKey || entry.originDateKey || '未定', entry.sourceTagPrimaryLabel || entry.sourceTagPrimary].filter(Boolean);
  return `
    <button type="button" class="operations-inbox__mail-item ${active ? 'is-active' : ''}" data-action="select" data-entry-id="${escapeHtml(entry.id)}">
      <div class="operations-inbox__mail-top">
        <div>
          <h3 class="operations-inbox__mail-title">${escapeHtml(entry.title)}</h3>
          <p class="operations-inbox__mail-copy">${escapeHtml(copyParts.join(' / '))}</p>
        </div>
        <span class="operations-inbox__badge is-${escapeHtml(entry.subtype)}">${escapeHtml(entry.readOnly ? `${entry.channelLabelDisplay || entry.subtypeLabel || entry.kindLabel}` : entry.subtypeLabel || entry.kindLabel)}</span>
      </div>
      <p class="operations-inbox__mail-meta">${entry.readOnly ? escapeHtml(entry.sourceEventTitle || entry.currentTrendLabel || '只讀報告') : escapeHtml(entry.offerSummary || `${entry.fee > 0 ? `${formatYen(entry.fee)} / ` : ''}${entry.venue || '未定場地'} / 排定 ${entry.cast.length} 人`)}</p>
    </button>
  `;
}

function renderDetail(entry, activeView = 'inbox') {
  const isHistoryView = activeView !== 'inbox';
  if (entry.kind === 'crisis') {
    return renderCrisisDetail(entry, activeView);
  }
  if (entry.readOnly) {
    return `
      <div class="operations-inbox__detail-card">
        <div class="operations-inbox__detail-top">
          <div>
            <span class="operations-inbox__eyebrow">${escapeHtml(entry.reportTypeLabel || entry.kindLabel)} / ${escapeHtml(isHistoryView ? `${entry.actionLabel || activeView}視圖` : '趨勢研判室')}</span>
            <h3>${escapeHtml(entry.title)}</h3>
            <p class="operations-inbox__detail-copy">${escapeHtml(entry.channelLabelDisplay || '情報線')} / ${escapeHtml(entry.currentTrendLabel || '只讀報告')} / 預測 ${escapeHtml(entry.forecastTrendLabel || '未提供')}</p>
          </div>
          <span class="operations-inbox__badge is-${escapeHtml(entry.subtype || 'report')}">${escapeHtml(entry.subtypeLabel || '報告')}</span>
        </div>
        <div class="operations-inbox__meta">
          ${renderMeta('當前', entry.currentTrendLabel || '未提供')}
          ${renderMeta('預測', entry.forecastTrendLabel || '未提供')}
          ${renderMeta('把握度', entry.confidence > 0 ? `${formatFloat(entry.confidence)}%` : '未提供')}
          ${renderMeta('來源', entry.sourceTagPrimaryLabel || entry.sourceLabel || '趨勢研判室')}
          ${renderMeta('風向', entry.sentimentLabel)}
        </div>
        ${isHistoryView ? renderHistorySummary(entry) : ''}
        ${entry.sourceEventTitle ? `<p class="operations-inbox__detail-copy">來源事件：${escapeHtml(entry.sourceEventTitle)}</p>` : ''}
        ${entry.sourceTags.length ? `<div class="operations-inbox__cast">${entry.sourceTags.map((item) => `<span class="operations-inbox__chip">${escapeHtml(item)}</span>`).join('')}</div>` : ''}
        ${entry.recommendedQuadrants.length ? `<div class="operations-inbox__cast">${entry.recommendedQuadrants.map((item) => `<span class="operations-inbox__chip">${escapeHtml(item)}</span>`).join('')}</div>` : ''}
        ${entry.recommendedMembers.length ? `<div class="operations-inbox__cast">${entry.recommendedMembers.map((item) => `<span class="operations-inbox__chip">${escapeHtml(item)}</span>`).join('')}</div>` : ''}
        ${entry.impactLabels.length ? `<div class="operations-inbox__cast">${entry.impactLabels.map((item) => `<span class="operations-inbox__chip">${escapeHtml(item)}</span>`).join('')}</div>` : ''}
        ${entry.notes.length ? `<p class="operations-inbox__detail-copy">${escapeHtml(entry.notes.join(' / '))}</p>` : ''}
        ${isHistoryView
          ? `<p class="operations-inbox__detail-copy">這封訊息已移到 ${escapeHtml(entry.actionLabel || activeView)} 視圖，只供回看。</p>`
          : `<div class="operations-inbox__actions">
              <button type="button" class="operations-inbox__button" data-action="open-trend-desk" data-entry-id="${escapeHtml(entry.id)}">打開趨勢研判室</button>
              <button type="button" class="operations-inbox__button" data-tone="secondary" data-action="archive-entry" data-entry-id="${escapeHtml(entry.id)}">封存</button>
              <button type="button" class="operations-inbox__button" data-tone="secondary" data-action="dismiss-entry" data-entry-id="${escapeHtml(entry.id)}">略過</button>
            </div>`}
      </div>
    `;
  }

  return `
    <div class="operations-inbox__detail-card">
        <div class="operations-inbox__detail-top">
          <div>
            <span class="operations-inbox__eyebrow">${escapeHtml(entry.kindLabel)} / ${escapeHtml(isHistoryView ? `${entry.actionLabel || activeView}視圖` : entry.subtypeLabel)}</span>
            <h3>${escapeHtml(entry.title)}</h3>
            <p class="operations-inbox__detail-copy">${escapeHtml(entry.sourceLabel || '收件箱邀請')} / ${escapeHtml(entry.originDateKey || entry.dateKey || entry.handledDateKey || '未定')}</p>
          </div>
          <span class="operations-inbox__badge is-${escapeHtml(entry.subtype)}">${escapeHtml(entry.subtypeLabel || entry.kindLabel)}</span>
        </div>
        <div class="operations-inbox__meta">
          ${renderMeta('場地', entry.venue || '未定')}
          ${renderMeta('報酬', entry.fee > 0 ? formatYen(entry.fee) : '未註明')}
          ${renderMeta('排定成員', `${entry.cast.length} 人`)}
          ${renderMeta('來源', entry.sourceTagPrimaryLabel || entry.sourceLabel || '故事系統')}
          ${renderMeta(isHistoryView ? '原始日期' : '回覆期限', isHistoryView ? (entry.originDateKey || entry.dateKey || '未提供') : (entry.deadlineLabel || '本週內'))}
        </div>
      ${isHistoryView ? renderHistorySummary(entry) : ''}
      ${entry.networkLabel ? `<p class="operations-inbox__detail-copy">窗口 / ${escapeHtml(entry.networkLabel)}</p>` : ''}
      ${entry.sourceTags.length ? `<div class="operations-inbox__cast">${entry.sourceTags.map((item) => `<span class="operations-inbox__chip">${escapeHtml(item)}</span>`).join('')}</div>` : ''}
      ${entry.offerSummary ? `<p class="operations-inbox__detail-copy">${escapeHtml(entry.offerSummary)}</p>` : ''}
      <div class="operations-inbox__cast">
        ${entry.cast.length ? entry.cast.slice(0, 12).map((member) => `<span class="operations-inbox__chip">${escapeHtml(member)}</span>`).join('') : '<span class="operations-inbox__chip">暫時未有指定成員</span>'}
      </div>
      ${entry.offerBullets.length ? `<div class="operations-inbox__cast">${entry.offerBullets.map((item) => `<span class="operations-inbox__chip">${escapeHtml(item)}</span>`).join('')}</div>` : ''}
      ${entry.editorialAsk ? `<p class="operations-inbox__detail-copy">企劃方想要 / ${escapeHtml(entry.editorialAsk)}</p>` : ''}
      ${entry.audienceHook ? `<p class="operations-inbox__detail-copy">受眾鉤子 / ${escapeHtml(entry.audienceHook)}</p>` : ''}
      ${entry.timingNote ? `<p class="operations-inbox__detail-copy">時機 / ${escapeHtml(entry.timingNote)}</p>` : ''}
      ${entry.riskNote ? `<p class="operations-inbox__detail-copy">風險 / ${escapeHtml(entry.riskNote)}</p>` : ''}
      ${entry.decisionHint ? `<p class="operations-inbox__detail-copy">判讀 / ${escapeHtml(entry.decisionHint)}</p>` : ''}
      ${entry.notes.length ? `<p class="operations-inbox__detail-copy">${escapeHtml(entry.notes.join(' / '))}</p>` : ''}
      ${isHistoryView
        ? `<p class="operations-inbox__detail-copy">這封邀請已移到 ${escapeHtml(entry.actionLabel || activeView)} 視圖，只供回看。</p>`
        : `<div class="operations-inbox__actions">
            <button type="button" class="operations-inbox__button" data-action="accept-invite" data-entry-id="${escapeHtml(entry.id)}">接受邀請</button>
            <button type="button" class="operations-inbox__button" data-tone="reject" data-action="reject-invite" data-entry-id="${escapeHtml(entry.id)}">拒絕邀請</button>
            <button type="button" class="operations-inbox__button" data-tone="secondary" data-action="archive-entry" data-entry-id="${escapeHtml(entry.id)}">封存</button>
            <button type="button" class="operations-inbox__button" data-tone="secondary" data-action="dismiss-entry" data-entry-id="${escapeHtml(entry.id)}">略過</button>
          </div>`}
    </div>
  `;
}

function renderCrisisDetail(entry, activeView = 'inbox') {
  const isHistoryView = activeView !== 'inbox';
  const crisis = entry.metadata?.crisis ?? {};
  const reasonLines = normalizeCast(crisis.reasonLines || []);
  const acceptLabel = clean(crisis.acceptLabel || '採取方案');
  const rejectLabel = clean(crisis.rejectLabel || '保守止損');
  const severity = clean(crisis.severity || '中');
  const categoryLabel = clean(crisis.categoryLabel || entry.sourceTagPrimaryLabel || '危機');

  return `
    <div class="operations-inbox__detail-card">
      <div class="operations-inbox__detail-top">
        <div>
          <span class="operations-inbox__eyebrow">${escapeHtml(entry.kindLabel)} / ${escapeHtml(isHistoryView ? `${entry.actionLabel || activeView}視圖` : categoryLabel)}</span>
          <h3>${escapeHtml(entry.title)}</h3>
          <p class="operations-inbox__detail-copy">${escapeHtml(entry.sourceLabel || '危機處理室')} / ${escapeHtml(entry.originDateKey || entry.dateKey || '未定')}</p>
        </div>
        <span class="operations-inbox__badge is-${escapeHtml(entry.subtype || 'urgent')}">${escapeHtml(entry.subtypeLabel || '急件')}</span>
      </div>
      <div class="operations-inbox__meta">
        ${renderMeta('嚴重度', severity)}
        ${renderMeta('來源類別', categoryLabel)}
        ${renderMeta('受影響成員', `${entry.cast.length} 人`)}
        ${renderMeta(isHistoryView ? '原始日期' : '回覆期限', isHistoryView ? (entry.originDateKey || entry.dateKey || '未提供') : (entry.deadlineLabel || '本週內'))}
      </div>
      ${entry.offerSummary ? `<p class="operations-inbox__detail-copy">${escapeHtml(entry.offerSummary)}</p>` : ''}
      ${reasonLines.length ? `<p class="operations-inbox__detail-copy">${escapeHtml(reasonLines.join(' / '))}</p>` : ''}
      <div class="operations-inbox__cast">
        ${entry.cast.length ? entry.cast.slice(0, 12).map((member) => `<span class="operations-inbox__chip">${escapeHtml(member)}</span>`).join('') : '<span class="operations-inbox__chip">暫時未有指定成員</span>'}
      </div>
      ${entry.offerBullets.length ? `<div class="operations-inbox__cast">${entry.offerBullets.map((item) => `<span class="operations-inbox__chip">${escapeHtml(item)}</span>`).join('')}</div>` : ''}
      ${entry.riskNote ? `<p class="operations-inbox__detail-copy">判讀 / ${escapeHtml(entry.riskNote)}</p>` : ''}
      ${entry.timingNote ? `<p class="operations-inbox__detail-copy">節奏 / ${escapeHtml(entry.timingNote)}</p>` : ''}
      ${isHistoryView
        ? `<p class="operations-inbox__detail-copy">這封危機急件已移到 ${escapeHtml(entry.actionLabel || activeView)} 視圖，只供回看。</p>`
        : `<div class="operations-inbox__actions">
            <button type="button" class="operations-inbox__button" data-action="accept-invite" data-entry-id="${escapeHtml(entry.id)}">${escapeHtml(acceptLabel)}</button>
            <button type="button" class="operations-inbox__button" data-tone="reject" data-action="reject-invite" data-entry-id="${escapeHtml(entry.id)}">${escapeHtml(rejectLabel)}</button>
          </div>`}
    </div>
  `;
}

function renderMailboxTabs(activeView, mailboxes = {}) {
  return `
    <div class="operations-inbox__views">
      ${['inbox', 'archive', 'dismissed'].map((view) => {
        const mailbox = mailboxes?.[view] ?? { label: view, count: 0 };
        return `
          <button
            type="button"
            class="operations-inbox__view-button ${activeView === view ? 'is-active' : ''}"
            data-action="set-view"
            data-view="${escapeHtml(view)}"
          >
            <strong>${escapeHtml(mailbox.label)}</strong>
            <span>${escapeHtml(String(mailbox.count ?? 0))}</span>
          </button>
        `;
      }).join('')}
    </div>
  `;
}

function renderHistorySummary(entry) {
  const lines = [
    entry.actionLabel ? `處理 / ${entry.actionLabel}` : '',
    entry.handledDateKey ? `處理日期 / ${entry.handledDateKey}` : '',
    entry.handledTick > 0 ? `處理週 / ${entry.handledTick}` : '',
  ].filter(Boolean);
  return lines.length ? `<p class="operations-inbox__detail-copy">${escapeHtml(lines.join(' / '))}</p>` : '';
}

function resolveMailboxEmpty(view = 'inbox') {
  if (view === 'archive') {
    return ['封存匣目前是空的。', '你封存過的邀請與情報訊息會留在這裡供回看。'];
  }
  if (view === 'dismissed') {
    return ['略過匣目前是空的。', '你略過的邀請與報告會留在這裡，方便之後對賬。'];
  }
  return ['收件箱目前是空的。', '外來邀請、自家內容草案與風向報告會在下週處理前出現在這裡。'];
}

function renderMeta(label, value) {
  return `<div class="operations-inbox__meta-item"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function renderQueueCard(label, value, note, tone) {
  return `<div class="operations-inbox__log-card ${escapeHtml(tone || '')}"><div class="operations-inbox__log-top"><h4>${escapeHtml(label)}</h4><strong>${escapeHtml(String(value))}</strong></div><span>${escapeHtml(note)}</span></div>`;
}

function renderEmpty(title, note) {
  return `<div class="operations-inbox__empty"><strong>${escapeHtml(title)}</strong><p>${escapeHtml(note)}</p></div>`;
}

function normalizeCast(value) {
  return (Array.isArray(value) ? value : [value])
    .map((item) => {
      if (typeof item === 'string' || typeof item === 'number') return String(item);
      if (item && typeof item === 'object') return clean(item.displayName || item.name || item.id || item.memberId);
      return '';
    })
    .filter(Boolean);
}

function formatSourceLabel(source, metadata = {}) {
  const sourceLabel = clean(metadata?.sourceLabel);
  if (sourceLabel) return formatSourceTagLabel(sourceLabel, metadata);
  const normalized = clean(source).toLowerCase();
  if (normalized === 'crisisengine') return '危機處理室';
  if (normalized === 'ownedcontent') return '自家內容';
  if (normalized.startsWith('storymode:autotheater')) return '劇場自動排程';
  if (normalized.startsWith('storymode:singlecampaign')) return '單曲宣傳排程';
  if (normalized === 'storymode') return '故事系統';
  if (normalized === 'trenddesk:media') return '趨勢研判室 / 媒體線';
  if (normalized === 'trenddesk:sns') return '趨勢研判室 / SNS 觀測';
  if (normalized === 'trenddesk:fanletter') return '趨勢研判室 / 粉絲來信';
  if (normalized === 'desk:media') return '媒體線';
  if (normalized === 'desk:sns') return 'SNS 觀測';
  if (normalized === 'desk:fanletter') return '粉絲來信';
  if (normalized === 'media desk') return '媒體線';
  if (normalized === 'sns watch') return 'SNS 觀測';
  if (normalized === 'fan letter') return '粉絲來信';
  return source || '收件箱';
}

function formatSourceTagLabel(value, metadata = {}) {
  const raw = clean(value);
  if (!raw) return '';
  const normalized = raw.toLowerCase();
  if (normalized === 'desk:media' || normalized === 'media') return '媒體線';
  if (normalized === 'desk:sns' || normalized === 'sns') return 'SNS 觀測';
  if (normalized === 'desk:fanletter' || normalized === 'fanletter') return '粉絲來信';
  if (normalized === 'media desk') return '媒體線';
  if (normalized === 'sns watch') return 'SNS 觀測';
  if (normalized === 'fan letter') return '粉絲來信';
  if (normalized === 'trenddesk:media') return '趨勢研判室 / 媒體線';
  if (normalized === 'trenddesk:sns') return '趨勢研判室 / SNS 觀測';
  if (normalized === 'trenddesk:fanletter') return '趨勢研判室 / 粉絲來信';
  if (normalized === 'incident-recap') return '事故複盤';
  if (normalized === 'viral-spread') return '片段擴散';
  if (normalized === 'afterglow') return '餘波追蹤';
  if (normalized === 'fan-recovery') return '粉絲修復';
  if (normalized === 'ownedcontent') return '自家內容';
  if (normalized.startsWith('storymode:autotheater')) return '劇場自動排程';
  if (normalized.startsWith('storymode:singlecampaign')) return '單曲宣傳排程';
  if (normalized === 'storymode') return '故事系統';
  if (normalized === 'urgent') return '急件';
  if (normalized === 'high-priority') return '高優先';
  const sourceLabel = clean(metadata?.sourceLabel);
  return sourceLabel || raw;
}

function formatKindLabel(value) {
  const normalized = clean(value).toLowerCase();
  if (normalized === 'report') return '報告';
  if (normalized === 'job') return '工作';
  if (normalized === 'schedule') return '邀請';
  if (normalized === 'crisis') return '危機';
  return value || '項目';
}

function formatSubtypeLabel(value) {
  const normalized = clean(value).toLowerCase();
  if (normalized === 'tvvariety') return '電視綜藝';
  if (normalized === 'tvtravel') return '旅番外景';
  if (normalized === 'radio') return '電台通告';
  if (normalized === 'magazine') return '雜誌拍攝';
  if (normalized === 'brand') return '品牌合作';
  if (normalized === 'sports') return '運動合作';
  if (normalized === 'stream') return '自家節目';
  if (normalized === 'shortvideo') return '短影片';
  if (normalized === 'theater') return '劇場公演';
  if (normalized === 'urgent') return '急件';
  if (normalized === 'report') return '報告';
  if (normalized === 'invite') return '邀請';
  return value || '項目';
}

function formatReportTypeLabel(value) {
  const normalized = clean(value).toLowerCase();
  if (normalized === 'media' || normalized === 'media desk') return '媒體線';
  if (normalized === 'sns' || normalized === 'sns watch') return 'SNS 觀測';
  if (normalized === 'fanletter' || normalized === 'fan letter') return '粉絲來信';
  return value || '報告';
}

function formatChannelLabel(value) {
  return formatReportTypeLabel(value);
}

function formatSentimentLabel(value) {
  const normalized = clean(value).toLowerCase();
  if (normalized === 'positive') return '偏正面';
  if (normalized === 'negative') return '偏負面';
  if (normalized === 'mixed') return '混合';
  if (normalized === 'watch') return '觀望';
  return clean(value) || '混合';
}

function formatStatusLabel(value) {
  const normalized = clean(value).toLowerCase();
  if (normalized === 'completed') return '已完成';
  if (normalized === 'scheduled') return '已排程';
  if (normalized === 'accepted') return '已接受';
  if (normalized === 'rejected') return '已拒絕';
  if (normalized === 'dismissed') return '已略過';
  if (normalized === 'cancelled') return '已取消';
  return clean(value) || '未提供';
}

function resolveElement(target, documentRef = globalThis.document) {
  if (target?.replaceChildren) return target;
  if (typeof target === 'string' && documentRef?.querySelector) return documentRef.querySelector(target);
  return null;
}

function pickCallbacks(options = {}) {
  return {
    ...(typeof options.onAcceptInvite === 'function' ? { onAcceptInvite: options.onAcceptInvite } : {}),
    ...(typeof options.onRejectInvite === 'function' ? { onRejectInvite: options.onRejectInvite } : {}),
    ...(typeof options.onArchiveEntry === 'function' ? { onArchiveEntry: options.onArchiveEntry } : {}),
    ...(typeof options.onDismissEntry === 'function' ? { onDismissEntry: options.onDismissEntry } : {}),
    ...(typeof options.onOpenTrendDesk === 'function' ? { onOpenTrendDesk: options.onOpenTrendDesk } : {}),
  };
}

function countUrgentEntries(entries = []) {
  return (Array.isArray(entries) ? entries : []).filter((entry) => entry.readOnly !== true && num(entry.entry?.priority, 0) >= 68).length;
}

function countReadonlyEntries(entries = []) {
  return (Array.isArray(entries) ? entries : []).filter((entry) => entry.readOnly === true).length;
}

function resolveCastLabels(gameState, value) {
  return (Array.isArray(value) ? value : [value])
    .map((item) => {
      if (typeof item === 'string' || typeof item === 'number') {
        const member = gameState?.members?.byId?.[String(item)];
        return member?.profile?.name_ja || String(item);
      }
      if (item && typeof item === 'object') return clean(item.displayName || item.name || item.id || item.memberId);
      return '';
    })
    .filter(Boolean);
}

function clean(value) {
  return String(value ?? '').trim();
}

function num(value, fallback = 0) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

function formatFloat(value) {
  return num(value, 0).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  });
}

function formatYen(value) {
  return `￥${Math.round(num(value, 0)).toLocaleString('en-US')}`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export default {
  OPERATIONS_INBOX_VERSION,
  ensureOperationsInboxStyles,
  createOperationsInbox,
};
