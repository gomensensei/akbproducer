import { STYLE_ARCHETYPE_MAP, getStyleTrendSnapshot } from '../engine/styleTrendEngine.js';

export const TREND_INTEL_DESK_VERSION = '0.2.0';
const STYLE_ID = 'akb-trend-intel-desk-css';

export function ensureTrendIntelDeskStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing) return existing;

  const link = documentRef.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./trendIntelDesk.css', import.meta.url).href;
  documentRef.head.appendChild(link);
  return link;
}

export function createTrendIntelDesk(options = {}) {
  const target = resolveElement(options.target ?? options.root, options.documentRef);
  if (!target) throw new Error('createTrendIntelDesk() requires a valid target/root element.');

  if (options.autoInjectStyles !== false) {
    ensureTrendIntelDeskStyles(target.ownerDocument ?? globalThis.document);
  }

  const state = {
    target,
    root: (target.ownerDocument ?? globalThis.document).createElement('section'),
    gameState: options.gameState ?? null,
  };

  state.root.className = 'trend-intel-desk-root';
  state.root.dataset.uiModule = 'trend-intel-desk';
  state.target.replaceChildren(state.root);
  render();

  return {
    version: TREND_INTEL_DESK_VERSION,
    root: state.root,
    update(nextGameState = state.gameState) {
      state.gameState = nextGameState;
      render();
      return this;
    },
    destroy() {
      state.root.replaceChildren();
    },
  };

  function render() {
    const snap = buildSnapshot(state.gameState);
    state.root.innerHTML = `
      <div class="trend-intel-desk">
        <section class="trend-intel-desk__hero apple-glass-3d hover-glow">
          <div>
            <span class="trend-intel-desk__eyebrow">媒體桌 / 社群觀測 / 粉絲來信</span>
            <h2>趨勢研判室</h2>
            <p>${escapeHtml(snap.heroCopy)}</p>
          </div>
          <div class="trend-intel-desk__hero-grid">
            ${renderStat('當前主旋律', snap.currentLabel)}
            ${renderStat('下一波預測', snap.forecastLabel)}
            ${renderStat('把握度', `${snap.confidence}%`)}
            ${renderStat('週期', snap.cycleLabel)}
          </div>
        </section>

        <div class="trend-intel-desk__grid">
          <article class="trend-intel-desk__card apple-glass-3d">
            <div class="trend-intel-desk__card-head">
              <div>
                <h3>當前風向</h3>
                <p>這一刻市場最吃哪種氣質與包裝。</p>
              </div>
              <span class="trend-intel-desk__pill">當前</span>
            </div>
            ${renderLaneCard(snap.currentLane, '現在推人、排工作、做企劃時，先以這條路線作主判斷。')}
          </article>

          <article class="trend-intel-desk__card apple-glass-3d">
            <div class="trend-intel-desk__card-head">
              <div>
                <h3>預測說明</h3>
                <p>下一輪市場可能會往哪邊偏，以及為什麼。</p>
              </div>
              <span class="trend-intel-desk__pill">下一波</span>
            </div>
            ${renderLaneCard(snap.forecastLane, '這不是叫你立刻全轉向，而是提醒你開始提前試人選、試內容。')}
            <div class="trend-intel-desk__bullet-list">
              ${snap.forecastBullets.map((item) => `<div class="trend-intel-desk__bullet">${escapeHtml(item)}</div>`).join('')}
            </div>
          </article>

          <article class="trend-intel-desk__card apple-glass-3d">
            <div class="trend-intel-desk__card-head">
              <div>
                <h3>訊息池</h3>
                <p>媒體桌、社群觀測與粉絲來信會把結果整理成可讀的後續判讀。</p>
              </div>
              <span class="trend-intel-desk__pill">桌面</span>
            </div>
            <div class="trend-intel-desk__report-list">
              ${renderDeskCard(snap.latestMedia, '媒體桌', '暫時未有新的製作端評語。')}
              ${renderDeskCard(snap.latestSns, '社群觀測', '暫時未有新的社群監測結論。')}
              ${renderDeskCard(snap.latestFanLetter, '粉絲來信', '暫時未有新的粉絲來信摘要。')}
            </div>
          </article>

          <article class="trend-intel-desk__card apple-glass-3d">
            <div class="trend-intel-desk__card-head">
              <div>
                <h3>訊號來源</h3>
                <p>單曲、公演、工作在最近幾週各自推高了哪條風向。</p>
              </div>
              <span class="trend-intel-desk__pill">訊號</span>
            </div>
            <div class="trend-intel-desk__signal-list">
              ${snap.signals.length ? snap.signals.map(renderSignalCard).join('') : renderEmpty('暫時未有強訊號。', '等單曲、公演、工作再累積幾週資料後，這裡會更有判讀力。')}
            </div>
          </article>

          <article class="trend-intel-desk__card apple-glass-3d">
            <div class="trend-intel-desk__card-head">
              <div>
                <h3>推薦編成</h3>
                <p>目前最適合拿去測市場、接工作或推上鏡頭的成員。</p>
              </div>
              <span class="trend-intel-desk__pill">編成</span>
            </div>
            <div class="trend-intel-desk__chip-row">
              ${snap.recommendedMembers.length ? snap.recommendedMembers.map((item) => `<span class="trend-intel-desk__chip">${escapeHtml(item)}</span>`).join('') : '<span class="trend-intel-desk__chip">暫時未有推薦</span>'}
            </div>
          </article>

          <article class="trend-intel-desk__card apple-glass-3d">
            <div class="trend-intel-desk__card-head">
              <div>
                <h3>風向歷史</h3>
                <p>近幾輪主旋律如何轉向，方便你判斷是否只是短期波動。</p>
              </div>
              <span class="trend-intel-desk__pill">週期</span>
            </div>
            <div class="trend-intel-desk__history-list">
              ${snap.history.length ? snap.history.map(renderHistoryRow).join('') : renderEmpty('暫時未有歷史。', '多跑幾週後，這裡會開始形成可追的脈絡。')}
            </div>
          </article>

          <article class="trend-intel-desk__card apple-glass-3d">
            <div class="trend-intel-desk__card-head">
              <div>
                <h3>最近訊息</h3>
                <p>桌面訊息原文摘要與獎懲回寫。</p>
              </div>
              <span class="trend-intel-desk__pill">情報流</span>
            </div>
            <div class="trend-intel-desk__report-list">
              ${snap.reports.length ? snap.reports.map(renderReportCard).join('') : renderEmpty('目前未有情報訊息。', '當工作、公演與飯圈出現值得記錄的回響時，訊息會自動出現在這裡。')}
            </div>
          </article>
        </div>
      </div>
    `;
  }
}

function buildSnapshot(gameState) {
  const trend = getStyleTrendSnapshot(gameState);
  const currentLane = STYLE_ARCHETYPE_MAP[clean(trend.currentKey)] || STYLE_ARCHETYPE_MAP.idol_cute;
  const forecastLane = STYLE_ARCHETYPE_MAP[clean(trend.forecastKey)] || STYLE_ARCHETYPE_MAP.variety_cute;
  const feed = normalizeDeskReports(gameState);
  const signals = Array.isArray(trend.lastSignals) ? trend.lastSignals.slice(0, 6) : [];
  const history = Array.isArray(trend.history) ? trend.history.slice(-6).reverse() : [];
  const previous = history[1] || null;

  return {
    heroCopy: `目前市場主旋律偏向 ${currentLane.label}，但下一波預測已經開始朝 ${forecastLane.label} 傾斜。媒體桌、社群觀測與粉絲來信會把工作、公演與粉絲反應轉成實際可用的後續判讀。`,
    currentLabel: currentLane.label,
    forecastLabel: forecastLane.label,
    confidence: formatFloat(trend.confidence),
    cycleLabel: `週期 ${Math.max(0, Math.round(num(trend.cycleIndex, 0)))}`,
    currentLane: toLaneSnapshot(currentLane),
    forecastLane: toLaneSnapshot(forecastLane),
    forecastBullets: buildForecastBullets({ trend, currentLane, forecastLane, previous, signals }),
    signals: signals.map((signal) => ({
      source: clean(signal.source) || '訊號',
      key: clean(signal.key),
      label: STYLE_ARCHETYPE_MAP[clean(signal.key)]?.label || clean(signal.key) || '未提供',
      weight: formatFloat(signal.weight),
      note: clean(signal.note) || '沒有補充。',
    })),
    recommendedMembers: Array.isArray(trend.recommendedMembers) ? trend.recommendedMembers : [],
    history: history.map((entry) => ({
      tick: Math.max(0, Math.round(num(entry.tick, 0))),
      currentLabel: STYLE_ARCHETYPE_MAP[clean(entry.currentKey)]?.label || clean(entry.currentKey) || '未提供',
      forecastLabel: STYLE_ARCHETYPE_MAP[clean(entry.forecastKey)]?.label || clean(entry.forecastKey) || '未提供',
      confidence: formatFloat(entry.confidence),
    })),
    latestMedia: feed.media[0] || null,
    latestSns: feed.sns[0] || null,
    latestFanLetter: feed.fanLetter[0] || null,
    reports: feed.all.slice(0, 8),
  };
}

function normalizeDeskReports(gameState) {
  const fromRecords = (Array.isArray(gameState?.records?.intelMessages) ? gameState.records.intelMessages : [])
    .slice()
    .reverse()
    .map((entry, index) => normalizeDeskReportEntry(entry, index));

  if (fromRecords.length > 0) {
    return splitByChannel(fromRecords);
  }

  const fromInbox = (Array.isArray(gameState?.schedules?.inbox) ? gameState.schedules.inbox : [])
    .filter((entry) => clean(entry?.kind) === 'report')
    .slice()
    .reverse()
    .map((entry, index) => {
      const metadata = entry?.metadata && typeof entry.metadata === 'object' ? entry.metadata : {};
      return normalizeDeskReportEntry({
        id: entry.id || `desk_report_${index + 1}`,
        channel: metadata.reportType || entry.subtype,
        channelLabel: metadata.channelLabel || metadata.sourceLabel || metadata.reportType,
        title: entry.title,
        dateKey: entry.dateKey || entry.date,
        sentiment: metadata.sentiment,
        notes: entry.notes,
        recommendedMembers: metadata.recommendedMembers,
        impactLabels: metadata.impactLabels,
        sourceLabel: metadata.sourceLabel || entry.source,
        sourceEventTitle: metadata.sourceEventTitle,
      }, index);
    });
  return splitByChannel(fromInbox);
}

function normalizeDeskReportEntry(entry = {}, index = 0) {
  return {
    id: clean(entry.id) || `desk_report_${index + 1}`,
    channel: normalizeChannel(entry.channel),
    channelLabel: clean(entry.channelLabel || resolveChannelLabel(entry.channel)),
    title: clean(entry.title) || '營運訊息',
    dateKey: clean(entry.dateKey || entry.date),
    sentiment: clean(entry.sentiment) || 'mixed',
    notes: normalizeStringList(entry.notes),
    impactLabels: normalizeStringList(entry.impactLabels),
    recommendedMembers: normalizeStringList(entry.recommendedMembers),
    sourceLabel: clean(entry.sourceLabel),
    sourceEventTitle: clean(entry.sourceEventTitle),
  };
}

function splitByChannel(list = []) {
  const all = Array.isArray(list) ? list : [];
  return {
    all,
    media: all.filter((entry) => entry.channel === 'media'),
    sns: all.filter((entry) => entry.channel === 'sns'),
    fanLetter: all.filter((entry) => entry.channel === 'fanLetter'),
  };
}

function buildForecastBullets({ trend, currentLane, forecastLane, previous, signals }) {
  const bullets = [];
    bullets.push(`下一波把握度目前約 ${formatFloat(trend.confidence)}%，所以可以開始試水溫，但未到要全盤轉舵。`);
  if (currentLane.key === forecastLane.key) {
    bullets.push(`當前與下一波同向，代表 ${currentLane.label} 這條路線還有一段時間可繼續吃分。`);
  } else {
    bullets.push(`風向正在由 ${currentLane.label} 慢慢偏向 ${forecastLane.label}，適合先用工作、公演主持或短片做前測。`);
  }
  if (previous) {
    bullets.push(`上一輪主旋律是 ${previous.currentLabel}，現在轉到 ${currentLane.label}，代表市場已經不是停在原地。`);
  }
  if (signals[0]) {
    bullets.push(`最近最重的一條訊號來自 ${resolveSignalSourceLabel(signals[0].source)}：${clean(signals[0].note)}`);
  }
  if (Array.isArray(trend.recommendedMembers) && trend.recommendedMembers.length) {
    bullets.push(`若要先測下一波，可優先觀察 ${trend.recommendedMembers.slice(0, 4).join(' / ')}。`);
  }
  return bullets.slice(0, 5);
}

function toLaneSnapshot(lane) {
  return {
    key: lane.key,
    shortLabel: lane.shortLabel,
    label: lane.label,
    familyLabel: lane.familyLabel,
    axes: [
      { label: '王道', value: lane.idol },
      { label: '綜藝', value: lane.variety },
      { label: '可愛', value: lane.cute },
      { label: '冷酷', value: lane.cool },
    ],
  };
}

function renderLaneCard(lane, note) {
  return `
    <div class="trend-intel-desk__lane-card">
      <div class="trend-intel-desk__lane-head">
        <div>
          <strong>${escapeHtml(lane.shortLabel)}</strong>
          <p>${escapeHtml(lane.label)} / ${escapeHtml(lane.familyLabel)}</p>
        </div>
      </div>
      <div class="trend-intel-desk__axis-grid">
        ${lane.axes.map((axis) => renderAxis(axis.label, axis.value)).join('')}
      </div>
      <p class="trend-intel-desk__lane-note">${escapeHtml(note)}</p>
    </div>
  `;
}

function renderAxis(label, value) {
  const width = `${Math.max(8, Math.min(100, Math.round(num(value, 0))))}%`;
  return `
    <div class="trend-intel-desk__axis-row">
      <div class="trend-intel-desk__axis-top">
        <span>${escapeHtml(label)}</span>
        <strong>${escapeHtml(String(Math.round(num(value, 0))))}</strong>
      </div>
      <div class="trend-intel-desk__axis-bar"><span style="width:${width}"></span></div>
    </div>
  `;
}

function renderDeskCard(report, fallbackTitle, fallbackNote) {
  if (!report) return renderEmpty(fallbackTitle, fallbackNote);
  return `
    <div class="trend-intel-desk__report-card">
      <div class="trend-intel-desk__signal-top">
        <strong>${escapeHtml(report.channelLabel || fallbackTitle)}</strong>
        <span>${escapeHtml(report.dateKey || '日期未定')}</span>
      </div>
      <p>${escapeHtml(report.title)}</p>
      <span>${escapeHtml(report.sourceEventTitle || report.sourceLabel || '桌面')}</span>
      ${report.notes.length ? `<div class="trend-intel-desk__bullet-list">${report.notes.slice(0, 2).map((item) => `<div class="trend-intel-desk__bullet">${escapeHtml(item)}</div>`).join('')}</div>` : ''}
      ${report.impactLabels.length ? `<div class="trend-intel-desk__chip-row">${report.impactLabels.slice(0, 3).map((item) => `<span class="trend-intel-desk__chip">${escapeHtml(item)}</span>`).join('')}</div>` : ''}
    </div>
  `;
}

function renderSignalCard(signal) {
  return `
    <div class="trend-intel-desk__signal-card">
      <div class="trend-intel-desk__signal-top">
        <strong>${escapeHtml(resolveSignalSourceLabel(signal.source))}</strong>
        <span>${escapeHtml(signal.weight)}</span>
      </div>
      <p>${escapeHtml(signal.label)}</p>
      <span>${escapeHtml(signal.note)}</span>
    </div>
  `;
}

function renderHistoryRow(row) {
  return `
    <div class="trend-intel-desk__history-row">
      <span>第 ${escapeHtml(String(row.tick))} 週</span>
      <strong>${escapeHtml(row.currentLabel)}</strong>
      <p>下一波 / ${escapeHtml(row.forecastLabel)} / ${escapeHtml(row.confidence)}%</p>
    </div>
  `;
}

function renderReportCard(report) {
  return `
    <div class="trend-intel-desk__report-card">
      <div class="trend-intel-desk__signal-top">
        <strong>${escapeHtml(report.channelLabel || resolveChannelLabel(report.channel))}</strong>
        <span>${escapeHtml(report.dateKey || '日期未定')}</span>
      </div>
      <p>${escapeHtml(report.title)}</p>
      ${report.notes.length ? `<div class="trend-intel-desk__bullet-list">${report.notes.map((item) => `<div class="trend-intel-desk__bullet">${escapeHtml(item)}</div>`).join('')}</div>` : ''}
      ${report.impactLabels.length ? `<div class="trend-intel-desk__chip-row">${report.impactLabels.map((item) => `<span class="trend-intel-desk__chip">${escapeHtml(item)}</span>`).join('')}</div>` : ''}
    </div>
  `;
}

function renderStat(label, value) {
  return `<div class="trend-intel-desk__stat"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function renderEmpty(title, note) {
  return `<div class="trend-intel-desk__empty"><strong>${escapeHtml(title)}</strong><p>${escapeHtml(note)}</p></div>`;
}

function resolveSignalSourceLabel(source) {
  const key = clean(source).toLowerCase();
  if (key === 'single') return '單曲';
  if (key === 'live') return '劇場公演';
  if (key === 'job') return '外來工作';
  if (key === 'market') return '市場回饋';
  return clean(source) || '訊號';
}

function resolveChannelLabel(channel) {
  const key = normalizeChannel(channel);
  if (key === 'media') return '媒體桌';
  if (key === 'sns') return '社群觀測';
  if (key === 'fanLetter') return '粉絲來信';
  return clean(channel) || '桌面';
}

function normalizeChannel(channel) {
  const key = clean(channel).toLowerCase();
  if (key === 'fanletter') return 'fanLetter';
  if (key === 'media' || key === 'sns') return key;
  return key;
}

function normalizeStringList(value) {
  return [...new Set((Array.isArray(value) ? value : [value]).map((item) => clean(item)).filter(Boolean))];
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

function formatFloat(value) {
  return num(value, 0).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  });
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
  TREND_INTEL_DESK_VERSION,
  ensureTrendIntelDeskStyles,
  createTrendIntelDesk,
};
