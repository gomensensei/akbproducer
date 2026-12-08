function journalButton(label, action, style = 'v2-secondary-button') {
  return `<button type="button" class="${style}" data-v2-action="${action}">${label}</button>`;
}

export function careerJournalEntry(review, escape) {
  if (!review) return '';
  const work = review.works.find(item => item.id === review.selectedWorkId);
  return `<article class="v2-career-entry">
    <img src="./assets/theater-props/sprites/setlist-checked.png" alt="">
    <div><h2>製作人任期回顧</h2><p>${escape(review.title)} · 第 ${escape(review.week)} 週</p>
    ${work ? `<p>你揀嘅代表作《${escape(work.title)}》</p>` : ''}
    ${journalButton('重溫任期回顧','open-career-review')}</div></article>`;
}

function chapter(story, label, section, escape, replayLink) {
  if (!story) return '';
  return `<section class="v2-career-chapter" data-career-${section}>
    <p class="v2-career-label">${label}</p><h2>${escape(story.title)}</h2>
    <p>${escape(story.text)}</p>
    ${story.events?.length ? `<ol class="v2-career-timeline">${story.events.map(event =>
      `<li><strong>第 ${escape(event.week)} 週</strong><span>${escape(event.text)}</span></li>`).join('')}</ol>` : ''}
    ${story.replay ? replayLink(story.replay) : ''}
  </section>`;
}

function workDate(work) {
  return [Number.isFinite(work.week) ? '第 ' + work.week + ' 週' : '', work.date].filter(Boolean).join(' · ');
}

function workDetail(work, escape) {
  const cast = work.cast.map(member => member.name).filter(Boolean);
  return `<div class="v2-career-work">
    <p class="v2-career-label">${escape([work.kind === 'single' ? '發行單曲' : '劇場公演', workDate(work)].filter(Boolean).join(' · '))}</p>
    <h3>《${escape(work.title)}》</h3>
    ${work.centerName ? `<p>C 位 · ${escape(work.centerName)}</p>` : ''}
    ${work.detail ? `<p>${escape(work.detail)}</p>` : ''}
    ${cast.length ? `<p class="v2-career-cast"><strong>${work.kind === 'single' ? '選拔' : '出演'}</strong> · ${escape(cast.join('、'))}</p>` : ''}
  </div>`;
}

function options(works, selectedId, escape) {
  return '<option value="">揀一場公演或一張單曲</option>' + ['single','live'].map(kind => {
    const group = works.filter(item => item.kind === kind);
    if (!group.length) return '';
    return `<optgroup label="${kind === 'single' ? '已發行單曲' : '已舉行公演'}">${group.map(item =>
      `<option value="${escape(item.id)}" ${item.id === selectedId ? 'selected' : ''}>${escape([workDate(item), item.title].filter(Boolean).join(' · '))}</option>`).join('')}</optgroup>`;
  }).join('');
}

function representative(review, escape) {
  const selected = review.works.find(item => item.id === review.selectedWorkId);
  return `<section class="v2-career-chapter" data-career-representative>
    <h2>我嘅代表作</h2><div data-career-selected>${selected ? workDetail(selected,escape) : ''}</div>
    ${review.works.length ? `<details class="v2-career-editor" ${selected ? '' : 'open'}>
      <summary>${selected ? '更換代表作' : '揀一份作品留喺手帳'}</summary>
      <form>
        <label>搵返嗰一場<input type="search" data-career-search placeholder="作品名、成員名、週數或日期"></label>
        <label>作品<select data-career-work>${options(review.works, review.selectedWorkId, escape)}</select></label>
        <p data-career-matches></p>
        <div data-career-preview></div>
        <button type="submit" class="v2-primary-button" data-v2-action="save-career-work" disabled>收錄為代表作</button>
      </form></details>` : '<p>手帳暫時冇記低已完成嘅公演或已發行嘅單曲。</p>'}
    <p role="status" aria-live="polite" data-career-save-status></p>
  </section>`;
}

export function renderCareerReview(review, escape, showReport, replayLink) {
  const art = review.mode === 'hardcore' && review.outcome === 'win'
    ? '18-theater-penlights' : '35-theater-spotlight';
  return `<article class="v2-career-review" data-career-review aria-labelledby="career-review-title">
    <header class="v2-career-cover">
      <img src="./assets/scene-illustrations/thumbs/${art}.webp" alt="">
      <div><p class="v2-career-label">製作人任期回顧 · ${escape(review.producerName)}</p>
      <h1 tabindex="-1" id="career-review-title" data-career-outcome>${escape(review.title)}</h1>
      <p>${review.mode === 'hardcore' ? '52 週東京巨蛋挑戰' : '156 週休閒任期'} · 第 ${escape(review.week)} 週 · ${escape(review.date)}</p></div>
    </header>
    <p class="v2-career-summary">${escape(review.summary)}</p>
    ${chapter(review.development, '你帶起嘅成員', 'development', escape, replayLink)}
    ${representative(review, escape)}
    ${chapter(review.legacy, '留畀下一代', 'legacy', escape, replayLink)}
    <footer>${journalButton('返回製作人手帳','close-career-review','v2-primary-button')}
    ${showReport ? journalButton('查看最後一週週報','career-week-report') : ''}</footer>
  </article>`;
}

export function bindCareerPicker(panel, review, chooseWork, escape) {
  const form = panel.querySelector('form');
  if (!form) return;
  const select = form.querySelector('[data-career-work]');
  const search = form.querySelector('[data-career-search]');
  const button = form.querySelector('button');
  const status = panel.querySelector('[data-career-save-status]');
  const preview = form.querySelector('[data-career-preview]');
  let selectedId = review.selectedWorkId;
  function updatePreview() {
    const work = review.works.find(item => item.id === select.value);
    button.disabled = !work || work.id === selectedId;
    preview.innerHTML = work && work.id !== selectedId ? workDetail(work, escape) : '';
    status.textContent = '';
  }
  search.addEventListener('input', () => {
    const normalize = text => String(text).normalize('NFKC').toLowerCase().replace(/\s/g, '');
    const query = normalize(search.value);
    const works = query ? review.works.filter(item => normalize(
      `第${item.week}週 ${item.date} ${item.title} ${item.cast.map(m=>m.name).join(' ')}`
    ).includes(query)) : review.works;
    select.innerHTML = options(works, select.value, escape);
    form.querySelector('[data-career-matches]').textContent = query ? `搵到 ${works.length} 份作品` : '';
    updatePreview();
  });
  select.addEventListener('change', updatePreview);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    const id = select.value;
    button.disabled = select.disabled = search.disabled = true;
    status.textContent = '儲存代表作中…';
    try {
      const saved = await chooseWork(id);
      if (!panel.isConnected) return;
      const work = saved.works.find(item => item.id === saved.selectedWorkId);
      selectedId = work.id;
      panel.querySelector('[data-career-selected]').innerHTML = workDetail(work, escape);
      preview.replaceChildren();
      const details = form.closest('details');
      const summary = details.querySelector('summary');
      summary.textContent = '更換代表作';
      details.open = false;
      summary.focus();
      status.textContent = `《${work.title}》已經收錄喺製作人手帳。`;
    } catch (error) {
      if (!panel.isConnected) return;
      button.disabled = false;
      status.textContent = error?.message || '未能儲存代表作，請再試一次。';
    } finally {
      select.disabled = search.disabled = false;
    }
  });
}
