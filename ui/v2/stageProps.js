import '../theater-props/catalog.js';
const props = globalThis.akbTheaterProps;

export function createStageProps() {
  const positions = new Map();
  const audio = new Audio();
  audio.volume = 0.35;
  const storageKey = 'akbp.theaterProps.muted';
  let muted = false;
  try { muted = localStorage.getItem(storageKey) === 'yes'; } catch {}
  function play(sound) {
    if (muted || !sound) return;
    audio.src = './assets/theater-props/sfx/' + sound + '.wav';
    audio.play().catch(() => {});
    return audio;
  }
  function item(key) {
    const prop = props[key];
    const current = prop.states[positions.get(key) ?? 0];
    const stamp = current.treatment && !['rose','posted'].includes(current.treatment) ? current.treatment : '';
    return `<button class="v2-sample" type="button" data-v2-action="touch-prop" data-prop="${key}" data-treatment="${current.treatment}">
      <img loading="lazy" alt="" src="./assets/theater-props/sprites/${current.image}.png">
      <span><strong>${prop.title}</strong><em>${stamp}</em><small>${current.action}</small></span></button>`;
  }
  return {
    play,
    soundButton() {
      return `<button type="button" class="v2-sound" data-v2-action="toggle-sound" aria-label="互動音效" aria-pressed="${!muted}">音效${muted ? '關' : '開'}</button>`;
    },
    toggle(button) {
      muted = !muted;
      audio.pause();
      try { localStorage.setItem(storageKey, muted ? 'yes' : 'no'); } catch {}
      button.textContent = muted ? '音效關' : '音效開';
      button.setAttribute('aria-pressed', String(!muted));
      play('switch-click');
    },
    shelf(keys, title) {
      const samples = keys.slice(0,3).map(key => `<img alt="" loading="lazy" src="./assets/theater-props/sprites/${props[key].states[0].image}.png">`).join('');
      return `<details class="v2-details v2-samples"><summary><span>${title}</span><span class="v2-sample-tray" aria-hidden="true">${samples}</span></summary>
        <div>${keys.map(item).join('')}</div><p role="status"></p></details>`;
    },
    touch(button) {
      const key = button.dataset.prop;
      const states = props[key].states;
      const i = positions.get(key) ?? 0;
      play(states[i].sound);
      const next = key === 'badge' ? (i === 0 ? 1 + Math.floor(Math.random() * 2) : 0) : (i + 1) % states.length;
      positions.set(key, next);
      const shelf = button.closest('.v2-samples');
      button.outerHTML = item(key);
      shelf.querySelector('[role=status]').textContent = states[next].note;
      shelf.querySelector(`[data-prop="${key}"]`).focus({preventScroll:true});
    },
  };
}

export function sceneImage(file, alt) {
  const base = './assets/scene-illustrations/';
  const image = `<img class="v2-location-art" src="${base + file}" alt="${alt}">`;
  if (!file.startsWith('thumbs/')) return image;
  const original = file.replace('thumbs/', 'flat/').replace('.webp', '.png');
  return `<picture><source media="(min-width: 700px)" srcset="${base + original}">${image}</picture>`;
}
