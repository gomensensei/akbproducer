(() => {
  const props = globalThis.akbTheaterProps;
  const assets = './assets/theater-props/';
  const byId = id => document.getElementById(id);
  // A state describes what is currently visible and what the next touch does.
  // Positions and sizes refer to percentages of the particular painted counter.
  const scenes = {
    foyer: {title: '物販櫃枱', time: '17:30', cue: '整理開場樣辦', layout: {
      towel: [26, 76, 41, 21, -7], tshirt: [25, 46, 32, 33, -7],
      standee: [53, 44, 15, 35, 1], photo: [61, 75, 17, 25, 8],
      penlight: [83, 58, 22, 38, 4],
    }},
    backstage: {title: '後台工作桌', time: '17:40', cue: '場務最後核對', layout: {
      newspaper: [26, 62, 33, 44, -5], phone: [53, 46, 16, 29, 2],
      ticket: [56, 79, 29, 19, -8], setlist: [82, 57, 24, 44, 4],
    }},
    event: {title: '活動會場', time: '11:30', cue: '握手會第 2 部集合前', layout: {
      uchiwa: [12, 62, 18, 29, -12], portraitTee: [37, 65, 27, 33, -4],
      slogan: [60, 63, 15, 33, 8], badge: [81, 56, 12, 18, -6],
      handshake: [84, 79, 13, 21, 9],
    }},
    lobby: {title: '劇場大堂', time: '17:45', cue: '觀眾開始入場', layout: {
      letter: [36, 74, 23, 19, -7], frame: [20, 48, 17, 36, -2],
      silverLight: [60, 59, 14, 35, 13], theaterPass: [80, 66, 17, 28, 6],
    }},
  };

  const indices = new Map();
  const lastSelected = new Map();
  const table = byId('tabletop');
  const feedback = byId('feedback');
  const soundButton = byId('sound');
  const player = new Audio();
  let audible = true;
  try { audible = localStorage.getItem('akbp.theaterProps.muted') !== 'yes'; } catch {}
  let currentScene, selected;
  const current = key => props[key].states[indices.get(key) || 0];

  function syncSoundButton() {
    soundButton.setAttribute('aria-pressed', String(audible));
    byId('sound-text').textContent = audible ? '音效開啟' : '音效關閉';
  }
  function playSound(name) {
    player.pause();
    if (!audible) return;
    player.src = assets + 'sfx/' + name + '.wav';
    player.volume = 0.82;
    player.preservesPitch = false;
    player.playbackRate = 0.98 + Math.random() * 0.04;
    player.play().catch(error => {
      if (error.name !== 'AbortError' && audible) byId('sound-text').textContent = '音效未能播放';
    });
  }
  soundButton.addEventListener('click', () => {
    audible = !audible;
    try { localStorage.setItem('akbp.theaterProps.muted', audible ? 'no' : 'yes'); } catch {}
    syncSoundButton();
    playSound('switch-click');
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) player.pause(); });

  function buildArt(key) {
    const {image, treatment} = current(key);
    const holder = document.createElement('span');
    holder.className = 'prop-art';
    const picture = document.createElement('img');
    picture.src = assets + 'sprites/' + image + '.png';
    picture.alt = '';
    picture.draggable = false;
    holder.append(picture);
    if (treatment === 'rose' || treatment === 'posted') holder.classList.add(treatment);
    else if (treatment) {
      const stamp = document.createElement('b');
      stamp.className = 'pass-stamp';
      stamp.textContent = treatment;
      holder.append(stamp);
    }
    return holder;
  }
  function drawProp(button) {
    const key = button.dataset.prop;
    const label = document.createElement('span');
    label.className = 'prop-label';
    label.textContent = props[key].title;
    button.setAttribute('aria-label', props[key].title + '，' + current(key).action);
    button.replaceChildren(buildArt(key), label);
    button.classList.toggle('selected', key === selected);
    button.classList.toggle('mailed', current(key).treatment === 'posted');
  }
  function drawNote() {
    const prop = props[selected], visible = current(selected);
    byId('close-up').replaceChildren(buildArt(selected));
    byId('material').textContent = prop.material;
    byId('item-title').textContent = prop.title;
    byId('item-note').textContent = visible.note;
    byId('action-text').textContent = visible.action;
  }

  const gestures = {
    swish: ['scaleX(.75) rotate(-7deg)', 'scaleX(1.04) rotate(2deg)', 'none'],
    fold: ['scaleY(.78) rotate(4deg)', 'scaleY(1.02)', 'none'],
    flip: ['perspective(500px) rotateY(78deg)', 'perspective(500px) rotateY(-8deg)', 'none'],
    rock: ['rotate(-10deg)', 'rotate(6deg)', 'none'],
    leaf: ['perspective(400px) rotateX(27deg) rotate(-5deg)', 'rotate(2deg)', 'none'],
    buzz: ['translateX(-3px)', 'translateX(3px)', 'translateX(-2px)', 'none'],
    mark: ['scale(1.06)', 'scale(.97)', 'none'],
  };
  function act(key) {
    const before = current(key);
    const oldIndex = indices.get(key) || 0;
    const next = key === 'badge'
      ? (oldIndex === 0 ? 1 + Math.floor(Math.random() * 2) : 0)
      : (oldIndex + 1) % props[key].states.length;
    indices.set(key, next);
    selected = key;
    lastSelected.set(currentScene, key);
    const button = table.querySelector('[data-prop="' + key + '"]');
    table.querySelector('.selected')?.classList.remove('selected');
    drawProp(button);
    drawNote();
    playSound(before.sound);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (const art of [button.firstElementChild, byId('close-up').firstElementChild]) {
        art.animate(gestures[props[key].motion].map(transform => ({transform})),
          {duration: 360, easing: 'ease-out'});
      }
    }
    feedback.textContent = props[key].title + '。' + current(key).note;
  }
  table.addEventListener('click', event => {
    const target = event.target.closest('[data-prop]');
    if (target) act(target.dataset.prop);
  });
  byId('action').addEventListener('click', () => act(selected));

  function openScene() {
    const hash = location.hash.slice(1);
    const nextScene = Object.hasOwn(scenes, hash) ? hash : 'foyer';
    if (nextScene === currentScene) return;
    currentScene = nextScene;
    const scene = scenes[currentScene];
    selected = lastSelected.get(currentScene) || Object.keys(scene.layout)[0];
    player.pause();
    document.title = scene.title + ' · 劇場道具室';
    byId('scene-time').textContent = scene.time;
    byId('scene-cue').textContent = scene.cue;
    byId('scene-title').textContent = scene.title;
    for (const link of document.querySelectorAll('nav a')) {
      if (link.hash === '#' + currentScene) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    table.style.backgroundImage = 'url("' + assets + 'scenes/' + currentScene + '.webp")';
    table.dataset.scene = currentScene;
    const items = document.createDocumentFragment();
    for (const [key, [x, y, width, height, tilt]] of Object.entries(scene.layout)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'table-prop';
      button.dataset.prop = key;
      Object.assign(button.style, {left: x + '%', top: y + '%', width: width + '%', height: height + '%'});
      button.style.setProperty('--tilt', tilt + 'deg');
      drawProp(button);
      items.append(button);
    }
    table.replaceChildren(items);
    drawNote();
    feedback.textContent = scene.title + '。' + scene.cue;
  }
  window.addEventListener('hashchange', openScene);
  syncSoundButton();
  openScene();
})();
