const units = {funds:'日圓', coreFans:'人', fanTrust:'/100', squadPower:'/20', stageSkills:'/20'};
const integers = new Intl.NumberFormat('zh-HK', {maximumFractionDigits:0});
const decimals = new Intl.NumberFormat('zh-HK', {minimumFractionDigits:2, maximumFractionDigits:2});
const precise = new Intl.NumberFormat('zh-HK', {maximumFractionDigits:15});

function format(key, value) {
  if (!Number.isFinite(value)) return '—';
  return (key === 'funds' || key === 'coreFans' || key === 'weeks' ? integers : decimals).format(value);
}

export function formatDomeValue(metric) {
  const {key, value, target} = metric;
  // Preserve the side of the threshold even in an older save with fractional trust.
  if (key === 'fanTrust' && Number.isFinite(value) && value !== target && Math.round(value * 100) / 100 === target) {
    return precise.format(value);
  }
  return format(key, value);
}

function metricSummary(metric, lineup) {
  if (metric.met) return '已達標';
  if (!Number.isFinite(metric.value)) {
    const missing = Math.max(0, 16 - (lineup?.members?.length || 0));
    return missing ? '選拔尚欠 ' + missing + ' 人' : '仍有成員缺少能力紀錄';
  }
  const step = metric.key === 'coreFans' || metric.key === 'funds' ? 1 : 0.01;
  const difference = metric.target - metric.value;
  const gap = metric.comparison === '>' ? (Math.floor(difference / step + 1e-9) + 1) * step : difference;
  const unit = units[metric.key] || '';
  return '尚欠 ' + format(metric.key, Math.max(step, gap)) + (unit.startsWith('/') ? ' 分' : ' ' + unit);
}

function addCounter(counters, number, key, start, end, finalText = format(key, end)) {
  number.textContent = finalText;
  if (Number.isFinite(end) && start !== end) {
    counters.push({key, start, end, finalText, number});
  }
}

function metricRow(doc, metric, previous, lineup, counters) {
  const row = doc.createElement('li');
  row.dataset.domeMetric = metric.key;
  row.className = 'dome-stat' + (metric.met ? ' is-met' : '');
  row.innerHTML = `<div class="dome-stat-heading"><h3></h3><span data-dome-gap></span></div>
    <div class="dome-figure" aria-hidden="true"><strong data-dome-value></strong><small></small></div>
    <span class="dome-sr-only" data-dome-readable></span>
    <div class="dome-stat-foot"><span data-dome-target></span><span data-dome-change></span></div>`;
  const get = selector => row.querySelector(selector);
  get('h3').textContent = metric.label;
  addCounter(counters, get('[data-dome-value]'), metric.key, previous?.value, metric.value, formatDomeValue(metric));
  get('[data-dome-gap]').textContent = metricSummary(metric, lineup);
  const unit = units[metric.key] || '';
  const unitSuffix = unit.startsWith('/') ? unit : ' ' + unit;
  const goalText = (metric.comparison === '>' ? '高於 ' : '至少 ') + format(metric.key, metric.target) + unitSuffix;
  get('[data-dome-target]').textContent = '目標 ' + goalText;
  get('[data-dome-readable]').textContent = Number.isFinite(metric.value)
    ? '目前 ' + formatDomeValue(metric) + unitSuffix : '未有完整數據';
  get('.dome-figure small').textContent = unit;
  if (Number.isFinite(previous?.value) && Number.isFinite(metric.value)) {
    const delta = Math.round((metric.value - previous.value) * 100) / 100;
    get('[data-dome-change]').textContent = delta === 0 ? '較上期持平' : '較上期 ' +
      (delta > 0 ? '+' : '−') + format(metric.key, Math.abs(delta));
  } else if (previous && !Number.isFinite(previous.value) && Number.isFinite(metric.value)) {
    get('[data-dome-change]').textContent = '本期首次有完整數據';
  }
  if (metric.components?.length) {
    const breakdown = doc.createElement('p');
    breakdown.className = 'dome-components';
    for (const part of metric.components) {
      const item = doc.createElement('span');
      item.dataset.domeComponent = part.key;
      const number = doc.createElement('b');
      number.dataset.domeComponentValue = '';
      number.setAttribute('aria-hidden','true');
      const readable = doc.createElement('span');
      readable.className = 'dome-sr-only';
      readable.textContent = format(metric.key, part.value);
      const prior = previous?.components?.find(p => p.key === part.key);
      addCounter(counters, number, metric.key, prior?.value, part.value);
      item.append(part.label + ' ', number, readable);
      breakdown.append(item);
    }
    get('[data-dome-target]').textContent = '三項平均各' + goalText;
    if (!metric.met && Number.isFinite(metric.value)) {
      const lowest = metric.components.find(part => part.value === metric.value);
      if (lowest) get('[data-dome-gap]').textContent = lowest.label + ' ' + metricSummary(metric, lineup);
    }
    row.append(breakdown);
  }
  return row;
}

function writeLineup(dialog, review) {
  const lineup = review.lineup;
  const members = lineup?.members || [];
  const details = dialog.querySelector('[data-dome-lineup]');
  const sourceText = dialog.querySelector('[data-dome-source]');
  if (!members.length) {
    sourceText.textContent = '尚未有正式選拔。製作中單曲確定選拔後，呢度會顯示成員名單。';
    details.hidden = true;
    return;
  }
  const source = lineup.source === 'singles.currentProject' ? '製作中單曲' : '最近發行單曲';
  sourceText.textContent = source + (lineup.title ? '《' + lineup.title + '》' : '') + ' · ' + members.length + ' 人選拔';
  const list = details.querySelector('ul');
  for (const member of members) {
    const item = dialog.ownerDocument.createElement('li');
    item.dataset.domeMember = String(member.id);
    item.textContent = member.name + '　' + format('squadPower', member.ability);
    list.append(item);
  }
}

function posterNote(review) {
  if (review.verdict === 'win') {
    const first = review.lineup?.members?.[0];
    return first
      ? '東京巨蛋嘅場燈暗落嚟。你攤開嗰張走位紙，叫出第一個名。「' + first.name + '。」佢踩上台口個膠紙十字，第一首歌嘅前奏響起。'
      : '你攤開嗰張摺咗一季嘅走位紙，喺演出地點嗰行寫低「東京巨蛋」。';
  }
  if (review.verdict === 'loss') {
    const earlyEndings = {bankruptcy:'營運資金已經耗盡。', board_dismissal:'董事會決定提早結束任期。',
      double_single_bomb:'連續兩張單曲銷量低於預測八成，任期提早結束。'};
    const title = review.lineup?.title;
    return earlyEndings[review.endingKey] || (title ? '《' + title + '》嘅選拔名單仲夾喺走位紙入面。' : '你再次攤開嗰張走位紙。') +
      '演出地點嗰行，鉛筆停咗喺空格前面。';
  }
  if (review.previous) {
    const priorIds = new Set(review.previous.lineup?.members?.map(m => m.id));
    const newcomer = review.lineup?.members?.find(member => !priorIds.has(member.id));
    if (newcomer) return '你對住今期選拔名單，喺走位紙上填入「' + newcomer.name + '」。';
    const skills = review.metrics.find(row => row.key === 'stageSkills');
    const lastSkills = review.previous.metrics?.find(row => row.key === 'stageSkills');
    for (const part of skills?.components || []) {
      const before = lastSkills?.components?.find(item => item.key === part.key)?.value;
      if (!Number.isFinite(before) || !Number.isFinite(part.value)) continue;
      if (before < skills.target && part.value >= skills.target) {
        return '你喺走位紙背面，為「' + part.label + '」打咗個剔。今期選拔嘅平均終於過到呢一關。';
      }
      if (before >= skills.target && part.value < skills.target) {
        return '你翻去走位紙背面，擦走「' + part.label + '」旁邊個剔。今期選拔嘅平均跌返落門檻以下。';
      }
    }
  }
  return '第 52 週，按當時嘅成績確認東京巨蛋檔期。';
}

// The snapshot is the same adjudication record whether opened after settlement or from the journal.
export function openDomeReview(host, review, {onClose, continueLabel = '繼續'} = {}) {
  if (!review || !host) return null;
  const existing = host.querySelector('dialog[data-dome-review]');
  if (existing) return existing;
  const doc = host.ownerDocument;
  const win = doc.defaultView;
  const dialog = doc.createElement('dialog');
  const origin = doc.activeElement;
  const final = Boolean(review.verdict);
  const won = review.verdict === 'win';
  dialog.className = 'dome-review';
  dialog.dataset.domeReview = '';
  dialog.dataset.week = String(review.week);
  dialog.dataset.domeResult = review.verdict || 'ongoing';
  dialog.setAttribute('aria-labelledby','dome-review-title');
  dialog.innerHTML = `<main class="dome-spread">
    <header class="dome-poster">
      <div class="dome-period" data-dome-period></div>
      <div class="dome-title-block">
        <h1 id="dome-review-title" data-dome-title tabindex="-1"></h1>
        <p class="dome-distance" data-dome-distance></p>
        <p class="dome-poster-note" data-dome-note></p>
      </div>
    </header>
    <section class="dome-sheet" aria-label="東京巨蛋條件">
      <div class="dome-sheet-heading"><h2>巨蛋條件</h2><span data-dome-total></span></div>
      <ul class="dome-stats"></ul>
      <div class="dome-cast"><p data-dome-source></p>
        <details data-dome-lineup><summary>查看選拔名單及個人能力</summary><ul></ul></details>
      </div>
    </section>
    <footer class="dome-controls"><button type="button" data-dome-advance></button></footer>
  </main>`;
  const get = selector => dialog.querySelector(selector);
  get('[data-dome-period]').textContent = '第 ' + review.week + ' 週　／　' + (final ? '檔期結算' : '四週回顧');
  get('[data-dome-title]').textContent = '距離踏上東蛋還有：';
  const distance = get('[data-dome-distance]');
  const counters = [];
  if (final) {
    distance.textContent = won ? '檔期確認' : '未獲檔期';
    distance.classList.add('is-verdict');
  } else {
    distance.innerHTML = '<strong data-dome-weeks aria-hidden="true"></strong><span aria-hidden="true">週</span><span class="dome-sr-only"></span>';
    addCounter(counters, distance.querySelector('strong'), 'weeks', review.previous?.remainingWeeks, review.remainingWeeks);
    distance.querySelector('.dome-sr-only').textContent = review.remainingWeeks + ' 週';
  }
  get('[data-dome-note]').textContent = posterNote(review);
  const prior = new Map((review.previous?.metrics || []).map(metric => [metric.key, metric]));
  const metrics = [...review.metrics].sort((a,b) => Number(a.key === 'stageSkills') - Number(b.key === 'stageSkills'));
  get('[data-dome-total]').textContent = metrics.filter(m => m.met).length + ' / ' + metrics.length + ' 項達標';
  for (const metric of metrics) {
    const before = prior.get(metric.key);
    const row = metricRow(doc, metric, before, review.lineup, counters);
    get('.dome-stats').append(row);
  }
  writeLineup(dialog, review);
  const button = get('[data-dome-advance]');
  const reduced = win.matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0;
  function finish() {
    win.cancelAnimationFrame(frame);
    for (const {finalText,number} of counters) number.textContent = finalText;
    dialog.dataset.domeCounting = 'false';
    button.textContent = continueLabel;
  }
  function advance() {
    if (dialog.dataset.domeCounting === 'true') finish();
    else dialog.close();
  }
  function motionChange(event) {
    if (event.matches) finish();
  }
  button.addEventListener('click', advance);
  dialog.addEventListener('keydown', event => {
    if (event.target.tagName === 'SUMMARY' || event.target === button || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      advance();
    }
  });
  dialog.addEventListener('close', () => {
    win.cancelAnimationFrame(frame);
    reduced.removeEventListener('change', motionChange);
    dialog.remove();
    if (origin?.isConnected) origin.focus({preventScroll:true});
    onClose?.();
  }, {once:true});
  host.append(dialog);
  dialog.showModal();
  get('[data-dome-title]').focus({preventScroll:true});
  reduced.addEventListener('change', motionChange);
  if (reduced.matches || !counters.length) {
    finish();
  } else {
    dialog.dataset.domeCounting = 'true';
    button.textContent = '略過數字動畫';
    const startTime = win.performance.now();
    function draw(now) {
      if (!dialog.open) return;
      const t = Math.min(1, Math.max(0, now - startTime) / 1400);
      if (t === 1) { finish(); return; }
      const progress = 1 - (1 - t) ** 3;
      for (const {key,start,end,number,finalText} of counters) {
        if (Number.isFinite(start)) {
          number.textContent = format(key, start + (end - start) * progress);
        } else {
          // An unmeasured lineup has no zero baseline. Reveal its first reading digit by digit.
          const visible = Math.floor((finalText.match(/\d/g) || []).length * progress);
          let digit = 0;
          number.textContent = finalText.replace(/\d/g, ch => digit++ < visible ? ch : '–');
        }
      }
      frame = win.requestAnimationFrame(draw);
    }
    draw(startTime);
  }
  return dialog;
}
