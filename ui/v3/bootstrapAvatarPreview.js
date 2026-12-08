import { createAvatarPrototype } from './avatarPrototype.js';
import { createAvatarStudio } from './avatarStudio.js';

const target = document.querySelector('[data-avatar-preview-root]');

try {
  if (!target) throw new Error('Missing V3 avatar preview root.');
  if(new URLSearchParams(location.search).get('legacy')==='1') {
    globalThis.akbAvatarPrototypeV3 = createAvatarPrototype({target});
  } else {
    globalThis.akbAvatarStudio = await createAvatarStudio(target);
  }
} catch (error) {
  console.error('[AKB Producer V3 Avatar Preview] bootstrap failed', error);
  if (target) {
    target.innerHTML = '<p role="alert" style="padding:2rem;font:700 1rem/1.5 system-ui,sans-serif;color:#7a3446">V3 avatar preview 暫時未能載入。</p>';
  }
}
