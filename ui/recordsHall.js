import { getMember } from '../state/gameState.js';

export const RECORDS_HALL_VERSION = '0.1.0';

const STYLE_ID = 'akb-records-hall-css';
const DEFAULT_SECTION = 'overview';

const SECTION_OPTIONS = Object.freeze([
  { key: 'overview', label: '總覽' },
  { key: 'centers', label: 'C 位紀錄' },
  { key: 'singles', label: '單曲銷量' },
  { key: 'graduates', label: '畢業紀錄' },
  { key: 'awards', label: '獲獎紀錄' },
]);

export function ensureRecordsHallStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing) return existing;

  const link = documentRef.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./recordsHall.css', import.meta.url).href;
  documentRef.head.appendChild(link);
  return link;
}

export function createRecordsHall(options = {}) {
  const target = resolveElement(options.target ?? options.root, options.documentRef);
  if (!target) throw new Error('createRecordsHall() requires a valid target/root element.');

  if (options.autoInjectStyles !== false) {
    ensureRecordsHallStyles(target.ownerDocument ?? globalThis.document);
  }

  const state = {
    target,
    root: (target.ownerDocument ?? globalThis.document).createElement('section'),
    gameState: options.gameState ?? null,
    selectedSection: normalizeSection(options.initialSection),
    callbacks: {
      onNavigate: options.onNavigate,
    },
  };

  state.root.className = 'records-hall-root';
  state.root.dataset.uiModule = 'records-hall';
  state.target.replaceChildren(state.root);
  state.root.addEventListener('click', onClick);
  render();

  return {
    version: RECORDS_HALL_VERSION,
    root: state.root,
    update(nextGameState = state.gameState, nextOptions = {}) {
      state.gameState = nextGameState;
      if (nextOptions.initialSection != null) {
        state.selectedSection = normalizeSection(nextOptions.initialSection);
      }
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
    if (action === 'select-section') {
      state.selectedSection = normalizeSection(trigger.dataset.section);
      render();
      return;
    }
    if (action === 'open-selection') {
      state.callbacks.onNavigate?.('selection', { tab: 'selection' });
      return;
    }
    if (action === 'open-recruit') {
      state.callbacks.onNavigate?.('recruit', { tab: 'recruit' });
      return;
    }
    if (action === 'open-finance') {
      state.callbacks.onNavigate?.('finance', { tab: 'finance' });
    }
  }

  function render() {
    const snapshot = buildRecordsHallSnapshot(state.gameState, {
      selectedSection: state.selectedSection,
    });

    state.root.innerHTML = `
      <article class="records-hall records-hall--${escapeHtml(snapshot.selectedSection)}">
        <section class="records-hall__hero">
          <div class="records-hall__hero-copy">
            <span class="records-hall__eyebrow">回憶殿堂</span>
            <h2>回憶殿堂與歷史紀錄</h2>
            <p>${escapeHtml(snapshot.heroCopy)}</p>
          </div>
          <div class="records-hall__seal">
            <span>AKB</span>
            <strong>${escapeHtml(snapshot.archiveTitle)}</strong>
            <small>${escapeHtml(snapshot.archiveSubtitle)}</small>
          </div>
          <div class="records-hall__stats">
            ${renderStat('歷代單曲', String(snapshot.singleCount), '單曲紀錄')}
            ${renderStat('C 位人數', String(snapshot.uniqueCenterCount), '登上 C 位的成員')}
            ${renderStat('畢業紀錄', String(snapshot.legendCount), '已留下紀錄的成員')}
            ${renderStat('總銷量', formatSales(snapshot.totalSingleSales), '實績優先，未結算時用預估')}
          </div>
        </section>

        <section class="records-hall__nav" aria-label="回憶殿堂分頁">
          ${SECTION_OPTIONS.map((section) => `
            <button
              type="button"
              class="${section.key === snapshot.selectedSection ? 'is-active' : ''}"
              data-action="select-section"
              data-section="${escapeHtml(section.key)}"
            >
              ${escapeHtml(section.label)}
            </button>
          `).join('')}
        </section>

        <section class="records-hall__monuments">
          ${renderMonument('最強單曲', snapshot.bestSingle?.title || '未有單曲', snapshot.bestSingle ? formatSales(snapshot.bestSingle.sales) : '未有紀錄', snapshot.bestSingle ? `${snapshot.bestSingle.centerName} C 位` : '等待第一張作品')}
          ${renderMonument('C 位紀錄', snapshot.topCenter?.memberName || '未有王座', snapshot.topCenter ? `${snapshot.topCenter.count} 回` : '未有紀錄', snapshot.topCenter ? `${formatSales(snapshot.topCenter.totalSales)} 累積銷量` : '完成單曲後會自動記錄')}
          ${renderMonument('最新里程碑', snapshot.latestMoment?.title || '史冊仍是空白', snapshot.latestMoment?.dateLabel || '未有紀錄', snapshot.latestMoment?.detail || '第一個獎項、畢業或單曲完成後會浮現')}
        </section>

        <div class="records-hall__layout">
          <section class="records-hall__panel records-hall__panel--wide" data-section="singles">
            <div class="records-hall__section-head">
              <div>
                <h3>歷代單曲銷量圖表</h3>
                <p>每一條金線都係一次選拔、宣傳、握手與舞台累積出來的結果。</p>
              </div>
              <button type="button" data-action="open-selection">去單曲工作室</button>
            </div>
            ${snapshot.singleChart.length ? renderSalesChart(snapshot) : renderEmpty('未有單曲紀錄', '完成第一張 single 後，actualSales / projectedSales 會在這裡形成銷量年表。')}
          </section>

          <section class="records-hall__panel" data-section="centers">
            <div class="records-hall__section-head">
              <div>
                <h3>歷代 Center 名單</h3>
                <p>Center 王座不只是人名，而是每個時代的壓力與信任。</p>
              </div>
            </div>
            ${snapshot.centerTimeline.length ? snapshot.centerTimeline.map(renderCenterRow).join('') : renderEmpty('王座尚未有人登基', '完成單曲結算後，records.centers 會留下歷代 Center。')}
          </section>

          <section class="records-hall__panel" data-section="graduates">
            <div class="records-hall__section-head">
              <div>
                <h3>已畢業的傳奇成員</h3>
                <p>溫馨歡送或爭議榨取，都會成為帝國史的一部分。</p>
              </div>
              <button type="button" data-action="open-recruit">去甄選與畢業</button>
            </div>
            ${snapshot.legendaryGraduates.length ? snapshot.legendaryGraduates.map(renderGraduateCard).join('') : renderEmpty('未有畢業傳奇', '批准畢業後，hallOfFame 與 graduatedMembers 會在此留下紀錄。')}
          </section>

          <section class="records-hall__panel" data-section="awards">
            <div class="records-hall__section-head">
              <div>
                <h3>重大獲獎紀錄</h3>
                <p>當 awardLogs 開始累積，這裡會變成真正的頒獎禮牆。</p>
              </div>
            </div>
            ${snapshot.awards.length ? snapshot.awards.map(renderAwardRow).join('') : renderEmpty('獎項櫃仍然空置', 'records.awardLogs 暫時未有紀錄。之後接 award engine 時可直接顯示。')}
          </section>

          <section class="records-hall__panel" data-section="overview">
            <div class="records-hall__section-head">
              <div>
                <h3>王朝排行</h3>
                <p>用 Center 次數與銷量看出誰真正撐起過一個時代。</p>
              </div>
            </div>
            ${snapshot.centerDynasty.length ? snapshot.centerDynasty.map(renderDynastyRow).join('') : renderEmpty('暫無王朝排行', 'Center 年表累積後會自動統計。')}
          </section>

          <section class="records-hall__panel records-hall__panel--wide">
            <div class="records-hall__section-head">
              <div>
                <h3>帝國大事記</h3>
                <p>單曲完成、獎項、畢業與重大公演事件會合流成一條歷史時間線。</p>
              </div>
              <button type="button" data-action="open-finance">查看財務總帳</button>
            </div>
            ${snapshot.majorMoments.length ? snapshot.majorMoments.map(renderMomentRow).join('') : renderEmpty('尚未有重大事件', '推進更多週期後，歷史會自己長出重量。')}
          </section>
        </div>
      </article>
    `;
  }
}

export function buildRecordsHallSnapshot(gameState, options = {}) {
  const records = normalizeRecords(gameState?.records);
  const selectedSection = normalizeSection(options.selectedSection);
  const singles = records.singleHistory.map((entry, index) => normalizeSingle(gameState, entry, index));
  const singleById = new Map(singles.map((entry) => [entry.id, entry]).filter(([id]) => Boolean(id)));
  const centersSource = records.centers.length
    ? records.centers
    : singles.map((single) => ({
        memberId: single.centerId,
        singleId: single.id,
        title: single.title,
        settledAtTick: single.tick,
        controversy: single.controversy,
      }));
  const centerTimeline = centersSource
    .map((entry, index) => normalizeCenter(gameState, entry, index, singleById))
    .filter((entry) => entry.memberId || entry.title)
    .sort(compareDescTick)
    .slice(0, 14);
  const centerDynasty = buildCenterDynasty(centerTimeline, singles);
  const singleChart = singles.slice(-12).map((single) => ({
    ...single,
    barPercent: 0,
  }));
  const maxSales = Math.max(1, ...singleChart.map((single) => num(single.sales, 0)));
  singleChart.forEach((single) => {
    single.barPercent = round1((num(single.sales, 0) / maxSales) * 100);
  });
  const legendaryGraduates = (records.hallOfFame.length ? records.hallOfFame : records.graduatedMembers)
    .map((entry, index) => normalizeGraduate(gameState, entry, index))
    .sort(compareDescTick)
    .slice(0, 10);
  const awards = records.awardLogs
    .map((entry, index) => normalizeAward(gameState, entry, index, singleById))
    .sort(compareDescTick)
    .slice(0, 12);
  const totalSingleSales = singles.reduce((sum, single) => sum + num(single.sales, 0), 0);
  const uniqueCenterCount = new Set(centerTimeline.map((entry) => entry.memberId).filter(Boolean)).size;
  const bestSingle = singles.reduce((best, single) => !best || single.sales > best.sales ? single : best, null);
  const topCenter = centerDynasty[0] ?? null;
  const majorMoments = buildMajorMoments({ singles, legendaryGraduates, awards, records });
  const latestMoment = majorMoments[0] ?? null;
  const hasAnyRecords = singles.length > 0 || centerTimeline.length > 0 || legendaryGraduates.length > 0 || awards.length > 0;

  return {
    version: RECORDS_HALL_VERSION,
    selectedSection,
    archiveTitle: hasAnyRecords ? '帝國史冊已開卷' : '史冊等待第一筆紀錄',
    archiveSubtitle: `第 ${Math.max(0, Math.round(num(gameState?.meta?.tick, 0)))} 週 / ${clean(gameState?.meta?.date) || '日期未定'}`,
    heroCopy: hasAnyRecords
      ? '這裡讀取 GameState.records，把歷代 Center、畢業傳奇、單曲銷量與獎項整理成玩家親手打造的偶像帝國史。'
      : 'GameState.records 已準備好，等待第一張單曲、第一位傳奇畢業生與第一個獎項，把空白殿堂變成真正的歷史。',
    singleCount: singles.length,
    centerCount: centerTimeline.length,
    uniqueCenterCount,
    legendCount: legendaryGraduates.length,
    awardCount: awards.length,
    totalSingleSales,
    bestSingle,
    topCenter,
    latestMoment,
    singles,
    singleChart,
    salesPolyline: buildSalesPolyline(singleChart),
    centerTimeline,
    centerDynasty,
    legendaryGraduates,
    awards,
    majorMoments,
  };
}

function renderSalesChart(snapshot) {
  return `
    <div class="records-hall__sales">
      <svg class="records-hall__spark" viewBox="0 0 320 120" role="img" aria-label="單曲銷量走勢">
        <defs>
          <linearGradient id="recordsHallGold" x1="0" x2="1">
            <stop offset="0%" stop-color="#f7d58a" />
            <stop offset="100%" stop-color="#89d6b0" />
          </linearGradient>
        </defs>
        <polyline points="${escapeHtml(snapshot.salesPolyline)}" fill="none" stroke="url(#recordsHallGold)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <div class="records-hall__bar-list">
        ${snapshot.singleChart.map(renderSingleBar).join('')}
      </div>
    </div>
  `;
}

function renderSingleBar(single) {
  return `
    <div class="records-hall__single-row" style="--bar:${Math.max(2, num(single.barPercent, 0))}%">
      <div>
        <strong>${escapeHtml(single.title)}</strong>
        <p>${escapeHtml(single.centerName)} / 第 ${escapeHtml(single.tickLabel)} 週 / ${escapeHtml(single.styleLabel)}</p>
      </div>
      <span>${formatSales(single.sales)}</span>
      <i aria-hidden="true"></i>
    </div>
  `;
}

function renderCenterRow(center) {
  return `
    <div class="records-hall__center-row">
      <span>${escapeHtml(center.reignLabel)}</span>
      <div>
        <strong>${escapeHtml(center.memberName)}</strong>
        <p>${escapeHtml(center.title)} / 第 ${escapeHtml(center.tickLabel)} 週 / 爭議 ${formatNumber(center.controversy)}</p>
      </div>
      <em>${formatSales(center.sales)}</em>
    </div>
  `;
}

function renderGraduateCard(graduate) {
  return `
    <div class="records-hall__graduate-card ${graduate.style === 'exploit' ? 'is-controversial' : 'is-warm'}">
      <span>${escapeHtml(graduate.title)}</span>
      <strong>${escapeHtml(graduate.memberName)}</strong>
      <p>${escapeHtml(graduate.dateLabel)} / 潛力 ${formatNumber(graduate.potentialAbility)} / 現能力 ${formatNumber(graduate.currentAbility)}</p>
      <div>
        <small>畢業收入</small>
        <em>${formatCurrency(graduate.revenue)}</em>
      </div>
    </div>
  `;
}

function renderAwardRow(award) {
  return `
    <div class="records-hall__award-row">
      <span>${escapeHtml(award.category)}</span>
      <div>
        <strong>${escapeHtml(award.title)}</strong>
        <p>${escapeHtml(award.dateLabel)}${award.subject ? ` / ${escapeHtml(award.subject)}` : ''}</p>
      </div>
      <em>${escapeHtml(award.rankLabel)}</em>
    </div>
  `;
}

function renderDynastyRow(center) {
  return `
    <div class="records-hall__dynasty-row">
      <strong>${escapeHtml(center.memberName)}</strong>
      <span>${center.count} 回 C 位</span>
      <p>${formatSales(center.totalSales)} / 平均 ${formatSales(center.averageSales)}</p>
    </div>
  `;
}

function renderMomentRow(moment) {
  return `
    <div class="records-hall__moment-row is-${escapeHtml(moment.type)}">
      <span>${escapeHtml(moment.typeLabel)}</span>
      <div>
        <strong>${escapeHtml(moment.title)}</strong>
        <p>${escapeHtml(moment.detail)}</p>
      </div>
      <em>${escapeHtml(moment.dateLabel)}</em>
    </div>
  `;
}

function renderStat(label, value, note) {
  return `
    <div class="records-hall__stat">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      <small>${escapeHtml(note)}</small>
    </div>
  `;
}

function renderMonument(label, title, value, note) {
  return `
    <div class="records-hall__monument">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(title)}</strong>
      <em>${escapeHtml(value)}</em>
      <p>${escapeHtml(note)}</p>
    </div>
  `;
}

function renderEmpty(title, body) {
  return `
    <div class="records-hall__empty">
      <strong>${escapeHtml(title)}</strong>
      <p>${escapeHtml(body)}</p>
    </div>
  `;
}

function normalizeRecords(records = {}) {
  return {
    singleHistory: Array.isArray(records?.singleHistory) ? records.singleHistory : [],
    centers: Array.isArray(records?.centers) ? records.centers : [],
    graduatedMembers: Array.isArray(records?.graduatedMembers) ? records.graduatedMembers : [],
    hallOfFame: Array.isArray(records?.hallOfFame) ? records.hallOfFame : [],
    awardLogs: Array.isArray(records?.awardLogs) ? records.awardLogs : [],
    liveHistory: Array.isArray(records?.liveHistory) ? records.liveHistory : [],
    liveIncidents: Array.isArray(records?.liveIncidents) ? records.liveIncidents : [],
  };
}

function normalizeSingle(gameState, entry = {}, index = 0) {
  const id = clean(entry.id || entry.singleId || `single_${index + 1}`);
  const centerId = clean(entry.centerId);
  const actualSales = num(entry.actualSales, 0);
  const projectedSales = num(entry.projectedSales, 0);
  const sales = Math.max(0, actualSales || projectedSales);
  return {
    id,
    title: clean(entry.title) || `第 ${index + 1} 張單曲`,
    centerId,
    centerName: resolveMemberName(gameState, centerId),
    sales,
    actualSales,
    projectedSales,
    tick: num(entry.settledAtTick, entry.releasedAtTick, entry.tick, index + 1),
    tickLabel: clean(entry.settledAtTick ?? entry.releasedAtTick ?? entry.tick ?? `#${index + 1}`),
    styleLabel: clean(entry.styleDemandLabel) || clean(entry.styleDemandKey) || '風格待定',
    fairnessRisk: num(entry.fairnessRisk, 0),
    centerPressure: num(entry.centerPressure, 0),
    controversy: num(entry.centerControversy, entry.controversy, 0),
  };
}

function normalizeCenter(gameState, entry = {}, index = 0, singleById = new Map()) {
  const single = singleById.get(clean(entry.singleId)) ?? null;
  const memberId = clean(entry.memberId || single?.centerId);
  return {
    memberId,
    memberName: resolveMemberName(gameState, memberId),
    singleId: clean(entry.singleId || single?.id),
    title: clean(entry.title || single?.title) || `第 ${index + 1} 張單曲`,
    tick: num(entry.settledAtTick, single?.tick, entry.tick, index + 1),
    tickLabel: clean(entry.settledAtTick ?? single?.tickLabel ?? entry.tick ?? `#${index + 1}`),
    controversy: num(entry.controversy, single?.controversy, 0),
    sales: num(single?.sales, 0),
    reignLabel: `#${index + 1}`,
  };
}

function normalizeGraduate(gameState, entry = {}, index = 0) {
  const memberId = clean(entry.memberId);
  return {
    id: clean(entry.id) || `graduate_${index + 1}`,
    memberId,
    memberName: clean(entry.memberName) || resolveMemberName(gameState, memberId),
    title: clean(entry.title) || (clean(entry.style) === 'exploit' ? '高收益畢業企劃' : '溫馨歡送畢業'),
    style: clean(entry.style) || 'warm',
    tick: num(entry.tick, index + 1),
    dateLabel: clean(entry.date) || `第 ${clean(entry.tick || index + 1)} 週`,
    revenue: num(entry.revenue, 0),
    potentialAbility: num(entry.potentialAbility, entry.PA, 0),
    currentAbility: num(entry.currentAbility, entry.CA, 0),
  };
}

function normalizeAward(gameState, entry = {}, index = 0, singleById = new Map()) {
  const memberId = clean(entry.memberId);
  const singleId = clean(entry.singleId);
  const single = singleById.get(singleId);
  const subject = clean(entry.subject || entry.memberName || resolveMemberName(gameState, memberId, '') || single?.title || entry.sourceLabel);
  return {
    id: clean(entry.id) || `award_${index + 1}`,
    title: clean(entry.title || entry.awardName || entry.name) || `獎項 ${index + 1}`,
    category: clean(entry.category || entry.type || entry.tier) || '獎項',
    subject,
    rankLabel: clean(entry.rank || entry.result || entry.grade) || clean(entry.prestige ? `聲望 ${entry.prestige}` : '') || '紀錄',
    tick: num(entry.tick, entry.awardedAtTick, index + 1),
    dateLabel: clean(entry.date || entry.awardedAtDate) || `第 ${clean(entry.tick || entry.awardedAtTick || index + 1)} 週`,
  };
}

function buildCenterDynasty(centerTimeline = [], singles = []) {
  const salesByCenter = new Map();
  singles.forEach((single) => {
    const centerId = clean(single.centerId);
    if (!centerId) return;
    salesByCenter.set(centerId, num(salesByCenter.get(centerId), 0) + num(single.sales, 0));
  });

  const dynasty = new Map();
  centerTimeline.forEach((center) => {
    const key = clean(center.memberId || center.memberName);
    if (!key) return;
    const current = dynasty.get(key) ?? {
      memberId: center.memberId,
      memberName: center.memberName,
      count: 0,
      totalSales: 0,
    };
    current.count += 1;
    current.totalSales = num(salesByCenter.get(center.memberId), current.totalSales + num(center.sales, 0));
    dynasty.set(key, current);
  });

  return [...dynasty.values()]
    .map((entry) => ({
      ...entry,
      averageSales: entry.count > 0 ? Math.round(entry.totalSales / entry.count) : 0,
    }))
    .sort((left, right) => right.count - left.count || right.totalSales - left.totalSales)
    .slice(0, 8);
}

function buildMajorMoments({ singles = [], legendaryGraduates = [], awards = [], records = {} }) {
  const moments = [];
  singles.slice(-5).forEach((single) => {
    moments.push({
      type: 'single',
      typeLabel: '單曲',
      title: single.title,
      detail: `${single.centerName} C 位 / ${formatSales(single.sales)} / ${single.styleLabel}`,
      dateLabel: `第 ${single.tickLabel} 週`,
      tick: single.tick,
    });
  });
  legendaryGraduates.slice(0, 5).forEach((graduate) => {
    moments.push({
      type: 'graduate',
      typeLabel: '畢業',
      title: graduate.memberName,
      detail: `${graduate.title} / ${formatCurrency(graduate.revenue)}`,
      dateLabel: graduate.dateLabel,
      tick: graduate.tick,
    });
  });
  awards.slice(0, 5).forEach((award) => {
    moments.push({
      type: 'award',
      typeLabel: award.category,
      title: award.title,
      detail: award.subject || award.rankLabel,
      dateLabel: award.dateLabel,
      tick: award.tick,
    });
  });
  (records.liveIncidents || [])
    .filter((incident) => ['major', 'legendary'].includes(clean(incident.severity || incident.outcome)))
    .slice(-4)
    .forEach((incident, index) => {
      moments.push({
        type: 'live',
        typeLabel: '公演',
        title: clean(incident.title || incident.type) || `公演狀況 ${index + 1}`,
        detail: clean(incident.message) || clean(incident.outcome),
        dateLabel: clean(incident.dateKey) || `第 ${clean(incident.tick || '')} 週`,
        tick: num(incident.tick, index + 1),
      });
    });

  return moments.sort(compareDescTick).slice(0, 10);
}

function buildSalesPolyline(singleChart = []) {
  if (!singleChart.length) return '';
  const width = 320;
  const height = 120;
  const pad = 12;
  const maxSales = Math.max(1, ...singleChart.map((single) => num(single.sales, 0)));
  return singleChart.map((single, index) => {
    const x = singleChart.length === 1
      ? width / 2
      : pad + (index / (singleChart.length - 1)) * (width - pad * 2);
    const y = height - pad - (num(single.sales, 0) / maxSales) * (height - pad * 2);
    return `${round1(x)},${round1(y)}`;
  }).join(' ');
}

function resolveMemberName(gameState, memberId, fallback = 'Unknown Idol') {
  const id = clean(memberId);
  if (!id) return fallback;
  const member = getMember(gameState, id);
  return clean(member?.profile?.name_ja || member?.profile?.name || member?.profile?.nickname || member?.name) || id || fallback;
}

function compareDescTick(left, right) {
  return num(right.tick, 0) - num(left.tick, 0);
}

function normalizeSection(value) {
  const key = clean(value) || DEFAULT_SECTION;
  return SECTION_OPTIONS.some((section) => section.key === key) ? key : DEFAULT_SECTION;
}

function resolveElement(value, documentRef = globalThis.document) {
  if (!value) return null;
  if (typeof value === 'string') return documentRef?.querySelector?.(value) ?? null;
  return value;
}

function formatCurrency(value) {
  return new Intl.NumberFormat('ja-JP', {
    style: 'currency',
    currency: 'JPY',
    maximumFractionDigits: 0,
  }).format(num(value, 0));
}

function formatSales(value) {
  const amount = Math.max(0, Math.round(num(value, 0)));
  if (amount >= 1000000) return `${round1(amount / 1000000)}M 枚`;
  if (amount >= 1000) return `${round1(amount / 1000)}K 枚`;
  return `${formatInteger(amount)} 枚`;
}

function formatInteger(value) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(num(value, 0));
}

function formatNumber(value) {
  return String(round1(num(value, 0)));
}

function round1(value) {
  return Math.round(num(value, 0) * 10) / 10;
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

function escapeHtml(value) {
  return clean(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export default {
  RECORDS_HALL_VERSION,
  ensureRecordsHallStyles,
  createRecordsHall,
  buildRecordsHallSnapshot,
};
