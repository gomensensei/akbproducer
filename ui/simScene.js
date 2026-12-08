const STYLE_ID = 'akb-sim-scene-css';

export function ensureSimSceneStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing) return existing;

  const link = documentRef.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./simScene.css', import.meta.url).href;
  documentRef.head.appendChild(link);
  return link;
}

export function renderSimScene(options = {}) {
  const kind = clean(options.kind || 'stage');
  const label = clean(options.label || '模擬動畫');
  if (kind === 'loading') {
    return `
      <div class="sim-scene sim-scene--loading" data-scene-kind="loading">
        <span class="sim-scene__label">${escapeHtml(label)}</span>
        <div class="sim-scene__canvas">
          <div class="sim-scene__curtain"></div>
          <div class="sim-scene__loader"></div>
        </div>
      </div>
    `;
  }

  if (kind === 'goods') {
    return `
      <div class="sim-scene sim-scene--goods" data-scene-kind="goods">
        <span class="sim-scene__label">${escapeHtml(label)}</span>
        <div class="sim-scene__lights"></div>
        <div class="sim-scene__canvas">
          <div class="sim-scene__table"></div>
          <div class="sim-scene__hosts">
            <span class="sim-scene__host"></span>
            <span class="sim-scene__host"></span>
            <span class="sim-scene__host"></span>
          </div>
          <div class="sim-scene__items">
            <span class="sim-scene__item"></span>
            <span class="sim-scene__item"></span>
            <span class="sim-scene__item"></span>
            <span class="sim-scene__item"></span>
          </div>
        </div>
      </div>
    `;
  }

  if (kind === 'jobs') {
    return `
      <div class="sim-scene sim-scene--jobs" data-scene-kind="jobs">
        <span class="sim-scene__label">${escapeHtml(label)}</span>
        <div class="sim-scene__lights"></div>
        <div class="sim-scene__canvas">
          <div class="sim-scene__table"></div>
          <div class="sim-scene__screen"></div>
          <div class="sim-scene__camera"></div>
          <div class="sim-scene__hosts">
            <span class="sim-scene__host"></span>
            <span class="sim-scene__host"></span>
            <span class="sim-scene__host"></span>
          </div>
        </div>
      </div>
    `;
  }

  if (kind === 'handshake') {
    return `
      <div class="sim-scene sim-scene--handshake" data-scene-kind="handshake">
        <span class="sim-scene__label">${escapeHtml(label)}</span>
        <div class="sim-scene__lights"></div>
        <div class="sim-scene__canvas">
          <div class="sim-scene__lane"></div>
          <div class="sim-scene__lanes">
            ${[0, 1, 2].map(() => `
              <div class="sim-scene__lane-stack">
                <span class="sim-scene__performer"></span>
                <span class="sim-scene__guest"></span>
                <span class="sim-scene__guest"></span>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  return `
    <div class="sim-scene sim-scene--stage" data-scene-kind="stage">
      <span class="sim-scene__label">${escapeHtml(label)}</span>
      <div class="sim-scene__lights"></div>
      <div class="sim-scene__canvas">
        <div class="sim-scene__stage"></div>
        <div class="sim-scene__performers">
          <span class="sim-scene__performer"></span>
          <span class="sim-scene__performer"></span>
          <span class="sim-scene__performer"></span>
          <span class="sim-scene__performer"></span>
        </div>
        <div class="sim-scene__crowd"></div>
      </div>
    </div>
  `;
}

function clean(value) {
  return String(value ?? '').trim();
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
  ensureSimSceneStyles,
  renderSimScene,
};
