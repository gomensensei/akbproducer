import { getMember, touchGameState } from '../state/gameState.js';
import { rebuildScheduleIndexes } from '../resolver/scheduleResolver.js';
import { queueCampaignPromoContent, updateSingleCampaignPlan } from '../engine/storyModeEngine.js';

export const CAMPAIGN_TIMELINE_VERSION = '0.2.0';
const STYLE_ID = 'akb-campaign-timeline-css';

const CAMPAIGN_PRESETS = Object.freeze({
  lean: Object.freeze({
    id: 'lean',
    label: '輕量',
    promoIntensity: 42,
    handshakeIntensity: 28,
    note: '支出較低，成員負荷也較輕。',
  }),
  balanced: Object.freeze({
    id: 'balanced',
    label: '平衡',
    promoIntensity: 60,
    handshakeIntensity: 48,
    note: '保持穩定曝光，不過度消耗宣傳視窗。',
  }),
  blitz: Object.freeze({
    id: 'blitz',
    label: '衝刺',
    promoIntensity: 84,
    handshakeIntensity: 72,
    note: '話題最高，但成本與疲勞都會明顯上升。',
  }),
});

export function ensureCampaignTimelineStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing) return existing;

  const link = documentRef.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./campaignTimeline.css', import.meta.url).href;
  documentRef.head.appendChild(link);
  return link;
}

export function createCampaignTimeline(options = {}) {
  const target = resolveElement(options.target ?? options.root, options.documentRef);
  if (!target) throw new Error('createCampaignTimeline() requires a valid target/root element.');

  if (options.autoInjectStyles !== false) {
    ensureCampaignTimelineStyles(target.ownerDocument ?? globalThis.document);
  }

  const state = {
    target,
    root: (target.ownerDocument ?? globalThis.document).createElement('section'),
    gameState: options.gameState ?? null,
    selectedCampaignId: clean(options.initialSelectedCampaignId),
    callbacks: {
      onStateMutated: options.onStateMutated,
      onNavigate: options.onNavigate,
    },
  };

  state.root.className = 'campaign-timeline-root';
  state.root.dataset.uiModule = 'campaign-timeline';
  state.target.replaceChildren(state.root);
  state.root.addEventListener('click', onClick);
  render();

  return {
    version: CAMPAIGN_TIMELINE_VERSION,
    root: state.root,
    update(nextGameState = state.gameState, nextOptions = {}) {
      state.gameState = nextGameState;
      if (nextOptions.initialSelectedCampaignId != null) state.selectedCampaignId = clean(nextOptions.initialSelectedCampaignId);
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
      state.root.replaceChildren();
    },
  };

  function onClick(event) {
    const trigger = event.target.closest('[data-action]');
    if (!trigger || !state.root.contains(trigger)) return;

    const action = clean(trigger.dataset.action);
    const campaignId = clean(trigger.dataset.campaignId);

    if (action === 'select-campaign') {
      state.selectedCampaignId = campaignId;
      render();
      return;
    }

    if (!campaignId) return;

    if (action === 'apply-campaign-preset') {
      const preset = CAMPAIGN_PRESETS[clean(trigger.dataset.preset)];
      if (!preset) return;
      mutateCampaign(campaignId, { reason: 'campaign-preset', preset: preset.id }, () =>
        updateSingleCampaignPlan(
          state.gameState,
          campaignId,
          {
            promoIntensity: preset.promoIntensity,
            handshakeIntensity: preset.handshakeIntensity,
          },
          { reseedSupport: true }
        )
      );
      return;
    }

    if (action === 'queue-campaign-promo') {
      const channel = clean(trigger.dataset.channel) === 'tiktok' ? 'tiktok' : 'youtube';
      mutateCampaign(campaignId, { reason: 'campaign-owned-promo', channel }, () =>
        queueCampaignPromoContent(state.gameState, campaignId, channel)
      );
      return;
    }

    if (action === 'open-jobs') {
      const snapshot = buildSnapshot(state.gameState);
      const campaign = snapshot.campaigns.find((item) => item.id === campaignId);
      const selectedKey = campaign?.firstJobEntryId || campaign?.firstPromoEntryId || campaign?.firstSupportEntryId || '';
      state.callbacks.onNavigate?.('jobs', {
        tab: 'jobs',
        selectedKey,
      });
      return;
    }

    if (action === 'open-planner') {
      const snapshot = buildSnapshot(state.gameState);
      const campaign = snapshot.campaigns.find((item) => item.id === campaignId);
      state.callbacks.onNavigate?.('planner', {
        tab: 'planner',
        selectedEntryId: campaign?.firstSupportEntryId || '',
      });
    }
  }

  function mutateCampaign(campaignId, detail, mutator) {
    if (!state.gameState || typeof mutator !== 'function') return;
    const result = mutator();
    if (!result) return;
    rebuildScheduleIndexes(state.gameState, { referenceDate: state.gameState?.meta?.date });
    touchGameState(state.gameState);
    state.callbacks.onStateMutated?.(state.gameState, {
      campaignId,
      ...detail,
      result,
    });
    render();
  }

  function render() {
    const snapshot = buildSnapshot(state.gameState);
    if (!snapshot.campaigns.some((campaign) => campaign.id === state.selectedCampaignId)) {
      state.selectedCampaignId = snapshot.campaigns[0]?.id || '';
    }
    const selected = snapshot.campaigns.find((campaign) => campaign.id === state.selectedCampaignId) || null;

    state.root.innerHTML = `
      <div class="campaign-timeline">
        <section class="campaign-timeline__hero apple-glass-3d hover-glow">
          <div>
            <span class="campaign-timeline__eyebrow">單曲宣傳支援</span>
            <h2>單曲宣傳分配室</h2>
            <p>${escapeHtml(snapshot.heroCopy)}</p>
          </div>
          <div class="campaign-timeline__hero-grid">
            ${renderStat('宣傳期', String(snapshot.campaigns.length))}
            ${renderStat('進行中', String(snapshot.activeCount))}
            ${renderStat('支援項目', String(snapshot.supportCount))}
            ${renderStat('自家宣傳', String(snapshot.ownedPromoCount))}
          </div>
        </section>

        <div class="campaign-timeline__layout">
          <aside class="campaign-timeline__rail apple-glass-3d">
            <div class="campaign-timeline__section-head">
              <div>
                <h3>宣傳期</h3>
                <p>選擇進行中的單曲視窗，再重新分配宣傳壓力與自家支援。</p>
              </div>
            </div>
            <div class="campaign-timeline__campaign-list">
              ${snapshot.campaigns.length
                ? snapshot.campaigns.map((campaign) => renderCampaignCard(campaign, campaign.id === state.selectedCampaignId)).join('')
                : renderEmpty('暫時未有宣傳視窗。', '先建立並啟動一個單曲企劃，之後這裡就可以分配支援。')}
            </div>
          </aside>

          <section class="campaign-timeline__detail apple-glass-3d">
            ${selected
              ? renderDetail(selected)
              : renderEmpty('尚未選擇宣傳期。', '從左側列表選擇一個宣傳期，就可以查看支援視窗與宣傳分配。')}
          </section>
        </div>
      </div>
    `;
  }
}

function buildSnapshot(gameState) {
  const schedules = gameState?.schedules ?? {};
  const campaigns = Array.isArray(schedules.singleCampaigns) ? schedules.singleCampaigns : [];
  const inbox = Array.isArray(schedules.inbox) ? schedules.inbox : [];
  const calendar = Array.isArray(schedules.calendar) ? schedules.calendar : [];
  const liveHistory = Array.isArray(gameState?.records?.liveHistory) ? gameState.records.liveHistory : [];
  const jobHistory = Array.isArray(gameState?.records?.jobHistory) ? gameState.records.jobHistory : [];

  const normalized = campaigns.map((campaign, index) =>
    normalizeCampaignCard(gameState, campaign, index, inbox, calendar, liveHistory, jobHistory)
  );

  return {
    heroCopy: normalized.length
      ? '在宣傳期失去節奏前調整壓力。預設方案會改寫後續支援，自家宣傳則可補上空窗週的媒體熱度。'
      : '暫時未有進行中的單曲宣傳。當單曲進入主線視窗後，這裡會成為重新分配宣傳壓力的地方。',
    campaigns: normalized,
    activeCount: normalized.filter((campaign) => campaign.status !== 'completed').length,
    supportCount: normalized.reduce((sum, campaign) => sum + campaign.supportItems.length, 0),
    ownedPromoCount: normalized.reduce((sum, campaign) => sum + campaign.ownedPromoCount, 0),
  };
}

function normalizeCampaignCard(gameState, campaign, index, inbox, calendar, liveHistory, jobHistory) {
  const generatedIds = uniqueStrings([
    ...(campaign.generatedEventIds || []),
    ...(campaign.generatedInviteIds || []),
    ...(campaign.ownedPromoJobIds || []),
  ]);
  const supportItems = generatedIds
    .map((id) => buildSupportItem(gameState, id, campaign, inbox, calendar, liveHistory, jobHistory))
    .filter(Boolean)
    .sort(compareSupportItems);
  const weeks = buildWeekTrack(campaign, supportItems);
  const mix = summarizeSupportMix(supportItems);
  const nextMilestone = supportItems.find((item) => item.status !== 'completed' && item.status !== 'cancelled') || supportItems[0] || null;

  return {
    id: clean(campaign.projectId) || `campaign_${index + 1}`,
    title: clean(campaign.title) || `Campaign ${index + 1}`,
    status: clean(campaign.status) || 'active',
    phase: clean(campaign.phase) || 'planning',
    promoIntensity: Math.round(num(campaign.promoIntensity, 0)),
    handshakeIntensity: Math.round(num(campaign.handshakeIntensity, 0)),
    styleDemandLabel: clean(campaign.styleDemand?.label),
    styleTrendFit: round1(num(campaign.styleTrendFit, 0)),
    fairnessRisk: round1(num(campaign.fairnessRisk, 0)),
    centerPressure: round1(num(campaign.centerPressure, 0)),
    projectedSales: Math.round(num(campaign.projectedSales, 0)),
    actualSales: Math.round(num(campaign.actualSales, 0)),
    centerId: clean(campaign.centerId),
    centerName: resolveMemberName(gameState, campaign.centerId),
    lineupCount: arrayLength(campaign.lineupMemberIds),
    eventCount: arrayLength(campaign.generatedEventIds),
    inviteCount: arrayLength(campaign.generatedInviteIds),
    ownedPromoCount: arrayLength(campaign.ownedPromoJobIds),
    startTick: Math.round(num(campaign.campaignStartTick, 0)),
    endTick: Math.max(Math.round(num(campaign.campaignStartTick, 0)), Math.round(num(campaign.campaignEndsAtTick, 0))),
    weeks,
    supportItems,
    mix,
    nextMilestone,
    firstSupportEntryId: supportItems.find((item) => item.status !== 'completed' && item.status !== 'cancelled')?.id || '',
    firstJobEntryId: supportItems.find((item) => item.entryKind === 'job' && item.lane !== 'promo' && item.status !== 'completed' && item.status !== 'cancelled')?.id || '',
    firstPromoEntryId: supportItems.find((item) => item.lane === 'promo' && item.status !== 'completed' && item.status !== 'cancelled')?.id || '',
  };
}

function buildSupportItem(gameState, id, campaign, inbox, calendar, liveHistory, jobHistory) {
  const targetId = clean(id);
  if (!targetId) return null;

  const inboxEntry = inbox.find((entry) => clean(entry?.id) === targetId) || null;
  const calendarEntry = calendar.find((entry) => clean(entry?.id) === targetId) || null;
  const liveSettlement = liveHistory.find((entry) => clean(entry?.eventId) === targetId) || null;
  const jobSettlement = jobHistory.find((entry) => clean(entry?.eventId) === targetId) || null;
  const source = calendarEntry || inboxEntry || null;
  if (!source && !liveSettlement && !jobSettlement) return null;

  const rawKind = clean(source?.kind || (jobSettlement ? 'job' : liveSettlement ? 'live' : 'misc'));
  const subtype = clean(source?.subtype || liveSettlement?.subtype || jobSettlement?.subtype || 'support');
  const supportType = clean(
    source?.metadata?.supportType ||
    source?.metadata?.expectationTag ||
    (source?.source === 'ownedContent' && subtype === 'shortVideo' ? 'ownedTiktok' : '') ||
    (source?.source === 'ownedContent' ? 'ownedYoutube' : '') ||
    subtype
  );
  const lane = supportType === 'ownedYoutube' || supportType === 'ownedTiktok'
    ? 'promo'
    : rawKind === 'job'
      ? 'invite'
      : 'event';
  const dateKey = clean(source?.dateKey || liveSettlement?.dateKey || jobSettlement?.dateKey);
  const status = liveSettlement?.status ||
    jobSettlement?.status ||
    (calendarEntry ? clean(calendarEntry?.status) || 'scheduled' : inboxEntry ? 'inbox' : 'missing');
  const memberIds = uniqueStrings(
    source?.requestedMemberIds ??
    source?.memberIds ??
    source?.payload?.memberIds ??
    []
  );
  const memberNames = memberIds.map((memberId) => resolveMemberName(gameState, memberId)).filter(Boolean);
  const venue = clean(source?.venue || source?.metadata?.sourceLabel);

  return {
    id: targetId,
    title: clean(source?.title || liveSettlement?.title || jobSettlement?.title || targetId),
    subtype,
    supportType,
    lane,
    entryKind: rawKind,
    dateKey,
    status,
    weekOffset: clampInt(num(dateToTickOffset(campaign.campaignStartDate, dateKey), 0), 0, 64, 0),
    memberCount: memberIds.length,
    memberNames,
    label: resolveSupportLabel(supportType, subtype, lane),
    detail: buildSupportDetail({
      lane,
      venue,
      liveSettlement,
      jobSettlement,
      memberNames,
    }),
  };
}

function buildSupportDetail(payload = {}) {
  if (payload.liveSettlement) {
    return `公演品質 ${round1(num(payload.liveSettlement.quality, 0))} / 入場 ${Math.round(num(payload.liveSettlement.attendance, 0)).toLocaleString('en-US')}`;
  }
  if (payload.jobSettlement) {
    return `工作品質 ${round1(num(payload.jobSettlement.quality, 0))} / 收益 ${Math.round(num(payload.jobSettlement.revenueBooked, 0)).toLocaleString('en-US')}`;
  }
  if (payload.lane === 'promo') {
    const castPreview = payload.memberNames.length ? payload.memberNames.slice(0, 3).join(' / ') : '自動排人';
    return `自家宣傳已排入：${castPreview}。`;
  }
  return payload.venue || '等待執行。';
}

function summarizeSupportMix(items = []) {
  const summary = {
    handshake: 0,
    releaseEvent: 0,
    tv: 0,
    radio: 0,
    magazine: 0,
    travel: 0,
    ownedYoutube: 0,
    ownedTiktok: 0,
  };

  items.forEach((item) => {
    if (item.supportType in summary) {
      summary[item.supportType] += 1;
      return;
    }
    if (item.subtype === 'tv') summary.tv += 1;
    if (item.subtype === 'radio') summary.radio += 1;
    if (item.subtype === 'magazine') summary.magazine += 1;
  });

  return summary;
}

function buildWeekTrack(campaign, supportItems) {
  const startTick = Math.round(num(campaign.campaignStartTick, 0));
  const endTick = Math.max(startTick, Math.round(num(campaign.campaignEndsAtTick, startTick)));
  const weeks = [];

  for (let tick = startTick; tick <= endTick; tick += 1) {
    const items = supportItems.filter((item) => startTick + item.weekOffset === tick);
    weeks.push({
      tick,
      label: `第 ${tick + 1} 週`,
      items,
      eventCount: items.filter((item) => item.lane === 'event').length,
      inviteCount: items.filter((item) => item.lane === 'invite').length,
      promoCount: items.filter((item) => item.lane === 'promo').length,
      settledCount: items.filter((item) => item.status === 'completed').length,
    });
  }

  return weeks;
}

function renderCampaignCard(campaign, active) {
  const nextLabel = campaign.nextMilestone
    ? `${campaign.nextMilestone.label} / ${campaign.nextMilestone.dateKey || '日期未定'}`
    : '未有支援排程。';

  return `
    <button type="button" class="campaign-timeline__campaign-card ${active ? 'is-active' : ''}" data-action="select-campaign" data-campaign-id="${escapeHtml(campaign.id)}">
      <div class="campaign-timeline__card-top">
        <div>
          <h3>${escapeHtml(campaign.title)}</h3>
          <p>${escapeHtml(campaign.phase)} / ${escapeHtml(campaign.status)} / 第 ${campaign.startTick + 1}-${campaign.endTick + 1} 週</p>
        </div>
        <span class="campaign-timeline__badge">${escapeHtml(String(campaign.lineupCount))} 人</span>
      </div>
      <div class="campaign-timeline__mini-grid">
        ${renderStat('宣傳', String(campaign.promoIntensity))}
        ${renderStat('握手', String(campaign.handshakeIntensity))}
        ${renderStat('支援', String(campaign.supportItems.length))}
        ${renderStat('自家', String(campaign.ownedPromoCount))}
      </div>
      <p class="campaign-timeline__rail-copy">${escapeHtml(nextLabel)}</p>
    </button>
  `;
}

function renderDetail(campaign) {
  return `
    <div class="campaign-timeline__detail-shell">
      <div class="campaign-timeline__detail-head">
        <div>
          <span class="campaign-timeline__eyebrow">${escapeHtml(campaign.phase)} / ${escapeHtml(campaign.status)}</span>
          <h3>${escapeHtml(campaign.title)}</h3>
          <p>第 ${campaign.startTick + 1} 週至第 ${campaign.endTick + 1} 週 / 宣傳 ${campaign.promoIntensity} / 握手 ${campaign.handshakeIntensity}</p>
        </div>
        <div class="campaign-timeline__pill-row">
          <span class="campaign-timeline__pill">中心位 ${escapeHtml(campaign.centerName || campaign.centerId || '未定')}</span>
          <span class="campaign-timeline__pill">選拔 ${escapeHtml(String(campaign.lineupCount))} 人</span>
          <span class="campaign-timeline__pill">${escapeHtml(campaign.styleDemandLabel || '未設定風格要求')}</span>
        </div>
      </div>

      <div class="campaign-timeline__summary-grid">
        ${renderSummaryCard('支援項目', String(campaign.supportItems.length))}
        ${renderSummaryCard('自家宣傳', String(campaign.ownedPromoCount))}
        ${renderSummaryCard('公平疑慮', String(campaign.fairnessRisk))}
        ${renderSummaryCard('中心位壓力', String(campaign.centerPressure))}
        ${renderSummaryCard('預估銷量', campaign.projectedSales > 0 ? campaign.projectedSales.toLocaleString('en-US') : '未定')}
        ${renderSummaryCard('實際銷量', campaign.actualSales > 0 ? campaign.actualSales.toLocaleString('en-US') : '未定')}
        ${renderSummaryCard('風向契合', campaign.styleTrendFit > 0 ? String(campaign.styleTrendFit) : '未定')}
        ${renderSummaryCard('下一節點', campaign.nextMilestone ? campaign.nextMilestone.label : '未定')}
      </div>

      ${renderAllocatorPanel(campaign)}

      <article class="campaign-timeline__timeline-panel">
        <div class="campaign-timeline__section-head">
          <div>
            <h4>12 週支援表</h4>
            <p>活動、外來邀請與自家宣傳都會落在同一張週表上。</p>
          </div>
        </div>
        <div class="campaign-timeline__week-strip">
          ${campaign.weeks.map(renderWeekCell).join('')}
        </div>
      </article>

      <article class="campaign-timeline__timeline-panel">
        <div class="campaign-timeline__section-head">
          <div>
            <h4>支援隊列</h4>
            <p>目前掛在這個宣傳視窗內的項目，按日期排序。</p>
          </div>
        </div>
        <div class="campaign-timeline__support-stack">
          ${campaign.supportItems.length
            ? campaign.supportItems.map(renderSupportItem).join('')
            : renderEmpty('暫時未有支援項目。', '套用一個節奏預設，或者排入自家宣傳，開始填滿宣傳視窗。')}
        </div>
      </article>
    </div>
  `;
}

function renderAllocatorPanel(campaign) {
  return `
    <article class="campaign-timeline__timeline-panel campaign-timeline__timeline-panel--allocator">
      <div class="campaign-timeline__section-head">
        <div>
          <h4>宣傳配置</h4>
          <p>預設會重排後續支援；自家宣傳可直接加入自製工作，不用等外來邀請。</p>
        </div>
      </div>

      <div class="campaign-timeline__allocator-grid">
        <div class="campaign-timeline__allocator-column">
          <div class="campaign-timeline__section-head">
            <div>
              <h4>節奏預設</h4>
              <p>按選定強度重新建立後續宣傳支援。</p>
            </div>
          </div>
          <div class="campaign-timeline__preset-grid">
            ${Object.values(CAMPAIGN_PRESETS).map((preset) => renderPresetCard(campaign, preset)).join('')}
          </div>
        </div>

        <div class="campaign-timeline__allocator-column">
          <div class="campaign-timeline__section-head">
            <div>
              <h4>自家宣傳</h4>
              <p>用可控媒體熱度填補空週，再直接跳到工作台或一週安排。</p>
            </div>
          </div>
          <div class="campaign-timeline__button-row">
            <button type="button" class="campaign-timeline__button" data-action="queue-campaign-promo" data-campaign-id="${escapeHtml(campaign.id)}" data-channel="youtube">排 YouTube</button>
            <button type="button" class="campaign-timeline__button" data-action="queue-campaign-promo" data-campaign-id="${escapeHtml(campaign.id)}" data-channel="tiktok">排 TikTok</button>
            <button type="button" class="campaign-timeline__button" data-tone="secondary" data-action="open-jobs" data-campaign-id="${escapeHtml(campaign.id)}">打開工作台</button>
            <button type="button" class="campaign-timeline__button" data-tone="secondary" data-action="open-planner" data-campaign-id="${escapeHtml(campaign.id)}">打開一週安排</button>
          </div>
          <div class="campaign-timeline__chip-row">
            ${renderSupportMixChips(campaign.mix)}
          </div>
        </div>
      </div>
    </article>
  `;
}

function renderPresetCard(campaign, preset) {
  const active = Math.abs(campaign.promoIntensity - preset.promoIntensity) <= 2 &&
    Math.abs(campaign.handshakeIntensity - preset.handshakeIntensity) <= 2;

  return `
    <button type="button" class="campaign-timeline__preset-card ${active ? 'is-active' : ''}" data-action="apply-campaign-preset" data-campaign-id="${escapeHtml(campaign.id)}" data-preset="${escapeHtml(preset.id)}">
      <strong>${escapeHtml(preset.label)}</strong>
      <span>宣傳 ${escapeHtml(String(preset.promoIntensity))}</span>
      <span>握手 ${escapeHtml(String(preset.handshakeIntensity))}</span>
      <p>${escapeHtml(preset.note)}</p>
    </button>
  `;
}

function renderSupportMixChips(mix = {}) {
  const chips = [
    mix.handshake ? `握手 ${mix.handshake}` : '',
    mix.releaseEvent ? `發售活動 ${mix.releaseEvent}` : '',
    mix.tv ? `TV ${mix.tv}` : '',
    mix.radio ? `Radio ${mix.radio}` : '',
    mix.magazine ? `雜誌 ${mix.magazine}` : '',
    mix.travel ? `外景 ${mix.travel}` : '',
    mix.ownedYoutube ? `YouTube ${mix.ownedYoutube}` : '',
    mix.ownedTiktok ? `TikTok ${mix.ownedTiktok}` : '',
  ].filter(Boolean);

  return chips.length
    ? chips.map((chip) => `<span class="campaign-timeline__chip">${escapeHtml(chip)}</span>`).join('')
    : '<span class="campaign-timeline__chip is-empty">暫時未有支援組合。</span>';
}

function renderWeekCell(week) {
  const intensity = Math.min(4, week.eventCount + week.inviteCount + week.promoCount);
  return `
    <div class="campaign-timeline__week-cell is-${intensity}">
      <strong>${escapeHtml(week.label)}</strong>
      <span>${week.eventCount} 活動 / ${week.inviteCount} 邀請</span>
      <span>${week.promoCount} 宣傳 / ${week.settledCount} 已結算</span>
    </div>
  `;
}

function renderSupportItem(item) {
  return `
    <article class="campaign-timeline__support-card is-${escapeHtml(item.status)}">
      <div class="campaign-timeline__card-top">
        <div>
          <h4>${escapeHtml(item.title)}</h4>
          <p>${escapeHtml(item.dateKey || '日期未定')} / ${escapeHtml(item.label)} / 第 +${escapeHtml(String(item.weekOffset))} 週</p>
        </div>
        <span class="campaign-timeline__badge">${escapeHtml(item.status)}</span>
      </div>
      <div class="campaign-timeline__chip-row">
        <span class="campaign-timeline__chip">${escapeHtml(formatSupportLane(item.lane))}</span>
        <span class="campaign-timeline__chip">${escapeHtml(formatSupportSubtype(item.subtype))}</span>
        ${item.memberCount ? `<span class="campaign-timeline__chip">${escapeHtml(String(item.memberCount))} 人</span>` : ''}
      </div>
      <p>${escapeHtml(item.detail)}</p>
    </article>
  `;
}

function compareSupportItems(left, right) {
  return clean(left.dateKey).localeCompare(clean(right.dateKey)) || clean(left.title).localeCompare(clean(right.title));
}

function resolveSupportLabel(supportType, subtype, lane) {
  if (supportType === 'ownedYoutube') return '自家 YouTube';
  if (supportType === 'ownedTiktok') return '自家 TikTok';
  if (supportType === 'releaseEvent') return '發售活動';
  if (supportType === 'handshake') return '握手會';
  if (supportType === 'travel') return '外景';
  if (supportType === 'tv') return '電視邀請';
  if (supportType === 'radio') return '電台邀請';
  if (supportType === 'magazine') return '雜誌邀請';
  return lane === 'invite' ? `${subtype || '宣傳'}邀請` : subtype || '支援';
}

function formatSupportLane(value) {
  const key = clean(value);
  if (key === 'event') return '活動';
  if (key === 'invite') return '邀請';
  if (key === 'promo') return '宣傳';
  return key || '支援';
}

function formatSupportSubtype(value) {
  const key = clean(value).toLowerCase();
  if (key === 'handshake') return '握手會';
  if (key === 'release') return '發售';
  if (key === 'tv') return '電視';
  if (key === 'radio') return '電台';
  if (key === 'magazine') return '雜誌';
  if (key === 'travel') return '外景';
  if (key === 'youtube') return 'YouTube';
  if (key === 'tiktok') return 'TikTok';
  return clean(value) || '支援';
}

function resolveMemberName(gameState, memberId) {
  const member = getMember(gameState, memberId);
  return clean(member?.profile?.name_ja || member?.displayName || member?.profile?.nickname || memberId);
}

function dateToTickOffset(startDate, targetDate) {
  const start = parseDate(startDate);
  const target = parseDate(targetDate);
  if (!start || !target) return 0;
  return Math.round((target.getTime() - start.getTime()) / (1000 * 60 * 60 * 24 * 7));
}

function parseDate(value) {
  const text = clean(value);
  if (!text) return null;
  const parsed = new Date(text);
  return Number.isFinite(parsed.getTime()) ? parsed : null;
}

function renderStat(label, value) {
  return `<div class="campaign-timeline__stat"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function renderSummaryCard(label, value) {
  return `<div class="campaign-timeline__summary-card"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function renderEmpty(title, note) {
  return `<div class="campaign-timeline__empty"><strong>${escapeHtml(title)}</strong><p>${escapeHtml(note)}</p></div>`;
}

function resolveElement(target, documentRef = globalThis.document) {
  if (target?.replaceChildren) return target;
  if (typeof target === 'string' && documentRef?.querySelector) return documentRef.querySelector(target);
  return null;
}

function clean(value) {
  return String(value ?? '').trim();
}

function num(value, fallback = 0) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

function round1(value) {
  return Math.round(num(value, 0) * 10) / 10;
}

function clampInt(value, min, max, fallback) {
  const numeric = Math.round(num(value, fallback));
  return Math.max(min, Math.min(max, numeric));
}

function arrayLength(value) {
  return Array.isArray(value) ? value.length : 0;
}

function uniqueStrings(values = []) {
  return [...new Set((Array.isArray(values) ? values : [values]).map((value) => clean(value)).filter(Boolean))];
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
  CAMPAIGN_TIMELINE_VERSION,
  ensureCampaignTimelineStyles,
  createCampaignTimeline,
};
