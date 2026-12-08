export const TEXT_ADJUSTMENT_EDITOR_VERSION = '0.1.0';

const STYLE_ID = 'akb-text-adjustment-editor-css';
const STORAGE_KEY = 'akb.textAdjustmentEditor.v1';
const ROOT_KEY = '__akbTextAdjustmentEditor';
const LOCK_ATTR = 'data-akb-text-lock-id';

const TEXT_SELECTOR = [
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'span',
  'strong',
  'small',
  'button',
  'label',
  'em',
  'b',
  'i',
  'li',
  'summary',
  'td',
  'th',
].join(',');

const TEXT_CONTAINER_SELECTOR = [
  'div',
  'article',
  'section',
  'dt',
  'dd',
  'legend',
  'output',
].join(',');

const ALL_TEXT_SELECTOR = `${TEXT_SELECTOR},${TEXT_CONTAINER_SELECTOR}`;

const STYLE_CONTROLS = Object.freeze([
  {
    key: 'fontSize',
    label: '字體大細',
    unit: 'px',
    step: '0.5',
    min: '8',
    max: '48',
    css: 'font-size',
  },
  {
    key: 'lineHeight',
    label: '行距',
    unit: '',
    step: '0.02',
    min: '0.8',
    max: '3',
    css: 'line-height',
  },
  {
    key: 'letterSpacing',
    label: '字距',
    unit: 'px',
    step: '0.1',
    min: '-2',
    max: '8',
    css: 'letter-spacing',
  },
  {
    key: 'wordSpacing',
    label: '詞距',
    unit: 'px',
    step: '0.5',
    min: '-4',
    max: '18',
    css: 'word-spacing',
  },
  {
    key: 'marginTop',
    label: '上方間距',
    unit: 'px',
    step: '1',
    min: '-40',
    max: '80',
    css: 'margin-top',
  },
  {
    key: 'marginBottom',
    label: '下方間距',
    unit: 'px',
    step: '1',
    min: '-40',
    max: '80',
    css: 'margin-bottom',
  },
  {
    key: 'translateX',
    label: '左右位置',
    unit: 'px',
    step: '1',
    min: '-120',
    max: '120',
    css: 'translate-x',
  },
  {
    key: 'translateY',
    label: '上下位置',
    unit: 'px',
    step: '1',
    min: '-120',
    max: '120',
    css: 'translate-y',
  },
]);

const CSS_TEXT = `
.akb-text-editor {
  position: fixed !important;
  right: 18px !important;
  bottom: 18px !important;
  z-index: 100000 !important;
  display: grid !important;
  width: min(410px, calc(100vw - 28px)) !important;
  max-height: calc(100dvh - 32px) !important;
  overflow: auto !important;
  color: #5d4c3d !important;
  background: rgba(255, 253, 247, 0.98) !important;
  border: 3px solid #d4c4b7 !important;
  border-radius: 24px !important;
  box-shadow:
    0 8px 0 rgba(168, 132, 100, 0.28),
    0 18px 38px rgba(77, 57, 38, 0.22) !important;
  font-family: var(--font-cozy, "M PLUS Rounded 1c", "Zen Maru Gothic", "Noto Sans TC", sans-serif) !important;
  letter-spacing: 0 !important;
  user-select: text !important;
}

.akb-text-editor[hidden] {
  display: none !important;
}

.akb-text-editor,
.akb-text-editor * {
  box-sizing: border-box !important;
  text-shadow: none !important;
}

.akb-text-editor__header {
  position: sticky !important;
  top: 0 !important;
  z-index: 2 !important;
  display: flex !important;
  align-items: start !important;
  justify-content: space-between !important;
  gap: 0.8rem !important;
  padding: 0.95rem 1rem 0.7rem !important;
  background: rgba(255, 253, 247, 0.98) !important;
  border-bottom: 2px dashed rgba(212, 196, 183, 0.85) !important;
}

.akb-text-editor__title {
  display: grid !important;
  gap: 0.18rem !important;
  min-width: 0 !important;
}

.akb-text-editor__title strong {
  margin: 0 !important;
  color: #5d4c3d !important;
  font-size: 1rem !important;
  font-weight: 900 !important;
  line-height: 1.16 !important;
}

.akb-text-editor__title span {
  color: rgba(93, 76, 61, 0.68) !important;
  font-size: 0.76rem !important;
  font-weight: 800 !important;
  line-height: 1.28 !important;
}

.akb-text-editor__body {
  display: grid !important;
  gap: 0.75rem !important;
  padding: 0.85rem 1rem 1rem !important;
}

.akb-text-editor__toolbar,
.akb-text-editor__footer {
  display: flex !important;
  flex-wrap: wrap !important;
  gap: 0.45rem !important;
}

body.native-feel .akb-text-editor button,
.akb-text-editor button {
  appearance: none !important;
  min-height: 34px !important;
  padding: 0.46rem 0.7rem !important;
  color: #fffdf7 !important;
  background: #67c2a3 !important;
  border: 0 !important;
  border-radius: 999px !important;
  box-shadow: 0 3px 0 #4c9f85 !important;
  cursor: pointer !important;
  font: 900 0.74rem/1 var(--font-cozy, "M PLUS Rounded 1c", sans-serif) !important;
}

body.native-feel .akb-text-editor button[data-tone="soft"],
.akb-text-editor button[data-tone="soft"] {
  color: #5d4c3d !important;
  background: #fff4da !important;
  border: 2px solid rgba(212, 196, 183, 0.9) !important;
  box-shadow: 0 3px 0 rgba(168, 132, 100, 0.22) !important;
}

body.native-feel .akb-text-editor button[data-active="true"],
.akb-text-editor button[data-active="true"] {
  color: #fffdf7 !important;
  background: #f4c05f !important;
  box-shadow: 0 3px 0 rgba(190, 132, 43, 0.52) !important;
}

body.native-feel .akb-text-editor button:disabled,
.akb-text-editor button:disabled {
  opacity: 0.45 !important;
  cursor: not-allowed !important;
}

.akb-text-editor__target,
.akb-text-editor__computed,
.akb-text-editor__report {
  display: grid !important;
  gap: 0.45rem !important;
  min-width: 0 !important;
  padding: 0.72rem !important;
  color: #5d4c3d !important;
  background: #fffaf0 !important;
  border: 2px solid rgba(212, 196, 183, 0.82) !important;
  border-radius: 18px !important;
}

.akb-text-editor__target code,
.akb-text-editor__computed code {
  display: block !important;
  max-width: 100% !important;
  overflow: auto !important;
  color: #4c9f85 !important;
  background: rgba(232, 245, 233, 0.85) !important;
  border-radius: 10px !important;
  padding: 0.34rem 0.45rem !important;
  font-family: Consolas, "SFMono-Regular", monospace !important;
  font-size: 0.68rem !important;
  line-height: 1.35 !important;
  white-space: pre-wrap !important;
}

.akb-text-editor__target p,
.akb-text-editor__computed p {
  margin: 0 !important;
  color: rgba(93, 76, 61, 0.72) !important;
  font-size: 0.76rem !important;
  font-weight: 800 !important;
  line-height: 1.45 !important;
}

.akb-text-editor__target strong,
.akb-text-editor__computed strong,
.akb-text-editor__report strong {
  color: #5d4c3d !important;
  font-size: 0.8rem !important;
  font-weight: 900 !important;
}

.akb-text-editor__controls {
  display: grid !important;
  grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
  gap: 0.55rem !important;
}

.akb-text-editor__field {
  display: grid !important;
  gap: 0.28rem !important;
  min-width: 0 !important;
}

.akb-text-editor__field span,
.akb-text-editor__field-head {
  color: rgba(93, 76, 61, 0.72) !important;
  font-size: 0.72rem !important;
  font-weight: 900 !important;
}

.akb-text-editor__field-head {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 0.45rem !important;
}

.akb-text-editor__field-head output {
  color: #4c9f85 !important;
  font: 900 0.7rem/1 Consolas, "SFMono-Regular", monospace !important;
}

.akb-text-editor__slider-row {
  display: grid !important;
  grid-template-columns: minmax(0, 1fr) 74px !important;
  gap: 0.45rem !important;
  align-items: center !important;
}

body.native-feel .akb-text-editor input,
body.native-feel .akb-text-editor textarea,
.akb-text-editor input,
.akb-text-editor textarea {
  width: 100% !important;
  min-height: 34px !important;
  color: #5d4c3d !important;
  background: #fffdf7 !important;
  border: 2px solid rgba(212, 196, 183, 0.9) !important;
  border-radius: 12px !important;
  box-shadow: inset 0 2px 0 rgba(107, 91, 75, 0.05) !important;
  font: 800 0.78rem/1.25 var(--font-cozy, "M PLUS Rounded 1c", sans-serif) !important;
  letter-spacing: 0 !important;
  padding: 0.42rem 0.5rem !important;
  user-select: text !important;
}

body.native-feel .akb-text-editor input[type="range"],
.akb-text-editor input[type="range"] {
  min-height: 30px !important;
  padding: 0 !important;
  border: 0 !important;
  border-radius: 999px !important;
  box-shadow: none !important;
  background: transparent !important;
  accent-color: #67c2a3 !important;
  cursor: ew-resize !important;
}

.akb-text-editor textarea {
  min-height: 116px !important;
  resize: vertical !important;
  font-family: Consolas, "SFMono-Regular", monospace !important;
  font-size: 0.68rem !important;
  font-weight: 600 !important;
  line-height: 1.35 !important;
  white-space: pre !important;
}

.akb-text-editor__note textarea {
  min-height: 58px !important;
  font-family: var(--font-cozy, "M PLUS Rounded 1c", sans-serif) !important;
  font-size: 0.76rem !important;
  font-weight: 800 !important;
  white-space: normal !important;
}

.akb-text-editor__message {
  min-height: 1rem !important;
  color: #4c9f85 !important;
  font-size: 0.72rem !important;
  font-weight: 900 !important;
}

body.akb-text-editor-open,
body.akb-text-editor-open .phrase3-shell-root,
body.akb-text-editor-open .phrase3-shell-root * {
  user-select: text !important;
}

body.akb-text-editor-open.akb-text-editor-select-mode .phrase3-shell-root :where(h1,h2,h3,h4,h5,h6,p,span,strong,small,button,label,li,em,b,i) {
  cursor: crosshair !important;
}

.akb-text-editor-selected {
  outline: 3px solid rgba(246, 114, 114, 0.92) !important;
  outline-offset: 4px !important;
  border-radius: 0.35em !important;
}

.akb-text-editor-adjusted {
  box-shadow:
    0 0 0 2px rgba(103, 194, 163, 0.36),
    0 0 0 6px rgba(232, 245, 233, 0.42) !important;
}

.akb-text-editor-highlighted {
  color: #5d4c3d !important;
  background: linear-gradient(180deg, rgba(255, 238, 145, 0.12) 0%, rgba(255, 225, 93, 0.7) 100%) !important;
  box-shadow:
    inset 0 -0.28em 0 rgba(255, 210, 64, 0.74),
    0 0 0 3px rgba(244, 192, 95, 0.28) !important;
  border-radius: 0.32em !important;
}

@media (max-width: 720px) {
  .akb-text-editor {
    right: 10px !important;
    bottom: 10px !important;
    width: calc(100vw - 20px) !important;
  }

  .akb-text-editor__controls {
    grid-template-columns: 1fr !important;
  }
}
`;

export function ensureTextAdjustmentEditorStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing?.tagName === 'STYLE') {
    if (existing.textContent !== CSS_TEXT) existing.textContent = CSS_TEXT;
    return existing;
  }
  if (existing) existing.remove();

  const style = documentRef.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS_TEXT;
  documentRef.head.appendChild(style);
  return style;
}

export function mountTextAdjustmentEditor(options = {}) {
  const root = options.root;
  const documentRef = options.documentRef ?? root?.ownerDocument ?? globalThis.document;
  if (!root || !documentRef?.body) return null;

  if (root[ROOT_KEY]) {
    root[ROOT_KEY].destroy();
  }

  ensureTextAdjustmentEditorStyles(documentRef);

  const state = {
    root,
    documentRef,
    win: documentRef.defaultView ?? globalThis,
    getContext: typeof options.getContext === 'function' ? options.getContext : () => ({}),
    panel: documentRef.createElement('aside'),
    records: loadRecords(documentRef.defaultView ?? globalThis),
    selectedKey: '',
    selectedElement: null,
    open: false,
    selectMode: true,
    copyMessage: '',
    mutationTimer: 0,
    lockCounter: 0,
    observer: null,
  };

  state.panel.className = 'akb-text-editor';
  state.panel.dataset.akbTextEditor = 'panel';
  state.panel.hidden = true;
  documentRef.body.appendChild(state.panel);

  const controller = {
    open() {
      state.open = true;
      renderPanel(state);
      refresh(state);
      return this;
    },
    close() {
      state.open = false;
      renderPanel(state);
      refresh(state);
      return this;
    },
    toggle() {
      state.open = !state.open;
      renderPanel(state);
      refresh(state);
      return this;
    },
    refresh() {
      refresh(state);
      return this;
    },
    exportData() {
      return buildReportText(state);
    },
    destroy() {
      clearDecorations(state);
      state.root.removeEventListener('click', onRootClick, true);
      state.panel.removeEventListener('click', onPanelClick);
      state.panel.removeEventListener('input', onPanelInput);
      state.documentRef.removeEventListener('keydown', onKeydown);
      if (state.observer) state.observer.disconnect();
      state.documentRef.body.classList.remove('akb-text-editor-open', 'akb-text-editor-select-mode');
      state.panel.remove();
      if (state.root[ROOT_KEY] === controller) {
        delete state.root[ROOT_KEY];
      }
    },
  };

  function onRootClick(event) {
    if (!state.open || !state.selectMode) return;
    if (event.target?.closest?.('[data-action="toggle-text-editor"]')) return;
    const target = findTextElement(event.target, state.root);
    if (!target) return;

    event.preventDefault();
    event.stopPropagation();
    selectElement(state, target);
  }

  function onPanelClick(event) {
    const trigger = event.target.closest('[data-editor-action]');
    if (!trigger || !state.panel.contains(trigger)) return;
    const action = clean(trigger.dataset.editorAction);

    if (action === 'close') {
      controller.close();
      return;
    }
    if (action === 'toggle-select') {
      state.selectMode = !state.selectMode;
      renderPanel(state);
      return;
    }
    if (action === 'toggle-highlight') {
      toggleHighlight(state);
      return;
    }
    if (action === 'reset-target') {
      resetSelectedTarget(state);
      return;
    }
    if (action === 'reset-all') {
      state.records = {};
      state.selectedKey = '';
      state.selectedElement = null;
      saveRecords(state);
      refresh(state);
      return;
    }
    if (action === 'copy-report') {
      copyReport(state);
    }
  }

  function onPanelInput(event) {
    const input = event.target;
    if (!input || !state.panel.contains(input)) return;

    const prop = clean(input.dataset.editorProp);
    if (prop) {
      updateSelectedStyle(state, prop, input.value, input);
      return;
    }

    if (input.matches('[data-editor-note]')) {
      const record = ensureMutableSelectedRecord(state);
      if (!record) return;
      record.note = input.value;
      record.updatedAt = new Date().toISOString();
      saveRecords(state);
      syncReportPanel(state);
    }
  }

  function onKeydown(event) {
    if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'e') {
      event.preventDefault();
      controller.toggle();
      return;
    }
    if (event.key === 'Escape' && state.open) {
      state.selectMode = false;
      renderPanel(state);
    }
  }

  state.root.addEventListener('click', onRootClick, true);
  state.panel.addEventListener('click', onPanelClick);
  state.panel.addEventListener('input', onPanelInput);
  state.documentRef.addEventListener('keydown', onKeydown);

  const Observer = state.win.MutationObserver ?? globalThis.MutationObserver;
  if (Observer) {
    state.observer = new Observer(() => scheduleRefresh(state));
    state.observer.observe(state.root, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  }

  renderPanel(state);
  refresh(state);
  root[ROOT_KEY] = controller;
  return controller;
}

function scheduleRefresh(state) {
  if (state.mutationTimer) return;
  state.mutationTimer = state.win.setTimeout(() => {
    state.mutationTimer = 0;
    refresh(state);
  }, 30);
}

function selectElement(state, element) {
  const descriptor = describeElement(state, element);
  const existing = state.records[descriptor.key] ?? {};
  state.records[descriptor.key] = {
    ...descriptor,
    styles: existing.styles ?? {},
    highlight: existing.highlight === true,
    note: clean(existing.note),
    createdAt: existing.createdAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  state.selectedKey = descriptor.key;
  state.selectedElement = element;
  state.copyMessage = '已揀到呢段文字，可以直接推數值。';
  refresh(state);
}

function updateSelectedStyle(state, prop, rawValue, sourceInput = null) {
  const record = ensureMutableSelectedRecord(state);
  if (!record) return;

  const control = STYLE_CONTROLS.find((item) => item.key === prop);
  if (!control) return;

  const normalized = normalizeStyleValue(control, rawValue);
  if (!normalized) {
    delete record.styles[prop];
  } else {
    record.styles[prop] = normalized;
  }
  record.updatedAt = new Date().toISOString();
  saveRecords(state);
  applyPageDecorations(state);
  syncControlInputs(state, prop, stripUnit(record.styles[prop] ?? ''), sourceInput);
  syncReportPanel(state);
}

function toggleHighlight(state) {
  const record = ensureMutableSelectedRecord(state);
  if (!record) return;
  record.highlight = record.highlight !== true;
  record.updatedAt = new Date().toISOString();
  saveRecords(state);
  refresh(state);
}

function resetSelectedTarget(state) {
  if (!state.selectedKey) return;
  delete state.records[state.selectedKey];
  state.copyMessage = '已清走目前目標嘅改動。';
  saveRecords(state);
  refresh(state);
}

function ensureMutableSelectedRecord(state) {
  if (!state.selectedKey || !state.selectedElement) return null;
  if (!state.root.contains(state.selectedElement)) {
    state.selectedElement = locateRecordElement(state, state.records[state.selectedKey]);
  }
  if (!state.selectedElement) return null;
  const descriptor = describeElement(state, state.selectedElement);
  const existing = state.records[state.selectedKey] ?? {};
  const record = {
    ...descriptor,
    key: state.selectedKey,
    styles: existing.styles ?? {},
    highlight: existing.highlight === true,
    note: clean(existing.note),
    createdAt: existing.createdAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  state.records[state.selectedKey] = record;
  return record;
}

function refresh(state) {
  applyPageDecorations(state);
  state.documentRef.body.classList.toggle('akb-text-editor-open', state.open);
  state.documentRef.body.classList.toggle('akb-text-editor-select-mode', state.open && state.selectMode);
  renderPanel(state);
}

function applyPageDecorations(state) {
  clearDecorations(state);

  Object.values(state.records).forEach((record) => {
    if (!isDirtyRecord(record)) return;
    const element = resolveRecordElement(state, record, record.key === state.selectedKey);
    if (element) applyRecordToElement(element, record);
  });

  if (state.selectedKey) {
    const record = state.records[state.selectedKey];
    const resolved = record ? resolveRecordElement(state, record, true) : null;
    state.selectedElement = resolved ?? (state.root.contains(state.selectedElement) ? state.selectedElement : null);
    state.selectedElement?.classList?.add('akb-text-editor-selected');
  }
}

function clearDecorations(state) {
  state.root.querySelectorAll('.akb-text-editor-selected, .akb-text-editor-adjusted, .akb-text-editor-highlighted').forEach((element) => {
    element.classList.remove('akb-text-editor-selected', 'akb-text-editor-adjusted', 'akb-text-editor-highlighted');
    if (element.dataset.akbTextEditorStyled === 'true') {
      clearStyleOverrides(element);
    }
    element.removeAttribute('data-akb-text-editor-key');
    element.removeAttribute('data-akb-text-editor-styled');
  });
}

function applyRecordToElement(element, record) {
  const styles = record.styles ?? {};
  if (hasStyleOverrides(record)) {
    clearStyleOverrides(element);
    STYLE_CONTROLS.forEach((control) => {
      if (control.key === 'translateX' || control.key === 'translateY') return;
      const value = styles[control.key];
      if (value) {
        element.style.setProperty(control.css, value, 'important');
      }
    });

    const translateX = styles.translateX || '0px';
    const translateY = styles.translateY || '0px';
    if (styles.translateX || styles.translateY) {
      element.style.setProperty('translate', `${translateX} ${translateY}`, 'important');
    }
    element.dataset.akbTextEditorStyled = 'true';
  }

  if (isDirtyRecord(record)) {
    element.classList.add('akb-text-editor-adjusted');
    element.dataset.akbTextEditorKey = record.key;
  }
  if (record.highlight === true) {
    element.classList.add('akb-text-editor-highlighted');
  }
}

function clearStyleOverrides(element) {
  [
    'font-size',
    'line-height',
    'letter-spacing',
    'word-spacing',
    'margin-top',
    'margin-bottom',
    'translate',
  ].forEach((property) => element.style.removeProperty(property));
}

function syncReportPanel(state) {
  const dirtyCount = Object.values(state.records).filter(isDirtyRecord).length;
  const report = state.panel.querySelector('[data-role="report"]');
  if (report) report.value = buildReportText(state);

  const computedSummary = state.panel.querySelector('[data-role="computed-summary"]');
  const computed = state.selectedElement ? readComputedSnapshot(state) : null;
  if (computedSummary && computed) {
    computedSummary.textContent = formatComputedSummary(computed);
  }

  const counter = state.panel.querySelector('[data-role="dirty-count"]');
  if (counter) counter.textContent = String(dirtyCount);

  const resetAll = state.panel.querySelector('[data-editor-action="reset-all"]');
  if (resetAll) resetAll.disabled = dirtyCount === 0;

  const resetTarget = state.panel.querySelector('[data-editor-action="reset-target"]');
  if (resetTarget) resetTarget.disabled = !state.selectedKey;
}

function syncControlInputs(state, prop, value, sourceInput = null) {
  state.panel.querySelectorAll(`[data-editor-prop="${cssEscape(prop, state.win)}"]`).forEach((input) => {
    if (input === sourceInput) return;
    input.value = value;
  });
  state.panel.querySelectorAll(`[data-editor-output="${cssEscape(prop, state.win)}"]`).forEach((output) => {
    output.value = value || 'auto';
    output.textContent = value || 'auto';
  });
}

function renderPanel(state) {
  state.panel.hidden = !state.open;
  if (!state.open) return;

  const record = state.selectedKey ? state.records[state.selectedKey] : null;
  const computed = state.selectedElement ? readComputedSnapshot(state) : null;
  const dirtyCount = Object.values(state.records).filter(isDirtyRecord).length;
  const reportText = buildReportText(state);

  state.panel.innerHTML = `
    <header class="akb-text-editor__header">
      <div class="akb-text-editor__title">
        <strong>文字調校</strong>
        <span>開住揀字後，直接點畫面上想改嘅文字。</span>
      </div>
      <button type="button" data-tone="soft" data-editor-action="close" aria-label="關閉文字調校">關閉</button>
    </header>
    <div class="akb-text-editor__body">
      <div class="akb-text-editor__toolbar">
        <button type="button" data-editor-action="toggle-select" data-active="${state.selectMode ? 'true' : 'false'}">${state.selectMode ? '揀字中' : '揀字'}</button>
        <button type="button" data-editor-action="toggle-highlight" data-active="${record?.highlight === true ? 'true' : 'false'}" ${record ? '' : 'disabled'}>${record?.highlight === true ? '取消標黃' : '標黃'}</button>
        <button type="button" data-tone="soft" data-editor-action="copy-report">複製數據</button>
      </div>
      ${record ? renderTarget(record, computed) : renderEmptyTarget()}
      ${record ? renderControls(record, computed) : ''}
      ${record ? renderNote(record) : ''}
      <div class="akb-text-editor__footer">
        <button type="button" data-tone="soft" data-editor-action="reset-target" ${record ? '' : 'disabled'}>清走呢個</button>
        <button type="button" data-tone="soft" data-editor-action="reset-all" ${dirtyCount ? '' : 'disabled'}>清走全部</button>
      </div>
      <section class="akb-text-editor__report">
        <strong>交俾 Codex 嘅數據 (<span data-role="dirty-count">${dirtyCount}</span> 個已改/標記)</strong>
        <textarea data-role="report" readonly>${escapeHtml(reportText)}</textarea>
        <div class="akb-text-editor__message">${escapeHtml(state.copyMessage)}</div>
      </section>
    </div>
  `;
}

function renderEmptyTarget() {
  return `
    <section class="akb-text-editor__target">
      <strong>未揀文字</strong>
      <p>按「揀字」之後點任何 label、段落、按鈕文字或數字。面板會即時顯示 selector、現有數值同報告 JSON。</p>
    </section>
  `;
}

function renderTarget(record, computed) {
  const context = [record.tab ? `tab=${record.tab}` : '', record.uiModule ? `module=${record.uiModule}` : '']
    .filter(Boolean)
    .join(' / ');
  return `
    <section class="akb-text-editor__target">
      <strong>${escapeHtml(record.label || '已揀文字')}</strong>
      <p>${escapeHtml(context || '目前畫面')}</p>
      <code>${escapeHtml(record.text || '(空白文字)')}</code>
      <code>${escapeHtml(record.selector)}</code>
      ${computed ? `
        <p>現值：${escapeHtml([
          `size ${computed.fontSize}`,
          `line ${computed.lineHeight}`,
          `letter ${computed.letterSpacing}`,
          `margin ${computed.marginTop}/${computed.marginBottom}`,
        ].join(' / '))}</p>
      ` : ''}
    </section>
  `;
}

function renderControls(record, computed) {
  return `
    <section class="akb-text-editor__controls">
      ${STYLE_CONTROLS.map((control) => renderControl(control, record, computed)).join('')}
    </section>
  `;
}

function renderControl(control, record, computed) {
  const rawValue = record.styles?.[control.key] ?? '';
  const currentValue = stripUnit(rawValue) || readComputedValue(control, computed) || '0';
  const sliderValue = clampControlValue(control, currentValue);
  return `
    <label class="akb-text-editor__field">
      <span class="akb-text-editor__field-head">
        <span>${escapeHtml(control.label)}${control.unit ? ` (${escapeHtml(control.unit)})` : ''}</span>
        <output data-editor-output="${escapeHtml(control.key)}">${escapeHtml(stripUnit(rawValue) || 'auto')}</output>
      </span>
      <span class="akb-text-editor__slider-row">
        <input
          type="range"
          data-editor-prop="${escapeHtml(control.key)}"
          value="${escapeAttribute(sliderValue)}"
          step="${escapeAttribute(control.step)}"
          min="${escapeAttribute(control.min)}"
          max="${escapeAttribute(control.max)}"
        />
        <input
          type="text"
          inputmode="decimal"
          data-editor-prop="${escapeHtml(control.key)}"
          value="${escapeAttribute(stripUnit(rawValue))}"
          placeholder="${escapeAttribute(readComputedValue(control, computed))}"
          step="${escapeAttribute(control.step)}"
          min="${escapeAttribute(control.min)}"
          max="${escapeAttribute(control.max)}"
        />
      </span>
    </label>
  `;
}

function renderNote(record) {
  return `
    <label class="akb-text-editor__field akb-text-editor__note">
      <span>備註</span>
      <textarea data-editor-note placeholder="例如：呢粒字太迫 / 想移高少少">${escapeHtml(record.note ?? '')}</textarea>
    </label>
  `;
}

function readComputedValue(control, computed) {
  if (!computed) return '';
  switch (control.key) {
    case 'fontSize': return stripUnit(computed.fontSize);
    case 'lineHeight': return normalizeComputedLineHeight(computed);
    case 'letterSpacing': return computed.letterSpacing === 'normal' ? '0' : stripUnit(computed.letterSpacing);
    case 'wordSpacing': return computed.wordSpacing === 'normal' ? '0' : stripUnit(computed.wordSpacing);
    case 'marginTop': return stripUnit(computed.marginTop);
    case 'marginBottom': return stripUnit(computed.marginBottom);
    case 'translateX': return stripUnit(computed.translateX);
    case 'translateY': return stripUnit(computed.translateY);
    default: return '';
  }
}

function normalizeComputedLineHeight(computed) {
  if (!computed || computed.lineHeight === 'normal') return '';
  const lineHeight = Number(stripUnit(computed.lineHeight));
  const fontSize = Number(stripUnit(computed.fontSize));
  if (!Number.isFinite(lineHeight) || !Number.isFinite(fontSize) || fontSize <= 0) {
    return stripUnit(computed.lineHeight);
  }
  return String(Number((lineHeight / fontSize).toFixed(2)));
}

function clampControlValue(control, value) {
  const numeric = Number(value);
  const min = Number(control.min);
  const max = Number(control.max);
  if (!Number.isFinite(numeric)) return Number.isFinite(min) ? String(min) : '0';
  if (!Number.isFinite(min) || !Number.isFinite(max)) return String(numeric);
  return String(Math.max(min, Math.min(max, numeric)));
}

async function copyReport(state) {
  const report = buildReportText(state);
  try {
    await state.win.navigator?.clipboard?.writeText(report);
    state.copyMessage = '已複製，可以直接貼返俾我。';
  } catch (_error) {
    const textarea = state.panel.querySelector('[data-role="report"]');
    textarea?.focus();
    textarea?.select();
    state.copyMessage = '瀏覽器阻止自動複製；已幫你選中 JSON。';
  }
  renderPanel(state);
}

function buildReportText(state) {
  const context = readContext(state);
  const selectedRecord = state.selectedKey ? state.records[state.selectedKey] : null;
  const dirtyRecords = Object.values(state.records)
    .filter(isDirtyRecord)
    .map((record) => toReportRecord(state, record));

  return JSON.stringify({
    tool: 'AKB Phrase 2 textAdjustmentEditor',
    version: TEXT_ADJUSTMENT_EDITOR_VERSION,
    generatedAt: new Date().toISOString(),
    context,
    selectedTarget: selectedRecord ? toReportRecord(state, selectedRecord, true) : null,
    adjustments: dirtyRecords,
  }, null, 2);
}

function toReportRecord(state, record, includeComputed = false) {
  const element = includeComputed ? state.selectedElement : locateRecordElement(state, record);
  const payload = {
    key: record.key,
    tab: record.tab,
    uiModule: record.uiModule,
    selector: record.selector,
    elementLockId: record.elementLockId,
    textIndex: record.textIndex,
    tagName: record.tagName,
    className: record.className,
    text: record.text,
    styles: record.styles ?? {},
    highlight: record.highlight === true,
    note: clean(record.note),
    cssHint: buildCssHint(record),
  };
  if (includeComputed && element) {
    payload.computed = readComputedSnapshot(state, element);
  }
  return payload;
}

function buildCssHint(record) {
  const styles = record.styles ?? {};
  const declarations = [];
  STYLE_CONTROLS.forEach((control) => {
    if (control.key === 'translateX' || control.key === 'translateY') return;
    if (styles[control.key]) {
      declarations.push(`${control.css}: ${styles[control.key]} !important;`);
    }
  });
  if (styles.translateX || styles.translateY) {
    declarations.push(`translate: ${styles.translateX || '0px'} ${styles.translateY || '0px'} !important;`);
  }
  if (record.highlight === true) {
    declarations.push('/* temporary highlight requested */');
  }
  if (!declarations.length) return '';
  return `${record.selector} {\n  ${declarations.join('\n  ')}\n}`;
}

function readComputedSnapshot(state, explicitElement = state.selectedElement) {
  const element = explicitElement;
  if (!element || !state.win.getComputedStyle) return null;
  const computed = state.win.getComputedStyle(element);
  const translate = parseTranslate(computed.translate);
  return {
    fontSize: computed.fontSize,
    lineHeight: computed.lineHeight,
    letterSpacing: computed.letterSpacing,
    wordSpacing: computed.wordSpacing,
    marginTop: computed.marginTop,
    marginBottom: computed.marginBottom,
    translateX: translate.x,
    translateY: translate.y,
  };
}

function formatComputedSummary(computed) {
  return `現值：size ${computed.fontSize} / line ${computed.lineHeight} / letter ${computed.letterSpacing} / margin ${computed.marginTop}/${computed.marginBottom} / move ${computed.translateX}, ${computed.translateY}`;
}

function ensureElementLock(state, element) {
  if (!element?.dataset) return '';
  if (!element.dataset.akbTextLockId) {
    state.lockCounter += 1;
    element.dataset.akbTextLockId = `akbtxt_${Date.now().toString(36)}_${state.lockCounter.toString(36)}`;
  }
  return element.dataset.akbTextLockId;
}

function describeElement(state, element) {
  const context = readContext(state);
  const text = normalizeText(element.innerText || element.textContent);
  const selector = buildCssPath(element, state.root, state.win);
  const uiModule = clean(element.closest('[data-ui-module]')?.dataset.uiModule || state.root.dataset.uiModule);
  const stableClasses = getStableClassList(element);
  const tagName = element.tagName.toLowerCase();
  const elementLockId = ensureElementLock(state, element);
  const textIndex = computeTextIndex(state, element, text);
  const keySource = [
    context.activeTab,
    uiModule,
    selector,
    text.slice(0, 120),
    tagName,
  ].join('|');

  return {
    key: `txt_${hashString(keySource)}`,
    tab: clean(context.activeTab),
    group: clean(context.activeGroup),
    uiModule,
    selector,
    elementLockId,
    textIndex,
    tagName,
    className: stableClasses.join(' '),
    label: buildElementLabel(element, text),
    text,
  };
}

function buildElementLabel(element, text) {
  const className = getStableClassList(element)[0];
  const prefix = className ? `.${className}` : element.tagName.toLowerCase();
  return `${prefix} / ${text.slice(0, 32)}`;
}

function resolveRecordElement(state, record, preferSelected = false) {
  if (preferSelected && isSelectedElementUsable(state, record)) {
    return state.selectedElement;
  }
  return locateRecordElement(state, record);
}

function isSelectedElementUsable(state, record) {
  const element = state.selectedElement;
  if (!element || !state.root.contains(element)) return false;
  if (record?.elementLockId && element.dataset.akbTextLockId === record.elementLockId) return true;
  const text = normalizeText(element.innerText || element.textContent);
  return Boolean(text && text === normalizeText(record?.text));
}

function locateRecordElement(state, record) {
  if (!record) return null;
  const text = normalizeText(record.text);
  if (record.elementLockId) {
    const locked = state.root.querySelector(`[${LOCK_ATTR}="${cssEscape(record.elementLockId, state.win)}"]`);
    if (locked) return locked;
  }
  try {
    const matches = [...state.root.querySelectorAll(record.selector)];
    const exactMatches = matches.filter((element) => normalizeText(element.innerText || element.textContent) === text);
    const exact = chooseByTextIndex(state, exactMatches, record);
    if (exact) return exact;
    const partial = matches.find((element) => {
      const current = normalizeText(element.innerText || element.textContent);
      return current && text && (current.includes(text.slice(0, 64)) || text.includes(current.slice(0, 64)));
    });
    if (partial) return partial;
    if (matches[0]) return matches[0];
  } catch (_error) {
    // Fall through to text search.
  }

  const indexed = findByTextIndex(state, record, text);
  if (indexed) return indexed;

  const candidates = collectTextCandidates(state.root);
  return candidates.find((element) => {
    const current = normalizeText(element.innerText || element.textContent);
    return current && text && (current === text || current.includes(text.slice(0, 64)) || text.includes(current.slice(0, 64)));
  }) ?? null;
}

function chooseByTextIndex(state, matches, record) {
  if (!matches.length) return null;
  if (matches.length === 1) return matches[0];
  const text = normalizeText(record?.text);
  const indexed = findByTextIndex(state, record, text);
  if (indexed && matches.includes(indexed)) return indexed;
  return matches[0];
}

function findByTextIndex(state, record, text = normalizeText(record?.text)) {
  if (!Number.isInteger(record?.textIndex) || !text) return null;
  const sameText = collectTextCandidates(state.root).filter((element) =>
    normalizeText(element.innerText || element.textContent) === text
  );
  return sameText[record.textIndex] ?? null;
}

function computeTextIndex(state, element, text) {
  const sameText = collectTextCandidates(state.root).filter((candidate) =>
    normalizeText(candidate.innerText || candidate.textContent) === text
  );
  return Math.max(0, sameText.indexOf(element));
}

function collectTextCandidates(root) {
  return [...root.querySelectorAll(ALL_TEXT_SELECTOR)].filter((element) => isTextCandidate(element, root));
}

function findTextElement(start, root) {
  let element = start?.nodeType === 1 ? start : start?.parentElement;
  while (element && element !== root) {
    if (isTextCandidate(element, root)) return element;
    element = element.parentElement;
  }
  return null;
}

function isTextCandidate(element, root) {
  if (!element?.matches?.(ALL_TEXT_SELECTOR)) return false;
  if (!root.contains(element)) return false;
  if (element.closest('[data-akb-text-editor]')) return false;
  if (element.closest('svg')) return false;
  const text = normalizeText(element.innerText || element.textContent);
  if (!text) return false;
  const tagName = element.tagName.toLowerCase();
  if (element.matches(TEXT_CONTAINER_SELECTOR)) {
    const directText = normalizeText([...element.childNodes]
      .filter((node) => node.nodeType === 3)
      .map((node) => node.textContent)
      .join(' '));
    return Boolean(directText && directText.length <= 180);
  }
  if (text.length > 220 && !['p', 'button', 'label'].includes(tagName)) return false;
  return true;
}

function buildCssPath(element, root, win) {
  const segments = [];
  let current = element;
  while (current && current !== root && current.nodeType === 1) {
    let segment = current.tagName.toLowerCase();
    getStableClassList(current).slice(0, 2).forEach((className) => {
      segment += `.${cssEscape(className, win)}`;
    });

    const parent = current.parentElement;
    if (parent) {
      const sameTagCount = [...parent.children].filter((child) => child.tagName === current.tagName).length;
      if (sameTagCount > 1) {
        const index = [...parent.children].indexOf(current) + 1;
        segment += `:nth-of-type(${index})`;
      }
    }

    segments.unshift(segment);
    current = current.parentElement;
  }
  return segments.join(' > ');
}

function getStableClassList(element) {
  return [...(element.classList ?? [])].filter((className) =>
    className &&
    !className.startsWith('akb-text-editor') &&
    !className.startsWith('ui-attention') &&
    !['is-active', 'is-alert', 'is-selected', 'is-open', 'hover-glow', 'apple-glass-3d', 'core-ui-text-main', 'core-ui-text-sec'].includes(className)
  );
}

function normalizeStyleValue(control, rawValue) {
  const cleanValue = clean(rawValue);
  if (!cleanValue) return '';
  const numeric = Number(cleanValue);
  if (!Number.isFinite(numeric)) return '';
  if (!control.unit) return String(Number(numeric.toFixed(3)));
  return `${Number(numeric.toFixed(3))}${control.unit}`;
}

function stripUnit(value) {
  const text = clean(value);
  if (!text) return '';
  const match = text.match(/^-?\d+(?:\.\d+)?/);
  return match ? match[0] : '';
}

function parseTranslate(value) {
  const text = clean(value);
  if (!text || text === 'none') return { x: '0px', y: '0px' };
  const parts = text.split(/\s+/);
  return {
    x: parts[0] || '0px',
    y: parts[1] || '0px',
  };
}

function readContext(state) {
  try {
    return state.getContext() ?? {};
  } catch (_error) {
    return {};
  }
}

function isDirtyRecord(record) {
  return record?.highlight === true ||
    Boolean(clean(record?.note)) ||
    Object.values(record?.styles ?? {}).some((value) => clean(value));
}

function hasStyleOverrides(record) {
  return Object.values(record?.styles ?? {}).some((value) => clean(value));
}

function loadRecords(win) {
  try {
    const parsed = JSON.parse(win.localStorage?.getItem(STORAGE_KEY) || '{}');
    return parsed && typeof parsed.records === 'object' ? parsed.records : {};
  } catch (_error) {
    return {};
  }
}

function saveRecords(state) {
  const records = Object.fromEntries(
    Object.entries(state.records).filter(([, record]) => isDirtyRecord(record))
  );
  try {
    state.win.localStorage?.setItem(STORAGE_KEY, JSON.stringify({
      version: TEXT_ADJUSTMENT_EDITOR_VERSION,
      updatedAt: new Date().toISOString(),
      records,
    }));
  } catch (_error) {
    // Local storage is best-effort; the visible report still works.
  }
}

function normalizeText(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function clean(value) {
  return String(value ?? '').trim();
}

function cssEscape(value, win) {
  if (win.CSS?.escape) return win.CSS.escape(value);
  return String(value).replace(/[^a-zA-Z0-9_-]/g, (character) => `\\${character}`);
}

function hashString(value) {
  let hash = 5381;
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash << 5) + hash) ^ value.charCodeAt(index);
  }
  return (hash >>> 0).toString(36);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttribute(value) {
  return escapeHtml(value).replace(/`/g, '&#96;');
}

export default {
  TEXT_ADJUSTMENT_EDITOR_VERSION,
  ensureTextAdjustmentEditorStyles,
  mountTextAdjustmentEditor,
};
