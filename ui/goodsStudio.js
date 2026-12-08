import { listMembers, listStaff } from '../state/gameState.js';
import {
  GOODS_PRICE_TIER,
  ensureGoodsState,
  calculateGoodsDesignQuality,
} from '../engine/goodsEngine.js';
import { ensureSimSceneStyles, renderSimScene } from './simScene.js';

export const GOODS_STUDIO_VERSION = '0.1.0';
const STYLE_ID = 'akb-goods-studio-css';

const GOODS_TYPE_OPTIONS = Object.freeze([
  { value: 'photo_set', label: '相片組' },
  { value: 'acrylic', label: '亞克力立牌' },
  { value: 'apparel', label: '服飾' },
  { value: 'premium_box', label: '高階套盒' },
  { value: 'generic', label: '一般周邊' },
]);

export function ensureGoodsStudioStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing) return existing;

  const link = documentRef.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./goodsStudio.css', import.meta.url).href;
  documentRef.head.appendChild(link);
  return link;
}

export function createGoodsStudio(options = {}) {
  const target = resolveElement(options.target ?? options.root, options.documentRef);
  if (!target) throw new Error('createGoodsStudio() requires a valid target/root element.');

  if (options.autoInjectStyles !== false) {
    ensureGoodsStudioStyles(target.ownerDocument ?? globalThis.document);
    ensureSimSceneStyles(target.ownerDocument ?? globalThis.document);
  }

  const state = {
    target,
    root: (target.ownerDocument ?? globalThis.document).createElement('section'),
    gameState: options.gameState ?? null,
    featuredMemberIds: normalizeIds(options.initialFeaturedMemberIds),
    form: createGoodsDraft(options.initialDraft),
    message: '',
    callbacks: {
      onStateMutated: options.onStateMutated,
    },
  };

  state.root.className = 'goods-studio-root';
  state.root.dataset.uiModule = 'goods-studio';
  state.target.replaceChildren(state.root);
  state.root.addEventListener('click', onClick);
  state.root.addEventListener('input', onInput);
  state.root.addEventListener('change', onInput);
  render();

  return {
    version: GOODS_STUDIO_VERSION,
    root: state.root,
    update(nextGameState = state.gameState, nextOptions = {}) {
      state.gameState = nextGameState;
      if (nextOptions.initialFeaturedMemberIds) state.featuredMemberIds = normalizeIds(nextOptions.initialFeaturedMemberIds);
      if (nextOptions.initialDraft) state.form = createGoodsDraft(nextOptions.initialDraft);
      render();
      return this;
    },
    destroy() {
      state.root.removeEventListener('click', onClick);
      state.root.removeEventListener('input', onInput);
      state.root.removeEventListener('change', onInput);
      state.root.replaceChildren();
    },
  };

  function onClick(event) {
    const trigger = event.target.closest('[data-action]');
    if (!trigger || !state.root.contains(trigger)) return;
    const action = clean(trigger.dataset.action);

    if (action === 'add-featured') {
      const memberId = clean(state.root.querySelector('[name="goodsMemberPicker"]')?.value);
      if (!memberId) return;
      state.featuredMemberIds = uniqueIds([...state.featuredMemberIds, memberId]);
      render();
      return;
    }

    if (action === 'remove-featured') {
      const memberId = clean(trigger.dataset.memberId);
      state.featuredMemberIds = state.featuredMemberIds.filter((id) => clean(id) !== memberId);
      render();
      return;
    }

    if (action === 'seed-current-lineup') {
      const seedIds = state.gameState?.singles?.currentProject?.lineup?.senbatsuIds
        ?? state.gameState?.records?.singleHistory?.[state.gameState.records.singleHistory.length - 1]?.senbatsuIds
        ?? [];
      state.featuredMemberIds = normalizeIds(seedIds).slice(0, 16);
      state.message = '已從最近一張單曲編成帶入主打成員。';
      render();
      return;
    }

    if (action === 'reset-goods-brief') {
      state.form = createGoodsDraft({});
      state.featuredMemberIds = [];
      state.message = '周邊企劃簡報已重設。';
      render();
      return;
    }

    if (action === 'queue-goods-project') {
      queueGoodsProject();
    }
  }

  function onInput(event) {
    const targetRef = event.target;
    if (!targetRef?.name) return;
    if (!Object.prototype.hasOwnProperty.call(state.form, targetRef.name)) return;
    applyField(state.form, targetRef.name, targetRef.value);
    syncReadout();
  }

  function queueGoodsProject() {
    if (!state.gameState) return;
    ensureGoodsState(state.gameState);

    const payload = buildPayload();
    state.gameState.schedules.goodsProjects.push(payload);
    state.message = `${payload.title} 已排入 schedules.goodsProjects。`;
    state.callbacks.onStateMutated?.(state.gameState, { reason: 'goods-project-queued', payload });
    render();
  }

  function buildPayload() {
    return {
      id: `goods_ui_${num(state.gameState?.meta?.tick, 0)}_${Date.now()}`,
      title: clean(state.form.title) || `${formatGoodsTypeLabel(state.form.type)} 周邊`,
      type: state.form.type,
      priceTier: state.form.priceTier,
      skuCount: clampInt(state.form.skuCount, 1, 12, 3),
      targetBreadth: clampInt(state.form.targetBreadth, 1, 5, 2),
      hype: clampInt(state.form.hype, 0, 100, 50),
      featuredMemberIds: [...state.featuredMemberIds],
      ownerStaffId: clean(state.form.ownerStaffId) || null,
      status: 'queued',
      active: true,
      channels: {
        preorder: true,
        onSite: true,
        online: true,
      },
    };
  }

  function syncReadout() {
    const preview = buildPreview(state.gameState, state.form, state.featuredMemberIds);
    patchText(state.root, '[data-role="goods-sku"]', String(state.form.skuCount));
    patchText(state.root, '[data-role="goods-breadth"]', String(state.form.targetBreadth));
    patchText(state.root, '[data-role="goods-hype"]', String(state.form.hype));
    patchText(state.root, '[data-role="goods-preview-quality"]', String(preview.designQuality));
    patchText(state.root, '[data-role="goods-preview-members"]', String(preview.featuredCount));
    patchText(state.root, '[data-role="goods-preview-price"]', preview.priceBand);
    patchText(state.root, '[data-role="goods-message"]', state.message || preview.message);
  }

  function render() {
    const snapshot = buildSnapshot(state.gameState, state.form, state.featuredMemberIds, state.message);

    state.root.innerHTML = `
      <div class="goods-studio">
        <section class="goods-studio__hero apple-glass-3d hover-glow">
          <div>
            <span class="goods-studio__eyebrow">周邊企劃桌</span>
            <h2>周邊工作室</h2>
            <p>${escapeHtml(snapshot.heroCopy)}</p>
          </div>
          <div class="goods-studio__hero-grid">
            ${renderStat('已排隊', String(snapshot.queuedCount))}
            ${renderStat('進行中', String(snapshot.activeCount))}
            ${renderStat('庫存列數', String(snapshot.inventoryCount))}
            ${renderStat('最近銷售', snapshot.lastSalesRevenue)}
          </div>
        </section>

        <div class="goods-studio__layout">
          <section class="goods-studio__brief apple-glass-3d">
            <div class="goods-studio__section-head">
              <div>
                <h3>周邊企劃簡報</h3>
                <p>把真正的周邊企劃排進 schedules.goodsProjects，供下一次周邊階段正式吃入。</p>
              </div>
              <div class="goods-studio__actions">
                <button type="button" class="goods-studio__button" data-action="seed-current-lineup">帶入最近編成</button>
                <button type="button" class="goods-studio__button" data-action="reset-goods-brief">重設簡報</button>
                <button type="button" class="goods-studio__button is-accent" data-action="queue-goods-project">建立周邊企劃</button>
              </div>
            </div>

            <div class="goods-studio__field-grid">
              <label class="goods-studio__field">
                <span>標題</span>
                <input class="goods-studio__input" name="title" value="${escapeHtml(state.form.title)}" placeholder="春季亞克力企劃" />
              </label>
              <label class="goods-studio__field">
                <span>類型</span>
                <select class="goods-studio__select" name="type">
                  ${GOODS_TYPE_OPTIONS.map((item) => `<option value="${escapeHtml(item.value)}"${item.value === state.form.type ? ' selected' : ''}>${escapeHtml(item.label)}</option>`).join('')}
                </select>
              </label>
              <label class="goods-studio__field">
                <span>價格帶</span>
                <select class="goods-studio__select" name="priceTier">
                  ${Object.keys(GOODS_PRICE_TIER).map((key) => `<option value="${escapeHtml(key)}"${key === state.form.priceTier ? ' selected' : ''}>${escapeHtml(formatPriceTierLabel(key))}</option>`).join('')}
                </select>
              </label>
              <label class="goods-studio__field">
                <span>負責 staff</span>
                <select class="goods-studio__select" name="ownerStaffId">
                  <option value="">自動</option>
                  ${snapshot.staffOptions.map((staff) => `<option value="${escapeHtml(staff.id)}"${staff.id === state.form.ownerStaffId ? ' selected' : ''}>${escapeHtml(staff.label)}</option>`).join('')}
                </select>
              </label>
              <label class="goods-studio__field">
                <span>SKU 數：<strong data-role="goods-sku">${escapeHtml(String(state.form.skuCount))}</strong></span>
                <input type="range" name="skuCount" min="1" max="12" value="${escapeHtml(String(state.form.skuCount))}" />
              </label>
              <label class="goods-studio__field">
                <span>受眾寬度：<strong data-role="goods-breadth">${escapeHtml(String(state.form.targetBreadth))}</strong></span>
                <input type="range" name="targetBreadth" min="1" max="5" value="${escapeHtml(String(state.form.targetBreadth))}" />
              </label>
              <label class="goods-studio__field goods-studio__field--wide">
                <span>熱度：<strong data-role="goods-hype">${escapeHtml(String(state.form.hype))}</strong></span>
                <input type="range" name="hype" min="0" max="100" value="${escapeHtml(String(state.form.hype))}" />
              </label>
            </div>

            <article class="goods-studio__featured-panel">
              <div class="goods-studio__section-head">
                <div>
                  <h3>焦點成員</h3>
                  <p>選出今次周邊主打成員，會影響設計感與需求。</p>
                </div>
              </div>
              <div class="goods-studio__picker-row">
                <select class="goods-studio__select" name="goodsMemberPicker">
                  <option value="">選擇成員</option>
                  ${snapshot.memberOptions.map((member) => `<option value="${escapeHtml(member.id)}">${escapeHtml(member.label)}</option>`).join('')}
                </select>
                <button type="button" class="goods-studio__button" data-action="add-featured">加入成員</button>
              </div>
              <div class="goods-studio__chip-row">
                ${snapshot.featuredMembers.length ? snapshot.featuredMembers.map((member) => `<button type="button" class="goods-studio__chip" data-action="remove-featured" data-member-id="${escapeHtml(member.id)}">${escapeHtml(member.name)} 移除</button>`).join('') : '<span class="goods-studio__chip is-empty">目前尚未設定主打成員</span>'}
              </div>
            </article>

            <div class="goods-studio__preview-grid">
              ${renderPreviewCard('設計完成度', snapshot.preview.designQuality, '按主打成員、話題度與營運支援估算。', 'goods-preview-quality')}
              ${renderPreviewCard('主打人數', String(snapshot.preview.featuredCount), '主打成員會影響周邊契合度與需求。', 'goods-preview-members')}
              ${renderPreviewCard('價格帶', snapshot.preview.priceBand, '按周邊類型與等級倍率估算。', 'goods-preview-price')}
            </div>
            <article class="goods-studio__scene-panel">
              <h3>模擬製作現場</h3>
              ${renderSimScene({ kind: 'goods', label: '周邊企劃會議與手作流程' })}
            </article>
            <p class="goods-studio__message" data-role="goods-message">${escapeHtml(snapshot.preview.message)}</p>
          </section>

          <section class="goods-studio__rail">
            <article class="goods-studio__queue apple-glass-3d">
              <div class="goods-studio__section-head"><div><h3>周邊排程列</h3><p>查看目前排隊中的周邊草案與進行中企劃。</p></div></div>
              <div class="goods-studio__stack">
                ${snapshot.pipeline.length ? snapshot.pipeline.map(renderPipelineCard).join('') : renderEmpty('目前尚未有周邊企劃。', '先在左側簡報建立第一個周邊企劃。')}
              </div>
            </article>
            <article class="goods-studio__queue apple-glass-3d">
              <div class="goods-studio__section-head"><div><h3>近期銷售紀錄</h3><p>最近幾次周邊結算結果，包含清庫存批次。</p></div></div>
              <div class="goods-studio__stack">
                ${snapshot.salesLogs.length ? snapshot.salesLogs.map(renderSalesLog).join('') : renderEmpty('目前尚未有周邊銷售紀錄。', '當周邊進入預購、現場或線上販售後，這裡就會出現結算紀錄。')}
              </div>
            </article>
          </section>
        </div>
      </div>
    `;

    syncReadout();
  }
}

function buildSnapshot(gameState, form, featuredMemberIds, message) {
  ensureGoodsState(gameState);
  const goods = gameState?.goods ?? {};
  const schedules = gameState?.schedules ?? {};
  const preview = buildPreview(gameState, form, featuredMemberIds);
  const allMembers = listMembers(gameState);
  const byId = new Map(allMembers.map((member) => [clean(member.id), member]));

  return {
    heroCopy: '這一頁用來建立周邊企劃；下一次周邊階段會接手排隊草案，並推進到進行中企劃。',
    queuedCount: arrayLength(schedules.goodsProjects),
    activeCount: arrayLength(goods.activeProjects),
    inventoryCount: arrayLength(goods.inventory),
    lastSalesRevenue: goods.salesLogs?.length ? formatYen(goods.salesLogs[goods.salesLogs.length - 1].revenueBooked) : '未提供',
    memberOptions: allMembers.map((member) => ({ id: clean(member.id), label: member.displayName || member.id })),
    staffOptions: listStaff(gameState).map((staff) => ({ id: clean(staff.id), label: clean(staff.profile?.name || staff.name || staff.id) })),
    featuredMembers: featuredMemberIds.map((id) => ({ id, name: byId.get(clean(id))?.displayName || clean(id) })).filter((member) => member.id),
    preview: {
      ...preview,
      message: message || preview.message,
    },
    pipeline: [
      ...(Array.isArray(goods.activeProjects) ? goods.activeProjects : []).map((project) => ({
        title: clean(project.title) || '未命名企劃',
        phase: clean(project.phase) || '未知',
        status: clean(project.status) || 'active',
        designQuality: String(project.designQuality ?? 0),
        netBooked: formatYen(project.finance?.netBooked ?? 0),
      })),
      ...(Array.isArray(schedules.goodsProjects) ? schedules.goodsProjects : []).map((project) => ({
        title: clean(project.title) || '已排隊企劃',
        phase: clean(project.phase) || 'queued',
        status: clean(project.status) || 'queued',
        designQuality: String(project.designQuality ?? preview.designQuality),
        netBooked: '待結算',
      })),
    ],
    salesLogs: (Array.isArray(goods.salesLogs) ? goods.salesLogs : []).slice(-6).reverse().map((log) => ({
      title: clean(log.title) || '周邊結算',
      channel: clean(log.channel) || '未知',
      soldUnits: Math.round(num(log.soldUnits, 0)),
      revenueBooked: formatYen(log.revenueBooked),
      remainingUnits: Math.round(num(log.remainingUnits, 0)),
      issueFlags: Array.isArray(log.issueFlags) ? log.issueFlags : [],
    })),
  };
}

function buildPreview(gameState, form, featuredMemberIds) {
  const project = {
    title: clean(form.title) || `${formatGoodsTypeLabel(form.type)} 周邊`,
    type: form.type,
    priceTier: form.priceTier,
    skuCount: clampInt(form.skuCount, 1, 12, 3),
    targetBreadth: clampInt(form.targetBreadth, 1, 5, 2),
    hype: clampInt(form.hype, 0, 100, 50),
    featuredMemberIds: [...featuredMemberIds],
    ownerStaffId: clean(form.ownerStaffId) || null,
  };
  const designQuality = round1(calculateGoodsDesignQuality(project, gameState));
  const priceBand = formatYen(resolveBasePrice(form.type, form.priceTier));
  return {
    designQuality,
    featuredCount: featuredMemberIds.length,
    priceBand,
    message: '預覽會套用正式企劃相同的品質計算方式。',
  };
}

function resolveBasePrice(type, priceTier) {
  const basePriceByType = {
    generic: 1800,
    photo_set: 1400,
    acrylic: 2200,
    apparel: 4200,
    premium_box: 7800,
  };
  const tier = GOODS_PRICE_TIER[priceTier] || GOODS_PRICE_TIER.standard;
  return Math.round((basePriceByType[type] || basePriceByType.generic) * num(tier.priceMultiplier, 1));
}

function createGoodsDraft(seed = {}) {
  return {
    title: clean(seed.title) || '',
    type: clean(seed.type) || 'photo_set',
    priceTier: clean(seed.priceTier) || 'standard',
    skuCount: clampInt(seed.skuCount, 1, 12, 3),
    targetBreadth: clampInt(seed.targetBreadth, 1, 5, 2),
    hype: clampInt(seed.hype, 0, 100, 50),
    ownerStaffId: clean(seed.ownerStaffId || seed.staffId),
  };
}

function applyField(form, name, value) {
  if (['skuCount', 'targetBreadth', 'hype'].includes(name)) {
    form[name] = Math.round(num(value, form[name]));
    return;
  }
  form[name] = clean(value);
}

function renderStat(label, value) {
  return `<div class="goods-studio__stat"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function renderPreviewCard(label, value, note, role) {
  return `
    <div class="goods-studio__preview-card">
      <span>${escapeHtml(label)}</span>
      <strong data-role="${escapeHtml(role)}">${escapeHtml(value)}</strong>
      <p>${escapeHtml(note)}</p>
    </div>
  `;
}

function renderPipelineCard(item) {
  return `
    <article class="goods-studio__pipeline-card">
      <div>
        <h4>${escapeHtml(item.title)}</h4>
        <p>${escapeHtml(item.phase)} / ${escapeHtml(item.status)}</p>
      </div>
      <div class="goods-studio__mini-grid">
        ${renderStat('設計', item.designQuality)}
        ${renderStat('淨額', item.netBooked)}
      </div>
    </article>
  `;
}

function renderSalesLog(item) {
  return `
    <article class="goods-studio__pipeline-card">
      <div>
        <h4>${escapeHtml(item.title)}</h4>
        <p>${escapeHtml(item.channel)} / 已售 ${item.soldUnits} / 剩餘 ${item.remainingUnits}</p>
      </div>
      <div class="goods-studio__mini-grid">
        ${renderStat('營收', item.revenueBooked)}
        ${renderStat('標記', String(item.issueFlags.length))}
      </div>
    </article>
  `;
}

function renderEmpty(title, note) {
  return `<div class="goods-studio__empty"><strong>${escapeHtml(title)}</strong><p>${escapeHtml(note)}</p></div>`;
}

function patchText(root, selector, value) {
  const node = root?.querySelector?.(selector);
  if (node) node.textContent = value;
}

function normalizeIds(values = []) {
  return uniqueIds(Array.isArray(values) ? values : [values]);
}

function uniqueIds(values = []) {
  return [...new Set((Array.isArray(values) ? values : [values]).map((value) => clean(value)).filter(Boolean))];
}

function resolveElement(target, documentRef = globalThis.document) {
  if (target?.replaceChildren) return target;
  if (typeof target === 'string' && documentRef?.querySelector) return documentRef.querySelector(target);
  return null;
}

function clean(value) {
  return String(value ?? '').trim();
}

function num(...values) {
  for (const value of values) {
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return numeric;
  }
  return 0;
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

function capitalize(value) {
  const cleanValue = clean(value);
  return cleanValue ? cleanValue[0].toUpperCase() + cleanValue.slice(1) : 'Goods';
}

function formatGoodsTypeLabel(value) {
  const key = clean(value).toLowerCase();
  if (key === 'photo_set') return '相片組';
  if (key === 'acrylic') return '亞克力';
  if (key === 'apparel') return '服飾';
  if (key === 'premium_box') return '高階套盒';
  if (key === 'generic') return '一般';
  return capitalize(value);
}

function formatPriceTierLabel(value) {
  const key = clean(value).toLowerCase();
  if (key === 'budget') return '平價';
  if (key === 'standard') return '標準';
  if (key === 'premium') return '高級';
  if (key === 'collector') return '收藏';
  if (key === 'luxury') return '豪華';
  return capitalize(value);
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
  GOODS_STUDIO_VERSION,
  ensureGoodsStudioStyles,
  createGoodsStudio,
};
