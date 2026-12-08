const STYLE_ID = 'akb-core-theme-css';
const CORE_THEME_VERSION = '0.3.1-final-sweep';
const ENHANCER_KEY = '__akbCoreUiEnhancer';
const RIPPLE_KEY = '__akbCoreRippleBound';
const OBSERVER_KEY = '__akbCoreUiObserver';

const SURFACE_PATTERNS = [
  /__brand$/,
  /__status$/,
  /__pane$/,
  /__notice$/,
  /__metric$/,
  /__topbar$/,
  /__sidebar$/,
  /__hero$/,
  /__rail$/,
  /__detail$/,
  /__panel$/,
  /__toolbar$/,
  /__brief$/,
  /__queue$/,
  /__selection$/,
  /__entry-card$/,
  /__summary-card$/,
  /__trace-panel$/,
  /__trace-step$/,
  /__recommend-card$/,
  /__event-card$/,
  /__incident-card$/,
  /__timeline-panel$/,
  /__detail-card$/,
  /__log-card$/,
  /__quick-card$/,
  /__mail-item$/,
  /__view-button$/,
  /__campaign-card$/,
  /__week-cell$/,
  /__milestone-card$/,
  /__summary$/,
  /__controls$/,
  /__grid-panel$/,
  /__browser-panel$/,
  /__footer$/,
  /__ops-shell$/,
  /__member-card$/,
  /__stat$/,
  /__empty$/,
];

const BUTTON_PATTERNS = [
  /__button$/,
  /__action$/,
  /__chip$/,
  /__tag$/,
  /__badge$/,
  /__pill$/,
];

const INTERACTIVE_CARD_PATTERNS = [
  /__.*card$/,
  /__.*item$/,
  /__.*entry$/,
  /__.*hitbox$/,
  /__slot$/,
  /member-mini-card$/,
];

const FORM_PATTERNS = [
  /__input$/,
  /__select$/,
];

const MAIN_TEXT_PATTERNS = [
  /__title$/,
  /__name$/,
  /__section-title$/,
  /__mail-title$/,
  /__pane-header$/,
  /__metric-value$/,
  /__stat-value$/,
  /__summary-card-value$/,
];

const SECONDARY_TEXT_PATTERNS = [
  /__copy$/,
  /__subtitle$/,
  /__note$/,
  /__meta$/,
  /__message$/,
  /__eyebrow$/,
  /__label$/,
  /__metric-label$/,
  /__stat-label$/,
  /__kicker$/,
];

const GLITCH_SELECTORS = [];

export function ensureCoreThemeStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing) return existing;

  const link = documentRef.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = new URL(`./coreTheme.css?v=${CORE_THEME_VERSION}`, import.meta.url).href;
  documentRef.head.appendChild(link);
  return link;
}

export function mountCoreExperience(documentRef = globalThis.document, root = documentRef?.body) {
  if (!documentRef?.body) return null;
  ensureCoreThemeStyles(documentRef);
  documentRef.body.classList.add('native-feel');
  bindGlobalRipple(documentRef);
  refreshCoreExperience(root ?? documentRef.body);

  if (documentRef[OBSERVER_KEY]) return documentRef[OBSERVER_KEY];
  const observer = new (documentRef.defaultView?.MutationObserver ?? MutationObserver)((records) => {
    records.forEach((record) => {
      record.addedNodes.forEach((node) => {
        if (node?.nodeType === 1) {
          refreshCoreExperience(node);
        }
      });
    });
  });
  observer.observe(root ?? documentRef.body, {
    childList: true,
    subtree: true,
  });
  documentRef[OBSERVER_KEY] = observer;
  return observer;
}

export function refreshCoreExperience(root = globalThis.document) {
  const container = root?.querySelectorAll ? root : root?.ownerDocument ?? globalThis.document;
  if (!container?.querySelectorAll) return;

  enhanceSurfaces(container);
  enhanceButtons(container);
  enhanceForms(container);
  enhanceTypography(container);
  enhanceGlitchTitles(container);
  enhanceFloaters(container);
  initSpatialGlass(container);
}

export function triggerScreenShake(duration = 400, documentRef = globalThis.document) {
  if (!documentRef?.body) return;
  documentRef.body.classList.add('screen-shake');
  const oldBackground = documentRef.body.style.background;
  documentRef.body.style.background = 'linear-gradient(135deg, rgba(255, 253, 247, 0.96), rgba(244, 192, 95, 0.22))';
  setTimeout(() => {
    documentRef.body.classList.remove('screen-shake');
    documentRef.body.style.background = oldBackground;
  }, duration);
}

function bindGlobalRipple(documentRef) {
  if (documentRef[RIPPLE_KEY]) return;
  const handler = (x, y) => createGlobalRipple(documentRef, x, y);
  documentRef.addEventListener('mousedown', (event) => handler(event.clientX, event.clientY));
  documentRef.addEventListener('touchstart', (event) => {
    const point = event.touches?.[0];
    if (point) handler(point.clientX, point.clientY);
  }, { passive: true });
  documentRef[RIPPLE_KEY] = true;
}

function createGlobalRipple(documentRef, x, y) {
  const ripple = documentRef.createElement('div');
  ripple.className = 'global-ripple';
  ripple.style.left = `${x}px`;
  ripple.style.top = `${y}px`;
  ripple.style.width = '28px';
  ripple.style.height = '28px';
  ripple.style.marginLeft = '-14px';
  ripple.style.marginTop = '-14px';
  documentRef.body.appendChild(ripple);
  setTimeout(() => ripple.remove(), 720);
}

function enhanceSurfaces(root) {
  root.querySelectorAll('*').forEach((element) => {
    if (shouldSkipElement(element)) return;
    const classNames = [...element.classList];
    if (!classNames.some((name) => SURFACE_PATTERNS.some((pattern) => pattern.test(name)))) return;
    if (element.parentElement?.closest?.('.apple-glass-3d')) {
      element.classList.add('core-ui-nested-surface');
      return;
    }
    element.classList.add('apple-glass-3d');
    if (!classNames.some((name) => /__empty$/.test(name))) {
      element.classList.add('hover-glow');
    }
  });
}

function enhanceButtons(root) {
  root.querySelectorAll('button').forEach((button) => {
    if (shouldSkipElement(button)) return;
    const classNames = [...button.classList];
    if (classNames.some((name) => INTERACTIVE_CARD_PATTERNS.some((pattern) => pattern.test(name)))) {
      button.classList.add('core-ui-card-button');
      button.classList.remove('core-ui-button');
      return;
    }
    if (
      classNames.length === 0 ||
      classNames.some((name) => BUTTON_PATTERNS.some((pattern) => pattern.test(name))) ||
      button.closest('.phrase3-shell__nav')
    ) {
      button.classList.add('core-ui-button');
    }
  });
}

function enhanceForms(root) {
  root.querySelectorAll('input, select, textarea').forEach((field) => {
    if (shouldSkipElement(field)) return;
    const classNames = [...field.classList];
    if (
      classNames.length === 0 ||
      classNames.some((name) => FORM_PATTERNS.some((pattern) => pattern.test(name)))
    ) {
      field.classList.add('core-ui-form');
    }
  });
}

function enhanceTypography(root) {
  root.querySelectorAll('h1, h2, h3, h4, strong, p, span, label').forEach((element) => {
    if (shouldSkipElement(element)) return;
    const classNames = [...element.classList];
    const text = element.textContent?.trim();
    if (!text) return;

    if (
      /^H[1-4]$/.test(element.tagName) ||
      classNames.some((name) => MAIN_TEXT_PATTERNS.some((pattern) => pattern.test(name)))
    ) {
      element.classList.add('core-ui-text-main');
      return;
    }

    if (
      element.tagName === 'P' ||
      classNames.some((name) => SECONDARY_TEXT_PATTERNS.some((pattern) => pattern.test(name)))
    ) {
      element.classList.add('core-ui-text-sec');
    }
  });
}

function enhanceGlitchTitles(root) {
  GLITCH_SELECTORS.forEach((selector) => {
    root.querySelectorAll(selector).forEach((element) => {
      if (shouldSkipElement(element)) return;
      const text = element.textContent?.trim();
      if (!text) return;
      element.classList.add('glitch-text');
      if (!element.dataset.text) {
        element.dataset.text = text;
      }
    });
  });
}

function enhanceFloaters(root) {
  root.querySelectorAll('.sim-scene, .phrase3-shell__status, .phrase3-shell__notice').forEach((element) => {
    if (shouldSkipElement(element)) return;
    element.classList.remove('float-anim');
    element.classList.add('core-ui-still');
  });
}

function initSpatialGlass(root) {
  root.querySelectorAll('.apple-glass-3d').forEach((card) => {
    if (card.dataset.coreGlassBound === 'true') return;
    card.dataset.coreGlassBound = 'true';
    card.classList.add('core-ui-still');

    card.addEventListener('mousemove', (event) => {
      if (card.matches('.core-ui-still, .member-directory-list-shell, .member-directory-detail-shell')) return;
      const rect = card.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      const centerX = rect.width / 2;
      const centerY = rect.height / 2;
      const rotateX = ((y - centerY) / Math.max(centerY, 1)) * -0.35;
      const rotateY = ((x - centerX) / Math.max(centerX, 1)) * 0.35;
      card.style.setProperty('--rx', `${rotateX}deg`);
      card.style.setProperty('--ry', `${rotateY}deg`);
    });

    card.addEventListener('mouseleave', () => {
      card.style.setProperty('--rx', '0deg');
      card.style.setProperty('--ry', '0deg');
      card.style.transition = 'transform 0.5s cubic-bezier(0.2, 0.8, 0.2, 1)';
    });

    card.addEventListener('mouseenter', () => {
      card.style.transition = 'transform 0.1s ease-out';
    });
  });
}

function shouldSkipElement(element) {
  if (!element?.classList) return true;
  if (element.closest('.member-stat-card, .member-mini-card, .personality-panel')) return true;
  return false;
}

export default {
  ensureCoreThemeStyles,
  mountCoreExperience,
  refreshCoreExperience,
  triggerScreenShake,
};
